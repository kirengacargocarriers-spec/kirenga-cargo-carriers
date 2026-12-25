import type {
  AnnouncementType,
  CampaignPlacement,
  CampaignThemeAccent,
  OperatingCountry,
  PromotionCampaign,
  ShipmentStatus,
  StaffDepartment,
  VehicleStatus,
  VehicleType,
  WebsiteSettings,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kirengacargocarriers@gmail.com';

export const ASSETS = {
  hero: '/src/assets/images/hero_cargo_fleet_1798147159092.jpg',
  roadFreight: '/src/assets/images/service_road_freight_1798147157881.jpg',
  warehousing: '/src/assets/images/service_warehousing_1798147158253.jpg',
  crossBorder: '/src/assets/images/service_cross_border_1798147158904.jpg',
  primeMover: '/src/assets/images/fleet_prime_mover_1798147157178.jpg',
  boxVan: '/src/assets/images/fleet_box_van_1798147159085.jpg',
  christmasPoster: '/src/assets/images/kirenga_christmas_poster_1798196245929.jpg',
} as const;

export const OPERATING_COUNTRIES: {
  name: OperatingCountry;
  code: string;
  hubs: string[];
  corridorRole: string;
  currency: string;
}[] = [
  {
    name: 'Kenya',
    code: 'KE',
    hubs: ['Nairobi', 'Mombasa', 'Nakuru', 'Eldoret', 'Kisumu'],
    corridorRole: 'Indian Ocean port entry, headquarters, and Northern Corridor staging',
    currency: 'KES',
  },
  {
    name: 'Uganda',
    code: 'UG',
    hubs: ['Kampala', 'Jinja', 'Malaba', 'Busia', 'Mbarara'],
    corridorRole: 'Central transit hub connecting Mombasa and Nairobi to Great Lakes markets',
    currency: 'UGX',
  },
  {
    name: 'Tanzania',
    code: 'TZ',
    hubs: ['Dar es Salaam', 'Arusha', 'Namanga', 'Mwanza', 'Dodoma'],
    corridorRole: 'Southern cross-border freight link via Namanga and Taveta border posts',
    currency: 'TZS',
  },
  {
    name: 'Rwanda',
    code: 'RW',
    hubs: ['Kigali', 'Gatuna', 'Rusumo', 'Huye'],
    corridorRole: 'Bonded inland distribution centre serving eastern Congo corridors',
    currency: 'RWF',
  },
  {
    name: 'Democratic Republic of Congo',
    code: 'DRC',
    hubs: ['Goma', 'Bukavu', 'Lubumbashi', 'Bunia', 'Kisangani'],
    corridorRole: 'Long-haul heavy project cargo, industrial supply, and commercial freight',
    currency: 'USD / CDF',
  },
];

export const SHIPMENT_STATUSES: ShipmentStatus[] = [
  'Booking Received',
  'Pending Approval',
  'Booking Confirmed',
  'Cargo Collected',
  'Warehouse Received',
  'Processing',
  'Dispatched',
  'In Transit',
  'At Destination Facility',
  'Out for Delivery',
  'Delivered',
  'Delivery Confirmed',
  'Cancelled',
  'On Hold',
];

export const DEPARTMENTS: { id: Exclude<StaffDepartment, 'none'>; label: string; scope: string }[] = [
  { id: 'operations', label: 'Operations', scope: 'Bookings, shipments, and scheduling' },
  { id: 'dispatch', label: 'Dispatch', scope: 'Fleet allocation, drivers, and departure logs' },
  { id: 'fleet_management', label: 'Fleet Management', scope: 'Vehicles, maintenance, and compliance docs' },
  { id: 'drivers', label: 'Drivers', scope: 'Assigned trips, transit checkpoints, and proof of delivery' },
  { id: 'warehouse', label: 'Warehouse', scope: 'Cargo receiving, sorting, and release control' },
  { id: 'finance', label: 'Finance', scope: 'KES invoices, payment verification, and expenses' },
  { id: 'customer_support', label: 'Customer Support', scope: 'Enquiries, complaints, and customer updates' },
  { id: 'documentation', label: 'Documentation', scope: 'Waybills, manifests, and shipping files' },
  { id: 'compliance', label: 'Compliance', scope: 'Customs clearance, safety, and driver verification' },
  { id: 'management', label: 'Management', scope: 'Company oversight, reporting, and operational control' },
];

export const ALL_STAFF_PERMISSIONS: { id: string; label: string; group: string }[] = [
  { id: 'shipments.view', label: 'View Shipments', group: 'Operations' },
  { id: 'shipments.update', label: 'Update Shipment Status', group: 'Operations' },
  { id: 'bookings.manage', label: 'Manage & Confirm Bookings', group: 'Operations' },
  { id: 'customers.view', label: 'View Customers', group: 'Operations' },
  { id: 'dispatch.manage', label: 'Dispatch & Assign Drivers/Vehicles', group: 'Logistics' },
  { id: 'fleet.manage', label: 'Manage Fleet Vehicles', group: 'Logistics' },
  { id: 'warehouse.manage', label: 'Warehouse Receiving & Release', group: 'Logistics' },
  { id: 'driver.deliver', label: 'Execute Assigned Deliveries & POD', group: 'Driver' },
  { id: 'finance.view', label: 'View Invoices & Payments', group: 'Finance' },
  { id: 'finance.verify', label: 'Verify Payments & Expenses', group: 'Finance' },
  { id: 'support.manage', label: 'Respond to Support Tickets', group: 'Support' },
  { id: 'email.access', label: 'Use Company Email (Gmail)', group: 'Communications' },
  { id: 'compliance.verify', label: 'Verify Driver Licences & Docs', group: 'Compliance' },
];

export const DEFAULT_DEPARTMENT_PERMISSIONS: Record<Exclude<StaffDepartment, 'none'>, string[]> = {
  operations: ['shipments.view', 'shipments.update', 'bookings.manage', 'customers.view', 'email.access'],
  dispatch: ['shipments.view', 'shipments.update', 'dispatch.manage', 'fleet.manage', 'email.access'],
  fleet_management: ['fleet.manage', 'shipments.view', 'compliance.verify'],
  drivers: ['driver.deliver'],
  warehouse: ['shipments.view', 'shipments.update', 'warehouse.manage'],
  finance: ['finance.view', 'finance.verify', 'customers.view', 'email.access'],
  customer_support: ['shipments.view', 'customers.view', 'support.manage', 'email.access'],
  documentation: ['shipments.view', 'bookings.manage', 'email.access'],
  compliance: ['compliance.verify', 'fleet.manage', 'shipments.view'],
  management: ALL_STAFF_PERMISSIONS.map((p) => p.id),
};

export const EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Casual', 'Intern'] as const;

export const LICENCE_CLASSES = ['Class A', 'Class B', 'Class C', 'Class CE (Heavy Trailer)', 'Class D', 'PSV / Commercial'] as const;

export const VEHICLE_TYPES: VehicleType[] = [
  'Prime Mover',
  'Flatbed Trailer',
  'Box Truck',
  'Delivery Van',
  'Refrigerated Truck',
  'Tanker',
];

export const VEHICLE_STATUSES: VehicleStatus[] = [
  'Available',
  'Assigned',
  'On Route',
  'Under Maintenance',
  'Inactive',
];

export const CARGO_CATEGORIES = [
  'General Commercial Freight',
  'Industrial Machinery & Parts',
  'Construction Materials',
  'FMCG & Retail Stock',
  'Medical & Pharmaceutical',
  'Agricultural Produce',
  'Electronics & Appliances',
  'Containerized Cargo (20ft / 40ft)',
  'Cold-Chain / Perishables',
];

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  companyName: 'KIRENGA CARGO CARRIERS',
  tagline: 'Cross-Border Road Freight & Regional Logistics',
  heroHeadline: 'CONNECTING EAST AFRICA THROUGH RELIABLE CARGO TRANSPORTATION.',
  heroSubtext:
    'Your trusted logistics partner for secure, efficient and dependable cargo transportation across East and Central Africa.',
  logoUrl: '',
  heroBannerUrl: ASSETS.hero,
  contactEmail: BOOTSTRAPPED_ADMIN_EMAIL,
  contactPhone: 'Configured in System Settings',
  headquartersAddress: 'Nairobi, Kenya — Regional Dispatch Centre',
  termsText:
    'All cargo consignments accepted by Kirenga Cargo Carriers are governed by verifiable waybill documentation, accurate declared descriptions and weights, applicable customs clearance regulations across Kenya, Uganda, Tanzania, Rwanda, and the Democratic Republic of Congo, and verified payment confirmation prior to final release where credit terms have not been approved.',
  privacyText:
    'Kirenga Cargo Carriers restricts personally identifiable sender and receiver information (names, telephone numbers, email addresses, and street addresses) strictly to authorized account owners, assigned operational staff, and company administrators. Public shipment tracking displays only non-personal milestone statuses, locations, and cargo summaries.',
  shippingPolicyText:
    'Prohibited, hazardous, undeclared, or unlawfully restricted items are excluded from carriage. Transit schedules depend on border clearance turnaround times, road conditions, and customs verification. Shipment status milestones reflect verified operational checkpoint logs unless an active GPS feed is connected to the assigned vehicle.',
};

