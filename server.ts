import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { del, put } from '@vercel/blob';
import {
  buildServerBlobPathname,
  canAccessFileRecord,
  canDeleteFileRecord,
  canUploadToCategory,
  CATEGORY_POLICIES,
  isAllowedVercelBlobUrl,
  isValidCategory,
  sanitizeDisplayFilename,
  validateMagicBytes,
} from './server/blobSecurity.ts';
import {
  createFirestoreDocWithServerTime,
  deleteFirestoreDoc,
  fetchFirestoreDocument,
  getFirebaseConfig,
  isSafeEntityId,
  updateFirestoreDocFields,
  verifyFirebaseRequest,
} from './server/firebaseVerify.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

// Global security & search-indexing hygiene headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'on');

  const pathLower = req.path.toLowerCase();
  const hasInviteParam = typeof req.query.invite === 'string' && req.query.invite.length > 0;
  const isPrivatePath =
    hasInviteParam ||
    pathLower.startsWith('/api/') ||
    pathLower === '/login' ||
    pathLower.startsWith('/admin') ||
    pathLower.startsWith('/staff') ||
    pathLower.startsWith('/driver') ||
    pathLower.startsWith('/customer') ||
    pathLower.startsWith('/register');

  if (isPrivatePath) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  next();
});

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // hard ceiling 12 MB
    files: 1,
  },
});

function getBlobToken(): string | undefined {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return token && token.trim().length > 0 ? token.trim() : undefined;
}

// Health & Vercel Blob configuration status (never exposes token values)
app.get('/api/uploads/status', (_req, res) => {
  const configured = Boolean(getBlobToken());
  res.json({
    provider: 'vercel_blob',
    configured,
    requiredEnvVar: 'BLOB_READ_WRITE_TOKEN',
  });
});

