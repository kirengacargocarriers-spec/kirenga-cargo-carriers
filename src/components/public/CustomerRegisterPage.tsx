import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ASSETS, OPERATING_COUNTRIES } from '../../lib/constants';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import type { OperatingCountry } from '../../types';
import { BrandMark } from '../shared/BrandMark';
import { MediaFallback } from '../shared/MediaFallback';

interface CustomerRegisterPageProps {
  onBack: () => void;
  onGoLogin: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onVerifiedComplete: () => void;
  companyName?: string;
  logoUrl?: string;
  initialEmail?: string;
}

interface PasswordStrength {
  score: number;
  label: string;
  color: string;
  checks: { label: string; pass: boolean }[];
}

function evaluatePassword(pwd: string): PasswordStrength {
  const checks = [
    { label: 'At least 8 characters', pass: pwd.length >= 8 },
    { label: 'Uppercase letter (A–Z)', pass: /[A-Z]/.test(pwd) },
    { label: 'Lowercase letter (a–z)', pass: /[a-z]/.test(pwd) },
    { label: 'Number (0–9)', pass: /\d/.test(pwd) },
    { label: 'Special symbol (!@#…)', pass: /[^A-Za-z0-9]/.test(pwd) },
  ];
  const score = checks.filter((c) => c.pass).length;
  if (score <= 2) return { score, label: 'Weak', color: 'bg-red-500', checks };
  if (score === 3) return { score, label: 'Fair', color: 'bg-amber-500', checks };
  if (score === 4) return { score, label: 'Good', color: 'bg-sky-500', checks };
  return { score, label: 'Strong', color: 'bg-emerald-500', checks };
}

