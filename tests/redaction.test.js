import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_POLICY } from '../policy.js';
import {
  aggregateCounts, cloudPrompt, maskSpans, mergeSpans, redactFields, rehydrate,
} from '../redaction.js';
import { scanFields } from '../scan.js';

const span = (start, end, type = 'EMAIL', source = 'regex', confidence = 'high') =>
  ({ start, end, type, source, confidence });

test('overlap resolution takes the full transitive union and gives secrets priority', () => {
  const input = [span(9, 14, 'PERSON', 'nano'), span(5, 10, 'SECRET'), span(2, 7), span(14, 19, 'IP')];
  assert.deepEqual(mergeSpans(input), [span(2, 14, 'SECRET'), span(14, 19, 'IP')]);
  assert.equal(input[1].start, 5);
});

test('overlap selects high-confidence context over a weak identifier', () => {
  assert.deepEqual(mergeSpans([
    span(1, 13, 'CCCD', 'regex', 'low'), span(9, 16, 'ADDRESS', 'nano'),
  ]), [span(1, 16, 'ADDRESS', 'nano')]);
});

test('overlap keeps a high-confidence regex label over a model span', () => {
  assert.deepEqual(mergeSpans([span(0, 12, 'PERSON', 'nano'), span(5, 12)]), [span(0, 12)]);
});

test('masking preserves UTF-16 indexes', () => {
  const original = '📝x🦊y';
  const masked = maskSpans(original, [span(3, 5)]);
  assert.equal(masked, '📝x■■y');
  assert.equal(masked.length, original.length);
});

test('placeholder namespace is shared, stable, and collision free', () => {
  const paste = 'a@example.com b@example.com a@example.com [EMAIL_2]';
  const question = 'What about b@example.com?';
  const result = redactFields([
    { text: paste, spans: [span(0, 13), span(14, 27), span(28, 41)] },
    { text: question, spans: [span(11, 24)] },
  ]);
  assert.deepEqual(result.redacted, ['[EMAIL_1] [EMAIL_3] [EMAIL_1] [EMAIL_2]', 'What about [EMAIL_3]?']);
  assert.deepEqual(result.redacted.map(text => rehydrate(text, result.mapping)), [paste, question]);
  assert.equal(rehydrate('[EMAIL_3] and [EMAIL_99]', result.mapping), 'b@example.com and [EMAIL_99]');
});

test('rehydration performs one pass over minted placeholders', () => {
  assert.equal(rehydrate('[SECRET_1] [EMAIL_1]', new Map([
    ['[SECRET_1]', 'literal [EMAIL_1]'], ['[EMAIL_1]', 'a@example.com'],
  ])), 'literal [EMAIL_1] a@example.com');
});

test('regex-only scan redacts both fields and repeated assignment values', async () => {
  const secret = 'F4kE-Example_8J0pTs4Rq6Bw';
  const result = await scanFields(`api_key=${secret}`, `Rotate ${secret} and notify a@example.com?`, DEFAULT_POLICY);
  assert.deepEqual(result.redacted, ['api_key=[SECRET_1]', 'Rotate [SECRET_1] and notify [EMAIL_1]?']);
  assert.deepEqual(aggregateCounts(result.annotations), { byType: { SECRET: 2, EMAIL: 1 }, regex: 3, nano: 0 });
  const prompt = cloudPrompt(...result.redacted);
  assert.doesNotMatch(prompt, /a@example\.com|F4kE-Example/);
  assert.match(prompt, /"question": "Rotate \[SECRET_1\] and notify \[EMAIL_1\]\?"/);
});

test('model gets masked text and can identify a repeated name in both fields', async () => {
  let localPrompt;
  const result = await scanFields('Mina Example <mina@example.com>', 'What did Mina Example ask?', DEFAULT_POLICY, prompt => {
    localPrompt = prompt;
    return JSON.stringify({ spans: [{ start: 0, end: 12, type: 'PERSON', text: 'Mina Example' }] });
  });
  assert.match(localPrompt, /Mina Example <■+>/);
  assert.doesNotMatch(localPrompt, /mina@example\.com/);
  assert.deepEqual(result.redacted, ['[PERSON_1] <[EMAIL_1]>', 'What did [PERSON_1] ask?']);
  assert.equal(result.nanoStatus, 'done');
  assert.equal(result.annotations[1][0].source, 'nano');
});

test('model offsets in the question are translated to field-relative offsets', async () => {
  const paste = 'Demo';
  const question = 'Can Avery Example help?';
  const start = (paste + '\n\nQuestion:\nCan ').length;
  const result = await scanFields(paste, question, DEFAULT_POLICY, () => JSON.stringify({
    spans: [{ start, end: start + 13, type: 'PERSON', text: 'Avery Example' }],
  }));
  assert.deepEqual(result.redacted, ['Demo', 'Can [PERSON_1] help?']);
});

test('malformed model output keeps deterministic redactions available', async () => {
  const result = await scanFields('a@example.com', 'Help?', DEFAULT_POLICY, () => 'Sure, here you go.');
  assert.deepEqual(result.redacted, ['[EMAIL_1]', 'Help?']);
  assert.equal(result.nanoStatus, 'failed');
});

test('no model call when contextual types are disabled', async () => {
  let called = false;
  const result = await scanFields('Avery Example <a@example.com>', 'Help?', {
    ...DEFAULT_POLICY, enabledTypes: ['EMAIL'],
  }, () => { called = true; });
  assert.equal(called, false);
  assert.deepEqual(result.redacted, ['Avery Example <[EMAIL_1]>', 'Help?']);
});
