import { FileText } from 'lucide-react';
import { FEATURED_PIECE } from '../data/collections';
import { ArchivalImage } from './ArchivalImage';

interface FeaturedPieceSectionProps {
  onOpenFeaturedModal: () => void;
}

export function FeaturedPieceSection({ onOpenFeaturedModal }: FeaturedPieceSectionProps) {
  return (
    <section
      aria-labelledby="pieza-destacada-heading"
      className="bg-[#F1F0EC] border-y border-[#E2E8F0] py-10 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-14 items-center">
          {/* Museum Artifact Visual */}
          <div className="lg:col-span-5">
            <figure className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <ArchivalImage
                src={FEATURED_PIECE.imageUrl}
                alt={FEATURED_PIECE.imageAlt}
                fallbackLabel={FEATURED_PIECE.title}
                aspectClassName="aspect-[4/3] sm:aspect-[3/4]"
              />
              <figcaption className="px-4 py-3 text-xs font-serif italic text-[#4A5568] border-t border-[#E2E8F0]">
                {FEATURED_PIECE.caption}
              </figcaption>
            </figure>
          </div>

          {/* Curatorial Editorial Column */}
          <div className="lg:col-span-7">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              {FEATURED_PIECE.kicker}
            </p>
            <h2
              id="pieza-destacada-heading"
              className="mt-2.5 font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1A1A1A] leading-tight"
            >
              {FEATURED_PIECE.title}
            </h2>
            <p className="mt-3 text-base text-[#1A1A1A]/85 leading-relaxed max-w-2xl">
              {FEATURED_PIECE.subtitle}
            </p>
            <p className="mt-4 text-sm text-[#4A5568] leading-relaxed max-w-2xl">
              {FEATURED_PIECE.description}
            </p>

            {/* Accession Metadata Definition List */}
            <dl className="mt-8 border-t border-[#CBD5E1]/70 divide-y divide-[#CBD5E1]/70">
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Fecha de emisión
                </dt>
                <dd className="sm:col-span-2 text-sm font-medium text-[#1A1A1A] font-mono tabular-nums">
                  {FEATURED_PIECE.date}
                </dd>
              </div>
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Fondo de pertenencia
                </dt>
                <dd className="sm:col-span-2 text-sm text-[#1A1A1A]">{FEATURED_PIECE.fundName}</dd>
              </div>
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Signatura de referencia
                </dt>
                <dd className="sm:col-span-2 text-sm font-mono tabular-nums font-medium text-[#0F2C59]">
                  {FEATURED_PIECE.referenceCode}
                </dd>
              </div>
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Estado de conservación
                </dt>
                <dd className="sm:col-span-2 text-sm text-[#1A1A1A]">
                  {FEATURED_PIECE.conservationState}
                </dd>
              </div>
            </dl>

            <div className="mt-8">
              <button
                type="button"
                onClick={onOpenFeaturedModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>Consultar ficha técnica</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
