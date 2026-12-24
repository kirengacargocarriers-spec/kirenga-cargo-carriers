import React, { useState } from 'react';
import { ArrowLeft, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ASSETS } from '../../lib/constants';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { BrandMark } from '../shared/BrandMark';
import { MediaFallback } from '../shared/MediaFallback';

interface UnifiedLoginPageProps {
  onBack: () => void;
  onAuthenticated: () => void;
  companyName?: string;
  logoUrl?: string;
}

export const UnifiedLoginPage: React.FC<UnifiedLoginPageProps> = ({
  onBack,
  onAuthenticated,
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
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#07111F] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#0C192C] border border-white/10 rounded-lg p-8 space-y-5">
          <h1 className="text-xl font-bold tracking-tight">Verify your email address</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your account (<span className="font-mono text-white">{firebaseUser.email}</span>) requires email verification before accessing your workspace.
          </p>
          {notice && <p className="text-sm text-emerald-400">{notice}</p>}
          {displayError && <p className="text-sm text-red-400">{displayError}</p>}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setNotice('Verification email sent. Check your inbox and spam folder.');
              }}
              className="w-full py-2.5 bg-[#0369A1] hover:bg-[#0284C7] rounded-md text-sm font-semibold transition-colors"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={async () => {
                await refreshAccount();
                onAuthenticated();
              }}
              className="w-full py-2.5 border border-white/20 hover:bg-white/5 rounded-md text-sm font-semibold transition-colors"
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
      <div className="min-h-screen bg-[#07111F] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#0C192C] border border-red-900/60 rounded-lg p-8 space-y-5">
          <h1 className="text-xl font-bold tracking-tight text-red-300">Account suspended</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Access for <span className="font-mono text-white">{account.email}</span> has been suspended by an administrator. Contact Kirenga Cargo Carriers operations for assistance.
          </p>
          <button
            type="button"
            onClick={() => {
              void logout();
              onBack();
            }}
            className="w-full py-2.5 border border-white/20 hover:bg-white/5 rounded-md text-sm font-semibold transition-colors"
          >
            Return to homepage
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] grid grid-cols-1 lg:grid-cols-12 items-stretch">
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
      <div className="lg:col-span-6 flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-20">
        <div className="w-full max-w-md mx-auto">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#07111F] mb-8 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to website</span>
          </button>

          <h1 className="text-2xl font-bold text-[#07111F] tracking-tight">
            {mode === 'login' ? 'Sign in to your account' : 'Reset your password'}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 mb-8">
            {mode === 'login'
              ? 'Access is verified against your protected Kirenga account record.'
              : 'Enter your registered email address to receive a password recovery link.'}
          </p>

          {displayError && (
            <div className="mb-5 p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md">
              {displayError}
            </div>
          )}
          {notice && (
            <div className="mb-5 p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
              {notice}
            </div>
          )}

          {mode === 'login' ? (
            <div className="space-y-5">
              <form onSubmit={handleEmailLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-md text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        clearError();
                        setLocalError(null);
                        setNotice(null);
                      }}
                      className="text-xs font-medium text-[#0369A1] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-300 rounded-md text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-[#080808] hover:bg-[#380808] border border-[#D4AF37]/40 disabled:opacity-60 text-[#F4D58A] text-sm font-semibold rounded-md transition-colors"
                >
                  {busy ? 'Verifying credentials…' : 'Sign in'}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="px-3 text-xs text-slate-500">or continue with</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-sm font-semibold text-[#0F172A] rounded-md flex items-center justify-center gap-2.5 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
                <span>Sign in with Google</span>
              </button>

              <p className="text-xs text-slate-500 leading-relaxed pt-2">
                Staff and administrator access is issued strictly by authorized company invitations. New customers can submit a cargo booking directly without an account.
              </p>
            </div>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registered email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-md text-sm text-[#0F172A] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-[#07111F] hover:bg-[#0F213D] disabled:opacity-60 text-white text-sm font-semibold rounded-md transition-colors"
              >
                {busy ? 'Sending link…' : 'Send recovery email'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#07111F]"
              >
                Return to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
