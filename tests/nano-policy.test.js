import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseNanoSpans } from '../nano-spans.js';
import { DEFAULT_POLICY, ENTITY_TYPES, REMOTE_DEFAULTS, normalizePolicy } from '../policy.js';

const input = '🙂 Mina Example moved';
const entity = { start: 3, end: 15, text: 'Mina Example', type: 'PERSON' };
const encode = (...spans) => JSON.stringify({ spans });

test('accepts exact UTF-16 ranges in bare or singly fenced JSON', () => {
  for (const json of [encode(entity), `\`\`\`json\n${encode(entity)}\n\`\`\``]) {
    assert.deepEqual(parseNanoSpans(json, input), {
      spans: [{ start: 3, end: 15, type: 'PERSON', source: 'nano', confidence: 'high' }],
      rejected: 0,
    });
  }
});

test('re-anchors verbatim quotes when model offsets are wrong; rejects hallucinated text and invalid types', () => {
  const result = parseNanoSpans(encode(
    entity,
    { ...entity, end: 14 },
    { ...entity, end: 15.25 },
    { ...entity, end: 300 },
    { ...entity, start: '3' },
    { ...entity, start: -1 },
    { ...entity, text: 'Nina Example' },
    { ...entity, type: 'SECRET' },
    { ...entity, type: 'CUSTOMER' },
  ), input, ['PERSON']);
  assert.equal(result.rejected, 3);
  assert.deepEqual(result.spans, [{ start: 3, end: 15, type: 'PERSON', source: 'nano', confidence: 'high' }]);
});

test('anchors quotes without offsets and redacts every occurrence', () => {
  const json = encode({ ...entity, start: 0, end: 0 });
  assert.equal(parseNanoSpans(json, input).spans[0].start, 3);
  const twice = parseNanoSpans(json, 'Mina Example and Mina Example');
  assert.deepEqual(twice.spans.map(s => [s.start, s.end]), [[0, 12], [17, 29]]);
  assert.equal(parseNanoSpans(json, 'Nobody here').rejected, 1);
  const quoted = parseNanoSpans(encode({ type: 'PERSON', text: '"Mina Example".' }), input);
  assert.equal(quoted.spans[0].start, 3);
});

test('rejects prose-wrapped JSON, unexpected roots, and oversized span arrays', () => {
  for (const invalid of [`Here you go: ${encode(entity)}`, '{}', '[]', 'null', encode(...Array(201).fill(entity))]) {
    assert.throws(() => parseNanoSpans(invalid, input));
  }
});

test('rejects masked and blank spans', () => {
  assert.equal(parseNanoSpans(encode(
    { ...entity, start: 0, end: 3, text: '■ A' },
    { ...entity, start: 1, end: 2, text: ' ' },
  ), '■ A').rejected, 2);
});

test('policy defaults include every detector and round-trip through Remote Config', () => {
  assert.deepEqual(DEFAULT_POLICY.enabledTypes, Object.keys(ENTITY_TYPES));
  assert.deepEqual(normalizePolicy(), DEFAULT_POLICY);
  assert.deepEqual(normalizePolicy(REMOTE_DEFAULTS), DEFAULT_POLICY);
});

test('Remote Config normalizes an explicit allowlist and input size', () => {
  assert.deepEqual(normalizePolicy({
    pasteguard_cloud_model: ' gemini-2.5-flash ',
    pasteguard_max_input_length: '2048',
    pasteguard_enabled_entity_types: 'person, EMAIL, person',
  }), { cloudModel: 'gemini-2.5-flash', maxInputLength: 2048, enabledTypes: ['PERSON', 'EMAIL'] });
});

test('bad policy settings fall back to the built-in values', () => {
  assert.deepEqual(normalizePolicy({
    pasteguard_cloud_model: 'https://example.com/model',
    pasteguard_max_input_length: '12001',
    pasteguard_enabled_entity_types: 'EMAIL, typo',
  }), DEFAULT_POLICY);
});
