import assert from 'node:assert/strict';
import test from 'node:test';
import type { AcademicTerm, FeeStructureItem, Student } from '../types';
import {
  applyPaymentToInvoice,
  buildAnnualStudentInvoice,
  filterTransactionsForStudent,
  getFeeItemAmountForClass,
  reconcileAnnualStudentInvoices,
  summarizeStudentFeesFromInvoices
} from './feeBilling';

test('payment history only matches a student id or their non-empty GePG control number', () => {
  const transactions = [
    { id: 'student-match', studentId: 'student-1', gepgControlNumber: '' },
    { id: 'gepg-match', studentId: '', gepgControlNumber: 'GEPG-1' },
    { id: 'other-student', studentId: 'student-2', gepgControlNumber: '' },
    { id: 'unlinked', studentId: '', gepgControlNumber: '' }
  ];

  assert.deepEqual(
    filterTransactionsForStudent(transactions, { id: 'student-1', gepgControlNumber: 'GEPG-1' }).map(item => item.id),
    ['student-match', 'gepg-match']
  );
  assert.deepEqual(
    filterTransactionsForStudent(transactions, { id: 'student-2', gepgControlNumber: '' }).map(item => item.id),
    ['other-student']
  );
});

const terms: AcademicTerm[] = [
  { id: 'term-1', name: 'Term 1', feeSharePercent: 50, feeDueDate: '10 January' },
  { id: 'term-2', name: 'Term 2', feeSharePercent: 30, feeDueDate: '05 May' },
  { id: 'term-3', name: 'Term 3', feeSharePercent: 20, feeDueDate: '01 September' }
];

const student = (overrides: Partial<Student> = {}): Student => ({
  id: 'student-1',
  admissionNumber: 'ADM-001',
  linNumber: '',
  firstName: 'Asha',
  middleName: '',
  lastName: 'Mushi',
  gender: 'Female',
  dob: '',
  classLevel: 'Form 1',
  stream: 'A',
  category: 'Day Scholar',
  avatar: '',
  dateEnrolled: '2026-01-01',
  status: 'Active',
  guardianName: '',
  guardianRelation: '',
  guardianPhone: '',
  guardianEmail: '',
  guardianOccupation: '',
  residentialAddress: '',
  region: '',
  emergencyContact: '',
  currentGpa: 0,
  rankInClass: 0,
  totalStudentsInClass: 0,
  projectedDivision: 'Pending',
  projectedPoints: 0,
  subjects: [],
  attendanceRate: 0,
  daysPresent: 0,
  daysAbsent: 0,
  daysExcused: 0,
  totalFeesInvoiced: 0,
  totalFeesPaid: 0,
  balanceDue: 0,
  feeStatus: 'Pending',
  gepgControlNumber: '',
  conductGrade: 'Pending',
  extracurricular: [],
  headmasterRemarks: '',
  ...overrides
});

const fee = (overrides: Partial<FeeStructureItem> = {}): FeeStructureItem => ({
  id: 'fee-1',
  name: 'Tuition',
  nameSw: 'Ada',
  category: 'Tuition',
  classLevels: ['Form 1'],
  appliesTo: 'Day Scholars Only',
  amountTzs: 1000,
  frequency: 'Annual',
  isMandatory: true,
  termSplit: { 'term-1': 50, 'term-2': 30, 'term-3': 20 },
  description: 'Tuition',
  ...overrides
});

test('student fee totals are recalculated from all linked invoice payments', () => {
  const firstInvoice = buildAnnualStudentInvoice(student(), [fee()], terms, 2026, { id: 'invoice-1' })!;
  const secondInvoice = buildAnnualStudentInvoice(
    student(),
    [fee({ id: 'fee-2', amountTzs: 500 })],
    terms,
    2026,
    { id: 'invoice-2', billingKind: 'supplemental' }
  )!;
  const partiallyPaid = [
    applyPaymentToInvoice(firstInvoice, 250),
    applyPaymentToInvoice(secondInvoice, 300)
  ];

  const partialSummary = summarizeStudentFeesFromInvoices(student(), partiallyPaid);
  assert.equal(partialSummary.totalFeesInvoiced, 1500);
  assert.equal(partialSummary.totalFeesPaid, 550);
  assert.equal(partialSummary.balanceDue, 950);
  assert.equal(partialSummary.feeStatus, 'Partial');

  const fullyPaid = [
    applyPaymentToInvoice(firstInvoice, firstInvoice.amountTzs),
    applyPaymentToInvoice(secondInvoice, secondInvoice.amountTzs)
  ];
  const clearedSummary = summarizeStudentFeesFromInvoices(student(), fullyPaid);
  assert.equal(clearedSummary.totalFeesPaid, 1500);
  assert.equal(clearedSummary.balanceDue, 0);
  assert.equal(clearedSummary.feeStatus, 'Cleared');
});

