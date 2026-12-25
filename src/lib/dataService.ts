import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
  arrayUnion,
  increment,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_CAMPAIGN_CATEGORIES,
  DEFAULT_DEPARTMENT_PERMISSIONS,
  DEFAULT_WEBSITE_SETTINGS,
  DEPARTMENTS,
  generateReference,
  generateTrackingNumber,
  REGIONAL_CORRIDOR_TEMPLATES,
  STARTER_CHRISTMAS_CAMPAIGN,
} from './constants';
import type {
  AccountStatus,
  AnnouncementType,
  AuditLog,
  CampaignCategoryRecord,
  CargoBooking,
  CargoRoute,
  CustomerProfile,
  CustomerReview,
  DepartmentRecord,
  DestinationPoint,
  Driver,
  DriverAssignment,
  DriverDocumentRef,
  DriverProfile,
  DriverVerificationStatus,
  EmploymentCategory,
  Expense,
  FileMetadata,
  IncidentReport,
  IntegrationSettings,
  InvitationStatus,
  Invoice,
  NewsletterCampaign,
  NewsletterDeliveryLog,
  NewsletterSubscriber,
  NotificationItem,
  Office,
  Payment,
  PromotionCampaign,
  PublicTracking,
  PublicTrackingEvent,
  ReviewStatus,
  Shipment,
  ShipmentStatus,
  SiteAnnouncement,
  StaffDepartment,
  StaffInvitation,
  StaffRecord,
  SupportTicket,
  Testimonial,
  TrackingEvent,
  TrackingSource,
  UploadCategory,
  UserAccount,
  UserInvite,
  Vehicle,
  WebsiteSettings,
} from '../types';

function cleanStr(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function cleanNum(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function omitEmpty<T extends Record<string, any>>(obj: T): Partial<T> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== '') {
      out[k] = v;
    }
  }
  return out as Partial<T>;
}

