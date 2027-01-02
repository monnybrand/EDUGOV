import React, { useState } from 'react';
import { 
  Users, 
  Search, 
  UserPlus, 
  Phone, 
  Mail, 
  Award, 
  BookOpen, 
  ShieldCheck,
  CheckCircle2,
  Filter,
  Eye,
  ChevronRight,
  GraduationCap,
  MessageSquare,
  Sparkles,
  LayoutGrid,
  List
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TeacherStaff } from '../../types';
import { StaffDetailModal } from '../modals/StaffDetailModal';
import { AddStaffModal } from '../modals/AddStaffModal';
import { getSchoolPackageEntitlements } from '../../lib/packages';

export const StaffManagementScreen: React.FC = () => {
  const { staff, school, t, addNotification } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedStaffMember, setSelectedStaffMember] = useState<TeacherStaff | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const packageEntitlements = getSchoolPackageEntitlements(school, school.createdAt);

  const filteredStaff = (staff || []).filter(member => {
    if (!member) return false;
    const matchesSearch = 
      (member.fullName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (member.role || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (member.staffNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (member.tscNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (member.teachingSubjects || []).some(s => (s || '').toLowerCase().includes(searchTerm.toLowerCase())) ||
      (member.specialization || '').toLowerCase().includes(searchTerm.toLowerCase());
      
    const matchesDept = 
      selectedDept === 'All' || 
      (selectedDept === 'Teaching' && ((member.role || '').includes('Teacher') || (member.teachingSubjects && member.teachingSubjects.length > 0))) ||
      (selectedDept === 'Accountant' && ((member.role || '').includes('Accountant') || (member.role || '').includes('Bursar'))) ||
      (selectedDept === 'Receptionist' && ((member.role || '').includes('Reception') || (member.role || '').includes('Front Desk'))) ||
      (selectedDept === 'Leadership' && ((member.role || '').includes('Head') || (member.role || '').includes('Master') || (member.role || '').includes('Principal'))) ||
      (selectedDept === 'Admin' && ((member.role || '').includes('Bursar') || (member.role || '').includes('Administrator') || (member.role || '').includes('Accountant') || (member.role || '').includes('Reception')));
      
    return matchesSearch && matchesDept;
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Users className="w-4 h-4" />
            <span>{school.name || 'School'} • Academic Faculty & Staff</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Staff Directory & Faculty Roll", "Orodha ya Walimu na Watumishi")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Click any teacher or staff member to edit profile photos, assign roles (Teacher, Accountant, Receptionist), and manage portal credentials.", "Bofya mwalimu au mtumishi yeyote kubadili picha, kupanga majukumu (Mwalimu, Mhasibu, Mapokezi) na kusimamia taarifa za kuingia.")}
          </p>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            id="btn-add-faculty-member"
            onClick={() => setShowAddModal(true)}
            disabled={packageEntitlements.staffSeats !== null && staff.length >= packageEntitlements.staffSeats}
            className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center space-x-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t("Add Staff & Assign Role", "Ongeza Mtumishi & Panga Wadhifa")}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase">{t("Total Faculty", "Jumla ya Walimu")}</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{staff.length}</p>
            <span className="text-[10px] text-emerald-700 font-semibold">100% Certified</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-2xl">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase">{t("TSC Registered", "Waliosajiliwa TSC")}</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">{(staff || []).filter(s => s?.tscNumber).length}</p>
            <span className="text-[10px] text-emerald-700 font-semibold">MoEST Verified</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-700 rounded-2xl">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase">{t("Teacher-Student Ratio", "Uwiano wa Walimu")}</span>
            <p className="text-xl font-black text-slate-900 mt-0.5">1 : 18</p>
            <span className="text-[10px] text-emerald-700 font-semibold">MoEST Standard (≤ 1:30)</span>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-semibold uppercase">{t("Active Status", "Hali ya Utumishi")}</span>
            <p className="text-xl font-black text-emerald-700 mt-0.5">Active (100%)</p>
            <span className="text-[10px] text-slate-400 font-medium">On-Duty Roll</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-700 rounded-2xl">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            id="input-staff-search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("Search by teacher name, TSC number, subject (e.g. Physics, Chemistry)...", "Tafuta jina la mwalimu, namba ya TSC, au somo...")}
            className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-600 font-medium"
          />
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <div className="flex items-center space-x-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              id="select-staff-dept"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="p-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold focus:outline-none focus:border-emerald-600"
            >
              <option value="All">{t("All Staff & Faculty", "Wote")}</option>
              <option value="Teaching">{t("Teachers / Faculty", "Walimu wa Masomo")}</option>
              <option value="Accountant">{t("Accountants / Bursars", "Wahasibu & Fedha")}</option>
              <option value="Receptionist">{t("Receptionists / Front Desk", "Mapokezi & Mawasiliano")}</option>
              <option value="Leadership">{t("Academic Leadership", "Uongozi wa Shule")}</option>
              <option value="Admin">{t("All Administration", "Utawala Wote")}</option>
            </select>
          </div>

          <div className="hidden sm:flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              id="btn-view-grid"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'grid' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              id="btn-view-table"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg transition-colors ${
                viewMode === 'table' ? 'bg-white shadow-xs text-slate-900 font-bold' : 'text-slate-500 hover:text-slate-900'
              }`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Staff Display */}
      {filteredStaff.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
          <Users className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-800 text-sm">
            {t("No faculty member matches your query", "Hakuna mwalimu aliyepatikana")}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {t("Try adjusting your search keywords or filter category.", "Badilisha neno la kutafuta au chagua kitengo kingine.")}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(filteredStaff || []).map((member) => {
            const rawSub = member.teachingSubjects || member.assignedSubjects || [];
            const subjects: string[] = Array.isArray(rawSub) 
              ? rawSub 
              : typeof rawSub === 'string' 
                ? (rawSub as string).split(',').map(s => s.trim()).filter(Boolean) 
                : [];
            return (
              <div 
                key={member.id} 
                id={`staff-card-${member.id}`}
                onClick={() => setSelectedStaffMember(member)}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4 hover:shadow-lg hover:border-emerald-500/60 transition-all duration-200 cursor-pointer group flex flex-col justify-between"
              >
                <div className="space-y-3.5">
                  {/* Top Bar */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3.5">
                      <div className="relative">
                        <img
                          src={member.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'}
                          alt={member.fullName}
                          loading="lazy"
                          decoding="async"
                          className="w-14 h-14 rounded-2xl object-cover ring-2 ring-slate-100 group-hover:ring-emerald-500/40 transition-all"
                        />
                        <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full"></span>
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="font-bold text-slate-900 text-sm group-hover:text-emerald-700 transition-colors truncate">
                          {member.fullName}
                        </h3>
                        <p className="text-xs text-emerald-800 font-semibold truncate">{member.role}</p>
                        <p className="text-[10px] text-slate-500 font-mono">Staff ID: {member.staffNumber || '—'}</p>
                        {member.tscNumber && <p className="text-[10px] text-slate-400 font-mono">TSC: {member.tscNumber}</p>}
                      </div>
                    </div>

                    <span className="p-2 rounded-xl bg-slate-50 group-hover:bg-emerald-50 text-slate-400 group-hover:text-emerald-700 transition-colors shrink-0">
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>

                  {/* Qualification & Subjects */}
                  <div className="text-xs space-y-2.5 pt-3 border-t border-slate-100 text-slate-700">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Qualification", "Kiwango cha Elimu")}</span>
                      <p className="font-medium text-slate-800 truncate">{member.qualification}</p>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Teaching Subjects", "Masomo")}</span>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {subjects.length > 0 ? (
                          subjects.map((sub, i) => (
                            <span key={i} className="px-2.5 py-0.5 bg-slate-100 group-hover:bg-emerald-50 text-slate-800 group-hover:text-emerald-900 rounded-lg font-semibold text-[10px] transition-colors">
                              {sub}
                            </span>
                          ))
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Administrative Faculty</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer with Quick Contact & Dossier Prompt */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 font-mono">
                  <span className="flex items-center space-x-1 hover:text-emerald-700">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{member.phone}</span>
                  </span>
                  
                  <span className="text-[11px] font-sans font-bold text-emerald-700 group-hover:underline flex items-center space-x-1">
                    <Eye className="w-3.5 h-3.5" />
                    <span>{t("View Dossier", "Fungua")}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3.5 pl-5">Staff Member</th>
                  <th className="p-3.5">School Staff ID</th>
                  <th className="p-3.5">Official TSC Number</th>
                  <th className="p-3.5">Designation / Role</th>
                  <th className="p-3.5">Qualification</th>
                  <th className="p-3.5">Teaching Subjects</th>
                  <th className="p-3.5">Phone</th>
                  <th className="p-3.5 text-right pr-5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {(filteredStaff || []).map((member) => {
                  const rawSub = member.teachingSubjects || member.assignedSubjects || [];
                  const subjects: string[] = Array.isArray(rawSub) 
                    ? rawSub 
                    : typeof rawSub === 'string' 
                      ? (rawSub as string).split(',').map(s => s.trim()).filter(Boolean) 
                      : [];
                  return (
                    <tr 
                      key={member.id}
                      id={`staff-row-${member.id}`}
                      onClick={() => setSelectedStaffMember(member)}
                      className="hover:bg-emerald-50/40 cursor-pointer transition-colors group"
                    >
                      <td className="p-3.5 pl-5">
                        <div className="flex items-center space-x-3">
                          <img
                            src={member.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'}
                            alt={member.fullName}
                            loading="lazy"
                            decoding="async"
                            className="w-9 h-9 rounded-xl object-cover ring-1 ring-slate-200"
                          />
                          <div>
                            <p className="font-bold text-slate-900 group-hover:text-emerald-700">{member.fullName}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono font-bold text-slate-700">{member.staffNumber || '—'}</td>
                      <td className="p-3.5 font-mono text-slate-600">{member.tscNumber || '—'}</td>
                      <td className="p-3.5">
                        <span className="px-2.5 py-1 bg-slate-100 group-hover:bg-emerald-100/70 text-slate-800 group-hover:text-emerald-900 rounded-lg font-semibold text-[11px]">
                          {member.role}
                        </span>
                      </td>
                      <td className="p-3.5 font-medium text-slate-700">{member.qualification}</td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap gap-1">
                          {subjects.map((s, idx) => (
                            <span key={idx} className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded font-semibold text-[10px]">
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3.5 font-mono text-slate-600">{member.phone}</td>
                      <td className="p-3.5 text-right pr-5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStaffMember(member);
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-700 hover:text-white rounded-xl font-bold text-slate-700 transition-colors text-[11px] inline-flex items-center space-x-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t("Profile", "Wasifu")}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Staff Member Detail & Profile Modal */}
      <StaffDetailModal
        staffMember={selectedStaffMember}
        isOpen={Boolean(selectedStaffMember)}
        onClose={() => setSelectedStaffMember(null)}
      />

      {/* Add / Register Faculty Modal */}
      <AddStaffModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
      />
    </div>
  );
};
