import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePortalTemporaryPassword } from './portalCredentials';

test('generates distinct 8-character URL-safe temporary portal passwords', () => {
  const first = generatePortalTemporaryPassword();
  const second = generatePortalTemporaryPassword();

  assert.match(first, /^[A-Za-z0-9_-]{8}$/);
  assert.match(second, /^[A-Za-z0-9_-]{8}$/);
  assert.notEqual(first, second);
});
