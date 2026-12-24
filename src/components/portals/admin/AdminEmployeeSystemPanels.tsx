import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Truck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useAuth } from '../../../contexts/AuthContext';
import { auth } from '../../../lib/firebase';
import { sendGmailMessage } from '../../../lib/gmailService';
import {
  ALL_STAFF_PERMISSIONS,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEPARTMENTS,
  EMPLOYMENT_TYPES,
  formatTimestamp,
  LICENCE_CLASSES,
  OPERATING_COUNTRIES,
} from '../../../lib/constants';
import {
  createStaffInvitationViaApi,
  resendStaffInvitationViaApi,
  saveDepartment,
  seedDefaultDepartments,
  toggleEmployeeDriverRole,
  updateIncidentStatus,
  updateStaffInvitationMeta,
  updateStaffProfileAndAccess,
  verifyDriverProfile,
} from '../../../lib/dataService';
import {
  buildInvitationEmail,
  formatDepartmentLabel,
  formatEmploymentCategoryLabel,
} from '../../../lib/invitationEmail';
import type {
  DepartmentRecord,
  DriverProfile,
  DriverVerificationStatus,
  EmploymentCategory,
  IncidentReport,
  StaffDepartment,
  StaffInvitation,
  StaffRecord,
  UserAccount,
} from '../../../types';

const inputCls =
  'w-full rounded-[14px] bg-[#141414] border border-[#2C2C2C] px-3.5 py-2.5 text-xs text-white placeholder-[#777777] focus:outline-none focus:border-[#D4AF37]';

