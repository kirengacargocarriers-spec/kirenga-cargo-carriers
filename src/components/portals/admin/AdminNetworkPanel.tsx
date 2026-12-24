import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Globe2,
  MapPin,
  Navigation,
  Power,
  Search,
  Trash2,
} from 'lucide-react';
import { formatKes, OPERATING_COUNTRIES } from '../../../lib/constants';
import {
  deleteDestination,
  deleteOffice,
  deleteRoute,
  geocodeAddressViaServer,
  initializeRegionalNetwork,
  saveDestination,
  saveOffice,
  saveRoute,
  toggleDestinationActive,
  toggleOfficeActive,
  toggleRouteActive,
} from '../../../lib/dataService';
import { getFriendlyErrorMessage } from '../../../lib/firebase';
import type {
  CargoRoute,
  DestinationCategory,
  DestinationPoint,
  FacilityCategory,
  Office,
  OperatingCountry,
  RouteAvailability,
  UserAccount,
  Vehicle,
} from '../../../types';
import { EasternAfricaMap } from '../../shared/EasternAfricaMap';
import { StatusText } from '../../shared/StatusText';

const FACILITY_CATEGORIES: FacilityCategory[] = [
  'Headquarters',
  'Branch Office',
  'Warehouse',
  'Bonded Warehouse',
  'Cargo Collection Point',
  'Distribution Centre',
  'Regional Depot',
  'Border Office',
];

const ROUTE_AVAILABILITIES: RouteAvailability[] = [
  'Proposed',
  'Available',
  'Limited',
  'Suspended',
  'Seasonal',
];

const DEST_CATEGORIES: DestinationCategory[] = [
  'City Hub',
  'Port',
  'Border Post',
  'Approved DRC Destination',
  'Industrial Zone',
];

interface MapsStatus {
  browserKeyConfigured: boolean;
  geocodingConfigured: boolean;
  requiredEnvVar: string;
  optionalServerEnvVar: string;
  requiredApis: string[];
}

