import type {
  AcademicTerm,
  FeeStructureItem,
  Invoice,
  InvoiceInstallment,
  InvoiceItem,
  PaymentTransaction,
  Student
} from '../types';

export const filterTransactionsForStudent = <T extends Pick<PaymentTransaction, 'studentId' | 'gepgControlNumber'>>(
  transactions: T[],
  student: Pick<Student, 'id' | 'gepgControlNumber'>
): T[] => {
  const controlNumber = student.gepgControlNumber?.trim();
  return transactions.filter(transaction =>
    transaction.studentId === student.id
    || (Boolean(controlNumber) && transaction.gepgControlNumber === controlNumber)
  );
};

export const summarizeStudentFeesFromInvoices = (
  student: Student,
  invoices: readonly Invoice[]
): Student => {
  const studentInvoices = invoices.filter(invoice => invoice.studentId === student.id);
  if (!studentInvoices.length) return student;

  const totalFeesInvoiced = studentInvoices.reduce((total, invoice) => total + invoice.amountTzs, 0);
  const totalFeesPaid = studentInvoices.reduce((total, invoice) => total + invoice.paidAmountTzs, 0);
  const balanceDue = Math.max(0, totalFeesInvoiced - totalFeesPaid);
  return {
    ...student,
    totalFeesInvoiced,
    totalFeesPaid,
    balanceDue,
    feeStatus: balanceDue === 0 ? 'Cleared' : totalFeesPaid > 0 ? 'Partial' : 'Arrears'
  };
};

const normalizeClassLevel = (classLevel: string): string =>
  classLevel.trim().toLowerCase().replace(/\s+/g, '');

const classLevelMatches = (left: string, right: string): boolean => {
  const normalizedLeft = normalizeClassLevel(left);
  return normalizedLeft !== '' && normalizedLeft === normalizeClassLevel(right);
};

export const getFeeItemAmountForClass = (
  item: FeeStructureItem,
  classLevel: string
): number => {
  if (item.classLevels?.length && !item.classLevels.some(level => classLevelMatches(level, classLevel))) return 0;
  const classAmountKey = Object.keys(item.classAmountsTzs || {})
    .find(level => classLevelMatches(level, classLevel));
  const classAmount = classAmountKey ? item.classAmountsTzs?.[classAmountKey] : undefined;
  const amount = Number.isFinite(classAmount) ? classAmount : item.amountTzs;
  return Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
};

const isFeeItemApplicableToStudent = (item: FeeStructureItem, student: Student): boolean => {
  if (item.isMandatory === false) return false;
  if (item.classLevels?.length && !item.classLevels.some(level => classLevelMatches(level, student.classLevel))) return false;
  if (item.appliesTo === 'Boarders Only' && student.category !== 'Boarder') return false;
  if (item.appliesTo === 'Day Scholars Only' && student.category !== 'Day Scholar') return false;
  if (item.appliesTo === 'Form 4 & 6 Candidates'
    && !/\b(?:form|standard)\s*(?:4|6)\b/i.test(student.classLevel)) return false;
  return getFeeItemAmountForClass(item, student.classLevel) > 0;
};

const getTermShares = (item: FeeStructureItem, terms: AcademicTerm[]): number[] => {
  let shares = terms.map(term => Number(item.termSplit?.[term.id] ?? term.feeSharePercent ?? 0));
  if (shares.every(share => share <= 0)) shares = terms.map(() => 1);
  const total = shares.reduce((sum, share) => sum + Math.max(0, share), 0);
  return shares.map(share => Math.max(0, share) / total);
};

const allocateAmountAcrossTerms = (amount: number, shares: number[]): number[] => {
  const allocations = shares.map(share => Math.floor(amount * share));
  let remainder = amount - allocations.reduce((sum, value) => sum + value, 0);
  const remainderOrder = shares
    .map((share, index) => ({ index, fraction: amount * share - allocations[index] }))
    .sort((left, right) => right.fraction - left.fraction);
  for (let index = 0; remainder > 0; index += 1, remainder -= 1) {
    allocations[remainderOrder[index % remainderOrder.length].index] += 1;
  }
  return allocations;
};