export const REGIONAL_CORRIDOR_TEMPLATES = [
  {
    code: 'KE-UG-01',
    originCountry: 'Kenya',
    originCity: 'Mombasa',
    destinationCountry: 'Uganda',
    destinationCity: 'Kampala',
    borderPost: 'Malaba OSBP',
    distanceKm: 1140,
    estTransitHours: 48,
    baseRateKes: 25000,
    ratePerKgKes: 42,
    currency: 'KES',
    active: true,
  },
  {
    code: 'KE-TZ-01',
    originCountry: 'Kenya',
    originCity: 'Nairobi',
    destinationCountry: 'Tanzania',
    destinationCity: 'Dar es Salaam',
    borderPost: 'Namanga OSBP',
    distanceKm: 840,
    estTransitHours: 36,
    baseRateKes: 22000,
    ratePerKgKes: 38,
    currency: 'KES',
    active: true,
  },
  {
    code: 'KE-RW-01',
    originCountry: 'Kenya',
    originCity: 'Nairobi',
    destinationCountry: 'Rwanda',
    destinationCity: 'Kigali',
    borderPost: 'Malaba / Gatuna',
    distanceKm: 1170,
    estTransitHours: 56,
    baseRateKes: 32000,
    ratePerKgKes: 58,
    currency: 'KES',
    active: true,
  },
  {
    code: 'KE-DRC-01',
    originCountry: 'Kenya',
    originCity: 'Mombasa',
    destinationCountry: 'Democratic Republic of Congo',
    destinationCity: 'Goma',
    borderPost: 'Malaba / Katuna / Goma',
    distanceKm: 1850,
    estTransitHours: 96,
    baseRateKes: 55000,
    ratePerKgKes: 92,
    currency: 'KES',
    active: true,
  },
  {
    code: 'KE-DOM-01',
    originCountry: 'Kenya',
    originCity: 'Mombasa',
    destinationCountry: 'Kenya',
    destinationCity: 'Nairobi',
    borderPost: 'Domestic Highway',
    distanceKm: 485,
    estTransitHours: 14,
    baseRateKes: 12000,
    ratePerKgKes: 18,
    currency: 'KES',
    active: true,
  },
];

