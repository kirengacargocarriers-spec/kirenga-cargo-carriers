import React, { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import {
  downloadCsv,
  formatKes,
  OPERATING_COUNTRIES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from '../../../lib/constants';
import {
  createExpense,
  initializeRegionalNetwork,
  recordPayment,
  removeVehicle,
  saveDriver,
  saveRoute,
  saveVehicle,
  toggleRouteActive,
  verifyPendingPayment,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import { FileUploader } from '../../shared/FileUploader';
import type {
  CargoRoute,
  Driver,
  Expense,
  Invoice,
  Office,
  Payment,
  UserAccount,
  Vehicle,
  VehicleStatus,
  VehicleType,
} from '../../../types';
import { StatusText } from '../../shared/StatusText';

export const AdminFleetPanel: React.FC<{
  actor: UserAccount;
  vehicles: Vehicle[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, vehicles, onChanged, onNotify }) => {
  const [plate, setPlate] = useState('');
  const [type, setType] = useState<VehicleType>('Prime Mover');
  const [makeModel, setMakeModel] = useState('');
  const [capacityTons, setCapacityTons] = useState('30');
  const [status, setStatus] = useState<VehicleStatus>('Available');
  const [location, setLocation] = useState('Nairobi');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [gpsDeviceId, setGpsDeviceId] = useState('');
  const [vehicleMedia, setVehicleMedia] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await saveVehicle(actor, {
              registrationNumber: plate,
              vehicleType: type,
              makeModel,
              capacityTons: Number(capacityTons),
              status,
              operatingLocation: location,
              insuranceExpiry: insuranceExpiry || undefined,
              gpsDeviceId: gpsDeviceId || undefined,
              imageUrl: vehicleMedia?.fileUrl || undefined,
            });
            onNotify(`Registered vehicle ${plate.toUpperCase()}.`);
            setPlate('');
            setMakeModel('');
            setInsuranceExpiry('');
            setGpsDeviceId('');
            setVehicleMedia(null);
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#07111F]">Register Fleet Vehicle</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input required placeholder="Registration plate (e.g. KDG 123A)" value={plate} onChange={(e) => setPlate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono uppercase" />
          <select value={type} onChange={(e) => setType(e.target.value as VehicleType)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input placeholder="Make / Model" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <input required type="number" step="0.5" min="0.5" placeholder="Capacity (tons)" value={capacityTons} onChange={(e) => setCapacityTons(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
          <select value={status} onChange={(e) => setStatus(e.target.value as VehicleStatus)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            {VEHICLE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input placeholder="Operating base" value={location} onChange={(e) => setLocation(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <input type="date" title="Insurance expiry" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <input placeholder="GPS Device ID (optional)" value={gpsDeviceId} onChange={(e) => setGpsDeviceId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
        </div>
        <div className="space-y-3">
          <FileUploader
            category="vehicle_media"
            label="Vehicle photograph or compliance document"
            helperText="Upload truck photos, logbooks, or insurance certificates (PNG, JPG, WEBP, PDF)."
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            maxMb={8}
            dark={false}
            compact
            currentUrl={vehicleMedia?.fileUrl}
            currentFileId={vehicleMedia?.id}
            currentFileName={vehicleMedia?.fileName}
            entityType="vehicle"
            onUploaded={(meta) =>
              setVehicleMedia({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
            }
            onDeleted={() => setVehicleMedia(null)}
          />
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2.5 bg-[#07111F] text-white text-sm font-semibold rounded-[14px]">
              Add vehicle
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {vehicles.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No fleet vehicles registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Registration</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3 text-right">Capacity</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="px-5 py-3 font-mono font-semibold">{v.registrationNumber}</td>
                    <td className="px-5 py-3">{v.vehicleType} {v.makeModel ? `· ${v.makeModel}` : ''}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums">{v.capacityTons} t</td>
                    <td className="px-5 py-3 text-slate-600">{v.operatingLocation || '—'}</td>
                    <td className="px-5 py-3"><StatusText value={v.status} /></td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await removeVehicle(actor, v);
                          await onChanged();
                        }}
                        className="text-red-700 hover:text-red-900"
                        aria-label={`Delete ${v.registrationNumber}`}
                      >
                        <Trash2 className="w-4 h-4 inline" />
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

export const AdminDriversPanel: React.FC<{
  actor: UserAccount;
  drivers: Driver[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, drivers, onChanged, onNotify }) => {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [driverDoc, setDriverDoc] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await saveDriver(actor, {
              fullName,
              phone,
              licenseNumber,
              licenseExpiry: licenseExpiry || undefined,
              documentUrl: driverDoc?.fileUrl || undefined,
              status: 'Available',
            });
            onNotify(`Added driver ${fullName}.`);
            setFullName('');
            setPhone('');
            setLicenseNumber('');
            setLicenseExpiry('');
            setDriverDoc(null);
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-[22px] p-6 space-y-4"
      >
        <h2 className="text-sm font-bold text-[#07111F]">Add Driver</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
          <input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
          <input required placeholder="License number" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm font-mono" />
          <input type="date" value={licenseExpiry} onChange={(e) => setLicenseExpiry(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-sm" />
        </div>
        <FileUploader
          category="driver_doc"
          label="Driver license / ID document (optional)"
          helperText="Private document accessible only to authorized administrators and HR/operations staff."
          accept="image/png,image/jpeg,image/webp,application/pdf"
          maxMb={8}
          dark={false}
          compact
          currentUrl={driverDoc?.fileUrl}
          currentFileId={driverDoc?.id}
          currentFileName={driverDoc?.fileName}
          entityType="driver"
          onUploaded={(meta) =>
            setDriverDoc({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
          }
          onDeleted={() => setDriverDoc(null)}
        />
        <button type="submit" className="px-5 py-2.5 bg-[#07111F] text-white text-sm font-semibold rounded-[14px]">
          Save driver
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {drivers.length === 0 ? (
          <div className="p-8 text-sm text-slate-600">No drivers registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Driver</th>
                  <th className="px-5 py-3">License</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3">Assigned Vehicle</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {drivers.map((d) => (
                  <tr key={d.id}>
                    <td className="px-5 py-3 font-medium">{d.fullName}</td>
                    <td className="px-5 py-3 font-mono text-xs">{d.licenseNumber}</td>
                    <td className="px-5 py-3 text-slate-600">{d.phone || '—'}</td>
                    <td className="px-5 py-3 font-mono text-xs">{d.assignedVehiclePlate || '—'}</td>
                    <td className="px-5 py-3"><StatusText value={d.status} /></td>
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

export const AdminRoutesPanel: React.FC<{
  actor: UserAccount;
  routes: CargoRoute[];
  offices: Office[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, routes, offices, onChanged, onNotify }) => {
  const [code, setCode] = useState('');
  const [originCountry, setOriginCountry] = useState('Kenya');
  const [originCity, setOriginCity] = useState('Nairobi');
  const [destCountry, setDestCountry] = useState('Uganda');
  const [destCity, setDestCity] = useState('Kampala');
  const [baseRate, setBaseRate] = useState('20000');
  const [perKg, setPerKg] = useState('40');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-5">
        <div>
          <h2 className="text-sm font-bold text-[#07111F]">Regional Network Configuration</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {routes.length} routes and {offices.length} regional offices configured across KE, UG, TZ, RW, and DRC.
          </p>
        </div>
        {routes.length === 0 && (
          <button
            type="button"
            onClick={async () => {
              try {
                await initializeRegionalNetwork(actor);
                onNotify('Initialized standard 5-country freight corridors and regional offices.');
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="px-4 py-2 bg-[#0369A1] text-white text-xs font-semibold rounded-md"
          >
            Initialize 5-country corridors
          </button>
        )}
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await saveRoute(actor, {
              code,
              originCountry,
              originCity,
              destinationCountry: destCountry,
              destinationCity: destCity,
              baseRateKes: Number(baseRate),
              ratePerKgKes: Number(perKg),
              active: true,
            });
            onNotify(`Added corridor ${code.toUpperCase()}.`);
            setCode('');
            await onChanged();
          } catch (err) {
            onNotify(getFriendlyErrorMessage(err), true);
          }
        }}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <h3 className="text-sm font-bold text-[#07111F]">Add Cargo Route &amp; Tariff</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <input required placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono uppercase" />
          <select value={originCountry} onChange={(e) => setOriginCountry(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.code}</option>)}
          </select>
          <input required placeholder="Origin city" value={originCity} onChange={(e) => setOriginCity(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <select value={destCountry} onChange={(e) => setDestCountry(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm bg-white">
            {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.code}</option>)}
          </select>
          <input required placeholder="Dest city" value={destCity} onChange={(e) => setDestCity(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm" />
          <input required type="number" min="0" placeholder="Base KES" value={baseRate} onChange={(e) => setBaseRate(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
          <input required type="number" min="0" placeholder="KES/kg" value={perKg} onChange={(e) => setPerKg(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-sm font-mono" />
        </div>
        <button type="submit" className="px-5 py-2 bg-[#07111F] text-white text-sm font-semibold rounded-md">
          Save route
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Origin</th>
                <th className="px-5 py-3">Destination</th>
                <th className="px-5 py-3 text-right">Base Rate</th>
                <th className="px-5 py-3 text-right">Rate/kg</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {routes.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-mono font-semibold">{r.code}</td>
                  <td className="px-5 py-3">{r.originCity}, {r.originCountry}</td>
                  <td className="px-5 py-3">{r.destinationCity}, {r.destinationCountry}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(r.baseRateKes)}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(r.ratePerKgKes)}</td>
                  <td className="px-5 py-3"><StatusText value={r.active ? 'Active' : 'Inactive'} /></td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleRouteActive(actor, r, !r.active);
                        onNotify(`${r.code} ${r.active ? 'deactivated' : 'activated'}.`);
                        await onChanged();
                      }}
                      className="text-xs font-semibold text-[#650F12] hover:underline"
                    >
                      {r.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const AdminFinancePanel: React.FC<{
  actor: UserAccount;
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}> = ({ actor, invoices, payments, expenses, onChanged, onNotify }) => {
  const [subTab, setSubTab] = useState<'invoices' | 'payments' | 'expenses'>('invoices');
  const [expCat, setExpCat] = useState<Expense['category']>('Fuel');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPlate, setExpPlate] = useState('');

  const [payInvId, setPayInvId] = useState('');
  const [payAmt, setPayAmt] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payMethod, setPayMethod] = useState<Payment['method']>('bank_transfer');
  const [payReceipt, setPayReceipt] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  const totalVerified = payments.filter((p) => p.status === 'verified').reduce((s, p) => s + p.amountKes, 0);
  const totalOutstanding = invoices.reduce((s, i) => s + i.balanceKes, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amountKes, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Verified Revenue (KES)</p>
          <p className="text-2xl font-mono font-semibold text-emerald-700 tabular-nums mt-1">{formatKes(totalVerified)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Outstanding Receivables</p>
          <p className="text-2xl font-mono font-semibold text-amber-700 tabular-nums mt-1">{formatKes(totalOutstanding)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs text-slate-500">Recorded Expenses</p>
          <p className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-1">{formatKes(totalExpenses)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
          {(['invoices', 'payments', 'expenses'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSubTab(t)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded capitalize ${
                subTab === t ? 'bg-white text-[#07111F] shadow-sm' : 'text-slate-600 hover:text-[#07111F]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            downloadCsv(
              `kirenga-${subTab}.csv`,
              subTab === 'invoices'
                ? invoices.map((i) => ({ Invoice: i.invoiceNumber, Customer: i.customerName, TotalKES: i.totalKes, PaidKES: i.paidKes, BalanceKES: i.balanceKes, Status: i.status }))
                : subTab === 'payments'
                ? payments.map((p) => ({ Ref: p.referenceCode, Customer: p.customerName, AmountKES: p.amountKes, Method: p.method, Status: p.status }))
                : expenses.map((e) => ({ Category: e.category, Description: e.description, AmountKES: e.amountKes, Date: e.expenseDate }))
            )
          }
          className="px-3.5 py-2 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {subTab === 'invoices' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {invoices.length === 0 ? (
            <div className="p-8 text-sm text-slate-600">No invoices issued yet. Invoices are automatically created when bookings are approved.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-5 py-3">Invoice</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3 text-right">Total</th>
                    <th className="px-5 py-3 text-right">Paid</th>
                    <th className="px-5 py-3 text-right">Balance</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="px-5 py-3 font-mono font-semibold">{i.invoiceNumber}</td>
                      <td className="px-5 py-3">{i.customerName}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(i.totalKes)}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(i.paidKes)}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">{formatKes(i.balanceKes)}</td>
                      <td className="px-5 py-3"><StatusText value={i.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subTab === 'payments' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const inv = invoices.find((i) => i.id === payInvId);
                await recordPayment(actor, {
                  invoice: inv,
                  customerName: inv?.customerName || 'Direct receipt',
                  amountKes: Number(payAmt),
                  method: payMethod,
                  referenceCode: payRef,
                  receiptUrl: payReceipt?.fileUrl || undefined,
                  autoVerify: true,
                });
                onNotify(`Verified payment ${payRef} recorded.`);
                setPayRef('');
                setPayAmt('');
                setPayInvId('');
                setPayReceipt(null);
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="bg-white border border-slate-200 rounded-[22px] p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <select value={payInvId} onChange={(e) => setPayInvId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-xs bg-white">
                <option value="">Select invoice…</option>
                {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} ({formatKes(i.balanceKes)})</option>)}
              </select>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as Payment['method'])} className="px-3 py-2 border border-slate-300 rounded-[14px] text-xs bg-white">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="mpesa_daraja">M-Pesa</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
              <input required type="number" min="1" placeholder="KES amount" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-xs font-mono" />
              <input required placeholder="Receipt ref" value={payRef} onChange={(e) => setPayRef(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-[14px] text-xs font-mono" />
              <button type="submit" className="px-4 py-2 bg-[#07111F] text-white text-xs font-semibold rounded-[14px]">Record verified</button>
            </div>
            <FileUploader
              category="invoice_receipt"
              label="Attach receipt or bank confirmation (optional)"
              helperText="PDF, PNG, JPG, or WEBP stored securely via Vercel Blob."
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
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {payments.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No payments recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Customer</th>
                      <th className="px-5 py-3">Method</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3 font-mono font-semibold">{p.referenceCode}</td>
                        <td className="px-5 py-3">{p.customerName}</td>
                        <td className="px-5 py-3 capitalize">{p.method.replace('_', ' ')}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{formatKes(p.amountKes)}</td>
                        <td className="px-5 py-3"><StatusText value={p.status.replace('_', ' ')} /></td>
                        <td className="px-5 py-3 text-right space-x-3">
                          {p.status === 'pending_verification' && (
                            <>
                              <button type="button" onClick={async () => { await verifyPendingPayment(actor, p, true, invoices.find((i) => i.id === p.invoiceId)); await onChanged(); }} className="text-xs font-semibold text-emerald-700 hover:underline">Verify</button>
                              <button type="button" onClick={async () => { await verifyPendingPayment(actor, p, false); await onChanged(); }} className="text-xs font-semibold text-red-700 hover:underline">Reject</button>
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
      )}

      {subTab === 'expenses' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await createExpense(actor, {
                  category: expCat,
                  description: expDesc,
                  amountKes: Number(expAmount),
                  vehiclePlate: expPlate || undefined,
                  expenseDate: new Date().toISOString().slice(0, 10),
                });
                onNotify('Expense recorded.');
                setExpDesc('');
                setExpAmount('');
                setExpPlate('');
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <select value={expCat} onChange={(e) => setExpCat(e.target.value as Expense['category'])} className="px-3 py-2 border border-slate-300 rounded-md text-xs bg-white">
              {['Fuel', 'Driver Allowance', 'Maintenance', 'Border Clearance', 'Warehouse', 'Insurance', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input required placeholder="Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-xs sm:col-span-2" />
            <input required type="number" min="1" placeholder="KES amount" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-md text-xs font-mono" />
            <button type="submit" className="px-4 py-2 bg-[#07111F] text-white text-xs font-semibold rounded-md">Record expense</button>
          </form>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {expenses.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No expenses logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Description</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expenses.map((ex) => (
                      <tr key={ex.id}>
                        <td className="px-5 py-3 font-mono text-xs text-slate-500">{ex.expenseDate}</td>
                        <td className="px-5 py-3">{ex.category}</td>
                        <td className="px-5 py-3 text-slate-600">{ex.description}</td>
                        <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums">{formatKes(ex.amountKes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
