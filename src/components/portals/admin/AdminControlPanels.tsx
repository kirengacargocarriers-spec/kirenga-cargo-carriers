import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { DEPARTMENTS, formatTimestamp } from '../../../lib/constants';
import {
  createUserInvite,
  saveIntegrationSettings,
  saveWebsiteSettings,
  updateTestimonialApproval,
  updateTicketStatus,
  updateUserAccess,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import type {
  AuditLog,
  IntegrationSettings,
  StaffDepartment,
  SupportTicket,
  Testimonial,
  UserAccount,
  UserInvite,
  UserRole,
  WebsiteSettings,
} from '../../../types';
import { FileUploader } from '../../shared/FileUploader';
import { StatusText } from '../../shared/StatusText';

export const AdminStaffPanel: React.FC<{
  actor: UserAccount;
  users: UserAccount[];
  invites: UserInvite[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, users, invites, onChanged, onNotify }) => {
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'staff' | 'customer'>('staff');
  const [inviteDept, setInviteDept] = useState<StaffDepartment>('operations');

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await createUserInvite(actor, inviteEmail, inviteName, inviteRole, inviteRole === 'customer' ? 'none' : inviteDept);
            onNotify(`Invitation created for ${inviteEmail}. When they sign in with this verified email, their role applies automatically.`);
            setInviteEmail('');
            setInviteName('');
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#07111F]">Invite Staff or Administrator</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Full name" value={inviteName} onChange={(e) => setInviteName(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <input required type="email" placeholder="Verified email address" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'admin' | 'staff' | 'customer')} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            <option value="staff">Staff</option>
            <option value="admin">Administrator</option>
            <option value="customer">Customer</option>
          </select>
          <select
            value={inviteDept}
            disabled={inviteRole === 'customer'}
            onChange={(e) => setInviteDept(e.target.value as StaffDepartment)}
            className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white disabled:opacity-50"
          >
            {DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </div>
        <button type="submit" className="px-5 py-2 bg-[#07111F] text-white text-sm font-semibold rounded-md">
          Issue invitation
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#07111F]">Active Accounts ({users.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {users.map((u) => {
                const locked = u.role === 'super_admin' && actor.role !== 'super_admin';
                return (
                  <tr key={u.uid}>
                    <td className="px-5 py-3 font-medium">{u.displayName}</td>
                    <td className="px-5 py-3 font-mono text-xs">{u.email}</td>
                    <td className="px-5 py-3">
                      <select
                        disabled={locked || u.uid === actor.uid}
                        value={u.role}
                        onChange={async (e) => {
                          await updateUserAccess(actor, u, { role: e.target.value as UserRole, department: u.department, status: u.status });
                          await onChanged();
                        }}
                        className="px-2 py-1 border border-slate-300 rounded text-xs bg-white disabled:opacity-50"
                      >
                        {actor.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                        <option value="admin">Admin</option>
                        <option value="staff">Staff</option>
                        <option value="customer">Customer</option>
                      </select>
                    </td>
                    <td className="px-5 py-3">
                      <select
                        disabled={locked}
                        value={u.department}
                        onChange={async (e) => {
                          await updateUserAccess(actor, u, { role: u.role, department: e.target.value as StaffDepartment, status: u.status });
                          await onChanged();
                        }}
                        className="px-2 py-1 border border-slate-300 rounded text-xs bg-white disabled:opacity-50"
                      >
                        <option value="none">None</option>
                        {DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                      </select>
                    </td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        disabled={locked || u.uid === actor.uid}
                        onClick={async () => {
                          await updateUserAccess(actor, u, {
                            role: u.role,
                            department: u.department,
                            status: u.status === 'active' ? 'suspended' : 'active',
                          });
                          await onChanged();
                        }}
                        className="hover:underline disabled:opacity-50"
                      >
                        <StatusText value={u.status} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {invites.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-[#07111F]">Issued Invitations ({invites.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Assigned Role</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 font-mono text-xs">{inv.email}</td>
                    <td className="px-5 py-3 capitalize">{inv.role}</td>
                    <td className="px-5 py-3 capitalize">{inv.department.replace('_', ' ')}</td>
                    <td className="px-5 py-3"><StatusText value={inv.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminContentSettingsPanel: React.FC<{
  actor: UserAccount;
  settings: WebsiteSettings;
  testimonials: Testimonial[];
  onSaved: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, settings, testimonials, onSaved, onNotify }) => {
  const [form, setForm] = useState<WebsiteSettings>(settings);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await saveWebsiteSettings(actor, form);
            onNotify('Website content and branding updated.');
            await onSaved();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          } finally {
            setBusy(false);
          }
        }}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#07111F]">Branding, Homepage &amp; Legal Policies</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company name</label>
            <input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact email</label>
            <input required type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact telephone</label>
            <input value={form.contactPhone || ''} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Headquarters address</label>
            <input value={form.headquartersAddress || ''} onChange={(e) => setForm({ ...form, headquartersAddress: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Hero headline</label>
          <input value={form.heroHeadline || ''} onChange={(e) => setForm({ ...form, heroHeadline: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Hero subtext</label>
          <textarea rows={2} value={form.heroSubtext || ''} onChange={(e) => setForm({ ...form, heroSubtext: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FileUploader
            category="branding_logo"
            label="Company logo"
            helperText="PNG, JPG, WEBP, or GIF logo image."
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxMb={5}
            dark={false}
            compact
            currentUrl={form.logoUrl}
            entityType="settings"
            entityId="website"
            onUploaded={(meta) => {
              setForm((prev) => ({ ...prev, logoUrl: meta.fileUrl }));
              onNotify('Logo uploaded to Vercel Blob. Click Save website settings to publish.');
            }}
            onDeleted={() => setForm((prev) => ({ ...prev, logoUrl: '' }))}
          />
          <FileUploader
            category="branding_banner"
            label="Homepage hero banner"
            helperText="Wide high-resolution hero image (PNG, JPG, WEBP)."
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxMb={8}
            dark={false}
            compact
            currentUrl={form.heroBannerUrl}
            entityType="settings"
            entityId="website"
            onUploaded={(meta) => {
              setForm((prev) => ({ ...prev, heroBannerUrl: meta.fileUrl }));
              onNotify('Hero banner uploaded to Vercel Blob. Click Save website settings to publish.');
            }}
            onDeleted={() => setForm((prev) => ({ ...prev, heroBannerUrl: '' }))}
          />
        </div>
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <FileUploader
            category="branding_banner"
            label="Website gallery photographs"
            helperText="Upload fleet, warehouse, and corridor photos to display on the public website."
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxMb={8}
            dark={false}
            compact
            entityType="gallery"
            entityId="website"
            onUploaded={(meta) => {
              setForm((prev) => ({
                ...prev,
                galleryUrls: [...(prev.galleryUrls || []), meta.fileUrl],
              }));
              onNotify('Gallery photo uploaded. Click Save website settings to publish.');
            }}
          />
          {form.galleryUrls && form.galleryUrls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {form.galleryUrls.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative group rounded-[16px] overflow-hidden border border-slate-200">
                  <img src={url} alt={`Gallery ${idx + 1}`} className="w-full h-24 object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        galleryUrls: (prev.galleryUrls || []).filter((_, i) => i !== idx),
                      }))
                    }
                    className="absolute top-1.5 right-1.5 rounded-full bg-black/70 p-1.5 text-white hover:bg-red-600 transition"
                    aria-label="Remove gallery photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Terms of Service</label>
          <textarea rows={3} value={form.termsText || ''} onChange={(e) => setForm({ ...form, termsText: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Privacy Policy</label>
          <textarea rows={3} value={form.privacyText || ''} onChange={(e) => setForm({ ...form, privacyText: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Shipping Policy</label>
          <textarea rows={3} value={form.shippingPolicyText || ''} onChange={(e) => setForm({ ...form, shippingPolicyText: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <button type="submit" disabled={busy} className="px-5 py-2 bg-[#07111F] text-white text-sm font-semibold rounded-md">
          {busy ? 'Saving…' : 'Save website settings'}
        </button>
      </form>

      {testimonials.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-4">
            <h3 className="text-sm font-bold text-[#07111F]">Customer Testimonials Moderation</h3>
          </div>
          {testimonials.map((t) => (
            <div key={t.id} className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-slate-700">“{t.quote}”</p>
                <p className="text-xs text-slate-500 mt-1">{t.authorName}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!t.id) return;
                  await updateTestimonialApproval(actor, t.id, !t.approved);
                  await onSaved();
                }}
                className="text-xs font-semibold text-[#0369A1] hover:underline whitespace-nowrap"
              >
                {t.approved ? 'Unpublish' : 'Approve'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminIntegrationsPanel: React.FC<{
  actor: UserAccount;
  initial: IntegrationSettings;
  onNotify: (msg: string, isErr?: boolean) => void;
  onOpenGmail?: () => void;
}> = ({ actor, initial, onNotify, onOpenGmail }) => {
  const [form, setForm] = useState<IntegrationSettings>(initial);
  const { gmailAccessToken, gmailAccountEmail } = useAuth();

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await saveIntegrationSettings(actor, form);
          onNotify('Integration settings saved. Remember to configure provider secrets exclusively as server environment variables.');
        } catch (err) {
          onNotify(getFriendlyErrorMessage(err), true);
        }
      }}
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
    >
      <div>
        <h2 className="text-sm font-bold text-[#07111F]">External Provider Configuration</h2>
        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
          API secrets, consumer keys, and passkeys are never stored in browser code or Firestore. Configure secrets strictly in server-side environment variables when activating M-Pesa Daraja, Email/SMTP, WhatsApp Business API, or GPS tracking feeds.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[#07111F]">M-Pesa Daraja API</h3>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={form.mpesaEnabled} onChange={(e) => setForm({ ...form, mpesaEnabled: e.target.checked })} />
            <span>Enable M-Pesa integration (requires server Daraja credentials)</span>
          </label>
          <input placeholder="Paybill / Till Shortcode" value={form.mpesaShortcode || ''} onChange={(e) => setForm({ ...form, mpesaShortcode: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-mono" />
          <p className="text-[11px] text-slate-500">Required server env vars: MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY</p>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[#07111F]">Email Notifications (Gmail OAuth)</h3>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {gmailAccessToken
              ? `Connected in this session as ${gmailAccountEmail || 'authenticated Google account'}. Access tokens stay strictly in memory.`
              : 'Not connected in this session. Authorize Google access in Email (Gmail) to send live cargo emails and manage inbox messages.'}
          </p>
          {onOpenGmail && (
            <button
              type="button"
              onClick={onOpenGmail}
              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-md text-xs font-semibold text-[#0369A1]"
            >
              {gmailAccessToken ? 'Open Email (Gmail)' : 'Connect Gmail'}
            </button>
          )}
          <input placeholder="Optional fallback provider (e.g. Resend / SMTP)" value={form.emailProviderName || ''} onChange={(e) => setForm({ ...form, emailProviderName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs" />
          <input placeholder="Default sender address" value={form.emailFromAddress || ''} onChange={(e) => setForm({ ...form, emailFromAddress: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-mono" />
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[#07111F]">WhatsApp Business API</h3>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={form.whatsappEnabled} onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })} />
            <span>Enable WhatsApp alerts (requires Meta Cloud API token)</span>
          </label>
          <input placeholder="WhatsApp Phone Number ID" value={form.whatsappPhoneId || ''} onChange={(e) => setForm({ ...form, whatsappPhoneId: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-mono" />
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-bold text-[#07111F]">Vehicle GPS Feed</h3>
          <input placeholder="GPS provider name" value={form.gpsFeedProvider || ''} onChange={(e) => setForm({ ...form, gpsFeedProvider: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs" />
          <input placeholder="HTTPS telemetry endpoint" value={form.gpsFeedEndpoint || ''} onChange={(e) => setForm({ ...form, gpsFeedEndpoint: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-mono" />
          <p className="text-[11px] text-slate-500">Without an active feed, shipments strictly show verified operational checkpoints.</p>
        </div>
      </div>

      <button type="submit" className="px-5 py-2 bg-[#07111F] text-white text-sm font-semibold rounded-md">
        Save configuration
      </button>
    </form>
  );
};

export const AdminSupportPanel: React.FC<{
  actor: UserAccount;
  tickets: SupportTicket[];
  onChanged: () => Promise<void>;
  onReplyEmail?: (ticket: SupportTicket) => void;
}> = ({ actor, tickets, onChanged, onReplyEmail }) => (
  <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
    {tickets.length === 0 ? (
      <div className="p-8 text-sm text-slate-600">No support tickets submitted yet.</div>
    ) : (
      tickets.map((t) => (
        <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">{t.ticketNumber} · {t.customerName} ({t.customerEmail})</p>
            <h3 className="text-sm font-bold text-[#07111F] mt-0.5">{t.subject}</h3>
            <p className="text-xs text-slate-600 mt-1">{t.message}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onReplyEmail && t.customerEmail && (
              <button
                type="button"
                onClick={() => onReplyEmail(t)}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-md text-xs font-semibold text-[#0369A1]"
              >
                Reply via Gmail
              </button>
            )}
            <select
              value={t.status}
              onChange={async (e) => {
                if (!t.id) return;
                await updateTicketStatus(actor, t.id, e.target.value as SupportTicket['status']);
                await onChanged();
              }}
              className="px-3 py-1.5 border border-slate-300 rounded-md text-xs bg-white shrink-0"
            >
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        </div>
      ))
    )}
  </div>
);

export const AdminAuditLogsPanel: React.FC<{ logs: AuditLog[] }> = ({ logs }) => (
  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
    <div className="px-5 py-4 border-b border-slate-200">
      <h2 className="text-sm font-bold text-[#07111F]">Immutable Security &amp; Audit Logs</h2>
      <p className="text-xs text-slate-500 mt-0.5">Append-only record. Logs cannot be modified or deleted from client applications.</p>
    </div>
    {logs.length === 0 ? (
      <div className="p-8 text-sm text-slate-600">No audit logs recorded yet.</div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-5 py-3">Timestamp</th>
              <th className="px-5 py-3">Actor</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{formatTimestamp(l.createdAt)}</td>
                <td className="px-5 py-3 font-mono text-xs">{l.actorEmail}</td>
                <td className="px-5 py-3 text-xs font-semibold text-[#07111F]">{l.action}</td>
                <td className="px-5 py-3 text-xs text-slate-600">{l.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
);