export const DEFAULT_OFFICES = [
  {
    name: 'Nairobi Headquarters & Dispatch Hub',
    country: 'Kenya',
    city: 'Nairobi',
    officeType: 'Headquarters' as const,
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    active: true,
  },
  {
    name: 'Mombasa Port Staging Depot',
    country: 'Kenya',
    city: 'Mombasa',
    officeType: 'Regional Depot' as const,
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    active: true,
  },
  {
    name: 'Kampala Regional Freight Office',
    country: 'Uganda',
    city: 'Kampala',
    officeType: 'Regional Depot' as const,
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    active: true,
  },
  {
    name: 'Kigali Bonded Transit Office',
    country: 'Rwanda',
    city: 'Kigali',
    officeType: 'Bonded Warehouse' as const,
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    active: true,
  },
  {
    name: 'Goma Cross-Border Office',
    country: 'Democratic Republic of Congo',
    city: 'Goma',
    officeType: 'Border Office' as const,
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    active: true,
  },
];

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const REF_PATTERN = /^[A-Z0-9\-]+$/;

export function formatKes(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `KES ${num.toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatTimestamp(value: any): string {
  if (!value) return '—';
  try {
    const date = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function generateTrackingNumber(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const year = new Date().getFullYear().toString().slice(-2);
  let rand = '';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 6; i++) {
    rand += alphabet[bytes[i] % alphabet.length];
  }
  return `KCC-${year}-${rand}`;
}

export function generateReference(prefix: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 5; i++) {
    rand += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}-${rand}`;
}

export function isValidHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return url.startsWith('/src/assets/');
  }
}

