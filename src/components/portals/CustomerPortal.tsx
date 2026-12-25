import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  Lock,
  LogOut,
  Package,
  PlusCircle,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { updateOwnProfile, useAuth } from '../../contexts/AuthContext';
import { formatKes, formatTimestamp, OPERATING_COUNTRIES } from '../../lib/constants';
import {
  claimGuestBooking,
  createSupportTicket,
  customerConfirmDelivery,
  deleteUploadedFile,
  fetchBookingsForCustomer,
  fetchCustomerProfileByUid,
  fetchFilesForUser,
  fetchInvoices,
  fetchNotifications,
  fetchPayments,
  fetchProtectedBlobObjectUrl,
  fetchShipmentsForCustomer,
  fetchTickets,
  markNotificationRead,
  recordPayment,
  saveUserPhotoUrl,
} from '../../lib/dataService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import type {
  CargoBooking,
  CargoRoute,
  CustomerNotificationPreferences,
  CustomerProfile,
  FileMetadata,
  Invoice,
  NotificationItem,
  OperatingCountry,
  Payment,
  Shipment,
  SiteAnnouncement,
  SupportTicket,
  UserAccount,
  WebsiteSettings,
} from '../../types';
import { CustomerAnnouncementsBanner } from '../public/PromotionDisplays';
import { BookingForm } from '../shared/BookingForm';
import { DashboardShell, type NavItem } from '../shared/DashboardShell';
import { FileUploader } from '../shared/FileUploader';
import { StatusText } from '../shared/StatusText';
import { TrackingLookup } from '../shared/TrackingLookup';

