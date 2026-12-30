import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSystemOwnerRole } from './platformAccess.ts';

test('grants platform-owner access only from the trusted app metadata role', () => {
  assert.equal(hasSystemOwnerRole({ role: 'system_owner' }), true);
  assert.equal(hasSystemOwnerRole({ user_metadata: { role: 'system_owner' } }), false);
  assert.equal(hasSystemOwnerRole({ role: 'admin' }), false);
  assert.equal(hasSystemOwnerRole({}), false);
  assert.equal(hasSystemOwnerRole(null), false);
});
