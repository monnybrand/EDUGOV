import React, { useState } from 'react';
import { 
  X, 
  UserPlus, 
  ShieldCheck, 
  CheckCircle2, 
  Camera, 
  Upload, 
  KeyRound, 
  User, 
  Lock, 
  Shield, 
  BookOpen, 
  DollarSign, 
  ClipboardList, 
  Users,
  Send,
  Eye,
  EyeOff,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { profileImageToDataUrl, uploadProfileImage } from '../../lib/cloudflareImages';
import { apiFetch } from '../../lib/api';
import { formatSmsProviderError } from '../../lib/smsProviderUi';
import { TeacherStaff, TeacherTeachingAssignment } from '../../types';
import { createSchoolIdentifier, formatSchoolIdentifierExample, getIdentifierSettings } from '../../lib/schoolSettings';
import { getSchoolClassLevelOptions } from '../../lib/teacherAssignments';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidPersonName, isValidPhoneNumber } from '../../lib/formValidation';

interface AddStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1580894732444-8ecded7900cd?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1594744803329-e58b31de8bf5?w=200&auto=format&fit=crop&q=80'
];

export const AddStaffModal: React.FC<AddStaffModalProps> = ({ isOpen, onClose }) => {
  const { t, school, currentUser, staff, students, addStaff, addNotification } = useApp();

  const [formData, setFormData] = useState({
    fullName: '',
    tscNumber: '',
    gender: '' as '' | 'Female' | 'Male',
    role: '',
    customRoleName: '',
    customSystemRole: 'teacher' as 'admin' | 'academic_master' | 'teacher' | 'bursar' | 'receptionist' | 'librarian',
    systemRole: '',
    qualification: '',
    specialization: '',
    phone: '',
    email: '',
    avatar: '',
    employmentDate: '',
    status: 'Active',
    username: '',
    password: '',
    accountStatus: 'Pending' as 'Active' | 'Disabled' | 'Pending',
    sendWelcomeSms: false
  });

  const [activeTab, setActiveTab] = useState<'details' | 'photo' | 'account'>('details');
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [teachingAssignments, setTeachingAssignments] = useState<TeacherTeachingAssignment[]>([]);
  const classLevelOptions = getSchoolClassLevelOptions(school, students.map(student => student.classLevel));
  const availableSubjects = school.availableSubjects || [];
  const usesCurrentLogin = Boolean(
    currentUser?.email
    && formData.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()
  );

  if (!isOpen) return null;

  const handleNameChange = (name: string) => {
    setFormData(prev => ({ ...prev, fullName: filterPersonNameInput(name) }));
  };

  // Adjust default subjects & roles when role changes
  const handleRoleChange = (selectedRole: string) => {
    setFormData(prev => ({
      ...prev,
      role: selectedRole,
      systemRole: selectedRole,
      qualification: '',
      specialization: ''
    }));
    setTeachingAssignments([]);
  };

  // Handle local image file upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH) {
        try {
          const avatar = await uploadProfileImage(file);
          setFormData(prev => ({ ...prev, avatar }));
          addNotification({ title: 'Photo uploaded', message: 'The profile photo is stored in Cloudflare Images.', type: 'success' });
        } catch (error) {
          addNotification({ title: 'Photo upload failed', message: error instanceof Error ? error.message : 'Could not upload this photo.', type: 'error' });
        }
        return;
      }
      try {
        const avatar = await profileImageToDataUrl(file);
        setFormData(prev => ({ ...prev, avatar }));
      } catch (error) {
        addNotification({
          title: 'Photo upload failed',
          message: error instanceof Error ? error.message : 'Could not process the photo.',
          type: 'error'
        });
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim() || !formData.gender || !formData.role || !formData.phone.trim() || !formData.email.trim()) {
      addNotification({ title: 'Required staff details missing', message: 'Enter the staff name, role, gender, phone, and email.', type: 'warning' });
      return;
    }
    if (!isValidPersonName(formData.fullName)) {
      addNotification({ title: 'Check staff name', message: 'Use English letters A-Z and spaces only.', type: 'warning' });
      return;
    }
    if (!isValidPhoneNumber(formData.phone)) {
      addNotification({ title: 'Check staff phone', message: 'Enter a phone number containing 7 to 15 digits.', type: 'warning' });
      return;
    }
    if (!isValidEmailAddress(formData.email)) {
      addNotification({ title: 'Check staff email', message: 'Enter a valid email address.', type: 'warning' });
      return;
    }
    if (formData.role === 'Custom Role' && !formData.customRoleName.trim()) {
      addNotification({ title: 'Custom role name required', message: 'Enter the name of the custom role.', type: 'warning' });
      return;
    }
    if (teachingAssignments.some(assignment => !assignment.className || !assignment.subjectName)) {
      addNotification({
        title: 'Complete teacher assignments',
        message: 'Choose both a class level and subject for each assignment row, or remove the incomplete row.',
        type: 'warning'
      });
      return;
    }

    if (!currentUser?.schoolId) {
      addNotification({ title: 'School account required', message: 'Sign in as a school owner or administrator before creating staff credentials.', type: 'warning' });
      return;
    }

    const roleMap: Record<string, 'admin' | 'academic_master' | 'teacher' | 'bursar' | 'receptionist' | 'librarian'> = {
      'Accountant': 'bursar',
      'Receptionist': 'receptionist',
      'Librarian': 'librarian',
      'Academic Master': 'academic_master',
      'Head of School': 'admin',
      'ICT Administrator': 'admin'
    };
    const systemRole = formData.role === 'Custom Role'
      ? formData.customSystemRole
      : roleMap[formData.role] || 'teacher';
    const identifierSettings = getIdentifierSettings(school.identifierSettings);
    let staffNumber: string;
    try {
      staffNumber = createSchoolIdentifier(
        identifierSettings.staffPrefix,
        identifierSettings.includeYear,
        staff.map(member => member.staffNumber || '')
      );
    } catch (error) {
      addNotification({
        title: 'Staff ID could not be generated',
        message: error instanceof Error ? error.message : 'Check the staff ID settings and try again.',
        type: 'error'
      });
      return;
    }

    if (!usesCurrentLogin && formData.password.length < 8) {
      addNotification({ title: 'Password required', message: 'Create a staff password with at least 8 characters.', type: 'warning' });
      setActiveTab('account');
      return;
    }

    if (!usesCurrentLogin) {
      setIsCreatingAccount(true);
      try {
        const response = await apiFetch('/api/staff/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            schoolId: currentUser.schoolId,
            fullName: formData.fullName.trim(),
            email: formData.email.trim(),
            password: formData.password,
            role: systemRole,
            customRoleName: formData.role === 'Custom Role' ? formData.customRoleName.trim() : undefined
          })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not create the staff account.');
      } catch (error) {
        addNotification({
          title: 'Staff account not created',
          message: error instanceof Error ? error.message : 'Could not create the staff account.',
          type: 'error'
        });
        setIsCreatingAccount(false);
        return;
      } finally {
        setIsCreatingAccount(false);
      }
    }

    const subjectsArray = Array.from(new Set<string>(teachingAssignments.map(assignment => assignment.subjectName)));
    const classesArray = Array.from(new Set<string>(teachingAssignments.map(assignment => assignment.className)));
    const exactTeachingAssignments = teachingAssignments.filter((assignment, index, assignments) =>
      assignments.findIndex(item =>
        item.className === assignment.className && item.subjectName === assignment.subjectName
      ) === index
    );
    const newStaff: Omit<TeacherStaff, 'id'> = {
      staffNumber,
      fullName: formData.fullName.trim(),
      tscNumber: formData.tscNumber.trim(),
      gender: formData.gender,
      role: formData.role === 'Custom Role' ? formData.customRoleName.trim() : formData.role,
      systemRole: systemRole,
      qualification: formData.qualification,
      specialization: formData.specialization.trim(),
      teachingSubjects: subjectsArray,
      assignedClasses: classesArray,
      teachingAssignments: exactTeachingAssignments,
      classTeacherClasses: [],
      phone: formData.phone.trim(),
      email: formData.email.trim(),
      avatar: formData.avatar,
      employmentDate: formData.employmentDate,
      status: formData.status,
      username: formData.email.trim(),
      accountStatus: 'Active',
      accessPermissions: systemRole === 'bursar'
        ? ['dashboard', 'finance', 'invoicing', 'fees', 'reports']
        : systemRole === 'receptionist'
        ? ['dashboard', 'students', 'student_register', 'attendance', 'sms']
        : systemRole === 'librarian'
        ? ['dashboard', 'library', 'students']
        : systemRole === 'admin'
        ? ['dashboard', 'students', 'academics', 'finance', 'staff', 'reports', 'settings']
        : systemRole === 'academic_master'
        ? ['dashboard', 'academics', 'marks_approval']
        : ['dashboard', 'academics', 'marks_entry', 'attendance']
    };

    try {
      await addStaff(newStaff);
    } catch (error) {
      addNotification({
        title: 'Staff profile not saved',
        message: `The login account was created, but the staff profile could not be saved: ${error instanceof Error ? error.message : 'Unknown persistence error.'}`,
        type: 'error'
      });
      return;
    }

    addNotification({
      title: t("Staff Profile Added", "Taarifa za Mtumishi Zimeongezwa"),
      message: `${formData.fullName} has been added as ${formData.role === 'Custom Role' ? formData.customRoleName : formData.role}. The staff login account is active.`,
      type: 'success'
    });

    if (formData.sendWelcomeSms && formData.phone) {
      apiFetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          contacts: formData.phone,
          message: `${school.name}: Your staff profile was created. Contact your school administrator to arrange secure portal access.`
        })
      }).then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(formatSmsProviderError(result, 'SMS could not be sent.'));
        addNotification({ title: 'Welcome SMS queued', message: `Message queued for ${formData.phone}.`, type: 'success' });
      }).catch(error => {
        addNotification({ title: 'Welcome SMS not sent', message: error instanceof Error ? error.message : 'SMS service unavailable.', type: 'warning' });
      });
    }

    onClose();
  };

  const isAcademicTeacher = !['Accountant', 'Receptionist', 'Librarian', 'Driver / Logistics', 'Security / Ward'].includes(formData.role);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full text-slate-900 shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 border-b border-slate-800 shrink-0 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-emerald-600/30 rounded-xl text-emerald-400 border border-emerald-500/40">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                {t("Register Staff Profile", "Sajili Taarifa za Mtumishi")}
              </h3>
              <p className="text-xs text-slate-400">
                {t("Record staff details and role. Account access requires server setup.", "Weka taarifa na wadhifa. Ufikiaji wa akaunti unahitaji usanidi wa seva.")}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector */}
        <div className="flex items-center space-x-2 px-5 pt-3 border-b border-slate-200 bg-slate-50 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`pb-2.5 px-3 font-bold border-b-2 transition-all ${
              activeTab === 'details'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            {t("1. General & Roles", "1. Taarifa & Wadhifa")}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className={`pb-2.5 px-3 font-bold border-b-2 transition-all flex items-center space-x-1.5 ${
              activeTab === 'photo'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t("2. Profile Photo", "2. Picha ya Wasifu")}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`pb-2.5 px-3 font-bold border-b-2 transition-all flex items-center space-x-1.5 ${
              activeTab === 'account'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{t("3. Account & Login Access", "3. Akaunti & Kuingia")}</span>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1">
          
          {/* TAB 1: General Details & Role Selection */}
          {activeTab === 'details' && (
            <div className="space-y-4">
              {/* Photo & Name Snapshot */}
              <div className="flex items-center space-x-4 p-3 bg-emerald-50/60 rounded-2xl border border-emerald-200/80">
                <div className="relative group cursor-pointer" onClick={() => setActiveTab('photo')}>
                  <img
                    src={formData.avatar}
                    alt="Avatar Preview"
                    className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-500/80 shadow-xs"
                  />
                  <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                    <Camera className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] text-emerald-700 uppercase font-bold tracking-wider">{t("Selected Designation", "Wadhifa Uliochaguliwa")}</span>
                  <p className="font-bold text-slate-900 text-sm truncate">{formData.role}</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('photo')}
                    className="text-[11px] text-emerald-800 hover:underline font-semibold flex items-center space-x-1 mt-0.5"
                  >
                    <Camera className="w-3 h-3" />
                    <span>{t("Change Profile Photo", "Badilisha Picha")}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Full Name & Title", "Jina Kamili na Cheo")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mwl. Sophia K. Mtui"
                    value={formData.fullName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {/* ROLE SELECTION - Explicitly supporting Teacher, Accountant, Receptionist, etc. */}
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Assigned Role / Position", "Wadhifa / Jukumu Shuleni")} *
                  </label>
                  <select
                    id="select-staff-role"
                    value={formData.role}
                    onChange={(e) => handleRoleChange(e.target.value)}
                    className="w-full p-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-xl font-bold text-emerald-950 focus:outline-none focus:border-emerald-700"
                  >
                    <option value="">Select a role</option>
                    <option value="Teacher">Teacher (Mwalimu wa Somo)</option>
                    <option value="Accountant">Accountant / Bursar (Mhasibu / Fedha)</option>
                    <option value="Receptionist">Receptionist / Front Desk (Mapokezi / Mawasiliano)</option>
                    <option value="Librarian">Librarian / Maktaba</option>
                    <option value="Head of School">Head of School / Principal (Mkuu wa Shule)</option>
                    <option value="Academic Master">Academic Master (Mkuu wa Taaluma)</option>
                    <option value="Discipline Master">Discipline Master (Mkuu wa Nidhamu)</option>
                    <option value="Head of Department">Head of Department (Mkuu wa Idara)</option>
                    <option value="Senior Teacher">Senior Teacher</option>
                    <option value="ICT Administrator">ICT Administrator (Msimamizi wa Mifumo)</option>
                    <option value="Custom Role">Custom Role (Wadhifa Mbadala)</option>
                  </select>
                </div>

                {formData.role === 'Custom Role' && (
                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">
                        {t("Custom Role Name", "Jina la Wadhifa Mbadala")} *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.customRoleName}
                        onChange={event => setFormData(prev => ({ ...prev, customRoleName: event.target.value }))}
                        placeholder="e.g. Librarian, Transport Officer"
                        className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">
                        {t("System Permission Level", "Kiwango cha Ruhusa")}
                      </label>
                      <select
                        value={formData.customSystemRole}
                        onChange={event => setFormData(prev => ({ ...prev, customSystemRole: event.target.value as 'admin' | 'academic_master' | 'teacher' | 'bursar' | 'receptionist' | 'librarian' }))}
                        className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                      >
                        <option value="teacher">Teacher / Academic access</option>
                        <option value="academic_master">Academic Master / Mark approval access</option>
                        <option value="bursar">Bursar / Finance access</option>
                        <option value="receptionist">Receptionist / Student registration access</option>
                        <option value="librarian">Librarian / Library and student directory access</option>
                        <option value="admin">Administrator / Full school access</option>
                      </select>
                      <p className="mt-1 text-[10px] text-slate-500">Custom name is descriptive. Permissions use the selected system level.</p>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("School-generated Staff ID", "Namba ya Mtumishi ya Shule")}
                  </label>
                  <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 font-mono font-bold text-emerald-900">
                    {formatSchoolIdentifierExample(
                      getIdentifierSettings(school.identifierSettings).staffPrefix,
                      getIdentifierSettings(school.identifierSettings).includeYear
                    )}
                  </div>
                  <p className="mt-1 text-[10px] font-normal text-slate-500">A unique ID is generated and saved when this staff profile is created.</p>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Official TSC Number (optional)", "Namba Rasmi ya TSC (si lazima)")}
                  </label>
                  <input
                    type="text"
                    placeholder="TSC/TZ/2025/09812"
                    value={formData.tscNumber}
                    onChange={(e) => setFormData({ ...formData, tscNumber: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Gender", "Jinsia")}
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">Select gender</option>
                    <option value="Female">Female (Mwanamke)</option>
                    <option value="Male">Male (Mwanaume)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Highest Qualification", "Kiwango cha Elimu")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bachelor with Education (B.Ed)"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Academic Specialization / Field", "Taaluma")}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Biology & Chemistry"
                    value={formData.specialization}
                    onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {isAcademicTeacher && (
                  <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                    <div>
                      <p className="font-bold text-slate-800">{t('Class-level subject assignments', 'Mgao wa masomo kwa ngazi ya darasa')}</p>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {t('Choose a class level and subject for each row. Each assignment covers all streams in that class.', 'Chagua ngazi ya darasa na somo kwa kila mstari. Kila mgao unahusu mikondo yote ya darasa hilo.')}
                      </p>
                    </div>
                    {teachingAssignments.map((assignment, index) => (
                      <div key={`${assignment.className}-${assignment.subjectName}-${index}`} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_1fr_auto]">
                        <label className="font-semibold text-slate-700">
                          {t('Class level (all streams)', 'Ngazi ya darasa (mikondo yote)')}
                          <select
                            value={assignment.className}
                            onChange={event => setTeachingAssignments(current => current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, className: event.target.value } : item
                            ))}
                            className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"
                          >
                            <option value="">{t('Choose a class level', 'Chagua ngazi ya darasa')}</option>
                            {classLevelOptions.map(className => <option key={className} value={className}>{className}</option>)}
                          </select>
                        </label>
                        <label className="font-semibold text-slate-700">
                          {t('Subject', 'Somo')}
                          <select
                            value={assignment.subjectName}
                            onChange={event => setTeachingAssignments(current => current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, subjectName: event.target.value } : item
                            ))}
                            className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"
                          >
                            <option value="">{t('Choose a subject', 'Chagua somo')}</option>
                            {availableSubjects.map(subject => <option key={subject} value={subject}>{subject}</option>)}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => setTeachingAssignments(current => current.filter((_, itemIndex) => itemIndex !== index))}
                          className="self-end rounded-lg border border-rose-200 px-3 py-2 font-bold text-rose-700"
                        >
                          {t('Remove', 'Ondoa')}
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={!classLevelOptions.length || !availableSubjects.length}
                      onClick={() => setTeachingAssignments(current => [...current, { className: '', subjectName: '' }])}
                      className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {t('Add class and subject', 'Ongeza darasa na somo')}
                    </button>
                    {(!classLevelOptions.length || !availableSubjects.length) && (
                      <p className="text-[11px] text-amber-800">
                        {t('Configure school classes and offered subjects before adding assignments.', 'Panga madarasa na masomo yanayotolewa kabla ya kuongeza mgao.')}
                      </p>
                    )}
                  </section>
                )}

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Phone Number (Tanzania)", "Simu ya Mkononi")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+255 754 000 111"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Institutional Email", "Barua Pepe")}
                  </label>
                  <input
                    type="email"
                    placeholder="staff@shotsacademy.ac.tz"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('photo')}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-colors"
                >
                  {t("Next: Choose Photo →", "Endelea: Chagua Picha →")}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Profile Photo Upload & Presets */}
          {activeTab === 'photo' && (
            <div className="space-y-5">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                <div className="relative shrink-0">
                  <img
                    src={formData.avatar}
                    alt="Active Avatar"
                    className="w-24 h-24 rounded-2xl object-cover ring-4 ring-emerald-500/40 shadow-md"
                  />
                  <span className="absolute -bottom-2 -right-2 px-2 py-0.5 bg-emerald-600 text-white rounded-lg text-[10px] font-bold shadow-xs">
                    Current
                  </span>
                </div>

                <div className="space-y-2 text-center sm:text-left flex-1">
                  <h4 className="font-bold text-slate-900 text-sm">
                    {t("Select or Upload Staff Profile Photo", "Weka Picha ya Mtumishi")}
                  </h4>
                  <p className="text-slate-500 text-xs">
                    {t("Upload a passport photo or select a high-resolution educator avatar.", "Pakia picha ya pasipoti au chagua kwenye orodha iliyopo.")}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start pt-1">
                    <label className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold cursor-pointer transition-colors inline-flex items-center space-x-1.5 shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t("Upload Custom Photo", "Pakia Picha")}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Photo Presets Grid */}
              <div className="space-y-2">
                <label className="block text-slate-700 font-bold text-xs">
                  {t("Or Select Preset Professional Photo:", "Au Chagua Picha ya Mfano:")}
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                  {AVATAR_PRESETS.map((url, index) => (
                    <button
                      type="button"
                      key={index}
                      onClick={() => setFormData({ ...formData, avatar: url })}
                      className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all group ${
                        formData.avatar === url 
                          ? 'border-emerald-600 ring-2 ring-emerald-400 scale-105 shadow-md' 
                          : 'border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-400'
                      }`}
                    >
                      <img src={url} alt={`Preset ${index + 1}`} className="w-full h-full object-cover" />
                      {formData.avatar === url && (
                        <span className="absolute inset-0 bg-emerald-700/20 flex items-center justify-center">
                          <CheckCircle2 className="w-5 h-5 text-white drop-shadow-md" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Image URL input */}
              <div className="space-y-1">
                <label className="block text-slate-700 font-bold text-[11px]">
                  {t("Custom Image URL:", "Kiungo cha Picha (URL):")}
                </label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={formData.avatar}
                  onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px] text-slate-900 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('details')}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold transition-colors"
                >
                  ← {t("Back", "Rudi")}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('account')}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-colors"
                >
                  {t("Next: Account Setup →", "Endelea: Sanidi Akaunti →")}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Account Credentials & System Permissions */}
          {activeTab === 'account' && (
            <div className="space-y-4">
                <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-900 space-y-1">
                <div className="flex items-center space-x-2 font-bold text-xs">
                  <KeyRound className="w-4 h-4 text-amber-700" />
                  <span>{t("Create Staff Login", "Unda Akaunti ya Mtumishi")}</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  {t(
                    `Create credentials for ${formData.fullName || 'this staff member'} to access this school with ${formData.role} permissions.`,
                    `Unda taarifa za kuingia za ${formData.fullName || 'mtumishi huyu'} ili afikie shule hii kwa ruhusa za ${formData.role}.`
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("Login Email", "Barua Pepe ya Kuingia")} *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      placeholder="staff@school.ac.tz"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-0.5 block font-mono">
                    The staff member will sign in using this email.
                  </span>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Temporary Password", "Nenosiri la Muda")}</label>
                  {usesCurrentLogin && (
                    <p className="mb-2 rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-800">
                      This email is your signed-in account. Your existing login will be linked; no second account or password is needed.
                    </p>
                  )}
                  <input
                    type="password"
                    required={!usesCurrentLogin}
                    minLength={usesCurrentLogin ? undefined : 8}
                    disabled={usesCurrentLogin}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="At least 8 characters"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    {t("System Role Level", "Kiwango cha Mfumo")}
                  </label>
                  <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 font-bold text-emerald-900 flex items-center space-x-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>{formData.role} Access Profile</span>
                  </div>
                </div>
              </div>

              {/* Role Permissions Summary Box */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <h4 className="font-bold text-slate-900 text-xs flex items-center space-x-1.5">
                  <Shield className="w-4 h-4 text-emerald-700" />
                  <span>{t("Accessible Features for this Role:", "Mifumo Atakayoweza Kuitumia:")}</span>
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-700">
                  {formData.role === 'Teacher' && (
                    <>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Continuous Assessment & Exam Marks Entry</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Class Roster & Student Academic Profiles</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Daily Class Attendance Sessions</span>
                      </div>
                    </>
                  )}

                  {formData.role === 'Accountant' && (
                    <>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Fee Structures, GePG Invoices & Control Numbers</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>M-Pesa, Bank & Gateway Payment Reconciliation</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Official Fee Receipts & Financial Audits</span>
                      </div>
                    </>
                  )}

                  {formData.role === 'Receptionist' && (
                    <>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Student Admissions & Registration</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Student & Guardian Directory Inquiries</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Quick Parent SMS & Broadcast Notifications</span>
                      </div>
                    </>
                  )}

                  {formData.role === 'Head of School' && (
                    <>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Full Executive Dashboard & School Analytics</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Registration & School Compliance</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Staff Management & Timetable Approvals</span>
                      </div>
                    </>
                  )}

                  {['Academic Master', 'Discipline Master', 'Head of Department', 'Senior Teacher', 'ICT Administrator'].includes(formData.role) && (
                    <>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Academic Department Administration</span>
                      </div>
                      <div className="flex items-center space-x-2 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Attendance, Conduct & Reports Oversight</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Send SMS Checkbox */}
              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="chk-send-sms"
                  checked={formData.sendWelcomeSms}
                  onChange={(e) => setFormData({ ...formData, sendWelcomeSms: e.target.checked })}
                  className="w-4 h-4 text-emerald-600 rounded-md border-slate-300 focus:ring-emerald-500"
                />
                <label htmlFor="chk-send-sms" className="text-slate-700 font-semibold cursor-pointer">
                  {t(
                    "Send a profile setup notice without credentials",
                    "Tuma taarifa ya usanidi wa wasifu bila nenosiri"
                  )}
                </label>
              </div>
            </div>
          )}

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold transition-colors"
            >
              {t("Cancel", "Ghairi")}
            </button>
            <button
              type="submit"
              id="btn-complete-staff-registration"
              disabled={isCreatingAccount}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isCreatingAccount ? t("Creating account...", "Inaunda akaunti...") : t("Save & Create Account", "Hifadhi & Fungua Akaunti")}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
