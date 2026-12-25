import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2 } from 'lucide-react';
import { CARGO_CATEGORIES, OPERATING_COUNTRIES } from '../../lib/constants';
import { submitCargoBooking } from '../../lib/dataService';
import { getFriendlyErrorMessage } from '../../lib/firebase';
import { FileUploader } from './FileUploader';
import type { CargoRoute } from '../../types';

interface BookingFormProps {
  customerUid?: string;
  defaultSenderName?: string;
  defaultSenderEmail?: string;
  defaultSenderPhone?: string;
  routes?: CargoRoute[];
  onSubmitted?: (result: { bookingRef: string; trackingNumber: string }) => void;
  onCreateAccount?: (email?: string) => void;
  compact?: boolean;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  customerUid,
  defaultSenderName = '',
  defaultSenderEmail = '',
  defaultSenderPhone = '',
  routes = [],
  onSubmitted,
  onCreateAccount,
  compact = false,
}) => {
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [senderPhone, setSenderPhone] = useState(defaultSenderPhone);
  const [senderEmail, setSenderEmail] = useState(defaultSenderEmail);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [originCountry, setOriginCountry] = useState('Kenya');
  const [originCity, setOriginCity] = useState('Nairobi');
  const [pickupAddress, setPickupAddress] = useState('');
  const [destinationCountry, setDestinationCountry] = useState('Uganda');
  const [destinationCity, setDestinationCity] = useState('Kampala');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [cargoCategory, setCargoCategory] = useState(CARGO_CATEGORIES[0]);
  const [cargoDescription, setCargoDescription] = useState('');
  const [weightKg, setWeightKg] = useState('100');
  const [quantity, setQuantity] = useState('1');
  const [dimensions, setDimensions] = useState('');
  const [preferredPickupDate, setPreferredPickupDate] = useState('');
  const [declaredValueKes, setDeclaredValueKes] = useState('');
  const [specialHandling, setSpecialHandling] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [docMeta, setDocMeta] = useState<{ id: string; fileUrl: string; fileName: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ bookingRef: string; trackingNumber: string } | null>(null);

  const matchingRoute = routes.find(
    (r) =>
      r.active &&
      r.originCountry === originCountry &&
      r.destinationCountry === destinationCountry
  );
  const estWeight = Math.max(0, Number(weightKg) || 0);
  const estimatedRateKes = matchingRoute
    ? matchingRoute.baseRateKes + matchingRoute.ratePerKgKes * estWeight
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!senderName.trim() || !senderPhone.trim() || !senderEmail.includes('@')) {
      setError('Please enter valid sender name, phone number, and email address.');
      return;
    }
    if (!receiverName.trim() || !receiverPhone.trim()) {
      setError('Please enter receiver name and phone number.');
      return;
    }
    if (!pickupAddress.trim() || !cargoDescription.trim()) {
      setError('Please enter pickup address and cargo description.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitCargoBooking({
        customerUid,
        senderName,
        senderPhone,
        senderEmail,
        receiverName,
        receiverPhone,
        originCountry,
        originCity,
        pickupAddress,
        destinationCountry,
        destinationCity,
        deliveryAddress: deliveryAddress || undefined,
        cargoCategory,
        cargoDescription,
        weightKg: Number(weightKg) || 1,
        quantity: Number(quantity) || 1,
        dimensions: dimensions || undefined,
        preferredPickupDate: preferredPickupDate || undefined,
        declaredValueKes: declaredValueKes ? Number(declaredValueKes) : undefined,
        specialHandling: specialHandling || undefined,
        deliveryInstructions: deliveryInstructions || undefined,
        documentUrl: docMeta?.fileUrl || undefined,
      });

      setResult({ bookingRef: created.bookingRef, trackingNumber: created.trackingNumber });
      onSubmitted?.({ bookingRef: created.bookingRef, trackingNumber: created.trackingNumber });
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6 md:p-8">
        <div className="flex flex-col md:flex-row gap-8 items-start justify-between">
          <div className="max-w-lg">
            <div className="flex items-center gap-2 text-emerald-700 text-sm font-semibold mb-2">
              <CheckCircle2 className="w-5 h-5" />
              <span>Booking Received</span>
            </div>
            <h3 className="text-2xl font-bold text-[#07111F] tracking-tight mb-3">
              Shipment request saved to operations queue
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Save your tracking number below. You can check milestone status immediately on the public tracking page without signing in. Operations will issue your confirmed shipping charge and KES invoice after review.
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-slate-200 mb-6">
              <div>
                <dt className="text-xs text-slate-500">Booking Reference</dt>
                <dd className="text-lg font-mono font-semibold text-[#07111F] tabular-nums mt-0.5">
                  {result.bookingRef}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Tracking Number</dt>
                <dd className="text-lg font-mono font-semibold text-[#0369A1] tabular-nums mt-0.5">
                  {result.trackingNumber}
                </dd>
              </div>
            </dl>
            {!customerUid && onCreateAccount && (
              <div className="mb-6 p-4 rounded-[18px] bg-gradient-to-r from-[#080808] to-[#380808] border border-[#D4AF37]/40 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#F4D58A] font-medium">
                  Create your customer account to manage your bookings and track your cargo.
                </p>
                <button
                  type="button"
                  onClick={() => onCreateAccount(senderEmail.trim().toLowerCase())}
                  className="px-4 py-2 rounded-[14px] bg-[#D4AF37] hover:bg-[#F4D58A] text-[#080808] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  Create Account
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-sm font-semibold text-[#07111F] border border-slate-300 rounded-[14px] hover:bg-slate-50 transition-colors"
              >
                Print confirmation
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setReceiverName('');
                  setReceiverPhone('');
                  setCargoDescription('');
                  setPickupAddress('');
                  setDeliveryAddress('');
                  setDocMeta(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#07111F] rounded-[14px] hover:bg-[#0F213D] transition-colors"
              >
                Book another shipment
              </button>
            </div>
          </div>
          <div className="p-4 border border-slate-200 rounded-[18px] bg-[#F8FAFC] flex flex-col items-center shrink-0">
            <QRCodeSVG value={result.trackingNumber} size={136} level="M" includeMargin={false} />
            <span className="mt-2.5 text-xs font-mono text-slate-600">{result.trackingNumber}</span>
          </div>
        </div>
      </div>
    );
  }

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-[14px] text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25 transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-700 mb-1.5';

  return (
    <form onSubmit={handleSubmit} className={`bg-white border border-slate-200 rounded-[24px] shadow-sm ${compact ? 'p-5 md:p-6' : 'p-6 md:p-8'} space-y-6`}>
      {error && (
        <div className="p-3.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-[14px]">
          {error}
        </div>
      )}

      <div>
        <h3 className="text-base font-bold text-[#07111F] mb-4 pb-2 border-b border-slate-200">
          1. Sender &amp; Receiver Details
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Sender full name *</label>
            <input required value={senderName} onChange={(e) => setSenderName(e.target.value)} className={inputCls} placeholder="Full name or company" />
          </div>
          <div>
            <label className={labelCls}>Sender phone *</label>
            <input required value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} className={inputCls} placeholder="+254..." />
          </div>
          <div>
            <label className={labelCls}>Sender email *</label>
            <input required type="email" value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} className={inputCls} placeholder="name@company.com" />
          </div>
          <div>
            <label className={labelCls}>Receiver full name *</label>
            <input required value={receiverName} onChange={(e) => setReceiverName(e.target.value)} className={inputCls} placeholder="Consignee name" />
          </div>
          <div>
            <label className={labelCls}>Receiver phone *</label>
            <input required value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} className={inputCls} placeholder="+256 / +255 / +250 / +243" />
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-[#07111F] mb-4 pb-2 border-b border-slate-200">
          2. Route &amp; Collection
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Origin country *</label>
            <select value={originCountry} onChange={(e) => setOriginCountry(e.target.value)} className={inputCls}>
              {OPERATING_COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Origin city / hub *</label>
            <input required value={originCity} onChange={(e) => setOriginCity(e.target.value)} className={inputCls} placeholder="e.g. Nairobi, Mombasa" />
          </div>
          <div>
            <label className={labelCls}>Pickup address *</label>
            <input required value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} className={inputCls} placeholder="Street, industrial area, warehouse" />
          </div>
          <div>
            <label className={labelCls}>Destination country *</label>
            <select value={destinationCountry} onChange={(e) => setDestinationCountry(e.target.value)} className={inputCls}>
              {OPERATING_COUNTRIES.map((c) => (
                <option key={c.code} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Destination city *</label>
            <input required value={destinationCity} onChange={(e) => setDestinationCity(e.target.value)} className={inputCls} placeholder="e.g. Kampala, Kigali, Goma" />
          </div>
          <div>
            <label className={labelCls}>Delivery address</label>
            <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className={inputCls} placeholder="Optional destination street" />
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-base font-bold text-[#07111F] mb-4 pb-2 border-b border-slate-200">
          3. Cargo Specifications
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2">
            <label className={labelCls}>Cargo category *</label>
            <select value={cargoCategory} onChange={(e) => setCargoCategory(e.target.value)} className={inputCls}>
              {CARGO_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Weight (kg) *</label>
            <input required type="number" min="0.1" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
          </div>
          <div>
            <label className={labelCls}>Packages / Qty *</label>
            <input required type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
          </div>
          <div className="md:col-span-2 lg:col-span-2">
            <label className={labelCls}>Cargo description *</label>
            <input required value={cargoDescription} onChange={(e) => setCargoDescription(e.target.value)} className={inputCls} placeholder="Describe contents clearly for customs & handling" />
          </div>
          <div>
            <label className={labelCls}>Dimensions (cm / L×W×H)</label>
            <input value={dimensions} onChange={(e) => setDimensions(e.target.value)} className={inputCls} placeholder="Optional" />
          </div>
          <div>
            <label className={labelCls}>Preferred pickup date</label>
            <input type="date" value={preferredPickupDate} onChange={(e) => setPreferredPickupDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Declared value (KES)</label>
            <input type="number" min="0" value={declaredValueKes} onChange={(e) => setDeclaredValueKes(e.target.value)} className={`${inputCls} font-mono tabular-nums`} placeholder="Optional" />
          </div>
          <div>
            <label className={labelCls}>Special handling</label>
            <input value={specialHandling} onChange={(e) => setSpecialHandling(e.target.value)} className={inputCls} placeholder="Fragile, upright, temperature" />
          </div>
          <div className="md:col-span-2">
            <label className={labelCls}>Delivery instructions</label>
            <input value={deliveryInstructions} onChange={(e) => setDeliveryInstructions(e.target.value)} className={inputCls} placeholder="Gate contact, receiving hours, notes" />
          </div>
        </div>

        <div className="mt-5">
          <FileUploader
            category="booking_doc"
            label="Supporting document (packing list / invoice — optional)"
            helperText="Upload PDF, PNG, JPEG, or WEBP packing lists or commercial invoices. Sign in required to attach files securely."
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            maxMb={10}
            dark={false}
            compact
            currentUrl={docMeta?.fileUrl}
            currentFileId={docMeta?.id}
            currentFileName={docMeta?.fileName}
            entityType="booking"
            onUploaded={(meta) =>
              setDocMeta({ id: meta.id, fileUrl: meta.fileUrl, fileName: meta.fileName })
            }
            onDeleted={() => setDocMeta(null)}
          />
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-slate-600">
          {estimatedRateKes !== null ? (
            <>
              Estimated corridor tariff:{' '}
              <span className="font-mono font-semibold text-[#07111F] tabular-nums">
                KES {estimatedRateKes.toLocaleString('en-KE')}
              </span>{' '}
              (subject to operations confirmation)
            </>
          ) : (
            <span>Final KES shipping charge confirmed by operations after review.</span>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-3 bg-[#380808] hover:bg-[#650F12] disabled:opacity-60 text-[#F4D58A] text-sm font-semibold rounded-[16px] transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          {submitting ? 'Submitting booking…' : 'Submit cargo booking'}
        </button>
      </div>
    </form>
  );
};
