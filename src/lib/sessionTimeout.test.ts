import assert from 'node:assert/strict';
import test from 'node:test';
import { getInactivityStatus, SESSION_IDLE_TIMEOUT_MS, SESSION_WARNING_LEAD_MS } from './sessionTimeout.ts';

test('inactivity warning begins one minute before expiry and expiry is exact', () => {
  const lastActivityAt = 1_000_000;

  assert.deepEqual(
    getInactivityStatus(lastActivityAt, lastActivityAt + SESSION_IDLE_TIMEOUT_MS - SESSION_WARNING_LEAD_MS - 1),
    { warning: false, expired: false }
  );
  assert.deepEqual(
    getInactivityStatus(lastActivityAt, lastActivityAt + SESSION_IDLE_TIMEOUT_MS - SESSION_WARNING_LEAD_MS),
    { warning: true, expired: false }
  );
  assert.deepEqual(
    getInactivityStatus(lastActivityAt, lastActivityAt + SESSION_IDLE_TIMEOUT_MS),
    { warning: false, expired: true }
  );
});