interface AdminNetworkPanelProps {
  actor: UserAccount;
  offices: Office[];
  routes: CargoRoute[];
  destinations: DestinationPoint[];
  vehicles: Vehicle[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}

export const AdminNetworkPanel: React.FC<AdminNetworkPanelProps> = ({
  actor,
  offices,
  routes,
  destinations,
  vehicles,
  onChanged,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'facilities' | 'corridors' | 'destinations' | 'map'>('facilities');
  const [mapsStatus, setMapsStatus] = useState<MapsStatus | null>(null);
  const [geocodingBusy, setGeocodingBusy] = useState(false);

  // Facility form state
  const [editingOfficeId, setEditingOfficeId] = useState<string | null>(null);
  const [offName, setOffName] = useState('');
  const [offCountry, setOffCountry] = useState<OperatingCountry>('Kenya');
  const [offCity, setOffCity] = useState('Nairobi');
  const [offType, setOffType] = useState<FacilityCategory>('Headquarters');
  const [offAddress, setOffAddress] = useState('');
  const [offLat, setOffLat] = useState('');
  const [offLng, setOffLng] = useState('');
  const [offContactPerson, setOffContactPerson] = useState('');
  const [offPhone, setOffPhone] = useState('');
  const [offEmail, setOffEmail] = useState('');
  const [offHours, setOffHours] = useState('');
  const [offShowPublic, setOffShowPublic] = useState(true);
  const [offActive, setOffActive] = useState(true);
  const [offNotes, setOffNotes] = useState('');

  // Corridor form state
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [rtCode, setRtCode] = useState('');
  const [rtName, setRtName] = useState('');
  const [rtOrigCountry, setRtOrigCountry] = useState<OperatingCountry>('Kenya');
  const [rtOrigCity, setRtOrigCity] = useState('Nairobi');
  const [rtDestCountry, setRtDestCountry] = useState<OperatingCountry>('Uganda');
  const [rtDestCity, setRtDestCity] = useState('Kampala');
  const [rtCountriesCrossed, setRtCountriesCrossed] = useState<string[]>(['Kenya', 'Uganda']);
  const [rtBorder, setRtBorder] = useState('');
  const [rtDistance, setRtDistance] = useState('');
  const [rtDuration, setRtDuration] = useState('');
  const [rtHours, setRtHours] = useState('');
  const [rtAvailability, setRtAvailability] = useState<RouteAvailability>('Proposed');
  const [rtBaseRate, setRtBaseRate] = useState('25000');
  const [rtPerKg, setRtPerKg] = useState('40');
  const [rtNotes, setRtNotes] = useState('');
  const [rtActive, setRtActive] = useState(false);

  // Destination form state
  const [editingDestId, setEditingDestId] = useState<string | null>(null);
  const [dsName, setDsName] = useState('');
  const [dsCountry, setDsCountry] = useState<OperatingCountry>('Kenya');
  const [dsCity, setDsCity] = useState('');
  const [dsCategory, setDsCategory] = useState<DestinationCategory>('City Hub');
  const [dsLat, setDsLat] = useState('');
  const [dsLng, setDsLng] = useState('');
  const [dsNotes, setDsNotes] = useState('');
  const [dsActive, setDsActive] = useState(true);

  useEffect(() => {
    void fetch('/api/maps/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMapsStatus(data as MapsStatus);
      })
      .catch(() => null);
  }, []);

  const resetOfficeForm = () => {
    setEditingOfficeId(null);
    setOffName('');
    setOffCountry('Kenya');
    setOffCity('Nairobi');
    setOffType('Headquarters');
    setOffAddress('');
    setOffLat('');
    setOffLng('');
    setOffContactPerson('');
    setOffPhone('');
    setOffEmail('');
    setOffHours('');
    setOffShowPublic(true);
    setOffActive(true);
    setOffNotes('');
  };

  const loadOfficeForEdit = (o: Office) => {
    setEditingOfficeId(o.id || null);
    setOffName(o.name);
    setOffCountry((o.country as OperatingCountry) || 'Kenya');
    setOffCity(o.city);
    setOffType(o.officeType);
    setOffAddress(o.address || '');
    setOffLat(typeof o.lat === 'number' ? String(o.lat) : '');
    setOffLng(typeof o.lng === 'number' ? String(o.lng) : '');
    setOffContactPerson(o.contactPerson || '');
    setOffPhone(o.phone || '');
    setOffEmail(o.email || '');
    setOffHours(o.operatingHours || '');
    setOffShowPublic(o.showContactPublicly !== false);
    setOffActive(Boolean(o.active));
    setOffNotes(o.notes || '');
  };

  const resetRouteForm = () => {
    setEditingRouteId(null);
    setRtCode('');
    setRtName('');
    setRtOrigCountry('Kenya');
    setRtOrigCity('Nairobi');
    setRtDestCountry('Uganda');
    setRtDestCity('Kampala');
    setRtCountriesCrossed(['Kenya', 'Uganda']);
    setRtBorder('');
    setRtDistance('');
    setRtDuration('');
    setRtHours('');
    setRtAvailability('Proposed');
    setRtBaseRate('25000');
    setRtPerKg('40');
    setRtNotes('');
    setRtActive(false);
  };

  const loadRouteForEdit = (r: CargoRoute) => {
    setEditingRouteId(r.id || null);
    setRtCode(r.code);
    setRtName(r.routeName || '');
    setRtOrigCountry((r.originCountry as OperatingCountry) || 'Kenya');
    setRtOrigCity(r.originCity);
    setRtDestCountry((r.destinationCountry as OperatingCountry) || 'Uganda');
    setRtDestCity(r.destinationCity);
    setRtCountriesCrossed(
      r.countriesCrossed && r.countriesCrossed.length > 0
        ? r.countriesCrossed
        : Array.from(new Set([r.originCountry, r.destinationCountry]))
    );
    setRtBorder(r.borderPost || '');
    setRtDistance(typeof r.distanceKm === 'number' ? String(r.distanceKm) : '');
    setRtDuration(r.estimatedDuration || '');
    setRtHours(typeof r.estTransitHours === 'number' ? String(r.estTransitHours) : '');
    setRtAvailability(r.availabilityStatus || (r.active ? 'Available' : 'Proposed'));
    setRtBaseRate(String(r.baseRateKes));
    setRtPerKg(String(r.ratePerKgKes));
    setRtNotes(r.adminNotes || '');
    setRtActive(Boolean(r.active));
  };

  const resetDestForm = () => {
    setEditingDestId(null);
    setDsName('');
    setDsCountry('Kenya');
    setDsCity('');
    setDsCategory('City Hub');
    setDsLat('');
    setDsLng('');
    setDsNotes('');
    setDsActive(true);
  };

  const loadDestForEdit = (d: DestinationPoint) => {
    setEditingDestId(d.id || null);
    setDsName(d.name);
    setDsCountry((d.country as OperatingCountry) || 'Kenya');
    setDsCity(d.city);
    setDsCategory(d.category);
    setDsLat(typeof d.lat === 'number' ? String(d.lat) : '');
    setDsLng(typeof d.lng === 'number' ? String(d.lng) : '');
    setDsNotes(d.notes || '');
    setDsActive(Boolean(d.active));
  };

  const handleGeocode = async (queryText: string, onCoords: (lat: number, lng: number, formatted: string) => void) => {
    if (!queryText.trim()) {
      onNotify('Enter an address or city first before looking up coordinates.', true);
      return;
    }
    setGeocodingBusy(true);
    try {
      const res = await geocodeAddressViaServer(queryText);
      onCoords(res.lat, res.lng, res.formattedAddress);
      onNotify(`Coordinates found: ${res.lat}, ${res.lng}`);
    } catch (err) {
      onNotify(getFriendlyErrorMessage(err), true);
    } finally {
      setGeocodingBusy(false);
    }
  };

  const toggleCrossedCountry = (countryName: string) => {
    setRtCountriesCrossed((prev) =>
      prev.includes(countryName) ? prev.filter((c) => c !== countryName) : [...prev, countryName]
    );
  };

  return (
    <div className="space-y-6">
      {/* Google Maps Platform Status Card (Admin Only) */}
      <div className={`rounded-[22px] border p-5 flex flex-wrap items-start justify-between gap-4 ${
        mapsStatus?.browserKeyConfigured
          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
          : 'bg-amber-50 border-amber-200 text-amber-950'
      }`}>
        <div className="flex items-start gap-3 max-w-3xl">
          {mapsStatus?.browserKeyConfigured ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <h2 className="text-sm font-bold">
              {mapsStatus?.browserKeyConfigured
                ? 'Google Maps Browser Key Detected'
                : 'Google Maps API Key Required for Live Map Tiles'}
            </h2>
            <p className="text-xs leading-relaxed opacity-90">
              {mapsStatus?.browserKeyConfigured
                ? 'Verify in the Live Map tab that the interactive map tiles load cleanly under your domain HTTP referrer restrictions.'
                : 'Add VITE_GOOGLE_MAPS_API_KEY to your deployment environment (Vercel / Cloud Run / .env) and rebuild/redeploy. Public visitors safely see the corridor schematic fallback until a valid key is active.'}
            </p>
            <p className="text-[11px] font-mono opacity-80">
              Required APIs: {(mapsStatus?.requiredApis || ['Maps JavaScript API', 'Routes API', 'Places API (New)', 'Geocoding API']).join(' · ')}
            </p>
          </div>
        </div>
        <div className="text-xs font-mono space-y-1 text-right">
          <div>
            Facilities: <span className="font-bold">{offices.filter((o) => o.active).length}</span> active / {offices.length} total
          </div>
          <div>
            Corridors: <span className="font-bold">{routes.filter((r) => r.active).length}</span> active / {routes.length} total
          </div>
          <div>
            Destinations: <span className="font-bold">{destinations.filter((d) => d.active).length}</span> active / {destinations.length} total
          </div>
        </div>
      </div>

      {/* Sub-navigation pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'facilities', label: `Facilities & Offices (${offices.length})`, icon: Building2 },
          { id: 'corridors', label: `Transport Corridors (${routes.length})`, icon: Navigation },
          { id: 'destinations', label: `Destinations (${destinations.length})`, icon: MapPin },
          { id: 'map', label: 'Live Map Preview', icon: Globe2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as typeof subTab)}
              className={`px-4 py-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-all border ${
                active
                  ? 'bg-[#080808] text-[#F4D58A] border-[#D4AF37]/60 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#D4AF37]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* FACILITIES TAB */}
      {subTab === 'facilities' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveOffice(
                  actor,
                  {
                    name: offName,
                    country: offCountry,
                    city: offCity,
                    officeType: offType,
                    address: offAddress || undefined,
                    lat: offLat ? Number(offLat) : undefined,
                    lng: offLng ? Number(offLng) : undefined,
                    contactPerson: offContactPerson || undefined,
                    phone: offPhone || undefined,
                    email: offEmail || undefined,
                    operatingHours: offHours || undefined,
                    showContactPublicly: offShowPublic,
                    notes: offNotes || undefined,
                    active: offActive,
                  },
                  editingOfficeId || undefined
                );
                onNotify(editingOfficeId ? `Updated facility "${offName}".` : `Registered facility "${offName}".`);
                resetOfficeForm();
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#080808]">
                  {editingOfficeId ? 'Edit Registered Facility' : 'Register Real Company Facility'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only real, active administrator-registered facilities appear on the public Eastern Africa Network map.
                </p>
              </div>
              {editingOfficeId && (
                <button type="button" onClick={resetOfficeForm} className="text-xs font-semibold text-slate-600 hover:underline">
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required placeholder="Facility name *" value={offName} onChange={(e) => setOffName(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm lg:col-span-2" />
              <select value={offType} onChange={(e) => setOffType(e.target.value as FacilityCategory)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {FACILITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={offCountry} onChange={(e) => setOffCountry(e.target.value as OperatingCountry)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
              </select>
              <input required placeholder="City *" value={offCity} onChange={(e) => setOffCity(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Full street / industrial area address" value={offAddress} onChange={(e) => setOffAddress(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm lg:col-span-2" />
              <button
                type="button"
                disabled={geocodingBusy}
                onClick={() =>
                  void handleGeocode(`${offAddress ? `${offAddress}, ` : ''}${offCity}, ${offCountry}`, (lat, lng, formatted) => {
                    setOffLat(String(lat));
                    setOffLng(String(lng));
                    if (!offAddress) setOffAddress(formatted);
                  })
                }
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-[14px] text-xs font-semibold text-[#080808] inline-flex items-center justify-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{geocodingBusy ? 'Looking up…' : 'Lookup GPS'}</span>
              </button>
              <input type="number" step="0.000001" placeholder="Latitude (-90 to 90)" value={offLat} onChange={(e) => setOffLat(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input type="number" step="0.000001" placeholder="Longitude (-180 to 180)" value={offLng} onChange={(e) => setOffLng(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input placeholder="Contact person" value={offContactPerson} onChange={(e) => setOffContactPerson(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Phone" value={offPhone} onChange={(e) => setOffPhone(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input type="email" placeholder="Facility email" value={offEmail} onChange={(e) => setOffEmail(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Operating hours (e.g. Mon–Sat 08:00–18:00)" value={offHours} onChange={(e) => setOffHours(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm lg:col-span-2" />
              <input placeholder="Internal notes" value={offNotes} onChange={(e) => setOffNotes(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={offActive} onChange={(e) => setOffActive(e.target.checked)} className="rounded" />
                  <span>Operational (visible on public map)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={offShowPublic} onChange={(e) => setOffShowPublic(e.target.checked)} className="rounded" />
                  <span>Display contact info publicly</span>
                </label>
              </div>
              <button type="submit" className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-[16px]">
                {editingOfficeId ? 'Save facility changes' : 'Register facility'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] overflow-hidden shadow-sm">
            {offices.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">
                No facilities registered yet. Add your real headquarters, branch offices, warehouses, or cargo collection points above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Facility</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">GPS</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {offices.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3">
                          <div className="font-semibold text-[#080808]">{o.name}</div>
                          {o.address && <div className="text-xs text-slate-500">{o.address}</div>}
                        </td>
                        <td className="px-5 py-3 text-xs">{o.officeType}</td>
                        <td className="px-5 py-3 text-xs">{o.city}, {o.country}</td>
                        <td className="px-5 py-3 text-[11px] font-mono text-slate-500">
                          {typeof o.lat === 'number' && typeof o.lng === 'number'
                            ? `${o.lat.toFixed(4)}, ${o.lng.toFixed(4)}`
                            : 'City anchor'}
                        </td>
                        <td className="px-5 py-3"><StatusText value={o.active ? 'Active' : 'Inactive'} /></td>
                        <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                          <button type="button" onClick={() => loadOfficeForEdit(o)} className="text-xs font-semibold text-[#0369A1] hover:underline inline-flex items-center gap-1">
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await toggleOfficeActive(actor, o, !o.active);
                                onNotify(`${o.name} ${o.active ? 'deactivated' : 'activated'}.`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-xs font-semibold text-[#650F12] hover:underline inline-flex items-center gap-1"
                          >
                            <Power className="w-3.5 h-3.5" /> {o.active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${o.name}`}
                            onClick={async () => {
                              try {
                                await deleteOffice(actor, o);
                                onNotify(`Removed facility "${o.name}".`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-red-700 hover:text-red-900"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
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
      )}

      {/* CORRIDORS TAB */}
      {subTab === 'corridors' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-[22px] p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-[#080808]">Transport Corridors &amp; Route Activation</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                New corridors start as <strong>Proposed (inactive)</strong> until explicitly activated. Only active corridors appear publicly.
              </p>
            </div>
            {routes.length === 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await initializeRegionalNetwork(actor);
                    onNotify('Loaded proposed Eastern Africa corridor drafts (inactive). Review and activate approved routes.');
                    await onChanged();
                  } catch (err) {
                    onNotify(getFriendlyErrorMessage(err), true);
                  }
                }}
                className="px-4 py-2 bg-[#080808] text-[#F4D58A] text-xs font-semibold rounded-[14px]"
              >
                Load proposed templates (inactive)
              </button>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveRoute(
                  actor,
                  {
                    code: rtCode,
                    routeName: rtName || `${rtOrigCity} to ${rtDestCity}`,
                    originCountry: rtOrigCountry,
                    originCity: rtOrigCity,
                    destinationCountry: rtDestCountry,
                    destinationCity: rtDestCity,
                    countriesCrossed:
                      rtCountriesCrossed.length > 0
                        ? rtCountriesCrossed
                        : Array.from(new Set([rtOrigCountry, rtDestCountry])),
                    borderPost: rtBorder || undefined,
                    distanceKm: rtDistance ? Number(rtDistance) : undefined,
                    estimatedDuration: rtDuration || undefined,
                    estTransitHours: rtHours ? Number(rtHours) : undefined,
                    availabilityStatus: rtAvailability,
                    baseRateKes: Number(rtBaseRate) || 0,
                    ratePerKgKes: Number(rtPerKg) || 0,
                    currency: 'KES',
                    adminNotes: rtNotes || undefined,
                    active: rtActive,
                  },
                  editingRouteId || undefined
                );
                onNotify(editingRouteId ? `Updated corridor ${rtCode.toUpperCase()}.` : `Saved corridor ${rtCode.toUpperCase()}.`);
                resetRouteForm();
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#080808]">
                {editingRouteId ? 'Edit Transport Corridor' : 'Add Transport Corridor'}
              </h3>
              {editingRouteId && (
                <button type="button" onClick={resetRouteForm} className="text-xs font-semibold text-slate-600 hover:underline">
                  Cancel edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required placeholder="Code (e.g. KE-UG-01) *" value={rtCode} onChange={(e) => setRtCode(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono uppercase" />
              <input placeholder="Route name (e.g. Nairobi to Kampala)" value={rtName} onChange={(e) => setRtName(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm lg:col-span-2" />
              <select value={rtAvailability} onChange={(e) => setRtAvailability(e.target.value as RouteAvailability)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {ROUTE_AVAILABILITIES.map((av) => <option key={av} value={av}>{av}</option>)}
              </select>
              <select value={rtOrigCountry} onChange={(e) => setRtOrigCountry(e.target.value as OperatingCountry)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
              </select>
              <input required placeholder="Origin city *" value={rtOrigCity} onChange={(e) => setRtOrigCity(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <select value={rtDestCountry} onChange={(e) => setRtDestCountry(e.target.value as OperatingCountry)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
              </select>
              <input required placeholder="Destination city *" value={rtDestCity} onChange={(e) => setRtDestCity(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input placeholder="Border post (e.g. Malaba OSBP)" value={rtBorder} onChange={(e) => setRtBorder(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input type="number" min="0" placeholder="Est. distance (km)" value={rtDistance} onChange={(e) => setRtDistance(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input placeholder="Est. duration (e.g. 36–48 hrs)" value={rtDuration} onChange={(e) => setRtDuration(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input type="number" min="0" placeholder="Transit hours" value={rtHours} onChange={(e) => setRtHours(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input required type="number" min="0" placeholder="Base rate (KES) *" value={rtBaseRate} onChange={(e) => setRtBaseRate(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input required type="number" min="0" placeholder="Rate per kg (KES) *" value={rtPerKg} onChange={(e) => setRtPerKg(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input placeholder="Administrative notes" value={rtNotes} onChange={(e) => setRtNotes(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm lg:col-span-2" />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-600">Countries crossed:</p>
              <div className="flex flex-wrap gap-2">
                {OPERATING_COUNTRIES.map((c) => {
                  const checked = rtCountriesCrossed.includes(c.name);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => toggleCrossedCountry(c.name)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                        checked
                          ? 'bg-[#380808] text-[#F4D58A] border-[#D4AF37]/60'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#D4AF37]'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={rtActive} onChange={(e) => setRtActive(e.target.checked)} className="rounded" />
                <span>Activate on public map immediately</span>
              </label>
              <button type="submit" className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-[16px]">
                {editingRouteId ? 'Save corridor changes' : 'Save corridor'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] overflow-hidden shadow-sm">
            {routes.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No corridors configured yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Corridor</th>
                      <th className="px-5 py-3">Origin → Destination</th>
                      <th className="px-5 py-3">Availability</th>
                      <th className="px-5 py-3 text-right">Base / kg</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {routes.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3">
                          <div className="font-mono font-semibold text-[#080808]">{r.code}</div>
                          {r.routeName && <div className="text-xs text-slate-500">{r.routeName}</div>}
                        </td>
                        <td className="px-5 py-3 text-xs">
                          <div>{r.originCity}, {r.originCountry} → {r.destinationCity}, {r.destinationCountry}</div>
                          {(r.distanceKm || r.estimatedDuration) && (
                            <div className="text-slate-500 font-mono">
                              {r.distanceKm ? `${r.distanceKm} km` : ''} {r.estimatedDuration || ''}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs font-medium">{r.availabilityStatus || (r.active ? 'Available' : 'Proposed')}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                          {formatKes(r.baseRateKes)} / +{formatKes(r.ratePerKgKes)}
                        </td>
                        <td className="px-5 py-3"><StatusText value={r.active ? 'Active' : 'Inactive'} /></td>
                        <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                          <button type="button" onClick={() => loadRouteForEdit(r)} className="text-xs font-semibold text-[#0369A1] hover:underline inline-flex items-center gap-1">
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await toggleRouteActive(actor, r, !r.active);
                                onNotify(`${r.code} ${r.active ? 'deactivated' : 'activated'}.`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-xs font-semibold text-[#650F12] hover:underline inline-flex items-center gap-1"
                          >
                            <Power className="w-3.5 h-3.5" /> {r.active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${r.code}`}
                            onClick={async () => {
                              try {
                                await deleteRoute(actor, r);
                                onNotify(`Deleted corridor ${r.code}.`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-red-700 hover:text-red-900"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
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
      )}

      {/* DESTINATIONS TAB */}
      {subTab === 'destinations' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await saveDestination(
                  actor,
                  {
                    name: dsName,
                    country: dsCountry,
                    city: dsCity,
                    category: dsCategory,
                    lat: dsLat ? Number(dsLat) : undefined,
                    lng: dsLng ? Number(dsLng) : undefined,
                    notes: dsNotes || undefined,
                    active: dsActive,
                  },
                  editingDestId || undefined
                );
                onNotify(editingDestId ? `Updated destination "${dsName}".` : `Added destination "${dsName}".`);
                resetDestForm();
                await onChanged();
              } catch (err) {
                onNotify(getFriendlyErrorMessage(err), true);
              }
            }}
            className="bg-white border border-slate-200/80 rounded-[22px] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#080808]">
                {editingDestId ? 'Edit Approved Destination' : 'Configure Approved Destination Point'}
              </h3>
              {editingDestId && (
                <button type="button" onClick={resetDestForm} className="text-xs font-semibold text-slate-600 hover:underline">
                  Cancel edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required placeholder="Destination name *" value={dsName} onChange={(e) => setDsName(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <select value={dsCategory} onChange={(e) => setDsCategory(e.target.value as DestinationCategory)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {DEST_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={dsCountry} onChange={(e) => setDsCountry(e.target.value as OperatingCountry)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm bg-white">
                {OPERATING_COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
              </select>
              <input required placeholder="City *" value={dsCity} onChange={(e) => setDsCity(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
              <input type="number" step="0.000001" placeholder="Latitude" value={dsLat} onChange={(e) => setDsLat(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <input type="number" step="0.000001" placeholder="Longitude" value={dsLng} onChange={(e) => setDsLng(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm font-mono" />
              <button
                type="button"
                disabled={geocodingBusy}
                onClick={() =>
                  void handleGeocode(`${dsName}, ${dsCity}, ${dsCountry}`, (lat, lng) => {
                    setDsLat(String(lat));
                    setDsLng(String(lng));
                  })
                }
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-[14px] text-xs font-semibold text-[#080808] inline-flex items-center justify-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{geocodingBusy ? 'Looking up…' : 'Lookup GPS'}</span>
              </button>
              <input placeholder="Operational notes" value={dsNotes} onChange={(e) => setDsNotes(e.target.value)} className="px-3.5 py-2.5 border border-slate-300 rounded-[14px] text-sm" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={dsActive} onChange={(e) => setDsActive(e.target.checked)} className="rounded" />
                <span>Show on public network map</span>
              </label>
              <button type="submit" className="px-5 py-2.5 bg-[#080808] hover:bg-[#380808] text-[#F4D58A] text-xs font-bold rounded-[16px]">
                {editingDestId ? 'Save destination changes' : 'Add destination'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200/80 rounded-[22px] overflow-hidden shadow-sm">
            {destinations.length === 0 ? (
              <div className="p-8 text-sm text-slate-600">No approved destination markers configured yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Destination</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Location</th>
                      <th className="px-5 py-3">GPS</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {destinations.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-semibold text-[#080808]">{d.name}</td>
                        <td className="px-5 py-3 text-xs">{d.category}</td>
                        <td className="px-5 py-3 text-xs">{d.city}, {d.country}</td>
                        <td className="px-5 py-3 text-[11px] font-mono text-slate-500">
                          {typeof d.lat === 'number' && typeof d.lng === 'number'
                            ? `${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}`
                            : 'City anchor'}
                        </td>
                        <td className="px-5 py-3"><StatusText value={d.active ? 'Active' : 'Inactive'} /></td>
                        <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                          <button type="button" onClick={() => loadDestForEdit(d)} className="text-xs font-semibold text-[#0369A1] hover:underline">Edit</button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await toggleDestinationActive(actor, d, !d.active);
                                onNotify(`${d.name} ${d.active ? 'deactivated' : 'activated'}.`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-xs font-semibold text-[#650F12] hover:underline"
                          >
                            {d.active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${d.name}`}
                            onClick={async () => {
                              try {
                                await deleteDestination(actor, d);
                                onNotify(`Deleted destination "${d.name}".`);
                                await onChanged();
                              } catch (err) {
                                onNotify(getFriendlyErrorMessage(err), true);
                              }
                            }}
                            className="text-red-700 hover:text-red-900"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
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
      )}

      {/* LIVE MAP PREVIEW TAB */}
      {subTab === 'map' && (
        <EasternAfricaMap
          mode="network"
          heightClass="h-[560px]"
          routes={routes}
          offices={offices}
          destinations={destinations}
          vehicles={vehicles}
          isAdminView
        />
      )}
    </div>
  );
};
