import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import { ASSETS } from '../../lib/constants';
import { incrementCampaignMetric } from '../../lib/dataService';
import type {
  CampaignThemeAccent,
  PromotionCampaign,
  SiteAnnouncement,
} from '../../types';
import type { PublicPage } from './PublicWebsite';

const PUBLIC_PAGE_IDS: PublicPage[] = [
  'home',
  'about',
  'services',
  'destinations',
  'fleet',
  'track',
  'book',
  'contact',
  'terms',
  'privacy',
  'shipping-policy',
];

function resolveThemeClasses(accent?: CampaignThemeAccent): {
  shell: string;
  bar: string;
  badge: string;
  heading: string;
  cta: string;
  border: string;
} {
  switch (accent) {
    case 'festive_red_gold':
      return {
        shell:
          'bg-gradient-to-br from-[#0B1424] via-[#2B0C14] to-[#080808] text-white border-[#D4AF37]/45',
        bar: 'bg-gradient-to-r from-[#5A0E16] via-[#0B1424] to-[#5A0E16] text-white border-[#D4AF37]/35',
        badge: 'bg-[#8A1822]/70 text-[#F4D58A] border border-[#D4AF37]/40',
        heading: 'text-[#F4D58A]',
        cta: 'bg-gradient-to-r from-[#D4AF37] to-[#B99220] hover:from-[#F4D58A] hover:to-[#D4AF37] text-[#080808]',
        border: 'border-[#D4AF37]/40',
      };
    case 'maroon_gold':
      return {
        shell:
          'bg-gradient-to-br from-[#380808] via-[#1C0808] to-[#080808] text-white border-[#D4AF37]/45',
        bar: 'bg-gradient-to-r from-[#380808] via-[#650F12] to-[#380808] text-white border-[#D4AF37]/35',
        badge: 'bg-[#650F12]/70 text-[#F4D58A] border border-[#D4AF37]/40',
        heading: 'text-[#F4D58A]',
        cta: 'bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808]',
        border: 'border-[#D4AF37]/35',
      };
    case 'black_gold':
      return {
        shell:
          'bg-gradient-to-br from-[#121212] via-[#0A0A0A] to-[#080808] text-white border-[#D4AF37]/40',
        bar: 'bg-[#080808] text-white border-[#D4AF37]/35',
        badge: 'bg-[#D4AF37]/15 text-[#F4D58A] border border-[#D4AF37]/35',
        heading: 'text-[#F4D58A]',
        cta: 'bg-gradient-to-r from-[#D4AF37] to-[#B99220] hover:from-[#F4D58A] hover:to-[#D4AF37] text-[#080808]',
        border: 'border-[#D4AF37]/35',
      };
    case 'navy_gold':
    default:
      return {
        shell:
          'bg-gradient-to-br from-[#0B1424] via-[#101C32] to-[#080808] text-white border-[#D4AF37]/45',
        bar: 'bg-gradient-to-r from-[#0B1424] via-[#16233E] to-[#380808] text-white border-[#D4AF37]/40',
        badge: 'bg-[#D4AF37]/15 text-[#F4D58A] border border-[#D4AF37]/40',
        heading: 'text-[#F4D58A]',
        cta: 'bg-gradient-to-r from-[#D4AF37] to-[#B99220] hover:from-[#F4D58A] hover:to-[#D4AF37] text-[#080808]',
        border: 'border-[#D4AF37]/40',
      };
  }
}

