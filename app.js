import { selectAppCheckDebugToken } from './app-check-config.js';
import { DEFAULT_POLICY, ENTITY_TYPES, NANO_TYPES } from './policy.js';
import { aggregateCounts, cloudPrompt, rehydrate } from './redaction.js';
import { samples } from './samples.js';
import { scanFields } from './scan.js';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
const number = new Intl.NumberFormat('en');

let policy = DEFAULT_POLICY;
let policyReady = false;
let firebase;
let nanoAvailability = 'checking';
let nanoEnabled = false;
let nanoLoading;
let scanBusy = false;
let sendBusy = false;
let revision = 0;
let review;
let sent;
let answer;

function setText(id, message) {
  ui[id].textContent = message;
}

function setNanoStatus(message, ready = false) {
  setText('nano-status', message);
  ui['nano-status'].dataset.ready = ready;
}

function refreshNanoButton() {
  ui['enable-nano'].hidden = !firebase || nanoEnabled ||
    !['available', 'downloadable', 'downloading'].includes(nanoAvailability);
  ui['enable-nano'].disabled = Boolean(nanoLoading);
}

async function readNanoAvailability() {
  try {
    nanoAvailability = await globalThis.LanguageModel?.availability() ?? 'unavailable';
  } catch {
    nanoAvailability = 'unavailable';
  }
  const status = {
    available: 'Available',
    downloadable: 'Download required',
    downloading: 'Downloading',
    unavailable: 'Unavailable',
  };
  if (!nanoLoading && !nanoEnabled) setNanoStatus(status[nanoAvailability] ?? 'Unavailable');
  refreshNanoButton();
}

function enableNano() {
  if (nanoEnabled) return Promise.resolve(true);
  if (nanoLoading) return nanoLoading;
  nanoLoading = (async () => {
    // Called immediately from a user action, as required for model initialization.
    try {
      setNanoStatus('Initializing…');
      await firebase.enableNano(progress => {
        if (Number.isFinite(progress)) {
          const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
          setNanoStatus(`Downloading ${percent}%`);
        }
      });
      nanoEnabled = true;
      setNanoStatus('Ready on device', true);
      return true;
    } catch {
      setNanoStatus('Setup failed');
      return false;
    }
  })().finally(() => {
    nanoLoading = undefined;
    refreshNanoButton();
  });
  refreshNanoButton();
  return nanoLoading;
}

function updateControls() {
  const size = ui.paste.value.length + ui.question.value.length;
  const overLimit = size > policy.maxInputLength;
  setText('length', `${number.format(size)} / ${number.format(policy.maxInputLength)} characters`);
  ui.paste.setAttribute('aria-invalid', String(overLimit));
  ui.question.setAttribute('aria-invalid', String(overLimit));
  ui.scan.disabled = scanBusy || overLimit || !ui.paste.value.trim();
  ui.send.disabled = !review?.prompt || !policyReady || !firebase || sendBusy || scanBusy;
  ui.matches.disabled = !review || !review.count;
  ui.restore.disabled = !answer;
}

function renderPreview() {
  ui.preview.replaceChildren();
  ui.preview.classList.toggle('empty', !review);
  if (!review) {
    setText('preview', 'Your review will appear here.');
    return;
  }
  const labels = ['Pasted text', 'Question'];
  for (const [index, text] of review.inputs.entries()) {
    const block = document.createElement('div');
    block.className = 'review-block';
    const heading = document.createElement('strong');
    heading.className = 'review-label';
    heading.textContent = labels[index];
    block.append(heading);
    let cursor = 0;
    for (const span of review.annotations[index]) {
      block.append(text.slice(cursor, span.start));
      const mark = document.createElement('mark');
      mark.dataset.type = span.type;
      mark.dataset.source = span.source;
      mark.title = ENTITY_TYPES[span.type];
      mark.textContent = ui.matches.checked ? text.slice(span.start, span.end) : span.placeholder;
      const badge = document.createElement('span');
      badge.className = 'source';
      badge.textContent = (span.source === 'nano' ? 'Gemini Nano' : 'Regex') +
        (span.confidence === 'low' ? ' · low confidence' : '');
      mark.append(badge);
      block.append(mark);
      cursor = span.end;
    }
    block.append(text.slice(cursor) || (text.length === 0 ? 'No question entered.' : ''));
    ui.preview.append(block);
  }
}

