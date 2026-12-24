import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface FirebaseConfigSummary {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedConfig: FirebaseConfigSummary | null = null;

export function getFirebaseConfig(): FirebaseConfigSummary {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
    projectId: string;
    firestoreDatabaseId?: string;
  };
  cachedConfig = {
    projectId: raw.projectId,
    firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
  };
  return cachedConfig;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
  role: 'super_admin' | 'admin' | 'staff' | 'customer';
  department: string;
  status: string;
}

const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'kirengacargocarriers@gmail.com';
const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase public verification certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = match ? Number(match[1]) * 1000 : 3600 * 1000;
  certCache = { certs, expiresAt: now + Math.max(60_000, ttlMs) };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf-8')) as T;
}

export function isSafeEntityId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) and loads the caller's
 * role, department, and status from Firestore using the caller's own Bearer token.
 */
export async function verifyFirebaseRequest(
  authHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = decodeBase64UrlJson(headerB64);
    payload = decodeBase64UrlJson(payloadB64);
  } catch {
    return null;
  }

  const { projectId } = getFirebaseConfig();
  if (header.alg !== 'RS256' || !header.kid) return null;
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!payload.sub || !isSafeEntityId(payload.sub)) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) return null;
  if (!payload.iat || payload.iat > nowSec + 60) return null;

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigBuf = Buffer.from(
    signatureB64.replace(/-/g, '+').replace(/_/g, '/'),
    'base64'
  );
  if (!verifier.verify(cert, sigBuf)) return null;

  const email = String(payload.email || '').toLowerCase();
  const emailVerified = Boolean(payload.email_verified);

  // Resolve role & department from Firestore users/{uid}
  const userDoc = await fetchFirestoreDocument('users', payload.sub, idToken);
  const roleFromDoc = userDoc?.role ? String(userDoc.role) : null;
  const deptFromDoc = userDoc?.department ? String(userDoc.department) : 'none';
  const statusFromDoc = userDoc?.status ? String(userDoc.status) : 'active';

  const isBootstrapped =
    emailVerified && email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase();

  const role: VerifiedFirebaseUser['role'] = isBootstrapped
    ? 'super_admin'
    : roleFromDoc === 'super_admin' ||
      roleFromDoc === 'admin' ||
      roleFromDoc === 'staff' ||
      roleFromDoc === 'customer'
    ? roleFromDoc
    : 'customer';

  if (!isBootstrapped && statusFromDoc !== 'active') {
    return null;
  }

  return {
    uid: payload.sub,
    email,
    emailVerified,
    idToken,
    role,
    department: deptFromDoc,
    status: isBootstrapped ? 'active' : statusFromDoc,
  };
}

function firestoreBaseUrl(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
}

function decodeFirestoreValue(val: Record<string, unknown> | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] }).values || [];
    return arr.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields =
      (val.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export async function fetchFirestoreDocument(
  collectionName: string,
  docId: string,
  idToken?: string
): Promise<Record<string, unknown> | null> {
  if (!isSafeEntityId(collectionName) || !isSafeEntityId(docId)) return null;
  const headers: Record<string, string> = {};
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  try {
    const res = await fetch(`${firestoreBaseUrl()}/${collectionName}/${docId}`, { headers });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
    if (!json.fields) return null;
    const out: Record<string, unknown> = { id: docId };
    for (const [k, v] of Object.entries(json.fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  } catch {
    return null;
  }
}

function encodeFirestoreValue(val: unknown): Record<string, unknown> {
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => encodeFirestoreValue(item)),
      },
    };
  }
  if (val && typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

/**
 * Creates a Firestore document using commit + REQUEST_TIME serverTimestamp transforms
 * while forwarding the caller's verified Firebase Auth token.
 */
export async function createFirestoreDocWithServerTime(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  timestampField: string | string[],
  idToken: string
): Promise<boolean> {
  if (!isSafeEntityId(collectionName) || !isSafeEntityId(docId)) return false;
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit`;
  const docName = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/${collectionName}/${docId}`;

  const fields: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined && v !== null && v !== '') {
      fields[k] = encodeFirestoreValue(v);
    }
  }

  const tsFields = Array.isArray(timestampField) ? timestampField : [timestampField];
  const body = {
    writes: [
      {
        update: { name: docName, fields },
        currentDocument: { exists: false },
      },
      {
        transform: {
          document: docName,
          fieldTransforms: tsFields.map((fp) => ({
            fieldPath: fp,
            setToServerValue: 'REQUEST_TIME',
          })),
        },
      },
    ],
  };

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    console.warn('Firestore commit metadata failed:', res.status, errText.slice(0, 300));
    return false;
  }
  return true;
}

export async function updateFirestoreDocFields(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  serverTimestampFields: string[],
  idToken: string
): Promise<boolean> {
  if (!isSafeEntityId(collectionName) || !isSafeEntityId(docId)) return false;
  const { projectId, firestoreDatabaseId } = getFirebaseConfig();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit`;
  const docName = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/${collectionName}/${docId}`;

  const fields: Record<string, Record<string, unknown>> = {};
  const fieldPaths: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
      fieldPaths.push(k);
    }
  }

  const writes: Record<string, unknown>[] = [];
  if (fieldPaths.length > 0) {
    writes.push({
      update: { name: docName, fields },
      updateMask: { fieldPaths },
      currentDocument: { exists: true },
    });
  }
  if (serverTimestampFields.length > 0) {
    writes.push({
      transform: {
        document: docName,
        fieldTransforms: serverTimestampFields.map((fp) => ({
          fieldPath: fp,
          setToServerValue: 'REQUEST_TIME',
        })),
      },
    });
  }

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    const errText = await res.text();
    console.warn('Firestore update failed:', res.status, errText.slice(0, 300));
    return false;
  }
  return true;
}

export async function deleteFirestoreDoc(
  collectionName: string,
  docId: string,
  idToken: string
): Promise<boolean> {
  if (!isSafeEntityId(collectionName) || !isSafeEntityId(docId)) return false;
  const res = await fetch(`${firestoreBaseUrl()}/${collectionName}/${docId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return res.ok || res.status === 404;
}