export function triggerCampaignAction(
  target: string | undefined,
  onNavigate: (page: PublicPage) => void,
  campaignId?: string
): void {
  if (campaignId) {
    void incrementCampaignMetric(campaignId, 'buttonClicks');
  }
  if (!target) return;
  const trimmed = target.trim();
  if (PUBLIC_PAGE_IDS.includes(trimmed as PublicPage)) {
    onNavigate(trimmed as PublicPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    window.location.assign(trimmed);
  }
}

function trackOncePerSession(campaignId: string | undefined, metric: 'impressions' | 'posterViews'): void {
  if (!campaignId) return;
  try {
    const key = `kirenga_metric_${metric}_${campaignId}`;
    if (window.sessionStorage.getItem(key) === '1') return;
    window.sessionStorage.setItem(key, '1');
  } catch {
    // ignore storage errors
  }
  void incrementCampaignMetric(campaignId, metric);
}

/**
 * Renders an uploaded promotional poster strictly preserving its original aspect ratio.
 * Only applies overlay typography to the built-in blank starter festive artwork;
 * uploaded admin posters are displayed untouched without cropping or altering text.
 */
export const PosterMediaFrame: React.FC<{
  imageUrl: string;
  title: string;
  message?: string;
  isStarterBackdrop?: boolean;
  maxHeightClass?: string;
}> = ({ imageUrl, title, message, isStarterBackdrop, maxHeightClass = 'max-h-[680px]' }) => {
  const showStarterTextOverlay = Boolean(isStarterBackdrop && imageUrl === ASSETS.christmasPoster);

  return (
    <div className="relative w-full rounded-[22px] overflow-hidden bg-[#060C18] border border-[#D4AF37]/30 flex items-center justify-center">
      <img
        src={imageUrl}
        alt={title}
        className={`w-full h-auto object-contain ${maxHeightClass} block mx-auto`}
        loading="lazy"
      />
      {showStarterTextOverlay && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8 sm:px-12 pb-24 sm:pb-28 pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#650F12]/80 border border-[#D4AF37]/50 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#F4D58A] mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            Season&apos;s Greetings
          </span>
          <h3 className="font-brand text-xl sm:text-3xl font-bold text-[#F4D58A] drop-shadow-lg leading-tight max-w-md">
            {title}
          </h3>
          {message && (
            <p className="mt-3 text-xs sm:text-sm text-white/95 leading-relaxed max-w-sm drop-shadow">
              {message}
            </p>
          )}
          <div className="mt-4 text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]/90 font-semibold">
            Kirenga Cargo Carriers
          </div>
        </div>
      )}
    </div>
  );
};

