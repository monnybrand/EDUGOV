export const normalizePortalText = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

export const generateTemporaryPassword = (): string => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const random = new Uint32Array(16);
  crypto.getRandomValues(random);
  return `Portal-${Array.from(random, value => alphabet[value % alphabet.length]).join('')}-9`;
};

export const buildPortalInternalEmail = (uniqueId: string): string =>
  `portal-${uniqueId.toLowerCase()}@portal.edugov.local`;

export const buildPortalUsername = (
  surname: string,
  admissionNumber: string,
  schoolId: string,
  nonce: string
): string => {
  const namePart = normalizePortalText(surname) || normalizePortalText(admissionNumber) || 'student';
  const schoolPart = normalizePortalText(schoolId).slice(0, 8) || 'school';
  const noncePart = normalizePortalText(nonce).replace(/-/g, '').slice(0, 6) || 'portal';
  return `${namePart}-${schoolPart}-${noncePart}`.slice(0, 48);
};
