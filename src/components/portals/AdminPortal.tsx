import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  UserPlus,
  Bell,
  CalendarClock,
  ClipboardList,
  CreditCard,
  FileBarChart2,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Map,
  MapPin,
  Megaphone,
  MessageSquareQuote,
  Newspaper,
  Package,
  Settings,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  UserSquare,
  Warehouse,
} from 'lucide-react';
import {
  fetchAllCustomerReviews,
  fetchAllTestimonials,
  fetchAnnouncementsAdmin,
  fetchAuditLogs,
  fetchBookingsForAdmin,
  fetchCampaignCategories,
  fetchCampaignsAdmin,
  fetchCustomers,
  fetchDepartments,
  fetchDestinations,
  fetchDriverProfiles,
  fetchDrivers,
  fetchExpenses,
  fetchIncidentReports,
  fetchIntegrationSettings,
  fetchInvoices,
  fetchNewsletterCampaigns,
  fetchNewsletterDeliveryLogs,
  fetchNewsletterSubscribers,
  fetchNotifications,
  fetchOffices,
  fetchPayments,
  fetchRoutes,
  fetchShipmentsForAdmin,
  fetchStaff,
  fetchStaffInvitations,
  fetchTickets,
  fetchUserInvites,
  fetchUsers,
  fetchVehicles,
} from '../../lib/dataService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import type {
  AuditLog,
  CampaignCategoryRecord,
  CargoBooking,
  CargoRoute,
  CustomerProfile,
  CustomerReview,
  DepartmentRecord,
  DestinationPoint,
  Driver,
  DriverProfile,
  Expense,
  IncidentReport,
  IntegrationSettings,
  Invoice,
  NewsletterCampaign,
  NewsletterDeliveryLog,
  NewsletterSubscriber,
  NotificationItem,
  Office,
  Payment,
  PromotionCampaign,
  Shipment,
  SiteAnnouncement,
  StaffInvitation,
  StaffRecord,
  SupportTicket,
  Testimonial,
  UserAccount,
  UserInvite,
  Vehicle,
  WebsiteSettings,
} from '../../types';
import { DashboardShell, type NavItem } from '../shared/DashboardShell';
import { EasternAfricaMap } from '../shared/EasternAfricaMap';
import {
  AdminAuditLogsPanel,
  AdminContentSettingsPanel,
  AdminIntegrationsPanel,
  AdminStaffPanel,
  AdminSupportPanel,
} from './admin/AdminControlPanels';
import {
  AdminDepartmentsPanel,
  AdminDriverVerificationPanel,
  AdminStaffDirectoryPanel,
  AdminStaffInvitationsPanel,
} from './admin/AdminEmployeeSystemPanels';
import {
  AdminNewsletterPanel,
  AdminReviewsPanel,
} from './admin/AdminEngagementPanels';
import {
  AdminDispatchPanel,
  AdminNotificationsPanel,
  AdminReportsPanel,
  AdminWarehousePanel,
} from './admin/AdminExtendedPanels';
import {
  AdminDriversPanel,
  AdminFinancePanel,
  AdminFleetPanel,
} from './admin/AdminFleetAndFinancePanels';
import { AdminNetworkPanel } from './admin/AdminNetworkPanel';
import { AdminPromotionsPanel } from './admin/AdminPromotionsPanel';
import {
  AdminBookingsPanel,
  AdminCustomersPanel,
  AdminOverviewPanel,
  AdminShipmentsPanel,
} from './admin/AdminOperationsPanels';
import {
  type GmailComposePreset,
  GmailWorkspacePanel,
} from './shared/GmailWorkspacePanel';