const parseFeeDueDate = (value: string | undefined, year: number): string => {
  const text = value?.trim() || '';
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

  const monthNames = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
  ];
  const match = text.toLowerCase().match(/(\d{1,2})\s+([a-z]+)/)
    || text.toLowerCase().match(/([a-z]+)\s+(\d{1,2})/);
  if (!match) return '';
  const day = Number(/^\d/.test(match[1]) ? match[1] : match[2]);
  const monthName = /^\d/.test(match[1]) ? match[2] : match[1];
  const monthIndex = monthNames.findIndex(name => name.startsWith(monthName));
  if (monthIndex < 0 || day < 1 || day > 31) return '';
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

const getInvoiceStatus = (
  paidAmountTzs: number,
  balanceTzs: number,
  installments: InvoiceInstallment[],
  today = new Date().toISOString().slice(0, 10)
): Invoice['status'] => {
  if (balanceTzs <= 0) return 'Paid';
  if (installments.some(installment => installment.balanceTzs > 0
    && installment.dueDate
    && installment.dueDate < today)) return 'Overdue';
  return paidAmountTzs > 0 ? 'Partial' : 'Unpaid';
};

export const buildAnnualStudentInvoice = (
  student: Student,
  feeItems: readonly FeeStructureItem[],
  terms: readonly AcademicTerm[],
  year: number,
  options: {
    id?: string;
    invoiceNumber?: string;
    billingKind?: 'automatic' | 'supplemental';
  } = {}
): Invoice | null => {
  if (!terms.length) return null;

  const applicableItems = feeItems.filter(item => isFeeItemApplicableToStudent(item, student));
  if (!applicableItems.length) return null;

  const termAmounts = terms.map(() => 0);
  const invoiceItems: InvoiceItem[] = applicableItems.map(item => {
    const amount = getFeeItemAmountForClass(item, student.classLevel);
    const frequency = item.frequency || 'Annual';
    const shares = getTermShares(item, [...terms]);
    const amounts = frequency === 'Per Term'
      ? terms.map(() => amount)
      : frequency === 'Once-off'
        ? terms.map((_, index) => index === 0 ? amount : 0)
        : allocateAmountAcrossTerms(amount, shares);

    amounts.forEach((value, index) => {
      termAmounts[index] += value;
    });

    return {
      feeItemId: item.id,
      name: item.name,
      description: item.description || item.name,
      amountTzs: amounts.reduce((sum, value) => sum + value, 0),
      termAmountsTzs: Object.fromEntries(terms.map((term, index) => [term.id, amounts[index]]))
    };
  });

  const installments: InvoiceInstallment[] = terms.map((term, index) => ({
    termId: term.id,
    term: term.name,
    dueDate: parseFeeDueDate(term.feeDueDate, year),
    amountTzs: termAmounts[index],
    paidAmountTzs: 0,
    balanceTzs: termAmounts[index]
  }));
  const amountTzs = installments.reduce((sum, installment) => sum + installment.amountTzs, 0);
  if (amountTzs <= 0) return null;

  const id = options.id || `auto_${year}_${student.id}`;
  const invoice: Invoice = {
    id,
    invoiceNumber: options.invoiceNumber
      || `ANNUAL-${year}-${student.admissionNumber}-${student.id.slice(-6).toUpperCase()}`,
    studentId: student.id,
    studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
    admissionNumber: student.admissionNumber,
    classLevel: student.classLevel,
    academicYear: String(year),
    term: `Annual ${year}`,
    dateIssued: new Date().toISOString().slice(0, 10),
    issuedDate: new Date().toISOString().slice(0, 10),
    dueDate: installments.find(installment => installment.dueDate)?.dueDate || '',
    items: invoiceItems,
    amountTzs,
    paidAmountTzs: 0,
    balanceTzs: amountTzs,
    gepgControlNumber: '',
    status: 'Unpaid',
    billingKind: options.billingKind || 'automatic',
    billingYear: year,
    installments
  };
  invoice.status = getInvoiceStatus(0, amountTzs, installments);
  return invoice;
};

