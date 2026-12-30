import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPortalInternalEmail,
  buildPortalUsername,
  normalizePortalText
} from './studentPortal';

test('portal username uses the student first name with a collision suffix when needed', () => {
  assert.equal(normalizePortalText('Möshí Bakari'), 'moshi-bakari');
  assert.equal(buildPortalUsername('Haymon'), 'haymon');
  assert.equal(buildPortalUsername('Haymon', 2), 'haymon-2');
  assert.equal(buildPortalUsername(''), 'student');
});

test('portal auth emails remain unique independently of first-name usernames', () => {
  assert.notEqual(
    buildPortalInternalEmail('10000000-0000-4000-8000-000000000001'),
    buildPortalInternalEmail('10000000-0000-4000-8000-000000000002')
  );
});
