import React, { useState } from 'react';
import { 
  LogIn, 
  GraduationCap, 
  Lock, 
  User, 
  ArrowRight,
  Eye,
  EyeOff,
  Building2,
  ShieldCheck,
  DollarSign,
  BookOpen,
  PhoneCall,
  UserCheck
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const LoginScreen: React.FC = () => {
  const { loginWithEmail, signUpSchoolOwner, navigateTo, t, addNotification } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasswordReset, setIsPasswordReset] = useState(false);
  const [isCreatingSchoolAccount, setIsCreatingSchoolAccount] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsSubmitting(true);
    setTimeout(async () => {
      setIsSubmitting(false);

      if (isPasswordReset) {
        const looksLikeEmail = email.trim().includes('@');
        addNotification({
          title: looksLikeEmail
            ? t('Password reset unavailable', 'Kurejesha nenosiri hakupatikani')
            : t('Enter a valid email', 'Weka barua pepe sahihi'),
          message: looksLikeEmail
            ? t('Email delivery is not configured in this demo. Please contact your school administrator.', 'Huduma ya barua pepe haijawekwa. Wasiliana na msimamizi wa shule.')
            : t('Enter the email address provided by your school administrator.', 'Weka barua pepe uliyopewa na msimamizi wa shule.'),
          type: looksLikeEmail ? 'warning' : 'error'
        });
        return;
      }

      if (isCreatingSchoolAccount) {
        const result = await signUpSchoolOwner(fullName, email, password, schoolId, schoolName);
        if (result.needsEmailConfirmation) {
          addNotification({
            title: t('Confirm your email', 'Thibitisha barua pepe yako'),
            message: t('Check your email, confirm the account, then sign in.', 'Angalia barua pepe yako, thibitisha akaunti, kisha ingia.'),
            type: 'success'
          });
        } else if (result.success) {
          addNotification({
            title: t('School account created', 'Akaunti ya shule imeundwa'),
            message: t('You are now signed in as the school administrator.', 'Sasa umeingia kama msimamizi wa shule.'),
            type: 'success'
          });
        } else {
          addNotification({
            title: t('Account creation failed', 'Kuunda akaunti kumeshindikana'),
            message: result.error || t('Could not create the school account.', 'Haikuwezekana kuunda akaunti ya shule.'),
            type: 'error'
          });
        }
        return;
      }

      const result = await loginWithEmail(email, password);

      if (result.success) {
        const targetTitle = 
          result.role === 'parent' ? 'Parent & Guardian Portal' :
          result.role === 'student' ? 'Student / Child Portal' :
          result.targetScreen === 'dashboard' ? 'Executive Dashboard' :
          result.targetScreen === 'exam_marks_entry' ? 'Exam Marks & Academic Assessment' :
          result.targetScreen === 'finance_overview' ? 'Finance & GePG Invoicing' :
          result.targetScreen === 'student_directory' ? 'Student & Guardian Directory' :
          result.targetScreen === 'ministry_reporting' ? 'MoEST Statutory Reporting' :
          'Student Profile Dossier';

        addNotification({
          title: t('Login Successful', 'Umeingia Kikamilifu'),
          message: t(
            `Logged in successfully as ${email}. Welcome to ${targetTitle}.`,
            `Umeingia kikamilifu kama ${email}. Karibu kwenye ${targetTitle}.`
          ),
          type: 'success'
        });
      } else {
        addNotification({
          title: t('Login Failed', 'Kuingia Kumeshindikana'),
          message: t('The credentials entered are not recognised. Please contact your school administrator.', 'Taarifa ulizoingiza hazijatambuliwa. Wasiliana na msimamizi wa shule.'),
          type: 'error'
        });
      }
    }, 350);
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-slate-950 flex flex-col justify-center items-center py-10 px-4 sm:px-6 lg:px-8 text-white">
      <div className="max-w-xl w-full space-y-6">
        
        {/* Brand / Logo Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-700 via-emerald-600 to-teal-500 border border-emerald-400/30 flex items-center justify-center text-white mx-auto shadow-xl shadow-emerald-950/50">
            <GraduationCap className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            SCHOOL MANAGEMENT SYSTEM
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            {t("School Management System", "Mfumo wa Usimamizi wa Shule")}
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/40 space-y-5">
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setIsCreatingSchoolAccount(false)}
                className={`py-2 rounded-lg text-xs font-bold ${!isCreatingSchoolAccount ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                {t('Sign In', 'Ingia')}
              </button>
              <button
                type="button"
                onClick={() => setIsCreatingSchoolAccount(true)}
                className={`py-2 rounded-lg text-xs font-bold ${isCreatingSchoolAccount ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                {t('Create School Account', 'Unda Akaunti ya Shule')}
              </button>
            </div>

            {isCreatingSchoolAccount && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="input-admin-name" className="block text-xs font-semibold text-slate-200">{t('Administrator name', 'Jina la msimamizi')}</label>
                  <input
                    id="input-admin-name"
                    required
                    value={fullName}
                    onChange={event => setFullName(event.target.value)}
                    placeholder="Full name"
                    className="w-full px-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="input-school-id" className="block text-xs font-semibold text-slate-200">{t('School ID', 'Kitambulisho cha shule')}</label>
                    <input
                      id="input-school-id"
                      required
                      value={schoolId}
                      onChange={event => setSchoolId(event.target.value)}
                      placeholder="shots-academy"
                      className="w-full px-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="input-school-name" className="block text-xs font-semibold text-slate-200">{t('School name', 'Jina la shule')}</label>
                    <input
                      id="input-school-name"
                      required
                      value={schoolName}
                      onChange={event => setSchoolName(event.target.value)}
                      placeholder="The Shots Academy"
                      className="w-full px-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </>
            )}
            
            {/* Username / Email / Admission No Field */}
            <div className="space-y-1.5">
              <label htmlFor="input-login-email" className="block text-xs font-semibold text-slate-200">
                {t("Email address", "Barua pepe")}
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  id="input-login-email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-xs font-mono transition-all"
                />
              </div>
            </div>

            {/* Password Field */}
            {!isPasswordReset && <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label htmlFor="input-login-password" className="block text-xs font-semibold text-slate-200">
                  {t("Portal Password", "Nenosiri la Mfumo")}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsPasswordReset(true);
                    setPassword('');
                  }}
                  className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                >
                  {t("Forgot password?", "Umesahau nenosiri?")}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="input-login-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-xs font-mono transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>}

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input 
                  type="checkbox" 
                  id="chk-remember-me" 
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-800 border-slate-700 text-emerald-600 focus:ring-emerald-500 cursor-pointer" 
                />
                <span className="text-xs text-slate-300">
                  {t("Remember me on this device", "Nikumbuke kwenye kifaa hiki")}
                </span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              id="btn-login-submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold rounded-xl shadow-lg shadow-emerald-950/50 transition-all flex items-center justify-center space-x-2 text-xs disabled:opacity-70 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {isSubmitting 
                  ? (isPasswordReset ? t("Sending...", "Inatuma...") : t("Signing in...", "Inaingia...")) 
                  : (isPasswordReset
                    ? t("Send Reset Instructions", "Tuma Maelekezo ya Kurejesha")
                    : isCreatingSchoolAccount
                      ? t("Create School Account", "Unda Akaunti ya Shule")
                      : t("Sign In", "Ingia"))
                }
              </span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </button>
          </form>

          {isPasswordReset && (
            <button
              type="button"
              onClick={() => setIsPasswordReset(false)}
              className="w-full text-xs text-emerald-400 hover:text-emerald-300 font-medium"
            >
              {t("Back to sign in", "Rudi kwenye kuingia")}
            </button>
          )}

          {/* School Registration Action */}
          <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-slate-400 text-[11px]">
              {t("Need to enter school profile details?", "Unahitaji kuingiza taarifa za shule?")}
            </span>
            <button
              type="button"
              id="btn-register-school"
              onClick={() => navigateTo('school_registration')}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 hover:text-emerald-300 font-semibold border border-slate-700 transition-all flex items-center space-x-1.5 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>{t("Set Up School Profile", "Weka Taarifa za Shule")}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
