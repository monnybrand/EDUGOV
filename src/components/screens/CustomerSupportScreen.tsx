import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock3, ExternalLink, Globe2, LifeBuoy, Mail, MessageCircle, Phone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import {
  DEFAULT_SUPPORT_CONTACT,
  hasSupportContactMethod,
  parseSupportContactSettings,
  SupportContactSettings
} from '../../lib/supportContact';

export const CustomerSupportScreen: React.FC = () => {
  const { canGoBack, currentUser, getDefaultScreenForRole, goBack, navigateTo, t } = useApp();
  const [contact, setContact] = useState<SupportContactSettings>(DEFAULT_SUPPORT_CONTACT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/support/contact')
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Support details could not be loaded.');
        return data as { contact?: unknown };
      })
      .then(data => {
        const parsed = parseSupportContactSettings(data.contact);
        if (!parsed) throw new Error('The saved support details are invalid.');
        if (active) setContact(parsed);
      })
      .catch(loadError => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Support details could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const goBackToPreviousScreen = () => {
    if (canGoBack) {
      goBack();
      return;
    }
    navigateTo(currentUser ? getDefaultScreenForRole(currentUser.role) : 'login');
  };

  const contactActions = [
    contact.email && {
      label: t('Email support', 'Tuma barua pepe kwa msaada'),
      detail: contact.email,
      href: `mailto:${contact.email}`,
      icon: Mail,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-100'
    },
    contact.phone && {
      label: t('Call support', 'Piga simu kwa msaada'),
      detail: contact.phone,
      href: `tel:${contact.phone.replace(/[^\d+]/g, '')}`,
      icon: Phone,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-100'
    },
    contact.whatsapp && {
      label: t('WhatsApp support', 'Msaada kupitia WhatsApp'),
      detail: `+${contact.whatsapp}`,
      href: `https://wa.me/${contact.whatsapp}`,
      icon: MessageCircle,
      color: 'text-green-700 bg-green-50 border-green-100'
    },
    contact.website && {
      label: t('Support website', 'Tovuti ya msaada'),
      detail: contact.website,
      href: contact.website,
      icon: Globe2,
      color: 'text-sky-700 bg-sky-50 border-sky-100',
      external: true
    }
  ].filter((action): action is NonNullable<typeof action> => Boolean(action));

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-950 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600">
              <LifeBuoy className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold">{t('TSMS Customer Support', 'Msaada kwa Wateja wa TSMS')}</p>
              <p className="text-xs text-slate-400">{t('Tanzania Schools Management System', 'Mfumo wa Usimamizi wa Shule wa Tanzania')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={goBackToPreviousScreen}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            {currentUser ? t('Back to portal', 'Rudi kwenye mfumo') : t('Back', 'Rudi')}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">{t('We are here to help', 'Tuko hapa kukusaidia')}</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">{contact.organizationName}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            {t(
              'Get in touch for help with your TSMS account, school setup, subscriptions, or using the platform.',
              'Wasiliana nasi upate msaada kuhusu akaunti yako ya TSMS, usanidi wa shule, usajili wa huduma, au matumizi ya mfumo.'
            )}
          </p>
        </section>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}

        {loading ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">{t('Loading support details...', 'Inapakia taarifa za msaada...')}</p>
        ) : !error && !hasSupportContactMethod(contact) ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            {t('Support contact details have not been configured yet. Please check back later.', 'Taarifa za mawasiliano ya msaada bado hazijawekwa. Tafadhali jaribu tena baadaye.')}
          </p>
        ) : !error && (
          <section aria-label={t('Contact support', 'Wasiliana na msaada')} className="grid gap-4 sm:grid-cols-2">
            {contactActions.map(action => {
              const Icon = action.icon;
              return (
                <a
                  key={action.label}
                  href={action.href}
                  target={'external' in action && action.external ? '_blank' : undefined}
                  rel={'external' in action && action.external ? 'noreferrer' : undefined}
                  className="flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
                >
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${action.color}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-slate-900">{action.label}</span>
                    <span className="mt-1 block break-all text-sm text-slate-600">{action.detail}</span>
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
                </a>
              );
            })}
            {contact.officeHours && (
              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:col-span-2">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-700">
                  <Clock3 className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900">{t('Support hours', 'Saa za msaada')}</span>
                  <span className="mt-1 block whitespace-pre-wrap text-sm text-slate-600">{contact.officeHours}</span>
                </span>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
};
