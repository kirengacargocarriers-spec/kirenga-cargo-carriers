import React, { useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { auth, getFriendlyErrorMessage } from '../../lib/firebase';
import {
  EMPLOYMENT_TYPES,
  LICENCE_CLASSES,
  OPERATING_COUNTRIES,
  VEHICLE_TYPES,
} from '../../lib/constants';
import {
  completeEmployeeRegistration,
  updateOwnDriverSubmission,
  updateOwnStaffDetails,
  validateInvitationToken,
  type ValidatedInvitationResponse,
} from '../../lib/dataService';
import { formatDepartmentLabel, formatEmploymentCategoryLabel } from '../../lib/invitationEmail';
import { FileUploader } from '../shared/FileUploader';
import type { DriverDocumentRef, FileMetadata } from '../../types';

interface EmployeeRegistrationPageProps {
  token: string;
  companyName: string;
  logoUrl?: string;
  onBackToSite: () => void;
  onComplete: () => Promise<void>;
}

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score, label: 'Weak', color: 'bg-red-500' };
  if (score <= 3) return { score, label: 'Moderate', color: 'bg-amber-400' };
  return { score, label: 'Strong', color: 'bg-emerald-400' };
}

export const EmployeeRegistrationPage: React.FC<EmployeeRegistrationPageProps> = ({
  token,
  companyName,
  logoUrl,
  onBackToSite,
  onComplete,
}) => {
  const [validating, setValidating] = useState(true);
  const [invite, setInvite] = useState<ValidatedInvitationResponse | null>(null);
  const [invalidMsg, setInvalidMsg] = useState<string | null>(null);

  const [step, setStep] = useState<'form' | 'documents'>('form');
  const [registeredIds, setRegisteredIds] = useState<{
    uid: string;
    employeeId: string;
    driverId?: string;
  } | null>(null);

  // Personal fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // Editable employment fields (only if allowEmployeeEditEmployment === true)
  const [jobTitle, setJobTitle] = useState('');
  const [employmentType, setEmploymentType] = useState('Full-Time');
  const [stationCountry, setStationCountry] = useState('Kenya');

  // Driver fields
  const [licenceNumber, setLicenceNumber] = useState('');
  const [licenceClass, setLicenceClass] = useState<string>(LICENCE_CLASSES[3]);
  const [licenceExpiry, setLicenceExpiry] = useState('');
  const [yearsExperience, setYearsExperience] = useState('3');
  const [approvedVehicleCategories, setApprovedVehicleCategories] = useState<string[]>([]);

  // Account security
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Step 2 uploads (after Firebase Auth session exists)
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [driverDocs, setDriverDocs] = useState<DriverDocumentRef[]>([]);
  const [docType, setDocType] = useState<DriverDocumentRef['docType']>('licence');

  const [submitting, setSubmitting] = useState(false);
  const [savingDocs, setSavingDocs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setValidating(true);
    setInvalidMsg(null);
    validateInvitationToken(token)
      .then((res) => {
        if (!active) return;
        if (!res.valid) {
          setInvalidMsg(res.error || 'This invitation link is invalid or has expired.');
          setInvite(null);
        } else {
          setInvite(res);
          setFullName(res.fullName || '');
          setPhone(res.phone || '');
          setJobTitle(res.jobTitle || '');
          setEmploymentType(res.employmentType || 'Full-Time');
          setStationCountry(res.stationCountry || 'Kenya');
        }
      })
      .catch(() => {
        if (active) setInvalidMsg('Unable to verify invitation right now. Please try again.');
      })
      .finally(() => {
        if (active) setValidating(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const driverEnabled = Boolean(
    invite?.employmentCategory === 'driver_only' || invite?.employmentCategory === 'staff_and_driver'
  );
  const strength = useMemo(() => passwordStrength(password), [password]);

  const toggleVehicleCategory = (cat: string) => {
    setApprovedVehicleCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !invite.email || !invite.inviteId) return;
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (phone.trim().length < 6) {
      setError('Please enter a valid telephone number.');
      return;
    }
    if (driverEnabled) {
      if (licenceNumber.trim().length < 3) {
        setError('Please enter your valid driving licence number.');
        return;
      }
      if (!licenceExpiry) {
        setError('Please provide your driving licence expiry date.');
        return;
      }
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Kirenga Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      let uid: string;
      try {
        const cred = await createUserWithEmailAndPassword(auth, invite.email, password);
        uid = cred.user.uid;
        await sendEmailVerification(cred.user).catch(() => undefined);
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code || '';
        if (code === 'auth/email-already-in-use') {
          const cred = await signInWithEmailAndPassword(auth, invite.email, password);
          uid = cred.user.uid;
        } else {
          throw authErr;
        }
      }

      const result = await completeEmployeeRegistration({
        uid,
        email: invite.email,
        invite,
        fullName: fullName.trim(),
        phone: phone.trim(),
        residentialAddress: residentialAddress.trim() || undefined,
        dateOfBirth: dateOfBirth || undefined,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        jobTitle: jobTitle.trim() || undefined,
        employmentType,
        stationCountry,
        licenceNumber: driverEnabled ? licenceNumber.trim() : undefined,
        licenceClass: driverEnabled ? licenceClass : undefined,
        licenceExpiry: driverEnabled ? licenceExpiry : undefined,
        yearsExperience: driverEnabled ? Number(yearsExperience || 0) : undefined,
        approvedVehicleCategories: driverEnabled ? approvedVehicleCategories : undefined,
      });

      setRegisteredIds({ uid, employeeId: result.employeeId, driverId: result.driverId });
      setNotice(
        'Your employee account has been created and linked to your invited role. You may now upload your profile photo' +
          (driverEnabled ? ' and driver verification documents.' : '.')
      );
      setStep('documents');
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishAndEnter = async () => {
    if (!registeredIds) {
      await onComplete();
      return;
    }
    setSavingDocs(true);
    setError(null);
    try {
      if (photoUrl) {
        await updateOwnStaffDetails(registeredIds.employeeId, registeredIds.uid, {
          fullName: fullName.trim(),
          phone: phone.trim(),
          photoUrl,
          residentialAddress: residentialAddress.trim() || undefined,
          emergencyContactName: emergencyContactName.trim() || undefined,
          emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        });
      }
      if (registeredIds.driverId && driverDocs.length > 0) {
        await updateOwnDriverSubmission(registeredIds.driverId, {
          phone: phone.trim(),
          licenceNumber: licenceNumber.trim(),
          licenceClass,
          licenceExpiry,
          yearsExperience: Number(yearsExperience || 0),
          approvedVehicleCategories,
          documents: driverDocs,
        });
      }
      await onComplete();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSavingDocs(false);
    }
  };

  const inputCls =
    'w-full rounded-[16px] bg-[#141414] border border-[#2C2C2C] px-4 py-3 text-sm text-white placeholder-[#777777] focus:outline-none focus:border-[#D4AF37] transition-colors';

  return (
    <div className="min-h-screen bg-[#080808] text-white py-10 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Brand header */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={companyName}
                className="w-12 h-12 rounded-[16px] object-cover border border-[#D4AF37]/40"
              />
            ) : (
              <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-[#380808] to-[#650F12] border border-[#D4AF37]/40 flex items-center justify-center font-brand text-[#F4D58A] font-bold text-lg">
                K
              </div>
            )}
            <div>
              <h1 className="font-brand text-lg md:text-xl tracking-wide text-[#F4D58A]">
                {companyName}
              </h1>
              <p className="text-xs text-[#A5A5A5]">Private Employee Onboarding & Registration</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToSite}
            className="rounded-[16px] border border-[#2C2C2C] bg-[#121212] hover:border-[#D4AF37]/50 px-4 py-2 text-xs text-[#CCCCCC] transition-colors"
          >
            Back to Website
          </button>
        </div>

        {/* Loading state */}
        {validating && (
          <div className="rounded-[24px] bg-[#111111] border border-[#242424] p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-[#D4AF37] mx-auto mb-3 animate-pulse" />
            <p className="text-sm text-[#CCCCCC]">Verifying your private invitation token…</p>
          </div>
        )}

        {/* Invalid / Expired / Used state */}
        {!validating && !invite && (
          <div className="rounded-[24px] bg-[#111111] border border-[#650F12]/60 p-8 md:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#380808] border border-red-500/40 flex items-center justify-center mx-auto">
              <XCircle className="w-7 h-7 text-red-400" />
            </div>
            <h2 className="font-brand text-xl text-white">Invitation Link Unavailable</h2>
            <p className="text-sm text-[#B8B8B8] max-w-md mx-auto">
              {invalidMsg || 'This invitation link is invalid, expired, revoked, or has already been used.'}
            </p>
            <p className="text-xs text-[#888888]">
              Contact your Kirenga Cargo Carriers administrator if you need a fresh invitation link.
            </p>
            <button
              type="button"
              onClick={onBackToSite}
              className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black font-semibold text-sm px-6 py-3"
            >
              Return to Homepage
            </button>
          </div>
        )}

        {/* Valid Invitation — Step 1: Registration Form */}
        {!validating && invite && step === 'form' && (
          <form onSubmit={handleRegister} className="space-y-5">
            <div className="rounded-[24px] bg-gradient-to-br from-[#230606] via-[#111111] to-[#0E1320] border border-[#D4AF37]/30 p-6 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 px-3 py-1 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified Single-Use Invitation
                </span>
                <span className="font-mono text-[11px] text-[#F4D58A]">
                  {invite.invitationCode}
                </span>
              </div>
              <h2 className="font-brand text-xl md:text-2xl text-white mb-1">
                Welcome, {invite.fullName}
              </h2>
              <p className="text-xs md:text-sm text-[#B5B5B5]">
                Complete your employee profile and create your own password. Your department, role, and permissions were assigned securely by your administrator.
              </p>

              {/* Preassigned Employment Summary (read-only security display) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
                <div className="rounded-[18px] bg-black/40 border border-white/10 p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#999999]">Assigned Role</p>
                  <p className="text-sm font-semibold text-[#F4D58A] mt-0.5">
                    {formatEmploymentCategoryLabel(invite.employmentCategory || 'staff_only')}
                  </p>
                </div>
                <div className="rounded-[18px] bg-black/40 border border-white/10 p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#999999]">Department</p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    {formatDepartmentLabel(invite.department || 'operations')}
                  </p>
                </div>
                <div className="rounded-[18px] bg-black/40 border border-white/10 p-3.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#999999]">Work Email</p>
                  <p className="text-xs font-mono text-white mt-1 truncate">{invite.email}</p>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-[18px] bg-red-950/50 border border-red-500/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Personal Information */}
            <div className="rounded-[24px] bg-[#101010] border border-[#242424] p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#F4D58A]">
                <UserCheck className="w-4 h-4" />
                <h3 className="font-brand text-sm uppercase tracking-wider">Personal Information</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputCls}
                    placeholder="Full legal name"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputCls}
                    placeholder="+254 7XX XXX XXX"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Date of Birth</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Residential Address</label>
                  <input
                    type="text"
                    value={residentialAddress}
                    onChange={(e) => setResidentialAddress(e.target.value)}
                    className={inputCls}
                    placeholder="City, estate or street"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Emergency Contact Name</label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    className={inputCls}
                    placeholder="Next of kin / contact"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Emergency Contact Phone</label>
                  <input
                    type="tel"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    className={inputCls}
                    placeholder="+254 7XX XXX XXX"
                  />
                </div>
              </div>
            </div>

            {/* Employment Information */}
            <div className="rounded-[24px] bg-[#101010] border border-[#242424] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#F4D58A]">
                  <Briefcase className="w-4 h-4" />
                  <h3 className="font-brand text-sm uppercase tracking-wider">Employment Details</h3>
                </div>
                {!invite.allowEmployeeEditEmployment && (
                  <span className="rounded-full bg-[#1C1C1C] border border-[#333333] px-3 py-1 text-[10px] text-[#999999]">
                    Locked by Administrator
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Job Title</label>
                  <input
                    type="text"
                    disabled={!invite.allowEmployeeEditEmployment}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    className={`${inputCls} disabled:opacity-70`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Employment Type</label>
                  <select
                    disabled={!invite.allowEmployeeEditEmployment}
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className={`${inputCls} disabled:opacity-70`}
                  >
                    {EMPLOYMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Primary Station Country</label>
                  <select
                    disabled={!invite.allowEmployeeEditEmployment}
                    value={stationCountry}
                    onChange={(e) => setStationCountry(e.target.value)}
                    className={`${inputCls} disabled:opacity-70`}
                  >
                    {OPERATING_COUNTRIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(invite.responsibilities || []).length > 0 && (
                <div>
                  <p className="text-xs text-[#AAAAAA] mb-2">Assigned Responsibilities</p>
                  <div className="flex flex-wrap gap-2">
                    {invite.responsibilities!.map((item, idx) => (
                      <span
                        key={idx}
                        className="rounded-full bg-[#1C1709] border border-[#D4AF37]/30 px-3 py-1 text-[11px] text-[#F4D58A]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Driver Section (shown automatically for driver_only & staff_and_driver) */}
            {driverEnabled && (
              <div className="rounded-[24px] bg-[#101010] border border-[#D4AF37]/35 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#F4D58A]">
                    <Truck className="w-4 h-4" />
                    <h3 className="font-brand text-sm uppercase tracking-wider">Driver Credentials</h3>
                  </div>
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-3 py-1 text-[10px] text-amber-300">
                    Verification Required Before Dispatch
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#AAAAAA] mb-1.5">Driving Licence Number *</label>
                    <input
                      type="text"
                      required
                      value={licenceNumber}
                      onChange={(e) => setLicenceNumber(e.target.value)}
                      className={inputCls}
                      placeholder="e.g. DL-KE-123456"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#AAAAAA] mb-1.5">Licence Class *</label>
                    <select
                      value={licenceClass}
                      onChange={(e) => setLicenceClass(e.target.value)}
                      className={inputCls}
                    >
                      {LICENCE_CLASSES.map((lc) => (
                        <option key={lc} value={lc}>
                          {lc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#AAAAAA] mb-1.5">Licence Expiry Date *</label>
                    <input
                      type="date"
                      required
                      value={licenceExpiry}
                      onChange={(e) => setLicenceExpiry(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#AAAAAA] mb-1.5">Years of Driving Experience</label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={yearsExperience}
                      onChange={(e) => setYearsExperience(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-2">Vehicle Categories You Are Licensed to Operate</label>
                  <div className="flex flex-wrap gap-2">
                    {VEHICLE_TYPES.map((vt) => {
                      const active = approvedVehicleCategories.includes(vt);
                      return (
                        <button
                          key={vt}
                          type="button"
                          onClick={() => toggleVehicleCategory(vt)}
                          className={`rounded-full px-3.5 py-1.5 text-xs border transition-colors ${
                            active
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                              : 'bg-[#171717] text-[#BDBDBD] border-[#2E2E2E] hover:border-[#D4AF37]/50'
                          }`}
                        >
                          {vt}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="text-[11px] text-[#9A9A9A]">
                  After clicking Create My Employee Account below, you will immediately be able to upload scans/photos of your driving licence, ID, and certificates.
                </p>
              </div>
            )}

            {/* Account Security */}
            <div className="rounded-[24px] bg-[#101010] border border-[#242424] p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#F4D58A]">
                <Lock className="w-4 h-4" />
                <h3 className="font-brand text-sm uppercase tracking-wider">Create Your Account Password</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Password (min 8 chars) *</label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputCls} pr-11`}
                      placeholder="Create a strong password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#888888] hover:text-white"
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {password && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-[#222222] overflow-hidden">
                        <div
                          className={`h-full transition-all ${strength.color}`}
                          style={{ width: `${Math.max(20, (strength.score / 5) * 100)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#AAAAAA]">Strength: {strength.label}</p>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Confirm Password *</label>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputCls}
                    placeholder="Re-enter your password"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#BDBDBD] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 accent-[#D4AF37] rounded"
                />
                <span>
                  I confirm the details provided are accurate and agree to the Kirenga Cargo Carriers Terms of Service, operational policies, and Privacy Policy.
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-[18px] bg-gradient-to-r from-[#D4AF37] via-[#E8C868] to-[#B99220] text-black font-semibold text-sm py-3.5 hover:brightness-105 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
            >
              {submitting ? 'Creating Your Account…' : 'Create My Employee Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Step 2: Authenticated Profile Photo & Driver Verification Document Uploads */}
        {!validating && invite && step === 'documents' && registeredIds && (
          <div className="space-y-5">
            {notice && (
              <div className="rounded-[20px] bg-emerald-950/50 border border-emerald-500/40 p-4 text-xs text-emerald-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}
            {error && (
              <div className="rounded-[20px] bg-red-950/50 border border-red-500/40 p-4 text-xs text-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="rounded-[24px] bg-[#101010] border border-[#242424] p-6 space-y-4">
              <h3 className="font-brand text-sm uppercase tracking-wider text-[#F4D58A]">
                Optional: Employee Profile Photograph
              </h3>
              <FileUploader
                category="profile_photo"
                label="Upload Profile Photo"
                helperText="JPEG, PNG or WebP (max 5 MB). Stored securely via Vercel Blob."
                dark
                previewShape="circle"
                entityType="staff"
                entityId={registeredIds.employeeId}
                currentUrl={photoUrl}
                onUploaded={(meta: FileMetadata) => setPhotoUrl(meta.fileUrl)}
                onDeleted={() => setPhotoUrl('')}
              />
            </div>

            {driverEnabled && registeredIds.driverId && (
              <div className="rounded-[24px] bg-[#101010] border border-[#D4AF37]/35 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-brand text-sm uppercase tracking-wider text-[#F4D58A]">
                    Driver Verification Documents
                  </h3>
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-3 py-1 text-[10px] text-amber-300">
                    Status: Pending Verification
                  </span>
                </div>
                <p className="text-xs text-[#AAAAAA]">
                  Upload your driving licence, national ID/passport, or heavy commercial endorsements. Administrators will review and approve your profile before delivery assignments unlock.
                </p>

                <div className="max-w-xs">
                  <label className="block text-xs text-[#AAAAAA] mb-1.5">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DriverDocumentRef['docType'])}
                    className={inputCls}
                  >
                    <option value="licence">Driving Licence (Front/Back)</option>
                    <option value="national_id">National ID / Passport</option>
                    <option value="psv_badge">PSV / Commercial Endorsement</option>
                    <option value="good_conduct">Certificate of Good Conduct</option>
                    <option value="medical">Medical Clearance</option>
                    <option value="other">Other Qualification Document</option>
                  </select>
                </div>

                <FileUploader
                  category="driver_doc"
                  label="Upload Driver Document"
                  helperText="PDF, JPEG, PNG or WebP (max 8 MB). Protected access for you and authorized admins only."
                  dark
                  entityType="driver_profile"
                  entityId={registeredIds.driverId}
                  onUploaded={(meta: FileMetadata) => {
                    setDriverDocs((prev) => [
                      ...prev,
                      {
                        fileId: meta.id,
                        fileName: meta.fileName,
                        fileUrl: meta.fileUrl,
                        docType,
                        uploadedAt: new Date().toISOString(),
                      },
                    ]);
                  }}
                />

                {driverDocs.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs text-[#AAAAAA]">Attached Documents ({driverDocs.length})</p>
                    {driverDocs.map((d) => (
                      <div
                        key={d.fileId}
                        className="rounded-[14px] bg-[#161616] border border-[#2C2C2C] px-4 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="text-white font-medium">{d.fileName}</span>
                          <span className="ml-2 text-[#F4D58A] uppercase text-[10px]">
                            {d.docType.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDriverDocs((prev) => prev.filter((x) => x.fileId !== d.fileId))}
                          className="text-red-400 hover:text-red-300"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={savingDocs}
              onClick={() => void handleFinishAndEnter()}
              className="w-full rounded-[18px] bg-gradient-to-r from-[#D4AF37] via-[#E8C868] to-[#B99220] text-black font-semibold text-sm py-3.5 hover:brightness-105 disabled:opacity-60 transition-all flex items-center justify-center gap-2"
            >
              {savingDocs ? 'Saving Profile…' : 'Enter My Kirenga Workplace'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
