import React, { useState } from 'react';
import { 
  Bell, 
  Globe, 
  LogOut, 
  Menu, 
  Search, 
  ShieldCheck, 
  User, 
  Building2,
  CheckCircle2,
  AlertTriangle,
  Info
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface NavbarProps {
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar }) => {
  const { 
    currentUser, 
    logout, 
    language, 
    setLanguage, 
    t, 
    school, 
    notifications, 
    markNotificationRead,
    navigateTo,
    getDefaultScreenForRole,
    isScreenAllowed
  } = useApp();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const unreadCount = (notifications || []).filter(n => !n?.read).length;

  const handleBrandClick = () => {
    if (currentUser) {
      navigateTo(getDefaultScreenForRole(currentUser.role));
    } else {
      navigateTo('login');
    }
  };

  return (
    <header className="sticky top-0 z-40 shrink-0 bg-slate-900 border-b border-slate-800 text-white shadow-md select-none">
      <div className="flex items-center justify-between px-4 sm:px-6 py-2.5">
        {/* Left: Brand & Sidebar toggle */}
        <div className="flex items-center space-x-3">
          <button 
            id="btn-sidebar-toggle"
            onClick={() => onToggleSidebar?.()}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2.5 cursor-pointer" onClick={handleBrandClick}>
            {/* Coat of arms / SIMS emblem visual */}
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 via-teal-600 to-blue-600 flex items-center justify-center shadow-inner font-bold text-xs tracking-wider border border-emerald-400/30">
              <span>TZ</span>
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-sm tracking-wide text-emerald-400">SCHOOL MANAGEMENT SYSTEM</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-none truncate max-w-[140px] sm:max-w-[220px]">
                {school.name} ({school.nectaCentreNo})
              </p>
            </div>
          </div>
        </div>

        {/* Center: Search & Term badge (hidden on small mobile) */}
        <div className="hidden md:flex items-center space-x-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              id="input-global-search"
              type="text"
              placeholder={t("Search student, NECTA index, LIN, staff...", "Tafuta mwanafunzi, namba ya NECTA, mwalimu...")}
              className="w-64 lg:w-80 pl-9 pr-3 py-1.5 bg-slate-800/80 border border-slate-700 rounded-lg text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
            />
          </div>

          <div className="flex items-center space-x-1 px-2.5 py-1 bg-slate-800/90 rounded-md border border-slate-700 text-xs text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>2025/2026</span>
            <span className="text-slate-500">•</span>
            <span className="text-emerald-400 font-semibold">{t("Term 1", "Muhula wa 1")}</span>
          </div>
        </div>

        {/* Right: Actions (Language, Notifications, Profile) */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* Language Switcher */}
          <button 
            id="btn-lang-toggle"
            onClick={() => setLanguage(language === 'en' ? 'sw' : 'en')}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition-colors font-medium"
            title="Change Language / Badili Lugha"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-400" />
            <span>{language === 'en' ? 'English' : 'Kiswahili'}</span>
          </button>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button 
              id="btn-notifications"
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-bounce">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between px-4 py-3 bg-slate-800/90 border-b border-slate-700">
                  <div className="flex items-center space-x-2">
                    <Bell className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      {t("SIMS Notifications", "Taarifa za SIMS")}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">{unreadCount} {t("new", "mpya")}</span>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-800">
                  {(notifications || []).length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      {t("No notifications right now", "Hakuna taarifa mpya")}
                    </div>
                  ) : (
                    (notifications || []).map((notif) => (
                      <div 
                        key={notif.id}
                        onClick={() => {
                          markNotificationRead(notif.id);
                          if (notif.linkScreen) {
                            navigateTo(notif.linkScreen);
                            setShowNotifications(false);
                          }
                        }}
                        className={`p-3 text-xs hover:bg-slate-800/60 cursor-pointer transition-colors ${
                          !notif.read ? 'bg-emerald-950/20 border-l-2 border-emerald-500' : ''
                        }`}
                      >
                        <div className="flex items-start space-x-2">
                          {notif.type === 'alert' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                          {notif.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
                          {notif.type === 'info' && <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />}
                          <div className="flex-1">
                            <div className="flex justify-between items-baseline">
                              <h4 className="font-semibold text-slate-200">{notif.title}</h4>
                              <span className="text-[10px] text-slate-500">{notif.time}</span>
                            </div>
                            <p className="text-slate-400 text-[11px] mt-0.5 line-clamp-2">{notif.message}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="p-2 bg-slate-800/60 text-center border-t border-slate-700/80">
                  <button 
                    onClick={() => {
                      notifications.forEach(n => markNotificationRead(n.id));
                      setShowNotifications(false);
                    }}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium"
                  >
                    {t("Mark all as read", "Weka zote kuwa zimesomwa")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* User Profile / Menu */}
          {currentUser ? (
            <div className="relative">
              <button 
                id="btn-user-profile"
                onClick={() => setShowUserMenu(!showUserMenu)}
                className="flex items-center space-x-2 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
              >
                <img 
                  src={currentUser.avatar} 
                  alt={currentUser.name}
                  className="w-6 h-6 rounded-full object-cover ring-1 ring-emerald-500" 
                />
                <div className="hidden sm:block text-left text-xs leading-tight pr-1">
                  <p className="font-semibold text-slate-200 truncate max-w-[110px]">{currentUser.name.split(' ')[0]}</p>
                  <p className="text-[10px] text-emerald-400 capitalize">{currentUser.role}</p>
                </div>
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 z-50 text-xs">
                  <div className="p-2.5 border-b border-slate-800 bg-slate-800/50 rounded-lg mb-1">
                    <p className="font-bold text-white text-sm">{currentUser.name}</p>
                    <p className="text-emerald-400 text-xs">{currentUser.roleTitle}</p>
                    <p className="text-slate-400 text-[11px] font-mono mt-1">{currentUser.email}</p>
                  </div>

                  <div className="space-y-1 py-1">
                    {isScreenAllowed('dashboard', currentUser.role) && (
                      <button 
                        onClick={() => {
                          navigateTo('dashboard');
                          setShowUserMenu(false);
                        }}
                        className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white text-left"
                      >
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>{t("School Admin Dashboard", "Dashibodi ya Shule")}</span>
                      </button>
                    )}
                    {isScreenAllowed('exam_marks_entry', currentUser.role) && (
                      <button 
                        onClick={() => {
                          navigateTo('exam_marks_entry');
                          setShowUserMenu(false);
                        }}
                        className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white text-left"
                      >
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>{t("Exam Marks & Grades", "Ingiza Alama za Mitihani")}</span>
                      </button>
                    )}
                    {isScreenAllowed('finance_overview', currentUser.role) && (
                      <button 
                        onClick={() => {
                          navigateTo('finance_overview');
                          setShowUserMenu(false);
                        }}
                        className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white text-left"
                      >
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>{t("Finance & Payments", "Fedha na Malipo")}</span>
                      </button>
                    )}
                    {isScreenAllowed('school_registration', currentUser.role) && (
                      <button 
                        onClick={() => {
                          navigateTo('school_registration');
                          setShowUserMenu(false);
                        }}
                        className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-white text-left"
                      >
                        <ShieldCheck className="w-4 h-4 text-slate-400" />
                        <span>{t("Ministry MoEST Profile", "Wasifu wa Wizara (MoEST)")}</span>
                      </button>
                    )}
                  </div>

                  <div className="border-t border-slate-800 pt-1 mt-1">
                    <button 
                      id="btn-logout"
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                      }}
                      className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md hover:bg-red-500/10 text-red-400 hover:text-red-300 text-left font-medium"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t("Sign Out / Log In As Other", "Ondoka / Badili Mtumiaji")}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button 
              onClick={() => navigateTo('login')}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <User className="w-3.5 h-3.5" />
              <span>{t("Portal Login", "Ingia Kwenye Tovuti")}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