export async function logAudit(
  actor: Pick<UserAccount, 'uid' | 'email' | 'role'>,
  action: string,
  entityType: string,
  summary: string,
  entityId?: string
): Promise<void> {
  try {
    const logRef = doc(collection(db, 'audit_logs'));
    const payload = omitEmpty<AuditLog>({
      actorUid: actor.uid,
      actorEmail: cleanStr(actor.email, 160),
      actorRole: cleanStr(actor.role, 40),
      action: cleanStr(action, 100),
      entityType: cleanStr(entityType, 60),
      entityId: entityId ? cleanStr(entityId, 128) : undefined,
      summary: cleanStr(summary, 400),
      createdAt: serverTimestamp(),
    });
    await setDoc(logRef, payload);
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

export interface UploadStatusResponse {
  provider: 'vercel_blob';
  configured: boolean;
  requiredEnvVar: string;
}

export async function fetchUploadStatus(): Promise<UploadStatusResponse> {
  try {
    const res = await fetch('/api/uploads/status');
    if (!res.ok) {
      return { provider: 'vercel_blob', configured: false, requiredEnvVar: 'BLOB_READ_WRITE_TOKEN' };
    }
    return (await res.json()) as UploadStatusResponse;
  } catch {
    return { provider: 'vercel_blob', configured: false, requiredEnvVar: 'BLOB_READ_WRITE_TOKEN' };
  }
}

export interface UploadAssetOptions {
  bookingId?: string;
  shipmentId?: string;
  entityType?: string;
  entityId?: string;
  onProgress?: (percent: number) => void;
}

export async function uploadAssetFile(
  file: File,
  category: UploadCategory,
  options: UploadAssetOptions = {}
): Promise<FileMetadata> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in with your Kirenga account before uploading files.');
  }
  const idToken = await currentUser.getIdToken();

  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);
  if (options.bookingId) formData.append('bookingId', options.bookingId);
  if (options.shipmentId) formData.append('shipmentId', options.shipmentId);
  if (options.entityType) formData.append('entityType', options.entityType);
  if (options.entityId) formData.append('entityId', options.entityId);

  return await new Promise<FileMetadata>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads/upload', true);
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && options.onProgress) {
        const pct = Math.max(0, Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        options.onProgress(pct);
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file. Please retry.'));
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          if (options.onProgress) options.onProgress(100);
          resolve(parsed as FileMetadata);
        } else {
          reject(new Error(parsed.error || `Upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };
    xhr.send(formData);
  });
}

export async function deleteUploadedFile(fileId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication required to delete files.');
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/uploads/delete', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ fileId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Unable to delete file.');
  }
}

export async function fetchProtectedBlobObjectUrl(fileUrl: string): Promise<string> {
  if (!fileUrl.startsWith('/api/uploads/file')) return fileUrl;
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Sign in required to view this private document.');
  const idToken = await currentUser.getIdToken();
  const res = await fetch(fileUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Unable to open document.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function fetchFilesForUser(uid: string): Promise<FileMetadata[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'files'), where('uploadedByUid', '==', uid), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileMetadata, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchFilesByEntity(entityType: string, entityId: string): Promise<FileMetadata[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'files'),
        where('entityType', '==', entityType),
        where('entityId', '==', entityId),
        limit(50)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FileMetadata, 'id'>) }));
  } catch {
    return [];
  }
}

export async function saveUserPhotoUrl(uid: string, photoUrl: string): Promise<void> {
  try {
    const cleanUrl = cleanStr(photoUrl, 600);
    await updateDoc(doc(db, 'users', uid), {
      photoUrl: cleanUrl,
      updatedAt: serverTimestamp(),
    });
    const custRef = doc(db, 'customers', uid);
    const custSnap = await getDoc(custRef).catch(() => null);
    if (custSnap && custSnap.exists()) {
      await updateDoc(custRef, {
        profilePhotoUrl: cleanUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function addShipmentPhotoUrl(actor: UserAccount, shipmentId: string, photoUrl: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'shipments', shipmentId), {
      photoUrls: arrayUnion(cleanStr(photoUrl, 600)),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'upload_shipment_photo', 'shipment', 'Attached shipment photograph.', shipmentId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shipments/${shipmentId}`);
  }
}

export async function saveInvoiceDocumentUrl(actor: UserAccount, invoiceId: string, documentUrl: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), {
      documentUrl: cleanStr(documentUrl, 600),
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'upload_invoice_doc', 'invoice', 'Attached invoice/receipt file.', invoiceId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoiceId}`);
  }
}

// -----------------------------------------------------------------------------
// Website & Integration Settings
// -----------------------------------------------------------------------------
export async function fetchWebsiteSettings(): Promise<WebsiteSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'website'));
    if (snap.exists()) {
      return { ...DEFAULT_WEBSITE_SETTINGS, ...(snap.data() as WebsiteSettings) };
    }
    return DEFAULT_WEBSITE_SETTINGS;
  } catch {
    return DEFAULT_WEBSITE_SETTINGS;
  }
}

export async function saveWebsiteSettings(
  actor: UserAccount,
  settings: Partial<WebsiteSettings>
): Promise<void> {
  const path = 'settings/website';
  try {
    const payload = omitEmpty<WebsiteSettings>({
      companyName: cleanStr(settings.companyName || DEFAULT_WEBSITE_SETTINGS.companyName, 120),
      tagline: cleanStr(settings.tagline || '', 240),
      heroHeadline: cleanStr(settings.heroHeadline || '', 180),
      heroSubtext: cleanStr(settings.heroSubtext || '', 400),
      logoUrl: cleanStr(settings.logoUrl || '', 600),
      heroBannerUrl: cleanStr(settings.heroBannerUrl || '', 600),
      galleryUrls: Array.isArray(settings.galleryUrls) ? settings.galleryUrls.slice(0, 24) : undefined,
      contactEmail: cleanStr(settings.contactEmail || DEFAULT_WEBSITE_SETTINGS.contactEmail, 160),
      contactPhone: cleanStr(settings.contactPhone || '', 60),
      headquartersAddress: cleanStr(settings.headquartersAddress || '', 240),
      termsText: cleanStr(settings.termsText || '', 4000),
      privacyText: cleanStr(settings.privacyText || '', 4000),
      shippingPolicyText: cleanStr(settings.shippingPolicyText || '', 4000),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'settings', 'website'), payload);
    await logAudit(actor, 'update_website_settings', 'settings', 'Updated public website branding and policy content.', 'website');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchIntegrationSettings(): Promise<IntegrationSettings> {
  const path = 'settings/integrations';
  try {
    const snap = await getDoc(doc(db, 'settings', 'integrations'));
    if (snap.exists()) {
      return snap.data() as IntegrationSettings;
    }
    return {
      mpesaEnabled: false,
      mpesaEnvironment: 'sandbox',
      whatsappEnabled: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveIntegrationSettings(
  actor: UserAccount,
  settings: Partial<IntegrationSettings>
): Promise<void> {
  const path = 'settings/integrations';
  try {
    const payload = omitEmpty<IntegrationSettings>({
      mpesaEnabled: Boolean(settings.mpesaEnabled),
      mpesaEnvironment: settings.mpesaEnvironment === 'production' ? 'production' : 'sandbox',
      mpesaShortcode: cleanStr(settings.mpesaShortcode || '', 40),
      emailProviderName: cleanStr(settings.emailProviderName || '', 80),
      emailFromAddress: cleanStr(settings.emailFromAddress || '', 160),
      whatsappEnabled: Boolean(settings.whatsappEnabled),
      whatsappPhoneId: cleanStr(settings.whatsappPhoneId || '', 80),
      gpsFeedProvider: cleanStr(settings.gpsFeedProvider || '', 80),
      gpsFeedEndpoint: cleanStr(settings.gpsFeedEndpoint || '', 240),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'settings', 'integrations'), payload);
    await logAudit(actor, 'update_integration_settings', 'settings', 'Updated external integration configuration.', 'integrations');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// -----------------------------------------------------------------------------
// Public Read Collections (Routes, Offices, Fleet, Testimonials, Tracking)
// -----------------------------------------------------------------------------
export async function fetchRoutes(): Promise<CargoRoute[]> {
  try {
    const snap = await getDocs(query(collection(db, 'routes'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as CargoRoute) }));
  } catch {
    return [];
  }
}

export async function fetchOffices(): Promise<Office[]> {
  try {
    const snap = await getDocs(query(collection(db, 'offices'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Office) }));
  } catch {
    return [];
  }
}

export async function fetchDestinations(): Promise<DestinationPoint[]> {
  try {
    const snap = await getDocs(query(collection(db, 'destinations'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as DestinationPoint) }));
  } catch {
    return [];
  }
}

export async function fetchVehicles(): Promise<Vehicle[]> {
  try {
    const snap = await getDocs(query(collection(db, 'vehicles'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Vehicle) }));
  } catch {
    return [];
  }
}

export async function fetchApprovedTestimonials(): Promise<Testimonial[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'testimonials'), where('approved', '==', true), limit(20))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Testimonial) }));
  } catch {
    return [];
  }
}

export async function lookupPublicTracking(
  rawTrackingNumber: string
): Promise<{ tracking: PublicTracking | null; events: PublicTrackingEvent[] }> {
  const tn = rawTrackingNumber.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '');
  if (!tn || tn.length < 4 || tn.length > 40) {
    return { tracking: null, events: [] };
  }
  try {
    const trackSnap = await getDoc(doc(db, 'public_tracking', tn));
    if (!trackSnap.exists()) {
      return { tracking: null, events: [] };
    }
    const eventsSnap = await getDocs(
      query(collection(db, 'public_tracking', tn, 'events'), orderBy('recordedAt', 'asc'), limit(50))
    );
    return {
      tracking: { id: trackSnap.id, ...(trackSnap.data() as PublicTracking) },
      events: eventsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as PublicTrackingEvent) })),
    };
  } catch (err) {
    console.warn('Tracking lookup failed:', err);
    return { tracking: null, events: [] };
  }
}

// -----------------------------------------------------------------------------
// Cargo Bookings (Atomic booking + zero-PII public_tracking creation)
// -----------------------------------------------------------------------------
export interface NewBookingInput {
  customerUid?: string;
  senderName: string;
  senderPhone: string;
  senderEmail: string;
  receiverName: string;
  receiverPhone: string;
  originCountry: string;
  originCity: string;
  pickupAddress: string;
  destinationCountry: string;
  destinationCity: string;
  deliveryAddress?: string;
  cargoDescription: string;
  cargoCategory: string;
  weightKg: number;
  dimensions?: string;
  quantity: number;
  preferredPickupDate?: string;
  specialHandling?: string;
  deliveryInstructions?: string;
  declaredValueKes?: number;
  documentUrl?: string;
}

export async function submitCargoBooking(
  input: NewBookingInput
): Promise<{ bookingId: string; bookingRef: string; trackingNumber: string }> {
  const bookingRef = generateReference('KCB');
  const trackingNumber = generateTrackingNumber();
  const bookingDocRef = doc(collection(db, 'bookings'));
  const publicTrackRef = doc(db, 'public_tracking', trackingNumber);
  const publicEventRef = doc(collection(db, 'public_tracking', trackingNumber, 'events'));

  const weightKg = Math.max(0.1, cleanNum(input.weightKg, 1));
  const quantity = Math.max(1, Math.round(cleanNum(input.quantity, 1)));

  const bookingPayload = omitEmpty<CargoBooking>({
    bookingRef,
    trackingNumber,
    customerUid: input.customerUid ? cleanStr(input.customerUid, 128) : undefined,
    senderName: cleanStr(input.senderName, 120),
    senderPhone: cleanStr(input.senderPhone, 40),
    senderEmail: cleanStr(input.senderEmail, 160).toLowerCase(),
    receiverName: cleanStr(input.receiverName, 120),
    receiverPhone: cleanStr(input.receiverPhone, 40),
    originCountry: cleanStr(input.originCountry, 60),
    originCity: cleanStr(input.originCity, 80),
    pickupAddress: cleanStr(input.pickupAddress, 240),
    destinationCountry: cleanStr(input.destinationCountry, 60),
    destinationCity: cleanStr(input.destinationCity, 80),
    deliveryAddress: input.deliveryAddress ? cleanStr(input.deliveryAddress, 240) : undefined,
    cargoDescription: cleanStr(input.cargoDescription, 500),
    cargoCategory: cleanStr(input.cargoCategory, 60),
    weightKg,
    dimensions: input.dimensions ? cleanStr(input.dimensions, 80) : undefined,
    quantity,
    preferredPickupDate: input.preferredPickupDate ? cleanStr(input.preferredPickupDate, 30) : undefined,
    specialHandling: input.specialHandling ? cleanStr(input.specialHandling, 300) : undefined,
    deliveryInstructions: input.deliveryInstructions ? cleanStr(input.deliveryInstructions, 400) : undefined,
    declaredValueKes:
      input.declaredValueKes !== undefined && input.declaredValueKes !== null && cleanNum(input.declaredValueKes) >= 0
        ? cleanNum(input.declaredValueKes)
        : undefined,
    documentUrl: input.documentUrl ? cleanStr(input.documentUrl, 600) : undefined,
    status: 'Booking Received',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const publicTrackingPayload = omitEmpty<PublicTracking>({
    trackingNumber,
    bookingRef,
    status: 'Booking Received',
    originCountry: cleanStr(input.originCountry, 60),
    originCity: cleanStr(input.originCity, 80),
    destinationCountry: cleanStr(input.destinationCountry, 60),
    destinationCity: cleanStr(input.destinationCity, 80),
    cargoCategory: cleanStr(input.cargoCategory, 60),
    weightKg,
    quantity,
    lastLocation: `${cleanStr(input.originCity, 60)}, ${cleanStr(input.originCountry, 40)}`,
    lastPublicNote: 'Cargo booking request received and queued for operations confirmation.',
    trackingSource: 'operational_update',
    deliveryConfirmed: false,
    hasProofOfDelivery: false,
    updatedAt: serverTimestamp(),
  });

  const publicEventPayload: PublicTrackingEvent = {
    status: 'Booking Received',
    location: `${cleanStr(input.originCity, 60)}, ${cleanStr(input.originCountry, 40)}`,
    publicNote: 'Cargo booking submitted online and awaiting dispatch review.',
    source: 'operational_update',
    recordedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(bookingDocRef, bookingPayload);
    batch.set(publicTrackRef, publicTrackingPayload);
    batch.set(publicEventRef, publicEventPayload);
    await batch.commit();
    return { bookingId: bookingDocRef.id, bookingRef, trackingNumber };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'bookings');
  }
}

export async function convertBookingToShipment(
  actor: UserAccount,
  booking: CargoBooking,
  shippingChargeKes: number,
  expectedDeliveryDate?: string
): Promise<{ shipmentId: string; invoiceId: string }> {
  if (!booking.id) throw new Error('Booking ID is required.');
  const shipmentRef = doc(collection(db, 'shipments'));
  const invoiceRef = doc(collection(db, 'invoices'));
  const trackingEventRef = doc(collection(db, 'tracking_events'));
  const publicTrackRef = doc(db, 'public_tracking', booking.trackingNumber);
  const publicEventRef = doc(collection(db, 'public_tracking', booking.trackingNumber, 'events'));
  const bookingRef = doc(db, 'bookings', booking.id);

  const charge = Math.max(0, cleanNum(shippingChargeKes, 0));
  const invoiceNumber = generateReference('INV');

  const shipmentPayload = omitEmpty<Shipment>({
    trackingNumber: booking.trackingNumber,
    bookingRef: booking.bookingRef,
    bookingId: booking.id,
    customerUid: booking.customerUid,
    senderName: cleanStr(booking.senderName, 120),
    senderPhone: cleanStr(booking.senderPhone, 40),
    senderEmail: cleanStr(booking.senderEmail, 160).toLowerCase(),
    receiverName: cleanStr(booking.receiverName, 120),
    receiverPhone: cleanStr(booking.receiverPhone, 40),
    originCountry: cleanStr(booking.originCountry, 60),
    originCity: cleanStr(booking.originCity, 80),
    destinationCountry: cleanStr(booking.destinationCountry, 60),
    destinationCity: cleanStr(booking.destinationCity, 80),
    cargoDescription: cleanStr(booking.cargoDescription, 500),
    cargoCategory: cleanStr(booking.cargoCategory, 60),
    weightKg: booking.weightKg,
    quantity: booking.quantity,
    declaredValueKes: booking.declaredValueKes,
    shippingChargeKes: charge,
    paymentStatus: 'Unpaid',
    status: 'Booking Confirmed',
    expectedDeliveryDate: expectedDeliveryDate ? cleanStr(expectedDeliveryDate, 40) : undefined,
    deliveryConfirmedByCustomer: false,
    lastLocation: `${cleanStr(booking.originCity, 60)}, ${cleanStr(booking.originCountry, 40)}`,
    trackingSource: 'operational_update',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const invoicePayload = omitEmpty<Invoice>({
    invoiceNumber,
    shipmentId: shipmentRef.id,
    trackingNumber: booking.trackingNumber,
    customerUid: booking.customerUid,
    customerName: cleanStr(booking.senderName, 120),
    customerEmail: cleanStr(booking.senderEmail, 160),
    currency: 'KES',
    subtotalKes: charge,
    taxKes: 0,
    totalKes: charge,
    paidKes: 0,
    balanceKes: charge,
    dueDate: expectedDeliveryDate ? cleanStr(expectedDeliveryDate, 30) : undefined,
    status: 'Unpaid',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    const batch = writeBatch(db);
    batch.set(shipmentRef, shipmentPayload);
    batch.set(invoiceRef, invoicePayload);
    batch.update(bookingRef, {
      status: 'Booking Confirmed',
      shipmentId: shipmentRef.id,
      updatedAt: serverTimestamp(),
    });
    batch.set(trackingEventRef, {
      shipmentId: shipmentRef.id,
      trackingNumber: booking.trackingNumber,
      status: 'Booking Confirmed',
      location: `${cleanStr(booking.originCity, 60)}, ${cleanStr(booking.originCountry, 40)}`,
      notes: `Converted from booking ${booking.bookingRef}. Invoice ${invoiceNumber} issued (${charge} KES).`,
      source: 'operational_update',
      recordedByUid: actor.uid,
      recordedByName: cleanStr(actor.displayName, 120),
      recordedAt: serverTimestamp(),
    } satisfies TrackingEvent);
    batch.update(
      publicTrackRef,
      omitEmpty({
        shipmentId: shipmentRef.id,
        status: 'Booking Confirmed',
        estimatedDelivery: expectedDeliveryDate ? cleanStr(expectedDeliveryDate, 40) : undefined,
        lastLocation: `${cleanStr(booking.originCity, 60)}, ${cleanStr(booking.originCountry, 40)}`,
        lastPublicNote: 'Booking confirmed and scheduled for cargo collection.',
        updatedAt: serverTimestamp(),
      })
    );
    batch.set(publicEventRef, {
      status: 'Booking Confirmed',
      location: `${cleanStr(booking.originCity, 60)}, ${cleanStr(booking.originCountry, 40)}`,
      publicNote: 'Booking confirmed and scheduled for cargo collection.',
      source: 'operational_update',
      recordedAt: serverTimestamp(),
    } satisfies PublicTrackingEvent);

    await batch.commit();
    await logAudit(
      actor,
      'confirm_booking',
      'shipment',
      `Confirmed booking ${booking.bookingRef} into shipment ${booking.trackingNumber} with invoice ${invoiceNumber}.`,
      shipmentRef.id
    );
    return { shipmentId: shipmentRef.id, invoiceId: invoiceRef.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'shipments');
  }
}

export async function updateShipmentStatus(
  actor: UserAccount,
  shipment: Shipment,
  nextStatus: ShipmentStatus,
  location: string,
  notes: string,
  source: TrackingSource = 'operational_update',
  proofOfDeliveryUrl?: string
): Promise<void> {
  if (!shipment.id) throw new Error('Shipment ID required');
  const cleanLoc = cleanStr(location, 140);
  const cleanNotes = cleanStr(notes, 400);

  try {
    const batch = writeBatch(db);
    const shipmentUpdates: Record<string, any> = {
      status: nextStatus,
      lastLocation: cleanLoc,
      updatedAt: serverTimestamp(),
    };
    if (cleanNotes) shipmentUpdates.deliveryNote = cleanNotes;
    if (proofOfDeliveryUrl) shipmentUpdates.proofOfDeliveryUrl = cleanStr(proofOfDeliveryUrl, 600);
    if (nextStatus === 'Delivered') {
      shipmentUpdates.actualDeliveryDate = new Date().toISOString().slice(0, 10);
    }

    batch.update(doc(db, 'shipments', shipment.id), shipmentUpdates);

    batch.set(
      doc(collection(db, 'tracking_events')),
      omitEmpty<TrackingEvent>({
        shipmentId: shipment.id,
        trackingNumber: shipment.trackingNumber,
        status: nextStatus,
        location: cleanLoc,
        notes: cleanNotes || undefined,
        source,
        recordedByUid: actor.uid,
        recordedByName: cleanStr(actor.displayName, 120),
        recordedAt: serverTimestamp(),
      })
    );

    const publicUpdates: Record<string, any> = {
      status: nextStatus,
      lastLocation: cleanLoc,
      trackingSource: source,
      updatedAt: serverTimestamp(),
    };
    if (cleanNotes) publicUpdates.lastPublicNote = cleanStr(cleanNotes, 300);
    if (proofOfDeliveryUrl) publicUpdates.hasProofOfDelivery = true;
    batch.update(doc(db, 'public_tracking', shipment.trackingNumber), publicUpdates);

    batch.set(
      doc(collection(db, 'public_tracking', shipment.trackingNumber, 'events')),
      omitEmpty<PublicTrackingEvent>({
        status: nextStatus,
        location: cleanLoc,
        publicNote: cleanNotes ? cleanStr(cleanNotes, 300) : undefined,
        source,
        recordedAt: serverTimestamp(),
      })
    );

    await batch.commit();
    await logAudit(
      actor,
      'update_shipment_status',
      'shipment',
      `Updated ${shipment.trackingNumber} to "${nextStatus}" at ${cleanLoc}.`,
      shipment.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shipments/${shipment.id}`);
  }
}

export async function assignShipmentResources(
  actor: UserAccount,
  shipment: Shipment,
  vehicle: Vehicle | null,
  driver: Driver | null
): Promise<void> {
  if (!shipment.id) return;
  try {
    const batch = writeBatch(db);
    const updates: Record<string, any> = {
      updatedAt: serverTimestamp(),
    };
    if (vehicle) {
      updates.assignedVehicleId = vehicle.id;
      updates.assignedVehiclePlate = vehicle.registrationNumber;
      batch.update(doc(db, 'vehicles', vehicle.id!), {
        status: 'Assigned',
        assignedDriverId: driver?.id || vehicle.assignedDriverId || '',
        assignedDriverName: driver?.fullName || vehicle.assignedDriverName || '',
        updatedAt: serverTimestamp(),
      });
    }
    if (driver) {
      updates.assignedDriverId = driver.id;
      updates.assignedDriverName = driver.fullName;
      if (driver.linkedUid) updates.assignedDriverUid = driver.linkedUid;
      batch.update(doc(db, 'drivers', driver.id!), {
        status: 'On Route',
        assignedVehicleId: vehicle?.id || driver.assignedVehicleId || '',
        assignedVehiclePlate: vehicle?.registrationNumber || driver.assignedVehiclePlate || '',
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'shipments', shipment.id), updates);
    await batch.commit();
    await logAudit(
      actor,
      'assign_dispatch',
      'shipment',
      `Assigned ${vehicle?.registrationNumber || 'no vehicle'} / ${driver?.fullName || 'no driver'} to ${shipment.trackingNumber}.`,
      shipment.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shipments/${shipment.id}`);
  }
}

export async function customerConfirmDelivery(shipment: Shipment): Promise<void> {
  if (!shipment.id) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shipments', shipment.id), {
      status: 'Delivery Confirmed',
      deliveryConfirmedByCustomer: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'public_tracking', shipment.trackingNumber), {
      status: 'Delivery Confirmed',
      deliveryConfirmed: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shipments/${shipment.id}`);
  }
}

// -----------------------------------------------------------------------------
// Role-Scoped Queries
// -----------------------------------------------------------------------------
export async function fetchShipmentsForAdmin(): Promise<Shipment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'shipments'), orderBy('updatedAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Shipment) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shipments');
  }
}

