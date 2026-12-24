import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, ArrowRight, Compass, MapPin, Navigation, Radio, Truck } from 'lucide-react';
import {
  COUNTRY_ANCHORS,
  EASTERN_AFRICA_CENTER,
  EASTERN_AFRICA_DEFAULT_ZOOM,
  type LatLngPoint,
  resolveLocationLatLng,
} from '../../lib/geoData';
import { formatKes, formatTimestamp } from '../../lib/constants';
import type {
  CargoRoute,
  DestinationPoint,
  Office,
  OperatingCountry,
  TrackingSource,
  Vehicle,
  VehicleStatus,
} from '../../types';

export type EasternAfricaMapMode = 'network' | 'shipment' | 'fleet';

interface EasternAfricaMapProps {
  mode?: EasternAfricaMapMode;
  heightClass?: string;
  routes?: CargoRoute[];
  offices?: Office[];
  destinations?: DestinationPoint[];
  vehicles?: Vehicle[];
  isAdminView?: boolean;
  onViewAllRoutes?: () => void;
  // Shipment mode props
  originCountry?: string;
  originCity?: string;
  destinationCountry?: string;
  destinationCity?: string;
  lastLocation?: string;
  lastLat?: number;
  lastLng?: number;
  lastGpsAt?: unknown;
  trackingSource?: TrackingSource;
  shipmentStatus?: string;
}

interface CorridorSegment {
  id: string;
  origin: LatLngPoint;
  destination: LatLngPoint;
  color: string;
  useRoutesApi: boolean;
  label: string;
  route?: CargoRoute;
}

interface CorridorOverlayProps {
  segments: CorridorSegment[];
  fitToActive?: boolean;
  onSelectRoute?: (route: CargoRoute, pos: LatLngPoint) => void;
}

interface PolylineLike {
  setMap: (map: unknown) => void;
  setOptions?: (opts: Record<string, unknown>) => void;
  addListener?: (event: string, cb: (evt?: { latLng?: { lat: () => number; lng: () => number } }) => void) => {
    remove?: () => void;
  };
}

function resolveOfficeLatLng(office: Office): { pos: LatLngPoint; exact: boolean } {
  if (
    typeof office.lat === 'number' &&
    Number.isFinite(office.lat) &&
    typeof office.lng === 'number' &&
    Number.isFinite(office.lng)
  ) {
    return { pos: { lat: office.lat, lng: office.lng }, exact: true };
  }
  return { pos: resolveLocationLatLng(office.city, office.country), exact: false };
}

function resolveDestinationLatLng(dest: DestinationPoint): { pos: LatLngPoint; exact: boolean } {
  if (
    typeof dest.lat === 'number' &&
    Number.isFinite(dest.lat) &&
    typeof dest.lng === 'number' &&
    Number.isFinite(dest.lng)
  ) {
    return { pos: { lat: dest.lat, lng: dest.lng }, exact: true };
  }
  return { pos: resolveLocationLatLng(dest.city, dest.country), exact: false };
}

function resolveRoutePoint(
  lat: number | undefined,
  lng: number | undefined,
  city: string,
  country: string
): LatLngPoint {
  if (typeof lat === 'number' && Number.isFinite(lat) && typeof lng === 'number' && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return resolveLocationLatLng(city, country);
}

function isRecentGps(ts: unknown): boolean {
  if (!ts) return false;
  let ms = 0;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    ms = (ts as { toDate: () => Date }).toDate().getTime();
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    ms = new Date(ts).getTime();
  }
  if (!Number.isFinite(ms) || ms <= 0) return false;
  return Date.now() - ms <= 60 * 60 * 1000;
}

