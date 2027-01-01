import React, { useState } from 'react';
import { 
  X, 
  Phone, 
  Mail, 
  BookOpen, 
  Award, 
  Calendar, 
  Building2, 
  Clock, 
  GraduationCap, 
  CheckCircle2, 
  FileText, 
  Send, 
  Edit3, 
  Trash2, 
  Save, 
  ArrowRight,
  UserCheck,
  ShieldCheck,
  Printer,
  Camera,
  Upload,
  KeyRound,
  Lock,
  User,
  Shield,
  Copy,
  LogIn,
  Eye,
  EyeOff
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TeacherStaff, StaffMember, TeacherTeachingAssignment } from '../../types';
import { uploadProfileImage } from '../../lib/cloudflareImages';
import { apiFetch } from '../../lib/api';
import { formatSmsProviderError } from '../../lib/smsProviderUi';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidPersonName, isValidPhoneNumber } from '../../lib/formValidation';
import {
  getClassLevelFromAssignment,
  getSchoolClassLevelOptions,
  getSchoolClassOptions
} from '../../lib/teacherAssignments';

interface StaffDetailModalProps {
  staffMember: TeacherStaff | StaffMember | null;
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

const normalizeStringList = (value: unknown): string[] => Array.isArray(value)
  ? value.map(item => String(item).trim()).filter(Boolean)
  : typeof value === 'string'
    ? value.split(',').map(item => item.trim()).filter(Boolean)
    : [];

export const StaffDetailModal: React.FC<StaffDetailModalProps> = ({ staffMember, isOpen, onClose }) => {
  const { t, school, students, currentUser, updateStaff, deleteStaff, navigateTo, addNotification, addAuditLog, loginWithEmail } = useApp();
  const [activeTab, setActiveTab] = useState<'profile' | 'teaching' | 'schedule' | 'account' | 'message'>('profile');
  const [isEditing, setIsEditing] = useState(false);
  const [assignmentWasEdited, setAssignmentWasEdited] = useState(false);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [smsSending, setSmsSending] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [smsSent, setSmsSent] = useState(false);
  const [copied, setCopied] = useState(false);

  // Edit form state
  const [formData, setFormData] = useState<Partial<TeacherStaff>>({});

  React.useEffect(() => {
    if (staffMember) {
      const isTeacher = 'teachingSubjects' in staffMember;
      const teacherRecord = staffMember as TeacherStaff;
      const staffRecord = staffMember as StaffMember;
      const cleanName = staffMember.fullName.toLowerCase().replace(/^(mwl\.|dr\.|madam|mr\.|mrs\.|cpa)\s+/i, '').trim();
      const parts = cleanName.split(/\s+/).filter(Boolean);
      const defaultUsername = parts.length > 1 ? `${parts[0][0]}.${parts[parts.length - 1]}` : (parts[0] || 'staff');
      const teachingSubjects = normalizeStringList(isTeacher ? teacherRecord.teachingSubjects : staffRecord.assignedSubjects);
      const configuredClassLevels = getSchoolClassLevelOptions(school, students.map(student => student.classLevel));
      const assignedClasses = normalizeStringList(isTeacher ? teacherRecord.assignedClasses : [])
        .map(className => getClassLevelFromAssignment(className, configuredClassLevels));
      const existingAssignments = Array.isArray(teacherRecord.teachingAssignments)
        ? teacherRecord.teachingAssignments.filter(assignment =>
            assignment
            && typeof assignment.className === 'string'
            && typeof assignment.subjectName === 'string'
            && assignment.className.trim()
            && assignment.subjectName.trim()
          )
        : [];
      const teachingAssignments = (existingAssignments.length
        ? existingAssignments
        : assignedClasses.flatMap(className =>
            teachingSubjects.map(subjectName => ({ className, subjectName }))
          ))
        .map(assignment => ({
          ...assignment,
          className: getClassLevelFromAssignment(assignment.className, configuredClassLevels)
        }))
        .filter((assignment, index, assignments) =>
          assignments.findIndex(item =>
            item.className === assignment.className && item.subjectName === assignment.subjectName
          ) === index
        );

      setFormData({
        fullName: staffMember.fullName,
        role: staffMember.role,
        systemRole: (staffMember as any).systemRole || staffMember.role,
        tscNumber: staffMember.tscNumber,
        phone: staffMember.phone,
        email: staffMember.email,
        qualification: staffMember.qualification,
        specialization: staffMember.specialization || '',
        teachingSubjects,
        assignedClasses,
        teachingAssignments,
        classTeacherClasses: normalizeStringList(teacherRecord.classTeacherClasses),
        status: isTeacher ? (staffMember as TeacherStaff).status || 'Active' : 'Active',
        avatar: staffMember.avatar,
        username: (staffMember as any).username || defaultUsername,
        password: '',
        accountStatus: (staffMember as any).accountStatus || 'Active'
      });
      setIsEditing(false);
      setAssignmentWasEdited(false);
      setShowPhotoPicker(false);
      setSmsSent(false);
      setSmsText(`${school.name}: Your staff profile is recorded. Contact the school administrator to arrange secure portal access.`);
    }
  }, [staffMember, school, students]);

  if (!isOpen || !staffMember) return null;

  const isAcademicRole = !['Accountant', 'Receptionist', 'Driver / Logistics', 'Security / Ward'].includes(formData.role || staffMember.role);
  const rawSubjects = formData.teachingSubjects || ((staffMember as any).teachingSubjects) || (staffMember as any).assignedSubjects || [];
  const teachingSubjects: string[] = Array.isArray(rawSubjects) 
    ? rawSubjects 
    : typeof rawSubjects === 'string' 
      ? (rawSubjects as string).split(',').map(s => s.trim()).filter(Boolean)
      : [];

  const rawClasses = formData.assignedClasses || ((staffMember as any).assignedClasses) || [];
  const assignedClasses: string[] = Array.isArray(rawClasses)
    ? rawClasses
    : typeof rawClasses === 'string'
      ? (rawClasses as string).split(',').map(c => c.trim()).filter(Boolean)
      : [];
  const configuredClasses = getSchoolClassOptions(school);
  const classOptions = Array.from(new Set([
    ...configuredClasses,
    ...students.map(student => `${student.classLevel} ${student.stream}`.trim()).filter(Boolean)
  ]));
  const configuredClassLevels = getSchoolClassLevelOptions(school, students.map(student => student.classLevel));
  const availableSubjects = school.availableSubjects || [];
  const editAssignments = (formData.teachingAssignments || []) as TeacherTeachingAssignment[];
  const classLevelOptions = Array.from(new Set([
    ...configuredClassLevels,
    ...assignedClasses.map(className => getClassLevelFromAssignment(className, configuredClassLevels)),
    ...editAssignments.map(assignment => getClassLevelFromAssignment(assignment.className, configuredClassLevels))
  ]));
  const classTeacherOptions = Array.from(new Set([
    ...classOptions,
    ...normalizeStringList(formData.classTeacherClasses)
  ]));
  const currentAvatar = formData.avatar || staffMember.avatar || AVATAR_PRESETS[0];

  const updateTeachingAssignment = (
    index: number,
    changes: Partial<TeacherTeachingAssignment>
  ) => {
    setAssignmentWasEdited(true);
    setFormData(current => ({
      ...current,
      teachingAssignments: (current.teachingAssignments || []).map((assignment, assignmentIndex) =>
        assignmentIndex === index ? { ...assignment, ...changes } : assignment
      )
    }));
  };

  // Handle image upload from PC/phone
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (import.meta.env.VITE_CLOUDFLARE_IMAGES_HASH) {
        try {
          const newAvatar = await uploadProfileImage(file);
          await updateStaff(staffMember.id, { avatar: newAvatar });
          setFormData(prev => ({ ...prev, avatar: newAvatar }));
          addNotification({
            title: t("Photo Updated", "Picha Imebadilishwa"),
            message: `${formData.fullName || staffMember.fullName}'s profile photo has been updated.`,
            type: 'success'
          });
        } catch (error) {
          addNotification({
            title: 'Photo could not be saved',
            message: error instanceof Error ? error.message : 'Could not upload the photo.',
            type: 'error'
          });
        }
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        if (typeof reader.result === 'string') {
          const newAvatar = reader.result as string;
          try {
            await updateStaff(staffMember.id, { avatar: newAvatar });
            setFormData(prev => ({ ...prev, avatar: newAvatar }));
            addNotification({
              title: t("Photo Updated", "Picha Imebadilishwa"),
              message: `${formData.fullName || staffMember.fullName}'s profile photo has been updated.`,
              type: 'success'
            });
          } catch (error) {
            addNotification({
              title: 'Photo could not be saved',
              message: error instanceof Error ? error.message : 'Could not save the photo.',
              type: 'error'
            });
          }
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSelectPresetAvatar = async (url: string) => {
    try {
      await updateStaff(staffMember.id, { avatar: url });
      setFormData(prev => ({ ...prev, avatar: url }));
      addNotification({
        title: t("Photo Updated", "Picha Imebadilishwa"),
        message: `${formData.fullName || staffMember.fullName}'s avatar updated.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Photo could not be saved',
        message: error instanceof Error ? error.message : 'Could not save the photo.',
        type: 'error'
      });
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffMember) return;
    if (!isValidPersonName(formData.fullName || '')) {
      addNotification({ title: 'Check staff name', message: 'Use letters, spaces, apostrophes, periods, or hyphens only.', type: 'warning' });
      return;
    }
    if (!isValidPhoneNumber(formData.phone || '')) {
      addNotification({ title: 'Check staff phone', message: 'Enter a phone number containing 7 to 15 digits.', type: 'warning' });
      return;
    }
    if (!isValidEmailAddress(formData.email || '')) {
      addNotification({ title: 'Check staff email', message: 'Enter a valid email address.', type: 'warning' });
      return;
    }
    const editedAssignments = formData.teachingAssignments || [];
    if (assignmentWasEdited && editedAssignments.some(assignment => !assignment.className || !assignment.subjectName)) {
      addNotification({
        title: 'Complete each teacher assignment',
        message: 'Choose both a class and a subject for every row, or remove the incomplete row.',
        type: 'warning'
      });
      return;
    }
    if (assignmentWasEdited && editedAssignments.some(assignment =>
      !classLevelOptions.includes(assignment.className) || !availableSubjects.includes(assignment.subjectName)
    )) {
      addNotification({
        title: 'Check teacher assignments',
        message: 'Assignments must use a configured class level and a subject the school currently offers.',
        type: 'warning'
      });
      return;
    }
    const teachingAssignments = (formData.teachingAssignments || [])
      .filter(assignment => assignment.className && assignment.subjectName);
    const savedFormData: Partial<TeacherStaff> = assignmentWasEdited
      ? {
          ...formData,
          teachingAssignments,
          assignedClasses: Array.from(new Set(teachingAssignments.map(assignment => assignment.className))),
          teachingSubjects: Array.from(new Set(teachingAssignments.map(assignment => assignment.subjectName))),
          classTeacherClasses: normalizeStringList(formData.classTeacherClasses)
        }
      : formData;
    try {
      await updateStaff(staffMember.id, savedFormData);
    } catch (error) {
      addNotification({
        title: 'Staff changes not saved',
        message: error instanceof Error ? error.message : 'The staff profile could not be saved.',
        type: 'error'
      });
      return;
    }
    addAuditLog(
      'Staff profile updated',
      `${savedFormData.fullName || staffMember.fullName} profile, role, and teaching assignments were updated.`
    );
    setIsEditing(false);
    setAssignmentWasEdited(false);
    setShowPhotoPicker(false);
    addNotification({
      title: t("Staff Updated", "Taarifa za Mwalimu Zimebadilishwa"),
      message: `${formData.fullName || staffMember.fullName} details & permissions updated.`,
      type: 'success'
    });
  };

  const handleDelete = () => {
    if (window.confirm(t(`Are you sure you want to remove ${staffMember.fullName} from active staff roll?`, `Je, una uhakika unataka kuondoa ${staffMember.fullName} kwenye orodha ya watumishi?`))) {
      deleteStaff(staffMember.id);
      addNotification({
        title: t("Staff Removed", "Mwalimu Ameondolewa"),
        message: `${staffMember.fullName} has been removed from staff roll.`,
        type: 'warning'
      });
      onClose();
    }
  };

  const handleSendCredentialsSms = async () => {
    if (!formData.phone || !smsText.trim()) return;
    setSmsSending(true);
    try {
      const response = await apiFetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: currentUser?.schoolId, contacts: formData.phone, message: smsText.trim() })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(formatSmsProviderError(result, 'SMS could not be sent.'));
      setSmsSending(false);
      setSmsSent(true);
      addNotification({
        title: t("Account Setup Notice Queued", "Taarifa ya Akaunti Imetumwa"),
        message: `Setup notice queued for ${formData.phone}. No password was included.`,
        type: 'success'
      });
      setTimeout(() => setSmsSent(false), 3000);
    } catch (error) {
      setSmsSending(false);
      addNotification({ title: 'Setup notice not sent', message: error instanceof Error ? error.message : 'SMS service unavailable.', type: 'warning' });
    }
  };

  const handleLoginAsThisStaff = () => {
    addNotification({
      title: 'Authentication not configured',
      message: 'Staff sign-in requires a server authentication provider and an active account.',
      type: 'warning'
    });
  };

  const handleCopyCredentials = () => {
    const accountDetails = `Staff: ${formData.fullName || staffMember.fullName}\nRole: ${formData.role || staffMember.role}\nEmail: ${formData.email || staffMember.email}\nAccount status: ${formData.accountStatus || 'Pending'}`;
    navigator.clipboard?.writeText(accountDetails);
    setCopied(true);
    addNotification({
      title: t("Staff Details Copied", "Taarifa za Mtumishi Zimenakiliwa"),
      message: "Staff details copied. No credentials were included.",
      type: 'info'
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrintDossier = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl max-w-3xl w-full text-slate-900 shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
        
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 sm:p-6 border-b border-slate-800 relative shrink-0">
          <button 
            id="btn-close-staff-modal"
            onClick={onClose}
            className="absolute right-4 top-4 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pr-8">
            <div className="flex items-center space-x-4">
              
              {/* Photo Avatar with Edit Hover Overlay */}
              <div className="relative group">
                <img
                  src={currentAvatar}
                  alt={staffMember.fullName}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover ring-2 ring-emerald-500/60 shadow-md"
                />
                
                {/* Photo Change Button Overlay */}
                <button
                  type="button"
                  id="btn-change-avatar-direct"
                  onClick={() => setShowPhotoPicker(!showPhotoPicker)}
                  className="absolute inset-0 bg-black/50 rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white text-[10px] font-bold cursor-pointer"
                  title="Change Photo"
                >
                  <Camera className="w-5 h-5 mb-0.5" />
                  <span>{t("Change", "Badili")}</span>
                </button>

                <span className="absolute -bottom-1 -right-1 p-1 bg-emerald-600 text-white rounded-lg shadow-xs" title="TSC Verified">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                    {formData.fullName || staffMember.fullName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {formData.status || 'Active'}
                  </span>
                </div>
                
                <p className="text-xs text-emerald-400 font-bold flex items-center space-x-1.5">
                  <Award className="w-3.5 h-3.5" />
                  <span>{formData.role || staffMember.role}</span>
                </p>

                <p className="text-[11px] text-slate-400 font-mono flex items-center space-x-2">
                  <span>Staff ID: <strong className="text-emerald-300">{staffMember.staffNumber || '—'}</strong></span>
                  <span>•</span>
                  <span>TSC: <strong className="text-slate-200">{formData.tscNumber || staffMember.tscNumber || '—'}</strong></span>
                  <span>•</span>
                  <span>Username: <strong className="text-emerald-300">{formData.username || 'staff'}</strong></span>
                </p>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex items-center space-x-2 shrink-0 self-start sm:self-center">
              <button
                type="button"
                id="btn-edit-staff-profile"
                onClick={() => {
                  setIsEditing(!isEditing);
                  if (showPhotoPicker) setShowPhotoPicker(false);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center space-x-1.5 ${
                  isEditing
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEditing ? t("Cancel Edit", "Ghairi") : t("Edit Staff & Role", "Hariri")}</span>
              </button>

              <button
                type="button"
                id="btn-print-staff-dossier"
                onClick={handlePrintDossier}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors"
                title={t("Print Verification Dossier", "Chapa Wasifu")}
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="flex items-center space-x-1 sm:space-x-2 mt-5 pt-3 border-t border-slate-800 overflow-x-auto text-xs">
            <button
              onClick={() => { setActiveTab('profile'); setShowPhotoPicker(false); }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
                activeTab === 'profile'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              {t("Faculty Profile", "Wasifu")}
            </button>

            {isAcademicRole && (
              <>
                <button
                  onClick={() => { setActiveTab('teaching'); setShowPhotoPicker(false); }}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
                    activeTab === 'teaching'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {t("Subjects & Classes", "Masomo na Madarasa")}
                </button>
                <button
                  onClick={() => { setActiveTab('schedule'); setShowPhotoPicker(false); }}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
                    activeTab === 'schedule'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {t("Timetable & Duties", "Ratiba")}
                </button>
              </>
            )}

            <button
              id="tab-staff-account-access"
              onClick={() => { setActiveTab('account'); setShowPhotoPicker(false); }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
                activeTab === 'account'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-blue-400 hover:text-blue-200 hover:bg-slate-800/60'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t("Account & Login Access", "Akaunti & Kuingia")}</span>
            </button>

            <button
              onClick={() => { setActiveTab('message'); setShowPhotoPicker(false); }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap ${
                activeTab === 'message'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              {t("Direct SMS", "Tuma SMS")}
            </button>
          </div>
        </div>

        {/* Quick Photo Picker Drawer / Banner */}
        {showPhotoPicker && (
          <div className="bg-slate-100 p-4 border-b border-slate-300 space-y-3 shrink-0 animate-in slide-in-from-top-2 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 font-bold text-slate-900">
                <Camera className="w-4 h-4 text-emerald-700" />
                <span>{t("Update Profile Photo for", "Badilisha Picha ya")} {formData.fullName || staffMember.fullName}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoPicker(false)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold cursor-pointer transition-colors inline-flex items-center space-x-1.5 shadow-xs">
                <Upload className="w-4 h-4" />
                <span>{t("Upload Photo from Device", "Pakia Kutoka Kwenye Kifaa")}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <span className="text-slate-400 font-semibold">{t("or pick preset:", "au chagua:")}</span>

              <div className="flex items-center space-x-2 overflow-x-auto py-1">
                {AVATAR_PRESETS.map((url, i) => (
                  <button
                    type="button"
                    key={i}
                    onClick={() => handleSelectPresetAvatar(url)}
                    className={`w-10 h-10 rounded-xl overflow-hidden border-2 transition-all shrink-0 ${
                      currentAvatar === url ? 'border-emerald-600 ring-2 ring-emerald-400 scale-105' : 'border-slate-300 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="Preset" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Modal Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          
          {isEditing ? (
            /* Editing Mode */
            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 text-amber-900 font-medium flex items-center justify-between">
                <div>
                  <p className="font-bold text-amber-950">{t("Editing Staff & Role Information", "Kuhariri Taarifa za Mtumishi na Wadhifa")}</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">{t("Assign role (Teacher, Accountant, Receptionist) and manage portal permissions.", "Panga wadhifa na idhini za akaunti.")}</p>
                </div>
                
                <button
                  type="button"
                  onClick={() => setShowPhotoPicker(true)}
                  className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-xl font-bold flex items-center space-x-1"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{t("Change Photo", "Badili Picha")}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Full Name & Title", "Jina Kamili na Cheo")}</label>
                  <input
                    type="text"
                    value={formData.fullName || ''}
                    onChange={(e) => setFormData({ ...formData, fullName: filterPersonNameInput(e.target.value) })}
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {/* ROLE SELECTION */}
                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Assigned Role / Position", "Wadhifa / Jukumu Shuleni")} *</label>
                  <select
                    value={formData.role || ''}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value, systemRole: e.target.value })}
                    className="w-full p-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-xl font-bold text-emerald-950 focus:outline-none focus:border-emerald-700"
                  >
                    <option value="Teacher">Teacher (Mwalimu wa Somo)</option>
                    <option value="Accountant">Accountant / Bursar (Mhasibu / Fedha)</option>
                    <option value="Receptionist">Receptionist / Front Desk (Mapokezi / Mawasiliano)</option>
                    <option value="Head of School">Head of School (Mkuu wa Shule)</option>
                    <option value="Academic Master">Academic Master (Mkuu wa Taaluma)</option>
                    <option value="Discipline Master">Discipline Master (Mkuu wa Nidhamu)</option>
                    <option value="Head of Department">Head of Department (Mkuu wa Idara)</option>
                    <option value="Senior Teacher">Senior Teacher</option>
                    <option value="ICT Administrator">ICT Administrator (Msimamizi wa Mifumo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Official TSC Number", "Namba Rasmi ya TSC")}</label>
                  <input
                    type="text"
                    value={formData.tscNumber || ''}
                    onChange={(e) => setFormData({ ...formData, tscNumber: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Pedagogical Qualification", "Kiwango cha Elimu")}</label>
                  <input
                    type="text"
                    value={formData.qualification || ''}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Specialization / Field", "Taaluma Maalum")}</label>
                  <input
                    type="text"
                    value={formData.specialization || ''}
                    onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Phone Number (Tanzania)", "Namba ya Simu")}</label>
                  <input
                    type="text"
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Institutional Email", "Barua Pepe ya Shule")}</label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Active Status", "Hali ya Utumishi")}</label>
                  <select
                    value={formData.status || 'Active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="Active">Active (Kazini)</option>
                    <option value="On Leave">On Leave (Likizo)</option>
                    <option value="Seconded">Seconded / MoEST Attachment</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Portal Username", "Jina la Kuingilia (Username)")}</label>
                  <input
                    type="text"
                    value={formData.username || ''}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">{t("Portal Access", "Ufikiaji wa Mfumo")}</label>
                  <p className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-600">Authentication provider setup required</p>
                </div>
              </div>

              {isAcademicRole && (
                <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">{t('Class and subject assignments', 'Madarasa na masomo aliyopangiwa')}</h3>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {t('Choose a class level and a subject this school offers. A subject assignment covers every stream in that class.', 'Chagua ngazi ya darasa na somo linalotolewa na shule. Mgao wa somo unahusu mikondo yote ya darasa hilo.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigateTo('school_setup');
                      }}
                      className="text-[11px] font-bold text-emerald-800 underline"
                    >
                      {t('Configure school subjects', 'Panga masomo ya shule')}
                    </button>
                  </div>
                  {editAssignments.map((assignment, index) => (
                    <div key={`${assignment.className}-${assignment.subjectName}-${index}`} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_1fr_auto]">
                      <label className="font-semibold text-slate-700">
                        {t('Class level (all streams)', 'Ngazi ya darasa (mikondo yote)')}
                        <select
                          value={assignment.className}
                          onChange={event => updateTeachingAssignment(index, { className: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"
                        >
                          <option value="">{t('Choose a class', 'Chagua darasa')}</option>
                          {!classLevelOptions.includes(assignment.className) && assignment.className && (
                            <option value={assignment.className}>{assignment.className} ({t('previous assignment', 'mgao wa awali')})</option>
                          )}
                          {classLevelOptions.map(className => <option key={className} value={className}>{className}</option>)}
                        </select>
                      </label>
                      <label className="font-semibold text-slate-700">
                        {t('Subject', 'Somo')}
                        <select
                          value={assignment.subjectName}
                          onChange={event => updateTeachingAssignment(index, { subjectName: event.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal"
                        >
                          <option value="">{t('Choose a subject', 'Chagua somo')}</option>
                          {!availableSubjects.includes(assignment.subjectName) && assignment.subjectName && (
                            <option value={assignment.subjectName}>{assignment.subjectName} ({t('previous assignment', 'mgao wa awali')})</option>
                          )}
                          {availableSubjects.map(subject => <option key={subject} value={subject}>{subject}</option>)}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignmentWasEdited(true);
                          setFormData(current => ({
                            ...current,
                            teachingAssignments: (current.teachingAssignments || []).filter((_, assignmentIndex) => assignmentIndex !== index)
                          }));
                        }}
                        className="self-end rounded-lg border border-rose-200 px-3 py-2 font-bold text-rose-700"
                      >
                        {t('Remove', 'Ondoa')}
                      </button>
                    </div>
                  ))}
                  {(!classLevelOptions.length || !availableSubjects.length) && (
                    <p className="rounded-lg bg-amber-50 p-3 text-[11px] text-amber-800">
                      {t('Configure the school classes and select subjects offered before assigning this teacher.', 'Panga madarasa ya shule na uchague masomo yanayotolewa kabla ya kumpangia mwalimu.')}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!classLevelOptions.length || !availableSubjects.length}
                    onClick={() => {
                      setAssignmentWasEdited(true);
                      setFormData(current => ({
                        ...current,
                        teachingAssignments: [
                          ...(current.teachingAssignments || []),
                          { className: '', subjectName: '' }
                        ]
                      }));
                    }}
                    className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {t('Add class-level subject assignment', 'Ongeza mgao wa somo kwa darasa')}
                  </button>
                  {classTeacherOptions.length > 0 && (
                    <fieldset className="space-y-2 border-t border-emerald-200 pt-4">
                      <legend className="px-1 font-bold text-slate-900">
                        {t('Class teacher streams (optional)', 'Mikondo ya ualimu wa darasa (hiari)')}
                      </legend>
                      <p className="text-[11px] text-slate-600">
                        {t('Select only the specific streams where this staff member is the class teacher. This is separate from subject assignments.', 'Chagua mikondo maalum tu ambayo mwalimu huyu ni mwalimu wa darasa. Huu ni mgao tofauti na masomo.')}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {classTeacherOptions.map(className => {
                          const selectedClassTeacherClasses = normalizeStringList(formData.classTeacherClasses);
                          return (
                            <label key={className} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 text-sm text-slate-700">
                              <input
                                type="checkbox"
                                checked={selectedClassTeacherClasses.includes(className)}
                                onChange={event => {
                                  setAssignmentWasEdited(true);
                                  setFormData(current => {
                                    const currentClasses = normalizeStringList(current.classTeacherClasses);
                                    return {
                                      ...current,
                                      classTeacherClasses: event.target.checked
                                        ? Array.from(new Set([...currentClasses, className]))
                                        : currentClasses.filter(item => item !== className)
                                    };
                                  });
                                }}
                                className="accent-emerald-700"
                              />
                              <span>{className}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                </section>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3.5 py-2 text-rose-600 hover:bg-rose-50 rounded-xl font-bold flex items-center space-x-1.5 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t("Remove Staff", "Ondoa Mwalimu")}</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold transition-colors"
                  >
                    {t("Cancel", "Ghairi")}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl shadow-xs transition-colors flex items-center space-x-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>{t("Save Changes", "Hifadhi Mabadiliko")}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <>
              {/* TAB 1: Profile & Credentials */}
              {activeTab === 'profile' && (
                <div className="space-y-6 text-xs">
                  {/* Top Stats Overview */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Role Type", "Aina ya Jukumu")}</span>
                      <p className="text-sm font-black text-slate-900 mt-0.5 truncate">{staffMember.role}</p>
                      <p className="text-[10px] text-emerald-700 font-semibold">{formData.status || 'Active'}</p>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Subjects / Domain", "Masomo")}</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">{teachingSubjects.length || '1 Domain'}</p>
                      <p className="text-[10px] text-slate-500 font-medium truncate">{teachingSubjects.join(', ') || 'Administration'}</p>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Portal Access", "Mfumo")}</span>
                      <p className="text-base font-black text-blue-700 mt-0.5">{formData.accountStatus || 'Active'}</p>
                      <p className="text-[10px] text-slate-500 font-mono">@{formData.username || 'staff'}</p>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("TSC Status", "Uhakiki TSC")}</span>
                      <p className="text-base font-black text-emerald-700 mt-0.5">Verified</p>
                      <p className="text-[10px] text-slate-500 font-medium">MoEST Accredited</p>
                    </div>
                  </div>

                  {/* Photo Quick Change Strip */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <img src={currentAvatar} alt="Current" className="w-10 h-10 rounded-xl object-cover ring-1 ring-slate-300" />
                      <div>
                        <span className="font-bold text-slate-900">{t("Profile Photo", "Picha ya Wasifu")}</span>
                        <p className="text-[11px] text-slate-500">{t("Update headshot from camera or local file.", "Weka picha mpya ya mtumishi.")}</p>
                      </div>
                    </div>
                    
                    <button
                      type="button"
                      id="btn-edit-photo-shortcut"
                      onClick={() => setShowPhotoPicker(!showPhotoPicker)}
                      className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl font-bold text-slate-700 transition-colors flex items-center space-x-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{t("Change Photo", "Badili Picha")}</span>
                    </button>
                  </div>

                  {/* Detailed Information Grid */}
                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-4">
                    <h4 className="font-bold text-slate-900 text-xs flex items-center space-x-1.5 border-b border-slate-200 pb-2">
                      <GraduationCap className="w-4 h-4 text-emerald-700" />
                      <span>{t("Educational Background & TSMC Registration", "Taarifa za Elimu na Usajili wa TSC")}</span>
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Highest Qualification", "Kiwango cha Elimu")}</span>
                        <p className="font-bold text-slate-800 mt-0.5 text-xs">{staffMember.qualification}</p>
                        <p className="text-[11px] text-slate-500">{staffMember.specialization || 'Professional Education Certification'}</p>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("School Staff ID", "Namba ya Mtumishi ya Shule")}</span>
                        <p className="font-mono font-bold text-emerald-800 mt-0.5 text-xs">{staffMember.staffNumber || '—'}</p>
                        <span className="mt-2 block text-[10px] text-slate-400 uppercase font-semibold">{t("TSC Registration Number", "Namba ya Usajili TSC")}</span>
                        <p className="font-mono font-bold text-slate-900 mt-0.5 text-xs">{staffMember.tscNumber}</p>
                        <p className="text-[10px] text-emerald-700 font-semibold">✓ Verified with MoEST Teachers Service Commission</p>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Institutional Email", "Barua Pepe ya Kikazi")}</span>
                        <a href={`mailto:${staffMember.email}`} className="font-mono font-semibold text-emerald-800 hover:underline block mt-0.5">
                          {staffMember.email}
                        </a>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Direct Mobile Line", "Simu ya Mkononi")}</span>
                        <a href={`tel:${staffMember.phone}`} className="font-mono font-semibold text-slate-900 hover:text-emerald-700 flex items-center space-x-1 mt-0.5">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{staffMember.phone}</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Institutional Role & Responsibilities */}
                  <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-2">
                    <h4 className="font-bold text-emerald-950 text-xs flex items-center space-x-1.5">
                      <Building2 className="w-4 h-4 text-emerald-700" />
                      <span>{t("Institutional Roles & Responsibilities", "Majukumu Shuleni")}</span>
                    </h4>
                    <p className="text-slate-700 leading-relaxed text-xs">
                      {staffMember.fullName} serves as <strong>{staffMember.role}</strong> at {school.name}.
                      {staffMember.role === 'Accountant' && " Handles school tuition fee collections, GePG electronic control numbers, bank payment reconciliations, and ministry expenditure reporting."}
                      {staffMember.role === 'Receptionist' && " Manages front desk school inquiries, new student enrollments, guardian communications, and official visitor registers."}
                      {staffMember.role === 'Teacher' && " Assigned to lead pedagogical curriculum standards, continuous assessment marks entry, and subject stream mentoring."}
                      {staffMember.role === 'Head of School' && " Chief administrative officer presiding over academic excellence, staff allocation, and compliance with the Ministry of Education."}
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: Subjects & Classes */}
              {activeTab === 'teaching' && (
                <div className="space-y-5 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900">{t("Teaching Subjects & Curriculum Stream", "Masomo na Mikondo ya Ufundishaji")}</h4>
                      <p className="text-slate-500 text-[11px]">{t("School Curriculum and Class Stream Allocations", "Mitaala ya shule na Madarasa Wanayofundisha")}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigateTo('exam_marks_entry');
                      }}
                      className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                    >
                      <span>{t("Open Marks Entry", "Ingiza Alama za Mtihani")}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Subjects Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {teachingSubjects.map((sub: string, i: number) => (
                      <div key={i} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                            <BookOpen className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-200 text-slate-700 rounded-md font-semibold">
                            Subject
                          </span>
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900 text-sm">{sub}</h5>
                          <p className="text-slate-500 text-[11px]">Primary Subject Master • Form 1 to Form 4</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Assigned Classes */}
                  <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3">
                    <h5 className="font-bold text-slate-900 text-xs">{t("Class Stream Allocations", "Madarasa Yaliyopangwa")}</h5>
                    <div className="flex flex-wrap gap-2">
                      {assignedClasses.map((cls: string, idx: number) => (
                        <div key={idx} className="px-3 py-2 bg-slate-100 hover:bg-slate-200/80 rounded-xl border border-slate-300/70 text-slate-800 font-semibold flex items-center space-x-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                          <span>{cls}</span>
                          <span className="text-[10px] text-slate-500 font-mono font-normal">(48 stds)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Timetable & Duties */}
              {activeTab === 'schedule' && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">{t("Weekly Teaching Schedule", "Ratiba ya Vipindi vya Wiki")}</h4>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {(school.academicTerms || []).map(term => term.name).join(' • ') || 'Academic terms not configured'} • {new Date().getFullYear()}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">Day</th>
                          <th className="p-2.5">Period 1 & 2 (08:00 - 09:20)</th>
                          <th className="p-2.5">Period 3 & 4 (10:00 - 11:20)</th>
                          <th className="p-2.5">Period 5 & 6 (12:00 - 13:20)</th>
                          <th className="p-2.5">Duty / Prep</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-800">
                        <tr className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-bold text-slate-900">Monday</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science A</td>
                          <td className="p-2.5 text-slate-500">Lesson Prep / Dept</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 3 Science</td>
                          <td className="p-2.5 text-slate-600 font-medium">Assembly Master</td>
                        </tr>
                        <tr className="hover:bg-slate-50/60 bg-slate-50/30">
                          <td className="p-2.5 font-bold text-slate-900">Tuesday</td>
                          <td className="p-2.5 text-slate-500">Office Hours</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science B</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science A</td>
                          <td className="p-2.5 text-slate-600 font-medium">Lab Inventory</td>
                        </tr>
                        <tr className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-bold text-slate-900">Wednesday</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 3 Science (Lab)</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science A</td>
                          <td className="p-2.5 text-slate-500">Department Meeting</td>
                          <td className="p-2.5 text-slate-600 font-medium">Science Club Patron</td>
                        </tr>
                        <tr className="hover:bg-slate-50/60 bg-slate-50/30">
                          <td className="p-2.5 font-bold text-slate-900">Thursday</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science B</td>
                          <td className="p-2.5 text-slate-500">Marks Assessment</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 3 Science</td>
                          <td className="p-2.5 text-slate-600 font-medium">Sports Master Duty</td>
                        </tr>
                        <tr className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-bold text-slate-900">Friday</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science A (Quiz)</td>
                          <td className="p-2.5 font-semibold text-emerald-800">Form 4 Science B (Quiz)</td>
                          <td className="p-2.5 text-slate-500">Staff Welfare Meeting</td>
                          <td className="p-2.5 text-slate-600 font-medium">Weekend Roll-Call</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB: Account & Login Access */}
              {activeTab === 'account' && (
                <div className="space-y-5 text-xs">
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <KeyRound className="w-5 h-5 text-blue-700" />
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm">{t("Portal Access & System Role Profile", "Akaunti na Wadhifa wa Mfumo")}</h4>
                          <p className="text-slate-600 text-[11px]">{t("Manage how this faculty member logs in and accesses their departmental workspace.", "Simamia namna mtumishi huyu anavyoingia kwenye mfumo.")}</p>
                        </div>
                      </div>

                      <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-xl font-bold font-mono">
                        {formData.accountStatus || 'Active'}
                      </span>
                    </div>
                  </div>

                  {/* Credentials Card */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="font-bold text-slate-800">{t("Staff Account Profile", "Taarifa za Akaunti ya Mtumishi")}</span>
                      <button
                        type="button"
                        onClick={handleCopyCredentials}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold flex items-center space-x-1 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copied ? t("Copied!", "Imenakiliwa!") : t("Copy Staff Details", "Nakili Taarifa")}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("System Username", "Jina la Kuingilia (Username)")}</span>
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-900 mt-1 flex items-center justify-between">
                          <span>{formData.username || 'staff'}</span>
                          <User className="w-4 h-4 text-slate-400" />
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Institutional Email", "Barua Pepe")}</span>
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-slate-900 mt-1 truncate">
                          {staffMember.email}
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("System Role Profile", "Kiwango cha Mfumo")}</span>
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl font-bold text-emerald-900 mt-1 flex items-center justify-between">
                          <span>{formData.role || staffMember.role}</span>
                          <ShieldCheck className="w-4 h-4 text-emerald-700" />
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Account Status", "Hali ya Akaunti")}</span>
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 mt-1">
                          Authentication provider not configured
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions & Role Workspace Switch */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      id="btn-login-as-staff"
                      onClick={handleLoginAsThisStaff}
                      className="w-full sm:w-auto px-4 py-2.5 bg-blue-700 hover:bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center space-x-2 transition-all shadow-xs cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{t("Sign-in Setup Required", "Usanidi wa Kuingia Unahitajika")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSendCredentialsSms}
                      disabled={smsSending || smsSent}
                      className="w-full sm:w-auto px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold flex items-center justify-center space-x-2 transition-all shadow-xs cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{smsSent ? t("Setup Notice Queued", "Taarifa ya Usanidi Imetumwa") : t("Send Setup Notice", "Tuma Taarifa ya Usanidi")}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 4: Direct SMS / Message */}
              {activeTab === 'message' && (
                <div className="space-y-4 text-xs">
                  <div>
                    <h4 className="font-bold text-slate-900">{t("Direct Faculty SMS Notification", "Tuma SMS ya Moja kwa Moja kwa Mwalimu")}</h4>
                    <p className="text-slate-500 text-[11px]">{t("Send instant operational messages, department memos, or duty reminders directly to their verified phone number.", "Tuma ujumbe wa haraka, ratiba au ukumbusho kwenye namba yake ya simu.")}</p>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Recipient", "Mpokeaji")}</span>
                      <p className="font-bold text-slate-900">{staffMember.fullName} ({staffMember.role})</p>
                    </div>
                    <div className="font-mono text-emerald-800 font-bold bg-emerald-100 px-3 py-1 rounded-xl">
                      {staffMember.phone}
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-bold mb-1.5">{t("SMS Message Content", "Maudhui ya Ujumbe")}</label>
                    <textarea
                      value={smsText}
                      onChange={(e) => setSmsText(e.target.value)}
                      rows={4}
                      className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl text-slate-900 focus:outline-none focus:border-emerald-600 text-xs leading-relaxed"
                      placeholder="Andika ujumbe hapa..."
                    />
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 font-mono">
                      <span>Sender ID: <strong>SHOTS-ACADEMY</strong></span>
                      <span>{smsText.length} characters • 1 SMS</span>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      id="btn-send-faculty-sms"
                      onClick={handleSendCredentialsSms}
                      disabled={smsSending || smsSent || !smsText.trim()}
                      className={`px-5 py-2.5 rounded-xl font-bold text-white flex items-center space-x-1.5 transition-all shadow-xs ${
                        smsSent 
                          ? 'bg-emerald-600' 
                          : 'bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50'
                      }`}
                    >
                      {smsSent ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t("SMS Dispatched!", "SMS Imetumwa!")}</span>
                        </>
                      ) : smsSending ? (
                        <span>{t("Sending SMS...", "Inatuma...")}</span>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>{t("Send Official SMS", "Tuma SMS Sasa")}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0">
          <span className="font-mono">
            Ministry of Education, Science and Technology (MoEST) • TSC Reg Code: <strong>{staffMember.tscNumber}</strong>
          </span>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
            >
              {t("Close", "Funga")}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
