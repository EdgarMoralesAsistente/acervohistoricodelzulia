import { ArrowRight } from 'lucide-react';
import { COLLECTION_FUNDS } from '../data/collections';
import type { CollectionFund } from '../types/archive';
import { ArchivalImage } from './ArchivalImage';

interface CollectionsSectionProps {
  activeFundId: CollectionFund['id'] | null;
  onExploreFund: (fund: CollectionFund) => void;
}

export function CollectionsSection({ activeFundId, onExploreFund }: CollectionsSectionProps) {
  return (
    <section id="colecciones" aria-labelledby="colecciones-heading" className="py-10 lg:py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 md:gap-4 pb-6 md:pb-8 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Estructura Archivística y Bibliográfica
            </p>
            <h2
              id="colecciones-heading"
              className="mt-2 font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1A1A1A]"
            >
              Fondos y Colecciones Principales
            </h2>
          </div>
          <p className="text-sm text-[#4A5568] max-w-md leading-relaxed">
            Cuatro áreas medulares articulan la custodia documental, la bibliografía regional y los procesos técnicos de preservación.
          </p>
        </div>

        <p className="md:hidden mt-4 text-[11px] font-medium text-[#B48A3E]">
          Desliza para explorar los 4 fondos →
        </p>

        <div className="mt-3 md:mt-10 flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 no-scrollbar md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 md:gap-8">
          {COLLECTION_FUNDS.map((fund) => {
            const isSelected = activeFundId === fund.id;
            const anchorId = fund.id === 'biblioteca-zuliana' ? 'biblioteca' : undefined;

            return (
              <article
                key={fund.id}
                id={anchorId}
                className={`w-[85vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none md:shrink bg-white border rounded-lg overflow-hidden flex flex-col transition-colors scroll-mt-24 ${
                  isSelected ? 'border-[#0F2C59]' : 'border-[#E2E8F0]'
                }`}
              >
                <ArchivalImage
                  src={fund.imageUrl}
                  alt={fund.imageAlt}
                  fallbackLabel={fund.title}
                  aspectClassName="aspect-[16/10]"
                />

                <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between gap-5 sm:gap-6">
                  <div>
                    {/* Quiet unboxed metadata line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A5568]">
                      <span className="font-medium text-[#B48A3E]">{fund.fundLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{fund.chronology}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{fund.volumeEstimate}</span>
                    </div>

                    <h3 className="mt-2.5 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]">
                      {fund.title}
                    </h3>

                    <p className="mt-3 text-sm text-[#4A5568] leading-relaxed">
                      {fund.description}
                    </p>

                    <ul className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-1.5 text-xs sm:text-sm text-[#1A1A1A]">
                      {fund.highlights.map((highlight) => (
                        <li key={highlight} className="flex items-start gap-2">
                          <span className="text-[#B48A3E] font-mono select-none" aria-hidden="true">
                            —
                          </span>
                          <span>{highlight}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onExploreFund(fund)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:bg-[#0F2C59] hover:text-white hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
                    >
                      <span>Explorar fondo</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
