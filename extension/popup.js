import { DEFAULT_POLICY } from './core/policy.js';
import { scanFields } from './core/scan.js';

const source = document.getElementById('source');
const output = document.getElementById('output');
const redact = document.getElementById('redact');
const copy = document.getElementById('copy');
const enableNano = document.getElementById('enable-nano');
const model = document.getElementById('model');
const status = document.getElementById('status');
const limit = DEFAULT_POLICY.maxInputLength;
const limitMessage = `Shorten the text to ${limit.toLocaleString()} characters or fewer.`;
let revision = 0;
let scanning = false;
let availability = 'unavailable';

function updateControls() {
  redact.disabled = scanning || !source.value.trim() || source.value.length > limit;
  copy.disabled = !output.value;
}

function readPageSelection() {
  // Chrome serializes this function into the active tab's isolated world.
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && field.type === 'password') return '';
  if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
      field.selectionStart < field.selectionEnd) {
    return field.value.slice(field.selectionStart, field.selectionEnd);
  }
  return window.getSelection()?.toString() ?? '';
}

async function prefillSelection() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) return;
    let selection = await chrome.runtime.sendMessage({ type: 'take-selection', tabId: tab.id })
      .catch(() => null);
    if (!selection) {
      const [frame] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: readPageSelection,
      });
      selection = { text: frame?.result };
    }
    if (revision) return;
    if (selection.tooLong || selection.text?.length > limit) {
      status.textContent = limitMessage;
    } else if (selection.text) {
      source.value = selection.text;
      updateControls();
    }
  } catch {
    // Restricted tabs may disallow reading the selection. Pasting still works.
  }
}

async function readModelAvailability() {
  try {
    availability = await globalThis.LanguageModel?.availability() ?? 'unavailable';
  } catch {
    availability = 'unavailable';
  }
  enableNano.hidden = !['downloadable', 'downloading'].includes(availability);
  model.textContent = availability === 'available'
    ? 'Gemini Nano ready on device.'
    : enableNano.hidden ? 'Regex scanning is ready.' : 'Gemini Nano needs a Chrome model download.';
}

enableNano.addEventListener('click', async () => {
  enableNano.disabled = true;
  model.textContent = 'Preparing Gemini Nano…';
  try {
    const session = await globalThis.LanguageModel.create({
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', event => {
          model.textContent = `Downloading Gemini Nano… ${Math.round(event.loaded * 100)}%`;
        });
      },
    });
    session.destroy();
    await readModelAvailability();
  } catch {
    model.textContent = 'Gemini Nano setup failed. Regex scanning is ready.';
  } finally {
    enableNano.disabled = false;
  }
});

source.addEventListener('input', () => {
  revision++;
  output.value = '';
  status.textContent = source.value.length > limit ? limitMessage : 'Review the result before copying.';
  updateControls();
});

redact.addEventListener('click', async () => {
  if (redact.disabled) return;
  scanning = true;
  const currentRevision = revision;
  output.value = '';
  status.textContent = 'Scanning on device…';
  updateControls();
  try {
    const runNano = availability === 'available' ? async prompt => {
      const session = await globalThis.LanguageModel.create();
      try {
        return await session.prompt(prompt);
      } finally {
        session.destroy();
      }
    } : undefined;
    const result = await scanFields(source.value, '', DEFAULT_POLICY, runNano);
    if (currentRevision !== revision) return;
    output.value = result.redacted[0];
    const count = result.annotations[0].length;
    const note = {
      done: 'Gemini Nano scan complete.',
      partial: 'Some Gemini Nano matches could not be verified.',
      failed: 'Gemini Nano failed. Regex results are shown.',
      skipped: 'Regex scan complete.',
    };
    status.textContent = `${count} ${count === 1 ? 'match' : 'matches'}. ${note[result.nanoStatus]} Review before copying.`;
  } catch {
    if (currentRevision === revision) status.textContent = 'The scan could not finish. Try again.';
  } finally {
    scanning = false;
    updateControls();
  }
});

copy.addEventListener('click', async () => {
  if (copy.disabled) return;
  const currentRevision = revision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (currentRevision === revision) status.textContent = 'Redacted text copied.';
  } catch {
    if (currentRevision === revision) {
      status.textContent = 'Clipboard unavailable. Select the redacted text to copy it manually.';
    }
  }
});

void prefillSelection();
void readModelAvailability();
