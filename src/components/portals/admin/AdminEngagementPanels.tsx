import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  EyeOff,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Send,
  Star,
  Trash2,
  UserCheck,
  UserMinus,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { downloadCsv, formatTimestamp } from '../../../lib/constants';
import {
  deleteCustomerReview,
  deleteNewsletterSubscriber,
  moderateCustomerReview,
  recordNewsletterCampaign,
  recordNewsletterDeliveryLog,
  updateSubscriberStatus,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import { sendGmailMessage } from '../../../lib/gmailService';
import type {
  CustomerReview,
  NewsletterCampaign,
  NewsletterDeliveryLog,
  NewsletterSubscriber,
  ReviewStatus,
  UserAccount,
} from '../../../types';
import { StatusText } from '../../shared/StatusText';

// -----------------------------------------------------------------------------
// Customer Reviews Moderation Panel
// -----------------------------------------------------------------------------
export const AdminReviewsPanel: React.FC<{
  actor: UserAccount;
  reviews: CustomerReview[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, reviews, onChanged, onNotify }) => {
  const [filter, setFilter] = useState<'all' | ReviewStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CustomerReview | null>(null);

  const counts = useMemo(
    () => ({
      all: reviews.length,
      pending: reviews.filter((r) => r.status === 'pending').length,
      approved: reviews.filter((r) => r.status === 'approved').length,
      rejected: reviews.filter((r) => r.status === 'rejected').length,
      hidden: reviews.filter((r) => r.status === 'hidden').length,
    }),
    [reviews]
  );

  const filtered = filter === 'all' ? reviews : reviews.filter((r) => r.status === filter);

  async function handleModerate(review: CustomerReview, status: ReviewStatus) {
    if (!review.id) return;
    setBusyId(review.id);
    try {
      await moderateCustomerReview(actor, review.id, status);
      onNotify(`Review by ${review.reviewerName} marked as ${status}.`);
      await onChanged();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), true);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete?.id) return;
    setBusyId(pendingDelete.id);
    try {
      await deleteCustomerReview(actor, pendingDelete.id);
      onNotify(`Deleted review by ${pendingDelete.reviewerName}.`);
      setPendingDelete(null);
      await onChanged();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Reviews', value: counts.all, tone: 'text-[#080808]' },
          { label: 'Pending Moderation', value: counts.pending, tone: 'text-amber-700' },
          { label: 'Live on Homepage', value: counts.approved, tone: 'text-emerald-700' },
          { label: 'Rejected / Hidden', value: counts.rejected + counts.hidden, tone: 'text-[#650F12]' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-sm"
          >
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className={`text-2xl font-mono font-semibold tabular-nums mt-1 ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'pending', 'approved', 'rejected', 'hidden'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
              filter === status
                ? 'bg-[#080808] text-[#F4D58A]'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-[#D4AF37]'
            }`}
          >
            {status} ({counts[status]})
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-[22px] border border-slate-200/80 bg-white p-8 text-sm text-slate-500">
            No customer reviews in this category yet.
          </div>
        ) : (
          filtered.map((rev) => {
            const busy = busyId === rev.id;
            return (
              <div
                key={rev.id}
                className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-bold text-[#080808]">{rev.reviewerName}</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={13}
                          className={s <= rev.rating ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-slate-200'}
                        />
                      ))}
                    </div>
                    <StatusText value={rev.status} />
                    <span className="text-[11px] font-mono text-slate-400">
                      {formatTimestamp(rev.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">“{rev.reviewText}”</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {rev.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(rev, 'approved')}
                      className="inline-flex items-center gap-1 rounded-[14px] bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 size={13} /> Approve
                    </button>
                  )}
                  {rev.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(rev, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-[14px] bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200 disabled:opacity-50"
                    >
                      <XCircle size={13} /> Reject
                    </button>
                  )}
                  {rev.status !== 'hidden' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleModerate(rev, 'hidden')}
                      className="inline-flex items-center gap-1 rounded-[14px] bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                    >
                      <EyeOff size={13} /> Hide
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPendingDelete(rev)}
                    className="inline-flex items-center gap-1 rounded-[14px] border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {pendingDelete && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[24px] border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-brand text-base font-bold text-[#080808]">Delete Review Permanently?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will remove the review submitted by <span className="font-semibold text-[#080808]">{pendingDelete.reviewerName}</span> from Firestore. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-[14px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(busyId)}
                className="rounded-[14px] bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// -----------------------------------------------------------------------------
// Newsletter & Subscribers Management Panel
// -----------------------------------------------------------------------------
export const AdminNewsletterPanel: React.FC<{
  actor: UserAccount;
  subscribers: NewsletterSubscriber[];
  campaigns: NewsletterCampaign[];
  deliveryLogs: NewsletterDeliveryLog[];
  companyName: string;
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
  onOpenGmail?: () => void;
}> = ({
  actor,
  subscribers,
  campaigns,
  deliveryLogs,
  companyName,
  onChanged,
  onNotify,
  onOpenGmail,
}) => {
  const { gmailAccessToken, gmailAccountEmail } = useAuth();

  const [subTab, setSubTab] = useState<'subscribers' | 'compose' | 'history'>('subscribers');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'unsubscribed'>('all');
  const [pendingDelete, setPendingDelete] = useState<NewsletterSubscriber | null>(null);

  // Campaign composer state
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState<{ done: number; total: number; sent: number; failed: number } | null>(null);

  const activeSubscribers = useMemo(
    () => subscribers.filter((s) => s.status === 'active'),
    [subscribers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      const okStatus = statusFilter === 'all' || s.status === statusFilter;
      const okQuery = !q || s.email.toLowerCase().includes(q);
      return okStatus && okQuery;
    });
  }, [subscribers, search, statusFilter]);

  async function handleExportCsv() {
    downloadCsv(
      'kirenga-newsletter-subscribers.csv',
      filtered.map((s) => ({
        Email: s.email,
        Status: s.status,
        Source: s.source || 'homepage',
        SubscribedAt: formatTimestamp(s.subscribedAt),
        ConsentAt: formatTimestamp(s.consentAt),
        UnsubscribedAt: s.unsubscribedAt ? formatTimestamp(s.unsubscribedAt) : '',
      }))
    );
  }

  async function handleSendCampaign() {
    if (!gmailAccessToken) {
      onNotify('Connect Gmail OAuth before sending newsletters.', true);
      setConfirmSendOpen(false);
      return;
    }
    if (activeSubscribers.length === 0) {
      onNotify('There are no active subscribers to send to.', true);
      setConfirmSendOpen(false);
      return;
    }

    setConfirmSendOpen(false);
    setSending(true);
    setSendProgress({ done: 0, total: activeSubscribers.length, sent: 0, failed: 0 });

    const results: Array<{ email: string; status: 'sent' | 'failed'; providerMessageId?: string; errorMessage?: string }> = [];
    let sentCount = 0;
    let failedCount = 0;

    for (let i = 0; i < activeSubscribers.length; i += 1) {
      const sub = activeSubscribers[i];
      try {
        const footer = `\n\n---\n${companyName}\nTo stop receiving these updates, visit our homepage and select Unsubscribe.`;
        const sentRes = await sendGmailMessage(gmailAccessToken, {
          to: sub.email,
          subject: subject.trim(),
          body: `${bodyText.trim()}${footer}`,
        });
        sentCount += 1;
        results.push({ email: sub.email, status: 'sent', providerMessageId: sentRes.id });
      } catch (err) {
        failedCount += 1;
        results.push({
          email: sub.email,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Provider delivery error',
        });
      }
      setSendProgress({ done: i + 1, total: activeSubscribers.length, sent: sentCount, failed: failedCount });
    }

    try {
      const campaignId = await recordNewsletterCampaign(actor, {
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        recipientCount: activeSubscribers.length,
        sentCount,
        failedCount,
        provider: 'gmail_oauth',
      });
      await Promise.all(
        results.map((r) =>
          recordNewsletterDeliveryLog({
            campaignId,
            subscriberEmail: r.email,
            status: r.status,
            providerMessageId: r.providerMessageId,
            errorMessage: r.errorMessage,
          })
        )
      );
      onNotify(
        `Campaign recorded: ${sentCount} confirmed sent, ${failedCount} failed out of ${activeSubscribers.length} recipients.`,
        failedCount > 0 && sentCount === 0
      );
      setSubject('');
      setBodyText('');
      await onChanged();
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Total Subscribers</p>
          <p className="text-2xl font-mono font-semibold text-[#080808] tabular-nums mt-1">
            {subscribers.length}
          </p>
        </div>
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Active Subscribers</p>
          <p className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1">
            {activeSubscribers.length}
          </p>
        </div>
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-sm">
          <p className="text-xs text-slate-500">Unsubscribed</p>
          <p className="text-2xl font-mono font-semibold text-[#650F12] tabular-nums mt-1">
            {subscribers.length - activeSubscribers.length}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 p-1">
          {([
            { id: 'subscribers', label: 'Subscribers' },
            { id: 'compose', label: 'Send Newsletter' },
            { id: 'history', label: 'Campaigns & Logs' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                subTab === t.id ? 'bg-[#080808] text-[#F4D58A]' : 'text-slate-700 hover:text-[#080808]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'subscribers' && (
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#080808] hover:border-[#D4AF37] disabled:opacity-50"
          >
            <Download size={13} /> Export CSV
          </button>
        )}
      </div>

      {subTab === 'subscribers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subscriber email…"
                className="w-full rounded-full border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            {(['all', 'active', 'unsubscribed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  statusFilter === st
                    ? 'bg-[#380808] text-[#F4D58A]'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="rounded-[22px] border border-slate-200/80 bg-white overflow-hidden shadow-sm">
            {filtered.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No newsletter subscribers match your filter yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Email</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Subscribed</th>
                      <th className="px-5 py-3">Consent</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filtered.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono text-xs text-[#080808]">{s.email}</td>
                        <td className="px-5 py-3"><StatusText value={s.status} /></td>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500">{formatTimestamp(s.subscribedAt)}</td>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500">{formatTimestamp(s.consentAt)}</td>
                        <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!s.id) return;
                              const next = s.status === 'active' ? 'unsubscribed' : 'active';
                              await updateSubscriberStatus(actor, s.id, next);
                              onNotify(`${s.email} marked as ${next}.`);
                              await onChanged();
                            }}
                            className="inline-flex items-center gap-1 rounded-[12px] bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            {s.status === 'active' ? <UserMinus size={12} /> : <UserCheck size={12} />}
                            {s.status === 'active' ? 'Unsubscribe' : 'Reactivate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(s)}
                            className="inline-flex items-center gap-1 rounded-[12px] bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'compose' && (
        <div className="rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#080808]">Compose Company Newsletter</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Dispatched through your connected Gmail OAuth account strictly to <span className="font-semibold">{activeSubscribers.length}</span> active opted-in subscribers. Delivery status is logged honestly from Gmail API responses.
              </p>
            </div>
            {gmailAccessToken ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 size={13} /> Gmail connected: {gmailAccountEmail || 'authorized'}
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenGmail}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#380808] px-4 py-1.5 text-xs font-semibold text-[#F4D58A]"
              >
                <Mail size={13} /> Connect Gmail to Send
              </button>
            )}
          </div>

          {!gmailAccessToken && (
            <div className="flex items-start gap-2 rounded-[16px] border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>
                Email delivery is not connected in this browser session. Open <span className="font-semibold">Email Management</span> to authorize Gmail OAuth before sending newsletters.
              </span>
            </div>
          )}

          {sendProgress && (
            <div className="rounded-[16px] border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#080808]">
                <span className="inline-flex items-center gap-2">
                  {sending ? <Loader2 size={14} className="animate-spin text-[#D4AF37]" /> : <RefreshCw size={14} className="text-emerald-600" />}
                  {sending ? 'Sending via Gmail API…' : 'Send complete'}
                </span>
                <span className="font-mono">
                  {sendProgress.done} / {sendProgress.total} ({sendProgress.sent} sent · {sendProgress.failed} failed)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#D4AF37] transition-all"
                  style={{ width: `${sendProgress.total > 0 ? Math.round((sendProgress.done / sendProgress.total) * 100) : 0}%` }}
                />
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subject *</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. New Kigali–Goma Weekly Cargo Dispatch Schedule"
                className="w-full rounded-[14px] border border-slate-300 px-4 py-2.5 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Announcement message *</label>
              <textarea
                rows={7}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Write your company announcement, route update, or service notice…"
                className="w-full rounded-[14px] border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                An unsubscribe reminder footer is automatically appended to every sent message.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!gmailAccessToken || sending || !subject.trim() || !bodyText.trim() || activeSubscribers.length === 0}
              onClick={() => setConfirmSendOpen(true)}
              className="inline-flex items-center gap-2 rounded-[16px] bg-[#080808] px-6 py-2.5 text-sm font-semibold text-[#F4D58A] hover:bg-[#380808] disabled:opacity-50"
            >
              <Send size={15} /> Send to {activeSubscribers.length} Active Subscribers
            </button>
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="space-y-5">
          <div className="rounded-[22px] border border-slate-200/80 bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#080808]">Campaign History ({campaigns.length})</h3>
            </div>
            {campaigns.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No newsletter campaigns sent yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Subject</th>
                      <th className="px-5 py-3 text-right">Targeted</th>
                      <th className="px-5 py-3 text-right">Confirmed Sent</th>
                      <th className="px-5 py-3 text-right">Failed</th>
                      <th className="px-5 py-3">Sender</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {campaigns.map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">{formatTimestamp(c.createdAt)}</td>
                        <td className="px-5 py-3 font-medium text-[#080808]">{c.subject}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{c.recipientCount}</td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">{c.sentCount}</td>
                        <td className="px-5 py-3 text-right font-mono font-semibold text-red-700 tabular-nums">{c.failedCount}</td>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500">{c.sentByEmail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-[22px] border border-slate-200/80 bg-white overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-[#080808]">Per-Recipient Delivery Logs ({deliveryLogs.length})</h3>
            </div>
            {deliveryLogs.length === 0 ? (
              <div className="p-8 text-sm text-slate-500">No individual delivery records logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Sent At</th>
                      <th className="px-5 py-3">Recipient</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Provider ID / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {deliveryLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500 whitespace-nowrap">{formatTimestamp(l.sentAt)}</td>
                        <td className="px-5 py-3 text-xs font-mono">{l.subscriberEmail}</td>
                        <td className="px-5 py-3"><StatusText value={l.status} /></td>
                        <td className="px-5 py-3 text-xs font-mono text-slate-500">
                          {l.providerMessageId || l.errorMessage || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {confirmSendOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[24px] border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-brand text-base font-bold text-[#080808]">Confirm Newsletter Dispatch</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are about to send <span className="font-semibold text-[#080808]">“{subject.trim()}”</span> via Gmail OAuth (<span className="font-mono">{gmailAccountEmail || 'connected account'}</span>) to <span className="font-semibold text-[#080808]">{activeSubscribers.length}</span> active opted-in subscribers. Each send result will be recorded honestly in Firestore logs.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSendOpen(false)}
                className="rounded-[14px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendCampaign}
                className="rounded-[14px] bg-[#080808] px-4 py-2 text-xs font-semibold text-[#F4D58A]"
              >
                Confirm &amp; Send
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[24px] border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-brand text-base font-bold text-[#080808]">Remove Subscriber?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will delete <span className="font-mono font-semibold text-[#080808]">{pendingDelete.email}</span> from the newsletter subscriber registry.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-[14px] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!pendingDelete.id) return;
                  await deleteNewsletterSubscriber(actor, pendingDelete.id);
                  onNotify(`Removed ${pendingDelete.email}.`);
                  setPendingDelete(null);
                  await onChanged();
                }}
                className="rounded-[14px] bg-red-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
