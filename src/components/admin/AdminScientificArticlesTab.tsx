import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  FilePlus2,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  ExternalGazettesAnalyticsResponse,
  ExternalSheetSourceConfig,
  SystemGeneralConfig,
} from '../../types/archive';
import { AdminScientificArticlesInventoryPanel } from './AdminScientificArticlesInventoryPanel';

interface AdminScientificArticlesTabProps {
  authToken: string;
  systemConfig: SystemGeneralConfig;
  currentStaffName?: string;
  canCreateEdit?: boolean;
  canDeleteExport?: boolean;
  canOpenConfig?: boolean;
  onOpenSheetsConfig?: () => void;
  onExternalSourcesUpdated?: (sources: ExternalSheetSourceConfig[]) => void;
}

const DEFAULT_SCIENTIFIC_FALLBACK: ExternalSheetSourceConfig[] = [
  {
    id: 'ext-articulos-cientificos',
    name: 'Artículos Científicos',
    schemaType: 'scientific_articles',
    sourceUrl: '',
    sheetName: 'Artículos Científicos',
    institution: 'Acervo Histórico',
    enabledInPublicCatalog: true,
    description:
      'Índice hemerográfico de artículos científicos publicados en revistas arbitradas, boletines y anuarios.',
  },
];

const PUBLICATION_TYPES = [
  'Revista Arbitrada',
  'Boletín Histórico',
  'Anuario Científico',
  'Revista Universitaria',
  'Cuaderno de Investigación',
  'Memoria / Actas de Congreso',
  'Otra Publicación Seriada',
];

const LANGUAGES = [
  'Español',
  'Inglés',
  'Bilingüe (Español / Inglés)',
  'Francés',
  'Portugués',
  'Otro',
];

const MONTHS_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function getTodayRegistrationDate(): string {
  const now = new Date();
  const day = now.getDate();
  const mon = MONTHS_SHORT_ES[now.getMonth()] || 'ene';
  const year = now.getFullYear();
  return `${day}-${mon}-${year}`;
}

interface PublicationCommonState {
  publicationType: string;
  publicationName: string;
  publisherInstitution: string;
  issn: string;
  volume: string;
  issueNumber: string;
  publicationYear: string;
  publicationDate: string;
  imageUrl: string;
  cataloger: string;
  registrationDate: string;
}

interface ScientificArticleDraft {
  localId: string;
  articleTitle: string;
  authors: string;
  authorAffiliation: string;
  subjectArea: string;
  language: string;
  pages: string;
  doiOrCode: string;
  keywords: string;
  summary: string;
  abstractText: string;
  articleText: string;
  bibliography: string;
  imageUrl: string;
  articleUrl: string;
}

function createEmptyPublicationCommon(staffName = ''): PublicationCommonState {
  return {
    publicationType: 'Revista Arbitrada',
    publicationName: '',
    publisherInstitution: '',
    issn: '',
    volume: '',
    issueNumber: '',
    publicationYear: '',
    publicationDate: '',
    imageUrl: '',
    cataloger: staffName.trim(),
    registrationDate: getTodayRegistrationDate(),
  };
}

