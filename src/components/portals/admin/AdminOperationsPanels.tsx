import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, Search } from 'lucide-react';
import {
  downloadCsv,
  formatKes,
  formatTimestamp,
  SHIPMENT_STATUSES,
} from '../../../lib/constants';
import {
  addShipmentPhotoUrl,
  assignShipmentResources,
  convertBookingToShipment,
  rejectBooking,
  updateShipmentStatus,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import { FileUploader } from '../../shared/FileUploader';
import type {
  AuditLog,
  CargoBooking,
  CustomerProfile,
  Driver,
  Expense,
  Invoice,
  Payment,
  Shipment,
  ShipmentStatus,
  SupportTicket,
  UserAccount,
  Vehicle,
} from '../../../types';
import { StatusText } from '../../shared/StatusText';

type DateRangeKey = 'all' | 'today' | 'week' | 'month' | 'year';

function toMillis(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const d = Date.parse(ts);
    return Number.isNaN(d) ? null : d;
  }
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return null;
}

function inDateRange(ts: unknown, range: DateRangeKey): boolean {
  if (range === 'all') return true;
  const ms = toMillis(ts);
  if (ms === null) return true;
  const now = new Date();
  const start = new Date(now);
  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (range === 'week') {
    start.setDate(now.getDate() - 7);
  } else if (range === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else if (range === 'year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  }
  return ms >= start.getTime();
}

interface OverviewProps {
  shipments: Shipment[];
  bookings: CargoBooking[];
  vehicles: Vehicle[];
  drivers?: Driver[];
  users?: UserAccount[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  tickets: SupportTicket[];
  auditLogs?: AuditLog[];
  onNavigate: (tab: string) => void;
}

export const AdminOverviewPanel: React.FC<OverviewProps> = ({
  shipments,
  bookings,
  vehicles,
  drivers = [],
  users = [],
  invoices,
  payments,
  expenses,
  tickets,
  auditLogs = [],
  onNavigate,
}) => {
  const [range, setRange] = useState<DateRangeKey>('all');

  const rShipments = shipments.filter((s) => inDateRange(s.createdAt, range));
  const rBookings = bookings.filter((b) => inDateRange(b.createdAt, range));
  const rInvoices = invoices.filter((i) => inDateRange(i.createdAt, range));
  const rPayments = payments.filter((p) => inDateRange(p.createdAt, range));
  const rExpenses = expenses.filter((e) => inDateRange(e.createdAt, range));

  const invoicedKes = rInvoices.reduce((sum, i) => sum + (Number(i.totalKes) || 0), 0);
  const verifiedRevenueKes = rPayments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + (Number(p.amountKes) || 0), 0);
  const outstandingKes = rInvoices.reduce((sum, i) => sum + (Number(i.balanceKes) || 0), 0);
  const totalExpensesKes = rExpenses.reduce((sum, e) => sum + (Number(e.amountKes) || 0), 0);

  const pendingBookings = rBookings.filter((b) => b.status === 'Booking Received');
  const activeShipments = rShipments.filter((s) => !['Delivered', 'Cancelled'].includes(s.status));
  const inTransitCount = rShipments.filter((s) =>
    ['Dispatched', 'In Transit', 'Out for Delivery', 'In Customs Clearance'].includes(s.status)
  ).length;
  const completedCount = rShipments.filter((s) => s.status === 'Delivered').length;
  const holdCount = rShipments.filter((s) => s.status === 'On Hold' || s.status === 'Cancelled').length;
  const openTickets = tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length;
  const customerCount = users.filter((u) => u.role === 'customer').length;
  const staffCount = users.filter((u) => ['staff', 'driver', 'admin', 'super_admin'].includes(u.role)).length;
  const availableVehicles = vehicles.filter((v) => v.status === 'Available').length;
  const assignedVehicles = vehicles.filter((v) => v.status === 'Assigned' || v.status === 'On Route').length;

  const ranges: { id: DateRangeKey; label: string }[] = [
    { id: 'all', label: 'All Time' },
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
    { id: 'year', label: 'This Year' },
  ];

  const metrics = [
    { label: 'Total Customers', value: String(customerCount), sub: `${staffCount} staff & admin accounts`, target: 'customers' },
    { label: 'Bookings Received', value: String(rBookings.length), sub: `${pendingBookings.length} pending approval`, target: 'bookings' },
    { label: 'Active Shipments', value: String(activeShipments.length), sub: `${inTransitCount} in transit · ${completedCount} delivered`, target: 'shipments' },
    { label: 'On Hold / Delayed', value: String(holdCount), sub: `${openTickets} open support tickets`, target: 'shipments' },
    { label: 'Fleet Readiness', value: `${availableVehicles}/${vehicles.length}`, sub: `${assignedVehicles} assigned · ${drivers.length} drivers`, target: 'fleet' },
    { label: 'Invoiced Revenue', value: formatKes(invoicedKes), sub: `${rInvoices.length} issued invoices`, target: 'invoices' },
    { label: 'Payments Received', value: formatKes(verifiedRevenueKes), sub: 'Verified payments only', target: 'finance' },
    { label: 'Outstanding Balances', value: formatKes(outstandingKes), sub: `Expenses: ${formatKes(totalExpensesKes)}`, target: 'finance' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#080808] via-[#1B080A] to-[#0B1424] border border-[#D4AF37]/30 rounded-[24px] p-6 text-white shadow-[0_18px_42px_-18px_rgba(8,8,8,0.45)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
            Executive Command Overview
          </p>
          <h2 className="font-brand text-xl sm:text-2xl font-bold text-white mt-1">
            Live Operations &amp; Financial Control
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 bg-white/5 border border-white/10 rounded-full p-1">
          {ranges.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                range === r.id
                  ? 'bg-[#D4AF37] text-[#080808] shadow-sm'
                  : 'text-slate-300 hover:text-[#F4D58A]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => onNavigate(m.target)}
            className="bg-white border border-slate-200/80 hover:border-[#D4AF37] rounded-[22px] p-5 text-left shadow-[0_10px_28px_-14px_rgba(8,8,8,0.1)] hover:shadow-[0_14px_34px_-14px_rgba(212,175,55,0.28)] transition-all"
          >
            <p className="text-xs font-medium text-slate-500">{m.label}</p>
            <p className="text-2xl font-mono font-semibold text-[#080808] tabular-nums mt-2">
              {m.value}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">{m.sub}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200/80 rounded-[22px] shadow-[0_10px_28px_-14px_rgba(8,8,8,0.1)] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#080808]">Latest Shipments</h2>
            <button
              type="button"
              onClick={() => onNavigate('shipments')}
              className="px-3.5 py-1.5 rounded-full bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-semibold"
            >
              Manage all
            </button>
          </div>
          {rShipments.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">
              No shipments exist for this period yet. Approve an incoming booking or submit one from the public website to populate live operations data.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Tracking</th>
                    <th className="px-5 py-3">Route</th>
                    <th className="px-5 py-3 text-right">Charge</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rShipments.slice(0, 7).map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono font-semibold text-[#080808]">{s.trackingNumber}</td>
                      <td className="px-5 py-3 text-xs">{s.originCity} → {s.destinationCity}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-xs">{formatKes(s.shippingChargeKes)}</td>
                      <td className="px-5 py-3"><StatusText value={s.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-[0_10px_28px_-14px_rgba(8,8,8,0.1)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#080808]">Pending Approvals ({pendingBookings.length})</h2>
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="text-xs font-semibold text-[#650F12] hover:underline"
              >
                Review queue
              </button>
            </div>
            {pendingBookings.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">All incoming bookings have been reviewed.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingBookings.slice(0, 4).map((b) => (
                  <div key={b.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-[#080808]">{b.bookingRef}</p>
                      <p className="text-xs text-slate-600 truncate">
                        {b.senderName} · {b.originCity} → {b.destinationCity}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 shrink-0">{b.weightKg} kg</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-[0_10px_28px_-14px_rgba(8,8,8,0.1)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#080808]">Recent Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-xs font-semibold text-[#650F12] hover:underline"
              >
                Audit trail
              </button>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">No audit events recorded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditLogs.slice(0, 4).map((log) => (
                  <div key={log.id} className="px-6 py-3">
                    <p className="text-xs font-semibold text-[#080808]">{log.summary}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {log.actorEmail} · {formatTimestamp(log.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface BookingsPanelProps {
  actor: UserAccount;
  bookings: CargoBooking[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
  onEmailCustomer?: (booking: CargoBooking) => void;
}

export const AdminBookingsPanel: React.FC<BookingsPanelProps> = ({
  actor,
  bookings,
  onChanged,
  onNotify,
  onEmailCustomer,
}) => {
  const [selected, setSelected] = useState<CargoBooking | null>(null);
  const [rejectTarget, setRejectTarget] = useState<CargoBooking | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [chargeKes, setChargeKes] = useState('');
  const [etaDate, setEtaDate] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = bookings.filter((b) =>
    `${b.bookingRef} ${b.trackingNumber} ${b.senderName} ${b.originCity} ${b.destinationCity}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bookings…"
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-full text-sm shadow-sm focus:outline-none focus:border-[#D4AF37]"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'kirenga-bookings.csv',
              filtered.map((b) => ({
                BookingRef: b.bookingRef,
                TrackingNumber: b.trackingNumber,
                Sender: b.senderName,
                Origin: `${b.originCity}, ${b.originCountry}`,
                Destination: `${b.destinationCity}, ${b.destinationCountry}`,
                WeightKg: b.weightKg,
                Status: b.status,
              }))
            )
          }
          className="px-4 py-2.5 bg-white border border-slate-200 rounded-[16px] text-xs font-semibold text-[#080808] inline-flex items-center gap-1.5 hover:border-[#D4AF37] shadow-sm"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {selected && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await convertBookingToShipment(actor, selected, Number(chargeKes), etaDate || undefined);
              onNotify(`Confirmed booking ${selected.bookingRef}, created shipment and issued KES invoice.`);
              setSelected(null);
              setChargeKes('');
              setEtaDate('');
              await onChanged();
            } catch (err) {
              onNotify(getFriendlyErrorMessage(err), true);
            } finally {
              setBusy(false);
            }
          }}
          className="bg-white border border-[#D4AF37]/40 rounded-[22px] shadow-[0_12px_32px_-14px_rgba(8,8,8,0.12)] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#080808]">
              Approve Booking {selected.bookingRef} ({selected.trackingNumber})
            </h3>
            <button type="button" onClick={() => setSelected(null)} className="text-xs text-slate-500 hover:underline">
              Cancel
            </button>
          </div>
          <p className="text-xs text-slate-600">
            {selected.senderName} → {selected.receiverName} · {selected.originCity} to {selected.destinationCity} · {selected.weightKg} kg ({selected.cargoCategory})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Confirmed Shipping Charge (KES) *</label>
              <input required type="number" min="0" value={chargeKes} onChange={(e) => setChargeKes(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-[15px] text-sm font-mono tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Delivery Date</label>
              <input type="date" value={etaDate} onChange={(e) => setEtaDate(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-[15px] text-sm" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-sm font-bold rounded-[16px]">
            {busy ? 'Confirming…' : 'Confirm booking & issue KES invoice'}
          </button>
        </form>
      )}

      {rejectTarget && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await rejectBooking(actor, rejectTarget, rejectReason.trim() || 'Rejected by operations');
              onNotify(`Booking ${rejectTarget.bookingRef} marked as Cancelled.`);
              setRejectTarget(null);
              setRejectReason('');
              await onChanged();
            } catch (err) {
              onNotify(getFriendlyErrorMessage(err), true);
            } finally {
              setBusy(false);
            }
          }}
          className="bg-[#FDF4F4] border border-[#650F12]/25 rounded-[22px] shadow-[0_12px_32px_-14px_rgba(101,15,18,0.16)] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#650F12]">
              Reject / Cancel Booking {rejectTarget.bookingRef}
            </h3>
            <button
              type="button"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
              }}
              className="text-xs text-slate-500 hover:underline"
            >
              Close
            </button>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for rejection / cancellation *</label>
            <input
              required
              placeholder="e.g., Restricted cargo, incomplete customs documentation, or customer request"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-[15px] text-sm"
            />
          </div>
          <button type="submit" disabled={busy} className="px-5 py-2.5 bg-[#650F12] hover:bg-[#380808] text-white text-xs font-bold rounded-[16px]">
            {busy ? 'Updating…' : 'Confirm rejection'}
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200/80 rounded-[22px] shadow-[0_10px_28px_-14px_rgba(8,8,8,0.1)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No bookings match your search.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3.5">Booking</th>
                  <th className="px-5 py-3.5">Tracking</th>
                  <th className="px-5 py-3.5">Sender</th>
                  <th className="px-5 py-3.5">Route</th>
                  <th className="px-5 py-3.5 text-right">Weight (kg)</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold">{b.bookingRef}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#0369A1]">{b.trackingNumber}</td>
                    <td className="px-5 py-3.5">{b.senderName}</td>
                    <td className="px-5 py-3.5">{b.originCity} → {b.destinationCity}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">{b.weightKg}</td>
                    <td className="px-5 py-3.5"><StatusText value={b.status} /></td>
                    <td className="px-5 py-3.5 text-right space-x-3 whitespace-nowrap">
                      {onEmailCustomer && b.senderEmail && (
                        <button
                          type="button"
                          onClick={() => onEmailCustomer(b)}
                          className="text-xs font-semibold text-slate-600 hover:text-[#080808] hover:underline"
                        >
                          Email
                        </button>
                      )}
                      {b.status === 'Booking Received' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(null);
                              setSelected(b);
                              setChargeKes(String(Math.round(b.weightKg * 50)));
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(null);
                              setRejectTarget(b);
                            }}
                            className="text-xs font-semibold text-[#650F12] hover:underline"
                          >
                            Reject
                          </button>
                        </>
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
  );
};

interface ShipmentsPanelProps {
  actor: UserAccount;
  shipments: Shipment[];
  vehicles: Vehicle[];
  drivers: Driver[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
  onEmailCustomer?: (shipment: Shipment) => void;
}

export const AdminShipmentsPanel: React.FC<ShipmentsPanelProps> = ({
  actor,
  shipments,
  vehicles,
  drivers,
  onChanged,
  onNotify,
  onEmailCustomer,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<Shipment | null>(null);
  const [nextStatus, setNextStatus] = useState<ShipmentStatus>('In Transit');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [podMeta, setPodMeta] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  const filtered = shipments.filter((s) => {
    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const matchesSearch = `${s.trackingNumber} ${s.senderName} ${s.receiverName} ${s.originCity} ${s.destinationCity}`
      .toLowerCase()
      .includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search shipments…"
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-md text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-md text-sm"
          >
            <option value="ALL">All statuses</option>
            {SHIPMENT_STATUSES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'kirenga-shipments.csv',
                filtered.map((s) => ({
                  TrackingNumber: s.trackingNumber,
                  Sender: s.senderName,
                  Receiver: s.receiverName,
                  Origin: `${s.originCity}, ${s.originCountry}`,
                  Destination: `${s.destinationCity}, ${s.destinationCountry}`,
                  WeightKg: s.weightKg,
                  ChargeKES: s.shippingChargeKes,
                  PaymentStatus: s.paymentStatus,
                  Status: s.status,
                  Vehicle: s.assignedVehiclePlate || '',
                  Driver: s.assignedDriverName || '',
                }))
              )
            }
            className="px-3.5 py-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {selected && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-mono font-semibold text-[#07111F]">{selected.trackingNumber}</h3>
              <p className="text-xs text-slate-600 mt-1">
                {selected.senderName} → {selected.receiverName} · {selected.originCity} → {selected.destinationCity}
              </p>
            </div>
            <div className="flex items-center gap-4">
              {onEmailCustomer && selected.senderEmail && (
                <button
                  type="button"
                  onClick={() => onEmailCustomer(selected)}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-md text-xs font-semibold text-[#0369A1] no-print"
                >
                  Email customer
                </button>
              )}
              <QRCodeSVG value={selected.trackingNumber} size={64} />
              <button type="button" onClick={() => setSelected(null)} className="text-xs text-slate-500 hover:underline no-print">
                Close
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Vehicle</label>
              <select
                value={selected.assignedVehicleId || ''}
                onChange={async (e) => {
                  const veh = vehicles.find((v) => v.id === e.target.value) || null;
                  await assignShipmentResources(actor, selected, veh, null);
                  onNotify(`Vehicle updated on ${selected.trackingNumber}.`);
                  await onChanged();
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Unassigned</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.registrationNumber} — {v.vehicleType} ({v.capacityTons}t)</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Driver</label>
              <select
                value={selected.assignedDriverId || ''}
                onChange={async (e) => {
                  const drv = drivers.find((d) => d.id === e.target.value) || null;
                  await assignShipmentResources(actor, selected, null, drv);
                  onNotify(`Driver updated on ${selected.trackingNumber}.`);
                  await onChanged();
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-white"
              >
                <option value="">Unassigned</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.fullName} ({d.licenseNumber})</option>
                ))}
              </select>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateShipmentStatus(
                  actor,
                  selected,
                  nextStatus,
                  location,
                  notes,
                  'operational_update',
                  podMeta?.fileUrl || undefined
                );
                onNotify(`Status updated to ${nextStatus} for ${selected.trackingNumber}.`);
                setSelected(null);
                setNotes('');
                setPodMeta(null);
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="pt-4 border-t border-slate-200 space-y-4 no-print"
          >
            <h4 className="text-xs font-bold text-[#07111F]">Record verified status milestone</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as ShipmentStatus)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm bg-white">
                {SHIPMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <input required placeholder="Verified location" value={location} onChange={(e) => setLocation(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Public checkpoint note" value={notes} onChange={(e) => setNotes(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FileUploader
                category="pod"
                label="Proof of Delivery (optional)"
                helperText="Signed delivery note or photo (PNG, JPG, WEBP, PDF)."
                accept="image/png,image/jpeg,image/webp,application/pdf"
                maxMb={10}
                dark={false}
                compact
                shipmentId={selected.id}
                entityType="shipment_pod"
                entityId={selected.id}
                currentUrl={podMeta?.fileUrl || selected.proofOfDeliveryUrl}
                currentFileId={podMeta?.id}
                currentFileName={podMeta?.fileName}
                onUploaded={(meta) =>
                  setPodMeta({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
                }
                onDeleted={() => setPodMeta(null)}
              />
              <FileUploader
                category="shipment_photo"
                label="Shipment condition photo (optional)"
                helperText="Attach loading, seal, or transit verification photos."
                accept="image/png,image/jpeg,image/webp,image/gif"
                maxMb={8}
                dark={false}
                compact
                shipmentId={selected.id}
                entityType="shipment_photo"
                entityId={selected.id}
                onUploaded={async (meta) => {
                  if (selected.id) {
                    await addShipmentPhotoUrl(actor, selected.id, meta.fileUrl);
                    onNotify(`Attached shipment photo to ${selected.trackingNumber}.`);
                    await onChanged();
                  }
                }}
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" className="px-5 py-2.5 bg-[#07111F] text-white text-sm font-semibold rounded-[14px]">
                Save update
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No shipments match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Tracking</th>
                  <th className="px-5 py-3">Route</th>
                  <th className="px-5 py-3">Dispatch</th>
                  <th className="px-5 py-3 text-right">Charge (KES)</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono font-semibold text-[#07111F]">{s.trackingNumber}</td>
                    <td className="px-5 py-3">{s.originCity} → {s.destinationCity}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {s.assignedVehiclePlate || '—'} · {s.assignedDriverName || '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(s.shippingChargeKes)}</td>
                    <td className="px-5 py-3"><StatusText value={s.paymentStatus} /></td>
                    <td className="px-5 py-3"><StatusText value={s.status} /></td>
                    <td className="px-5 py-3 text-right no-print">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(s);
                          setNextStatus(s.status);
                          setLocation(s.lastLocation || s.originCity);
                        }}
                        className="text-xs font-semibold text-[#0369A1] hover:underline"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminCustomersPanel: React.FC<{ customers: CustomerProfile[]; users: UserAccount[] }> = ({
  customers,
  users,
}) => {
  const customerUsers = users.filter((u) => u.role === 'customer');
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#07111F]">Customer Portal Accounts ({customerUsers.length})</h2>
        </div>
        {customerUsers.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No customer portal accounts registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {customerUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-5 py-3 font-medium">{u.displayName}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="px-5 py-3"><StatusText value={u.status} /></td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">{formatTimestamp(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {customers.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-[#07111F]">Customer Business Profiles ({customers.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Company</th>
                  <th className="px-5 py-3">Country</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3">{c.fullName}</td>
                    <td className="px-5 py-3 text-slate-600">{c.companyName || '—'}</td>
                    <td className="px-5 py-3">{c.country}</td>
                    <td className="px-5 py-3"><StatusText value={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