export const applyPaymentToInvoice = (
  invoice: Invoice,
  amountTzs: number,
  paidAt = new Date().toISOString().slice(0, 10)
): Invoice => {
  if (!Number.isSafeInteger(amountTzs) || amountTzs <= 0 || amountTzs > invoice.balanceTzs) {
    throw new Error('Payment amount must be a positive whole number no greater than the invoice balance.');
  }

  const paidAmountTzs = invoice.paidAmountTzs + amountTzs;
  const balanceTzs = Math.max(0, invoice.amountTzs - paidAmountTzs);
  let remainingPaid = paidAmountTzs;
  const installments = (invoice.installments || []).map(installment => {
    const installmentPaid = Math.min(installment.amountTzs, remainingPaid);
    remainingPaid -= installmentPaid;
    return {
      ...installment,
      paidAmountTzs: installmentPaid,
      balanceTzs: Math.max(0, installment.amountTzs - installmentPaid)
    };
  });

  return {
    ...invoice,
    paidAmountTzs,
    balanceTzs,
    installments,
    status: getInvoiceStatus(paidAmountTzs, balanceTzs, installments, paidAt)
  };
};

const isInvoiceForYear = (invoice: Invoice, year: number): boolean =>
  invoice.billingYear === year
  || invoice.academicYear === String(year)
  || invoice.term.includes(String(year));

