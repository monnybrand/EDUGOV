const messageFields = ['message', 'description', 'detail', 'error_description', 'error', 'errors', 'code'];

const collectProviderMessages = (value: unknown, depth = 0): string[] => {
  if (depth > 4) return [];
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap(item => collectProviderMessages(item, depth + 1));
  if (!value || typeof value !== 'object') return [];

  const record = value as Record<string, unknown>;
  return messageFields.flatMap(field => collectProviderMessages(record[field], depth + 1));
};

export const extractSmsProviderError = (body: unknown): string | undefined => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
  const record = body as Record<string, unknown>;
  const messages = [...new Set([
    ...collectProviderMessages(record.message),
    ...collectProviderMessages(record.error_description),
    ...collectProviderMessages(record.error),
    ...collectProviderMessages(record.details),
    ...collectProviderMessages(record.errors),
    ...collectProviderMessages(record.data),
    ...collectProviderMessages(record.result)
  ])];
  return messages.length ? messages.join('; ').slice(0, 600) : undefined;
};
