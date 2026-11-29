const SECRET_PATTERNS = [
  /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----[\s\S]*?(?:-----END \1-----|$)/g,
  /(?<![\w-])(?:AKIA|ASIA)[A-Z0-9]{16}(?![\w-])/g,
  /(?<![\w-])(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})(?![\w-])/g,
  /(?<![\w-])AIza[A-Za-z0-9_-]{35}(?![\w-])/g,
  /(?<![\w-])xox[a-z]-[A-Za-z0-9-]{10,255}(?![\w-])/gi,
  /(?<![\w-])(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,255}(?![\w-])/g,
  /(?<![\w-])sk-(?:(?:proj|svcacct)-)?[A-Za-z0-9_-]{20,}(?![\w-])/g,
  /(?<![\w-])(?:npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,}|hf_[A-Za-z0-9]{30,}|pypi-[A-Za-z0-9_-]{30,})(?![\w-])/g,
  /(?<![\w-])SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![\w-])/g,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@?#<>"'\x60]+@[^\s/?#<>"'\x60]+/gi,
];

const JWT = /(?<![\w.-])[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.(?:[A-Za-z0-9_-]+|(?![A-Za-z0-9_-]))(?![\w-]|\.[\w-])/g;
const SECRET_LABEL = /(?:^|[_-]|api|access|auth|bearer|client|private|refresh|session)(?:key|token|secret|password|passwd|pwd)(?:[_-]?(?:key|token|secret|id))?$/i;
const ASSIGNMENT_LABEL = /(?<![\w-])[a-z][a-z0-9_-]*["']?[ \t]*[:=][ \t]*/gi;
const ASSIGNMENT_VALUE = /"((?:[^"\\\r\n]|\\[^\r\n])*)"|'((?:[^'\\\r\n]|\\[^\r\n])*)'|([\p{L}\p{M}\p{N}!#$%&*+./=?@^_~:\x2d]+)(?![\p{L}\p{M}\p{N}_-])/uy;
const BEARER = /\bauthorization["']?[ \t]*[:=][ \t]*["']?bearer[ \t]+(?<token>[A-Za-z0-9._~+/-]{16,}=*)(?![\w=/-])/gi;
const EMAIL_ATOM = "[\\p{L}\\p{M}\\p{N}!#$%&'*+/=?^_`{|}~-]";
const DOMAIN_LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{M}\\p{N}-]{0,61}[\\p{L}\\p{M}\\p{N}])?';
const EMAIL = new RegExp(
  `(?<!${EMAIL_ATOM}|\\.)${EMAIL_ATOM}+(?:\\.${EMAIL_ATOM}+)*@${DOMAIN_LABEL}(?:\\.${DOMAIN_LABEL})*\\.(?:xn--[a-z0-9-]{2,59}|[\\p{L}][\\p{L}\\p{M}]{1,62})(?![\\p{L}\\p{M}\\p{N}_-]|\\.[\\p{L}\\p{M}\\p{N}_.-])`,
  'giu',
);
const CARD_CANDIDATE = /(?<![\p{L}\p{M}\p{N}_+]|\d[ -]+)\d(?:[ -]+\d|\d){12,18}(?![\p{L}\p{M}\p{N}_]|[ -]+\d)/gu;
const PHONE = /(?<![\p{L}\p{M}\p{N}_+]|\d[ .-])(?:\+84[ .-]?(?:\(0\)[ .-]?)?[1-9](?:[ .-]?\d){8,9}|\+(?!84)\d{1,3}[ .-]?(?:\(\d{1,4}\)|\d{1,4})(?:[ .-]?\d){5,11}|(?:\(\d{3}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}|0[35789](?:[ .-]?\d){8}|02(?:[ .-]?\d){9})(?![\p{L}\p{M}\p{N}_]|[ .-]\d)/gu;
const IPV4 = /(?<![\w.:])(?:\d{1,3}\.){3}\d{1,3}(?![\w:]|\.\d)/g;
const IPV6 = /(?<![\w:])[0-9a-f:.]*:[0-9a-f:.]+(?:%[\w.-]+)?/gi;
const ID = /(?<![\p{L}\p{M}\p{N}_+]|\d[-.])(?:\d{3}-\d{2}-\d{4}|\d{12}|\d{9,11})(?![\p{L}\p{M}\p{N}_]|[-.]\d)/gu;
const ID_LABEL = /(?:\bcccd|căn cước(?: công dân)?)[ \t]*(?:[:=#][ \t]*)?$/iu;

// Registry formats use a two-letter country prefix, two check digits, and a fixed size.
const IBAN_LENGTH = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22,
  BI: 27, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24, DE: 22, DJ: 27,
  DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FK: 18, FO: 18, FR: 27,
  GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22,
  IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32,
  LI: 21, LT: 20, LU: 20, LV: 21, LY: 25, MC: 27, MD: 24, ME: 22, MK: 19,
  MN: 20, MR: 27, MT: 31, MU: 30, NI: 28, NL: 18, NO: 15, OM: 23, PK: 24,
  PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, RU: 33, SA: 24, SC: 31,
  SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23,
  TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20,
};

export function isLuhn(value) {
  value = normalizeDetectionText(value);
  if (!/^\d(?:[ -]*\d){12,18}$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  if (/^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  for (let index = digits.length - 1; index >= 0; index--) {
    let digit = Number(digits[index]);
    if ((digits.length - 1 - index) % 2) digit *= 2;
    sum += digit > 9 ? digit - 9 : digit;
  }
  return sum % 10 === 0;
}

export function isIban(value) {
  const iban = normalizeDetectionText(value).replace(/ /g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban) ||
      IBAN_LENGTH[iban.slice(0, 2)] !== iban.length ||
      Number(iban.slice(2, 4)) < 2 || Number(iban.slice(2, 4)) > 98) return false;
  let remainder = 0;
  for (const character of iban.slice(4) + iban.slice(0, 4)) {
    const code = character.charCodeAt(0);
    remainder = code >= 65
      ? (remainder * 100 + code - 55) % 97
      : (remainder * 10 + code - 48) % 97;
  }
  return remainder === 1;
}

// Fold only one-code-unit variants so all spans still index the original text.
export function normalizeDetectionText(text) {
  return text.replace(/[！-～\u00a0\u2007\u2009\u202f\u3000]/g, character =>
    character >= '！' && character <= '～' ? String.fromCharCode(character.charCodeAt(0) - 0xfee0) : ' ');
}

function isJwt(value) {
  const [header, payload, signature] = value.split('.');
  if (header.length > 1024) return false;
  try {
    const decode = part => JSON.parse(atob(part.replaceAll('-', '+').replaceAll('_', '/')));
    const data = decode(header);
    const claims = decode(payload);
    return claims && typeof claims === 'object' && !Array.isArray(claims) &&
      typeof data?.alg === 'string' && Boolean(data.alg) && (Boolean(signature) || data.alg === 'none');
  } catch {
    return false;
  }
}

function hasEntropy(value) {
  const frequencies = new Map();
  for (const character of value) frequencies.set(character, (frequencies.get(character) ?? 0) + 1);
  let entropy = 0;
  for (const count of frequencies.values()) {
    const ratio = count / value.length;
    entropy -= ratio * Math.log2(ratio);
  }
  return entropy >= 3.5 && /[a-z]/i.test(value) &&
    (/[\d\W]/.test(value) || /[a-z]/.test(value) && /[A-Z]/.test(value));
}

function isIpv4(value) {
  return value.split('.').every(part => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function isIpv6(value) {
  const [address] = value.split('%');
  if (address.split(':').length < 3) return false;
  try {
    new URL(`http://[${address}]/`);
    return true;
  } catch {
    return false;
  }
}

function ibanCandidate(text, match) {
  const length = IBAN_LENGTH[match[0].slice(0, 2).toUpperCase()];
  if (!length) return '';
  const remaining = text.slice(match.index + 4, match.index + length * 2);
  const compact = `[A-Z0-9]{${length - 4}}`;
  const groups = '(?: +[A-Z0-9]{4}){' + Math.floor((length - 4) / 4) + '}';
  const last = (length - 4) % 4;
  const grouped = groups + (last ? ` +[A-Z0-9]{${last}}` : '');
  const suffix = remaining.match(new RegExp(`^(?:${compact}|${grouped})(?![\\p{L}\\p{M}\\p{N}_])`, 'iu'));
  return suffix ? match[0] + suffix[0] : '';
}

/** Return candidate spans in JavaScript UTF-16 offsets. Overlaps are resolved separately. */
export function detect(text, enabledTypes) {
  text = normalizeDetectionText(text);
  const spans = [];
  function add(start, value, type, confidence = 'high') {
    if (!enabledTypes || enabledTypes.has(type)) {
      spans.push({ start, end: start + value.length, type, source: 'regex', confidence });
    }
  }
  function find(pattern, type, validate = () => true) {
    for (const match of text.matchAll(pattern)) {
      if (validate(match[0])) add(match.index, match[0], type);
    }
  }

  if (!enabledTypes || enabledTypes.has('SECRET')) {
    for (const pattern of SECRET_PATTERNS) find(pattern, 'SECRET');
    find(JWT, 'SECRET', isJwt);
    for (const match of text.matchAll(BEARER)) {
      const { token } = match.groups;
      if (hasEntropy(token)) add(match.index + match[0].length - token.length, token, 'SECRET');
    }
    for (const match of text.matchAll(ASSIGNMENT_LABEL)) {
      if (!SECRET_LABEL.test(match[0].replace(/["' \t:=]+$/, ''))) continue;
      ASSIGNMENT_VALUE.lastIndex = match.index + match[0].length;
      const assignment = ASSIGNMENT_VALUE.exec(text);
      if (!assignment) continue;
      const value = assignment[1] ?? assignment[2] ?? assignment[3];
      if (value.length >= 16 && hasEntropy(value)) {
        add(assignment.index + (assignment[3] === undefined ? 1 : 0), value, 'SECRET');
      }
    }
  }
  find(EMAIL, 'EMAIL');
  find(CARD_CANDIDATE, 'CARD', isLuhn);
  find(PHONE, 'PHONE', value => {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 9 && digits.length <= 15 &&
      !/^(\d)\1+$/.test(digits) && !isLuhn(value);
  });
  find(IPV4, 'IP', isIpv4);
  for (const match of text.matchAll(IPV6)) {
    const address = match[0].replace(/\.+$/, '');
    if (!/[\w:]/.test(text[match.index + match[0].length] ?? '') && isIpv6(address)) {
      add(match.index, address, 'IP');
    }
  }
  for (const match of text.matchAll(/(?<![\p{L}\p{M}\p{N}_])[A-Z]{2}\d{2}/giu)) {
    const value = ibanCandidate(text, match);
    if (value && isIban(value)) add(match.index, value, 'IBAN');
  }
  for (const match of text.matchAll(ID)) {
    const type = match[0].length === 12 ? 'CCCD' : 'NATIONAL_ID';
    const explicit = type === 'CCCD' && ID_LABEL.test(text.slice(Math.max(0, match.index - 40), match.index));
    add(match.index, match[0], type, explicit ? 'high' : 'low');
  }
  return spans;
}
