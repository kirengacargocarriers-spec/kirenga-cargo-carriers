import crypto from 'crypto';
import type { VerifiedFirebaseUser } from './firebaseVerify.ts';
import { fetchFirestoreDocument, isSafeEntityId } from './firebaseVerify.ts';

export type UploadCategory =
  | 'branding_logo'
  | 'branding_banner'
  | 'profile_photo'
  | 'booking_doc'
  | 'shipment_photo'
  | 'invoice_receipt'
  | 'driver_doc'
  | 'vehicle_media'
  | 'pod'
  | 'support_attachment'
  | 'promotion_media';

export interface CategoryPolicy {
  access: 'public' | 'private';
  maxBytes: number;
  allowedMimes: string[];
  label: string;
}

const IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const DOC_AND_IMAGE_MIMES = [...IMAGE_MIMES, 'application/pdf'];

export const CATEGORY_POLICIES: Record<UploadCategory, CategoryPolicy> = {
  branding_logo: {
    access: 'public',
    maxBytes: 5 * 1024 * 1024,
    allowedMimes: IMAGE_MIMES,
    label: 'Company Logo',
  },
  branding_banner: {
    access: 'public',
    maxBytes: 8 * 1024 * 1024,
    allowedMimes: IMAGE_MIMES,
    label: 'Website Banner / Gallery Photo',
  },
  profile_photo: {
    access: 'public',
    maxBytes: 4 * 1024 * 1024,
    allowedMimes: IMAGE_MIMES,
    label: 'Profile Photograph',
  },
  booking_doc: {
    access: 'private',
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Cargo Booking Document',
  },
  shipment_photo: {
    access: 'private',
    maxBytes: 8 * 1024 * 1024,
    allowedMimes: IMAGE_MIMES,
    label: 'Shipment Photograph',
  },
  invoice_receipt: {
    access: 'private',
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Invoice / Receipt',
  },
  driver_doc: {
    access: 'private',
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Driver Document',
  },
  vehicle_media: {
    access: 'public',
    maxBytes: 8 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Vehicle Photo / Document',
  },
  pod: {
    access: 'private',
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Proof of Delivery',
  },
  support_attachment: {
    access: 'private',
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: DOC_AND_IMAGE_MIMES,
    label: 'Support Attachment',
  },
  promotion_media: {
    access: 'public',
    maxBytes: 8 * 1024 * 1024,
    allowedMimes: IMAGE_MIMES,
    label: 'Promotional Campaign Poster / Media',
  },
};

export function isValidCategory(value: unknown): value is UploadCategory {
  return typeof value === 'string' && value in CATEGORY_POLICIES;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

/**
 * Verifies file magic bytes match the claimed MIME type so renamed executable/HTML files are rejected.
 */
export function validateMagicBytes(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 4) return false;
  if (mime === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/gif') {
    return buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46;
  }
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

export function isAdmin(user: VerifiedFirebaseUser): boolean {
  return user.role === 'super_admin' || user.role === 'admin';
}

export function isDept(user: VerifiedFirebaseUser, depts: string[]): boolean {
  return user.role === 'staff' && depts.includes(user.department);
}

/**
 * Enforces role, department, and record-ownership checks server-side before upload.
 * Never trusts client-supplied paths or ownership claims.
 */
export async function canUploadToCategory(
  user: VerifiedFirebaseUser,
  category: UploadCategory,
  options: {
    bookingId?: string;
    shipmentId?: string;
    entityId?: string;
  }
): Promise<{ allowed: boolean; reason?: string }> {
  if (category === 'branding_logo' || category === 'branding_banner' || category === 'promotion_media') {
    return isAdmin(user)
      ? { allowed: true }
      : { allowed: false, reason: 'Only administrators can upload company branding or promotional campaign media.' };
  }

  if (category === 'profile_photo') {
    if (isAdmin(user)) return { allowed: true };
    if (options.entityId && options.entityId !== user.uid) {
      return { allowed: false, reason: 'You can only upload your own profile photograph.' };
    }
    return { allowed: true };
  }

  if (category === 'vehicle_media' || category === 'driver_doc') {
    return isAdmin(user) || isDept(user, ['operations', 'dispatch', 'management'])
      ? { allowed: true }
      : { allowed: false, reason: 'Only operations, dispatch, or admin staff can upload fleet or driver files.' };
  }

  if (category === 'shipment_photo') {
    return isAdmin(user) ||
      isDept(user, ['operations', 'dispatch', 'warehouse', 'drivers', 'management'])
      ? { allowed: true }
      : { allowed: false, reason: 'Your department does not have permission to upload shipment photos.' };
  }

  if (category === 'pod') {
    if (isAdmin(user) || isDept(user, ['operations', 'dispatch', 'warehouse', 'management'])) {
      return { allowed: true };
    }
    if (isDept(user, ['drivers'])) {
      if (!options.shipmentId || !isSafeEntityId(options.shipmentId)) {
        return { allowed: true };
      }
      const shipment = await fetchFirestoreDocument('shipments', options.shipmentId, user.idToken);
      if (shipment && shipment.assignedDriverUid === user.uid) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'Drivers can only upload Proof of Delivery for assigned shipments.' };
    }
    return { allowed: false, reason: 'Only authorized drivers, operations, or admins can upload Proof of Delivery.' };
  }

  if (category === 'invoice_receipt') {
    if (isAdmin(user) || isDept(user, ['finance', 'operations', 'management'])) {
      return { allowed: true };
    }
    if (user.role === 'customer') {
      if (options.entityId && isSafeEntityId(options.entityId)) {
        const inv = await fetchFirestoreDocument('invoices', options.entityId, user.idToken);
        if (inv && inv.customerUid && inv.customerUid !== user.uid) {
          return { allowed: false, reason: 'You can only attach receipts to your own invoices.' };
        }
      }
      return { allowed: true };
    }
    return { allowed: false, reason: 'Not authorized to upload invoices or receipts.' };
  }

  if (category === 'booking_doc') {
    if (isAdmin(user) || isDept(user, ['operations', 'dispatch', 'customer_support', 'management'])) {
      return { allowed: true };
    }
    if (user.role === 'customer') {
      if (options.bookingId && isSafeEntityId(options.bookingId)) {
        const bk = await fetchFirestoreDocument('bookings', options.bookingId, user.idToken);
        if (bk && bk.customerUid && bk.customerUid !== user.uid) {
          return { allowed: false, reason: 'You can only upload documents to your own bookings.' };
        }
      }
      return { allowed: true };
    }
    return { allowed: false, reason: 'Not authorized to upload booking documents.' };
  }

  if (category === 'support_attachment') {
    if (isAdmin(user) || isDept(user, ['customer_support', 'operations', 'management'])) {
      return { allowed: true };
    }
    if (user.role === 'customer') {
      if (options.entityId && isSafeEntityId(options.entityId)) {
        const tkt = await fetchFirestoreDocument('support_tickets', options.entityId, user.idToken);
        if (tkt && tkt.customerUid && tkt.customerUid !== user.uid) {
          return { allowed: false, reason: 'You can only attach files to your own support tickets.' };
        }
      }
      return { allowed: true };
    }
    return { allowed: false, reason: 'Not authorized to upload support attachments.' };
  }

  return { allowed: false, reason: 'Unsupported upload category.' };
}

