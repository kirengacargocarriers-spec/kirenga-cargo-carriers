import React from 'react';

interface BrandMarkProps {
  logoUrl?: string;
  companyName: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  subtitle?: string;
  darkSurface?: boolean;
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-sm',
  xl: 'w-20 h-20 text-base',
} as const;

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoUrl,
  companyName,
  size = 'md',
  showWordmark = true,
  subtitle,
  darkSurface = true,
}) => {
  return (
    <div className="inline-flex items-center gap-3 min-w-0">
      {logoUrl ? (
        <div className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border border-[#D4AF37]/70 bg-[#080808] shrink-0 flex items-center justify-center`}>
          <img
            src={logoUrl}
            alt={companyName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>
      ) : (
        <div
          className={`${SIZE_CLASSES[size]} rounded-full border-2 border-[#D4AF37] bg-[#380808] text-[#F4D58A] font-brand font-bold tracking-wider shrink-0 flex items-center justify-center`}
          title="Upload your original emblem in Admin → Website & Branding"
        >
          KCC
        </div>
      )}
      {showWordmark && (
        <div className="min-w-0 text-left">
          <p
            className={`font-brand font-bold tracking-[0.06em] truncate leading-tight ${
              size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
            } ${darkSurface ? 'text-[#F4D58A]' : 'text-[#080808]'}`}
          >
            {companyName}
          </p>
          {subtitle && (
            <p className={`text-[10px] sm:text-[11px] truncate ${darkSurface ? 'text-[#D4AF37]' : 'text-[#650F12]'}`}>
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
