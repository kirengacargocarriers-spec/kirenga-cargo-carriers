import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  Download,
  Edit3,
  Eye,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Megaphone,
  Plus,
  Power,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ANNOUNCEMENT_TYPES,
  ASSETS,
  CAMPAIGN_CTA_TARGETS,
  CAMPAIGN_PLACEMENT_OPTIONS,
  CAMPAIGN_THEME_OPTIONS,
  DEFAULT_CAMPAIGN_CATEGORIES,
  downloadCsv,
  formatTimestamp,
  STARTER_CHRISTMAS_CAMPAIGN,
} from '../../../lib/constants';
import {
  computeEffectiveCampaignStatus,
  deleteAnnouncement,
  deleteCampaign,
  deleteCampaignCategory,
  saveAnnouncement,
  saveCampaign,
  saveCampaignCategory,
  seedDefaultCampaignCategories,
  seedStarterChristmasCampaign,
  toggleCampaignEnabled,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import type {
  AnnouncementType,
  AuditLog,
  CampaignAudience,
  CampaignCategoryRecord,
  CampaignPlacement,
  CampaignStatus,
  CampaignThemeAccent,
  PromotionCampaign,
  SiteAnnouncement,
  UserAccount,
} from '../../../types';
import { PosterMediaFrame } from '../../public/PromotionDisplays';
import { FileUploader } from '../../shared/FileUploader';

interface AdminPromotionsPanelProps {
  account: UserAccount;
  campaigns: PromotionCampaign[];
  categories: CampaignCategoryRecord[];
  announcements: SiteAnnouncement[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
  onNotice: (type: 'ok' | 'err', msg: string) => void;
}

type PromoTab = 'campaigns' | 'announcements' | 'categories' | 'analytics';

const STATUS_BADGE: Record<CampaignStatus, string> = {
  published: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
  scheduled: 'bg-sky-500/20 text-sky-300 border border-sky-500/30',
  draft: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
  disabled: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
  expired: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
};

export const AdminPromotionsPanel: React.FC<AdminPromotionsPanelProps> = ({
  account,
  campaigns,
  categories,
  announcements,
  auditLogs,
  onRefresh,
  onNotice,
}) => {
  const [subTab, setSubTab] = useState<PromoTab>('campaigns');
  const [busy, setBusy] = useState(false);

  // Campaign editor state
  const [editingCampaign, setEditingCampaign] = useState<PromotionCampaign | null>(null);
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [previewCampaign, setPreviewCampaign] = useState<PromotionCampaign | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  const [cTitle, setCTitle] = useState('');
  const [cMessage, setCMessage] = useState('');
  const [cCategory, setCCategory] = useState('Christmas Greetings');
  const [cImages, setCImages] = useState<string[]>([]);
  const [cCtaLabel, setCCtaLabel] = useState('BOOK CARGO');
  const [cCtaTarget, setCCtaTarget] = useState('book');
  const [cPlacements, setCPlacements] = useState<CampaignPlacement[]>(['poster']);
  const [cAudience, setCAudience] = useState<CampaignAudience>('public');
  const [cTheme, setCTheme] = useState<CampaignThemeAccent>('navy_gold');
  const [cPriority, setCPriority] = useState<number>(10);
  const [cStatus, setCStatus] = useState<CampaignStatus>('published');
  const [cEnabled, setCEnabled] = useState(true);
  const [cStartDate, setCStartDate] = useState('');
  const [cExpiryDate, setCExpiryDate] = useState('');
  const [cIsStarter, setCIsStarter] = useState(false);

  // Announcement editor state
  const [editingAnn, setEditingAnn] = useState<SiteAnnouncement | null>(null);
  const [showAnnForm, setShowAnnForm] = useState(false);
  const [aTitle, setATitle] = useState('');
  const [aMessage, setAMessage] = useState('');
  const [aType, setAType] = useState<AnnouncementType>('Service Availability');
  const [aAudience, setAAudience] = useState<CampaignAudience>('public');
  const [aPriority, setAPriority] = useState(10);
  const [aEnabled, setAEnabled] = useState(true);
  const [aStartDate, setAStartDate] = useState('');
  const [aExpiryDate, setAExpiryDate] = useState('');
  const [aCtaLabel, setACtaLabel] = useState('');
  const [aCtaTarget, setACtaTarget] = useState('book');

  // Category editor state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Confirm delete state (avoid window.confirm)
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'campaign' | 'announcement' | 'category';
    id: string;
    label: string;
    item: PromotionCampaign | SiteAnnouncement | CampaignCategoryRecord;
  } | null>(null);

  const availableCategoryNames = useMemo(() => {
    const names = new Set<string>(DEFAULT_CAMPAIGN_CATEGORIES.map((c) => c.name));
    categories.filter((c) => c.active).forEach((c) => names.add(c.name));
    return Array.from(names);
  }, [categories]);

  const promoAuditLogs = useMemo(
    () =>
      auditLogs.filter((l) =>
        ['campaign', 'campaign_category', 'announcement'].includes(l.entityType)
      ),
    [auditLogs]
  );

  const hasStarterChristmas = useMemo(
    () =>
      campaigns.some(
        (c) =>
          c.isStarterTemplate ||
          c.title.toLowerCase().includes('merry christmas from kirenga')
      ),
    [campaigns]
  );

  const openNewCampaign = (useStarter = false) => {
    setEditingCampaign(null);
    if (useStarter) {
      setCTitle(STARTER_CHRISTMAS_CAMPAIGN.title);
      setCMessage(STARTER_CHRISTMAS_CAMPAIGN.message);
      setCCategory(STARTER_CHRISTMAS_CAMPAIGN.category);
      setCImages([...STARTER_CHRISTMAS_CAMPAIGN.imageUrls]);
      setCCtaLabel(STARTER_CHRISTMAS_CAMPAIGN.ctaLabel || 'BOOK CARGO');
      setCCtaTarget(STARTER_CHRISTMAS_CAMPAIGN.ctaTarget || 'book');
      setCPlacements([...STARTER_CHRISTMAS_CAMPAIGN.placements]);
      setCAudience(STARTER_CHRISTMAS_CAMPAIGN.audience);
      setCTheme(STARTER_CHRISTMAS_CAMPAIGN.themeAccent || 'navy_gold');
      setCPriority(STARTER_CHRISTMAS_CAMPAIGN.priority);
      setCStatus('published');
      setCEnabled(true);
      setCStartDate('');
      setCExpiryDate('');
      setCIsStarter(true);
    } else {
      setCTitle('');
      setCMessage('');
      setCCategory(availableCategoryNames[0] || 'General Notices');
      setCImages([]);
      setCCtaLabel('BOOK CARGO');
      setCCtaTarget('book');
      setCPlacements(['poster']);
      setCAudience('public');
      setCTheme('navy_gold');
      setCPriority(10);
      setCStatus('draft');
      setCEnabled(true);
      setCStartDate('');
      setCExpiryDate('');
      setCIsStarter(false);
    }
    setShowCampaignForm(true);
  };

  const openEditCampaign = (c: PromotionCampaign) => {
    setEditingCampaign(c);
    setCTitle(c.title);
    setCMessage(c.message);
    setCCategory(c.category);
    setCImages([...(c.imageUrls || [])]);
    setCCtaLabel(c.ctaLabel || '');
    setCCtaTarget(c.ctaTarget || 'book');
    setCPlacements(c.placements?.length ? [...c.placements] : ['poster']);
    setCAudience(c.audience || 'public');
    setCTheme(c.themeAccent || 'navy_gold');
    setCPriority(c.priority ?? 10);
    setCStatus(c.status || 'draft');
    setCEnabled(c.enabled !== false);
    setCStartDate(c.startDate || '');
    setCExpiryDate(c.expiryDate || '');
    setCIsStarter(Boolean(c.isStarterTemplate));
    setShowCampaignForm(true);
  };

  const togglePlacement = (pl: CampaignPlacement) => {
    setCPlacements((prev) =>
      prev.includes(pl)
        ? prev.length > 1
          ? prev.filter((p) => p !== pl)
          : prev
        : [...prev, pl]
    );
  };

  const handleSaveCampaign = async (overrideStatus?: CampaignStatus) => {
    if (!cTitle.trim() || !cMessage.trim()) {
      onNotice('err', 'Please provide both a campaign title and message.');
      return;
    }
    const finalStatus = overrideStatus || cStatus;
    setBusy(true);
    try {
      await saveCampaign(
        account,
        {
          title: cTitle,
          message: cMessage,
          category: cCategory,
          imageUrls: cImages,
          ctaLabel: cCtaLabel.trim() || undefined,
          ctaTarget: cCtaLabel.trim() ? cCtaTarget : undefined,
          placements: cPlacements,
          audience: cAudience,
          themeAccent: cTheme,
          priority: Number(cPriority) || 0,
          status: finalStatus,
          enabled: finalStatus === 'disabled' ? false : cEnabled,
          startDate: cStartDate || undefined,
          expiryDate: cExpiryDate || undefined,
          impressions: editingCampaign?.impressions || 0,
          posterViews: editingCampaign?.posterViews || 0,
          buttonClicks: editingCampaign?.buttonClicks || 0,
          isStarterTemplate: cIsStarter && cImages.includes(ASSETS.christmasPoster),
        },
        editingCampaign?.id
      );
      setShowCampaignForm(false);
      await onRefresh();
      onNotice(
        'ok',
        editingCampaign
          ? `Campaign "${cTitle}" updated.`
          : `Campaign "${cTitle}" saved as ${finalStatus}.`
      );
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSeedChristmas = async () => {
    setBusy(true);
    try {
      await seedStarterChristmasCampaign(account);
      await onRefresh();
      onNotice(
        'ok',
        'Starter Christmas Campaign published to the homepage! Replace its backdrop anytime with your exact uploaded poster.'
      );
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCampaign = async (c: PromotionCampaign) => {
    setBusy(true);
    try {
      await toggleCampaignEnabled(account, c, !c.enabled);
      await onRefresh();
      onNotice('ok', `Campaign "${c.title}" ${c.enabled ? 'disabled' : 'enabled'}.`);
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openNewAnn = () => {
    setEditingAnn(null);
    setATitle('');
    setAMessage('');
    setAType('Service Availability');
    setAAudience('public');
    setAPriority(10);
    setAEnabled(true);
    setAStartDate('');
    setAExpiryDate('');
    setACtaLabel('');
    setACtaTarget('book');
    setShowAnnForm(true);
  };

  const openEditAnn = (a: SiteAnnouncement) => {
    setEditingAnn(a);
    setATitle(a.title);
    setAMessage(a.message);
    setAType(a.type);
    setAAudience(a.audience);
    setAPriority(a.priority ?? 10);
    setAEnabled(a.enabled);
    setAStartDate(a.startDate || '');
    setAExpiryDate(a.expiryDate || '');
    setACtaLabel(a.ctaLabel || '');
    setACtaTarget(a.ctaTarget || 'book');
    setShowAnnForm(true);
  };

  const handleSaveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aTitle.trim() || !aMessage.trim()) {
      onNotice('err', 'Please provide both an announcement title and message.');
      return;
    }
    setBusy(true);
    try {
      await saveAnnouncement(
        account,
        {
          title: aTitle,
          message: aMessage,
          type: aType,
          audience: aAudience,
          priority: Number(aPriority) || 0,
          enabled: aEnabled,
          startDate: aStartDate || undefined,
          expiryDate: aExpiryDate || undefined,
          ctaLabel: aCtaLabel.trim() || undefined,
          ctaTarget: aCtaLabel.trim() ? aCtaTarget : undefined,
        },
        editingAnn?.id
      );
      setShowAnnForm(false);
      await onRefresh();
      onNotice('ok', `Announcement "${aTitle}" saved.`);
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeedCategories = async () => {
    setBusy(true);
    try {
      const added = await seedDefaultCampaignCategories(account);
      await onRefresh();
      onNotice(
        'ok',
        added > 0
          ? `Initialized ${added} default campaign categories in Firestore.`
          : 'All 13 default campaign categories are already initialized.'
      );
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await saveCampaignCategory(account, {
        name: catName.trim(),
        description: catDesc.trim() || undefined,
        active: true,
        isDefault: false,
      });
      setCatName('');
      setCatDesc('');
      await onRefresh();
      onNotice('ok', `Custom category "${catName.trim()}" added.`);
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      if (confirmDelete.kind === 'campaign') {
        await deleteCampaign(account, confirmDelete.item as PromotionCampaign);
      } else if (confirmDelete.kind === 'announcement') {
        await deleteAnnouncement(account, confirmDelete.item as SiteAnnouncement);
      } else {
        await deleteCampaignCategory(account, confirmDelete.item as CampaignCategoryRecord);
      }
      setConfirmDelete(null);
      await onRefresh();
      onNotice('ok', `Deleted "${confirmDelete.label}".`);
    } catch (err) {
      onNotice('err', getFriendlyErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const totalImpressions = campaigns.reduce((sum, c) => sum + (c.impressions || 0), 0);
  const totalPosterViews = campaigns.reduce((sum, c) => sum + (c.posterViews || 0), 0);
  const totalClicks = campaigns.reduce((sum, c) => sum + (c.buttonClicks || 0), 0);
  const activeCount = campaigns.filter(
    (c) => computeEffectiveCampaignStatus(c) === 'published'
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-[24px] bg-gradient-to-br from-[#0B1424] via-[#1B0C10] to-[#111111] border border-[#D4AF37]/35 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F4D58A]">
            <Megaphone className="w-3.5 h-3.5" />
            Promotions &amp; Campaign Centre
          </div>
          <h2 className="font-brand text-2xl font-bold text-white">
            Dynamic Promotions &amp; Announcements
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Publish seasonal greetings, promotional posters, service notices, and customer announcements directly from Firestore without changing code. Poster uploads use your secure Vercel Blob storage pipeline.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {!hasStarterChristmas && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickSeedChristmas()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[16px] bg-[#650F12] hover:bg-[#7D1519] border border-[#D4AF37]/40 text-[#F4D58A] text-xs font-semibold"
            >
              <Sparkles className="w-4 h-4" />
              Publish Christmas Campaign
            </button>
          )}
          <button
            type="button"
            onClick={() => openNewCampaign(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] hover:from-[#F4D58A] hover:to-[#D4AF37] text-black text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            New Campaign
          </button>
        </div>
      </div>

      {/* KPI Strip (real Firestore values only) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Campaigns', value: activeCount, sub: `${campaigns.length} total campaigns` },
          { label: 'Total Impressions', value: totalImpressions.toLocaleString(), sub: 'Recorded real views' },
          { label: 'Poster Views', value: totalPosterViews.toLocaleString(), sub: 'Full poster impressions' },
          { label: 'Button Clicks', value: totalClicks.toLocaleString(), sub: `${totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : '0.0'}% click rate` },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-[20px] bg-[#111111] border border-white/10 p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{kpi.label}</p>
            <p className="font-brand text-2xl font-bold text-[#F4D58A]">{kpi.value}</p>
            <p className="text-[11px] text-slate-500">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2 bg-[#111111] p-2 rounded-[20px] border border-white/10">
        {([
          { id: 'campaigns', label: 'Campaigns', icon: Megaphone, count: campaigns.length },
          { id: 'announcements', label: 'Announcements', icon: Bell, count: announcements.length },
          { id: 'categories', label: 'Categories', icon: Layers, count: availableCategoryNames.length },
          { id: 'analytics', label: 'Performance & Audit', icon: BarChart3, count: promoAuditLogs.length },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-[14px] text-xs font-semibold transition-colors ${
                active
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              <span className={`px-2 py-0.5 rounded-full text-[10px] ${active ? 'bg-black/20 text-black' : 'bg-white/10 text-slate-300'}`}>
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CAMPAIGNS                                                  */}
      {/* ================================================================= */}
      {subTab === 'campaigns' && (
        <div className="space-y-4">
          {campaigns.length === 0 ? (
            <div className="rounded-[24px] bg-[#111111] border border-dashed border-[#D4AF37]/30 p-10 text-center space-y-4">
              <Sparkles className="w-9 h-9 text-[#D4AF37] mx-auto" />
              <h3 className="font-brand text-lg text-[#F4D58A]">No Promotional Campaigns Yet</h3>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                Publish the starter Christmas Greeting campaign or create your own promotional campaign with custom posters uploaded through Vercel Blob.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickSeedChristmas()}
                  className="px-5 py-2.5 rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black text-xs font-bold"
                >
                  Publish Starter Christmas Campaign
                </button>
                <button
                  type="button"
                  onClick={() => openNewCampaign(false)}
                  className="px-5 py-2.5 rounded-[16px] bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
                >
                  Create Blank Campaign
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              {campaigns.map((c) => {
                const effStatus = computeEffectiveCampaignStatus(c);
                return (
                  <div
                    key={c.id}
                    className="rounded-[22px] bg-[#111111] border border-white/10 p-5 flex flex-col lg:flex-row gap-5 items-start"
                  >
                    {c.imageUrls?.[0] ? (
                      <div className="w-full lg:w-44 shrink-0 rounded-[18px] overflow-hidden bg-[#060C18] border border-[#D4AF37]/25">
                        <img
                          src={c.imageUrls[0]}
                          alt={c.title}
                          className="w-full h-auto max-h-48 object-contain block mx-auto"
                        />
                      </div>
                    ) : (
                      <div className="w-full lg:w-44 h-32 shrink-0 rounded-[18px] bg-black/40 border border-dashed border-white/15 flex items-center justify-center text-slate-500">
                        <ImageIcon className="w-7 h-7" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${STATUS_BADGE[effStatus]}`}>
                          {effStatus}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#D4AF37]/15 text-[#F4D58A]">
                          {c.category}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/5 text-slate-300">
                          Priority {c.priority}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-white/5 text-slate-300">
                          {c.audience === 'customers_only' ? 'Customers Only' : 'Public'}
                        </span>
                      </div>

                      <h3 className="font-brand text-lg font-bold text-white">{c.title}</h3>
                      <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">{c.message}</p>

                      <div className="flex flex-wrap gap-1.5">
                        {(c.placements || []).map((pl) => (
                          <span key={pl} className="px-2 py-0.5 rounded-full text-[10px] bg-[#0B1424] border border-white/10 text-slate-300">
                            {CAMPAIGN_PLACEMENT_OPTIONS.find((p) => p.id === pl)?.label || pl}
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400 font-mono pt-1">
                        <span>{c.impressions || 0} impressions</span>
                        <span>{c.posterViews || 0} poster views</span>
                        <span>{c.buttonClicks || 0} clicks</span>
                        {c.startDate && <span>From {c.startDate}</span>}
                        {c.expiryDate && <span>Until {c.expiryDate}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap lg:flex-col gap-2 shrink-0 w-full lg:w-auto">
                      <button
                        type="button"
                        onClick={() => setPreviewCampaign(c)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditCampaign(c)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-[#0B1424] hover:bg-[#13213B] border border-[#D4AF37]/30 text-xs font-semibold text-[#F4D58A]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleCampaign(c)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {c.enabled ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            kind: 'campaign',
                            id: c.id || '',
                            label: c.title,
                            item: c,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[14px] bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ANNOUNCEMENTS                                              */}
      {/* ================================================================= */}
      {subTab === 'announcements' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">
              Publish operational notices, holiday hours, new routes, or customer-only advisories independently from poster campaigns.
            </p>
            <button
              type="button"
              onClick={openNewAnn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[14px] bg-[#D4AF37] hover:bg-[#F4D58A] text-black text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              New Announcement
            </button>
          </div>

          {announcements.length === 0 ? (
            <div className="rounded-[22px] bg-[#111111] border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
              No announcements created yet.
            </div>
          ) : (
            <div className="grid gap-3">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-[20px] bg-[#111111] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${a.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                        {a.enabled ? 'Active' : 'Disabled'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#D4AF37]/15 text-[#F4D58A]">
                        {a.type}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/5 text-slate-300">
                        {a.audience === 'customers_only' ? 'Authenticated Customers' : 'Public'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">Priority {a.priority}</span>
                    </div>
                    <h4 className="text-sm font-bold text-white">{a.title}</h4>
                    <p className="text-xs text-slate-300">{a.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditAnn(a)}
                      className="px-3 py-1.5 rounded-[12px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({
                          kind: 'announcement',
                          id: a.id || '',
                          label: a.title,
                          item: a,
                        })
                      }
                      className="px-3 py-1.5 rounded-[12px] bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: CATEGORIES                                                 */}
      {/* ================================================================= */}
      {subTab === 'categories' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-[22px] bg-[#111111] border border-white/10 p-5 space-y-4">
            <h3 className="font-brand text-base font-bold text-[#F4D58A] flex items-center gap-2">
              <FolderPlus className="w-4 h-4" />
              Add Custom Category
            </h3>
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Category Name</label>
                <input
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g., Easter Cargo Special"
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                  required
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Description (optional)</label>
                <textarea
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  rows={2}
                  placeholder="Short description for staff"
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-[14px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black text-xs font-bold"
              >
                Save Custom Category
              </button>
            </form>

            <div className="pt-3 border-t border-white/10">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSeedCategories()}
                className="w-full py-2.5 rounded-[14px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F4D58A]"
              >
                Initialize All 13 Default Categories in Firestore
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-[22px] bg-[#111111] border border-white/10 p-5 space-y-3">
            <h3 className="font-brand text-base font-bold text-white">
              Available Campaign Categories ({availableCategoryNames.length})
            </h3>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {categories.length > 0
                ? categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-[16px] bg-black/40 border border-white/10 p-3 flex items-start justify-between gap-2"
                    >
                      <div>
                        <p className="text-xs font-bold text-white">{cat.name}</p>
                        {cat.description && (
                          <p className="text-[11px] text-slate-400 mt-0.5">{cat.description}</p>
                        )}
                      </div>
                      {!cat.isDefault && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              kind: 'category',
                              id: cat.id || '',
                              label: cat.name,
                              item: cat,
                            })
                          }
                          className="p-1.5 rounded-full text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                : DEFAULT_CAMPAIGN_CATEGORIES.map((cat) => (
                    <div
                      key={cat.slug}
                      className="rounded-[16px] bg-black/40 border border-white/10 p-3"
                    >
                      <p className="text-xs font-bold text-white">{cat.name}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{cat.description}</p>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: PERFORMANCE & AUDIT LOGS                                   */}
      {/* ================================================================= */}
      {subTab === 'analytics' && (
        <div className="space-y-6">
          <div className="rounded-[22px] bg-[#111111] border border-white/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-brand text-base font-bold text-[#F4D58A]">
                  Campaign Performance Report
                </h3>
                <p className="text-xs text-slate-400">
                  Real metrics recorded directly from live visitor interactions. No estimated or sample figures.
                </p>
              </div>
              <button
                type="button"
                disabled={campaigns.length === 0}
                onClick={() =>
                  downloadCsv(
                    'kirenga-campaign-performance.csv',
                    campaigns.map((c) => ({
                      Title: c.title,
                      Category: c.category,
                      Status: computeEffectiveCampaignStatus(c),
                      Audience: c.audience,
                      Priority: c.priority,
                      Impressions: c.impressions || 0,
                      PosterViews: c.posterViews || 0,
                      ButtonClicks: c.buttonClicks || 0,
                      StartDate: c.startDate || '',
                      ExpiryDate: c.expiryDate || '',
                    }))
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[14px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-black/40 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Impressions</th>
                    <th className="px-4 py-3">Poster Views</th>
                    <th className="px-4 py-3">Clicks</th>
                    <th className="px-4 py-3">Schedule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-200">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No campaign analytics recorded yet.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((c) => {
                      const st = computeEffectiveCampaignStatus(c);
                      return (
                        <tr key={c.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-semibold text-white">{c.title}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${STATUS_BADGE[st]}`}>
                              {st}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono">{c.impressions || 0}</td>
                          <td className="px-4 py-3 font-mono">{c.posterViews || 0}</td>
                          <td className="px-4 py-3 font-mono">{c.buttonClicks || 0}</td>
                          <td className="px-4 py-3 text-slate-400 font-mono">
                            {c.startDate || 'Now'} → {c.expiryDate || 'No expiry'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-[22px] bg-[#111111] border border-white/10 p-5 space-y-3">
            <h3 className="font-brand text-base font-bold text-white">
              Promotions Audit History
            </h3>
            {promoAuditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No promotional audit events recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {promoAuditLogs.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-[14px] bg-black/35 border border-white/10 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono text-[#F4D58A] mr-2">{l.action}</span>
                      <span className="text-slate-200">{l.summary}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {l.actorEmail} • {formatTimestamp(l.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT CAMPAIGN                                     */}
      {/* ================================================================= */}
      {showCampaignForm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[26px] bg-[#111111] border border-[#D4AF37]/40 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-brand text-xl font-bold text-[#F4D58A]">
                {editingCampaign ? 'Edit Promotional Campaign' : 'Create Promotional Campaign'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCampaignForm(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label className="text-xs text-slate-300 block mb-1">Campaign Title *</label>
                  <input
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="e.g., Merry Christmas from Kirenga Cargo Carriers."
                    className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-1">Message / Description *</label>
                  <textarea
                    value={cMessage}
                    onChange={(e) => setCMessage(e.target.value)}
                    rows={4}
                    placeholder="Write your promotional message or greeting..."
                    className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Category</label>
                    <select
                      value={cCategory}
                      onChange={(e) => setCCategory(e.target.value)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                    >
                      {availableCategoryNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Theme Style</label>
                    <select
                      value={cTheme}
                      onChange={(e) => setCTheme(e.target.value as CampaignThemeAccent)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                    >
                      {CAMPAIGN_THEME_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">CTA Button Label</label>
                    <input
                      value={cCtaLabel}
                      onChange={(e) => setCCtaLabel(e.target.value)}
                      placeholder="BOOK CARGO"
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">CTA Link Target</label>
                    <select
                      value={cCtaTarget}
                      onChange={(e) => setCCtaTarget(e.target.value)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                    >
                      {CAMPAIGN_CTA_TARGETS.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-300 block mb-2">Display Placements</label>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {CAMPAIGN_PLACEMENT_OPTIONS.map((pl) => {
                      const checked = cPlacements.includes(pl.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => togglePlacement(pl.id)}
                          className={`text-left rounded-[14px] p-2.5 border transition-colors ${
                            checked
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-[#F4D58A]'
                              : 'bg-black/35 border-white/10 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <p className="text-xs font-semibold">{pl.label}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{pl.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Audience</label>
                    <select
                      value={cAudience}
                      onChange={(e) => setCAudience(e.target.value as CampaignAudience)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                    >
                      <option value="public">All Visitors (Public)</option>
                      <option value="customers_only">Authenticated Customers</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Priority (higher first)</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={cPriority}
                      onChange={(e) => setCPriority(Number(e.target.value))}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 block mb-1">Status</label>
                    <select
                      value={cStatus}
                      onChange={(e) => setCStatus(e.target.value as CampaignStatus)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                    >
                      <option value="draft">Draft</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="published">Published</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-300 flex items-center gap-1 mb-1">
                      <Calendar className="w-3 h-3" /> Start Date (optional)
                    </label>
                    <input
                      type="date"
                      value={cStartDate}
                      onChange={(e) => setCStartDate(e.target.value)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-300 flex items-center gap-1 mb-1">
                      <Calendar className="w-3 h-3" /> Expiry Date (optional)
                    </label>
                    <input
                      type="date"
                      value={cExpiryDate}
                      onChange={(e) => setCExpiryDate(e.target.value)}
                      className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Poster Uploader & Live Preview */}
              <div className="lg:col-span-5 space-y-4">
                <FileUploader
                  category="promotion_media"
                  label="Upload Promotional Poster / Image"
                  helperText="Supports PNG, JPEG, WEBP, GIF up to 8 MB via Vercel Blob. Original aspect ratio is always preserved."
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  maxMb={8}
                  entityType="campaign"
                  onUploaded={(meta) => {
                    setCImages((prev) => [...prev, meta.fileUrl].slice(0, 10));
                    setCIsStarter(false);
                    onNotice('ok', `Uploaded poster "${meta.fileName}".`);
                  }}
                  dark
                  compact
                />

                {cImages.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-300 font-semibold">
                      Attached Images ({cImages.length}/10)
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {cImages.map((url, idx) => (
                        <div
                          key={`${url}_${idx}`}
                          className="relative rounded-[12px] overflow-hidden border border-white/15 bg-black/50"
                        >
                          <img src={url} alt={`Poster ${idx + 1}`} className="w-full h-20 object-contain" />
                          <button
                            type="button"
                            onClick={() => setCImages((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 p-1 rounded-full bg-black/75 text-rose-300 hover:bg-rose-600 hover:text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {cImages[0] && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <p className="text-xs text-[#F4D58A] font-semibold">Live Poster Preview</p>
                    <PosterMediaFrame
                      imageUrl={cImages[0]}
                      title={cTitle || 'Campaign Preview'}
                      message={cMessage}
                      isStarterBackdrop={cIsStarter && cImages[0] === ASSETS.christmasPoster}
                      maxHeightClass="max-h-72"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowCampaignForm(false)}
                className="px-4 py-2.5 rounded-[14px] bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveCampaign('draft')}
                className="px-4 py-2.5 rounded-[14px] bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
              >
                Save as Draft
              </button>
              {cStartDate && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveCampaign('published')}
                  className="px-4 py-2.5 rounded-[14px] bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-semibold text-sky-200"
                >
                  Schedule Campaign
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveCampaign('published')}
                className="px-6 py-2.5 rounded-[14px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black text-xs font-bold"
              >
                Publish Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT ANNOUNCEMENT                                 */}
      {/* ================================================================= */}
      {showAnnForm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAnn}
            className="w-full max-w-xl rounded-[26px] bg-[#111111] border border-[#D4AF37]/40 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-brand text-lg font-bold text-[#F4D58A]">
                {editingAnn ? 'Edit Announcement' : 'New Customer Announcement'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAnnForm(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Announcement Title *</label>
              <input
                value={aTitle}
                onChange={(e) => setATitle(e.target.value)}
                required
                className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-300 block mb-1">Message *</label>
              <textarea
                value={aMessage}
                onChange={(e) => setAMessage(e.target.value)}
                required
                rows={3}
                className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Type</label>
                <select
                  value={aType}
                  onChange={(e) => setAType(e.target.value as AnnouncementType)}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  {ANNOUNCEMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Audience</label>
                <select
                  value={aAudience}
                  onChange={(e) => setAAudience(e.target.value as CampaignAudience)}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  <option value="public">Public Visitors &amp; Customers</option>
                  <option value="customers_only">Authenticated Customers Only</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Priority</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={aPriority}
                  onChange={(e) => setAPriority(Number(e.target.value))}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Start Date</label>
                <input
                  type="date"
                  value={aStartDate}
                  onChange={(e) => setAStartDate(e.target.value)}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={aExpiryDate}
                  onChange={(e) => setAExpiryDate(e.target.value)}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Optional CTA Label</label>
                <input
                  value={aCtaLabel}
                  onChange={(e) => setACtaLabel(e.target.value)}
                  placeholder="e.g., TRACK SHIPMENT"
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 block mb-1">CTA Page</label>
                <select
                  value={aCtaTarget}
                  onChange={(e) => setACtaTarget(e.target.value)}
                  className="w-full rounded-[14px] bg-black/50 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  {CAMPAIGN_CTA_TARGETS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={aEnabled}
                onChange={(e) => setAEnabled(e.target.checked)}
              />
              Enable this announcement immediately
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowAnnForm(false)}
                className="px-4 py-2 rounded-[14px] bg-white/5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-[14px] bg-[#D4AF37] text-black text-xs font-bold"
              >
                Save Announcement
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PREVIEW CAMPAIGN                                           */}
      {/* ================================================================= */}
      {previewCampaign && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[26px] bg-[#0B0B0B] border border-[#D4AF37]/40 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-brand text-lg font-bold text-[#F4D58A]">Campaign Preview</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${previewMode === 'desktop' ? 'bg-[#D4AF37] text-black' : 'bg-white/10 text-slate-300'}`}
                >
                  Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${previewMode === 'mobile' ? 'bg-[#D4AF37] text-black' : 'bg-white/10 text-slate-300'}`}
                >
                  Mobile
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCampaign(null)}
                  className="p-2 rounded-full hover:bg-white/10 text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className={`mx-auto ${previewMode === 'mobile' ? 'max-w-[360px]' : 'w-full'} rounded-[22px] bg-gradient-to-br from-[#0B1424] to-[#080808] border border-[#D4AF37]/35 p-5 space-y-4`}>
              {previewCampaign.imageUrls?.[0] && (
                <PosterMediaFrame
                  imageUrl={previewCampaign.imageUrls[0]}
                  title={previewCampaign.title}
                  message={previewCampaign.message}
                  isStarterBackdrop={previewCampaign.isStarterTemplate}
                  maxHeightClass="max-h-[460px]"
                />
              )}
              <div className="space-y-2 text-center">
                <span className="inline-block px-3 py-1 rounded-full text-[10px] font-semibold bg-[#D4AF37]/15 text-[#F4D58A] uppercase">
                  {previewCampaign.category}
                </span>
                <h4 className="font-brand text-xl font-bold text-[#F4D58A]">
                  {previewCampaign.title}
                </h4>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {previewCampaign.message}
                </p>
                {previewCampaign.ctaLabel && (
                  <div className="pt-2">
                    <span className="inline-block px-6 py-2.5 rounded-[14px] bg-[#D4AF37] text-black text-xs font-bold uppercase">
                      {previewCampaign.ctaLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CONFIRM DELETE                                             */}
      {/* ================================================================= */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[24px] bg-[#141414] border border-rose-500/40 p-6 space-y-4">
            <h3 className="font-brand text-lg font-bold text-white">Confirm Deletion</h3>
            <p className="text-sm text-slate-300">
              Permanently delete <strong className="text-white">{confirmDelete.label}</strong>? This action is recorded in the admin audit log.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-[14px] bg-white/10 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExecuteDelete()}
                className="px-4 py-2 rounded-[14px] bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
