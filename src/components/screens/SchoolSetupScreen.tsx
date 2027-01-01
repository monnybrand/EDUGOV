import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, School, Trash2, Upload, Users, WalletCards } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../lib/supabase';
import { TANZANIA_A_LEVEL_COMBINATIONS, TANZANIA_EDUCATION_LEVELS, TANZANIA_STREAM_OPTIONS } from '../../data/initialData';
import { AcademicTerm, ClassConfiguration } from '../../types';
import { uploadProfileImage } from '../../lib/cloudflareImages';
import { SchoolSubjectsChecklist } from '../forms/SchoolSubjectsChecklist';
import { getTanzaniaSubjects } from '../../data/tanzaniaSubjects';
import { getTanzaniaClassLevels } from '../../lib/tanzaniaEducation';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidPersonName, isValidPhoneNumber } from '../../lib/formValidation';
import {
  allocateEqualTermShares,
  buildFeeTermSplit,
  DEFAULT_ACADEMIC_TERMS,
  formatSchoolIdentifierExample,
  getIdentifierSettings
} from '../../lib/schoolSettings';

const steps = ['School profile', 'Academic setup', 'Finance setup'];

export const SchoolSetupScreen: React.FC = () => {
  const { school, updateSchool, currentUser, feeStructure, addFeeItem, addNotification, addAuditLog, navigateTo, t } = useApp();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: school.name,
    logoUrl: school.logoUrl || '',
    headOfSchool: school.headOfSchool,
    region: school.region,
    district: school.district,
    classLevels: school.classLevels.join(', '),
    academicTerms: (school.academicTerms || DEFAULT_ACADEMIC_TERMS).map(term => ({ ...term })),
    identifierSettings: getIdentifierSettings(school.identifierSettings),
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
    availableSubjects: school.availableSubjects || [],
    classes: school.classes || [] as ClassConfiguration[],
    firstFeeName: '',
    firstFeeAmount: ''
  });

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handleLogoUpload = async (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      addNotification({
        title: 'Invalid school logo',
        message: 'Choose a PNG, JPG, or WebP image no larger than 5 MB.',
        type: 'warning'
      });
      return;
    }

    setIsUploadingLogo(true);
    try {
      let logoUrl: string;
      if (import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH) {
        logoUrl = await uploadProfileImage(file);
      } else {
        logoUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Could not read the selected image.'));
          };
          reader.onerror = () => reject(reader.error || new Error('Could not read the selected image.'));
          reader.readAsDataURL(file);
        });
      }

      setForm(current => ({ ...current, logoUrl }));
      addNotification({
        title: 'School logo ready',
        message: 'Save this school profile to apply the new logo.',
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'School logo upload failed',
        message: error instanceof Error ? error.message : 'Could not upload the school logo.',
        type: 'error'
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const saveStep = async () => {
    if (step === 0 && (!form.name.trim() || !form.headOfSchool.trim())) {
      addNotification({ title: 'Complete school profile', message: 'School name and head of school are required.', type: 'warning' });
      return;
    }
    if (step === 0 && !isValidPersonName(form.headOfSchool)) {
      addNotification({ title: 'Check head of school name', message: 'Use letters, spaces, apostrophes, periods, or hyphens only.', type: 'warning' });
      return;
    }
    if (step === 0 && form.headPhone && !isValidPhoneNumber(form.headPhone)) {
      addNotification({ title: 'Check head of school phone', message: 'Enter a phone number containing 7 to 15 digits, or leave it blank.', type: 'warning' });
      return;
    }
    if (step === 0 && form.headEmail && !isValidEmailAddress(form.headEmail)) {
      addNotification({ title: 'Check head of school email', message: 'Enter a valid email address, or leave it blank.', type: 'warning' });
      return;
    }
    if (step === 1 && !form.classes.length) {
      addNotification({ title: 'Add classes', message: 'Configure at least one class, capacity, and stream.', type: 'warning' });
      return;
    }
    if (step === 1 && !form.availableSubjects.length) {
      addNotification({ title: 'Select school subjects', message: 'Choose at least one subject your school offers.', type: 'warning' });
      return;
    }
    if (step === 1) {
      const normalizedTermNames = form.academicTerms.map(term => term.name.trim().toLowerCase());
      if (!form.academicTerms.length || normalizedTermNames.some(name => !name) || new Set(normalizedTermNames).size !== normalizedTermNames.length) {
        addNotification({ title: 'Check academic terms', message: 'Add at least one term and give each term a unique name.', type: 'warning' });
        return;
      }
      const termShareTotal = form.academicTerms.reduce((total, term) => total + Number(term.feeSharePercent), 0);
      if (form.academicTerms.some(term => !Number.isFinite(term.feeSharePercent) || term.feeSharePercent < 0)
        || Math.abs(termShareTotal - 100) > 0.01) {
        addNotification({ title: 'Check fee installments', message: `Term fee shares must add up to 100%. Current total: ${termShareTotal}%.`, type: 'warning' });
        return;
      }
      if (!form.identifierSettings.studentPrefix.trim() || !form.identifierSettings.staffPrefix.trim()) {
        addNotification({ title: 'ID prefixes required', message: 'Set a student ID prefix and a staff ID prefix.', type: 'warning' });
        return;
      }
    }
    if (step === 2 && Boolean(form.firstFeeName.trim()) !== Boolean(form.firstFeeAmount.trim())) {
      addNotification({ title: 'Complete the first fee item', message: 'Enter both a fee name and a positive amount, or leave both blank.', type: 'warning' });
      return;
    }
    if (step === 2 && form.firstFeeAmount.trim() && (!Number.isFinite(Number(form.firstFeeAmount)) || Number(form.firstFeeAmount) <= 0)) {
      addNotification({ title: 'Invalid fee amount', message: 'Enter a positive amount in Tanzanian shillings.', type: 'warning' });
      return;
    }
    const savedSchool = {
      name: form.name.trim(),
      logoUrl: form.logoUrl.trim(),
      headOfSchool: form.headOfSchool.trim(),
      region: form.region.trim(),
      district: form.district.trim(),
      boardingHouses: form.boardingHouses.split(',').map(name => name.trim()).filter(Boolean),
      streams: form.streams.split(',').map(name => name.trim()).filter(Boolean),
      combinations: form.combinations.split(',').map(name => name.trim()).filter(Boolean),
      headPhone: form.headPhone.trim(),
      headEmail: form.headEmail.trim(),
      postalAddress: form.postalAddress.trim(),
      motto: form.motto.trim(),
      level: form.educationLevel,
      availableSubjects: form.availableSubjects,
      classLevels: form.classes.map(configuration => configuration.name),
      classes: form.classes,
      academicTerms: form.academicTerms,
      identifierSettings: form.identifierSettings
    };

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
    updateSchool(savedSchool);
    if (step === 2 && form.firstFeeName.trim() && Number(form.firstFeeAmount) > 0) {
      try {
        await addFeeItem({
          name: form.firstFeeName.trim(),
          nameSw: form.firstFeeName.trim(),
          amountTzs: Number(form.firstFeeAmount),
          category: 'Tuition',
          classLevels: form.classes.map(configuration => configuration.name),
          appliesTo: 'All',
          isMandatory: true,
          termSplit: buildFeeTermSplit(form.academicTerms),
          description: 'Configured during school setup'
        });
      } catch (error) {
        addNotification({
          title: 'Fee item not saved',
          message: error instanceof Error ? error.message : 'The fee item could not be saved.',
          type: 'error'
        });
        return;
      }
    }
    addAuditLog('School setup updated', `Completed ${steps[step]}.`);
    if (step < steps.length - 1) {
      setStep(current => current + 1);
    } else {
      addNotification({ title: 'School setup complete', message: `${form.name.trim()} is ready for daily operations.`, type: 'success' });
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

  const updateTerm = (id: string, changes: Partial<AcademicTerm>) => {
    setForm(current => ({
      ...current,
      academicTerms: current.academicTerms.map(term =>
        term.id === id ? { ...term, ...changes } : term
      )
    }));
  };

  const redistributeTermShares = (terms: AcademicTerm[]): AcademicTerm[] => {
    const shares = allocateEqualTermShares(terms.length);
    return terms.map((term, index) => ({ ...term, feeSharePercent: shares[index] }));
  };

  const addTerm = () => {
    setForm(current => redistributeTermShares([
      ...current.academicTerms,
      {
        id: `term-${globalThis.crypto.randomUUID()}`,
        name: `Term ${current.academicTerms.length + 1}`,
        feeSharePercent: 0,
        feeDueDate: ''
      }
    ]));
  };

  const removeTerm = (id: string) => {
    if (form.academicTerms.length <= 1) return;
    setForm(current => redistributeTermShares(current.academicTerms.filter(term => term.id !== id)));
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
        <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-bold">TSMS school setup</p>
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
          <div className="sm:col-span-2">
            <p className="font-semibold text-slate-700 mb-1">{t('School logo', 'Nembo ya shule')}</p>
            <div className="flex flex-wrap items-center gap-4 p-4 border border-slate-200 rounded-xl bg-slate-50">
              <div className="w-20 h-20 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                {form.logoUrl
                  ? <img src={form.logoUrl} alt={`${form.name || 'School'} logo preview`} className="w-full h-full object-contain p-1" />
                  : <School className="w-9 h-9 text-slate-300" />}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg font-bold cursor-pointer ${
                  isUploadingLogo ? 'bg-slate-200 text-slate-500' : 'bg-emerald-700 text-white hover:bg-emerald-600'
                }`}>
                  <Upload className="w-4 h-4" />
                  {isUploadingLogo ? t('Uploading...', 'Inapakia...') : t('Upload logo', 'Pakia nembo')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    disabled={isUploadingLogo}
                    onChange={event => {
                      const file = event.target.files?.[0];
                      if (file) void handleLogoUpload(file);
                      event.target.value = '';
                    }}
                  />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm(current => ({ ...current, logoUrl: '' }))}
                    disabled={isUploadingLogo}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    {t('Remove logo', 'Ondoa nembo')}
                  </button>
                )}
                <p className="w-full text-[11px] text-slate-500">
                  {t('Use a PNG, JPG, or WebP image up to 5 MB. Save this step to apply it.', 'Tumia picha ya PNG, JPG au WebP isiyozidi MB 5. Hifadhi hatua hii ili kuitumia.')}
                </p>
              </div>
            </div>
          </div>
          <label className="font-semibold text-slate-700">Head of school<input value={form.headOfSchool} onChange={event => setForm({ ...form, headOfSchool: filterPersonNameInput(event.target.value) })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Region<input value={form.region} onChange={event => setForm({ ...form, region: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">District<input value={form.district} onChange={event => setForm({ ...form, district: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Head of school phone<input type="tel" maxLength={30} value={form.headPhone} onChange={event => setForm({ ...form, headPhone: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700">Head of school email<input type="email" maxLength={254} value={form.headEmail} onChange={event => setForm({ ...form, headEmail: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700 sm:col-span-2">Postal address<input value={form.postalAddress} onChange={event => setForm({ ...form, postalAddress: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
          <label className="font-semibold text-slate-700 sm:col-span-2">School motto<input value={form.motto} onChange={event => setForm({ ...form, motto: event.target.value })} className="mt-1 w-full p-2.5 border rounded-xl font-normal" /></label>
        </div>}
        {step === 1 && <div className="space-y-5 text-xs">
          <label className="block font-semibold text-slate-700">
            Education level
            <select
              value={form.educationLevel}
              onChange={event => {
                const educationLevel = event.target.value;
                const subjectsForLevel = getTanzaniaSubjects(educationLevel);
                setForm(current => ({
                  ...current,
                  educationLevel,
                  availableSubjects: current.availableSubjects.filter(subject => subjectsForLevel.includes(subject)),
                  classes: current.classes.length ? current.classes : getTanzaniaClassLevels(educationLevel).map(name => ({
                    id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
                    name,
                    stream: '',
                    capacity: 40
                  }))
                }));
              }}
              className="mt-1 w-full p-2.5 border rounded-xl font-normal"
            >
              {TANZANIA_EDUCATION_LEVELS.map(level => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </label>

          <SchoolSubjectsChecklist
            level={form.educationLevel}
            selectedSubjects={form.availableSubjects}
            onChange={availableSubjects => setForm(current => ({ ...current, availableSubjects }))}
          />

          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">Academic terms & fee installments</p>
                <p className="mt-1 text-[11px] text-slate-600">Choose the term names used across marks and invoices. Annual fee shares must total 100%.</p>
              </div>
              <button type="button" onClick={addTerm} className="shrink-0 rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white">Add term</button>
            </div>
            <div className="space-y-2">
              {form.academicTerms.map((term, index) => (
                <div key={term.id} className="grid gap-2 rounded-lg border border-emerald-100 bg-white p-3 sm:grid-cols-[1.2fr_0.8fr_1fr_auto] sm:items-end">
                  <label className="font-semibold text-slate-700">
                    Term name
                    <input value={term.name} onChange={event => updateTerm(term.id, { name: event.target.value })} placeholder={`Term ${index + 1}`} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" />
                  </label>
                  <label className="font-semibold text-slate-700">
                    Annual fee share (%)
                    <input type="number" min="0" max="100" step="1" value={term.feeSharePercent} onChange={event => updateTerm(term.id, { feeSharePercent: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" />
                  </label>
                  <label className="font-semibold text-slate-700">
                    Fee due date (optional)
                    <input value={term.feeDueDate || ''} onChange={event => updateTerm(term.id, { feeDueDate: event.target.value })} placeholder="e.g. 10 January" className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" />
                  </label>
                  <button type="button" onClick={() => removeTerm(term.id)} disabled={form.academicTerms.length <= 1} className="rounded-lg border border-red-200 px-3 py-2 text-red-700 disabled:cursor-not-allowed disabled:opacity-40">Remove</button>
                </div>
              ))}
              <p className={`text-right text-[11px] font-bold ${
                Math.abs(form.academicTerms.reduce((total, term) => total + Number(term.feeSharePercent), 0) - 100) < 0.01
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}>
                Total installment share: {form.academicTerms.reduce((total, term) => total + Number(term.feeSharePercent || 0), 0)}%
              </p>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div>
              <p className="font-bold text-slate-900">Automatic student and staff IDs</p>
              <p className="mt-1 text-[11px] text-slate-500">TSMS adds your prefix, optional year, and a unique code when each record is created.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="font-semibold text-slate-700">
                Student ID prefix
                <input
                  value={form.identifierSettings.studentPrefix}
                  onChange={event => setForm(current => ({ ...current, identifierSettings: { ...current.identifierSettings, studentPrefix: event.target.value } }))}
                  maxLength={20}
                  placeholder="STU"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-mono font-normal"
                />
                <span className="mt-1 block font-mono text-[10px] text-slate-500">
                  Example: {formatSchoolIdentifierExample(form.identifierSettings.studentPrefix, form.identifierSettings.includeYear)}
                </span>
              </label>
              <label className="font-semibold text-slate-700">
                Staff ID prefix
                <input
                  value={form.identifierSettings.staffPrefix}
                  onChange={event => setForm(current => ({ ...current, identifierSettings: { ...current.identifierSettings, staffPrefix: event.target.value } }))}
                  maxLength={20}
                  placeholder="STAFF"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-mono font-normal"
                />
                <span className="mt-1 block font-mono text-[10px] text-slate-500">
                  Example: {formatSchoolIdentifierExample(form.identifierSettings.staffPrefix, form.identifierSettings.includeYear)}
                </span>
              </label>
            </div>
            <label className="flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={form.identifierSettings.includeYear}
                onChange={event => setForm(current => ({ ...current, identifierSettings: { ...current.identifierSettings, includeYear: event.target.checked } }))}
                className="h-4 w-4 rounded text-emerald-700"
              />
              Include current year in generated IDs
            </label>
          </div>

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
