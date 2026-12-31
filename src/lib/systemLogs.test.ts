import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeOperationalError } from './systemLogs.ts';

test('operational error summaries redact credentials and personal contact details', () => {
  const summary = sanitizeOperationalError(
    'Request failed for person@example.org: Bearer abc.def; api_key=secret123; phone +255 712 345 678'
  );
  assert.equal(summary.includes('person@example.org'), false);
  assert.equal(summary.includes('abc.def'), false);
  assert.equal(summary.includes('secret123'), false);
  assert.equal(summary.includes('712 345 678'), false);
  assert.match(summary, /\[redacted email\]/);
  assert.match(summary, /Bearer \[redacted\]/);
});

test('operational error summaries are bounded and non-empty', () => {
  assert.equal(sanitizeOperationalError('   '), 'No error detail was provided.');
  assert.equal(sanitizeOperationalError('x'.repeat(700)).length, 500);
});
