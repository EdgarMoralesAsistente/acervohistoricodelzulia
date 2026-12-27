import { ArrowRight, CalendarCheck, Compass, Search } from 'lucide-react';
import { HERO_MEDIA } from '../data/collections';
import { ArchivalImage } from './ArchivalImage';

interface HeroSectionProps {
  totalCount: number;
  institutionCount: number;
  hours: string;
  onOpenSearchSubpage: () => void;
  onOpenReservationModal: () => void;
  onOpenGuidedTourModal?: () => void;
}

export function HeroSection({
  totalCount,
  institutionCount,
  hours,
  onOpenSearchSubpage,
  onOpenReservationModal,
  onOpenGuidedTourModal,
}: HeroSectionProps) {
  return (
    <section id="inicio" className="pt-6 pb-8 sm:pt-10 sm:pb-14 lg:pt-14 lg:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[#B48A3E]">
              Patrimonio y Memoria Documental · Maracaibo, Estado Zulia
            </p>
            <h1 className="mt-2 sm:mt-3 font-serif text-[clamp(1.85rem,4vw,3.5rem)] font-semibold leading-[1.12] tracking-tight text-[#1A1A1A] max-w-2xl">
              Custodios de la memoria escrita y documental del Zulia
            </h1>
            <p className="mt-3 sm:mt-5 text-sm sm:text-lg text-[#4A5568] leading-relaxed max-w-2xl">
              Preservamos, catalogamos y ponemos al servicio de investigadores y ciudadanos los fondos históricos regionales, la colección seriada de Gacetas Oficiales, la prensa marabina y la Biblioteca de Temas Zulianos.
            </p>

            <div className="mt-5 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onOpenSearchSubpage}
                className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                <span>Explorar Buscador Documental</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenReservationModal}
                className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>Solicitar turno en sala</span>
              </button>

              {onOpenGuidedTourModal && (
                <button
                  type="button"
                  onClick={onOpenGuidedTourModal}
                  className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#B48A3E]/60 hover:bg-[#0F2C59] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                  <span>Agendar visita guiada</span>
                </button>
              )}
            </div>

            <div className="mt-5 sm:mt-8 pt-4 sm:pt-6 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 sm:gap-y-2 text-xs sm:text-sm text-[#4A5568]">
              <span>
                <strong className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                  {totalCount}
                </strong>{' '}
                registros catalogados
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                  {institutionCount}
                </strong>{' '}
                instituciones custodias
              </span>
              <span aria-hidden="true">·</span>
              <span>{hours}</span>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col">
            <figure className="flex-1 flex flex-col bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <ArchivalImage
                src={HERO_MEDIA.imageUrl}
                alt={HERO_MEDIA.imageAlt}
                fallbackLabel="Sala de Lectura y Fondos Históricos"
                aspectClassName="aspect-[16/10] sm:aspect-[4/3] lg:aspect-auto lg:flex-1 min-h-[190px] sm:min-h-[280px]"
                priority
              />
              <figcaption className="px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs font-serif italic text-[#4A5568] border-t border-[#E2E8F0] bg-[#FFFFFF]">
                {HERO_MEDIA.caption}
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
