import React, { useEffect, useMemo, useState } from 'react';
import { Building2, DollarSign, Users, ShieldCheck, Plus, CheckCircle2, TrendingUp, ArrowRight, Landmark, CalendarCheck2, Pencil, Save, X, Download, ClipboardList, LogOut, CreditCard, MessageSquare, KeyRound, LifeBuoy, Mail, Phone, Globe2, Clock3 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { calculatePaidMonthlyRecurringRevenue, PACKAGE_ENTITLEMENTS, parsePackagePlanSettings } from '../../lib/packages';
import { formatAuditLogDetails } from '../../lib/examReview';
import { formatSmsProviderError } from '../../lib/smsProviderUi';
import { smsProviderLabel, type SmsProvider } from '../../lib/smsProvider';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidPersonName } from '../../lib/formValidation';
import {
  DEFAULT_SUPPORT_CONTACT,
  hasSupportContactMethod,
  parseSupportContactSettings,
  SupportContactSettings
} from '../../lib/supportContact';

type OwnerSchool = {
  id: string;
  name: string;
  region: string;
  packageName: 'Starter' | 'Growth' | 'Enterprise';
  monthlyFee: number;
  billingCycle: 'monthly' | 'yearly';
  billedAmount: number;
  trialDays?: number;
  trialEndsOn?: string;
  trialEndsAt?: string;
  subscriptionEndsOn?: string;
  subscriptionStatus?: string;
  status: 'Active' | 'Pending Approval' | 'Trial' | 'Expired' | 'Suspended';
  registeredOn: string;
  contactName: string;
  contactEmail: string;
  assistantName?: string;
  assistantEmail?: string;
};

type OwnerAdministrator = {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'admin';
};

type OwnerPayment = {
  id: string;
  schoolId: string;
  packageName: string;
  billingCycle: 'monthly' | 'yearly';
  amount: number;
  status: 'pending' | 'paid' | 'failed';
  createdAt: string;
  paidAt?: string;
};

type GatewaySettings = {
  payment: {
    provider: 'clickpesa' | 'pesapal' | 'selcom' | 'azampay' | 'malipo';
    environment: 'sandbox' | 'live';
    connectionStatus: 'not_tested' | 'connected' | 'disconnected' | 'unsupported';
    lastTestedAt: string;
    merchantId: string;
    clientId: string;
    checkoutUrl: string;
    webhookUrl: string;
    configured: boolean;
    hasWebhookSecret: boolean;
  };
  sms: {
    provider: SmsProvider;
    senderId: string;
    configured: boolean;
    warning?: string;
  };
  whatsapp: {
    phoneNumberId: string;
    businessAccountId: string;
    templateName: string;
    templateLanguage: string;
    configured: boolean;
    hasAccessToken: boolean;
  };
};

type PlatformAuditRow = {
  id: string;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
};

type SystemErrorRow = {
  id: string;
  source: 'server' | 'browser';
  requestId: string;
  method: string;
  endpoint: string;
  statusCode: number | null;
  summary: string;
  screen: string;
  actorUserId: string;
  createdAt: string;
};

const defaultPackagePlans = [
  {
    name: 'Starter',
    displayName: 'Starter',
    monthlyFee: 50000,
    description: 'For small schools starting digital management',
    features: [
      'Student directory',
      'Fee tracking + manual payments',
      'Basic reporting',
      '1 admin seat',
      '50 staff seats',
      'No attendance or exam marks',
      'No class timetable or school calendar',
      'No SMS or online payments',
      'No advanced reporting'
    ]
  },
  {
    name: 'Growth',
    displayName: 'Growth',
    monthlyFee: 95000,
    description: 'For growing schools with multiple departments',
    features: [
      'Everything in Starter',
      'Attendance + exam marks',
      'Class timetable + school calendar',
      'SMS alerts (500/month)',
      '3 admin seats',
      '200 staff seats',
      'Online payments',
      'Advanced reporting'
    ]
  },
  {
    name: 'Enterprise',
    displayName: 'Enterprise',
    monthlyFee: 180000,
    description: 'Full school operations and governance suite',
    features: [
      'Everything in Growth',
      'Unlimited SMS',
      'WhatsApp messaging',
      'Unlimited admin seats',
      'Unlimited staff seats',
      'Custom onboarding',
      'Dedicated support'
    ]
  }
];

