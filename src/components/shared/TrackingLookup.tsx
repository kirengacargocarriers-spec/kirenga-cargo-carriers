import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Search } from 'lucide-react';
import { formatTimestamp } from '../../lib/constants';
import { lookupPublicTracking } from '../../lib/dataService';
import type { PublicTracking, PublicTrackingEvent } from '../../types';
import { CorridorMap } from './CorridorMap';
import { StatusText } from './StatusText';

interface TrackingLookupProps {
  initialQuery?: string;
  compact?: boolean;
}

export const TrackingLookup: React.FC<TrackingLookupProps> = ({
  initialQuery = '',
  compact = false,
}) => {
  const [queryText, setQueryText] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [tracking, setTracking] = useState<PublicTracking | null>(null);
  const [events, setEvents] = useState<PublicTrackingEvent[]>([]);

  async function handleSearch(e?: React.FormEvent) {
    e?.preventDefault();
    if (!queryText.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await lookupPublicTracking(queryText);
      setTracking(res.tracking);
      setEvents(res.events);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSearch}
        className={`flex flex-col sm:flex-row gap-2.5 ${compact ? '' : 'max-w-2xl'}`}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value.toUpperCase())}
            placeholder="Enter tracking number (e.g. KCC-26-XXXXXX)"
            aria-label="Tracking number"
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-md text-sm font-mono text-[#0F172A] placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-[#07111F] hover:bg-[#0F213D] disabled:opacity-60 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? 'Searching…' : 'Track shipment'}
        </button>
      </form>

      {searched && !loading && !tracking && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
          No shipment record found for <span className="font-mono font-semibold text-[#07111F]">{queryText}</span>. Check the tracking number on your booking confirmation or invoice and try again.
        </div>
      )}

      {tracking && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="p-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Tracking Reference</p>
                <h3 className="text-2xl font-mono font-semibold text-[#07111F] tabular-nums mt-0.5">
                  {tracking.trackingNumber}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5">
                  <StatusText value={tracking.status} />
                  <span aria-hidden="true">·</span>
                  <span>
                    {tracking.trackingSource === 'gps_device'
                      ? 'GPS Telemetry'
                      : 'Verified Operational Update'}
                  </span>
                  {tracking.deliveryConfirmed && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-semibold">Delivery Confirmed</span>
                    </>
                  )}
                </div>
              </div>
              <div className="p-2 border border-slate-200 rounded-md bg-white shrink-0">
                <QRCodeSVG value={tracking.trackingNumber} size={76} level="M" />
              </div>
            </div>

            <div className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Origin</p>
                <p className="font-semibold text-[#07111F] mt-0.5">
                  {tracking.originCity}, {tracking.originCountry}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Destination</p>
                <p className="font-semibold text-[#07111F] mt-0.5">
                  {tracking.destinationCity}, {tracking.destinationCountry}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Cargo</p>
                <p className="font-medium text-slate-800 mt-0.5">{tracking.cargoCategory}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Weight / Quantity</p>
                <p className="font-mono text-slate-800 tabular-nums mt-0.5">
                  {tracking.weightKg} kg · {tracking.quantity} pcs
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Estimated Delivery</p>
                <p className="font-medium text-slate-800 mt-0.5">
                  {tracking.estimatedDelivery || 'Pending confirmation'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Last Updated</p>
                <p className="font-mono text-xs text-slate-700 tabular-nums mt-1">
                  {formatTimestamp(tracking.updatedAt)}
                </p>
              </div>
            </div>

            <div className="p-6">
              <h4 className="text-sm font-bold text-[#07111F] mb-4">Shipment Milestone History</h4>
              {events.length === 0 ? (
                <p className="text-sm text-slate-500">No milestone checkpoints recorded yet.</p>
              ) : (
                <ol className="space-y-4">
                  {[...events].reverse().map((ev, idx) => (
                    <li
                      key={ev.id || idx}
                      className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold text-[#07111F]">{ev.status}</span>
                          <span className="text-slate-400" aria-hidden="true">·</span>
                          <span className="text-slate-700">{ev.location}</span>
                        </div>
                        {ev.publicNote && (
                          <p className="text-xs text-slate-600 mt-1">{ev.publicNote}</p>
                        )}
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                        {formatTimestamp(ev.recordedAt)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-[11px] text-slate-400 mt-4">
                Personal contact details are hidden from public tracking to protect customer privacy.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <CorridorMap
              originCountry={tracking.originCountry}
              originCity={tracking.originCity}
              destinationCountry={tracking.destinationCountry}
              destinationCity={tracking.destinationCity}
              lastLocation={tracking.lastLocation}
              trackingSource={tracking.trackingSource}
            />
          </div>
        </div>
      )}
    </div>
  );
};