export async function fetchShipmentsForCustomer(uid: string): Promise<Shipment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'shipments'), where('customerUid', '==', uid), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Shipment) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shipments');
  }
}

export async function fetchShipmentsForDriver(uid: string): Promise<Shipment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'shipments'), where('assignedDriverUid', '==', uid), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Shipment) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shipments');
  }
}

export async function fetchBookingsForAdmin(): Promise<CargoBooking[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as CargoBooking) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function fetchBookingsForCustomer(uid: string): Promise<CargoBooking[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'bookings'), where('customerUid', '==', uid), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as CargoBooking) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

export async function fetchInvoices(customerUid?: string): Promise<Invoice[]> {
  try {
    const q = customerUid
      ? query(collection(db, 'invoices'), where('customerUid', '==', customerUid), limit(100))
      : query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Invoice) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invoices');
  }
}

export async function fetchPayments(customerUid?: string): Promise<Payment[]> {
  try {
    const q = customerUid
      ? query(collection(db, 'payments'), where('customerUid', '==', customerUid), limit(100))
      : query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Payment) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'payments');
  }
}

export async function fetchExpenses(): Promise<Expense[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'expenses'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Expense) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expenses');
  }
}

export async function fetchDrivers(): Promise<Driver[]> {
  try {
    const snap = await getDocs(query(collection(db, 'drivers'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Driver) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'drivers');
  }
}

export async function fetchUsers(): Promise<UserAccount[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as UserAccount) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchUserInvites(): Promise<UserInvite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'user_invites'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as UserInvite) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'user_invites');
  }
}

export async function fetchStaff(): Promise<StaffRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staff'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as StaffRecord) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
  }
}

export async function fetchCustomers(): Promise<CustomerProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'customers'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as CustomerProfile) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'customers');
  }
}

export async function fetchCustomerProfileByUid(uid: string): Promise<CustomerProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as CustomerProfile) };
  } catch {
    return null;
  }
}

export async function claimGuestBooking(
  uid: string,
  verifiedEmail: string,
  bookingRefInput: string,
  trackingNumberInput: string
): Promise<{ bookingRef: string; trackingNumber: string; linkedShipment: boolean }> {
  const emailLower = cleanStr(verifiedEmail, 160).toLowerCase();
  const bookingRef = cleanStr(bookingRefInput, 40).toUpperCase();
  const trackingNumber = cleanStr(trackingNumberInput, 40).toUpperCase();

  if (!emailLower || !bookingRef || !trackingNumber) {
    throw new Error('Enter both your Booking Reference and Tracking Number to claim a booking.');
  }

  // Query strictly scoped to unclaimed records matching the caller's verified email
  const snap = await getDocs(
    query(
      collection(db, 'bookings'),
      where('senderEmail', '==', emailLower),
      where('bookingRef', '==', bookingRef),
      where('trackingNumber', '==', trackingNumber),
      limit(1)
    )
  );

  if (snap.empty) {
    throw new Error(
      'No unclaimed booking matched that reference, tracking number, and your verified email address.'
    );
  }

  const bookingDoc = snap.docs[0];
  const data = bookingDoc.data() as CargoBooking;
  if (data.customerUid) {
    throw new Error('This booking is already linked to a customer account.');
  }

  await updateDoc(doc(db, 'bookings', bookingDoc.id), {
    customerUid: uid,
    updatedAt: serverTimestamp(),
  });

  // Also link matching unclaimed shipment if operations already converted the booking
  let linkedShipment = false;
  if (data.shipmentId) {
    try {
      const shSnap = await getDoc(doc(db, 'shipments', data.shipmentId));
      if (shSnap.exists()) {
        const shData = shSnap.data() as Shipment;
        if (!shData.customerUid && (shData.senderEmail || '').toLowerCase() === emailLower) {
          await updateDoc(doc(db, 'shipments', data.shipmentId), {
            customerUid: uid,
            updatedAt: serverTimestamp(),
          });
          linkedShipment = true;
        }
      }
    } catch {
      // Admin can link legacy shipment records without senderEmail if needed
    }
  }

  return { bookingRef: data.bookingRef, trackingNumber: data.trackingNumber, linkedShipment };
}

export async function updateCustomerAccountStatus(
  actor: UserAccount,
  customerUid: string,
  nextStatus: 'active' | 'suspended'
): Promise<void> {
  await updateDoc(doc(db, 'users', customerUid), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  const custRef = doc(db, 'customers', customerUid);
  const custSnap = await getDoc(custRef).catch(() => null);
  if (custSnap && custSnap.exists()) {
    await updateDoc(custRef, {
      status: nextStatus,
      accountStatus: nextStatus === 'suspended' ? 'suspended' : (custSnap.data()?.emailVerified ? 'active' : 'pending_verification'),
      updatedAt: serverTimestamp(),
    });
  }
  await logAudit(
    actor,
    nextStatus === 'suspended' ? 'CUSTOMER_SUSPENDED' : 'CUSTOMER_REACTIVATED',
    'customers',
    `${nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} customer account ${customerUid} (financial and shipment history preserved).`,
    customerUid
  );
}

export async function fetchTickets(customerUid?: string): Promise<SupportTicket[]> {
  try {
    const q = customerUid
      ? query(collection(db, 'support_tickets'), where('customerUid', '==', customerUid), limit(100))
      : query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as SupportTicket) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_tickets');
  }
}

export async function fetchNotifications(recipientUid?: string): Promise<NotificationItem[]> {
  try {
    const q = recipientUid
      ? query(collection(db, 'notifications'), where('recipientUid', '==', recipientUid), limit(50))
      : query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as NotificationItem) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as AuditLog) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}