// -----------------------------------------------------------------------------
// 1. Slim Top Announcement Bar
// -----------------------------------------------------------------------------
export const AnnouncementBar: React.FC<{
  campaigns: PromotionCampaign[];
  announcements: SiteAnnouncement[];
  onNavigate: (page: PublicPage) => void;
}> = ({ campaigns, announcements, onNavigate }) => {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  const barItem = useMemo(() => {
    const camp = campaigns.find((c) => c.placements.includes('announcement_bar'));
    if (camp) {
      return {
        key: `camp_${camp.id}`,
        campaignId: camp.id,
        label: camp.category,
        title: camp.title,
        ctaLabel: camp.ctaLabel,
        ctaTarget: camp.ctaTarget,
        theme: resolveThemeClasses(camp.themeAccent),
      };
    }
    const ann = announcements[0];
    if (ann) {
      return {
        key: `ann_${ann.id}`,
        campaignId: undefined,
        label: ann.type,
        title: `${ann.title} — ${ann.message}`,
        ctaLabel: ann.ctaLabel,
        ctaTarget: ann.ctaTarget,
        theme: resolveThemeClasses('navy_gold'),
      };
    }
    return null;
  }, [campaigns, announcements]);

  useEffect(() => {
    if (barItem?.campaignId) {
      trackOncePerSession(barItem.campaignId, 'impressions');
    }
  }, [barItem?.campaignId]);

  if (!barItem || dismissedKey === barItem.key) return null;

  return (
    <div className={`${barItem.theme.bar} border-b`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-[13px]">
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F4D58A] font-semibold text-[11px] whitespace-nowrap shrink-0">
            <Megaphone className="w-3 h-3" />
            {barItem.label}
          </span>
          <span className="truncate font-medium text-white/95">{barItem.title}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {barItem.ctaLabel && barItem.ctaTarget && (
            <button
              type="button"
              onClick={() => triggerCampaignAction(barItem.ctaTarget, onNavigate, barItem.campaignId)}
              className="px-3.5 py-1 rounded-full bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808] text-[11px] font-bold whitespace-nowrap transition-colors"
            >
              {barItem.ctaLabel}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setDismissedKey(barItem.key)}
            className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 2. Homepage Hero Banner Strip
// -----------------------------------------------------------------------------
export const HomepageHeroBanner: React.FC<{
  campaigns: PromotionCampaign[];
  onNavigate: (page: PublicPage) => void;
}> = ({ campaigns, onNavigate }) => {
  const banner = useMemo(
    () => campaigns.find((c) => c.placements.includes('hero_banner')) || null,
    [campaigns]
  );

  useEffect(() => {
    if (banner?.id) trackOncePerSession(banner.id, 'impressions');
  }, [banner?.id]);

  if (!banner) return null;
  const theme = resolveThemeClasses(banner.themeAccent);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
      <div className={`rounded-[24px] border p-5 sm:p-7 shadow-lg ${theme.shell}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider ${theme.badge}`}>
              <Sparkles className="w-3.5 h-3.5" />
              {banner.category}
            </span>
            <h2 className={`font-brand text-xl sm:text-2xl font-bold leading-snug ${theme.heading}`}>
              {banner.title}
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">{banner.message}</p>
          </div>
          {banner.ctaLabel && banner.ctaTarget && (
            <button
              type="button"
              onClick={() => triggerCampaignAction(banner.ctaTarget, onNavigate, banner.id)}
              className={`shrink-0 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-[16px] text-xs font-bold uppercase tracking-wider transition-all shadow-md ${theme.cta}`}
            >
              {banner.ctaLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

// -----------------------------------------------------------------------------
// 3. Homepage Promotional Poster Showcase (preserves original aspect ratio)
// -----------------------------------------------------------------------------
const PosterCard: React.FC<{
  campaign: PromotionCampaign;
  onNavigate: (page: PublicPage) => void;
}> = ({ campaign, onNavigate }) => {
  const [imgIdx, setImgIdx] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const theme = resolveThemeClasses(campaign.themeAccent);
  const images = campaign.imageUrls || [];
  const activeImage = images[imgIdx] || images[0];

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !campaign.id) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackOncePerSession(campaign.id, 'impressions');
          if (images.length > 0) trackOncePerSession(campaign.id, 'posterViews');
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [campaign.id, images.length]);

  return (
    <div
      ref={cardRef}
      className={`rounded-[26px] border p-5 sm:p-8 shadow-xl ${theme.shell}`}
    >
      <div className={`grid gap-8 items-center ${activeImage ? 'lg:grid-cols-12' : 'lg:grid-cols-1 max-w-3xl mx-auto text-center'}`}>
        {activeImage && (
          <div className="lg:col-span-5 space-y-3">
            <PosterMediaFrame
              imageUrl={activeImage}
              title={campaign.title}
              message={campaign.message}
              isStarterBackdrop={campaign.isStarterTemplate}
              maxHeightClass="max-h-[640px]"
            />
            {images.length > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label="Previous campaign image"
                  onClick={() => setImgIdx((prev) => (prev - 1 + images.length) % images.length)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#F4D58A]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-slate-300">
                  {imgIdx + 1} / {images.length}
                </span>
                <button
                  type="button"
                  aria-label="Next campaign image"
                  onClick={() => setImgIdx((prev) => (prev + 1) % images.length)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#F4D58A]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className={activeImage ? 'lg:col-span-7 space-y-5' : 'space-y-5'}>
          <div className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider ${theme.badge}`}>
            <Sparkles className="w-3.5 h-3.5" />
            {campaign.category}
          </div>

          <h2 className={`font-brand text-2xl sm:text-4xl font-bold leading-tight ${theme.heading}`}>
            {campaign.title}
          </h2>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed whitespace-pre-line max-w-2xl">
            {campaign.message}
          </p>

          {(campaign.startDate || campaign.expiryDate) && (
            <p className="text-xs text-slate-400 font-mono">
              {campaign.startDate ? `Effective: ${campaign.startDate}` : ''}
              {campaign.startDate && campaign.expiryDate ? '  •  ' : ''}
              {campaign.expiryDate ? `Valid until: ${campaign.expiryDate}` : ''}
            </p>
          )}

          {campaign.ctaLabel && campaign.ctaTarget && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => triggerCampaignAction(campaign.ctaTarget, onNavigate, campaign.id)}
                className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-[16px] text-xs font-bold uppercase tracking-wider transition-all shadow-lg ${theme.cta}`}
              >
                {campaign.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const HomepagePosterSection: React.FC<{
  campaigns: PromotionCampaign[];
  onNavigate: (page: PublicPage) => void;
}> = ({ campaigns, onNavigate }) => {
  const posters = useMemo(
    () => campaigns.filter((c) => c.placements.includes('poster')),
    [campaigns]
  );

  if (posters.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-6">
      {posters.map((campaign) => (
        <PosterCard key={campaign.id || campaign.title} campaign={campaign} onNavigate={onNavigate} />
      ))}
    </section>
  );
};

// -----------------------------------------------------------------------------
// 4. Promotional Popup Modal (with localStorage dismissal deduplication)
// -----------------------------------------------------------------------------
export const PromotionalPopup: React.FC<{
  campaigns: PromotionCampaign[];
  onNavigate: (page: PublicPage) => void;
}> = ({ campaigns, onNavigate }) => {
  const [activePopup, setActivePopup] = useState<PromotionCampaign | null>(null);

  useEffect(() => {
    const candidate = campaigns.find((c) => {
      if (!c.id || !c.placements.includes('popup')) return false;
      try {
        return window.localStorage.getItem(`kirenga_dismissed_promo_${c.id}`) !== '1';
      } catch {
        return true;
      }
    });
    if (!candidate) {
      setActivePopup(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setActivePopup(candidate);
      trackOncePerSession(candidate.id, 'impressions');
      if ((candidate.imageUrls || []).length > 0) {
        trackOncePerSession(candidate.id, 'posterViews');
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [campaigns]);

  useEffect(() => {
    if (!activePopup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePopup]);

  const dismiss = () => {
    if (activePopup?.id) {
      try {
        window.localStorage.setItem(`kirenga_dismissed_promo_${activePopup.id}`, '1');
      } catch {
        // ignore storage errors
      }
    }
    setActivePopup(null);
  };

  if (!activePopup) return null;
  const theme = resolveThemeClasses(activePopup.themeAccent);
  const firstImage = activePopup.imageUrls?.[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={activePopup.title}
    >
      <div className={`relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-[28px] border p-5 sm:p-6 shadow-2xl ${theme.shell}`}>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close promotion"
          className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-4">
          {firstImage && (
            <PosterMediaFrame
              imageUrl={firstImage}
              title={activePopup.title}
              message={activePopup.message}
              isStarterBackdrop={activePopup.isStarterTemplate}
              maxHeightClass="max-h-[420px]"
            />
          )}

          <div className="space-y-2.5 text-center px-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider ${theme.badge}`}>
              <Sparkles className="w-3 h-3" />
              {activePopup.category}
            </span>
            <h3 className={`font-brand text-xl sm:text-2xl font-bold ${theme.heading}`}>
              {activePopup.title}
            </h3>
            <p className="text-sm text-slate-200 leading-relaxed">{activePopup.message}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {activePopup.ctaLabel && activePopup.ctaTarget && (
              <button
                type="button"
                onClick={() => {
                  const target = activePopup.ctaTarget;
                  const id = activePopup.id;
                  dismiss();
                  triggerCampaignAction(target, onNavigate, id);
                }}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-[16px] text-xs font-bold uppercase tracking-wider ${theme.cta}`}
              >
                {activePopup.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="px-5 py-2.5 rounded-[16px] text-xs font-semibold border border-white/20 text-slate-200 hover:bg-white/10"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 5. Service Page Promotions (non-obstructive compact strip)
// -----------------------------------------------------------------------------
export const ServicePagePromotions: React.FC<{
  campaigns: PromotionCampaign[];
  onNavigate: (page: PublicPage) => void;
}> = ({ campaigns, onNavigate }) => {
  const promo = useMemo(
    () => campaigns.find((c) => c.placements.includes('service_page')) || null,
    [campaigns]
  );

  useEffect(() => {
    if (promo?.id) trackOncePerSession(promo.id, 'impressions');
  }, [promo?.id]);

  if (!promo) return null;
  const theme = resolveThemeClasses(promo.themeAccent);

  return (
    <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6`}>
      <div className={`rounded-[20px] border px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${theme.shell}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${theme.badge}`}>
              {promo.category}
            </span>
            <span className={`font-brand text-sm font-bold truncate ${theme.heading}`}>
              {promo.title}
            </span>
          </div>
          <p className="text-xs text-slate-200 line-clamp-2">{promo.message}</p>
        </div>
        {promo.ctaLabel && promo.ctaTarget && (
          <button
            type="button"
            onClick={() => triggerCampaignAction(promo.ctaTarget, onNavigate, promo.id)}
            className={`shrink-0 px-4 py-2 rounded-[14px] text-[11px] font-bold uppercase tracking-wider ${theme.cta}`}
          >
            {promo.ctaLabel}
          </button>
        )}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// 6. Customer Portal Announcements Card
// -----------------------------------------------------------------------------
export const CustomerAnnouncementsBanner: React.FC<{
  announcements: SiteAnnouncement[];
}> = ({ announcements }) => {
  if (!announcements.length) return null;

  return (
    <div className="rounded-[22px] bg-gradient-to-br from-[#0B1424] via-[#131D30] to-[#1A0D0E] border border-[#D4AF37]/35 p-5 space-y-3">
      <div className="flex items-center gap-2 text-[#F4D58A]">
        <Bell className="w-4 h-4" />
        <h3 className="font-brand text-sm font-bold uppercase tracking-wider">
          Company Announcements &amp; Service Updates
        </h3>
      </div>
      <div className="space-y-2.5">
        {announcements.slice(0, 4).map((ann) => (
          <div
            key={ann.id}
            className="rounded-[16px] bg-black/35 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#D4AF37]/20 text-[#F4D58A]">
                  {ann.type}
                </span>
                {ann.audience === 'customers_only' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-200">
                    Customer Notice
                  </span>
                )}
                <span className="text-sm font-semibold text-white">{ann.title}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{ann.message}</p>
            </div>
            {ann.expiryDate && (
              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                Until {ann.expiryDate}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
