import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, School, Users, WalletCards } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../lib/supabase';

const steps = ['School profile', 'Academic setup', 'Finance setup'];

export const SchoolSetupScreen: React.FC = () => {
  const { school, updateSchool, currentUser, feeStructure, addFeeItem, addNotification, addAuditLog, navigateTo } = useApp();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: school.name,
    headOfSchool: school.headOfSchool,
    region: school.region,
    district: school.district,
    classLevels: school.classLevels.join(', '),
    boardingHouses: (school.boardingHouses || []).join(', '),
    streams: (school.streams || []).join(', '),
    headPhone: school.headPhone,
    headEmail: school.headEmail,
    postalAddress: school.postalAddress,
    motto: school.motto,
    firstFeeName: '',
    firstFeeAmount: ''
  });

  const saveStep = async () => {
    if (step === 0 && (!form.name.trim() || !form.headOfSchool.trim())) {
      addNotification({ title: 'Complete school profile', message: 'School name and head of school are required.', type: 'warning' });
      return;
    }
    if (step === 1 && !form.classLevels.trim()) {
      addNotification({ title: 'Add class levels', message: 'Enter at least one class or form level.', type: 'warning' });
      return;
    }
    if (step === 2 && form.firstFeeName.trim() && Number(form.firstFeeAmount) > 0) {
      addFeeItem({
        name: form.firstFeeName.trim(),
        nameSw: form.firstFeeName.trim(),
        amountTzs: Number(form.firstFeeAmount),
        category: 'Tuition',
        classLevels: form.classLevels.split(',').map(level => level.trim()).filter(Boolean),
        appliesTo: 'All',
        isMandatory: true,
        termSplit: { term1: 50, term2: 30, term3: 20 },
        description: 'Configured during school setup'
      });
    }
    const savedSchool = {
      name: form.name.trim(),
      headOfSchool: form.headOfSchool.trim(),
      region: form.region.trim(),
      district: form.district.trim(),
      classLevels: form.classLevels.split(',').map(level => level.trim()).filter(Boolean),
      boardingHouses: form.boardingHouses.split(',').map(name => name.trim()).filter(Boolean),
      streams: form.streams.split(',').map(name => name.trim()).filter(Boolean),
      headPhone: form.headPhone.trim(),
      headEmail: form.headEmail.trim(),
      postalAddress: form.postalAddress.trim(),
      motto: form.motto.trim()
    };
    updateSchool(savedSchool);

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('schools')
        .update({ profile: { ...school, ...savedSchool }, updated_at: new Date().toISOString() })
        .eq('id', currentUser.schoolId);
      if (error) {
        addNotification({ title: 'Settings not saved', message: error.message, type: 'error' });
        return;
      }
    }
    addAuditLog('School setup updated', `Completed ${steps[step]}.`);
    if (step < steps.length - 1) {
      setStep(current => current + 1);
    } else {
      addNotification({ title: 'School setup complete', message: `${school.name} is ready for daily operations.`, type: 'success' });
      navigateTo('dashboard');
    }
  };

  const icons = [School, Users, WalletCards];
  const Icon = icons[step];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-xl">
        <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-bold">SIMS school setup</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-black">Prepare your school workspace</h1>
        <p className="mt-2 text-sm text-slate-300">Complete these three steps before staff begin daily work.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {steps.map((label, index) => (
          <div key={label} className={`p-3 rounded-xl border text-xs font-bold ${index <= step ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-500'}`}>
            {index + 1}. {label}
          </div>
        ))}
      </div>
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700"><Icon className="w-5 h-5" /></div>
          <div><h2 className="text-lg font-bold text-slate-900">{steps[step]}</h2><p className="text-xs text-slate-500">Step {step + 1} of {steps.length}</p></div>
        </div>
        {step === 0 && <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="font-semibold text-slate-700">School name<input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Head of school<input value={form.headOfSchool} onChange={event => setForm({ ...form, headOfSchool: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Region<input value={form.region} onChange={event => setForm({ ...form, region: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">District<input value={form.district} onChange={event => setForm({ ...form, district: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Head of school phone<input value={form.headPhone} onChange={event => setForm({ ...form, headPhone: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Head of school email<input type="email" value={form.headEmail} onChange={event => setForm({ ...form, headEmail: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700 sm:col-span-2">Postal address<input value={form.postalAddress} onChange={event => setForm({ ...form, postalAddress: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700 sm:col-span-2">School motto<input value={form.motto} onChange={event => setForm({ ...form, motto: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
        </div>}
        {step === 1 && <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <label className="font-semibold text-slate-700 sm:col-span-2">Class levels or forms<input value={form.classLevels} onChange={event => setForm({ ...form, classLevels: event.target.value })} placeholder="Form 1, Form 2, Form 3, Form 4" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /><span className="block mt-2 text-[11px] font-normal text-slate-500">Separate levels with commas.</span></label>
          <label className="font-semibold text-slate-700">Streams or combinations<input value={form.streams} onChange={event => setForm({ ...form, streams: event.target.value })} placeholder="Science, Arts, Commerce" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Boarding houses or dormitories<input value={form.boardingHouses} onChange={event => setForm({ ...form, boardingHouses: event.target.value })} placeholder="Kilimanjaro House, Serengeti House" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /><span className="block mt-2 text-[11px] font-normal text-slate-500">Leave blank if the school is only for day scholars.</span></label>
        </div>}
        {step === 2 && <div className="grid sm:grid-cols-2 gap-4 text-xs"><label className="font-semibold text-slate-700">First fee item<input value={form.firstFeeName} onChange={event => setForm({ ...form, firstFeeName: event.target.value })} placeholder="Tuition fee" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label><label className="font-semibold text-slate-700">Amount (TZS)<input type="number" value={form.firstFeeAmount} onChange={event => setForm({ ...form, firstFeeAmount: event.target.value })} placeholder="95000" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label><p className="sm:col-span-2 text-[11px] text-slate-500">You can add more fee items later from Fee Structure Config. Current items: {feeStructure.length}.</p></div>}
        <div className="mt-6 flex justify-end"><button type="button" onClick={saveStep} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">{step === steps.length - 1 ? 'Finish setup' : 'Continue'} <ArrowRight className="w-4 h-4" /></button></div>
      </section>
      <div className="flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Setup changes are recorded in the audit history.</div>
    </div>
  );
};
