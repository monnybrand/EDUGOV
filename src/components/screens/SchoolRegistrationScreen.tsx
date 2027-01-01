import React, { useRef, useState } from 'react';
import { 
  Building2, 
  Landmark, 
  CheckCircle2, 
  MapPin, 
  GraduationCap, 
  Phone, 
  Mail, 
  FileCheck, 
  ArrowRight, 
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  LifeBuoy
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SchoolInfo } from '../../types';
import { supabase } from '../../lib/supabase';
import { SchoolSubjectsChecklist } from '../forms/SchoolSubjectsChecklist';
import { getTanzaniaSubjects } from '../../data/tanzaniaSubjects';
import { getTanzaniaClassLevels } from '../../lib/tanzaniaEducation';
import { TANZANIA_EDUCATION_LEVELS } from '../../data/initialData';
import { validateSchoolRegistration } from '../../lib/schoolRegistrationValidation';
import { filterPersonNameInput } from '../../lib/formValidation';

export const SchoolRegistrationScreen: React.FC = () => {
  const { school, updateSchool, currentUser, navigateTo, t, addNotification } = useApp();

  const [step, setStep] = useState<number>(1);
  const [formData, setFormData] = useState<SchoolInfo>(school);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const formRef = useRef<HTMLFormElement>(null);

  const tanzaniaRegions = [
    "Dar es Salaam", "Arusha", "Dodoma", "Kilimanjaro", "Mwanza", 
    "Morogoro", "Mbeya", "Tanga", "Tabora", "Kagera", "Kigoma", 
    "Iringa", "Ruvuma", "Shinyanga", "Singida", "Manyara", "Zanzibar Urban/West"
  ];

  const handleChange = (field: keyof SchoolInfo, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const advanceStep = (nextStep: number) => {
    if (nextStep <= step || (nextStep === step + 1 && formRef.current?.reportValidity())) {
      setStep(nextStep);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateSchoolRegistration(formData);
    if (validationError) {
      setStep(validationError.step);
      addNotification({
        title: 'Check school registration details',
        message: validationError.message,
        type: 'warning'
      });
      return;
    }
    const availableSubjects = formData.availableSubjects || [];
    const savedProfile = {
      ...formData,
      availableSubjects,
      classLevels: formData.classLevels?.length ? formData.classLevels : getTanzaniaClassLevels(formData.level)
    };
    updateSchool(savedProfile);

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('schools')
        .update({ profile: savedProfile, updated_at: new Date().toISOString() })
        .eq('id', currentUser.schoolId);
      if (error) {
        addNotification({
          title: 'School profile not saved',
          message: error.message,
          type: 'error'
        });
        return;
      }
    }

    setIsSubmitted(true);
    addNotification({
      title: 'School profile saved',
      message: `${savedProfile.name} registration details were saved to the school database.`,
      type: 'success',
      linkScreen: 'dashboard'
    });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 border border-emerald-700/40 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Landmark className="w-4 h-4" />
            <span>SCHOOL MANAGEMENT SYSTEM • Ministry of Education (MoEST)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            {t("School Registration & Institution Profile", "Usajili wa Shule na Taarifa za Taasisi")}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            {t("Record the institution profile and its official registration details.", "Hifadhi taarifa za taasisi na namba zake rasmi za usajili.")}
          </p>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('login')}
            className="px-3.5 py-2 bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t("Back to Sign In", "Rudi Kwenye Kuingia")}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('customer_support')}
            className="px-3.5 py-2 bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center space-x-1.5 cursor-pointer"
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>{t("Support", "Msaada")}</span>
          </button>
          <div className="px-4 py-2 bg-emerald-950/80 rounded-xl border border-emerald-500/40 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-mono">{t("Active Status", "Hali")}</span>
            <p className="text-xs font-bold text-emerald-400">{formData.status}</p>
          </div>
        </div>
      </div>

      {isSubmitted ? (
        /* Submission Success / Certificate Screen */
        <div className="bg-white rounded-2xl p-8 shadow-xl border border-slate-200 text-center max-w-2xl mx-auto space-y-6 animate-in fade-in zoom-in-95">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              {t("Local Registration Preview", "Hakiki ya Usajili wa Ndani")}
            </span>
            <h2 className="text-2xl font-black text-slate-900">{formData.name}</h2>
            <p className="text-xs text-slate-600">
              {formData.postalAddress} • {formData.region}, Tanzania
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs">
            <div>
              <span className="text-slate-500">{t("Ministry Reg No.", "Namba ya Usajili Wizara")}:</span>
              <p className="font-mono font-bold text-slate-900 text-sm">{formData.regNumber}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Examination Centre Number", "Namba ya Kituo cha Mtihani")}:</span>
              <p className="font-mono font-bold text-emerald-700 text-sm">{formData.examinationCentreNo}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Curriculum & Level", "Mtaala na Ngazi")}:</span>
              <p className="font-semibold text-slate-800">{formData.level} ({formData.mediumOfInstruction})</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Head of School", "Mkuu wa Shule")}:</span>
              <p className="font-semibold text-slate-800">{formData.headOfSchool}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={() => navigateTo('dashboard')}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors flex items-center justify-center space-x-2"
            >
              <GraduationCap className="w-4 h-4" />
              <span>{t("Continue to School Dashboard", "Endelea kwenye Dashibodi ya Shule")}</span>
            </button>
            <button
              onClick={() => setIsSubmitted(false)}
              className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
            >
              {t("Edit Info", "Hariri Taarifa")}
            </button>
          </div>
        </div>
      ) : school.status === 'Active' ? (
        <div className="bg-white rounded-2xl p-8 shadow-xl border border-emerald-200 text-center max-w-2xl mx-auto space-y-5">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              {t("School Already Registered", "Shule Tayari Imesajiliwa")}
            </span>
            <h2 className="text-2xl font-black text-slate-900">{school.name}</h2>
            <p className="text-sm text-slate-600">
              {t("This school has already been registered. Only the school administrator can manage its registration details.", "Shule hii tayari imesajiliwa. Msimamizi wa shule pekee ndiye anayeweza kusimamia taarifa za usajili.")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs">
            <div>
              <span className="text-slate-500">{t("Ministry Reg No.", "Namba ya Usajili Wizara")}:</span>
              <p className="font-mono font-bold text-slate-900 text-sm">{school.regNumber}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Examination Centre Number", "Namba ya Kituo cha Mtihani")}:</span>
              <p className="font-mono font-bold text-emerald-700 text-sm">{school.examinationCentreNo}</p>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">{t("Configured Classes", "Madarasa Yaliyowekwa")}:</span>
              <p className="font-semibold text-slate-800 mt-1">{(school.classLevels || []).join(', ')}</p>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">{t("Subjects Offered", "Masomo Yanayotolewa")}:</span>
              <p className="font-semibold text-slate-800 mt-1">{school.availableSubjects?.join(', ') || 'Not configured yet'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
          >
            {t("Return to Dashboard", "Rudi kwenye Dashibodi")}
          </button>
        </div>
      ) : (
        /* Multi-Step Registration Form */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Progress Indicator */}
          <div className="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <div className="flex items-center justify-between max-w-2xl mx-auto">
              {[
                { s: 1, label: t("1. Institution Profile", "1. Taarifa za Shule") },
                { s: 2, label: t("2. Regional & Location", "2. Mahali Ilipo") },
                { s: 3, label: t("3. Registration & Leadership", "3. Usajili & Uongozi") }
              ].map((item) => (
                <button
                  type="button"
                  key={item.s} 
                  onClick={() => advanceStep(item.s)}
                  className={`flex items-center space-x-2 cursor-pointer ${
                    step === item.s ? 'text-emerald-700 font-bold' : step > item.s ? 'text-slate-700' : 'text-slate-400'
                  }`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    step === item.s ? 'bg-emerald-700 text-white' : step > item.s ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {item.s}
                  </div>
                  <span className="hidden sm:inline text-xs">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          <form ref={formRef} onSubmit={handleComplete} className="p-6 sm:p-8 space-y-6 text-xs text-slate-800">
            {/* STEP 1: Basic Information */}
            {step === 1 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                  {t("Step 1: Institutional Particulars", "Hatua ya 1: Taarifa za Awali za Shule")}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Official School Name (as registered with MoEST)", "Jina Rasmi la Shule")} *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={150}
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Ministry Registration Number (MoEST)", "Namba ya Usajili wa Wizara")} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={50}
                      value={formData.regNumber}
                      onChange={(e) => handleChange('regNumber', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Examination Centre Number", "Namba ya Kituo cha Mtihani")} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={50}
                      value={formData.examinationCentreNo}
                      onChange={(e) => handleChange('examinationCentreNo', e.target.value)}
                      placeholder="e.g. S.3821"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Education Level", "Ngazi ya Elimu")}
                    </label>
                    <select
                      value={formData.level}
                      onChange={(e) => {
                        const level = e.target.value;
                        const subjectsForLevel = getTanzaniaSubjects(level);
                        setFormData(current => ({
                          ...current,
                          level,
                          classLevels: getTanzaniaClassLevels(level),
                          availableSubjects: (current.availableSubjects || [])
                            .filter(subject => subjectsForLevel.includes(subject))
                        }));
                      }}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {TANZANIA_EDUCATION_LEVELS.map(level => <option key={level} value={level}>{level}</option>)}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <SchoolSubjectsChecklist
                      level={formData.level}
                      selectedSubjects={formData.availableSubjects || []}
                      onChange={availableSubjects => handleChange('availableSubjects', availableSubjects)}
                    />
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t("Class / Form Names", "Majina ya Madarasa")}
                      </label>
                      <input
                        type="text"
                        value={(formData.classLevels || []).join(', ')}
                        onChange={(e) => handleChange(
                          'classLevels',
                          e.target.value.split(',').map(value => value.trim()).filter(Boolean)
                        )}
                        placeholder="e.g. Grade 1, Grade 2, Grade 3"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                      <p className="mt-1 text-[10px] text-slate-500">Separate each class name with a comma.</p>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t("Boarding Houses", "Nyumba za Mabweni")}
                      </label>
                      <input
                        type="text"
                        value={(formData.boardingHouses || []).join(', ')}
                        onChange={(e) => handleChange(
                          'boardingHouses',
                          e.target.value.split(',').map(value => value.trim()).filter(Boolean)
                        )}
                        placeholder="e.g. Maple House, Oak House"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                      <p className="mt-1 text-[10px] text-slate-500">Leave blank if the school has no boarding houses.</p>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t("Streams / Combinations", "Miigo / Michanganyiko")}
                      </label>
                      <input
                        type="text"
                        value={(formData.streams || []).join(', ')}
                        onChange={(e) => handleChange(
                          'streams',
                          e.target.value.split(',').map(value => value.trim()).filter(Boolean)
                        )}
                        placeholder="e.g. Science, Arts, Commerce"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Ownership Structure", "Mmiliki wa Shule")}
                    </label>
                    <select
                      value={formData.ownership}
                      onChange={(e) => handleChange('ownership', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="Private">Private / Non-Government (Ada)</option>
                      <option value="Government">Government / TAMISEMI (Serikali)</option>
                      <option value="Faith-Based">Faith-Based / Religious Trust</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Medium of Instruction", "Lugha ya Kufundishia")}
                    </label>
                    <select
                      value={formData.mediumOfInstruction}
                      onChange={(e) => handleChange('mediumOfInstruction', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="English">English Medium</option>
                      <option value="Swahili">Kiswahili</option>
                      <option value="Bilingual">Bilingual (English & Kiswahili)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("School Motto / Kauli Mbiu", "Kauli Mbiu ya Shule")}
                    </label>
                    <input
                      type="text"
                      value={formData.motto}
                      onChange={(e) => handleChange('motto', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={() => advanceStep(2)}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors flex items-center space-x-1.5"
                  >
                    <span>{t("Continue to Location", "Endelea")}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Location and Contacts */}
            {step === 2 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                  {t("Step 2: Geographic Location & Campus Premises", "Hatua ya 2: Eneo la Shule na Anwani")}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Region (Mkoa)", "Mkoa")} *
                    </label>
                    <select
                      value={formData.region}
                      onChange={(e) => handleChange('region', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {tanzaniaRegions.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("District (Wilaya)", "Wilaya")} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={formData.district}
                      onChange={(e) => handleChange('district', e.target.value)}
                      placeholder="e.g. Kinondoni"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Ward / Street (Kata)", "Kata / Mtaa")}
                    </label>
                    <input
                      type="text"
                      value={formData.ward}
                      onChange={(e) => handleChange('ward', e.target.value)}
                      placeholder="e.g. Kawe / Mbezi"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Postal Address & Physical GPS Landmark", "Sanduku la Barua na Mahali Shule Ilipo")} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={formData.postalAddress}
                      onChange={(e) => handleChange('postalAddress', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors flex items-center space-x-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t("Back", "Rudi")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => advanceStep(3)}
                    className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors flex items-center space-x-1.5"
                  >
                    <span>{t("Continue to Leadership", "Endelea")}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Leadership and Verification */}
            {step === 3 && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                  {t("Step 3: Head of School & Statutory Governance", "Hatua ya 3: Mkuu wa Shule na Uthibitisho")}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Head of School / Principal Name", "Jina la Mkuu wa Shule")} *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={formData.headOfSchool}
                      onChange={(e) => handleChange('headOfSchool', filterPersonNameInput(e.target.value))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Official Phone (+255...)", "Simu ya Mkuu wa Shule")} *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={formData.headPhone}
                      onChange={(e) => handleChange('headPhone', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Official Email", "Barua Pepe ya Shule")} *
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={formData.headEmail}
                      onChange={(e) => handleChange('headEmail', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center space-x-2 text-emerald-800 font-bold">
                    <ShieldCheck className="w-5 h-5" />
                    <span>{t("Official Registration Notice", "Taarifa ya Usajili Rasmi")}</span>
                  </div>
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    This form records local profile information only. It does not submit or verify documents with external authorities.
                  </p>
                </div>

                <div className="flex justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors flex items-center space-x-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{t("Back", "Rudi")}</span>
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors flex items-center space-x-1.5 shadow-md"
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>{t("Save & Issue Ministry Accreditation", "Hifadhi & Thibitisha Usajili")}</span>
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
