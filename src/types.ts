export type UserRole = 'super_admin' | 'admin' | 'staff' | 'customer';

export type StaffDepartment =
  | 'none'
  | 'operations'
  | 'dispatch'
  | 'fleet_management'
  | 'drivers'
  | 'finance'
  | 'warehouse'
  | 'customer_support'
  | 'documentation'
  | 'compliance'
  | 'management';

export type AccountStatus = 'active' | 'suspended' | 'pending' | 'archived';

export type EmploymentCategory = 'staff_only' | 'driver_only' | 'staff_and_driver';

export type InvitationStatus =
  | 'draft'
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'opened'
  | 'accepted'
  | 'expired'
  | 'revoked'
  | 'failed';

export type DriverVerificationStatus =
  | 'Pending Verification'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Expired'
  | 'Suspended';

export type OperatingCountry =
  | 'Kenya'
  | 'Uganda'
  | 'Tanzania'
  | 'Rwanda'
  | 'Democratic Republic of Congo';

export type ShipmentStatus =
  | 'Booking Received'
  | 'Pending Approval'
  | 'Booking Confirmed'
  | 'Cargo Collected'
  | 'Warehouse Received'
  | 'Processing'
  | 'Dispatched'
  | 'In Transit'
  | 'At Destination Facility'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Delivery Confirmed'
  | 'Cancelled'
  | 'On Hold';

export type PaymentStatus = 'Unpaid' | 'Partially Paid' | 'Pending Verification' | 'Paid';

export type VehicleType =
  | 'Prime Mover'
  | 'Flatbed Trailer'
  | 'Box Truck'
  | 'Delivery Van'
  | 'Refrigerated Truck'
  | 'Tanker';

export type VehicleStatus =
  | 'Available'
  | 'Assigned'
  | 'On Route'
  | 'Under Maintenance'
  | 'Inactive';

export type DriverStatus = 'Available' | 'On Route' | 'Off Duty' | 'Suspended';

export type TrackingSource = 'operational_update' | 'gps_device';

export interface UserAccount {
  id?: string;
  uid: string;
  employeeId?: string;
  email: string;
  displayName: string;
  phone?: string;
  companyName?: string;
  photoUrl?: string;
  role: UserRole;
  employmentCategory?: EmploymentCategory;
  roleAssignments?: {
    staffEnabled?: boolean;
    driverEnabled?: boolean;
  };
  department: StaffDepartment;
  jobTitle?: string;
  responsibilities?: string[];
  status: AccountStatus;
  permissions?: string[];
  inviteId?: string;
  lastLoginAt?: any;
  createdAt: any;
  updatedAt: any;
}

export interface UserInvite {
  id?: string;
  email: string;
  displayName: string;
  role: 'admin' | 'staff' | 'customer';
  department: StaffDepartment;
  permissions: string[];
  status: 'pending' | 'accepted' | 'revoked';
  createdByUid: string;
  createdAt: any;
}

export interface StaffInvitation {
  id: string;
  invitationId?: string;
  invitationCode?: string;
  email: string;
  fullName: string;
  phone?: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Contract' | 'Casual' | 'Intern' | string;
  employmentCategory: EmploymentCategory;
  role: 'admin' | 'staff';
  assignedRoles: {
    staffEnabled: boolean;
    driverEnabled: boolean;
  };
  department: Exclude<StaffDepartment, 'none'>;
  jobTitle: string;
  permissions: string[];
  responsibilities: string[];
  initialAccountStatus: 'active' | 'pending';
  startDate?: string;
  internalNotes?: string;
  allowEmployeeEditEmployment?: boolean;
  tokenHash: string;
  status: InvitationStatus;
  expiresAt: any;
  invitedByUid: string;
  invitedByEmail: string;
  deliveryChannel?: 'gmail_oauth' | 'manual_link' | 'none';
  deliveryMessageId?: string;
  deliveryError?: string;
  openedAt?: any;
  acceptedAt?: any;
  acceptedByUid?: string;
  acceptedEmployeeId?: string;
  createdAt: any;
  updatedAt: any;
}

