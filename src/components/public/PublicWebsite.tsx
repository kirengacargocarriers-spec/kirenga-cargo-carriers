import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Globe2,
  MapPin,
  Menu,
  Package,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  ASSETS,
  formatKes,
  OPERATING_COUNTRIES,
} from '../../lib/constants';
import { createSupportTicket } from '../../lib/dataService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import type {
  CargoRoute,
  DestinationPoint,
  Office,
  PromotionCampaign,
  SiteAnnouncement,
  Testimonial,
  UserAccount,
  Vehicle,
  WebsiteSettings,
} from '../../types';
import { BookingForm } from '../shared/BookingForm';
import { BrandMark } from '../shared/BrandMark';
import { EasternAfricaMap } from '../shared/EasternAfricaMap';
import { MediaFallback } from '../shared/MediaFallback';
import { StatusText } from '../shared/StatusText';
import { TrackingLookup } from '../shared/TrackingLookup';
import { COUNTRY_SEO_PAGES, type SeoPublicPageId } from '../../lib/seo';
import {
  AnnouncementBar,
  HomepageHeroBanner,
  HomepagePosterSection,
  PromotionalPopup,
  ServicePagePromotions,
} from './PromotionDisplays';
import { ReviewsAndNewsletter } from './ReviewsAndNewsletter';

export type PublicPage = SeoPublicPageId;

interface PublicWebsiteProps {
  page: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onOpenLogin: () => void;
  onOpenRegister: (prefillEmail?: string) => void;
  onOpenWorkspace: () => void;
  account: UserAccount | null;
  settings: WebsiteSettings;
  routes: CargoRoute[];
  offices: Office[];
  destinations?: DestinationPoint[];
  vehicles: Vehicle[];
  testimonials: Testimonial[];
  campaigns?: PromotionCampaign[];
  announcements?: SiteAnnouncement[];
}

const FAQS = [
  {
    q: 'How do I receive a tracking number for my cargo?',
    a: 'Every cargo booking submitted online immediately generates a unique booking reference and tracking number with a scannable QR code. You can track status updates on the public Track page without signing in.',
  },
  {
    q: 'Which countries do you operate road freight corridors across?',
    a: 'Kirenga Cargo Carriers operates regional and cross-border freight corridors serving Kenya, Uganda, Tanzania, Rwanda, and the Democratic Republic of Congo.',
  },
  {
    q: 'Are shipment tracking updates live GPS positions?',
    a: 'Updates entered by operations staff or drivers are explicitly labeled as verified operational updates. Live GPS positions are only displayed when a compatible tracking device feed is connected to the assigned vehicle.',
  },
  {
    q: 'How are shipping charges and payments handled?',
    a: 'Charges are quoted and invoiced in Kenyan Shillings (KES) after operations reviews your cargo weight, dimensions, and corridor. No payment is marked as settled until verified by our Finance department.',
  },
];

