import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { INSTITUTIONAL_BRANCHES, INSTITUTIONAL_METRICS } from '../data/collections';
import { ArchivalImage } from './ArchivalImage';

interface InstitutionalMetricsProps {
  onSelectInstitution?: (institution: string) => void;
}

const AUTO_SLIDE_INTERVAL_MS = 4000;
const INTERACTION_PAUSE_MS = 5000;

export function InstitutionalMetrics({ onSelectInstitution }: InstitutionalMetricsProps) {
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const activeSlideRef = useRef(0);
  const pausedUntilRef = useRef(0);

  const handleJumpToSection = (sectionId: string, branchName: string) => {
    if (sectionId === 'catalogo' && onSelectInstitution) {
      onSelectInstitution(branchName);
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToSlide = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
    const container = carouselRef.current;
    if (!container) return;
    const card = container.children.item(index) as HTMLElement | null;
    if (!card) return;
    const targetLeft = card.offsetLeft - container.offsetLeft;
    container.scrollTo({ left: targetLeft, behavior });
    activeSlideRef.current = index;
    setActiveSlide(index);
  }, []);

  const pauseAutoSlide = useCallback(() => {
    pausedUntilRef.current = Date.now() + INTERACTION_PAUSE_MS;
  }, []);

  useEffect(() => {
    const container = carouselRef.current;
    if (!container) return undefined;

    const handleScroll = () => {
      if (container.scrollWidth <= container.clientWidth + 4) return;
      const cards = Array.from(container.children) as HTMLElement[];
      if (cards.length === 0) return;
      const currentLeft = container.scrollLeft;
      let closestIdx = 0;
      let minDist = Infinity;
      cards.forEach((card, idx) => {
        const dist = Math.abs(card.offsetLeft - container.offsetLeft - currentLeft);
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });
      activeSlideRef.current = closestIdx;
      setActiveSlide(closestIdx);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return undefined;

    const timer = window.setInterval(() => {
      const container = carouselRef.current;
      if (!container) return;
      if (container.scrollWidth <= container.clientWidth + 4) return;
      if (document.hidden) return;
      if (Date.now() < pausedUntilRef.current) return;

      const next = (activeSlideRef.current + 1) % INSTITUTIONAL_BRANCHES.length;
      scrollToSlide(next, 'smooth');
    }, AUTO_SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [scrollToSlide]);

  return (
    <section
      id="institucion"
      aria-labelledby="indicadores-heading"
      className="bg-white border-y border-[#E2E8F0] scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 md:gap-4 pb-6 md:pb-8 border-b border-[#E2E8F0]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              La Institución · Estructura Patrimonial
            </p>
            <h2
              id="indicadores-heading"
              className="mt-2 font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1A1A1A]"
            >
              Tres instituciones custodias de la memoria zuliana
            </h2>
          </div>
          <p className="text-sm text-[#4A5568] max-w-md leading-relaxed">
            El Acervo Histórico del Estado Zulia integra la rectoría archivística regional junto a dos espacios museísticos fundamentales del patrimonio histórico de Maracaibo.
          </p>
        </div>

        {/* Three Constituent Institutions Grid (auto-sliding horizontal snap carousel on mobile/tablet) */}
        <div
          ref={carouselRef}
          onTouchStart={pauseAutoSlide}
          onPointerDown={pauseAutoSlide}
          onMouseEnter={pauseAutoSlide}
          onFocusCapture={pauseAutoSlide}
          className="mt-6 lg:mt-10 flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-4 px-4 pb-2 no-scrollbar lg:mx-0 lg:px-0 lg:pb-0 lg:grid lg:grid-cols-3 lg:gap-8 items-stretch"
        >
          {INSTITUTIONAL_BRANCHES.map((branch) => (
            <article
              key={branch.id}
              className="w-[85vw] max-w-[340px] shrink-0 snap-start lg:w-auto lg:max-w-none lg:shrink bg-[#F9F9F7]/50 border border-[#E2E8F0] rounded-lg overflow-hidden flex flex-col"
            >
              <ArchivalImage
                src={branch.imageUrl}
                alt={branch.imageAlt}
                fallbackLabel={branch.name}
                aspectClassName="aspect-[16/10] lg:aspect-[4/3]"
              />

              <div className="p-5 lg:p-6 flex-1 flex flex-col justify-between gap-5 lg:gap-6">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A5568]">
                    <span className="font-mono font-medium text-[#0F2C59] tabular-nums">
                      {branch.indexLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#B48A3E]">{branch.roleLabel}</span>
                  </div>

                  <h3 className="mt-2.5 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]">
                    {branch.name}
                  </h3>

                  <p className="mt-3 text-sm text-[#4A5568] leading-relaxed">
                    {branch.description}
                  </p>

                  <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#4A5568] mb-2.5">
                      {branch.servicesHeading}
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[#1A1A1A]">
                      {branch.services.map((service) => (
                        <li key={service} className="flex items-start gap-2">
                          <span
                            className="text-[#B48A3E] font-mono select-none"
                            aria-hidden="true"
                          >
                            —
                          </span>
                          <span>{service}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleJumpToSection(branch.targetSectionId, branch.name)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:bg-[#0F2C59] hover:text-white hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{branch.actionLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* Discreet pagination dots for mobile/tablet auto-sliding carousel */}
        <div
          className="lg:hidden mt-3 flex items-center justify-center gap-2"
          aria-label="Indicador de instituciones"
        >
          {INSTITUTIONAL_BRANCHES.map((branch, idx) => {
            const isActive = activeSlide === idx;
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => {
                  pauseAutoSlide();
                  scrollToSlide(idx, 'smooth');
                }}
                aria-label={`Ver ${branch.name}`}
                aria-current={isActive ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isActive ? 'w-6 bg-[#0F2C59]' : 'w-1.5 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                }`}
              />
            );
          })}
        </div>

        {/* Institutional Metrics Strip */}
        <div className="mt-8 lg:mt-12 pt-6 lg:pt-8 border-t border-[#E2E8F0]">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-5 sm:gap-0 sm:divide-x divide-[#E2E8F0]">
            {INSTITUTIONAL_METRICS.map((metric, index) => (
              <div
                key={metric.id}
                className={`py-0 ${
                  index === 0
                    ? 'sm:pr-6'
                    : index === INSTITUTIONAL_METRICS.length - 1
                      ? 'sm:pl-6'
                      : 'sm:px-6'
                }`}
              >
                <p className="font-mono text-xl sm:text-3xl font-medium text-[#0F2C59] tabular-nums tracking-tight">
                  {metric.value}
                </p>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm font-semibold text-[#1A1A1A]">
                  {metric.label}
                </p>
                <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-sm text-[#4A5568] leading-snug sm:leading-relaxed">
                  {metric.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

