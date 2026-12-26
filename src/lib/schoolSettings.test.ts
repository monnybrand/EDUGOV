import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateEqualTermShares,
  buildAssessmentChoices,
  buildFeeTermSplit,
  createSchoolIdentifier,
  getAcademicTerms
} from './schoolSettings.ts';
import type { AcademicTerm } from '../types/index.ts';

const customTerms: AcademicTerm[] = [
  { id: 'semester-a', name: 'Semester A', feeSharePercent: 60 },
  { id: 'semester-b', name: 'Semester B', feeSharePercent: 40 }
];

test('custom academic terms drive assessment names and fee installment shares', () => {
  assert.deepEqual(getAcademicTerms(customTerms), customTerms);
  assert.equal(buildAssessmentChoices(customTerms, 2027)[0].term, 'Semester A');
  assert.deepEqual(buildFeeTermSplit(customTerms), { 'semester-a': 60, 'semester-b': 40 });
});

test('equal installment allocation totals 100 percent without losing remainder', () => {
  const shares = allocateEqualTermShares(6);
  assert.deepEqual(shares, [17, 17, 17, 17, 16, 16]);
  assert.equal(shares.reduce((total, share) => total + share, 0), 100);
});

test('school identifiers normalize prefixes and avoid existing IDs', () => {
  const identifiers = ['SCH-2027-AAAAAAAAAAAA', 'SCH-2027-BBBBBBBBBBBB'];
  const generated = createSchoolIdentifier(
    ' sch ',
    true,
    identifiers,
    new Date('2027-05-10T00:00:00.000Z'),
    (() => {
      const candidates = ['AAAAAAAAAAAA', 'CCCCCCCCCCCC'];
      return () => candidates.shift() || 'DDDDDDDDDDDD';
    })()
  );

  assert.equal(generated, 'SCH-2027-CCCCCCCCCCCC');
});

test('school identifier generation rejects an empty prefix', () => {
  assert.throws(() => createSchoolIdentifier(' -- ', false, [], new Date(), () => 'AAAAAAAAAAAA'), /valid ID prefix/i);
});
