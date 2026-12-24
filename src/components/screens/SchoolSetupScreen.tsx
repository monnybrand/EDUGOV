import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, School, Users, WalletCards } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../lib/supabase';
import { TANZANIA_A_LEVEL_COMBINATIONS, TANZANIA_EDUCATION_LEVELS, TANZANIA_STREAM_OPTIONS } from '../../data/initialData';
import { ClassConfiguration } from '../../types';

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
    combinations: (school.combinations || []).join(', '),
    streamDraft: '',
    combinationDraft: '',
    headPhone: school.headPhone,
    headEmail: school.headEmail,
    postalAddress: school.postalAddress,
    motto: school.motto,
    educationLevel: school.level || 'Secondary (O-Level)',
    classes: school.classes || [] as ClassConfiguration[],
    firstFeeName: '',
    firstFeeAmount: ''
  });

  const saveStep = async () => {
    if (step === 0 && (!form.name.trim() || !form.headOfSchool.trim())) {
      addNotification({ title: 'Complete school profile', message: 'School name and head of school are required.', type: 'warning' });
      return;
    }
    if (step === 1 && !form.classes.length) {
      addNotification({ title: 'Add classes', message: 'Configure at least one class, capacity, and stream.', type: 'warning' });
      return;
    }
    if (step === 2 && form.firstFeeName.trim() && Number(form.firstFeeAmount) > 0) {
      addFeeItem({
        name: form.firstFeeName.trim(),
        nameSw: form.firstFeeName.trim(),
        amountTzs: Number(form.firstFeeAmount),
        category: 'Tuition',
        classLevels: form.classes.map(configuration => configuration.name),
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
      boardingHouses: form.boardingHouses.split(',').map(name => name.trim()).filter(Boolean),
      streams: form.streams.split(',').map(name => name.trim()).filter(Boolean),
      combinations: form.combinations.split(',').map(name => name.trim()).filter(Boolean),
      headPhone: form.headPhone.trim(),
      headEmail: form.headEmail.trim(),
      postalAddress: form.postalAddress.trim(),
      motto: form.motto.trim()
      ,level: form.educationLevel,
      classLevels: form.classes.map(configuration => configuration.name),
      classes: form.classes,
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

  const addClass = () => {
    const index = form.classes.length + 1;
    setForm(current => ({
      ...current,
      classes: [
        ...current.classes,
        {
          id: `class-${Date.now()}`,
          name: `${form.educationLevel === 'Primary' ? 'Standard' : 'Form'} ${index}`,
          stream: '',
          capacity: 40
        }
      ]
    }));
  };

  const updateClass = (id: string, changes: Partial<ClassConfiguration>) => {
    setForm(current => ({
      ...current,
      classes: current.classes.map(configuration =>
        configuration.id === id ? { ...configuration, ...changes } : configuration
      )
    }));
  };

  const removeClass = (id: string) => {
    setForm(current => ({
      ...current,
      classes: current.classes.filter(configuration => configuration.id !== id)
    }));
  };

  const addStream = () => {
    const name = form.streamDraft.trim();
    if (!name) return;
    setForm(current => ({
      ...current,
      streamDraft: '',
      streams: [...new Set([...current.streams.split(',').map(value => value.trim()).filter(Boolean), name])].join(', ')
    }));
  };

  const removeStream = (name: string) => {
    setForm(current => ({
      ...current,
      streams: current.streams.split(',').map(value => value.trim()).filter(value => value && value !== name).join(', ')
    }));
  };

  const addCombination = () => {
    const name = form.combinationDraft.trim();
    if (!name) return;
    setForm(current => ({
      ...current,
      combinationDraft: '',
      combinations: [...new Set([...current.combinations.split(',').map(value => value.trim()).filter(Boolean), name])].join(', ')
    }));
  };

  const removeCombination = (name: string) => {
    setForm(current => ({
      ...current,
      combinations: current.combinations.split(',').map(value => value.trim()).filter(value => value && value !== name).join(', ')
    }));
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
        {step === 1 && <div className="space-y-5 text-xs">
          <label className="block font-semibold text-slate-700">
            Education level
            <select
              value={form.educationLevel}
              onChange={event => setForm({ ...form, educationLevel: event.target.value })}
              className="mt-1 w-full p-2.5 border rounded-xl font-normal"
            >
              {TANZANIA_EDUCATION_LEVELS.map(level => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </label>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="font-bold text-slate-900">Classes / streams / combinations</p>
                <p className="text-[11px] text-slate-500">Add each class and set its total and gender capacity.</p>
              </div>
              <button type="button" onClick={addClass} className="px-3 py-2 bg-emerald-700 text-white rounded-xl font-bold">Add class</button>
            </div>
            <div className="space-y-3">
              {form.classes.map(configuration => (
                <div key={configuration.id} className="grid sm:grid-cols-[1.2fr_1fr_0.7fr_0.7fr_0.7fr_auto] gap-2 p-3 bg-slate-50 border rounded-xl items-end">
                  <label className="font-semibold">Class name
                    <input value={configuration.name} onChange={event => updateClass(configuration.id, { name: event.target.value })} placeholder="Form 1A" className="mt-1 w-full p-2 border rounded-lg font-normal" />
                  </label>
                  <label className="font-semibold">Stream / combination
                    <select value={configuration.stream} onChange={event => updateClass(configuration.id, { stream: event.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal">
                      <option value="">General / No stream</option>
                      {form.streams.split(',').map(name => name.trim()).filter(Boolean).map(option => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                  <label className="font-semibold">Total
                    <input type="number" min="1" value={configuration.capacity} onChange={event => updateClass(configuration.id, { capacity: Math.max(1, Number(event.target.value) || 1) })} className="mt-1 w-full p-2 border rounded-lg font-normal" />
                  </label>
                  <label className="font-semibold">Male
                    <input type="number" min="0" value={configuration.maleCapacity || ''} placeholder="Any" onChange={event => updateClass(configuration.id, { maleCapacity: event.target.value ? Number(event.target.value) : undefined })} className="mt-1 w-full p-2 border rounded-lg font-normal" />
                  </label>
                  <label className="font-semibold">Female
                    <input type="number" min="0" value={configuration.femaleCapacity || ''} placeholder="Any" onChange={event => updateClass(configuration.id, { femaleCapacity: event.target.value ? Number(event.target.value) : undefined })} className="mt-1 w-full p-2 border rounded-lg font-normal" />
                  </label>
                  <button type="button" onClick={() => removeClass(configuration.id)} className="px-3 py-2 text-red-700 border border-red-200 rounded-lg">Remove</button>
                </div>
              ))}
              {!form.classes.length && <p className="p-4 border border-dashed rounded-xl text-slate-500">No classes configured. Click Add class.</p>}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 border rounded-xl space-y-2">
              <p className="font-bold text-slate-900">Add stream</p>
              <div className="flex gap-2">
                <input
                  value={form.streamDraft}
                  onChange={event => setForm({ ...form, streamDraft: event.target.value })}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addStream(); } }}
                  placeholder="Stream A"
                  className="flex-1 p-2 border rounded-lg font-normal"
                />
                <button type="button" onClick={addStream} className="px-3 py-2 bg-emerald-700 text-white rounded-lg font-bold">Add</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {form.streams.split(',').map(name => name.trim()).filter(Boolean).map(name => (
                  <span key={name} className="inline-flex items-center gap-2 px-2 py-1 bg-emerald-50 border border-emerald-200 rounded-lg">
                    {name}
                    <button type="button" onClick={() => removeStream(name)} className="text-red-600 font-bold">x</button>
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 border rounded-xl space-y-2">
              <p className="font-bold text-slate-900">Add subject combination</p>
              <div className="flex gap-2">
                <input
                  value={form.combinationDraft}
                  onChange={event => setForm({ ...form, combinationDraft: event.target.value })}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCombination(); } }}
                  placeholder="PCM"
                  className="flex-1 p-2 border rounded-lg font-normal"
                />
                <button type="button" onClick={addCombination} className="px-3 py-2 bg-emerald-700 text-white rounded-lg font-bold">Add</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {form.combinations.split(',').map(name => name.trim()).filter(Boolean).map(name => (
                  <span key={name} className="inline-flex items-center gap-2 px-2 py-1 bg-blue-50 border border-blue-200 rounded-lg">
                    {name}
                    <button type="button" onClick={() => removeCombination(name)} className="text-red-600 font-bold">x</button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <label className="block font-semibold text-slate-700">
            Boarding houses or dormitories
            <input value={form.boardingHouses} onChange={event => setForm({ ...form, boardingHouses: event.target.value })} placeholder="Kilimanjaro House, Serengeti House" className="mt-1 w-full p-2.5 border rounded-xl font-normal" />
            <span className="block mt-1 text-[11px] font-normal text-slate-500">Add the school names only. Separate them with commas.</span>
          </label>
        </div>}
        {step === 2 && <div className="grid sm:grid-cols-2 gap-4 text-xs"><label className="font-semibold text-slate-700">First fee item<input value={form.firstFeeName} onChange={event => setForm({ ...form, firstFeeName: event.target.value })} placeholder="Tuition fee" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label><label className="font-semibold text-slate-700">Amount (TZS)<input type="number" value={form.firstFeeAmount} onChange={event => setForm({ ...form, firstFeeAmount: event.target.value })} placeholder="95000" className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label><p className="sm:col-span-2 text-[11px] text-slate-500">You can add more fee items later from Fee Structure Config. Current items: {feeStructure.length}.</p></div>}
        <div className="mt-6 flex justify-end"><button type="button" onClick={saveStep} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">{step === steps.length - 1 ? 'Finish setup' : 'Continue'} <ArrowRight className="w-4 h-4" /></button></div>
      </section>
      <div className="flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Setup changes are recorded in the audit history.</div>
    </div>
  );
};
