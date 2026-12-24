import React, { useState } from 'react';
import { Truck } from 'lucide-react';
import { isValidHttpUrl } from '../../lib/constants';

interface MediaFallbackProps {
  src?: string;
  alt: string;
  className?: string;
  title?: string;
  priority?: boolean;
}

export const MediaFallback: React.FC<MediaFallbackProps> = ({
  src,
  alt,
  className = '',
  title,
  priority = false,
}) => {
  const [failed, setFailed] = useState(false);
  const valid = Boolean(src && isValidHttpUrl(src) && !failed);

  if (!valid) {
    return (
      <div
        className={`bg-gradient-to-br from-[#081325] via-[#0F213D] to-[#173057] flex flex-col items-center justify-center p-6 text-slate-300 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Truck className="w-8 h-8 text-[#C9A227]/80 mb-2" strokeWidth={1.5} />
        {title && (
          <span className="text-xs font-medium text-center text-slate-200 max-w-[180px] truncate">
            {title}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
