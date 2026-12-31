import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidEmailAddress, validateSchoolAccountRegistration, validateSignInCredentials } from './authValidation.ts';

test('email and school account registration fields are validated', () => {
  assert.equal(isValidEmailAddress(' owner@school.co.tz '), true);
  assert.equal(isValidEmailAddress('owner@school'), false);
  assert.match(validateSchoolAccountRegistration('', 'owner@school.co.tz', 'password123', 'School') || '', /administrator name/i);
  assert.match(validateSchoolAccountRegistration('School Admin', 'bad-email', 'password123', 'School') || '', /valid email/i);
  assert.match(validateSchoolAccountRegistration('School Admin', 'owner@school.co.tz', 'short', 'School') || '', /8 to 128/i);
  assert.equal(validateSchoolAccountRegistration('School Admin', 'owner@school.co.tz', 'password123', 'Example School'), undefined);
});

test('sign-in accepts portal usernames and rejects missing or malformed credentials', () => {
  assert.equal(validateSignInCredentials('std2', 'password123'), undefined);
  assert.match(validateSignInCredentials('', 'password123') || '', /email or portal username/i);
  assert.match(validateSignInCredentials('owner@bad', 'password123') || '', /valid email/i);
  assert.match(validateSignInCredentials('owner@school.co.tz', '') || '', /password/i);
});