const FLEET_CLASSES = [
  {
    name: 'Heavy-Duty Prime Movers',
    detail: '20ft and 40ft container haulage across long-haul Northern and Central corridors.',
    capacity: 'Up to 35 metric tons',
    image: ASSETS.primeMover,
  },
  {
    name: 'Regional Box Trucks',
    detail: 'Weather-sealed palletized commercial freight, retail distribution, and bonded transit.',
    capacity: '5 – 15 metric tons',
    image: ASSETS.boxVan,
  },
  {
    name: 'Terminal & Staging Fleet',
    detail: 'Dock-to-door collection, customs yard transfers, and scheduled depot line-haul.',
    capacity: '10 – 28 metric tons',
    image: ASSETS.roadFreight,
  },
];

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  page,
  onNavigate,
  onOpenLogin,
  onOpenRegister,
  onOpenWorkspace,
  account,
  settings,
  routes,
  offices,
  destinations = [],
  vehicles,
  testimonials,
  campaigns = [],
  announcements = [],
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroTrackInput, setHeroTrackInput] = useState('');
  const [trackedFromHero, setTrackedFromHero] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactResult, setContactResult] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  const navLinks: { id: PublicPage; label: string }[] = [
    { id: 'services', label: 'Services' },
    { id: 'destinations', label: 'Destinations' },
    { id: 'fleet', label: 'Fleet' },
    { id: 'track', label: 'Track' },
    { id: 'book', label: 'Book Cargo' },
  ];

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactError(null);
    setContactResult(null);
    setContactBusy(true);
    try {
      const refNum = await createSupportTicket({
        customerName: contactName,
        customerEmail: contactEmail,
        subject: contactSubject,
        message: contactMsg,
      });
      setContactResult(`Enquiry received under reference ${refNum}. Our support team will respond via email.`);
      setContactName('');
      setContactEmail('');
      setContactSubject('');
      setContactMsg('');
    } catch (err) {
      setContactError(getFriendlyErrorMessage(err));
    } finally {
      setContactBusy(false);
    }
  }

  const go = (target: PublicPage) => {
    setMobileMenuOpen(false);
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeCountrySeo = COUNTRY_SEO_PAGES.find((c) => c.pageId === page) || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F2] text-[#080808]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Corporate Navigation Header */}
      <header className="sticky top-0 z-40 bg-[#080808]/95 backdrop-blur-sm border-b border-[#D4AF37]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => go('home')}
            aria-label={`${settings.companyName} home`}
            className="whitespace-nowrap shrink-0"
          >
            <BrandMark
              logoUrl={settings.logoUrl}
              companyName={settings.companyName}
              size="sm"
              darkSurface
            />
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-[13px] font-semibold text-slate-200">
            {navLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={page === item.id ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  item.id === 'book'
                    ? 'px-4 py-2 bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808] rounded-full border-transparent shadow-sm'
                    : page === item.id
                    ? 'text-[#F4D58A] border-[#D4AF37]'
                    : 'border-transparent hover:text-[#F4D58A] hover:border-[#D4AF37]/50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!account && (
              <button
                type="button"
                onClick={() => onOpenRegister()}
                className="hidden sm:inline-flex px-4 py-2 text-xs font-semibold bg-[#380808] hover:bg-[#650F12] border border-[#D4AF37]/40 text-[#F4D58A] rounded-full transition-colors whitespace-nowrap shrink-0"
              >
                Create Account
              </button>
            )}
            <button
              type="button"
              onClick={account ? onOpenWorkspace : onOpenLogin}
              className="px-4 py-2 text-xs font-semibold border border-[#D4AF37]/60 text-[#F4D58A] hover:bg-[#380808] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              {account ? 'Open workspace' : 'Sign In'}
            </button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-primary-nav"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-full text-[#F4D58A] hover:text-white hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-primary-nav"
            aria-label="Mobile navigation"
            className="md:hidden bg-[#080808] border-t border-[#D4AF37]/25 px-4 py-4 space-y-1.5 rounded-b-[22px]"
          >
            {[
              ...navLinks,
              { id: 'about' as PublicPage, label: 'About Us' },
              { id: 'contact' as PublicPage, label: 'Contact Us' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={page === item.id ? 'page' : undefined}
                className="block w-full text-left px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#380808] hover:text-[#F4D58A] rounded-[16px]"
              >
                {item.label}
              </button>
            ))}
            {!account && (
              <div className="pt-2 mt-2 border-t border-[#D4AF37]/20 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenRegister();
                  }}
                  className="flex-1 py-2.5 rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] text-[#080808] text-sm font-bold"
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenLogin();
                  }}
                  className="flex-1 py-2.5 rounded-[16px] border border-[#D4AF37]/50 text-[#F4D58A] text-sm font-semibold"
                >
                  Sign In
                </button>
              </div>
            )}
          </nav>
        )}
      </header>

      <AnnouncementBar
        campaigns={campaigns}
        announcements={announcements}
        onNavigate={go}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {['book', 'track', 'services', 'fleet', 'destinations'].includes(page) && (
          <ServicePagePromotions campaigns={campaigns} onNavigate={go} />
        )}
        {page === 'home' && (
          <>
            {/* Hero Section */}
            <section className="relative bg-[#080808] text-white overflow-hidden">
              <div className="absolute inset-0">
                <MediaFallback
                  src={settings.heroBannerUrl || ASSETS.hero}
                  alt="Kirenga Cargo Carriers commercial freight trucks on East African highway"
                  className="w-full h-full object-cover object-center opacity-45"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#080808]/95 via-[#380808]/65 to-[#080808]/45" />
              </div>

              <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
                <div className="max-w-3xl">
                  <div className="mb-6">
                    <BrandMark
                      logoUrl={settings.logoUrl}
                      companyName={settings.companyName}
                      subtitle="Kenya · Uganda · Tanzania · Rwanda · Democratic Republic of Congo"
                      size="lg"
                      darkSurface
                    />
                  </div>
                  <h1 className="font-brand text-3xl sm:text-5xl lg:text-[52px] font-bold tracking-[0.04em] leading-[1.12] text-[#F4D58A] text-balance mb-5">
                    {settings.heroHeadline || 'CONNECTING EAST AFRICA THROUGH RELIABLE CARGO TRANSPORTATION.'}
                  </h1>
                  <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl mb-8">
                    {settings.heroSubtext}
                  </p>
                  <div className="flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => go('book')}
                      className="px-7 py-3.5 bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] hover:brightness-105 text-[#080808] text-sm font-bold rounded-[18px] shadow-[0_12px_28px_-10px_rgba(212,175,55,0.55)] transition-all inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <span>Book Cargo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => go('track')}
                      className="px-7 py-3.5 border border-[#D4AF37]/60 hover:bg-[#380808] text-[#F4D58A] text-sm font-semibold rounded-[18px] transition-all whitespace-nowrap"
                    >
                      Track Shipment
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Full-Width Rounded Tracking Bar Strip */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-20">
              <div className="bg-gradient-to-r from-[#380808] via-[#4C0B0E] to-[#380808] border border-[#D4AF37]/40 rounded-[26px] shadow-[0_20px_48px_-16px_rgba(8,8,8,0.4)] px-6 sm:px-8 py-6">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!heroTrackInput.trim()) return;
                    setTrackedFromHero(heroTrackInput.trim().toUpperCase());
                    go('track');
                  }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                >
                  <div className="lg:col-span-4 text-white">
                    <h2 className="font-brand text-sm font-bold text-[#F4D58A] tracking-wider">TRACK AN ACTIVE CONSIGNMENT</h2>
                    <p className="text-xs text-slate-200/85 mt-0.5">
                      Enter your tracking reference without signing in.
                    </p>
                  </div>
                  <div className="lg:col-span-6">
                    <input
                      type="text"
                      aria-label="Shipment tracking reference"
                      value={heroTrackInput}
                      onChange={(e) => setHeroTrackInput(e.target.value.toUpperCase())}
                      placeholder="e.g. KCC-26-XXXXXX"
                      className="w-full px-5 py-3 bg-white text-[#080808] rounded-full text-sm font-mono placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D4AF37] shadow-sm"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <button
                      type="submit"
                      className="w-full px-5 py-3 bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808] text-sm font-bold rounded-full shadow-sm transition-all whitespace-nowrap"
                    >
                      Track cargo
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* Dynamic Promotional Hero Banner & Poster Showcase */}
            <HomepageHeroBanner campaigns={campaigns} onNavigate={go} />
            <HomepagePosterSection campaigns={campaigns} onNavigate={go} />

            {/* Core Services (Asymmetric Bento Grid) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold text-[#0369A1] mb-2">Core capabilities</p>
                  <h2 className="text-3xl font-bold text-[#07111F] tracking-tight text-balance">
                    Structured freight operations from port collection to final confirmation
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => go('services')}
                  className="text-sm font-semibold text-[#0369A1] hover:underline whitespace-nowrap shrink-0"
                >
                  All services
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <article className="lg:col-span-7 bg-white border border-slate-200/80 rounded-[24px] shadow-[0_12px_32px_-14px_rgba(8,8,8,0.12)] hover:border-[#D4AF37]/60 overflow-hidden flex flex-col transition-all">
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-900">
                    <MediaFallback
                      src={ASSETS.crossBorder}
                      alt="Cross-border freight trucks clearing East Africa customs terminal"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-7 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xl font-bold text-[#080808] mb-2">
                        01. Cross-Border Road Freight
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Scheduled containerized and loose-cargo dispatch between Mombasa, Nairobi, Kampala, Dar es Salaam, Kigali, and Goma with border-post coordination at Malaba, Busia, Namanga, and Gatuna.
                      </p>
                    </div>
                  </div>
                </article>

                <article className="lg:col-span-5 bg-white border border-slate-200/80 rounded-[24px] shadow-[0_12px_32px_-14px_rgba(8,8,8,0.12)] hover:border-[#D4AF37]/60 overflow-hidden flex flex-col transition-all">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                    <MediaFallback
                      src={ASSETS.warehousing}
                      alt="High-bay palletized cargo warehouse interior"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-7 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="text-xl font-bold text-[#080808] mb-2">
                        02. Warehousing &amp; Handling
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Controlled receiving bays, pallet consolidation, cargo staging, and verified warehouse release documentation.
                      </p>
                    </div>
                  </div>
                </article>

                <article className="lg:col-span-5 bg-white border border-slate-200/80 rounded-[24px] shadow-[0_12px_32px_-14px_rgba(8,8,8,0.12)] hover:border-[#D4AF37]/60 overflow-hidden flex flex-col transition-all">
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                    <MediaFallback
                      src={ASSETS.boxVan}
                      alt="Commercial delivery box truck at urban freight depot"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-7">
                    <h3 className="text-xl font-bold text-[#080808] mb-2">
                      03. Collection &amp; Final Delivery
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Direct sender pickups, assigned driver manifests, and recorded proof of delivery confirmed by recipients.
                    </p>
                  </div>
                </article>

                <article className="lg:col-span-7 bg-gradient-to-br from-[#080808] via-[#260709] to-[#0B1424] text-white border border-[#D4AF37]/30 rounded-[24px] shadow-[0_18px_42px_-18px_rgba(8,8,8,0.45)] p-8 flex flex-col justify-between">
                  <div>
                    <h3 className="font-brand text-xl font-bold text-[#F4D58A] mb-3">04. Verified Digital Operations</h3>
                    <p className="text-sm text-slate-200 leading-relaxed max-w-xl mb-6">
                      Every booking is assigned a tracking reference, QR code, and KES billing record inside one unified database shared across operations, dispatch, warehouse, finance, and customer portals.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#D4AF37]/25">
                    <div>
                      <p className="text-2xl font-mono font-semibold text-[#D4AF37] tabular-nums">
                        {OPERATING_COUNTRIES.length}
                      </p>
                      <p className="text-xs text-slate-300 mt-1">Operating countries</p>
                    </div>
                    <div>
                      <p className="text-2xl font-mono font-semibold text-white tabular-nums">
                        {routes.filter((r) => r.active).length}
                      </p>
                      <p className="text-xs text-slate-300 mt-1">Active configured routes</p>
                    </div>
                    <div>
                      <p className="text-2xl font-mono font-semibold text-white tabular-nums">
                        {vehicles.length}
                      </p>
                      <p className="text-xs text-slate-300 mt-1">Registered fleet vehicles</p>
                    </div>
                  </div>
                </article>
              </div>
            </section>

            {/* Eastern Africa Interactive Network Map */}
            <section className="bg-white border-y border-slate-200 py-20">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="max-w-3xl">
                    <p className="text-xs font-semibold text-[#650F12] uppercase tracking-[0.12em] mb-2">
                      Regional coverage
                    </p>
                    <h2 className="font-brand text-2xl sm:text-3xl font-bold text-[#080808] tracking-wide">
                      KIRENGA CARGO CARRIERS — EASTERN AFRICA NETWORK
                    </h2>
                    <p className="text-sm text-slate-600 mt-2">
                      Interactive regional view spanning Kenya, Uganda, Tanzania, Rwanda, and the Democratic Republic of Congo. Click markers to inspect supported corridors and registered company facilities.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => go('destinations')}
                    className="text-sm font-semibold text-[#650F12] hover:underline whitespace-nowrap shrink-0"
                  >
                    View all configured routes
                  </button>
                </div>

                <EasternAfricaMap
                  mode="network"
                  heightClass="h-[460px]"
                  routes={routes}
                  offices={offices}
                  destinations={destinations}
                  isAdminView={account?.role === 'super_admin' || account?.role === 'admin'}
                  onViewAllRoutes={() => go('destinations')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-2">
                  {OPERATING_COUNTRIES.map((c) => {
                    const targetPage = COUNTRY_SEO_PAGES.find((p) => p.country === c.name)?.pageId || 'destinations';
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => go(targetPage)}
                        className="text-left p-5 border border-slate-200/80 hover:border-[#D4AF37] rounded-[20px] shadow-sm bg-[#F6F5F2] transition-all group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#080808] text-sm group-hover:text-[#650F12] transition-colors">{c.name}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#650F12]/10 text-[10px] font-mono font-bold text-[#650F12]">{c.code}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">{c.hubs.slice(0, 3).join(' · ')}</p>
                        <div className="flex items-center justify-between mt-3">
                          <span className="text-[10px] font-mono text-slate-500">{c.currency}</span>
                          <span className="text-[11px] font-semibold text-[#650F12] inline-flex items-center gap-1">
                            Explore <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Inline Quick Booking CTA Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
              <div className="mb-8 max-w-2xl">
                <p className="text-xs font-semibold text-[#650F12] uppercase tracking-[0.1em] mb-2">Cargo booking</p>
                <h2 className="font-brand text-2xl sm:text-3xl font-bold text-[#080808] tracking-wide">
                  Request a shipment booking online
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  Submit consignment details directly to operations and receive your booking reference and QR tracking number immediately.
                </p>
              </div>
              <BookingForm
                customerUid={account?.uid}
                routes={routes}
                onCreateAccount={(prefillEmail) => onOpenRegister(prefillEmail)}
                compact
              />
            </section>

            {/* Approved Testimonials (strictly database-verified only) */}
            {testimonials.length > 0 && (
              <section className="bg-white border-t border-slate-200 py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                  <h2 className="font-brand text-2xl font-bold text-[#080808] tracking-wide mb-8">
                    Verified client feedback
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {testimonials.map((t) => (
                      <blockquote
                        key={t.id}
                        className="p-6 border border-slate-200/80 rounded-[22px] shadow-sm bg-[#F6F5F2] flex flex-col justify-between"
                      >
                        <p className="text-sm text-slate-700 leading-relaxed mb-4">“{t.quote}”</p>
                        <footer className="text-xs text-slate-500">
                          <span className="font-semibold text-[#080808]">{t.authorName}</span>
                          {t.role ? ` · ${t.role}` : ''}
                          {t.organization ? ` · ${t.organization}` : ''}
                        </footer>
                      </blockquote>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* FAQs */}
            <section className="bg-white border-t border-slate-200 py-16">
              <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                <h2 className="font-brand text-2xl font-bold text-[#080808] tracking-wide mb-6">
                  Frequently asked questions
                </h2>
                <div className="space-y-3">
                  {FAQS.map((item, idx) => (
                    <div key={idx} className="bg-[#F6F5F2] border border-slate-200/80 rounded-[20px] px-5">
                      <button
                        type="button"
                        aria-expanded={openFaq === idx}
                        onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                        className="w-full py-4 flex items-center justify-between gap-4 text-left"
                      >
                        <span className="text-sm font-semibold text-[#080808]">{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#650F12] shrink-0 transition-transform ${
                            openFaq === idx ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {openFaq === idx && (
                        <p className="pb-4 text-sm text-slate-600 leading-relaxed">{item.a}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {page === 'services' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">Our Services</h1>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                End-to-end commercial road freight, bonded warehouse handling, customs clearance coordination, and accountable delivery management across East and Central Africa.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {[
                {
                  title: '01. Long-Haul Road Cargo Transport',
                  desc: 'Full truckload (FTL) and consolidated less-than-truckload (LTL) freight using prime movers, flatbeds, and enclosed box trucks across primary highway corridors.',
                  img: ASSETS.roadFreight,
                  icon: Truck,
                },
                {
                  title: '02. Cross-Border Customs Coordination',
                  desc: 'Structured manifest preparation and border post handover coordination at Malaba, Busia, Namanga, Gatuna, Rusumo, and Goma.',
                  img: ASSETS.crossBorder,
                  icon: Globe2,
                },
                {
                  title: '03. Warehousing & Cargo Handling',
                  desc: 'Organized pallet storage, receiving verification, cargo sorting, and controlled release logs with recorded timestamps.',
                  img: ASSETS.warehousing,
                  icon: Package,
                },
                {
                  title: '04. Door-to-Door Collection & Delivery',
                  desc: 'Scheduled pickups from factories, ports, or depots with assigned drivers and verifiable delivery confirmation receipts.',
                  img: ASSETS.boxVan,
                  icon: ShieldCheck,
                },
              ].map((svc) => (
                <div key={svc.title} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="aspect-[16/9] bg-slate-900">
                    <MediaFallback src={svc.img} alt={svc.title} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-6">
                    <h2 className="text-lg font-bold text-[#07111F] mb-2">{svc.title}</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">{svc.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {page === 'destinations' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">
                Destinations &amp; Configured Corridors
              </h1>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Operating across Kenya, Uganda, Tanzania, Rwanda, and Democratic Republic of Congo. Route tariffs and availability below are loaded live from our database.
              </p>
            </div>

            <EasternAfricaMap
              mode="network"
              heightClass="h-[460px]"
              routes={routes}
              offices={offices}
              destinations={destinations}
              isAdminView={account?.role === 'super_admin' || account?.role === 'admin'}
              onViewAllRoutes={() => {
                const el = document.getElementById('configured-corridors-table');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            />

            <div id="configured-corridors-table" className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-[#07111F]">Active Freight Corridors</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {routes.filter((r) => r.active).length} routes
                </span>
              </div>
              {routes.filter((r) => r.active).length === 0 ? (
                <div className="p-8 text-sm text-slate-600">
                  Route tariffs have not yet been published by operations. You can still submit a cargo booking for any origin and destination across Kenya, Uganda, Tanzania, Rwanda, and DRC.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-5 py-3">Code</th>
                        <th className="px-5 py-3">Origin</th>
                        <th className="px-5 py-3">Destination</th>
                        <th className="px-5 py-3">Border Post</th>
                        <th className="px-5 py-3 text-right">Distance</th>
                        <th className="px-5 py-3 text-right">Base Rate</th>
                        <th className="px-5 py-3 text-right">Rate / kg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {routes
                        .filter((r) => r.active)
                        .map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono font-semibold text-[#07111F]">{r.code}</td>
                            <td className="px-5 py-3">{r.originCity}, {r.originCountry}</td>
                            <td className="px-5 py-3">{r.destinationCity}, {r.destinationCountry}</td>
                            <td className="px-5 py-3 text-slate-600">{r.borderPost || '—'}</td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600">
                              {r.distanceKm ? `${r.distanceKm} km` : '—'}
                            </td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">
                              {formatKes(r.baseRateKes)}
                            </td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">
                              {formatKes(r.ratePerKgKes)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {offices.filter((o) => o.active).length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {offices
                  .filter((o) => o.active)
                  .map((o) => (
                    <div key={o.id} className="bg-white border border-slate-200 rounded-[22px] p-5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                        <MapPin className="w-3.5 h-3.5 text-[#650F12]" />
                        <span>{o.officeType}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#080808]">{o.name}</h3>
                      <p className="text-xs text-slate-600 mt-1">
                        {o.city}, {o.country}
                      </p>
                      {o.showContactPublicly !== false && o.email && (
                        <p className="text-xs text-slate-500 mt-2 font-mono">{o.email}</p>
                      )}
                      {o.showContactPublicly !== false && o.phone && (
                        <p className="text-xs text-slate-500 mt-1 font-mono">{o.phone}</p>
                      )}
                    </div>
                  ))}
              </div>
            )}

            {destinations.filter((d) => d.active).length > 0 && (
              <div className="space-y-4">
                <h2 className="font-brand text-xl font-bold text-[#080808]">Approved Regional Destinations</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {destinations
                    .filter((d) => d.active)
                    .map((d) => (
                      <div key={d.id} className="bg-white border border-slate-200 rounded-[20px] p-4">
                        <p className="text-[11px] font-semibold text-[#650F12]">{d.category}</p>
                        <h3 className="text-sm font-bold text-[#080808] mt-0.5">{d.name}</h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {d.city}, {d.country}
                        </p>
                        {d.notes && <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{d.notes}</p>}
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h2 className="font-brand text-xl font-bold text-[#080808]">Dedicated Country Cargo Pages</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {COUNTRY_SEO_PAGES.map((c) => (
                  <button
                    key={c.pageId}
                    type="button"
                    onClick={() => go(c.pageId)}
                    className="text-left p-5 bg-white border border-slate-200/80 hover:border-[#D4AF37] rounded-[20px] shadow-sm transition-all"
                  >
                    <p className="text-sm font-bold text-[#080808]">{c.country}</p>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{c.tagline}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#650F12]">
                      View corridor <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeCountrySeo && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <button type="button" onClick={() => go('home')} className="hover:text-[#650F12] underline-offset-2 hover:underline">
                Home
              </button>
              <span aria-hidden="true">/</span>
              <button type="button" onClick={() => go('destinations')} className="hover:text-[#650F12] underline-offset-2 hover:underline">
                Destinations
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#080808]">{activeCountrySeo.country}</span>
            </nav>

            <div className="rounded-[26px] bg-gradient-to-br from-[#080808] via-[#2D080A] to-[#0B1424] border border-[#D4AF37]/35 text-white p-8 sm:p-10 space-y-5 shadow-[0_20px_50px_-20px_rgba(8,8,8,0.5)]">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
                Regional Cargo Corridor · {activeCountrySeo.country}
              </p>
              <h1 className="font-brand text-3xl sm:text-4xl font-bold text-[#F4D58A] tracking-wide max-w-4xl">
                {activeCountrySeo.heading}
              </h1>
              <p className="text-base text-slate-200 max-w-3xl leading-relaxed">
                {activeCountrySeo.tagline}
              </p>
              <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
                {activeCountrySeo.overview}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => go('book')}
                  className="px-6 py-3 bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] text-[#080808] text-sm font-bold rounded-[18px] inline-flex items-center gap-2 hover:brightness-105 transition-all"
                >
                  Book Cargo <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => go('track')}
                  className="px-6 py-3 border border-[#D4AF37]/60 text-[#F4D58A] hover:bg-[#380808] text-sm font-semibold rounded-[18px] transition-colors"
                >
                  Track Shipment
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-[24px] p-7 space-y-4">
                <h2 className="font-brand text-xl font-bold text-[#080808]">Operational Highlights</h2>
                <ul className="space-y-3">
                  {activeCountrySeo.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-[#650F12] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-[24px] p-7 space-y-4">
                <h2 className="font-brand text-xl font-bold text-[#080808]">Typical Cargo Handled</h2>
                <div className="flex flex-wrap gap-2">
                  {activeCountrySeo.cargoTypes.map((ct) => (
                    <span
                      key={ct}
                      className="px-3.5 py-2 rounded-full bg-[#F6F5F2] border border-slate-200 text-xs font-semibold text-[#080808]"
                    >
                      {ct}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed pt-2">
                  All cross-border consignments remain subject to customs clearance requirements, prohibited goods screening, and confirmed dispatch approval.
                </p>
              </div>
            </div>

            {(() => {
              const countryRoutes = routes.filter(
                (r) =>
                  r.active &&
                  (r.originCountry === activeCountrySeo.country ||
                    r.destinationCountry === activeCountrySeo.country)
              );
              const countryOffices = offices.filter(
                (o) => o.active && o.country === activeCountrySeo.country
              );
              return (
                <>
                  <div className="bg-white border border-slate-200/80 rounded-[24px] overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                      <h2 className="font-brand text-lg font-bold text-[#080808]">
                        Published Corridors Serving {activeCountrySeo.country}
                      </h2>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {countryRoutes.length} active
                      </span>
                    </div>
                    {countryRoutes.length === 0 ? (
                      <div className="p-7 text-sm text-slate-600 leading-relaxed">
                        No published route tariffs are currently listed for {activeCountrySeo.country} in the live database. You may still submit a booking enquiry online for operations review and quotation.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <tr>
                              <th className="px-5 py-3">Code</th>
                              <th className="px-5 py-3">Origin</th>
                              <th className="px-5 py-3">Destination</th>
                              <th className="px-5 py-3">Border Post</th>
                              <th className="px-5 py-3 text-right">Base Rate</th>
                              <th className="px-5 py-3 text-right">Rate / kg</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {countryRoutes.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50">
                                <td className="px-5 py-3 font-mono font-semibold text-[#080808]">{r.code}</td>
                                <td className="px-5 py-3">{r.originCity}, {r.originCountry}</td>
                                <td className="px-5 py-3">{r.destinationCity}, {r.destinationCountry}</td>
                                <td className="px-5 py-3 text-slate-600">{r.borderPost || '—'}</td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(r.baseRateKes)}</td>
                                <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(r.ratePerKgKes)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {countryOffices.length > 0 && (
                    <div className="space-y-4">
                      <h2 className="font-brand text-lg font-bold text-[#080808]">
                        Registered Facilities in {activeCountrySeo.country}
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {countryOffices.map((o) => (
                          <div key={o.id} className="bg-white border border-slate-200/80 rounded-[22px] p-5">
                            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                              <MapPin className="w-3.5 h-3.5 text-[#650F12]" />
                              <span>{o.officeType}</span>
                            </div>
                            <h3 className="text-sm font-bold text-[#080808]">{o.name}</h3>
                            <p className="text-xs text-slate-600 mt-1">{o.city}, {o.country}</p>
                            {o.address && <p className="text-xs text-slate-500 mt-1">{o.address}</p>}
                            {o.showContactPublicly !== false && o.email && (
                              <p className="text-xs text-slate-500 mt-2 font-mono">{o.email}</p>
                            )}
                            {o.showContactPublicly !== false && o.phone && (
                              <p className="text-xs text-slate-500 mt-1 font-mono">{o.phone}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            <div className="space-y-3 pt-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#650F12]">
                Explore Other Regional Corridors
              </h2>
              <div className="flex flex-wrap gap-2.5">
                {COUNTRY_SEO_PAGES.filter((c) => c.pageId !== activeCountrySeo.pageId).map((c) => (
                  <button
                    key={c.pageId}
                    type="button"
                    onClick={() => go(c.pageId)}
                    className="px-4 py-2 rounded-full bg-white border border-slate-200 hover:border-[#D4AF37] text-xs font-semibold text-[#080808] transition-colors"
                  >
                    {c.country} Cargo Services
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {page === 'fleet' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">Our Fleet</h1>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Commercial freight vehicle classes supporting regional line-haul, containerized cargo, and final-mile urban distribution.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {FLEET_CLASSES.map((fc) => (
                <div key={fc.name} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="aspect-[4/3] bg-slate-900">
                    <MediaFallback src={fc.image} alt={fc.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-5">
                    <h2 className="text-base font-bold text-[#07111F]">{fc.name}</h2>
                    <p className="text-xs font-mono text-[#0369A1] mt-1">{fc.capacity}</p>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{fc.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-[#07111F]">Registered Company Fleet</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">{vehicles.length} vehicles</span>
              </div>
              {vehicles.length === 0 ? (
                <div className="p-8 text-sm text-slate-600">
                  No individual vehicles have been published to the live fleet registry yet. Administrators can register trucks, vans, and trailers in the Fleet Management module.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-5 py-3">Registration</th>
                        <th className="px-5 py-3">Type</th>
                        <th className="px-5 py-3">Make / Model</th>
                        <th className="px-5 py-3 text-right">Capacity (t)</th>
                        <th className="px-5 py-3">Base Location</th>
                        <th className="px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {vehicles.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3 font-mono font-semibold text-[#07111F]">
                            {v.registrationNumber}
                          </td>
                          <td className="px-5 py-3">{v.vehicleType}</td>
                          <td className="px-5 py-3 text-slate-600">{v.makeModel || '—'}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums">{v.capacityTons}</td>
                          <td className="px-5 py-3 text-slate-600">{v.operatingLocation || '—'}</td>
                          <td className="px-5 py-3">
                            <StatusText value={v.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {page === 'track' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
            <div className="max-w-2xl">
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">Track Shipment</h1>
              <p className="text-sm text-slate-600 mt-2">
                Look up real-time status milestones using your Kirenga tracking number. Private sender and receiver details remain protected.
              </p>
            </div>
            <TrackingLookup key={trackedFromHero} initialQuery={trackedFromHero} />
          </section>
        )}

        {page === 'book' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">Book Cargo</h1>
              <p className="text-sm text-slate-600 mt-2">
                Complete the booking form below. Operations will confirm tariffs, issue a KES invoice, and assign dispatch resources.
              </p>
            </div>
            <BookingForm
              customerUid={account?.uid}
              defaultSenderName={account?.displayName || ''}
              defaultSenderEmail={account?.email || ''}
              defaultSenderPhone={account?.phone || ''}
              routes={routes}
              onCreateAccount={(prefillEmail) => onOpenRegister(prefillEmail)}
            />
          </section>
        )}

        {page === 'about' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
            <div>
              <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">
                About {settings.companyName}
              </h1>
              <p className="text-base text-slate-600 mt-3 leading-relaxed">
                Kirenga Cargo Carriers is a regional commercial freight and logistics operator focused on accountable road cargo transportation, bonded warehousing, customs clearance coordination, and transparent shipment tracking across Kenya, Uganda, Tanzania, Rwanda, and the Democratic Republic of Congo.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 pt-8">
              <div>
                <h2 className="text-sm font-bold text-[#07111F] mb-2">Verified Custody</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Every consignment carries a unique tracking number, QR code, and timestamped handover history recorded by authorized personnel.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#07111F] mb-2">Data Integrity</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Financial balances, payment confirmations, and operational statistics reflect verified database entries with immutable audit history.
                </p>
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#07111F] mb-2">Privacy Protection</h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Customer PII stays isolated behind role-based access rules so public shipment tracking reveals only corridor milestones.
                </p>
              </div>
            </div>
          </section>
        )}

        {page === 'contact' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-5">
                <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">Contact &amp; Support</h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Reach our dispatch and customer service desk for cargo quotations, shipment enquiries, or complaints.
                </p>
                <div className="space-y-3 pt-4 border-t border-slate-200 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="font-mono font-medium text-[#07111F]">{settings.contactEmail}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Headquarters</p>
                    <p className="text-slate-700">{settings.headquartersAddress}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Telephone</p>
                    <p className="text-slate-700">{settings.contactPhone}</p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleContactSubmit} className="lg:col-span-7 bg-white border border-slate-200 rounded-[24px] p-6 sm:p-8 space-y-4">
                <h2 className="text-lg font-bold text-[#07111F]">Send a support enquiry</h2>
                {contactError && <p role="alert" className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-[14px]">{contactError}</p>}
                {contactResult && <p role="status" className="p-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-[14px]">{contactResult}</p>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 mb-1.5">Your name *</label>
                    <input id="contact-name" required value={contactName} onChange={(e) => setContactName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1.5">Email address *</label>
                    <input id="contact-email" required type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
                  </div>
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">Subject *</label>
                  <input id="contact-subject" required value={contactSubject} onChange={(e) => setContactSubject(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
                </div>
                <div>
                  <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700 mb-1.5">Message *</label>
                  <textarea id="contact-message" required rows={4} value={contactMsg} onChange={(e) => setContactMsg(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
                </div>
                <button
                  type="submit"
                  disabled={contactBusy}
                  className="px-6 py-2.5 bg-[#080808] hover:bg-[#380808] disabled:opacity-60 text-[#F4D58A] text-sm font-semibold rounded-[16px] transition-colors"
                >
                  {contactBusy ? 'Submitting…' : 'Submit enquiry'}
                </button>
              </form>
            </div>
          </section>
        )}

        {(page === 'terms' || page === 'privacy' || page === 'shipping-policy') && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4">
            <h1 className="text-3xl font-bold text-[#07111F] tracking-tight">
              {page === 'terms'
                ? 'Terms of Service'
                : page === 'privacy'
                ? 'Privacy Policy'
                : 'Shipping Policy'}
            </h1>
            <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              {page === 'terms'
                ? settings.termsText
                : page === 'privacy'
                ? settings.privacyText
                : settings.shippingPolicyText}
            </div>
          </section>
        )}
      </main>

      {page === 'home' && <ReviewsAndNewsletter />}

      {/* Rounded Premium Corporate Footer */}
      <footer className="bg-[#080808] text-slate-300 border-t-2 border-[#D4AF37]/40 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-2">
            <BrandMark
              logoUrl={settings.logoUrl}
              companyName={settings.companyName}
              size="md"
              darkSurface
            />
            <p className="text-xs text-[#A5A5A5] mt-4 max-w-sm leading-relaxed">
              Commercial road cargo transportation, warehousing, and cross-border freight tracking across Kenya, Uganda, Tanzania, Rwanda, and Democratic Republic of Congo.
            </p>
            <p className="text-xs font-mono text-[#D4AF37] mt-3">{settings.contactEmail}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#F4D58A] uppercase tracking-[0.08em] mb-3">Company</p>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><button type="button" onClick={() => go('about')} className="hover:text-[#F4D58A]">About Us</button></li>
              <li><button type="button" onClick={() => go('services')} className="hover:text-[#F4D58A]">Our Services</button></li>
              <li><button type="button" onClick={() => go('destinations')} className="hover:text-[#F4D58A]">Destinations</button></li>
              <li><button type="button" onClick={() => go('fleet')} className="hover:text-[#F4D58A]">Our Fleet</button></li>
              <li><button type="button" onClick={() => go('contact')} className="hover:text-[#F4D58A]">Contact &amp; Support</button></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#F4D58A] uppercase tracking-[0.08em] mb-3">Regional Corridors</p>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><button type="button" onClick={() => go('kenya-cargo-services')} className="hover:text-[#F4D58A]">Kenya Cargo Services</button></li>
              <li><button type="button" onClick={() => go('uganda-cargo-services')} className="hover:text-[#F4D58A]">Uganda Cargo Services</button></li>
              <li><button type="button" onClick={() => go('tanzania-cargo-services')} className="hover:text-[#F4D58A]">Tanzania Cargo Services</button></li>
              <li><button type="button" onClick={() => go('rwanda-cargo-services')} className="hover:text-[#F4D58A]">Rwanda Cargo Services</button></li>
              <li><button type="button" onClick={() => go('drc-cargo-services')} className="hover:text-[#F4D58A]">Approved DRC Cargo</button></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#F4D58A] uppercase tracking-[0.08em] mb-3">Policies &amp; Access</p>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><button type="button" onClick={() => go('terms')} className="hover:text-[#F4D58A]">Terms of Service</button></li>
              <li><button type="button" onClick={() => go('privacy')} className="hover:text-[#F4D58A]">Privacy Policy</button></li>
              <li><button type="button" onClick={() => go('shipping-policy')} className="hover:text-[#F4D58A]">Shipping Policy</button></li>
              <li><button type="button" onClick={() => go('track')} className="hover:text-[#F4D58A]">Track Shipment</button></li>
              <li><button type="button" onClick={onOpenLogin} className="hover:text-[#F4D58A]">Unified Sign In</button></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#D4AF37]/20 bg-[#0B0607]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#A5A5A5] flex flex-wrap items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} {settings.companyName}. All rights reserved.</span>
            <span>KES Primary Reporting Currency</span>
          </div>
        </div>
      </footer>

      <PromotionalPopup campaigns={campaigns} onNavigate={go} />
    </div>
  );
};
