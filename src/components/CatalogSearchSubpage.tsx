import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  Check,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { COLLECTION_FUNDS } from '../data/collections';
import type { ArchivalDocument, FundId, ReservedItem } from '../types/archive';

interface CatalogSearchSubpageProps {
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
  onBackToPortal: () => void;
}

export function CatalogSearchSubpage({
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
  onBackToPortal,
}: CatalogSearchSubpageProps) {
  const institutionFilterOptions = ['Todas', ...availableInstitutions];
  const filterOptions = ['Todo', ...availableCollections];
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const activeFund = selectedFundId
    ? COLLECTION_FUNDS.find((f) => f.id === selectedFundId)
    : undefined;

  const hasSearchText = searchQuery.trim().length > 0;
  const hasFacetFilter =
    selectedInstitution !== 'Todas' ||
    selectedCategory !== 'Todo' ||
    selectedFundId !== null;
  const hasActiveFilter = hasSearchText || hasFacetFilter;

  const handleResetFilters = () => {
    onSearchChange('');
    onSelectInstitution('Todas');
    onSelectCategory('Todo');
    onClearFundFilter();
  };

  return (
    <section
      id="subpagina-busqueda"
      aria-labelledby="busqueda-subpage-heading"
      className="py-10 lg:py-14"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Subpage Header & Breadcrumb Return */}
        <div className="pb-8 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#0F2C59] hover:text-[#B48A3E] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al Portal Público</span>
          </button>

          <div className="mt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
                Catálogo Referencial Multi-Institución · Consulta Pública
              </p>
              <h1
                id="busqueda-subpage-heading"
                className="mt-2 font-serif text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-tight tracking-tight text-[#1A1A1A]"
              >
                Buscador Documental y Bibliográfico
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#4A5568] leading-relaxed">
                Explore los inventarios históricos y bibliográficos de nuestras sedes custodias, filtre por institución o colección y seleccione hasta{' '}
                <span className="font-mono tabular-nums text-[#1A1A1A] font-medium">
                  {maxBasketItems}
                </span>{' '}
                piezas de una misma sede para reservar turno en Sala de Lectura.
              </p>
            </div>

            <div className="shrink-0 bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex flex-wrap items-center gap-3">
              <div className="text-xs text-[#4A5568]">
                <span className="block text-[11px] uppercase tracking-[0.12em] font-semibold text-[#4A5568]">
                  Carpeta de consulta
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-mono tabular-nums font-medium text-[#0F2C59]">
                  {basketItems.length}/{maxBasketItems} piezas
                </span>
                {basketItems.length > 0 && (
                  <span className="ml-1.5 text-xs text-[#0F2C59] font-medium">
                    · {basketItems[0].institution || 'Acervo Histórico'}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onOpenReservationModal}
                disabled={basketItems.length === 0}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  basketItems.length > 0
                    ? 'bg-[#0F2C59] text-white hover:bg-[#0B2246] cursor-pointer'
                    : 'bg-[#F9F9F7] text-[#94A3B8] border border-[#E2E8F0] cursor-not-allowed'
                }`}
              >
                <CalendarCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Confirmar reservación</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search & Faceted Filters Panel */}
        <div className="mt-8 bg-white border border-[#E2E8F0] rounded-lg p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <label
              htmlFor="buscador-documental-subpagina"
              className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#4A5568]"
            >
              Búsqueda por palabras clave, signatura, autor o fecha
            </label>
            {!hasSearchText && hasFacetFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors cursor-pointer"
              >
                Restablecer filtros
              </button>
            )}
          </div>
          <div className="relative flex items-center">
            <Search
              className="w-4 h-4 text-[#4A5568] absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id="buscador-documental-subpagina"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Escriba un título, autor, año o signatura para iniciar la búsqueda (ej. Baralt, 1898, AHEZ-GOZ)..."
              className="w-full pl-10 pr-10 py-3 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59] transition-colors"
            />
            {hasSearchText && (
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

          <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-[#E2E8F0]">
            {/* Institution Filter Controls */}
            {availableInstitutions.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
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

            {/* Collection Filter Controls */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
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

        {/* Search Results Panel — only shown when search input contains text */}
        {hasSearchText && (
          <div
            aria-live="polite"
            className="mt-6 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-3.5 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#1A1A1A]">
                <span className="font-semibold">Resultados de la búsqueda</span>
                <span aria-hidden="true" className="text-[#4A5568]">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[#0F2C59] font-medium">
                  {filteredDocuments.length} de {totalCount} registros encontrados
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
                      Fondo:{' '}
                      <strong className="font-medium text-[#1A1A1A]">
                        {activeFund.title}
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors cursor-pointer"
                >
                  Restablecer filtros
                </button>
              )}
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
              <div className="px-6 py-12 text-center">
                <p className="font-serif text-xl text-[#1A1A1A]">
                  No se encontraron documentos que coincidan con su consulta
                </p>
                <p className="mt-2 text-sm text-[#4A5568] max-w-lg mx-auto">
                  Pruebe con otro término histórico (por ejemplo: <em>Maracaibo</em>,{' '}
                  <em>Baralt</em>, <em>1898</em> o <em>Gaceta</em>) o restablezca los filtros aplicados.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-5 inline-flex items-center px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
                >
                  Restablecer todos los filtros
                </button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-[#E2E8F0]">
                  {filteredDocuments.map((doc) => {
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
                        className={`px-4 sm:px-6 py-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isSelected ? 'bg-[#F9F9F7]' : 'hover:bg-[#F9F9F7]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                            <span className="font-medium text-[#0F2C59]">{doc.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{doc.date}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#1A1A1A]">
                              {doc.referenceCode}
                            </span>
                          </div>

                          <h2 className="font-serif text-lg sm:text-xl font-medium text-[#1A1A1A] leading-snug">
                            {doc.title}
                          </h2>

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
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
