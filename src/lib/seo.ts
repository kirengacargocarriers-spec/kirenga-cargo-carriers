import type { OperatingCountry, WebsiteSettings } from '../types';

export type SeoPublicPageId =
  | 'home'
  | 'services'
  | 'destinations'
  | 'fleet'
  | 'track'
  | 'book'
  | 'about'
  | 'contact'
  | 'kenya-cargo-services'
  | 'uganda-cargo-services'
  | 'tanzania-cargo-services'
  | 'rwanda-cargo-services'
  | 'drc-cargo-services'
  | 'terms'
  | 'privacy'
  | 'shipping-policy';

export interface PageSeoMeta {
  path: string;
  title: string;
  description: string;
  keywords: string;
  breadcrumbLabel: string;
  serviceName?: string;
}

export const PUBLIC_SEO_META: Record<SeoPublicPageId, PageSeoMeta> = {
  home: {
    path: '/',
    title: 'KIRENGA CARGO CARRIERS — East Africa Freight & Logistics',
    description:
      'Dependable cargo transportation, warehousing, customs coordination, and shipment tracking across Kenya, Uganda, Tanzania, Rwanda, and DRC.',
    keywords:
      'KIRENGA CARGO CARRIERS, East Africa logistics company, cargo transportation in Kenya, freight forwarding East Africa, cargo tracking',
    breadcrumbLabel: 'Home',
    serviceName: 'Regional Road Freight & Cargo Logistics',
  },
  services: {
    path: '/services',
    title: 'Cargo Transportation Services | KIRENGA CARGO CARRIERS',
    description:
      'Explore commercial road freight, bonded warehousing, cross-border cargo delivery, and customs clearance coordination across East Africa.',
    keywords:
      'cargo transportation services, cargo delivery services in Kenya, truck transportation services, freight forwarding in East Africa',
    breadcrumbLabel: 'Services',
    serviceName: 'Commercial Cargo Transportation & Warehousing',
  },
  destinations: {
    path: '/destinations',
    title: 'Eastern Africa Cargo Network | KIRENGA CARGO CARRIERS',
    description:
      'View active regional freight corridors connecting Kenya, Uganda, Tanzania, Rwanda, and the Democratic Republic of Congo.',
    keywords:
      'East Africa logistics network, cross-border cargo corridors, international cargo transportation, regional logistics services',
    breadcrumbLabel: 'Eastern Africa Network',
    serviceName: 'Cross-Border Freight Corridors',
  },
  fleet: {
    path: '/fleet',
    title: 'Fleet & Transportation | KIRENGA CARGO CARRIERS',
    description:
      'Heavy-duty prime movers, flatbed trailers, regional box trucks, and terminal transfer vehicles maintained for safe cargo delivery.',
    keywords:
      'truck transportation services, prime movers Kenya, commercial cargo fleet East Africa, heavy haulage trucks',
    breadcrumbLabel: 'Fleet & Transportation',
    serviceName: 'Commercial Cargo Fleet',
  },
  track: {
    path: '/track',
    title: 'Shipment & Cargo Tracking | KIRENGA CARGO CARRIERS',
    description:
      'Track your commercial shipment status milestones in real time using your Kirenga Cargo Carriers tracking number.',
    keywords: 'cargo tracking, shipment tracking Kenya, Kirenga Cargo Carriers tracking',
    breadcrumbLabel: 'Track Shipment',
    serviceName: 'Public Shipment Tracking',
  },
  book: {
    path: '/book',
    title: 'Book Cargo Online | KIRENGA CARGO CARRIERS',
    description:
      'Submit a cargo transportation booking online across Kenya, Uganda, Tanzania, Rwanda, and DRC and receive an instant tracking reference.',
    keywords: 'book cargo Kenya, cargo delivery booking East Africa, freight booking online',
    breadcrumbLabel: 'Book Cargo',
    serviceName: 'Online Cargo Booking',
  },
  about: {
    path: '/about',
    title: 'About KIRENGA CARGO CARRIERS | Regional Logistics',
    description:
      'Learn how KIRENGA CARGO CARRIERS delivers accountable road cargo transportation, transparent custody, and cross-border freight coordination.',
    keywords: 'About KIRENGA CARGO CARRIERS, East Africa logistics company, regional freight operator',
    breadcrumbLabel: 'About Us',
  },
  contact: {
    path: '/contact',
    title: 'Contact & Support | KIRENGA CARGO CARRIERS',
    description:
      'Reach the KIRENGA CARGO CARRIERS dispatch and customer support team for freight quotations, shipment enquiries, and commercial accounts.',
    keywords: 'contact KIRENGA CARGO CARRIERS, cargo quotation Kenya, East Africa freight support',
    breadcrumbLabel: 'Contact & Support',
  },
  'kenya-cargo-services': {
    path: '/kenya-cargo-services',
    title: 'Kenya Cargo Services | KIRENGA CARGO CARRIERS',
    description:
      'Commercial cargo transportation and freight delivery across Nairobi, Mombasa, Nakuru, Eldoret, and Kisumu with KIRENGA CARGO CARRIERS.',
    keywords:
      'cargo transportation in Kenya, cargo delivery services in Kenya, Mombasa to Nairobi cargo transport, Kenya truck freight',
    breadcrumbLabel: 'Kenya Cargo Services',
    serviceName: 'Kenya Domestic & Port Cargo Transportation',
  },
  'uganda-cargo-services': {
    path: '/uganda-cargo-services',
    title: 'Uganda Cargo Services | KIRENGA CARGO CARRIERS',
    description:
      'Reliable Kenya to Uganda cargo transport connecting Mombasa and Nairobi with Kampala, Jinja, Malaba, Busia, and Mbarara.',
    keywords:
      'Kenya to Uganda cargo transport, Uganda freight forwarding, Mombasa to Kampala cargo, cross-border transport Uganda',
    breadcrumbLabel: 'Uganda Cargo Services',
    serviceName: 'Kenya to Uganda Cross-Border Cargo Transport',
  },
  'tanzania-cargo-services': {
    path: '/tanzania-cargo-services',
    title: 'Tanzania Cargo Services | KIRENGA CARGO CARRIERS',
    description:
      'Dependable Kenya to Tanzania cargo transport serving Dar es Salaam, Arusha, Namanga, Mwanza, and Dodoma corridors.',
    keywords:
      'Kenya to Tanzania cargo transport, Nairobi to Dar es Salaam freight, Tanzania cargo delivery, regional logistics Tanzania',
    breadcrumbLabel: 'Tanzania Cargo Services',
    serviceName: 'Kenya to Tanzania Cross-Border Cargo Transport',
  },
  'rwanda-cargo-services': {
    path: '/rwanda-cargo-services',
    title: 'Rwanda Cargo Services | KIRENGA CARGO CARRIERS',
    description:
      'Cross-border Kenya to Rwanda cargo transport connecting regional hubs to Kigali, Gatuna, Rusumo, and Huye.',
    keywords:
      'Kenya to Rwanda cargo transport, Nairobi to Kigali freight, Rwanda logistics company, bonded transit Rwanda',
    breadcrumbLabel: 'Rwanda Cargo Services',
    serviceName: 'Kenya to Rwanda Cross-Border Cargo Transport',
  },
  'drc-cargo-services': {
    path: '/drc-cargo-services',
    title: 'Approved DRC Cargo Services | KIRENGA CARGO CARRIERS',
    description:
      'Approved cross-border commercial cargo and heavy project freight serving Goma, Bukavu, Lubumbashi, Bunia, and Kisangani corridors.',
    keywords:
      'DRC cargo transport, East Africa to Goma freight, international cargo transportation DRC, project cargo East Africa',
    breadcrumbLabel: 'Approved DRC Cargo Services',
    serviceName: 'Approved DRC Cross-Border Cargo Services',
  },
  terms: {
    path: '/terms',
    title: 'Terms of Service | KIRENGA CARGO CARRIERS',
    description: 'Terms and conditions governing cargo transportation, bookings, and shipments with KIRENGA CARGO CARRIERS.',
    keywords: 'KIRENGA CARGO CARRIERS terms of service',
    breadcrumbLabel: 'Terms of Service',
  },
  privacy: {
    path: '/privacy',
    title: 'Privacy Policy | KIRENGA CARGO CARRIERS',
    description: 'How KIRENGA CARGO CARRIERS protects customer personal data, shipment records, and account information.',
    keywords: 'KIRENGA CARGO CARRIERS privacy policy',
    breadcrumbLabel: 'Privacy Policy',
  },
  'shipping-policy': {
    path: '/shipping-policy',
    title: 'Shipping Policy | KIRENGA CARGO CARRIERS',
    description: 'Cargo eligibility, prohibited items, customs clearance expectations, and transit milestone policies.',
    keywords: 'KIRENGA CARGO CARRIERS shipping policy',
    breadcrumbLabel: 'Shipping Policy',
  },
};