export interface DepartmentRecord {
  id: string;
  code?: string;
  name: string;
  departmentId?: string;
  departmentName?: string;
  description?: string;
  jobTitles: string[];
  defaultPermissions: string[];
  active: boolean;
  updatedAt?: any;
  createdAt?: any;
}

export interface CustomerNotificationPreferences {
  emailUpdates?: boolean;
  shipmentAlerts?: boolean;
  invoiceAlerts?: boolean;
  marketing?: boolean;
}

export interface CustomerProfile {
  id?: string;
  uid?: string;
  customerId?: string;
  ownerUid?: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  companyName?: string;
  email: string;
  phone?: string;
  country: OperatingCountry;
  city?: string;
  address?: string;
  profilePhotoUrl?: string;
  status: 'active' | 'suspended';
  accountStatus?: 'active' | 'pending_verification' | 'suspended';
  emailVerified?: boolean;
  notificationPreferences?: CustomerNotificationPreferences;
  marketingConsent?: boolean;
  termsAccepted?: boolean;
  privacyAccepted?: boolean;
  consentTimestamp?: any;
  createdAt: any;
  updatedAt: any;
}

export interface StaffRecord {
  id?: string;
  uid?: string;
  employeeCode: string;
  employeeId?: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  department: Exclude<StaffDepartment, 'none'>;
  roleTitle?: string;
  jobTitle?: string;
  employmentType?: string;
  employmentCategory?: EmploymentCategory;
  responsibilities?: string[];
  permissions?: string[];
  driverEnabled?: boolean;
  stationCountry?: string;
  residentialAddress?: string;
  dateOfBirth?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  startDate?: string;
  internalNotes?: string;
  status: 'active' | 'suspended' | 'on_leave' | 'archived';
  createdAt: any;
  updatedAt: any;
}

export interface DriverDocumentRef {
  docType: 'licence' | 'national_id' | 'psv_badge' | 'good_conduct' | 'medical' | 'other';
  label?: string;
  fileId: string;
  fileUrl: string;
  fileName: string;
  uploadedAt?: string;
}

export interface DriverProfile {
  id?: string;
  driverId?: string;
  employeeId: string;
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  licenceNumber: string;
  licenceClass: string;
  licenceExpiry: string;
  yearsExperience?: number;
  approvedVehicleCategories?: string[];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  verificationStatus: DriverVerificationStatus;
  verificationNotes?: string;
  verifiedByUid?: string;
  verifiedAt?: any;
  availability: 'Available' | 'Assigned' | 'On Route' | 'Off Duty' | 'Suspended';
  assignedVehicleId?: string;
  assignedVehiclePlate?: string;
  documents: DriverDocumentRef[];
  createdAt: any;
  updatedAt: any;
}

