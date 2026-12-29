import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSmsProviderError } from './smsProvider.ts';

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
