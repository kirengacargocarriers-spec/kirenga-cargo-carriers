import React, { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bell,
  CheckCircle2,
  CreditCard,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  Package,
  PlusCircle,
  Search,
  User,
} from 'lucide-react';
import { updateOwnProfile, useAuth } from '../../contexts/AuthContext';
import { formatKes, formatTimestamp } from '../../lib/constants';
import {
  createSupportTicket,
  customerConfirmDelivery,
  fetchBookingsForCustomer,
  fetchInvoices,
  fetchNotifications,
  fetchPayments,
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
  Invoice,
  NotificationItem,
  Payment,
  Shipment,
  SupportTicket,
  UserAccount,
  WebsiteSettings,
} from '../../types';
import { BookingForm } from '../shared/BookingForm';
import { DashboardShell, type NavItem } from '../shared/DashboardShell';
import { FileUploader } from '../shared/FileUploader';
import { StatusText } from '../shared/StatusText';
import { TrackingLookup } from '../shared/TrackingLookup';

interface CustomerPortalProps {
  account: UserAccount;
  settings: WebsiteSettings;
  routes: CargoRoute[];
  onGoPublic: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Portal' },
  { id: 'book', label: 'Book Cargo', icon: PlusCircle, group: 'Portal' },
  { id: 'shipments', label: 'My Shipments', icon: Package, group: 'Portal' },
  { id: 'track', label: 'Track Shipment', icon: Search, group: 'Portal' },
  { id: 'invoices', label: 'Invoices & Receipts', icon: FileText, group: 'Billing' },
  { id: 'payments', label: 'Payments', icon: CreditCard, group: 'Billing' },
  { id: 'support', label: 'Support Tickets', icon: LifeBuoy, group: 'Account' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'profile', label: 'Profile Settings', icon: User, group: 'Account' },
];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({
  account,
  settings,
  routes,
  onGoPublic,
  onLogout,
}) => {
  const { refreshAccount } = useAuth();
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [bookings, setBookings] = useState<CargoBooking[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [selectedShipment, setSelectedShipment] = useState<Shipment | null>(null);
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<Payment['method']>('mpesa_daraja');
  const [payRef, setPayRef] = useState('');
  const [payReceipt, setPayReceipt] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  // Support ticket form
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');
  const [ticketTrack, setTicketTrack] = useState('');
  const [ticketAttachment, setTicketAttachment] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  // Profile form
  const [displayName, setDisplayName] = useState(account.displayName);
  const [phone, setPhone] = useState(account.phone || '');
  const [companyName, setCompanyName] = useState(account.companyName || '');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(account.photoUrl || '');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bk, sh, inv, pay, tkt, not] = await Promise.all([
        fetchBookingsForCustomer(account.uid),
        fetchShipmentsForCustomer(account.uid),
        fetchInvoices(account.uid),
        fetchPayments(account.uid),
        fetchTickets(account.uid),
        fetchNotifications(account.uid),
      ]);
      setBookings(bk);
      setShipments(sh);
      setInvoices(inv);
      setPayments(pay);
      setTickets(tkt);
      setNotifications(not);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [account.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const outstandingKes = invoices.reduce((sum, i) => sum + (Number(i.balanceKes) || 0), 0);
  const activeCount = shipments.filter(
    (s) => !['Delivered', 'Delivery Confirmed', 'Cancelled'].includes(s.status)
  ).length;

  return (
    <DashboardShell
      account={account}
      workspaceTitle="Customer Portal"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onSelectTab={(id) => {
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
          className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
        >
          Book cargo
        </button>
      }
    >
      {error && (
        <div className="mb-5 p-3.5 bg-red-50 border border-red-200 text-red-800 text-sm rounded-md">
          {error}
        </div>
      )}
      {feedback && (
        <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-md">
          {feedback}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Shipments', value: String(activeCount) },
              { label: 'Pending Bookings', value: String(bookings.filter((b) => b.status === 'Booking Received').length) },
              { label: 'Outstanding Balance', value: formatKes(outstandingKes) },
              { label: 'Open Support Tickets', value: String(tickets.filter((t) => t.status !== 'Closed' && t.status !== 'Resolved').length) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-5">
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1.5">
                  {loading ? '—' : kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#07111F]">Recent Shipments &amp; Bookings</h2>
              <button type="button" onClick={() => setTab('shipments')} className="text-xs font-semibold text-[#0369A1] hover:underline">
                View all
              </button>
            </div>
            {shipments.length === 0 && bookings.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">
                No shipments or bookings linked to your account yet. Submit your first cargo booking to receive a tracking number.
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
                  <tbody className="divide-y divide-slate-200">
                    {shipments.slice(0, 5).map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-mono font-semibold text-[#0369A1]">{s.trackingNumber}</td>
                        <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                        <td className="px-5 py-3 text-slate-600">{s.cargoCategory}</td>
                        <td className="px-5 py-3"><StatusText value={s.status} /></td>
                      </tr>
                    ))}
                    {bookings
                      .filter((b) => !b.shipmentId)
                      .slice(0, 5)
                      .map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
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
          defaultSenderPhone={account.phone || ''}
          routes={routes}
          onSubmitted={() => void loadData()}
        />
      )}

      {tab === 'shipments' && (
        <div className="space-y-6">
          {selectedShipment ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedShipment(null)}
                    className="text-xs font-semibold text-[#0369A1] hover:underline mb-2 block"
                  >
                    ← Back to shipments
                  </button>
                  <h2 className="text-2xl font-mono font-semibold text-[#07111F]">
                    {selectedShipment.trackingNumber}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    <StatusText value={selectedShipment.status} /> · {selectedShipment.originCity}, {selectedShipment.originCountry} → {selectedShipment.destinationCity}, {selectedShipment.destinationCountry}
                  </p>
                </div>
                <div className="p-2 border border-slate-200 rounded-md">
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
                  <a
                    href={selectedShipment.proofOfDeliveryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#0369A1] font-semibold hover:underline"
                  >
                    View Proof of Delivery document
                  </a>
                </div>
              )}

              {selectedShipment.status === 'Delivered' && (
                <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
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
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-md inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm delivery</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-[#07111F]">Confirmed Shipments ({shipments.length})</h2>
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
                    <tbody className="divide-y divide-slate-200">
                      {shipments.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3 font-mono font-semibold text-[#07111F]">{s.trackingNumber}</td>
                          <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                          <td className="px-5 py-3 text-slate-600">{s.receiverName}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(s.shippingChargeKes)}</td>
                          <td className="px-5 py-3"><StatusText value={s.status} /></td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedShipment(s)}
                              className="text-xs font-semibold text-[#0369A1] hover:underline"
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
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#07111F]">Invoices &amp; Receipts</h2>
            <button type="button" onClick={() => window.print()} className="text-xs font-semibold text-[#0369A1] hover:underline no-print">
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
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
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
                            className="text-xs font-semibold text-[#0369A1] hover:underline"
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
            className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#07111F]">Submit payment reference for verification</h2>
            <p className="text-xs text-slate-600">
              All submitted payments enter Pending Verification until confirmed by Kirenga Finance against bank or M-Pesa statements.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice</label>
                <select
                  value={payInvoice?.id || ''}
                  onChange={(e) => setPayInvoice(invoices.find((i) => i.id === e.target.value) || null)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
                >
                  <option value="mpesa_daraja">M-Pesa</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="card">Card</option>
                  <option value="cash">Cash Deposit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (KES)</label>
                <input required type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction reference *</label>
                <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="e.g. M-Pesa / Bank ref" className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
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
            <button type="submit" className="px-5 py-2.5 bg-[#07111F] hover:bg-[#0F213D] text-white text-sm font-semibold rounded-[14px]">
              Submit for verification
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-[#07111F]">Payment Records</h2>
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
                  <tbody className="divide-y divide-slate-200">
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
            className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#07111F]">Open a support ticket</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input required placeholder="Subject" value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Tracking number (optional)" value={ticketTrack} onChange={(e) => setTicketTrack(e.target.value.toUpperCase())} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm font-mono" />
            </div>
            <textarea required rows={3} placeholder="Describe your enquiry or delivery concern" value={ticketMsg} onChange={(e) => setTicketMsg(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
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
            <button type="submit" className="px-5 py-2.5 bg-[#07111F] hover:bg-[#0F213D] text-white text-sm font-semibold rounded-[14px]">
              Submit ticket
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            {tickets.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No support tickets opened yet.</div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">{t.ticketNumber} {t.trackingNumber ? `· ${t.trackingNumber}` : ''}</p>
                    <h3 className="text-sm font-bold text-[#07111F] mt-0.5">{t.subject}</h3>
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
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {notifications.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`p-5 flex items-start justify-between gap-4 ${n.read ? 'opacity-70' : ''}`}>
                <div>
                  <p className="text-sm font-semibold text-[#07111F]">{n.title}</p>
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
                    className="text-xs font-semibold text-[#0369A1] hover:underline whitespace-nowrap"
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
            try {
              await updateOwnProfile(account.uid, { displayName, phone, companyName });
              await refreshAccount();
              setFeedback('Profile updated.');
            } catch (err) {
              setError(getFriendlyErrorMessage(err));
            }
          }}
          className="bg-white border border-slate-200 rounded-[22px] p-6 max-w-xl space-y-4"
        >
          <h2 className="text-base font-bold text-[#07111F]">Personal Profile</h2>
          <FileUploader
            category="profile_photo"
            label="Profile photograph"
            helperText="Square image recommended (PNG, JPG, WEBP, GIF)."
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email (read-only)</label>
            <input disabled value={account.email} className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-[14px] text-sm font-mono text-slate-600" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Telephone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company name</label>
            <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
          </div>
          <button type="submit" className="px-5 py-2 bg-[#07111F] hover:bg-[#0F213D] text-white text-sm font-semibold rounded-md">
            Save profile
          </button>
        </form>
      )}
    </DashboardShell>
  );
};
