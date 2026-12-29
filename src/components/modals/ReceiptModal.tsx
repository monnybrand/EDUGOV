import React, { useRef } from 'react';
import { X, Printer, Download, CheckCircle2, ShieldCheck, QrCode } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ReceiptModal: React.FC = () => {
  const { activeReceipt, setActiveReceipt, school, t } = useApp();
  const printRef = useRef<HTMLDivElement>(null);

  if (!activeReceipt) return null;
  const schoolDisplayName = typeof school.name === 'string' && school.name.trim()
    ? school.name.trim()
    : t('School', 'Shule');

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-200 my-8">
        {/* Header bar */}
        <div className="bg-emerald-800 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-emerald-300" />
            <h3 className="font-bold text-base tracking-wide">
              {t("Payment Receipt Preview", "Hakiki Stakabadhi ya Malipo")}
            </h3>
          </div>
          <button 
            onClick={() => setActiveReceipt(null)}
            className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Area */}
        <div ref={printRef} className="print-area p-6 sm:p-8 space-y-6">
          {/* School Header */}
          <div className="text-center border-b-2 border-emerald-800/20 pb-4">
            {school.logoUrl
              ? <img src={school.logoUrl} alt={`${school.name || 'School'} logo`} className="w-12 h-12 object-contain mx-auto mb-2" />
              : (
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 font-black text-lg mb-2">
                  TZ
                </div>
              )}
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 uppercase">{school.name}</h2>
            <p className="text-xs text-slate-600 font-medium">{school.postalAddress}</p>
            <p className="text-xs text-slate-600 font-mono mt-0.5">
              Examination Centre: <span className="font-bold text-emerald-800">{school.examinationCentreNo || 'Not provided'}</span> | Reg: {school.regNumber}
            </p>
            <div className="mt-2 inline-block px-3 py-0.5 bg-emerald-50 border border-emerald-200 rounded-full text-[11px] font-bold text-emerald-800">
              JAMHURI YA MUUNGANO WA TANZANIA — WIZARA YA ELIMU
            </div>
          </div>

          {/* Receipt Meta Details */}
          <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <p className="text-slate-500 font-medium">{t("Receipt Number", "Namba ya Stakabadhi")}:</p>
              <p className="font-mono font-bold text-slate-900 text-sm">{activeReceipt.receiptNumber}</p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">{t("Date & Time", "Tarehe na Saa")}:</p>
              <p className="font-semibold text-slate-800">{activeReceipt.date}</p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">{t("GePG Control Number", "Namba ya Kumbukumbu GePG")}:</p>
              <p className="font-mono font-bold text-emerald-700 text-sm tracking-wider">{activeReceipt.gepgControlNumber}</p>
            </div>
            <div>
              <p className="text-slate-500 font-medium">{t("Payment Channel", "Njia ya Malipo")}:</p>
              <p className="font-semibold text-slate-800">{activeReceipt.paymentMethod}</p>
            </div>
          </div>

          {/* Student Particulars */}
          <div className="space-y-1 text-xs">
            <h4 className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
              {t("Student Particulars", "Taarifa za Mwanafunzi")}
            </h4>
            <div className="grid grid-cols-2 gap-2 p-3 bg-white border border-slate-200 rounded-lg">
              <div>
                <span className="text-slate-500">{t("Student Name", "Jina la Mwanafunzi")}:</span>
                <p className="font-bold text-slate-900">{activeReceipt.studentName}</p>
              </div>
              <div>
                <span className="text-slate-500">{t("Admission / Class", "Usajili / Darasa")}:</span>
                <p className="font-semibold text-slate-800">{activeReceipt.admissionNumber} ({activeReceipt.classLevel})</p>
              </div>
              <div>
                <span className="text-slate-500">{t("Payer Name", "Mlipaji")}:</span>
                <p className="font-medium text-slate-800">{activeReceipt.payerName} ({activeReceipt.payerPhone})</p>
              </div>
              <div>
                <span className="text-slate-500">{t("Transaction Ref", "Kumbukumbu ya Muamala")}:</span>
                <p className="font-mono font-medium text-slate-700">{activeReceipt.transactionReference}</p>
              </div>
            </div>
          </div>

          {/* Amount Paid Box */}
          <div className="p-4 bg-emerald-50 border-2 border-emerald-600 rounded-xl text-center">
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
              {t("Total Amount Paid (TZS)", "Kiasi Kilicholipwa (TZS)")}
            </span>
            <div className="text-2xl sm:text-3xl font-black text-emerald-900 mt-1 font-mono">
              TZS {(activeReceipt.amountTzs ?? 0).toLocaleString()}
            </div>
            <p className="text-[11px] text-emerald-700 italic mt-0.5">
              {activeReceipt.remarks}
            </p>
          </div>

          {/* Verification QR & Stamp */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs">
            <div className="flex items-center space-x-3">
              <div className="w-14 h-14 bg-slate-900 text-white rounded-lg flex items-center justify-center p-1">
                <QrCode className="w-12 h-12 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center space-x-1 text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>TSMS record</span>
                </div>
                <p className="text-[10px] text-slate-500">External GePG verification unavailable</p>
              </div>
            </div>

            <div className="text-right">
              <div className="inline-block border-2 border-dashed border-emerald-800/40 rounded-lg p-2 bg-emerald-50/50">
                <p className="text-[10px] font-bold text-emerald-900 uppercase leading-tight">PAYMENT RECORD</p>
                <p className="text-[9px] text-slate-600 font-serif italic">{schoolDisplayName}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="bg-slate-100 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3">
          <button 
            onClick={() => setActiveReceipt(null)}
            className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
          >
            {t("Close", "Funga")}
          </button>
          <button 
            onClick={handlePrint}
            className="flex items-center space-x-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>{t("Print Receipt", "Chapa Stakabadhi")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
