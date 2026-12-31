import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, CreditCard, Landmark, Smartphone, ArrowRight, Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import {
  DEFAULT_PACKAGE_PLAN_SETTINGS,
  getPackageDisplayName,
  getSubscriptionEndDate,
  getSubscriptionPrice,
  normalizePackageName,
  parsePackagePlanSettings,
  type PackageName,
  type PackagePlanSetting
} from '../../lib/packages';
const readApiResponse = async (response: Response): Promise<Record<string, unknown>> => {
  const body = await response.text();
  if (!body) return {};
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return {};
  }
};

const packageFeatures: Record<PackageName, string[]> = {
  Starter: ['Student directory', 'Fee tracking', 'Manual payments', 'Basic reporting', '1 admin seat', '50 staff seats'],
  Growth: ['Everything in Starter', 'Attendance + exam marks', 'Class timetable + school calendar', 'SMS (500/month)', '3 admin seats', '200 staff seats', 'Online payments', 'Advanced reporting'],
  Enterprise: ['Everything in Growth', 'Unlimited SMS', 'WhatsApp messaging', 'Unlimited admin seats', 'Unlimited staff seats']
};

type PaymentRecord = {
  id: string;
  packageName: string;
  provider?: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  createdAt: string;
};

const isPaymentRecord = (value: unknown): value is PaymentRecord =>
  typeof value === 'object'
  && value !== null
  && typeof (value as Record<string, unknown>).id === 'string'
  && typeof (value as Record<string, unknown>).packageName === 'string'
  && typeof (value as Record<string, unknown>).amount === 'number'
  && ['pending', 'paid', 'failed'].includes(String((value as Record<string, unknown>).status));

