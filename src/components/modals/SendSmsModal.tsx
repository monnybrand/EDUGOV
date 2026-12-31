import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Send, PhoneCall, CheckCircle2, MessageSquare } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Student } from '../../types';
import { apiFetch } from '../../lib/api';
import { getAcademicTerms } from '../../lib/schoolSettings';
import { formatSmsProviderError } from '../../lib/smsProviderUi';
import { hasSchoolEntitlement } from '../../lib/packages';

type SmsHistoryEntry = {
  id: string;
  createdBy: string;
  providerBatchId: string;
  recipientCount: number;
  status: string;
  errorMessage: string;
  createdAt: string;
};

interface SendSmsModalProps {
  student: Student | null;
  isOpen: boolean;
  onClose: () => void;
}

export const SendSmsModal: React.FC<SendSmsModalProps> = ({ student, isOpen, onClose }) => {
  const { t, school, currentUser, addNotification } = useApp();
  const [template, setTemplate] = useState<'attendance' | 'fees' | 'academic' | 'custom'>('attendance');
  const [channel, setChannel] = useState<'sms' | 'whatsapp'>('sms');
  const [whatsappOptInConfirmed, setWhatsappOptInConfirmed] = useState(false);
  const [customText, setCustomText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [smsHistory, setSmsHistory] = useState<SmsHistoryEntry[]>([]);
  const [smsUsage, setSmsUsage] = useState<{ used: number; quota: number | null; month: string } | null>(null);
  const [retryingSmsId, setRetryingSmsId] = useState('');
  const addNotificationRef = useRef(addNotification);
  addNotificationRef.current = addNotification;
  const smsAvailable = hasSchoolEntitlement(school, school?.createdAt, 'sms');
  const whatsappAvailable = hasSchoolEntitlement(school, school?.createdAt, 'whatsapp');

  const loadSmsHistory = useCallback(async () => {
    const schoolId = currentUser?.schoolId;
    if (!schoolId) return;
    setHistoryLoading(true);
    try {
      const response = await apiFetch(`/api/sms/history/${encodeURIComponent(schoolId)}`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'SMS history could not be loaded.');
      setSmsHistory(Array.isArray(result.messages) ? result.messages : []);
      setSmsUsage(result.usage || null);
    } catch (error) {
      addNotificationRef.current({
        title: 'SMS usage unavailable',
        message: error instanceof Error ? error.message : 'SMS usage and history could not be loaded.',
        type: 'warning'
      });
    } finally {
      setHistoryLoading(false);
    }
  }, [currentUser?.schoolId]);

  useEffect(() => {
    if (!isOpen || !currentUser?.schoolId) return;
    setSmsHistory([]);
    setSmsUsage(null);
    void loadSmsHistory();
  }, [isOpen, currentUser?.schoolId, loadSmsHistory]);

  if (!isOpen || !student) return null;

  const defaultTemplates = {
    attendance: `Shule ya ${school?.name || 'School'}: Taarifa kwa Mzazi/Mlezi wa ${student.firstName} ${student.lastName} (${student.admissionNumber}). Mwanafunzi wako amefika salama shuleni leo na mahudhurio yake ni ${student.attendanceRate ?? 100}%.`,
    fees: `Shule ya ${school?.name || 'School'}: Kumbukumbu ya ada kwa ${student.firstName} ${student.lastName}. Kiasi kilichobaki: TZS ${(student.balanceDue ?? 0).toLocaleString()}. Asante.`,
    academic: `Shule ya ${school?.name || 'School'}: Matokeo ya Mtihani wa ${getAcademicTerms(school?.academicTerms)[0]?.name || 'Muhula'} ya ${student.firstName} ${student.lastName} (Nafasi #${student.rankInClass ?? 1}/${student.totalStudentsInClass ?? 48}, ${student.projectedDivision || 'Division I'} - Pointi ${student.projectedPoints ?? 7}) yametolewa.`,
    custom: customText
  };
  const smsQuotaExhausted = Boolean(
    smsUsage && smsUsage.quota !== null && smsUsage.used >= smsUsage.quota
  );

  const refreshDeliveryStatus = async (batchId: string) => {
    try {
      const response = await apiFetch(`/api/sms/stats/${encodeURIComponent(batchId)}?schoolId=${encodeURIComponent(currentUser?.schoolId || '')}`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Delivery status could not be refreshed.');
      await loadSmsHistory();
    } catch (error) {
      addNotification({
        title: 'Delivery status unavailable',
        message: error instanceof Error ? error.message : 'Delivery status could not be refreshed.',
        type: 'warning'
      });
    }
  };

  const retrySms = async (smsId: string) => {
    if (!currentUser?.schoolId) return;
    setRetryingSmsId(smsId);
    try {
      const response = await apiFetch(`/api/sms/retry/${encodeURIComponent(smsId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: currentUser.schoolId })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'SMS retry failed.');
      addNotification({
        title: 'SMS retry submitted',
        message: `Retry status: ${result.status || 'queued'}.`,
        type: 'success'
      });
      await loadSmsHistory();
    } catch (error) {
      addNotification({
        title: 'SMS retry failed',
        message: error instanceof Error ? error.message : 'The SMS could not be retried.',
        type: 'error'
      });
    } finally {
      setRetryingSmsId('');
    }
  };

  const handleSend = async () => {
    const message = defaultTemplates[template].trim();
    if (!message || !student.guardianPhone) return;
    if (channel === 'whatsapp' && !whatsappOptInConfirmed) {
      addNotification({
        title: 'WhatsApp opt-in required',
        message: 'Confirm that this guardian opted in before sending a WhatsApp message.',
        type: 'warning'
      });
      return;
    }

    setSending(true);
    try {
      const isWhatsApp = channel === 'whatsapp';
      const response = await apiFetch(isWhatsApp ? '/api/whatsapp/send' : '/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          message,
          contacts: student.guardianPhone,
          consentConfirmed: isWhatsApp ? whatsappOptInConfirmed : undefined
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (!isWhatsApp && result.status === 'unknown') {
          setSending(false);
          addNotification({
            title: 'SMS status not confirmed',
            message: result.error || 'The provider did not confirm whether the SMS was accepted. Its quota remains reserved until the outcome is confirmed.',
            type: 'warning'
          });
          await loadSmsHistory();
          return;
        }
        throw new Error(isWhatsApp
          ? result.error || 'WhatsApp could not be sent.'
          : formatSmsProviderError(result, 'SMS could not be sent.'));
      }

      setSending(false);
      setSentSuccess(true);
      const partial = result.status === 'partial';
      addNotification({
        title: partial
          ? `${isWhatsApp ? 'WhatsApp' : 'SMS'} partially sent`
          : isWhatsApp ? 'WhatsApp message accepted' : `SMS Sent to ${student.guardianName}`,
        message: isWhatsApp
          ? `${result.acceptedRecipients || 0} accepted by Meta; ${result.failedRecipients || 0} failed. Delivery is not confirmed. ${result.details || ''}`.trim()
          : partial
            ? `${result.acceptedRecipients || 0} recipient(s) accepted; ${result.failedRecipients || 0} failed; ${result.unknownRecipients || 0} unconfirmed. ${result.details || ''}`.trim()
            : `${result.provider || 'SMS'} ${result.status || 'queued'}. Batch: ${result.batchId || result.smsId || 'pending'}`,
        type: partial ? 'warning' : 'success'
      });
      if (!isWhatsApp) await loadSmsHistory();
      setTimeout(() => setSentSuccess(false), 1500);
    } catch (error) {
      setSending(false);
      if (channel === 'sms') await loadSmsHistory();
      addNotification({
        title: channel === 'whatsapp' ? 'WhatsApp not sent' : 'SMS not sent',
        message: error instanceof Error ? error.message : 'The messaging service is unavailable.',
        type: 'error'
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg max-h-[90vh] overflow-y-auto w-full text-white shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <MessageSquare className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm sm:text-base">
              {t(`Send Parent ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} Alert`, `Tuma Ujumbe wa ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} kwa Mzazi`)}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          {whatsappAvailable && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-700 bg-slate-800 p-1">
                {(['sms', 'whatsapp'] as const).map(option => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setChannel(option)}
                    className={`rounded-lg py-2 font-bold capitalize ${channel === option ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    {option === 'sms' ? 'SMS' : 'WhatsApp'}
                  </button>
                ))}
              </div>
              {channel === 'whatsapp' && (
                <label className="flex items-start gap-2 rounded-lg border border-amber-700/70 bg-amber-950/30 p-3 text-amber-200">
                  <input
                    type="checkbox"
                    checked={whatsappOptInConfirmed}
                    onChange={event => setWhatsappOptInConfirmed(event.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span>I confirm this guardian has opted in to receive WhatsApp messages from the school. Messages use the platform's approved template.</span>
                </label>
              )}
            </div>
          )}

          {/* Guardian Info */}
          <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700 flex items-center justify-between">
            <div>
              <p className="text-slate-400 font-medium">{t("Recipient (Guardian)", "Mpokeaji (Mzazi/Mlezi)")}:</p>
              <p className="font-bold text-slate-200">{student.guardianName} ({student.guardianRelation})</p>
            </div>
            <div className="flex items-center space-x-1.5 font-mono text-emerald-400 font-bold bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-800">
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{student.guardianPhone}</span>
            </div>
          </div>

          {channel === 'sms' && smsAvailable && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-800 bg-emerald-950/40 p-3">
              <div>
                <p className="font-bold text-emerald-200">School SMS allowance</p>
                {smsUsage ? (
                  <p className="mt-1 text-[10px] text-emerald-100">
                    {smsUsage.quota === null
                      ? `${smsUsage.used} sent or pending this month · unlimited package`
                      : `${Math.max(0, smsUsage.quota - smsUsage.used)} of ${smsUsage.quota} messages remaining this month · ${smsUsage.used} used or reserved`}
                  </p>
                ) : (
                  <p className="mt-1 text-[10px] text-emerald-100">
                    {historyLoading ? 'Loading monthly usage...' : 'Monthly usage is unavailable.'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void loadSmsHistory()}
                disabled={historyLoading}
                className="shrink-0 rounded-lg border border-emerald-700 px-2.5 py-1.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900 disabled:opacity-50"
              >
                {historyLoading ? 'Loading...' : 'Refresh'}
              </button>
            </div>
          )}

          {/* Template Selectors */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">
              {t("Message Category Template", "Aina ya Ujumbe")}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTemplate('attendance')}
                className={`p-2 rounded-lg text-left transition-all border ${
                  template === 'attendance'
                    ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {t("1. Attendance Roll Call", "1. Mahudhurio")}
              </button>
              <button
                type="button"
                onClick={() => setTemplate('fees')}
                className={`p-2 rounded-lg text-left transition-all border ${
                  template === 'fees'
                    ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {t("2. Fee Balance Reminder", "2. Ukumbusho wa Ada")}
              </button>
              <button
                type="button"
                onClick={() => setTemplate('academic')}
                className={`p-2 rounded-lg text-left transition-all border ${
                  template === 'academic'
                    ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {t("3. Exam Results Released", "3. Matokeo ya Mtihani")}
              </button>
              <button
                type="button"
                onClick={() => setTemplate('custom')}
                className={`p-2 rounded-lg text-left transition-all border ${
                  template === 'custom'
                    ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {t("4. Custom SMS Text", "4. Ujumbe Maalum")}
              </button>
            </div>
          </div>

          {/* Message Preview / Editor */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              {t(`Message Content (${channel === 'whatsapp' ? 'Approved WhatsApp Template' : 'SMS Gateway'})`, "Maudhui ya Ujumbe")}
            </label>
            {template === 'custom' ? (
              <textarea
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Andika ujumbe maalum hapa..."
                rows={4}
                className="w-full p-2.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            ) : (
              <div className="p-3 bg-slate-800/90 rounded-lg border border-slate-700 text-slate-200 italic font-mono text-[11px] leading-relaxed">
                "{defaultTemplates[template]}"
              </div>
            )}
            <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1 font-mono">
              <span>Sender ID: <strong>{school?.name || 'School'}</strong></span>
              <span>{channel === 'whatsapp' ? 'Approved Meta template' : 'Configured school SMS route'}</span>
            </div>
          </div>

            <section className="border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => {
                  const next = !showHistory;
                  setShowHistory(next);
                  if (next) void loadSmsHistory();
                }}
                className="text-emerald-300 font-bold hover:text-emerald-200"
              >
                {showHistory ? 'Hide SMS history' : 'View SMS history and usage'}
              </button>
              {showHistory && (
                <div className="mt-3 rounded-xl border border-slate-700 bg-slate-800/70 p-3 space-y-2">
                  <div className="flex justify-between items-center">
                    <p className="font-bold text-slate-200">Recent school SMS</p>
                    <button type="button" onClick={() => void loadSmsHistory()} disabled={historyLoading} className="text-[10px] text-emerald-300 disabled:opacity-50">
                      {historyLoading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>
                  {smsHistory.length === 0 ? (
                    <p className="text-[10px] text-slate-400">{historyLoading ? 'Loading history...' : 'No messages recorded yet.'}</p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-2">
                      {smsHistory.map(entry => (
                        <div key={entry.id} className="rounded-lg border border-slate-700 p-2 text-[10px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold uppercase text-slate-200">{entry.status}</span>
                            <span className="text-slate-400">{entry.recipientCount} recipient{entry.recipientCount === 1 ? '' : 's'}</span>
                          </div>
                          <p className="mt-1 text-slate-500">{new Date(entry.createdAt).toLocaleString()}</p>
                          {entry.createdBy && <p className="text-slate-500">Sender account: {entry.createdBy.slice(0, 8)}</p>}
                          {entry.errorMessage && <p className="mt-1 text-rose-300">{entry.errorMessage}</p>}
                          <div className="mt-1 flex gap-3">
                            {entry.providerBatchId && ['queued', 'sent', 'partial', 'unknown'].includes(entry.status) && (
                              <button type="button" onClick={() => void refreshDeliveryStatus(entry.providerBatchId)} className="text-emerald-300">Refresh status</button>
                            )}
                            {entry.status === 'failed' && (
                              <button type="button" onClick={() => void retrySms(entry.id)} disabled={retryingSmsId === entry.id} className="text-amber-300 disabled:opacity-50">
                                {retryingSmsId === entry.id ? 'Retrying...' : 'Retry failed batch'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

          {/* Action buttons */}
          <div className="pt-3 border-t border-slate-800 flex justify-end space-x-2">
            <button
              onClick={onClose}
              disabled={sending}
              className="px-4 py-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            >
              {t("Cancel", "Ghairi")}
            </button>
            <button
              onClick={handleSend}
              disabled={sending || sentSuccess || (channel === 'sms' && smsQuotaExhausted)}
              className={`flex items-center space-x-1.5 px-4 py-2 rounded-lg font-bold text-white transition-colors ${
                sentSuccess 
                  ? 'bg-emerald-600' 
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {sentSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t("Dispatched!", "Imetumwa!")}</span>
                </>
              ) : sending ? (
                <span>{t(`Sending ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}...`, "Inatuma...")}</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t(`Send ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}`, `Tuma ${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} Sasa`)}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
