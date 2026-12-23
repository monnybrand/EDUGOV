import React, { useState } from 'react';
import { 
  DollarSign, 
  TrendingUp, 
  CreditCard, 
  FileText, 
  Plus, 
  Download, 
  ExternalLink, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Filter,
  ShieldCheck
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { Transaction } from '../../types';

export const FinanceOverviewScreen: React.FC = () => {
  const { transactions, students, school, navigateTo, setActiveReceipt, t } = useApp();

  const [channelFilter, setChannelFilter] = useState('All');

  const totalInvoiced = students.reduce((sum, student) => sum + student.totalFeesInvoiced, 0);
  const totalCollected = students.reduce((sum, student) => sum + student.totalFeesPaid, 0);
  const outstandingBalance = students.reduce((sum, student) => sum + student.balanceDue, 0);
  const collectionRate = totalInvoiced ? (totalCollected / totalInvoiced * 100).toFixed(1) : '0.0';
  const verifiedTransactions = transactions.filter(transaction => transaction.status === 'Verified');
  const verifiedCount = verifiedTransactions.length;
  const settlementRate = transactions.length ? (verifiedCount / transactions.length * 100).toFixed(1) : '0.0';
  const channelColors: Record<string, string> = {
    'GePG Direct': '#059669',
    'M-Pesa / Tigo Pesa': '#0284c7',
    'CRDB Bank SimBanking': '#16a34a',
    'NMB Direct': '#d97706',
    'Other': '#64748b'
  };
  const channelFor = (method: string) => {
    const normalized = method.toLowerCase();
    if (normalized.includes('gepg')) return 'GePG Direct';
    if (normalized.includes('mpesa') || normalized.includes('tigo') || normalized.includes('airtel')) return 'M-Pesa / Tigo Pesa';
    if (normalized.includes('crdb')) return 'CRDB Bank SimBanking';
    if (normalized.includes('nmb')) return 'NMB Direct';
    return 'Other';
  };
  const channelCounts = verifiedTransactions.reduce<Record<string, number>>((counts, transaction) => {
    const channel = channelFor(transaction.paymentMethod);
    counts[channel] = (counts[channel] || 0) + 1;
    return counts;
  }, {});
  const paymentChannelData = Object.entries(channelColors)
    .map(([name, color]) => ({ name, color, value: verifiedCount ? Math.round((channelCounts[name] || 0) / verifiedCount * 100) : 0 }))
    .filter(channel => channel.value > 0);
  const monthlyCollections = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - 5 + index);
    const amount = verifiedTransactions.reduce((sum, transaction) => {
      const transactionDate = new Date(transaction.date.replace(' ', 'T'));
      return transactionDate.getFullYear() === date.getFullYear() && transactionDate.getMonth() === date.getMonth()
        ? sum + transaction.amountTzs
        : sum;
    }, 0);
    return { month: date.toLocaleString('en', { month: 'short' }), amount: Math.round(amount / 100000) / 10 };
  });

  const filteredTxns = (transactions || []).filter(txn => {
    if (!txn) return false;
    if (channelFilter === 'All') return true;
    return (txn.paymentMethod || '').toLowerCase().includes(channelFilter.toLowerCase());
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <DollarSign className="w-4 h-4" />
            <span>The Shots Academy • Bursar & Treasury Management</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Finance & GePG Revenue Overview", "Usimamizi wa Fedha na GePG")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Direct integration with Government e-Payment Gateway (GePG) & Ministry Revenue reconciliation.", "Muhtasari wa makusanyo ya ada, ankara na GePG.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => navigateTo('fee_structure')}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            {t("Fee Structure", "Muundo wa Ada")}
          </button>
          <button
            id="btn-generate-invoices"
            onClick={() => navigateTo('invoicing')}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Invoicing & GePG Bills", "Ankara za GePG")}</span>
          </button>
        </div>
      </div>

      {/* Top 4 Financial Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">{t("Total Annual Invoiced", "Jumla ya Ada")}</span>
            <span className="p-2 bg-slate-100 rounded-xl text-slate-700">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 font-mono mt-2">
            TZS {totalInvoiced.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{students.length} student records</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">{t("Total Collected", "Kiasi Kilicholipwa")}</span>
            <span className="p-2 bg-emerald-100 rounded-xl text-emerald-700">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-emerald-800 font-mono mt-2">
            TZS {totalCollected.toLocaleString()}
          </p>
          <div className="flex items-center space-x-1 text-[11px] text-emerald-700 font-bold mt-1">
            <span>{collectionRate}% collection rate</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase">{t("Outstanding Arrears", "Baki ya Ada")}</span>
            <span className="p-2 bg-amber-100 rounded-xl text-amber-700">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-amber-900 font-mono mt-2">
            TZS {outstandingBalance.toLocaleString()}
          </p>
          <p className="text-[11px] text-amber-700 font-semibold mt-1">{totalInvoiced ? (outstandingBalance / totalInvoiced * 100).toFixed(1) : '0.0'}% uncollected balance</p>
        </div>

        <div className="bg-gradient-to-br from-emerald-950 to-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-400 uppercase">GePG Settlement Rate</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-xl sm:text-2xl font-black font-mono text-emerald-300 mt-2">
            {settlementRate}%
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Verified local transactions</p>
        </div>
      </div>

      {/* Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Collection Bar Chart (7 Cols) */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                {t("Monthly Revenue Inflow (TZS Millions)", "Mwenendo wa Makusanyo kwa Mwezi (Mamilioni TZS)")}
              </h3>
              <p className="text-xs text-slate-500">2025 Academic Year Collections</p>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md">
              Peak: Jan (480M)
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyCollections} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip 
                  formatter={(val: any) => [`TZS ${val} Million`, 'Collected']}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="amount" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Channel Breakdown Pie (5 Cols) */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-1">
              {t("Payment Channels Breakdown", "Njia za Malipo")}
            </h3>
            <p className="text-xs text-slate-500 mb-2">Dominant GePG mobile & banking channels</p>

            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentChannelData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={65}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {paymentChannelData.map((entry, index) => (
                      <Cell key={`pay-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(val: any) => [`${val}% of total`, 'Share']}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {paymentChannelData.map((item, i) => (
              <div key={i} className="flex items-center justify-between p-1.5 rounded hover:bg-slate-50">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="font-semibold text-slate-700">{item.name}</span>
                </div>
                <span className="font-bold text-slate-900 font-mono">{item.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Reconciled Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">
              {t("Recent GePG Reconciled Transactions", "Malipo ya Karibuni ya GePG")}
            </h3>
            <p className="text-xs text-slate-500">Click any transaction row to generate official printable receipt</p>
          </div>

          <div className="flex items-center space-x-2 text-xs">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="p-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold focus:outline-none"
            >
              <option value="All">All Channels</option>
              <option value="GePG">GePG Gateway</option>
              <option value="M-Pesa">M-Pesa</option>
              <option value="CRDB">CRDB Bank</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-white text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <th className="p-3">Receipt No</th>
                <th className="p-3">Student Name</th>
                <th className="p-3">Class</th>
                <th className="p-3">Channel</th>
                <th className="p-3 font-mono">GePG Control No</th>
                <th className="p-3 text-right">Amount (TZS)</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(filteredTxns || []).map((txn) => (
                <tr
                  key={txn.id}
                  onClick={() => setActiveReceipt(txn)}
                  className="hover:bg-emerald-50/40 cursor-pointer transition-colors"
                >
                  <td className="p-3 font-mono font-bold text-slate-900">{txn.receiptNumber}</td>
                  <td className="p-3 font-bold text-slate-900">{txn.studentName}</td>
                  <td className="p-3 text-slate-600">{txn.classLevel}</td>
                  <td className="p-3 font-medium text-slate-800">{txn.paymentMethod}</td>
                  <td className="p-3 font-mono font-bold text-emerald-800">{txn.gepgControlNumber}</td>
                  <td className="p-3 text-right font-mono font-bold text-emerald-700">
                    TZS {(txn.amountTzs ?? 0).toLocaleString()}
                  </td>
                  <td className="p-3 text-center">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                      {txn.status}
                    </span>
                  </td>
                  <td className="p-3 text-right text-emerald-700 font-bold">
                    <span className="hover:underline">Print Receipt &rarr;</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
