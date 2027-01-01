import React, { useState } from 'react';
import { 
  UserPlus, 
  CheckCircle2, 
  ArrowLeft, 
  ArrowRight, 
  Upload, 
  ShieldCheck, 
  GraduationCap, 
  Phone, 
  Mail, 
  MapPin, 
  DollarSign, 
  FileCheck 
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Student } from '../../types';
import { supabase } from '../../lib/supabase';
import { uploadProfileImage } from '../../lib/cloudflareImages';
import { assignStudentToClass } from '../../lib/classAssignment';
import { apiFetch } from '../../lib/api';
import { createSchoolIdentifier, getAcademicTerms, getIdentifierSettings } from '../../lib/schoolSettings';
import { getFeeItemAmountForClass } from '../../lib/feeBilling';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidNonFutureDate, isValidPersonName, isValidPhoneNumber } from '../../lib/formValidation';

export const RegisterStudentScreen: React.FC = () => {
  const { addStudent, navigateTo, school, students, feeStructure, currentUser, t, addNotification } = useApp();

  const [step, setStep] = useState<number>(1);
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [createPortalAccount, setCreatePortalAccount] = useState(true);
  const [enrollmentDate] = useState(() => new Date().toISOString().slice(0, 10));

  const handlePassportUpload = async (file: File) => {
    setIsUploadingPhoto(true);
    try {
      if (import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH) {
        setAvatarUrl(await uploadProfileImage(file));
      } else {
        const reader = new FileReader();
        reader.onload = () => setAvatarUrl(typeof reader.result === 'string' ? reader.result : '');
        reader.readAsDataURL(file);
      }
    } catch (error) {
      addNotification({
        title: 'Passport photo upload failed',
        message: error instanceof Error ? error.message : 'Could not upload the passport photo.',
        type: 'error'
      });
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const [formData, setFormData] = useState({
    firstName: '',
    middleName: '',
    lastName: '',
    gender: '' as '' | 'Female' | 'Male',
    dob: '',
    nationalIdNumber: '',
    classLevel: '',
    stream: '',
    subjectScope: 'All Subjects' as 'All Subjects' | 'Combination',
    combination: '',
    category: '' as '' | 'Boarder' | 'Day Scholar',
    boardingHouse: '',
    guardianName: '',
    guardianRelation: '',
    guardianPhone: '',
    guardianEmail: '',
    guardianOccupation: '',
    residentialAddress: '',
    region: school.region || '',
    specialNeeds: '',
    medicalConditions: '',
    emergencyContact: ''
  });
  const handleChange = (field: string, value: any) => {
    const personNameFields = ['firstName', 'middleName', 'lastName', 'guardianName'];
    const safeValue = personNameFields.includes(field) && typeof value === 'string'
      ? filterPersonNameInput(value)
      : value;
    setFormData(prev => ({ ...prev, [field]: safeValue }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.firstName.trim() || !formData.lastName.trim() || !formData.dob || !formData.gender || !formData.stream || !formData.category || !formData.guardianName.trim() || !formData.guardianPhone.trim() || (formData.subjectScope === 'Combination' && !formData.combination)) {
      addNotification({ title: 'Required information missing', message: 'Complete student, placement, and guardian fields before saving.', type: 'warning' });
      return;
    }
    if (![formData.firstName, formData.lastName, formData.guardianName].every(name => isValidPersonName(name))
      || !isValidPersonName(formData.middleName, true)) {
      addNotification({ title: 'Check student or guardian name', message: 'Use letters, spaces, apostrophes, periods, or hyphens only.', type: 'warning' });
      return;
    }
    if (!isValidPhoneNumber(formData.guardianPhone)) {
      addNotification({ title: 'Check guardian phone', message: 'Enter a phone number containing 7 to 15 digits.', type: 'warning' });
      return;
    }
    if (formData.guardianEmail && !isValidEmailAddress(formData.guardianEmail)) {
      addNotification({ title: 'Check guardian email', message: 'Enter a valid email address.', type: 'warning' });
      return;
    }
    if (!isValidNonFutureDate(formData.dob)) {
      addNotification({ title: 'Check date of birth', message: 'Enter a valid date of birth that is not in the future.', type: 'warning' });
      return;
    }
    const assignment = school.classes?.length
      ? assignStudentToClass(school.classes, students, formData.gender, formData.stream)
      : { className: formData.classLevel || school.classLevels?.[0] || null, reason: undefined };
    const assignedClass = formData.classLevel || assignment.className;

    if (!assignedClass) {
      addNotification({
        title: 'No class available',
        message: assignment.reason || 'Configure classes and capacity before registering students.',
        type: 'warning'
      });
      return;
    }

    if (assignment.reason) {
      addNotification({ title: 'Capacity notice', message: assignment.reason, type: 'warning' });
    }

    const academicTermCount = getAcademicTerms(school.academicTerms).length;
    const totalFeesInvoiced = feeStructure
      .filter(item => item.isMandatory !== false)
      .filter(item => getFeeItemAmountForClass(item, assignedClass) > 0)
      .filter(item => item.appliesTo === 'All' ||
        (formData.category === 'Boarder' && item.appliesTo === 'Boarders Only') ||
        (formData.category === 'Day Scholar' && item.appliesTo === 'Day Scholars Only') ||
        (item.appliesTo === 'Form 4 & 6 Candidates' && /\b(?:form|standard)\s*(?:4|6)\b/i.test(assignedClass)))
      .reduce((total, item) => total + getFeeItemAmountForClass(item, assignedClass)
        * (item.frequency === 'Per Term' ? academicTermCount : 1), 0);

    let admissionNumber: string;
    try {
      const identifierSettings = getIdentifierSettings(school.identifierSettings);
      admissionNumber = createSchoolIdentifier(
        identifierSettings.studentPrefix,
        identifierSettings.includeYear,
        students.map(student => student.admissionNumber)
      );
    } catch (error) {
      addNotification({
        title: 'Student ID could not be generated',
        message: error instanceof Error ? error.message : 'Check the student ID settings and try again.',
        type: 'error'
      });
      return;
    }

    const newStudentData: Omit<Student, 'id'> = {
      admissionNumber,
      linNumber: '',
      nationalIdNumber: formData.nationalIdNumber.trim(),
      firstName: formData.firstName.trim(),
      middleName: formData.middleName.trim(),
      lastName: formData.lastName.trim(),
      gender: formData.gender,
      dob: formData.dob,
      classLevel: assignedClass,
      stream: formData.stream,
      subjectScope: formData.subjectScope,
      combination: formData.subjectScope === 'Combination' ? formData.combination : undefined,
      category: formData.category,
      boardingHouse: formData.category === 'Boarder' && formData.boardingHouse ? formData.boardingHouse : undefined,
      avatar: avatarUrl,
      dateEnrolled: enrollmentDate,
      status: 'Active',
      guardianName: formData.guardianName.trim(),
      guardianRelation: formData.guardianRelation,
      guardianPhone: formData.guardianPhone.trim(),
      guardianEmail: formData.guardianEmail.trim(),
      guardianOccupation: formData.guardianOccupation.trim(),
      residentialAddress: formData.residentialAddress.trim(),
      region: formData.region,
      specialNeeds: formData.specialNeeds.trim(),
      medicalConditions: formData.medicalConditions.trim(),
      emergencyContact: formData.emergencyContact.trim(),
      currentGpa: 0,
      rankInClass: 0,
      totalStudentsInClass: 0,
      projectedDivision: 'Pending',
      projectedPoints: 0,
      subjects: [],
      attendanceRate: 0,
      daysPresent: 0,
      daysAbsent: 0,
      daysExcused: 0,
      totalFeesInvoiced,
      totalFeesPaid: 0,
      balanceDue: totalFeesInvoiced,
      feeStatus: totalFeesInvoiced > 0 ? 'Arrears' : 'Pending',
      gepgControlNumber: '',
      conductGrade: 'Pending',
      extracurricular: [],
      headmasterRemarks: ''
    };

    let created: Student;
    try {
      created = await addStudent(newStudentData);
    } catch (error) {
      addNotification({
        title: 'Student profile not saved',
        message: error instanceof Error ? error.message : 'The student profile could not be saved.',
        type: 'error'
      });
      return;
    }

    if (supabase && currentUser?.schoolId) {
      if (createPortalAccount) {
        try {
          const response = await apiFetch('/api/student-portal/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              schoolId: currentUser.schoolId,
              studentId: created.id
            })
          });
          const portal = await response.json().catch(() => null) as {
            portalUsername?: string;
            initialPassword?: string;
            temporaryPassword?: string;
            error?: string;
          } | null;
          const passwordToShare = portal?.temporaryPassword || portal?.initialPassword;
          if (!response.ok || !portal?.portalUsername || !passwordToShare) {
            addNotification({
              title: 'Student portal activation failed',
              message: portal?.error || 'The student was saved, but its shared account could not be activated.',
              type: 'error'
            });
          } else {
            addNotification({
              title: 'Student & guardian account activated',
              message: `Portal username: ${portal.portalUsername} • Temporary password: ${passwordToShare} • Share securely; a new password is required at first sign-in.`,
              type: 'success'
            });
          }
        } catch (error) {
          addNotification({
            title: 'Student portal activation failed',
            message: error instanceof Error ? error.message : 'The account could not be activated.',
            type: 'error'
          });
        }
      }
    }

    addNotification({
      title: 'Student profile saved',
      message: `${created.firstName} ${created.lastName} was saved to the school database.`,
      type: 'success',
      linkScreen: 'student_directory'
    });

    navigateTo('student_profile', created.id);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <UserPlus className="w-4 h-4" />
            <span>{school.name || 'School'} • Enrolment & Admissions</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Register New Student & Issue GePG Control No.", "Sajili Mwanafunzi Mpya & Toa GePG")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Complete official student bio-data, academic stream placement, and generate statutory GePG fee control number.", "Kamilisha taarifa za mwanafunzi na upate namba ya GePG.")}
          </p>
        </div>

        <button
          onClick={() => navigateTo('student_directory')}
          className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center space-x-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t("Cancel / Directory", "Orodha")}</span>
        </button>
      </div>

      {/* Multi Step Form Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Step Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between max-w-2xl mx-auto text-xs">
            {[
              { s: 1, label: t("1. Personal Details", "1. Taarifa Binafsi") },
              { s: 2, label: t("2. Placement & Stream", "2. Darasa na Mkondo") },
              { s: 3, label: t("3. Parent & Health", "3. Mzazi na Afya") }
            ].map((st) => (
              <div
                key={st.s}
                onClick={() => setStep(st.s)}
                className={`flex items-center space-x-2 cursor-pointer ${
                  step === st.s ? 'text-emerald-700 font-bold' : step > st.s ? 'text-slate-700 font-semibold' : 'text-slate-400'
                }`}
              >
                <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold ${
                  step === st.s ? 'bg-emerald-700 text-white' : step > st.s ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}>
                  {st.s}
                </div>
                <span className="hidden sm:inline">{st.label}</span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6 text-xs text-slate-800">
          {/* STEP 1: Personal Details */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                {t("Step 1: Student Particulars & Bio-data", "Hatua ya 1: Taarifa Binafsi za Mwanafunzi")}
              </h3>

              {/* Photo Avatar Preset Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  {t("Student Profile Photo", "Picha ya Mwanafunzi")}
                </label>
                <div className="flex items-center space-x-4">
                  <img
                    src={avatarUrl}
                    alt="Student Preview"
                    className="w-16 h-16 rounded-2xl object-cover ring-2 ring-emerald-500"
                  />
                  <div className="flex flex-wrap gap-2">
                    <label className="h-10 px-3 rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-50 text-emerald-800 font-bold flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{isUploadingPhoto ? 'Uploading...' : 'Upload Passport'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={isUploadingPhoto}
                        onChange={event => {
                          const file = event.target.files?.[0];
                          if (file) void handlePassportUpload(file);
                        }}
                      />
                    </label>
                    {[
                      'https://images.unsplash.com/photo-1544717305-2782549b5136?w=200&auto=format&fit=crop&q=80',
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
                      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&auto=format&fit=crop&q=80',
                      'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80'
                    ].map((url, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => setAvatarUrl(url)}
                        className={`w-10 h-10 rounded-xl overflow-hidden border-2 transition-all ${
                          avatarUrl === url ? 'border-emerald-600 ring-2 ring-emerald-300' : 'border-slate-300 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img src={url} alt="Preset" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("First Name (Jina la Kwanza)", "Jina la Kwanza")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Halima"
                    value={formData.firstName}
                    onChange={(e) => handleChange('firstName', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Middle Name (Jina la Kati)", "Jina la Kati")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Said"
                    value={formData.middleName}
                    onChange={(e) => handleChange('middleName', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Surname / Last Name (Jina la Ukoo)", "Jina la Ukoo")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bakari"
                    value={formData.lastName}
                    onChange={(e) => handleChange('lastName', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Gender (Jinsia)", "Jinsia")} *
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => handleChange('gender', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Select gender</option>
                    <option value="Female">Female (Msichana)</option>
                    <option value="Male">Male (Mvulana)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Date of Birth (Tarehe ya Kuzaliwa)", "Tarehe ya Kuzaliwa")} *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dob}
                    onChange={(e) => handleChange('dob', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("National ID / NIDA Number", "Namba ya Kitambulisho cha Taifa")}
                  </label>
                  <input
                    type="text"
                    value={formData.nationalIdNumber}
                    onChange={(e) => handleChange('nationalIdNumber', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors flex items-center space-x-1.5"
                >
                  <span>{t("Continue to Placement", "Endelea")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Academic Placement */}
          {step === 2 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                {t("Step 2: Class Placement & Residence", "Hatua ya 2: Darasa na Makazi")}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Class Level (Kidato)", "Darasa / Kidato")} *
                  </label>
                  <select
                    value={formData.classLevel}
                    onChange={(e) => handleChange('classLevel', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Automatic balanced placement</option>
                    {(school.classes || school.classLevels?.map(name => ({ id: name, name, stream: '', capacity: 40 })) || []).map(configuration => (
                      <option key={configuration.id} value={configuration.name}>{configuration.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Stream / Section", "Mkondo / Sehemu")} *
                  </label>
                  <select
                    value={formData.stream}
                    onChange={(e) => handleChange('stream', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Select stream or section</option>
                    {(school.streams || []).map(stream => (
                      <option key={stream} value={stream}>{stream}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Subject Selection", "Uchaguzi wa Masomo")} *
                  </label>
                  <select
                    value={formData.subjectScope}
                    onChange={(e) => handleChange('subjectScope', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="All Subjects">All Subjects</option>
                    <option value="Combination">Subject Combination</option>
                  </select>
                </div>

                {formData.subjectScope === 'Combination' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Subject Combination", "Mchanganyiko wa Masomo")} *
                    </label>
                    <select
                      value={formData.combination}
                      onChange={(e) => handleChange('combination', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="">Select combination</option>
                      {(school.combinations || []).map(combination => (
                        <option key={combination} value={combination}>{combination}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Category (Makazi)", "Aina ya Mwanafunzi")} *
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleChange('category', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Select student category</option>
                    <option value="Boarder">Boarder (Hostel)</option>
                    <option value="Day Scholar">Day Scholar (Kutwa)</option>
                  </select>
                </div>

                {formData.category === 'Boarder' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t("Assigned Boarding House", "Bweni Alilopangiwa")}
                    </label>
                    <select
                      value={formData.boardingHouse}
                      onChange={(e) => handleChange('boardingHouse', e.target.value)}
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      {(school.boardingHouses || []).map(house => (
                        <option key={house} value={house}>{house}</option>
                      ))}
                    </select>
                  </div>
                )}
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
                  onClick={() => setStep(3)}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors flex items-center space-x-1.5"
                >
                  <span>{t("Continue to Parent & Fees", "Endelea")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Guardian & Submission */}
          {step === 3 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-2">
                {t("Step 3: Guardian Details & GePG Invoicing", "Hatua ya 3: Mzazi na Ankara ya GePG")}
              </h3>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createPortalAccount}
                    onChange={event => setCreatePortalAccount(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded text-emerald-600"
                  />
                  <span>
                    <strong className="block text-emerald-900">
                      {t("Create / activate shared student & guardian account", "Unda / wezesha akaunti ya mwanafunzi na mzazi")}
                    </strong>
                    <span className="block text-slate-600">
                      {t("One first-name portal username is assigned for both the student and guardian. A number is added when another account already uses that name. A random temporary password is generated during activation and shown once; share it securely. The student must choose a new password at first sign-in.", "Jina la portal linalotokana na jina la kwanza hutumika kwa mwanafunzi na mzazi. Namba huongezwa jina likitumika tayari. Nenosiri la muda nasibu hutengenezwa wakati wa kuwezesha akaunti na kuonyeshwa mara moja; litume kwa usalama. Mwanafunzi lazima achague nenosiri jipya anapoingia kwa mara ya kwanza.")}
                    </span>
                  </span>
                </label>
                {createPortalAccount && (
                  <p className="rounded-lg border border-emerald-200 bg-white p-3 text-sm text-slate-700">
                    {t('The temporary password will be generated after the student is saved and displayed in the activation confirmation.', 'Nenosiri la muda litatengenezwa baada ya mwanafunzi kuhifadhiwa na kuonyeshwa kwenye ujumbe wa uthibitisho.')}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Parent / Guardian Name", "Jina la Mzazi / Mlezi")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Said Bakari"
                    value={formData.guardianName}
                    onChange={(e) => handleChange('guardianName', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Parent Phone (+255... for SMS alerts)", "Simu ya Mzazi")} *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+255 754 112 233"
                    value={formData.guardianPhone}
                    onChange={(e) => handleChange('guardianPhone', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Guardian Occupation", "Kazi ya Mzazi")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Civil Servant / Business"
                    value={formData.guardianOccupation}
                    onChange={(e) => handleChange('guardianOccupation', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t("Physical Residential Address", "Mahali Anapoishi")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Sinza Mori, Kinondoni"
                    value={formData.residentialAddress}
                    onChange={(e) => handleChange('residentialAddress', e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Automatic GePG Notice Box */}
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
                <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                          <span>{t("External Identifiers Pending", "Namba Rasmi Zinasubiri")}</span>
                </div>
                        <p className="text-[11px] text-amber-900 leading-relaxed">
                          {t("This profile is saved in the school database. Admission and National ID values must be assigned or verified by authorized staff.", "Wasifu huu huhifadhiwa katika hifadhidata ya shule. Namba za usajili na kitambulisho lazima zihakikishwe na watumishi walioidhinishwa.")}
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
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t("Complete Admission & Open Dossier", "Kamilisha Usajili na Fungua Wasifu")}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
