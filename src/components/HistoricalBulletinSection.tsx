import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Mail,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { BULLETIN_CATEGORIES, BULLETIN_ENTRIES } from '../data/collections';
import type {
  BulletinEntry,
  BulletinItemType,
  NewsletterSubscription,
} from '../types/archive';
import { ArchivalImage } from './ArchivalImage';
import { notifySyncChange } from '../utils/syncChannel';

interface HistoricalBulletinSectionProps {
  entries?: BulletinEntry[];
  thematicLines?: string[];
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  onSelectEntry: (entry: BulletinEntry) => void;
}

const INITIAL_SUBSCRIPTION: NewsletterSubscription = {
  fullName: '',
  email: '',
  interestArea: 'Blog completo (artículos, noticias y eventos)',
  acceptedTerms: false,
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function HistoricalBulletinSection({
  entries,
  thematicLines,
  selectedTag,
  onSelectTag,
  onSelectEntry,
}: HistoricalBulletinSectionProps) {
  const activeEntries = entries ?? BULLETIN_ENTRIES;
  const [selectedCategory, setSelectedCategory] = useState<BulletinItemType>('Todo');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showAllSecondary, setShowAllSecondary] = useState<boolean>(false);

  const filterCategories = useMemo(() => {
    const baseLines =
      thematicLines && thematicLines.length > 0
        ? thematicLines
        : BULLETIN_CATEGORIES.filter((c) => c !== 'Todo');
    const seen = new Set<string>(['Todo']);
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
  }, [activeEntries, thematicLines]);

  useEffect(() => {
    if (selectedCategory !== 'Todo' && !filterCategories.includes(selectedCategory)) {
      setSelectedCategory('Todo');
    }
  }, [filterCategories, selectedCategory]);
  const [subscription, setSubscription] =
    useState<NewsletterSubscription>(INITIAL_SUBSCRIPTION);
  const [formError, setFormError] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmedReceipt, setConfirmedReceipt] = useState<{
    folio: string;
    email: string;
    interestArea: string;
  } | null>(null);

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

  const handleSubscribe = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = subscription.fullName.trim();
    const cleanEmail = subscription.email.trim();

    if (!cleanName) {
      setFormError('Ingrese su nombre y apellido para registrar la suscripción.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setFormError('Ingrese una dirección de correo electrónico válida.');
      return;
    }
    if (!subscription.acceptedTerms) {
      setFormError(
        'Confirme la autorización de envío para recibir cada entrega del Blog por correo electrónico.'
      );
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          interestArea: subscription.interestArea,
          acceptedTerms: subscription.acceptedTerms,
          source: 'Portal Web',
        }),
      });
      const data = (await response.json()) as {
        folio?: string;
        subscriber?: { folio?: string; email?: string; interestArea?: string };
        error?: string;
      };

      if (!response.ok || (!data.folio && !data.subscriber?.folio)) {
        setFormError(
          data.error || 'No fue posible registrar la suscripción en este momento.'
        );
        return;
      }

      setConfirmedReceipt({
        folio: data.folio || data.subscriber?.folio || `BLG-${new Date().getFullYear()}`,
        email: data.subscriber?.email || cleanEmail,
        interestArea: data.subscriber?.interestArea || subscription.interestArea,
      });
      notifySyncChange('public');
    } catch {
      setFormError('Error de conexión al registrar su suscripción. Intente nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubscription = () => {
    setConfirmedReceipt(null);
    setSubscription(INITIAL_SUBSCRIPTION);
    setFormError('');
  };

  return (
    <section
      id="blog"
      aria-labelledby="blog-heading"
      className="bg-white border-b border-[#E2E8F0] py-16 lg:py-24 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Blog Masthead */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E2E8F0]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Blog de Divulgación Institucional e Investigación Documental
            </p>
            <h2
              id="blog-heading"
              className="mt-2 font-serif text-3xl sm:text-4xl font-semibold text-[#1A1A1A] text-balance"
            >
              Blog
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4A5568] leading-relaxed">
              Artículos arbitrados de divulgación histórica, estudios paleográficos, análisis hemerográficos e informes de conservación científica sustentados en fuentes primarias del Acervo Histórico del Estado Zulia.
            </p>
          </div>

          {/* Search box */}
          <div className="w-full lg:w-80 shrink-0">
            <label htmlFor="blog-busqueda" className="sr-only">
              Buscar artículos del Blog por título, autor, etiqueta o signatura
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#4A5568] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="blog-busqueda"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar artículo, autor, fuente..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59]"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs & Interactive Tag Index */}
        <div className="py-5 border-b border-[#E2E8F0] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div
              role="group"
              aria-label="Filtrar artículos del Blog por línea temática"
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
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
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
                {visibleEntries.length === 1 ? 'artículo publicado' : 'artículos publicados'}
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

          {/* Interactive Tag Filter Bar (unboxed typographic tags, hidden on mobile) */}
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

        {/* Blog Feed */}
        {visibleEntries.length === 0 ? (
          <div className="mt-10 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg p-10 text-center">
            <BookOpen
              className="w-7 h-7 text-[#0F2C59]/60 mx-auto mb-3"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h3 className="font-serif text-xl font-semibold text-[#1A1A1A]">
              No hay artículos que coincidan con la selección actual
            </h3>
            <p className="mt-2 text-sm text-[#4A5568] max-w-lg mx-auto">
              Ajuste la línea temática, retire la etiqueta seleccionada o pruebe con otro término de búsqueda documental.
            </p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="mt-5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
            >
              Mostrar todos los artículos del Blog
            </button>
          </div>
        ) : (
          <div className="mt-10 space-y-10">
            {/* Tier 1: Lead Featured Article */}
            {leadEntry && (
              <article className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <button
                  type="button"
                  onClick={() => onSelectEntry(leadEntry)}
                  className="lg:col-span-6 text-left group cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0F2C59] bg-[#F1F0EC]"
                  aria-label={`Leer artículo destacado: ${leadEntry.title}`}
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

                    {/* Clickable unboxed tags (hidden on mobile) */}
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
                          {leadEntry.sources.length} fuentes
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
                      <span>Leer artículo y fuentes</span>
                      <ArrowUpRight className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* Tier 2: Compact 3-Column Single-Row Blog Grid */}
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
                        aria-label={`Leer artículo: ${entry.title}`}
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
                                {entry.sources.length} fuentes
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
                      className="px-4 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
                    >
                      {showAllSecondary
                        ? 'Mostrar solo 3 artículos'
                        : `Ver ${secondaryEntries.length - 3} artículo(s) adicional(es)`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Institutional Newsletter Subscription Band */}
        <aside
          aria-labelledby="suscripcion-blog-heading"
          className="mt-14 pt-12 border-t border-[#E2E8F0]"
        >
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
                Envío Mensual por Correo
              </p>
              <h3
                id="suscripcion-blog-heading"
                className="mt-2 font-serif text-2xl font-semibold text-[#1A1A1A] text-balance"
              >
                Suscríbase a las ediciones del Blog
              </h3>
              <p className="mt-3 text-sm text-[#4A5568] leading-relaxed">
                Reciba en su correo electrónico las nuevas entregas de investigación documental, fichas paleográficas, reseñas de fuentes primarias y convocatorias de coloquios en el Estado Zulia.
              </p>
              <p className="mt-4 text-xs text-[#4A5568] leading-relaxed">
                Publicación gratuita de acceso abierto emitida por el equipo editorial del Acervo Histórico del Estado Zulia.
              </p>
            </div>

            <div className="lg:col-span-7">
              {confirmedReceipt ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-white border border-[#E2E8F0] rounded-md p-6 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="w-5 h-5 text-[#0F2C59] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-serif text-lg font-semibold text-[#1A1A1A]">
                        Suscripción registrada
                      </p>
                      <p className="mt-1 text-xs sm:text-sm text-[#4A5568] leading-relaxed">
                        Su dirección quedó inscrita para recibir las próximas entregas del Blog del Acervo Histórico del Estado Zulia.
                      </p>
                    </div>
                  </div>

                  <dl className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-2 text-xs sm:text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#4A5568]">Registro</dt>
                      <dd className="font-mono tabular-nums font-medium text-[#0F2C59]">
                        {confirmedReceipt.folio}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#4A5568]">Correo</dt>
                      <dd className="text-[#1A1A1A] break-all">{confirmedReceipt.email}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#4A5568]">Contenido</dt>
                      <dd className="text-[#1A1A1A] text-right">
                        {confirmedReceipt.interestArea}
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={handleResetSubscription}
                    className="px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
                  >
                    Registrar otro suscriptor
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubscribe}
                  noValidate
                  className="space-y-4"
                >
                  {formError && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 text-xs text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="blog-nombre"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                      >
                        Nombre y apellido *
                      </label>
                      <input
                        id="blog-nombre"
                        type="text"
                        required
                        value={subscription.fullName}
                        onChange={(e) =>
                          setSubscription((prev) => ({
                            ...prev,
                            fullName: e.target.value,
                          }))
                        }
                        placeholder="Ej. Rafael Ángel Bracho"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:border-[#0F2C59]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="blog-email"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                      >
                        Correo electrónico *
                      </label>
                      <input
                        id="blog-email"
                        type="email"
                        required
                        value={subscription.email}
                        onChange={(e) =>
                          setSubscription((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }))
                        }
                        placeholder="nombre@correo.com"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:border-[#0F2C59]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                    <div className="sm:col-span-7">
                      <label
                        htmlFor="blog-interes"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                      >
                        Contenido de interés
                      </label>
                      <select
                        id="blog-interes"
                        value={subscription.interestArea}
                        onChange={(e) =>
                          setSubscription((prev) => ({
                            ...prev,
                            interestArea: e.target
                              .value as NewsletterSubscription['interestArea'],
                          }))
                        }
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                      >
                        <option value="Blog completo (artículos, noticias y eventos)">
                          Blog completo (artículos, fuentes y coloquios)
                        </option>
                        <option value="Artículos de investigación histórica">
                          Artículos de investigación histórica
                        </option>
                        <option value="Noticias y nuevas catalogaciones">
                          Noticias y nuevas catalogaciones
                        </option>
                        <option value="Agenda de eventos y coloquios">
                          Agenda de eventos y coloquios
                        </option>
                      </select>
                    </div>

                    <div className="sm:col-span-5">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Mail className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                        <span>{submitting ? 'Registrando...' : 'Suscribirse al Blog'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-1">
                    <input
                      id="blog-consentimiento"
                      type="checkbox"
                      checked={subscription.acceptedTerms}
                      onChange={(e) =>
                        setSubscription((prev) => ({
                          ...prev,
                          acceptedTerms: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] focus:ring-[#0F2C59] cursor-pointer"
                    />
                    <label
                      htmlFor="blog-consentimiento"
                      className="text-xs text-[#4A5568] leading-relaxed cursor-pointer"
                    >
                      Autorizo al Acervo Histórico del Estado Zulia a remitirme las ediciones del Blog y avisos académicos a mi correo electrónico.
                    </label>
                  </div>
                </form>
              )}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
