import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ASSETS } from '../../lib/constants';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { BrandMark } from '../shared/BrandMark';
import { MediaFallback } from '../shared/MediaFallback';

interface UnifiedLoginPageProps {
  onBack: () => void;
  onAuthenticated: () => void;
  onOpenRegister: () => void;
  companyName?: string;
  logoUrl?: string;
}

export const UnifiedLoginPage: React.FC<UnifiedLoginPageProps> = ({
  onBack,
  onAuthenticated,
  onOpenRegister,
  companyName = 'KIRENGA CARGO CARRIERS',
  logoUrl,
}) => {
  const {
    firebaseUser,
    account,
    error,
    clearError,
    loginWithGoogle,
    loginWithEmail,
    requestPasswordReset,
    resendVerificationEmail,
    refreshAccount,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setNotice(null);
    setBusy(true);
    try {
      const resolved = await loginWithEmail(email, password);
      if (resolved && resolved.status === 'active') {
        onAuthenticated();
      }
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleLogin() {
    clearError();
    setLocalError(null);
    setNotice(null);
    setBusy(true);
    try {
      const resolved = await loginWithGoogle();
      if (resolved && resolved.status === 'active') {
        onAuthenticated();
      }
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    clearError();
    setLocalError(null);
    setNotice(null);
    if (!email.includes('@')) {
      setLocalError('Enter the email address associated with your account.');
      return;
    }
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setNotice('Password recovery link sent if an account exists for that email address.');
    } catch (err) {
      setLocalError(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const displayError = localError || error;

  // Handle signed-in user whose email is not yet verified
  if (firebaseUser && !firebaseUser.emailVerified && account?.role !== 'staff') {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-gradient-to-b from-[#131318] to-[#0B1424] border border-[#D4AF37]/30 rounded-[26px] p-8 space-y-5 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.75)]">
          <BrandMark logoUrl={logoUrl} companyName={companyName} size="sm" darkSurface />
          <h1 className="font-brand text-xl font-bold text-[#F4D58A]">Verify your email address</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your account (<span className="font-mono text-white">{firebaseUser.email}</span>) requires email verification before accessing your workspace.
          </p>
          {notice && <p className="text-sm text-emerald-400">{notice}</p>}
          {displayError && <p className="text-sm text-red-400">{displayError}</p>}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                setLocalError(null);
                try {
                  await resendVerificationEmail();
                  setNotice('Verification email sent. Check your inbox and spam folder.');
                } catch (err) {
                  setLocalError(getFriendlyErrorMessage(err));
                }
              }}
              className="w-full py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] hover:brightness-105 text-[#080808] rounded-[16px] text-sm font-bold transition-all"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={async () => {
                await refreshAccount();
                onAuthenticated();
              }}
              className="w-full py-2.5 border border-white/20 hover:bg-white/5 rounded-[16px] text-sm font-semibold transition-colors"
            >
              I have verified my email
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="w-full py-2 text-xs text-slate-400 hover:text-white transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Handle suspended accounts
  if (account && account.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#111116] border border-[#650F12]/70 rounded-[26px] p-8 space-y-5 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.75)]">
          <h1 className="font-brand text-xl font-bold text-red-300">Account suspended</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Access for <span className="font-mono text-white">{account.email}</span> has been suspended by an administrator. Contact Kirenga Cargo Carriers operations for assistance.
          </p>
          <button
            type="button"
            onClick={() => {
              void logout();
              onBack();
            }}
            className="w-full py-2.5 border border-white/20 hover:bg-white/5 rounded-[16px] text-sm font-semibold transition-colors"
          >
            Return to homepage
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F5F2] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left dark corporate brand & fleet visual panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#080808] text-white overflow-hidden flex-col justify-between p-12 border-r border-[#D4AF37]/25">
        <MediaFallback
          src={ASSETS.primeMover}
          alt="Kirenga Cargo Carriers freight prime mover"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#380808]/65 to-[#080808]/85" />

        <div className="relative z-10">
          <BrandMark logoUrl={logoUrl} companyName={companyName} subtitle="East & Central Africa Logistics" size="lg" darkSurface />
        </div>

        <div className="relative z-10 max-w-md">
          <p className="text-xs font-semibold text-[#D4AF37] uppercase tracking-[0.12em] mb-3">
            Unified Access Portal
          </p>
          <h2 className="font-brand text-3xl font-bold tracking-wide leading-tight text-[#F4D58A] text-balance mb-4">
            One secure portal for every shipment and operation.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in with your verified email address. Your protected account record automatically opens the Customer Portal, Staff Workspace, or Super Administrator Control Centre.
          </p>
        </div>

        <div className="relative z-10 text-xs text-[#A5A5A5]">
          Kenya · Uganda · Tanzania · Rwanda · Democratic Republic of Congo
        </div>
      </div>

      {/* Right clean unified sign-in form */}
      <div className="lg:col-span-6 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#080808] mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to website</span>
          </button>

          <div className="bg-white border border-slate-200/90 rounded-[26px] shadow-[0_18px_48px_-22px_rgba(8,8,8,0.16)] p-7 sm:p-9">
            <div className="lg:hidden mb-5">
              <BrandMark logoUrl={logoUrl} companyName={companyName} size="sm" />
            </div>

            <h1 className="font-brand text-2xl font-bold text-[#080808] tracking-wide">
              {mode === 'login' ? 'Sign in to your account' : 'Reset your password'}
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 mb-7">
              {mode === 'login'
                ? 'Access your Kirenga Cargo Carriers portal.'
                : 'Enter your registered email address to receive a password recovery link.'}
            </p>

            {displayError && (
              <div role="alert" className="mb-5 p-3.5 text-sm text-[#650F12] bg-[#FDF4F4] border border-[#650F12]/25 rounded-[15px]">
                {displayError}
              </div>
            )}
            {notice && (
              <div role="status" className="mb-5 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-[15px]">
                {notice}
              </div>
            )}

            {mode === 'login' ? (
              <div className="space-y-5">
                <form onSubmit={handleEmailLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-[15px] text-sm text-[#080808] focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">Password</label>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          clearError();
                          setLocalError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-semibold text-[#650F12] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-300 rounded-[15px] text-sm text-[#080808] focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#080808]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 bg-[#080808] hover:bg-[#380808] border border-[#D4AF37]/45 disabled:opacity-60 text-[#F4D58A] text-sm font-bold rounded-[16px] transition-colors"
                  >
                    {busy ? 'Verifying credentials…' : 'Sign In'}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="px-3 text-xs text-slate-500">or continue with</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-sm font-semibold text-[#080808] rounded-[16px] flex items-center justify-center gap-2.5 transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>Sign in with Google</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="w-full py-2.5 px-4 bg-[#FDF4F4] hover:bg-[#380808] text-[#650F12] hover:text-[#F4D58A] border border-[#650F12]/25 text-sm font-semibold rounded-[16px] transition-colors"
                >
                  Create Account
                </button>
              </div>
            ) : (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Registered email address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-[15px] text-sm text-[#080808] focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 bg-[#080808] hover:bg-[#380808] border border-[#D4AF37]/40 disabled:opacity-60 text-[#F4D58A] text-sm font-bold rounded-[16px] transition-colors"
                >
                  {busy ? 'Sending link…' : 'Send recovery email'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#080808]"
                >
                  Return to sign in
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
