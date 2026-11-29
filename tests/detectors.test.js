import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detect, isIban, isLuhn } from '../detectors.js';
import { mergeSpans } from '../redaction.js';

function matches(input) {
  return mergeSpans(detect(input)).map(({ start, end, type, confidence }) =>
    [input.slice(start, end), type, confidence]);
}

const privateKey = '-----BEGIN PRIVATE KEY-----\nFAKE-KEY-FIXTURE\n-----END PRIVATE KEY-----';
const providers = [
  ['AWS access key', 'AKIAEXAMPLE000000000'],
  ['AWS temporary access key', 'ASIAEXAMPLE000000000'],
  ['GitHub classic token', 'ghp_' + 'Z'.repeat(36)],
  ['GitHub fine-grained token', 'github_pat_FAKE_' + 'Z'.repeat(70)],
  ['Google key', 'AIza' + '0'.repeat(35)],
  ['Slack token', 'xoxb-0000000000-FAKEEXAMPLE'],
  ['Stripe secret', 'sk_live_FAKEEXAMPLE000000'],
  ['Stripe publishable key', 'pk_live_FAKEEXAMPLE000000'],
  ['Stripe test key', 'rk_test_FAKEEXAMPLE000000'],
  ['OpenAI project key', 'sk-proj-EXAMPLE_B5Hk_0pN6cxNhDT87ef'],
  ['OpenAI service account key', 'sk-svcacct-EXAMPLE_B5Hk_0pN6cxNhDT87ef'],
  ['GitLab PAT', 'glpat-' + 'EXAMPL' + 'E_B5Hk_0pN6cxN'],
  ['npm token', 'npm_' + 'EXAMPLE00000'.repeat(3)],
  ['Hugging Face token', 'hf_' + 'EXAMPLE000'.repeat(3)],
  ['PyPI token', 'pypi-' + 'EXAMPLE_00'.repeat(3)],
  ['SendGrid key', 'SG.' + 'A'.repeat(22) + '.' + 'Z'.repeat(43)],
  ['JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkZW1vIn0.FAKEfake00000'],
  ['JWT with a differently ordered header', 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkZW1vIn0.aBcD1234'],
  ['Unsecured JWT', 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJkZW1vIn0.'],
  ['Private key', privateKey],
  ['OpenSSH key with CRLF', '-----BEGIN OPENSSH PRIVATE KEY-----\r\nFAKE-KEY\r\n-----END OPENSSH PRIVATE KEY-----'],
  ['Credentialed URL', 'https://demo:fake%40password@storage.example.com:8443'],
];

for (const [name, fixture] of providers) {
  test(`detects ${name}`, () => {
    assert.deepEqual(matches(`begin ${fixture} end`), [[fixture, 'SECRET', 'high']]);
  });
}

test('masks an unclosed private key block through the end of the field', () => {
  const unfinished = '-----BEGIN RSA PRIVATE KEY-----\nFAKE-FIXTURE';
  assert.deepEqual(matches(unfinished), [[unfinished, 'SECRET', 'high']]);
});

test('detects high-entropy assignment values with accurate offsets', () => {
  const value = 'F4kE-Example_8J0pTs4Rq6Bw';
  for (const key of ['key', 'retry_token', 'ACCESS_KEY', 'apiKey', 'clientSecret']) {
    assert.deepEqual(matches(`🧪 {"${key}":"${value}"}`), [[value, 'SECRET', 'high']]);
  }
});

test('redacts whole quoted values and opaque Authorization bearer tokens', () => {
  const value = 'F4kE-Example [8J0p]\\\" 🧪 Ts4Rq6Bw';
  assert.deepEqual(matches(`{"client_secret":"${value}"}`), [[value, 'SECRET', 'high']]);
  const bearer = 'mF_9.B2-fAKe012D/J=';
  assert.deepEqual(matches(`Authorization: Bearer ${bearer}`), [[bearer, 'SECRET', 'high']]);
});

test('finds email plus tags, IDNs, Unicode local parts and sentence punctuation', () => {
  for (const email of ['a.b+demo@example.com', 'liên.hệ@vídụ.test', 'u@host.xn--p1ai', 'user@例え.テスト']) {
    assert.deepEqual(matches(`🧪 <${email}> or ${email}.`), Array.from({ length: 2 }, () => [email, 'EMAIL', 'high']));
  }
  for (const invalid of ['a..b@example.com', '.user@example.com', 'user@example.com_bad', 'user@example.com..test']) {
    assert.deepEqual(matches(invalid), []);
  }
});

test('detects mail and international, Vietnam, and North American phones', () => {
  const email = 'a.b+demo@example.com';
  const phones = ['+1 202-555-0147', '+84 912 345 678', '0912345678', '(202) 555-0147'];
  assert.deepEqual(matches([email, ...phones].join('\n')), [
    [email, 'EMAIL', 'high'],
    ...phones.map(phone => [phone, 'PHONE', 'high']),
  ]);
});

test('detects Vietnamese mobile and landline formats without consuming punctuation', () => {
  const phones = [
    '0912 345 678', '0987.654.321', '033-456-7890', '024 3825 1234', '02838251234',
    '+84912345678', '+84 (0) 912 345 678', '+84 28 3825 1234', '＋８４ ９１２\u202f３４５\u00a0６７８',
  ];
  for (const phone of phones) assert.deepEqual(matches(`(${phone}).`), [[phone, 'PHONE', 'high']]);
  for (const invalid of ['+84 912 345 67', '+84 0912 345 678', 'ref_0912345678', 'X-12-123456789']) {
    assert.equal(detect(invalid).some(span => span.type === 'PHONE'), false, invalid);
  }
});

test('CCCD and national-ID-like values carry confidence labels', () => {
  assert.deepEqual(matches('CCCD: 000000000001\n001201000002\n123-45-6789\n123456789'), [
    ['000000000001', 'CCCD', 'high'],
    ['001201000002', 'CCCD', 'low'],
    ['123-45-6789', 'NATIONAL_ID', 'low'],
    ['123456789', 'NATIONAL_ID', 'low'],
  ]);
});

test('detects IPv4, compressed, full and mapped IPv6', () => {
  const addresses = ['192.0.2.1', '2001:db8::2', '2001:db8:0:0:0:0:0:2', '::ffff:192.0.2.7', 'fe80::1%eth0'];
  const sample = 'Source ' + addresses.map(address => `[${address}]`).join(', ');
  assert.deepEqual(matches(sample), addresses.map(address => [address, 'IP', 'high']));
});

test('Luhn accepts valid card numbers and rejects wrong digits, lengths and repeated digits', () => {
  for (const card of ['4111 1111 1111 1111', '378282246310005', '5555-5555-5555-4444']) {
    assert.equal(isLuhn(card), true);
    assert.deepEqual(matches(card), [[card, 'CARD', 'high']]);
  }
  for (const invalid of ['4111 1111 1111 1112', '411111111111', '0000000000000000', 'x4111111111111111']) {
    assert.equal(isLuhn(invalid), false);
    assert.equal(detect(invalid).some(span => span.type === 'CARD'), false);
  }
});

test('IBAN validates country length and mod-97 for compact and grouped inputs', () => {
  const values = ['GB82 WEST 1234 5698 7654 32', 'DE89370400440532013000', 'fr14 2004 1010 0505 0001 3m02 606'];
  for (const iban of values) {
    assert.equal(isIban(iban), true, iban);
    assert.deepEqual(matches(`wire to ${iban} today`), [[iban, 'IBAN', 'high']]);
  }
  for (const invalid of ['GB83 WEST 1234 5698 7654 32', 'DE8937040044053201300', 'ZZ82370400440532013000', 'GB82WEST12345698765432X']) {
    assert.equal(isIban(invalid), false);
    assert.equal(detect(invalid).some(span => span.type === 'IBAN'), false);
  }
});

test('payment detectors handle full-width text and narrow or nonbreaking spacing', () => {
  const card = '４１１１\u202f１１１１\u00a0１１１１\u2009１１１１';
  const iban = 'ＧＢ８２\u00a0ＷＥＳＴ  １２３４ ５６９８ ７６５４ ３２';
  assert.equal(isLuhn(card), true);
  assert.equal(isIban(iban), true);
  assert.deepEqual(matches(`${card}\n${iban}`), [[card, 'CARD', 'high'], [iban, 'IBAN', 'high']]);
  for (const invalid of ['41111111111111111A', '001 4111 1111 1111 1111', 'GB82WEST12345698765432_']) {
    assert.equal(detect(invalid).some(span => ['CARD', 'IBAN'].includes(span.type)), false, invalid);
  }
});

test('leaves common lookalikes alone', () => {
  assert.deepEqual(matches([
    '2026-11-29T09:14:06Z', '09:14:06', 'https://example.com/report',
    'key=aaaaaaaaaaaaaaaaaaaaaaaa', 'apiKey=short1', 'AKIATOOSHORT',
    'name@example', 'user@-example.com', '0.2.3.256', '2001:bag::hello',
    '192.00.2.42', '1.2.3.4.5', 'release_001201000002', '4111 1111 1111 1112',
    'eyJub3QiOiJhIGp3dCJ9.example.FAKEfake00000', 'Authorization: Bearer invalid',
  ].join('\n')), []);
});

test('filters detector results using the configured types', () => {
  assert.deepEqual(detect('a@example.com 192.0.2.1', new Set(['IP'])).map(span => span.type), ['IP']);
});
