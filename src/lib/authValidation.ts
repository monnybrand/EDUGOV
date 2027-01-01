import { isValidPersonName } from './formValidation';

export const isValidEmailAddress = (value: string): boolean => {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

export const validateSchoolAccountRegistration = (
  fullName: string,
  email: string,
  password: string,
  schoolName: string
): string | undefined => {
  if (!isValidPersonName(fullName)) {
    return 'Enter a valid administrator name using letters, spaces, apostrophes, periods, or hyphens.';
  }
  if (schoolName.trim().length < 2 || schoolName.trim().length > 150) {
    return 'Enter a school name between 2 and 150 characters.';
  }
  if (!isValidEmailAddress(email)) return 'Enter a valid email address.';
  if (password.length < 8 || password.length > 128) {
    return 'Password must contain 8 to 128 characters.';
  }
  return undefined;
};

export const validateSignInCredentials = (identifier: string, password: string): string | undefined => {
  const value = identifier.trim();
  if (!value) return 'Enter your email or portal username.';
  if (value.includes('@') && !isValidEmailAddress(value)) return 'Enter a valid email address.';
  if (!password) return 'Enter your password.';
  if (password.length > 128) return 'Password must contain 128 characters or fewer.';
  return undefined;
};
