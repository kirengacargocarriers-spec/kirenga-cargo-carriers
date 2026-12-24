import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  FileText,
  Inbox,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { logAudit } from '../../../lib/dataService';
import {
  type ComposeEmailInput,
  createGmailDraft,
  createGmailLabel,
  fetchGmailProfile,
  formatEmailDate,
  getGmailMessage,
  GmailAuthError,
  type GmailDraftSummary,
  type GmailLabel,
  type GmailMessageDetail,
  type GmailMessageSummary,
  type GmailProfile,
  isValidEmailAddress,
  listGmailDrafts,
  listGmailLabels,
  listGmailMessages,
  modifyGmailMessageLabels,
  sendGmailMessage,
  trashGmailMessage,
  untrashGmailMessage,
} from '../../../lib/gmailService';
import type { UserAccount } from '../../../types';

export interface GmailComposePreset {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}

interface GmailWorkspacePanelProps {
  actor: UserAccount;
  companyName: string;
  presetDraft?: GmailComposePreset | null;
  onClearPreset?: () => void;
  onNotify?: (msg: string, isErr?: boolean) => void;
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  details?: { label: string; value: string }[];
  bodyPreview?: string;
  onConfirm: () => Promise<void>;
}

const SYSTEM_FOLDERS = [
  { id: 'INBOX', label: 'Inbox', icon: Inbox },
  { id: 'STARRED', label: 'Starred', icon: Star },
  { id: 'SENT', label: 'Sent', icon: Send },
  { id: 'DRAFT', label: 'Drafts', icon: FileText },
  { id: 'TRASH', label: 'Trash', icon: Trash2 },
] as const;

