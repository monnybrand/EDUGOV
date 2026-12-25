import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Landmark, Settings } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';

type Provider = 'clickpesa' | 'azampay' | 'selcom' | 'manual';

export const PaymentSettingsScreen: React.FC = () => {
  const { currentUser, school, addNotification } = useApp();
  const [provider, setProvider] = useState<Provider>('clickpesa');
  const [merchantId, setMerchantId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'unverified' | 'testing' | 'verified' | 'failed'>('unverified');
  const [connectionMessage, setConnectionMessage] = useState('');

  useEffect(() => {
    if (!currentUser?.schoolId) return;
    void apiFetch(`/api/payments/configured/${encodeURIComponent(currentUser.schoolId)}`)
      .then(response => response.ok ? response.json() : Promise.reject(new Error()))
      .then(data => setIsConfigured(Boolean(data.configured)))
      .catch(() => setIsConfigured(false));
  }, [currentUser?.schoolId]);

  const saveConfiguration = async () => {
    if (!merchantId.trim() || !apiKey.trim()) {
      addNotification({
        title: 'Incomplete payment setup',
        message: 'Enter the merchant ID and API key for this school.',
        type: 'warning'
      });
      return;
    }

    setIsSaving(true);
    try {
      const response = await apiFetch('/api/payments/configure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          merchantId: merchantId.trim(),
          apiKey: apiKey.trim(),
          provider
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Payment setup could not be saved.');
      setApiKey('');
      setIsConfigured(true);
      setConnectionStatus('unverified');
      setConnectionMessage('Saved for this school. Test the connection before accepting payments.');
      addNotification({
        title: 'Payment setup saved',
        message: `${school.name || 'The school'} payment credentials were saved securely.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment setup failed',
        message: error instanceof Error ? error.message : 'Could not save the payment setup.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const testConnection = async () => {
    setConnectionStatus('testing');
    setConnectionMessage('Testing payment provider credentials...');
    try {
      const response = await apiFetch('/api/payments/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: currentUser?.schoolId })
      });
      const data = await response.json().catch(() => ({}));
      if (data.verified) {
        setConnectionStatus('verified');
        setConnectionMessage(data.message || 'Payment gateway connection verified.');
      } else if (response.status === 202) {
        setConnectionStatus('unverified');
        setConnectionMessage(data.message || 'Saved, but live verification is not available.');
      } else {
        setConnectionStatus('failed');
        setConnectionMessage(data.message || 'The payment gateway rejected the credentials.');
      }
    } catch (error) {
      setConnectionStatus('failed');
      setConnectionMessage(error instanceof Error ? error.message : 'The gateway could not be reached.');
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div className="bg-slate-900 rounded-2xl p-6 text-white">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300"><Settings className="w-5 h-5" /></div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">School fee payments</p>
            <h1 className="text-xl sm:text-2xl font-black">Payment Gateway Settings</h1>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-300">Configure the provider used only for this school to collect student fee payments.</p>
      </div>

      <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="font-bold text-slate-900">Gateway configuration</h2>
          <label className="block text-xs font-semibold text-slate-700">Payment provider
            <select value={provider} onChange={event => setProvider(event.target.value as Provider)} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50">
              <option value="clickpesa">ClickPesa</option>
              <option value="azampay">AzamPay</option>
              <option value="selcom">Selcom</option>
              <option value="manual">Manual / Offline</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">Merchant ID
            <input value={merchantId} onChange={event => setMerchantId(event.target.value)} placeholder="School merchant account ID" className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">API key
            <input type="password" value={apiKey} onChange={event => setApiKey(event.target.value)} placeholder="Secret API key" className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
          </label>
          <button type="button" onClick={saveConfiguration} disabled={isSaving} className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold flex justify-center items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {isSaving ? 'Saving securely...' : isConfigured ? 'Update Payment Setup' : 'Save Payment Setup'}
          </button>
          {isConfigured && (
            <button type="button" onClick={testConnection} disabled={connectionStatus === 'testing'} className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold disabled:opacity-60">
              {connectionStatus === 'testing' ? 'Testing connection...' : 'Test Payment Connection'}
            </button>
          )}
          {connectionMessage && (
            <div className={`p-3 rounded-xl border text-xs ${
              connectionStatus === 'verified' ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : connectionStatus === 'failed' ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <strong>{connectionStatus === 'verified' ? 'Verified:' : connectionStatus === 'failed' ? 'Failed:' : 'Status:'}</strong> {connectionMessage}
            </div>
          )}
        </section>

        <aside className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-slate-900 font-bold"><CreditCard className="w-4 h-4 text-emerald-700" /> Student fee checkout</div>
          <p className="text-slate-600">Students and authorized users pay from invoices using this school's provider.</p>
          <div className="flex items-center gap-2 text-slate-700"><Landmark className="w-4 h-4" /> Credentials are isolated by school.</div>
        </aside>
      </div>
    </div>
  );
};
