import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, CreditCard, Landmark, MessageSquare, Smartphone, ArrowRight, Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';

const packagePrices = {
  Starter: 50000,
  Growth: 95000,
  Enterprise: 180000
};

const packageFeatures = {
  Starter: ['Student directory', 'Fee tracking', 'Basic reporting', '1 admin account', 'Manual payment recording'],
  Growth: ['Everything in Starter', 'Attendance + marks', 'SMS alerts', '3 admin seats', 'Online payments'],
  Enterprise: ['Everything in Growth', 'Custom onboarding', 'Dedicated support', 'Unlimited modules', 'Online payments']
};

type PaymentRecord = {
  id: string;
  packageName: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  createdAt: string;
};

export const SubscriptionScreen: React.FC = () => {
  const { currentUser, addNotification, addAuditLog } = useApp();
  const [selectedPackage, setSelectedPackage] = useState<keyof typeof packagePrices>('Growth');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [merchantId, setMerchantId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState<'clickpesa' | 'azampay' | 'selcom' | 'manual'>('clickpesa');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isStartingPayment, setIsStartingPayment] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'unverified' | 'testing' | 'verified' | 'failed'>('unverified');
  const [connectionMessage, setConnectionMessage] = useState('');

  useEffect(() => {
    const schoolId = currentUser?.schoolId;
    if (!schoolId) return;
    apiFetch(`/api/payments/history/${encodeURIComponent(schoolId)}`)
      .then(response => response.ok ? response.json() : Promise.reject(new Error('History unavailable')))
      .then(data => setPayments(data.payments || []))
      .catch(() => setPayments([]));
  }, [currentUser?.schoolId]);

  useEffect(() => {
    const schoolId = currentUser?.schoolId;
    if (!schoolId) return;
    apiFetch(`/api/payments/configured/${encodeURIComponent(schoolId)}`)
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Configuration unavailable')))
      .then(data => setIsConfigured(Boolean(data.configured)))
      .catch(() => setIsConfigured(false));
  }, [currentUser?.schoolId]);

  useEffect(() => {
    fetch('/api/subscriptions/reminders')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Reminder unavailable')))
      .then(data => {
        if (data.reminders?.length) addNotification({ title: 'Subscription reminder', message: 'A subscription payment is waiting for confirmation.', type: 'warning' });
      })
      .catch(() => undefined);
  }, [addNotification]);

  const packageName = selectedPackage;
  const monthlyPrice = packagePrices[selectedPackage];
  const amountDue = billingCycle === 'yearly'
    ? Math.round(monthlyPrice * 12 * 0.9)
    : monthlyPrice;
  const onlinePaymentsIncluded = selectedPackage !== 'Starter';
  const [trialEndsOn] = useState(() => {
    const key = `sims-trial-start-${currentUser?.schoolId || 'unassigned'}`;
    const savedStart = window.localStorage.getItem(key);
    const start = savedStart ? new Date(savedStart) : new Date();
    if (!savedStart) window.localStorage.setItem(key, start.toISOString());
    const end = new Date(start);
    end.setDate(end.getDate() + 30);
    return end;
  });
  const daysRemaining = Math.max(0, Math.ceil((trialEndsOn.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));

  const requestPayment = () => {
    addNotification({
      title: 'Support request not sent',
      message: 'Payment-instruction requests are not connected in this demo. Contact SIMS support through your agreed channel.',
      type: 'warning'
    });
  };

  const confirmPayment = () => {
    addNotification({
      title: 'Payment confirmation unavailable',
      message: 'Manual confirmation is not connected. Use the configured online checkout or contact SIMS support.',
      type: 'warning'
    });
  };

  const payWithClickPesa = async () => {
    if (!onlinePaymentsIncluded) {
      addNotification({
        title: 'Online payments require Growth or Enterprise',
        message: 'Upgrade the school package to enable ClickPesa fee payments.',
        type: 'warning'
      });
      addAuditLog('Subscription payment requested', `${packageName} ${billingCycle} - TZS ${amountDue.toLocaleString()}.`);
      return;
    }

    if (!isConfigured) {
      addNotification({
        title: 'Configure ClickPesa first',
        message: 'Add the school merchant ID and API key before starting online payments.',
        type: 'warning'
      });
      return;
    }

    setIsStartingPayment(true);
    try {
      const response = await apiFetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          packageName,
          billingCycle,
          amount: amountDue
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Checkout failed');
      setPayments(prev => [data.payment, ...prev]);
      if (data.checkoutUrl) window.location.assign(data.checkoutUrl);
      addNotification({
        title: 'Payment started',
        message: `${packageName} ${billingCycle} payment of TZS ${amountDue.toLocaleString()} is pending.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment could not start',
        message: error instanceof Error ? error.message : 'Configure ClickPesa and try again.',
        type: 'warning'
      });
    } finally {
      setIsStartingPayment(false);
    }
  };

  const saveClickPesaConfig = async () => {
    if (!onlinePaymentsIncluded) {
      addNotification({
        title: 'Package upgrade required',
        message: 'ClickPesa online payments are included with Growth and Enterprise.',
        type: 'warning'
      });
      return;
    }

    if (!merchantId.trim() || !apiKey.trim()) {
      addNotification({
        title: 'Incomplete ClickPesa setup',
        message: 'Enter both the school merchant ID and API key.',
        type: 'warning'
      });
      return;
    }

    setIsSavingConfig(true);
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
      if (!response.ok) throw new Error('Configuration failed');
      setApiKey('');
      setIsConfigured(true);
      setConnectionStatus('unverified');
      setConnectionMessage('Saved. Test the connection to verify live API authentication.');
      addNotification({
        title: 'ClickPesa configured',
        message: 'Online fee payments are ready for this school.',
        type: 'success'
      });
    } catch {
      addNotification({
        title: 'ClickPesa setup unavailable',
        message: 'Start the SIMS backend server and try again.',
        type: 'warning'
      });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const testPaymentConnection = async () => {
    if (!currentUser?.schoolId) return;
    setConnectionStatus('testing');
    setConnectionMessage('Testing payment provider credentials...');
    try {
      const response = await apiFetch('/api/payments/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: currentUser.schoolId })
      });
      const data = await response.json().catch(() => ({}));
      if (data.verified) {
        setConnectionStatus('verified');
        setConnectionMessage(data.message || 'Payment gateway connection verified.');
        addNotification({ title: 'Connection verified', message: data.message || 'The gateway accepted the saved credentials.', type: 'success' });
      } else if (response.status === 202) {
        setConnectionStatus('unverified');
        setConnectionMessage(data.message || 'Credentials saved, but live verification is unavailable.');
        addNotification({ title: 'Saved but not live-tested', message: data.message || 'Live verification endpoint is not configured.', type: 'warning' });
      } else {
        setConnectionStatus('failed');
        setConnectionMessage(data.message || 'Payment gateway credentials could not be verified.');
        addNotification({ title: 'Connection failed', message: data.message || 'The gateway rejected the credentials.', type: 'error' });
      }
    } catch (error) {
      setConnectionStatus('failed');
      setConnectionMessage(error instanceof Error ? error.message : 'The payment gateway could not be reached.');
    }
  };

  const downloadReceipt = async (paymentId: string) => {
    const response = await apiFetch(`/api/payments/receipt/${encodeURIComponent(paymentId)}`);
    if (!response.ok) {
      addNotification({ title: 'Receipt unavailable', message: 'Only confirmed paid payments have receipts.', type: 'warning' });
      return;
    }
    const data = await response.json();
    const blob = new Blob([JSON.stringify(data.receipt, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${data.receipt.receiptNumber}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl">
        <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-bold">SIMS Subscription</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-black">Keep {currentUser?.schoolName || 'your school'} active</h1>
        <p className="mt-2 text-sm text-slate-300">Your first 30 days are free. Choose a billing cycle before the trial expires.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-5">
          <Clock3 className="w-5 h-5 text-sky-700" />
          <p className="mt-4 text-xs font-semibold text-sky-800">Trial status</p>
          <p className="mt-1 text-xl font-black text-slate-900">{daysRemaining} days left</p>
          <p className="mt-1 text-[11px] text-slate-600">Trial ends {trialEndsOn.toLocaleDateString()}. Payment is required after the trial period.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="mt-4 text-xs font-semibold text-slate-600">Current package</p>
          <p className="mt-1 text-xl font-black text-slate-900">{packageName}</p>
          <p className="mt-1 text-[11px] text-slate-500">TZS {monthlyPrice.toLocaleString()} per month</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <CreditCard className="w-5 h-5 text-amber-600" />
          <p className="mt-4 text-xs font-semibold text-slate-600">Amount due</p>
          <p className="mt-1 text-xl font-black text-slate-900">TZS {amountDue.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-slate-500">{billingCycle === 'yearly' ? 'per year after 10% discount' : 'per month'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Choose your package</h2>
          <p className="mt-1 text-xs text-slate-500">Select the package your school wants to use after the trial.</p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(Object.keys(packagePrices) as Array<keyof typeof packagePrices>).map((plan) => (
              <button
                key={plan}
                type="button"
                onClick={() => setSelectedPackage(plan)}
                className={`p-3 rounded-xl border text-left ${selectedPackage === plan ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
              >
                <p className="text-xs font-bold text-slate-900">{plan}</p>
                <p className="mt-1 text-sm font-black text-slate-900">TZS {packagePrices[plan].toLocaleString()}</p>
                <p className="text-[10px] text-slate-500">per month</p>
                <ul className="mt-3 space-y-1 text-[10px] text-slate-600">
                  {packageFeatures[plan].map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3 h-3 mt-0.5 text-emerald-600 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </button>
            ))}
          </div>
          <h2 className="mt-6 text-lg font-bold text-slate-900">Choose billing cycle</h2>
          <p className="mt-1 text-xs text-slate-500">Yearly billing saves 10% on the package subscription.</p>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`p-4 rounded-xl border text-left ${billingCycle === 'monthly' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
            >
              <p className="text-xs font-bold text-slate-900">Monthly</p>
              <p className="mt-1 text-lg font-black text-slate-900">TZS {monthlyPrice.toLocaleString()}</p>
              <p className="text-[10px] text-slate-500">Pay every month</p>
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`p-4 rounded-xl border text-left ${billingCycle === 'yearly' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
            >
              <p className="text-xs font-bold text-slate-900">Yearly</p>
              <p className="mt-1 text-lg font-black text-slate-900">TZS {Math.round(monthlyPrice * 12 * 0.9).toLocaleString()}</p>
              <p className="text-[10px] text-emerald-700">10% discount included</p>
            </button>
          </div>
          <button type="button" onClick={requestPayment} className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">
            <MessageSquare className="w-4 h-4" /> Request payment instructions
          </button>
          <button type="button" onClick={payWithClickPesa} disabled={isStartingPayment} className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60">
            <CreditCard className="w-4 h-4" /> Pay Now
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="mt-5 pt-5 border-t border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Online fee payments</h3>
            {onlinePaymentsIncluded ? (
              <>
                <p className="mt-1 text-[11px] text-slate-500">Add the payment provider credentials for this school only.</p>
                <label className="block mt-3 text-[11px] font-semibold text-slate-700">Payment provider</label>
                <select
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as typeof provider)}
                  className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-xs focus:border-emerald-500 focus:outline-none"
                >
                  <option value="clickpesa">ClickPesa</option>
                  <option value="azampay">AzamPay</option>
                  <option value="selcom">Selcom</option>
                  <option value="manual">Manual / Offline</option>
                </select>
                <label className="block mt-3 text-[11px] font-semibold text-slate-700">Merchant ID</label>
                <input
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  placeholder="ClickPesa merchant ID"
                  className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-xs focus:border-emerald-500 focus:outline-none"
                />
                <label className="block mt-3 text-[11px] font-semibold text-slate-700">API key</label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste API key; it is sent only to SIMS server"
                  className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 text-xs focus:border-emerald-500 focus:outline-none"
                />
                <button type="button" onClick={saveClickPesaConfig} disabled={isSavingConfig} className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-600 text-emerald-700 text-xs font-bold hover:bg-emerald-50 disabled:opacity-60">
                  <CheckCircle2 className="w-4 h-4" /> {isSavingConfig ? 'Saving securely...' : isConfigured ? 'ClickPesa configured' : 'Save ClickPesa setup'}
                </button>
                {isConfigured && (
                  <button
                    type="button"
                    onClick={testPaymentConnection}
                    disabled={connectionStatus === 'testing'}
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-60"
                  >
                    {connectionStatus === 'testing' ? 'Testing connection...' : 'Test Payment Connection'}
                  </button>
                )}
                {connectionMessage && (
                  <div className={`mt-2 p-2.5 rounded-xl border text-[11px] ${
                    connectionStatus === 'verified'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : connectionStatus === 'failed'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}>
                    <strong>{connectionStatus === 'verified' ? 'Verified:' : connectionStatus === 'failed' ? 'Failed:' : 'Status:'}</strong>{' '}
                    {connectionMessage}
                  </div>
                )}
              </>
            ) : (
              <p className="mt-1 text-[11px] text-amber-700">Online payments are not included in Starter. Choose Growth or Enterprise to enable ClickPesa fee collection.</p>
            )}
          </div>
        </section>

        <section className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-sm text-white">
          <h2 className="text-lg font-bold">How to pay</h2>
          <div className="mt-4 space-y-3 text-xs text-slate-300">
            <p className="flex gap-3"><Smartphone className="w-4 h-4 text-emerald-400 shrink-0" /> M-Pesa, Tigo Pesa, or Airtel Money</p>
            <p className="flex gap-3"><Landmark className="w-4 h-4 text-emerald-400 shrink-0" /> Bank transfer using your school name as reference</p>
            <p className="flex gap-3"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Send the payment receipt to SIMS support for confirmation</p>
          </div>
          <button type="button" onClick={confirmPayment} className="mt-5 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-600 hover:bg-slate-800 text-white text-xs font-bold">
            <CreditCard className="w-4 h-4" /> I have made payment
          </button>
        </section>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Payment history</h2>
        <p className="mt-1 text-xs text-slate-500">Track subscription payments and confirmation status.</p>
        {payments.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No subscription payments yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-2 font-semibold text-slate-600">Package</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Cycle</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Amount</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Status</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Date</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(payment => (
                  <tr key={payment.id} className="border-t border-slate-200">
                    <td className="px-3 py-2 font-semibold text-slate-900">{payment.packageName}</td>
                    <td className="px-3 py-2 text-slate-600">{payment.billingCycle}</td>
                    <td className="px-3 py-2 font-mono text-slate-800">TZS {payment.amount.toLocaleString()}</td>
                    <td className="px-3 py-2 capitalize text-slate-700">{payment.status}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(payment.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2">{payment.status === 'paid' && <button type="button" onClick={() => downloadReceipt(payment.id)} className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700"><Download className="w-3 h-3" /> Receipt</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