export interface CountrySeoContent {
  pageId: SeoPublicPageId;
  country: OperatingCountry;
  heading: string;
  tagline: string;
  overview: string;
  highlights: string[];
  cargoTypes: string[];
}

export const COUNTRY_SEO_PAGES: CountrySeoContent[] = [
  {
    pageId: 'kenya-cargo-services',
    country: 'Kenya',
    heading: 'Kenya Cargo Transportation & Delivery Services',
    tagline: 'Domestic highway haulage, port staging, and Northern Corridor consolidation across Kenya.',
    overview:
      'KIRENGA CARGO CARRIERS supports commercial shippers, importers, manufacturers, and distributors moving freight across Kenya’s primary trade routes. From Mombasa port staging to Nairobi dispatch and western highway corridors, consignments are tracked with verifiable handover references.',
    highlights: [
      'Containerized port transfers and domestic haulage between Mombasa, Nairobi, Nakuru, Eldoret, and Kisumu.',
      'Dedicated commercial booking references and public status tracking without exposing customer contact records.',
      'KES-denominated invoicing and verified payment confirmation before release.',
    ],
    cargoTypes: ['General Commercial Freight', 'Containerized Cargo (20ft / 40ft)', 'FMCG & Retail Stock', 'Construction Materials'],
  },
  {
    pageId: 'uganda-cargo-services',
    country: 'Uganda',
    heading: 'Kenya to Uganda Cross-Border Cargo Transport',
    tagline: 'Dependable Northern Corridor freight connecting Kenyan ports and hubs to Kampala and western Uganda.',
    overview:
      'Cross-border consignments moving between Kenya and Uganda rely on accurate waybill documentation, customs clearance readiness, and consistent checkpoint reporting. KIRENGA CARGO CARRIERS coordinates freight movement through approved border crossings serving Kampala, Jinja, Malaba, Busia, and Mbarara.',
    highlights: [
      'Scheduled road freight coordination via Malaba and Busia border corridors.',
      'Full shipment milestone logging from origin collection through border clearance and delivery.',
      'Support for commercial palletized cargo, industrial equipment, and project supplies.',
    ],
    cargoTypes: ['Industrial Machinery & Parts', 'FMCG & Retail Stock', 'Containerized Cargo (20ft / 40ft)', 'Agricultural Produce'],
  },
  {
    pageId: 'tanzania-cargo-services',
    country: 'Tanzania',
    heading: 'Kenya to Tanzania Cross-Border Cargo Transport',
    tagline: 'Regional freight movement linking Nairobi and Kenyan depots with Dar es Salaam, Arusha, and northern Tanzania.',
    overview:
      'KIRENGA CARGO CARRIERS facilitates reliable commercial cargo delivery between Kenya and Tanzania along approved highway corridors. Operations coordinate documentation, vehicle assignment, and status updates for shipments serving Dar es Salaam, Arusha, Namanga, Mwanza, and Dodoma.',
    highlights: [
      'Cross-border dispatch coordination through Namanga and regional transit posts.',
      'Verified driver assignment with licence and vehicle capacity checks prior to departure.',
      'Transparent public tracking milestones for consignors and consignees.',
    ],
    cargoTypes: ['General Commercial Freight', 'Electronics & Appliances', 'Construction Materials', 'Medical & Pharmaceutical'],
  },
  {
    pageId: 'rwanda-cargo-services',
    country: 'Rwanda',
    heading: 'Kenya to Rwanda Cross-Border Cargo Transport',
    tagline: 'Bonded inland transit and commercial cargo delivery serving Kigali and regional Rwandan corridors.',
    overview:
      'Moving cargo across East Africa into Rwanda requires disciplined planning, verifiable chain-of-custody records, and responsive dispatch communication. KIRENGA CARGO CARRIERS supports approved freight movements serving Kigali, Gatuna, Rusumo, and Huye.',
    highlights: [
      'Long-haul corridor planning linking Kenyan and Ugandan staging hubs to Kigali.',
      'Digital waybill references and proof-of-delivery attachment support upon arrival.',
      'Clear distinction between verified operational checkpoints and connected GPS feeds.',
    ],
    cargoTypes: ['General Commercial Freight', 'Industrial Machinery & Parts', 'Medical & Pharmaceutical', 'FMCG & Retail Stock'],
  },
  {
    pageId: 'drc-cargo-services',
    country: 'Democratic Republic of Congo',
    heading: 'Approved DRC Cross-Border Cargo Services',
    tagline: 'Long-haul heavy freight and commercial cargo coordination for approved corridors into eastern and southern DRC.',
    overview:
      'KIRENGA CARGO CARRIERS coordinates approved cross-border shipments serving Goma, Bukavu, Lubumbashi, Bunia, and Kisangani routes subject to active customs documentation and corridor approvals. Every consignment is reviewed by operations before tariff confirmation and vehicle dispatch.',
    highlights: [
      'Pre-dispatch operational and documentation review for cross-border compliance.',
      'Heavy-duty vehicle capacity matching before driver and truck assignment.',
      'Centralized tracking updates and incident escalation across long-haul legs.',
    ],
    cargoTypes: ['Industrial Machinery & Parts', 'Construction Materials', 'Containerized Cargo (20ft / 40ft)', 'General Commercial Freight'],
  },
];

