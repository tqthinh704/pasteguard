import { detect } from './detectors.js';
import { nanoPrompt, parseNanoSpans } from './nano-spans.js';
import { inputIssue, NANO_TYPES } from './policy.js';
import { includeRepeatedValues, maskSpans, redactFields } from './redaction.js';

export async function scanFields(paste, question, policy, runNano) {
  const issue = inputIssue(paste, question, policy);
  if (issue) throw new RangeError(issue);

  const enabled = new Set(policy.enabledTypes);
  const fields = [paste, question].map(text => ({
    text,
    spans: detect(text, enabled),
  }));
  const regexFields = includeRepeatedValues(fields);
  const nanoTypes = NANO_TYPES.filter(type => enabled.has(type));
  let nanoStatus = 'skipped';
  if (runNano && nanoTypes.length) {
    const [maskedPaste, maskedQuestion] = regexFields.map(({ text, spans }) => maskSpans(text, spans));
    const separator = '\n\nQuestion:\n';
    const questionStart = paste.length + separator.length;
    const input = maskedPaste + separator + maskedQuestion;
    try {
      // Keep regex review available if local inference stalls.
      let timer;
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Nano timed out')), 12000);
      });
      const response = await Promise.race([
        deadline,
        Promise.resolve().then(() => runNano(nanoPrompt(input, nanoTypes))),
      ]).finally(() => clearTimeout(timer));
      const { spans, rejected } = parseNanoSpans(response, input, nanoTypes);
      const pasteSpans = spans.filter(span => span.end <= paste.length);
      const questionSpans = spans.filter(span => span.start >= questionStart);
      fields[0].spans.push(...pasteSpans);
      fields[1].spans.push(...questionSpans.map(span => ({
        ...span, start: span.start - questionStart, end: span.end - questionStart,
      })));
      nanoStatus = rejected || pasteSpans.length + questionSpans.length !== spans.length ? 'partial' : 'done';
    } catch {
      nanoStatus = 'failed';
    }
  }
  const resolved = nanoStatus === 'done' || nanoStatus === 'partial'
    ? includeRepeatedValues(fields) : regexFields;
  return { ...redactFields(resolved), nanoStatus };
}
