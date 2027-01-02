import assert from 'node:assert/strict';
import test from 'node:test';
import { getTanzaniaCombinationSubjects, isTanzaniaCombinationSubject, isTanzaniaFormFourClass } from './tanzaniaEducation.ts';

test('Tanzanian Form 5 PCM students are assigned their core and combination subjects', () => {
  assert.deepEqual(getTanzaniaCombinationSubjects('PCM'), [
    'General Studies',
    'Basic Applied Mathematics',
    'Physics',
    'Chemistry',
    'Advanced Mathematics'
  ]);
  assert.deepEqual(getTanzaniaCombinationSubjects('pcm'), getTanzaniaCombinationSubjects('PCM'));
  assert.equal(isTanzaniaCombinationSubject('PCM', 'Physics'), true);
  assert.equal(isTanzaniaCombinationSubject('PCM', 'Biology'), false);
});

test('unknown or custom combinations do not claim a standard subject list', () => {
  assert.deepEqual(getTanzaniaCombinationSubjects('Custom'), []);
});

test('Form 4-only reports do not match other student class levels', () => {
  assert.equal(isTanzaniaFormFourClass('Form 4'), true);
  assert.equal(isTanzaniaFormFourClass('Form 4 Science'), true);
  assert.equal(isTanzaniaFormFourClass('Form 5'), false);
  assert.equal(isTanzaniaFormFourClass('Standard 4'), false);
});
