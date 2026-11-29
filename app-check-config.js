export function selectAppCheckDebugToken(configToken, query) {
  if (typeof configToken === 'string' && configToken.trim()) return configToken.trim();
  return new URLSearchParams(query).get('debug') === '1' ? true : undefined;
}
