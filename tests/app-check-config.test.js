import assert from 'node:assert/strict';
import test from 'node:test';
import { selectAppCheckDebugToken } from '../app-check-config.js';

test('a configured App Check token enables debug mode and takes priority over the URL', () => {
  assert.equal(selectAppCheckDebugToken('demo-token', ''), 'demo-token');
  assert.equal(selectAppCheckDebugToken('demo-token', '?debug=1'), 'demo-token');
});

test('debug=1 requests a browser-generated token when no token is configured', () => {
  assert.equal(selectAppCheckDebugToken(undefined, '?other=1&debug=1'), true);
  assert.equal(selectAppCheckDebugToken('  ', '?debug=1'), true);
  assert.equal(selectAppCheckDebugToken(true, '?debug=1'), true);
});

test('ordinary URLs and other debug values leave Enterprise attestation active', () => {
  for (const query of ['', '?debug', '?debug=0', '?debug=true', '?other=debug%3D1']) {
    assert.equal(selectAppCheckDebugToken(undefined, query), undefined);
  }
  assert.equal(selectAppCheckDebugToken(' ', ''), undefined);
  assert.equal(selectAppCheckDebugToken(true, ''), undefined);
});