export const SubscriptionScreen: React.FC = () => {
  const { currentUser, school, addNotification, addAuditLog } = useApp();
  const [selectedPackage, setSelectedPackage] = useState<PackageName>(normalizePackageName(school.packageName));
  const [packagePlans, setPackagePlans] = useState<PackagePlanSetting[]>(DEFAULT_PACKAGE_PLAN_SETTINGS);
  const [packagePlansLoading, setPackagePlansLoading] = useState(true);
  const [packagePlansError, setPackagePlansError] = useState('');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isStartingPayment, setIsStartingPayment] = useState(false);
  const [isPaymentHistoryLoaded, setIsPaymentHistoryLoaded] = useState(false);
  const [historyLoadAttempt, setHistoryLoadAttempt] = useState(0);
  const [paymentPhone, setPaymentPhone] = useState('');
  const [paymentStatusError, setPaymentStatusError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/subscription/packages')
      .then(async response => {
        const data = await readApiResponse(response);
        if (!response.ok) {
          throw new Error(typeof data.error === 'string' ? data.error : 'Package prices could not be loaded.');
        }
        return data;
      })
      .then(data => {
        const plans = parsePackagePlanSettings(data.plans);
        if (!plans) throw new Error('The saved package settings are invalid.');
        if (active) {
          setPackagePlans(plans);
          setPackagePlansError('');
        }
      })
      .catch(error => {
        if (active) setPackagePlansError(error instanceof Error ? error.message : 'Package prices could not be loaded.');
      })
      .finally(() => {
        if (active) setPackagePlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const schoolId = currentUser?.schoolId;
    if (!schoolId) return;
    let active = true;
    setIsPaymentHistoryLoaded(false);
    apiFetch(`/api/payments/history/${encodeURIComponent(schoolId)}`)
      .then(async response => {
        const data = await readApiResponse(response);
        if (!response.ok) {
          throw new Error(typeof data.error === 'string' ? data.error : `Payment history could not be loaded (HTTP ${response.status}).`);
        }
        if (active) {
          setPayments(Array.isArray(data.payments) ? data.payments as PaymentRecord[] : []);
          setIsPaymentHistoryLoaded(true);
          setPaymentStatusError('');
        }
      })
      .catch(error => {
        if (active) {
          setIsPaymentHistoryLoaded(false);
          setPaymentStatusError(error instanceof Error ? error.message : 'Payment history could not be loaded.');
        }
      });
    return () => {
      active = false;
    };
  }, [currentUser?.schoolId, historyLoadAttempt]);


  useEffect(() => {
    fetch('/api/subscriptions/reminders')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Reminder unavailable')))
      .then(data => {
        if (data.reminders?.length) addNotification({ title: 'Subscription reminder', message: 'A subscription payment is waiting for confirmation.', type: 'warning' });
      })
      .catch(() => undefined);
  }, [addNotification]);

  const currentPackageName = normalizePackageName(school.packageName);
  const packageName = selectedPackage;
  const monthlyPrices: Partial<Record<PackageName, number>> = {};
  packagePlans.forEach(plan => {
    monthlyPrices[plan.key] = plan.monthlyPrice;
  });
  const currentMonthlyPrice = monthlyPrices[currentPackageName] || 0;
  const monthlyPrice = monthlyPrices[selectedPackage] || 0;
  const amountDue = getSubscriptionPrice(packageName, billingCycle, monthlyPrices) || 0;
  const currentPackageDisplayName = getPackageDisplayName(currentPackageName, packagePlans);
  const selectedPackageDisplayName = getPackageDisplayName(selectedPackage, packagePlans);
  const now = new Date();
  const savedEndDate = typeof school.subscriptionEndsAt === 'string'
    ? new Date(school.subscriptionEndsAt)
    : undefined;
  const subscriptionEndDate = savedEndDate && Number.isFinite(savedEndDate.getTime())
    ? savedEndDate
    : undefined;
  const hasPaidSubscription = Boolean(subscriptionEndDate);
  const subscriptionDaysRemaining = subscriptionEndDate
    ? Math.max(0, Math.ceil((subscriptionEndDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)))
    : 0;
  const [trialEndsOn] = useState(() => {
    if (typeof school.trialEndsAt === 'string') {
      const savedTrialEnd = new Date(school.trialEndsAt);
      if (Number.isFinite(savedTrialEnd.getTime())) return savedTrialEnd;
    }
    if (typeof school.createdAt === 'string') {
      const createdAt = new Date(school.createdAt);
      if (Number.isFinite(createdAt.getTime())) {
        return new Date(createdAt.getTime() + 30 * 24 * 60 * 60 * 1000);
      }
    }
    const key = `sims-trial-start-${currentUser?.schoolId || 'unassigned'}`;
    const savedStart = window.localStorage.getItem(key);
    const start = savedStart ? new Date(savedStart) : new Date();
    if (!savedStart) window.localStorage.setItem(key, start.toISOString());
    const end = new Date(start);
    end.setDate(end.getDate() + 30);
    return end;
  });
  const daysRemaining = Math.max(0, Math.ceil((trialEndsOn.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
  const trialRemainingDaysAtPurchase = Math.max(0, Math.ceil((trialEndsOn.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
  const estimateStartDate = subscriptionEndDate && subscriptionEndDate > now
    ? subscriptionEndDate
    : !hasPaidSubscription && trialEndsOn > now
      ? trialEndsOn
      : now;
  const estimatedEndDate = getSubscriptionEndDate(estimateStartDate, billingCycle);
  const estimatedDaysRemaining = Math.max(0, Math.ceil((estimatedEndDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));

  const refreshPaymentStatus = async (paymentId: string) => {
    const currentPayment = payments.find(payment => payment.id === paymentId);
    try {
      const response = await apiFetch(`/api/payments/status/${encodeURIComponent(paymentId)}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Payment status could not be checked.');
      setPaymentStatusError('');
      setPayments(previous => previous.map(payment => payment.id === paymentId ? data.payment : payment));
      if (currentPayment?.status === 'pending' && data.payment?.status === 'paid') {
        addNotification({
          title: 'Subscription payment confirmed',
          message: `${getPackageDisplayName(data.payment.packageName, packagePlans)} is active for your school.`,
          type: 'success'
        });
        window.setTimeout(() => window.location.reload(), 900);
      }
    } catch (error) {
      setPaymentStatusError(error instanceof Error ? error.message : 'Payment status could not be checked.');
    }
  };

  const pendingPaymentIds = payments.filter(payment => payment.status === 'pending').map(payment => payment.id).join('|');
  const hasPendingPayment = Boolean(pendingPaymentIds);
  useEffect(() => {
    if (!pendingPaymentIds) return;
    let checking = false;
    const checkPendingPayments = async () => {
      if (checking) return;
      checking = true;
      try {
        for (const paymentId of pendingPaymentIds.split('|')) {
          await refreshPaymentStatus(paymentId);
        }
      } finally {
        checking = false;
      }
    };
    void checkPendingPayments();
    const timer = window.setInterval(checkPendingPayments, 12_000);
    return () => window.clearInterval(timer);
  }, [pendingPaymentIds]);

  const startSubscriptionPayment = async () => {
    setIsStartingPayment(true);
    try {
      const response = await apiFetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          packageName,
          billingCycle,
          phoneNumber: paymentPhone
        })
      });
      const data = await readApiResponse(response);
      if (!response.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : `Checkout request failed (HTTP ${response.status}).`);
      }
      if (!isPaymentRecord(data.payment)) {
        throw new Error(`Checkout returned an unexpected response (HTTP ${response.status}). Check payment history before retrying.`);
      }
      setPaymentStatusError('');
      setPayments(prev => [data.payment, ...prev]);
      if (typeof data.checkoutUrl === 'string') window.location.assign(data.checkoutUrl);
      addNotification({
        title: data.provider === 'malipo' ? 'Payment prompt sent' : 'Payment started',
        message: typeof data.message === 'string'
          ? data.message
          : `${selectedPackageDisplayName} ${billingCycle} payment of TZS ${amountDue.toLocaleString()} is pending.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment could not start',
        message: error instanceof Error ? error.message : 'The subscription payment could not be started.',
        type: 'warning'
      });
    } finally {
      setIsStartingPayment(false);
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
        <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-bold">TSMS Subscription</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-black">Keep {currentUser?.schoolName || 'your school'} active</h1>
        <p className="mt-2 text-sm text-slate-300">
          {hasPaidSubscription
            ? `Your paid package is active through ${subscriptionEndDate.toLocaleDateString()}.`
            : 'Your first 30 days are free. Choose a billing cycle before the trial expires.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {hasPaidSubscription ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5">
            <Clock3 className="w-5 h-5 text-emerald-700" />
            <p className="mt-4 text-xs font-semibold text-emerald-800">Paid package status</p>
            <p className="mt-1 text-xl font-black text-slate-900">
              {subscriptionDaysRemaining > 0 ? `${subscriptionDaysRemaining} days left` : 'Term ended'}
            </p>
            <p className="mt-1 text-[11px] text-slate-600">
              {currentPackageDisplayName} {school.billingCycle || 'monthly'} term ends {subscriptionEndDate.toLocaleDateString()}.
            </p>
            {school.trialDaysCarriedOver ? (
              <p className="mt-1 text-[11px] text-emerald-800">
                Includes {school.trialDaysCarriedOver} unused trial days carried into the paid package.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="bg-sky-50 border border-sky-200 rounded-2xl p-5">
            <Clock3 className="w-5 h-5 text-sky-700" />
            <p className="mt-4 text-xs font-semibold text-sky-800">Trial status</p>
            <p className="mt-1 text-xl font-black text-slate-900">{daysRemaining} days left</p>
            <p className="mt-1 text-[11px] text-slate-600">
              Trial ends {trialEndsOn.toLocaleDateString()}. A confirmed payment ends the trial and starts the paid term.
            </p>
            <p className="mt-2 text-[10px] text-slate-600">
              Preview includes attendance, exams, planning, SMS (50/month), and WhatsApp (up to 5 recipients per message). Online payments and unlimited seats require a paid plan.
            </p>
          </div>
        )}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <p className="mt-4 text-xs font-semibold text-slate-600">Current package</p>
          <p className="mt-1 text-xl font-black text-slate-900">{hasPaidSubscription ? currentPackageDisplayName : 'Free Trial Preview'}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {hasPaidSubscription ? `TZS ${currentMonthlyPrice.toLocaleString()} per month` : 'No package charge during the 30-day trial'}
          </p>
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
          {packagePlansError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{packagePlansError}</p>}
          {packagePlansLoading && <p className="mt-3 text-xs text-slate-500">Loading current package prices...</p>}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {packagePlans.map((plan) => (
              <button
                key={plan.key}
                type="button"
                onClick={() => setSelectedPackage(plan.key)}
                className={`p-3 rounded-xl border text-left ${selectedPackage === plan.key ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
              >
                <p className="text-xs font-bold text-slate-900">{plan.displayName}</p>
                <p className="mt-1 text-sm font-black text-slate-900">TZS {plan.monthlyPrice.toLocaleString()}</p>
                <p className="text-[10px] text-slate-500">per month</p>
                <ul className="mt-3 space-y-1 text-[10px] text-slate-600">
                  {packageFeatures[plan.key].map((feature) => (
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
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-bold text-blue-900">Estimated package end if payment is confirmed</p>
            <p className="mt-1 text-sm font-semibold text-blue-900">
              {estimatedEndDate.toLocaleDateString()} ({estimatedDaysRemaining} days from today)
            </p>
            <p className="mt-1 text-[10px] text-blue-800">
              {subscriptionEndDate && subscriptionEndDate > now
                ? 'This term is estimated to start after your current paid term.'
                : trialRemainingDaysAtPurchase > 0
                  ? `Your ${trialRemainingDaysAtPurchase} remaining trial days are added to the paid term. Monthly is one calendar month; yearly is one calendar year.`
                  : 'The paid term starts when the provider confirms your payment. Monthly is one calendar month; yearly is one calendar year.'}
            </p>
          </div>
          <label className="mt-4 block text-xs font-semibold text-slate-700">Mobile number
            <input
              type="tel"
              inputMode="tel"
              value={paymentPhone}
              onChange={event => setPaymentPhone(event.target.value)}
              className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white"
              placeholder="+255 7XX XXX XXX (required for Malipo)"
            />
          </label>
          {paymentStatusError && (
            <div role="status" className="mt-3 text-xs text-amber-700">
              <p>{paymentStatusError}</p>
              {!isPaymentHistoryLoaded && (
                <button type="button" onClick={() => setHistoryLoadAttempt(attempt => attempt + 1)} className="mt-1 font-bold underline">
                  Retry payment history
                </button>
              )}
            </div>
          )}
          {!isPaymentHistoryLoaded && <p className="mt-3 text-xs text-amber-700">Wait for payment history to load before starting checkout, so you don’t pay twice for a pending transaction.</p>}
          {hasPendingPayment && <p className="mt-3 text-xs text-amber-700">A payment is still pending. Check its status in payment history before starting another checkout to avoid being charged twice.</p>}
          <button type="button" onClick={startSubscriptionPayment} disabled={isStartingPayment || hasPendingPayment || !isPaymentHistoryLoaded || packagePlansLoading || Boolean(packagePlansError)} className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-60">
            <CreditCard className="w-4 h-4" /> Pay System Subscription
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        <section className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-sm text-white">
          <h2 className="text-lg font-bold">Automatic payment confirmation</h2>
          <div className="mt-4 space-y-3 text-xs text-slate-300">
            <p className="flex gap-3"><Smartphone className="w-4 h-4 text-emerald-400 shrink-0" /> Complete checkout using the selected payment provider.</p>
            <p className="flex gap-3"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> TSMS checks the provider status and activates the package when payment is confirmed.</p>
            <p className="flex gap-3"><Landmark className="w-4 h-4 text-emerald-400 shrink-0" /> If you already paid, check the existing history entry before trying again.</p>
          </div>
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
                  <th className="px-3 py-2 font-semibold text-slate-600">Provider</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Cycle</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Amount</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Status</th>
                  <th className="px-3 py-2 font-semibold text-slate-600">Date</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(payment => (
                  <tr key={payment.id} className="border-t border-slate-200">
                    <td className="px-3 py-2 font-semibold text-slate-900">{getPackageDisplayName(payment.packageName, packagePlans)}</td>
                    <td className="px-3 py-2 capitalize text-slate-600">{payment.provider || 'clickpesa'}</td>
                    <td className="px-3 py-2 text-slate-600">{payment.billingCycle}</td>
                    <td className="px-3 py-2 font-mono text-slate-800">TZS {payment.amount.toLocaleString()}</td>
                    <td className="px-3 py-2 capitalize text-slate-700">{payment.status}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(payment.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2">
                      {payment.status === 'pending' && <button type="button" onClick={() => void refreshPaymentStatus(payment.id)} className="text-[10px] font-bold text-blue-700">Check status</button>}
                      {payment.status === 'paid' && <button type="button" onClick={() => downloadReceipt(payment.id)} className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700"><Download className="w-3 h-3" /> Receipt</button>}
                    </td>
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
