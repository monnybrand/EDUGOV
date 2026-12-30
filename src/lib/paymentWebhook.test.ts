import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { verifyHmacSha256Signature } from './paymentWebhook.ts';

test('accepts a matching HMAC-SHA256 signature and rejects missing or invalid signatures', () => {
  const rawBody = Buffer.from('{"reference":"fee_test","status":"paid"}');
  const secret = 'configured-webhook-secret';
  const signature = createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyHmacSha256Signature(rawBody, signature, secret), true);
  assert.equal(verifyHmacSha256Signature(rawBody, signature, ''), false);
  assert.equal(verifyHmacSha256Signature(rawBody, '', secret), false);
  assert.equal(verifyHmacSha256Signature(rawBody, 'a'.repeat(64), secret), false);
  assert.equal(verifyHmacSha256Signature(Buffer.from('different body'), signature, secret), false);
});
