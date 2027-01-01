import type { SchoolInfo } from '../types';
import { isValidEmailAddress } from './authValidation';
import { isValidPersonName, isValidPhoneNumber } from './formValidation';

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
  if (!isValidPersonName(profile.headOfSchool)) {
    return { step: 3, message: 'Enter a valid head of school name using letters, spaces, apostrophes, periods, or hyphens.' };
  }

  if (!isValidPhoneNumber(profile.headPhone)) {
    return { step: 3, message: 'Enter a valid phone number with 7 to 15 digits.' };
  }
  if (!isValidEmailAddress(profile.headEmail)) {
    return { step: 3, message: 'Enter a valid official email address.' };
  }
  return undefined;
};
