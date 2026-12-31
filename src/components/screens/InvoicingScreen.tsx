import React, { useEffect, useMemo, useState } from 'react';
import { 
  FileText, 
  Plus, 
  Send, 
  DollarSign, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ArrowLeft, 
  Search, 
  Filter, 
  ShieldCheck,
  CreditCard,
  Printer
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Invoice } from '../../types';
import { apiFetch } from '../../lib/api';
import { getAcademicTerms } from '../../lib/schoolSettings';
import { hasSchoolEntitlement } from '../../lib/packages';

export const InvoicingScreen: React.FC = () => {
  const {
    invoices, 
    addInvoice, 
    recordPayment,
    students, 
    school, 
    setActiveReceipt, 
    transactions,
    navigateTo, 
    t, 
    addNotification,
    currentUser
  } = useApp();
  const isStudentPortalUser = currentUser?.role === 'student' || currentUser?.role === 'parent';
  const canManageInvoices = ['owner', 'admin', 'bursar'].includes(currentUser?.role || '');
  const canPayOnline = hasSchoolEntitlement(school, school.createdAt, 'onlinePayments');
  const portalStudentId = isStudentPortalUser ? currentUser?.studentId || '' : '';
  const academicTerms = getAcademicTerms(school.academicTerms);
  const currentYear = new Date().getFullYear();
  const fallbackInvoiceTerm = `${academicTerms[0]?.name || 'Academic Term'} - ${currentYear}`;
  const invoiceTermOptions = useMemo(
    () => academicTerms.map(term => `${term.name} - ${currentYear}`),
    [academicTerms, currentYear]
  );
  const termFilterOptions = [...new Set([
    `Annual ${currentYear}`,
    ...invoiceTermOptions,
    ...(invoices || []).map(invoice => invoice.term)
  ])];

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTermFilter, setSelectedTermFilter] = useState('All');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Bank Transfer' | 'Mobile Money'>('Cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  // New Invoice State
  const [selectedStudentId, setSelectedStudentId] = useState((students && students[0]?.id) || '');
  const [invoiceTerm, setInvoiceTerm] = useState(invoiceTermOptions[0] || fallbackInvoiceTerm);
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [dueDate, setDueDate] = useState('');

  useEffect(() => {
    if (!invoiceTermOptions.includes(invoiceTerm)) {
      setInvoiceTerm(invoiceTermOptions[0] || fallbackInvoiceTerm);
    }
  }, [fallbackInvoiceTerm, invoiceTerm, invoiceTermOptions]);

  const filteredInvoices = (invoices || []).filter(inv => {
    if (!inv) return false;
    if (isStudentPortalUser && (!portalStudentId || inv.studentId !== portalStudentId)) return false;
    const matchesSearch = 
      (inv.studentName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (inv.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTerm = selectedTermFilter === 'All' || inv.term === selectedTermFilter;
    return matchesSearch && matchesTerm;
  });
  const portalStudent = isStudentPortalUser
    ? students.find(student => student.id === portalStudentId)
    : undefined;
  const portalTotals = filteredInvoices.length
    ? filteredInvoices.reduce(
        (totals, invoice) => ({
          invoiced: totals.invoiced + invoice.amountTzs,
          paid: totals.paid + invoice.paidAmountTzs,
          balance: totals.balance + invoice.balanceTzs
        }),
        { invoiced: 0, paid: 0, balance: 0 }
      )
    : {
        invoiced: portalStudent?.totalFeesInvoiced || 0,
        paid: portalStudent?.totalFeesPaid || 0,
        balance: portalStudent?.balanceDue || 0
      };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageInvoices) return;
    const student = students.find(s => s.id === selectedStudentId);
    if (!student) return;

    const amt = Number(invoiceAmount);
    if (!Number.isSafeInteger(amt) || amt <= 0 || !dueDate) {
      addNotification({ title: 'Invoice details required', message: 'Enter a positive whole TZS amount and due date.', type: 'warning' });
      return;
    }

    const newInv: Invoice = {
      id: `inv_${Date.now()}`,
      invoiceNumber: `LOCAL-INV-${Date.now()}`,
      studentId: student.id,
      studentName: `${student.firstName} ${student.middleName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      classLevel: student.classLevel,
      term: invoiceTerm,
      academicYear: String(currentYear),
      gepgControlNumber: '',
      amountTzs: amt,
      paidAmountTzs: 0,
      balanceTzs: amt,
      status: 'Unpaid',
      billingKind: 'manual',
      dueDate: dueDate,
      issuedDate: new Date().toISOString().slice(0, 10),
      items: [{ description: 'Locally recorded fee', amountTzs: amt }]
    };

    addInvoice(newInv);
    setShowCreateModal(false);
    addNotification({
      title: 'Invoice saved',
      message: `${newInv.invoiceNumber} was saved to the school records.`,
      type: 'success'
    });
  };

  const handleSettlePayment = async (inv: Invoice) => {
    if (isStudentPortalUser && (!portalStudentId || inv.studentId !== portalStudentId)) {
      addNotification({
        title: 'Invoice unavailable',
        message: 'You can only pay invoices linked to your student portal account.',
        type: 'error'
      });
      return;
    }
    if (!canPayOnline) {
      addNotification({
        title: 'Online payment unavailable',
        message: 'Online fee payment is not included in the school’s current package. Please contact the school office.',
        type: 'warning'
      });
      return;
    }
    try {
      const response = await apiFetch('/api/payments/fee-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: school.id,
          invoiceId: inv.id
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Payment could not start.');
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }
      addNotification({
        title: 'Payment request created',
        message: data.message || `Payment of TZS ${(inv.balanceTzs || 0).toLocaleString()} is pending.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment unavailable',
        message: error instanceof Error ? error.message : 'The school payment provider is not configured.',
        type: 'warning'
      });
    }
  };

  const handleRecordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManageInvoices) return;
    if (!paymentInvoice) return;
    const amountTzs = Number(paymentAmount);
    if (!Number.isSafeInteger(amountTzs) || amountTzs <= 0 || amountTzs > paymentInvoice.balanceTzs) {
      addNotification({
        title: 'Invalid payment amount',
        message: 'Enter a positive whole amount no greater than the invoice balance.',
        type: 'warning'
      });
      return;
    }

    setIsRecordingPayment(true);
    try {
      const transaction = await recordPayment({
        invoiceId: paymentInvoice.id,
        studentId: paymentInvoice.studentId,
        studentName: paymentInvoice.studentName,
        admissionNumber: paymentInvoice.admissionNumber,
        classLevel: paymentInvoice.classLevel,
        amountTzs,
        paymentMethod,
        transactionReference: paymentReference.trim(),
        gepgControlNumber: paymentInvoice.gepgControlNumber || '',
        date: new Date().toISOString().slice(0, 10),
        payerName: payerName.trim() || paymentInvoice.studentName,
        payerPhone: payerPhone.trim(),
        status: 'Verified',
        collectedBy: '',
        remarks: ''
      });
      setActiveReceipt(transaction);
      setPaymentInvoice(null);
      setPaymentAmount('');
      setPaymentReference('');
      setPayerName('');
      setPayerPhone('');
      addNotification({
        title: 'Payment recorded',
        message: `${transaction.receiptNumber} was issued for TZS ${amountTzs.toLocaleString()}.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment not recorded',
        message: error instanceof Error ? error.message : 'The payment could not be saved.',
        type: 'error'
      });
    } finally {
      setIsRecordingPayment(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <FileText className="w-4 h-4" />
            <span>{school.name || 'School'} • Billing & Invoicing</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Student Invoicing", "Ankara za Wanafunzi")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Issue bills, track settlements, and send SMS payment reminders to guardians.", "Toa ankara za ada, fuatilia malipo na tuma vikumbusho kwa walezi.")}
          </p>
        </div>

        {canManageInvoices && <div className="flex items-center space-x-2">
          <button
            onClick={() => navigateTo('finance_overview')}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t("Back to Finance", "Rudi Fedha")}</span>
          </button>
          <button
            id="btn-create-invoice"
            onClick={() => setShowCreateModal(true)}
            disabled={students.length === 0}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Create Invoice", "Tengeneza Ankara")}</span>
          </button>
        </div>}
      </div>

      {isStudentPortalUser && !canPayOnline && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          You can view your invoices here. Online fee payment is not included in the school’s current package; please contact the school office to arrange payment.
        </div>
      )}
      {isStudentPortalUser && !portalStudentId && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          This portal account is not linked to a student record. Please contact the school administrator.
        </div>
      )}
      {isStudentPortalUser && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: t('Total invoiced', 'Jumla ya Ankara'), amount: portalTotals.invoiced },
            { label: t('Amount paid', 'Kiasi Kilicholipwa'), amount: portalTotals.paid },
            { label: t('Balance due', 'Baki la Kulipa'), amount: portalTotals.balance }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 text-center">
              <p className="text-xs font-semibold text-slate-500">{item.label}</p>
              <p className="mt-1 font-mono text-lg font-black text-slate-900">TZS {item.amount.toLocaleString()}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search and Filters */}
      {!isStudentPortalUser && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("Search by student or invoice number...", "Tafuta jina au namba ya ankara...")}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <select
            value={selectedTermFilter}
            onChange={(e) => setSelectedTermFilter(e.target.value)}
            className="p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:outline-none"
          >
            <option value="All">All Academic Terms</option>
            {termFilterOptions.map(term => <option key={term} value={term}>{term}</option>)}
          </select>
        </div>
        </div>
      )}

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <th className="p-3">Invoice No</th>
                {!isStudentPortalUser && <th className="p-3">Student Name</th>}
                {!isStudentPortalUser && <th className="p-3">Class</th>}
                <th className="p-3 text-right">Invoiced (TZS)</th>
                <th className="p-3 text-right">Paid (TZS)</th>
                <th className="p-3 text-right">Balance Due</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={isStudentPortalUser ? 6 : 8} className="p-8 text-center text-slate-400">
                    {isStudentPortalUser
                      ? portalStudent?.balanceDue
                        ? 'Your account shows an outstanding balance, but no payable invoice is available yet. Contact the school office.'
                        : 'No invoices are currently available. The student record must be active, and a mandatory fee with a positive amount must match the student’s class and category. Please ask the bursar to check the fee setup.'
                      : 'No invoices found.'}
                  </td>
                </tr>
              ) : (
                (filteredInvoices || []).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                    {!isStudentPortalUser && <td className="p-3">
                      <p className="font-bold text-slate-900">{inv.studentName}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{inv.admissionNumber}</p>
                    </td>}
                    {!isStudentPortalUser && <td className="p-3 text-slate-700">{inv.classLevel}</td>}
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      TZS {(inv.amountTzs ?? 0).toLocaleString()}
                      {inv.installments?.length ? (
                        <div className="mt-1 space-y-0.5 text-left text-[10px] font-normal text-slate-500">
                          {inv.installments.map(installment => (
                            <p key={installment.termId}>
                              {installment.term}: TZS {installment.amountTzs.toLocaleString()}
                              {' • Paid TZS '}{installment.paidAmountTzs.toLocaleString()}
                              {installment.dueDate ? ` • Due ${installment.dueDate}` : ''}
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td className="p-3 text-right font-mono font-semibold text-emerald-700">
                      TZS {(inv.paidAmountTzs ?? 0).toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-rose-700">
                      {(inv.balanceTzs ?? 0) === 0 ? 'TZS 0' : `TZS ${(inv.balanceTzs ?? 0).toLocaleString()}`}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        inv.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' :
                        inv.status === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end space-x-1.5">
                        {inv.balanceTzs > 0 ? (
                          <>
                            {canManageInvoices && <button
                              onClick={() => {
                                setPaymentInvoice(inv);
                                setPaymentAmount(String(inv.balanceTzs));
                              }}
                              className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg font-bold text-[11px] transition-colors"
                            >
                              {t("Record Payment", "Ingiza Malipo")}
                            </button>}
                            {(canManageInvoices || isStudentPortalUser) && canPayOnline && <button
                              onClick={() => handleSettlePayment(inv)}
                              className="px-2.5 py-1 bg-slate-200 text-slate-600 rounded-lg font-bold text-[11px] transition-colors"
                            >
                              {t("Online Checkout", "Lipa Mtandaoni")}
                            </button>}
                          </>
                        ) : (
                          <button
                            onClick={() => {
                              const payment = transactions.find(transaction => transaction.invoiceId === inv.id);
                              if (payment) setActiveReceipt(payment);
                              else addNotification({ title: 'Receipt unavailable', message: 'No payment transaction is recorded for this invoice.', type: 'warning' });
                            }}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold text-[11px] transition-colors"
                          >
                            {t("Receipt", "Stakabadhi")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 text-xs text-slate-800">
            <div className="flex items-center space-x-2 border-b border-slate-200 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h3 className="font-bold text-sm text-slate-900">
                {t("Create Student Invoice", "Tengeneza Ankara ya Mwanafunzi")}
              </h3>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t("Select Student", "Chagua Mwanafunzi")}</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  required
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
                >
                  {(students || []).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.firstName} {s.lastName} ({s.admissionNumber} - {s.classLevel})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t("Term / Billing Period", "Kipindi cha Muhula")}</label>
                  <select
                    value={invoiceTerm}
                    onChange={(e) => setInvoiceTerm(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none"
                  >
                    {invoiceTermOptions.map(term => <option key={term} value={term}>{term}</option>)}
                    <option value={`Annual ${currentYear}`}>Annual {currentYear}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t("Due Date", "Tarehe ya Mwisho")}</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t("Invoice Amount (TZS)", "Kiasi cha Ankara (TZS)")}</label>
                <input
                  type="number"
                  value={invoiceAmount}
                  onChange={(e) => setInvoiceAmount(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono font-bold text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 space-y-1">
                <p className="font-bold text-[11px]">School Invoice Record</p>
                <p className="text-[10px] leading-relaxed">
                  The invoice is saved under the selected student and can be settled by recording an actual payment.
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg shadow-sm"
                >
                  Create Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {paymentInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-800 shadow-2xl">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="font-bold text-sm text-slate-900">{t('Record School Payment', 'Rekodi Malipo ya Shule')}</h3>
              <p className="mt-1 text-slate-500">
                {paymentInvoice.studentName} • Balance: TZS {paymentInvoice.balanceTzs.toLocaleString()}
              </p>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <label className="block font-semibold text-slate-700">
                {t('Amount (TZS)', 'Kiasi (TZS)')}
                <input
                  type="number"
                  min="1"
                  max={paymentInvoice.balanceTzs}
                  step="1"
                  required
                  value={paymentAmount}
                  onChange={event => setPaymentAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 font-mono text-slate-900"
                />
              </label>
              <label className="block font-semibold text-slate-700">
                {t('Payment method', 'Njia ya malipo')}
                <select
                  value={paymentMethod}
                  onChange={event => setPaymentMethod(event.target.value as typeof paymentMethod)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900"
                >
                  <option value="Cash">{t('Cash', 'Taslimu')}</option>
                  <option value="Bank Transfer">{t('Bank', 'Benki')}</option>
                  <option value="Mobile Money">{t('Mobile Money', 'Pesa kwa Simu')}</option>
                </select>
              </label>
              <label className="block font-semibold text-slate-700">
                {t('Payment reference (optional)', 'Namba ya muamala (si lazima)')}
                <input value={paymentReference} onChange={event => setPaymentReference(event.target.value)} maxLength={120}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-slate-700">
                  {t('Payer name', 'Jina la mlipaji')}
                  <input value={payerName} onChange={event => setPayerName(event.target.value)} maxLength={120}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900" />
                </label>
                <label className="block font-semibold text-slate-700">
                  {t('Payer phone', 'Simu ya mlipaji')}
                  <input value={payerPhone} onChange={event => setPayerPhone(event.target.value)} maxLength={40}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setPaymentInvoice(null)}
                  className="rounded-lg bg-slate-100 px-3.5 py-1.5 font-semibold text-slate-700">
                  {t('Cancel', 'Ghairi')}
                </button>
                <button type="submit" disabled={isRecordingPayment}
                  className="rounded-lg bg-emerald-700 px-4 py-1.5 font-bold text-white disabled:opacity-50">
                  {isRecordingPayment ? t('Saving…', 'Inahifadhi…') : t('Save and issue receipt', 'Hifadhi na toa risiti')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