const PATH_TO_PAGE = new Map<string, SeoPublicPageId>(
  (Object.entries(PUBLIC_SEO_META) as [SeoPublicPageId, PageSeoMeta][]).map(([id, meta]) => [
    meta.path,
    id,
  ])
);

export function resolvePublicPageFromPath(pathname: string): SeoPublicPageId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_PAGE.get(clean) || null;
}

function upsertMeta(selector: string, attrName: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(id: string, payload: Record<string, unknown> | null): void {
  const existing = document.head.querySelector(`script#${id}`);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  let el = existing as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(payload);
}

export function applyPublicPageSeo(pageId: SeoPublicPageId, settings: WebsiteSettings): void {
  const meta = PUBLIC_SEO_META[pageId];
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${meta.path}`;

  document.title = meta.title;
  upsertMeta('meta[name="description"]', 'name', 'description', meta.description);
  upsertMeta('meta[name="keywords"]', 'name', 'keywords', meta.keywords);
  upsertMeta('meta[name="robots"]', 'name', 'robots', 'index, follow');

  upsertMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
  upsertMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
  upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
  upsertMeta('meta[property="og:type"]', 'property', 'og:type', 'website');
  upsertMeta('meta[property="og:site_name"]', 'property', 'og:site_name', settings.companyName || 'KIRENGA CARGO CARRIERS');

  upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);
  upsertCanonical(canonicalUrl);

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      name: settings.companyName || 'KIRENGA CARGO CARRIERS',
      url: origin,
      email: settings.contactEmail,
      ...(settings.logoUrl ? { logo: settings.logoUrl } : {}),
    },
    {
      '@type': 'WebSite',
      name: settings.companyName || 'KIRENGA CARGO CARRIERS',
      url: origin,
      inLanguage: 'en',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        ...(pageId !== 'home'
          ? [{ '@type': 'ListItem', position: 2, name: meta.breadcrumbLabel, item: canonicalUrl }]
          : []),
      ],
    },
  ];

  if (meta.serviceName) {
    graph.push({
      '@type': 'Service',
      name: meta.serviceName,
      serviceType: 'Commercial Cargo Transportation & Logistics',
      provider: {
        '@type': 'Organization',
        name: settings.companyName || 'KIRENGA CARGO CARRIERS',
      },
      url: canonicalUrl,
      description: meta.description,
    });
  }

  upsertJsonLd('kirenga-jsonld-dynamic', {
    '@context': 'https://schema.org',
    '@graph': graph,
  });
}

export function applyPrivatePageSeo(label: string): void {
  document.title = `${label} | KIRENGA CARGO CARRIERS`;
  upsertMeta('meta[name="robots"]', 'name', 'robots', 'noindex, nofollow, noarchive');
  upsertJsonLd('kirenga-jsonld-dynamic', null);
}
