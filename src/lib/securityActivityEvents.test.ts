import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicSecurityEvent, getSchoolSecurityEvent } from './securityActivityEvents.ts';

test('security activity accepts only fixed event types and safe summaries', () => {
  assert.equal(getSchoolSecurityEvent('password_changed')?.action, 'Password changed');
  assert.equal(getSchoolSecurityEvent('admin_override'), undefined);
  assert.match(getPublicSecurityEvent('failed_sign_in')?.summary || '', /No account identifier or credentials/i);
  assert.equal(getPublicSecurityEvent('arbitrary_event'), undefined);
});
