import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Plus,
  ScrollText,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { COLLECTION_FUNDS } from '../data/collections';
import type {
  ArchivalDocument,
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  FundId,
  PublicExternalGazetteSource,
  ReservedItem,
} from '../types/archive';

import type { CommittedCatalogSearchCriteria } from '../App';

interface CatalogSearchSubpageProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  catalogScope: string;
  onSelectCatalogScope: (scope: string) => void;
  publicExternalSources: PublicExternalGazetteSource[];
  gazetteTypeFilter: string;
  onSelectGazetteType: (gazetteType: string) => void;
  gazetteYearFilter: string;
  onSelectGazetteYear: (year: string) => void;
  articleTypeFilter: string;
  onSelectArticleType: (articleType: string) => void;
  articlePublicationFilter: string;
  onSelectArticlePublication: (publication: string) => void;
  articleYearFilter: string;
  onSelectArticleYear: (year: string) => void;
  appliedCriteria: CommittedCatalogSearchCriteria;
  onExecuteSearch: () => void;
  onResetAllFilters: () => void;
  gazettePage: number;
  onChangeGazettePage: (page: number) => void;
  gazetteSearchResult: ExternalGazetteSearchResponse | null;
  gazetteLoading: boolean;
  gazetteError: string;
  onSelectGazetteRecord: (record: ExternalGazetteRecord) => void;
  onToggleGazetteBasketItem: (record: ExternalGazetteRecord) => void;
  selectedInstitution: string;
  availableInstitutions: string[];
  onSelectInstitution: (institution: string) => void;
  selectedCategory: string;
  availableCollections: string[];
  onSelectCategory: (category: string) => void;
  selectedRecordType: string;
  availableRecordTypes: string[];
  onSelectRecordType: (recordType: string) => void;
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

