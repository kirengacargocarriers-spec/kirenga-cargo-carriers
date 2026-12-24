import React, { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminPortal } from './components/portals/AdminPortal';
import { CustomerPortal } from './components/portals/CustomerPortal';
import { StaffPortal } from './components/portals/StaffPortal';
import { EmployeeRegistrationPage } from './components/public/EmployeeRegistrationPage';
import { PublicWebsite, type PublicPage } from './components/public/PublicWebsite';
import { UnifiedLoginPage } from './components/public/UnifiedLoginPage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DEFAULT_WEBSITE_SETTINGS } from './lib/constants';
import {
  fetchApprovedTestimonials,
  fetchDestinations,
  fetchOffices,
  fetchRoutes,
  fetchVehicles,
  fetchWebsiteSettings,
} from './lib/dataService';
import {
  applyPrivatePageSeo,
  applyPublicPageSeo,
  PUBLIC_SEO_META,
  resolvePublicPageFromPath,
} from './lib/seo';
import type {
  CargoRoute,
  DestinationPoint,
  Office,
  Testimonial,
  Vehicle,
  WebsiteSettings,
} from './types';

type ViewMode = 'public' | 'login' | 'workspace' | 'invite';

const AppShell: React.FC = () => {
  const { account, firebaseUser, loading, logout, refreshAccount } = useAuth();
  const [inviteToken, setInviteToken] = useState<string | null>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('invite');
      return t && t.trim().length > 0 ? t.trim() : null;
    } catch {
      return null;
    }
  });
  const [view, setView] = useState<ViewMode>(() => (inviteToken ? 'invite' : 'public'));
  const [publicPage, setPublicPage] = useState<PublicPage>(() => {
    try {
      return resolvePublicPageFromPath(window.location.pathname) || 'home';
    } catch {
      return 'home';
    }
  });
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const handleNavigatePublic = useCallback((nextPage: PublicPage) => {
    setPublicPage(nextPage);
    try {
      const targetPath = PUBLIC_SEO_META[nextPage].path;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ publicPage: nextPage }, '', targetPath);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const t = params.get('invite');
        if (t && t.trim()) {
          setInviteToken(t.trim());
          setView('invite');
          return;
        }
        const matched = resolvePublicPageFromPath(window.location.pathname);
        if (matched) {
          setPublicPage(matched);
          setView('public');
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);
  const [routes, setRoutes] = useState<CargoRoute[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [destinations, setDestinations] = useState<DestinationPoint[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);

  const loadPublicData = useCallback(async () => {
    const [cfg, rt, off, dest, vh, tst] = await Promise.all([
      fetchWebsiteSettings(),
      fetchRoutes(),
      fetchOffices(),
      fetchDestinations(),
      fetchVehicles(),
      fetchApprovedTestimonials(),
    ]);
    setSettings(cfg);
    setRoutes(rt);
    setOffices(off);
    setDestinations(dest);
    setVehicles(vh);
    setTestimonials(tst);
  }, []);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

  // If a user is authenticated and has a verified active account while on login screen,
  // route automatically to their role-assigned workspace.
  useEffect(() => {
    if (!loading && view === 'login' && account && account.status === 'active') {
      setView('workspace');
    }
  }, [account, loading, view]);

  useEffect(() => {
    if (view === 'public') {
      applyPublicPageSeo(publicPage, settings);
      return;
    }
    if (view === 'login') {
      applyPrivatePageSeo('Sign In');
      return;
    }
    if (view === 'invite') {
      applyPrivatePageSeo('Employee Registration');
      return;
    }
    const workspaceLabel =
      account?.role === 'super_admin' || account?.role === 'admin'
        ? 'Admin Control Centre'
        : account?.role === 'staff'
        ? 'Staff Workplace'
        : 'Customer Portal';
    applyPrivatePageSeo(workspaceLabel);
  }, [view, publicPage, settings, account?.role]);

  if (view === 'invite' && inviteToken) {
    return (
      <EmployeeRegistrationPage
        token={inviteToken}
        companyName={settings.companyName}
        logoUrl={settings.logoUrl}
        onBackToSite={() => {
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore
          }
          setInviteToken(null);
          setView('public');
        }}
        onComplete={async () => {
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore
          }
          await refreshAccount();
          setInviteToken(null);
          setView('workspace');
        }}
      />
    );
  }

  if (view === 'login') {
    return (
      <UnifiedLoginPage
        companyName={settings.companyName}
        logoUrl={settings.logoUrl}
        onBack={() => setView('public')}
        onAuthenticated={() => setView('workspace')}
      />
    );
  }

  if (view === 'workspace') {
    if (loading) {
      return (
        <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
          <p className="text-sm text-[#A5A5A5]">Verifying account access…</p>
        </div>
      );
    }

    if (account && (account.status === 'suspended' || account.status === 'archived')) {
      return (
        <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[24px] bg-[#111111] border border-[#650F12]/60 p-8 text-center space-y-4">
            <h2 className="font-brand text-xl text-[#F4D58A]">Account {account.status === 'archived' ? 'Archived' : 'Suspended'}</h2>
            <p className="text-sm text-[#B5B5B5]">
              Your Kirenga Cargo Carriers account is currently {account.status}. Please contact your administrator if you believe this is an error.
            </p>
            <button
              type="button"
              onClick={async () => {
                await logout();
                setView('public');
              }}
              className="rounded-[16px] bg-gradient-to-r from-[#D4AF37] to-[#B99220] text-black font-semibold text-sm px-6 py-2.5"
            >
              Sign Out
            </button>
          </div>
        </div>
      );
    }

    if (!firebaseUser || !account || account.status !== 'active' || (!firebaseUser.emailVerified && account.role !== 'staff')) {
      return (
        <UnifiedLoginPage
          companyName={settings.companyName}
          logoUrl={settings.logoUrl}
          onBack={() => setView('public')}
          onAuthenticated={() => setView('workspace')}
        />
      );
    }

    const handleSignOut = async () => {
      await logout();
      setView('public');
      setPublicPage('home');
    };

    if (account.role === 'super_admin' || account.role === 'admin') {
      return (
        <AdminPortal
          account={account}
          settings={settings}
          onRefreshPublic={loadPublicData}
          onGoPublic={() => setView('public')}
          onLogout={() => void handleSignOut()}
        />
      );
    }

    if (account.role === 'staff') {
      return (
        <StaffPortal
          account={account}
          settings={settings}
          onGoPublic={() => setView('public')}
          onLogout={() => void handleSignOut()}
        />
      );
    }

    return (
      <CustomerPortal
        account={account}
        settings={settings}
        routes={routes}
        onGoPublic={() => setView('public')}
        onLogout={() => void handleSignOut()}
      />
    );
  }

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  return (
    <>
      {quotaBanner}
      <PublicWebsite
        page={publicPage}
        onNavigate={handleNavigatePublic}
        onOpenLogin={() => setView('login')}
        onOpenWorkspace={() => setView('workspace')}
        account={account}
        settings={settings}
        routes={routes}
        offices={offices}
        destinations={destinations}
        vehicles={vehicles}
        testimonials={testimonials}
      />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
