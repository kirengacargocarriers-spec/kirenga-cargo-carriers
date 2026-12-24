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
import { MapPin, Radio, Truck } from 'lucide-react';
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
  vehicles?: Vehicle[];
  // Shipment mode props
  originCountry?: string;
  originCity?: string;
  destinationCountry?: string;
  destinationCity?: string;
  lastLocation?: string;
  trackingSource?: TrackingSource;
  shipmentStatus?: string;
}

interface CorridorOverlayProps {
  segments: {
    id: string;
    origin: LatLngPoint;
    destination: LatLngPoint;
    color: string;
    useRoutesApi: boolean;
    label: string;
  }[];
  fitToActive?: boolean;
}

interface PolylineLike {
  setMap: (map: unknown) => void;
  setOptions?: (opts: Record<string, unknown>) => void;
}

const CorridorPolylines: React.FC<CorridorOverlayProps> = ({ segments, fitToActive = false }) => {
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
  const lastFetchedKeyRef = useRef<string>('');
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  // Serialize segments into primitive key to prevent infinite effect loops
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
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    if (segments.length === 0) {
      clearExisting();
      return;
    }

    // Draw immediate corridor baseline lines so cross-border corridors render reliably
    const drawFallbackLines = () => {
      clearExisting();
      if (!mapsLib?.Polyline) return;
      const PolylineCtor = mapsLib.Polyline;
      const next: PolylineLike[] = segments.map(
        (seg) =>
          new PolylineCtor({
            path: [seg.origin, seg.destination],
            geodesic: true,
            strokeColor: seg.color,
            strokeOpacity: seg.useRoutesApi ? 0.9 : 0.72,
            strokeWeight: seg.useRoutesApi ? 3.5 : 2.5,
            map,
          })
      );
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
      drawFallbackLines();
      return () => {
        clearExisting();
      };
    }

    const requestKey = `${segmentsKey}|${fitToActive ? 1 : 0}`;
    if (lastFetchedKeyRef.current === requestKey) {
      drawFallbackLines();
      return () => clearExisting();
    }

    let cancelled = false;
    drawFallbackLines();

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
            strokeOpacity: 0.92,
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
          // Latch key so failed cross-border / quota responses never loop inside useEffect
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
  | { kind: 'office'; office: Office; pos: LatLngPoint }
  | { kind: 'vehicle'; vehicle: Vehicle; pos: LatLngPoint }
  | { kind: 'checkpoint'; title: string; subtitle: string; pos: LatLngPoint };

const SchematicFallback: React.FC<{
  title: string;
  subtitle: string;
  originCity?: string;
  originCountry?: string;
  destinationCity?: string;
  destinationCountry?: string;
  lastLocation?: string;
  heightClass: string;
}> = ({
  title,
  subtitle,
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
      aria-label="Eastern Africa corridor map schematic"
    >
      <path d="M55,100 L210,100 L230,255 L195,340 L75,340 Z" fill="rgba(56,8,8,0.45)" stroke="rgba(212,175,55,0.28)" />
      <path d="M210,88 L312,88 L318,175 L224,175 Z" fill="rgba(101,15,18,0.35)" stroke="rgba(212,175,55,0.35)" />
      <path d="M182,176 L236,176 L234,224 L182,222 Z" fill="rgba(212,175,55,0.16)" stroke="rgba(212,175,55,0.45)" />
      <path d="M312,82 L460,88 L470,245 L345,240 L318,175 Z" fill="rgba(56,8,8,0.5)" stroke="rgba(212,175,55,0.45)" />
      <path d="M236,222 L450,228 L452,340 L245,340 Z" fill="rgba(101,15,18,0.3)" stroke="rgba(212,175,55,0.32)" />
      <g stroke="#D4AF37" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.65">
        <line x1="430" y1="228" x2="382" y2="186" />
        <line x1="382" y1="186" x2="256" y2="132" />
        <line x1="382" y1="186" x2="416" y2="300" />
        <line x1="256" y1="132" x2="198" y2="196" />
        <line x1="198" y1="196" x2="172" y2="172" />
      </g>
      <text x="112" y="152" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.7">DR CONGO</text>
      <text x="242" y="110" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.75">UGANDA</text>
      <text x="380" y="116" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.8">KENYA</text>
      <text x="188" y="214" fill="#F4D58A" fontSize="8.5" fontWeight="600" opacity="0.75">RWANDA</text>
      <text x="308" y="308" fill="#F4D58A" fontSize="10" fontWeight="600" opacity="0.75">TANZANIA</text>
    </svg>
    <div className="relative z-10 text-xs text-[#F4D58A] font-medium">{title}</div>
    <div className="relative z-10 bg-black/70 border border-[#D4AF37]/30 rounded px-3.5 py-2.5 text-xs text-slate-200 max-w-md">
      <p className="font-semibold text-[#F4D58A]">{subtitle}</p>
      {(originCity || destinationCity || lastLocation) && (
        <p className="mt-1 text-slate-300 font-mono text-[11px]">
          {originCity && destinationCity ? `${originCity} → ${destinationCity}` : ''}
          {lastLocation ? ` · Checkpoint: ${lastLocation}` : ''}
        </p>
      )}
    </div>
  </div>
);

export const EasternAfricaMap: React.FC<EasternAfricaMapProps> = ({
  mode = 'network',
  heightClass = 'h-[440px]',
  routes = [],
  offices = [],
  vehicles = [],
  originCountry,
  originCity,
  destinationCountry,
  destinationCity,
  lastLocation,
  trackingSource = 'operational_update',
  shipmentStatus,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [selected, setSelected] = useState<SelectedInfo | null>(null);
  const [quotaFallback, setQuotaFallback] = useState(false);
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

  const segments = useMemo(() => {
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
      return activeRoutes.slice(0, 12).map((r, idx) => ({
        id: r.id || r.code || `route-${idx}`,
        origin: resolveLocationLatLng(r.originCity, r.originCountry),
        destination: resolveLocationLatLng(r.destinationCity, r.destinationCountry),
        color: '#D4AF37',
        useRoutesApi: false,
        label: `${r.originCity} → ${r.destinationCity}`,
      }));
    }
    return [];
  }, [mode, showCorridors, activeRoutes, originCity, originCountry, destinationCity, destinationCountry]);

  const originPos = resolveLocationLatLng(originCity, originCountry);
  const destPos = resolveLocationLatLng(destinationCity, destinationCountry);
  const checkpointPos = lastLocation ? resolveLocationLatLng(lastLocation, originCountry) : null;

  const canRenderGoogleMap = Boolean(apiKey && apiKey.trim().length > 10 && !quotaFallback);

  return (
    <div className="bg-[#0B1424] border border-[#D4AF37]/30 rounded-[24px] shadow-[0_18px_42px_-18px_rgba(8,8,8,0.45)] overflow-hidden text-white">
      {/* Header bar */}
      <div className="px-6 py-4 bg-[#080808] border-b border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F4D58A]">
          {trackingSource === 'gps_device' && mode === 'shipment' ? (
            <Radio className="w-4 h-4 text-cyan-400 shrink-0" />
          ) : mode === 'fleet' ? (
            <Truck className="w-4 h-4 text-[#D4AF37] shrink-0" />
          ) : (
            <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0" />
          )}
          <span className="font-brand tracking-wider uppercase text-[11px] sm:text-xs">
            {mode === 'fleet'
              ? 'Eastern Africa Fleet Map'
              : mode === 'shipment'
              ? trackingSource === 'gps_device'
                ? 'Active GPS Shipment Map'
                : 'Shipment Corridor Map (Operational Checkpoint)'
              : 'Eastern Africa Network'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#A5A5A5]">
          {mode === 'fleet' && (
            <div className="flex flex-wrap items-center gap-1.5 font-sans">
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
                Offices
              </button>
              <button
                type="button"
                onClick={() => setShowCorridors((v) => !v)}
                className={`px-3 py-1.5 rounded-full text-[11px] border ${showCorridors ? 'border-[#D4AF37]/60 text-[#F4D58A] bg-[#D4AF37]/10' : 'border-white/15 text-slate-400'}`}
              >
                Routes
              </button>
            </div>
          )}
          {mode !== 'fleet' && (
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10">
              {canRenderGoogleMap ? 'Google Maps Platform · KE/UG/TZ/RW/DRC' : 'Corridor schematic fallback'}
            </span>
          )}
        </div>
      </div>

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
              className="w-full h-full"
            >
              <CorridorPolylines segments={segments} fitToActive={mode === 'shipment'} />

              {/* Supported Operating Country Markers (clearly labeled as Regions, never fake offices) */}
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
                        scale={1.05}
                      />
                    </AdvancedMarker>
                  )
                )}

              {/* Registered Company Offices & Warehouses (STRICTLY from Firestore) */}
              {(mode === 'network' || (mode === 'fleet' && showOffices)) &&
                activeOffices.map((office) => {
                  const pos = resolveLocationLatLng(office.city, office.country);
                  return (
                    <AdvancedMarker
                      key={`office-${office.id || office.name}`}
                      position={pos}
                      title={office.name}
                      onClick={() => setSelected({ kind: 'office', office, pos })}
                    >
                      <Pin
                        background="#D4AF37"
                        borderColor="#080808"
                        glyphColor="#080808"
                        glyphText="HQ"
                        scale={0.95}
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
                  <Pin background="#0369A1" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="A" scale={1.15} />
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
                  <Pin background="#650F12" borderColor="#D4AF37" glyphColor="#F4D58A" glyphText="B" scale={1.15} />
                </AdvancedMarker>
              )}

              {mode === 'shipment' && checkpointPos && lastLocation && (
                <AdvancedMarker
                  position={checkpointPos}
                  title={`Last verified checkpoint: ${lastLocation}`}
                  onClick={() =>
                    setSelected({
                      kind: 'checkpoint',
                      title:
                        trackingSource === 'gps_device'
                          ? 'Verified GPS Position'
                          : 'Operational Checkpoint (not live GPS)',
                      subtitle: `${lastLocation}${shipmentStatus ? ` · ${shipmentStatus}` : ''}`,
                      pos: checkpointPos,
                    })
                  }
                >
                  <Pin background="#D4AF37" borderColor="#080808" glyphColor="#080808" glyphText="!" scale={1.05} />
                </AdvancedMarker>
              )}

              {/* Fleet Mode GPS Markers (ONLY verified lat/lng from DB) */}
              {mode === 'fleet' &&
                gpsVehicles.map((v) => {
                  const pos = { lat: v.lastLat as number, lng: v.lastLng as number };
                  return (
                    <AdvancedMarker
                      key={`veh-${v.id || v.registrationNumber}`}
                      position={pos}
                      title={`${v.registrationNumber} (${v.status})`}
                      onClick={() => setSelected({ kind: 'vehicle', vehicle: v, pos })}
                    >
                      <Pin
                        background={v.status === 'On Route' ? '#0369A1' : v.status === 'Under Maintenance' ? '#650F12' : '#D4AF37'}
                        borderColor="#080808"
                        glyphColor={v.status === 'Available' ? '#080808' : '#FFFFFF'}
                        glyphText="T"
                        scale={1.05}
                      />
                    </AdvancedMarker>
                  );
                })}

              {selected && (
                <InfoWindow position={selected.pos} onCloseClick={() => setSelected(null)}>
                  <div className="text-[#080808] max-w-[240px] p-1 space-y-1">
                    {selected.kind === 'country' && (
                      <>
                        <p className="text-xs font-bold">{selected.country} ({COUNTRY_ANCHORS[selected.country].code})</p>
                        <p className="text-[11px] text-slate-600">Supported service region (not a registered branch marker).</p>
                        <p className="text-[11px] text-slate-700">{COUNTRY_ANCHORS[selected.country].role}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Key hubs: {COUNTRY_ANCHORS[selected.country].hubs.join(', ')}
                        </p>
                      </>
                    )}
                    {selected.kind === 'office' && (
                      <>
                        <p className="text-xs font-bold">{selected.office.name}</p>
                        <p className="text-[11px] text-[#650F12] font-semibold">{selected.office.officeType}</p>
                        <p className="text-[11px] text-slate-600">
                          {selected.office.city}, {selected.office.country}
                        </p>
                        {selected.office.address && <p className="text-[11px] text-slate-600">{selected.office.address}</p>}
                        {selected.office.email && <p className="text-[11px] font-mono text-slate-700">{selected.office.email}</p>}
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
                          Last GPS update: {formatTimestamp(selected.vehicle.lastGpsAt)}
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
            title="Eastern Africa Coverage Schematic"
            subtitle={
              quotaFallback
                ? 'Interactive Google Map temporarily paused due to quota limits.'
                : 'Configure VITE_GOOGLE_MAPS_API_KEY to activate live Google Maps.'
            }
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
            <span className="font-mono">
              Showing {gpsVehicles.length} vehicle{gpsVehicles.length === 1 ? '' : 's'} with verified GPS coordinates ({vehicles.length} total registered).
            </span>
            <span>No simulated vehicles. Connect GPS trackers or driver mobile updates to plot live trucks.</span>
          </>
        ) : mode === 'network' ? (
          <>
            <span>
              {activeOffices.length} registered office{activeOffices.length === 1 ? '' : 's'} · {activeRoutes.length} active corridor{activeRoutes.length === 1 ? '' : 's'}
            </span>
            <span>
              {activeRoutes.length > 0
                ? `Sample corridor rate from ${formatKes(activeRoutes[0].baseRateKes)}`
                : 'Only administrator-registered offices and routes are shown.'}
            </span>
          </>
        ) : (
          <>
            <span>
              {lastLocation
                ? `Last verified checkpoint: ${lastLocation}`
                : 'Coverage: Kenya · Uganda · Tanzania · Rwanda · DRC'}
            </span>
            {trackingSource !== 'gps_device' && (
              <span>Operational checkpoint updates are distinct from live GPS telemetry.</span>
            )}
          </>
        )}
      </div>
    </div>
  );
};
