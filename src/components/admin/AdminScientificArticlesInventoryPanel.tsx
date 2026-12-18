import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ExternalGazetteSearchResponse,
  ExternalGazettesAnalyticsResponse,
  ExternalGazetteSourceAnalytics,
  ExternalSheetSourceConfig,
  ScientificArticleRecord,
} from '../../types/archive';
import { ScientificArticleRecordModal } from '../ScientificArticleRecordModal';
import { AdminScientificArticleEditModal } from './AdminScientificArticleEditModal';

interface AdminScientificArticlesInventoryPanelProps {
  authToken: string;
  selectedSource: ExternalSheetSourceConfig | null;
  systemSources: ExternalSheetSourceConfig[];
  isSourceConnected: boolean;
  canCreateEdit: boolean;
  canDeleteExport: boolean;
  canOpenConfig: boolean;
  refreshTrigger: number;
  onSwitchToRegister: () => void;
  onOpenSheetsConfig?: () => void;
  onExternalSourcesUpdated?: (sources: ExternalSheetSourceConfig[]) => void;
}

const PUBLICATION_TYPES = [
  'Revista Arbitrada',
  'Boletín Histórico',
  'Anuario Científico',
  'Revista Universitaria',
  'Cuaderno de Investigación',
  'Memoria / Actas de Congreso',
  'Otra Publicación Seriada',
];

function sanitizeSafeExternalUrl(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed URL
  }
  return '';
}