function StatusPill({ label, tone }: { label: string; tone: 'gold' | 'green' | 'amber' | 'red' | 'gray' }) {
  const styles = {
    gold: 'bg-[#D4AF37]/15 text-[#F4D58A] border-[#D4AF37]/40',
    green: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    amber: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    red: 'bg-red-500/15 text-red-300 border-red-500/40',
    gray: 'bg-white/10 text-[#C0C0C0] border-white/15',
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${styles}`}>
      {label}
    </span>
  );
}

// =============================================================================
// 1. Admin Staff Invitations Panel
// =============================================================================
export const AdminStaffInvitationsPanel: React.FC<{
  actor: UserAccount;
  invitations: StaffInvitation[];
  onRefresh: () => Promise<void>;
}> = ({ actor, invitations, onRefresh }) => {
  const { gmailAccessToken, gmailAccountEmail, connectGmail } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState<EmploymentCategory>('staff_only');
  const [role, setRole] = useState<'admin' | 'staff'>('staff');
  const [department, setDepartment] = useState<Exclude<StaffDepartment, 'none'>>('operations');
  const [jobTitle, setJobTitle] = useState('');
  const [employmentType, setEmploymentType] = useState<string>('Full-Time');
  const [stationCountry, setStationCountry] = useState<string>('Kenya');
  const [permissions, setPermissions] = useState<string[]>(DEFAULT_DEPARTMENT_PERMISSIONS.operations);
  const [responsibilitiesText, setResponsibilitiesText] = useState('');
  const [expiryHours, setExpiryHours] = useState(72);
  const [initialAccountStatus, setInitialAccountStatus] = useState<'active' | 'pending'>('active');
  const [allowEdit, setAllowEdit] = useState(false);
  const [sendViaEmail, setSendViaEmail] = useState(true);
  const [internalNotes, setInternalNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'green' | 'amber' | 'red'; text: string } | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{ url: string; email: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleDeptChange = (next: Exclude<StaffDepartment, 'none'>) => {
    setDepartment(next);
    setPermissions(DEFAULT_DEPARTMENT_PERMISSIONS[next] || []);
  };

  const togglePermission = (pid: string) => {
    setPermissions((prev) => (prev.includes(pid) ? prev.filter((p) => p !== pid) : [...prev, pid]));
  };

  const copyText = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBanner({ tone: 'amber', text: 'Copy failed — please select and copy the link manually.' });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    setGeneratedLink(null);
    try {
      const responsibilities = responsibilitiesText
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createStaffInvitationViaApi({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || undefined,
        employmentCategory: category,
        role,
        department,
        jobTitle: jobTitle.trim() || (category === 'driver_only' ? 'Fleet Driver' : 'Operations Officer'),
        employmentType,
        stationCountry,
        permissions,
        responsibilities,
        initialAccountStatus,
        expiryHours,
        allowEmployeeEditEmployment: allowEdit,
        internalNotes: internalNotes.trim() || undefined,
      });

      setGeneratedLink({ url: created.registrationUrl, email: created.email, code: created.invitationCode });

      let emailSent = false;
      if (sendViaEmail) {
        if (gmailAccessToken) {
          try {
            const draft = buildInvitationEmail({
              fullName: fullName.trim(),
              department,
              jobTitle: jobTitle.trim(),
              employmentCategory: category,
              registrationUrl: created.registrationUrl,
              expiresAtIso: created.expiresAt,
              companyEmail: gmailAccountEmail || actor.email,
            });
            await sendGmailMessage(gmailAccessToken, {
              to: created.email,
              subject: draft.subject,
              body: draft.body,
            });
            await updateStaffInvitationMeta(actor, created.id, { status: 'sent', sentAt: true });
            emailSent = true;
          } catch (mailErr) {
            const msg = mailErr instanceof Error ? mailErr.message : 'Gmail send failed.';
            await updateStaffInvitationMeta(actor, created.id, { status: 'failed', deliveryError: msg });
            setBanner({
              tone: 'amber',
              text: `Invitation created, but Gmail delivery failed (${msg}). Use the private link below to share manually or retry.`,
            });
          }
        } else {
          setBanner({
            tone: 'amber',
            text: 'Invitation created and saved as Pending. Connect Gmail to send emails automatically, or copy the private link below to share securely.',
          });
        }
      }

      if (emailSent) {
        setBanner({
          tone: 'green',
          text: `Invitation ${created.invitationCode} created and emailed to ${created.email} via Gmail.`,
        });
      } else if (!sendViaEmail) {
        setBanner({
          tone: 'green',
          text: `Invitation ${created.invitationCode} created. Share the private registration link below with ${created.email}.`,
        });
      }

      setFullName('');
      setEmail('');
      setPhone('');
      setJobTitle('');
      setResponsibilitiesText('');
      setInternalNotes('');
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to create invitation.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async (inv: StaffInvitation) => {
    setBusy(true);
    setBanner(null);
    try {
      const rotated = await resendStaffInvitationViaApi(inv.id, 72);
      setGeneratedLink({ url: rotated.registrationUrl, email: rotated.email, code: inv.invitationCode || inv.invitationId || inv.id });
      if (gmailAccessToken) {
        const draft = buildInvitationEmail({
          fullName: rotated.fullName,
          department: inv.department,
          jobTitle: inv.jobTitle,
          employmentCategory: inv.employmentCategory,
          registrationUrl: rotated.registrationUrl,
          expiresAtIso: rotated.expiresAt,
          companyEmail: gmailAccountEmail || actor.email,
        });
        await sendGmailMessage(gmailAccessToken, {
          to: rotated.email,
          subject: draft.subject,
          body: draft.body,
        });
        await updateStaffInvitationMeta(actor, rotated.id, { status: 'sent', sentAt: true });
        setBanner({ tone: 'green', text: `New invitation token generated and emailed to ${rotated.email}.` });
      } else {
        setBanner({
          tone: 'amber',
          text: `Rotated invitation link created for ${rotated.email}. Copy it below (Gmail is not currently connected).`,
        });
      }
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to resend invitation.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async (inv: StaffInvitation) => {
    setBusy(true);
    try {
      const nextExpiry = new Date(Date.now() + 72 * 3600 * 1000);
      await updateStaffInvitationMeta(actor, inv.id, { expiresAt: nextExpiry });
      setBanner({ tone: 'green', text: `Extended expiry for ${inv.email} by 72 hours.` });
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to extend expiry.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (inv: StaffInvitation) => {
    setBusy(true);
    try {
      await updateStaffInvitationMeta(actor, inv.id, { status: 'revoked', revokedReason: 'Revoked by administrator' });
      setBanner({ tone: 'amber', text: `Revoked invitation for ${inv.email}.` });
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to revoke invitation.' });
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (!q) return true;
      return (
        inv.fullName.toLowerCase().includes(q) ||
        inv.email.toLowerCase().includes(q) ||
        (inv.invitationCode || inv.id).toLowerCase().includes(q) ||
        inv.department.toLowerCase().includes(q)
      );
    });
  }, [invitations, filterStatus, search]);

  const counts = useMemo(() => {
    const c = { total: invitations.length, pending: 0, sent: 0, accepted: 0, revoked: 0 };
    for (const inv of invitations) {
      if (inv.status === 'accepted') c.accepted += 1;
      else if (inv.status === 'revoked' || inv.status === 'expired') c.revoked += 1;
      else if (inv.status === 'sent' || inv.status === 'delivered' || inv.status === 'opened') c.sent += 1;
      else c.pending += 1;
    }
    return c;
  }, [invitations]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-brand text-xl text-[#F4D58A]">Staff & Driver Invitations</h2>
          <p className="text-xs text-[#A5A5A5]">
            Invite employees via single-use SHA-256 secured registration links. Employees create their own password and inherit assigned roles strictly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!gmailAccessToken && (
            <button
              type="button"
              onClick={() => void connectGmail().catch((e) => setBanner({ tone: 'red', text: e.message }))}
              className="rounded-[16px] border border-[#D4AF37]/40 bg-[#1B1508] hover:bg-[#271F0C] text-[#F4D58A] text-xs font-medium px-4 py-2.5 inline-flex items-center gap-2"
            >
              <Mail className="w-3.5 h-3.5" /> Connect Gmail
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black text-xs font-semibold px-4 py-2.5 inline-flex items-center gap-2"
          >
            {showCreate ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {showCreate ? 'Close Form' : 'New Invitation'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Invitations', val: counts.total, tone: 'text-white' },
          { label: 'Pending / Ready', val: counts.pending, tone: 'text-amber-300' },
          { label: 'Sent via Email', val: counts.sent, tone: 'text-[#F4D58A]' },
          { label: 'Accepted & Active', val: counts.accepted, tone: 'text-emerald-300' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-[20px] bg-[#111111] border border-[#242424] p-4">
            <p className="text-[11px] text-[#999999]">{kpi.label}</p>
            <p className={`text-2xl font-bold mt-1 ${kpi.tone}`}>{kpi.val}</p>
          </div>
        ))}
      </div>

      {banner && (
        <div
          className={`rounded-[18px] border px-4 py-3 text-xs flex items-start gap-2.5 ${
            banner.tone === 'green'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : banner.tone === 'amber'
              ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
              : 'bg-red-950/40 border-red-500/40 text-red-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{banner.text}</span>
        </div>
      )}

      {/* One-time Copyable Registration Link */}
      {generatedLink && (
        <div className="rounded-[22px] bg-[#181307] border border-[#D4AF37]/50 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F4D58A]">
                Private Registration Link ({generatedLink.code})
              </p>
              <p className="text-[11px] text-[#B8B8B8]">
                Shown once for security (only a SHA-256 hash is stored in Firestore). Recipient: {generatedLink.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGeneratedLink(null)}
              className="text-[#999999] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              readOnly
              value={generatedLink.url}
              className="flex-1 rounded-[14px] bg-black/60 border border-[#D4AF37]/30 px-3.5 py-2.5 font-mono text-[11px] text-[#F4D58A]"
            />
            <button
              type="button"
              onClick={() => void copyText(generatedLink.url)}
              className="rounded-[14px] bg-[#D4AF37] text-black font-semibold text-xs px-4 py-2.5 inline-flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>
      )}

      {/* Create Form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-[24px] bg-[#101010] border border-[#282828] p-6 space-y-5">
          <h3 className="font-brand text-base text-[#F4D58A]">Create Employee Invitation</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Full Name *</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Employee full name"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Email Address *</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="employee@company.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Phone (optional)</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254 7XX XXX XXX"
                className={inputCls}
              />
            </div>
          </div>

          {/* Account Type Picker */}
          <div>
            <label className="block text-[11px] text-[#AAAAAA] mb-2">Employment Category *</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'staff_only', title: 'Staff Member Only', desc: 'Office, dispatch, warehouse, finance, support' },
                { id: 'driver_only', title: 'Driver Only', desc: 'Assigned trips, transit updates, POD & incidents' },
                { id: 'staff_and_driver', title: 'Staff + Driver (Combined)', desc: 'Single account with both workspaces' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategory(opt.id as EmploymentCategory)}
                  className={`rounded-[18px] border p-3.5 text-left transition-all ${
                    category === opt.id
                      ? 'bg-[#1D1607] border-[#D4AF37] text-white'
                      : 'bg-[#141414] border-[#282828] text-[#B5B5B5] hover:border-[#444444]'
                  }`}
                >
                  <p className="text-xs font-semibold text-[#F4D58A]">{opt.title}</p>
                  <p className="text-[11px] text-[#9A9A9A] mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Department *</label>
              <select
                value={department}
                onChange={(e) => handleDeptChange(e.target.value as Exclude<StaffDepartment, 'none'>)}
                className={inputCls}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Job Title</label>
              <input
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder={category === 'driver_only' ? 'Heavy Truck Driver' : 'Dispatch Coordinator'}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Employment Type</label>
              <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} className={inputCls}>
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Station Country</label>
              <select value={stationCountry} onChange={(e) => setStationCountry(e.target.value)} className={inputCls}>
                {OPERATING_COUNTRIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Permissions Matrix */}
          <div>
            <label className="block text-[11px] text-[#AAAAAA] mb-2">
              Assigned Permissions ({permissions.length} selected — employee cannot change these)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ALL_STAFF_PERMISSIONS.map((perm) => {
                const checked = permissions.includes(perm.id);
                return (
                  <label
                    key={perm.id}
                    className={`rounded-[14px] border px-3 py-2 flex items-center gap-2 text-[11px] cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#1D1607] border-[#D4AF37]/50 text-[#F4D58A]'
                        : 'bg-[#151515] border-[#292929] text-[#AAAAAA]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(perm.id)}
                      className="accent-[#D4AF37]"
                    />
                    <span>{perm.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">
                Assigned Responsibilities (one per line or comma-separated)
              </label>
              <textarea
                rows={3}
                value={responsibilitiesText}
                onChange={(e) => setResponsibilitiesText(e.target.value)}
                placeholder="Confirm daily bookings&#10;Coordinate Mombasa–Kampala departures"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Internal Admin Notes (hidden from employee)</label>
              <textarea
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Hiring reference, reporting manager, shift notes…"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Invitation Link Expiry</label>
              <select
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value))}
                className={inputCls}
              >
                <option value={24}>24 Hours</option>
                <option value={72}>3 Days (72 Hours)</option>
                <option value={168}>7 Days</option>
                <option value={336}>14 Days</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Initial Account Status</label>
              <select
                value={initialAccountStatus}
                onChange={(e) => setInitialAccountStatus(e.target.value as 'active' | 'pending')}
                className={inputCls}
              >
                <option value="active">Active immediately on registration</option>
                <option value="pending">Pending admin activation</option>
              </select>
            </div>
            {actor.role === 'super_admin' && (
              <div>
                <label className="block text-[11px] text-[#AAAAAA] mb-1">System Access Level</label>
                <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'staff')} className={inputCls}>
                  <option value="staff">Staff / Driver Workplace</option>
                  <option value="admin">Administrator (never Super Admin)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-[#C0C0C0]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sendViaEmail}
                onChange={(e) => setSendViaEmail(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              Send invitation email automatically via connected Gmail
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowEdit}
                onChange={(e) => setAllowEdit(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              Allow employee to adjust job title / station during registration
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-[16px] border border-[#2F2F2F] px-5 py-2.5 text-xs text-[#CCCCCC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black font-semibold text-xs px-6 py-2.5 inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {busy ? 'Creating Invitation…' : 'Create & Issue Invitation'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Table */}
      <div className="rounded-[24px] bg-[#101010] border border-[#242424] overflow-hidden">
        <div className="p-4 border-b border-[#222222] flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#777777] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invitations…"
              className="w-full rounded-full bg-[#171717] border border-[#2D2D2D] pl-9 pr-4 py-2 text-xs text-white placeholder-[#777777] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending', 'sent', 'accepted', 'revoked', 'failed'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`rounded-full px-3 py-1 text-[11px] capitalize border transition-colors ${
                  filterStatus === st
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                    : 'bg-[#171717] text-[#B5B5B5] border-[#2C2C2C]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-[#A0A0A0] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Category & Dept</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1E1E]">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#777777]">
                    No staff invitations found. Click “New Invitation” to onboard staff or drivers.
                  </td>
                </tr>
              )}
              {filtered.map((inv) => {
                const tone =
                  inv.status === 'accepted'
                    ? 'green'
                    : inv.status === 'sent' || inv.status === 'delivered' || inv.status === 'opened'
                    ? 'gold'
                    : inv.status === 'revoked' || inv.status === 'expired' || inv.status === 'failed'
                    ? 'red'
                    : 'amber';
                return (
                  <tr key={inv.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{inv.fullName}</p>
                      <p className="text-[11px] font-mono text-[#999999]">{inv.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#F4D58A] text-[11px]">
                        {formatEmploymentCategoryLabel(inv.employmentCategory)}
                      </p>
                      <p className="text-[11px] text-[#999999]">
                        {formatDepartmentLabel(inv.department)} · {inv.jobTitle}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#CCCCCC]">{inv.invitationCode}</td>
                    <td className="px-4 py-3">
                      <StatusPill label={inv.status.replace(/_/g, ' ')} tone={tone} />
                      {inv.deliveryError && (
                        <p className="text-[10px] text-red-400 mt-1 max-w-[180px] truncate" title={inv.deliveryError}>
                          {inv.deliveryError}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[#AAAAAA]">{formatTimestamp(inv.expiresAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {inv.status !== 'accepted' && inv.status !== 'revoked' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleResend(inv)}
                            title="Rotate link & resend"
                            className="rounded-[10px] border border-[#D4AF37]/40 bg-[#1B1508] text-[#F4D58A] p-1.5 hover:bg-[#2A210D]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleExtend(inv)}
                            title="Extend expiry +72h"
                            className="rounded-[10px] border border-white/15 bg-white/5 text-white p-1.5 hover:bg-white/10"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevoke(inv)}
                            title="Revoke invitation"
                            className="rounded-[10px] border border-red-500/30 bg-red-950/30 text-red-300 p-1.5 hover:bg-red-950/60"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-[#666666]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 2. Admin Staff Directory Panel (Full Employee Management + Dual Role Toggle)
// =============================================================================
export const AdminStaffDirectoryPanel: React.FC<{
  actor: UserAccount;
  staff: StaffRecord[];
  driverProfiles: DriverProfile[];
  onRefresh: () => Promise<void>;
}> = ({ actor, staff, driverProfiles, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [editDept, setEditDept] = useState<Exclude<StaffDepartment, 'none'>>('operations');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editType, setEditType] = useState('Full-Time');
  const [editCountry, setEditCountry] = useState('Kenya');
  const [editPermissions, setEditPermissions] = useState<string[]>([]);
  const [editResponsibilities, setEditResponsibilities] = useState('');
  const [editStatus, setEditStatus] = useState<StaffRecord['status']>('active');
  const [editNotes, setEditNotes] = useState('');
  const [banner, setBanner] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const driverByUid = useMemo(() => {
    const map = new Map<string, DriverProfile>();
    for (const dp of driverProfiles) {
      map.set(dp.uid, dp);
    }
    return map;
  }, [driverProfiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (deptFilter !== 'all' && s.department !== deptFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.employeeCode.toLowerCase().includes(q) ||
        (s.jobTitle || s.roleTitle || '').toLowerCase().includes(q)
      );
    });
  }, [staff, search, deptFilter]);

  const openEdit = (s: StaffRecord) => {
    setEditing(s);
    setEditDept((s.department as Exclude<StaffDepartment, 'none'>) || 'operations');
    setEditJobTitle(s.jobTitle || s.roleTitle || '');
    setEditType(s.employmentType || 'Full-Time');
    setEditCountry(s.stationCountry || 'Kenya');
    setEditPermissions(s.permissions || []);
    setEditResponsibilities((s.responsibilities || []).join('\n'));
    setEditStatus(s.status);
    setEditNotes(s.internalNotes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setBanner(null);
    try {
      await updateStaffProfileAndAccess(actor, editing, {
        department: editDept,
        jobTitle: editJobTitle.trim(),
        employmentType: editType,
        stationCountry: editCountry,
        permissions: editPermissions,
        responsibilities: editResponsibilities
          .split(/\n|,/)
          .map((x) => x.trim())
          .filter(Boolean),
        status: editStatus,
        internalNotes: editNotes.trim(),
      });
      setBanner({ tone: 'green', text: `Updated ${editing.fullName}'s profile and permissions.` });
      setEditing(null);
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to save employee changes.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDriver = async (s: StaffRecord) => {
    setBusy(true);
    setBanner(null);
    try {
      const next = !s.driverEnabled;
      await toggleEmployeeDriverRole(actor, s, next);
      setBanner({
        tone: 'green',
        text: next
          ? `Driver role enabled on ${s.fullName}'s unified account. Complete driver verification before dispatch.`
          : `Driver role disabled on ${s.fullName}'s account.`,
      });
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to toggle Driver role.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSendPasswordReset = async (s: StaffRecord) => {
    try {
      await sendPasswordResetEmail(auth, s.email);
      setBanner({ tone: 'green', text: `Password reset email sent to ${s.email}.` });
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to send password reset email.' });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-brand text-xl text-[#F4D58A]">Employee & Staff Directory</h2>
        <p className="text-xs text-[#A5A5A5]">
          Manage departments, permissions, dual Staff + Driver access (without duplicate accounts), suspension, archiving, and password resets.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-[18px] border px-4 py-3 text-xs ${
            banner.tone === 'green'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/40 border-red-500/40 text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="rounded-[24px] bg-[#101010] border border-[#242424] overflow-hidden">
        <div className="p-4 border-b border-[#222222] flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#777777] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, code…"
              className="w-full rounded-full bg-[#171717] border border-[#2D2D2D] pl-9 pr-4 py-2 text-xs text-white placeholder-[#777777] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-full bg-[#171717] border border-[#2D2D2D] px-4 py-2 text-xs text-white"
          >
            <option value="all">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-[#A0A0A0] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department & Title</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Driver Verification</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1E1E]">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#777777]">
                    No employee records yet. Invite your first team member from Staff Invitations.
                  </td>
                </tr>
              )}
              {filtered.map((s) => {
                const dp = s.uid ? driverByUid.get(s.uid) : undefined;
                const statusTone =
                  s.status === 'active' ? 'green' : s.status === 'suspended' ? 'red' : s.status === 'archived' ? 'gray' : 'amber';
                return (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {s.photoUrl ? (
                          <img src={s.photoUrl} alt={s.fullName} className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/40" />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#24160A] border border-[#D4AF37]/30 flex items-center justify-center font-semibold text-[#F4D58A]">
                            {s.fullName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-white">{s.fullName}</p>
                          <p className="text-[11px] font-mono text-[#999999]">{s.employeeCode} · {s.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-white">{formatDepartmentLabel(s.department)}</p>
                      <p className="text-[11px] text-[#999999]">{s.jobTitle || s.roleTitle || '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <StatusPill label={s.employmentCategory === 'driver_only' ? 'Driver' : 'Staff'} tone="gold" />
                        {s.driverEnabled && s.employmentCategory !== 'driver_only' && (
                          <StatusPill label="+ Driver" tone="green" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {dp ? (
                        <StatusPill
                          label={dp.verificationStatus}
                          tone={
                            dp.verificationStatus === 'Approved'
                              ? 'green'
                              : dp.verificationStatus === 'Pending Verification' || dp.verificationStatus === 'Under Review'
                              ? 'amber'
                              : 'red'
                          }
                        />
                      ) : (
                        <span className="text-[11px] text-[#666666]">Not a driver</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={s.status.replace(/_/g, ' ')} tone={statusTone} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          title="Edit employee profile & permissions"
                          className="rounded-[10px] border border-[#D4AF37]/40 bg-[#1B1508] text-[#F4D58A] p-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {s.uid && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleDriver(s)}
                            title={s.driverEnabled ? 'Disable Driver role' : 'Enable Driver role (same account)'}
                            className={`rounded-[10px] border p-1.5 ${
                              s.driverEnabled
                                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                                : 'border-white/15 bg-white/5 text-[#CCCCCC]'
                            }`}
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSendPasswordReset(s)}
                          title="Send password reset email"
                          className="rounded-[10px] border border-white/15 bg-white/5 text-[#CCCCCC] p-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[26px] bg-[#111111] border border-[#D4AF37]/30 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-brand text-lg text-[#F4D58A]">Edit Employee: {editing.fullName}</h3>
                <p className="text-[11px] font-mono text-[#999999]">{editing.email}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="text-[#999999] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#AAAAAA] mb-1">Department</label>
                <select
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value as Exclude<StaffDepartment, 'none'>)}
                  className={inputCls}
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#AAAAAA] mb-1">Job Title</label>
                <input value={editJobTitle} onChange={(e) => setEditJobTitle(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-[11px] text-[#AAAAAA] mb-1">Employment Type</label>
                <select value={editType} onChange={(e) => setEditType(e.target.value)} className={inputCls}>
                  {EMPLOYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#AAAAAA] mb-1">Account Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as StaffRecord['status'])}
                  className={inputCls}
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended (blocks login)</option>
                  <option value="archived">Archived (preserves history)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-2">Permissions</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_STAFF_PERMISSIONS.map((perm) => (
                  <label
                    key={perm.id}
                    className="rounded-[12px] bg-[#161616] border border-[#2A2A2A] px-3 py-2 flex items-center gap-2 text-[11px] text-[#CCCCCC]"
                  >
                    <input
                      type="checkbox"
                      checked={editPermissions.includes(perm.id)}
                      onChange={() =>
                        setEditPermissions((prev) =>
                          prev.includes(perm.id) ? prev.filter((p) => p !== perm.id) : [...prev, perm.id]
                        )
                      }
                      className="accent-[#D4AF37]"
                    />
                    {perm.label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Responsibilities</label>
              <textarea
                rows={2}
                value={editResponsibilities}
                onChange={(e) => setEditResponsibilities(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Internal Admin Notes</label>
              <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className={inputCls} />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-[14px] border border-[#2E2E2E] px-4 py-2 text-xs text-[#CCCCCC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-[14px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black font-semibold text-xs px-5 py-2"
              >
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// 3. Admin Driver Verification & Incidents Panel
// =============================================================================
export const AdminDriverVerificationPanel: React.FC<{
  actor: UserAccount;
  driverProfiles: DriverProfile[];
  incidents: IncidentReport[];
  onRefresh: () => Promise<void>;
}> = ({ actor, driverProfiles, incidents, onRefresh }) => {
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<DriverProfile | null>(null);
  const [notes, setNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<{ name: string; url: string; mime?: string } | null>(null);
  const [banner, setBanner] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const openProtectedDoc = async (fileName: string, fileUrl: string) => {
    try {
      if (fileUrl.startsWith('/api/uploads/file')) {
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch(fileUrl, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!res.ok) throw new Error('Unable to load protected document.');
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        setPreviewDoc({ name: fileName, url: objUrl, mime: blob.type });
      } else {
        setPreviewDoc({ name: fileName, url: fileUrl });
      }
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Unable to preview document.' });
    }
  };

  const closePreview = () => {
    if (previewDoc?.url.startsWith('blob:')) URL.revokeObjectURL(previewDoc.url);
    setPreviewDoc(null);
  };

  const handleDecision = async (profile: DriverProfile, decision: DriverVerificationStatus) => {
    if (decision === 'Approved') {
      const expiryMs = profile.licenceExpiry ? new Date(profile.licenceExpiry).getTime() : 0;
      if (!profile.licenceNumber || profile.licenceNumber === 'PENDING' || !expiryMs || expiryMs < Date.now()) {
        setBanner({
          tone: 'red',
          text: 'Cannot approve driver: a valid, unexpired driving licence number and expiry date are required.',
        });
        return;
      }
    }
    setBusy(true);
    setBanner(null);
    try {
      await verifyDriverProfile(actor, profile, decision, notes.trim());
      setBanner({ tone: 'green', text: `${profile.fullName} marked as "${decision}".` });
      setSelected(null);
      setNotes('');
      await onRefresh();
    } catch (err) {
      setBanner({ tone: 'red', text: err instanceof Error ? err.message : 'Verification update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const filtered = driverProfiles.filter((d) => filter === 'all' || d.verificationStatus === filter);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-brand text-xl text-[#F4D58A]">Driver Verification & Compliance Queue</h2>
        <p className="text-xs text-[#A5A5A5]">
          Review licences, verification documents, and expiry dates. Only Approved drivers with unexpired licences can be assigned deliveries.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-[18px] border px-4 py-3 text-xs ${
            banner.tone === 'green'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/40 border-red-500/40 text-red-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {['all', 'Pending Verification', 'Under Review', 'Approved', 'Rejected', 'Suspended'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-full px-3.5 py-1.5 text-[11px] border ${
              filter === st
                ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                : 'bg-[#151515] text-[#BDBDBD] border-[#2C2C2C]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.length === 0 && (
          <div className="lg:col-span-2 rounded-[22px] bg-[#101010] border border-[#242424] p-10 text-center text-xs text-[#777777]">
            No driver profiles match this filter.
          </div>
        )}
        {filtered.map((dp) => {
          const isExpired = dp.licenceExpiry ? new Date(dp.licenceExpiry).getTime() < Date.now() : true;
          const daysLeft = dp.licenceExpiry
            ? Math.ceil((new Date(dp.licenceExpiry).getTime() - Date.now()) / (1000 * 3600 * 24))
            : -1;
          return (
            <div key={dp.id} className="rounded-[22px] bg-[#101010] border border-[#262626] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-sm text-white">{dp.fullName}</h3>
                  <p className="text-[11px] font-mono text-[#999999]">{dp.email} · {dp.phone || 'No phone'}</p>
                </div>
                <StatusPill
                  label={dp.verificationStatus}
                  tone={
                    dp.verificationStatus === 'Approved'
                      ? 'green'
                      : dp.verificationStatus === 'Pending Verification' || dp.verificationStatus === 'Under Review'
                      ? 'amber'
                      : 'red'
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <div className="rounded-[14px] bg-[#161616] p-2.5">
                  <span className="text-[#888888] block">Licence</span>
                  <span className="font-mono text-white">{dp.licenceNumber}</span>
                </div>
                <div className="rounded-[14px] bg-[#161616] p-2.5">
                  <span className="text-[#888888] block">Class & Expiry</span>
                  <span className={isExpired ? 'text-red-400 font-semibold' : daysLeft <= 30 ? 'text-amber-300' : 'text-emerald-300'}>
                    {dp.licenceExpiry || 'Missing'} {isExpired ? '(Expired)' : daysLeft <= 30 ? `(${daysLeft}d left)` : ''}
                  </span>
                </div>
                <div className="rounded-[14px] bg-[#161616] p-2.5">
                  <span className="text-[#888888] block">Availability</span>
                  <span className="text-[#F4D58A]">{dp.availability}</span>
                </div>
                <div className="rounded-[14px] bg-[#161616] p-2.5">
                  <span className="text-[#888888] block">Assigned Vehicle</span>
                  <span className="text-white">{dp.assignedVehiclePlate || 'Unassigned'}</span>
                </div>
              </div>

              {(dp.documents || []).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {dp.documents.map((docItem) => (
                    <button
                      key={docItem.fileId}
                      type="button"
                      onClick={() => void openProtectedDoc(docItem.fileName, docItem.fileUrl)}
                      className="rounded-full bg-[#1C1609] border border-[#D4AF37]/30 px-3 py-1 text-[10px] text-[#F4D58A] inline-flex items-center gap-1 hover:bg-[#2B220E]"
                    >
                      <Eye className="w-3 h-3" /> {docItem.docType.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-amber-300/80">No verification documents uploaded yet.</p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelected(dp);
                    setNotes(dp.verificationNotes || '');
                  }}
                  className="rounded-[14px] bg-[#D4AF37] text-black font-semibold text-xs px-4 py-2 inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Review & Decide
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Driver Incident Reports Queue */}
      <div className="rounded-[24px] bg-[#101010] border border-[#242424] overflow-hidden">
        <div className="p-4 border-b border-[#222222]">
          <h3 className="font-brand text-sm text-[#F4D58A]">Driver Delays, Breakdowns & Incident Reports</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-[#A0A0A0] uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Tracking</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Type & Location</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E1E1E]">
              {incidents.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#777777]">
                    No incident reports submitted.
                  </td>
                </tr>
              )}
              {incidents.map((inc) => (
                <tr key={inc.id}>
                  <td className="px-4 py-3 font-mono text-[#F4D58A]">{inc.trackingNumber}</td>
                  <td className="px-4 py-3 text-white">{inc.reporterName}</td>
                  <td className="px-4 py-3">
                    <p className="text-white">{inc.incidentType} · {inc.location}</p>
                    <p className="text-[11px] text-[#999999] max-w-xs truncate">{inc.description}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill
                      label={inc.status}
                      tone={inc.status === 'Resolved' ? 'green' : inc.status === 'Open' ? 'red' : 'amber'}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {inc.status !== 'Resolved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!inc.id) return;
                          await updateIncidentStatus(actor, inc.id, 'Resolved', 'Resolved by dispatch/admin');
                          await onRefresh();
                        }}
                        className="rounded-[12px] border border-emerald-500/40 bg-emerald-950/30 text-emerald-300 px-3 py-1 text-[11px]"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Decision Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-[26px] bg-[#111111] border border-[#D4AF37]/30 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-brand text-base text-[#F4D58A]">Verify Driver: {selected.fullName}</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-[#999999] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs text-[#C0C0C0] space-y-1">
              <p>Licence: <span className="font-mono text-white">{selected.licenceNumber}</span> ({selected.licenceClass})</p>
              <p>Expiry: <span className="text-white">{selected.licenceExpiry}</span></p>
            </div>
            <div>
              <label className="block text-[11px] text-[#AAAAAA] mb-1">Verification Notes</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document verification remarks or reason for rejection/suspension…"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecision(selected, 'Approved')}
                className="rounded-[14px] bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs py-2.5 inline-flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Driver
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecision(selected, 'Under Review')}
                className="rounded-[14px] bg-amber-600/80 hover:bg-amber-600 text-white font-semibold text-xs py-2.5"
              >
                Mark Under Review
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecision(selected, 'Rejected')}
                className="rounded-[14px] bg-red-700/80 hover:bg-red-700 text-white font-semibold text-xs py-2.5 inline-flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-3.5 h-3.5" /> Reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDecision(selected, 'Suspended')}
                className="rounded-[14px] border border-red-500/40 bg-red-950/40 text-red-200 font-semibold text-xs py-2.5"
              >
                Suspend Driver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Protected Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-[26px] bg-[#111111] border border-[#D4AF37]/40 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-[#F4D58A]">
                <FileText className="w-4 h-4" />
                <span>{previewDoc.name}</span>
              </div>
              <button type="button" onClick={closePreview} className="text-[#AAAAAA] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-[380px] overflow-auto rounded-[18px] bg-black border border-[#242424] flex items-center justify-center">
              {previewDoc.mime?.includes('pdf') || previewDoc.name.toLowerCase().endsWith('.pdf') ? (
                <iframe src={previewDoc.url} title={previewDoc.name} className="w-full h-[65vh]" />
              ) : (
                <img src={previewDoc.url} alt={previewDoc.name} className="max-h-[65vh] object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =============================================================================
// 4. Admin Departments & Default Permissions Panel
// =============================================================================
export const AdminDepartmentsPanel: React.FC<{
  actor: UserAccount;
  departments: DepartmentRecord[];
  onRefresh: () => Promise<void>;
}> = ({ actor, departments, onRefresh }) => {
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const handleSeed = async () => {
    setBusy(true);
    setBanner(null);
    try {
      await seedDefaultDepartments(actor);
      setBanner('Initialized all 10 standard Kirenga departments and default permissions.');
      await onRefresh();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to seed departments.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const id = newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
      await saveDepartment(actor, {
        id,
        code: id.toUpperCase().slice(0, 12),
        name: newName.trim(),
        description: newDesc.trim() || 'Custom Kirenga operational department',
        defaultPermissions: ['shipments.view'],
        jobTitles: [],
        active: true,
      });
      setNewName('');
      setNewDesc('');
      setBanner('Department saved.');
      await onRefresh();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : 'Unable to save department.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-brand text-xl text-[#F4D58A]">Departments & Default Permissions</h2>
          <p className="text-xs text-[#A5A5A5]">
            Configure department templates used when inviting staff and drivers.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSeed()}
          className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black font-semibold text-xs px-4 py-2.5 inline-flex items-center gap-2"
        >
          <Building2 className="w-4 h-4" /> Initialize Standard Departments
        </button>
      </div>

      {banner && (
        <div className="rounded-[16px] bg-emerald-950/40 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200">
          {banner}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(departments.length > 0
          ? departments
          : DEPARTMENTS.map((d) => ({
              id: d.id,
              code: d.id.toUpperCase(),
              name: d.label,
              description: d.scope,
              defaultPermissions: DEFAULT_DEPARTMENT_PERMISSIONS[d.id] || [],
              jobTitles: [],
              active: true,
            }))
        ).map((dept) => (
          <div key={dept.id} className="rounded-[22px] bg-[#101010] border border-[#252525] p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-white">{dept.name}</h3>
              <StatusPill label={dept.active ? 'Active' : 'Inactive'} tone={dept.active ? 'green' : 'gray'} />
            </div>
            <p className="text-xs text-[#999999]">{dept.description}</p>
            <div className="flex flex-wrap gap-1 pt-1">
              {(dept.defaultPermissions || []).map((p) => (
                <span key={p} className="rounded-full bg-[#1C1609] border border-[#D4AF37]/25 px-2 py-0.5 text-[10px] text-[#F4D58A]">
                  {p}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {actor.role === 'super_admin' && (
        <form onSubmit={handleAdd} className="rounded-[22px] bg-[#101010] border border-[#252525] p-5 space-y-3">
          <h3 className="font-brand text-sm text-[#F4D58A] inline-flex items-center gap-2">
            <Plus className="w-4 h-4" /> Add Custom Department
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Department name"
              className={inputCls}
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Scope / description"
              className={inputCls}
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-[14px] bg-[#D4AF37] text-black font-semibold text-xs px-4 py-2.5"
            >
              Save Department
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
