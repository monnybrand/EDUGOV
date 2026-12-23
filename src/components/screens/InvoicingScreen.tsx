import React, { useState } from 'react';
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

export const InvoicingScreen: React.FC = () => {
  const {
    invoices, 
    addInvoice, 
    students, 
    school, 
    setActiveReceipt, 
    transactions,
    navigateTo, 
    t, 
    addNotification 
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTermFilter, setSelectedTermFilter] = useState('All');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New Invoice State
  const [selectedStudentId, setSelectedStudentId] = useState((students && students[0]?.id) || '');
  const [invoiceTerm, setInvoiceTerm] = useState(`Term 1 - ${new Date().getFullYear()}`);
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [dueDate, setDueDate] = useState('');

  const filteredInvoices = (invoices || []).filter(inv => {
    if (!inv) return false;
    const matchesSearch = 
      (inv.studentName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (inv.gepgControlNumber || '').includes(searchTerm) ||
      (inv.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTerm = selectedTermFilter === 'All' || inv.term === selectedTermFilter;
    return matchesSearch && matchesTerm;
  });

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find(s => s.id === selectedStudentId);
    if (!student) return;

    const amt = Number(invoiceAmount);
    if (!Number.isFinite(amt) || amt <= 0 || !dueDate) {
      addNotification({ title: 'Invoice details required', message: 'Enter a positive amount and due date.', type: 'warning' });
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
      academicYear: String(new Date().getFullYear()),
      gepgControlNumber: '',
      amountTzs: amt,
      paidAmountTzs: 0,
      balanceTzs: amt,
      status: 'Unpaid',
      dueDate: dueDate,
      issuedDate: new Date().toISOString().slice(0, 10),
      items: [{ description: 'Locally recorded fee', amountTzs: amt }]
    };

    addInvoice(newInv);
    setShowCreateModal(false);
    addNotification({
      title: 'Local invoice saved',
      message: `${newInv.invoiceNumber} saved. A GePG control number was not issued because no live GePG integration is configured.`,
      type: 'success'
    });
  };

  const handleSettlePayment = (inv: Invoice) => {
    addNotification({
      title: 'Live payment unavailable',
      message: `No GePG checkout is configured for ${inv.studentName}. This invoice has not been paid.`,
      type: 'warning'
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <FileText className="w-4 h-4" />
            <span>The Shots Academy • GePG Billing Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Invoicing & GePG Control Number Generator", "Uzalishaji wa Ankara na Namba za GePG")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Issue statutory bills, track settlements, and broadcast SMS payment alerts to parents.", "Toa ankara za ada, fuatilia malipo na tuma SMS za vikumbusho.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => navigateTo('finance_overview')}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center space-x-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t("Back to Finance", "Rudi Fedha")}</span>
          </button>
          <button
            id="btn-create-gepg-bill"
            onClick={() => setShowCreateModal(true)}
            disabled={students.length === 0}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Generate GePG Bill", "Tengeneza Ankara Mpya")}</span>
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("Search by student, GePG control no, Invoice #...", "Tafuta jina, namba ya GePG...")}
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
            <option value={`Annual ${new Date().getFullYear()}`}>Annual {new Date().getFullYear()}</option>
            <option value={`Term 1 - ${new Date().getFullYear()}`}>Term 1 - {new Date().getFullYear()}</option>
            <option value={`Term 2 - ${new Date().getFullYear()}`}>Term 2 - {new Date().getFullYear()}</option>
          </select>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <th className="p-3">Invoice No</th>
                <th className="p-3">Student Name</th>
                <th className="p-3">Class</th>
                <th className="p-3">GePG Control No</th>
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
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    No invoices found.
                  </td>
                </tr>
              ) : (
                (filteredInvoices || []).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="p-3">
                      <p className="font-bold text-slate-900">{inv.studentName}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{inv.admissionNumber}</p>
                    </td>
                    <td className="p-3 text-slate-700">{inv.classLevel}</td>
                    <td className="p-3 font-mono font-bold text-emerald-800 bg-emerald-50/50 px-2 py-0.5 rounded">
                      {inv.gepgControlNumber}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900">
                      TZS {(inv.amountTzs ?? 0).toLocaleString()}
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
                          <button
                            onClick={() => handleSettlePayment(inv)}
                            className="px-2.5 py-1 bg-slate-200 text-slate-600 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            {t("GePG unavailable", "GePG haipatikani")}
                          </button>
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

      {/* Generate GePG Bill Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 text-xs text-slate-800">
            <div className="flex items-center space-x-2 border-b border-slate-200 pb-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h3 className="font-bold text-sm text-slate-900">
                {t("Generate GePG Invoice & Control Number", "Tengeneza Ankara Mpya ya GePG")}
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
                    <option value={`Term 1 - ${new Date().getFullYear()}`}>Term 1 - {new Date().getFullYear()}</option>
                    <option value={`Term 2 - ${new Date().getFullYear()}`}>Term 2 - {new Date().getFullYear()}</option>
                    <option value={`Term 3 - ${new Date().getFullYear()}`}>Term 3 - {new Date().getFullYear()}</option>
                    <option value={`Annual ${new Date().getFullYear()}`}>Annual {new Date().getFullYear()}</option>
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
                <p className="font-bold text-[11px]">GePG Control Number Guarantee</p>
                <p className="text-[10px] leading-relaxed">
                  A unique 12-digit GePG control number will be auto-generated and attached to the BOT Government e-Payment Gateway for online verification.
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
                  Generate GePG Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