export interface DriverAssignment {
  id?: string;
  assignmentId?: string;
  shipmentId: string;
  trackingNumber: string;
  driverProfileId?: string;
  driverId?: string;
  driverUid: string;
  driverName: string;
  vehicleId: string;
  vehiclePlate: string;
  originLabel?: string;
  destinationLabel?: string;
  pickupInstructions?: string;
  deliveryInstructions?: string;
  routeId?: string;
  routeLabel?: string;
  plannedDeparture?: string;
  expectedDelivery?: string;
  status: 'Assigned' | 'Scheduled' | 'Active' | 'Completed' | 'Cancelled';
  assignmentStatus?: 'Scheduled' | 'Active' | 'Completed' | 'Cancelled';
  assignedByUid: string;
  assignedByEmail?: string;
  notes?: string;
  assignedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface IncidentReport {
  id?: string;
  shipmentId?: string;
  trackingNumber: string;
  reporterUid: string;
  reporterName: string;
  incidentType: 'Delay' | 'Breakdown' | 'Customs Hold' | 'Accident' | 'Damage' | 'Other';
  location: string;
  description: string;
  severity?: 'Low' | 'Medium' | 'High' | 'Critical';
  status: 'Open' | 'Acknowledged' | 'Resolved';
  photoUrl?: string;
  createdAt: any;
}

export interface CargoBooking {
  id?: string;
  bookingRef: string;
  trackingNumber: string;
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
  status: 'Booking Received' | 'Pending Approval' | 'Booking Confirmed' | 'Cancelled';
  shipmentId?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Shipment {
  id?: string;
  trackingNumber: string;
  bookingRef?: string;
  bookingId?: string;
  customerUid?: string;
  senderName: string;
  senderPhone?: string;
  senderEmail?: string;
  receiverName: string;
  receiverPhone?: string;
  originCountry: string;
  originCity: string;
  destinationCountry: string;
  destinationCity: string;
  cargoDescription: string;
  cargoCategory: string;
  weightKg: number;
  quantity: number;
  declaredValueKes?: number;
  shippingChargeKes: number;
  paymentStatus: PaymentStatus;
  status: ShipmentStatus;
  assignedVehicleId?: string;
  assignedVehiclePlate?: string;
  assignedDriverId?: string;
  assignedDriverUid?: string;
  assignedDriverName?: string;
  expectedDeliveryDate?: string;
  actualDeliveryDate?: string;
  proofOfDeliveryUrl?: string;
  photoUrls?: string[];
  deliveryNote?: string;
  deliveryConfirmedByCustomer?: boolean;
  lastLocation?: string;
  trackingSource: TrackingSource;
  createdAt: any;
  updatedAt: any;
}

export interface TrackingEvent {
  id?: string;
  shipmentId?: string;
  trackingNumber: string;
  status: string;
  location: string;
  notes?: string;
  source: TrackingSource;
  lat?: number;
  lng?: number;
  recordedByUid: string;
  recordedByName: string;
  recordedAt: any;
}

export interface PublicTracking {
  id?: string;
  trackingNumber: string;
  bookingRef?: string;
  status: string;
  originCountry: string;
  originCity: string;
  destinationCountry: string;
  destinationCity: string;
  cargoCategory: string;
  weightKg: number;
  quantity: number;
  estimatedDelivery?: string;
  lastLocation?: string;
  lastPublicNote?: string;
  trackingSource: TrackingSource;
  deliveryConfirmed?: boolean;
  hasProofOfDelivery?: boolean;
  updatedAt: any;
}

export interface PublicTrackingEvent {
  id?: string;
  status: string;
  location: string;
  publicNote?: string;
  source: TrackingSource;
  recordedAt: any;
}

export interface Vehicle {
  id?: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  makeModel?: string;
  capacityTons: number;
  status: VehicleStatus;
  assignedDriverId?: string;
  assignedDriverName?: string;
  insuranceProvider?: string;
  insuranceExpiry?: string;
  inspectionDate?: string;
  operatingLocation?: string;
  mileageKm?: number;
  gpsDeviceId?: string;
  lastLat?: number;
  lastLng?: number;
  lastGpsAt?: any;
  maintenanceNotes?: string;
  imageUrl?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Driver {
  id?: string;
  fullName: string;
  phone?: string;
  email?: string;
  licenseNumber: string;
  licenseExpiry?: string;
  linkedUid?: string;
  assignedVehicleId?: string;
  assignedVehiclePlate?: string;
  documentUrl?: string;
  status: DriverStatus;
  createdAt: any;
  updatedAt: any;
}

export type RouteAvailability = 'Proposed' | 'Available' | 'Limited' | 'Suspended' | 'Seasonal';

export type FacilityCategory =
  | 'Headquarters'
  | 'Branch Office'
  | 'Regional Depot'
  | 'Warehouse'
  | 'Bonded Warehouse'
  | 'Cargo Collection Point'
  | 'Distribution Centre'
  | 'Border Office';

export interface CargoRoute {
  id?: string;
  code: string;
  routeName?: string;
  originCountry: string;
  originCity: string;
  originLat?: number;
  originLng?: number;
  destinationCountry: string;
  destinationCity: string;
  destinationLat?: number;
  destinationLng?: number;
  countriesCrossed?: string[];
  borderPost?: string;
  distanceKm?: number;
  estTransitHours?: number;
  estimatedDuration?: string;
  availabilityStatus?: RouteAvailability;
  baseRateKes: number;
  ratePerKgKes: number;
  currency?: string;
  adminNotes?: string;
  active: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface Office {
  id?: string;
  name: string;
  country: string;
  city: string;
  address?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  email?: string;
  contactPerson?: string;
  operatingHours?: string;
  showContactPublicly?: boolean;
  notes?: string;
  officeType: FacilityCategory;
  active: boolean;
  createdAt: any;
  updatedAt?: any;
}

export type DestinationCategory =
  | 'City Hub'
  | 'Port'
  | 'Border Post'
  | 'Approved DRC Destination'
  | 'Industrial Zone';

export interface DestinationPoint {
  id?: string;
  name: string;
  country: string;
  city: string;
  category: DestinationCategory;
  lat?: number;
  lng?: number;
  notes?: string;
  active: boolean;
  createdAt: any;
  updatedAt?: any;
}

export interface CountryRecord {
  id?: string;
  code: string;
  name: OperatingCountry | string;
  currency: string;
  active: boolean;
  notes?: string;
  updatedAt?: any;
}

export interface Invoice {
  id?: string;
  invoiceNumber: string;
  shipmentId?: string;
  trackingNumber?: string;
  customerUid?: string;
  customerName: string;
  customerEmail?: string;
  currency?: string;
  subtotalKes?: number;
  taxKes?: number;
  totalKes: number;
  paidKes: number;
  balanceKes: number;
  dueDate?: string;
  documentUrl?: string;
  status: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue' | 'Void';
  createdAt: any;
  updatedAt: any;
}

export interface Payment {
  id?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  shipmentId?: string;
  customerUid?: string;
  customerName: string;
  amountKes: number;
  method: 'mpesa_daraja' | 'bank_transfer' | 'cash' | 'card';
  referenceCode: string;
  receiptUrl?: string;
  status: 'pending_verification' | 'verified' | 'rejected';
  verifiedByUid?: string;
  verifiedByName?: string;
  notes?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Expense {
  id?: string;
  category:
    | 'Fuel'
    | 'Driver Allowance'
    | 'Maintenance'
    | 'Border Clearance'
    | 'Warehouse'
    | 'Insurance'
    | 'Other';
  description: string;
  amountKes: number;
  vehiclePlate?: string;
  shipmentRef?: string;
  recordedByUid: string;
  recordedByName?: string;
  expenseDate: string;
  createdAt: any;
}

export interface SupportTicket {
  id?: string;
  ticketNumber: string;
  customerUid?: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  message: string;
  trackingNumber?: string;
  attachmentUrl?: string;
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  createdAt: any;
  updatedAt: any;
}

export interface NotificationItem {
  id?: string;
  recipientUid?: string;
  recipientEmail?: string;
  title: string;
  message: string;
  channel: 'in_app' | 'email' | 'whatsapp';
  deliveryStatus: 'recorded' | 'pending_provider' | 'not_configured' | 'failed';
  read: boolean;
  createdAt: any;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: any;
}

export interface WebsiteSettings {
  companyName: string;
  tagline?: string;
  heroHeadline?: string;
  heroSubtext?: string;
  logoUrl?: string;
  heroBannerUrl?: string;
  galleryUrls?: string[];
  contactEmail: string;
  contactPhone?: string;
  headquartersAddress?: string;
  termsText?: string;
  privacyText?: string;
  shippingPolicyText?: string;
  updatedAt?: any;
}

export interface IntegrationSettings {
  mpesaEnabled: boolean;
  mpesaEnvironment: 'sandbox' | 'production';
  mpesaShortcode?: string;
  emailProviderName?: string;
  emailFromAddress?: string;
  whatsappEnabled: boolean;
  whatsappPhoneId?: string;
  gpsFeedProvider?: string;
  gpsFeedEndpoint?: string;
  updatedAt?: any;
}

export interface Testimonial {
  id?: string;
  authorName: string;
  role?: string;
  organization?: string;
  quote: string;
  approved: boolean;
  submittedByUid?: string;
  createdAt: any;
}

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

export interface FileMetadata {
  id: string;
  fileName: string;
  fileUrl: string;
  blobUrl?: string;
  blobPathname: string;
  fileType: string;
  fileSize: number;
  uploadedByUid: string;
  uploadedByEmail?: string;
  category: UploadCategory;
  access: 'public' | 'private';
  bookingId?: string;
  shipmentId?: string;
  entityType?: string;
  entityId?: string;
  createdAt?: any;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden';

export interface CustomerReview {
  id?: string;
  reviewerName: string;
  rating: number;
  reviewText: string;
  status: ReviewStatus;
  submittedByUid?: string;
  moderatedByUid?: string;
  createdAt: any;
  updatedAt?: any;
}

export interface NewsletterSubscriber {
  id?: string;
  email: string;
  status: 'active' | 'unsubscribed';
  subscribedAt: any;
  consentAt: any;
  unsubscribedAt?: any;
  source?: string;
  updatedAt?: any;
}

export interface NewsletterCampaign {
  id?: string;
  subject: string;
  bodyText: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  provider: 'gmail_oauth';
  sentByUid: string;
  sentByEmail: string;
  createdAt: any;
}

export interface NewsletterDeliveryLog {
  id?: string;
  campaignId: string;
  subscriberEmail: string;
  status: 'sent' | 'failed';
  errorMessage?: string;
  providerMessageId?: string;
  sentAt: any;
}

export type CampaignStatus = 'draft' | 'scheduled' | 'published' | 'disabled' | 'expired';

export type CampaignPlacement =
  | 'hero_banner'
  | 'poster'
  | 'announcement_bar'
  | 'popup'
  | 'service_page';

export type CampaignAudience = 'public' | 'customers_only';

export type CampaignThemeAccent = 'navy_gold' | 'maroon_gold' | 'festive_red_gold' | 'black_gold';

export interface CampaignCategoryRecord {
  id?: string;
  name: string;
  slug: string;
  description?: string;
  isDefault?: boolean;
  active: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface PromotionCampaign {
  id?: string;
  title: string;
  message: string;
  category: string;
  imageUrls: string[];
  ctaLabel?: string;
  ctaTarget?: string;
  placements: CampaignPlacement[];
  audience: CampaignAudience;
  themeAccent?: CampaignThemeAccent;
  priority: number;
  status: CampaignStatus;
  enabled: boolean;
  startDate?: string;
  expiryDate?: string;
  impressions: number;
  posterViews: number;
  buttonClicks: number;
  createdByUid?: string;
  createdByEmail?: string;
  isStarterTemplate?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export type AnnouncementType =
  | 'Operating Hours'
  | 'Holiday Schedule'
  | 'New Route'
  | 'Shipment Delay'
  | 'Service Availability'
  | 'Public Holiday'
  | 'Safety Notice'
  | 'Customer Notice';

export interface SiteAnnouncement {
  id?: string;
  title: string;
  message: string;
  type: AnnouncementType;
  audience: CampaignAudience;
  priority: number;
  enabled: boolean;
  startDate?: string;
  expiryDate?: string;
  ctaLabel?: string;
  ctaTarget?: string;
  createdByUid?: string;
  createdAt?: any;
  updatedAt?: any;
}