function renderPayload() {
  const showingPreview = review?.prompt && review.revision !== sent?.revision;
  const payload = showingPreview ? review.prompt : sent?.prompt;
  setText('payload-summary', showingPreview ? 'Preview exact Gemini prompt' : 'Exact Gemini prompt');
  setText('payload-state', showingPreview ? 'Preview · unsent' : sent?.status ?? 'Nothing sent');
  ui['payload-state'].dataset.active = !showingPreview && sent?.status === 'Sent';
  setText('payload', payload ?? 'Scan with a question to preview the exact prompt before sending.');
  ui['sent-note'].hidden = !(showingPreview && sent);
  if (!ui['sent-note'].hidden) {
    setText('sent-note', 'This preview is for the new draft. The previous request is shown below.');
    const previous = document.createElement('details');
    const summary = document.createElement('summary');
    const pre = document.createElement('pre');
    summary.textContent = `Previous cloud request · ${sent.status}`;
    pre.className = 'payload';
    pre.tabIndex = 0;
    pre.textContent = sent.prompt;
    previous.append(summary, pre);
    ui['sent-note'].append(previous);
  }
}

function renderAnswer() {
  if (!answer) return;
  setText('answer', ui.restore.checked ? rehydrate(answer.raw, answer.mapping) : answer.raw);
}

function resetReview(message) {
  revision++;
  review = undefined;
  answer = undefined;
  ui.matches.checked = false;
  ui.restore.checked = false;
  setText('answer', 'The raw cloud answer will appear here.');
  setText('answer-status', '');
  setText('scan-status', ui.paste.value.length + ui.question.value.length > policy.maxInputLength
    ? 'Shorten the two fields to fit the active policy limit.' : message);
  renderPreview();
  renderPayload();
  updateControls();
}

async function scan() {
  if (ui.scan.disabled) return;
  resetReview('Scanning locally…');
  scanBusy = true;
  const currentRevision = revision;
  const inputs = [ui.paste.value, ui.question.value];
  const currentPolicy = policy;
  // If the model needs a download, finish the regex pass immediately. The user can enable Nano separately.
  const tryNano = firebase && !nanoLoading &&
    (nanoEnabled || nanoAvailability === 'available') &&
    NANO_TYPES.some(type => currentPolicy.enabledTypes.includes(type));
  updateControls();
  const nanoReady = tryNano && await enableNano();
  const result = await scanFields(...inputs, currentPolicy, nanoReady ? firebase.runNano : null);
  scanBusy = false;
  if (revision !== currentRevision) {
    updateControls();
    return;
  }
  const counts = aggregateCounts(result.annotations);
  const count = counts.regex + counts.nano;
  review = {
    inputs, annotations: result.annotations, mapping: result.mapping, count,
    model: currentPolicy.cloudModel, revision: currentRevision,
    prompt: inputs[1].trim() ? cloudPrompt(...result.redacted) : undefined,
  };
  const nanoNote = {
    done: 'Gemini Nano completed on device.',
    partial: 'Gemini Nano completed on device. Some spans could not be verified.',
    failed: 'Gemini Nano could not finish. Regex results are ready.',
    skipped: tryNano ? 'Gemini Nano setup failed. Regex results are ready.' : 'Regex scan complete.',
  };
  setText('scan-status', `${count} ${count === 1 ? 'match' : 'matches'} · ${counts.regex} regex · ${counts.nano} Nano. ${nanoNote[result.nanoStatus]}`);
  renderPreview();
  renderPayload();
  updateControls();

  if (firebase && count) {
    void firebase.saveCounters(counts).then(() => {
      setText('counters', 'Aggregate counts saved to Firestore.');
    }).catch(() => {
      setText('counters', 'Firestore counters unavailable. Check Anonymous Auth and Firestore setup.');
    });
  }
}