export const SystemOwnerScreen: React.FC = () => {
  const { addNotification, auditLogs, addAuditLog, logout } = useApp();
  const [schools, setSchools] = useState<OwnerSchool[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(true);
  const [schoolsError, setSchoolsError] = useState('');
  const [packagePlans, setPackagePlans] = useState(defaultPackagePlans);
  const [editingPlan, setEditingPlan] = useState<string | null>(null);
  const [editingPlanName, setEditingPlanName] = useState('');
  const [editingFee, setEditingFee] = useState('');
  const [packagePlansLoading, setPackagePlansLoading] = useState(true);
  const [packagePlansSaving, setPackagePlansSaving] = useState(false);
  const [packagePlansError, setPackagePlansError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showPricingReview, setShowPricingReview] = useState(false);
  const [paymentModel, setPaymentModel] = useState({
    setupFee: '150000',
    contractMonths: '12',
    billingCycle: 'Monthly',
    supportTier: 'Priority'
  });
  const [ownerPayments, setOwnerPayments] = useState<OwnerPayment[]>([]);
  const [platformAuditEvents, setPlatformAuditEvents] = useState<PlatformAuditRow[]>([]);
  const [systemErrorEvents, setSystemErrorEvents] = useState<SystemErrorRow[]>([]);
  const [systemErrorEventsLoading, setSystemErrorEventsLoading] = useState(true);
  const [systemErrorEventsError, setSystemErrorEventsError] = useState('');
  const [systemErrorEventsUpdatedAt, setSystemErrorEventsUpdatedAt] = useState('');
  const [gatewaySettings, setGatewaySettings] = useState<GatewaySettings | null>(null);
  const [gatewayLoading, setGatewayLoading] = useState(true);
  const [gatewayError, setGatewayError] = useState('');
  const [gatewaySaving, setGatewaySaving] = useState<'payment' | 'sms' | 'whatsapp' | null>(null);
  const [supportContact, setSupportContact] = useState<SupportContactSettings>(DEFAULT_SUPPORT_CONTACT);
  const [supportContactLoading, setSupportContactLoading] = useState(true);
  const [supportContactSaving, setSupportContactSaving] = useState(false);
  const [supportContactError, setSupportContactError] = useState('');
  const [paymentGatewayForm, setPaymentGatewayForm] = useState({
    provider: 'clickpesa' as GatewaySettings['payment']['provider'],
    environment: 'live' as 'sandbox' | 'live',
    merchantId: '',
    apiKey: '',
    clientId: '',
    consumerKey: '',
    consumerSecret: '',
    secretKey: '',
    appName: '',
    checkoutUrl: '',
    webhookUrl: '',
    webhookSecret: ''
  });
  const [smsGatewayForm, setSmsGatewayForm] = useState({
    provider: 'meseji' as SmsProvider,
    apiKey: '',
    secretKey: '',
    username: '',
    accountSid: '',
    authToken: '',
    senderId: ''
  });
  const [whatsappGatewayForm, setWhatsappGatewayForm] = useState({
    phoneNumberId: '',
    businessAccountId: '',
    accessToken: '',
    templateName: '',
    templateLanguage: 'en'
  });
  const [gatewayTestPhone, setGatewayTestPhone] = useState('');
  const [whatsappTestPhone, setWhatsappTestPhone] = useState('');
  const [whatsappTestOptInConfirmed, setWhatsappTestOptInConfirmed] = useState(false);
  const [gatewayTesting, setGatewayTesting] = useState<'payment' | 'sms' | 'whatsapp' | null>(null);
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [schoolSaving, setSchoolSaving] = useState(false);
  const [adminRecoverySending, setAdminRecoverySending] = useState(false);
  const [schoolAdministrators, setSchoolAdministrators] = useState<OwnerAdministrator[]>([]);
  const [schoolAdministratorsLoading, setSchoolAdministratorsLoading] = useState(false);
  const [schoolAdministratorsError, setSchoolAdministratorsError] = useState('');
    const [schoolQuery, setSchoolQuery] = useState('');
    const [schoolStatusFilter, setSchoolStatusFilter] = useState<'All' | OwnerSchool['status']>('All');
  const [schoolEdit, setSchoolEdit] = useState({
    packageName: 'Growth' as OwnerSchool['packageName'],
    billingCycle: 'monthly' as 'monthly' | 'yearly',
    status: 'Active' as OwnerSchool['status'],
    contactName: '',
    contactEmail: '',
    assistantName: '',
    assistantEmail: '',
    administratorId: ''
  });
  const [form, setForm] = useState({
    name: '',
    region: 'Dar es Salaam',
    packageName: 'Growth' as OwnerSchool['packageName'],
    contactName: '',
    contactEmail: '',
    monthlyFee: '95000',
    billingCycle: 'monthly' as 'monthly' | 'yearly',
    status: 'Trial' as OwnerSchool['status']
  });

  const refreshPlatformAudit = async () => {
    const response = await apiFetch('/api/system-owner/audit');
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Platform audit trail unavailable.');
    setPlatformAuditEvents(Array.isArray(data.events) ? data.events : []);
  };

  const refreshSystemErrorEvents = async () => {
    setSystemErrorEventsLoading(true);
    setSystemErrorEventsError('');
    try {
      const response = await apiFetch('/api/system-owner/system-logs');
      const data = await response.json().catch(() => ({})) as {
        events?: SystemErrorRow[];
        persistenceWarning?: string;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || 'System logs could not be loaded.');
      setSystemErrorEvents(Array.isArray(data.events) ? data.events : []);
      setSystemErrorEventsError(data.persistenceWarning || '');
      setSystemErrorEventsUpdatedAt(new Date().toISOString());
    } catch (error) {
      setSystemErrorEventsError(error instanceof Error ? error.message : 'System logs could not be loaded.');
    } finally {
      setSystemErrorEventsLoading(false);
    }
  };

  const saveSupportContact = async () => {
    const parsed = parseSupportContactSettings(supportContact);
    if (!parsed) {
      setSupportContactError('Check the support details. Email, phone, WhatsApp, and website values must be valid.');
      return;
    }
    if (!hasSupportContactMethod(parsed)) {
      setSupportContactError('Add at least one support email, phone number, or WhatsApp number.');
      return;
    }

    setSupportContactSaving(true);
    setSupportContactError('');
    try {
      const response = await apiFetch('/api/system-owner/support-contact', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact: parsed })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Support details could not be saved.');
      const saved = parseSupportContactSettings(data.contact);
      if (!saved) throw new Error('The saved support details could not be verified.');
      setSupportContact(saved);
      addNotification({
        title: 'Support details saved',
        message: data.auditWarning || 'Customers can now see these contact options on the Customer Support page.',
        type: data.auditWarning ? 'warning' : 'success'
      });
      void refreshPlatformAudit().catch(error => {
        addNotification({
          title: 'Audit trail unavailable',
          message: error instanceof Error ? error.message : 'The platform audit trail could not be refreshed.',
          type: 'warning'
        });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Support details could not be saved.';
      setSupportContactError(message);
      addNotification({ title: 'Support details not saved', message, type: 'error' });
    } finally {
      setSupportContactSaving(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiFetch('/api/support/contact')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Support details unavailable.');
        return data as { contact?: unknown };
      })
      .then(data => {
        const parsed = parseSupportContactSettings(data.contact);
        if (!parsed) throw new Error('Saved support details are invalid.');
        if (active) setSupportContact(parsed);
      })
      .catch(error => {
        if (active) setSupportContactError(error instanceof Error ? error.message : 'Support details unavailable.');
      })
      .finally(() => {
        if (active) setSupportContactLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    apiFetch('/api/payments/overview')
      .then(response => response.ok ? response.json() : Promise.reject(new Error('Overview unavailable')))
      .then(data => setOwnerPayments(data.payments || []))
      .catch(() => setOwnerPayments([]));
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch('/api/subscription/packages')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Package pricing unavailable.');
        return data as { plans?: unknown };
      })
      .then(data => {
        const savedPlans = parsePackagePlanSettings(data.plans);
        if (!savedPlans) throw new Error('Saved package settings are invalid.');
        if (!active) return;
        setPackagePlans(previous => previous.map(plan => {
          const saved = savedPlans.find(candidate => candidate.key === plan.name);
          return saved
            ? { ...plan, displayName: saved.displayName, monthlyFee: saved.monthlyPrice }
            : plan;
        }));
        setForm(previous => ({
          ...previous,
          monthlyFee: String(savedPlans.find(plan => plan.key === previous.packageName)?.monthlyPrice || 0)
        }));
        setPackagePlansError('');
      })
      .catch(error => {
        if (active) setPackagePlansError(error instanceof Error ? error.message : 'Package pricing unavailable.');
      })
      .finally(() => {
        if (active) setPackagePlansLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void refreshPlatformAudit().catch(error => {
      addNotification({
        title: 'Audit trail unavailable',
        message: error instanceof Error ? error.message : 'The platform audit trail could not be loaded.',
        type: 'warning'
      });
    });
  }, []);

  useEffect(() => {
    void refreshSystemErrorEvents();
    const intervalId = window.setInterval(() => void refreshSystemErrorEvents(), 30_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    apiFetch('/api/system-owner/gateways')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Gateway settings unavailable.');
        return data as { settings: GatewaySettings };
      })
      .then(data => {
        setGatewaySettings(data.settings);
        setPaymentGatewayForm(previous => ({
          ...previous,
          provider: data.settings.payment.provider,
          environment: data.settings.payment.environment,
          merchantId: data.settings.payment.merchantId,
          clientId: data.settings.payment.clientId,
          checkoutUrl: data.settings.payment.checkoutUrl,
          webhookUrl: data.settings.payment.webhookUrl
        }));
        setSmsGatewayForm(previous => ({
          ...previous,
          provider: data.settings.sms.provider,
          senderId: data.settings.sms.senderId
        }));
        setWhatsappGatewayForm(previous => ({
          ...previous,
          phoneNumberId: data.settings.whatsapp.phoneNumberId,
          businessAccountId: data.settings.whatsapp.businessAccountId,
          templateName: data.settings.whatsapp.templateName,
          templateLanguage: data.settings.whatsapp.templateLanguage || 'en'
        }));
      })
      .catch(error => setGatewayError(error instanceof Error ? error.message : 'Gateway settings unavailable.'))
      .finally(() => setGatewayLoading(false));
  }, []);

  useEffect(() => {
    setSchoolsLoading(true);
    setSchoolsError('');
    apiFetch('/api/system-owner/schools')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Registered schools unavailable');
        return data;
      })
      .then(data => setSchools(Array.isArray(data.schools) ? data.schools : []))
      .catch(error => {
        setSchools([]);
        setSchoolsError(error instanceof Error ? error.message : 'Registered schools unavailable');
      })
      .finally(() => setSchoolsLoading(false));
  }, []);

  useEffect(() => {
    if (!editingSchoolId) {
      setSchoolAdministrators([]);
      setSchoolAdministratorsError('');
      setSchoolAdministratorsLoading(false);
      return;
    }

    let active = true;
    setSchoolAdministrators([]);
    setSchoolAdministratorsError('');
    setSchoolAdministratorsLoading(true);
    apiFetch(`/api/system-owner/schools/${encodeURIComponent(editingSchoolId)}/administrators`)
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'School administrator accounts could not be loaded.');
        return data as { administrators?: unknown };
      })
      .then(data => {
        const administrators = Array.isArray(data.administrators)
          ? data.administrators as OwnerAdministrator[]
          : [];
        if (!active) return;
        setSchoolAdministrators(administrators);
        const preferred = administrators.find(account => account.role === 'owner') || administrators[0];
        setSchoolEdit(previous => ({ ...previous, administratorId: preferred?.id || '' }));
      })
      .catch(error => {
        if (active) setSchoolAdministratorsError(error instanceof Error ? error.message : 'School administrator accounts could not be loaded.');
      })
      .finally(() => {
        if (active) setSchoolAdministratorsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [editingSchoolId]);

  const paymentTotals = useMemo(() => ({
    pending: ownerPayments.filter(payment => payment.status === 'pending').length,
    paid: ownerPayments.filter(payment => payment.status === 'paid').length,
    failed: ownerPayments.filter(payment => payment.status === 'failed').length,
    paidAmount: ownerPayments.filter(payment => payment.status === 'paid').reduce((sum, payment) => sum + payment.amount, 0)
  }), [ownerPayments]);

  const exportPaymentReport = () => {
    const rows = [['Payment ID', 'School ID', 'Package', 'Cycle', 'Amount TZS', 'Status', 'Date'], ...ownerPayments.map(payment => [payment.id, payment.schoolId, packagePlanLabel(payment.packageName), payment.billingCycle, String(payment.amount), payment.status, payment.createdAt])];
    const csv = rows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `tsms-payment-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    addAuditLog('Payment report exported', `${ownerPayments.length} payment records exported.`);
  };

  const confirmPayment = async (paymentId: string) => {
    try {
      const response = await apiFetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The payment could not be confirmed.');
      setOwnerPayments(prev => prev.map(payment => payment.id === paymentId ? { ...payment, status: 'paid' } : payment));
      addNotification({ title: 'Payment confirmed', message: 'The school payment is now marked as paid.', type: 'success' });
      try {
        const schoolsResponse = await apiFetch('/api/system-owner/schools');
        const schoolsData = await schoolsResponse.json().catch(() => ({}));
        if (!schoolsResponse.ok) throw new Error(schoolsData.error || 'School subscriptions could not be refreshed.');
        setSchools(Array.isArray(schoolsData.schools) ? schoolsData.schools : []);
      } catch (error) {
        addNotification({
          title: 'Revenue view needs refresh',
          message: error instanceof Error ? error.message : 'The confirmed payment is saved, but school subscription details could not be refreshed.',
          type: 'warning'
        });
      }
      await refreshPlatformAudit().catch(() => {
        addNotification({ title: 'Audit view needs refresh', message: 'The payment was confirmed, but the audit list could not be refreshed.', type: 'warning' });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The payment could not be confirmed.';
      const auditFailedAfterConfirm = message.toLowerCase().includes('payment was confirmed');
      if (auditFailedAfterConfirm) {
        setOwnerPayments(prev => prev.map(payment => payment.id === paymentId ? { ...payment, status: 'paid' } : payment));
      }
      addNotification({
        title: auditFailedAfterConfirm ? 'Payment confirmed; audit issue' : 'Payment confirmation failed',
        message,
        type: auditFailedAfterConfirm ? 'warning' : 'error'
      });
    }
  };

  const saveGateway = async (gateway: 'payment' | 'sms') => {
    setGatewaySaving(gateway);
    try {
      const payment = paymentGatewayForm.provider === 'clickpesa'
        ? {
            provider: paymentGatewayForm.provider,
            environment: paymentGatewayForm.environment,
            merchantId: paymentGatewayForm.merchantId,
            clientId: paymentGatewayForm.clientId,
            apiKey: paymentGatewayForm.apiKey,
            checkoutUrl: paymentGatewayForm.checkoutUrl,
            webhookUrl: paymentGatewayForm.webhookUrl,
            webhookSecret: paymentGatewayForm.webhookSecret
          }
        : paymentGatewayForm.provider === 'pesapal'
          ? {
              provider: paymentGatewayForm.provider,
              environment: paymentGatewayForm.environment,
              consumerKey: paymentGatewayForm.consumerKey,
              consumerSecret: paymentGatewayForm.consumerSecret
            }
          : paymentGatewayForm.provider === 'malipo'
            ? {
                provider: paymentGatewayForm.provider,
                environment: paymentGatewayForm.environment,
                apiKey: paymentGatewayForm.apiKey,
                secretKey: paymentGatewayForm.secretKey
              }
            : {
                provider: paymentGatewayForm.provider,
                environment: paymentGatewayForm.environment,
                appName: paymentGatewayForm.appName,
                clientId: paymentGatewayForm.clientId,
                clientSecret: paymentGatewayForm.consumerSecret
              };
      const response = await apiFetch('/api/system-owner/gateways', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gateway === 'payment'
          ? { payment }
          : { sms: smsGatewayForm })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gateway settings could not be saved.');
      setGatewaySettings(data.settings);
      if (gateway === 'payment') {
        setPaymentGatewayForm(previous => ({
          ...previous,
          apiKey: '',
          consumerSecret: '',
          secretKey: '',
          webhookSecret: ''
        }));
      } else {
        setSmsGatewayForm(previous => ({
          ...previous,
          apiKey: '',
          secretKey: '',
          username: '',
          accountSid: '',
          authToken: ''
        }));
      }
      let auditWarning = data.auditWarning as string | undefined;
      try {
        await refreshPlatformAudit();
      } catch {
        auditWarning ||= 'Settings were saved, but the audit view could not be refreshed.';
      }
      addNotification({
        title: gateway === 'payment'
          ? (data.paymentTest?.verified ? 'Payment gateway connected' : 'Gateway saved; connection not verified')
          : gateway === 'sms' ? 'SMS gateway saved' : 'WhatsApp gateway saved',
        message: auditWarning || data.paymentTest?.message || 'Credentials were encrypted and saved securely.',
        type: auditWarning ? 'warning' : gateway === 'payment' && !data.paymentTest?.verified ? 'warning' : 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Gateway settings not saved',
        message: error instanceof Error ? error.message : 'The gateway settings could not be saved.',
        type: 'error'
      });
    } finally {
      setGatewaySaving(null);
    }
  };

  const saveWhatsAppGateway = async () => {
    setGatewaySaving('whatsapp');
    try {
      const response = await apiFetch('/api/system-owner/gateways', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsapp: whatsappGatewayForm })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'WhatsApp gateway settings could not be saved.');
      setGatewaySettings(data.settings);
      setWhatsappGatewayForm(previous => ({ ...previous, accessToken: '' }));
      let auditWarning = data.auditWarning as string | undefined;
      try {
        await refreshPlatformAudit();
      } catch {
        auditWarning ||= 'Settings were saved, but the audit view could not be refreshed.';
      }
      addNotification({
        title: 'WhatsApp gateway saved',
        message: auditWarning || 'Meta WhatsApp Cloud API credentials were encrypted and saved.',
        type: auditWarning ? 'warning' : 'success'
      });
    } catch (error) {
      addNotification({
        title: 'WhatsApp settings not saved',
        message: error instanceof Error ? error.message : 'WhatsApp gateway settings could not be saved.',
        type: 'error'
      });
    } finally {
      setGatewaySaving(null);
    }
  };

  const testGateway = async (gateway: 'payment' | 'sms' | 'whatsapp') => {
    if (gateway === 'sms' && !gatewayTestPhone.trim()) {
      addNotification({ title: 'Test phone required', message: 'Enter one Tanzania mobile number for the test SMS.', type: 'warning' });
      return;
    }
    if (gateway === 'whatsapp' && !whatsappTestPhone.trim()) {
      addNotification({ title: 'Test phone required', message: 'Enter one opted-in WhatsApp number for the test.', type: 'warning' });
      return;
    }
    if (gateway === 'whatsapp' && !whatsappTestOptInConfirmed) {
      addNotification({ title: 'WhatsApp opt-in required', message: 'Confirm that the test recipient opted in before sending.', type: 'warning' });
      return;
    }
    setGatewayTesting(gateway);
    try {
      const response = await apiFetch('/api/system-owner/gateways/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gateway,
          contact: gateway === 'whatsapp' ? whatsappTestPhone : gatewayTestPhone,
          consentConfirmed: gateway === 'whatsapp' && whatsappTestOptInConfirmed
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(formatSmsProviderError(data, 'Gateway test failed.'));
      if (gateway === 'payment' && data.settings) setGatewaySettings(data.settings);
      await refreshPlatformAudit().catch(() => {
        addNotification({ title: 'Audit view needs refresh', message: 'The gateway test finished, but the audit list could not be refreshed.', type: 'warning' });
      });
      addNotification({
        title: data.verified ? 'Gateway test successful' : 'Gateway test incomplete',
        message: data.message || 'The gateway test finished.',
        type: data.verified ? 'success' : 'warning'
      });
    } catch (error) {
      addNotification({
        title: 'Gateway test failed',
        message: error instanceof Error ? error.message : 'The gateway test could not be completed.',
        type: 'error'
      });
    } finally {
      setGatewayTesting(null);
    }
  };

  const startEditingSchool = (school: OwnerSchool) => {
    const sameSchoolAlreadyOpen = editingSchoolId === school.id;
    const preferredAdministrator = sameSchoolAlreadyOpen
      ? schoolAdministrators.find(account => account.role === 'owner') || schoolAdministrators[0]
      : undefined;
    setEditingSchoolId(school.id);
    setSchoolEdit({
      packageName: school.packageName,
      billingCycle: school.billingCycle,
      status: school.status,
      contactName: school.contactName,
      contactEmail: school.contactEmail,
      assistantName: school.assistantName || '',
      assistantEmail: school.assistantEmail || '',
      administratorId: preferredAdministrator?.id || ''
    });
  };

  const closeSchoolEditor = () => {
    setEditingSchoolId(null);
    setSchoolEdit(previous => ({ ...previous, administratorId: '' }));
  };

  const sendSchoolAdministratorPasswordRecovery = async () => {
    if (!editingSchoolId) return;
    const administrator = schoolAdministrators.find(account => account.id === schoolEdit.administratorId);
    if (!administrator || schoolAdministratorsLoading) {
      addNotification({ title: 'Choose a school administrator', message: 'Select the administrator account whose password you need to reset.', type: 'warning' });
      return;
    }
    if (!window.confirm(`Send a password recovery link to ${administrator.email}? They will need access to that email account to set a new password.`)) return;

    setAdminRecoverySending(true);
    try {
      const response = await apiFetch(`/api/system-owner/schools/${encodeURIComponent(editingSchoolId)}/admin-password-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminUserId: administrator.id
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || 'The administrator recovery email could not be sent.');
      addNotification({
        title: 'Password recovery email sent',
        message: data.auditWarning
          ? `Recovery instructions were sent to ${administrator.email}. ${data.auditWarning}`
          : `Recovery instructions were sent to ${administrator.email}. The administrator can use the link to set a new password.`,
        type: data.auditWarning ? 'warning' : 'success'
      });
      void refreshPlatformAudit().catch(error => {
        addNotification({
          title: 'Audit trail unavailable',
          message: error instanceof Error ? error.message : 'The platform audit trail could not be refreshed.',
          type: 'warning'
        });
      });
    } catch (error) {
      addNotification({
        title: 'Recovery email was not sent',
        message: error instanceof Error ? error.message : 'The administrator recovery email could not be sent.',
        type: 'error'
      });
    } finally {
      setAdminRecoverySending(false);
    }
  };

  const saveSchoolEdit = async () => {
    if (!editingSchoolId) return;
    if (!isValidPersonName(schoolEdit.contactName, true) || !isValidPersonName(schoolEdit.assistantName, true)) {
      addNotification({ title: 'Check contact name', message: 'Use letters, spaces, apostrophes, periods, or hyphens only.', type: 'warning' });
      return;
    }
    if ((schoolEdit.contactEmail && !isValidEmailAddress(schoolEdit.contactEmail))
      || (schoolEdit.assistantEmail && !isValidEmailAddress(schoolEdit.assistantEmail))) {
      addNotification({ title: 'Check contact email', message: 'Enter valid email addresses, or leave optional email fields blank.', type: 'warning' });
      return;
    }
    const selected = schools.find(school => school.id === editingSchoolId);
    if (!selected) {
      addNotification({ title: 'School not found', message: 'Reload registered schools before trying again.', type: 'error' });
      return;
    }
    const plan = packagePlans.find(item => item.name === schoolEdit.packageName);
    const monthlyFee = plan?.monthlyFee || 0;
    setSchoolSaving(true);
    try {
      const response = await apiFetch(`/api/system-owner/schools/${encodeURIComponent(editingSchoolId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageName: schoolEdit.packageName,
          monthlyFee,
          billingCycle: schoolEdit.billingCycle,
          status: schoolEdit.status,
          contactName: schoolEdit.contactName.trim(),
          contactEmail: schoolEdit.contactEmail.trim(),
          assistantName: schoolEdit.assistantName.trim(),
          assistantEmail: schoolEdit.assistantEmail.trim()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'School changes could not be saved.');

      setSchools(prev => prev.map(school => school.id === editingSchoolId ? {
        ...school,
        packageName: schoolEdit.packageName,
        monthlyFee,
        billingCycle: schoolEdit.billingCycle,
        billedAmount: schoolEdit.billingCycle === 'yearly' ? annualPrice(monthlyFee) : monthlyFee,
        status: schoolEdit.status,
        contactName: schoolEdit.contactName.trim(),
        contactEmail: schoolEdit.contactEmail.trim(),
        assistantName: schoolEdit.assistantName.trim(),
        assistantEmail: schoolEdit.assistantEmail.trim()
      } : school));
      addAuditLog('School account updated', `Updated package, billing, contacts, and status for ${editingSchoolId}.`);
      if (data.auditWarning) {
        addNotification({ title: 'School updated with audit warning', message: data.auditWarning, type: 'warning' });
      } else {
        addNotification({ title: 'School updated', message: 'Package, assistant, contacts, and account settings were saved.', type: 'success' });
      }
      closeSchoolEditor();
      void refreshPlatformAudit().catch(() => {
        addNotification({ title: 'Audit view needs refresh', message: 'School changes were saved, but the platform audit list could not be refreshed.', type: 'warning' });
      });
    } catch (error) {
      addNotification({
        title: 'School changes not saved',
        message: error instanceof Error ? error.message : 'School changes could not be saved.',
        type: 'error'
      });
    } finally {
      setSchoolSaving(false);
    }
  };

  const totalMonthlyRevenue = useMemo(
    () => calculatePaidMonthlyRecurringRevenue(schools, ownerPayments),
    [schools, ownerPayments]
  );

  const activeSchools = schools.filter(s => s.status === 'Active').length;
  const pendingSchools = schools.filter(s => s.status === 'Pending Approval').length;

  const getSchoolStatus = (school: OwnerSchool) => {
    if (school.status === 'Trial' && school.trialEndsOn && new Date(school.trialEndsOn) < new Date()) {
      return 'Expired';
    }
    return school.status;
  };

  const visibleSchools = schools.filter(school => {
    const query = schoolQuery.trim().toLowerCase();
    const matchesQuery = !query || [school.name, school.region, school.contactName, school.contactEmail].some(value => value.toLowerCase().includes(query));
    const matchesStatus = schoolStatusFilter === 'All' || getSchoolStatus(school) === schoolStatusFilter;
    return matchesQuery && matchesStatus;
  });
  const toggleSchoolSuspension = async (school: OwnerSchool) => {
    const nextStatus = school.status === 'Suspended' ? 'Active' : 'Suspended';
    setSchools(prev => prev.map(item => item.id === school.id ? { ...item, status: nextStatus } : item));
    if (supabase) {
      const { data: schoolRow } = await supabase
        .from('schools')
        .select('profile')
        .eq('id', school.id)
        .maybeSingle();
      const profile = schoolRow?.profile && typeof schoolRow.profile === 'object'
        ? schoolRow.profile as Record<string, unknown>
        : {};
      await supabase
        .from('schools')
        .update({
          profile: {
            ...profile,
            status: nextStatus,
            subscriptionStatus: nextStatus === 'Suspended' ? 'Suspended' : 'Active'
          },
          updated_at: new Date().toISOString()
        })
        .eq('id', school.id);
    }
    addAuditLog(nextStatus === 'Suspended' ? 'School suspended' : 'School restored', `${school.name} was ${nextStatus === 'Suspended' ? 'suspended' : 'restored'}.`);
    addNotification({ title: nextStatus === 'Suspended' ? 'School suspended' : 'School restored', message: `${school.name} access is now ${nextStatus === 'Suspended' ? 'paused' : 'active'}.`, type: nextStatus === 'Suspended' ? 'warning' : 'success' });
  };
  const downloadBackup = async () => {
    try {
      const response = await apiFetch('/api/owner/backup');
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Backup could not be downloaded.');
      }
      const backup = await response.json();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const disposition = response.headers.get('content-disposition') || '';
      const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
      const link = document.createElement('a');
      link.href = url;
      link.download = filenameMatch?.[1] || `tsms-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      addNotification({ title: 'Backup downloaded', message: 'The platform backup was downloaded successfully.', type: 'success' });
      addAuditLog('Platform backup exported', 'Owner downloaded a platform backup.');
    } catch (error) {
      addNotification({
        title: 'Backup failed',
        message: error instanceof Error ? error.message : 'The backup could not be downloaded.',
        type: 'error'
      });
    }
  };
  const annualPrice = (monthlyFee: number) => Math.round(monthlyFee * 12 * 0.9);
  const packagePlanLabel = (packageName: string) =>
    packagePlans.find(plan => plan.name === packageName)?.displayName || packageName;

  const savePaymentModel = () => {
    const setupFee = Number(paymentModel.setupFee);
    const contractMonths = Number(paymentModel.contractMonths);
    if (!Number.isFinite(setupFee) || setupFee < 0 || !Number.isFinite(contractMonths) || contractMonths <= 0) {
      addNotification({
        title: 'Invalid payment model',
        message: 'Enter a valid setup fee and contract length.',
        type: 'warning'
      });
      return;
    }

    setShowPricingReview(false);
    addNotification({
      title: 'Payment model updated',
      message: 'The platform payment structure has been saved.',
      type: 'success'
    });
  };

  const handlePackageChange = (packageName: OwnerSchool['packageName']) => {
    const selectedPlan = packagePlans.find(plan => plan.name === packageName);
    setForm(prev => ({
      ...prev,
      packageName,
      monthlyFee: String(selectedPlan?.monthlyFee || 0)
    }));
  };

  const startEditingPlan = (planName: string, displayName: string, monthlyFee: number) => {
    setEditingPlan(planName);
    setEditingPlanName(displayName);
    setEditingFee(String(monthlyFee));
  };

  const cancelEditingPlan = () => {
    setEditingPlan(null);
    setEditingPlanName('');
    setEditingFee('');
  };

  const savePackagePlan = async (planName: string) => {
    const monthlyFee = Number(editingFee);
    const displayName = editingPlanName.trim();
    if (!Number.isSafeInteger(monthlyFee) || monthlyFee <= 0 || monthlyFee > 1_000_000_000) {
      addNotification({
        title: 'Invalid pricing amount',
        message: 'Enter a whole-number monthly price from TZS 1 to 1,000,000,000.',
        type: 'warning'
      });
      return;
    }
    if (!displayName || displayName.length > 40) {
      addNotification({
        title: 'Invalid package name',
        message: 'Enter a package name between 1 and 40 characters.',
        type: 'warning'
      });
      return;
    }

    const updatedPlans = packagePlans.map(plan => (
      plan.name === planName ? { ...plan, displayName, monthlyFee } : plan
    ));
    setPackagePlansSaving(true);
    try {
      const response = await apiFetch('/api/system-owner/package-plans', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plans: updatedPlans.map(plan => ({
            key: plan.name,
            displayName: plan.displayName,
            monthlyPrice: plan.monthlyFee
          }))
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Package settings could not be saved.');
      const savedPlans = parsePackagePlanSettings(data.plans);
      if (!savedPlans) throw new Error('The saved package settings could not be verified.');
      setPackagePlans(previous => previous.map(plan => {
        const saved = savedPlans.find(candidate => candidate.key === plan.name);
        return saved
          ? { ...plan, displayName: saved.displayName, monthlyFee: saved.monthlyPrice }
          : plan;
      }));
      setForm(previous => ({
        ...previous,
        monthlyFee: String(savedPlans.find(plan => plan.key === previous.packageName)?.monthlyPrice || 0)
      }));
      cancelEditingPlan();
      addNotification({
        title: 'Package settings saved',
        message: `All schools will see ${displayName} at TZS ${monthlyFee.toLocaleString()} per month. New and renewal checkouts use the updated price.${typeof data.auditWarning === 'string' ? ` Audit warning: ${data.auditWarning}` : ''}`,
        type: data.auditWarning ? 'warning' : 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Package settings not saved',
        message: error instanceof Error ? error.message : 'Package settings could not be saved.',
        type: 'error'
      });
    } finally {
      setPackagePlansSaving(false);
    }
  };

  const handleAddSchool = () => {
    if (!form.name.trim() || !form.contactName.trim() || !form.contactEmail.trim()) {
      addNotification({
        title: 'Incomplete school registration',
        message: 'Please complete all required school registration details.',
        type: 'warning'
      });
      return;
    }
    if (!isValidPersonName(form.contactName)) {
      addNotification({ title: 'Check primary contact name', message: 'Use letters, spaces, apostrophes, periods, or hyphens only.', type: 'warning' });
      return;
    }
    if (!isValidEmailAddress(form.contactEmail)) {
      addNotification({ title: 'Check primary contact email', message: 'Enter a valid email address.', type: 'warning' });
      return;
    }

    const trialEndsAt = form.status === 'Trial'
      ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      : undefined;
    const newSchool: OwnerSchool = {
      id: `school_${Date.now()}`,
      name: form.name.trim(),
      region: form.region,
      packageName: form.packageName,
      monthlyFee: Number(form.monthlyFee) || 0,
      billingCycle: form.billingCycle,
      billedAmount: form.status === 'Trial'
        ? 0
        : form.billingCycle === 'yearly'
          ? annualPrice(Number(form.monthlyFee) || 0)
          : Number(form.monthlyFee) || 0,
      status: form.status,
      trialDays: form.status === 'Trial' ? 30 : 0,
      trialEndsOn: trialEndsAt?.slice(0, 10),
      subscriptionStatus: form.status === 'Trial' ? 'Trial' : undefined,
      trialEndsAt,
      registeredOn: new Date().toISOString().slice(0, 10),
      contactName: form.contactName.trim(),
      contactEmail: form.contactEmail.trim()
    };

    if (supabase) {
      void supabase.from('schools').upsert({
        id: newSchool.id,
        profile: {
          name: newSchool.name,
          region: newSchool.region,
          packageName: newSchool.packageName,
          monthlyFee: newSchool.monthlyFee,
          billingCycle: newSchool.billingCycle,
          status: newSchool.status,
          subscriptionStatus: newSchool.subscriptionStatus,
          trialStatus: form.status === 'Trial' ? 'active' : undefined,
          trialEndsAt: newSchool.trialEndsAt,
          headOfSchool: newSchool.contactName,
          headEmail: newSchool.contactEmail
        },
        updated_at: new Date().toISOString()
      });
    }
    setSchools(prev => [newSchool, ...prev]);
    setShowForm(false);
    setForm({
      name: '',
      region: 'Dar es Salaam',
      packageName: 'Growth',
      contactName: '',
      contactEmail: '',
      monthlyFee: '95000',
      billingCycle: 'monthly',
      status: 'Trial'
    });

    addNotification({
      title: 'School registered to platform',
      message: form.status === 'Trial'
        ? `${newSchool.name} has been added with a 30-day free trial preview. No subscription revenue is counted until payment.`
        : `${newSchool.name} has been added to the SaaS portfolio with the ${packagePlanLabel(newSchool.packageName)} package.`,
      type: 'success'
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 border border-slate-700 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-[10px] font-bold uppercase tracking-[0.2em]">
              <ShieldCheck className="w-4 h-4" />
              <span>Platform Owner / Developer Console</span>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight">TSMS Tanzania Control Center</h1>
            <p className="mt-2 text-sm text-slate-300 max-w-2xl">
              Manage all registered schools, onboarding requests, pricing plans, and the payment structure used by schools on the platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowForm(!showForm)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{showForm ? 'Close Form' : 'Register School'}</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-slate-500">Total Schools</span>
            <Building2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{schools.length}</p>
          <p className="mt-1 text-[11px] text-slate-500">Across all registered zones</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-slate-500">Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{activeSchools}</p>
          <p className="mt-1 text-[11px] text-slate-500">Schools currently live</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-slate-500">Pending</span>
            <CalendarCheck2 className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">{pendingSchools}</p>
          <p className="mt-1 text-[11px] text-slate-500">Awaiting approval</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-slate-500">Paid Monthly Revenue</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-3 text-3xl font-black text-slate-900">TZS {totalMonthlyRevenue.toLocaleString()}</p>
          <p className="mt-1 text-[11px] text-slate-500">Active paid subscriptions only</p>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Subscription payments</h2>
            <p className="text-[11px] text-slate-500">Live payment records from school checkout requests</p>
          </div>
          <button type="button" onClick={exportPaymentReport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700 hover:bg-slate-50"><Download className="w-3.5 h-3.5" /> Export report</button>
        </div>
        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3"><p className="text-[10px] text-amber-700">Pending</p><p className="mt-1 text-xl font-black text-slate-900">{paymentTotals.pending}</p></div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3"><p className="text-[10px] text-emerald-700">Paid</p><p className="mt-1 text-xl font-black text-slate-900">{paymentTotals.paid}</p></div>
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3"><p className="text-[10px] text-rose-700">Failed</p><p className="mt-1 text-xl font-black text-slate-900">{paymentTotals.failed}</p></div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3"><p className="text-[10px] text-slate-600">Paid amount</p><p className="mt-1 text-sm font-black text-slate-900">TZS {paymentTotals.paidAmount.toLocaleString()}</p></div>
        </div>
        {ownerPayments.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50"><tr><th className="px-3 py-2 font-semibold text-slate-600">School ID</th><th className="px-3 py-2 font-semibold text-slate-600">Package</th><th className="px-3 py-2 font-semibold text-slate-600">Amount</th><th className="px-3 py-2 font-semibold text-slate-600">Status</th><th className="px-3 py-2 font-semibold text-slate-600">Date</th><th className="px-3 py-2 font-semibold text-slate-600">Action</th></tr></thead>
              <tbody>
                {ownerPayments.map(payment => (
                  <tr key={payment.id} className="border-t border-slate-200">
                    <td className="px-3 py-2 text-slate-700">{payment.schoolId}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{packagePlanLabel(payment.packageName)} / {payment.billingCycle}</td>
                    <td className="px-3 py-2 font-mono text-slate-800">TZS {payment.amount.toLocaleString()}</td>
                    <td className="px-3 py-2 capitalize text-slate-700">{payment.status}</td>
                    <td className="px-3 py-2 text-slate-600">{new Date(payment.createdAt).toLocaleDateString()}</td>
                    <td className="px-3 py-2">{payment.status === 'pending' && <button type="button" onClick={() => confirmPayment(payment.id)} className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold">Confirm</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-start gap-3 mb-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><LifeBuoy className="h-5 w-5" /></span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Customer support contact details</h2>
            <p className="text-[11px] text-slate-500">These details are shown to customers on the public Customer Support page. Only enter contact information approved for public use.</p>
          </div>
        </div>
        {supportContactError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{supportContactError}</p>}
        {supportContactLoading ? <p className="text-xs text-slate-500">Loading support contact settings...</p> : (
          <div className="space-y-4">
            <label className="block text-xs font-semibold text-slate-700">Support organization name
              <input
                value={supportContact.organizationName}
                onChange={event => setSupportContact({ ...supportContact, organizationName: event.target.value })}
                maxLength={80}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700"><span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> Support email</span>
                <input
                  type="email"
                  value={supportContact.email}
                  onChange={event => setSupportContact({ ...supportContact, email: event.target.value })}
                  maxLength={254}
                  placeholder="support@example.org"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700"><span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> Support phone</span>
                <input
                  type="tel"
                  value={supportContact.phone}
                  onChange={event => setSupportContact({ ...supportContact, phone: event.target.value })}
                  maxLength={32}
                  placeholder="+255..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700"><span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" /> WhatsApp number</span>
                <input
                  type="tel"
                  value={supportContact.whatsapp}
                  onChange={event => setSupportContact({ ...supportContact, whatsapp: event.target.value })}
                  maxLength={32}
                  placeholder="255..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700"><span className="inline-flex items-center gap-1"><Globe2 className="h-3.5 w-3.5" /> Support website (HTTPS)</span>
                <input
                  type="url"
                  value={supportContact.website}
                  onChange={event => setSupportContact({ ...supportContact, website: event.target.value })}
                  maxLength={500}
                  placeholder="https://example.org/support"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-700"><span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Support hours (optional)</span>
              <textarea
                value={supportContact.officeHours}
                onChange={event => setSupportContact({ ...supportContact, officeHours: event.target.value })}
                maxLength={120}
                rows={2}
                placeholder="For example: Monday-Friday, 08:00-17:00 EAT"
                className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              />
            </label>
            <button
              type="button"
              onClick={() => void saveSupportContact()}
              disabled={supportContactSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {supportContactSaving ? 'Saving support details...' : 'Save customer support details'}
            </button>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-1">
          <KeyRound className="w-5 h-5 text-emerald-700" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">Platform gateway settings</h2>
            <p className="text-[11px] text-slate-500">Configure subscription checkout and shared SMS/WhatsApp channels used by schools.</p>
          </div>
        </div>
        {gatewayLoading ? (
          <p className="mt-4 text-xs text-slate-500">Loading secure gateway settings...</p>
        ) : gatewayError ? (
          <p className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{gatewayError}</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2"><CreditCard className="w-4 h-4 text-blue-700" /><h3 className="text-sm font-bold text-slate-900">Subscription payments</h3></div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${gatewaySettings?.payment.connectionStatus === 'connected' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {gatewaySettings?.payment.connectionStatus === 'connected'
                    ? 'Connected'
                    : gatewaySettings?.payment.configured
                      ? gatewaySettings.payment.connectionStatus === 'unsupported'
                        ? 'Not verified'
                        : gatewaySettings.payment.connectionStatus === 'disconnected' ? 'Not connected' : 'Not tested'
                      : 'Not configured'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500">Platform subscription gateway only. School fee gateways remain separate. Saving tests authentication only; it does not initiate a payment.</p>
              <label className="block text-xs font-semibold text-slate-700">Payment provider
                <select value={paymentGatewayForm.provider} onChange={event => {
                  const provider = event.target.value as GatewaySettings['payment']['provider'];
                  setPaymentGatewayForm(previous => ({
                    ...previous,
                    provider,
                    environment: provider === 'clickpesa' ? 'live' : previous.environment,
                    apiKey: '',
                    consumerKey: '',
                    consumerSecret: '',
                    secretKey: '',
                    clientId: '',
                    appName: ''
                  }));
                }} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50">
                  <option value="clickpesa">ClickPesa</option>
                  <option value="pesapal">Pesapal</option>
                  <option value="malipo">Malipo by Tunzaa</option>
                  <option value="azampay">AzamPay (authentication not verified)</option>
                  <option value="selcom" disabled>Selcom (merchant API details required)</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">Environment
                <select value={paymentGatewayForm.environment} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, environment: event.target.value as 'sandbox' | 'live' })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50">
                  {paymentGatewayForm.provider === 'clickpesa'
                    ? <option value="live">Live (ClickPesa has no sandbox)</option>
                    : <><option value="sandbox">Sandbox</option><option value="live">Live</option></>}
                </select>
              </label>
              {paymentGatewayForm.provider === 'clickpesa' && <>
                <label className="block text-xs font-semibold text-slate-700">Client ID
                  <input value={paymentGatewayForm.clientId} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, clientId: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="ClickPesa client ID" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">API key
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.apiKey} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, apiKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.payment.configured && gatewaySettings.payment.provider === 'clickpesa' ? 'Leave blank to keep the saved key' : 'ClickPesa API key'} />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Merchant ID (for existing checkout)
                  <input value={paymentGatewayForm.merchantId} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, merchantId: event.target.value })} maxLength={120} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="Platform merchant account ID" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Checkout URL (for existing checkout)
                  <input type="url" value={paymentGatewayForm.checkoutUrl} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, checkoutUrl: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="https://..." />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Webhook URL
                  <input type="url" value={paymentGatewayForm.webhookUrl} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, webhookUrl: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="Optional HTTPS callback URL" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Webhook signing secret
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.webhookSecret} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, webhookSecret: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.payment.hasWebhookSecret ? 'Leave blank to keep the saved secret' : 'Required for fee-payment callbacks'} />
                  <span className="mt-1 block font-normal text-slate-500">Fee-payment callbacks are rejected unless a signing secret is set here or as CLICKPESA_WEBHOOK_SECRET / CLICKPESA_CHECKSUM_SECRET on the server.</span>
                </label>
              </>}
              {paymentGatewayForm.provider === 'pesapal' && <>
                <label className="block text-xs font-semibold text-slate-700">Consumer key
                  <input value={paymentGatewayForm.consumerKey} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, consumerKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Consumer secret
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.consumerSecret} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, consumerSecret: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.payment.configured && gatewaySettings.payment.provider === 'pesapal' ? 'Leave blank to keep the saved secret' : 'Pesapal consumer secret'} />
                </label>
              </>}
              {paymentGatewayForm.provider === 'malipo' && <>
                <label className="block text-xs font-semibold text-slate-700">API key
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.apiKey} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, apiKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.payment.configured && gatewaySettings.payment.provider === 'malipo' ? 'Leave blank to keep the saved key' : 'Malipo API key'} />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Secret key
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.secretKey} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, secretKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.payment.configured && gatewaySettings.payment.provider === 'malipo' ? 'Leave blank to keep the saved secret' : 'Malipo secret key'} />
                </label>
              </>}
              {paymentGatewayForm.provider === 'azampay' && <>
                <label className="block text-xs font-semibold text-slate-700">App name
                  <input value={paymentGatewayForm.appName} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, appName: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Client ID
                  <input value={paymentGatewayForm.clientId} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, clientId: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Client secret
                  <input type="password" autoComplete="new-password" value={paymentGatewayForm.consumerSecret} onChange={event => setPaymentGatewayForm({ ...paymentGatewayForm, consumerSecret: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
                </label>
                <p className="text-[10px] text-amber-700">Credentials can be saved encrypted, but connection testing is disabled until AzamPay's auth contract is confirmed.</p>
              </>}
              {gatewaySettings?.payment.lastTestedAt && <p className="text-[10px] text-slate-500">Last tested: {new Date(gatewaySettings.payment.lastTestedAt).toLocaleString()}</p>}
              {paymentGatewayForm.provider === 'azampay' && <p className="text-[10px] text-amber-700">AzamPay credentials are saved encrypted, but checkout stays disabled until its authentication and payment contract are verified.</p>}
              {(paymentGatewayForm.provider === 'pesapal' || paymentGatewayForm.provider === 'malipo') && <p className="text-[10px] text-slate-500">Schools can use this provider for subscription checkout. Payment status is verified server-side before package activation.</p>}
              <button type="button" onClick={() => void saveGateway('payment')} disabled={gatewaySaving !== null || gatewayTesting !== null} className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold">
                {gatewaySaving === 'payment' ? 'Saving and testing...' : 'Save & test connection'}
              </button>
              {gatewaySettings?.payment.configured && (
                <button type="button" onClick={() => void testGateway('payment')} disabled={gatewayTesting !== null || gatewaySaving !== null} className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 disabled:opacity-60 text-xs font-bold">
                  {gatewayTesting === 'payment' ? 'Testing connection...' : 'Test saved connection'}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-violet-700" /><h3 className="text-sm font-bold text-slate-900">School SMS gateway</h3></div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${gatewaySettings?.sms.configured && gatewaySettings.sms.provider === smsGatewayForm.provider ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {gatewaySettings?.sms.configured && gatewaySettings.sms.provider === smsGatewayForm.provider ? 'Configured' : 'Not configured'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500">Choose one active SMS provider. Credentials are encrypted and used server-side; schools never see them.</p>
              <label className="block text-xs font-semibold text-slate-700">SMS provider
                <select
                  value={smsGatewayForm.provider}
                  onChange={event => {
                    const provider = event.target.value;
                    if (provider !== 'meseji' && provider !== 'darsms' && provider !== 'africas_talking' && provider !== 'twilio' && provider !== 'newhope') return;
                    setSmsGatewayForm({
                      provider,
                      senderId: '',
                      apiKey: '',
                      secretKey: '',
                      username: '',
                      accountSid: '',
                      authToken: ''
                    });
                  }}
                  className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50"
                >
                  <option value="meseji">Meseji</option>
                  <option value="darsms">DARSMS</option>
                  <option value="africas_talking">Africa's Talking</option>
                  <option value="twilio">Twilio</option>
                  <option value="newhope">NewHope</option>
                </select>
              </label>
              {smsGatewayForm.provider === 'darsms' && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-800">
                  DARSMS documentation lists a development API host. Confirm with DARSMS that it is the correct host for your account before sending production SMS.
                </p>
              )}
              {smsGatewayForm.provider === 'newhope' && (
                <p className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-[10px] text-sky-800">
                  NewHope uses a separate API key and secret key. Sends are rate-limited to 200 requests per minute, and each recipient is sent in an individual request.
                </p>
              )}
              <label className="block text-xs font-semibold text-slate-700">
                {smsGatewayForm.provider === 'twilio' ? 'Sender ID or From number' : smsGatewayForm.provider === 'newhope' ? 'Approved sender ID (max 11 characters)' : 'Sender ID'}
                <input value={smsGatewayForm.senderId} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, senderId: event.target.value })} maxLength={smsGatewayForm.provider === 'newhope' ? 11 : 50} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={smsGatewayForm.provider === 'twilio' ? '+15551234567 or approved sender ID' : smsGatewayForm.provider === 'newhope' ? 'Your approved NewHope sender name' : 'Your registered SMS sender name'} />
              </label>
              {smsGatewayForm.provider !== 'twilio' && <label className="block text-xs font-semibold text-slate-700">API key
                <input type="password" autoComplete="new-password" value={smsGatewayForm.apiKey} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, apiKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.sms.configured && gatewaySettings.sms.provider === smsGatewayForm.provider ? 'Leave blank to keep the saved key' : `${smsProviderLabel(smsGatewayForm.provider)} API key`} />
              </label>}
              {smsGatewayForm.provider === 'newhope' && <label className="block text-xs font-semibold text-slate-700">Secret key
                <input type="password" autoComplete="new-password" value={smsGatewayForm.secretKey} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, secretKey: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.sms.configured && gatewaySettings.sms.provider === 'newhope' ? 'Leave blank to keep the saved secret' : 'NewHope secret key'} />
              </label>}
              {smsGatewayForm.provider === 'africas_talking' && <label className="block text-xs font-semibold text-slate-700">Username
                <input value={smsGatewayForm.username} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, username: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.sms.configured && gatewaySettings.sms.provider === 'africas_talking' ? 'Leave blank to keep the saved username' : 'Africa\'s Talking username'} />
              </label>}
              {smsGatewayForm.provider === 'twilio' && <>
                <label className="block text-xs font-semibold text-slate-700">Account SID
                  <input value={smsGatewayForm.accountSid} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, accountSid: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.sms.configured && gatewaySettings.sms.provider === 'twilio' ? 'Leave blank to keep the saved SID' : 'AC...'} />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Auth token
                  <input type="password" autoComplete="new-password" value={smsGatewayForm.authToken} onChange={event => setSmsGatewayForm({ ...smsGatewayForm, authToken: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.sms.configured && gatewaySettings.sms.provider === 'twilio' ? 'Leave blank to keep the saved token' : 'Twilio auth token'} />
                </label>
              </>}
              {gatewaySettings?.sms.warning && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] text-amber-800">{gatewaySettings.sms.warning}</p>}
              <p className="text-[10px] text-slate-500">SakuraSMS and Briq Solution can be added after their official API details are verified. WhatsApp currently uses Meta Cloud API.</p>
              <label className="block text-xs font-semibold text-slate-700">Test mobile number
                <input type="tel" value={gatewayTestPhone} onChange={event => setGatewayTestPhone(event.target.value)} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="+255..." />
              </label>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[10px] text-slate-600">SMS package quotas still apply to each school. Configure the provider here; schools can then send messages from their SMS tools. A test sends a real SMS and may incur charges.</div>
              <button type="button" onClick={() => void saveGateway('sms')} disabled={gatewaySaving !== null || gatewayTesting !== null} className="w-full py-2.5 rounded-xl bg-violet-700 hover:bg-violet-600 disabled:opacity-60 text-white text-xs font-bold">
                {gatewaySaving === 'sms' ? 'Saving securely...' : 'Save SMS gateway'}
              </button>
              {gatewaySettings?.sms.configured && (
                <button type="button" onClick={() => void testGateway('sms')} disabled={gatewayTesting !== null || gatewaySaving !== null} className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 disabled:opacity-60 text-xs font-bold">
                  {gatewayTesting === 'sms' ? 'Sending test SMS...' : 'Send test SMS'}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-green-700" /><h3 className="text-sm font-bold text-slate-900">WhatsApp Cloud API</h3></div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${gatewaySettings?.whatsapp.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {gatewaySettings?.whatsapp.configured ? 'Connected' : 'Not configured'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500">Shared Meta number for Enterprise schools. Create an approved utility template with two body variables: school name, then message text.</p>
              <label className="block text-xs font-semibold text-slate-700">Phone Number ID
                <input inputMode="numeric" value={whatsappGatewayForm.phoneNumberId} onChange={event => setWhatsappGatewayForm({ ...whatsappGatewayForm, phoneNumberId: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">WhatsApp Business Account ID
                <input inputMode="numeric" value={whatsappGatewayForm.businessAccountId} onChange={event => setWhatsappGatewayForm({ ...whatsappGatewayForm, businessAccountId: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Permanent access token
                <input type="password" autoComplete="new-password" value={whatsappGatewayForm.accessToken} onChange={event => setWhatsappGatewayForm({ ...whatsappGatewayForm, accessToken: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder={gatewaySettings?.whatsapp.hasAccessToken ? 'Leave blank to keep saved token' : 'Meta system-user access token'} />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Approved utility template name
                <input value={whatsappGatewayForm.templateName} onChange={event => setWhatsappGatewayForm({ ...whatsappGatewayForm, templateName: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="school_notice" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Template language code
                <input value={whatsappGatewayForm.templateLanguage} onChange={event => setWhatsappGatewayForm({ ...whatsappGatewayForm, templateLanguage: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="en or en_US" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">Opted-in test number
                <input type="tel" value={whatsappTestPhone} onChange={event => setWhatsappTestPhone(event.target.value)} className="mt-1 w-full p-2.5 border rounded-xl bg-slate-50" placeholder="+255..." />
              </label>
              <label className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-[10px] text-slate-600">
                <input type="checkbox" checked={whatsappTestOptInConfirmed} onChange={event => setWhatsappTestOptInConfirmed(event.target.checked)} className="mt-0.5 accent-green-700" />
                <span>I confirm the test number opted in to WhatsApp messages from this platform.</span>
              </label>
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-[10px] text-amber-800">Only message people who opted in. The test sends a real template message and may incur Meta charges.</div>
              <button type="button" onClick={() => void saveWhatsAppGateway()} disabled={gatewaySaving !== null || gatewayTesting !== null} className="w-full py-2.5 rounded-xl bg-green-700 hover:bg-green-600 disabled:opacity-60 text-white text-xs font-bold">
                {gatewaySaving === 'whatsapp' ? 'Saving securely...' : 'Save WhatsApp gateway'}
              </button>
              {gatewaySettings?.whatsapp.configured && (
                <button type="button" onClick={() => void testGateway('whatsapp')} disabled={gatewayTesting !== null || gatewaySaving !== null} className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 disabled:opacity-60 text-xs font-bold">
                  {gatewayTesting === 'whatsapp' ? 'Sending test WhatsApp...' : 'Send test WhatsApp'}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4"><ClipboardList className="w-5 h-5 text-indigo-600" /><div><h2 className="text-lg font-bold text-slate-900">Platform audit trail</h2>        <p className="text-[11px] text-slate-500">Durable records of security activity, gateway changes, gateway tests, and payment confirmations</p></div></div>
        {platformAuditEvents.length === 0 ? <p className="text-xs text-slate-500">No platform audit events yet.</p> : <div className="space-y-2">{platformAuditEvents.slice(0, 12).map(event => <div key={event.id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"><div><p className="font-bold text-slate-900">{event.action}</p><p className="text-slate-600">{event.details}</p><p className="mt-1 text-[10px] text-slate-500">By {event.actor}</p></div><span className="text-[10px] text-slate-500 whitespace-nowrap">{new Date(event.createdAt).toLocaleString()}</span></div>)}</div>}
        {auditLogs.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">Other recent owner actions (current session)</p>
            <div className="space-y-2">{auditLogs.slice(0, 8).map(log => <div key={log.id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"><div><p className="font-bold text-slate-900">{log.action}</p><p className="text-slate-600">{formatAuditLogDetails(log.action, log.details)}</p><p className="mt-1 text-[10px] text-slate-500">By {log.actor}</p></div><span className="text-[10px] text-slate-500 whitespace-nowrap">{log.time}</span></div>)}</div>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-rose-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">System errors and security events</h2>
              <p className="text-[11px] text-slate-500">
                Server failures, unhandled browser errors, and client-reported authentication events. Refreshes every 30 seconds; stores sanitized summaries for 90 days.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshSystemErrorEvents()}
            disabled={systemErrorEventsLoading}
            className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {systemErrorEventsLoading ? 'Refreshing…' : 'Refresh logs'}
          </button>
        </div>
        <p className="mb-3 text-[10px] text-slate-500">
          Request bodies, passwords, tokens, and stack traces are not shown. Use the request ID to correlate with the hosting provider’s server logs.
          {systemErrorEventsUpdatedAt ? ` Last checked ${new Date(systemErrorEventsUpdatedAt).toLocaleTimeString()}.` : ''}
        </p>
        {systemErrorEventsError && (
          <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {systemErrorEventsError}
          </p>
        )}
        {systemErrorEventsLoading && systemErrorEvents.length === 0 ? (
          <p className="text-xs text-slate-500">Loading system logs…</p>
        ) : systemErrorEvents.length === 0 ? (
          <p className="text-xs text-slate-500">No recent system or security events have been recorded.</p>
        ) : (
          <div className="space-y-2">
            {systemErrorEvents.map(event => (
              <article key={event.id} className="rounded-xl border border-rose-100 bg-rose-50/40 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-rose-100 px-2 py-1 text-[10px] font-bold uppercase text-rose-800">
                      {event.source}
                    </span>
                    <span className="font-mono text-[10px] text-slate-600">
                      {event.statusCode === null ? event.method : `${event.method} · HTTP ${event.statusCode}`}
                    </span>
                    <span className="font-mono text-[10px] text-slate-700">{event.endpoint}</span>
                  </div>
                  <time className="text-[10px] text-slate-500">{new Date(event.createdAt).toLocaleString()}</time>
                </div>
                <p className="mt-2 font-semibold text-slate-900">{event.summary}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-600">
                  <span>Request ID: <code>{event.requestId || 'unavailable'}</code></span>
                  {event.screen && <span>Screen: <code>{event.screen}</code></span>}
                  {event.actorUserId && <span>User ID: <code>{event.actorUserId}</code></span>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">Register new school on platform</h2>
            <span className="text-[10px] text-slate-500 uppercase tracking-wider">Owner onboarding</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">School name</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                placeholder="e.g. Green Valley Academy"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Region</label>
              <select
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
              >
                <option>Dar es Salaam</option>
                <option>Arusha</option>
                <option>Dodoma</option>
                <option>Morogoro</option>
                <option>Mwanza</option>
                <option>Mbeya</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary contact</label>
              <input
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: filterPersonNameInput(e.target.value) })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                placeholder="Head teacher or founder"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Contact email</label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                placeholder="admin@school.ac.tz"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Platform package</label>
              <select
                value={form.packageName}
                onChange={(e) => handlePackageChange(e.target.value as OwnerSchool['packageName'])}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
              >
                {packagePlans.map(plan => <option key={plan.name} value={plan.name}>{plan.displayName}</option>)}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Monthly subscription (TZS)</label>
              <input
                type="number"
                value={form.monthlyFee}
                onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Billing cycle</label>
              <select
                value={form.billingCycle}
                onChange={(e) => setForm({ ...form, billingCycle: e.target.value as 'monthly' | 'yearly' })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly (10% discount)</option>
              </select>
              <p className="mt-1 text-[10px] text-emerald-700">
                {form.billingCycle === 'yearly'
                  ? `Annual total: TZS ${annualPrice(Number(form.monthlyFee) || 0).toLocaleString()}`
                  : 'Pay monthly with no annual discount'}
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as OwnerSchool['status'] })}
                className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Pending Approval">Pending Approval</option>
                <option value="Trial">Trial</option>
                <option value="Active">Active</option>
              </select>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={handleAddSchool}
              disabled={packagePlansLoading || Boolean(packagePlansError)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              Save school registration
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_0.9fr] gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Registered schools</h2>
              <p className="text-[11px] text-slate-500">All schools currently using the TSMS platform</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input value={schoolQuery} onChange={event => setSchoolQuery(event.target.value)} placeholder="Search schools..." className="px-3 py-2 border border-slate-300 rounded-lg text-xs" />
              <select value={schoolStatusFilter} onChange={event => setSchoolStatusFilter(event.target.value as typeof schoolStatusFilter)} className="px-3 py-2 border border-slate-300 rounded-lg text-xs"><option>All</option><option>Active</option><option>Trial</option><option>Pending Approval</option><option>Expired</option><option>Suspended</option></select>
              <button type="button" onClick={downloadBackup} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700"><Download className="w-3.5 h-3.5" /> Backup</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-600">School</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Region</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Plan</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Status</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Billed amount</th>
                  <th className="px-4 py-3 font-semibold text-slate-600">Action</th>
                </tr>
              </thead>
              <tbody>
                {schoolsLoading && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Loading registered schools...</td></tr>
                )}
                {!schoolsLoading && schoolsError && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-red-700">{schoolsError}</td></tr>
                )}
                {!schoolsLoading && !schoolsError && visibleSchools.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No schools have been registered yet.</td></tr>
                )}
                {visibleSchools.map((school) => (
                  <tr key={school.id} className="border-t border-slate-200 hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-bold text-slate-900">{school.name}</p>
                        <p className="text-[10px] text-slate-500">{school.contactName} • {school.contactEmail}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{school.region}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex px-2 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                        {school.status === 'Trial' && !school.subscriptionEndsOn
                          ? 'Free Trial Preview'
                          : packagePlanLabel(school.packageName)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const status = getSchoolStatus(school);
                        return (
                      <span className={`inline-flex px-2 py-1 rounded-full text-[10px] font-bold border ${
                        status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : status === 'Pending Approval'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : status === 'Expired'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}>
                        {status === 'Trial' ? '30-day Trial' : status}
                      </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-800">
                      {school.status === 'Trial' && !school.subscriptionEndsOn
                        ? 'No charge'
                        : `TZS ${school.billedAmount.toLocaleString()}`}
                      <span className="block text-[10px] text-slate-500 font-sans">{school.billingCycle}</span>
                      {school.status === 'Trial' && <span className="block text-[10px] text-sky-700 font-sans">30 days included</span>}
                      {school.trialEndsOn && <span className="block text-[10px] text-slate-500 font-sans">Trial ends {school.trialEndsOn}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5"><button type="button" onClick={() => startEditingSchool(school)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700 hover:bg-white"><Pencil className="w-3 h-3" /> Edit</button><button type="button" onClick={() => toggleSchoolSuspension(school)} className="px-2 py-1.5 rounded-lg border border-slate-300 text-[10px] font-bold text-slate-700">{school.status === 'Suspended' ? 'Restore' : 'Suspend'}</button></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {editingSchoolId && (
            <div className="border-t border-slate-200 bg-slate-50 p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div><h3 className="text-base font-bold text-slate-900">Edit school account</h3><p className="text-[11px] text-slate-500">Update access, contacts, package, and assistant details.</p></div>
                <button type="button" onClick={closeSchoolEditor} disabled={adminRecoverySending || schoolSaving} className="p-1.5 rounded-lg text-slate-500 hover:bg-white disabled:opacity-50"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label className="font-semibold text-slate-700">Package<select value={schoolEdit.packageName} onChange={event => setSchoolEdit({ ...schoolEdit, packageName: event.target.value as OwnerSchool['packageName'] })} className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal">{packagePlans.map(plan => <option key={plan.name} value={plan.name}>{plan.displayName}</option>)}</select></label>
                <label className="font-semibold text-slate-700">Billing cycle<select value={schoolEdit.billingCycle} onChange={event => setSchoolEdit({ ...schoolEdit, billingCycle: event.target.value as 'monthly' | 'yearly' })} className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal"><option value="monthly">Monthly</option><option value="yearly">Yearly (10% discount)</option></select></label>
                <label className="font-semibold text-slate-700">Status<select value={schoolEdit.status} onChange={event => setSchoolEdit({ ...schoolEdit, status: event.target.value as OwnerSchool['status'] })} className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal"><option>Active</option><option>Trial</option><option>Pending Approval</option><option>Expired</option></select></label>
                <label className="font-semibold text-slate-700">Primary contact<input value={schoolEdit.contactName} onChange={event => setSchoolEdit({ ...schoolEdit, contactName: filterPersonNameInput(event.target.value) })} className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal" /></label>
                <label className="font-semibold text-slate-700">Primary email<input type="email" maxLength={254} value={schoolEdit.contactEmail} onChange={event => setSchoolEdit({ ...schoolEdit, contactEmail: event.target.value })} className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal" /></label>
                <label className="font-semibold text-slate-700">Assistant name<input value={schoolEdit.assistantName} onChange={event => setSchoolEdit({ ...schoolEdit, assistantName: filterPersonNameInput(event.target.value) })} placeholder="Optional assistant" className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal" /></label>
                <label className="font-semibold text-slate-700">Assistant email<input type="email" maxLength={254} value={schoolEdit.assistantEmail} onChange={event => setSchoolEdit({ ...schoolEdit, assistantEmail: event.target.value })} placeholder="assistant@school.ac.tz" className="mt-1 w-full p-2.5 border border-slate-300 rounded-xl bg-white font-normal" /></label>
                <label className="font-semibold text-slate-700">Administrator account
                  <select
                    value={schoolEdit.administratorId}
                    onChange={event => setSchoolEdit({ ...schoolEdit, administratorId: event.target.value })}
                    disabled={schoolAdministratorsLoading || schoolAdministrators.length === 0}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 font-normal disabled:opacity-60"
                  >
                    {schoolAdministratorsLoading && <option value="">Loading administrators...</option>}
                    {!schoolAdministratorsLoading && schoolAdministrators.length === 0 && <option value="">No administrator accounts found</option>}
                    {schoolAdministrators.map(account => (
                      <option key={account.id} value={account.id}>{account.name} ({account.email}) - {account.role}</option>
                    ))}
                  </select>
                </label>
                {schoolAdministratorsError && <p role="alert" className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">{schoolAdministratorsError}</p>}
                <div className="md:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="mb-3 text-xs text-amber-900">A recovery email will be sent to the selected administrator. They will choose a new password from the email link; TSMS will not see or store their new password.</p>
                  <button
                    type="button"
                    onClick={() => void sendSchoolAdministratorPasswordRecovery()}
                    disabled={adminRecoverySending || schoolSaving || schoolAdministratorsLoading || !schoolEdit.administratorId}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    {adminRecoverySending ? 'Sending recovery email...' : 'Send password recovery email'}
                  </button>
                </div>
              </div>
              <div className="mt-4 flex justify-end"><button type="button" onClick={saveSchoolEdit} disabled={schoolSaving || adminRecoverySending || packagePlansLoading || Boolean(packagePlansError)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold"><Save className="w-4 h-4" /> {schoolSaving ? 'Saving...' : 'Save school changes'}</button></div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">School SaaS pricing</h2>
              <DollarSign className="w-5 h-5 text-amber-600" />
            </div>

            <div className="space-y-3">
              {packagePlans.map((plan) => (
                <div
                  key={plan.name}
                  className={`p-3 rounded-xl border ${plan.name === 'Growth' ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      {editingPlan === plan.name ? (
                        <input
                          aria-label={`${plan.displayName} package name`}
                          value={editingPlanName}
                          maxLength={40}
                          onChange={event => setEditingPlanName(event.target.value)}
                          className="w-full px-2 py-1 text-xs font-bold border border-emerald-400 rounded-lg bg-white"
                        />
                      ) : (
                        <p className="font-bold text-slate-900">{plan.displayName}</p>
                      )}
                      <p className="text-[10px] text-slate-500">{plan.description}</p>
                    </div>
                    <div className="text-right">
                      {editingPlan === plan.name ? (
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-bold text-slate-600">TZS</span>
                          <input
                            aria-label={`${plan.displayName} monthly price`}
                            type="number"
                            min="1"
                            max="1000000000"
                            value={editingFee}
                            onChange={(e) => setEditingFee(e.target.value)}
                            className="w-28 px-2 py-1 text-right text-xs font-bold border border-emerald-400 rounded-lg bg-white focus:outline-none"
                          />
                        </div>
                      ) : (
                        <p className="font-black text-slate-900">TZS {plan.monthlyFee.toLocaleString()}</p>
                      )}
                      <p className="text-[10px] text-slate-500">per month</p>
                        {editingPlan !== plan.name && (
                          <p className="text-[10px] font-semibold text-emerald-700">
                            TZS {annualPrice(plan.monthlyFee).toLocaleString()} yearly
                          </p>
                        )}
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 text-[10px] text-slate-600">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex justify-end gap-2">
                    {editingPlan === plan.name ? (
                      <>
                        <button
                          type="button"
                          onClick={cancelEditingPlan}
                          disabled={packagePlansSaving}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-[10px] font-bold hover:bg-white"
                        >
                          <X className="w-3 h-3" /> Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void savePackagePlan(plan.name)}
                          disabled={packagePlansSaving}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-500 disabled:opacity-60"
                        >
                          <Save className="w-3 h-3" /> {packagePlansSaving ? 'Saving...' : 'Save plan'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditingPlan(plan.name, plan.displayName, plan.monthlyFee)}
                        disabled={packagePlansLoading || Boolean(packagePlansError) || packagePlansSaving}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-[10px] font-bold hover:bg-white disabled:opacity-60"
                      >
                        <Pencil className="w-3 h-3" /> Edit package
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {packagePlansLoading && <p className="mt-3 text-xs text-slate-500">Loading shared package settings...</p>}
            {packagePlansError && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{packagePlansError}</p>}
            <p className="mt-3 text-[10px] text-slate-500">Names and prices are shared platform-wide. Updated prices apply to new and renewal checkouts; active paid terms are not changed.</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Landmark className="w-5 h-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-slate-900">Payment model</h2>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex justify-between gap-3">
                <span>Setup fee</span>
                <span className="font-bold">TZS {Number(paymentModel.setupFee).toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Annual contract</span>
                <span className="font-bold">{paymentModel.contractMonths} months</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Billing cycle</span>
                <span className="font-bold">{paymentModel.billingCycle}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Support tier</span>
                <span className="font-bold">{paymentModel.supportTier}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPricingReview(prev => !prev)}
              className="mt-5 inline-flex items-center gap-2 w-full justify-center px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
            >
              {showPricingReview ? 'Close pricing review' : 'Review platform pricing'}
              {showPricingReview ? <X className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            </button>

            {showPricingReview && (
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Setup fee (TZS)</label>
                  <input
                    type="number"
                    min="0"
                    value={paymentModel.setupFee}
                    onChange={(e) => setPaymentModel({ ...paymentModel, setupFee: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Contract length (months)</label>
                  <input
                    type="number"
                    min="1"
                    value={paymentModel.contractMonths}
                    onChange={(e) => setPaymentModel({ ...paymentModel, contractMonths: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Billing cycle</label>
                  <select
                    value={paymentModel.billingCycle}
                    onChange={(e) => setPaymentModel({ ...paymentModel, billingCycle: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                  >
                    <option>Monthly</option>
                    <option>Yearly (10% discount)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Support tier</label>
                  <select
                    value={paymentModel.supportTier}
                    onChange={(e) => setPaymentModel({ ...paymentModel, supportTier: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-xl bg-slate-50 focus:border-emerald-500 focus:outline-none"
                  >
                    <option>Standard</option>
                    <option>Priority</option>
                    <option>Dedicated</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={savePaymentModel}
                  className="inline-flex items-center gap-2 w-full justify-center px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500"
                >
                  <Save className="w-4 h-4" /> Save payment model
                </button>
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 shadow-sm text-white">
            <div className="flex items-center gap-2 mb-4">
              <CalendarCheck2 className="w-5 h-5 text-emerald-400" />
              <h2 className="text-lg font-bold">How schools pay</h2>
            </div>
            <ol className="space-y-3 text-xs text-slate-300">
              <li className="flex gap-3"><span className="text-emerald-400 font-bold">1.</span><span>School uses TSMS free for 30 days.</span></li>
              <li className="flex gap-3"><span className="text-emerald-400 font-bold">2.</span><span>Before the trial ends, choose monthly or yearly billing.</span></li>
              <li className="flex gap-3"><span className="text-emerald-400 font-bold">3.</span><span>Pay the setup fee and selected package amount using mobile money or bank transfer.</span></li>
              <li className="flex gap-3"><span className="text-emerald-400 font-bold">4.</span><span>TSMS owner confirms payment and keeps the school active.</span></li>
            </ol>
            <div className="mt-4 pt-4 border-t border-slate-700 text-[11px] text-slate-300 space-y-1">
              <p><span className="font-semibold text-white">Accepted channels:</span> M-Pesa, Tigo Pesa, Airtel Money, bank transfer</p>
              <p><span className="font-semibold text-white">Annual saving:</span> 10% discount on the package subscription</p>
              <p><span className="font-semibold text-white">Access after expiry:</span> paused until payment is confirmed</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