export function downloadCsv(filename: string, rows: Record<string, any>[]): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: any) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replaceAll('"', '""')}"`;
  };
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// -----------------------------------------------------------------------------
// Dynamic Promotions & Announcements Defaults
// -----------------------------------------------------------------------------
export const DEFAULT_CAMPAIGN_CATEGORIES: {
  name: string;
  slug: string;
  description: string;
}[] = [
  { name: 'Christmas Greetings', slug: 'christmas-greetings', description: 'Seasonal Christmas greetings and holiday wishes.' },
  { name: 'New Year Greetings', slug: 'new-year-greetings', description: 'New Year wishes and upcoming-year commitments.' },
  { name: 'Customer Appreciation', slug: 'customer-appreciation', description: 'Thank-you messages for valued clients and partners.' },
  { name: 'Cargo Transportation Offers', slug: 'cargo-transportation-offers', description: 'Freight discounts, corridor offers, and rate promotions.' },
  { name: 'Passenger Transport Announcements', slug: 'passenger-transport-announcements', description: 'Passenger transport schedules, offers, and updates.' },
  { name: 'International Logistics', slug: 'international-logistics', description: 'Cross-border freight corridors and customs updates.' },
  { name: 'Fleet Announcements', slug: 'fleet-announcements', description: 'New vehicles, upgrades, and capacity expansions.' },
  { name: 'New Routes', slug: 'new-routes', description: 'Launch announcements for newly opened regional routes.' },
  { name: 'Service Updates', slug: 'service-updates', description: 'Operating schedules, dispatch updates, and changes.' },
  { name: 'Holiday Travel Announcements', slug: 'holiday-travel-announcements', description: 'Peak holiday scheduling and cutoff notices.' },
  { name: 'Safety Announcements', slug: 'safety-announcements', description: 'Road safety, cargo packaging, and compliance notices.' },
  { name: 'Company News', slug: 'company-news', description: 'Corporate milestones, depots, and leadership updates.' },
  { name: 'General Notices', slug: 'general-notices', description: 'General customer advisories and important notices.' },
];

export const CAMPAIGN_PLACEMENT_OPTIONS: {
  id: CampaignPlacement;
  label: string;
  description: string;
}[] = [
  { id: 'hero_banner', label: 'Homepage Hero Banner', description: 'Featured banner strip right beneath the main hero section.' },
  { id: 'poster', label: 'Promotional Poster', description: 'Full aspect-ratio poster showcase on the homepage.' },
  { id: 'announcement_bar', label: 'Announcement Bar', description: 'Slim top banner across public pages above the footer/nav.' },
  { id: 'popup', label: 'Promotional Popup', description: 'Closable rounded modal shown once per visitor until dismissed.' },
  { id: 'service_page', label: 'Service Page Promotions', description: 'Compact notice on Book, Track, Services, Fleet, and Destinations.' },
];

export const CAMPAIGN_THEME_OPTIONS: {
  id: CampaignThemeAccent;
  label: string;
}[] = [
  { id: 'navy_gold', label: 'Deep Navy & Gold (Festive Default)' },
  { id: 'festive_red_gold', label: 'Festive Red, Navy & Gold' },
  { id: 'maroon_gold', label: 'Kirenga Maroon & Gold' },
  { id: 'black_gold', label: 'Signature Black & Gold' },
];

export const CAMPAIGN_CTA_TARGETS: {
  value: string;
  label: string;
}[] = [
  { value: 'book', label: 'BOOK CARGO (/book)' },
  { value: 'track', label: 'TRACK SHIPMENT (/track)' },
  { value: 'services', label: 'EXPLORE OUR SERVICES (/services)' },
  { value: 'fleet', label: 'VIEW OUR FLEET (/fleet)' },
  { value: 'destinations', label: 'EASTERN AFRICA NETWORK (/destinations)' },
  { value: 'about', label: 'ABOUT KIRENGA (/about)' },
  { value: 'contact', label: 'CONTACT US (/contact)' },
];

export const ANNOUNCEMENT_TYPES: AnnouncementType[] = [
  'Operating Hours',
  'Holiday Schedule',
  'New Route',
  'Shipment Delay',
  'Service Availability',
  'Public Holiday',
  'Safety Notice',
  'Customer Notice',
];

export const STARTER_CHRISTMAS_CAMPAIGN: Omit<
  PromotionCampaign,
  'id' | 'createdAt' | 'updatedAt' | 'createdByUid' | 'createdByEmail'
> = {
  title: 'Merry Christmas from Kirenga Cargo Carriers.',
  message:
    'To all our valued clients, thank you for trusting Kirenga Cargo Carriers. May this Christmas bring you joy, peace and prosperity. We appreciate your continued support and look forward to serving you in the coming year.',
  category: 'Christmas Greetings',
  imageUrls: [ASSETS.christmasPoster],
  ctaLabel: 'BOOK CARGO',
  ctaTarget: 'book',
  placements: ['poster', 'announcement_bar', 'hero_banner'],
  audience: 'public',
  themeAccent: 'navy_gold',
  priority: 100,
  status: 'published',
  enabled: true,
  impressions: 0,
  posterViews: 0,
  buttonClicks: 0,
  isStarterTemplate: true,
};

