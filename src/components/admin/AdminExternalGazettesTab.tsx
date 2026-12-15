import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type {
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  ExternalSheetSourceConfig,
  SystemGeneralConfig,
} from '../../types/archive';
import { GazetteRecordModal } from '../GazetteRecordModal';

interface AdminExternalGazettesTabProps {
  authToken: string;
  systemConfig: SystemGeneralConfig;
  canOpenConfig?: boolean;
  onOpenSheetsConfig?: () => void;
}

const DEFAULT_SOURCES_FALLBACK: ExternalSheetSourceConfig[] = [
  {
    id: 'ext-gacetas-decretos',
    name: 'Gacetas Oficiales - Decretos',
    schemaType: 'decrees',
    sourceUrl: '',
    sheetName: 'DATA',
    institution: 'Acervo Histórico',
    enabledInPublicCatalog: true,
  },
  {
    id: 'ext-gacetas-nacionalizacion',
    name: 'Gacetas Oficiales - Nacionalización',
    schemaType: 'naturalizations',
    sourceUrl: '',
    sheetName: 'Gacetas Oficiales - Nacionalización',
    institution: 'Acervo Histórico',
    enabledInPublicCatalog: true,
  },
];

export function AdminExternalGazettesTab({
  authToken,
  systemConfig,
  canOpenConfig = false,
  onOpenSheetsConfig,
}: AdminExternalGazettesTabProps) {
  const sources =
    Array.isArray(systemConfig.externalGazetteSources) &&
    systemConfig.externalGazetteSources.length > 0
      ? systemConfig.externalGazetteSources
      : DEFAULT_SOURCES_FALLBACK;

  const configuredSources = sources.filter((s) => Boolean(s.sourceUrl?.trim()));

  const [selectedSourceId, setSelectedSourceId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gazetteTypeFilter, setGazetteTypeFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [result, setResult] = useState<ExternalGazetteSearchResponse | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<ExternalGazetteRecord | null>(null);

  const runSearch = useCallback(
    async (targetPage: number) => {
      if (configuredSources.length === 0) {
        setResult(null);
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (selectedSourceId !== 'all') params.set('sourceId', selectedSourceId);
        if (gazetteTypeFilter) params.set('gazetteType', gazetteTypeFilter);
        if (yearFilter.trim()) params.set('year', yearFilter.trim());
        params.set('page', String(targetPage));
        params.set('pageSize', '25');

        const res = await fetch(`/api/admin/external-sheets/search?${params.toString()}`, {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
          cache: 'no-store',
        });
        const data = (await res.json()) as ExternalGazetteSearchResponse & { error?: string };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'No se pudo consultar la base externa de Google Sheets.');
        }
        setResult(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Error de conexión al consultar Gacetas Oficiales.'
        );
      } finally {
        setLoading(false);
      }
    },
    [
      authToken,
      configuredSources.length,
      gazetteTypeFilter,
      searchQuery,
      selectedSourceId,
      yearFilter,
    ]
  );

  useEffect(() => {
    setPage(1);
  }, [selectedSourceId, searchQuery, gazetteTypeFilter, yearFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch(page);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [page, runSearch]);

  return (
    <div className="space-y-6">
      {/* Header & Source Summary Cards */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Bases de Datos Externas · Consulta de Solo Lectura
            </p>
            <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]">
              Gacetas Oficiales y Bases de Google Sheets Conectadas
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#4A5568] leading-relaxed">
              Consulte los registros de Decretos Nacionales, Nacionalizaciones y cualquier otra hoja externa conectada en tiempo real. Las búsquedas se ejecutan en el servidor para manejar decenas de miles de filas sin sobrecargar el navegador.
            </p>
          </div>

          {canOpenConfig && onOpenSheetsConfig && (
            <button
              type="button"
              onClick={onOpenSheetsConfig}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>Configurar enlaces de Google Sheets</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sources.map((src) => {
            const isConnected = Boolean(src.sourceUrl?.trim());
            const stat = result?.sourceStats.find((s) => s.sourceId === src.id);
            return (
              <div
                key={src.id}
                className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F2C59]">{src.name}</p>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        isConnected ? 'text-[#166534]' : 'text-[#92400E]'
                      }`}
                    >
                      {isConnected ? 'Conectada' : 'Sin enlace'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#4A5568]">
                    Esquema:{' '}
                    <span className="font-medium text-[#1A1A1A]">
                      {src.schemaType === 'decrees'
                        ? 'Decretos (10 col.)'
                        : src.schemaType === 'naturalizations'
                          ? 'Nacionalización (13 col.)'
                          : 'Tabla Genérica'}
                    </span>
                    {src.sheetName ? (
                      <>
                        {' · '}Pestaña: <span className="font-mono">{src.sheetName}</span>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#4A5568]">
                  <span>
                    {stat?.totalSourceRows !== undefined ? (
                      <>
                        Filas:{' '}
                        <strong className="font-mono tabular-nums text-[#1A1A1A]">
                          {stat.totalSourceRows.toLocaleString('es-VE')}
                        </strong>
                      </>
                    ) : src.lastRowCount !== undefined ? (
                      <>
                        Filas probadas:{' '}
                        <strong className="font-mono tabular-nums text-[#1A1A1A]">
                          {src.lastRowCount.toLocaleString('es-VE')}
                        </strong>
                      </>
                    ) : (
                      'Esperando conexión'
                    )}
                  </span>
                  <span>
                    {src.enabledInPublicCatalog ? 'Visible en Catálogo' : 'Solo uso interno'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Empty State when no source URLs are configured yet */}
      {configuredSources.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center space-y-3">
          <Database className="w-8 h-8 text-[#B48A3E] mx-auto" aria-hidden="true" />
          <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
            Ningún Google Sheet externo conectado todavía
          </h3>
          <p className="text-xs sm:text-sm text-[#4A5568] max-w-xl mx-auto leading-relaxed">
            Pegue los enlaces de las hojas de cálculo <strong>Gacetas Oficiales - Decretos</strong> y{' '}
            <strong>Gacetas Oficiales - Nacionalización</strong> en{' '}
            <em>Configuración General → Google Sheets</em> para habilitar la búsqueda directa desde aquí y desde el Catálogo Público.
          </p>
          {canOpenConfig && onOpenSheetsConfig && (
            <button
              type="button"
              onClick={onOpenSheetsConfig}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
              <span>Ir a Google Sheets</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          {/* Search & Filters */}
          <div className="p-5 border-b border-[#E2E8F0] space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedSourceId('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSourceId === 'all'
                    ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                    : 'bg-[#F9F9F7] text-[#4A5568] border-[#E2E8F0] hover:border-[#0F2C59]/50'
                }`}
              >
                Todas las bases ({configuredSources.length})
              </button>
              {configuredSources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSelectedSourceId(src.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSourceId === src.id
                      ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                      : 'bg-[#F9F9F7] text-[#4A5568] border-[#E2E8F0] hover:border-[#0F2C59]/50'
                  }`}
                >
                  {src.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative flex items-center">
                <Search
                  className="w-4 h-4 text-[#4A5568] absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    configuredSources.find((s) => s.id === selectedSourceId)?.schemaType ===
                    'naturalizations'
                      ? 'Buscar en el campo Nombre de la Persona...'
                      : configuredSources.find((s) => s.id === selectedSourceId)?.schemaType ===
                          'decrees'
                        ? 'Buscar en el campo Sumario del decreto...'
                        : 'Buscar en Nombre de la Persona (Nacionalización) o Sumario (Decretos)...'
                  }
                  className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 p-1 text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3">
                <select
                  value={gazetteTypeFilter}
                  onChange={(e) => setGazetteTypeFilter(e.target.value)}
                  aria-label="Tipo de Gaceta Oficial"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  <option value="">Ordinaria y Extraordinaria</option>
                  <option value="Ordinaria">Solo Ordinaria</option>
                  <option value="Extraordinaria">Solo Extraordinaria</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <input
                  type="text"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  placeholder="Filtrar por año (ej. 1958, 1977)"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="px-5 py-3 bg-[#FEF2F2] border-b border-[#FECACA] text-xs text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          {result?.sourceStats.some((s) => s.error) && (
            <div className="px-5 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-xs text-[#92400E] space-y-1">
              {result.sourceStats
                .filter((s) => s.error)
                .map((s) => (
                  <p key={s.sourceId}>
                    <strong>{s.sourceName}:</strong> {s.error}
                  </p>
                ))}
            </div>
          )}

          {/* Status Bar */}
          <div className="px-5 py-3 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4A5568]">
            <span>
              {loading ? (
                'Consultando Google Sheets...'
              ) : result ? (
                <>
                  Mostrando{' '}
                  <strong className="font-mono tabular-nums text-[#0F2C59]">
                    {result.records.length}
                  </strong>{' '}
                  de{' '}
                  <strong className="font-mono tabular-nums text-[#0F2C59]">
                    {result.totalMatched.toLocaleString('es-VE')}
                  </strong>{' '}
                  coincidencias (página <span className="font-mono">{result.page}</span>)
                </>
              ) : (
                'Listo para buscar.'
              )}
            </span>

            {result && result.totalMatched > result.pageSize && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E2E8F0] rounded hover:border-[#0F2C59] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={!result.hasMore || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#E2E8F0] rounded hover:border-[#0F2C59] disabled:opacity-40 cursor-pointer"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Results List */}
          {!loading && result && result.records.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs sm:text-sm text-[#4A5568]">
              No se encontraron registros que coincidan con los criterios aplicados.
            </div>
          ) : (
            <ul className="divide-y divide-[#E2E8F0]">
              {(result?.records ?? []).map((rec) => (
                <li
                  key={rec.id}
                  className="px-5 py-4 hover:bg-[#F9F9F7] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  {rec.schemaType === 'decrees' && (
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                        <span className="font-semibold text-[#0F2C59]">{rec.sourceName}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                          Gaceta N° {rec.gazetteNumber || 'S/N'}
                        </span>
                        <span>·</span>
                        <span>{rec.gazetteType || 'Gaceta'}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {[rec.dia, rec.mes, rec.fechaYear].filter(Boolean).join(' ')}
                        </span>
                        {rec.gazetteRomanYear && (
                          <>
                            <span>·</span>
                            <span className="font-mono">Año {rec.gazetteRomanYear}</span>
                          </>
                        )}
                      </div>
                      <p className="font-serif text-base font-medium text-[#1A1A1A]">
                        Decreto N°{' '}
                        <span className="font-mono tabular-nums">
                          {rec.decreeNumber || 'S/N'}
                        </span>
                        {rec.ente ? ` — ${rec.ente}` : ''}
                      </p>
                      {rec.sumario && (
                        <p className="text-xs sm:text-sm text-[#4A5568] line-clamp-2 max-w-4xl">
                          {rec.sumario}
                        </p>
                      )}
                    </div>
                  )}

                  {rec.schemaType === 'naturalizations' && (
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                        <span className="font-semibold text-[#0F2C59]">{rec.sourceName}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums text-[#1A1A1A]">
                          Gaceta N° {rec.gazetteNumber || 'S/N'}
                        </span>
                        <span>·</span>
                        <span>{rec.gazetteType || 'Gaceta'}</span>
                        {rec.gazetteDate && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{rec.gazetteDate}</span>
                          </>
                        )}
                      </div>
                      <p className="font-serif text-base font-medium text-[#1A1A1A]">
                        {rec.personName || 'Nombre no especificado'}
                        {rec.cedula && (
                          <span className="ml-2 text-xs font-mono tabular-nums text-[#0F2C59]">
                            · C.I. {rec.cedula}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#4A5568] font-mono tabular-nums">
                        {[
                          rec.page ? `Pág. ${rec.page}` : '',
                          rec.column ? `Col. ${rec.column}` : '',
                          rec.line ? `Lín. ${rec.line}` : '',
                          rec.expediente ? `Exp. ${rec.expediente}` : '',
                          rec.transcriptor ? `Transcriptor: ${rec.transcriptor}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  {rec.schemaType === 'generic' && (
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                        <span className="font-semibold text-[#0F2C59]">{rec.sourceName}</span>
                        {rec.date && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{rec.date}</span>
                          </>
                        )}
                        {rec.referenceCode && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">{rec.referenceCode}</span>
                          </>
                        )}
                      </div>
                      <p className="font-serif text-base font-medium text-[#1A1A1A]">
                        {rec.title}
                      </p>
                      {rec.subtitle && (
                        <p className="text-xs text-[#4A5568] line-clamp-2">{rec.subtitle}</p>
                      )}
                    </div>
                  )}

                  <div className="shrink-0 flex flex-wrap items-center gap-2">
                    {rec.imageUrl && /^https?:\/\//i.test(rec.imageUrl) && (
                      <a
                        href={rec.imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Imagen</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedRecord(rec)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Ver ficha</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <GazetteRecordModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />
    </div>
  );
}
