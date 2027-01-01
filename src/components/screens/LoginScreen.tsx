import React, { useEffect, useState } from 'react';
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
  UserCheck,
  LifeBuoy
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { getRememberSessionPreference, setRememberSessionPreference, supabase } from '../../lib/supabase';
import { isValidEmailAddress, validateSchoolAccountRegistration, validateSignInCredentials } from '../../lib/authValidation';
import { filterPersonNameInput } from '../../lib/formValidation';
import { reportPublicSecurityActivity } from '../../lib/securityActivity';

export const LoginScreen: React.FC = () => {
  const { loginWithEmail, signUpSchoolOwner, navigateTo, t, addNotification, authRestoreError, mustChangePortalPassword, passwordRecoveryMode, setPasswordRecoveryMode, recordSecurityActivity } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(getRememberSessionPreference);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasswordReset, setIsPasswordReset] = useState(false);
  const [isCreatingSchoolAccount, setIsCreatingSchoolAccount] = useState(false);
  const [authError, setAuthError] = useState('');
  const [canResendSignupConfirmation, setCanResendSignupConfirmation] = useState(false);
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(mustChangePortalPassword);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    setMustChangePassword(mustChangePortalPassword);
  }, [mustChangePortalPassword]);

  useEffect(() => {
    if (!passwordRecoveryMode || !supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        addNotification({ title: 'Recovery session unavailable', message: error.message, type: 'error' });
        return;
      }
      if (data.session?.user.email) setEmail(data.session.user.email);
      else addNotification({
        title: 'Recovery link is invalid or expired',
        message: 'Request another password recovery email and open the newest link.',
        type: 'error'
      });
    });
    return () => {
      active = false;
    };
  }, [passwordRecoveryMode]);

  const cancelPasswordRecovery = async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        addNotification({ title: 'Could not leave password recovery', message: error.message, type: 'error' });
        return;
      }
    }
    setPasswordRecoveryMode(false);
    window.history.replaceState(window.history.state, '', window.location.pathname);
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (passwordRecoveryMode) {
      if (newPassword.length < 8 || newPassword.length > 128) {
        addNotification({ title: t('Password too short', 'Nenosiri ni fupi'), message: t('Use 8 to 128 characters.', 'Tumia herufi 8 hadi 128.'), type: 'warning' });
        return;
      }
      if (newPassword !== confirmNewPassword) {
        addNotification({ title: t('Passwords do not match', 'Nenosiri hazifanani'), message: t('Re-enter the new password.', 'Weka tena nenosiri jipya.'), type: 'warning' });
        return;
      }
      if (!supabase) {
        addNotification({ title: 'Password recovery unavailable', message: 'Authentication is not configured.', type: 'error' });
        return;
      }

      setIsSubmitting(true);
      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
        await recordSecurityActivity('password_changed');
        const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
        setPasswordRecoveryMode(false);
        window.history.replaceState(window.history.state, '', window.location.pathname);
        setPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        addNotification({
          title: t('Password updated', 'Nenosiri limesasishwa'),
          message: signOutError
            ? t('Your password was updated. Sign in again to continue.', 'Nenosiri limesasishwa. Ingia tena ili kuendelea.')
            : t('Your password was updated. Sign in with your new password.', 'Nenosiri limesasishwa. Ingia kwa kutumia nenosiri jipya.'),
          type: signOutError ? 'warning' : 'success'
        });
      } catch (error) {
        addNotification({
          title: t('Password change failed', 'Kubadilisha nenosiri kumeshindikana'),
          message: error instanceof Error ? error.message : t('Could not update the password.', 'Haikuwezekana kubadilisha nenosiri.'),
          type: 'error'
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (newPassword.length < 8) {
      addNotification({ title: t('Password too short', 'Nenosiri ni fupi'), message: t('Use at least 8 characters.', 'Tumia herufi angalau 8.'), type: 'warning' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      addNotification({ title: t('Passwords do not match', 'Nenosiri hazifanani'), message: t('Re-enter the new password.', 'Weka tena nenosiri jipya.'), type: 'warning' });
      return;
    }
    setIsSubmitting(true);
    let passwordUpdated = false;
    try {
      const response = await apiFetch('/api/auth/portal/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword })
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string; auditWarning?: string } | null;
      if (!response.ok || !result?.success) {
        addNotification({ title: t('Password change failed', 'Kubadilisha nenosiri kumeshindikana'), message: result?.error || t('Could not update the password.', 'Haikuwezekana kubadilisha nenosiri.'), type: 'error' });
        return;
      }
      if (result.auditWarning) {
        addNotification({ title: t('Security activity could not be saved', 'Tukio la usalama halikuhifadhiwa'), message: result.auditWarning, type: 'warning' });
      }
      passwordUpdated = true;
      const signInResult = await loginWithEmail(email, newPassword);
      if (!signInResult.success || signInResult.mustChangePassword) {
        setMustChangePassword(false);
        setPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        addNotification({
          title: t('Password updated', 'Nenosiri limesasishwa'),
          message: signInResult.error || t('Sign in again with your new password to continue.', 'Ingia tena kwa kutumia nenosiri jipya ili kuendelea.'),
          type: 'warning'
        });
        return;
      }
      setMustChangePassword(false);
      setPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      addNotification({ title: t('Password updated', 'Nenosiri limesasishwa'), message: t('You may continue using the student/guardian portal.', 'Unaweza kuendelea kutumia mfumo wa mwanafunzi/mzazi.'), type: 'success' });
    } catch (error) {
      addNotification({
        title: passwordUpdated
          ? t('Password updated', 'Nenosiri limesasishwa')
          : t('Password change failed', 'Kubadilisha nenosiri kumeshindikana'),
        message: passwordUpdated
          ? t('The password was changed. Sign in again with your new password to continue.', 'Nenosiri limebadilishwa. Ingia tena kwa kutumia nenosiri jipya ili kuendelea.')
          : error instanceof Error ? error.message : t('Could not update the password.', 'Haikuwezekana kubadilisha nenosiri.'),
        type: passwordUpdated ? 'warning' : 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resendSignupConfirmation = async () => {
    if (!isValidEmailAddress(email)) {
      setAuthError('Enter the email address used to create the school account.');
      return;
    }
    if (!supabase) {
      setAuthError('Email confirmation is unavailable because authentication is not configured.');
      return;
    }

    setIsResendingConfirmation(true);
    setAuthError('');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: `${window.location.origin}/?registration_confirmation=1` }
      });
      if (error) throw error;
      addNotification({
        title: t('Confirmation email sent', 'Barua ya uthibitisho imetumwa'),
        message: t(`Check ${email.trim()} for a new confirmation link.`, `Angalia ${email.trim()} kwa kiungo kipya cha uthibitisho.`),
        type: 'success'
      });
      void reportPublicSecurityActivity('confirmation_resent').catch(reportError => {
        addNotification({
          title: t('Security event could not be recorded', 'Tukio la usalama halikuhifadhiwa'),
          message: reportError instanceof Error ? reportError.message : t('The confirmation resend event could not be saved.', 'Tukio la kutuma uthibitisho tena halikuhifadhiwa.'),
          type: 'warning'
        });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Could not resend the confirmation email.', 'Haikuwezekana kutuma tena barua ya uthibitisho.');
      setAuthError(message);
      addNotification({
        title: t('Confirmation email could not be sent', 'Barua ya uthibitisho haikutumwa'),
        message,
        type: 'error'
      });
    } finally {
      setIsResendingConfirmation(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordRecoveryMode) {
      await handleChangePassword(e);
      return;
    }
    if (mustChangePassword) return;

    const validationError = isPasswordReset
      ? (isValidEmailAddress(email) ? undefined : 'Enter a valid email address.')
      : isCreatingSchoolAccount
        ? validateSchoolAccountRegistration(fullName, email, password, schoolName)
        : validateSignInCredentials(email, password);
    if (validationError) {
      setAuthError(validationError);
      return;
    }

    setAuthError('');
    setIsSubmitting(true);
    try {
      if (isPasswordReset) {
        if (!supabase) {
          addNotification({ title: 'Password recovery unavailable', message: 'Authentication is not configured.', type: 'error' });
          return;
        }
        try {
          const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: `${window.location.origin}/?password_recovery=1`
          });
          if (error) throw error;
          addNotification({
            title: t('Check your email', 'Angalia barua pepe yako'),
            message: t('If an account matches that email, password recovery instructions have been sent.', 'Ikiwa akaunti inatumia barua pepe hiyo, maelekezo ya kurejesha nenosiri yametumwa.'),
            type: 'success'
          });
        } catch (error) {
          addNotification({
            title: t('Recovery email could not be sent', 'Barua pepe ya kurejesha nenosiri haikutumwa'),
            message: error instanceof Error ? error.message : t('Try again later or contact your system owner.', 'Jaribu tena baadaye au wasiliana na mmiliki wa mfumo.'),
            type: 'error'
          });
        }
        return;
      }

      if (isCreatingSchoolAccount) {
        setRememberSessionPreference(rememberMe);
        const result = await signUpSchoolOwner(fullName, email, password, schoolName);
        if (result.needsEmailConfirmation) {
          setIsCreatingSchoolAccount(false);
          setPassword('');
          setCanResendSignupConfirmation(true);
          addNotification({
            title: t('Confirmation email sent', 'Barua ya uthibitisho imetumwa'),
            message: t(
              `A confirmation link was sent to ${email.trim()}. Open the link to finish account setup, then return here and sign in.`,
              `Kiungo cha uthibitisho kimetumwa kwa ${email.trim()}. Fungua kiungo ili kumaliza usajili, kisha rudi hapa na uingie.`
            ),
            type: 'success'
          });
        } else if (result.success) {
          setIsCreatingSchoolAccount(false);
          setPassword('');
          addNotification({
            title: t('School account created', 'Akaunti ya shule imeundwa'),
            message: t('Your account is ready. Sign in with your email and password to continue.', 'Akaunti yako iko tayari. Ingia kwa barua pepe na nenosiri lako ili kuendelea.'),
            type: 'success'
          });
        } else {
          setAuthError(result.error || t('Could not create the school account.', 'Haikuwezekana kuunda akaunti ya shule.'));
          addNotification({
            title: t('Account creation failed', 'Kuunda akaunti kumeshindikana'),
            message: result.error || t('Could not create the school account.', 'Haikuwezekana kuunda akaunti ya shule.'),
            type: 'error'
          });
        }
        return;
      }

      let result;
      try {
        setRememberSessionPreference(rememberMe);
        result = await loginWithEmail(email, password);
      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : t('Could not connect to the sign-in service. Check your connection and try again.', 'Imeshindikana kuunganisha huduma ya kuingia. Angalia mtandao kisha ujaribu tena.');
        setAuthError(message);
        addNotification({
          title: t('Sign-in service unavailable', 'Huduma ya kuingia haipatikani'),
          message,
          type: 'error'
        });
        return;
      }

      if (result.success) {
        if (result.mustChangePassword) {
          setMustChangePassword(true);
          addNotification({
            title: t('Change temporary password', 'Badilisha nenosiri la muda'),
            message: t('For security, choose a new password before continuing.', 'Kwa usalama, chagua nenosiri jipya kabla ya kuendelea.'),
            type: 'warning'
          });
          return;
        }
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
        if (email.trim().includes('@') && result.error?.toLowerCase().includes('incorrect')) {
          void reportPublicSecurityActivity('failed_sign_in').catch(reportError => {
            addNotification({
              title: t('Security event could not be recorded', 'Tukio la usalama halikuhifadhiwa'),
              message: reportError instanceof Error ? reportError.message : t('The failed sign-in event could not be saved.', 'Tukio la jaribio la kuingia lililoshindikana halikuhifadhiwa.'),
              type: 'warning'
            });
          });
        }
        if (result.error?.toLowerCase().includes('confirm your email')) {
          setCanResendSignupConfirmation(true);
        }
        const message = result.error
          ? t(result.error, result.error === 'The email or password is incorrect.'
            ? 'Barua pepe au nenosiri si sahihi.'
            : result.error)
          : t('The credentials entered are not recognised. Please contact your school administrator.', 'Taarifa ulizoingiza hazijatambuliwa. Wasiliana na msimamizi wa shule.');
        setAuthError(message);
        addNotification({
          title: t('Login Failed', 'Kuingia Kumeshindikana'),
          message,
          type: 'error'
        });
      }
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : t('The request could not be completed. Check your connection and try again.', 'Ombi halijakamilika. Angalia mtandao kisha ujaribu tena.');
      setAuthError(message);
      addNotification({
        title: t('Request failed', 'Ombi limeshindikana'),
        message,
        type: 'error'
      });
    } finally {
      setIsSubmitting(false);
    }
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
            TSMS
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            {t("Tanzania Schools Management System", "Mfumo wa Usimamizi wa Shule wa Tanzania")}
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/40 space-y-5">
          
          <form onSubmit={handleSubmit} className="space-y-4">
            {passwordRecoveryMode ? (
              <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <h2 className="text-sm font-bold text-emerald-200">{t('Set a new password', 'Weka nenosiri jipya')}</h2>
                <p className="text-xs text-slate-300">
                  {email
                    ? t(`Choose a new password for ${email}.`, `Chagua nenosiri jipya kwa ${email}.`)
                    : t('Choose a new password for your school account.', 'Chagua nenosiri jipya la akaunti yako ya shule.')}
                </p>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  placeholder={t('New password (8+ characters)', 'Nenosiri jipya (herufi 8+)')}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={event => setConfirmNewPassword(event.target.value)}
                  placeholder={t('Confirm new password', 'Thibitisha nenosiri jipya')}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-white"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white disabled:opacity-60"
                >
                  {isSubmitting ? t('Updating password...', 'Inasasisha nenosiri...') : t('Save new password', 'Hifadhi nenosiri jipya')}
                </button>
                <button
                  type="button"
                  onClick={() => void cancelPasswordRecovery()}
                  className="w-full text-xs font-semibold text-slate-300 hover:text-white"
                >
                  {t('Cancel and return to sign in', 'Ghairi na urudi kwenye kuingia')}
                </button>
              </div>
            ) : (
              <>
            {authRestoreError && !mustChangePassword && (
              <p role="alert" className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                {t(authRestoreError, 'Kipindi chako kilichohifadhiwa hakikuweza kuthibitishwa. Angalia mtandao kisha ingia tena.')}
              </p>
            )}
            {authError && !mustChangePassword && (
              <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-100">
                {authError}
              </p>
            )}
            {!isCreatingSchoolAccount && !isPasswordReset && (
              canResendSignupConfirmation
                || /email confirmation could not be verified/i.test(authRestoreError)
                || /confirm your email address/i.test(authError)
            ) && (
              <button
                type="button"
                onClick={() => void resendSignupConfirmation()}
                disabled={isResendingConfirmation || isSubmitting}
                className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-60"
              >
                {isResendingConfirmation
                  ? t('Sending confirmation email...', 'Inatuma barua ya uthibitisho...')
                  : t('Resend confirmation email', 'Tuma tena barua ya uthibitisho')}
              </button>
            )}
            {mustChangePassword && (
              <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <h2 className="text-sm font-bold text-amber-200">
                  {t('Set a new portal password', 'Weka nenosiri jipya')}
                </h2>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  placeholder={t('New password (8+ characters)', 'Nenosiri jipya (herufi 8+)')}
                  className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={event => setConfirmNewPassword(event.target.value)}
                  placeholder={t('Confirm new password', 'Thibitisha nenosiri jipya')}
                  className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white"
                />
                <button
                  type="button"
                  onClick={handleChangePassword}
                  disabled={isSubmitting}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  {t('Change Password', 'Badilisha Nenosiri')}
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => {
                  setIsCreatingSchoolAccount(false);
                  setAuthError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold ${!isCreatingSchoolAccount ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}
              >
                {t('Sign In', 'Ingia')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCreatingSchoolAccount(true);
                  setAuthError('');
                }}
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
                    minLength={2}
                    maxLength={100}
                    value={fullName}
                    onChange={event => {
                      setFullName(filterPersonNameInput(event.target.value));
                      setAuthError('');
                    }}
                    placeholder="Full name"
                    className="w-full px-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="input-school-name" className="block text-xs font-semibold text-slate-200">{t('School name', 'Jina la shule')}</label>
                  <input
                    id="input-school-name"
                    required
                    minLength={2}
                    maxLength={150}
                    value={schoolName}
                    onChange={event => {
                      setSchoolName(event.target.value);
                      setAuthError('');
                    }}
                    placeholder="Your registered school name"
                    className="w-full px-4 py-2.5 bg-slate-800/90 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </>
            )}
            
            {/* Username / Email / Admission No Field */}
            <div className="space-y-1.5">
              <label htmlFor="input-login-email" className="block text-xs font-semibold text-slate-200">
                {t("Email address or student/guardian portal username", "Barua pepe au jina la portal")}
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={isCreatingSchoolAccount || isPasswordReset ? 'email' : 'text'}
                  id="input-login-email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setAuthError('');
                  }}
                  placeholder="Email or student first-name username"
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
                  maxLength={128}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setAuthError('');
                  }}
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
                  ? (isPasswordReset
                    ? t("Sending...", "Inatuma...")
                    : isCreatingSchoolAccount
                      ? t("Creating account...", "Inaunda akaunti...")
                      : t("Signing in...", "Inaingia..."))
                  : (isPasswordReset
                    ? t("Send Reset Instructions", "Tuma Maelekezo ya Kurejesha")
                    : isCreatingSchoolAccount
                      ? t("Create School Account", "Unda Akaunti ya Shule")
                      : t("Sign In", "Ingia"))
                }
              </span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </button>
              </>
            )}
          </form>

          {!passwordRecoveryMode && isPasswordReset && (
            <button
              type="button"
              onClick={() => setIsPasswordReset(false)}
              className="w-full text-xs text-emerald-400 hover:text-emerald-300 font-medium"
            >
              {t("Back to sign in", "Rudi kwenye kuingia")}
            </button>
          )}

          {/* School Registration Action */}
          {!passwordRecoveryMode && <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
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
          </div>}
          {!passwordRecoveryMode && <div className="text-center">
            <button
              type="button"
              onClick={() => navigateTo('customer_support')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              {t('Need help? Contact customer support', 'Unahitaji msaada? Wasiliana na huduma kwa wateja')}
            </button>
          </div>}
        </div>

      </div>
    </div>
  );
};