// Secure authenticated upload endpoint -> Vercel Blob + Firestore metadata
app.post('/api/uploads/upload', (req, res) => {
  uploadMiddleware.single('file')(req, res, async (multerErr: unknown) => {
    try {
      if (multerErr) {
        const msg =
          multerErr instanceof Error && multerErr.message.includes('File too large')
            ? 'File exceeds maximum allowed size (12 MB).'
            : 'Invalid file upload request.';
        res.status(400).json({ error: msg });
        return;
      }

      const blobToken = getBlobToken();
      if (!blobToken) {
        res.status(503).json({
          error:
            'Vercel Blob is not configured yet. Add the BLOB_READ_WRITE_TOKEN environment variable in your server/Vercel project settings to enable file uploads.',
        });
        return;
      }

      const user = await verifyFirebaseRequest(req.headers.authorization);
      if (!user) {
        res.status(401).json({
          error: 'Authentication required. Please sign in with your Kirenga account before uploading files.',
        });
        return;
      }

      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ error: 'No file received.' });
        return;
      }

      const rawCategory = req.body?.category;
      if (!isValidCategory(rawCategory)) {
        res.status(400).json({ error: 'Invalid upload category specified.' });
        return;
      }

      const policy = CATEGORY_POLICIES[rawCategory];
      if (file.size > policy.maxBytes) {
        const maxMb = Math.round(policy.maxBytes / (1024 * 1024));
        res.status(400).json({
          error: `${policy.label} exceeds the ${maxMb} MB size limit.`,
        });
        return;
      }

      if (!policy.allowedMimes.includes(file.mimetype)) {
        res.status(400).json({
          error: `Unsupported file type (${file.mimetype}). Allowed types: ${policy.allowedMimes.join(', ')}.`,
        });
        return;
      }

      if (!validateMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({
          error: 'File contents do not match the declared file type. Upload rejected.',
        });
        return;
      }

      const bookingId = isSafeEntityId(req.body?.bookingId) ? req.body.bookingId : undefined;
      const shipmentId = isSafeEntityId(req.body?.shipmentId) ? req.body.shipmentId : undefined;
      const entityId = isSafeEntityId(req.body?.entityId) ? req.body.entityId : undefined;
      const entityType =
        typeof req.body?.entityType === 'string'
          ? req.body.entityType.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
          : undefined;

      const perm = await canUploadToCategory(user, rawCategory, {
        bookingId,
        shipmentId,
        entityId,
      });
      if (!perm.allowed) {
        res.status(403).json({ error: perm.reason || 'Permission denied for this upload.' });
        return;
      }

      const pathname = buildServerBlobPathname(rawCategory, user.uid, file.mimetype);
      const displayName = sanitizeDisplayFilename(file.originalname);

      const blob = await put(pathname, file.buffer, {
        access: 'public',
        contentType: file.mimetype,
        addRandomSuffix: true,
        token: blobToken,
      });

      const fileId = `fil_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const accessUrl =
        policy.access === 'public'
          ? blob.url
          : `/api/uploads/file?id=${encodeURIComponent(fileId)}`;

      const metadata: Record<string, unknown> = {
        fileName: displayName,
        fileUrl: accessUrl,
        blobUrl: blob.url,
        blobPathname: blob.pathname,
        fileType: file.mimetype,
        fileSize: file.size,
        uploadedByUid: user.uid,
        uploadedByEmail: user.email,
        category: rawCategory,
        access: policy.access,
        ...(bookingId ? { bookingId } : {}),
        ...(shipmentId ? { shipmentId } : {}),
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      };

      const saved = await createFirestoreDocWithServerTime(
        'files',
        fileId,
        metadata,
        'createdAt',
        user.idToken
      );

      if (!saved) {
        // Roll back orphaned blob if metadata persistence fails
        await del(blob.url, { token: blobToken }).catch(() => undefined);
        res.status(500).json({
          error: 'Uploaded file could not be recorded in Firestore metadata. Please retry.',
        });
        return;
      }

      res.status(201).json({
        id: fileId,
        fileName: displayName,
        fileUrl: accessUrl,
        blobPathname: blob.pathname,
        fileType: file.mimetype,
        fileSize: file.size,
        uploadedByUid: user.uid,
        category: rawCategory,
        access: policy.access,
        bookingId,
        shipmentId,
        entityType,
        entityId,
      });
    } catch (err) {
      console.error('Upload route error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unexpected server error during file upload.',
      });
    }
  });
});

// Secure authenticated file retrieval proxy (streams private Vercel Blobs after auth + ownership check)
app.get('/api/uploads/file', async (req, res) => {
  try {
    const fileId = req.query.id;
    if (!isSafeEntityId(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const user = await verifyFirebaseRequest(req.headers.authorization);
    const fileDoc = await fetchFirestoreDocument('files', fileId, user?.idToken);
    if (!fileDoc) {
      res.status(404).json({ error: 'File not found or access denied.' });
      return;
    }

    if (fileDoc.access !== 'public') {
      if (!user) {
        res.status(401).json({ error: 'Sign in required to access this document.' });
        return;
      }
      if (!canAccessFileRecord(user, fileDoc)) {
        res.status(403).json({ error: 'You do not have permission to view this file.' });
        return;
      }
    }

    const blobUrl = String(fileDoc.blobUrl || fileDoc.fileUrl || '');
    if (!isAllowedVercelBlobUrl(blobUrl)) {
      res.status(400).json({ error: 'Stored file URL failed host validation.' });
      return;
    }

    const upstream = await fetch(blobUrl);
    if (!upstream.ok) {
      res.status(404).json({ error: 'Stored file could not be retrieved from Vercel Blob.' });
      return;
    }

    const contentType = String(fileDoc.fileType || upstream.headers.get('content-type') || 'application/octet-stream');
    const safeName = sanitizeDisplayFilename(String(fileDoc.fileName || 'download'));
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', fileDoc.access === 'public' ? 'public, max-age=3600' : 'private, no-store');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);

    const arrayBuf = await upstream.arrayBuffer();
    res.send(Buffer.from(arrayBuf));
  } catch (err) {
    console.error('File retrieval error:', err);
    res.status(500).json({ error: 'Unable to retrieve file.' });
  }
});

// Secure authenticated delete endpoint -> removes from Vercel Blob + Firestore metadata
app.delete('/api/uploads/delete', async (req, res) => {
  try {
    const blobToken = getBlobToken();
    if (!blobToken) {
      res.status(503).json({
        error: 'BLOB_READ_WRITE_TOKEN is not configured on the server.',
      });
      return;
    }

    const user = await verifyFirebaseRequest(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const fileId = req.body?.fileId || req.query.id;
    if (!isSafeEntityId(fileId)) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }

    const fileDoc = await fetchFirestoreDocument('files', fileId, user.idToken);
    if (!fileDoc) {
      res.status(404).json({ error: 'File metadata not found.' });
      return;
    }

    if (!canDeleteFileRecord(user, fileDoc)) {
      res.status(403).json({ error: 'You do not have permission to delete this file.' });
      return;
    }

    const blobUrl = String(fileDoc.blobUrl || '');
    if (blobUrl && isAllowedVercelBlobUrl(blobUrl)) {
      await del(blobUrl, { token: blobToken }).catch((e) => {
        console.warn('Blob delete warning:', e);
      });
    }

    await deleteFirestoreDoc('files', fileId, user.idToken);
    res.json({ deleted: true, id: fileId });
  } catch (err) {
    console.error('File delete error:', err);
    res.status(500).json({ error: 'Unable to delete file.' });
  }
});

// Simple in-memory sliding-window rate limiter per IP + route
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

const ABUSIVE_TERMS = ['http://', 'https://', 'www.', '<script', 'viagra', 'casino', 'crypto giveaway', 'click here'];
function containsSpamOrAbuse(text: string): boolean {
  const lower = text.toLowerCase();
  return ABUSIVE_TERMS.some((term) => lower.includes(term));
}

// Public customer review submission (rate-limited, validated, always starts as pending)
const recentReviewFingerprints = new Map<string, number>();
app.post('/api/public/reviews', async (req, res) => {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
    if (!checkRateLimit(`review:${ip}`, 5, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many review submissions. Please wait a few minutes and try again.' });
      return;
    }

    const reviewerName = String(req.body?.reviewerName || '').trim();
    const rating = Number(req.body?.rating);
    const reviewText = String(req.body?.reviewText || '').trim();

    if (reviewerName.length < 2 || reviewerName.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
      return;
    }
    if (reviewText.length < 10 || reviewText.length > 800) {
      res.status(400).json({ error: 'Review text must be between 10 and 800 characters.' });
      return;
    }
    if (containsSpamOrAbuse(reviewerName) || containsSpamOrAbuse(reviewText)) {
      res.status(400).json({ error: 'Please remove links or prohibited content from your review.' });
      return;
    }

    const fingerprint = crypto
      .createHash('sha256')
      .update(`${reviewerName.toLowerCase()}|${reviewText.toLowerCase()}`)
      .digest('hex');
    const prevTs = recentReviewFingerprints.get(fingerprint);
    if (prevTs && Date.now() - prevTs < 60 * 60 * 1000) {
      res.status(409).json({ error: 'This review appears to have already been submitted recently.' });
      return;
    }

    const user = await verifyFirebaseRequest(req.headers.authorization);
    const reviewId = `rev_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
    const cfg = getFirebaseConfig();
    const projectId = cfg.projectId;
    const dbId = cfg.firestoreDatabaseId;
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbId)}/documents:commit`;
    const docName = `projects/${projectId}/databases/${dbId}/documents/customer_reviews/${reviewId}`;

    const fields: Record<string, Record<string, unknown>> = {
      reviewerName: { stringValue: reviewerName },
      rating: { integerValue: String(rating) },
      reviewText: { stringValue: reviewText },
      status: { stringValue: 'pending' },
    };
    if (user?.uid) fields.submittedByUid = { stringValue: user.uid };

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (user?.idToken) headers.Authorization = `Bearer ${user.idToken}`;

    const fsRes = await fetch(commitUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        writes: [
          { update: { name: docName, fields }, currentDocument: { exists: false } },
          {
            transform: {
              document: docName,
              fieldTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            },
          },
        ],
      }),
    });

    if (!fsRes.ok) {
      const text = await fsRes.text();
      console.warn('Review Firestore write failed:', fsRes.status, text.slice(0, 240));
      res.status(500).json({ error: 'Unable to save review right now. Please try again.' });
      return;
    }

    recentReviewFingerprints.set(fingerprint, Date.now());
    res.status(201).json({
      id: reviewId,
      status: 'pending',
      message: 'Thank you. Your review has been submitted and will appear once approved by our team.',
    });
  } catch (err) {
    console.error('Review submit error:', err);
    res.status(500).json({ error: 'Unable to process review submission.' });
  }
});

// Deterministic subscriber doc ID so duplicate checks work without exposing emails publicly
function subscriberDocId(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex').slice(0, 28);
  return `sub_${hash}`;
}

app.post('/api/public/newsletter/subscribe', async (req, res) => {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
    if (!checkRateLimit(`sub:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many subscription attempts. Please wait a few minutes.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const consent = Boolean(req.body?.consent);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!consent) {
      res.status(400).json({ error: 'Please confirm consent to receive email updates before subscribing.' });
      return;
    }

    const cfg = getFirebaseConfig();
    const subId = subscriberDocId(email);
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit`;
    const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/newsletter_subscribers/${subId}`;

    const fsRes = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                email: { stringValue: email },
                status: { stringValue: 'active' },
                source: { stringValue: 'homepage' },
              },
            },
            currentDocument: { exists: false },
          },
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'subscribedAt', setToServerValue: 'REQUEST_TIME' },
                { fieldPath: 'consentAt', setToServerValue: 'REQUEST_TIME' },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });

    if (fsRes.status === 409 || fsRes.status === 412 || fsRes.status === 400) {
      const errBody = await fsRes.text();
      if (errBody.includes('ALREADY_EXISTS') || errBody.includes('exists') || fsRes.status === 409) {
        res.status(409).json({
          alreadySubscribed: true,
          error: 'This email address is already registered with Kirenga Cargo Carriers updates.',
        });
        return;
      }
      console.warn('Newsletter subscribe rejected:', fsRes.status, errBody.slice(0, 240));
      res.status(400).json({ error: 'Unable to save subscription right now.' });
      return;
    }

    if (!fsRes.ok) {
      res.status(500).json({ error: 'Unable to save subscription right now.' });
      return;
    }

    res.status(201).json({
      subscribed: true,
      email,
      message: 'Thank you for subscribing to Kirenga Cargo Carriers updates.',
    });
  } catch (err) {
    console.error('Newsletter subscribe error:', err);
    res.status(500).json({ error: 'Unable to complete newsletter subscription.' });
  }
});

