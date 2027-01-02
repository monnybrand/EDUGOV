const personNamePattern = /^[A-Za-z]+(?: [A-Za-z]+)*$/;

export const filterPersonNameInput = (value: string): string =>
  value.replace(/[^A-Za-z ]/g, ' ').replace(/\s{2,}/g, ' ');

export const isValidPersonName = (value: string, optional = false): boolean => {
  const trimmed = value.trim();
  if (!trimmed) return optional;
  if (!/^[A-Za-z ]+$/.test(value)) return false;
  const normalized = trimmed.replace(/ +/g, ' ');
  if (normalized.length < 2 || normalized.length > 100) return false;
  return personNamePattern.test(normalized);
};

export const isValidPhoneNumber = (value: string, optional = false): boolean => {
  const phone = value.trim();
  if (!phone) return optional;
  const digits = phone.replace(/\D/g, '');
  return /^\+?[0-9][0-9 ()-]*$/.test(phone) && digits.length >= 7 && digits.length <= 15;
};

export const isValidNonFutureDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime())
    && date.toISOString().slice(0, 10) === value
    && value <= new Date().toISOString().slice(0, 10);
};
