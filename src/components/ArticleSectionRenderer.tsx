import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { BulletinSection } from '../types/archive';
import { ArchivalImage } from './ArchivalImage';

interface ArticleSectionRendererProps {
  section: BulletinSection;
  sectionIndex: number;
  isFirstProse?: boolean;
  compact?: boolean;
}

export function ArticleSectionRenderer({
  section,
  sectionIndex,
  isFirstProse = false,
  compact = false,
}: ArticleSectionRendererProps) {
  const [previewImgError, setPreviewImgError] = useState(false);
  const blockType = section.blockType || 'section';
  const heading = section.heading.trim();
  const paragraphs = section.paragraphs.map((p) => p.trim()).filter(Boolean);

  if (blockType === 'heading') {
    if (!heading) return null;
    return (
      <h3
        className={`font-serif font-semibold text-[#1A1A1A] ${
          compact ? 'text-base pt-2' : 'text-lg sm:text-xl pt-2'
        }`}
      >
        {heading}
      </h3>
    );
  }

  if (blockType === 'subheading') {
    if (!heading) return null;
    return (
      <h4
        className={`font-serif font-semibold text-[#0F2C59] ${
          compact ? 'text-sm pt-1' : 'text-base sm:text-lg pt-1'
        }`}
      >
        {heading}
      </h4>
    );
  }

  if (blockType === 'quote') {
    const quoteText = paragraphs.join(' ') || heading;
    if (!quoteText) return null;
    return (
      <blockquote
        className={`border-y border-[#E2E8F0] space-y-1.5 ${
          compact ? 'py-3.5' : 'py-6 space-y-2'
        }`}
      >
        <p
          className={`font-serif italic text-[#1A1A1A] leading-relaxed ${
            compact ? 'text-sm' : 'text-lg sm:text-xl'
          }`}
        >
          «{quoteText}»
        </p>
        {(section.attribution?.trim() || (paragraphs.length > 0 && heading)) && (
          <footer className="text-xs text-[#4A5568]">
            — {section.attribution?.trim() || heading}
          </footer>
        )}
      </blockquote>
    );
  }

  if (blockType === 'image') {
    const src = section.imageUrl?.trim() || '';
    const caption = section.imageCaption?.trim() || heading;
    if (!src && !caption) return null;

    if (!compact) {
      return (
        <figure className="space-y-2">
          {src && (
            <ArchivalImage
              src={src}
              alt={caption || 'Imagen ilustrativa del artículo'}
              fallbackLabel={caption || 'Documento visual'}
              aspectClassName="aspect-[16/10]"
              className="rounded-md border border-[#E2E8F0]"
            />
          )}
          {caption && (
            <figcaption className="text-xs font-serif italic text-[#4A5568] leading-relaxed">
              {caption}
            </figcaption>
          )}
        </figure>
      );
    }

    return (
      <figure className="space-y-1.5">
        {src && !previewImgError ? (
          <img
            src={src}
            alt={caption || 'Imagen ilustrativa del artículo'}
            referrerPolicy="no-referrer"
            onError={() => setPreviewImgError(true)}
            className="w-full aspect-[16/10] object-cover rounded border border-[#E2E8F0] bg-[#F1F0EC]"
          />
        ) : (
          <div className="w-full aspect-[16/10] rounded border border-[#E2E8F0] bg-[#F1F0EC] flex flex-col items-center justify-center p-4 text-center">
            <BookOpen className="w-5 h-5 text-[#0F2C59]/60 mb-1.5" aria-hidden="true" />
            <p className="text-[11px] font-medium text-[#4A5568]">
              {caption || 'Seleccione o ingrese una imagen'}
            </p>
          </div>
        )}
        {caption && (
          <figcaption className="text-[11px] font-serif italic text-[#4A5568] leading-snug">
            {caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (blockType === 'list') {
    if (!heading && paragraphs.length === 0) return null;
    const items = paragraphs.flatMap((p) =>
      p
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
    );
    return (
      <section className={compact ? 'space-y-2' : 'space-y-3'}>
        {heading && (
          <h4
            className={`font-serif font-semibold text-[#1A1A1A] ${
              compact ? 'text-sm' : 'text-base sm:text-lg'
            }`}
          >
            {heading}
          </h4>
        )}
        {items.length > 0 && (
          <ul
            className={`list-disc pl-5 space-y-1.5 text-[#1A1A1A]/90 ${
              compact ? 'text-xs leading-relaxed' : 'text-sm sm:text-base leading-[1.7]'
            }`}
          >
            {items.map((item, idx) => (
              <li key={`${sectionIndex}-li-${idx}`}>{item}</li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  if (blockType === 'callout') {
    if (!heading && paragraphs.length === 0) return null;
    return (
      <aside
        className={`bg-white border border-[#E2E8F0] rounded-md ${
          compact ? 'p-3.5 space-y-1.5' : 'p-5 space-y-2'
        }`}
      >
        {heading && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
            {heading}
          </p>
        )}
        {paragraphs.map((p, idx) => (
          <p
            key={`${sectionIndex}-co-${idx}`}
            className={`text-[#1A1A1A]/90 leading-relaxed ${
              compact ? 'text-xs' : 'text-sm'
            }`}
          >
            {p}
          </p>
        ))}
      </aside>
    );
  }

  if (blockType === 'paragraph') {
    if (paragraphs.length === 0 && !heading) return null;
    return (
      <div className={compact ? 'space-y-2' : 'space-y-3.5'}>
        {paragraphs.map((paragraph, pIdx) => (
          <p
            key={`${sectionIndex}-p-${pIdx}`}
            className={`text-[#1A1A1A]/90 ${
              compact
                ? 'text-xs leading-relaxed'
                : 'text-sm sm:text-base leading-[1.78]'
            } ${
              !compact && isFirstProse && pIdx === 0
                ? 'first-letter:text-4xl first-letter:font-serif first-letter:font-semibold first-letter:text-[#0F2C59] first-letter:float-left first-letter:mr-2.5 first-letter:leading-none'
                : ''
            }`}
          >
            {paragraph}
          </p>
        ))}
      </div>
    );
  }

  // Default: 'section' (heading + paragraphs)
  if (!heading && paragraphs.length === 0) return null;
  return (
    <section className={compact ? 'space-y-2' : 'space-y-3.5'}>
      {heading && (
        <h3
          className={`font-serif font-semibold text-[#1A1A1A] ${
            compact ? 'text-sm pt-1' : 'text-lg sm:text-xl pt-2'
          }`}
        >
          {heading}
        </h3>
      )}
      {paragraphs.map((paragraph, pIdx) => (
        <p
          key={`${sectionIndex}-sec-${pIdx}`}
          className={`text-[#1A1A1A]/90 ${
            compact
              ? 'text-xs leading-relaxed'
              : 'text-sm sm:text-base leading-[1.78]'
          } ${
            !compact && isFirstProse && pIdx === 0
              ? 'first-letter:text-4xl first-letter:font-serif first-letter:font-semibold first-letter:text-[#0F2C59] first-letter:float-left first-letter:mr-2.5 first-letter:leading-none'
              : ''
          }`}
        >
          {paragraph}
        </p>
      ))}
    </section>
  );
}