export async function fetchAllTestimonials(): Promise<Testimonial[]> {
  try {
    const snap = await getDocs(query(collection(db, 'testimonials'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Testimonial) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'testimonials');
  }
}

// -----------------------------------------------------------------------------
// Admin Mutations
// -----------------------------------------------------------------------------
export async function saveVehicle(actor: UserAccount, input: Partial<Vehicle>, existingId?: string): Promise<void> {
  const path = existingId ? `vehicles/${existingId}` : 'vehicles';
  try {
    const data = omitEmpty<Vehicle>({
      registrationNumber: cleanStr(input.registrationNumber, 32).toUpperCase(),
      vehicleType: input.vehicleType || 'Prime Mover',
      makeModel: input.makeModel ? cleanStr(input.makeModel, 80) : undefined,
      capacityTons: Math.max(0.5, cleanNum(input.capacityTons, 10)),
      status: input.status || 'Available',
      assignedDriverId: input.assignedDriverId ? cleanStr(input.assignedDriverId, 128) : undefined,
      assignedDriverName: input.assignedDriverName ? cleanStr(input.assignedDriverName, 120) : undefined,
      insuranceProvider: input.insuranceProvider ? cleanStr(input.insuranceProvider, 100) : undefined,
      insuranceExpiry: input.insuranceExpiry ? cleanStr(input.insuranceExpiry, 30) : undefined,
      inspectionDate: input.inspectionDate ? cleanStr(input.inspectionDate, 30) : undefined,
      operatingLocation: input.operatingLocation ? cleanStr(input.operatingLocation, 100) : undefined,
      mileageKm: input.mileageKm !== undefined ? Math.max(0, cleanNum(input.mileageKm, 0)) : undefined,
      gpsDeviceId: input.gpsDeviceId ? cleanStr(input.gpsDeviceId, 80) : undefined,
      maintenanceNotes: input.maintenanceNotes ? cleanStr(input.maintenanceNotes, 400) : undefined,
      imageUrl: input.imageUrl ? cleanStr(input.imageUrl, 600) : undefined,
      updatedAt: serverTimestamp(),
    } as Vehicle);
    if (existingId) {
      await updateDoc(doc(db, 'vehicles', existingId), data);
      await logAudit(actor, 'update_vehicle', 'vehicle', `Updated vehicle ${data.registrationNumber}.`, existingId);
    } else {
      const refDoc = doc(collection(db, 'vehicles'));
      await setDoc(refDoc, { ...data, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_vehicle', 'vehicle', `Registered fleet vehicle ${data.registrationNumber}.`, refDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeVehicle(actor: UserAccount, vehicle: Vehicle): Promise<void> {
  if (!vehicle.id) return;
  try {
    await deleteDoc(doc(db, 'vehicles', vehicle.id));
    await logAudit(actor, 'delete_vehicle', 'vehicle', `Deleted vehicle ${vehicle.registrationNumber}.`, vehicle.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vehicles/${vehicle.id}`);
  }
}

export async function saveDriver(actor: UserAccount, input: Partial<Driver>, existingId?: string): Promise<void> {
  const path = existingId ? `drivers/${existingId}` : 'drivers';
  try {
    const data = omitEmpty<Driver>({
      fullName: cleanStr(input.fullName, 120),
      phone: input.phone ? cleanStr(input.phone, 40) : undefined,
      email: input.email ? cleanStr(input.email, 160) : undefined,
      licenseNumber: cleanStr(input.licenseNumber, 60),
      licenseExpiry: input.licenseExpiry ? cleanStr(input.licenseExpiry, 30) : undefined,
      linkedUid: input.linkedUid ? cleanStr(input.linkedUid, 128) : undefined,
      assignedVehicleId: input.assignedVehicleId ? cleanStr(input.assignedVehicleId, 128) : undefined,
      assignedVehiclePlate: input.assignedVehiclePlate ? cleanStr(input.assignedVehiclePlate, 40) : undefined,
      documentUrl: input.documentUrl ? cleanStr(input.documentUrl, 600) : undefined,
      status: input.status || 'Available',
      updatedAt: serverTimestamp(),
    } as Driver);
    if (existingId) {
      await updateDoc(doc(db, 'drivers', existingId), data);
      await logAudit(actor, 'update_driver', 'driver', `Updated driver ${data.fullName}.`, existingId);
    } else {
      const refDoc = doc(collection(db, 'drivers'));
      await setDoc(refDoc, { ...data, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_driver', 'driver', `Added driver ${data.fullName}.`, refDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveRoute(actor: UserAccount, input: Partial<CargoRoute>, existingId?: string): Promise<void> {
  const path = existingId ? `routes/${existingId}` : 'routes';
  try {
    const cleanOptCoord = (val: unknown, min: number, max: number): number | undefined => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
    };
    const data = omitEmpty<CargoRoute>({
      code: cleanStr(input.code, 30).toUpperCase(),
      routeName: input.routeName ? cleanStr(input.routeName, 140) : undefined,
      originCountry: cleanStr(input.originCountry, 60),
      originCity: cleanStr(input.originCity, 80),
      originLat: cleanOptCoord(input.originLat, -90, 90),
      originLng: cleanOptCoord(input.originLng, -180, 180),
      destinationCountry: cleanStr(input.destinationCountry, 60),
      destinationCity: cleanStr(input.destinationCity, 80),
      destinationLat: cleanOptCoord(input.destinationLat, -90, 90),
      destinationLng: cleanOptCoord(input.destinationLng, -180, 180),
      countriesCrossed: Array.isArray(input.countriesCrossed) && input.countriesCrossed.length > 0
        ? input.countriesCrossed.slice(0, 10).map((c) => cleanStr(c, 60))
        : undefined,
      borderPost: input.borderPost ? cleanStr(input.borderPost, 100) : undefined,
      distanceKm: input.distanceKm !== undefined ? Math.max(0, cleanNum(input.distanceKm, 0)) : undefined,
      estTransitHours: input.estTransitHours !== undefined ? Math.max(0, cleanNum(input.estTransitHours, 0)) : undefined,
      estimatedDuration: input.estimatedDuration ? cleanStr(input.estimatedDuration, 80) : undefined,
      availabilityStatus: input.availabilityStatus || (input.active ? 'Available' : 'Proposed'),
      baseRateKes: Math.max(0, cleanNum(input.baseRateKes, 0)),
      ratePerKgKes: Math.max(0, cleanNum(input.ratePerKgKes, 0)),
      currency: cleanStr(input.currency || 'KES', 10),
      adminNotes: input.adminNotes ? cleanStr(input.adminNotes, 600) : undefined,
      active: input.active ?? false,
      updatedAt: serverTimestamp(),
    } as CargoRoute);
    if (existingId) {
      await updateDoc(doc(db, 'routes', existingId), data);
      await logAudit(actor, 'update_route', 'route', `Updated corridor ${data.code} (${data.originCity} → ${data.destinationCity}).`, existingId);
    } else {
      const refDoc = doc(collection(db, 'routes'));
      await setDoc(refDoc, { ...data, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_route', 'route', `Created corridor ${data.code} (${data.originCity} → ${data.destinationCity}, active=${String(data.active)}).`, refDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleRouteActive(
  actor: UserAccount,
  route: CargoRoute,
  active: boolean
): Promise<void> {
  if (!route.id) return;
  try {
    await updateDoc(doc(db, 'routes', route.id), {
      active,
      availabilityStatus: active
        ? route.availabilityStatus === 'Proposed' || route.availabilityStatus === 'Suspended'
          ? 'Available'
          : route.availabilityStatus || 'Available'
        : 'Suspended',
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      active ? 'activate_route' : 'deactivate_route',
      'route',
      `${active ? 'Activated' : 'Deactivated'} corridor ${route.code} (${route.originCity} → ${route.destinationCity}).`,
      route.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `routes/${route.id}`);
  }
}

export async function deleteRoute(actor: UserAccount, route: CargoRoute): Promise<void> {
  if (!route.id) return;
  try {
    await deleteDoc(doc(db, 'routes', route.id));
    await logAudit(
      actor,
      'delete_route',
      'route',
      `Deleted corridor ${route.code} (${route.originCity} → ${route.destinationCity}).`,
      route.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `routes/${route.id}`);
  }
}

export async function rejectBooking(
  actor: UserAccount,
  booking: CargoBooking,
  reason: string
): Promise<void> {
  if (!booking.id) return;
  const cleanReason = cleanStr(reason, 300) || 'Rejected by operations';
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'public_tracking', booking.trackingNumber), {
      status: 'Cancelled',
      lastPublicNote: `Booking cancelled: ${cleanReason}`,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'public_tracking', booking.trackingNumber, 'events')), {
      status: 'Cancelled',
      location: `${cleanStr(booking.originCity, 60)}, ${cleanStr(booking.originCountry, 40)}`,
      publicNote: `Booking cancelled: ${cleanReason}`,
      source: 'operational_update',
      recordedAt: serverTimestamp(),
    } satisfies PublicTrackingEvent);
    await batch.commit();
    await logAudit(
      actor,
      'reject_booking',
      'booking',
      `Cancelled booking ${booking.bookingRef} (${booking.trackingNumber}). Reason: ${cleanReason}`,
      booking.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function saveOffice(
  actor: UserAccount,
  input: Omit<Office, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const path = existingId ? `offices/${existingId}` : 'offices';
  try {
    const cleanOptCoord = (val: unknown, min: number, max: number): number | undefined => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
    };
    const data = omitEmpty<Office>({
      name: cleanStr(input.name, 140),
      country: cleanStr(input.country, 60),
      city: cleanStr(input.city, 80),
      officeType: input.officeType,
      address: input.address ? cleanStr(input.address, 240) : undefined,
      lat: cleanOptCoord(input.lat, -90, 90),
      lng: cleanOptCoord(input.lng, -180, 180),
      phone: input.phone ? cleanStr(input.phone, 40) : undefined,
      email: input.email ? cleanStr(input.email, 160) : undefined,
      contactPerson: input.contactPerson ? cleanStr(input.contactPerson, 120) : undefined,
      operatingHours: input.operatingHours ? cleanStr(input.operatingHours, 120) : undefined,
      showContactPublicly: Boolean(input.showContactPublicly ?? true),
      notes: input.notes ? cleanStr(input.notes, 500) : undefined,
      active: input.active ?? true,
      updatedAt: serverTimestamp(),
    } as Office);
    if (existingId) {
      await updateDoc(doc(db, 'offices', existingId), data);
      await logAudit(actor, 'update_office', 'office', `Updated facility ${data.name} (${data.city}, ${data.country}).`, existingId);
    } else {
      const refDoc = doc(collection(db, 'offices'));
      await setDoc(refDoc, { ...data, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_office', 'office', `Registered ${data.officeType}: ${data.name} (${data.city}, ${data.country}).`, refDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleOfficeActive(
  actor: UserAccount,
  office: Office,
  active: boolean
): Promise<void> {
  if (!office.id) return;
  try {
    await updateDoc(doc(db, 'offices', office.id), {
      active,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      active ? 'activate_office' : 'deactivate_office',
      'office',
      `${active ? 'Activated' : 'Deactivated'} facility ${office.name} (${office.city}, ${office.country}).`,
      office.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `offices/${office.id}`);
  }
}

export async function deleteOffice(actor: UserAccount, office: Office): Promise<void> {
  if (!office.id) return;
  try {
    await deleteDoc(doc(db, 'offices', office.id));
    await logAudit(
      actor,
      'delete_office',
      'office',
      `Deleted facility ${office.name} (${office.city}, ${office.country}).`,
      office.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `offices/${office.id}`);
  }
}

export async function saveDestination(
  actor: UserAccount,
  input: Omit<DestinationPoint, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const path = existingId ? `destinations/${existingId}` : 'destinations';
  try {
    const cleanOptCoord = (val: unknown, min: number, max: number): number | undefined => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
    };
    const data = omitEmpty<DestinationPoint>({
      name: cleanStr(input.name, 140),
      country: cleanStr(input.country, 60),
      city: cleanStr(input.city, 80),
      category: input.category,
      lat: cleanOptCoord(input.lat, -90, 90),
      lng: cleanOptCoord(input.lng, -180, 180),
      notes: input.notes ? cleanStr(input.notes, 500) : undefined,
      active: input.active ?? true,
      updatedAt: serverTimestamp(),
    } as DestinationPoint);
    if (existingId) {
      await updateDoc(doc(db, 'destinations', existingId), data);
      await logAudit(actor, 'update_destination', 'destination', `Updated destination ${data.name}.`, existingId);
    } else {
      const refDoc = doc(collection(db, 'destinations'));
      await setDoc(refDoc, { ...data, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_destination', 'destination', `Added destination ${data.name} (${data.city}, ${data.country}).`, refDoc.id);
    }
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleDestinationActive(
  actor: UserAccount,
  destination: DestinationPoint,
  active: boolean
): Promise<void> {
  if (!destination.id) return;
  try {
    await updateDoc(doc(db, 'destinations', destination.id), {
      active,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      active ? 'activate_destination' : 'deactivate_destination',
      'destination',
      `${active ? 'Activated' : 'Deactivated'} destination ${destination.name}.`,
      destination.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `destinations/${destination.id}`);
  }
}

export async function deleteDestination(actor: UserAccount, destination: DestinationPoint): Promise<void> {
  if (!destination.id) return;
  try {
    await deleteDoc(doc(db, 'destinations', destination.id));
    await logAudit(
      actor,
      'delete_destination',
      'destination',
      `Deleted destination ${destination.name}.`,
      destination.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `destinations/${destination.id}`);
  }
}

export async function geocodeAddressViaServer(address: string): Promise<{
  lat: number;
  lng: number;
  formattedAddress: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator sign-in required for address lookup.');
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/maps/geocode', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ address }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Unable to geocode address (${res.status}).`);
  }
  return data as { lat: number; lng: number; formattedAddress: string };
}

export async function initializeRegionalNetwork(actor: UserAccount): Promise<void> {
  // Never auto-create fictional operational offices; only seed proposed route templates (inactive)
  try {
    const batch = writeBatch(db);
    for (const r of REGIONAL_CORRIDOR_TEMPLATES) {
      const id = r.code.replace(/[^a-zA-Z0-9_-]/g, '_');
      batch.set(doc(db, 'routes', id), {
        ...r,
        active: false,
        availabilityStatus: 'Proposed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAudit(
      actor,
      'seed_proposed_corridors',
      'routes',
      'Loaded proposed Eastern Africa corridor templates as inactive drafts awaiting admin activation.'
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'routes');
  }
}

export async function createUserInvite(
  actor: UserAccount,
  email: string,
  displayName: string,
  role: 'admin' | 'staff' | 'customer',
  department: UserInvite['department'],
  permissions: string[] = []
): Promise<void> {
  try {
    const normalizedEmail = cleanStr(email, 160).toLowerCase();
    const inviteRef = doc(collection(db, 'user_invites'));
    await setDoc(inviteRef, {
      email: normalizedEmail,
      displayName: cleanStr(displayName, 120),
      role,
      department,
      permissions: permissions.slice(0, 25),
      status: 'pending',
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
    } satisfies UserInvite);

    if (role === 'staff' && department !== 'none') {
      const staffRef = doc(collection(db, 'staff'));
      await setDoc(staffRef, {
        employeeCode: generateReference('EMP'),
        fullName: cleanStr(displayName, 120),
        email: normalizedEmail,
        department,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAudit(actor, 'invite_user', 'user_invite', `Invited ${normalizedEmail} as ${role} (${department}).`, inviteRef.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'user_invites');
  }
}

export async function updateUserAccess(
  actor: UserAccount,
  targetUser: UserAccount,
  updates: Pick<UserAccount, 'role' | 'department' | 'status'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: updates.role,
      department: updates.department,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      'update_user_access',
      'user',
      `Updated ${targetUser.email} to role=${updates.role}, department=${updates.department}, status=${updates.status}.`,
      targetUser.uid
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function recordPayment(
  actor: UserAccount,
  input: {
    invoice?: Invoice;
    customerUid?: string;
    customerName: string;
    amountKes: number;
    method: Payment['method'];
    referenceCode: string;
    notes?: string;
    receiptUrl?: string;
    autoVerify?: boolean;
  }
): Promise<void> {
  const canVerify =
    input.autoVerify &&
    (actor.role === 'super_admin' ||
      actor.role === 'admin' ||
      actor.department === 'finance' ||
      actor.department === 'management');

  const paymentRef = doc(collection(db, 'payments'));
  const amount = Math.max(1, cleanNum(input.amountKes, 0));

  try {
    const batch = writeBatch(db);
    batch.set(
      paymentRef,
      omitEmpty<Payment>({
        invoiceId: input.invoice?.id,
        invoiceNumber: input.invoice?.invoiceNumber,
        shipmentId: input.invoice?.shipmentId,
        customerUid: input.customerUid || input.invoice?.customerUid || actor.uid,
        customerName: cleanStr(input.customerName, 120),
        amountKes: amount,
        method: input.method,
        referenceCode: cleanStr(input.referenceCode, 80),
        receiptUrl: input.receiptUrl ? cleanStr(input.receiptUrl, 600) : undefined,
        status: canVerify ? 'verified' : 'pending_verification',
        verifiedByUid: canVerify ? actor.uid : undefined,
        verifiedByName: canVerify ? cleanStr(actor.displayName, 120) : undefined,
        notes: input.notes ? cleanStr(input.notes, 300) : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    if (canVerify && input.invoice?.id) {
      const nextPaid = cleanNum(input.invoice.paidKes, 0) + amount;
      const nextBalance = Math.max(0, cleanNum(input.invoice.totalKes, 0) - nextPaid);
      const nextStatus = nextBalance <= 0 ? 'Paid' : 'Partially Paid';
      batch.update(doc(db, 'invoices', input.invoice.id), {
        paidKes: nextPaid,
        balanceKes: nextBalance,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      if (input.invoice.shipmentId) {
        batch.update(doc(db, 'shipments', input.invoice.shipmentId), {
          paymentStatus: nextBalance <= 0 ? 'Paid' : 'Partially Paid',
          updatedAt: serverTimestamp(),
        });
      }
    } else if (!canVerify && input.invoice?.shipmentId) {
      batch.update(doc(db, 'shipments', input.invoice.shipmentId), {
        paymentStatus: 'Pending Verification',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await logAudit(
      actor,
      canVerify ? 'verify_payment' : 'submit_payment',
      'payment',
      `${canVerify ? 'Verified' : 'Recorded pending'} payment ${input.referenceCode} of KES ${amount}.`,
      paymentRef.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'payments');
  }
}

export async function verifyPendingPayment(
  actor: UserAccount,
  payment: Payment,
  approve: boolean,
  invoice?: Invoice
): Promise<void> {
  if (!payment.id) return;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'payments', payment.id), {
      status: approve ? 'verified' : 'rejected',
      verifiedByUid: actor.uid,
      verifiedByName: cleanStr(actor.displayName, 120),
      updatedAt: serverTimestamp(),
    });
    if (approve && invoice?.id) {
      const nextPaid = cleanNum(invoice.paidKes, 0) + cleanNum(payment.amountKes, 0);
      const nextBalance = Math.max(0, cleanNum(invoice.totalKes, 0) - nextPaid);
      batch.update(doc(db, 'invoices', invoice.id), {
        paidKes: nextPaid,
        balanceKes: nextBalance,
        status: nextBalance <= 0 ? 'Paid' : 'Partially Paid',
        updatedAt: serverTimestamp(),
      });
      if (invoice.shipmentId) {
        batch.update(doc(db, 'shipments', invoice.shipmentId), {
          paymentStatus: nextBalance <= 0 ? 'Paid' : 'Partially Paid',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    await logAudit(
      actor,
      approve ? 'verify_payment' : 'reject_payment',
      'payment',
      `${approve ? 'Verified' : 'Rejected'} payment ${payment.referenceCode} (KES ${payment.amountKes}).`,
      payment.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

export async function createExpense(
  actor: UserAccount,
  input: Omit<Expense, 'id' | 'recordedByUid' | 'recordedByName' | 'createdAt'>
): Promise<void> {
  try {
    const refDoc = doc(collection(db, 'expenses'));
    await setDoc(
      refDoc,
      omitEmpty<Expense>({
        category: input.category,
        description: cleanStr(input.description, 240),
        amountKes: Math.max(1, cleanNum(input.amountKes, 0)),
        vehiclePlate: input.vehiclePlate ? cleanStr(input.vehiclePlate, 40) : undefined,
        shipmentRef: input.shipmentRef ? cleanStr(input.shipmentRef, 40) : undefined,
        recordedByUid: actor.uid,
        recordedByName: cleanStr(actor.displayName, 120),
        expenseDate: cleanStr(input.expenseDate, 30),
        createdAt: serverTimestamp(),
      })
    );
    await logAudit(actor, 'create_expense', 'expense', `Recorded ${input.category} expense of KES ${input.amountKes}.`, refDoc.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'expenses');
  }
}

export async function createSupportTicket(input: {
  customerUid?: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  message: string;
  trackingNumber?: string;
  priority?: SupportTicket['priority'];
  attachmentUrl?: string;
}): Promise<string> {
  const ticketNumber = generateReference('TKT');
  try {
    const refDoc = doc(collection(db, 'support_tickets'));
    await setDoc(
      refDoc,
      omitEmpty<SupportTicket>({
        ticketNumber,
        customerUid: input.customerUid ? cleanStr(input.customerUid, 128) : undefined,
        customerName: cleanStr(input.customerName, 120),
        customerEmail: cleanStr(input.customerEmail, 160),
        subject: cleanStr(input.subject, 160),
        message: cleanStr(input.message, 1000),
        trackingNumber: input.trackingNumber ? cleanStr(input.trackingNumber, 40) : undefined,
        attachmentUrl: input.attachmentUrl ? cleanStr(input.attachmentUrl, 600) : undefined,
        priority: input.priority || 'Normal',
        status: 'Open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return ticketNumber;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'support_tickets');
  }
}

export async function updateTicketStatus(
  actor: UserAccount,
  ticketId: string,
  status: SupportTicket['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'update_ticket', 'support_ticket', `Updated ticket status to ${status}.`, ticketId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
}

export async function createNotificationRecord(
  actor: UserAccount,
  recipientUid: string,
  recipientEmail: string,
  title: string,
  message: string,
  channel: NotificationItem['channel']
): Promise<void> {
  try {
    const refDoc = doc(collection(db, 'notifications'));
    await setDoc(
      refDoc,
      omitEmpty<NotificationItem>({
        recipientUid: cleanStr(recipientUid, 128),
        recipientEmail: cleanStr(recipientEmail, 160),
        title: cleanStr(title, 140),
        message: cleanStr(message, 500),
        channel,
        deliveryStatus: channel === 'in_app' ? 'recorded' : 'not_configured',
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function updateTestimonialApproval(
  actor: UserAccount,
  id: string,
  approved: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'testimonials', id), { approved });
    await logAudit(actor, 'moderate_testimonial', 'testimonial', `${approved ? 'Approved' : 'Unpublished'} testimonial.`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `testimonials/${id}`);
  }
}

// -----------------------------------------------------------------------------
// Customer Live Reviews (Homepage + Super Admin Moderation)
// -----------------------------------------------------------------------------
export function subscribeApprovedReviews(
  onData: (reviews: CustomerReview[]) => void
): () => void {
  const q = query(
    collection(db, 'customer_reviews'),
    where('status', '==', 'approved'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerReview, 'id'>) })));
    },
    (err) => {
      console.warn('Approved reviews listener warning:', err);
      onData([]);
    }
  );
}

export async function submitCustomerReview(input: {
  reviewerName: string;
  rating: number;
  reviewText: string;
}): Promise<{ id: string; status: 'pending'; message: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken().catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch('/api/public/reviews', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Unable to submit review. Please try again.');
  }
  return data;
}

export async function fetchAllCustomerReviews(): Promise<CustomerReview[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'customer_reviews'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomerReview, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'customer_reviews');
  }
}

export async function moderateCustomerReview(
  actor: UserAccount,
  reviewId: string,
  status: ReviewStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'customer_reviews', reviewId), {
      status,
      moderatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAudit(actor, 'moderate_review', 'customer_review', `Set review status to "${status}".`, reviewId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customer_reviews/${reviewId}`);
  }
}

export async function deleteCustomerReview(actor: UserAccount, reviewId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customer_reviews', reviewId));
    await logAudit(actor, 'delete_review', 'customer_review', 'Deleted customer review permanently.', reviewId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customer_reviews/${reviewId}`);
  }
}

// -----------------------------------------------------------------------------
// Email Newsletter Subscriptions & Campaigns
// -----------------------------------------------------------------------------
export async function subscribeNewsletter(
  email: string,
  consent: boolean
): Promise<{ subscribed: boolean; email: string; message: string }> {
  const res = await fetch('/api/public/newsletter/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, consent }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Unable to subscribe right now.');
    (err as Error & { alreadySubscribed?: boolean }).alreadySubscribed = Boolean(data.alreadySubscribed);
    throw err;
  }
  return data;
}

export async function unsubscribeNewsletter(email: string): Promise<{ unsubscribed: boolean; message: string }> {
  const res = await fetch('/api/public/newsletter/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Unable to unsubscribe right now.');
  }
  return data;
}

export async function fetchNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'newsletter_subscribers'), orderBy('subscribedAt', 'desc'), limit(500))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NewsletterSubscriber, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'newsletter_subscribers');
  }
}

export async function updateSubscriberStatus(
  actor: UserAccount,
  subId: string,
  status: 'active' | 'unsubscribed'
): Promise<void> {
  try {
    const payload: Record<string, any> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (status === 'unsubscribed') payload.unsubscribedAt = serverTimestamp();
    await updateDoc(doc(db, 'newsletter_subscribers', subId), payload);
    await logAudit(actor, 'update_subscriber', 'newsletter_subscriber', `Set subscriber status to "${status}".`, subId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `newsletter_subscribers/${subId}`);
  }
}

export async function deleteNewsletterSubscriber(actor: UserAccount, subId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'newsletter_subscribers', subId));
    await logAudit(actor, 'delete_subscriber', 'newsletter_subscriber', 'Deleted newsletter subscriber.', subId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `newsletter_subscribers/${subId}`);
  }
}

export async function fetchNewsletterCampaigns(): Promise<NewsletterCampaign[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'newsletter_campaigns'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NewsletterCampaign, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'newsletter_campaigns');
  }
}

export async function fetchNewsletterDeliveryLogs(): Promise<NewsletterDeliveryLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'newsletter_delivery_logs'), orderBy('sentAt', 'desc'), limit(300))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NewsletterDeliveryLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'newsletter_delivery_logs');
  }
}

export async function recordNewsletterCampaign(
  actor: UserAccount,
  payload: Omit<NewsletterCampaign, 'id' | 'sentByUid' | 'sentByEmail' | 'createdAt'>
): Promise<string> {
  const refDoc = doc(collection(db, 'newsletter_campaigns'));
  try {
    await setDoc(refDoc, {
      ...payload,
      sentByUid: actor.uid,
      sentByEmail: cleanStr(actor.email, 160),
      createdAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      'send_newsletter',
      'newsletter_campaign',
      `Newsletter "${cleanStr(payload.subject, 80)}": ${payload.sentCount} sent, ${payload.failedCount} failed.`,
      refDoc.id
    );
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'newsletter_campaigns');
  }
}

export async function recordNewsletterDeliveryLog(
  payload: Omit<NewsletterDeliveryLog, 'id' | 'sentAt'>
): Promise<void> {
  try {
    const refDoc = doc(collection(db, 'newsletter_delivery_logs'));
    await setDoc(
      refDoc,
      omitEmpty<NewsletterDeliveryLog>({
        ...payload,
        sentAt: serverTimestamp(),
      })
    );
  } catch (err) {
    console.warn('Delivery log write skipped:', err);
  }
}

// =============================================================================
// Staff Invitations, Employee Registration, Dual Roles & Driver Verification
// =============================================================================

export interface CreateInvitationPayload {
  fullName: string;
  email: string;
  phone?: string;
  employmentCategory: EmploymentCategory;
  role: 'admin' | 'staff';
  department: Exclude<StaffDepartment, 'none'>;
  jobTitle: string;
  employmentType: string;
  stationCountry: string;
  permissions: string[];
  responsibilities: string[];
  initialAccountStatus: 'active' | 'pending';
  expiryHours: number;
  allowEmployeeEditEmployment: boolean;
  internalNotes?: string;
}

export interface CreatedInvitationResponse {
  id: string;
  invitationCode: string;
  email: string;
  fullName: string;
  status: InvitationStatus;
  expiresAt: string;
  registrationUrl: string;
}

export interface ValidatedInvitationResponse {
  valid: boolean;
  reason?: string;
  error?: string;
  inviteId?: string;
  invitationCode?: string;
  email?: string;
  fullName?: string;
  phone?: string;
  role?: 'admin' | 'staff';
  department?: Exclude<StaffDepartment, 'none'>;
  jobTitle?: string;
  employmentType?: string;
  employmentCategory?: EmploymentCategory;
  stationCountry?: string;
  assignedRoles?: { staffEnabled: boolean; driverEnabled: boolean };
  permissions?: string[];
  responsibilities?: string[];
  initialAccountStatus?: 'active' | 'pending';
  allowEmployeeEditEmployment?: boolean;
  expiresAt?: string;
}

export async function createStaffInvitationViaApi(
  payload: CreateInvitationPayload
): Promise<CreatedInvitationResponse> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('You must be signed in as an Administrator to create invitations.');
  const res = await fetch('/api/invitations/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to create invitation.');
  }
  return data as CreatedInvitationResponse;
}

export async function resendStaffInvitationViaApi(
  invitationId: string,
  expiryHours = 72
): Promise<{ id: string; oldId: string; email: string; fullName: string; expiresAt: string; registrationUrl: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Authentication required.');
  const res = await fetch('/api/invitations/resend', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ invitationId, expiryHours }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to resend invitation.');
  }
  return data;
}

export async function validateInvitationToken(rawToken: string): Promise<ValidatedInvitationResponse> {
  const res = await fetch(`/api/public/invitations/validate?token=${encodeURIComponent(rawToken)}`);
  const data = await res.json().catch(() => ({ valid: false, error: 'Unable to verify invitation.' }));
  return data as ValidatedInvitationResponse;
}

export async function fetchStaffInvitations(): Promise<StaffInvitation[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'staff_invitations'), orderBy('createdAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvitation, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff_invitations');
  }
}

