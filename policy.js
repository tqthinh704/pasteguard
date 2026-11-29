export const ENTITY_TYPES = Object.freeze({
  SECRET: 'Credential',
  EMAIL: 'Email',
  PHONE: 'Phone',
  CARD: 'Payment card',
  IBAN: 'IBAN',
  IP: 'IP address',
  CCCD: 'Vietnamese CCCD',
  NATIONAL_ID: 'Possible national ID',
  PERSON: 'Person',
  ADDRESS: 'Street address',
  PROJECT: 'Internal project',
  CUSTOMER: 'Customer',
});

export const NANO_TYPES = Object.freeze(['PERSON', 'ADDRESS', 'PROJECT', 'CUSTOMER']);
export const DEFAULT_POLICY = Object.freeze({
  cloudModel: 'gemini-3.5-flash-lite',
  maxInputLength: 6000,
  enabledTypes: Object.freeze(Object.keys(ENTITY_TYPES)),
});
export const REMOTE_DEFAULTS = Object.freeze({
  pasteguard_cloud_model: DEFAULT_POLICY.cloudModel,
  pasteguard_max_input_length: DEFAULT_POLICY.maxInputLength,
  pasteguard_enabled_entity_types: DEFAULT_POLICY.enabledTypes.join(','),
});

export function normalizePolicy(values = {}) {
  const model = String(values.pasteguard_cloud_model ?? '').trim();
  const length = Number(values.pasteguard_max_input_length);
  const rawTypes = String(values.pasteguard_enabled_entity_types ?? '').trim();
  const requested = rawTypes.split(',').map(type => type.trim().toUpperCase()).filter(Boolean);
  const validTypes = requested.length > 0 && requested.every(type => Object.hasOwn(ENTITY_TYPES, type));
  return {
    cloudModel: /^gemini-[a-z0-9][a-z0-9.-]{0,78}$/i.test(model) ? model : DEFAULT_POLICY.cloudModel,
    maxInputLength: Number.isSafeInteger(length) && length >= 100 && length <= 12000
      ? length : DEFAULT_POLICY.maxInputLength,
    enabledTypes: validTypes ? [...new Set(requested)] : [...DEFAULT_POLICY.enabledTypes],
  };
}