function getSafeExternalUrl(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

export function CatalogSearchSubpage({
  searchQuery,
  onSearchChange,
  catalogScope,
  onSelectCatalogScope,
  publicExternalSources,
  gazetteTypeFilter,
  onSelectGazetteType,
  gazetteYearFilter,
  onSelectGazetteYear,
  articleTypeFilter,
  onSelectArticleType,
  articlePublicationFilter,
  onSelectArticlePublication,
  articleYearFilter,
  onSelectArticleYear,
  appliedCriteria,
  onExecuteSearch,
  onResetAllFilters,
  gazettePage,
  onChangeGazettePage,
  gazetteSearchResult,
  gazetteLoading,
  gazetteError,
  onSelectGazetteRecord,
  onToggleGazetteBasketItem,
  selectedInstitution,
  availableInstitutions,
  onSelectInstitution,
  selectedCategory,
  availableCollections,
  onSelectCategory,
  selectedRecordType,
  availableRecordTypes,
  onSelectRecordType,
  selectedFundId,
  onClearFundFilter: _onClearFundFilter,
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
  const recordTypeFilterOptions = ['Todos', ...availableRecordTypes];
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchProgress, setSearchProgress] = useState<number>(0);
  const [showProgressBar, setShowProgressBar] = useState<boolean>(false);
  const [animatedDots, setAnimatedDots] = useState<string>('...');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const wasLoadingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!mobileFiltersOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileFiltersOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (gazetteLoading) {
      wasLoadingRef.current = true;
      setShowProgressBar(true);
      setSearchProgress((prev) => (prev > 8 && prev < 95 ? prev : 8));

      const progressTimer = window.setInterval(() => {
        setSearchProgress((prev) => {
          if (prev >= 94) return 94;
          if (prev < 35) return Math.min(94, prev + 8);
          if (prev < 65) return Math.min(94, prev + 4.5);
          if (prev < 82) return Math.min(94, prev + 2.2);
          return Math.min(94, prev + 0.8);
        });
      }, 120);

      const dotsTimer = window.setInterval(() => {
        setAnimatedDots((prev) =>
          prev === '.' ? '..' : prev === '..' ? '...' : '.'
        );
      }, 340);

      return () => {
        window.clearInterval(progressTimer);
        window.clearInterval(dotsTimer);
      };
    }

    if (wasLoadingRef.current) {
      wasLoadingRef.current = false;
      setSearchProgress(100);
      const hideTimer = window.setTimeout(() => {
        setShowProgressBar(false);
        setSearchProgress(0);
      }, 360);
      return () => window.clearTimeout(hideTimer);
    }

    setShowProgressBar(false);
    setSearchProgress(0);
    return undefined;
  }, [gazetteLoading]);

  const activeFund = appliedCriteria.selectedFundId
    ? COLLECTION_FUNDS.find((f) => f.id === appliedCriteria.selectedFundId)
    : undefined;

  const selectedExternalSource = publicExternalSources.find(
    (src) => src.id === catalogScope
  );
  const appliedExternalSource = publicExternalSources.find(
    (src) => src.id === appliedCriteria.catalogScope
  );
  const isAppliedSpecificExternalScope = Boolean(appliedExternalSource);
  const appliedIncludesInventory =
    appliedCriteria.catalogScope === 'all' ||
    appliedCriteria.catalogScope === 'inventory';
  const appliedIncludesGazettes =
    appliedCriteria.catalogScope !== 'inventory' &&
    publicExternalSources.length > 0;

  const includesInventory = catalogScope === 'all' || catalogScope === 'inventory';
  const includesGazettes =
    catalogScope !== 'inventory' && publicExternalSources.length > 0;
  const hasConfiguredGazetteSource = publicExternalSources.some(
    (src) => src.configured
  );
  const hasConfiguredNonArticleGazetteSource = publicExternalSources.some(
    (src) => src.configured && src.schemaType !== 'scientific_articles'
  );
  const hasConfiguredScientificSource = publicExternalSources.some(
    (src) => src.configured && src.schemaType === 'scientific_articles'
  );
  const showGazetteFilters =
    includesGazettes &&
    (selectedExternalSource
      ? selectedExternalSource.schemaType !== 'scientific_articles'
      : hasConfiguredNonArticleGazetteSource);
  const showScientificFilters =
    includesGazettes &&
    (selectedExternalSource
      ? selectedExternalSource.schemaType === 'scientific_articles'
      : hasConfiguredScientificSource);

  const hasSearchText = searchQuery.trim().length > 0;
  const hasAppliedSearchText = appliedCriteria.searchQuery.trim().length > 0;
  const hasGazetteFacetFilter =
    gazetteTypeFilter.trim().length > 0 ||
    gazetteYearFilter.trim().length > 0 ||
    articleTypeFilter.trim().length > 0 ||
    articlePublicationFilter.trim().length > 0 ||
    articleYearFilter.trim().length > 0;
  const hasAppliedGazetteFacetFilter =
    appliedCriteria.gazetteTypeFilter.trim().length > 0 ||
    appliedCriteria.gazetteYearFilter.trim().length > 0 ||
    appliedCriteria.articleTypeFilter.trim().length > 0 ||
    appliedCriteria.articlePublicationFilter.trim().length > 0 ||
    appliedCriteria.articleYearFilter.trim().length > 0;
  const hasInventoryFacetFilter =
    selectedInstitution !== 'Todas' ||
    selectedCategory !== 'Todo' ||
    selectedRecordType !== 'Todos' ||
    selectedFundId !== null;
  const hasAppliedInventoryFacetFilter =
    appliedCriteria.selectedInstitution !== 'Todas' ||
    appliedCriteria.selectedCategory !== 'Todo' ||
    appliedCriteria.selectedRecordType !== 'Todos' ||
    appliedCriteria.selectedFundId !== null;
  const hasActiveFilter =
    hasSearchText ||
    hasInventoryFacetFilter ||
    hasGazetteFacetFilter ||
    catalogScope !== 'all' ||
    appliedCriteria.searchNonce > 0;

  const hasPendingDraftChanges =
    searchQuery.trim() !== appliedCriteria.searchQuery.trim() ||
    catalogScope !== appliedCriteria.catalogScope ||
    gazetteTypeFilter.trim() !== appliedCriteria.gazetteTypeFilter.trim() ||
    gazetteYearFilter.trim() !== appliedCriteria.gazetteYearFilter.trim() ||
    articleTypeFilter.trim() !== appliedCriteria.articleTypeFilter.trim() ||
    articlePublicationFilter.trim() !==
      appliedCriteria.articlePublicationFilter.trim() ||
    articleYearFilter.trim() !== appliedCriteria.articleYearFilter.trim() ||
    selectedInstitution !== appliedCriteria.selectedInstitution ||
    selectedCategory !== appliedCriteria.selectedCategory ||
    selectedRecordType !== appliedCriteria.selectedRecordType ||
    selectedFundId !== appliedCriteria.selectedFundId;

  const hasExecutedSearch = appliedCriteria.searchNonce > 0;
  const shouldShowResultsPanel =
    hasExecutedSearch ||
    isAppliedSpecificExternalScope ||
    hasAppliedSearchText ||
    hasAppliedGazetteFacetFilter ||
    hasAppliedInventoryFacetFilter;
  const shouldShowInventoryResults =
    appliedIncludesInventory &&
    (hasAppliedSearchText ||
      hasAppliedInventoryFacetFilter ||
      (appliedCriteria.catalogScope === 'inventory' && hasExecutedSearch));
  const shouldShowGazetteResults =
    appliedIncludesGazettes &&
    (!appliedExternalSource || appliedExternalSource.configured) &&
    (hasConfiguredGazetteSource || gazetteLoading || Boolean(gazetteError)) &&
    (isAppliedSpecificExternalScope ||
      hasAppliedSearchText ||
      hasAppliedGazetteFacetFilter);

  const gazetteRecords = gazetteSearchResult?.records ?? [];
  const totalGazetteMatched = gazetteSearchResult?.totalMatched ?? 0;
  const gazettePageSize = gazetteSearchResult?.pageSize ?? 20;
  const totalGazettePages = Math.max(
    1,
    Math.ceil(totalGazetteMatched / Math.max(1, gazettePageSize))
  );

  const handleResetFilters = () => {
    onResetAllFilters();
  };

  const searchPlaceholder =
    selectedExternalSource?.schemaType === 'naturalizations'
      ? 'Busque por Nombre de la Persona en Gacetas Oficiales de Nacionalización...'
      : selectedExternalSource?.schemaType === 'decrees'
        ? 'Busque palabras clave dentro del Sumario de los Decretos Nacionales...'
        : selectedExternalSource?.schemaType === 'scientific_articles'
          ? 'Busque palabras o frases dentro del campo «Artículo»...'
          : 'Escriba título, autor o signatura (Inventario), «Artículo» (Artículos Científicos) o Nombre / Sumario (Gacetas)...';

  const activeFacetCount =
    (catalogScope !== 'all' ? 1 : 0) +
    (includesInventory
      ? (selectedInstitution !== 'Todas' ? 1 : 0) +
        (selectedCategory !== 'Todo' ? 1 : 0) +
        (selectedRecordType !== 'Todos' ? 1 : 0) +
        (selectedFundId !== null ? 1 : 0)
      : 0) +
    (showGazetteFilters
      ? (gazetteTypeFilter.trim().length > 0 ? 1 : 0) +
        (gazetteYearFilter.trim().length > 0 ? 1 : 0)
      : 0) +
    (showScientificFilters
      ? (articleTypeFilter.trim().length > 0 ? 1 : 0) +
        (articlePublicationFilter.trim().length > 0 ? 1 : 0) +
        (articleYearFilter.trim().length > 0 ? 1 : 0)
      : 0);

  const renderScopeSelector = (isMobileDrawer: boolean) => (
    <div
      className={
        isMobileDrawer
          ? 'mb-5 pb-4 border-b border-[#E2E8F0]'
          : 'mt-5 pt-4 border-t border-[#E2E8F0]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568]">
          Alcance de búsqueda / Base de datos
        </p>
        {!isMobileDrawer && publicExternalSources.length > 0 && (
          <p className="text-xs text-[#4A5568]">
            Incluye{' '}
            <span className="font-mono tabular-nums font-medium text-[#0F2C59]">
              {publicExternalSources.filter((s) => s.configured).length}
            </span>{' '}
            de{' '}
            <span className="font-mono tabular-nums">
              {publicExternalSources.length}
            </span>{' '}
            hojas externas activas
          </p>
        )}
      </div>
      <div
        role="group"
        aria-label="Seleccionar base de datos a consultar"
        className="flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          onClick={() => onSelectCatalogScope('all')}
          aria-pressed={catalogScope === 'all'}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            catalogScope === 'all'
              ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
              : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
          }`}
        >
          Todos los acervos
        </button>

        <button
          type="button"
          onClick={() => onSelectCatalogScope('inventory')}
          aria-pressed={catalogScope === 'inventory'}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            catalogScope === 'inventory'
              ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
              : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
          }`}
        >
          Libros, Revistas y Documentos
        </button>

        {publicExternalSources.map((src) => {
          const isActive = catalogScope === src.id;
          const IconComp =
            src.schemaType === 'scientific_articles' ? BookOpen : ScrollText;
          return (
            <button
              key={src.id}
              type="button"
              onClick={() => onSelectCatalogScope(src.id)}
              aria-pressed={isActive}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                isActive
                  ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                  : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
              }`}
            >
              <IconComp
                className={`w-3.5 h-3.5 ${
                  isActive ? 'text-[#E6C98F]' : 'text-[#B48A3E]'
                }`}
                aria-hidden="true"
              />
              <span>{src.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderFacetFilters = (idPrefix: string) => (
    <>
      {/* Inventory Faceted Filters (when Inventario is included) */}
      {includesInventory && (
        <div
          className={`${
            idPrefix ? '' : 'mt-5 pt-4 border-t border-[#E2E8F0]'
          } grid grid-cols-1 gap-5 ${
            idPrefix
              ? ''
              : availableInstitutions.length > 0 && availableRecordTypes.length > 0
                ? 'lg:grid-cols-3'
                : 'lg:grid-cols-2'
          }`}
        >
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

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
              Por sub-fondo
            </p>
            <div
              role="group"
              aria-label="Filtrar resultados por sub-fondo"
              className="flex flex-wrap gap-1.5"
            >
              {filterOptions.map((subFondoOption) => {
                const isActive = selectedCategory === subFondoOption;
                return (
                  <button
                    key={subFondoOption}
                    type="button"
                    onClick={() => onSelectCategory(subFondoOption)}
                    aria-pressed={isActive}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                    }`}
                  >
                    {subFondoOption}
                  </button>
                );
              })}
            </div>
          </div>

          {availableRecordTypes.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
                Por tipo de registro
              </p>
              <div
                role="group"
                aria-label="Filtrar resultados por tipo de registro"
                className="flex flex-wrap gap-1.5"
              >
                {recordTypeFilterOptions.map((typeOption) => {
                  const isActive = selectedRecordType === typeOption;
                  return (
                    <button
                      key={typeOption}
                      type="button"
                      onClick={() => onSelectRecordType(typeOption)}
                      aria-pressed={isActive}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                          : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                      }`}
                    >
                      {typeOption}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Gazette Filters (when gazette external sources are active & configured or selected) */}
      {showGazetteFilters && (
        <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
              Filtro para Gacetas Oficiales · Tipo de edición
            </p>
            <div
              role="group"
              aria-label="Filtrar Gacetas Oficiales por tipo"
              className="flex flex-wrap gap-1.5"
            >
              {[
                { value: '', label: 'Todas' },
                { value: 'Ordinaria', label: 'Ordinaria' },
                { value: 'Extraordinaria', label: 'Extraordinaria' },
              ].map((option) => {
                const isActive = gazetteTypeFilter === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => onSelectGazetteType(option.value)}
                    aria-pressed={isActive}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40 hover:text-[#1A1A1A]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full sm:w-52">
            <label
              htmlFor={`${idPrefix}filtro-anio-gaceta-publico`}
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5"
            >
              Año de Gaceta (ej. 1958, 1977)
            </label>
            <input
              id={`${idPrefix}filtro-anio-gaceta-publico`}
              type="text"
              inputMode="numeric"
              value={gazetteYearFilter}
              onChange={(e) => onSelectGazetteYear(e.target.value)}
              placeholder="Todos los años"
              className="w-full px-3 py-2 md:py-1.5 text-xs font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59]"
            />
          </div>
        </div>
      )}

      {/* Scientific Articles Filters */}
      {showScientificFilters && (
        <div
          className={`mt-5 pt-4 border-t border-[#E2E8F0] grid grid-cols-1 gap-4 ${
            idPrefix ? '' : 'sm:grid-cols-3'
          }`}
        >
          <div>
            <label
              htmlFor={`${idPrefix}filtro-tipo-publicacion-cientifica`}
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5"
            >
              Artículos Científicos · Tipo de publicación
            </label>
            <select
              id={`${idPrefix}filtro-tipo-publicacion-cientifica`}
              value={articleTypeFilter}
              onChange={(e) => onSelectArticleType(e.target.value)}
              className="w-full px-3 py-2 md:py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
            >
              <option value="">Todas las publicaciones seriadas</option>
              <option value="Revista Arbitrada">Revista Arbitrada</option>
              <option value="Boletín Histórico">Boletín Histórico</option>
              <option value="Anuario Científico">Anuario Científico</option>
              <option value="Revista Universitaria">Revista Universitaria</option>
              <option value="Cuaderno de Investigación">Cuaderno de Investigación</option>
              <option value="Memoria">Memoria / Actas de Congreso</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}filtro-revista-area-cientifica`}
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5"
            >
              Revista, Boletín o Área Temática
            </label>
            <input
              id={`${idPrefix}filtro-revista-area-cientifica`}
              type="text"
              value={articlePublicationFilter}
              onChange={(e) => onSelectArticlePublication(e.target.value)}
              placeholder="Ej. Boletín, Historia Económica..."
              className="w-full px-3 py-2 md:py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59]"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}filtro-anio-articulo-cientifico`}
              className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-1.5"
            >
              Año de Publicación (ej. 2024)
            </label>
            <input
              id={`${idPrefix}filtro-anio-articulo-cientifico`}
              type="text"
              inputMode="numeric"
              value={articleYearFilter}
              onChange={(e) => onSelectArticleYear(e.target.value)}
              placeholder="Todos los años"
              className="w-full px-3 py-2 md:py-1.5 text-xs font-mono tabular-nums bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59]"
            />
          </div>
        </div>
      )}
    </>
  );

  return (
    <section
      id="subpagina-busqueda"
      aria-labelledby="busqueda-subpage-heading"
      className={`pt-5 md:py-10 lg:py-14 ${
        basketItems.length > 0 ? 'pb-24 md:pb-10 lg:pb-14' : 'pb-10'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Subpage Header & Breadcrumb Return */}
        <div className="pb-4 md:pb-8 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#0F2C59] hover:text-[#B48A3E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al Portal Público</span>
          </button>

          <div className="mt-3 md:mt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4 md:gap-6">
            <div className="max-w-3xl">
              <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[#B48A3E]">
                Catálogo Referencial Multi-Base · Consulta Pública
              </p>
              <h1
                id="busqueda-subpage-heading"
                className="mt-1.5 md:mt-2 font-serif text-2xl sm:text-4xl lg:text-[2.75rem] font-semibold leading-tight tracking-tight text-[#1A1A1A] text-balance"
              >
                Buscador Documental, Gacetas Oficiales y Artículos Científicos
              </h1>
              <p className="hidden md:block mt-3 text-sm sm:text-base text-[#4A5568] leading-relaxed">
                Consulte en un único punto el inventario general de libros y documentos junto con las bases de datos de{' '}
                <strong className="font-medium text-[#1A1A1A]">
                  Gacetas Oficiales (Decretos y Nacionalización)
                </strong>{' '}
                y{' '}
                <strong className="font-medium text-[#1A1A1A]">
                  Artículos Científicos Arbitrados
                </strong>
                . Puede seleccionar hasta{' '}
                <span className="font-mono tabular-nums text-[#1A1A1A] font-medium">
                  {maxBasketItems}
                </span>{' '}
                piezas de una misma sede para reservar turno en Sala de Lectura.
              </p>
            </div>

            <div className="hidden md:flex shrink-0 bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex-wrap items-center gap-3">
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onExecuteSearch();
          }}
          className="mt-4 md:mt-8 bg-white border border-[#E2E8F0] rounded-lg p-3.5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 md:mb-2.5">
            <label
              htmlFor="buscador-documental-subpagina"
              className="block text-[11px] sm:text-xs font-semibold uppercase tracking-[0.12em] text-[#4A5568]"
            >
              <span className="md:hidden">Buscar en el Catálogo Digital</span>
              <span className="hidden md:inline">
                Búsqueda en catálogo, Gacetas Oficiales y Artículos Científicos
              </span>
            </label>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Restablecer filtros
              </button>
            )}
          </div>

          <div className="flex flex-row items-center gap-2 sm:gap-2.5">
            <div className="relative flex-1 min-w-0 flex items-center">
              <Search
                className="w-4 h-4 text-[#4A5568] absolute left-3 sm:left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="buscador-documental-subpagina"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-10 sm:h-auto pl-9 sm:pl-10 pr-8 sm:pr-10 py-0 sm:py-3 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[11px] sm:placeholder:text-sm placeholder:text-[#64748B] focus:bg-white focus:border-[#0F2C59] transition-colors"
              />
              {hasSearchText && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpiar texto de búsqueda"
                  className="absolute right-2 p-1 text-[#4A5568] hover:text-[#1A1A1A] rounded cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={gazetteLoading}
              aria-label={gazetteLoading ? 'Buscando en el catálogo' : 'Buscar en el catálogo'}
              className="w-10 h-10 sm:w-auto sm:h-auto inline-flex items-center justify-center sm:gap-2 p-0 sm:px-6 sm:py-3 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75"
            >
              <Search className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
              <span className="hidden sm:inline">{gazetteLoading ? 'Buscando...' : 'Buscar'}</span>
            </button>
          </div>

          {/* Desktop/Tablet Database / Collection Scope Selector */}
          <div className="hidden md:block">
            {renderScopeSelector(false)}
          </div>

          {/* Mobile-only Filters Drawer Trigger */}
          <div className="md:hidden mt-3 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                activeFacetCount > 0
                  ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                  : 'bg-[#F9F9F7] text-[#0F2C59] border-[#E2E8F0] hover:border-[#0F2C59]'
              }`}
            >
              <SlidersHorizontal
                className={`w-3.5 h-3.5 ${
                  activeFacetCount > 0 ? 'text-[#E6C98F]' : 'text-[#B48A3E]'
                }`}
                aria-hidden="true"
              />
              <span>
                Filtros{activeFacetCount > 0 ? ` (${activeFacetCount})` : ''}
              </span>
            </button>

            {hasPendingDraftChanges ? (
              <span className="text-[11px] font-medium text-[#0F2C59] truncate">
                Cambios sin aplicar
              </span>
            ) : activeFacetCount > 0 ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-[#4A5568] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
              >
                Limpiar
              </button>
            ) : (
              <span className="text-[11px] text-[#64748B] truncate">
                Bases de datos, institución, tipo o año
              </span>
            )}
          </div>

          {/* Desktop/Tablet Inline Faceted Filters & Confirmation Footer */}
          <div className="hidden md:block">
            {renderFacetFilters('')}

            {/* Pending Draft Filters Confirmation Footer */}
            <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#4A5568]">
                {hasPendingDraftChanges ? (
                  <span className="font-medium text-[#0F2C59]">
                    Tiene cambios pendientes en el texto o los filtros. Presione «Buscar» para ejecutar la consulta.
                  </span>
                ) : (
                  <span>
                    Escriba su término, seleccione la base de datos o filtros y presione{' '}
                    <strong className="font-medium text-[#1A1A1A]">Buscar</strong> (o Enter).
                  </span>
                )}
              </p>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-3.5 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={gazetteLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75"
                >
                  <Search className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                  <span>{gazetteLoading ? 'Buscando...' : 'Buscar'}</span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Animated Left-to-Right Search Progress Bar */}
        {showProgressBar && (
          <div
            role="progressbar"
            aria-label="Progreso de búsqueda en el catálogo"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(searchProgress)}
            className="mt-6 bg-white border border-[#E2E8F0] rounded-lg px-5 py-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm font-semibold text-[#0F2C59] animate-pulse tracking-wide">
                  Buscando{gazetteLoading ? animatedDots : ''}
                </span>
                <span className="text-xs text-[#4A5568] truncate">
                  {searchProgress >= 100
                    ? 'Consulta completada.'
                    : 'Consultando registros en las bases documentales conectadas'}
                </span>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#0F2C59] shrink-0">
                {Math.round(searchProgress)}%
              </span>
            </div>

            <div className="w-full h-3 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0F2C59] via-[#1B4587] to-[#B48A3E] transition-all duration-150 ease-out"
                style={{
                  width: `${Math.min(100, Math.max(0, searchProgress))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Basket Warning */}
        {basketWarning && (
          <div
            role="status"
            className="mt-6 px-4 sm:px-6 py-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E]"
          >
            {basketWarning}
          </div>
        )}

        {/* Initial Ready State before first search */}
        {!shouldShowResultsPanel && (
          <div className="mt-4 md:mt-6 bg-white border border-[#E2E8F0] rounded-lg px-4 sm:px-6 py-7 md:py-10 text-center">
            <Search className="w-6 h-6 md:w-7 md:h-7 text-[#B48A3E] mx-auto mb-2" aria-hidden="true" />
            <h2 className="font-serif text-base sm:text-xl font-medium text-[#1A1A1A]">
              Listo para consultar el Catálogo Digital
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#4A5568] max-w-2xl mx-auto leading-relaxed">
              <span className="md:hidden">
                Escriba un término o elija una base de datos y pulse{' '}
                <strong className="font-medium text-[#0F2C59]">Buscar</strong>.
              </span>
              <span className="hidden md:inline">
                Complete el término de búsqueda y active los filtros de base de datos, tipo, revista o año que necesite. La consulta se ejecutará al presionar el botón{' '}
                <strong className="font-medium text-[#0F2C59]">Buscar</strong>.
              </span>
            </p>
          </div>
        )}

        {/* Search Results */}
        {shouldShowResultsPanel && (
          <div aria-live="polite" className="mt-6 space-y-6">
            {/* Unconfigured Notice when user explicitly selects an external sheet without URL */}
            {appliedExternalSource && !appliedExternalSource.configured && (
              <div className="bg-white border border-[#E2E8F0] rounded-lg px-6 py-10 text-center">
                <ScrollText
                  className="w-8 h-8 text-[#B48A3E] mx-auto mb-3"
                  aria-hidden="true"
                />
                <h2 className="font-serif text-xl font-medium text-[#1A1A1A]">
                  {appliedExternalSource.name} aún no ha sido vinculada
                </h2>
                <p className="mt-2 text-sm text-[#4A5568] max-w-xl mx-auto leading-relaxed">
                  {appliedExternalSource.description ||
                    'Esta base de datos externa está registrada en la estructura de la plataforma, pero su enlace a Google Sheets todavía no ha sido configurado desde el Panel de Administración.'}
                </p>
              </div>
            )}

            {/* INVENTORY RESULTS SECTION */}
            {shouldShowInventoryResults && (
              <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                <div className="px-4 sm:px-6 py-3.5 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#1A1A1A]">
                    <span className="font-semibold">
                      Inventario General (Libros, Revistas y Documentos)
                    </span>
                    <span aria-hidden="true" className="text-[#4A5568]">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#0F2C59] font-medium">
                      {filteredDocuments.length} de {totalCount} registros encontrados
                    </span>
                    {appliedCriteria.selectedInstitution !== 'Todas' && (
                      <>
                        <span aria-hidden="true" className="text-[#4A5568]">
                          ·
                        </span>
                        <span className="text-[#4A5568]">
                          Institución:{' '}
                          <strong className="font-medium text-[#1A1A1A]">
                            {appliedCriteria.selectedInstitution}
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
                      className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Restablecer filtros
                    </button>
                  )}
                </div>

                {filteredDocuments.length === 0 ? (
                  <div className="px-6 py-8 text-center">
                    <p className="font-serif text-lg text-[#1A1A1A]">
                      {hasAppliedSearchText
                        ? `No se encontraron libros o documentos en el inventario general para «${appliedCriteria.searchQuery.trim()}»`
                        : 'No se encontraron libros o documentos en el inventario general con los filtros aplicados'}
                    </p>
                    {appliedIncludesGazettes && totalGazetteMatched > 0 && (
                      <p className="mt-1.5 text-xs text-[#4A5568]">
                        Revise a continuación las coincidencias encontradas en Gacetas Oficiales o Artículos Científicos.
                      </p>
                    )}
                  </div>
                ) : (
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
                      const subFondoDisplay =
                        (doc.subFondo && doc.subFondo.trim()) || doc.fundName;
                      const bookCollectionDisplay = (doc.collection || '').trim();
                      const recordTypeDisplay =
                        (doc.recordClass && doc.recordClass.trim()) || doc.category;

                      return (
                        <li
                          key={doc.id}
                          className={`px-3.5 sm:px-6 py-3.5 sm:py-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
                            isSelected ? 'bg-[#F9F9F7]' : 'hover:bg-[#F9F9F7]'
                          }`}
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                              <span className="font-medium text-[#0F2C59]">
                                {recordTypeDisplay}
                              </span>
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
                                <span className="font-medium text-[#4A5568]">Sub-Fondo:</span>{' '}
                                <span className="font-medium text-[#1A1A1A]">
                                  {subFondoDisplay}
                                </span>
                              </p>
                              {bookCollectionDisplay && (
                                <p>
                                  <span className="font-medium text-[#4A5568]">
                                    Colección de Libros:
                                  </span>{' '}
                                  <span className="font-medium text-[#1A1A1A]">
                                    {bookCollectionDisplay}
                                  </span>
                                </p>
                              )}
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

                          <div className="shrink-0 w-full sm:w-auto flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleBasketItem(doc)}
                              aria-pressed={isSelected}
                              title={
                                limitReached
                                  ? `Máximo ${maxBasketItems} piezas por reservación`
                                  : undefined
                              }
                              className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                              className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>Ver ficha</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {/* EXTERNAL GAZETTES & BASES RESULTS SECTION */}
            {shouldShowGazetteResults && (
                <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                  <div className="px-4 sm:px-6 py-3.5 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#1A1A1A]">
                      <span className="font-semibold">
                        {appliedExternalSource
                          ? appliedExternalSource.name
                          : 'Gacetas Oficiales, Artículos Científicos y Bases Externas'}
                      </span>
                      <span aria-hidden="true" className="text-[#4A5568]">
                        ·
                      </span>
                      {gazetteLoading ? (
                        <span className="font-mono tabular-nums text-[#0F2C59] font-medium animate-pulse">
                          Buscando{animatedDots} ({Math.round(searchProgress)}%)
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-[#0F2C59] font-medium">
                          {totalGazetteMatched.toLocaleString('es-VE')} coincidencias
                        </span>
                      )}
                      {gazetteSearchResult &&
                        gazetteSearchResult.sourceStats.length > 0 &&
                        !gazetteLoading && (
                          <>
                            <span aria-hidden="true" className="text-[#4A5568]">
                              ·
                            </span>
                            <span className="text-xs text-[#4A5568]">
                              {gazetteSearchResult.sourceStats
                                .map(
                                  (stat) =>
                                    `${stat.sourceName}: ${stat.matchedCount.toLocaleString('es-VE')}`
                                )
                                .join(' · ')}
                            </span>
                          </>
                        )}
                    </div>

                    {totalGazetteMatched > 0 && (
                      <span className="text-xs font-mono tabular-nums text-[#4A5568]">
                        Página {gazettePage} de {totalGazettePages}
                      </span>
                    )}
                  </div>

                  {gazetteError && (
                    <div
                      role="alert"
                      className="px-4 sm:px-6 py-3 bg-[#FEF2F2] border-b border-[#FECACA] text-xs text-[#991B1B] flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{gazetteError}</span>
                    </div>
                  )}

                  {gazetteSearchResult?.sourceStats.some((s) => s.error) && (
                    <div className="px-4 sm:px-6 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-xs text-[#92400E] space-y-1">
                      {gazetteSearchResult.sourceStats
                        .filter((s) => s.error)
                        .map((s) => (
                          <p key={s.sourceId}>
                            <strong>{s.sourceName}:</strong> {s.error}
                          </p>
                        ))}
                    </div>
                  )}

                  {gazetteLoading && gazetteRecords.length === 0 ? (
                    <div className="px-6 py-10 max-w-lg mx-auto space-y-2.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-semibold text-[#0F2C59] animate-pulse">
                          Buscando{animatedDots}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F2C59]">
                          {Math.round(searchProgress)}%
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0F2C59] via-[#1B4587] to-[#B48A3E] transition-all duration-150 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, searchProgress))}%`,
                          }}
                        />
                      </div>
                      <p className="text-xs text-center text-[#4A5568]">
                        Procesando resultados en las bases externas conectadas...
                      </p>
                    </div>
                  ) : gazetteRecords.length === 0 ? (
                    <div className="px-6 py-10 text-center">
                      <p className="font-serif text-lg text-[#1A1A1A]">
                        No se encontraron registros con esos criterios en las bases conectadas
                      </p>
                      <p className="mt-1.5 text-xs text-[#4A5568] max-w-xl mx-auto">
                        {appliedExternalSource?.schemaType === 'scientific_articles' ||
                        appliedCriteria.catalogScope === 'scientific_articles' ? (
                          <>
                            En Artículos Científicos la búsqueda por texto consulta únicamente el
                            campo <strong>Artículo</strong>, y puede combinarla con los filtros de
                            Tipo de publicación, Revista/Área o Año.
                          </>
                        ) : (
                          <>
                            En Gacetas Oficiales la búsqueda consulta <strong>Nombre de la Persona</strong>{' '}
                            (Nacionalización) y <strong>Sumario</strong> (Decretos); en Artículos
                            Científicos consulta el campo <strong>Artículo</strong>.
                          </>
                        )}
                      </p>
                    </div>
                  ) : (
                    <>
                      <ul className="divide-y divide-[#E2E8F0]">
                        {gazetteRecords.map((record) => {
                          const isSelected = basketItems.some(
                            (item) => item.id === record.id
                          );
                          const limitReached =
                            !isSelected && basketItems.length >= maxBasketItems;
                          const safeImageUrl =
                            record.schemaType === 'decrees' ||
                            record.schemaType === 'naturalizations'
                              ? ''
                              : getSafeExternalUrl(record.imageUrl);

                          return (
                            <li
                              key={record.id}
                              className={`px-3.5 sm:px-6 py-3.5 sm:py-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
                                isSelected ? 'bg-[#F9F9F7]' : 'hover:bg-[#F9F9F7]'
                              }`}
                            >
                              {record.schemaType === 'decrees' && (
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                                    <span className="font-medium text-[#0F2C59]">
                                      {record.sourceName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{record.gazetteType || 'Gaceta Oficial'}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums text-[#1A1A1A]">
                                      Gaceta N° {record.gazetteNumber || 'S/N'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {[record.dia, record.mes, record.fechaYear]
                                        .filter(Boolean)
                                        .join(' ') || 'Fecha N/E'}
                                    </span>
                                  </div>

                                  <h3 className="font-serif text-lg sm:text-xl font-medium text-[#1A1A1A] leading-snug">
                                    Decreto N° {record.decreeNumber || 'S/N'} — Gaceta Oficial N°{' '}
                                    {record.gazetteNumber || 'S/N'}
                                  </h3>

                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#1A1A1A]">
                                    <p>
                                      <span className="font-medium text-[#4A5568]">Ente:</span>{' '}
                                      <span className="font-medium text-[#0F2C59]">
                                        {record.ente || 'No especificado'}
                                      </span>
                                    </p>
                                    {record.gazetteRomanYear && (
                                      <p>
                                        <span className="font-medium text-[#4A5568]">
                                          Año de la Gaceta:
                                        </span>{' '}
                                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                                          {record.gazetteRomanYear}
                                        </span>
                                      </p>
                                    )}
                                  </div>

                                  {record.sumario && (
                                    <p className="text-xs sm:text-sm text-[#4A5568] line-clamp-2 max-w-4xl">
                                      {record.sumario}
                                    </p>
                                  )}
                                </div>
                              )}

                              {record.schemaType === 'naturalizations' && (
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                                    <span className="font-medium text-[#0F2C59]">
                                      {record.sourceName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{record.gazetteType || 'Gaceta Oficial'}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums text-[#1A1A1A]">
                                      Gaceta N° {record.gazetteNumber || 'S/N'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      {record.gazetteDate || record.gazetteYear || 'Fecha N/E'}
                                    </span>
                                  </div>

                                  <h3 className="font-serif text-lg sm:text-xl font-medium text-[#1A1A1A] leading-snug">
                                    {record.personName ||
                                      `Registro nominal en Gaceta N° ${record.gazetteNumber || 'S/N'}`}
                                  </h3>

                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#1A1A1A]">
                                    <p>
                                      <span className="font-medium text-[#4A5568]">Cédula:</span>{' '}
                                      <span className="font-mono tabular-nums font-medium text-[#0F2C59]">
                                        {record.cedula || 'No especificada'}
                                      </span>
                                    </p>
                                    <p>
                                      <span className="font-medium text-[#4A5568]">Ubicación:</span>{' '}
                                      <span className="font-mono tabular-nums text-[#1A1A1A]">
                                        {[
                                          record.page ? `Pág. ${record.page}` : '',
                                          record.column ? `Col. ${record.column}` : '',
                                          record.line ? `Lín. ${record.line}` : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' · ') || 'No especificada'}
                                      </span>
                                    </p>
                                    {record.expediente && (
                                      <p>
                                        <span className="font-medium text-[#4A5568]">
                                          Expediente:
                                        </span>{' '}
                                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                                          {record.expediente}
                                        </span>
                                      </p>
                                    )}
                                  </div>
                                </div>
                              )}

                              {record.schemaType === 'scientific_articles' && (
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                                    <span className="font-medium text-[#0F2C59]">
                                      {record.publicationType || 'Publicación Seriada'}
                                    </span>
                                    {record.publicationName && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-medium text-[#1A1A1A]">
                                          {record.publicationName}
                                        </span>
                                      </>
                                    )}
                                    {(record.volume || record.issueNumber) && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {[record.volume, record.issueNumber]
                                            .filter(Boolean)
                                            .join(' ')}
                                        </span>
                                      </>
                                    )}
                                    {(record.publicationDate || record.publicationYear) && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {record.publicationDate || record.publicationYear}
                                        </span>
                                      </>
                                    )}
                                    {record.pages && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {record.pages}
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  <h3 className="font-serif text-lg sm:text-xl font-medium text-[#1A1A1A] leading-snug">
                                    {record.articleTitle || 'Artículo Científico'}
                                  </h3>

                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#1A1A1A]">
                                    <p>
                                      <span className="font-medium text-[#4A5568]">Autor(es):</span>{' '}
                                      <span className="font-medium text-[#0F2C59]">
                                        {record.authors || 'No especificado'}
                                      </span>
                                    </p>
                                    {record.subjectArea && (
                                      <p>
                                        <span className="font-medium text-[#4A5568]">Área:</span>{' '}
                                        <span className="text-[#1A1A1A]">{record.subjectArea}</span>
                                      </p>
                                    )}
                                    {record.doiOrCode && (
                                      <p>
                                        <span className="font-medium text-[#4A5568]">DOI/Ref:</span>{' '}
                                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                                          {record.doiOrCode}
                                        </span>
                                      </p>
                                    )}
                                  </div>

                                  {(record.summary || record.abstractText || record.articleText) && (
                                    <p className="text-xs sm:text-sm text-[#4A5568] line-clamp-2 max-w-4xl">
                                      {record.summary || record.abstractText || record.articleText}
                                    </p>
                                  )}
                                </div>
                              )}

                              {record.schemaType === 'generic' && (
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                                    <span className="font-medium text-[#0F2C59]">
                                      {record.sourceName}
                                    </span>
                                    {record.date && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums">
                                          {record.date}
                                        </span>
                                      </>
                                    )}
                                    {record.referenceCode && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                                          {record.referenceCode}
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  <h3 className="font-serif text-lg sm:text-xl font-medium text-[#1A1A1A] leading-snug">
                                    {record.title}
                                  </h3>

                                  {record.fields.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A5568]">
                                      {record.fields.slice(0, 3).map((field) => (
                                        <p key={field.key} className="truncate max-w-xs">
                                          <span className="font-medium text-[#1A1A1A]">
                                            {field.key}:
                                          </span>{' '}
                                          {field.value}
                                        </p>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="shrink-0 w-full sm:w-auto flex flex-wrap sm:flex-nowrap items-center gap-2">
                                {record.schemaType === 'scientific_articles' &&
                                  getSafeExternalUrl(record.articleUrl) && (
                                    <a
                                      href={getSafeExternalUrl(record.articleUrl)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                                      <span>PDF</span>
                                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                    </a>
                                  )}

                                {safeImageUrl && (
                                  <a
                                    href={safeImageUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <span>Imagen</span>
                                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  </a>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onToggleGazetteBasketItem(record)}
                                  aria-pressed={isSelected}
                                  title={
                                    limitReached
                                      ? `Máximo ${maxBasketItems} piezas por reservación`
                                      : undefined
                                  }
                                  className={`flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#0F2C59] text-white border border-[#0F2C59] hover:bg-[#0B2246]'
                                      : limitReached
                                        ? 'bg-[#F1F0EC] text-[#64748B] border border-[#E2E8F0] hover:border-[#B48A3E]'
                                        : 'bg-[#F9F9F7] text-[#1A1A1A] border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59]'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <Check
                                        className="w-3.5 h-3.5 text-[#E6C98F]"
                                        aria-hidden="true"
                                      />
                                      <span>En carpeta</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus
                                        className="w-3.5 h-3.5 text-[#B48A3E]"
                                        aria-hidden="true"
                                      />
                                      <span>Solicitar en sala</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onSelectGazetteRecord(record)}
                                  className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <span>Ver ficha</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>

                      {/* Server-side pagination footer */}
                      {(gazettePage > 1 || gazetteSearchResult?.hasMore) && (
                        <div className="px-4 sm:px-6 py-3.5 bg-[#F9F9F7] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-mono tabular-nums text-[#4A5568]">
                            Mostrando {(gazettePage - 1) * gazettePageSize + 1}–
                            {(gazettePage - 1) * gazettePageSize + gazetteRecords.length} de{' '}
                            {totalGazetteMatched.toLocaleString('es-VE')}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={gazettePage <= 1 || gazetteLoading}
                              onClick={() =>
                                onChangeGazettePage(Math.max(1, gazettePage - 1))
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59] disabled:opacity-45 rounded-md cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Anterior</span>
                            </button>
                            <button
                              type="button"
                              disabled={!gazetteSearchResult?.hasMore || gazetteLoading}
                              onClick={() => onChangeGazettePage(gazettePage + 1)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59] disabled:opacity-45 rounded-md cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                            >
                              <span>Siguiente</span>
                              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
          </div>
        )}
      </div>

      {/* Mobile-only Filters Bottom Sheet Drawer */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtros del Catálogo Digital"
          className="fixed inset-0 z-50 md:hidden flex flex-col justify-end"
        >
          <div
            className="absolute inset-0 bg-[#0F2C59]/45 backdrop-blur-[2px]"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E2E8F0] shrink-0">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Filtros de búsqueda
                </h2>
                {activeFacetCount > 0 && (
                  <p className="text-[11px] text-[#0F2C59] font-medium">
                    {activeFacetCount}{' '}
                    {activeFacetCount === 1 ? 'filtro activo' : 'filtros activos'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Cerrar panel de filtros"
                className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#E2E8F0] text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-4 py-4 overflow-y-auto flex-1">
              {renderScopeSelector(true)}
              {renderFacetFilters('mobile-')}
            </div>

            <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F9F9F7] flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2.5 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md cursor-pointer whitespace-nowrap"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileFiltersOpen(false);
                  onExecuteSearch();
                }}
                disabled={gazetteLoading}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer disabled:opacity-75"
              >
                <Search className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>{gazetteLoading ? 'Buscando...' : 'Aplicar y buscar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile-only Fixed Bottom Basket Bar (visible only when basket has items) */}
      {basketItems.length > 0 && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0F2C59] text-white border-t border-[#B48A3E]/60 shadow-[0_-4px_20px_rgba(15,44,89,0.25)] px-4 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[10px] uppercase tracking-[0.12em] text-[#E6C98F] font-semibold">
                Carpeta de consulta
              </span>
              <span className="text-xs font-mono tabular-nums font-medium text-white truncate block">
                {basketItems.length}/{maxBasketItems} piezas
                {basketItems[0].institution ? ` · ${basketItems[0].institution}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenReservationModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white hover:bg-[#F9F9F7] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>Confirmar reservación</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