const createSupplementalInvoice = (
  source: Invoice,
  student: Student,
  terms: readonly AcademicTerm[],
  year: number,
  sequence: number,
  itemAmountsByTerm: Map<string, number[]>
): Invoice | null => {
  const items = [...itemAmountsByTerm.entries()]
    .map(([feeItemId, amounts]) => {
      const amountTzs = amounts.reduce((sum, amount) => sum + amount, 0);
      if (amountTzs <= 0) return null;
      const sourceItem = source.items.find(item => item.feeItemId === feeItemId);
      return {
        feeItemId,
        name: sourceItem?.name,
        description: sourceItem?.description || sourceItem?.name || 'Additional fee',
        amountTzs,
        termAmountsTzs: Object.fromEntries(terms.map((term, index) => [term.id, amounts[index] || 0]))
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  if (!items.length) return null;

  const installments = terms.map((term, index) => {
    const amountTzs = items.reduce((sum, item) => sum + (item.termAmountsTzs[term.id] || 0), 0);
    return {
      termId: term.id,
      term: term.name,
      dueDate: parseFeeDueDate(term.feeDueDate, year),
      amountTzs,
      paidAmountTzs: 0,
      balanceTzs: amountTzs
    };
  });
  const amountTzs = installments.reduce((sum, installment) => sum + installment.amountTzs, 0);
  if (amountTzs <= 0) return null;

  const invoiceId = `supp_${year}_${student.id}_${sequence}`;
  const dateIssued = new Date().toISOString().slice(0, 10);
  return {
    ...source,
    id: invoiceId,
    invoiceNumber: `SUPP-${year}-${student.admissionNumber}-${sequence}`,
    studentId: student.id,
    studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
    admissionNumber: student.admissionNumber,
    classLevel: student.classLevel,
    academicYear: String(year),
    term: `Supplemental ${year}`,
    dateIssued,
    issuedDate: dateIssued,
    dueDate: installments.find(installment => installment.dueDate)?.dueDate || '',
    items,
    amountTzs,
    paidAmountTzs: 0,
    balanceTzs: amountTzs,
    status: 'Unpaid',
    billingKind: 'supplemental',
    billingYear: year,
    installments
  };
};

export const reconcileAnnualStudentInvoices = (
  students: readonly Student[],
  feeItems: readonly FeeStructureItem[],
  terms: readonly AcademicTerm[],
  year: number,
  currentInvoices: readonly Invoice[]
): Invoice[] => {
  let reconciledInvoices = [...currentInvoices];

  for (const student of students) {
    if (student.status?.trim().toLowerCase() !== 'active') continue;
    const yearlyInvoices = reconciledInvoices.filter(invoice =>
      invoice.studentId === student.id && isInvoiceForYear(invoice, year));
    if (yearlyInvoices.some(invoice => !invoice.billingKind || invoice.billingKind === 'manual')) continue;

    const desired = buildAnnualStudentInvoice(student, feeItems, terms, year);
    if (!desired) continue;

    const generatedInvoices = yearlyInvoices.filter(invoice =>
      invoice.billingKind === 'automatic' || invoice.billingKind === 'supplemental');
    const automaticInvoice = generatedInvoices.find(invoice => invoice.billingKind === 'automatic');
    const openAutomaticInvoice = automaticInvoice && automaticInvoice.balanceTzs > 0
      ? automaticInvoice
      : undefined;

    if (!generatedInvoices.length) {
      reconciledInvoices = [desired, ...reconciledInvoices];
      continue;
    }

    if (openAutomaticInvoice) {
      if (openAutomaticInvoice.paidAmountTzs <= desired.amountTzs) {
        const recalculated = openAutomaticInvoice.paidAmountTzs > 0
          ? applyPaymentToInvoice(desired, openAutomaticInvoice.paidAmountTzs)
          : desired;
        const updated = {
          ...recalculated,
          id: openAutomaticInvoice.id,
          invoiceNumber: openAutomaticInvoice.invoiceNumber,
          dateIssued: openAutomaticInvoice.dateIssued || openAutomaticInvoice.issuedDate || recalculated.dateIssued,
          issuedDate: openAutomaticInvoice.issuedDate || openAutomaticInvoice.dateIssued || recalculated.issuedDate
        };
        reconciledInvoices = reconciledInvoices.map(invoice =>
          invoice.id === openAutomaticInvoice.id ? updated : invoice);
      }
      continue;
    }

    const billedAmountsByTerm = new Map<string, number[]>();
    for (const invoice of generatedInvoices) {
      for (const item of invoice.items) {
        if (!item.feeItemId) continue;
        const billed = billedAmountsByTerm.get(item.feeItemId) || terms.map(() => 0);
        terms.forEach((term, index) => {
          billed[index] += Number(item.termAmountsTzs?.[term.id] || 0);
        });
        billedAmountsByTerm.set(item.feeItemId, billed);
      }
    }
    const additionalAmounts = new Map<string, number[]>();
    for (const item of desired.items) {
      if (!item.feeItemId) continue;
      const billed = billedAmountsByTerm.get(item.feeItemId) || terms.map(() => 0);
      const additional = terms.map((term, index) => Math.max(
        0,
        Number(item.termAmountsTzs?.[term.id] || 0) - billed[index]
      ));
      if (additional.some(amount => amount > 0)) additionalAmounts.set(item.feeItemId, additional);
    }
    if (!additionalAmounts.size) continue;

    const openSupplement = generatedInvoices.find(invoice =>
      invoice.billingKind === 'supplemental' && invoice.balanceTzs > 0);
    const supplementSequence = generatedInvoices.filter(invoice =>
      invoice.billingKind === 'supplemental').length + (openSupplement ? 0 : 1);
    const supplemental = createSupplementalInvoice(
      desired,
      student,
      terms,
      year,
      Math.max(1, supplementSequence),
      additionalAmounts
    );
    if (!supplemental) continue;
    if (openSupplement && openSupplement.paidAmountTzs <= supplemental.amountTzs) {
      const recalculated = openSupplement.paidAmountTzs > 0
        ? applyPaymentToInvoice(supplemental, openSupplement.paidAmountTzs)
        : supplemental;
      const updated = {
        ...recalculated,
        id: openSupplement.id,
        invoiceNumber: openSupplement.invoiceNumber,
        dateIssued: openSupplement.dateIssued || openSupplement.issuedDate || recalculated.dateIssued,
        issuedDate: openSupplement.issuedDate || openSupplement.dateIssued || recalculated.issuedDate
      };
      reconciledInvoices = reconciledInvoices.map(invoice =>
        invoice.id === openSupplement.id ? updated : invoice);
    } else if (!openSupplement) {
      reconciledInvoices = [supplemental, ...reconciledInvoices];
    }
  }

  return reconciledInvoices;
};