app.post('/api/public/newsletter/unsubscribe', async (req, res) => {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
    if (!checkRateLimit(`unsub:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const cfg = getFirebaseConfig();
    const subId = subscriberDocId(email);
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit`;
    const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/newsletter_subscribers/${subId}`;

    const fsRes = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                status: { stringValue: 'unsubscribed' },
              },
            },
            updateMask: { fieldPaths: ['status'] },
            currentDocument: { exists: true },
          },
          {
            transform: {
              document: docName,
              fieldTransforms: [
                { fieldPath: 'unsubscribedAt', setToServerValue: 'REQUEST_TIME' },
                { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
              ],
            },
          },
        ],
      }),
    });

    if (fsRes.status === 404 || fsRes.status === 412) {
      res.status(404).json({ error: 'No active subscription was found for that email address.' });
      return;
    }

    if (!fsRes.ok) {
      const txt = await fsRes.text();
      if (txt.includes('NOT_FOUND')) {
        res.status(404).json({ error: 'No active subscription was found for that email address.' });
        return;
      }
      res.status(500).json({ error: 'Unable to process unsubscribe request right now.' });
      return;
    }

    res.json({
      unsubscribed: true,
      message: 'You have been unsubscribed from Kirenga Cargo Carriers email updates.',
    });
  } catch (err) {
    console.error('Newsletter unsubscribe error:', err);
    res.status(500).json({ error: 'Unable to process unsubscribe request.' });
  }
});

// ---------------------------------------------------------------------------
// Secure Staff & Driver Invitation APIs (SHA-256 hashed single-use tokens)
// Plaintext tokens are NEVER persisted in Firestore or written to logs.
// ---------------------------------------------------------------------------
const VALID_DEPARTMENTS = new Set([
  'operations',
  'dispatch',
  'drivers',
  'finance',
  'warehouse',
  'customer_support',
  'management',
  'fleet_management',
  'documentation',
  'compliance',
]);

const VALID_EMPLOYMENT_CATEGORIES = new Set([
  'staff_only',
  'driver_only',
  'staff_and_driver',
]);

function generateInvitationToken(): { rawToken: string; tokenHash: string; invDocId: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const invDocId = `inv_${tokenHash.slice(0, 40)}`;
  return { rawToken, tokenHash, invDocId };
}

function hashInvitationToken(rawToken: string): { tokenHash: string; invDocId: string } {
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const invDocId = `inv_${tokenHash.slice(0, 40)}`;
  return { tokenHash, invDocId };
}

function buildInvitationRegistrationUrl(req: express.Request, rawToken: string): string {
  const originHeader = String(req.headers.origin || '').trim();
  if (originHeader && /^https?:\/\/[a-zA-Z0-9.:-]+$/.test(originHeader)) {
    return `${originHeader}/?invite=${encodeURIComponent(rawToken)}`;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${forwardedProto}://${host}/?invite=${encodeURIComponent(rawToken)}`;
}

app.post('/api/invitations/create', async (req, res) => {
  try {
    const user = await verifyFirebaseRequest(req.headers.authorization);
    if (!user || (user.role !== 'super_admin' && user.role !== 'admin')) {
      res.status(403).json({ error: 'Only Administrators can create staff invitations.' });
      return;
    }

    if (!checkRateLimit(`inv_create:${user.uid}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Rate limit reached for invitation creation. Please wait a few minutes.' });
      return;
    }

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim().slice(0, 40);
    const employmentCategory = String(req.body?.employmentCategory || 'staff_only');
    const requestedRole = String(req.body?.role || 'staff');
    const department = String(req.body?.department || 'operations');
    const jobTitle = String(req.body?.jobTitle || '').trim().slice(0, 100);
    const employmentType = String(req.body?.employmentType || 'Full-time').trim().slice(0, 60);
    const stationCountry = String(req.body?.stationCountry || 'Kenya').trim().slice(0, 60);
    const initialAccountStatus = String(req.body?.initialAccountStatus || 'active');
    const expiryHoursRaw = Number(req.body?.expiryHours || 72);
    const expiryHours = Number.isFinite(expiryHoursRaw)
      ? Math.max(1, Math.min(720, Math.round(expiryHoursRaw)))
      : 72;
    const allowEmployeeEditEmployment = Boolean(req.body?.allowEmployeeEditEmployment);
    const internalNotes = String(req.body?.internalNotes || '').trim().slice(0, 1000);

    if (fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({ error: 'Please enter the employee full name (2–120 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid employee email address.' });
      return;
    }
    if (!VALID_EMPLOYMENT_CATEGORIES.has(employmentCategory)) {
      res.status(400).json({ error: 'Invalid employment category.' });
      return;
    }
    if (!VALID_DEPARTMENTS.has(department)) {
      res.status(400).json({ error: 'Invalid department selected.' });
      return;
    }
    // Never allow inviting someone directly as super_admin
    const role: 'admin' | 'staff' = requestedRole === 'admin' && user.role === 'super_admin' ? 'admin' : 'staff';
    const accountStatus: 'active' | 'pending' = initialAccountStatus === 'pending' ? 'pending' : 'active';

    const rawPermissions = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
    const permissions = rawPermissions
      .map((p: unknown) => String(p || '').trim())
      .filter((p: string) => p.length > 0 && p.length <= 64)
      .slice(0, 30);

    const rawResponsibilities = Array.isArray(req.body?.responsibilities) ? req.body.responsibilities : [];
    const responsibilities = rawResponsibilities
      .map((r: unknown) => String(r || '').trim())
      .filter((r: string) => r.length > 0 && r.length <= 140)
      .slice(0, 30);

    const assignedRoles = {
      staffEnabled: employmentCategory !== 'driver_only',
      driverEnabled: employmentCategory === 'driver_only' || employmentCategory === 'staff_and_driver',
    };

    const { rawToken, tokenHash, invDocId } = generateInvitationToken();
    const expiresAt = new Date(Date.now() + expiryHours * 3600 * 1000);
    const invitationCode = `KCC-INV-${Date.now().toString(36).toUpperCase().slice(-5)}${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const docData: Record<string, unknown> = {
      invitationCode,
      tokenHash,
      email,
      fullName,
      phone,
      role,
      department,
      jobTitle: jobTitle || (employmentCategory === 'driver_only' ? 'Fleet Driver' : 'Operations Officer'),
      employmentType,
      employmentCategory,
      stationCountry,
      assignedRoles,
      permissions,
      responsibilities,
      initialAccountStatus: accountStatus,
      allowEmployeeEditEmployment,
      internalNotes,
      status: 'pending',
      expiresAt,
      invitedByUid: user.uid,
      invitedByEmail: user.email,
      resendCount: 0,
    };

    const saved = await createFirestoreDocWithServerTime(
      'staff_invitations',
      invDocId,
      docData,
      ['createdAt', 'updatedAt'],
      user.idToken
    );

    if (!saved) {
      res.status(500).json({ error: 'Unable to save invitation record in Firestore.' });
      return;
    }

    const registrationUrl = buildInvitationRegistrationUrl(req, rawToken);
    res.status(201).json({
      id: invDocId,
      invitationCode,
      email,
      fullName,
      status: 'pending',
      expiresAt: expiresAt.toISOString(),
      registrationUrl,
    });
  } catch (err) {
    console.error('Create invitation error:', err);
    res.status(500).json({ error: 'Unexpected server error while creating invitation.' });
  }
});

app.post('/api/invitations/resend', async (req, res) => {
  try {
    const user = await verifyFirebaseRequest(req.headers.authorization);
    if (!user || (user.role !== 'super_admin' && user.role !== 'admin')) {
      res.status(403).json({ error: 'Only Administrators can resend or rotate invitations.' });
      return;
    }

    if (!checkRateLimit(`inv_resend:${user.uid}`, 20, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Rate limit reached. Please wait a few minutes.' });
      return;
    }

    const oldInvId = String(req.body?.invitationId || '');
    if (!/^inv_[a-f0-9]{40}$/.test(oldInvId)) {
      res.status(400).json({ error: 'Invalid invitation ID.' });
      return;
    }

    const existing = await fetchFirestoreDocument('staff_invitations', oldInvId, user.idToken);
    if (!existing) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }
    if (existing.status === 'accepted') {
      res.status(409).json({ error: 'This invitation has already been accepted and cannot be resent.' });
      return;
    }

    const expiryHoursRaw = Number(req.body?.expiryHours || 72);
    const expiryHours = Number.isFinite(expiryHoursRaw)
      ? Math.max(1, Math.min(720, Math.round(expiryHoursRaw)))
      : 72;

    // Issue a brand new cryptographic token & revoke the old invitation doc
    const { rawToken, tokenHash, invDocId } = generateInvitationToken();
    const expiresAt = new Date(Date.now() + expiryHours * 3600 * 1000);

    const newDoc: Record<string, unknown> = {
      invitationCode: existing.invitationCode || `KCC-INV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      tokenHash,
      email: String(existing.email || '').toLowerCase(),
      fullName: String(existing.fullName || ''),
      phone: String(existing.phone || ''),
      role: existing.role === 'admin' && user.role === 'super_admin' ? 'admin' : 'staff',
      department: String(existing.department || 'operations'),
      jobTitle: String(existing.jobTitle || ''),
      employmentType: String(existing.employmentType || 'Full-time'),
      employmentCategory: String(existing.employmentCategory || 'staff_only'),
      stationCountry: String(existing.stationCountry || 'Kenya'),
      assignedRoles: existing.assignedRoles || { staffEnabled: true, driverEnabled: false },
      permissions: Array.isArray(existing.permissions) ? existing.permissions : [],
      responsibilities: Array.isArray(existing.responsibilities) ? existing.responsibilities : [],
      initialAccountStatus: existing.initialAccountStatus === 'pending' ? 'pending' : 'active',
      allowEmployeeEditEmployment: Boolean(existing.allowEmployeeEditEmployment),
      internalNotes: String(existing.internalNotes || ''),
      status: 'pending',
      expiresAt,
      invitedByUid: user.uid,
      invitedByEmail: user.email,
      resendCount: Number(existing.resendCount || 0) + 1,
      replacedInvitationId: oldInvId,
    };

    const created = await createFirestoreDocWithServerTime(
      'staff_invitations',
      invDocId,
      newDoc,
      ['createdAt', 'updatedAt'],
      user.idToken
    );
    if (!created) {
      res.status(500).json({ error: 'Unable to rotate invitation link.' });
      return;
    }

    await updateFirestoreDocFields(
      'staff_invitations',
      oldInvId,
      { status: 'revoked', revokedReason: 'Rotated via resend' },
      ['updatedAt'],
      user.idToken
    );

    const registrationUrl = buildInvitationRegistrationUrl(req, rawToken);
    res.json({
      id: invDocId,
      oldId: oldInvId,
      email: newDoc.email,
      fullName: newDoc.fullName,
      expiresAt: expiresAt.toISOString(),
      registrationUrl,
    });
  } catch (err) {
    console.error('Resend invitation error:', err);
    res.status(500).json({ error: 'Unexpected error while rotating invitation.' });
  }
});

app.get('/api/public/invitations/validate', async (req, res) => {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon')
      .split(',')[0]
      .trim();
    if (!checkRateLimit(`inv_val:${ip}`, 30, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many validation attempts. Please wait a moment.' });
      return;
    }

    const rawToken = String(req.query.token || '').trim();
    if (!rawToken || rawToken.length < 24 || rawToken.length > 200 || !/^[A-Za-z0-9_-]+$/.test(rawToken)) {
      res.status(400).json({ valid: false, reason: 'invalid', error: 'This invitation link is invalid or malformed.' });
      return;
    }

    const { tokenHash, invDocId } = hashInvitationToken(rawToken);
    const inv = await fetchFirestoreDocument('staff_invitations', invDocId);
    if (!inv) {
      res.status(404).json({ valid: false, reason: 'not_found', error: 'Invitation link not found or no longer valid.' });
      return;
    }

    // Constant-time hash comparison
    const storedHash = String(inv.tokenHash || '');
    const a = Buffer.from(storedHash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(404).json({ valid: false, reason: 'invalid', error: 'Invitation verification failed.' });
      return;
    }

    const status = String(inv.status || '');
    if (status === 'accepted') {
      res.status(410).json({
        valid: false,
        reason: 'accepted',
        error: 'This invitation has already been used to register an employee account.',
      });
      return;
    }
    if (status === 'revoked') {
      res.status(410).json({
        valid: false,
        reason: 'revoked',
        error: 'This invitation link has been revoked by an administrator. Please request a new invitation.',
      });
      return;
    }
    if (status === 'expired') {
      res.status(410).json({
        valid: false,
        reason: 'expired',
        error: 'This invitation link has expired. Please ask your administrator to resend it.',
      });
      return;
    }

    const expiresAtRaw = inv.expiresAt ? String(inv.expiresAt) : '';
    const expiresMs = expiresAtRaw ? new Date(expiresAtRaw).getTime() : 0;
    if (expiresMs && expiresMs < Date.now()) {
      res.status(410).json({
        valid: false,
        reason: 'expired',
        error: 'This invitation link has expired. Please ask your administrator to send a fresh invitation.',
      });
      return;
    }

    // Return ONLY safe non-sensitive registration metadata (never expose tokenHash or internalNotes)
    res.json({
      valid: true,
      inviteId: invDocId,
      invitationCode: inv.invitationCode,
      email: inv.email,
      fullName: inv.fullName,
      phone: inv.phone || '',
      role: inv.role === 'admin' ? 'admin' : 'staff',
      department: inv.department || 'operations',
      jobTitle: inv.jobTitle || '',
      employmentType: inv.employmentType || 'Full-time',
      employmentCategory: inv.employmentCategory || 'staff_only',
      stationCountry: inv.stationCountry || 'Kenya',
      assignedRoles: inv.assignedRoles || { staffEnabled: true, driverEnabled: false },
      permissions: Array.isArray(inv.permissions) ? inv.permissions : [],
      responsibilities: Array.isArray(inv.responsibilities) ? inv.responsibilities : [],
      initialAccountStatus: inv.initialAccountStatus === 'pending' ? 'pending' : 'active',
      allowEmployeeEditEmployment: Boolean(inv.allowEmployeeEditEmployment),
      expiresAt: expiresAtRaw,
    });
  } catch (err) {
    console.error('Validate invitation error:', err);
    res.status(500).json({ valid: false, error: 'Unable to validate invitation link right now.' });
  }
});

// ---------------------------------------------------------------------------
// Public Customer Self-Registration Validation (rate-limited, never logs passwords)
// ---------------------------------------------------------------------------
app.post('/api/customer/validate-registration', (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  if (!checkRateLimit(`cust_reg:${ip}`, 20, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Too many registration attempts. Please wait a few minutes and try again.' });
    return;
  }

  const firstName = String(req.body?.firstName || '').trim();
  const lastName = String(req.body?.lastName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const country = String(req.body?.country || '').trim();
  const city = String(req.body?.city || '').trim();
  const address = String(req.body?.address || '').trim();
  const termsAccepted = Boolean(req.body?.termsAccepted);
  const privacyAccepted = Boolean(req.body?.privacyAccepted);
  const marketingConsent = Boolean(req.body?.marketingConsent);

  const allowedCountries = new Set([
    'Kenya',
    'Uganda',
    'Tanzania',
    'Rwanda',
    'Democratic Republic of Congo',
  ]);

  if (firstName.length < 2 || firstName.length > 80) {
    res.status(400).json({ error: 'Please enter a valid first name (2–80 characters).' });
    return;
  }
  if (lastName.length < 2 || lastName.length > 80) {
    res.status(400).json({ error: 'Please enter a valid last name (2–80 characters).' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (phone.length < 6 || phone.length > 40) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  if (!allowedCountries.has(country)) {
    res.status(400).json({ error: 'Please select one of our operating countries.' });
    return;
  }
  if (city.length < 2 || city.length > 80) {
    res.status(400).json({ error: 'Please enter a valid city name.' });
    return;
  }
  if (address.length < 3 || address.length > 240) {
    res.status(400).json({ error: 'Please enter your residential or business address.' });
    return;
  }
  if (!termsAccepted || !privacyAccepted) {
    res.status(400).json({
      error: 'You must accept the Terms and Conditions and Privacy Policy to create an account.',
    });
    return;
  }

  res.json({
    valid: true,
    assignedRole: 'customer',
    normalized: {
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.slice(0, 120),
      email,
      phone,
      country,
      city,
      address,
      termsAccepted: true,
      privacyAccepted: true,
      marketingConsent,
    },
  });
});

// ---------------------------------------------------------------------------
// Google Maps Platform Status & Server-Side Geocoding Proxy (CF1 CORS-safe)
// ---------------------------------------------------------------------------
app.get('/api/maps/status', (_req, res) => {
  const browserKeySet = Boolean((process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim());
  const geocodeKeySet = Boolean(
    (process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()
  );
  res.json({
    browserKeyConfigured: browserKeySet,
    geocodingConfigured: geocodeKeySet,
    requiredEnvVar: 'VITE_GOOGLE_MAPS_API_KEY',
    optionalServerEnvVar: 'GOOGLE_MAPS_SERVER_API_KEY',
    requiredApis: [
      'Maps JavaScript API',
      'Routes API',
      'Places API (New)',
      'Geocoding API',
    ],
  });
});

app.post('/api/maps/geocode', async (req, res) => {
  try {
    const user = await verifyFirebaseRequest(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (user.role !== 'admin' && user.role !== 'super_admin') {
      res.status(403).json({ error: 'Administrator privileges required to geocode addresses.' });
      return;
    }
    if (!checkRateLimit(`geocode:${user.uid}`, 30, 15 * 60 * 1000)) {
      res.status(429).json({ error: 'Geocoding rate limit reached. Please wait a moment and retry.' });
      return;
    }

    const geocodeKey = (
      process.env.GOOGLE_MAPS_SERVER_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    if (!geocodeKey) {
      res.status(503).json({
        error:
          'Geocoding API key is not configured. Set GOOGLE_MAPS_SERVER_API_KEY (or VITE_GOOGLE_MAPS_API_KEY) in your deployment environment.',
      });
      return;
    }

    const rawAddress = String(req.body?.address || '').trim();
    if (rawAddress.length < 3 || rawAddress.length > 260) {
      res.status(400).json({ error: 'Please provide a valid street address or city name to look up.' });
      return;
    }

    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', rawAddress);
    url.searchParams.set('key', geocodeKey);

    const apiRes = await fetch(url.toString());
    if (apiRes.status === 429) {
      res.status(429).json({ error: 'Google Maps Geocoding quota reached. Please try again later.' });
      return;
    }
    const data = (await apiRes.json().catch(() => ({}))) as {
      status?: string;
      error_message?: string;
      results?: {
        formatted_address?: string;
        geometry?: { location?: { lat?: number; lng?: number } };
      }[];
    };

    if (data.status === 'OVER_QUERY_LIMIT') {
      res.status(429).json({ error: 'Google Maps Geocoding quota exceeded.' });
      return;
    }
    if (data.status === 'REQUEST_DENIED') {
      res.status(403).json({
        error:
          data.error_message ||
          'Geocoding request denied. Verify that Geocoding API is enabled and key restrictions permit server calls.',
      });
      return;
    }
    if (data.status !== 'OK' || !data.results || data.results.length === 0) {
      res.status(404).json({
        error: 'No exact coordinates found for that address. Try adding the city and country, or enter coordinates manually.',
      });
      return;
    }

    const first = data.results[0];
    const lat = first?.geometry?.location?.lat;
    const lng = first?.geometry?.location?.lng;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      res.status(404).json({ error: 'Geocoding response did not include numeric coordinates.' });
      return;
    }

    res.json({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      formattedAddress: first.formatted_address || rawAddress,
    });
  } catch (err) {
    console.error('Geocode proxy error:', err);
    res.status(500).json({ error: 'Unable to look up address coordinates right now.' });
  }
});

// ---------------------------------------------------------------------------
// Global Search Engine Discovery: /robots.txt, /sitemap.xml, Redirects, IndexNow
// ---------------------------------------------------------------------------
const PUBLIC_SITEMAP_ROUTES: { path: string; changefreq: string; priority: string }[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/services', changefreq: 'monthly', priority: '0.9' },
  { path: '/destinations', changefreq: 'monthly', priority: '0.9' },
  { path: '/fleet', changefreq: 'monthly', priority: '0.8' },
  { path: '/track', changefreq: 'daily', priority: '0.9' },
  { path: '/book', changefreq: 'weekly', priority: '0.9' },
  { path: '/about', changefreq: 'monthly', priority: '0.7' },
  { path: '/contact', changefreq: 'monthly', priority: '0.8' },
  { path: '/kenya-cargo-services', changefreq: 'monthly', priority: '0.9' },
  { path: '/uganda-cargo-services', changefreq: 'monthly', priority: '0.8' },
  { path: '/tanzania-cargo-services', changefreq: 'monthly', priority: '0.8' },
  { path: '/rwanda-cargo-services', changefreq: 'monthly', priority: '0.8' },
  { path: '/drc-cargo-services', changefreq: 'monthly', priority: '0.8' },
  { path: '/terms', changefreq: 'yearly', priority: '0.3' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
  { path: '/shipping-policy', changefreq: 'yearly', priority: '0.4' },
];

function resolveCanonicalBaseUrl(req: express.Request): string {
  const configured = (process.env.SITE_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[a-zA-Z0-9.:-]+$/.test(configured)) {
    return configured;
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = resolveCanonicalBaseUrl(req);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      'Disallow: /staff',
      'Disallow: /driver',
      'Disallow: /customer',
      'Disallow: /login',
      'Disallow: /register',
      'Disallow: /*?invite=',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = resolveCanonicalBaseUrl(req);
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = PUBLIC_SITEMAP_ROUTES.map(
    (r) =>
      `  <url>\n    <loc>${escapeXml(`${baseUrl}${r.path}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`
  ).join('\n');

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  );
});

// Optional IndexNow ownership key verification (active ONLY when owner sets INDEXNOW_KEY env var)
app.get('/:filename.txt', (req, res, next) => {
  const key = (process.env.INDEXNOW_KEY || '').trim();
  if (key && req.params.filename === key) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(key);
    return;
  }
  next();
});

// Clean SEO redirects for legacy/alias paths
const LEGACY_REDIRECTS: Record<string, string> = {
  '/home': '/',
  '/tracking': '/track',
  '/track-shipment': '/track',
  '/booking': '/book',
  '/book-cargo': '/book',
  '/about-us': '/about',
  '/contact-us': '/contact',
  '/our-services': '/services',
  '/our-fleet': '/fleet',
  '/routes': '/destinations',
};
for (const [fromPath, toPath] of Object.entries(LEGACY_REDIRECTS)) {
  app.get(fromPath, (_req, res) => {
    res.redirect(301, toPath);
  });
}

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kirenga Cargo Carriers server listening on http://localhost:${PORT}`);
  });
}

void startServer();
