import React, { useState } from 'react';
import { Download, Printer, Warehouse } from 'lucide-react';
import {
  downloadCsv,
  formatKes,
  formatTimestamp,
  OPERATING_COUNTRIES,
} from '../../../lib/constants';
import {
  assignValidatedDispatch,
  createNotificationRecord,
  saveOffice,
  updateShipmentStatus,
  validateDispatchEligibility,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import type {
  AuditLog,
  CargoBooking,
  Driver,
  DriverProfile,
  Expense,
  Invoice,
  NotificationItem,
  Office,
  OperatingCountry,
  Payment,
  Shipment,
  StaffRecord,
  UserAccount,
  Vehicle,
} from '../../../types';
import { StatusText } from '../../shared/StatusText';

export const AdminWarehousePanel: React.FC<{
  actor: UserAccount;
  offices: Office[];
  shipments: Shipment[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, offices, shipments, onChanged, onNotify }) => {
  const [name, setName] = useState('');
  const [country, setCountry] = useState<OperatingCountry>('Kenya');
  const [city, setCity] = useState('Nairobi');
  const [officeType, setOfficeType] = useState<Office['officeType']>('Bonded Warehouse');
  const [address, setAddress] = useState('');

  const storedShipments = shipments.filter((s) =>
    ['Cargo Collected', 'Warehouse Received', 'Processing', 'At Destination Facility'].includes(s.status)
  );

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await saveOffice(actor, { name, country, city, officeType, address, active: true });
            onNotify(`Registered facility: ${name}.`);
            setName('');
            setAddress('');
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#080808] flex items-center gap-2">
          <Warehouse className="w-4 h-4 text-[#650F12]" />
          <span>Register Warehouse or Regional Office</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input required placeholder="Facility name" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm lg:col-span-2" />
          <select value={country} onChange={(e) => setCountry(e.target.value as OperatingCountry)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
          </select>
          <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <select value={officeType} onChange={(e) => setOfficeType(e.target.value as Office['officeType'])} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            <option value="Bonded Warehouse">Bonded Warehouse</option>
            <option value="Regional Depot">Regional Depot</option>
            <option value="Border Office">Border Office</option>
            <option value="Headquarters">Headquarters</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input placeholder="Street / Industrial area address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} className="flex-1 min-w-[240px] px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <button type="submit" className="px-5 py-2 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-md">
            Register facility
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#080808]">Registered Facilities ({offices.length})</h3>
          <p className="text-xs text-slate-500 mt-0.5">Only registered facilities appear on the Eastern Africa Network and Command Maps.</p>
        </div>
        {offices.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No warehouses or regional offices registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Facility</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {offices.map((o) => (
                  <tr key={o.id}>
                    <td className="px-5 py-3 font-medium">{o.name}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">{o.officeType}</td>
                    <td className="px-5 py-3 text-xs">{o.city}, {o.country}</td>
                    <td className="px-5 py-3"><StatusText value={o.active ? 'Active' : 'Inactive'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#080808]">Cargo In Staging / Warehouse ({storedShipments.length})</h3>
        </div>
        {storedShipments.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No shipments currently logged inside warehouse custody.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Tracking</th>
                  <th className="px-5 py-3">Cargo</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {storedShipments.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-mono font-semibold">{s.trackingNumber}</td>
                    <td className="px-5 py-3 text-xs text-slate-600">{s.cargoCategory} ({s.weightKg} kg)</td>
                    <td className="px-5 py-3 text-xs">{s.lastLocation || s.originCity}</td>
                    <td className="px-5 py-3"><StatusText value={s.status} /></td>
                    <td className="px-5 py-3 text-right space-x-3 whitespace-nowrap">
                      {s.status !== 'Warehouse Received' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await updateShipmentStatus(actor, s, 'Warehouse Received', s.lastLocation || s.originCity, 'Received and logged at warehouse facility.');
                            onNotify(`Marked ${s.trackingNumber} as Warehouse Received.`);
                            await onChanged();
                          }}
                          className="text-xs font-semibold text-[#0369A1] hover:underline"
                        >
                          Receive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await updateShipmentStatus(actor, s, 'Dispatched', s.lastLocation || s.originCity, 'Released from warehouse for corridor dispatch.');
                          onNotify(`Released ${s.trackingNumber} for dispatch.`);
                          await onChanged();
                        }}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Release &amp; dispatch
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

export const AdminDispatchPanel: React.FC<{
  actor: UserAccount;
  shipments: Shipment[];
  vehicles: Vehicle[];
  drivers: Driver[];
  driverProfiles?: DriverProfile[];
  staffRecords?: StaffRecord[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, shipments, vehicles, drivers, driverProfiles = [], staffRecords = [], onChanged, onNotify }) => {
  const [selectedShipmentId, setSelectedShipmentId] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedDriverProfileId, setSelectedDriverProfileId] = useState<string>('');
  const [pickupInstructions, setPickupInstructions] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const queue = shipments.filter((s) =>
    ['Booking Confirmed', 'Cargo Collected', 'Warehouse Received', 'Processing', 'Dispatched', 'In Transit'].includes(s.status)
  );

  const selectedShipment = queue.find((s) => s.id === selectedShipmentId) || null;
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) || null;
  const selectedDriverProfile = driverProfiles.find((dp) => dp.id === selectedDriverProfileId) || null;
  const selectedStaff = selectedDriverProfile
    ? staffRecords.find((s) => s.uid === selectedDriverProfile.uid) || null
    : null;

  const approvedDrivers = driverProfiles.filter((d) => {
    const expiry = d.licenceExpiry ? new Date(d.licenceExpiry).getTime() : 0;
    return d.verificationStatus === 'Approved' && expiry > Date.now() && d.availability === 'Available';
  });

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors([]);
    if (!selectedShipment) {
      setValidationErrors(['Select a shipment from the dispatch queue first.']);
      return;
    }
    const check = validateDispatchEligibility(
      selectedShipment,
      selectedDriverProfile,
      selectedStaff,
      selectedVehicle
    );
    if (!check.valid) {
      setValidationErrors(check.errors);
      return;
    }
    setBusy(true);
    try {
      await assignValidatedDispatch(
        actor,
        selectedShipment,
        selectedDriverProfile!,
        selectedStaff,
        selectedVehicle!,
        pickupInstructions.trim() || undefined,
        deliveryInstructions.trim() || undefined
      );
      onNotify(
        `Dispatched ${selectedShipment.trackingNumber} with verified driver ${selectedDriverProfile!.fullName} and vehicle ${selectedVehicle!.registrationNumber}.`
      );
      setSelectedShipmentId('');
      setSelectedVehicleId('');
      setSelectedDriverProfileId('');
      setPickupInstructions('');
      setDeliveryInstructions('');
      await onChanged();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setValidationErrors([msg]);
      onNotify(msg, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-[20px] p-5">
          <p className="text-xs text-slate-500">Dispatch Queue</p>
          <p className="text-2xl font-mono font-semibold text-[#080808] tabular-nums mt-1">{queue.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-[20px] p-5">
          <p className="text-xs text-slate-500">Available Vehicles</p>
          <p className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1">
            {vehicles.filter((v) => v.status === 'Available').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-[20px] p-5">
          <p className="text-xs text-slate-500">Verified Available Drivers</p>
          <p className="text-2xl font-mono font-semibold text-[#0369A1] tabular-nums mt-1">
            {approvedDrivers.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-[20px] p-5">
          <p className="text-xs text-slate-500">Legacy Fleet Drivers</p>
          <p className="text-2xl font-mono font-semibold text-slate-700 tabular-nums mt-1">
            {drivers.filter((d) => d.status === 'Available').length}
          </p>
        </div>
      </div>

      {/* Validated Dispatch Assignment Form */}
      <form onSubmit={handleDispatch} className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[#080808]">Validated Dispatch Assignment</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforces driver approval, active employee status, unexpired licence, availability, vehicle status, and cargo weight capacity before assignment.
          </p>
        </div>

        {validationErrors.length > 0 && (
          <div className="rounded-[16px] bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 space-y-1">
            {validationErrors.map((err, i) => (
              <p key={i}>• {err}</p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={selectedShipmentId}
            onChange={(e) => {
              setSelectedShipmentId(e.target.value);
              setValidationErrors([]);
            }}
            className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white"
          >
            <option value="">1. Select shipment…</option>
            {queue.map((s) => (
              <option key={s.id} value={s.id}>
                {s.trackingNumber} — {s.originCity} → {s.destinationCity} ({s.weightKg} kg)
              </option>
            ))}
          </select>

          <select
            value={selectedVehicleId}
            onChange={(e) => {
              setSelectedVehicleId(e.target.value);
              setValidationErrors([]);
            }}
            className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white"
          >
            <option value="">2. Select fleet vehicle…</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registrationNumber} — {v.capacityTons}t ({v.status})
              </option>
            ))}
          </select>

          <select
            value={selectedDriverProfileId}
            onChange={(e) => {
              setSelectedDriverProfileId(e.target.value);
              setValidationErrors([]);
            }}
            className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs bg-white"
          >
            <option value="">3. Select registered driver…</option>
            {driverProfiles.map((dp) => (
              <option key={dp.id} value={dp.id}>
                {dp.fullName} — {dp.verificationStatus} / {dp.availability} (Exp: {dp.licenceExpiry})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            value={pickupInstructions}
            onChange={(e) => setPickupInstructions(e.target.value)}
            placeholder="Pickup instructions (optional)"
            className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs"
          />
          <input
            value={deliveryInstructions}
            onChange={(e) => setDeliveryInstructions(e.target.value)}
            placeholder="Delivery / recipient instructions (optional)"
            className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="px-6 py-2.5 rounded-[14px] bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-semibold disabled:opacity-60"
          >
            {busy ? 'Validating & Assigning…' : 'Validate & Dispatch Assignment'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-[22px] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#080808]">Active Dispatch Queue ({queue.length})</h2>
        </div>
        {queue.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No shipments currently awaiting dispatch assignment.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Tracking</th>
                  <th className="px-5 py-3">Corridor</th>
                  <th className="px-5 py-3">Weight</th>
                  <th className="px-5 py-3">Assigned Vehicle</th>
                  <th className="px-5 py-3">Assigned Driver</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {queue.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono font-semibold">{s.trackingNumber}</td>
                    <td className="px-5 py-3 text-xs">{s.originCity} → {s.destinationCity}</td>
                    <td className="px-5 py-3 text-xs font-mono">{s.weightKg.toLocaleString()} kg</td>
                    <td className="px-5 py-3 text-xs">{s.assignedVehiclePlate || 'Unassigned'}</td>
                    <td className="px-5 py-3 text-xs">{s.assignedDriverName || 'Unassigned'}</td>
                    <td className="px-5 py-3"><StatusText value={s.status} /></td>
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

export const AdminNotificationsPanel: React.FC<{
  actor: UserAccount;
  notifications: NotificationItem[];
  users: UserAccount[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, notifications, users, onChanged, onNotify }) => {
  const [recipientUid, setRecipientUid] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const target = users.find((u) => u.uid === recipientUid);
          if (!target) {
            onNotify('Select a registered recipient.', true);
            return;
          }
          try {
            await createNotificationRecord(actor, target.uid, target.email, title, message, 'in_app');
            onNotify(`In-app notification delivered to ${target.email}.`);
            setTitle('');
            setMessage('');
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#080808]">Send In-App Account Notification</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select required value={recipientUid} onChange={(e) => setRecipientUid(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            <option value="">Select recipient account…</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>{u.displayName} ({u.email})</option>
            ))}
          </select>
          <input required placeholder="Notification title" value={title} onChange={(e) => setTitle(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
        </div>
        <textarea required rows={3} placeholder="Operational message…" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm" />
        <button type="submit" className="px-5 py-2 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-md">
          Record notification
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-[#080808]">Notification History ({notifications.length})</h3>
        </div>
        {notifications.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No notifications recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-200">
            {notifications.map((n) => (
              <div key={n.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-slate-500">{n.recipientEmail} · {n.channel}</p>
                  <p className="text-sm font-semibold text-[#080808] mt-0.5">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-400">{formatTimestamp(n.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminReportsPanel: React.FC<{
  shipments: Shipment[];
  bookings: CargoBooking[];
  users: UserAccount[];
  vehicles: Vehicle[];
  drivers: Driver[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  auditLogs: AuditLog[];
}> = ({ shipments, bookings, users, vehicles, drivers, invoices, payments, expenses, auditLogs }) => {
  const verifiedRevenue = payments.filter((p) => p.status === 'verified').reduce((s, p) => s + p.amountKes, 0);
  const totalInvoiced = invoices.reduce((s, i) => s + i.totalKes, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amountKes, 0);

  const reportCards = [
    {
      label: 'Shipments Report',
      count: `${shipments.length} records`,
      onExport: () =>
        downloadCsv(
          'kirenga-shipments-report.csv',
          shipments.map((s) => ({
            TrackingNumber: s.trackingNumber,
            BookingRef: s.bookingRef,
            Sender: s.senderName,
            Origin: `${s.originCity}, ${s.originCountry}`,
            Destination: `${s.destinationCity}, ${s.destinationCountry}`,
            WeightKg: s.weightKg,
            ChargeKES: s.shippingChargeKes,
            PaymentStatus: s.paymentStatus,
            Status: s.status,
          }))
        ),
    },
    {
      label: 'Bookings Report',
      count: `${bookings.length} records`,
      onExport: () =>
        downloadCsv(
          'kirenga-bookings-report.csv',
          bookings.map((b) => ({
            BookingRef: b.bookingRef,
            Tracking: b.trackingNumber,
            Sender: b.senderName,
            Origin: b.originCity,
            Destination: b.destinationCity,
            WeightKg: b.weightKg,
            Status: b.status,
          }))
        ),
    },
    {
      label: 'Financial Reconciliation',
      count: `${formatKes(verifiedRevenue)} verified`,
      onExport: () =>
        downloadCsv(
          'kirenga-invoices-reconciliation.csv',
          invoices.map((i) => ({
            Invoice: i.invoiceNumber,
            Customer: i.customerName,
            TotalKES: i.totalKes,
            PaidKES: i.paidKes,
            BalanceKES: i.balanceKes,
            Status: i.status,
          }))
        ),
    },
    {
      label: 'Operating Expenses',
      count: `${formatKes(totalExpenses)} recorded`,
      onExport: () =>
        downloadCsv(
          'kirenga-expenses-report.csv',
          expenses.map((e) => ({
            Date: e.expenseDate,
            Category: e.category,
            Description: e.description,
            AmountKES: e.amountKes,
            Vehicle: e.vehiclePlate || '',
          }))
        ),
    },
    {
      label: 'Fleet & Drivers Registry',
      count: `${vehicles.length} vehicles · ${drivers.length} drivers`,
      onExport: () =>
        downloadCsv(
          'kirenga-fleet-report.csv',
          vehicles.map((v) => ({
            Registration: v.registrationNumber,
            Type: v.vehicleType,
            CapacityTons: v.capacityTons,
            Base: v.operatingLocation || '',
            Status: v.status,
          }))
        ),
    },
    {
      label: 'Accounts & Audit Trail',
      count: `${users.length} accounts · ${auditLogs.length} events`,
      onExport: () =>
        downloadCsv(
          'kirenga-audit-logs.csv',
          auditLogs.map((l) => ({
            Actor: l.actorEmail,
            Role: l.actorRole,
            Action: l.action,
            Entity: l.entityType,
            Summary: l.summary,
          }))
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#080808]">Executive Summary &amp; Export Centre</h2>
          <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
            Invoiced: {formatKes(totalInvoiced)} · Verified Revenue: {formatKes(verifiedRevenue)} · Expenses: {formatKes(totalExpenses)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-md no-print"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print PDF Report</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportCards.map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#080808]">{card.label}</h3>
              <p className="text-xs font-mono text-slate-500 mt-1 tabular-nums">{card.count}</p>
            </div>
            <button
              type="button"
              onClick={card.onExport}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#080808] rounded-md no-print"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
