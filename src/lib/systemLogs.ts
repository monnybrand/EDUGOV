export const sanitizeOperationalError = (value: string): string => {
  const sanitized = value
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    .replace(/\b(password|passphrase|token|secret|api[_-]?key|authorization)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;&]+)/gi, '$1$2[redacted]')
    .replace(/([?&](?:access_token|token|key|secret|password)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/https?:\/\/[^\s/:@]+:[^\s/@]+@/gi, 'https://[redacted]@')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted email]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[redacted number]')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, 500);
  return sanitized || 'No error detail was provided.';
};