export function canAccessFileRecord(
  user: VerifiedFirebaseUser,
  fileDoc: Record<string, unknown>
): boolean {
  if (fileDoc.access === 'public') return true;
  if (isAdmin(user)) return true;
  if (fileDoc.uploadedByUid === user.uid) return true;

  const category = String(fileDoc.category || '');
  if (
    (category === 'booking_doc' || category === 'shipment_photo' || category === 'pod') &&
    isDept(user, ['operations', 'dispatch', 'warehouse', 'customer_support', 'drivers', 'management'])
  ) {
    return true;
  }
  if (
    category === 'invoice_receipt' &&
    isDept(user, ['finance', 'operations', 'management'])
  ) {
    return true;
  }
  if (
    category === 'driver_doc' &&
    isDept(user, ['operations', 'dispatch', 'management'])
  ) {
    return true;
  }
  if (
    category === 'support_attachment' &&
    isDept(user, ['customer_support', 'operations', 'management'])
  ) {
    return true;
  }
  return false;
}

export function canDeleteFileRecord(
  user: VerifiedFirebaseUser,
  fileDoc: Record<string, unknown>
): boolean {
  if (isAdmin(user)) return true;
  const category = String(fileDoc.category || '');
  if (category === 'branding_logo' || category === 'branding_banner' || category === 'promotion_media') {
    return false;
  }
  if (fileDoc.uploadedByUid === user.uid) return true;
  if (
    (category === 'vehicle_media' || category === 'driver_doc' || category === 'shipment_photo') &&
    isDept(user, ['operations', 'dispatch', 'management'])
  ) {
    return true;
  }
  if (category === 'invoice_receipt' && isDept(user, ['finance', 'management'])) {
    return true;
  }
  return false;
}

export function buildServerBlobPathname(
  category: UploadCategory,
  uid: string,
  mimeType: string
): string {
  const ext = MIME_TO_EXT[mimeType] || 'bin';
  const rand = crypto.randomBytes(12).toString('hex');
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'user';
  return `kirenga/${category}/${safeUid}/${Date.now()}_${rand}.${ext}`;
}

export function sanitizeDisplayFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || 'file';
  return base.replace(/[^a-zA-Z0-9._ -]/g, '_').trim().slice(0, 140) || 'file';
}

export function isAllowedVercelBlobUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname.endsWith('.blob.vercel-storage.com') ||
      parsed.hostname.endsWith('.public.blob.vercel-storage.com')
    );
  } catch {
    return false;
  }
}
