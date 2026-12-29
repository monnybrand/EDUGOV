import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSmsProviderRequest, extractSmsProviderError, missingSmsCredentials } from './smsProvider.ts';
import { formatSmsProviderError } from './smsProviderUi.ts';

test('extracts readable messages from Meseji rejection response shapes', () => {
  assert.equal(extractSmsProviderError({ message: 'Sender ID is not approved.' }), 'Sender ID is not approved.');
  assert.equal(
    extractSmsProviderError({ error: { code: 'INVALID_KEY', message: 'API key is invalid.' } }),
    'API key is invalid.; INVALID_KEY'
  );
  assert.equal(
    extractSmsProviderError({ errors: [{ detail: 'Insufficient balance.' }] }),
    'Insufficient balance.'
  );
  assert.equal(extractSmsProviderError({ status: 'failed' }), undefined);
});

test('builds the provider-specific Meseji request', () => {
  const request = buildSmsProviderRequest(
    'meseji',
    { apiKey: 'key' },
    'SCHOOL',
    'Hello',
    ['255712345678']
  );
  assert.equal(request.url, 'https://meseji.co.tz/api/v1/sms/send');
  assert.equal(request.headers['x-api-key'], 'key');
  assert.deepEqual(JSON.parse(request.body), {
    sender_id: 'SCHOOL',
    message: 'Hello',
    contacts: '255712345678'
  });
});

test("builds Beem and Africa's Talking requests with their required authentication and body formats", () => {
  const beem = buildSmsProviderRequest(
    'beem',
    { apiKey: 'beem-key', apiSecret: 'beem-secret' },
    'SCHOOL',
    'Hello',
    ['255712345678']
  );
  assert.equal(
    Buffer.from(beem.headers.Authorization.replace('Basic ', ''), 'base64').toString(),
    'beem-key:beem-secret'
  );
  assert.equal(JSON.parse(beem.body).recipients[0].dest_addr, '255712345678');

  const africasTalking = buildSmsProviderRequest(
    'africas_talking',
    { apiKey: 'at-key', username: 'school' },
    'SCHOOL',
    'Hello',
    ['255712345678']
  );
  assert.equal(africasTalking.headers.apiKey, 'at-key');
  assert.equal(new URLSearchParams(africasTalking.body).get('username'), 'school');
  assert.equal(new URLSearchParams(africasTalking.body).get('to'), '255712345678');
});

test('builds Twilio single-recipient requests using E.164 destinations', () => {
  const request = buildSmsProviderRequest(
    'twilio',
    { accountSid: `AC${'a'.repeat(32)}`, authToken: 'token' },
    '+15551234567',
    'Hello',
    ['255712345678']
  );
  assert.match(request.url, /\/Accounts\/ACa{32}\/Messages\.json$/);
  assert.equal(new URLSearchParams(request.body).get('To'), '+255712345678');
  assert.equal(new URLSearchParams(request.body).get('From'), '+15551234567');
  assert.throws(
    () => buildSmsProviderRequest('twilio', { accountSid: `AC${'a'.repeat(32)}`, authToken: 'token' }, 'From', 'Hello', ['255...', '255...']),
    /one recipient/
  );
});

test('requires provider-specific credentials before activation', () => {
  assert.deepEqual(missingSmsCredentials('meseji', {}), ['apiKey']);
  assert.deepEqual(missingSmsCredentials('beem', { apiKey: 'key' }), ['apiSecret']);
  assert.deepEqual(missingSmsCredentials('africas_talking', { apiKey: 'key' }), ['username']);
  assert.deepEqual(missingSmsCredentials('twilio', { accountSid: 'sid' }), ['authToken']);
});

test('formats provider details and status for client-side error notifications', () => {
  assert.equal(
    formatSmsProviderError({
      error: 'SMS provider rejected the request.',
      details: 'Sender ID is not approved.',
      provider: 'Beem Africa',
      providerHttpStatus: 400
    }, 'SMS could not be sent.'),
    'SMS provider rejected the request. — Sender ID is not approved. — Beem Africa HTTP 400'
  );
  assert.equal(formatSmsProviderError(null, 'SMS could not be sent.'), 'SMS could not be sent.');
});