const CorridorPolylines: React.FC<CorridorOverlayProps> = ({
  segments,
  fitToActive = false,
  onSelectRoute,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes') as unknown as {
    Route?: {
      computeRoutes: (req: Record<string, unknown>) => Promise<{
        routes?: {
          createPolylines: () => PolylineLike[];
          viewport?: unknown;
        }[];
      }>;
    };
  } | null;
  const mapsLib = useMapsLibrary('maps') as unknown as {
    Polyline?: new (opts: Record<string, unknown>) => PolylineLike;
  } | null;
  const coreLib = useMapsLibrary('core') as unknown as {
    LatLngBounds?: new () => { extend: (pt: LatLngPoint) => void };
  } | null;
  const polylinesRef = useRef<PolylineLike[]>([]);
  const listenersRef = useRef<{ remove?: () => void }[]>([]);
  const lastFetchedKeyRef = useRef<string>('');
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const segmentsKey = useMemo(
    () =>
      segments
        .map(
          (s) =>
            `${s.id}:${s.origin.lat.toFixed(3)},${s.origin.lng.toFixed(3)}>${s.destination.lat.toFixed(3)},${s.destination.lng.toFixed(3)}:${s.color}:${s.useRoutesApi ? 1 : 0}`
        )
        .join('|'),
    [segments]
  );

  useEffect(() => {
    if (!map) return;

    const clearExisting = () => {
      listenersRef.current.forEach((l) => l.remove?.());
      listenersRef.current = [];
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (segments.length === 0) {
      clearExisting();
      return;
    }

    const drawBaselineLines = () => {
      clearExisting();
      if (!mapsLib?.Polyline) return;
      const PolylineCtor = mapsLib.Polyline;
      const next: PolylineLike[] = [];
      segments.forEach((seg) => {
        const line = new PolylineCtor({
          path: [seg.origin, seg.destination],
          geodesic: true,
          strokeColor: seg.color,
          strokeOpacity: seg.useRoutesApi ? 0.92 : 0.8,
          strokeWeight: seg.useRoutesApi ? 4 : 3,
          clickable: Boolean(seg.route),
          map,
        });
        if (seg.route && line.addListener) {
          const mid: LatLngPoint = {
            lat: (seg.origin.lat + seg.destination.lat) / 2,
            lng: (seg.origin.lng + seg.destination.lng) / 2,
          };
          const sub = line.addListener('click', (evt) => {
            const pos = evt?.latLng ? { lat: evt.latLng.lat(), lng: evt.latLng.lng() } : mid;
            onSelectRouteRef.current?.(seg.route!, pos);
          });
          listenersRef.current.push(sub);
        }
        next.push(line);
      });
      polylinesRef.current = next;

      if (fitToActive && coreLib?.LatLngBounds && segments.length > 0) {
        const bounds = new coreLib.LatLngBounds();
        segments.forEach((s) => {
          bounds.extend(s.origin);
          bounds.extend(s.destination);
        });
        (map as unknown as { fitBounds: (b: unknown, pad?: number) => void }).fitBounds(bounds, 56);
      }
    };

    const routeTarget = segments.find((s) => s.useRoutesApi);
    if (!routeTarget || !routesLib?.Route) {
      drawBaselineLines();
      return () => {
        clearExisting();
      };
    }

    const requestKey = `${segmentsKey}|${fitToActive ? 1 : 0}`;
    if (lastFetchedKeyRef.current === requestKey) {
      drawBaselineLines();
      return () => clearExisting();
    }

    let cancelled = false;
    drawBaselineLines();

    const runRouteCompute = async () => {
      try {
        const request: Record<string, unknown> = {
          origin: routeTarget.origin,
          destination: routeTarget.destination,
          travelMode: 'DRIVING',
          fields: ['path', 'viewport'],
        };
        const result = await routesLib.Route!.computeRoutes(request);
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;

        const computed = result?.routes?.[0];
        if (!computed) return;

        clearExisting();
        const created = computed.createPolylines();
        created.forEach((line: PolylineLike) => {
          line.setOptions?.({
            strokeColor: routeTarget.color,
            strokeWeight: 4,
            strokeOpacity: 0.94,
          });
          line.setMap(map);
        });
        polylinesRef.current = created;

        if (fitToActive && computed.viewport) {
          (map as unknown as { fitBounds: (b: unknown, pad?: number) => void }).fitBounds(
            computed.viewport,
            56
          );
        }
      } catch (err) {
        if (!cancelled) {
          lastFetchedKeyRef.current = requestKey;
          console.warn('Routes API could not compute road geometry; keeping corridor line.', err);
        }
      }
    };

    if (!inFlightRef.current || inFlightRef.current.key !== requestKey) {
      inFlightRef.current = { key: requestKey, promise: runRouteCompute() };
    }

    return () => {
      cancelled = true;
      clearExisting();
    };
  }, [map, mapsLib, routesLib, coreLib, segmentsKey, fitToActive]);

  return null;
};

type SelectedInfo =
  | { kind: 'country'; country: OperatingCountry; pos: LatLngPoint }
  | { kind: 'office'; office: Office; pos: LatLngPoint; exact: boolean }
  | { kind: 'destination'; destination: DestinationPoint; pos: LatLngPoint; exact: boolean }
  | { kind: 'route'; route: CargoRoute; pos: LatLngPoint }
  | { kind: 'vehicle'; vehicle: Vehicle; pos: LatLngPoint }
  | { kind: 'checkpoint'; title: string; subtitle: string; pos: LatLngPoint };

const SchematicFallback: React.FC<{
  title: string;
  subtitle: string;
  isAdminView?: boolean;
  quotaFallback?: boolean;
  originCity?: string;
  destinationCity?: string;
  lastLocation?: string;
  heightClass: string;
}> = ({
  title,
  subtitle,
  isAdminView = false,
  quotaFallback = false,
  originCity,
  destinationCity,
  lastLocation,
  heightClass,
}) => (
  <div className={`${heightClass} bg-[#080808] relative flex flex-col justify-between p-5 text-white overflow-hidden`}>
    <svg
      viewBox="0 0 540 360"
      className="absolute inset-0 w-full h-full object-contain opacity-90 pointer-events-none"
      role="img"
      aria-label="Eastern Africa regional logistics corridor schematic"
    >
      <path d="M55,100 L210,100 L230,255 L195,340 L75,340 Z" fill="rgba(56,8,8,0.48)" stroke="rgba(212,175,55,0.34)" strokeWidth="1.2" />
      <path d="M210,88 L312,88 L318,175 L224,175 Z" fill="rgba(101,15,18,0.38)" stroke="rgba(212,175,55,0.4)" strokeWidth="1.2" />
      <path d="M182,176 L236,176 L234,224 L182,222 Z" fill="rgba(212,175,55,0.18)" stroke="rgba(212,175,55,0.5)" strokeWidth="1.2" />
      <path d="M312,82 L460,88 L470,245 L345,240 L318,175 Z" fill="rgba(56,8,8,0.54)" stroke="rgba(212,175,55,0.5)" strokeWidth="1.2" />
      <path d="M236,222 L450,228 L452,340 L245,340 Z" fill="rgba(101,15,18,0.34)" stroke="rgba(212,175,55,0.36)" strokeWidth="1.2" />
      <g stroke="#D4AF37" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.58">
        <line x1="430" y1="228" x2="382" y2="186" />
        <line x1="382" y1="186" x2="256" y2="132" />
        <line x1="382" y1="186" x2="416" y2="300" />
        <line x1="256" y1="132" x2="198" y2="196" />
        <line x1="198" y1="196" x2="172" y2="172" />
      </g>
      <text x="112" y="152" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.8">DR CONGO</text>
      <text x="242" y="110" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.85">UGANDA</text>
      <text x="380" y="116" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.9">KENYA</text>
      <text x="188" y="214" fill="#F4D58A" fontSize="8.5" fontWeight="600" opacity="0.85">RWANDA</text>
      <text x="308" y="308" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.85">TANZANIA</text>
    </svg>
    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-[#F4D58A] font-semibold">{title}</span>
      {isAdminView && !quotaFallback && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-[11px] font-semibold text-amber-200">
          <AlertTriangle className="w-3.5 h-3.5" />
          Admin Setup Required
        </span>
      )}
    </div>
    <div className="relative z-10 bg-black/75 border border-[#D4AF37]/30 rounded-[18px] px-4 py-3 text-xs text-slate-200 max-w-lg space-y-1.5 backdrop-blur-sm">
      <p className="font-semibold text-[#F4D58A]">{subtitle}</p>
      {isAdminView && !quotaFallback && (
        <p className="text-[11px] text-amber-100/90 leading-relaxed">
          Set <code className="font-mono text-[#F4D58A]">VITE_GOOGLE_MAPS_API_KEY</code> in your deployment environment (and rebuild/redeploy). Enable Maps JavaScript API, Routes API, Places API (New), and Geocoding API in Google Cloud Console.
        </p>
      )}
      {(originCity || destinationCity || lastLocation) && (
        <p className="text-slate-300 font-mono text-[11px]">
          {originCity && destinationCity ? `${originCity} → ${destinationCity}` : ''}
          {lastLocation ? ` · Checkpoint: ${lastLocation}` : ''}
        </p>
      )}
    </div>
  </div>
);

export const EasternAfricaMap: React.FC<EasternAfricaMapProps> = ({
  mode = 'network',
  heightClass = 'h-[460px]',
  routes = [],
  offices = [],
  destinations = [],
  vehicles = [],
  isAdminView = false,
  onViewAllRoutes,
  originCountry,
  originCity,
  destinationCountry,
  destinationCity,
  lastLocation,
  lastLat,
  lastLng,
  lastGpsAt,
  trackingSource = 'operational_update',
  shipmentStatus,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [selected, setSelected] = useState<SelectedInfo | null>(null);
  const [quotaFallback, setQuotaFallback] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [fleetFilter, setFleetFilter] = useState<'ALL' | VehicleStatus>('ALL');
  const [showOffices, setShowOffices] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);

  useEffect(() => {
    const onQuota = () => setQuotaFallback(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const activeRoutes = useMemo(() => routes.filter((r) => r.active), [routes]);
  const activeOffices = useMemo(() => offices.filter((o) => o.active), [offices]);
  const activeDestinations = useMemo(() => destinations.filter((d) => d.active), [destinations]);

  const gpsVehicles = useMemo(
    () =>
      vehicles.filter((v) => {
        const hasGps =
          typeof v.lastLat === 'number' &&
          Number.isFinite(v.lastLat) &&
          typeof v.lastLng === 'number' &&
          Number.isFinite(v.lastLng);
        const matchesStatus = fleetFilter === 'ALL' || v.status === fleetFilter;
        return hasGps && matchesStatus;
      }),
    [vehicles, fleetFilter]
  );

  const segments: CorridorSegment[] = useMemo(() => {
    if (mode === 'shipment' && (originCity || destinationCity)) {
      return [
        {
          id: 'active-shipment',
          origin: resolveLocationLatLng(originCity, originCountry),
          destination: resolveLocationLatLng(destinationCity, destinationCountry),
          color: '#D4AF37',
          useRoutesApi: true,
          label: `${originCity || originCountry || 'Origin'} → ${destinationCity || destinationCountry || 'Destination'}`,
        },
      ];
    }
    if ((mode === 'network' || (mode === 'fleet' && showCorridors)) && activeRoutes.length > 0) {
      return activeRoutes.slice(0, 20).map((r, idx) => ({
        id: r.id || r.code || `route-${idx}`,
        origin: resolveRoutePoint(r.originLat, r.originLng, r.originCity, r.originCountry),
        destination: resolveRoutePoint(r.destinationLat, r.destinationLng, r.destinationCity, r.destinationCountry),
        color: r.availabilityStatus === 'Limited' || r.availabilityStatus === 'Seasonal' ? '#F59E0B' : '#D4AF37',
        useRoutesApi: false,
        label: r.routeName || `${r.originCity} → ${r.destinationCity}`,
        route: r,
      }));
    }
    return [];
  }, [mode, showCorridors, activeRoutes, originCity, originCountry, destinationCity, destinationCountry]);

  const originPos = resolveLocationLatLng(originCity, originCountry);
  const destPos = resolveLocationLatLng(destinationCity, destinationCountry);
  const hasExplicitGpsPoint =
    trackingSource === 'gps_device' &&
    typeof lastLat === 'number' &&
    Number.isFinite(lastLat) &&
    typeof lastLng === 'number' &&
    Number.isFinite(lastLng);
  const isLiveGps = hasExplicitGpsPoint && isRecentGps(lastGpsAt);
  const checkpointPos = hasExplicitGpsPoint
    ? { lat: lastLat as number, lng: lastLng as number }
    : lastLocation
    ? resolveLocationLatLng(lastLocation, originCountry)
    : null;

  const canRenderGoogleMap = Boolean(apiKey && apiKey.trim().length > 10 && !quotaFallback);

  return (
    <div className="bg-[#0B1424] border border-[#D4AF37]/30 rounded-[24px] shadow-[0_18px_42px_-18px_rgba(8,8,8,0.45)] overflow-hidden text-white">
      {/* Header bar */}
      <div className="px-6 py-4 bg-[#080808] border-b border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F4D58A]">
            {mode === 'shipment' && isLiveGps ? (
              <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : mode === 'fleet' ? (
              <Truck className="w-4 h-4 text-[#D4AF37] shrink-0" />
            ) : (
              <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0" />
            )}
            <span className="font-brand tracking-wider uppercase text-[11px] sm:text-xs">
              {mode === 'fleet'
                ? 'Eastern Africa Command & Fleet Map'
                : mode === 'shipment'
                ? isLiveGps
                  ? 'Live GPS Shipment Map'
                  : hasExplicitGpsPoint
                  ? 'Shipment Map (Last Known GPS)'
                  : 'Shipment Corridor Map (Operational Update)'
                : 'KIRENGA CARGO CARRIERS — EASTERN AFRICA NETWORK'}
            </span>
          </div>
          {mode === 'network' && (
            <p className="text-[11px] text-slate-300/85">
              Connecting East and Central Africa Through Reliable Cargo Transportation.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {mode === 'fleet' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'Available', 'Assigned', 'On Route', 'Under Maintenance'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFleetFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                    fleetFilter === st
                      ? 'bg-[#D4AF37] text-[#080808] border-[#D4AF37]'
                      : 'bg-white/5 text-slate-300 border-white/15 hover:border-[#D4AF37]/50'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowOffices((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-[11px] border ${showOffices ? 'border-[#D4AF37]/60 text-[#F4D58A] bg-[#D4AF37]/10' : 'border-white/15 text-slate-400'}`}
              >
                Facilities
              </button>
              <button
                type="button"
                onClick={() => setShowCorridors((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-[11px] border ${showCorridors ? 'border-[#D4AF37]/60 text-[#F4D58A] bg-[#D4AF37]/10' : 'border-white/15 text-slate-400'}`}
              >
                Corridors
              </button>
            </div>
          )}
          {mode === 'network' && (
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-mono text-[#A5A5A5]">
              {canRenderGoogleMap
                ? mapReady
                  ? 'Live Google Map · KE / UG / TZ / RW / DRC'
                  : 'Loading Google Maps…'
                : 'Regional Schematic Overview'}
            </span>
          )}
          {mode === 'network' && onViewAllRoutes && (
            <button
              type="button"
              onClick={onViewAllRoutes}
              className="px-3.5 py-1.5 rounded-full bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808] text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <span>View All Configured Routes</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Shipment 5-State Honesty Legend */}
      {mode === 'shipment' && (
        <div className="px-5 py-2.5 bg-[#0B0607] border-b border-[#D4AF37]/15 flex flex-wrap items-center gap-3 text-[10px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            Live GPS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            Last Known GPS
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
            Manually Reported Checkpoint
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#D4AF37]" />
            Planned Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#650F12] border border-[#D4AF37]" />
            Destination
          </span>
        </div>
      )}

      {/* Explicit-height Map Canvas (CF2) */}
      <div className={`${heightClass} w-full relative`}>
        {canRenderGoogleMap ? (
          <APIProvider apiKey={apiKey!} language="en" region="KE">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              defaultCenter={EASTERN_AFRICA_CENTER}
              defaultZoom={EASTERN_AFRICA_DEFAULT_ZOOM}
              gestureHandling="cooperative"
              mapTypeControl={true}
              streetViewControl={false}
              fullscreenControl={true}
              zoomControl={true}
              onTilesLoaded={() => {
                if (!mapReady) setMapReady(true);
              }}
              className="w-full h-full"
            >
              <CorridorPolylines
                segments={segments}
                fitToActive={mode === 'shipment'}
                onSelectRoute={(route, pos) => setSelected({ kind: 'route', route, pos })}
              />

              {/* Operating Country Labels / Region Markers (explicitly NOT company branches) */}
              {mode === 'network' &&
                (Object.entries(COUNTRY_ANCHORS) as [OperatingCountry, (typeof COUNTRY_ANCHORS)[OperatingCountry]][]).map(
                  ([countryName, info]) => (
                    <AdvancedMarker
                      key={`region-${info.code}`}
                      position={{ lat: info.lat, lng: info.lng }}
                      title={`${countryName} (Service Region)`}
                      onClick={() =>
                        setSelected({
                          kind: 'country',
                          country: countryName,
                          pos: { lat: info.lat, lng: info.lng },
                        })
                      }
                    >
                      <Pin
                        background="#380808"
                        borderColor="#D4AF37"
                        glyphColor="#F4D58A"
                        glyphText={info.code}
                        scale={1.0}
                      />
                    </AdvancedMarker>
                  )
                )}

              {/* Administrator-Registered Facilities (STRICTLY from Firestore) */}
              {(mode === 'network' || (mode === 'fleet' && showOffices)) &&
                activeOffices.map((office) => {
                  const { pos, exact } = resolveOfficeLatLng(office);
                  const glyph =
                    office.officeType === 'Headquarters'
                      ? 'HQ'
                      : office.officeType === 'Warehouse' || office.officeType === 'Bonded Warehouse'
                      ? 'WH'
                      : office.officeType === 'Distribution Centre'
                      ? 'DC'
                      : 'OF';
                  return (
                    <AdvancedMarker
                      key={`office-${office.id || office.name}`}
                      position={pos}
                      title={`${office.name} (${office.officeType})`}
                      onClick={() => setSelected({ kind: 'office', office, pos, exact })}
                    >
                      <Pin
                        background="#D4AF37"
                        borderColor="#080808"
                        glyphColor="#080808"
                        glyphText={glyph}
                        scale={1.02}
                      />
                    </AdvancedMarker>
                  );
                })}

              {/* Approved Active Destination Points */}
              {mode === 'network' &&
                activeDestinations.map((dest) => {
                  const { pos, exact } = resolveDestinationLatLng(dest);
                  return (
                    <AdvancedMarker
                      key={`dest-${dest.id || dest.name}`}
                      position={pos}
                      title={`${dest.name} (${dest.category})`}
                      onClick={() => setSelected({ kind: 'destination', destination: dest, pos, exact })}
                    >
                      <Pin
                        background="#0B1424"
                        borderColor="#F4D58A"
                        glyphColor="#F4D58A"
                        glyphText="P"
                        scale={0.85}
                      />
                    </AdvancedMarker>
                  );
                })}

              {/* Shipment Mode Markers */}
              {mode === 'shipment' && (originCity || originCountry) && (
                <AdvancedMarker
                  position={originPos}
                  title={`Origin: ${originCity || originCountry}`}
                  onClick={() =>
                    setSelected({
                      kind: 'checkpoint',
                      title: 'Origin',
                      subtitle: `${originCity || ''}${originCity && originCountry ? ', ' : ''}${originCountry || ''}`,
                      pos: originPos,
                    })
                  }
                >
                  <Pin background="#0369A1" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="A" scale={1.12} />
                </AdvancedMarker>
              )}

              {mode === 'shipment' && (destinationCity || destinationCountry) && (
                <AdvancedMarker
                  position={destPos}
                  title={`Destination: ${destinationCity || destinationCountry}`}
                  onClick={() =>
                    setSelected({
                      kind: 'checkpoint',
                      title: 'Destination',
                      subtitle: `${destinationCity || ''}${destinationCity && destinationCountry ? ', ' : ''}${destinationCountry || ''}`,
                      pos: destPos,
                    })
                  }
                >
                  <Pin background="#650F12" borderColor="#D4AF37" glyphColor="#F4D58A" glyphText="B" scale={1.12} />
                </AdvancedMarker>
              )}

              {mode === 'shipment' && checkpointPos && (lastLocation || hasExplicitGpsPoint) && (
                <AdvancedMarker
                  position={checkpointPos}
                  title={
                    isLiveGps
                      ? 'Live GPS location'
                      : hasExplicitGpsPoint
                      ? 'Last known GPS location'
                      : `Manually reported checkpoint: ${lastLocation}`
                  }
                  onClick={() =>
                    setSelected({
                      kind: 'checkpoint',
                      title: isLiveGps
                        ? 'Live GPS Location'
                        : hasExplicitGpsPoint
                        ? 'Last Known GPS Location'
                        : 'Manually Reported Location (Not Live GPS)',
                      subtitle: `${lastLocation || `${lastLat?.toFixed(4)}, ${lastLng?.toFixed(4)}`}${shipmentStatus ? ` · ${shipmentStatus}` : ''}`,
                      pos: checkpointPos,
                    })
                  }
                >
                  <Pin
                    background={isLiveGps ? '#10B981' : hasExplicitGpsPoint ? '#06B6D4' : '#D4AF37'}
                    borderColor="#080808"
                    glyphColor="#080808"
                    glyphText={hasExplicitGpsPoint ? 'G' : 'M'}
                    scale={1.08}
                  />
                </AdvancedMarker>
              )}

              {/* Fleet Mode GPS Markers (ONLY verified lat/lng from DB) */}
              {mode === 'fleet' &&
                gpsVehicles.map((v) => {
                  const pos = { lat: v.lastLat as number, lng: v.lastLng as number };
                  const live = isRecentGps(v.lastGpsAt);
                  return (
                    <AdvancedMarker
                      key={`veh-${v.id || v.registrationNumber}`}
                      position={pos}
                      title={`${v.registrationNumber} (${v.status})`}
                      onClick={() => setSelected({ kind: 'vehicle', vehicle: v, pos })}
                    >
                      <Pin
                        background={live ? '#10B981' : v.status === 'On Route' ? '#06B6D4' : v.status === 'Under Maintenance' ? '#650F12' : '#D4AF37'}
                        borderColor="#080808"
                        glyphColor="#080808"
                        glyphText="T"
                        scale={1.05}
                      />
                    </AdvancedMarker>
                  );
                })}

              {selected && (
                <InfoWindow position={selected.pos} onCloseClick={() => setSelected(null)}>
                  <div className="text-[#080808] max-w-[260px] p-1 space-y-1">
                    {selected.kind === 'country' && (
                      <>
                        <p className="text-xs font-bold">{selected.country} ({COUNTRY_ANCHORS[selected.country].code})</p>
                        <p className="text-[11px] text-slate-600">Regional coverage area (not a registered branch marker).</p>
                        <p className="text-[11px] text-slate-700">{COUNTRY_ANCHORS[selected.country].role}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Key hubs: {COUNTRY_ANCHORS[selected.country].hubs.join(', ')}
                        </p>
                      </>
                    )}
                    {selected.kind === 'office' && (
                      <>
                        <p className="text-xs font-bold">{selected.office.name}</p>
                        <p className="text-[11px] text-[#650F12] font-semibold">
                          {selected.office.officeType} · {selected.office.active ? 'Operational' : 'Inactive'}
                        </p>
                        <p className="text-[11px] text-slate-700">
                          {selected.office.city}, {selected.office.country}
                        </p>
                        {selected.office.address && (
                          <p className="text-[11px] text-slate-600">{selected.office.address}</p>
                        )}
                        {selected.office.operatingHours && (
                          <p className="text-[11px] text-slate-600">Hours: {selected.office.operatingHours}</p>
                        )}
                        {(isAdminView || selected.office.showContactPublicly !== false) && (
                          <div className="pt-1 border-t border-slate-200 space-y-0.5">
                            {selected.office.phone && (
                              <p className="text-[11px] font-mono text-slate-700">{selected.office.phone}</p>
                            )}
                            {selected.office.email && (
                              <p className="text-[11px] font-mono text-slate-700">{selected.office.email}</p>
                            )}
                          </div>
                        )}
                        {!selected.exact && (
                          <p className="text-[10px] text-amber-700">Positioned at city hub (exact GPS pending).</p>
                        )}
                      </>
                    )}
                    {selected.kind === 'destination' && (
                      <>
                        <p className="text-xs font-bold">{selected.destination.name}</p>
                        <p className="text-[11px] text-[#650F12] font-semibold">{selected.destination.category}</p>
                        <p className="text-[11px] text-slate-600">
                          {selected.destination.city}, {selected.destination.country}
                        </p>
                        {selected.destination.notes && (
                          <p className="text-[11px] text-slate-600">{selected.destination.notes}</p>
                        )}
                      </>
                    )}
                    {selected.kind === 'route' && (
                      <>
                        <p className="text-xs font-bold">
                          {selected.route.routeName || `${selected.route.originCity} → ${selected.route.destinationCity}`}
                        </p>
                        <p className="text-[10px] font-mono text-[#650F12] font-semibold">
                          {selected.route.code} · {selected.route.availabilityStatus || 'Available'}
                        </p>
                        <p className="text-[11px] text-slate-700">
                          {selected.route.originCity}, {selected.route.originCountry} → {selected.route.destinationCity}, {selected.route.destinationCountry}
                        </p>
                        {selected.route.countriesCrossed && selected.route.countriesCrossed.length > 0 && (
                          <p className="text-[11px] text-slate-600">
                            Countries: {selected.route.countriesCrossed.join(' · ')}
                          </p>
                        )}
                        {(selected.route.distanceKm || selected.route.estimatedDuration || selected.route.estTransitHours) && (
                          <p className="text-[11px] font-mono text-slate-600">
                            {selected.route.distanceKm ? `${selected.route.distanceKm} km` : ''}
                            {selected.route.estimatedDuration
                              ? ` · ${selected.route.estimatedDuration}`
                              : selected.route.estTransitHours
                              ? ` · ~${selected.route.estTransitHours} hrs`
                              : ''}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-slate-800 pt-1 border-t border-slate-200">
                          From {formatKes(selected.route.baseRateKes)} + {formatKes(selected.route.ratePerKgKes)}/kg
                        </p>
                      </>
                    )}
                    {selected.kind === 'vehicle' && (
                      <>
                        <p className="text-xs font-mono font-bold">{selected.vehicle.registrationNumber}</p>
                        <p className="text-[11px] text-slate-700">
                          {selected.vehicle.vehicleType} · {selected.vehicle.status}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Driver: {selected.vehicle.assignedDriverName || 'Unassigned'}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {isRecentGps(selected.vehicle.lastGpsAt) ? 'Live GPS: ' : 'Last known GPS: '}
                          {formatTimestamp(selected.vehicle.lastGpsAt)}
                        </p>
                      </>
                    )}
                    {selected.kind === 'checkpoint' && (
                      <>
                        <p className="text-xs font-bold">{selected.title}</p>
                        <p className="text-[11px] text-slate-700">{selected.subtitle}</p>
                      </>
                    )}
                  </div>
                </InfoWindow>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          <SchematicFallback
            title="Eastern Africa Regional Coverage"
            subtitle={
              quotaFallback
                ? 'Interactive map temporarily paused due to quota or authentication limits.'
                : isAdminView
                ? 'Google Maps API key is not configured in this deployment environment.'
                : 'Regional corridor overview — live interactive street map is currently unavailable.'
            }
            isAdminView={isAdminView}
            quotaFallback={quotaFallback}
            originCity={originCity}
            destinationCity={destinationCity}
            lastLocation={lastLocation}
            heightClass="h-full"
          />
        )}
      </div>

      {/* Footer status & honesty bar */}
      <div className="px-5 py-3 bg-[#080808] border-t border-[#D4AF37]/20 text-[11px] text-[#A5A5A5] flex flex-wrap items-center justify-between gap-2">
        {mode === 'fleet' ? (
          <>
            <span className="font-mono inline-flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
              {gpsVehicles.length} vehicle{gpsVehicles.length === 1 ? '' : 's'} with GPS coordinates ({vehicles.length} registered) · {activeOffices.length} active facilit{activeOffices.length === 1 ? 'y' : 'ies'}
            </span>
            <span>No simulated vehicles. Only verified GPS feeds plot live trucks.</span>
          </>
        ) : mode === 'network' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
              {activeOffices.length} registered facilit{activeOffices.length === 1 ? 'y' : 'ies'} · {activeRoutes.length} active corridor{activeRoutes.length === 1 ? '' : 's'}
              {activeDestinations.length > 0 ? ` · ${activeDestinations.length} approved destination${activeDestinations.length === 1 ? '' : 's'}` : ''}
            </span>
            <span>
              {activeRoutes.length > 0
                ? 'Click any corridor line or facility marker on the live map for details.'
                : 'Only administrator-registered facilities and activated corridors appear publicly.'}
            </span>
          </>
        ) : (
          <>
            <span>
              {lastLocation
                ? `Last verified update: ${lastLocation}`
                : 'Coverage: Kenya · Uganda · Tanzania · Rwanda · DRC'}
            </span>
            <span>
              {isLiveGps
                ? 'Verified live GPS feed active.'
                : hasExplicitGpsPoint
                ? 'Displaying last known GPS coordinates.'
                : 'Operational checkpoint updates are distinct from live GPS telemetry.'}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
