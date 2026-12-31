import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSmsProviderRequest, classifySmsSubmission, extractSmsProviderError, isSmsProvider, missingSmsCredentials, newHopeSmsAccepted } from './smsProvider.ts';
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
  assert.equal(extractSmsProviderError({ detail: 'Insufficient credits.' }), 'Insufficient credits.');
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

test('builds the DARSMS integration request from its documented API format', () => {
  const request = buildSmsProviderRequest(
    'darsms',
    { apiKey: 'darsms-key' },
    'SCHOOL',
    'Hello',
    ['255712345678', '255754321987']
  );

  assert.equal(request.url, 'https://dev.darsms.co.tz/api/v1/integrations/sms/send');
  assert.equal(request.headers['X-API-Key'], 'darsms-key');
  assert.deepEqual(JSON.parse(request.body), {
    senderId: 'SCHOOL',
    to: ['255712345678', '255754321987'],
    message: 'Hello'
  });
});

test("builds Africa's Talking requests with its required authentication and body format", () => {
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

test('builds NewHope requests with its required two-part authentication and E.164 recipient', () => {
  const request = buildSmsProviderRequest(
    'newhope',
    { apiKey: 'api-key', secretKey: 'secret-key' },
    'SCHOOL',
    'Hello',
    ['255712345678']
  );
  assert.equal(request.url, 'https://sms.newhope.co.tz/v1/sms/send/');
  assert.equal(request.headers.Authorization, 'ApiKey api-key:secret-key');
  assert.deepEqual(JSON.parse(request.body), {
    recipient: '+255712345678',
    message: 'Hello',
    sender_id: 'SCHOOL'
  });
  assert.throws(
    () => buildSmsProviderRequest('newhope', { apiKey: 'key', secretKey: 'secret' }, 'TOO-LONG-SENDER', 'Hello', ['255712345678']),
    /11 characters/
  );
  assert.throws(
    () => buildSmsProviderRequest('newhope', { apiKey: 'key', secretKey: 'secret' }, 'SCHOOL', 'Hello', ['255712345678', '255754321987']),
    /one recipient/
  );
});

test('requires both NewHope API credentials and confirms only documented accepted responses', () => {
  assert.deepEqual(missingSmsCredentials('newhope', {}), ['apiKey', 'secretKey']);
  assert.deepEqual(missingSmsCredentials('newhope', { apiKey: 'key' }), ['secretKey']);
  assert.equal(newHopeSmsAccepted({ id: 'message-id', status: 'sent' }, 201), true);
  assert.equal(newHopeSmsAccepted({ id: 'message-id', status: 'failed' }, 201), false);
  assert.equal(newHopeSmsAccepted({ id: 'message-id', status: 'sent' }, 200), false);
  assert.equal(newHopeSmsAccepted({ status: 'sent' }, 201), false);
});

test('requires provider-specific credentials before activation', () => {
  assert.deepEqual(missingSmsCredentials('meseji', {}), ['apiKey']);
  assert.deepEqual(missingSmsCredentials('darsms', {}), ['apiKey']);
  assert.deepEqual(missingSmsCredentials('africas_talking', { apiKey: 'key' }), ['username']);
  assert.deepEqual(missingSmsCredentials('twilio', { accountSid: 'sid' }), ['authToken']);
});

test('recognizes DARSMS as a supported SMS provider', () => {
  assert.equal(isSmsProvider('darsms'), true);
  assert.equal(isSmsProvider('newhope'), true);
});

test('only releases quota for confirmed failed recipients', () => {
  assert.deepEqual(classifySmsSubmission(0, 2, 0), {
    status: 'failed',
    quotaReleasableFailures: 2
  });
  assert.deepEqual(classifySmsSubmission(1, 1, 0), {
    status: 'partial',
    quotaReleasableFailures: 1
  });
  assert.deepEqual(classifySmsSubmission(0, 0, 1), {
    status: 'unknown',
    quotaReleasableFailures: 0
  });
});

test('rejects Beem as an unsupported SMS provider', () => {
  assert.equal(isSmsProvider('beem'), false);
});

test('formats provider details and status for client-side error notifications', () => {
  assert.equal(
    formatSmsProviderError({
      error: 'Meseji rejected the request.',
      details: 'Sender ID is not approved.',
      provider: 'Meseji',
      providerHttpStatus: 400
    }, 'SMS could not be sent.'),
    'Meseji rejected the request. — Sender ID is not approved. — Meseji HTTP 400'
  );
  assert.equal(formatSmsProviderError(null, 'SMS could not be sent.'), 'SMS could not be sent.');
});
