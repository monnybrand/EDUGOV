export const formatSmsProviderError = (result: unknown, fallback: string): string => {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return fallback;
  const record = result as Record<string, unknown>;
  const baseMessage = [record.error, record.message].find(value => typeof value === 'string' && value.trim());
  const details = typeof record.details === 'string' ? record.details.trim() : '';
  const provider = typeof record.provider === 'string' && record.provider.trim() ? record.provider : 'SMS provider';
  const providerStatus = Number.isInteger(record.providerHttpStatus)
    ? `${provider} HTTP ${record.providerHttpStatus}`
    : '';
  return [...new Set([baseMessage || fallback, details, providerStatus].filter(value => typeof value === 'string' && value.trim()))]
    .join(' — ');
};
