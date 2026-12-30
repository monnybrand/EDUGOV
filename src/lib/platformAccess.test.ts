import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSystemOwnerRole, requiresPortalPasswordChange } from './platformAccess.ts';

test('grants platform-owner access only from the trusted app metadata role', () => {
  assert.equal(hasSystemOwnerRole({ role: 'system_owner' }), true);
  assert.equal(hasSystemOwnerRole({ user_metadata: { role: 'system_owner' } }), false);
  assert.equal(hasSystemOwnerRole({ role: 'admin' }), false);
  assert.equal(hasSystemOwnerRole({}), false);
  assert.equal(hasSystemOwnerRole(null), false);
});

test('requires portal password change only when set in trusted app metadata', () => {
  assert.equal(requiresPortalPasswordChange({ portal_password_change_required: true }), true);
  assert.equal(requiresPortalPasswordChange({ portal_password_change_required: false }), false);
  assert.equal(requiresPortalPasswordChange({ user_metadata: { portal_password_change_required: true } }), false);
  assert.equal(requiresPortalPasswordChange(null), false);
});
