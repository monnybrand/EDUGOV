import type { SchoolInfo } from '../types';

export interface SchoolRegistrationValidationError {
  step: 1 | 2 | 3;
  message: string;
}

export const validateSchoolRegistration = (
  profile: SchoolInfo
): SchoolRegistrationValidationError | undefined => {
  if (profile.name.trim().length < 2 || profile.name.trim().length > 150) {
    return { step: 1, message: 'Enter a school name between 2 and 150 characters.' };
  }
  if (!profile.regNumber.trim() || profile.regNumber.trim().length > 50) {
    return { step: 1, message: 'Enter a Ministry registration number (up to 50 characters).' };
  }
  if (!profile.examinationCentreNo.trim() || profile.examinationCentreNo.trim().length > 50) {
    return { step: 1, message: 'Enter an examination centre number (up to 50 characters).' };
  }
  if (!profile.availableSubjects?.length) {
    return { step: 1, message: 'Choose at least one subject your school offers.' };
  }
  if (!profile.district.trim() || profile.district.trim().length > 100) {
    return { step: 2, message: 'Enter a district name (up to 100 characters).' };
  }
  if (!profile.postalAddress.trim() || profile.postalAddress.trim().length > 200) {
    return { step: 2, message: 'Enter a postal address or physical location (up to 200 characters).' };
  }
  if (profile.headOfSchool.trim().length < 2 || profile.headOfSchool.trim().length > 100) {
    return { step: 3, message: 'Enter the head of school’s name between 2 and 100 characters.' };
  }

  const phone = profile.headPhone.trim();
  const phoneDigits = phone.replace(/\D/g, '');
  if (!/^\+?[0-9][0-9 ()-]*$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    return { step: 3, message: 'Enter a valid phone number with 7 to 15 digits.' };
  }
  const email = profile.headEmail.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { step: 3, message: 'Enter a valid official email address.' };
  }
  return undefined;
};