interface AdminPortalProps {
  account: UserAccount;
  settings: WebsiteSettings;
  onRefreshPublic: () => Promise<void>;
  onGoPublic: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Command' },
  { id: 'map', label: 'Command Map', icon: MapPin, group: 'Command' },
  { id: 'shipments', label: 'Shipments', icon: Package, group: 'Operations' },
  { id: 'bookings', label: 'Bookings', icon: ClipboardList, group: 'Operations' },
  { id: 'customers', label: 'Customers', icon: Users, group: 'Operations' },
  { id: 'staff', label: 'Staff Directory', icon: UserCheck, group: 'Workforce' },
  { id: 'invitations', label: 'Staff Invitations', icon: UserPlus, group: 'Workforce' },
  { id: 'verification', label: 'Driver Verification', icon: ShieldCheck, group: 'Workforce' },
  { id: 'departments', label: 'Departments & Roles', icon: Building2, group: 'Workforce' },
  { id: 'fleet', label: 'Fleet Vehicles', icon: Truck, group: 'Logistics' },
  { id: 'drivers', label: 'Driver Roster', icon: UserSquare, group: 'Logistics' },
  { id: 'routes', label: 'Eastern Africa Network', icon: Map, group: 'Logistics' },
  { id: 'warehouse', label: 'Warehouses', icon: Warehouse, group: 'Logistics' },
  { id: 'dispatch', label: 'Dispatch & Scheduling', icon: CalendarClock, group: 'Logistics' },
  { id: 'finance', label: 'Finance Control', icon: CreditCard, group: 'Finance' },
  { id: 'invoices', label: 'Invoices & Payments', icon: FileSpreadsheet, group: 'Finance' },
  { id: 'support', label: 'Customer Support', icon: LifeBuoy, group: 'Communications' },
  { id: 'promotions', label: 'Promotions & Campaigns', icon: Megaphone, group: 'Communications' },
  { id: 'reviews', label: 'Customer Reviews', icon: MessageSquareQuote, group: 'Communications' },
  { id: 'newsletter', label: 'Newsletter & Subscribers', icon: Newspaper, group: 'Communications' },
  { id: 'gmail', label: 'Email Management', icon: Mail, group: 'Communications' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Communications' },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2, group: 'Governance' },
  { id: 'content', label: 'Website Management', icon: Globe, group: 'Governance' },
  { id: 'audit', label: 'Security & Audit Logs', icon: ShieldCheck, group: 'Governance' },
  { id: 'integrations', label: 'System Settings', icon: Settings, group: 'Governance' },
];

export const AdminPortal: React.FC<AdminPortalProps> = ({
  account,
  settings,
  onRefreshPublic,
  onGoPublic,
  onLogout,
}) => {
  const [tab, setTab] = useState('overview');
  const [gmailPreset, setGmailPreset] = useState<GmailComposePreset | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openGmailWithPreset = (preset: GmailComposePreset) => {
    setGmailPreset(preset);
    setTab('gmail');
    setNotice(null);
    setError(null);
  };

  const [bookings, setBookings] = useState<CargoBooking[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [routes, setRoutes] = useState<CargoRoute[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [destinations, setDestinations] = useState<DestinationPoint[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [customerReviews, setCustomerReviews] = useState<CustomerReview[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [campaigns, setCampaigns] = useState<NewsletterCampaign[]>([]);
  const [deliveryLogs, setDeliveryLogs] = useState<NewsletterDeliveryLog[]>([]);
  const [staffRecords, setStaffRecords] = useState<StaffRecord[]>([]);
  const [driverProfiles, setDriverProfiles] = useState<DriverProfile[]>([]);
  const [staffInvitations, setStaffInvitations] = useState<StaffInvitation[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [promoCampaigns, setPromoCampaigns] = useState<PromotionCampaign[]>([]);
  const [promoCategories, setPromoCategories] = useState<CampaignCategoryRecord[]>([]);
  const [promoAnnouncements, setPromoAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationSettings>({
    mpesaEnabled: false,
    mpesaEnvironment: 'sandbox',
    whatsappEnabled: false,
  });

  const notify = (msg: string, isErr = false) => {
    if (isErr) {
      setError(msg);
      setNotice(null);
    } else {
      setNotice(msg);
      setError(null);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        bk, sh, vh, dr, rt, off, dest, inv, pay, exp, cust, usr, invt, tkt, logs, notif, tst, intg, rev, subs, camp, dlogs,
        stf, dprof, sinv, depts, incs, pCamps, pCats, pAnns,
      ] = await Promise.all([
        fetchBookingsForAdmin(),
        fetchShipmentsForAdmin(),
        fetchVehicles(),
        fetchDrivers(),
        fetchRoutes(),
        fetchOffices(),
        fetchDestinations(),
        fetchInvoices(),
        fetchPayments(),
        fetchExpenses(),
        fetchCustomers(),
        fetchUsers(),
        fetchUserInvites(),
        fetchTickets(),
        fetchAuditLogs(),
        fetchNotifications(),
        fetchAllTestimonials(),
        fetchIntegrationSettings(),
        fetchAllCustomerReviews(),
        fetchNewsletterSubscribers(),
        fetchNewsletterCampaigns(),
        fetchNewsletterDeliveryLogs(),
        fetchStaff(),
        fetchDriverProfiles(),
        fetchStaffInvitations(),
        fetchDepartments(),
        fetchIncidentReports(),
        fetchCampaignsAdmin().catch(() => []),
        fetchCampaignCategories(true).catch(() => []),
        fetchAnnouncementsAdmin().catch(() => []),
      ]);
      setBookings(bk);
      setShipments(sh);
      setVehicles(vh);
      setDrivers(dr);
      setRoutes(rt);
      setOffices(off);
      setDestinations(dest);
      setInvoices(inv);
      setPayments(pay);
      setExpenses(exp);
      setCustomers(cust);
      setUsers(usr);
      setInvites(invt);
      setTickets(tkt);
      setAuditLogs(logs);
      setNotifications(notif);
      setTestimonials(tst);
      setIntegrations(intg);
      setCustomerReviews(rev);
      setSubscribers(subs);
      setCampaigns(camp);
      setDeliveryLogs(dlogs);
      setStaffRecords(stf);
      setDriverProfiles(dprof);
      setStaffInvitations(sinv);
      setDepartments(depts);
      setIncidents(incs);
      setPromoCampaigns(pCamps);
      setPromoCategories(pCats);
      setPromoAnnouncements(pAnns);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <DashboardShell
      account={account}
      workspaceTitle="Control Centre"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onSelectTab={(id) => {
        setTab(id);
        setNotice(null);
        setError(null);
      }}
      onGoPublic={onGoPublic}
      onLogout={onLogout}
      companyName={settings.companyName}
      logoUrl={settings.logoUrl}
      headerAction={
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-4 py-2 border border-slate-200 bg-white hover:border-[#D4AF37] text-xs font-semibold text-[#080808] rounded-full shadow-sm whitespace-nowrap"
        >
          Refresh data
        </button>
      }
    >
      {error && <div className="mb-5 p-4 text-sm text-[#650F12] bg-[#FDF4F4] border border-[#650F12]/25 rounded-[18px]">{error}</div>}
      {notice && <div className="mb-5 p-4 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-[18px]">{notice}</div>}

      {loading && shipments.length === 0 && bookings.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm p-8 text-sm text-slate-500">
          Loading live operational records…
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <AdminOverviewPanel
              shipments={shipments}
              bookings={bookings}
              vehicles={vehicles}
              drivers={drivers}
              users={users}
              invoices={invoices}
              payments={payments}
              expenses={expenses}
              tickets={tickets}
              auditLogs={auditLogs}
              onNavigate={setTab}
            />
          )}
          {tab === 'map' && (
            <div className="space-y-4">
              <EasternAfricaMap
                mode="fleet"
                heightClass="h-[560px]"
                routes={routes}
                offices={offices}
                destinations={destinations}
                vehicles={vehicles}
                isAdminView
              />
            </div>
          )}
          {tab === 'bookings' && (
            <AdminBookingsPanel
              actor={account}
              bookings={bookings}
              onChanged={loadAll}
              onNotify={notify}
              onEmailCustomer={(booking) =>
                openGmailWithPreset({
                  to: booking.senderEmail,
                  subject: `Booking ${booking.bookingRef} — ${booking.originCity} to ${booking.destinationCity}`,
                  body: `Hello ${booking.senderName},\n\nRegarding your cargo booking ${booking.bookingRef} (Tracking: ${booking.trackingNumber}) from ${booking.originCity} to ${booking.destinationCity}:\n\n`,
                })
              }
            />
          )}
          {tab === 'shipments' && (
            <AdminShipmentsPanel
              actor={account}
              shipments={shipments}
              vehicles={vehicles}
              drivers={drivers}
              onChanged={loadAll}
              onNotify={notify}
              onEmailCustomer={(shipment) =>
                openGmailWithPreset({
                  to: shipment.senderEmail,
                  subject: `Shipment ${shipment.trackingNumber} — Status: ${shipment.status}`,
                  body: `Hello ${shipment.senderName},\n\nYour shipment ${shipment.trackingNumber} (${shipment.originCity} to ${shipment.destinationCity}) is currently "${shipment.status}".\nLast recorded location: ${shipment.lastLocation || shipment.originCity}.\n\n`,
                })
              }
            />
          )}
          {tab === 'routes' && (
            <AdminNetworkPanel
              actor={account}
              offices={offices}
              routes={routes}
              destinations={destinations}
              vehicles={vehicles}
              onChanged={async () => {
                await loadAll();
                await onRefreshPublic();
              }}
              onNotify={notify}
            />
          )}
          {tab === 'fleet' && (
            <AdminFleetPanel
              actor={account}
              vehicles={vehicles}
              onChanged={async () => {
                await loadAll();
                await onRefreshPublic();
              }}
              onNotify={notify}
            />
          )}
          {tab === 'drivers' && (
            <AdminDriversPanel actor={account} drivers={drivers} onChanged={loadAll} onNotify={notify} />
          )}
          {tab === 'warehouse' && (
            <AdminWarehousePanel
              actor={account}
              offices={offices}
              shipments={shipments}
              onChanged={async () => {
                await loadAll();
                await onRefreshPublic();
              }}
              onNotify={notify}
            />
          )}
          {tab === 'dispatch' && (
            <AdminDispatchPanel
              actor={account}
              shipments={shipments}
              vehicles={vehicles}
              drivers={drivers}
              driverProfiles={driverProfiles}
              staffRecords={staffRecords}
              onChanged={loadAll}
              onNotify={notify}
            />
          )}
          {(tab === 'finance' || tab === 'invoices') && (
            <AdminFinancePanel
              actor={account}
              invoices={invoices}
              payments={payments}
              expenses={expenses}
              onChanged={loadAll}
              onNotify={notify}
            />
          )}
          {tab === 'notifications' && (
            <AdminNotificationsPanel
              actor={account}
              notifications={notifications}
              users={users}
              onChanged={loadAll}
              onNotify={notify}
            />
          )}
          {tab === 'reports' && (
            <AdminReportsPanel
              shipments={shipments}
              bookings={bookings}
              users={users}
              vehicles={vehicles}
              drivers={drivers}
              invoices={invoices}
              payments={payments}
              expenses={expenses}
              auditLogs={auditLogs}
            />
          )}
          {tab === 'customers' && (
            <AdminCustomersPanel
              actor={account}
              customers={customers}
              users={users}
              bookings={bookings}
              shipments={shipments}
              invoices={invoices}
              payments={payments}
              auditLogs={auditLogs}
              onChanged={loadAll}
              onNotify={notify}
            />
          )}
          {tab === 'staff' && (
            <div className="space-y-8">
              <AdminStaffDirectoryPanel
                actor={account}
                staff={staffRecords}
                driverProfiles={driverProfiles}
                onRefresh={loadAll}
              />
              <AdminStaffPanel actor={account} users={users} invites={invites} onChanged={loadAll} onNotify={notify} />
            </div>
          )}
          {tab === 'invitations' && (
            <AdminStaffInvitationsPanel
              actor={account}
              invitations={staffInvitations}
              onRefresh={loadAll}
            />
          )}
          {tab === 'verification' && (
            <AdminDriverVerificationPanel
              actor={account}
              driverProfiles={driverProfiles}
              incidents={incidents}
              onRefresh={loadAll}
            />
          )}
          {tab === 'departments' && (
            <AdminDepartmentsPanel
              actor={account}
              departments={departments}
              onRefresh={loadAll}
            />
          )}
          {tab === 'support' && (
            <AdminSupportPanel
              actor={account}
              tickets={tickets}
              onChanged={loadAll}
              onReplyEmail={(ticket) =>
                openGmailWithPreset({
                  to: ticket.customerEmail,
                  subject: `Re: [${ticket.ticketNumber}] ${ticket.subject}`,
                  body: `Hello ${ticket.customerName},\n\nThank you for contacting ${settings.companyName} regarding "${ticket.subject}" (Ticket ${ticket.ticketNumber}).\n\n`,
                })
              }
            />
          )}
          {tab === 'promotions' && (
            <AdminPromotionsPanel
              account={account}
              campaigns={promoCampaigns}
              categories={promoCategories}
              announcements={promoAnnouncements}
              auditLogs={auditLogs}
              onRefresh={async () => {
                await loadAll();
                await onRefreshPublic();
              }}
              onNotice={(type, msg) => notify(msg, type === 'err')}
            />
          )}
          {tab === 'reviews' && (
            <AdminReviewsPanel
              actor={account}
              reviews={customerReviews}
              onChanged={loadAll}
              onNotify={notify}
            />
          )}
          {tab === 'newsletter' && (
            <AdminNewsletterPanel
              actor={account}
              subscribers={subscribers}
              campaigns={campaigns}
              deliveryLogs={deliveryLogs}
              companyName={settings.companyName}
              onChanged={loadAll}
              onNotify={notify}
              onOpenGmail={() => setTab('gmail')}
            />
          )}
          {tab === 'gmail' && (
            <GmailWorkspacePanel
              actor={account}
              companyName={settings.companyName}
              presetDraft={gmailPreset}
              onClearPreset={() => setGmailPreset(null)}
              onNotify={notify}
            />
          )}
          {tab === 'content' && (
            <AdminContentSettingsPanel
              actor={account}
              settings={settings}
              testimonials={testimonials}
              onSaved={async () => {
                await loadAll();
                await onRefreshPublic();
              }}
              onNotify={notify}
            />
          )}
          {tab === 'integrations' && (
            <AdminIntegrationsPanel
              actor={account}
              initial={integrations}
              onNotify={notify}
              onOpenGmail={() => setTab('gmail')}
            />
          )}
          {tab === 'audit' && <AdminAuditLogsPanel logs={auditLogs} />}
        </>
      )}
    </DashboardShell>
  );
};
