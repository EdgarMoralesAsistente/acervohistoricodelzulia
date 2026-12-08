import { useState, type RefObject } from 'react';
import { ArrowUpRight, CalendarCheck, Check, Plus, Search, X } from 'lucide-react';
import { COLLECTION_FUNDS, HERO_MEDIA } from '../data/collections';
import type {
  ArchivalDocument,
  FundId,
  ReservedItem,
} from '../types/archive';
import { ArchivalImage } from './ArchivalImage';

interface HeroSectionProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedInstitution: string;
  availableInstitutions: string[];
  onSelectInstitution: (institution: string) => void;
  selectedCategory: string;
  availableCollections: string[];
  onSelectCategory: (category: string) => void;
  selectedFundId: FundId | null;
  onClearFundFilter: () => void;
  filteredDocuments: ArchivalDocument[];
  totalCount: number;
  onSelectDocument: (doc: ArchivalDocument) => void;
  basketItems: ReservedItem[];
  maxBasketItems: number;
  basketWarning: string;
  onToggleBasketItem: (doc: ArchivalDocument) => void;
  onOpenReservationModal: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export function HeroSection({
  searchQuery,
  onSearchChange,
  selectedInstitution,
  availableInstitutions,
  onSelectInstitution,
  selectedCategory,
  availableCollections,
  onSelectCategory,
  selectedFundId,
  onClearFundFilter,
  filteredDocuments,
  totalCount,
  onSelectDocument,
  basketItems,
  maxBasketItems,
  basketWarning,
  onToggleBasketItem,
  onOpenReservationModal,
  searchInputRef,
}: HeroSectionProps) {
  const institutionFilterOptions = ['Todas', ...availableInstitutions];
  const filterOptions = ['Todo', ...availableCollections];
  const [showAllResults, setShowAllResults] = useState(false);

  const activeFund = selectedFundId
    ? COLLECTION_FUNDS.find((f) => f.id === selectedFundId)
    : undefined;

  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    selectedInstitution !== 'Todas' ||
    selectedCategory !== 'Todo' ||
    selectedFundId !== null;

  const visibleDocuments =
    showAllResults || hasActiveFilter
      ? filteredDocuments
      : filteredDocuments.slice(0, 24);

  return (
    <section id="inicio" className="pt-10 pb-14 lg:pt-14 lg:pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Patrimonio y Memoria Documental · Maracaibo, Estado Zulia
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.12] tracking-tight text-[#1A1A1A] max-w-2xl">
              Custodios de la memoria escrita y documental del Zulia
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#4A5568] leading-relaxed max-w-2xl">
              Preservamos, catalogamos y ponemos al servicio de investigadores y ciudadanos los fondos históricos regionales, la colección seriada de Gacetas Oficiales, la prensa marabina y la Biblioteca de Temas Zulianos.
            </p>

            {/* Integrated Interactive Archival Search Workbench */}
            <div
              id="catalogo"
              className="mt-8 bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 scroll-mt-24"
            >
              <label
                htmlFor="buscador-documental"
                className="block text-xs font-medium text-[#4A5568] mb-2"
              >
                Buscador referencial del Catálogo Digital
              </label>
              <div className="relative flex items-center">
                <Search
                  className="w-4 h-4 text-[#4A5568] absolute left-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="buscador-documental"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Buscar por título, autor, año o signatura (ej. Baralt, 1898, AHEZ-GOZ)..."
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59] transition-colors"
                />
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 p-1 text-[#4A5568] hover:text-[#1A1A1A] rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Institution Filter Controls */}
              {availableInstitutions.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-[#E2E8F0]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5">
                    Por institución
                  </p>
                  <div
                    role="group"
                    aria-label="Filtrar resultados por institución"
                    className="flex flex-wrap gap-1.5"
                  >
                    {institutionFilterOptions.map((instOption) => {
                      const isActive = selectedInstitution === instOption;
                      return (
                        <button
                          key={instOption}
                          type="button"
                          onClick={() => onSelectInstitution(instOption)}
                          aria-pressed={isActive}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isActive
                              ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                              : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                          }`}
                        >
                          {instOption}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Collection Filter Controls (Interactive <button> controls) */}
              <div className="mt-3 pt-3 border-t border-[#E2E8F0]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5">
                  Por colección
                </p>
                <div
                  role="group"
                  aria-label="Filtrar resultados por colección"
                  className="flex flex-wrap gap-1.5"
                >
                  {filterOptions.map((collectionOption) => {
                    const isActive = selectedCategory === collectionOption;
                    return (
                      <button
                        key={collectionOption}
                        type="button"
                        onClick={() => onSelectCategory(collectionOption)}
                        aria-pressed={isActive}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                            : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                        }`}
                      >
                        {collectionOption}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Stretched Editorial Archival Image */}
          <div className="lg:col-span-5 flex flex-col">
            <figure className="flex-1 flex flex-col bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <ArchivalImage
                src={HERO_MEDIA.imageUrl}
                alt={HERO_MEDIA.imageAlt}
                fallbackLabel="Sala de Lectura y Fondos Históricos"
                aspectClassName="aspect-[4/3] lg:aspect-auto lg:flex-1 min-h-[260px]"
                priority
              />
              <figcaption className="px-4 py-3 text-xs font-serif italic text-[#4A5568] border-t border-[#E2E8F0] bg-[#FFFFFF]">
                {HERO_MEDIA.caption}
              </figcaption>
            </figure>
          </div>
        </div>

        {/* Real-Time Catalog Search Results Panel */}
        <div
          aria-live="polite"
          className="mt-8 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden"
        >
          <div className="px-4 sm:px-6 py-3.5 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#1A1A1A]">
              <span className="font-semibold">Registros del catálogo</span>
              <span aria-hidden="true" className="text-[#4A5568]">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#0F2C59] font-medium">
                {filteredDocuments.length} de {totalCount} registros disponibles
              </span>
              {selectedInstitution !== 'Todas' && (
                <>
                  <span aria-hidden="true" className="text-[#4A5568]">
                    ·
                  </span>
                  <span className="text-[#4A5568]">
                    Institución:{' '}
                    <strong className="font-medium text-[#1A1A1A]">
                      {selectedInstitution}
                    </strong>
                  </span>
                </>
              )}
              {activeFund && (
                <>
                  <span aria-hidden="true" className="text-[#4A5568]">
                    ·
                  </span>
                  <span className="text-[#4A5568]">
                    Fondo: <strong className="font-medium text-[#1A1A1A]">{activeFund.title}</strong>
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    onSelectInstitution('Todas');
                    onSelectCategory('Todo');
                    onClearFundFilter();
                  }}
                  className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Restablecer filtros
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs text-[#4A5568]">
                  Carpeta de consulta:{' '}
                  <strong className="font-mono tabular-nums text-[#0F2C59]">
                    {basketItems.length}/{maxBasketItems}
                  </strong>
                  {basketItems.length > 0 && (
                    <span className="ml-1.5 text-[11px] font-medium text-[#0F2C59]">
                      · {basketItems[0].institution || 'Acervo Histórico'}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={onOpenReservationModal}
                  disabled={basketItems.length === 0}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    basketItems.length > 0
                      ? 'bg-[#0F2C59] text-white hover:bg-[#0B2246] cursor-pointer'
                      : 'bg-white text-[#94A3B8] border border-[#E2E8F0] cursor-not-allowed'
                  }`}
                >
                  <CalendarCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Confirmar reservación</span>
                </button>
              </div>
            </div>
          </div>

          {basketWarning && (
            <div
              role="status"
              className="px-4 sm:px-6 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-xs text-[#92400E]"
            >
              {basketWarning}
            </div>
          )}

          {filteredDocuments.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="font-serif text-lg text-[#1A1A1A]">
                No se encontraron documentos que coincidan con su consulta
              </p>
              <p className="mt-1.5 text-sm text-[#4A5568]">
                Pruebe con otro término histórico (por ejemplo: <em>Maracaibo</em>,{' '}
                <em>Baralt</em>, <em>1898</em> o <em>Gaceta</em>) o restablezca los filtros.
              </p>
            </div>
          ) : (
            <>
            <ul className="divide-y divide-[#E2E8F0]">
              {visibleDocuments.map((doc) => {
                const isSelected = basketItems.some((item) => item.id === doc.id);
                const limitReached = !isSelected && basketItems.length >= maxBasketItems;
                const authorDisplay =
                  (doc.authors && doc.authors.trim()) ||
                  doc.authorOrIssuer ||
                  'No especificado';
                const institutionDisplay =
                  (doc.institution && doc.institution.trim()) || 'Acervo Histórico';
                const collectionDisplay =
                  (doc.collection !== undefined ? doc.collection : doc.fundName).trim() ||
                  doc.fundName;

                return (
                  <li
                    key={doc.id}
                    className={`px-4 sm:px-6 py-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected ? 'bg-[#F9F9F7]' : 'hover:bg-[#F9F9F7]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      {/* Unboxed static metadata with typographic separators */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                        <span className="font-medium text-[#0F2C59]">{doc.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{doc.date}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                          {doc.referenceCode}
                        </span>
                      </div>

                      <h3 className="font-serif text-base sm:text-lg font-medium text-[#1A1A1A] leading-snug">
                        {doc.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#1A1A1A]">
                        <p>
                          <span className="font-medium text-[#4A5568]">Institución:</span>{' '}
                          <span className="font-medium text-[#0F2C59]">
                            {institutionDisplay}
                          </span>
                        </p>
                        <p>
                          <span className="font-medium text-[#4A5568]">Colección:</span>{' '}
                          <span className="font-medium text-[#1A1A1A]">
                            {collectionDisplay}
                          </span>
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm text-[#1A1A1A]">
                        <span className="font-medium text-[#4A5568]">Autor(es):</span>{' '}
                        <span className="font-medium text-[#0F2C59]">{authorDisplay}</span>
                      </p>

                      {doc.summary && (
                        <p className="text-xs sm:text-sm text-[#4A5568] line-clamp-2 max-w-4xl">
                          {doc.summary}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleBasketItem(doc)}
                        aria-pressed={isSelected}
                        title={
                          limitReached
                            ? `Máximo ${maxBasketItems} piezas por reservación`
                            : undefined
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-[#0F2C59] text-white border border-[#0F2C59] hover:bg-[#0B2246]'
                            : limitReached
                              ? 'bg-[#F1F0EC] text-[#64748B] border border-[#E2E8F0] hover:border-[#B48A3E]'
                              : 'bg-[#F9F9F7] text-[#1A1A1A] border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59]'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                            <span>En carpeta</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                            <span>Solicitar en sala</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectDocument(doc)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Ver ficha</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {!hasActiveFilter && filteredDocuments.length > 24 && (
              <div className="px-4 sm:px-6 py-3 bg-[#F9F9F7] border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                <span className="text-xs text-[#4A5568]">
                  Mostrando {visibleDocuments.length} de {filteredDocuments.length} registros en el catálogo público.
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllResults((prev) => !prev)}
                  className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 cursor-pointer"
                >
                  {showAllResults
                    ? 'Mostrar menos'
                    : `Ver todos (${filteredDocuments.length})`}
                </button>
              </div>
            )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
