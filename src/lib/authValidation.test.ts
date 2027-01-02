import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidEmailAddress, validateSchoolAccountRegistration, validateSignInCredentials } from './authValidation.ts';
import { filterPersonNameInput, isValidNonFutureDate, isValidPersonName, isValidPhoneNumber } from './formValidation.ts';

test('person names accept ASCII letters and spaces only', () => {
  assert.equal(isValidPersonName('Sophia K Mtui'), true);
  assert.equal(isValidPersonName('Asha Mary'), true);
  assert.equal(isValidPersonName('Asha2 Mwinyi'), false);
  assert.equal(isValidPersonName('Asha-Mwinyi'), false);
  assert.equal(isValidPersonName('José Muñoz'), false);
  assert.equal(isValidPersonName('Asha\tMwinyi'), false);
  assert.equal(isValidPersonName('Asha\u00a0Mwinyi'), false);
  assert.equal(isValidPersonName('', true), true);
  assert.equal(filterPersonNameInput('Asha2 M@winyi'), 'Asha M winyi');
});

test('phone numbers, dates, and optional administrator fields are validated', () => {
  assert.equal(isValidPhoneNumber('+255 712 345 678'), true);
  assert.equal(isValidPhoneNumber('0712abc'), false);
  assert.equal(isValidPhoneNumber('', true), true);
  assert.equal(isValidNonFutureDate('2000-02-29'), true);
  assert.equal(isValidNonFutureDate('2027-02-30'), false);
  assert.equal(isValidNonFutureDate('2999-01-01'), false);
});

test('email and school account registration fields are validated', () => {
  assert.equal(isValidEmailAddress(' owner@school.co.tz '), true);
  assert.equal(isValidEmailAddress('owner@school'), false);
  assert.match(validateSchoolAccountRegistration('', 'owner@school.co.tz', 'password123', 'School') || '', /administrator name/i);
  assert.match(validateSchoolAccountRegistration('Admin2 Name', 'owner@school.co.tz', 'password123', 'School') || '', /administrator name/i);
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
