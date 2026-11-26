import React, { useState } from 'react';
import { Coffee, Salad, Utensils } from 'lucide-react';
import type { RecipeCategory } from '../types';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: RecipeCategory;
  className?: string;
}) {
  switch (category) {
    case 'Primi':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M18.6 3.2a.75.75 0 0 1 .95.47l.45 1.35a.75.75 0 0 1-1.42.47l-.45-1.35a.75.75 0 0 1 .47-.94ZM15.2 2.4a.75.75 0 0 1 .9.56l1.75 7.04H20a1 1 0 0 1 .99 1.14A9 9 0 0 1 3.01 11.14 1 1 0 0 1 4 10h10.22l-1.57-6.3a.75.75 0 0 1 .55-.9l2-.4Z" />
        </svg>
      );
    case 'Secondi':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M11.5 6.5c3.2 0 5.9 1.7 7.4 4.2l2.6-2.2a.75.75 0 0 1 1.24.57v5.96a.75.75 0 0 1-1.24.57l-2.6-2.2c-1.5 2.5-4.2 4.1-7.4 4.1-4.1 0-7.7-2.2-9.6-5.1a.75.75 0 0 1 0-.8c1.9-2.9 5.5-5.1 9.6-5.1Zm-5 4.25a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z" />
        </svg>
      );
    case 'Dolci':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M14.5 5.2a1.8 1.8 0 0 1 2.9 1.44c0 .44-.16.84-.42 1.15l3.24 1.56A1.5 1.5 0 0 1 21 10.7V13H3v-1.7a1.5 1.5 0 0 1 .85-1.35l9.4-4.5c.38-.18.82-.28 1.25-.25ZM3 14.5h18V19a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19v-4.5Z" />
        </svg>
      );
    case 'Lievitati':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 6.2c5.3 0 9.5 2.5 9.5 6.2 0 2.9-2.1 4.9-5.2 4.9H7.7C4.6 17.3 2.5 15.3 2.5 12.4c0-3.7 4.2-6.2 9.5-6.2Zm-3.1 2.8-1.5 2.9a.7.7 0 1 0 1.24.64l1.5-2.9a.7.7 0 0 0-1.24-.64Zm3.6 0-1.5 2.9a.7.7 0 1 0 1.24.64l1.5-2.9a.7.7 0 0 0-1.24-.64Zm3.6 0-1.5 2.9a.7.7 0 1 0 1.24.64l1.5-2.9a.7.7 0 0 0-1.24-.64Z" />
        </svg>
      );
    case 'Colazione':
      return <Coffee className={className} aria-hidden="true" />;
    case 'Contorni':
      return <Salad className={className} aria-hidden="true" />;
    default:
      return <Utensils className={className} aria-hidden="true" />;
  }
}

export function RecipeImage({
  src,
  alt,
  className = '',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-neutral-100 via-neutral-50 to-neutral-200/80 text-neutral-500 p-4 text-center ${className}`}
      >
        <Utensils className="w-7 h-7 mb-2 text-neutral-400" aria-hidden="true" />
        <span className="text-xs font-medium text-neutral-600 line-clamp-2 max-w-[16ch]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${className}`}
    />
  );
}
