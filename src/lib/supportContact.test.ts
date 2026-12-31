import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SUPPORT_CONTACT,
  hasSupportContactMethod,
  parseSupportContactSettings
} from './supportContact';

test('parses valid support details and normalizes WhatsApp numbers', () => {
  const parsed = parseSupportContactSettings({
    organizationName: 'TSMS Help',
    email: ' help@example.org ',
    phone: '+255 712 345 678',
    whatsapp: '+255 (712) 345-678',
    website: 'https://example.org/help',
    officeHours: 'Monday to Friday'
  });

  assert.ok(parsed);
  assert.deepEqual(parsed, {
    organizationName: 'TSMS Help',
    email: 'help@example.org',
    phone: '+255 712 345 678',
    whatsapp: '255712345678',
    website: 'https://example.org/help',
    officeHours: 'Monday to Friday'
  });
  assert.equal(hasSupportContactMethod(parsed), true);
});

test('rejects invalid addresses and unsafe website protocols', () => {
  const base = { ...DEFAULT_SUPPORT_CONTACT, email: 'help@example.org' };
  assert.equal(parseSupportContactSettings({ ...base, website: 'javascript:alert(1)' }), undefined);
  assert.equal(parseSupportContactSettings({ ...base, email: 'not-an-email' }), undefined);
  assert.equal(parseSupportContactSettings({ ...base, email: 'help?subject=other@example.org' }), undefined);
  assert.equal(parseSupportContactSettings({ ...base, phone: '123' }), undefined);
});

test('allows an unconfigured contact record but recognizes that it has no contact method', () => {
  const parsed = parseSupportContactSettings(DEFAULT_SUPPORT_CONTACT);
  assert.ok(parsed);
  assert.equal(hasSupportContactMethod(parsed), false);
});
