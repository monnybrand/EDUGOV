import React, { useState } from 'react';
import { X, Send, PhoneCall, CheckCircle2, MessageSquare } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Student } from '../../types';
import { apiFetch } from '../../lib/api';

interface SendSmsModalProps {
  student: Student | null;
  isOpen: boolean;
  onClose: () => void;
}

export const SendSmsModal: React.FC<SendSmsModalProps> = ({ student, isOpen, onClose }) => {
  const { t, school, currentUser, addNotification } = useApp();
  const [template, setTemplate] = useState<'attendance' | 'fees' | 'academic' | 'custom'>('attendance');
  const [customText, setCustomText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);

  if (!isOpen || !student) return null;

  const defaultTemplates = {
    attendance: `Shule ya ${school?.name || 'School'}: Taarifa kwa Mzazi/Mlezi wa ${student.firstName} ${student.lastName} (${student.admissionNumber}). Mwanafunzi wako amefika salama shuleni leo na mahudhurio yake ni ${student.attendanceRate ?? 100}%.`,
    fees: `Shule ya ${school?.name || 'School'}: Kumbukumbu ya ada kwa ${student.firstName} ${student.lastName}. Kiasi kilichobaki: TZS ${(student.balanceDue ?? 0).toLocaleString()}. Asante.`,
    academic: `Shule ya ${school?.name || 'School'}: Matokeo ya Mtihani wa Muhula wa 1 ya ${student.firstName} ${student.lastName} (Nafasi #${student.rankInClass ?? 1}/${student.totalStudentsInClass ?? 48}, ${student.projectedDivision || 'Division I'} - Pointi ${student.projectedPoints ?? 7}) yametolewa.`,
    custom: customText
  };

  const handleSend = async () => {
    const message = defaultTemplates[template].trim();
    if (!message || !student.guardianPhone) return;

    setSending(true);
    try {
      const response = await apiFetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          message,
          contacts: student.guardianPhone
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || 'SMS could not be sent.');
      }

      setSending(false);
      setSentSuccess(true);
      addNotification({
        title: `SMS Sent to ${student.guardianName}`,
        message: `SMS queued successfully. Batch: ${result.batchId || 'pending'}`,
        type: 'success'
      });
      setTimeout(() => {
        setSentSuccess(false);
        onClose();
      }, 1500);
    } catch (error) {
      setSending(false);
      addNotification({
        title: 'SMS not sent',
        message: error instanceof Error ? error.message : 'The SMS service is unavailable.',
        type: 'error'
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full text-white shadow-2xl p-6 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center space-x-2">
            <MessageSquare className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm sm:text-base">
              {t("Send Parent SMS Alert", "Tuma Ujumbe wa SMS kwa Mzazi")}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs">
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
              {t("Message Content (Tanzania SMS Gateway)", "Maudhui ya Ujumbe")}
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
              <span>Secure Meseji route</span>
            </div>
          </div>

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
              disabled={sending || sentSuccess}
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
                <span>{t("Sending SMS...", "Inatuma...")}</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t("Send Instant SMS", "Tuma SMS Sasa")}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
