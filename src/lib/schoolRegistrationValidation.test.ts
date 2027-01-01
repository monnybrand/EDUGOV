import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_SCHOOL } from '../data/initialData.ts';
import { validateSchoolRegistration } from './schoolRegistrationValidation.ts';

test('school profile validation reports the first incomplete step', () => {
  const validProfile = {
    ...INITIAL_SCHOOL,
    name: 'Example School',
    regNumber: 'REG-123',
    examinationCentreNo: 'S.3821',
    availableSubjects: ['Mathematics'],
    district: 'Kinondoni',
    postalAddress: 'P.O. Box 123',
    headOfSchool: 'Example Principal',
    headPhone: '+255 712 345 678',
    headEmail: 'principal@example.co.tz'
  };
  assert.equal(validateSchoolRegistration({ ...validProfile, name: '' })?.step, 1);
  assert.equal(validateSchoolRegistration({ ...validProfile, district: '' })?.step, 2);
  assert.equal(validateSchoolRegistration({ ...validProfile, headEmail: 'not-an-email' })?.step, 3);
  assert.equal(validateSchoolRegistration({ ...validProfile, headOfSchool: 'Principal 2' })?.step, 3);
});

test('school profile accepts complete details and rejects malformed phone numbers', () => {
  const profile = {
    ...INITIAL_SCHOOL,
    name: 'Example School',
    regNumber: 'REG-123',
    examinationCentreNo: 'S.3821',
    availableSubjects: ['Mathematics'],
    district: 'Kinondoni',
    postalAddress: 'P.O. Box 123',
    headOfSchool: 'Example Principal',
    headPhone: '+255 712 345 678',
    headEmail: 'principal@example.co.tz'
  };
  assert.equal(validateSchoolRegistration(profile), undefined);
  assert.match(validateSchoolRegistration({ ...profile, headPhone: 'not a number' })?.message || '', /valid phone/i);
});
