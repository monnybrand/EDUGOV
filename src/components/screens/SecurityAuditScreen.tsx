import React, { useMemo, useState } from 'react';
import { Download, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SecurityAuditScreen: React.FC = () => {
  const { auditLogs, school, t } = useApp();
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('All');

  const actions = useMemo(
    () => ['All', ...Array.from(new Set(auditLogs.map(entry => entry.action))).sort()],
    [auditLogs]
  );

  const filteredLogs = useMemo(() => auditLogs.filter(entry => {
    const matchesAction = actionFilter === 'All' || entry.action === actionFilter;
    const haystack = `${entry.action} ${entry.details} ${entry.actor} ${entry.time}`.toLowerCase();
    return matchesAction && haystack.includes(query.trim().toLowerCase());
  }), [auditLogs, actionFilter, query]);

  const exportAuditLog = () => {
    const rows = [
      ['Time', 'Actor', 'Action', 'Details'],
      ...filteredLogs.map(entry => [entry.time, entry.actor, entry.action, entry.details])
    ];
    const csv = rows.map(row =>
      row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')
    ).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${school.name || 'school'}-security-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="bg-slate-900 rounded-2xl p-6 text-white">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">Security & accountability</p>
            <h1 className="text-xl sm:text-2xl font-black">{t('Security Audit', 'Ukaguzi wa Usalama')}</h1>
          </div>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="flex flex-col sm:flex-row gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Search actor, action, or details..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <select
              value={actionFilter}
              onChange={event => setActionFilter(event.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs"
            >
              {actions.map(action => <option key={action}>{action}</option>)}
            </select>
          </div>
          <button
            type="button"
            onClick={exportAuditLog}
            disabled={!filteredLogs.length}
            className="inline-flex items-center justify-center gap-2 px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No audit events found.</td></tr>
              ) : filteredLogs.map(entry => (
                <tr key={entry.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{entry.time}</td>
                  <td className="px-4 py-3 font-mono text-slate-700">{entry.actor}</td>
                  <td className="px-4 py-3 font-bold text-slate-900">{entry.action}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
