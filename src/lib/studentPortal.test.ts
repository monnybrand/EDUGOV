import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPortalInitialPassword,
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

test('initial portal password is normalized surname followed by enrollment year', () => {
  assert.equal(buildPortalInitialPassword('Chitalilo', '2026-03-01'), 'chitalilo2026');
  assert.equal(buildPortalInitialPassword('Möshí Bakari', '2024-01-15'), 'moshibakari2024');
  assert.equal(buildPortalInitialPassword('Li', '2026-03-01'), 'li2026');
  assert.equal(buildPortalInitialPassword('', '2026-03-01'), '');
  assert.equal(buildPortalInitialPassword('Chitalilo', ''), '');
});
