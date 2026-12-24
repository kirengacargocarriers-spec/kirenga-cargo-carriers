import React from 'react';

interface StatusTextProps {
  value: string;
  className?: string;
}

function getToneClass(value: string): string {
  const v = value.toLowerCase();
  if (
    v.includes('delivered') ||
    v.includes('confirmed') ||
    v === 'paid' ||
    v === 'verified' ||
    v === 'active' ||
    v === 'available' ||
    v === 'resolved'
  ) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200/80';
  }
  if (
    v.includes('transit') ||
    v.includes('dispatched') ||
    v.includes('route') ||
    v.includes('out for delivery') ||
    v.includes('processing') ||
    v.includes('in progress') ||
    v.includes('assigned')
  ) {
    return 'bg-sky-50 text-[#0369A1] border-sky-200/80';
  }
  if (
    v.includes('pending') ||
    v.includes('hold') ||
    v.includes('partial') ||
    v.includes('received') ||
    v.includes('maintenance') ||
    v.includes('unpaid') ||
    v.includes('open')
  ) {
    return 'bg-amber-50 text-amber-800 border-amber-200/80';
  }
  if (
    v.includes('cancel') ||
    v.includes('suspend') ||
    v.includes('reject') ||
    v.includes('overdue') ||
    v.includes('void') ||
    v.includes('urgent')
  ) {
    return 'bg-[#650F12]/10 text-[#650F12] border-[#650F12]/25';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export const StatusText: React.FC<StatusTextProps> = ({ value, className = '' }) => {
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-semibold leading-none whitespace-nowrap ${getToneClass(value)} ${className}`}
    >
      {value}
    </span>
  );
};
