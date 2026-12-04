import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface ArchivalImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClassName?: string;
  priority?: boolean;
  fit?: 'cover' | 'contain';
}

export function ArchivalImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'Documento de Archivo',
  aspectClassName = 'aspect-[4/3]',
  priority = false,
  fit = 'cover',
}: ArchivalImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F1F0EC] to-[#E5E2DA] border border-[#E2E8F0] text-[#4A5568] p-6 text-center ${aspectClassName} ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 text-[#0F2C59]/60 mb-3" strokeWidth={1.5} aria-hidden="true" />
        <span className="font-serif text-sm text-[#1A1A1A] font-medium">{fallbackLabel}</span>
        <span className="text-xs text-[#4A5568] mt-1">Acervo Histórico del Estado Zulia</span>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden bg-[#F1F0EC] ${
        fit === 'contain' ? 'flex items-center justify-center w-full' : aspectClassName
      } ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        onError={() => setHasError(true)}
        className={
          fit === 'contain'
            ? 'w-auto max-w-full h-auto max-h-[55vh] object-contain'
            : 'w-full h-full object-cover transition-transform duration-500 ease-out'
        }
      />
    </div>
  );
}