export const GmailWorkspacePanel: React.FC<GmailWorkspacePanelProps> = ({
  actor,
  companyName,
  presetDraft,
  onClearPreset,
  onNotify,
}) => {
  const { gmailAccessToken, gmailAccountEmail, connectGmail, clearGmailToken } = useAuth();

  const [profile, setProfile] = useState<GmailProfile | null>(null);
  const [labels, setLabels] = useState<GmailLabel[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('INBOX');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [drafts, setDrafts] = useState<GmailDraftSummary[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessageDetail | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState<string | null>(null);

  // Compose state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeForm, setComposeForm] = useState<ComposeEmailInput>({
    to: '',
    cc: '',
    subject: '',
    body: '',
  });

  // New label state
  const [showNewLabel, setShowNewLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');

  // Mandatory confirmation dialog state
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);

  const showMessage = useCallback(
    (msg: string, isErr = false) => {
      if (isErr) {
        setPanelError(msg);
        setPanelNotice(null);
      } else {
        setPanelNotice(msg);
        setPanelError(null);
      }
      onNotify?.(msg, isErr);
    },
    [onNotify]
  );

  const handleGmailError = useCallback(
    (err: unknown) => {
      if (err instanceof GmailAuthError && (err.status === 401 || err.status === 403)) {
        if (err.status === 401) {
          clearGmailToken();
          setProfile(null);
          setMessages([]);
          setSelectedMessage(null);
        }
        showMessage(err.message, true);
        return;
      }
      showMessage(err instanceof Error ? err.message : 'Gmail request failed.', true);
    },
    [clearGmailToken, showMessage]
  );

  const loadWorkspaceMeta = useCallback(
    async (token: string) => {
      try {
        const [prof, lbls] = await Promise.all([
          fetchGmailProfile(token),
          listGmailLabels(token),
        ]);
        setProfile(prof);
        setLabels(lbls);
      } catch (err) {
        handleGmailError(err);
      }
    },
    [handleGmailError]
  );

  const loadFolder = useCallback(
    async (token: string, folder: string, q: string, pageToken?: string, append = false) => {
      setLoadingList(true);
      setPanelError(null);
      try {
        if (folder === 'DRAFT') {
          const draftRows = await listGmailDrafts(token, 20);
          setDrafts(draftRows);
          setMessages([]);
          setNextPageToken(undefined);
        } else {
          const res = await listGmailMessages(token, {
            labelIds: q.trim() ? undefined : [folder],
            q: q.trim() || undefined,
            maxResults: 20,
            pageToken,
          });
          setMessages((prev) => (append ? [...prev, ...res.messages] : res.messages));
          setDrafts([]);
          setNextPageToken(res.nextPageToken);
        }
      } catch (err) {
        handleGmailError(err);
      } finally {
        setLoadingList(false);
      }
    },
    [handleGmailError]
  );

  useEffect(() => {
    if (!gmailAccessToken) {
      setProfile(null);
      setMessages([]);
      setDrafts([]);
      setSelectedMessage(null);
      return;
    }
    void loadWorkspaceMeta(gmailAccessToken);
  }, [gmailAccessToken, loadWorkspaceMeta]);

  useEffect(() => {
    if (!gmailAccessToken) return;
    void loadFolder(gmailAccessToken, activeFolder, activeQuery);
  }, [gmailAccessToken, activeFolder, activeQuery, loadFolder]);

  // Pre-fill compose when triggered from Bookings, Shipments, or Support Tickets
  useEffect(() => {
    if (presetDraft) {
      setComposeForm({
        to: presetDraft.to || '',
        cc: presetDraft.cc || '',
        subject: presetDraft.subject || '',
        body: presetDraft.body || '',
      });
      setComposeOpen(true);
      onClearPreset?.();
    }
  }, [presetDraft, onClearPreset]);

  const handleConnect = async () => {
    setConnecting(true);
    setPanelError(null);
    try {
      await connectGmail();
      setPanelNotice('Gmail connected for this session.');
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to connect Gmail.');
    } finally {
      setConnecting(false);
    }
  };

  const openMessage = async (summary: GmailMessageSummary) => {
    if (!gmailAccessToken) return;
    setLoadingMessage(true);
    setPanelError(null);
    try {
      const detail = await getGmailMessage(gmailAccessToken, summary.id);
      setSelectedMessage(detail);
    } catch (err) {
      handleGmailError(err);
    } finally {
      setLoadingMessage(false);
    }
  };

  const applyTemplate = (kind: 'booking' | 'shipment' | 'invoice' | 'support') => {
    const signOff = `\n\nRegards,\n${actor.displayName}\n${companyName}`;
    if (kind === 'booking') {
      setComposeForm((prev) => ({
        ...prev,
        subject: prev.subject || `${companyName} — Booking Confirmation`,
        body: `Hello,\n\nWe have received your cargo booking request. Our dispatch desk is reviewing the route details and will confirm collection timing shortly.${signOff}`,
      }));
    } else if (kind === 'shipment') {
      setComposeForm((prev) => ({
        ...prev,
        subject: prev.subject || `${companyName} — Shipment Status Update`,
        body: `Hello,\n\nThis is an operational update on your shipment. You can check the latest verified milestone on our public tracking page using your tracking number.${signOff}`,
      }));
    } else if (kind === 'invoice') {
      setComposeForm((prev) => ({
        ...prev,
        subject: prev.subject || `${companyName} — Invoice Reminder`,
        body: `Hello,\n\nPlease find this reminder regarding your outstanding cargo invoice balance. Let us know once payment has been initiated so our finance team can verify and issue your receipt.${signOff}`,
      }));
    } else {
      setComposeForm((prev) => ({
        ...prev,
        subject: prev.subject || `${companyName} — Support Update`,
        body: `Hello,\n\nThank you for contacting ${companyName}. Regarding your enquiry:${signOff}`,
      }));
    }
  };

  const startReply = (msg: GmailMessageDetail) => {
    const replyToMatch = msg.from.match(/<([^>]+)>/);
    const toAddr = replyToMatch ? replyToMatch[1] : msg.from.trim();
    const subject = msg.subject.toLowerCase().startsWith('re:') ? msg.subject : `Re: ${msg.subject}`;
    setComposeForm({
      to: toAddr,
      cc: '',
      subject,
      body: `\n\n--- On ${msg.date}, ${msg.from} wrote ---\n${msg.bodyText.slice(0, 1200)}`,
      threadId: msg.threadId,
      inReplyTo: msg.messageIdHeader,
      references: [msg.referencesHeader, msg.messageIdHeader].filter(Boolean).join(' ') || undefined,
    });
    setComposeOpen(true);
  };

  const requestSendConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gmailAccessToken) return;
    const toList = composeForm.to
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (toList.length === 0 || toList.some((addr) => !isValidEmailAddress(addr))) {
      showMessage('Enter at least one valid recipient email address.', true);
      return;
    }
    const ccList = (composeForm.cc || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ccList.some((addr) => !isValidEmailAddress(addr))) {
      showMessage('One or more CC addresses are invalid.', true);
      return;
    }

    setConfirmState({
      title: 'Send email via Gmail?',
      description: `This will immediately send an email from ${profile?.emailAddress || gmailAccountEmail || 'your connected Gmail account'}.`,
      confirmLabel: 'Confirm & send',
      details: [
        { label: 'To', value: toList.join(', ') },
        ...(ccList.length > 0 ? [{ label: 'Cc', value: ccList.join(', ') }] : []),
        { label: 'Subject', value: composeForm.subject.trim() || '(No subject)' },
      ],
      bodyPreview: composeForm.body.trim().slice(0, 600),
      onConfirm: async () => {
        const sent = await sendGmailMessage(gmailAccessToken, composeForm);
        await logAudit(
          actor,
          'send_gmail',
          'email',
          `Sent Gmail message to ${toList.join(', ')} with subject "${composeForm.subject.trim() || '(No subject)'}".`,
          sent.id
        );
        setComposeOpen(false);
        setComposeForm({ to: '', cc: '', subject: '', body: '' });
        showMessage(`Email sent via Gmail (ID: ${sent.id}).`);
        await loadFolder(gmailAccessToken, activeFolder, activeQuery);
      },
    });
  };

  const handleSaveDraft = async () => {
    if (!gmailAccessToken) return;
    setBusyAction(true);
    try {
      const draft = await createGmailDraft(gmailAccessToken, composeForm);
      showMessage(`Draft saved in Gmail (ID: ${draft.id}).`);
      setComposeOpen(false);
      setComposeForm({ to: '', cc: '', subject: '', body: '' });
      if (activeFolder === 'DRAFT') {
        await loadFolder(gmailAccessToken, 'DRAFT', '');
      }
    } catch (err) {
      handleGmailError(err);
    } finally {
      setBusyAction(false);
    }
  };

  const requestModifyLabels = (
    msg: GmailMessageDetail,
    opts: { title: string; description: string; confirmLabel: string; add?: string[]; remove?: string[]; closeAfter?: boolean }
  ) => {
    if (!gmailAccessToken) return;
    setConfirmState({
      title: opts.title,
      description: opts.description,
      confirmLabel: opts.confirmLabel,
      details: [
        { label: 'Subject', value: msg.subject },
        { label: 'From', value: msg.from },
      ],
      onConfirm: async () => {
        await modifyGmailMessageLabels(gmailAccessToken, msg.id, opts.add || [], opts.remove || []);
        const updatedLabels = new Set(msg.labelIds);
        for (const r of opts.remove || []) updatedLabels.delete(r);
        for (const a of opts.add || []) updatedLabels.add(a);
        const nextLabels = Array.from(updatedLabels);
        if (opts.closeAfter) {
          setSelectedMessage(null);
        } else {
          setSelectedMessage({
            ...msg,
            labelIds: nextLabels,
            isUnread: nextLabels.includes('UNREAD'),
            isStarred: nextLabels.includes('STARRED'),
          });
        }
        showMessage('Message updated in Gmail.');
        await loadFolder(gmailAccessToken, activeFolder, activeQuery);
      },
    });
  };

  const requestTrash = (msg: GmailMessageDetail) => {
    if (!gmailAccessToken) return;
    setConfirmState({
      title: 'Move message to Trash?',
      description: 'This will move the selected email into your Gmail Trash folder.',
      confirmLabel: 'Move to Trash',
      destructive: true,
      details: [
        { label: 'Subject', value: msg.subject },
        { label: 'From', value: msg.from },
      ],
      onConfirm: async () => {
        await trashGmailMessage(gmailAccessToken, msg.id);
        setSelectedMessage(null);
        showMessage('Message moved to Gmail Trash.');
        await loadFolder(gmailAccessToken, activeFolder, activeQuery);
      },
    });
  };

  const requestUntrash = (msg: GmailMessageDetail) => {
    if (!gmailAccessToken) return;
    setConfirmState({
      title: 'Restore message from Trash?',
      description: 'This will move the selected email back out of Gmail Trash.',
      confirmLabel: 'Restore message',
      details: [
        { label: 'Subject', value: msg.subject },
        { label: 'From', value: msg.from },
      ],
      onConfirm: async () => {
        await untrashGmailMessage(gmailAccessToken, msg.id);
        setSelectedMessage(null);
        showMessage('Message restored from Trash.');
        await loadFolder(gmailAccessToken, activeFolder, activeQuery);
      },
    });
  };

  const requestCreateLabel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gmailAccessToken || !newLabelName.trim()) return;
    const trimmed = newLabelName.trim();
    setConfirmState({
      title: 'Create Gmail label?',
      description: `This will add a new label named "${trimmed}" to your connected Gmail mailbox.`,
      confirmLabel: 'Create label',
      details: [{ label: 'Label Name', value: trimmed }],
      onConfirm: async () => {
        await createGmailLabel(gmailAccessToken, trimmed);
        setNewLabelName('');
        setShowNewLabel(false);
        showMessage(`Created Gmail label "${trimmed}".`);
        await loadWorkspaceMeta(gmailAccessToken);
      },
    });
  };

  const executeConfirm = async () => {
    if (!confirmState) return;
    setBusyAction(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      setConfirmState(null);
      handleGmailError(err);
    } finally {
      setBusyAction(false);
    }
  };

  const userLabels = labels.filter((l) => l.type === 'user');

  // Disconnected state — official-style Google Sign-In prompt
  if (!gmailAccessToken) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-2xl">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5 text-[#07111F]" />
          </div>
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#07111F]">Connect Gmail to {companyName}</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Authorize Gmail access to read live inbox messages, send booking and shipment notifications, reply to customer support enquiries, save drafts, and manage labels directly inside this workspace.
              </p>
            </div>

            {panelError && (
              <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
                {panelError}
              </div>
            )}

            <div className="space-y-2 text-xs text-slate-600 border-t border-slate-200 pt-4">
              <p>• OAuth access tokens remain strictly in memory for this browser session and are never stored in Firestore or browser storage.</p>
              <p>• Every outgoing email, archive, label update, or trash action requires explicit confirmation before execution.</p>
            </div>

            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={connecting}
              className="inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-md text-sm font-semibold text-[#07111F] disabled:opacity-60"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{connecting ? 'Connecting Gmail…' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Connected Gmail Mailbox</p>
          <p className="text-sm font-mono font-semibold text-[#07111F]">
            {profile?.emailAddress || gmailAccountEmail || 'Authenticated Google Account'}
          </p>
          {profile && (
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {profile.messagesTotal.toLocaleString()} messages · {profile.threadsTotal.toLocaleString()} threads
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setComposeForm({ to: '', cc: '', subject: '', body: '' });
              setComposeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#07111F] hover:bg-[#0D213B] text-white text-xs font-semibold rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Compose</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void loadWorkspaceMeta(gmailAccessToken);
              void loadFolder(gmailAccessToken, activeFolder, activeQuery);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearGmailToken();
              setProfile(null);
              setMessages([]);
              setSelectedMessage(null);
              setPanelNotice('Disconnected Gmail access for this session.');
            }}
            className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 rounded-md"
          >
            Disconnect
          </button>
        </div>
      </div>

      {panelError && (
        <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md">
          {panelError}
        </div>
      )}
      {panelNotice && (
        <div className="p-3.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
          {panelNotice}
        </div>
      )}

      {/* Compose Panel */}
      {composeOpen && (
        <form
          onSubmit={requestSendConfirm}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-[#07111F]">
              {composeForm.threadId ? 'Reply via Gmail' : 'Compose Gmail Message'}
            </h3>
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Insert template:</span>
            <button type="button" onClick={() => applyTemplate('booking')} className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 text-slate-700">Booking confirmation</button>
            <button type="button" onClick={() => applyTemplate('shipment')} className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 text-slate-700">Shipment update</button>
            <button type="button" onClick={() => applyTemplate('invoice')} className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 text-slate-700">Invoice reminder</button>
            <button type="button" onClick={() => applyTemplate('support')} className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 text-slate-700">Support reply</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">To *</label>
              <input
                required
                placeholder="customer@example.com"
                value={composeForm.to}
                onChange={(e) => setComposeForm((p) => ({ ...p, to: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cc (optional)</label>
              <input
                placeholder="ops@example.com"
                value={composeForm.cc || ''}
                onChange={(e) => setComposeForm((p) => ({ ...p, cc: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject *</label>
            <input
              required
              placeholder="Email subject"
              value={composeForm.subject}
              onChange={(e) => setComposeForm((p) => ({ ...p, subject: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
            <textarea
              required
              rows={7}
              placeholder="Write your message…"
              value={composeForm.body}
              onChange={(e) => setComposeForm((p) => ({ ...p, body: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleSaveDraft()}
              className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-md"
            >
              Save draft
            </button>
            <button
              type="submit"
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold rounded-md"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Review &amp; send</span>
            </button>
          </div>
        </form>
      )}

      {/* Main Mail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Folders & Labels */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-3 space-y-4">
          <div className="space-y-0.5">
            {SYSTEM_FOLDERS.map((folder) => {
              const Icon = folder.icon;
              const active = activeFolder === folder.id && !activeQuery;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => {
                    setActiveFolder(folder.id);
                    setActiveQuery('');
                    setSearchInput('');
                    setSelectedMessage(null);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors ${
                    active ? 'bg-[#07111F] text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{folder.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Labels</span>
              <button
                type="button"
                onClick={() => setShowNewLabel((v) => !v)}
                className="text-xs text-[#0369A1] hover:underline"
              >
                {showNewLabel ? 'Cancel' : 'New'}
              </button>
            </div>

            {showNewLabel && (
              <form onSubmit={requestCreateLabel} className="px-2 space-y-2">
                <input
                  required
                  placeholder="Label name"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                />
                <button
                  type="submit"
                  className="w-full py-1.5 bg-[#07111F] text-white text-xs font-semibold rounded"
                >
                  Create label
                </button>
              </form>
            )}

            <div className="space-y-0.5 max-h-60 overflow-y-auto">
              {userLabels.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-400">No custom labels yet.</p>
              ) : (
                userLabels.map((lbl) => {
                  const active = activeFolder === lbl.id && !activeQuery;
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      onClick={() => {
                        setActiveFolder(lbl.id);
                        setActiveQuery('');
                        setSearchInput('');
                        setSelectedMessage(null);
                      }}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors text-left ${
                        active ? 'bg-[#07111F] text-white font-semibold' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lbl.name}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Message List / Reader */}
        <section className="lg:col-span-9 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          {/* Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveQuery(searchInput.trim());
              setSelectedMessage(null);
            }}
            className="p-3 border-b border-slate-200 flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search Gmail (sender, subject, tracking number)…"
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-md text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-1.5 bg-[#07111F] text-white text-xs font-semibold rounded-md"
            >
              Search
            </button>
            {activeQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveQuery('');
                }}
                className="px-2.5 py-1.5 border border-slate-300 text-xs text-slate-600 rounded-md"
              >
                Clear
              </button>
            )}
          </form>

          {loadingMessage ? (
            <div className="p-8 text-sm text-slate-500">Loading message…</div>
          ) : selectedMessage ? (
            <div className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <button
                  type="button"
                  onClick={() => setSelectedMessage(null)}
                  className="text-xs font-semibold text-[#0369A1] hover:underline"
                >
                  ← Back to list
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startReply(selectedMessage)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestModifyLabels(selectedMessage, {
                        title: selectedMessage.isUnread ? 'Mark as read?' : 'Mark as unread?',
                        description: selectedMessage.isUnread
                          ? 'This removes the UNREAD label in Gmail.'
                          : 'This adds the UNREAD label in Gmail.',
                        confirmLabel: selectedMessage.isUnread ? 'Mark read' : 'Mark unread',
                        add: selectedMessage.isUnread ? [] : ['UNREAD'],
                        remove: selectedMessage.isUnread ? ['UNREAD'] : [],
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <MailOpen className="w-3.5 h-3.5" />
                    <span>{selectedMessage.isUnread ? 'Mark read' : 'Mark unread'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requestModifyLabels(selectedMessage, {
                        title: selectedMessage.isStarred ? 'Remove star?' : 'Star message?',
                        description: 'Updates the Starred state of this message in Gmail.',
                        confirmLabel: selectedMessage.isStarred ? 'Remove star' : 'Add star',
                        add: selectedMessage.isStarred ? [] : ['STARRED'],
                        remove: selectedMessage.isStarred ? ['STARRED'] : [],
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <Star className={`w-3.5 h-3.5 ${selectedMessage.isStarred ? 'fill-amber-400 text-amber-500' : ''}`} />
                    <span>{selectedMessage.isStarred ? 'Unstar' : 'Star'}</span>
                  </button>
                  {selectedMessage.labelIds.includes('INBOX') && (
                    <button
                      type="button"
                      onClick={() =>
                        requestModifyLabels(selectedMessage, {
                          title: 'Archive message?',
                          description: 'Removes this message from your Gmail Inbox without deleting it.',
                          confirmLabel: 'Archive',
                          remove: ['INBOX'],
                          closeAfter: true,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-700 hover:bg-slate-50"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                  )}
                  {selectedMessage.labelIds.includes('TRASH') ? (
                    <button
                      type="button"
                      onClick={() => requestUntrash(selectedMessage)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs text-emerald-700 hover:bg-emerald-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => requestTrash(selectedMessage)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-red-200 rounded text-xs text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Trash</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-lg font-bold text-[#07111F]">{selectedMessage.subject}</h2>
                <div className="text-xs text-slate-600 space-y-1 font-mono">
                  <p><span className="text-slate-400">From:</span> {selectedMessage.from}</p>
                  <p><span className="text-slate-400">To:</span> {selectedMessage.to || '—'}</p>
                  {selectedMessage.cc && <p><span className="text-slate-400">Cc:</span> {selectedMessage.cc}</p>}
                  <p><span className="text-slate-400">Date:</span> {selectedMessage.date}</p>
                </div>
                {userLabels.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <span className="text-[11px] text-slate-500">Labels:</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const lid = e.target.value;
                        if (!lid) return;
                        const labelObj = userLabels.find((l) => l.id === lid);
                        const hasIt = selectedMessage.labelIds.includes(lid);
                        requestModifyLabels(selectedMessage, {
                          title: hasIt ? `Remove label "${labelObj?.name}"?` : `Apply label "${labelObj?.name}"?`,
                          description: hasIt
                            ? 'Removes this custom label from the message in Gmail.'
                            : 'Adds this custom label to the message in Gmail.',
                          confirmLabel: hasIt ? 'Remove label' : 'Apply label',
                          add: hasIt ? [] : [lid],
                          remove: hasIt ? [lid] : [],
                        });
                        e.target.value = '';
                      }}
                      className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                    >
                      <option value="">Toggle label…</option>
                      {userLabels.map((lbl) => (
                        <option key={lbl.id} value={lbl.id}>
                          {selectedMessage.labelIds.includes(lbl.id) ? `Remove: ${lbl.name}` : `Apply: ${lbl.name}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 whitespace-pre-wrap text-sm text-slate-800 leading-relaxed break-words">
                {selectedMessage.bodyText}
              </div>
            </div>
          ) : loadingList && messages.length === 0 && drafts.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">Fetching live messages from Gmail…</div>
          ) : activeFolder === 'DRAFT' ? (
            drafts.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No drafts in your Gmail mailbox.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {drafts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setComposeForm({
                        to: d.to,
                        cc: '',
                        subject: d.subject === '(No subject)' ? '' : d.subject,
                        body: d.snippet,
                        threadId: d.threadId,
                      });
                      setComposeOpen(true);
                    }}
                    className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-slate-500 truncate">To: {d.to || '(No recipient)'}</p>
                      <p className="text-sm font-semibold text-[#07111F] truncate">{d.subject}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{d.snippet}</p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">{formatEmailDate(d.date)}</span>
                  </button>
                ))}
              </div>
            )
          ) : messages.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">
              {activeQuery
                ? `No Gmail messages matched "${activeQuery}".`
                : 'No messages found in this Gmail folder.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {messages.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void openMessage(m)}
                  className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {m.isUnread && (
                        <span className="text-[10px] font-mono font-bold uppercase text-[#0369A1]">Unread</span>
                      )}
                      {m.isStarred && <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />}
                      <p className={`text-xs truncate ${m.isUnread ? 'font-bold text-[#07111F]' : 'text-slate-600'}`}>
                        {m.from}
                      </p>
                    </div>
                    <p className={`text-sm truncate mt-0.5 ${m.isUnread ? 'font-bold text-[#07111F]' : 'font-medium text-slate-800'}`}>
                      {m.subject}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{m.snippet}</p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                    {formatEmailDate(m.date, m.internalDate)}
                  </span>
                </button>
              ))}
              {nextPageToken && (
                <div className="p-4 text-center">
                  <button
                    type="button"
                    disabled={loadingList}
                    onClick={() => void loadFolder(gmailAccessToken, activeFolder, activeQuery, nextPageToken, true)}
                    className="px-4 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-md"
                  >
                    {loadingList ? 'Loading…' : 'Load more messages'}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Mandatory In-App Confirmation Modal (never window.confirm) */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 bg-[#07111F]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div>
              <h3 id="gmail-confirm-title" className="text-base font-bold text-[#07111F]">
                {confirmState.title}
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {confirmState.description}
              </p>
            </div>

            {confirmState.details && confirmState.details.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1.5 text-xs">
                {confirmState.details.map((d) => (
                  <p key={d.label} className="break-all">
                    <span className="font-semibold text-slate-700">{d.label}:</span>{' '}
                    <span className="font-mono text-slate-800">{d.value}</span>
                  </p>
                ))}
              </div>
            )}

            {confirmState.bodyPreview && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 max-h-40 overflow-y-auto text-xs text-slate-700 whitespace-pre-wrap break-words">
                {confirmState.bodyPreview}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void executeConfirm()}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-md ${
                  confirmState.destructive
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#07111F] hover:bg-[#0D213B]'
                } disabled:opacity-60`}
              >
                {busyAction ? 'Processing…' : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
