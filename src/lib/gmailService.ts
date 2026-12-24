const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GmailAuthError';
    this.status = status;
  }
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
  historyId?: string;
}

export interface GmailLabel {
  id: string;
  name: string;
  type: 'system' | 'user' | string;
  messagesTotal?: number;
  messagesUnread?: number;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  internalDate?: string;
  isUnread: boolean;
  isStarred: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  cc: string;
  bodyText: string;
  messageIdHeader?: string;
  referencesHeader?: string;
}

export interface GmailDraftSummary {
  id: string;
  messageId: string;
  threadId?: string;
  to: string;
  subject: string;
  snippet: string;
  date: string;
}

export interface ComposeEmailInput {
  to: string;
  cc?: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

interface RawHeader {
  name?: string;
  value?: string;
}

interface RawPart {
  mimeType?: string;
  body?: { data?: string; size?: number };
  parts?: RawPart[];
  headers?: RawHeader[];
}

interface RawMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: RawPart;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(data: string): string {
  if (!data) return '';
  const padded = data.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function stripHtmlToPlainText(html: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const removeNodes = doc.querySelectorAll('script, style, noscript, head');
    removeNodes.forEach((node) => node.remove());
    const text = doc.body?.textContent || '';
    return text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function getHeader(headers: RawHeader[] | undefined, targetName: string): string {
  if (!headers) return '';
  const lower = targetName.toLowerCase();
  return headers.find((h) => (h.name || '').toLowerCase() === lower)?.value || '';
}

function extractBodyText(payload: RawPart | undefined): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data).trim();
  }
  if (payload.parts && payload.parts.length > 0) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data).trim();
      }
    }
    for (const part of payload.parts) {
      const nested = extractBodyText(part);
      if (nested) return nested;
    }
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtmlToPlainText(decodeBase64Url(payload.body.data));
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).trim();
  }
  return '';
}

function buildRawRfc2822(input: ComposeEmailInput): string {
  const recipients = input.to
    .split(',')
    .map((e) => sanitizeHeaderValue(e))
    .filter(Boolean);
  if (recipients.length === 0 || recipients.some((e) => !isValidEmailAddress(e))) {
    throw new Error('Enter a valid recipient email address (or comma-separated valid addresses).');
  }

  const ccList = (input.cc || '')
    .split(',')
    .map((e) => sanitizeHeaderValue(e))
    .filter(Boolean);
  if (ccList.some((e) => !isValidEmailAddress(e))) {
    throw new Error('One or more CC email addresses are invalid.');
  }

  const subject = sanitizeHeaderValue(input.subject || '(No subject)');
  const lines: string[] = [
    `To: ${recipients.join(', ')}`,
  ];
  if (ccList.length > 0) {
    lines.push(`Cc: ${ccList.join(', ')}`);
  }
  lines.push(`Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`);
  if (input.inReplyTo) {
    lines.push(`In-Reply-To: ${sanitizeHeaderValue(input.inReplyTo)}`);
  }
  if (input.references) {
    lines.push(`References: ${sanitizeHeaderValue(input.references)}`);
  }
  lines.push('MIME-Version: 1.0');
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: 8bit');
  lines.push('');
  lines.push(input.body.replace(/\r?\n/g, '\r\n'));

  return encodeBase64Url(lines.join('\r\n'));
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new GmailAuthError(
      'Your Gmail session expired. Reconnect Gmail to continue.',
      401
    );
  }
  if (res.status === 403) {
    let reason = 'Gmail permission was denied. Reconnect with the required Gmail scopes.';
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        reason = errBody.error.message;
      }
    } catch {
      // ignore parse failure
    }
    throw new GmailAuthError(reason, 403);
  }
  if (!res.ok) {
    let msg = `Gmail request failed (${res.status}).`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        msg = errBody.error.message;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

function toSummary(raw: RawMessage): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labelIds = raw.labelIds || [];
  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    snippet: raw.snippet || '',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To'),
    subject: getHeader(headers, 'Subject') || '(No subject)',
    date: getHeader(headers, 'Date'),
    internalDate: raw.internalDate,
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
  };
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, '/profile');
}

export async function listGmailLabels(accessToken: string): Promise<GmailLabel[]> {
  const data = await gmailFetch<{ labels?: GmailLabel[] }>(accessToken, '/labels');
  return data.labels || [];
}

