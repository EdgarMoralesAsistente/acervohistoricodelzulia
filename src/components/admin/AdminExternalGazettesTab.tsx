import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FilePlus2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Settings,
  Trash2,
} from 'lucide-react';
import type {
  ExternalGazettesAnalyticsResponse,
  ExternalSheetSourceConfig,
  SystemGeneralConfig,
} from '../../types/archive';

interface AdminExternalGazettesTabProps {
  authToken: string;
  systemConfig: SystemGeneralConfig;
  currentStaffName?: string;
  canCreateEdit?: boolean;
  canOpenConfig?: boolean;
  onOpenSheetsConfig?: () => void;
  onExternalSourcesUpdated?: (sources: ExternalSheetSourceConfig[]) => void;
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

const MONTHS_UPPER = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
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

function getTodayTranscriptionDate(): string {
  const now = new Date();
  const day = now.getDate();
  const mon = MONTHS_SHORT_ES[now.getMonth()] || 'ene';
  const year = now.getFullYear();
  return `${day}-${mon}-${year}`;
}

interface DecreeCommonState {
  gazetteNumber: string;
  gazetteType: 'Ordinaria' | 'Extraordinaria';
  dia: string;
  mes: string;
  fechaYear: string;
  gazetteRomanYear: string;
  imageUrl: string;
  transcriptor: string;
  transcriptionDate: string;
}

interface DecreeItemDraft {
  localId: string;
  decreeNumber: string;
  ente: string;
  sumario: string;
}

interface NaturalizationCommonState {
  gazetteNumber: string;
  gazetteType: 'Ordinaria' | 'Extraordinaria';
  gazetteYear: string;
  gazetteDate: string;
  imageUrl: string;
  transcriptor: string;
  transcriptionDate: string;
}

interface NaturalizationPersonDraft {
  localId: string;
  personName: string;
  cedula: string;
  page: string;
  column: string;
  line: string;
  expediente: string;
}

function createEmptyDecreeCommon(staffName = ''): DecreeCommonState {
  return {
    gazetteNumber: '',
    gazetteType: 'Ordinaria',
    dia: '',
    mes: 'ENERO',
    fechaYear: '',
    gazetteRomanYear: '',
    imageUrl: '',
    transcriptor: staffName.trim(),
    transcriptionDate: getTodayTranscriptionDate(),
  };
}

function createEmptyDecreeItem(defaultEnte = ''): DecreeItemDraft {
  return {
    localId: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    decreeNumber: '',
    ente: defaultEnte,
    sumario: '',
  };
}

function createEmptyNaturalizationCommon(staffName = ''): NaturalizationCommonState {
  return {
    gazetteNumber: '',
    gazetteType: 'Extraordinaria',
    gazetteYear: '',
    gazetteDate: '',
    imageUrl: '',
    transcriptor: staffName.trim(),
    transcriptionDate: getTodayTranscriptionDate(),
  };
}

function createEmptyNaturalizationPerson(
  prev?: NaturalizationPersonDraft
): NaturalizationPersonDraft {
  let nextLine = '';
  if (prev?.line && /^\d+$/.test(prev.line.trim())) {
    nextLine = String(Number(prev.line.trim()) + 1);
  }
  return {
    localId: `per-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    personName: '',
    cedula: '',
    page: prev?.page || '',
    column: prev?.column || '',
    line: nextLine,
    expediente: '',
  };
}

export function AdminExternalGazettesTab({
  authToken,
  systemConfig,
  currentStaffName = '',
  canCreateEdit = true,
  canOpenConfig = false,
  onOpenSheetsConfig,
  onExternalSourcesUpdated,
}: AdminExternalGazettesTabProps) {
  const rawSources =
    Array.isArray(systemConfig.externalGazetteSources) &&
    systemConfig.externalGazetteSources.length > 0
      ? systemConfig.externalGazetteSources
      : DEFAULT_SOURCES_FALLBACK;
  const filteredGazettes = rawSources.filter(
    (s) => s.schemaType !== 'scientific_articles'
  );
  const sources =
    filteredGazettes.length > 0 ? filteredGazettes : DEFAULT_SOURCES_FALLBACK;

  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    () =>
      sources.find((s) => Boolean(s.sourceUrl?.trim()))?.id ||
      sources[0]?.id ||
      'ext-gacetas-decretos'
  );

  useEffect(() => {
    if (!sources.some((s) => s.id === selectedSourceId)) {
      setSelectedSourceId(sources[0]?.id || '');
    }
  }, [selectedSourceId, sources]);

  const selectedSource =
    sources.find((s) => s.id === selectedSourceId) ?? sources[0] ?? null;

  // Decrees form state
  const [decreeCommon, setDecreeCommon] = useState<DecreeCommonState>(() =>
    createEmptyDecreeCommon(currentStaffName)
  );
  const [decreeItems, setDecreeItems] = useState<DecreeItemDraft[]>(() => [
    createEmptyDecreeItem(),
  ]);
  const [keepDecreeGazetteOnSave, setKeepDecreeGazetteOnSave] =
    useState<boolean>(false);

  // Naturalizations form state
  const [natCommon, setNatCommon] = useState<NaturalizationCommonState>(() =>
    createEmptyNaturalizationCommon(currentStaffName)
  );
  const [natPersons, setNatPersons] = useState<NaturalizationPersonDraft[]>(() => [
    createEmptyNaturalizationPerson(),
  ]);
  const [keepNatGazetteOnSave, setKeepNatGazetteOnSave] =
    useState<boolean>(true);

  useEffect(() => {
    if (currentStaffName && !decreeCommon.transcriptor.trim()) {
      setDecreeCommon((prev) => ({
        ...prev,
        transcriptor: currentStaffName.trim(),
      }));
    }
  }, [currentStaffName, decreeCommon.transcriptor]);

  useEffect(() => {
    if (currentStaffName && !natCommon.transcriptor.trim()) {
      setNatCommon((prev) => ({ ...prev, transcriptor: currentStaffName.trim() }));
    }
  }, [currentStaffName, natCommon.transcriptor]);

  // Generic future sheet state
  const [genericHeaders, setGenericHeaders] = useState<string[]>([]);
  const [loadingGenericHeaders, setLoadingGenericHeaders] = useState<boolean>(false);
  const [genericRows, setGenericRows] = useState<Array<Record<string, string>>>([{}]);

  // Submission feedback
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [liveCountsBySourceId, setLiveCountsBySourceId] = useState<Record<string, number>>({});
  const [syncingCounts, setSyncingCounts] = useState<boolean>(false);
  const onExternalSourcesUpdatedRef = useRef(onExternalSourcesUpdated);
  onExternalSourcesUpdatedRef.current = onExternalSourcesUpdated;
  const rawSourcesRef = useRef(rawSources);
  rawSourcesRef.current = rawSources;

  const connectedSourcesKey = useMemo(
    () =>
      sources
        .filter((s) => Boolean(s.sourceUrl?.trim()))
        .map((s) => `${s.id}|${s.sourceUrl.trim()}|${s.sheetName.trim()}`)
        .join(';;'),
    [sources]
  );

  const refreshLiveRowCounts = useCallback(
    async (forceRefresh = true) => {
      if (!authToken || !connectedSourcesKey) return;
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
            rawSourcesRef.current.map((s) => [s.id, s.lastRowCount])
          );
          const changed = data.externalGazetteSources.some(
            (s) => currentMap.get(s.id) !== s.lastRowCount
          );
          if (changed) {
            onExternalSourcesUpdatedRef.current(data.externalGazetteSources);
          }
        }
      } catch {
        // Non-blocking live count check
      } finally {
        setSyncingCounts(false);
      }
    },
    [authToken, connectedSourcesKey]
  );

  useEffect(() => {
    void refreshLiveRowCounts(true);
  }, [refreshLiveRowCounts]);

  useEffect(() => {
    setSubmitFeedback(null);
  }, [selectedSourceId]);

  useEffect(() => {
    if (
      !selectedSource ||
      selectedSource.schemaType !== 'generic' ||
      !selectedSource.sourceUrl?.trim()
    ) {
      setGenericHeaders([]);
      return;
    }

    let cancelled = false;
    setLoadingGenericHeaders(true);
    void (async () => {
      try {
        const res = await fetch(
          `/api/admin/external-sheets/headers?sourceId=${encodeURIComponent(
            selectedSource.id
          )}`,
          {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store',
          }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          headers?: string[];
        };
        if (!cancelled && data.ok && Array.isArray(data.headers)) {
          setGenericHeaders(data.headers);
        }
      } catch {
        if (!cancelled) setGenericHeaders([]);
      } finally {
        if (!cancelled) setLoadingGenericHeaders(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authToken, selectedSource]);

  const handleResetCurrentForm = () => {
    setSubmitFeedback(null);
    if (!selectedSource) return;
    if (selectedSource.schemaType === 'decrees') {
      setDecreeCommon(createEmptyDecreeCommon(currentStaffName));
      setDecreeItems([createEmptyDecreeItem()]);
      return;
    }
    if (selectedSource.schemaType === 'naturalizations') {
      setNatCommon(createEmptyNaturalizationCommon(currentStaffName));
      setNatPersons([createEmptyNaturalizationPerson()]);
      return;
    }
    setGenericRows([{}]);
  };

  const handleSubmitBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedSource || !canCreateEdit || submitting) return;
    setSubmitFeedback(null);

    let payloadRows: Array<Record<string, unknown>> = [];

    if (selectedSource.schemaType === 'decrees') {
      if (!decreeCommon.gazetteNumber.trim()) {
        setSubmitFeedback({
          type: 'error',
          message: 'Indique el N° de Gaceta Oficial antes de guardar.',
        });
        return;
      }
      for (let i = 0; i < decreeItems.length; i += 1) {
        const item = decreeItems[i];
        if (!item.decreeNumber.trim() && !item.sumario.trim()) {
          setSubmitFeedback({
            type: 'error',
            message: `Complete al menos el N° de Decreto o el Sumario en el Decreto #${i + 1}.`,
          });
          return;
        }
      }

      payloadRows = decreeItems.map((item) => ({
        fechaYear: decreeCommon.fechaYear.trim(),
        dia: decreeCommon.dia.trim(),
        mes: decreeCommon.mes.trim(),
        gazetteRomanYear: decreeCommon.gazetteRomanYear.trim(),
        gazetteNumber: decreeCommon.gazetteNumber.trim(),
        gazetteType: decreeCommon.gazetteType,
        decreeNumber: item.decreeNumber.trim(),
        ente: item.ente.trim(),
        sumario: item.sumario.trim(),
        transcriptionDate: decreeCommon.transcriptionDate.trim(),
        transcriptor: decreeCommon.transcriptor.trim(),
        imageUrl: decreeCommon.imageUrl.trim(),
      }));
    } else if (selectedSource.schemaType === 'naturalizations') {
      if (!natCommon.gazetteNumber.trim()) {
        setSubmitFeedback({
          type: 'error',
          message: 'Indique el N° de Gaceta Oficial antes de guardar.',
        });
        return;
      }
      for (let i = 0; i < natPersons.length; i += 1) {
        if (!natPersons[i].personName.trim()) {
          setSubmitFeedback({
            type: 'error',
            message: `Indique el «Nombre de la Persona» en la fila #${i + 1}.`,
          });
          return;
        }
      }

      payloadRows = natPersons.map((p) => ({
        gazetteNumber: natCommon.gazetteNumber.trim(),
        gazetteType: natCommon.gazetteType,
        gazetteYear: natCommon.gazetteYear.trim(),
        gazetteDate: natCommon.gazetteDate.trim(),
        page: p.page.trim(),
        column: p.column.trim(),
        line: p.line.trim(),
        expediente: p.expediente.trim(),
        personName: p.personName.trim(),
        cedula: p.cedula.trim(),
        transcriptionDate: natCommon.transcriptionDate.trim(),
        transcriptor: natCommon.transcriptor.trim(),
        imageUrl: natCommon.imageUrl.trim(),
      }));
    } else {
      const nonEmptyRows = genericRows.filter((row) =>
        Object.values(row).some((val) => String(val || '').trim() !== '')
      );
      if (nonEmptyRows.length === 0) {
        setSubmitFeedback({
          type: 'error',
          message: 'Complete al menos un registro antes de enviar.',
        });
        return;
      }
      payloadRows = nonEmptyRows;
    }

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
          rows: payloadRows,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        appendedCount?: number;
        totalRows?: number;
        message?: string;
        error?: string;
        externalGazetteSources?: ExternalSheetSourceConfig[];
      };

      if (!res.ok || !data.ok) {
        setSubmitFeedback({
          type: 'error',
          message:
            data.error ||
            data.message ||
            'No se pudieron guardar los registros en Google Sheets.',
        });
        return;
      }

      if (
        Array.isArray(data.externalGazetteSources) &&
        onExternalSourcesUpdated
      ) {
        onExternalSourcesUpdated(data.externalGazetteSources);
      }

      setSubmitFeedback({
        type: 'success',
        message:
          data.message ||
          `Se guardaron ${data.appendedCount || payloadRows.length} registro(s) en Google Sheets.`,
      });

      if (selectedSource.schemaType === 'decrees') {
        const lastEnte =
          decreeItems[decreeItems.length - 1]?.ente?.trim() || '';
        setDecreeItems([
          createEmptyDecreeItem(keepDecreeGazetteOnSave ? lastEnte : ''),
        ]);
        if (!keepDecreeGazetteOnSave) {
          setDecreeCommon(createEmptyDecreeCommon(currentStaffName));
        }
      } else if (selectedSource.schemaType === 'naturalizations') {
        const lastPerson = natPersons[natPersons.length - 1];
        setNatPersons([
          keepNatGazetteOnSave
            ? createEmptyNaturalizationPerson(lastPerson)
            : createEmptyNaturalizationPerson(),
        ]);
        if (!keepNatGazetteOnSave) {
          setNatCommon(createEmptyNaturalizationCommon(currentStaffName));
        }
      } else {
        setGenericRows([{}]);
      }
    } catch {
      setSubmitFeedback({
        type: 'error',
        message: 'Error de conexión al enviar los registros hacia Google Sheets.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Source Selector Cards */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Carga Directa a Google Sheets · Gacetas Oficiales
            </p>
            <h2 className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]">
              Registro de Gacetas Oficiales
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#4A5568] leading-relaxed">
              Seleccione el tipo de Gaceta Oficial que desea cargar. Primero ingrese los datos generales de la Gaceta (comunes a toda la edición) y luego agregue uno o varios decretos o personas pertenecientes a esa misma Gaceta para guardarlos directamente en su hoja de Google Sheets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {connectedSourcesKey && (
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
                <span>Configurar enlaces de Google Sheets</span>
              </button>
            )}
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Seleccionar archivo de Gacetas Oficiales para cargar registros"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {sources.map((src) => {
            const isConnected = Boolean(src.sourceUrl?.trim());
            const isSelected = selectedSource?.id === src.id;
            return (
              <button
                key={src.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelectedSourceId(src.id)}
                className={`text-left p-4 rounded-md border transition-colors flex flex-col justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                    : 'bg-[#F9F9F7] border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59]/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-sm font-semibold ${
                        isSelected ? 'text-white' : 'text-[#0F2C59]'
                      }`}
                    >
                      {src.name}
                    </p>
                    <span
                      className={`text-[11px] font-medium whitespace-nowrap ${
                        isSelected
                          ? 'text-[#E6C98F]'
                          : isConnected
                            ? 'text-[#166534]'
                            : 'text-[#92400E]'
                      }`}
                    >
                      {isConnected ? 'Conectada' : 'Sin enlace'}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-xs ${
                      isSelected ? 'text-[#E2E8F0]' : 'text-[#4A5568]'
                    }`}
                  >
                    Esquema:{' '}
                    <span className="font-medium">
                      {src.schemaType === 'decrees'
                        ? 'Decretos (12 col.)'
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

                <div
                  className={`pt-2 border-t flex items-center justify-between text-xs ${
                    isSelected
                      ? 'border-white/15 text-[#E2E8F0]'
                      : 'border-[#E2E8F0] text-[#4A5568]'
                  }`}
                >
                  <span>
                    {liveCountsBySourceId[src.id] !== undefined || src.lastRowCount !== undefined ? (
                      <>
                        Filas registradas:{' '}
                        <strong className="font-mono tabular-nums">
                          {(liveCountsBySourceId[src.id] ?? src.lastRowCount ?? 0).toLocaleString(
                            'es-VE'
                          )}
                        </strong>
                      </>
                    ) : (
                      'Listo para registrar'
                    )}
                  </span>
                  <span className="font-medium">
                    {isSelected ? 'Seleccionada' : 'Cargar aquí'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Missing URL State */}
      {selectedSource && !selectedSource.sourceUrl?.trim() ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center space-y-3">
          <Database className="w-8 h-8 text-[#B48A3E] mx-auto" aria-hidden="true" />
          <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
            {selectedSource.name} aún no tiene enlace configurado
          </h3>
          <p className="text-xs sm:text-sm text-[#4A5568] max-w-xl mx-auto leading-relaxed">
            Para guardar nuevos registros en esta hoja de cálculo, primero conecte su enlace de Google Apps Script o Google Sheets desde{' '}
            <em>Configuración General → Google Sheets</em>.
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
      ) : selectedSource ? (
        <form
          onSubmit={(e) => void handleSubmitBatch(e)}
          className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden"
        >
          {/* Form Header */}
          <div className="px-6 py-4 bg-[#F1F0EC]/70 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ScrollText className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Cargar en: {selectedSource.name}
                </h3>
                <p className="text-xs text-[#4A5568]">
                  Destino en Google Sheets · Pestaña:{' '}
                  <span className="font-mono font-medium text-[#0F2C59]">
                    {selectedSource.sheetName || 'Primera pestaña activa'}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetCurrentForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Limpiar formulario</span>
            </button>
          </div>

          <div className="p-6 space-y-8">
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

            {/* =================================================================== */}
            {/* FORMULARIO 1: GACETAS OFICIALES - DECRETOS                          */}
            {/* =================================================================== */}
            {selectedSource.schemaType === 'decrees' && (
              <>
                {/* Paso 1: Datos comunes de la Gaceta y Transcripción */}
                <fieldset className="space-y-4">
                  <div className="pb-2 border-b border-[#E2E8F0]">
                    <legend className="text-sm font-semibold text-[#0F2C59]">
                      1. Datos comunes de la Gaceta Oficial y Transcripción
                    </legend>
                    <p className="text-xs text-[#4A5568] mt-0.5">
                      Estos datos se aplicarán automáticamente a todos los decretos que agregue en esta misma Gaceta.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-4">
                      <label
                        htmlFor="dec-gaceta-num"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        N° GACETA <span className="text-[#991B1B]">*</span>
                      </label>
                      <input
                        id="dec-gaceta-num"
                        type="text"
                        required
                        value={decreeCommon.gazetteNumber}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            gazetteNumber: e.target.value,
                          }))
                        }
                        placeholder="Ej. 25.556"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-4">
                      <label
                        htmlFor="dec-tipo"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        ORDINARIA / EXTRAORDINARIA
                      </label>
                      <select
                        id="dec-tipo"
                        value={decreeCommon.gazetteType}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            gazetteType:
                              e.target.value === 'Extraordinaria'
                                ? 'Extraordinaria'
                                : 'Ordinaria',
                          }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      >
                        <option value="Ordinaria">Ordinaria</option>
                        <option value="Extraordinaria">Extraordinaria</option>
                      </select>
                    </div>

                    <div className="lg:col-span-4">
                      <label
                        htmlFor="dec-ano-romano"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        AÑO (N° romano de la Gaceta)
                      </label>
                      <input
                        id="dec-ano-romano"
                        type="text"
                        value={decreeCommon.gazetteRomanYear}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            gazetteRomanYear: e.target.value,
                          }))
                        }
                        placeholder="Ej. LXXXVI"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="dec-dia"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        DIA
                      </label>
                      <input
                        id="dec-dia"
                        type="text"
                        inputMode="numeric"
                        value={decreeCommon.dia}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({ ...prev, dia: e.target.value }))
                        }
                        placeholder="Ej. 10"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-5">
                      <label
                        htmlFor="dec-mes"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        MES
                      </label>
                      <select
                        id="dec-mes"
                        value={decreeCommon.mes}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({ ...prev, mes: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      >
                        {MONTHS_UPPER.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-4">
                      <label
                        htmlFor="dec-fecha-anio"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        FECHA (Año)
                      </label>
                      <input
                        id="dec-fecha-anio"
                        type="text"
                        inputMode="numeric"
                        value={decreeCommon.fechaYear}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            fechaYear: e.target.value,
                          }))
                        }
                        placeholder="Ej. 1958"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-6">
                      <label
                        htmlFor="dec-imagen"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Imagen de la Gaceta (URL Google Drive)
                      </label>
                      <input
                        id="dec-imagen"
                        type="url"
                        value={decreeCommon.imageUrl}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            imageUrl: e.target.value,
                          }))
                        }
                        placeholder="https://drive.google.com/file/d/..."
                        className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="dec-transcriptor"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Transcriptor
                      </label>
                      <input
                        id="dec-transcriptor"
                        type="text"
                        value={decreeCommon.transcriptor}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            transcriptor: e.target.value,
                          }))
                        }
                        placeholder="Ej. Edgar Morales"
                        className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="dec-fecha-trans"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Fecha de Transcripción
                      </label>
                      <input
                        id="dec-fecha-trans"
                        type="text"
                        value={decreeCommon.transcriptionDate}
                        onChange={(e) =>
                          setDecreeCommon((prev) => ({
                            ...prev,
                            transcriptionDate: e.target.value,
                          }))
                        }
                        placeholder="Ej. 15-dic-2026"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* Paso 2: Uno o varios decretos en esta Gaceta */}
                <fieldset className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#E2E8F0]">
                    <div>
                      <legend className="text-sm font-semibold text-[#0F2C59]">
                        2. Decretos incluidos en esta Gaceta ({decreeItems.length})
                      </legend>
                      <p className="text-xs text-[#4A5568] mt-0.5">
                        Si esta Gaceta contiene varios decretos, agréguelos aquí abajo uno tras otro antes de guardar.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const lastEnte =
                          decreeItems[decreeItems.length - 1]?.ente || '';
                        setDecreeItems((prev) => [
                          ...prev,
                          createEmptyDecreeItem(lastEnte),
                        ]);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                      <span>Agregar otro decreto a esta Gaceta</span>
                    </button>
                  </div>

                  <div className="space-y-4">
                    {decreeItems.map((item, idx) => (
                      <div
                        key={item.localId}
                        className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold font-mono tabular-nums text-[#0F2C59]">
                            Decreto #{idx + 1}
                          </span>
                          {decreeItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDecreeItems((prev) =>
                                  prev.filter((d) => d.localId !== item.localId)
                                )
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Quitar</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                          <div className="md:col-span-3">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              DECRETO N°
                            </label>
                            <input
                              type="text"
                              value={item.decreeNumber}
                              onChange={(e) =>
                                setDecreeItems((prev) =>
                                  prev.map((d) =>
                                    d.localId === item.localId
                                      ? { ...d, decreeNumber: e.target.value }
                                      : d
                                  )
                                )
                              }
                              placeholder="Ej. 646"
                              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="md:col-span-9">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              ENTE
                            </label>
                            <input
                              type="text"
                              value={item.ente}
                              onChange={(e) =>
                                setDecreeItems((prev) =>
                                  prev.map((d) =>
                                    d.localId === item.localId
                                      ? { ...d, ente: e.target.value }
                                      : d
                                  )
                                )
                              }
                              placeholder="Ej. Presidencia de la República"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="md:col-span-12">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              SUMARIO <span className="text-[#991B1B]">*</span>
                            </label>
                            <textarea
                              rows={2}
                              value={item.sumario}
                              onChange={(e) =>
                                setDecreeItems((prev) =>
                                  prev.map((d) =>
                                    d.localId === item.localId
                                      ? { ...d, sumario: e.target.value }
                                      : d
                                  )
                                )
                              }
                              placeholder="Ej. por el cual se nombra al ciudadano General Rafael Virgilio Vivas, Gobernador del Estado Zulia."
                              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {/* =================================================================== */}
            {/* FORMULARIO 2: GACETAS OFICIALES - NACIONALIZACIÓN                   */}
            {/* =================================================================== */}
            {selectedSource.schemaType === 'naturalizations' && (
              <>
                {/* Paso 1: Datos comunes de la Gaceta y Transcripción */}
                <fieldset className="space-y-4">
                  <div className="pb-2 border-b border-[#E2E8F0]">
                    <legend className="text-sm font-semibold text-[#0F2C59]">
                      1. Datos comunes de la Gaceta Oficial y Transcripción
                    </legend>
                    <p className="text-xs text-[#4A5568] mt-0.5">
                      Complete una sola vez los datos de esta Gaceta; se repetirán automáticamente en cada persona que agregue abajo.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-gaceta-num"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        N° de Gaceta Oficial <span className="text-[#991B1B]">*</span>
                      </label>
                      <input
                        id="nat-gaceta-num"
                        type="text"
                        required
                        value={natCommon.gazetteNumber}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            gazetteNumber: e.target.value,
                          }))
                        }
                        placeholder="Ej. 1943"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-tipo"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Tipo de Gaceta Oficial
                      </label>
                      <select
                        id="nat-tipo"
                        value={natCommon.gazetteType}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            gazetteType:
                              e.target.value === 'Ordinaria'
                                ? 'Ordinaria'
                                : 'Extraordinaria',
                          }))
                        }
                        className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      >
                        <option value="Extraordinaria">Extraordinaria</option>
                        <option value="Ordinaria">Ordinaria</option>
                      </select>
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-anio"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Año de la Gaceta Oficial
                      </label>
                      <input
                        id="nat-anio"
                        type="text"
                        inputMode="numeric"
                        value={natCommon.gazetteYear}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            gazetteYear: e.target.value,
                          }))
                        }
                        placeholder="Ej. 1977"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-fecha"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Fecha de la Gaceta Oficial
                      </label>
                      <input
                        id="nat-fecha"
                        type="text"
                        value={natCommon.gazetteDate}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            gazetteDate: e.target.value,
                          }))
                        }
                        placeholder="Ej. 1-feb-1977"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-6">
                      <label
                        htmlFor="nat-imagen"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Imagen de la Gaceta Oficial (URL Google Drive)
                      </label>
                      <input
                        id="nat-imagen"
                        type="url"
                        value={natCommon.imageUrl}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            imageUrl: e.target.value,
                          }))
                        }
                        placeholder="https://drive.google.com/file/d/..."
                        className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-transcriptor"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Transcriptor
                      </label>
                      <input
                        id="nat-transcriptor"
                        type="text"
                        value={natCommon.transcriptor}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            transcriptor: e.target.value,
                          }))
                        }
                        placeholder="Ej. Edgar Morales"
                        className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label
                        htmlFor="nat-fecha-trans"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1"
                      >
                        Fecha de Transcripción
                      </label>
                      <input
                        id="nat-fecha-trans"
                        type="text"
                        value={natCommon.transcriptionDate}
                        onChange={(e) =>
                          setNatCommon((prev) => ({
                            ...prev,
                            transcriptionDate: e.target.value,
                          }))
                        }
                        placeholder="Ej. 15-dic-2026"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                      />
                    </div>
                  </div>
                </fieldset>

                {/* Paso 2: Múltiples personas en la misma Gaceta */}
                <fieldset className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#E2E8F0]">
                    <div>
                      <legend className="text-sm font-semibold text-[#0F2C59]">
                        2. Personas publicadas en esta Gaceta ({natPersons.length})
                      </legend>
                      <p className="text-xs text-[#4A5568] mt-0.5">
                        Agregue tantas personas como aparezcan en esta Gaceta. Al sumar otra fila se mantiene la Página/Columna y avanza la Línea automáticamente.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNatPersons((prev) => [
                            ...prev,
                            createEmptyNaturalizationPerson(prev[prev.length - 1]),
                          ]);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>Agregar otra persona</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNatPersons((prev) => {
                            const next = [...prev];
                            for (let k = 0; k < 5; k += 1) {
                              next.push(
                                createEmptyNaturalizationPerson(next[next.length - 1])
                              );
                            }
                            return next;
                          });
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>+5 filas</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {natPersons.map((person, idx) => (
                      <div
                        key={person.localId}
                        className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold font-mono tabular-nums text-[#0F2C59]">
                            Persona #{idx + 1}
                          </span>
                          {natPersons.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setNatPersons((prev) =>
                                  prev.filter((p) => p.localId !== person.localId)
                                )
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Quitar</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                          <div className="lg:col-span-4">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Nombre de la Persona <span className="text-[#991B1B]">*</span>
                            </label>
                            <input
                              type="text"
                              value={person.personName}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, personName: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="Ej. Shimon Davara"
                              className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Cédula
                            </label>
                            <input
                              type="text"
                              value={person.cedula}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, cedula: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="Ej. E-006.129"
                              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Expediente
                            </label>
                            <input
                              type="text"
                              value={person.expediente}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, expediente: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="Opcional"
                              className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="lg:col-span-1">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Página
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={person.page}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, page: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="1"
                              className="w-full px-2.5 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="lg:col-span-1">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Columna
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={person.column}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, column: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="1"
                              className="w-full px-2.5 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                              Línea
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={person.line}
                              onChange={(e) =>
                                setNatPersons((prev) =>
                                  prev.map((p) =>
                                    p.localId === person.localId
                                      ? { ...p, line: e.target.value }
                                      : p
                                  )
                                )
                              }
                              placeholder="1"
                              className="w-full px-2.5 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {/* =================================================================== */}
            {/* FORMULARIO 3: FUTURAS TABLAS GENÉRICAS                              */}
            {/* =================================================================== */}
            {selectedSource.schemaType === 'generic' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#E2E8F0]">
                  <div>
                    <h4 className="text-sm font-semibold text-[#0F2C59]">
                      Columnas detectadas en «{selectedSource.name}»
                    </h4>
                    <p className="text-xs text-[#4A5568] mt-0.5">
                      Agregue uno o varios registros para guardarlos en esta hoja externa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGenericRows((prev) => [...prev, {}])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Agregar otra fila</span>
                  </button>
                </div>

                {loadingGenericHeaders ? (
                  <div className="py-8 text-center text-xs text-[#4A5568]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#0F2C59]" aria-hidden="true" />
                    Leyendo encabezados de la hoja...
                  </div>
                ) : genericHeaders.length === 0 ? (
                  <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3">
                    No se pudieron leer las columnas de esta hoja. Verifique la conexión en Configuración General → Google Sheets.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {genericRows.map((row, idx) => (
                      <div
                        key={`gen-row-${idx}`}
                        className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold font-mono text-[#0F2C59]">
                            Registro #{idx + 1}
                          </span>
                          {genericRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setGenericRows((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Quitar</span>
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {genericHeaders.map((header) => (
                            <div key={header}>
                              <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                                {header}
                              </label>
                              <input
                                type="text"
                                value={row[header] || ''}
                                onChange={(e) =>
                                  setGenericRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, [header]: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Form Footer / Submit Bar */}
          <div className="px-6 py-4 bg-[#F9F9F7] border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {selectedSource.schemaType === 'decrees' ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A5568] cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepDecreeGazetteOnSave}
                  onChange={(e) => setKeepDecreeGazetteOnSave(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <span>
                  Conservar los datos de la Gaceta tras guardar (para seguir cargando decretos de la misma Gaceta)
                </span>
              </label>
            ) : selectedSource.schemaType === 'naturalizations' ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#4A5568] cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepNatGazetteOnSave}
                  onChange={(e) => setKeepNatGazetteOnSave(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <span>
                  Conservar los datos de la Gaceta tras guardar (para seguir agregando más personas de la misma Gaceta)
                </span>
              </label>
            ) : (
              <span className="text-xs text-[#4A5568]">
                Se enviarán{' '}
                <strong className="font-mono tabular-nums text-[#0F2C59]">
                  {genericRows.length}
                </strong>{' '}
                registro(s) a Google Sheets.
              </span>
            )}

            <button
              type="submit"
              disabled={!canCreateEdit || submitting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Guardando en Google Sheets...</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                  <span>
                    {selectedSource.schemaType === 'decrees'
                      ? `Guardar ${decreeItems.length} decreto${
                          decreeItems.length === 1 ? '' : 's'
                        } en Google Sheets`
                      : selectedSource.schemaType === 'naturalizations'
                        ? `Guardar ${natPersons.length} persona${
                            natPersons.length === 1 ? '' : 's'
                          } en Google Sheets`
                        : 'Guardar registros en Google Sheets'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