export const CustomerRegisterPage: React.FC<CustomerRegisterPageProps> = ({
  onBack,
  onGoLogin,
  onOpenTerms,
  onOpenPrivacy,
  onVerifiedComplete,
  companyName = 'KIRENGA CARGO CARRIERS',
  logoUrl,
  initialEmail = '',
}) => {
  const {
    firebaseUser,
    registerCustomer,
    resendVerificationEmail,
    refreshAccount,
    logout,
  } = useAuth();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState<OperatingCountry>('Kenya');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const strength = useMemo(() => evaluatePassword(password), [password]);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setError('Please enter your first and last name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (phone.trim().length < 6) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (city.trim().length < 2 || address.trim().length < 3) {
      setError('Please enter your city and residential or business address.');
      return;
    }
    if (password.length < 8 || strength.score < 3) {
      setError('Please choose a stronger password (minimum 8 characters with mixed letters and numbers).');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!termsAccepted || !privacyAccepted) {
      setError('Please accept the Terms and Conditions and Privacy Policy to continue.');
      return;
    }

    setBusy(true);
    try {
      await registerCustomer({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        country,
        city: city.trim(),
        address: address.trim(),
        password,
        termsAccepted,
        privacyAccepted,
        marketingConsent,
      });
      setRegisteredEmail(email.trim().toLowerCase());
      setPassword('');
      setConfirmPassword('');
      setNotice('Your account has been created. We sent a verification link to your email address.');
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Post-registration Email Verification Step
  if (registeredEmail || (firebaseUser && !firebaseUser.emailVerified)) {
    const targetEmail = registeredEmail || firebaseUser?.email || email;
    return (
      <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-[26px] bg-gradient-to-b from-[#131318] to-[#0B1424] border border-[#D4AF37]/35 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.8)] p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-center">
            <BrandMark logoUrl={logoUrl} companyName={companyName} size="md" darkSurface />
          </div>
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center mx-auto">
            <Mail className="w-6 h-6 text-emerald-300" />
          </div>
          <div className="text-center space-y-2">
            <h1 className="font-brand text-2xl font-bold text-[#F4D58A]">Verify Your Email</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              A verification link has been sent to{' '}
              <span className="font-mono text-white font-medium">{targetEmail}</span>. Confirm your email address to activate your Customer Portal and access booking management.
            </p>
          </div>
          {notice && (
            <div className="p-3.5 text-xs sm:text-sm text-emerald-200 bg-emerald-950/50 border border-emerald-500/35 rounded-[16px]">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-3.5 text-xs sm:text-sm text-red-200 bg-red-950/50 border border-red-500/35 rounded-[16px]">
              {error}
            </div>
          )}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                setNotice(null);
                try {
                  await refreshAccount();
                  const { auth } = await import('../../lib/firebase');
                  if (auth.currentUser?.emailVerified) {
                    onVerifiedComplete();
                  } else {
                    setNotice('Your email is not verified yet. Please click the link in your inbox and try again.');
                  }
                } catch (err) {
                  setError(getFriendlyErrorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-3 bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] hover:brightness-105 text-[#080808] text-sm font-bold rounded-[16px] transition-all"
            >
              {busy ? 'Checking status…' : 'I Have Verified My Email'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await resendVerificationEmail();
                  setNotice('Verification email resent. Please check your inbox and spam folder.');
                } catch (err) {
                  setError(getFriendlyErrorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-3 bg-white/5 hover:bg-white/10 border border-[#D4AF37]/40 text-[#F4D58A] text-sm font-semibold rounded-[16px] transition-colors"
            >
              Resend Verification Email
            </button>
            <div className="flex items-center justify-center gap-5 pt-2 text-xs text-slate-400">
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onGoLogin();
                }}
                className="hover:text-[#F4D58A]"
              >
                Go to Sign In
              </button>
              <button
                type="button"
                onClick={onBack}
                className="hover:text-white"
              >
                Return to Website
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const inputCls =
    'w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-[15px] text-sm text-[#080808] placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25 transition-all';
  const labelCls = 'block text-xs font-semibold text-slate-700 mb-1.5';

  return (
    <div className="min-h-screen bg-[#F6F5F2] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 relative bg-[#080808] text-white overflow-hidden flex-col justify-between p-12 border-r border-[#D4AF37]/25">
        <MediaFallback
          src={ASSETS.crossBorder}
          alt="Kirenga Cargo Carriers cross-border logistics fleet"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-[#380808]/70 to-[#080808]/90" />

        <div className="relative z-10">
          <BrandMark logoUrl={logoUrl} companyName={companyName} subtitle="Customer Account Portal" size="lg" darkSurface />
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <div>
            <p className="text-xs font-semibold text-[#D4AF37] uppercase tracking-[0.14em] mb-2">
              Self-Service Customer Account
            </p>
            <h2 className="font-brand text-3xl font-bold tracking-wide leading-tight text-[#F4D58A]">
              Manage every booking, invoice, and shipment in one place.
            </h2>
          </div>
          <ul className="space-y-3 text-sm text-slate-200">
            {[
              'Submit cargo bookings directly linked to your account',
              'Track live operational milestones and delivery confirmations',
              'View KES invoices, upload payment proofs, and download receipts',
              'Claim eligible guest bookings after verifying your email',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 text-xs text-[#A5A5A5]">
          Kenya · Uganda · Tanzania · Rwanda · Democratic Republic of Congo
        </div>
      </div>

      {/* Right Registration Form */}
      <div className="lg:col-span-7 flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-2xl mx-auto">
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#080808] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to website</span>
            </button>
            <button
              type="button"
              onClick={onGoLogin}
              className="text-xs sm:text-sm font-semibold text-[#650F12] hover:underline"
            >
              Already registered? Sign In
            </button>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-[26px] shadow-[0_18px_48px_-22px_rgba(8,8,8,0.18)] p-6 sm:p-9 space-y-6">
            <div>
              <div className="lg:hidden mb-4">
                <BrandMark logoUrl={logoUrl} companyName={companyName} size="sm" />
              </div>
              <h1 className="font-brand text-2xl sm:text-3xl font-bold text-[#080808] tracking-wide">
                Create Customer Account
              </h1>
              <p className="text-sm text-slate-600 mt-1.5">
                Register directly to book cargo, manage shipments, and access your personal customer portal.
              </p>
            </div>

            {error && (
              <div role="alert" className="p-3.5 text-sm text-[#650F12] bg-[#FDF4F4] border border-[#650F12]/25 rounded-[16px]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Personal Details */}
              <div className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-[#650F12] border-b border-slate-200 pb-2">
                  1. Personal Details
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-first" className={labelCls}>First name *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-first"
                        required
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-last" className={labelCls}>Last name *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-last"
                        required
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-email" className={labelCls}>Email address *</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-email"
                        required
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className={labelCls}>Phone number *</label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-phone"
                        required
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254 700 000 000"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-country" className={labelCls}>Country *</label>
                    <select
                      id="reg-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value as OperatingCountry)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-[15px] text-sm text-[#080808] focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25"
                    >
                      {OPERATING_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="reg-city" className={labelCls}>City *</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-city"
                        required
                        autoComplete="address-level2"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g. Nairobi, Kampala, Kigali"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="reg-address" className={labelCls}>Residential or business address *</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-address"
                        required
                        autoComplete="street-address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street, building, suite, or industrial area"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Account Security */}
              <div className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-[#650F12] border-b border-slate-200 pb-2">
                  2. Account Security
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="reg-password" className={labelCls}>Create password *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-password"
                        required
                        type={showPwd ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        aria-label={showPwd ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#080808]"
                      >
                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className={labelCls}>Confirm password *</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-confirm"
                        required
                        type={showConfirmPwd ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPwd((v) => !v)}
                        aria-label={showConfirmPwd ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#080808]"
                      >
                        {showConfirmPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="text-[11px] text-[#650F12] mt-1">Passwords do not match.</p>
                    )}
                    {passwordsMatch && (
                      <p className="text-[11px] text-emerald-700 mt-1">Passwords match.</p>
                    )}
                  </div>
                </div>

                {password.length > 0 && (
                  <div className="bg-[#F6F5F2] border border-slate-200/80 rounded-[16px] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#650F12]" />
                        Password strength
                      </span>
                      <span className="font-bold text-[#080808]">{strength.label}</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div
                          key={n}
                          className={`h-1.5 rounded-full transition-colors ${
                            n <= strength.score ? strength.color : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {strength.checks.map((c) => (
                        <p key={c.label} className={`text-[11px] flex items-center gap-1.5 ${c.pass ? 'text-emerald-700' : 'text-slate-500'}`}>
                          <span>{c.pass ? '✓' : '○'}</span>
                          <span>{c.label}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Consent */}
              <div className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-[#650F12] border-b border-slate-200 pb-2">
                  3. Agreements &amp; Preferences
                </h2>
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-[#650F12] focus:ring-[#D4AF37]"
                  />
                  <span>
                    I accept the{' '}
                    <button type="button" onClick={onOpenTerms} className="font-semibold text-[#650F12] hover:underline">
                      Terms and Conditions
                    </button>{' '}
                    *
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={privacyAccepted}
                    onChange={(e) => setPrivacyAccepted(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-[#650F12] focus:ring-[#D4AF37]"
                  />
                  <span>
                    I accept the{' '}
                    <button type="button" onClick={onOpenPrivacy} className="font-semibold text-[#650F12] hover:underline">
                      Privacy Policy
                    </button>{' '}
                    *
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-[#650F12] focus:ring-[#D4AF37]"
                  />
                  <span>Send me optional route updates, service news, and newsletter emails.</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 bg-gradient-to-r from-[#380808] via-[#650F12] to-[#380808] hover:brightness-110 disabled:opacity-60 border border-[#D4AF37]/45 text-[#F4D58A] text-sm font-bold rounded-[18px] shadow-[0_12px_28px_-12px_rgba(56,8,8,0.55)] transition-all"
              >
                {busy ? 'Creating your account…' : 'Create Customer Account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