function escapeCsvCell(value: string): string {
  const clean = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${clean.replace(/"/g, '""')}"`;
}

export function AdminScientificArticlesInventoryPanel({
  authToken,
  selectedSource,
  systemSources,
  isSourceConnected,
  canCreateEdit,
  canDeleteExport,
  canOpenConfig,
  refreshTrigger,
  onSwitchToRegister,
  onOpenSheetsConfig,
  onExternalSourcesUpdated,
}: AdminScientificArticlesInventoryPanelProps) {
  const [queryInput, setQueryInput] = useState('');
  const [publicationTypeFilter, setPublicationTypeFilter] = useState('');
  const [publicationNameFilter, setPublicationNameFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  const [appliedFilters, setAppliedFilters] = useState({
    query: '',
    publicationType: '',
    publicationName: '',
    year: '',
  });

  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [records, setRecords] = useState<ScientificArticleRecord[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [sourceWarning, setSourceWarning] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<ExternalGazetteSourceAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<ScientificArticleRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<ScientificArticleRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<ScientificArticleRecord | null>(null);
  const [deletingInProgress, setDeletingInProgress] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadAnalytics = useCallback(
    async (forceRefresh = false) => {
      if (!authToken || !selectedSource || !isSourceConnected) {
        setAnalytics(null);
        return;
      }
      setLoadingAnalytics(true);
      try {
        const qs = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(`/api/admin/external-sheets/analytics${qs}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as ExternalGazettesAnalyticsResponse;
        if (data.ok && Array.isArray(data.sources)) {
          const match = data.sources.find((s) => s.sourceId === selectedSource.id) || null;
          setAnalytics(match);
          if (Array.isArray(data.externalGazetteSources) && onExternalSourcesUpdated) {
            const currentMap = new Map(systemSources.map((s) => [s.id, s.lastRowCount]));
            const changed = data.externalGazetteSources.some(
              (s) => currentMap.get(s.id) !== s.lastRowCount
            );
            if (changed) {
              onExternalSourcesUpdated(data.externalGazetteSources);
            }
          }
        }
      } catch {
        // Non-blocking analytics failure
      } finally {
        setLoadingAnalytics(false);
      }
    },
    [authToken, selectedSource?.id, isSourceConnected, onExternalSourcesUpdated, systemSources]
  );

  const loadArticles = useCallback(
    async (targetPage: number, forceRefresh = false) => {
      if (!authToken || !selectedSource || !isSourceConnected) {
        setRecords([]);
        setTotalMatched(0);
        setHasMore(false);
        return;
      }

      setLoadingList(true);
      setListError(null);
      setSourceWarning(null);

      try {
        const params = new URLSearchParams({
          schemaType: 'scientific_articles',
          sourceId: selectedSource.id,
          adminFullSearch: '1',
          page: String(targetPage),
          pageSize: String(pageSize),
        });
        if (appliedFilters.query) params.set('q', appliedFilters.query);
        if (appliedFilters.publicationType) {
          params.set('publicationType', appliedFilters.publicationType);
        }
        if (appliedFilters.publicationName) {
          params.set('publicationName', appliedFilters.publicationName);
        }
        if (appliedFilters.year) params.set('year', appliedFilters.year);
        if (forceRefresh) params.set('refresh', '1');

        const res = await fetch(`/api/admin/external-sheets/search?${params.toString()}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = (await res.json()) as ExternalGazetteSearchResponse & {
          error?: string;
        };

        if (!res.ok || !data.ok) {
          setListError(
            data.error || 'No se pudo cargar el inventario de artículos desde Google Sheets.'
          );
          setRecords([]);
          setTotalMatched(0);
          return;
        }

        const articleRows = (data.records || []).filter(
          (r): r is ScientificArticleRecord => r.schemaType === 'scientific_articles'
        );
        setRecords(articleRows);
        setTotalMatched(data.totalMatched ?? articleRows.length);
        setHasMore(Boolean(data.hasMore));

        const statWarning = data.sourceStats?.find((s) => s.error)?.error || null;
        setSourceWarning(statWarning);
      } catch {
        setListError('Error de conexión al consultar los artículos en Google Sheets.');
      } finally {
        setLoadingList(false);
      }
    },
    [authToken, selectedSource, isSourceConnected, appliedFilters, pageSize]
  );

  useEffect(() => {
    void loadAnalytics(refreshTrigger > 0);
  }, [loadAnalytics, refreshTrigger]);

  useEffect(() => {
    void loadArticles(page, refreshTrigger > 0);
  }, [loadArticles, page, refreshTrigger]);

  const handleApplySearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setPage(1);
    setAppliedFilters({
      query: queryInput.trim(),
      publicationType: publicationTypeFilter.trim(),
      publicationName: publicationNameFilter.trim(),
      year: yearFilter.trim(),
    });
  };

  const handleClearFilters = () => {
    setQueryInput('');
    setPublicationTypeFilter('');
    setPublicationNameFilter('');
    setYearFilter('');
    setPage(1);
    setAppliedFilters({
      query: '',
      publicationType: '',
      publicationName: '',
      year: '',
    });
  };

  const handleQuickFacetFilter = (facetText: string) => {
    setPublicationNameFilter(facetText);
    setPage(1);
    setAppliedFilters((prev) => ({
      ...prev,
      publicationName: facetText,
    }));
  };

  const handleRefreshAll = () => {
    setActionFeedback(null);
    void loadAnalytics(true);
    void loadArticles(page, true);
  };

  const handleExportCsv = () => {
    if (!canDeleteExport || records.length === 0) return;
    const headers = [
      'Fila',
      'Tipo de Publicación',
      'Nombre de la Publicación',
      'Institución Editora',
      'ISSN',
      'Volumen',
      'Número / Edición',
      'Año',
      'Fecha de Publicación',
      'Título del Artículo',
      'Autor(es)',
      'Filiación del Autor',
      'Área Temática',
      'Palabras Clave',
      'Páginas',
      'DOI / Código',
      'Idioma',
      'URL de Imagen',
      'URL del PDF',
      'Catalogador',
      'Fecha de Registro',
    ];
    const rows = records.map((r) => [
      String(r.rowNumber),
      r.publicationType,
      r.publicationName,
      r.publisherInstitution,
      r.issn,
      r.volume,
      r.issueNumber,
      r.publicationYear,
      r.publicationDate,
      r.articleTitle,
      r.authors,
      r.authorAffiliation,
      r.subjectArea,
      r.keywords,
      r.pages,
      r.doiOrCode,
      r.language,
      r.imageUrl,
      r.articleUrl,
      r.cataloger,
      r.registrationDate,
    ]);
    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCsvCell).join(','), ...rows.map((row) => row.map(escapeCsvCell).join(','))].join(
        '\r\n'
      );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventario-articulos-cientificos-pag-${page}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmDelete = async () => {
    if (!deletingRecord || !selectedSource || !authToken || deletingInProgress) return;
    setDeletingInProgress(true);
    setActionFeedback(null);

    try {
      const res = await fetch('/api/admin/external-sheets/row', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sourceId: selectedSource.id,
          rowNumber: deletingRecord.rowNumber,
          expectedTitle: deletingRecord.articleTitle,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        externalGazetteSources?: ExternalSheetSourceConfig[];
        updatedSource?: ExternalSheetSourceConfig;
      };

      if (!res.ok || !data.ok) {
        setActionFeedback({
          type: 'error',
          message:
            data.error ||
            data.message ||
            'No se pudo eliminar el artículo en Google Sheets.',
        });
        setDeletingRecord(null);
        return;
      }

      if (data.externalGazetteSources && onExternalSourcesUpdated) {
        onExternalSourcesUpdated(data.externalGazetteSources);
      } else if (data.updatedSource && onExternalSourcesUpdated) {
        onExternalSourcesUpdated(
          systemSources.map((s) =>
            s.id === data.updatedSource!.id ? data.updatedSource! : s
          )
        );
      }

      setActionFeedback({
        type: 'success',
        message:
          data.message ||
          `Se eliminó «${deletingRecord.articleTitle}» de Google Sheets.`,
      });
      setDeletingRecord(null);

      // Reload current page (or previous page if last item on page was deleted)
      const nextPage = records.length === 1 && page > 1 ? page - 1 : page;
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        void loadArticles(nextPage, true);
      }
      void loadAnalytics(true);
    } catch {
      setActionFeedback({
        type: 'error',
        message: 'Error de red al intentar eliminar el artículo en Google Sheets.',
      });
      setDeletingRecord(null);
    } finally {
      setDeletingInProgress(false);
    }
  };

  if (!isSourceConnected || !selectedSource) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center space-y-3">
        <BookOpen className="w-8 h-8 text-[#B48A3E] mx-auto" aria-hidden="true" />
        <h3 className="font-serif text-lg font-semibold text-[#0F2C59]">
          Conecte una hoja de Artículos Científicos para ver el inventario
        </h3>
        <p className="text-xs sm:text-sm text-[#4A5568] max-w-xl mx-auto">
          Aún no hay una hoja de Google Sheets conectada para Artículos Científicos. Configúrela en
          Configuración General → Google Sheets para consultar, editar y gestionar sus artículos
          registrados.
        </p>
        {canOpenConfig && onOpenSheetsConfig && (
          <button
            type="button"
            onClick={onOpenSheetsConfig}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
          >
            Ir a Configuración de Google Sheets
          </button>
        )}
      </div>
    );
  }

  const hasActiveFilters = Boolean(
    appliedFilters.query ||
      appliedFilters.publicationType ||
      appliedFilters.publicationName ||
      appliedFilters.year
  );

  const totalArticlesMetric =
    analytics?.totalRows ??
    (typeof selectedSource.lastRowCount === 'number'
      ? selectedSource.lastRowCount
      : totalMatched);

  const startIndex = totalMatched === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(totalMatched, (page - 1) * pageSize + records.length);

  return (
    <div className="space-y-5">
      {/* Metrics Header */}
      <section
        aria-label="Métricas de Artículos Científicos"
        className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Resumen del Inventario · {selectedSource.name}
            </span>
            <h3 className="font-serif text-lg font-semibold text-[#0F2C59]">
              Métricas de Producción Científica Arbitrada
            </h3>
          </div>
          {loadingAnalytics && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#4A5568]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F2C59]" aria-hidden="true" />
              <span>Actualizando métricas...</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg">
            <div className="flex items-center justify-between text-xs text-[#4A5568]">
              <span>Artículos Registrados</span>
              <FileText className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
              {totalArticlesMetric.toLocaleString('es-VE')}
            </p>
            <p className="mt-1 text-[11px] text-[#4A5568] font-mono tabular-nums">
              {analytics?.yearMin && analytics?.yearMax
                ? `Período: ${analytics.yearMin} – ${analytics.yearMax}`
                : analytics?.yearMin
                  ? `Año: ${analytics.yearMin}`
                  : 'Índice activo en Google Sheets'}
            </p>
          </div>

          <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg">
            <div className="flex items-center justify-between text-xs text-[#4A5568]">
              <span>Publicaciones Seriadas</span>
              <BookOpen className="w-4 h-4 text-[#0F2C59]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
              {analytics?.statsGranularity === 'full'
                ? (analytics.uniquePublicationsCount ?? 0).toLocaleString('es-VE')
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[#4A5568]">
              Revistas, boletines y anuarios distintos
            </p>
          </div>

          <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg">
            <div className="flex items-center justify-between text-xs text-[#4A5568]">
              <span>Autores Indexados</span>
              <Users className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
              {analytics?.statsGranularity === 'full'
                ? (analytics.uniqueAuthorsCount ?? 0).toLocaleString('es-VE')
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[#4A5568]">
              Investigadores y coautores registrados
            </p>
          </div>

          <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg">
            <div className="flex items-center justify-between text-xs text-[#4A5568]">
              <span>Respaldo Digital</span>
              <ImageIcon className="w-4 h-4 text-[#0F2C59]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
              {analytics?.statsGranularity === 'full'
                ? `${(analytics.withPdfCount ?? 0).toLocaleString('es-VE')} PDF`
                : '—'}
            </p>
            <p className="mt-1 text-[11px] text-[#4A5568] font-mono tabular-nums">
              {analytics?.statsGranularity === 'full'
                ? `${analytics.withImageCount.toLocaleString('es-VE')} con portada / imagen`
                : 'Enlaces a PDF e imagen'}
            </p>
          </div>
        </div>

        {/* Interactive Publication / Subject Quick Filters */}
        {((analytics?.topPublications && analytics.topPublications.length > 0) ||
          (analytics?.topSubjects && analytics.topSubjects.length > 0)) && (
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-medium text-[#4A5568] mr-1">
              Filtro rápido:
            </span>
            {analytics?.topPublications?.slice(0, 4).map((pub) => {
              const isSelected = appliedFilters.publicationName === pub.label;
              return (
                <button
                  key={`pub-${pub.label}`}
                  type="button"
                  onClick={() =>
                    handleQuickFacetFilter(isSelected ? '' : pub.label)
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                      : 'bg-[#F9F9F7] border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59]'
                  }`}
                >
                  <span className="truncate max-w-[190px]">{pub.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isSelected ? 'text-[#E6C98F]' : 'text-[#4A5568]'
                    }`}
                  >
                    {pub.count}
                  </span>
                </button>
              );
            })}
            {analytics?.topSubjects?.slice(0, 3).map((subj) => {
              const isSelected = appliedFilters.publicationName === subj.label;
              return (
                <button
                  key={`subj-${subj.label}`}
                  type="button"
                  onClick={() =>
                    handleQuickFacetFilter(isSelected ? '' : subj.label)
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#4A5568] hover:border-[#0F2C59] hover:text-[#0F2C59]'
                  }`}
                >
                  <span className="truncate max-w-[160px]">{subj.label}</span>
                  <span className="font-mono tabular-nums text-[11px]">
                    {subj.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Search & Filters Bar + Action Controls */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
        <form onSubmit={handleApplySearch} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search
                className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Buscar por título, autor(es), DOI, palabras clave o texto del artículo..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => setQueryInput('')}
                  aria-label="Limpiar texto de búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                value={publicationTypeFilter}
                onChange={(e) => setPublicationTypeFilter(e.target.value)}
                aria-label="Filtrar por tipo de publicación"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
              >
                <option value="">Todos los tipos de publicación</option>
                {PUBLICATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <input
                type="text"
                value={publicationNameFilter}
                onChange={(e) => setPublicationNameFilter(e.target.value)}
                placeholder="Revista o área..."
                aria-label="Filtrar por revista o área temática"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
              />
            </div>

            <div className="md:col-span-2">
              <input
                type="text"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                placeholder="Año (ej. 2024)"
                maxLength={12}
                aria-label="Filtrar por año de publicación"
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={loadingList}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>Buscar artículos</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={loadingList}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Actualizar</span>
              </button>

              {canDeleteExport && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={records.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </button>
              )}

              {canCreateEdit && (
                <button
                  type="button"
                  onClick={onSwitchToRegister}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#FFFBEB] border border-[#E6C98F] hover:border-[#B48A3E] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Registrar artículo</span>
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Action Feedback */}
        {actionFeedback && (
          <div
            role={actionFeedback.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-md border text-xs sm:text-sm flex items-start justify-between gap-3 ${
              actionFeedback.type === 'success'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            <div className="flex items-start gap-2">
              {actionFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{actionFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              aria-label="Cerrar notificación"
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {sourceWarning && (
          <div className="px-4 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-md text-xs text-[#92400E] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{sourceWarning}</span>
          </div>
        )}

        {listError && (
          <div
            role="alert"
            className="px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs sm:text-sm text-[#991B1B] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{listError}</span>
          </div>
        )}

        {/* Pagination / Count Bar */}
        <div className="pt-2 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4A5568]">
          <p className="font-mono tabular-nums">
            {loadingList
              ? 'Consultando Google Sheets...'
              : totalMatched === 0
                ? '0 artículos encontrados'
                : `Mostrando ${startIndex}–${endIndex} de ${totalMatched.toLocaleString(
                    'es-VE'
                  )} artículo(s) (Página ${page})`}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loadingList}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 text-xs font-medium bg-[#F9F9F7] border border-[#CBD5E1] rounded hover:border-[#0F2C59] text-[#1A1A1A] disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={!hasMore || loadingList}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 text-xs font-medium bg-[#F9F9F7] border border-[#CBD5E1] rounded hover:border-[#0F2C59] text-[#1A1A1A] disabled:opacity-40 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>

        {/* Articles Inventory List */}
        {loadingList && records.length === 0 ? (
          <div className="py-12 text-center text-xs sm:text-sm text-[#4A5568] space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F2C59] mx-auto" aria-hidden="true" />
            <p>Cargando listado de artículos científicos...</p>
          </div>
        ) : records.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-[#F9F9F7] space-y-2.5">
            <BookOpen className="w-7 h-7 text-[#B48A3E] mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-[#0F2C59]">
              {hasActiveFilters
                ? 'No hay artículos que coincidan con los filtros aplicados.'
                : 'Aún no hay artículos científicos registrados en esta hoja.'}
            </p>
            <p className="text-xs text-[#4A5568]">
              {hasActiveFilters
                ? 'Pruebe limpiando los filtros o usando otro término de búsqueda.'
                : 'Utilice la pestaña «Registro de Artículos» para cargar el primer artículo científico.'}
            </p>
            <div className="pt-1">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer"
                >
                  Limpiar filtros
                </button>
              ) : (
                canCreateEdit && (
                  <button
                    type="button"
                    onClick={onSwitchToRegister}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                    <span>Ir a Registro de Artículos</span>
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="border border-[#E2E8F0] rounded-lg overflow-hidden divide-y divide-[#E2E8F0]">
            {/* Desktop Table Header */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-4 py-2.5 bg-[#F9F9F7] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
              <div className="col-span-2">Fila / Año</div>
              <div className="col-span-5">Artículo y Autor(es)</div>
              <div className="col-span-3">Publicación Seriada</div>
              <div className="col-span-2 text-right">Gestión</div>
            </div>

            {records.map((rec) => {
              const safeArticleUrl = sanitizeSafeExternalUrl(rec.articleUrl);
              const safeImageUrl = sanitizeSafeExternalUrl(rec.imageUrl);
              const issueMeta = [rec.volume, rec.issueNumber, rec.issn ? `ISSN ${rec.issn}` : '']
                .filter(Boolean)
                .join(' · ');
              const articleSubMeta = [
                rec.subjectArea,
                rec.doiOrCode ? `DOI/Ref: ${rec.doiOrCode}` : '',
                rec.language,
                rec.articleText ? 'Con transcripción' : '',
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={rec.id}
                  className="px-4 py-3.5 bg-white hover:bg-[#F9F9F7]/70 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-start lg:items-center"
                >
                  {/* Fila / Año */}
                  <div className="lg:col-span-2 flex flex-wrap lg:flex-col gap-x-3 gap-y-0.5 text-xs">
                    <span className="font-mono font-semibold text-[#0F2C59] tabular-nums">
                      Fila #{rec.rowNumber}
                    </span>
                    <span className="font-mono text-[#4A5568] tabular-nums">
                      {rec.publicationYear || rec.publicationDate || 'Sin año'}
                    </span>
                    {rec.pages && (
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {rec.pages}
                      </span>
                    )}
                  </div>

                  {/* Título + Autores + Área/DOI */}
                  <div className="lg:col-span-5 min-w-0 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => setViewingRecord(rec)}
                      className="text-left font-serif text-sm sm:text-base font-semibold text-[#1A1A1A] hover:text-[#0F2C59] leading-snug line-clamp-2 cursor-pointer"
                    >
                      {rec.articleTitle || 'Artículo sin título'}
                    </button>
                    <p className="text-xs font-medium text-[#0F2C59] truncate">
                      {rec.authors || 'Autor no especificado'}
                    </p>
                    {articleSubMeta && (
                      <p className="text-[11px] text-[#4A5568] truncate">
                        {articleSubMeta}
                      </p>
                    )}
                  </div>

                  {/* Publicación Seriada */}
                  <div className="lg:col-span-3 min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-[#1A1A1A] truncate">
                      {rec.publicationName || 'Publicación no especificada'}
                    </p>
                    <p className="text-[11px] text-[#B48A3E] truncate">
                      {rec.publicationType || 'Publicación Seriada'}
                    </p>
                    {issueMeta && (
                      <p className="text-[11px] font-mono text-[#4A5568] tabular-nums truncate">
                        {issueMeta}
                      </p>
                    )}
                  </div>

                  {/* Action Icons */}
                  <div className="lg:col-span-2 flex items-center lg:justify-end gap-1.5 pt-1 lg:pt-0">
                    <button
                      type="button"
                      onClick={() => setViewingRecord(rec)}
                      title="Ver ficha completa"
                      aria-label={`Ver ficha de ${rec.articleTitle || 'artículo'}`}
                      className="p-2 rounded-md border border-[#E2E8F0] bg-[#F9F9F7] text-[#0F2C59] hover:border-[#0F2C59] hover:bg-white transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    </button>

                    {canCreateEdit && (
                      <button
                        type="button"
                        onClick={() => setEditingRecord(rec)}
                        title="Editar artículo en Google Sheets"
                        aria-label={`Editar ${rec.articleTitle || 'artículo'}`}
                        className="p-2 rounded-md border border-[#E2E8F0] bg-[#F9F9F7] text-[#0F2C59] hover:border-[#B48A3E] hover:bg-white transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                      </button>
                    )}

                    {(safeArticleUrl || safeImageUrl) && (
                      <a
                        href={safeArticleUrl || safeImageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={safeArticleUrl ? 'Abrir PDF / enlace del artículo' : 'Abrir imagen de portada'}
                        aria-label={`Abrir recurso digital de ${rec.articleTitle || 'artículo'}`}
                        className="p-2 rounded-md border border-[#E2E8F0] bg-[#F9F9F7] text-[#4A5568] hover:text-[#0F2C59] hover:border-[#0F2C59] hover:bg-white transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      </a>
                    )}

                    {canDeleteExport && (
                      <button
                        type="button"
                        onClick={() => setDeletingRecord(rec)}
                        title="Borrar artículo de Google Sheets"
                        aria-label={`Borrar ${rec.articleTitle || 'artículo'}`}
                        className="p-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* View Full Record Modal */}
      <ScientificArticleRecordModal
        record={viewingRecord}
        onClose={() => setViewingRecord(null)}
      />

      {/* Edit Article Modal */}
      <AdminScientificArticleEditModal
        record={editingRecord}
        authToken={authToken}
        sourceId={selectedSource.id}
        onClose={() => setEditingRecord(null)}
        onSaved={(updatedRecord, updatedSource, message) => {
          setEditingRecord(null);
          setRecords((prev) =>
            prev.map((item) =>
              item.rowNumber === updatedRecord.rowNumber ? updatedRecord : item
            )
          );
          if (updatedSource && onExternalSourcesUpdated) {
            onExternalSourcesUpdated(
              systemSources.map((s) =>
                s.id === updatedSource.id ? updatedSource : s
              )
            );
          }
          setActionFeedback({
            type: 'success',
            message:
              message ||
              `Se actualizó «${updatedRecord.articleTitle}» en Google Sheets.`,
          });
          void loadAnalytics(true);
        }}
      />

      {/* Delete Confirmation Modal */}
      {deletingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-article-dialog-title"
          onClick={() => {
            if (!deletingInProgress) setDeletingRecord(null);
          }}
        >
          <div
            className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-md p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] shrink-0">
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h4
                  id="delete-article-dialog-title"
                  className="font-serif text-lg font-semibold text-[#1A1A1A]"
                >
                  Eliminar artículo científico
                </h4>
                <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                  Esta acción eliminará permanentemente la{' '}
                  <strong className="font-mono text-[#0F2C59]">
                    Fila #{deletingRecord.rowNumber}
                  </strong>{' '}
                  de la hoja de Google Sheets conectada.
                </p>
              </div>
            </div>

            <div className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs space-y-1">
              <p className="font-semibold text-[#1A1A1A]">
                {deletingRecord.articleTitle || 'Artículo sin título'}
              </p>
              <p className="text-[#4A5568]">
                {deletingRecord.authors} · {deletingRecord.publicationName}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingInProgress}
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingInProgress}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded-md cursor-pointer disabled:opacity-50"
              >
                {deletingInProgress && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{deletingInProgress ? 'Eliminando...' : 'Sí, eliminar registro'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