async function send() {
  if (ui.send.disabled) return;
  sendBusy = true;
  answer = undefined;
  ui.restore.checked = false;
  // Keep the same string for the payload panel and the sole cloud inference call.
  const request = { revision: review.revision, prompt: review.prompt, status: 'Sending…' };
  const model = review.model;
  sent = request;
  ui['payload-details'].open = true;
  setText('answer', 'Waiting for cloud Gemini…');
  setText('answer-status', 'Waiting for cloud Gemini.');
  renderPayload();
  updateControls();
  try {
    const raw = await firebase.askCloud(request.prompt, model);
    request.status = 'Sent';
    if (review?.revision === request.revision) {
      answer = { raw, mapping: review.mapping };
      renderAnswer();
      setText('answer-status', 'Gemini answer received.');
    }
  } catch {
    request.status = 'Request failed';
    if (review?.revision === request.revision) {
      const message = 'Cloud request failed. Check your connection, Firebase AI Logic, App Check, and the cloud model.';
      setText('answer', message);
      setText('answer-status', message);
    }
  } finally {
    sendBusy = false;
    renderPayload();
    updateControls();
  }
}

async function initFirebase() {
  let config;
  try {
    config = await import('./firebase-config.js');
    const { firebaseConfig, appCheckSiteKey } = config;
    const required = [firebaseConfig?.apiKey, firebaseConfig?.appId, firebaseConfig?.projectId, appCheckSiteKey];
    if (!required.every(value => typeof value === 'string' && value.trim() && !value.startsWith('YOUR_'))) {
      throw new Error('Incomplete Firebase configuration');
    }
  } catch {
    setText('setup', 'Firebase setup required. Copy firebase-config.example.js to firebase-config.js and fill in your web app config and App Check site key. The regex scan is ready.');
    setText('model', 'Cloud setup required');
    return;
  }

  const debugToken = selectAppCheckDebugToken(config.appCheckDebugToken, location.search);
  try {
    if (debugToken) self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    const { connectFirebase } = await import('./firebase.js');
    firebase = connectFirebase(config.firebaseConfig, config.appCheckSiteKey, debugToken);
  } catch {
    setText('setup', 'Firebase could not start. Check the web app config and CDN connection. The regex scan is ready.');
    setText('model', 'Cloud unavailable');
    return;
  }
  refreshNanoButton();
  const loaded = await firebase.loadPolicy().catch(() => ({ policy: DEFAULT_POLICY, source: 'Defaults' }));
  const changed = JSON.stringify(loaded.policy) !== JSON.stringify(policy);
  policy = loaded.policy;
  policyReady = true;
  ui.setup.dataset.ready = true;
  const setupStatus = debugToken === true
    ? 'App Check debug mode · Register the DevTools token in Firebase to enable cloud requests.'
    : `Firebase initialized · ${loaded.source} policy${debugToken ? ' · App Check debug mode' : ''}`;
  setText('setup', setupStatus);
  setText('model', policy.cloudModel);
  if (changed) resetReview('Policy updated. Scan again to review under the active policy.');
  else updateControls();
}

for (const button of document.querySelectorAll('[data-sample]')) {
  button.addEventListener('click', () => {
    const sample = samples[button.dataset.sample];
    ui.paste.value = sample.paste;
    ui.question.value = sample.question;
    resetReview('Sample loaded. Scan on this device to review it.');
  });
}
for (const field of [ui.paste, ui.question]) {
  field.addEventListener('input', () => resetReview('Scan the current draft to preview redactions.'));
}
ui.clear.addEventListener('click', () => {
  ui.paste.value = '';
  ui.question.value = '';
  sent = undefined;
  ui['payload-details'].open = false;
  resetReview('Scan your text to preview the redactions.');
  ui.paste.focus();
});
ui.matches.addEventListener('change', renderPreview);
ui.restore.addEventListener('change', renderAnswer);
ui['enable-nano'].addEventListener('click', enableNano);
ui.scan.addEventListener('click', scan);
ui.send.addEventListener('click', send);

updateControls();
void readNanoAvailability();
void initFirebase();