function createEmptyArticleDraft(defaultAffiliation = ''): ScientificArticleDraft {
  return {
    localId: `art-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    articleTitle: '',
    authors: '',
    authorAffiliation: defaultAffiliation,
    subjectArea: '',
    language: 'Español',
    pages: '',
    doiOrCode: '',
    keywords: '',
    summary: '',
    abstractText: '',
    articleText: '',
    bibliography: '',
    imageUrl: '',
    articleUrl: '',
  };
}

export function AdminScientificArticlesTab({
  authToken,
  systemConfig,
  currentStaffName = '',
  canCreateEdit = true,
  canDeleteExport = true,
  canOpenConfig = false,
  onOpenSheetsConfig,
  onExternalSourcesUpdated,
}: AdminScientificArticlesTabProps) {
  const configuredScientific = (systemConfig.externalGazetteSources ?? []).filter(
    (s) => s.schemaType === 'scientific_articles'
  );
  const sources =
    configuredScientific.length > 0 ? configuredScientific : DEFAULT_SCIENTIFIC_FALLBACK;
  const hasEntryInConfig = configuredScientific.length > 0;
  const misconfiguredGenericWithUrl = (systemConfig.externalGazetteSources ?? []).filter(
    (s) => s.schemaType === 'generic' && Boolean(s.sourceUrl?.trim())
  );

  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    () =>
      sources.find((s) => Boolean(s.sourceUrl?.trim()))?.id ||
      sources[0]?.id ||
      'ext-articulos-cientificos'
  );

  useEffect(() => {
    const current = sources.find((s) => s.id === selectedSourceId);
    const firstConnected = sources.find((s) => Boolean(s.sourceUrl?.trim()));
    if (!current) {
      setSelectedSourceId(
        firstConnected?.id || sources[0]?.id || 'ext-articulos-cientificos'
      );
      return;
    }
    if (!current.sourceUrl?.trim() && firstConnected && firstConnected.id !== current.id) {
      setSelectedSourceId(firstConnected.id);
    }
  }, [selectedSourceId, sources]);

  const selectedSource =
    sources.find((s) => s.id === selectedSourceId) ?? sources[0] ?? null;

  const [pubCommon, setPubCommon] = useState<PublicationCommonState>(() =>
    createEmptyPublicationCommon(currentStaffName)
  );
  const [articles, setArticles] = useState<ScientificArticleDraft[]>(() => [
    createEmptyArticleDraft(),
  ]);
  const [keepPublicationOnSave, setKeepPublicationOnSave] = useState<boolean>(true);

  useEffect(() => {
    if (currentStaffName && !pubCommon.cataloger.trim()) {
      setPubCommon((prev) => ({ ...prev, cataloger: currentStaffName.trim() }));
    }
  }, [currentStaffName, pubCommon.cataloger]);

  const [activeSubTab, setActiveSubTab] = useState<'register' | 'inventory'>('register');
  const [inventoryRefreshTrigger, setInventoryRefreshTrigger] = useState(0);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [liveCountsBySourceId, setLiveCountsBySourceId] = useState<Record<string, number>>({});
  const [syncingCounts, setSyncingCounts] = useState<boolean>(false);
  const onExternalSourcesUpdatedRef = useRef(onExternalSourcesUpdated);
  onExternalSourcesUpdatedRef.current = onExternalSourcesUpdated;
  const allSystemSourcesRef = useRef(systemConfig.externalGazetteSources ?? []);
  allSystemSourcesRef.current = systemConfig.externalGazetteSources ?? [];

  const connectedScientificKey = useMemo(
    () =>
      hasEntryInConfig
        ? sources
            .filter((s) => Boolean(s.sourceUrl?.trim()))
            .map((s) => `${s.id}|${s.sourceUrl.trim()}|${s.sheetName.trim()}`)
            .join(';;')
        : '',
    [hasEntryInConfig, sources]
  );

  const refreshLiveRowCounts = useCallback(
    async (forceRefresh = true) => {
      if (!authToken || !connectedScientificKey) return;
      setSyncingCounts(true);
      try {
        const qs = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(`/api/admin/external-sheets/analytics${qs}`, {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as ExternalGazettesAnalyticsResponse;
        if (!data.ok || !Array.isArray(data.sources)) return;

        const nextCounts: Record<string, number> = {};
        for (const s of data.sources) {
          if (
            s.configured &&
            !s.error &&
            (s.statsGranularity === 'full' || s.statsGranularity === 'count_only')
          ) {
            nextCounts[s.sourceId] = s.totalRows;
          }
        }
        setLiveCountsBySourceId(nextCounts);

        if (Array.isArray(data.externalGazetteSources) && onExternalSourcesUpdatedRef.current) {
          const currentMap = new Map(
            allSystemSourcesRef.current.map((s) => [s.id, s.lastRowCount])
          );
          const changed = data.externalGazetteSources.some(
            (s) => currentMap.get(s.id) !== s.lastRowCount
          );
          if (changed) {
            onExternalSourcesUpdatedRef.current(data.externalGazetteSources);
          }
        }
      } catch {
        // Non-blocking
      } finally {
        setSyncingCounts(false);
      }
    },
    [authToken, connectedScientificKey]
  );

  useEffect(() => {
    void refreshLiveRowCounts(true);
  }, [refreshLiveRowCounts]);

  useEffect(() => {
    setSubmitFeedback(null);
  }, [selectedSourceId]);

  const isSourceConnected = Boolean(selectedSource?.sourceUrl?.trim()) && hasEntryInConfig;

  const addArticleRow = () => {
    const last = articles[articles.length - 1];
    setArticles((prev) => [
      ...prev,
      createEmptyArticleDraft(last?.authorAffiliation || ''),
    ]);
  };

  const removeArticleRow = (localId: string) => {
    setArticles((prev) => (prev.length > 1 ? prev.filter((a) => a.localId !== localId) : prev));
  };

  const updateArticleField = (
    localId: string,
    patch: Partial<ScientificArticleDraft>
  ) => {
    setArticles((prev) =>
      prev.map((a) => (a.localId === localId ? { ...a, ...patch } : a))
    );
  };

  const handleResetForm = () => {
    setPubCommon(createEmptyPublicationCommon(currentStaffName));
    setArticles([createEmptyArticleDraft()]);
    setSubmitFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource || !authToken || !canCreateEdit) return;
    setSubmitFeedback(null);

    if (!hasEntryInConfig || !selectedSource.sourceUrl.trim()) {
      setSubmitFeedback({
        type: 'error',
        message:
          'Primero debe conectar la hoja de Google Sheets de Artículos Científicos en Configuración General → Google Sheets.',
      });
      return;
    }

    if (!pubCommon.publicationName.trim()) {
      setSubmitFeedback({
        type: 'error',
        message:
          'Indique el «Nombre de la Publicación» (revista, boletín o anuario) antes de guardar.',
      });
      return;
    }

    for (let i = 0; i < articles.length; i += 1) {
      if (!articles[i].articleTitle.trim()) {
        setSubmitFeedback({
          type: 'error',
          message: `El Artículo #${i + 1} debe indicar el «Título del Artículo».`,
        });
        return;
      }
      if (!articles[i].authors.trim()) {
        setSubmitFeedback({
          type: 'error',
          message: `El Artículo #${i + 1} debe indicar al menos un «Autor(es)».`,
        });
        return;
      }
    }

    const rowsPayload = articles.map((art) => ({
      publicationType: pubCommon.publicationType.trim() || 'Revista Arbitrada',
      publicationName: pubCommon.publicationName.trim(),
      publisherInstitution: pubCommon.publisherInstitution.trim(),
      issn: pubCommon.issn.trim(),
      volume: pubCommon.volume.trim(),
      issueNumber: pubCommon.issueNumber.trim(),
      publicationYear: pubCommon.publicationYear.trim(),
      publicationDate: pubCommon.publicationDate.trim(),
      articleTitle: art.articleTitle.trim(),
      authors: art.authors.trim(),
      authorAffiliation: art.authorAffiliation.trim(),
      subjectArea: art.subjectArea.trim(),
      keywords: art.keywords.trim(),
      summary: art.summary.trim(),
      abstractText: art.abstractText.trim(),
      articleText: art.articleText.trim(),
      pages: art.pages.trim(),
      doiOrCode: art.doiOrCode.trim(),
      bibliography: art.bibliography.trim(),
      language: art.language.trim() || 'Español',
      imageUrl: art.imageUrl.trim() || pubCommon.imageUrl.trim(),
      articleUrl: art.articleUrl.trim(),
      cataloger: pubCommon.cataloger.trim(),
      registrationDate: pubCommon.registrationDate.trim() || getTodayRegistrationDate(),
    }));

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/external-sheets/append', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sourceId: selectedSource.id,
          rows: rowsPayload,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        appendedCount?: number;
        totalRows?: number;
        message?: string;
        error?: string;
        updatedSource?: ExternalSheetSourceConfig;
        externalGazetteSources?: ExternalSheetSourceConfig[];
      };

      if (!res.ok || !data.ok) {
        setSubmitFeedback({
          type: 'error',
          message:
            data.error ||
            data.message ||
            'No se pudieron guardar los artículos en Google Sheets.',
        });
        return;
      }

      if (data.externalGazetteSources && onExternalSourcesUpdated) {
        onExternalSourcesUpdated(data.externalGazetteSources);
      } else if (data.updatedSource && onExternalSourcesUpdated) {
        const updatedList = (systemConfig.externalGazetteSources ?? []).map((src) =>
          src.id === data.updatedSource!.id ? data.updatedSource! : src
        );
        onExternalSourcesUpdated(updatedList);
      }

      setInventoryRefreshTrigger((prev) => prev + 1);

      setSubmitFeedback({
        type: 'success',
        message:
          data.message ||
          `Se guardaron ${rowsPayload.length} artículo(s) científico(s) en Google Sheets correctamente.`,
      });

      if (keepPublicationOnSave) {
        setArticles([createEmptyArticleDraft()]);
      } else {
        setPubCommon(createEmptyPublicationCommon(currentStaffName));
        setArticles([createEmptyArticleDraft()]);
      }
    } catch {
      setSubmitFeedback({
        type: 'error',
        message: 'Error de red al intentar enviar los artículos a Google Sheets.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Base Selector */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hemeroteca Científica · Registro en Google Sheets</span>
            </div>
            <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]">
              Carga de Artículos Científicos y Publicaciones Seriadas Arbitradas
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
              Registre primero los datos comunes de la revista, boletín o anuario (Paso 1) y luego
              agregue uno o varios artículos publicados en ese mismo número (Paso 2). Todos los
              artículos se enviarán directamente a su hoja de Google Sheets conectada.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {connectedScientificKey && (
              <button
                type="button"
                disabled={syncingCounts}
                onClick={() => void refreshLiveRowCounts(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#0F2C59] ${syncingCounts ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncingCounts ? 'Consultando Sheets...' : 'Actualizar conteo'}</span>
              </button>
            )}

            {canOpenConfig && onOpenSheetsConfig && (
              <button
                type="button"
                onClick={onOpenSheetsConfig}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Configurar Google Sheets</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {sources.map((src) => {
            const configured = Boolean(src.sourceUrl?.trim()) && hasEntryInConfig;
            const isActive = selectedSource?.id === src.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setSelectedSourceId(src.id)}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                    : 'bg-[#F9F9F7] border-[#E2E8F0] hover:border-[#0F2C59] text-[#1A1A1A]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className={`text-[11px] font-medium uppercase tracking-[0.1em] ${
                        isActive ? 'text-[#E6C98F]' : 'text-[#B48A3E]'
                      }`}
                    >
                      Publicaciones Seriadas Arbitradas
                    </span>
                    <p
                      className={`mt-0.5 font-serif text-base font-semibold truncate ${
                        isActive ? 'text-white' : 'text-[#0F2C59]'
                      }`}
                    >
                      {src.name}
                    </p>
                  </div>
                  <BookOpen
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#E6C98F]' : 'text-[#4A5568]'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <div
                  className={`mt-2.5 flex items-center justify-between text-[11px] font-mono ${
                    isActive ? 'text-[#E2E8F0]' : 'text-[#4A5568]'
                  }`}
                >
                  <span>Pestaña: {src.sheetName || 'Artículos Científicos'}</span>
                  <span>
                    {configured
                      ? liveCountsBySourceId[src.id] !== undefined ||
                        typeof src.lastRowCount === 'number'
                        ? `${(liveCountsBySourceId[src.id] ?? src.lastRowCount ?? 0).toLocaleString(
                            'es-VE'
                          )} art.`
                        : 'Conectada'
                      : 'Sin enlace'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {!isSourceConnected && (
          <div className="px-4 py-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#92400E]">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>
                  Esta base de <strong>Artículos Científicos</strong> aún no tiene un enlace de Google
                  Apps Script configurado o guardado. Vaya a{' '}
                  <strong>Configuración General → Google Sheets</strong>, agregue o edite la fuente
                  con estructura <em>Artículos Científicos Arbitrados</em>, pegue su enlace{' '}
                  <code>/exec</code> y presione <strong>Probar conexión</strong> o{' '}
                  <strong>Guardar fuentes externas</strong>.
                </p>
                {misconfiguredGenericWithUrl.length > 0 && (
                  <p className="text-xs">
                    Nota: detectamos hoja(s) conectada(s) como <em>Tabla Genérica</em> (
                    {misconfiguredGenericWithUrl.map((m) => `«${m.name}»`).join(', ')}). Si una de
                    ellas es para artículos científicos, cambie su{' '}
                    <strong>Estructura de columnas</strong> a{' '}
                    <strong>Artículos Científicos Arbitrados</strong> y guarde.
                  </p>
                )}
              </div>
            </div>
            {canOpenConfig && onOpenSheetsConfig && (
              <button
                type="button"
                onClick={onOpenSheetsConfig}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-[#F59E0B] text-[#92400E] rounded hover:bg-[#FEF3C7] shrink-0 cursor-pointer"
              >
                Ir a Google Sheets
              </button>
            )}
          </div>
        )}

        {/* Sub-module Tabs: Registro de Artículos & Inventario de Artículos */}
        <div
          role="tablist"
          aria-label="Vistas de Artículos Científicos"
          className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'register'}
            onClick={() => setActiveSubTab('register')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'register'
                ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                : 'bg-[#F9F9F7] border-[#CBD5E1] text-[#1A1A1A] hover:border-[#0F2C59]'
            }`}
          >
            <FilePlus2
              className={`w-4 h-4 ${
                activeSubTab === 'register' ? 'text-[#E6C98F]' : 'text-[#B48A3E]'
              }`}
              aria-hidden="true"
            />
            <span>Registro de Artículos</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === 'inventory'}
            onClick={() => setActiveSubTab('inventory')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSubTab === 'inventory'
                ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                : 'bg-[#F9F9F7] border-[#CBD5E1] text-[#1A1A1A] hover:border-[#0F2C59]'
            }`}
          >
            <ListChecks
              className={`w-4 h-4 ${
                activeSubTab === 'inventory' ? 'text-[#E6C98F]' : 'text-[#0F2C59]'
              }`}
              aria-hidden="true"
            />
            <span>Inventario de Artículos</span>
            {(liveCountsBySourceId[selectedSource?.id || ''] !== undefined ||
              typeof selectedSource?.lastRowCount === 'number') && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  activeSubTab === 'inventory' ? 'text-[#E6C98F]' : 'text-[#4A5568]'
                }`}
              >
                (
                {(
                  liveCountsBySourceId[selectedSource?.id || ''] ??
                  selectedSource?.lastRowCount ??
                  0
                ).toLocaleString('es-VE')}
                )
              </span>
            )}
          </button>
        </div>
      </div>

      {activeSubTab === 'inventory' ? (
        <AdminScientificArticlesInventoryPanel
          authToken={authToken}
          selectedSource={selectedSource}
          systemSources={systemConfig.externalGazetteSources ?? []}
          isSourceConnected={isSourceConnected}
          canCreateEdit={canCreateEdit}
          canDeleteExport={canDeleteExport}
          canOpenConfig={canOpenConfig}
          refreshTrigger={inventoryRefreshTrigger}
          onSwitchToRegister={() => setActiveSubTab('register')}
          onOpenSheetsConfig={onOpenSheetsConfig}
          onExternalSourcesUpdated={onExternalSourcesUpdated}
        />
      ) : (
      /* Registration Form */
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8F0] rounded-lg p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Formulario de Catalogación Científica
            </span>
            <h3 className="font-serif text-lg font-semibold text-[#0F2C59]">
              {selectedSource?.name || 'Artículos Científicos'}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Limpiar formulario</span>
          </button>
        </div>

        {/* PASO 1: Datos comunes de la publicación seriada */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F2C59]">
              Paso 1 · Datos de la publicación seriada (comunes a los artículos de este número)
            </h4>
            <span className="text-[11px] text-[#4A5568]">
              Se repetirán automáticamente en cada artículo
            </span>
          </div>

          <div className="p-4 sm:p-5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Tipo de Publicación <span className="text-[#991B1B]">*</span>
              </label>
              <select
                value={pubCommon.publicationType}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, publicationType: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              >
                {PUBLICATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Nombre de la Publicación (Revista / Boletín) <span className="text-[#991B1B]">*</span>
              </label>
              <input
                type="text"
                value={pubCommon.publicationName}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, publicationName: e.target.value }))
                }
                placeholder="Ej. Revista de Historia del Zulia · Boletín del Acervo Histórico"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                ISSN
              </label>
              <input
                type="text"
                value={pubCommon.issn}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, issn: e.target.value }))
                }
                placeholder="Ej. 1315-9496"
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Institución Editora / Editorial
              </label>
              <input
                type="text"
                value={pubCommon.publisherInstitution}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, publisherInstitution: e.target.value }))
                }
                placeholder="Ej. Universidad del Zulia / Acervo Histórico del Estado Zulia"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Volumen
              </label>
              <input
                type="text"
                value={pubCommon.volume}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, volume: e.target.value }))
                }
                placeholder="Ej. Vol. XIV"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Número / Edición
              </label>
              <input
                type="text"
                value={pubCommon.issueNumber}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, issueNumber: e.target.value }))
                }
                placeholder="Ej. N° 28"
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Año
              </label>
              <input
                type="text"
                value={pubCommon.publicationYear}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, publicationYear: e.target.value }))
                }
                placeholder="Ej. 2024"
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Fecha de Publicación
              </label>
              <input
                type="text"
                value={pubCommon.publicationDate}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, publicationDate: e.target.value }))
                }
                placeholder="Ej. julio-diciembre 2024"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Catalogador
              </label>
              <input
                type="text"
                value={pubCommon.cataloger}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, cataloger: e.target.value }))
                }
                placeholder="Nombre del catalogador"
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Fecha de Registro
              </label>
              <input
                type="text"
                value={pubCommon.registrationDate}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, registrationDate: e.target.value }))
                }
                placeholder="Ej. 16-dic-2026"
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                URL de la Imagen de Portada / Número (opcional, usada por defecto si el artículo no indica una propia)
              </label>
              <input
                type="url"
                value={pubCommon.imageUrl}
                disabled={!canCreateEdit}
                onChange={(e) =>
                  setPubCommon((prev) => ({ ...prev, imageUrl: e.target.value }))
                }
                placeholder="https://drive.google.com/file/d/.../view o URL de imagen"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
              />
            </div>
          </div>
        </section>

        {/* PASO 2: Artículos publicados en este número */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F2C59]">
                Paso 2 · Artículos Científicos en esta publicación ({articles.length})
              </h4>
              <p className="text-[11px] text-[#4A5568] mt-0.5">
                Agregue uno o varios artículos pertenecientes al mismo ejemplar o edición.
              </p>
            </div>
            {canCreateEdit && (
              <button
                type="button"
                onClick={addArticleRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Agregar otro artículo a esta publicación</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            {articles.map((art, idx) => (
              <div
                key={art.localId}
                className="p-4 sm:p-5 bg-white border border-[#CBD5E1] rounded-lg space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                  <span className="font-mono text-xs font-semibold text-[#0F2C59]">
                    Artículo #{idx + 1}
                  </span>
                  {articles.length > 1 && canCreateEdit && (
                    <button
                      type="button"
                      onClick={() => removeArticleRow(art.localId)}
                      className="inline-flex items-center gap-1 text-xs text-[#991B1B] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Quitar artículo</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Título del Artículo <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      type="text"
                      value={art.articleTitle}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { articleTitle: e.target.value })
                      }
                      placeholder="Título completo del artículo científico"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Idioma
                    </label>
                    <select
                      value={art.language}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { language: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Autor(es) <span className="text-[#991B1B]">*</span>
                    </label>
                    <input
                      type="text"
                      value={art.authors}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { authors: e.target.value })
                      }
                      placeholder="Ej. Dra. Mariela Quintero Vílchez; MSc. Rafael Bracho"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Filiación / Institución del Autor
                    </label>
                    <input
                      type="text"
                      value={art.authorAffiliation}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, {
                          authorAffiliation: e.target.value,
                        })
                      }
                      placeholder="Ej. Centro de Estudios Históricos — Universidad del Zulia"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Área Temática / Disciplina
                    </label>
                    <input
                      type="text"
                      value={art.subjectArea}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { subjectArea: e.target.value })
                      }
                      placeholder="Ej. Historia Económica"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Páginas
                    </label>
                    <input
                      type="text"
                      value={art.pages}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { pages: e.target.value })
                      }
                      placeholder="Ej. pp. 45-78"
                      className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      DOI / Código de Referencia
                    </label>
                    <input
                      type="text"
                      value={art.doiOrCode}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { doiOrCode: e.target.value })
                      }
                      placeholder="Ej. 10.5281/zenodo.123456"
                      className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Palabras Clave
                    </label>
                    <input
                      type="text"
                      value={art.keywords}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { keywords: e.target.value })
                      }
                      placeholder="Ej. Maracaibo, comercio, siglo XIX"
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Resumen (Español)
                    </label>
                    <textarea
                      rows={3}
                      value={art.summary}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { summary: e.target.value })
                      }
                      placeholder="Síntesis metodológica, objetivos y hallazgos principales en español..."
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Abstract (Inglés / Idioma alterno)
                    </label>
                    <textarea
                      rows={3}
                      value={art.abstractText}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { abstractText: e.target.value })
                      }
                      placeholder="English abstract or alternate language summary..."
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-medium text-[#4A5568]">
                        Artículo (Transcripción del texto)
                      </label>
                      <span className="text-[11px] text-[#4A5568]">
                        Campo consultado en las búsquedas del Catálogo Público
                      </span>
                    </div>
                    <textarea
                      rows={6}
                      value={art.articleText}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { articleText: e.target.value })
                      }
                      placeholder="Transcriba o pegue aquí el texto completo del artículo científico..."
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      Bibliografía / Referencias Citadas
                    </label>
                    <textarea
                      rows={2}
                      value={art.bibliography}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { bibliography: e.target.value })
                      }
                      placeholder="Principales fuentes documentales y referencias bibliográficas del artículo..."
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      URL de la Imagen del Artículo (opcional — si está vacío se usa la portada de la publicación)
                    </label>
                    <input
                      type="url"
                      value={art.imageUrl}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { imageUrl: e.target.value })
                      }
                      placeholder="https://drive.google.com/file/d/.../view"
                      className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                      URL del Artículo Completo / PDF
                    </label>
                    <input
                      type="url"
                      value={art.articleUrl}
                      disabled={!canCreateEdit}
                      onChange={(e) =>
                        updateArticleField(art.localId, { articleUrl: e.target.value })
                      }
                      placeholder="https://drive.google.com/file/d/.../view o enlace al PDF"
                      className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#4A5568] cursor-pointer">
            <input
              type="checkbox"
              checked={keepPublicationOnSave}
              onChange={(e) => setKeepPublicationOnSave(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
            />
            <span>
              Mantener los datos de esta publicación después de guardar (ideal para seguir
              cargando artículos del mismo número)
            </span>
          </label>
        </section>

        {/* Feedback Banner */}
        {submitFeedback && (
          <div
            role={submitFeedback.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-md border text-xs sm:text-sm flex items-start gap-2.5 ${
              submitFeedback.type === 'success'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {submitFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{submitFeedback.message}</span>
          </div>
        )}

        {/* Submit Actions */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[11px] text-[#4A5568]">
            Destino:{' '}
            <strong className="text-[#0F2C59]">
              {selectedSource?.name} ({selectedSource?.sheetName || 'Artículos Científicos'})
            </strong>
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            {canCreateEdit && (
              <button
                type="button"
                onClick={addArticleRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                <span>Agregar otro artículo</span>
              </button>
            )}

            <button
              type="submit"
              disabled={submitting || !canCreateEdit}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FilePlus2 className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Enviando a Google Sheets...'
                  : `Guardar ${articles.length} artículo(s) en Google Sheets`}
              </span>
            </button>
          </div>
        </div>
      </form>
      )}
    </div>
  );
}