export async function createGmailLabel(accessToken: string, name: string): Promise<GmailLabel> {
  const cleanName = sanitizeHeaderValue(name).slice(0, 80);
  if (!cleanName) throw new Error('Label name cannot be empty.');
  return gmailFetch<GmailLabel>(accessToken, '/labels', {
    method: 'POST',
    body: JSON.stringify({
      name: cleanName,
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show',
    }),
  });
}

export async function listGmailMessages(
  accessToken: string,
  options: { labelIds?: string[]; q?: string; maxResults?: number; pageToken?: string } = {}
): Promise<{ messages: GmailMessageSummary[]; nextPageToken?: string; resultSizeEstimate: number }> {
  const params = new URLSearchParams();
  params.set('maxResults', String(Math.min(options.maxResults || 20, 30)));
  if (options.q?.trim()) params.set('q', options.q.trim());
  if (options.pageToken) params.set('pageToken', options.pageToken);
  if (options.labelIds && options.labelIds.length > 0) {
    for (const lid of options.labelIds) {
      params.append('labelIds', lid);
    }
  }

  const list = await gmailFetch<{
    messages?: { id: string; threadId: string }[];
    nextPageToken?: string;
    resultSizeEstimate?: number;
  }>(accessToken, `/messages?${params.toString()}`);

  const refs = list.messages || [];
  if (refs.length === 0) {
    return { messages: [], nextPageToken: undefined, resultSizeEstimate: 0 };
  }

  const metadataQuery = 'format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date';
  const details = await Promise.all(
    refs.map((ref) =>
      gmailFetch<RawMessage>(accessToken, `/messages/${encodeURIComponent(ref.id)}?${metadataQuery}`)
    )
  );

  return {
    messages: details.map(toSummary),
    nextPageToken: list.nextPageToken,
    resultSizeEstimate: list.resultSizeEstimate || details.length,
  };
}

export async function getGmailMessage(
  accessToken: string,
  messageId: string
): Promise<GmailMessageDetail> {
  const raw = await gmailFetch<RawMessage>(
    accessToken,
    `/messages/${encodeURIComponent(messageId)}?format=full`
  );
  const summary = toSummary(raw);
  const headers = raw.payload?.headers;
  return {
    ...summary,
    cc: getHeader(headers, 'Cc'),
    bodyText: extractBodyText(raw.payload) || raw.snippet || '(No message content)',
    messageIdHeader: getHeader(headers, 'Message-ID') || undefined,
    referencesHeader: getHeader(headers, 'References') || undefined,
  };
}

export async function listGmailDrafts(
  accessToken: string,
  maxResults = 20
): Promise<GmailDraftSummary[]> {
  const list = await gmailFetch<{
    drafts?: { id: string; message?: { id: string; threadId?: string } }[];
  }>(accessToken, `/drafts?maxResults=${Math.min(maxResults, 30)}`);

  const refs = list.drafts || [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.map((d) =>
      gmailFetch<{ id: string; message?: RawMessage }>(
        accessToken,
        `/drafts/${encodeURIComponent(d.id)}?format=metadata`
      )
    )
  );

  return details.map((d) => {
    const headers = d.message?.payload?.headers;
    return {
      id: d.id,
      messageId: d.message?.id || '',
      threadId: d.message?.threadId,
      to: getHeader(headers, 'To'),
      subject: getHeader(headers, 'Subject') || '(No subject)',
      snippet: d.message?.snippet || '',
      date: getHeader(headers, 'Date'),
    };
  });
}

export async function createGmailDraft(
  accessToken: string,
  input: ComposeEmailInput
): Promise<{ id: string }> {
  const raw = buildRawRfc2822(input);
  const message: { raw: string; threadId?: string } = { raw };
  if (input.threadId) message.threadId = input.threadId;
  return gmailFetch<{ id: string }>(accessToken, '/drafts', {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export async function sendGmailMessage(
  accessToken: string,
  input: ComposeEmailInput
): Promise<{ id: string; threadId: string }> {
  const raw = buildRawRfc2822(input);
  const body: { raw: string; threadId?: string } = { raw };
  if (input.threadId) body.threadId = input.threadId;
  return gmailFetch<{ id: string; threadId: string }>(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  addLabelIds: string[] = [],
  removeLabelIds: string[] = []
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({ addLabelIds, removeLabelIds }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function untrashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/untrash`, {
    method: 'POST',
  });
}

export function formatEmailDate(rawDate?: string, internalDate?: string): string {
  const d = internalDate ? new Date(Number(internalDate)) : rawDate ? new Date(rawDate) : null;
  if (!d || Number.isNaN(d.getTime())) return rawDate || '—';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}