interface CustomerPortalProps {
  account: UserAccount;
  settings: WebsiteSettings;
  routes: CargoRoute[];
  announcements?: SiteAnnouncement[];
  onGoPublic: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Portal' },
  { id: 'book', label: 'Book Cargo', icon: PlusCircle, group: 'Portal' },
  { id: 'bookings', label: 'My Bookings', icon: ClipboardList, group: 'Portal' },
  { id: 'shipments', label: 'My Shipments', icon: Package, group: 'Portal' },
  { id: 'track', label: 'Track Shipment', icon: Search, group: 'Portal' },
  { id: 'invoices', label: 'Invoices', icon: FileText, group: 'Billing' },
  { id: 'payments', label: 'Payments', icon: CreditCard, group: 'Billing' },
  { id: 'receipts', label: 'Receipts', icon: Receipt, group: 'Billing' },
  { id: 'confirmations', label: 'Delivery Confirmations', icon: FileCheck2, group: 'Documents' },
  { id: 'documents', label: 'Supporting Documents', icon: FolderOpen, group: 'Documents' },
  { id: 'support', label: 'Customer Support', icon: LifeBuoy, group: 'Account' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
  { id: 'security', label: 'Account Security', icon: ShieldCheck, group: 'Account' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Account' },
];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  account,
  settings,
  routes,
  announcements = [],
  onGoPublic,
  onLogout,
}) => {
  const {
    firebaseUser,
    refreshAccount,
    resendVerificationEmail,
    requestPasswordReset,
    changeOwnPassword,
  } = useAuth();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [bookings, setBookings] = useState<CargoBooking[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [files, setFiles] = useState<FileMetadata[]>([]);

  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<Payment['method']>('mpesa_daraja');
  const [payRef, setPayRef] = useState('');
  const [payReceipt, setPayReceipt] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  // Guest booking claim form
  const [claimRef, setClaimRef] = useState('');
  const [claimTrack, setClaimTrack] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);

  // Support ticket form
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');
  const [ticketTrack, setTicketTrack] = useState('');
  const [ticketAttachment, setTicketAttachment] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  // Profile form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState(account.phone || '');
  const [companyName, setCompanyName] = useState(account.companyName || '');
  const [country, setCountry] = useState<OperatingCountry>('Kenya');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(account.photoUrl || '');
  const [notifPrefs, setNotifPrefs] = useState<CustomerNotificationPreferences>({
    emailUpdates: true,
    shipmentAlerts: true,
    invoiceAlerts: true,
    marketing: false,
  });

  // Security password change form
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [showSecPwd, setShowSecPwd] = useState(false);
  const [secBusy, setSecBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cp, bk, sh, inv, pay, tkt, not, fl] = await Promise.all([
        fetchCustomerProfileByUid(account.uid),
        fetchBookingsForCustomer(account.uid),
        fetchShipmentsForCustomer(account.uid),
        fetchInvoices(account.uid),
        fetchPayments(account.uid),
        fetchTickets(account.uid),
        fetchNotifications(account.uid),
        fetchFilesForUser(account.uid),
      ]);
      setCustomerProfile(cp);
      if (cp) {
        const splitName = (cp.fullName || account.displayName || '').trim().split(/\s+/);
        setFirstName(cp.firstName || splitName[0] || '');
        setLastName(cp.lastName || splitName.slice(1).join(' ') || '');
        setPhone(cp.phone || account.phone || '');
        setCompanyName(cp.companyName || account.companyName || '');
        setCountry(cp.country || 'Kenya');
        setCity(cp.city || '');
        setAddress(cp.address || '');
        setProfilePhotoUrl(cp.profilePhotoUrl || account.photoUrl || '');
        if (cp.notificationPreferences) {
          setNotifPrefs({
            emailUpdates: cp.notificationPreferences.emailUpdates !== false,
            shipmentAlerts: cp.notificationPreferences.shipmentAlerts !== false,
            invoiceAlerts: cp.notificationPreferences.invoiceAlerts !== false,
            marketing: Boolean(cp.notificationPreferences.marketing ?? cp.marketingConsent),
          });
        }
      } else {
        const splitName = (account.displayName || '').trim().split(/\s+/);
        setFirstName(splitName[0] || '');
        setLastName(splitName.slice(1).join(' ') || '');
        setPhone(account.phone || '');
        setCompanyName(account.companyName || '');
        setProfilePhotoUrl(account.photoUrl || '');
      }
      setBookings(bk);
      setShipments(sh);
      setInvoices(inv);
      setPayments(pay);
      setTickets(tkt);
      setNotifications(not);
      setFiles(fl);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [account.uid, account.displayName, account.phone, account.companyName, account.photoUrl]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const outstandingKes = invoices.reduce((sum, i) => sum + (Number(i.balanceKes) || 0), 0);
  const activeCount = shipments.filter(
    (s) => !['Delivered', 'Delivery Confirmed', 'Cancelled'].includes(s.status)
  ).length;
  const verifiedPayments = payments.filter((p) => p.status === 'verified');
  const deliveryQueue = shipments.filter(
    (s) => s.status === 'Delivered' || s.status === 'Delivery Confirmed' || Boolean(s.proofOfDeliveryUrl)
  );
  const isPasswordProvider = Boolean(
    firebaseUser?.providerData.some((p) => p.providerId === 'password')
  );

  async function openProtectedFile(fileUrl: string) {
    setError(null);
    try {
      const targetUrl = await fetchProtectedBlobObjectUrl(fileUrl);
      const a = document.createElement('a');
      a.href = targetUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    }
  }

  return (
    <DashboardShell
      account={account}
      workspaceTitle="Customer Portal"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onSelectTab={(id) => {
        if (id === 'logout') {
          onLogout();
          return;
        }
        setTab(id);
        setFeedback(null);
        setError(null);
      }}
      onGoPublic={onGoPublic}
      onLogout={onLogout}
      companyName={settings.companyName}
      logoUrl={settings.logoUrl}
      headerAction={
        <button
          type="button"
          onClick={() => setTab('book')}
          className="px-4 py-2 bg-gradient-to-r from-[#380808] to-[#650F12] border border-[#D4AF37]/40 hover:brightness-110 text-[#F4D58A] text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap"
        >
          Book cargo
        </button>
      }
    >
      {error && (
        <div role="alert" className="mb-5 p-4 bg-[#FDF4F4] border border-[#650F12]/25 text-[#650F12] text-sm rounded-[18px]">
          {error}
        </div>
      )}
      {feedback && (
        <div role="status" className="mb-5 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-[18px]">
          {feedback}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-[#080808] via-[#2A080A] to-[#0B1424] border border-[#D4AF37]/30 rounded-[24px] p-6 text-white flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
                Welcome back{customerProfile?.customerId ? ` · ${customerProfile.customerId}` : ''}
              </p>
              <h2 className="font-brand text-xl sm:text-2xl font-bold text-[#F4D58A] mt-1">
                {account.displayName}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Manage bookings, track cargo milestones, upload supporting documents, and verify KES invoices.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-[#D4AF37]/35 text-xs font-semibold text-[#F4D58A]"
              >
                Claim Guest Booking
              </button>
              <button
                type="button"
                onClick={() => setTab('track')}
                className="px-4 py-2 rounded-full bg-[#D4AF37] hover:bg-[#F4D58A] text-xs font-bold text-[#080808]"
              >
                Track Cargo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Shipments', value: String(activeCount) },
              { label: 'My Bookings', value: String(bookings.length) },
              { label: 'Outstanding Balance', value: formatKes(outstandingKes) },
              { label: 'Open Support Tickets', value: String(tickets.filter((t) => t.status !== 'Closed' && t.status !== 'Resolved').length) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200/80 rounded-[22px] p-5 shadow-sm">
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-mono font-semibold text-[#080808] tabular-nums mt-1.5">
                  {loading ? '—' : kpi.value}
                </p>
              </div>
            ))}
          </div>

          <CustomerAnnouncementsBanner announcements={announcements} />

          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#080808]">Recent Shipments &amp; Bookings</h2>
              <button type="button" onClick={() => setTab('shipments')} className="text-xs font-semibold text-[#650F12] hover:underline">
                View all
              </button>
            </div>
            {shipments.length === 0 && bookings.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">
                No shipments or bookings linked to your account yet. Submit your first cargo booking or claim an eligible guest booking inside My Bookings.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Tracking Ref</th>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Cargo</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shipments.slice(0, 5).map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono font-semibold text-[#650F12]">{s.trackingNumber}</td>
                        <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                        <td className="px-5 py-3 text-slate-600">{s.cargoCategory}</td>
                        <td className="px-5 py-3"><StatusText value={s.status} /></td>
                      </tr>
                    ))}
                    {bookings
                      .filter((b) => !b.shipmentId)
                      .slice(0, 5)
                      .map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-mono font-semibold text-slate-800">{b.trackingNumber}</td>
                          <td className="px-5 py-3">{b.originCity} → {b.destinationCity}</td>
                          <td className="px-5 py-3 text-slate-600">{b.cargoCategory}</td>
                          <td className="px-5 py-3"><StatusText value={b.status} /></td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'book' && (
        <BookingForm
          customerUid={account.uid}
          defaultSenderName={account.displayName}
          defaultSenderEmail={account.email}
          defaultSenderPhone={phone || account.phone || ''}
          routes={routes}
          onSubmitted={() => void loadData()}
        />
      )}

      {tab === 'bookings' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              setFeedback(null);
              if (!firebaseUser?.emailVerified || !firebaseUser.email) {
                setError('Verify your email address first before claiming a guest booking.');
                return;
              }
              setClaimBusy(true);
              try {
                const res = await claimGuestBooking(account.uid, firebaseUser.email, claimRef, claimTrack);
                setFeedback(
                  `Booking ${res.bookingRef} (${res.trackingNumber}) is now linked to your account${
                    res.linkedShipment ? ' along with its active shipment' : ''
                  }.`
                );
                setClaimRef('');
                setClaimTrack('');
                await loadData();
              } catch (err) {
                setError(getFriendlyErrorMessage(err));
              } finally {
                setClaimBusy(false);
              }
            }}
            className="bg-white border border-[#D4AF37]/35 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#380808] text-[#F4D58A] flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#080808]">Claim a Guest Booking</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Submitted a booking before creating your account? Enter both references below. Only unclaimed bookings matching your verified email ({account.email}) can be linked.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Booking Ref (e.g. KCB-…)"
                value={claimRef}
                onChange={(e) => setClaimRef(e.target.value.toUpperCase())}
                className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono"
              />
              <input
                required
                placeholder="Tracking No. (e.g. KCC-…)"
                value={claimTrack}
                onChange={(e) => setClaimTrack(e.target.value.toUpperCase())}
                className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono"
              />
              <button
                type="submit"
                disabled={claimBusy}
                className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] border border-[#D4AF37]/40 disabled:opacity-60 text-[#F4D58A] text-sm font-semibold rounded-[14px]"
              >
                {claimBusy ? 'Verifying…' : 'Link Booking'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#080808]">My Bookings ({bookings.length})</h2>
              <button type="button" onClick={() => setTab('book')} className="text-xs font-semibold text-[#650F12] hover:underline">
                + New booking
              </button>
            </div>
            {bookings.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No bookings linked to your account yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Booking Ref</th>
                      <th className="px-5 py-3">Tracking</th>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Weight</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Document</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono font-semibold text-[#080808]">{b.bookingRef}</td>
                        <td className="px-5 py-3 font-mono text-[#650F12]">{b.trackingNumber}</td>
                        <td className="px-5 py-3">{b.originCity} → {b.destinationCity}</td>
                        <td className="px-5 py-3 font-mono tabular-nums">{b.weightKg} kg</td>
                        <td className="px-5 py-3"><StatusText value={b.status} /></td>
                        <td className="px-5 py-3">
                          {b.documentUrl ? (
                            <button
                              type="button"
                              onClick={() => void openProtectedFile(b.documentUrl!)}
                              className="text-xs font-semibold text-[#650F12] hover:underline"
                            >
                              View doc
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'shipments' && (
        <div className="space-y-6">
          {selectedShipment ? (
            <div className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedShipment(null)}
                    className="text-xs font-semibold text-[#650F12] hover:underline mb-2 block"
                  >
                    ← Back to shipments
                  </button>
                  <h2 className="text-2xl font-mono font-semibold text-[#080808]">
                    {selectedShipment.trackingNumber}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    <StatusText value={selectedShipment.status} /> · {selectedShipment.originCity}, {selectedShipment.originCountry} → {selectedShipment.destinationCity}, {selectedShipment.destinationCountry}
                  </p>
                </div>
                <div className="p-2.5 border border-slate-200 rounded-[16px]">
                  <QRCodeSVG value={selectedShipment.trackingNumber} size={84} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Cargo</p>
                  <p className="font-medium mt-0.5">{selectedShipment.cargoDescription}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Weight / Qty</p>
                  <p className="font-mono tabular-nums mt-0.5">{selectedShipment.weightKg} kg · {selectedShipment.quantity} pcs</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Shipping Charge</p>
                  <p className="font-mono font-semibold tabular-nums mt-0.5">{formatKes(selectedShipment.shippingChargeKes)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Payment</p>
                  <p className="mt-0.5"><StatusText value={selectedShipment.paymentStatus} /></p>
                </div>
              </div>

              {selectedShipment.proofOfDeliveryUrl && (
                <div className="pt-3 border-t border-slate-200 text-sm">
                  <button
                    type="button"
                    onClick={() => void openProtectedFile(selectedShipment.proofOfDeliveryUrl!)}
                    className="text-[#650F12] font-semibold hover:underline"
                  >
                    View Proof of Delivery document
                  </button>
                </div>
              )}

              {selectedShipment.status === 'Delivered' && (
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-slate-700">
                    Confirm that you have received this consignment in good order.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await customerConfirmDelivery(selectedShipment);
                      setFeedback(`Delivery confirmed for ${selectedShipment.trackingNumber}.`);
                      setSelectedShipment(null);
                      await loadData();
                    }}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-[14px] inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm delivery</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#080808]">Confirmed Shipments ({shipments.length})</h2>
              </div>
              {shipments.length === 0 ? (
                <div className="p-8 text-sm text-slate-600">No confirmed shipments yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-5 py-3">Tracking</th>
                        <th className="px-5 py-3">Route</th>
                        <th className="px-5 py-3">Receiver</th>
                        <th className="px-5 py-3 text-right">Charge (KES)</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shipments.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-mono font-semibold text-[#080808]">{s.trackingNumber}</td>
                          <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                          <td className="px-5 py-3 text-slate-600">{s.receiverName}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(s.shippingChargeKes)}</td>
                          <td className="px-5 py-3"><StatusText value={s.status} /></td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedShipment(s)}
                              className="text-xs font-semibold text-[#650F12] hover:underline"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'track' && <TrackingLookup />}

      {tab === 'invoices' && (
        <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#080808]">Invoices</h2>
            <button type="button" onClick={() => window.print()} className="text-xs font-semibold text-[#650F12] hover:underline inline-flex items-center gap-1.5 no-print">
              <Printer className="w-3.5 h-3.5" />
              Print statement
            </button>
          </div>
          {invoices.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No invoices issued to your account yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Invoice</th>
                    <th className="px-5 py-3">Tracking</th>
                    <th className="px-5 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Paid</th>
                    <th className="px-5 py-3 text-right">Balance</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="px-5 py-3 font-mono text-slate-600">{inv.trackingNumber || '—'}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(inv.totalKes)}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(inv.paidKes)}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">{formatKes(inv.balanceKes)}</td>
                      <td className="px-5 py-3"><StatusText value={inv.status} /></td>
                      <td className="px-5 py-3 text-right no-print">
                        {inv.balanceKes > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayInvoice(inv);
                              setPayAmount(String(inv.balanceKes));
                              setTab('payments');
                            }}
                            className="text-xs font-semibold text-[#650F12] hover:underline"
                          >
                            Submit payment ref
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await recordPayment(account, {
                  invoice: payInvoice || undefined,
                  customerUid: account.uid,
                  customerName: account.displayName,
                  amountKes: Number(payAmount),
                  method: payMethod,
                  referenceCode: payRef,
                  receiptUrl: payReceipt?.fileUrl || undefined,
                  autoVerify: false,
                });
                setFeedback('Payment reference submitted for Finance verification. Invoices update only after confirmation.');
                setPayRef('');
                setPayAmount('');
                setPayInvoice(null);
                setPayReceipt(null);
                await loadData();
              } catch (err) {
                setError(getFriendlyErrorMessage(err));
              }
            }}
            className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-sm font-bold text-[#080808]">Submit payment reference for verification</h2>
            <p className="text-xs text-slate-600">
              All submitted payments enter Pending Verification until confirmed by Kirenga Finance against bank or M-Pesa statements.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice</label>
                <select
                  value={payInvoice?.id || ''}
                  onChange={(e) => setPayInvoice(invoices.find((i) => i.id === e.target.value) || null)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white"
                >
                  <option value="">General account</option>
                  {invoices.map((i) => (
                    <option key={i.id} value={i.id}>{i.invoiceNumber} ({formatKes(i.balanceKes)})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as Payment['method'])}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white"
                >
                  <option value="mpesa_daraja">M-Pesa</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="cash">Cash Deposit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (KES)</label>
                <input required type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction reference *</label>
                <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. M-Pesa / Bank ref" className="w-full px-3 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              </div>
            </div>
            <FileUploader
              category="invoice_receipt"
              label="Payment receipt / proof (optional)"
              helperText="Attach M-Pesa confirmation screenshot or bank deposit slip (PNG, JPG, WEBP, PDF)."
              accept="image/png,image/jpeg,image/webp,application/pdf"
              maxMb={8}
              dark={false}
              compact
              currentUrl={payReceipt?.fileUrl}
              currentFileId={payReceipt?.id}
              currentFileName={payReceipt?.fileName}
              entityType="payment"
              onUploaded={(meta) =>
                setPayReceipt({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
              }
              onDeleted={() => setPayReceipt(null)}
            />
            <button type="submit" className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-sm font-semibold rounded-[14px]">
              Submit for verification
            </button>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-[#080808]">Payment Records ({payments.length})</h2>
            </div>
            {payments.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No payment transactions recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Invoice</th>
                      <th className="px-5 py-3">Method</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3 font-mono font-semibold">{p.referenceCode}</td>
                        <td className="px-5 py-3 font-mono text-slate-600">{p.invoiceNumber || '—'}</td>
                        <td className="px-5 py-3 capitalize">{p.method.replace('_', ' ')}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(p.amountKes)}</td>
                        <td className="px-5 py-3"><StatusText value={p.status.replace('_', ' ')} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'receipts' && (
        <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#080808]">Authorized Receipts ({verifiedPayments.length})</h2>
              <p className="text-xs text-slate-500 mt-0.5">Only Finance-verified payments appear as official receipts.</p>
            </div>
            <button type="button" onClick={() => window.print()} className="text-xs font-semibold text-[#650F12] hover:underline inline-flex items-center gap-1.5 no-print">
              <Printer className="w-3.5 h-3.5" />
              Print receipts
            </button>
          </div>
          {verifiedPayments.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No verified payment receipts yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {verifiedPayments.map((p) => (
                <div key={p.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      Ref: <span className="font-semibold text-[#080808]">{p.referenceCode}</span>
                      {p.invoiceNumber ? ` · Invoice ${p.invoiceNumber}` : ''}
                    </p>
                    <p className="text-lg font-mono font-bold text-[#080808] mt-0.5">{formatKes(p.amountKes)}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      {p.method.replace('_', ' ')} · Verified {formatTimestamp(p.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {p.receiptUrl && (
                      <button
                        type="button"
                        onClick={() => void openProtectedFile(p.receiptUrl!)}
                        className="px-3.5 py-2 rounded-[14px] border border-slate-300 text-xs font-semibold text-[#080808] hover:border-[#D4AF37]"
                      >
                        Download proof
                      </button>
                    )}
                    <StatusText value="Verified" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'confirmations' && (
        <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="text-sm font-bold text-[#080808]">Delivery Confirmations ({deliveryQueue.length})</h2>
            <p className="text-xs text-slate-500 mt-0.5">Review proof of delivery documents and confirm receipt of delivered cargo.</p>
          </div>
          {deliveryQueue.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No delivered consignments awaiting or holding confirmation yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {deliveryQueue.map((s) => (
                <div key={s.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-mono font-bold text-[#080808]">{s.trackingNumber}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {s.originCity} → {s.destinationCity} · Receiver: {s.receiverName}
                    </p>
                    <div className="mt-1.5"><StatusText value={s.status} /></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {s.proofOfDeliveryUrl && (
                      <button
                        type="button"
                        onClick={() => void openProtectedFile(s.proofOfDeliveryUrl!)}
                        className="px-3.5 py-2 rounded-[14px] border border-slate-300 text-xs font-semibold text-[#650F12] hover:border-[#D4AF37]"
                      >
                        View POD
                      </button>
                    )}
                    {s.status === 'Delivered' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await customerConfirmDelivery(s);
                            setFeedback(`Delivery confirmed for ${s.trackingNumber}.`);
                            await loadData();
                          } catch (err) {
                            setError(getFriendlyErrorMessage(err));
                          }
                        }}
                        className="px-4 py-2 rounded-[14px] bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm Receipt
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-[22px] p-6 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-[#080808]">Upload Supporting Document</h2>
            <p className="text-xs text-slate-600">
              Store packing lists, commercial invoices, customs declarations, or cargo paperwork securely via Vercel Blob.
            </p>
            <FileUploader
              category="booking_doc"
              label="Add cargo supporting document"
              helperText="PDF, PNG, JPG, or WEBP up to 10 MB."
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              maxMb={10}
              dark={false}
              compact
              entityType="customer_doc"
              entityId={account.uid}
              onUploaded={async () => {
                setFeedback('Document uploaded to your supporting documents library.');
                await loadData();
              }}
            />
          </div>

          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-bold text-[#080808]">My Uploaded Documents ({files.length})</h2>
            </div>
            {files.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No documents uploaded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {files.map((f) => (
                  <div key={f.id} className="p-4 px-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#080808] truncate">{f.fileName}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {f.category.replace('_', ' ')} · {(f.fileSize / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void openProtectedFile(f.fileUrl)}
                        className="text-xs font-semibold text-[#650F12] hover:underline"
                      >
                        Open
                      </button>
                      {f.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteUploadedFile(f.id!);
                              setFeedback(`Removed ${f.fileName}.`);
                              await loadData();
                            } catch (err) {
                              setError(getFriendlyErrorMessage(err));
                            }
                          }}
                          className="text-slate-400 hover:text-red-700"
                          aria-label={`Delete ${f.fileName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const refNum = await createSupportTicket({
                  customerUid: account.uid,
                  customerName: account.displayName,
                  customerEmail: account.email,
                  subject: ticketSubject,
                  message: ticketMsg,
                  trackingNumber: ticketTrack || undefined,
                  attachmentUrl: ticketAttachment?.fileUrl || undefined,
                });
                setFeedback(`Support ticket ${refNum} opened.`);
                setTicketSubject('');
                setTicketMsg('');
                setTicketTrack('');
                setTicketAttachment(null);
                await loadData();
              } catch (err) {
                setError(getFriendlyErrorMessage(err));
              }
            }}
            className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-sm font-bold text-[#080808]">Open a support ticket</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input required placeholder="Subject" value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Tracking number (optional)" value={ticketTrack} onChange={(e) => setTicketTrack(e.target.value.toUpperCase())} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
            </div>
            <textarea required rows={3} placeholder="Describe your enquiry or delivery concern" value={ticketMsg} onChange={(e) => setTicketMsg(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            <FileUploader
              category="support_attachment"
              label="Attachment (optional)"
              helperText="Upload relevant photos, receipts, or shipping documents (PNG, JPG, WEBP, PDF)."
              accept="image/png,image/jpeg,image/webp,application/pdf"
              maxMb={8}
              dark={false}
              compact
              currentUrl={ticketAttachment?.fileUrl}
              currentFileId={ticketAttachment?.id}
              currentFileName={ticketAttachment?.fileName}
              entityType="support_ticket"
              onUploaded={(meta) =>
                setTicketAttachment({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
              }
              onDeleted={() => setTicketAttachment(null)}
            />
            <button type="submit" className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-sm font-semibold rounded-[14px]">
              Submit ticket
            </button>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] divide-y divide-slate-100 shadow-sm">
            {tickets.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No support tickets opened yet.</div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">{t.ticketNumber} {t.trackingNumber ? `· ${t.trackingNumber}` : ''}</p>
                    <h3 className="text-sm font-bold text-[#080808] mt-0.5">{t.subject}</h3>
                    <p className="text-sm text-slate-600 mt-1">{t.message}</p>
                  </div>
                  <StatusText value={t.status} />
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="bg-white border border-slate-200/80 rounded-[22px] divide-y divide-slate-100 shadow-sm">
          {notifications.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`p-5 flex items-start justify-between gap-4 ${n.read ? 'opacity-70' : ''}`}>
                <div>
                  <p className="text-sm font-semibold text-[#080808]">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">{formatTimestamp(n.createdAt)}</p>
                </div>
                {!n.read && n.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markNotificationRead(n.id!);
                      await loadData();
                    }}
                    className="text-xs font-semibold text-[#650F12] hover:underline whitespace-nowrap"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const combinedName = `${firstName.trim()} ${lastName.trim()}`.trim() || account.displayName;
              await updateOwnProfile(account.uid, {
                displayName: combinedName,
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                phone,
                companyName,
                country,
                city,
                address,
                notificationPreferences: notifPrefs,
                marketingConsent: Boolean(notifPrefs.marketing),
              });
              await refreshAccount();
              await loadData();
              setFeedback('Your profile and notification preferences have been saved.');
            } catch (err) {
              setError(getFriendlyErrorMessage(err));
            }
          }}
          className="bg-white border border-slate-200/80 rounded-[22px] p-6 sm:p-7 max-w-2xl space-y-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <h2 className="font-brand text-lg font-bold text-[#080808]">My Profile</h2>
            {customerProfile?.customerId && (
              <span className="px-3 py-1 rounded-full bg-[#F6F5F2] border border-slate-200 text-xs font-mono font-semibold text-[#650F12]">
                {customerProfile.customerId}
              </span>
            )}
          </div>

          <FileUploader
            category="profile_photo"
            label="Profile photograph"
            helperText="Square image recommended (PNG, JPG, WEBP, GIF). Stored via Vercel Blob."
            accept="image/png,image/jpeg,image/webp,image/gif"
            maxMb={4}
            dark={false}
            compact
            previewShape="circle"
            currentUrl={profilePhotoUrl}
            entityType="user"
            entityId={account.uid}
            onUploaded={async (meta) => {
              setProfilePhotoUrl(meta.fileUrl);
              await saveUserPhotoUrl(account.uid, meta.fileUrl);
              await refreshAccount();
              setFeedback('Profile photo updated.');
            }}
            onDeleted={async () => {
              setProfilePhotoUrl('');
              await saveUserPhotoUrl(account.uid, '');
              await refreshAccount();
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email address (read-only)</label>
              <input disabled value={account.email} className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-[14px] text-sm font-mono text-slate-600" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">First name</label>
              <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Last name</label>
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company name (optional)</label>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
              <select value={country} onChange={(e) => setCountry(e.target.value as OperatingCountry)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {OPERATING_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Residential or business address</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#650F12]">Notification Preferences</h3>
            {[
              { key: 'emailUpdates' as const, label: 'Booking confirmation & account updates' },
              { key: 'shipmentAlerts' as const, label: 'Shipment milestone & delivery notifications' },
              { key: 'invoiceAlerts' as const, label: 'Invoice & payment verification notifications' },
              { key: 'marketing' as const, label: 'Optional route updates & newsletter emails' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(notifPrefs[item.key])}
                  onChange={(e) => setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                  className="rounded border-slate-300 text-[#650F12] focus:ring-[#D4AF37]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <button type="submit" className="px-6 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-sm font-bold rounded-[14px]">
            Save profile
          </button>
        </form>
      )}

      {tab === 'security' && (
        <div className="space-y-6 max-w-2xl">
          <div className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm">
            <h2 className="font-brand text-lg font-bold text-[#080808]">Account &amp; Verification Status</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-[16px] bg-[#F6F5F2] border border-slate-200/80">
                <p className="text-xs text-slate-500">Email Verification</p>
                <p className="font-semibold mt-1 text-[#080808]">
                  {firebaseUser?.emailVerified ? 'Verified' : 'Pending Verification'}
                </p>
              </div>
              <div className="p-4 rounded-[16px] bg-[#F6F5F2] border border-slate-200/80">
                <p className="text-xs text-slate-500">Account Status</p>
                <p className="mt-1"><StatusText value={account.status} /></p>
              </div>
              <div className="p-4 rounded-[16px] bg-[#F6F5F2] border border-slate-200/80">
                <p className="text-xs text-slate-500">Account Role (protected)</p>
                <p className="font-mono text-xs font-semibold uppercase mt-1 text-[#650F12]">customer</p>
              </div>
              <div className="p-4 rounded-[16px] bg-[#F6F5F2] border border-slate-200/80">
                <p className="text-xs text-slate-500">Member Since</p>
                <p className="font-mono text-xs mt-1 text-slate-700">{formatTimestamp(account.createdAt)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-2">
              {!firebaseUser?.emailVerified && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await resendVerificationEmail();
                      setFeedback('Verification email sent. Check your inbox.');
                    } catch (err) {
                      setError(getFriendlyErrorMessage(err));
                    }
                  }}
                  className="px-4 py-2 rounded-[14px] bg-[#380808] text-[#F4D58A] text-xs font-semibold"
                >
                  Resend verification email
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await requestPasswordReset(account.email);
                    setFeedback('Password recovery email sent to your registered address.');
                  } catch (err) {
                    setError(getFriendlyErrorMessage(err));
                  }
                }}
                className="px-4 py-2 rounded-[14px] border border-slate-300 text-[#080808] hover:border-[#D4AF37] text-xs font-semibold"
              >
                Send password reset link
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 rounded-[14px] border border-[#650F12]/30 text-[#650F12] hover:bg-[#FDF4F4] text-xs font-semibold"
              >
                Sign out securely
              </button>
            </div>
          </div>

          {isPasswordProvider && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setFeedback(null);
                if (newPwd.length < 8) {
                  setError('New password must be at least 8 characters long.');
                  return;
                }
                if (newPwd !== confirmNewPwd) {
                  setError('New passwords do not match.');
                  return;
                }
                setSecBusy(true);
                try {
                  await changeOwnPassword(curPwd, newPwd);
                  setCurPwd('');
                  setNewPwd('');
                  setConfirmNewPwd('');
                  setFeedback('Password updated successfully.');
                } catch (err) {
                  setError(getFriendlyErrorMessage(err));
                } finally {
                  setSecBusy(false);
                }
              }}
              className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#080808] inline-flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#650F12]" />
                  Change Password
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSecPwd((v) => !v)}
                  className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1"
                >
                  {showSecPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showSecPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="space-y-3">
                <input
                  required
                  type={showSecPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Current password"
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm"
                />
                <input
                  required
                  type={showSecPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="New password (min 8 characters)"
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm"
                />
                <input
                  required
                  type={showSecPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Confirm new password"
                  value={confirmNewPwd}
                  onChange={(e) => setConfirmNewPwd(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={secBusy}
                className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] disabled:opacity-60 text-[#F4D58A] text-sm font-semibold rounded-[14px]"
              >
                {secBusy ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}
        </div>
      )}
    </DashboardShell>
  );
};