export async function updateStaffInvitationMeta(
  actor: UserAccount,
  invId: string,
  updates: {
    status?: InvitationStatus;
    expiresAt?: Date;
    sentAt?: boolean;
    revokedReason?: string;
    deliveryError?: string;
  }
): Promise<void> {
  const payload: Record<string, any> = { updatedAt: serverTimestamp() };
  if (updates.status) payload.status = updates.status;
  if (updates.expiresAt) payload.expiresAt = updates.expiresAt;
  if (updates.sentAt) payload.sentAt = serverTimestamp();
  if (updates.revokedReason) payload.revokedReason = cleanStr(updates.revokedReason, 240);
  if (updates.deliveryError) payload.deliveryError = cleanStr(updates.deliveryError, 300);
  try {
    await updateDoc(doc(db, 'staff_invitations', invId), payload);
    if (updates.status === 'revoked') {
      await logAudit(actor, 'revoke_invitation', 'staff_invitation', 'Revoked staff invitation link.', invId);
    } else if (updates.expiresAt) {
      await logAudit(actor, 'extend_invitation', 'staff_invitation', `Extended invitation expiry to ${updates.expiresAt.toISOString()}.`, invId);
    } else if (updates.status === 'sent') {
      await logAudit(actor, 'send_invitation', 'staff_invitation', 'Sent staff invitation email via Gmail.', invId);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff_invitations/${invId}`);
  }
}

export interface CompleteEmployeeRegistrationInput {
  uid: string;
  email: string;
  invite: ValidatedInvitationResponse;
  fullName: string;
  phone: string;
  residentialAddress?: string;
  dateOfBirth?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  photoUrl?: string;
  jobTitle?: string;
  employmentType?: string;
  stationCountry?: string;
  // Driver fields (required if driverEnabled)
  licenceNumber?: string;
  licenceClass?: string;
  licenceExpiry?: string;
  yearsExperience?: number;
  approvedVehicleCategories?: string[];
  driverDocuments?: DriverDocumentRef[];
}

export async function completeEmployeeRegistration(
  input: CompleteEmployeeRegistrationInput
): Promise<{ employeeId: string; driverId?: string }> {
  const { invite } = input;
  if (!invite.inviteId || !invite.email || !invite.department || !invite.employmentCategory) {
    throw new Error('Invitation metadata is incomplete.');
  }

  const emailLower = input.email.trim().toLowerCase();
  const employeeId = `emp_${input.uid.slice(0, 20)}`;
  const employeeCode = `KCC-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  const driverEnabled =
    invite.employmentCategory === 'driver_only' || invite.employmentCategory === 'staff_and_driver';
  const staffEnabled = invite.employmentCategory !== 'driver_only';
  const resolvedJobTitle = cleanStr(
    invite.allowEmployeeEditEmployment && input.jobTitle ? input.jobTitle : invite.jobTitle || (driverEnabled && !staffEnabled ? 'Fleet Driver' : 'Operations Officer'),
    100
  );
  const resolvedEmpType = cleanStr(
    invite.allowEmployeeEditEmployment && input.employmentType ? input.employmentType : invite.employmentType || 'Full-Time',
    60
  );
  const resolvedCountry = cleanStr(
    invite.allowEmployeeEditEmployment && input.stationCountry ? input.stationCountry : invite.stationCountry || 'Kenya',
    60
  );

  const batch = writeBatch(db);

  // 1. Unified user account — roles/department/permissions strictly inherited from invitation
  batch.set(
    doc(db, 'users', input.uid),
    omitEmpty<UserAccount>({
      uid: input.uid,
      email: emailLower,
      displayName: cleanStr(input.fullName, 120),
      phone: cleanStr(input.phone, 40),
      photoUrl: input.photoUrl ? cleanStr(input.photoUrl, 600) : undefined,
      role: invite.role === 'admin' ? 'admin' : 'staff',
      department: invite.department,
      status: invite.initialAccountStatus === 'pending' ? 'pending' : 'active',
      permissions: invite.permissions || [],
      responsibilities: invite.responsibilities || [],
      inviteId: invite.inviteId,
      employeeId,
      employmentCategory: invite.employmentCategory,
      roleAssignments: { staffEnabled, driverEnabled },
      jobTitle: resolvedJobTitle,
      lastLoginAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 2. Employee directory record
  batch.set(
    doc(db, 'staff', employeeId),
    omitEmpty<StaffRecord>({
      uid: input.uid,
      employeeId,
      employeeCode,
      fullName: cleanStr(input.fullName, 120),
      email: emailLower,
      phone: cleanStr(input.phone, 40),
      photoUrl: input.photoUrl ? cleanStr(input.photoUrl, 600) : undefined,
      department: invite.department,
      roleTitle: resolvedJobTitle,
      jobTitle: resolvedJobTitle,
      employmentType: resolvedEmpType,
      employmentCategory: invite.employmentCategory,
      responsibilities: invite.responsibilities || [],
      permissions: invite.permissions || [],
      driverEnabled,
      stationCountry: resolvedCountry,
      residentialAddress: input.residentialAddress ? cleanStr(input.residentialAddress, 240) : undefined,
      dateOfBirth: input.dateOfBirth ? cleanStr(input.dateOfBirth, 30) : undefined,
      emergencyContactName: input.emergencyContactName ? cleanStr(input.emergencyContactName, 120) : undefined,
      emergencyContactPhone: input.emergencyContactPhone ? cleanStr(input.emergencyContactPhone, 40) : undefined,
      startDate: new Date().toISOString().slice(0, 10),
      status: invite.initialAccountStatus === 'pending' ? 'on_leave' : 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 3. Linked Driver Profile if role includes Driver (ALWAYS starts Pending Verification & Off Duty)
  let driverId: string | undefined;
  if (driverEnabled) {
    driverId = `drv_${input.uid.slice(0, 20)}`;
    batch.set(
      doc(db, 'driver_profiles', driverId),
      omitEmpty<DriverProfile>({
        employeeId,
        uid: input.uid,
        fullName: cleanStr(input.fullName, 120),
        email: emailLower,
        phone: cleanStr(input.phone, 40),
        licenceNumber: cleanStr(input.licenceNumber || 'PENDING', 60).toUpperCase(),
        licenceClass: cleanStr(input.licenceClass || 'Class CE (Heavy Trailer)', 60),
        licenceExpiry: cleanStr(input.licenceExpiry || '2030-01-01', 30),
        yearsExperience: Math.max(0, cleanNum(input.yearsExperience, 0)),
        approvedVehicleCategories: input.approvedVehicleCategories || [],
        emergencyContactName: input.emergencyContactName ? cleanStr(input.emergencyContactName, 120) : undefined,
        emergencyContactPhone: input.emergencyContactPhone ? cleanStr(input.emergencyContactPhone, 40) : undefined,
        documents: input.driverDocuments || [],
        verificationStatus: 'Pending Verification',
        availability: 'Off Duty',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  // 4. Mark single-use invitation as accepted
  batch.update(doc(db, 'staff_invitations', invite.inviteId), {
    status: 'accepted',
    acceptedAt: serverTimestamp(),
    acceptedByUid: input.uid,
    acceptedEmployeeId: employeeId,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  // Best-effort notification to Admins
  try {
    await setDoc(doc(collection(db, 'notifications')), {
      title: driverEnabled ? 'New Employee & Driver Registered' : 'New Employee Registered',
      message: `${cleanStr(input.fullName, 80)} (${emailLower}) completed registration as ${invite.employmentCategory.replace(/_/g, ' ')} in ${invite.department.replace(/_/g, ' ')}.${driverEnabled ? ' Driver verification required before dispatch.' : ''}`,
      category: driverEnabled ? 'compliance' : 'staff',
      recipientRole: 'admin',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking
  }

  return { employeeId, driverId };
}

export async function fetchDepartments(): Promise<DepartmentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'departments'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepartmentRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'departments');
  }
}

export async function saveDepartment(
  actor: UserAccount,
  dept: Omit<DepartmentRecord, 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'departments', dept.id),
      {
        ...dept,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      },
      { merge: true }
    );
    await logAudit(actor, 'save_department', 'department', `Updated department "${dept.name}".`, dept.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `departments/${dept.id}`);
  }
}

export async function seedDefaultDepartments(actor: UserAccount): Promise<void> {
  const batch = writeBatch(db);
  for (const d of DEPARTMENTS) {
    batch.set(
      doc(db, 'departments', d.id),
      {
        code: d.id.toUpperCase(),
        name: d.label,
        description: d.scope,
        defaultPermissions: DEFAULT_DEPARTMENT_PERMISSIONS[d.id] || [],
        jobTitles: [],
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  await batch.commit();
  await logAudit(actor, 'seed_departments', 'department', 'Initialized standard Kirenga departments and default permissions.');
}

export async function fetchDriverProfiles(): Promise<DriverProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'driver_profiles'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DriverProfile, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'driver_profiles');
  }
}

export async function fetchDriverProfileByUid(uid: string): Promise<DriverProfile | null> {
  try {
    const snap = await getDocs(query(collection(db, 'driver_profiles'), where('uid', '==', uid), limit(1)));
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<DriverProfile, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'driver_profiles');
  }
}

export async function fetchStaffByUid(uid: string): Promise<StaffRecord | null> {
  try {
    const snap = await getDocs(query(collection(db, 'staff'), where('uid', '==', uid), limit(1)));
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staff');
  }
}

export async function updateStaffProfileAndAccess(
  actor: UserAccount,
  staff: StaffRecord,
  updates: {
    fullName?: string;
    phone?: string;
    department?: Exclude<StaffDepartment, 'none'>;
    jobTitle?: string;
    employmentType?: string;
    stationCountry?: string;
    permissions?: string[];
    responsibilities?: string[];
    status?: StaffRecord['status'];
    internalNotes?: string;
    role?: 'admin' | 'staff';
  }
): Promise<void> {
  if (!staff.id) throw new Error('Staff record ID is missing.');
  const batch = writeBatch(db);
  const staffPayload: Record<string, any> = { updatedAt: serverTimestamp() };
  if (updates.fullName !== undefined) staffPayload.fullName = cleanStr(updates.fullName, 120);
  if (updates.phone !== undefined) staffPayload.phone = cleanStr(updates.phone, 40);
  if (updates.department !== undefined) staffPayload.department = updates.department;
  if (updates.jobTitle !== undefined) {
    staffPayload.jobTitle = cleanStr(updates.jobTitle, 100);
    staffPayload.roleTitle = cleanStr(updates.jobTitle, 100);
  }
  if (updates.employmentType !== undefined) staffPayload.employmentType = cleanStr(updates.employmentType, 60);
  if (updates.stationCountry !== undefined) staffPayload.stationCountry = cleanStr(updates.stationCountry, 60);
  if (updates.permissions !== undefined) staffPayload.permissions = updates.permissions;
  if (updates.responsibilities !== undefined) staffPayload.responsibilities = updates.responsibilities;
  if (updates.status !== undefined) staffPayload.status = updates.status;
  if (updates.internalNotes !== undefined) staffPayload.internalNotes = cleanStr(updates.internalNotes, 1000);
  batch.update(doc(db, 'staff', staff.id), staffPayload);

  if (staff.uid) {
    const userPayload: Record<string, any> = { updatedAt: serverTimestamp() };
    if (updates.fullName !== undefined) userPayload.displayName = cleanStr(updates.fullName, 120);
    if (updates.phone !== undefined) userPayload.phone = cleanStr(updates.phone, 40);
    if (updates.department !== undefined) userPayload.department = updates.department;
    if (updates.jobTitle !== undefined) userPayload.jobTitle = cleanStr(updates.jobTitle, 100);
    if (updates.permissions !== undefined) userPayload.permissions = updates.permissions;
    if (updates.responsibilities !== undefined) userPayload.responsibilities = updates.responsibilities;
    if (updates.role && actor.role === 'super_admin') userPayload.role = updates.role;
    if (updates.status !== undefined) {
      const mappedStatus: AccountStatus =
        updates.status === 'archived'
          ? 'archived'
          : updates.status === 'suspended'
          ? 'suspended'
          : 'active';
      userPayload.status = mappedStatus;
    }
    batch.update(doc(db, 'users', staff.uid), userPayload);
  }

  await batch.commit();
  await logAudit(
    actor,
    'update_employee',
    'staff',
    `Updated employee ${staff.fullName} (${staff.employeeCode}).`,
    staff.id
  );
}

export async function toggleEmployeeDriverRole(
  actor: UserAccount,
  staff: StaffRecord,
  enableDriver: boolean,
  licenceDefaults?: { licenceNumber: string; licenceClass: string; licenceExpiry: string }
): Promise<void> {
  if (!staff.id || !staff.uid) throw new Error('Employee must have a linked user account before toggling Driver role.');
  const batch = writeBatch(db);
  const nextCategory: EmploymentCategory = enableDriver
    ? 'staff_and_driver'
    : 'staff_only';

  batch.update(doc(db, 'staff', staff.id), {
    driverEnabled: enableDriver,
    employmentCategory: nextCategory,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', staff.uid), {
    employmentCategory: nextCategory,
    roleAssignments: {
      staffEnabled: true,
      driverEnabled: enableDriver,
    },
    updatedAt: serverTimestamp(),
  });

  if (enableDriver) {
    const driverId = `drv_${staff.uid.slice(0, 20)}`;
    const existing = await getDoc(doc(db, 'driver_profiles', driverId));
    if (!existing.exists()) {
      batch.set(doc(db, 'driver_profiles', driverId), {
        employeeId: staff.employeeId || staff.id,
        uid: staff.uid,
        fullName: staff.fullName,
        email: staff.email,
        phone: staff.phone || '',
        licenceNumber: cleanStr(licenceDefaults?.licenceNumber || 'PENDING', 60).toUpperCase(),
        licenceClass: cleanStr(licenceDefaults?.licenceClass || 'Class CE (Heavy Trailer)', 60),
        licenceExpiry: cleanStr(licenceDefaults?.licenceExpiry || '2028-12-31', 30),
        yearsExperience: 0,
        approvedVehicleCategories: [],
        documents: [],
        verificationStatus: 'Pending Verification',
        availability: 'Off Duty',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  await batch.commit();
  await logAudit(
    actor,
    enableDriver ? 'enable_driver_role' : 'disable_driver_role',
    'staff',
    `${enableDriver ? 'Enabled' : 'Disabled'} Driver role on employee ${staff.fullName} (single unified account).`,
    staff.id
  );
}

export async function updateOwnStaffDetails(
  staffId: string,
  uid: string,
  updates: {
    fullName: string;
    phone: string;
    photoUrl?: string;
    residentialAddress?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  }
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(
    doc(db, 'staff', staffId),
    omitEmpty<Partial<StaffRecord>>({
      fullName: cleanStr(updates.fullName, 120),
      phone: cleanStr(updates.phone, 40),
      photoUrl: updates.photoUrl ? cleanStr(updates.photoUrl, 600) : undefined,
      residentialAddress: updates.residentialAddress ? cleanStr(updates.residentialAddress, 240) : undefined,
      emergencyContactName: updates.emergencyContactName ? cleanStr(updates.emergencyContactName, 120) : undefined,
      emergencyContactPhone: updates.emergencyContactPhone ? cleanStr(updates.emergencyContactPhone, 40) : undefined,
      updatedAt: serverTimestamp(),
    })
  );
  batch.update(
    doc(db, 'users', uid),
    omitEmpty<Partial<UserAccount>>({
      displayName: cleanStr(updates.fullName, 120),
      phone: cleanStr(updates.phone, 40),
      photoUrl: updates.photoUrl ? cleanStr(updates.photoUrl, 600) : undefined,
      updatedAt: serverTimestamp(),
    })
  );
  await batch.commit();
}

export async function updateOwnDriverSubmission(
  driverId: string,
  updates: {
    phone?: string;
    licenceNumber: string;
    licenceClass: string;
    licenceExpiry: string;
    yearsExperience?: number;
    approvedVehicleCategories?: string[];
    documents: DriverDocumentRef[];
  }
): Promise<void> {
  await updateDoc(doc(db, 'driver_profiles', driverId), {
    ...(updates.phone ? { phone: cleanStr(updates.phone, 40) } : {}),
    licenceNumber: cleanStr(updates.licenceNumber, 60).toUpperCase(),
    licenceClass: cleanStr(updates.licenceClass, 60),
    licenceExpiry: cleanStr(updates.licenceExpiry, 30),
    yearsExperience: Math.max(0, cleanNum(updates.yearsExperience, 0)),
    approvedVehicleCategories: updates.approvedVehicleCategories || [],
    documents: updates.documents,
    verificationStatus: 'Pending Verification',
    updatedAt: serverTimestamp(),
  });
}

export async function verifyDriverProfile(
  actor: UserAccount,
  profile: DriverProfile,
  decision: DriverVerificationStatus,
  notes: string,
  availability?: DriverProfile['availability']
): Promise<void> {
  if (!profile.id) throw new Error('Driver profile ID missing.');
  const payload: Record<string, any> = {
    verificationStatus: decision,
    verificationNotes: cleanStr(notes, 600),
    verifiedByUid: actor.uid,
    verifiedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (decision === 'Approved') {
    payload.availability = availability || 'Available';
  } else if (decision === 'Suspended' || decision === 'Rejected') {
    payload.availability = 'Suspended';
  }
  await updateDoc(doc(db, 'driver_profiles', profile.id), payload);
  await logAudit(
    actor,
    'verify_driver',
    'driver_profile',
    `Set driver ${profile.fullName} verification status to "${decision}". ${notes ? `Notes: ${cleanStr(notes, 180)}` : ''}`,
    profile.id
  );
  try {
    await setDoc(doc(collection(db, 'notifications')), {
      title: `Driver Verification: ${decision}`,
      message: notes
        ? `Your driver profile status is now "${decision}". Note: ${cleanStr(notes, 240)}`
        : `Your driver profile verification status has been updated to "${decision}".`,
      category: 'compliance',
      recipientUid: profile.uid,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }
}

export interface ValidatedDispatchResult {
  valid: boolean;
  errors: string[];
}

export function validateDispatchEligibility(
  shipment: Shipment,
  driverProfile: DriverProfile | null,
  staffRecord: StaffRecord | null,
  vehicle: Vehicle | null
): ValidatedDispatchResult {
  const errors: string[] = [];

  if (!vehicle) {
    errors.push('Select an active fleet vehicle for dispatch.');
  } else {
    if (vehicle.status === 'Under Maintenance' || vehicle.status === 'Inactive') {
      errors.push(`Vehicle ${vehicle.registrationNumber} is currently "${vehicle.status}".`);
    }
    if (vehicle.status === 'On Route') {
      errors.push(`Vehicle ${vehicle.registrationNumber} is currently on another active route.`);
    }
    const capacityKg = (vehicle.capacityTons || 0) * 1000;
    if (capacityKg > 0 && shipment.weightKg > capacityKg) {
      errors.push(
        `Shipment weight (${shipment.weightKg.toLocaleString()} kg) exceeds vehicle capacity (${capacityKg.toLocaleString()} kg).`
      );
    }
  }

  if (!driverProfile) {
    errors.push('Select a verified driver profile before assigning delivery.');
  } else {
    if (staffRecord && (staffRecord.status === 'suspended' || staffRecord.status === 'archived')) {
      errors.push(`Employee account for ${driverProfile.fullName} is ${staffRecord.status}.`);
    }
    if (staffRecord && staffRecord.driverEnabled === false) {
      errors.push(`Driver role is disabled on ${driverProfile.fullName}'s account.`);
    }
    if (driverProfile.verificationStatus !== 'Approved') {
      errors.push(
        `${driverProfile.fullName} is "${driverProfile.verificationStatus}" and cannot be assigned deliveries until approved.`
      );
    }
    if (!driverProfile.licenceNumber || driverProfile.licenceNumber === 'PENDING') {
      errors.push(`${driverProfile.fullName} has not submitted a valid driving licence number.`);
    }
    const expiryTime = driverProfile.licenceExpiry ? new Date(driverProfile.licenceExpiry).getTime() : 0;
    if (!expiryTime || expiryTime < Date.now()) {
      errors.push(`${driverProfile.fullName}'s driving licence expired (${driverProfile.licenceExpiry || 'missing'}).`);
    }
    if (driverProfile.availability === 'Suspended' || driverProfile.availability === 'Off Duty') {
      errors.push(`${driverProfile.fullName} is currently marked "${driverProfile.availability}".`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export async function assignValidatedDispatch(
  actor: UserAccount,
  shipment: Shipment,
  driverProfile: DriverProfile,
  staffRecord: StaffRecord | null,
  vehicle: Vehicle,
  pickupInstructions?: string,
  deliveryInstructions?: string
): Promise<void> {
  if (!shipment.id || !driverProfile.id || !vehicle.id) {
    throw new Error('Shipment, vehicle, and driver profile are required.');
  }
  const check = validateDispatchEligibility(shipment, driverProfile, staffRecord, vehicle);
  if (!check.valid) {
    throw new Error(check.errors.join(' '));
  }

  const batch = writeBatch(db);
  const assignmentRef = doc(collection(db, 'driver_assignments'));

  batch.update(doc(db, 'shipments', shipment.id), {
    assignedVehicleId: vehicle.id,
    assignedVehiclePlate: vehicle.registrationNumber,
    assignedDriverId: driverProfile.id,
    assignedDriverUid: driverProfile.uid,
    assignedDriverName: driverProfile.fullName,
    status: shipment.status === 'Booking Confirmed' ? 'Dispatched' : shipment.status,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'vehicles', vehicle.id), {
    status: 'Assigned',
    assignedDriverId: driverProfile.id,
    assignedDriverName: driverProfile.fullName,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'driver_profiles', driverProfile.id), {
    assignedVehicleId: vehicle.id,
    assignedVehiclePlate: vehicle.registrationNumber,
    availability: 'On Route',
    updatedAt: serverTimestamp(),
  });

  batch.set(
    assignmentRef,
    omitEmpty<DriverAssignment>({
      shipmentId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      driverProfileId: driverProfile.id,
      driverUid: driverProfile.uid,
      driverName: driverProfile.fullName,
      vehicleId: vehicle.id,
      vehiclePlate: vehicle.registrationNumber,
      originLabel: `${shipment.originCity}, ${shipment.originCountry}`,
      destinationLabel: `${shipment.destinationCity}, ${shipment.destinationCountry}`,
      pickupInstructions: pickupInstructions ? cleanStr(pickupInstructions, 400) : undefined,
      deliveryInstructions: deliveryInstructions ? cleanStr(deliveryInstructions, 400) : undefined,
      status: 'Assigned',
      assignedByUid: actor.uid,
      assignedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await batch.commit();
  await logAudit(
    actor,
    'validated_dispatch',
    'shipment',
    `Dispatched ${shipment.trackingNumber} with verified driver ${driverProfile.fullName} and vehicle ${vehicle.registrationNumber}.`,
    shipment.id
  );
  try {
    await setDoc(doc(collection(db, 'notifications')), {
      title: `New Delivery Assignment: ${shipment.trackingNumber}`,
      message: `${shipment.originCity} → ${shipment.destinationCity} (${shipment.weightKg} kg) assigned with vehicle ${vehicle.registrationNumber}.`,
      category: 'dispatch',
      recipientUid: driverProfile.uid,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-blocking
  }
}

export async function fetchDriverAssignments(): Promise<DriverAssignment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'driver_assignments'), orderBy('assignedAt', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DriverAssignment, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'driver_assignments');
  }
}

export async function fetchDriverAssignmentsForUser(uid: string): Promise<DriverAssignment[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'driver_assignments'), where('driverUid', '==', uid), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DriverAssignment, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'driver_assignments');
  }
}

export async function createIncidentReport(
  actor: UserAccount,
  input: Omit<IncidentReport, 'id' | 'reporterUid' | 'reporterName' | 'status' | 'createdAt'>
): Promise<string> {
  const refDoc = doc(collection(db, 'incident_reports'));
  try {
    await setDoc(
      refDoc,
      omitEmpty<IncidentReport>({
        ...input,
        trackingNumber: cleanStr(input.trackingNumber, 40),
        location: cleanStr(input.location, 140),
        description: cleanStr(input.description, 1000),
        reporterUid: actor.uid,
        reporterName: cleanStr(actor.displayName, 120),
        status: 'Open',
        createdAt: serverTimestamp(),
      })
    );
    try {
      await setDoc(doc(collection(db, 'notifications')), {
        title: `Incident Reported (${input.incidentType}): ${input.trackingNumber}`,
        message: `${actor.displayName} reported ${input.incidentType} at ${cleanStr(input.location, 80)}.`,
        category: 'incident',
        recipientRole: 'admin',
        isRead: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // non-blocking
    }
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'incident_reports');
  }
}

export async function fetchIncidentReports(): Promise<IncidentReport[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'incident_reports'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IncidentReport, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'incident_reports');
  }
}

export async function updateIncidentStatus(
  actor: UserAccount,
  reportId: string,
  status: IncidentReport['status'],
  resolutionNotes?: string
): Promise<void> {
  await updateDoc(doc(db, 'incident_reports', reportId), {
    status,
    ...(resolutionNotes ? { resolutionNotes: cleanStr(resolutionNotes, 600) } : {}),
  });
  await logAudit(actor, 'update_incident', 'incident_report', `Updated incident status to "${status}".`, reportId);
}

// -----------------------------------------------------------------------------
// Dynamic Promotions & Announcements Management System
// -----------------------------------------------------------------------------
function slugifyCategory(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'category'
  );
}

export function isWithinScheduleWindow(
  startDate?: string,
  expiryDate?: string,
  nowMs = Date.now()
): boolean {
  if (startDate && startDate.trim()) {
    const start = new Date(startDate).getTime();
    if (!Number.isNaN(start) && nowMs < start) return false;
  }
  if (expiryDate && expiryDate.trim()) {
    const end = new Date(expiryDate).getTime();
    // If date-only YYYY-MM-DD, treat expiry as end of day local time
    const adjustedEnd =
      /^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim()) && !Number.isNaN(end)
        ? end + 24 * 60 * 60 * 1000 - 1
        : end;
    if (!Number.isNaN(adjustedEnd) && nowMs > adjustedEnd) return false;
  }
  return true;
}

export function computeEffectiveCampaignStatus(campaign: PromotionCampaign): PromotionCampaign['status'] {
  if (!campaign.enabled || campaign.status === 'disabled') return 'disabled';
  if (campaign.status === 'draft') return 'draft';
  const nowMs = Date.now();
  if (campaign.expiryDate && campaign.expiryDate.trim()) {
    const end = new Date(campaign.expiryDate).getTime();
    const adjustedEnd =
      /^\d{4}-\d{2}-\d{2}$/.test(campaign.expiryDate.trim()) && !Number.isNaN(end)
        ? end + 24 * 60 * 60 * 1000 - 1
        : end;
    if (!Number.isNaN(adjustedEnd) && nowMs > adjustedEnd) return 'expired';
  }
  if (campaign.startDate && campaign.startDate.trim()) {
    const start = new Date(campaign.startDate).getTime();
    if (!Number.isNaN(start) && nowMs < start) return 'scheduled';
  }
  return campaign.status;
}

export async function fetchCampaignsAdmin(): Promise<PromotionCampaign[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'campaigns'), orderBy('priority', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromotionCampaign, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'campaigns');
  }
}

export async function fetchActivePublicCampaigns(isAuthenticated: boolean): Promise<PromotionCampaign[]> {
  const results: PromotionCampaign[] = [];
  try {
    const publicSnap = await getDocs(
      query(
        collection(db, 'campaigns'),
        where('status', '==', 'published'),
        where('enabled', '==', true),
        where('audience', '==', 'public'),
        limit(50)
      )
    );
    for (const d of publicSnap.docs) {
      results.push({ id: d.id, ...(d.data() as Omit<PromotionCampaign, 'id'>) });
    }
  } catch (err) {
    console.warn('Public campaigns query skipped:', err);
  }
  if (isAuthenticated) {
    try {
      const custSnap = await getDocs(
        query(
          collection(db, 'campaigns'),
          where('status', '==', 'published'),
          where('enabled', '==', true),
          where('audience', '==', 'customers_only'),
          limit(50)
        )
      );
      for (const d of custSnap.docs) {
        results.push({ id: d.id, ...(d.data() as Omit<PromotionCampaign, 'id'>) });
      }
    } catch (err) {
      console.warn('Customer-only campaigns query skipped:', err);
    }
  }
  const nowMs = Date.now();
  return results
    .filter((c) => isWithinScheduleWindow(c.startDate, c.expiryDate, nowMs))
    .sort((a, b) => {
      if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
      const aTime = a.updatedAt?.toMillis?.() || 0;
      const bTime = b.updatedAt?.toMillis?.() || 0;
      return bTime - aTime;
    });
}

export async function saveCampaign(
  actor: UserAccount,
  input: Partial<PromotionCampaign>,
  existingId?: string
): Promise<string> {
  const refDoc = existingId ? doc(db, 'campaigns', existingId) : doc(collection(db, 'campaigns'));
  const safeImages = Array.isArray(input.imageUrls)
    ? input.imageUrls
        .map((u) => cleanStr(u, 600))
        .filter((u) => u.startsWith('https://') || u.startsWith('http://') || u.startsWith('/src/assets/'))
        .slice(0, 10)
    : [];
  const safePlacements =
    Array.isArray(input.placements) && input.placements.length > 0
      ? input.placements.slice(0, 5)
      : (['poster'] as PromotionCampaign['placements']);
  const nextStatus = input.status || 'draft';
  const nextEnabled = nextStatus === 'disabled' ? false : Boolean(input.enabled ?? true);

  const payload = omitEmpty<PromotionCampaign>({
    title: cleanStr(input.title, 160),
    message: cleanStr(input.message, 1500),
    category: cleanStr(input.category || 'General Notices', 80),
    imageUrls: safeImages,
    ctaLabel: input.ctaLabel ? cleanStr(input.ctaLabel, 60) : undefined,
    ctaTarget: input.ctaTarget ? cleanStr(input.ctaTarget, 300) : undefined,
    placements: safePlacements,
    audience: input.audience === 'customers_only' ? 'customers_only' : 'public',
    themeAccent: input.themeAccent || 'navy_gold',
    priority: Math.max(0, Math.min(1000, Math.round(cleanNum(input.priority, 10)))),
    status: nextStatus,
    enabled: nextEnabled,
    startDate: input.startDate ? cleanStr(input.startDate, 40) : undefined,
    expiryDate: input.expiryDate ? cleanStr(input.expiryDate, 40) : undefined,
    impressions: existingId ? Math.max(0, Math.round(cleanNum(input.impressions, 0))) : 0,
    posterViews: existingId ? Math.max(0, Math.round(cleanNum(input.posterViews, 0))) : 0,
    buttonClicks: existingId ? Math.max(0, Math.round(cleanNum(input.buttonClicks, 0))) : 0,
    createdByUid: input.createdByUid || actor.uid,
    createdByEmail: input.createdByEmail || cleanStr(actor.email, 160),
    isStarterTemplate: Boolean(input.isStarterTemplate),
    updatedAt: serverTimestamp(),
  } as PromotionCampaign);

  try {
    if (existingId) {
      await updateDoc(refDoc, payload);
      await logAudit(
        actor,
        'update_campaign',
        'campaign',
        `Updated campaign "${payload.title}" (status=${payload.status}, enabled=${String(payload.enabled)}).`,
        refDoc.id
      );
    } else {
      await setDoc(refDoc, { ...payload, createdAt: serverTimestamp() });
      await logAudit(
        actor,
        'create_campaign',
        'campaign',
        `Created campaign "${payload.title}" (${payload.category}, status=${payload.status}).`,
        refDoc.id
      );
    }
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `campaigns/${refDoc.id}`);
  }
}

export async function toggleCampaignEnabled(
  actor: UserAccount,
  campaign: PromotionCampaign,
  enabled: boolean
): Promise<void> {
  if (!campaign.id) return;
  try {
    const nextStatus = enabled ? (campaign.status === 'disabled' ? 'published' : campaign.status) : 'disabled';
    await updateDoc(doc(db, 'campaigns', campaign.id), {
      enabled,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logAudit(
      actor,
      enabled ? 'enable_campaign' : 'disable_campaign',
      'campaign',
      `${enabled ? 'Enabled' : 'Disabled'} campaign "${campaign.title}".`,
      campaign.id
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `campaigns/${campaign.id}`);
  }
}

export async function deleteCampaign(actor: UserAccount, campaign: PromotionCampaign): Promise<void> {
  if (!campaign.id) return;
  try {
    await deleteDoc(doc(db, 'campaigns', campaign.id));
    await logAudit(actor, 'delete_campaign', 'campaign', `Deleted campaign "${campaign.title}".`, campaign.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `campaigns/${campaign.id}`);
  }
}

export async function seedStarterChristmasCampaign(actor: UserAccount): Promise<string> {
  return saveCampaign(actor, { ...STARTER_CHRISTMAS_CAMPAIGN });
}

export async function incrementCampaignMetric(
  campaignId: string,
  metric: 'impressions' | 'posterViews' | 'buttonClicks'
): Promise<void> {
  if (!campaignId) return;
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      [metric]: increment(1),
    });
  } catch {
    // Non-blocking: never disrupt visitor UX if metrics increment is blocked
  }
}

// Campaign Categories
export async function fetchCampaignCategories(includeInactive = false): Promise<CampaignCategoryRecord[]> {
  try {
    const q = includeInactive
      ? query(collection(db, 'campaign_categories'), orderBy('name', 'asc'), limit(100))
      : query(collection(db, 'campaign_categories'), where('active', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CampaignCategoryRecord, 'id'>) }));
  } catch (err) {
    console.warn('Campaign categories fetch warning:', err);
    return [];
  }
}

export async function seedDefaultCampaignCategories(actor: UserAccount): Promise<number> {
  const existing = await fetchCampaignCategories(true);
  const existingSlugs = new Set(existing.map((c) => c.slug));
  let added = 0;
  for (const cat of DEFAULT_CAMPAIGN_CATEGORIES) {
    if (existingSlugs.has(cat.slug)) continue;
    const refDoc = doc(db, 'campaign_categories', cat.slug);
    await setDoc(refDoc, {
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      isDefault: true,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    added++;
  }
  if (added > 0) {
    await logAudit(actor, 'seed_campaign_categories', 'campaign_category', `Initialized ${added} default campaign categories.`);
  }
  return added;
}

export async function saveCampaignCategory(
  actor: UserAccount,
  input: { name: string; description?: string; active: boolean; isDefault?: boolean },
  existingId?: string
): Promise<string> {
  const slug = slugifyCategory(input.name);
  const refDoc = existingId ? doc(db, 'campaign_categories', existingId) : doc(db, 'campaign_categories', slug);
  try {
    const payload = omitEmpty<CampaignCategoryRecord>({
      name: cleanStr(input.name, 80),
      slug,
      description: input.description ? cleanStr(input.description, 240) : undefined,
      isDefault: Boolean(input.isDefault),
      active: Boolean(input.active),
      updatedAt: serverTimestamp(),
    } as CampaignCategoryRecord);
    if (existingId) {
      await updateDoc(refDoc, payload);
      await logAudit(actor, 'update_campaign_category', 'campaign_category', `Updated category "${payload.name}".`, refDoc.id);
    } else {
      await setDoc(refDoc, { ...payload, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_campaign_category', 'campaign_category', `Created category "${payload.name}".`, refDoc.id);
    }
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `campaign_categories/${refDoc.id}`);
  }
}

export async function deleteCampaignCategory(actor: UserAccount, category: CampaignCategoryRecord): Promise<void> {
  if (!category.id) return;
  try {
    await deleteDoc(doc(db, 'campaign_categories', category.id));
    await logAudit(actor, 'delete_campaign_category', 'campaign_category', `Deleted category "${category.name}".`, category.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `campaign_categories/${category.id}`);
  }
}

// Independent Site Announcements
export async function fetchAnnouncementsAdmin(): Promise<SiteAnnouncement[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'announcements'), orderBy('priority', 'desc'), limit(200))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SiteAnnouncement, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function fetchActiveAnnouncements(isAuthenticated: boolean): Promise<SiteAnnouncement[]> {
  const results: SiteAnnouncement[] = [];
  try {
    const publicSnap = await getDocs(
      query(
        collection(db, 'announcements'),
        where('enabled', '==', true),
        where('audience', '==', 'public'),
        limit(50)
      )
    );
    for (const d of publicSnap.docs) {
      results.push({ id: d.id, ...(d.data() as Omit<SiteAnnouncement, 'id'>) });
    }
  } catch (err) {
    console.warn('Public announcements query skipped:', err);
  }
  if (isAuthenticated) {
    try {
      const custSnap = await getDocs(
        query(
          collection(db, 'announcements'),
          where('enabled', '==', true),
          where('audience', '==', 'customers_only'),
          limit(50)
        )
      );
      for (const d of custSnap.docs) {
        results.push({ id: d.id, ...(d.data() as Omit<SiteAnnouncement, 'id'>) });
      }
    } catch (err) {
      console.warn('Customer announcements query skipped:', err);
    }
  }
  const nowMs = Date.now();
  return results
    .filter((a) => isWithinScheduleWindow(a.startDate, a.expiryDate, nowMs))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));
}

export async function saveAnnouncement(
  actor: UserAccount,
  input: Partial<SiteAnnouncement>,
  existingId?: string
): Promise<string> {
  const refDoc = existingId ? doc(db, 'announcements', existingId) : doc(collection(db, 'announcements'));
  try {
    const payload = omitEmpty<SiteAnnouncement>({
      title: cleanStr(input.title, 160),
      message: cleanStr(input.message, 1200),
      type: (input.type || 'Customer Notice') as AnnouncementType,
      audience: input.audience === 'customers_only' ? 'customers_only' : 'public',
      priority: Math.max(0, Math.min(1000, Math.round(cleanNum(input.priority, 10)))),
      enabled: Boolean(input.enabled ?? true),
      startDate: input.startDate ? cleanStr(input.startDate, 40) : undefined,
      expiryDate: input.expiryDate ? cleanStr(input.expiryDate, 40) : undefined,
      ctaLabel: input.ctaLabel ? cleanStr(input.ctaLabel, 60) : undefined,
      ctaTarget: input.ctaTarget ? cleanStr(input.ctaTarget, 300) : undefined,
      createdByUid: input.createdByUid || actor.uid,
      updatedAt: serverTimestamp(),
    } as SiteAnnouncement);
    if (existingId) {
      await updateDoc(refDoc, payload);
      await logAudit(actor, 'update_announcement', 'announcement', `Updated announcement "${payload.title}".`, refDoc.id);
    } else {
      await setDoc(refDoc, { ...payload, createdAt: serverTimestamp() });
      await logAudit(actor, 'create_announcement', 'announcement', `Created announcement "${payload.title}" (${payload.type}).`, refDoc.id);
    }
    return refDoc.id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `announcements/${refDoc.id}`);
  }
}

export async function deleteAnnouncement(actor: UserAccount, announcement: SiteAnnouncement): Promise<void> {
  if (!announcement.id) return;
  try {
    await deleteDoc(doc(db, 'announcements', announcement.id));
    await logAudit(actor, 'delete_announcement', 'announcement', `Deleted announcement "${announcement.title}".`, announcement.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${announcement.id}`);
  }
}



