import { createHmac, timingSafeEqual } from 'node:crypto';

export const verifyHmacSha256Signature = (
  rawBody: Buffer,
  signature: string,
  secret: string
): boolean => {
  if (!secret || !/^[\da-f]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(signature, 'hex');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
};
