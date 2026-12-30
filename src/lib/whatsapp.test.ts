import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWhatsAppTemplateRequest, type WhatsAppGatewayConfig } from './whatsapp.ts';

const config: WhatsAppGatewayConfig = {
  phoneNumberId: '123456789012345',
  businessAccountId: '987654321098765',
  accessToken: 'secret-token',
  templateName: 'school_notice',
  templateLanguage: 'en_US'
};

test('builds a Meta template request with school and message parameters', () => {
  const request = buildWhatsAppTemplateRequest(config, '255712345678', 'Example Academy', 'School closes at noon.');
  const body = JSON.parse(request.body);

  assert.equal(request.url, 'https://graph.facebook.com/v23.0/123456789012345/messages');
  assert.equal(request.headers.Authorization, 'Bearer secret-token');
  assert.deepEqual(body.template.components[0].parameters, [
    { type: 'text', text: 'Example Academy' },
    { type: 'text', text: 'School closes at noon.' }
  ]);
  assert.equal(body.to, '255712345678');
  assert.equal(body.template.name, 'school_notice');
  assert.equal(body.template.language.code, 'en_US');
});

test('rejects invalid Meta identifiers and unnormalized recipients', () => {
  assert.throws(
    () => buildWhatsAppTemplateRequest({ ...config, phoneNumberId: '123abc' }, '255712345678', 'School', 'Message'),
    /phone number ID/
  );
  assert.throws(
    () => buildWhatsAppTemplateRequest(config, '+255712345678', 'School', 'Message'),
    /normalized Tanzania/
  );
});
