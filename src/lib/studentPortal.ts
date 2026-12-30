export const normalizePortalText = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);

export const buildPortalInternalEmail = (uniqueId: string): string =>
  `portal-${uniqueId.toLowerCase()}@portal.edugov.local`;

export const buildPortalUsername = (
  firstName: string,
  suffix?: number
): string => {
  const namePart = normalizePortalText(firstName) || 'student';
  const suffixPart = Number.isSafeInteger(suffix) && (suffix || 0) > 1 ? `-${suffix}` : '';
  return `${namePart}${suffixPart}`.slice(0, 48);
};
