import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Newspaper,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { PRESS_CATEGORIES, PRESS_ENTRIES } from '../data/collections';
import type { BulletinEntry, BulletinItemType } from '../types/archive';
import { ArchivalImage } from './ArchivalImage';

interface PressEventsSectionProps {
  entries?: BulletinEntry[];
  pressCategories?: string[];
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  onSelectEntry: (entry: BulletinEntry) => void;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function PressEventsSection({
  entries,
  pressCategories,
  selectedTag,
  onSelectTag,
  onSelectEntry,
}: PressEventsSectionProps) {
  const activeEntries = entries ?? PRESS_ENTRIES;
  const [selectedCategory, setSelectedCategory] = useState<BulletinItemType>('Todo');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showAllSecondary, setShowAllSecondary] = useState<boolean>(false);

  const filterCategories = useMemo(() => {
    const baseLines =
      pressCategories && pressCategories.length > 0
        ? pressCategories
        : PRESS_CATEGORIES;
    const seen = new Set<string>(['todo']);
    const list: string[] = ['Todo'];
    for (const line of baseLines) {
      const clean = line.trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    for (const entry of activeEntries) {
      const clean = (entry.type || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    }
    return list;
  }, [activeEntries, pressCategories]);

  useEffect(() => {
    if (selectedCategory !== 'Todo' && !filterCategories.includes(selectedCategory)) {
      setSelectedCategory('Todo');
    }
  }, [filterCategories, selectedCategory]);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const entry of activeEntries) {
      for (const tag of entry.tags) {
        tagSet.add(tag);
      }
    }
    return Array.from(tagSet);
  }, [activeEntries]);

  const visibleEntries = useMemo(() => {
    const normalizedQuery = normalizeText(searchTerm.trim());

    return activeEntries.filter((entry) => {
      if (selectedCategory !== 'Todo' && entry.type !== selectedCategory) {
        return false;
      }
      if (selectedTag && !entry.tags.includes(selectedTag)) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }

      const haystack = normalizeText(
        [
          entry.title,
          entry.subtitle,
          entry.summary,
          entry.author.name,
          entry.author.role,
          entry.type,
          entry.doiOrFolio,
          entry.tags.join(' '),
          entry.sources.map((s) => `${s.citation} ${s.archiveCode ?? ''}`).join(' '),
        ].join(' ')
      );
      return haystack.includes(normalizedQuery);
    });
  }, [activeEntries, selectedCategory, selectedTag, searchTerm]);

  const hasActiveFilters =
    selectedCategory !== 'Todo' || Boolean(selectedTag) || searchTerm.trim().length > 0;

  const leadEntry = visibleEntries[0] ?? null;
  const secondaryEntries = visibleEntries.slice(1);
  const displayedSecondaryEntries = showAllSecondary
    ? secondaryEntries
    : secondaryEntries.slice(0, 3);

  const handleClearFilters = () => {
    setSelectedCategory('Todo');
    onSelectTag(null);
    setSearchTerm('');
  };

  return (
    <section
      id="prensa"
      aria-labelledby="prensa-heading"
      className="bg-[#F9F9F7] border-b border-[#E2E8F0] py-16 lg:py-24 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Press Masthead */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E2E8F0]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Sala de Prensa, Agenda Institucional y Actividades Públicas
            </p>
            <h2
              id="prensa-heading"
              className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1A1A1A] text-balance"
            >
              Prensa y Eventos
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4A5568] leading-relaxed">
              Notas oficiales, agenda de coloquios, exposiciones documentales, jornadas de digitalización y convocatorias abiertas emitidas por el equipo de prensa del Acervo Histórico del Estado Zulia.
            </p>
          </div>

          {/* Search box */}
          <div className="w-full lg:w-80 shrink-0">
            <label htmlFor="prensa-busqueda" className="sr-only">
              Buscar noticias o eventos por título, vocería, etiqueta o referencia
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#4A5568] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="prensa-busqueda"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar noticia, evento, vocería..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:border-[#0F2C59]"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs & Interactive Tag Index */}
        <div className="py-5 border-b border-[#E2E8F0] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              role="group"
              aria-label="Filtrar noticias y eventos por categoría"
              className="flex flex-wrap items-center gap-1.5"
            >
              {filterCategories.map((category) => {
                const isActive = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    aria-pressed={isActive}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                        : 'bg-white text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4 text-xs text-[#4A5568] shrink-0">
              <span className="font-mono tabular-nums">
                {visibleEntries.length}{' '}
                {visibleEntries.length === 1
                  ? 'publicación vigente'
                  : 'publicaciones vigentes'}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive Tag Filter Bar (hidden on mobile) */}
          <div className="hidden md:flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
            <span className="font-medium text-[#1A1A1A] mr-1">Etiquetas:</span>
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className={`transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedTag === null
                  ? 'font-semibold text-[#0F2C59] underline underline-offset-4'
                  : 'text-[#4A5568] hover:text-[#0F2C59]'
              }`}
            >
              Todas
            </button>
            {allTags.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <span key={tag} className="inline-flex items-center gap-2.5">
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectTag(isSelected ? null : tag)}
                    aria-pressed={isSelected}
                    className={`transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'font-semibold text-[#0F2C59] underline underline-offset-4 decoration-[#B48A3E]'
                        : 'text-[#4A5568] hover:text-[#0F2C59]'
                    }`}
                  >
                    #{tag}
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        {/* Press Feed */}
        {visibleEntries.length === 0 ? (
          <div className="mt-10 bg-white border border-[#E2E8F0] rounded-lg p-10 text-center">
            <Newspaper
              className="w-7 h-7 text-[#0F2C59]/60 mx-auto mb-3"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h3 className="font-serif text-xl font-semibold text-[#1A1A1A]">
              No hay notas de prensa ni eventos que coincidan con la selección actual
            </h3>
            <p className="mt-2 text-sm text-[#4A5568] max-w-lg mx-auto">
              Ajuste la categoría, retire la etiqueta seleccionada o pruebe con otro término de búsqueda institucional.
            </p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
            >
              Mostrar todas las noticias y eventos
            </button>
          </div>
        ) : (
          <div className="mt-10 space-y-10">
            {/* Tier 1: Lead Featured News or Event */}
            {leadEntry && (
              <article className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <button
                  type="button"
                  onClick={() => onSelectEntry(leadEntry)}
                  className="lg:col-span-6 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F2C59] bg-[#F1F0EC]"
                  aria-label={`Leer noticia destacada: ${leadEntry.title}`}
                >
                  <ArchivalImage
                    src={leadEntry.featuredImage}
                    alt={leadEntry.featuredImageAlt}
                    fallbackLabel={leadEntry.title}
                    aspectClassName="aspect-[4/3] lg:aspect-auto lg:h-full"
                    className="group-hover:[&_img]:scale-[1.02]"
                  />
                </button>

                <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A5568]">
                      <span className="font-semibold text-[#0F2C59]">{leadEntry.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{leadEntry.edition}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{leadEntry.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{leadEntry.readingTimeOrSchedule}</span>
                    </div>

                    <h3 className="mt-3 font-serif text-2xl sm:text-3xl font-semibold text-[#1A1A1A] leading-snug text-balance">
                      <button
                        type="button"
                        onClick={() => onSelectEntry(leadEntry)}
                        className="text-left hover:text-[#0F2C59] transition-colors cursor-pointer"
                      >
                        {leadEntry.title}
                      </button>
                    </h3>

                    <p className="mt-2.5 text-sm sm:text-base font-medium text-[#0F2C59]/90 leading-relaxed">
                      {leadEntry.subtitle}
                    </p>

                    <p className="mt-3 text-sm text-[#4A5568] leading-relaxed">
                      {leadEntry.summary}
                    </p>

                    <div className="hidden md:flex mt-4 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A5568]">
                      {leadEntry.tags.map((tag, index) => (
                        <span key={tag} className="inline-flex items-center gap-2">
                          {index > 0 && (
                            <span aria-hidden="true" className="text-[#CBD5E1]">
                              ·
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onSelectTag(selectedTag === tag ? null : tag)
                            }
                            className={`hover:text-[#0F2C59] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              selectedTag === tag
                                ? 'font-semibold text-[#0F2C59] underline underline-offset-4'
                                : ''
                            }`}
                          >
                            #{tag}
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-5 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#1A1A1A]">
                        <UserRound
                          className="w-3.5 h-3.5 text-[#B48A3E] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{leadEntry.author.name}</span>
                      </div>
                      <p className="text-xs text-[#4A5568]">
                        {leadEntry.author.role} ·{' '}
                        <span className="font-mono tabular-nums text-[#0F2C59]">
                          {leadEntry.sources.length}{' '}
                          {leadEntry.sources.length === 1 ? 'referencia' : 'referencias'}
                        </span>{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {leadEntry.doiOrFolio}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectEntry(leadEntry)}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Leer nota completa</span>
                      <ArrowUpRight className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* Tier 2: Compact 3-Column Single-Row Press Grid */}
            {secondaryEntries.length > 0 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {displayedSecondaryEntries.map((entry) => (
                    <article
                      key={entry.id}
                      className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden flex flex-col hover:border-[#0F2C59]/35 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry)}
                        className="text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F2C59]"
                        aria-label={`Leer nota de prensa: ${entry.title}`}
                      >
                        <ArchivalImage
                          src={entry.featuredImage}
                          alt={entry.featuredImageAlt}
                          fallbackLabel={entry.title}
                          aspectClassName="aspect-[16/9]"
                          className="border-b border-[#E2E8F0] group-hover:[&_img]:scale-[1.02]"
                        />
                      </button>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#4A5568]">
                            <span className="font-semibold text-[#B48A3E]">{entry.type}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{entry.date}</span>
                          </div>

                          <h4 className="mt-1.5 font-serif text-base font-semibold text-[#1A1A1A] leading-snug line-clamp-2 text-balance">
                            <button
                              type="button"
                              onClick={() => onSelectEntry(entry)}
                              className="text-left hover:text-[#0F2C59] transition-colors cursor-pointer"
                            >
                              {entry.title}
                            </button>
                          </h4>

                          <p className="mt-1.5 text-xs text-[#4A5568] leading-relaxed line-clamp-2">
                            {entry.summary}
                          </p>

                          <div className="hidden md:flex mt-2.5 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#4A5568]">
                            {entry.tags.slice(0, 3).map((tag, index) => (
                              <span key={tag} className="inline-flex items-center gap-1.5">
                                {index > 0 && (
                                  <span aria-hidden="true" className="text-[#CBD5E1]">
                                    ·
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectTag(selectedTag === tag ? null : tag)
                                  }
                                  className={`hover:text-[#0F2C59] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                    selectedTag === tag
                                      ? 'font-semibold text-[#0F2C59] underline underline-offset-4'
                                      : ''
                                  }`}
                                >
                                  #{tag}
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[#1A1A1A] truncate">
                              {entry.author.name}
                            </p>
                            <p className="text-[11px] text-[#4A5568] truncate">
                              <span className="font-mono tabular-nums text-[#0F2C59]">
                                {entry.readingTimeOrSchedule}
                              </span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectEntry(entry)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:bg-[#0F2C59] hover:text-white hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>Leer</span>
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {secondaryEntries.length > 3 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllSecondary((prev) => !prev)}
                      className="px-4 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
                    >
                      {showAllSecondary
                        ? 'Mostrar solo 3 publicaciones'
                        : `Ver ${secondaryEntries.length - 3} publicación(es) adicional(es)`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