test('builds per-class annual invoices with annual, per-term, and once-off installment amounts', () => {
  const invoice = buildAnnualStudentInvoice(student(), [
    fee({ classAmountsTzs: { 'Form 1': 1000, 'Form 2': 2000 } }),
    fee({ id: 'fee-2', name: 'Lab', amountTzs: 100, frequency: 'Per Term' }),
    fee({ id: 'fee-3', name: 'Uniform', amountTzs: 50, frequency: 'Once-off' }),
    fee({ id: 'fee-4', name: 'Optional', isMandatory: false, amountTzs: 500 })
  ], terms, 2026);

  assert.ok(invoice);
  assert.equal(invoice.amountTzs, 1350);
  assert.deepEqual(invoice.installments?.map(installment => installment.amountTzs), [650, 400, 300]);
  assert.deepEqual(invoice.installments?.map(installment => installment.dueDate), [
    '2026-01-10', '2026-05-05', '2026-09-01'
  ]);
  assert.equal(invoice.items.some(item => item.name === 'Optional'), false);
});

test('does not invoice students outside the configured class or student category', () => {
  assert.equal(buildAnnualStudentInvoice(student({ classLevel: 'Form 2' }), [fee()], terms, 2026), null);
  assert.equal(buildAnnualStudentInvoice(student({ category: 'Boarder' }), [fee()], terms, 2026), null);
});

test('invoices both boarders and day scholars when a fee applies to all students', () => {
  const allStudentsFee = fee({ appliesTo: 'All' });

  assert.ok(buildAnnualStudentInvoice(student(), [allStudentsFee], terms, 2026));
  assert.ok(buildAnnualStudentInvoice(student({ category: 'Boarder' }), [allStudentsFee], terms, 2026));
});

test('matches class amounts when stored class labels differ only by case or spacing', () => {
  const formOneFee = fee({
    appliesTo: 'All',
    classLevels: ['Form 1'],
    classAmountsTzs: { 'Form 1': 1_000_000 }
  });
  const formOneStudent = student({ classLevel: 'form1' });

  assert.equal(getFeeItemAmountForClass(formOneFee, formOneStudent.classLevel), 1_000_000);
  assert.equal(buildAnnualStudentInvoice(formOneStudent, [formOneFee], terms, 2026)?.amountTzs, 1_000_000);
});

test('applies payments to the earliest term installment and updates invoice status', () => {
  const invoice = buildAnnualStudentInvoice(student(), [fee()], terms, 2026);
  assert.ok(invoice);

  const partial = applyPaymentToInvoice(invoice, 600, '2026-01-05');
  assert.equal(partial.paidAmountTzs, 600);
  assert.equal(partial.balanceTzs, 400);
  assert.deepEqual(partial.installments?.map(installment => installment.paidAmountTzs), [500, 100, 0]);
  assert.equal(partial.status, 'Partial');

  const paid = applyPaymentToInvoice(partial, 400, '2026-02-01');
  assert.equal(paid.balanceTzs, 0);
  assert.equal(paid.status, 'Paid');
});

test('updates open annual invoices without losing recorded payments', () => {
  const initial = buildAnnualStudentInvoice(student(), [fee()], terms, 2026);
  assert.ok(initial);
  const partiallyPaid = applyPaymentToInvoice(initial, 200, '2026-01-05');
  const updated = reconcileAnnualStudentInvoices(
    [student()],
    [fee({ amountTzs: 1500 })],
    terms,
    2026,
    [partiallyPaid]
  );

  assert.equal(updated.length, 1);
  assert.equal(updated[0].amountTzs, 1500);
  assert.equal(updated[0].paidAmountTzs, 200);
  assert.equal(updated[0].balanceTzs, 1300);
});

test('adds an idempotent supplemental invoice when new fees follow a paid annual invoice', () => {
  const initial = buildAnnualStudentInvoice(student(), [fee()], terms, 2026);
  assert.ok(initial);
  const paid = applyPaymentToInvoice(initial, initial.amountTzs, '2026-01-05');
  const expandedFees = [fee(), fee({ id: 'fee-2', name: 'Laboratory', amountTzs: 500 })];
  const firstReconciliation = reconcileAnnualStudentInvoices([student()], expandedFees, terms, 2026, [paid]);
  const secondReconciliation = reconcileAnnualStudentInvoices([student()], expandedFees, terms, 2026, firstReconciliation);

  assert.equal(firstReconciliation.length, 2);
  assert.equal(firstReconciliation.find(invoice => invoice.billingKind === 'supplemental')?.amountTzs, 500);
  assert.equal(secondReconciliation.length, 2);
});

test('preserves current-year manual invoices instead of generating duplicates', () => {
  const manualInvoice = {
    ...buildAnnualStudentInvoice(student(), [fee()], terms, 2026)!,
    id: 'manual-invoice',
    invoiceNumber: 'MANUAL-1',
    billingKind: undefined
  };
  const reconciled = reconcileAnnualStudentInvoices([student()], [fee()], terms, 2026, [manualInvoice]);
  assert.deepEqual(reconciled, [manualInvoice]);
});
