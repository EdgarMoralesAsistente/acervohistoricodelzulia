import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type {
  InventoryAccessibilityOption,
  InventoryRecord,
} from '../../types/archive';
import {
  downloadGoogleSheetsTemplateXlsx,
  parseGoogleSheetsImportText,
  parseInventoryImportFile,
  type InventoryImportRowPayload,
  type ParsedInventorySheetResult,
} from '../../utils/inventorySheetCsv';

export interface BulkImportSummary {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: string[];
}

interface AdminInventoryBulkModalProps {
  isOpen: boolean;
  existingInventory: InventoryRecord[];
  analystName: string;
  defaultInstitution?: string;
  isInstitutionLocked?: boolean;
  configuredInstitutions?: string[];
  institutionSiglas?: Record<string, string>;
  configuredClasses?: string[];
  configuredCollections?: string[];
  configuredConservationStates?: string[];
  configuredAccessibilityOptions?: InventoryAccessibilityOption[];
  onClose: () => void;
  onBulkImport: (
    items: InventoryImportRowPayload[],
    duplicateMode: 'skip' | 'update'
  ) => Promise<BulkImportSummary | null>;
}

export function AdminInventoryBulkModal({
  isOpen,
  existingInventory,
  analystName,
  defaultInstitution = 'Acervo Histórico',
  isInstitutionLocked = false,
  configuredInstitutions = [],
  institutionSiglas,
  configuredClasses = [],
  configuredCollections = [],
  configuredConservationStates = [],
  configuredAccessibilityOptions = [],
  onClose,
  onBulkImport,
}: AdminInventoryBulkModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawText, setRawText] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileParsed, setFileParsed] = useState<ParsedInventorySheetResult | null>(null);
  const [fallbackInstitution, setFallbackInstitution] = useState<string>(defaultInstitution);
  const [readingFile, setReadingFile] = useState<boolean>(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState<boolean>(false);
  const [skipSampleRows, setSkipSampleRows] = useState<boolean>(true);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [importing, setImporting] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<BulkImportSummary | null>(null);

  useEffect(() => {
    setFallbackInstitution(defaultInstitution);
  }, [defaultInstitution, isOpen]);

  const activeDefaultInstitution = isInstitutionLocked
    ? defaultInstitution
    : fallbackInstitution || defaultInstitution;

  const parseOptions = useMemo(
    () => ({
      configuredInstitutions,
      configuredClasses,
      configuredCollections,
      configuredConservationStates,
      configuredAccessibilityNames: configuredAccessibilityOptions.map(
        (opt) => opt.name
      ),
      lockToDefaultInstitution: isInstitutionLocked,
    }),
    [
      configuredInstitutions,
      configuredClasses,
      configuredCollections,
      configuredConservationStates,
      configuredAccessibilityOptions,
      isInstitutionLocked,
    ]
  );

  useEffect(() => {
    if (!selectedFile) return;
    let cancelled = false;
    setReadingFile(true);
    void parseInventoryImportFile(
      selectedFile,
      analystName,
      activeDefaultInstitution,
      parseOptions
    ).then((result) => {
      if (!cancelled) {
        setFileParsed(result);
        setReadingFile(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedFile, analystName, activeDefaultInstitution, parseOptions]);

  const parsed = useMemo<ParsedInventorySheetResult>(() => {
    if (fileParsed) return fileParsed;
    if (!rawText.trim()) return { rows: [] };
    return parseGoogleSheetsImportText(
      rawText,
      analystName,
      activeDefaultInstitution,
      parseOptions
    );
  }, [fileParsed, rawText, analystName, activeDefaultInstitution, parseOptions]);

  const existingRegistroSet = useMemo(
    () => new Set(existingInventory.map((item) => item.registroId.toLowerCase())),
    [existingInventory]
  );

  const preparedRows = useMemo(() => {
    return parsed.rows.filter((r) => !(skipSampleRows && r.isSampleRow));
  }, [parsed.rows, skipSampleRows]);

  const validRows = useMemo(
    () => preparedRows.filter((r) => r.isValid),
    [preparedRows]
  );

  const duplicateCount = useMemo(
    () =>
      validRows.filter(
        (r) =>
          r.payload.registroId &&
          existingRegistroSet.has(r.payload.registroId.toLowerCase())
      ).length,
    [validRows, existingRegistroSet]
  );

  if (!isOpen) return null;

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      await downloadGoogleSheetsTemplateXlsx(analystName, {
        defaultInstitution: activeDefaultInstitution,
        institutions: isInstitutionLocked
          ? [defaultInstitution]
          : configuredInstitutions,
        institutionSiglas,
        classes: configuredClasses,
        collections: configuredCollections,
        conservationStates: configuredConservationStates,
        accessibilityOptions: configuredAccessibilityOptions,
        hasGlobalInstitutionAccess: !isInstitutionLocked,
      });
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportResult(null);
    setSelectedFile(file);
    setFileName(file.name);
    setRawText('');
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setFileName('');
    setFileParsed(null);
    setImportResult(null);
  };

  const handleExecuteImport = async () => {
    if (validRows.length === 0) return;
    setImporting(true);
    setImportResult(null);
    try {
      const result = await onBulkImport(
        validRows.map((r) => r.payload),
        duplicateMode
      );
      if (result) {
        setImportResult(result);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      className="fixed inset-0 z-50 bg-[#0F2C59]/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Migración de Datos · Formato Excel (.XLSX) / Google Sheets
            </p>
            <h2
              id="bulk-import-title"
              className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]"
            >
              Carga Masiva de Libros y Documentos al Inventario
            </h2>
            <p className="mt-1 text-xs text-[#4A5568]">
              Descargue la plantilla en formato <strong>.xlsx</strong>, complétela en Excel o Google Sheets y vuelva a subir el archivo <strong>.xlsx</strong> (o pegue las celdas directamente). Cada registro importado generará automáticamente su código QR.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de carga masiva"
            className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step 1: Download Template & Upload File */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#0F2C59]">
              Paso 1 · Plantilla multi-institución (.XLSX)
            </p>
            <p className="text-xs text-[#4A5568] leading-relaxed">
              Descargue el libro <strong>.xlsx</strong> con las 27 columnas del inventario (incluyendo <strong>Institución</strong>, <strong>Tipo de Registro</strong>, <strong>Sub-Fondo</strong>, <strong>Colección de Libros</strong>, <strong>Estado de conservación</strong> y <strong>Accesibilidad y Consulta</strong>), la guía de llenado y la hoja <strong>Catalogo_Configuracion</strong>.
            </p>
            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={() => void handleDownloadTemplate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-60 rounded-md cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <span>
                {downloadingTemplate
                  ? 'Generando plantilla .xlsx...'
                  : 'Descargar plantilla (.xlsx)'}
              </span>
            </button>
          </div>

          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#0F2C59]">
              Paso 2 · Subir archivo .XLSX (o CSV/TSV)
            </p>
            <p className="text-xs text-[#4A5568] leading-relaxed">
              Seleccione el archivo <strong>.xlsx</strong> con sus registros cargados para previsualizarlos antes de guardar. Máximo 500 filas por lote.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={readingFile}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-60 rounded-md cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>
                  {readingFile ? 'Leyendo archivo...' : 'Seleccionar archivo .XLSX'}
                </span>
              </button>
              {fileName && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#E2E8F0] rounded text-[11px] font-mono text-[#0F2C59]">
                  <span className="truncate max-w-[180px]">{fileName}</span>
                  <button
                    type="button"
                    onClick={handleClearFile}
                    aria-label="Quitar archivo seleccionado"
                    className="text-[#4A5568] hover:text-[#991B1B] cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Paste directly from Google Sheets / Excel */}
        <div className="space-y-1.5">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A1A1A]">
            <ClipboardPaste className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
            <span>O pegue aquí directamente las celdas copiadas desde Excel / Google Sheets (incluyendo encabezados):</span>
          </label>
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setSelectedFile(null);
              setFileParsed(null);
              setFileName('');
              setImportResult(null);
            }}
            placeholder="ID o Registro	Fecha de registro	Analista	Tipo de Registro	Institución	Sub-Fondo	Título ..."
            className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
          />
          {isInstitutionLocked ? (
            <p className="text-[11px] text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] rounded px-3 py-1.5">
              Los registros cargados bajo su perfil institucional quedarán asignados exclusivamente a{' '}
              <strong>{defaultInstitution}</strong>.
            </p>
          ) : configuredInstitutions.length > 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded px-3 py-2">
              <label
                htmlFor="bulk-fallback-institution"
                className="text-[11px] text-[#4A5568]"
              >
                Institución por defecto si la columna <strong className="text-[#1A1A1A]">Institución</strong> viene vacía en el archivo:
              </label>
              <select
                id="bulk-fallback-institution"
                value={activeDefaultInstitution}
                onChange={(e) => setFallbackInstitution(e.target.value)}
                className="px-2.5 py-1 text-xs bg-white border border-[#E2E8F0] rounded text-[#0F2C59] font-medium"
              >
                {configuredInstitutions.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {/* Options */}
        {parsed.rows.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs">
            <label className="inline-flex items-center gap-2 text-[#1A1A1A] cursor-pointer">
              <input
                type="checkbox"
                checked={skipSampleRows}
                onChange={(e) => setSkipSampleRows(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
              />
              <span>Omitir filas de ejemplo de la plantilla (EJEMPLO-*)</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-[#4A5568]">Si el ID o Registro ya existe:</span>
              <select
                value={duplicateMode}
                onChange={(e) =>
                  setDuplicateMode(e.target.value === 'update' ? 'update' : 'skip')
                }
                className="px-2.5 py-1 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
              >
                <option value="skip">Omitir duplicados ({duplicateCount})</option>
                <option value="update">Actualizar existentes ({duplicateCount})</option>
              </select>
            </div>
          </div>
        )}

        {/* Parse Error */}
        {parsed.error && (
          <div className="flex items-start gap-2 px-3.5 py-2.5 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{parsed.error}</span>
          </div>
        )}

        {/* Preview Table */}
        {preparedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#1A1A1A]">
                Vista previa de migración ({preparedRows.length} filas)
              </span>
              <span className="font-mono text-[#0F2C59]">
                {validRows.length} válidas ·{' '}
                {preparedRows.length - validRows.length} con observaciones
              </span>
            </div>

            <div className="max-h-56 overflow-auto border border-[#E2E8F0] rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-2 px-3">Fila</th>
                    <th className="py-2 px-3">ID / Signatura</th>
                    <th className="py-2 px-3">Título</th>
                    <th className="py-2 px-3">Institución / Tipo / Sub-Fondo</th>
                    <th className="py-2 px-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {preparedRows.slice(0, 50).map((row) => {
                    const isExisting =
                      row.payload.registroId &&
                      existingRegistroSet.has(row.payload.registroId.toLowerCase());
                    return (
                      <tr key={row.rowNumber} className="hover:bg-[#F9F9F7]">
                        <td className="py-2 px-3 font-mono text-[#4A5568]">
                          {row.rowNumber}
                        </td>
                        <td className="py-2 px-3 font-mono whitespace-nowrap">
                          <span className="text-[#0F2C59] font-medium block">
                            {row.payload.registroId || 'Auto-generar'}
                          </span>
                          <span className="text-[11px] text-[#4A5568]">
                            {row.payload.topographicSignature || 'Sin signatura'}
                          </span>
                        </td>
                        <td className="py-2 px-3 max-w-[240px] truncate">
                          {row.payload.title || '—'}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-[#4A5568]">
                          <span className="block font-medium text-[#0F2C59]">
                            {row.payload.institution || activeDefaultInstitution}
                          </span>
                          <span>
                            {row.payload.recordClass}
                            {row.payload.subFondo ? ` · ${row.payload.subFondo}` : ''}
                            {row.payload.collection ? ` · ${row.payload.collection}` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {!row.isValid ? (
                            <span className="text-[#991B1B] font-medium">
                              {row.validationError}
                            </span>
                          ) : isExisting ? (
                            <span className="text-[#92400E] font-medium">
                              {duplicateMode === 'update'
                                ? 'Se actualizará'
                                : 'Duplicado (se omitirá)'}
                            </span>
                          ) : (
                            <span className="text-[#166534] font-medium">
                              Listo + QR
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {preparedRows.length > 50 && (
              <p className="text-[11px] text-[#4A5568]">
                Mostrando las primeras 50 filas de {preparedRows.length} detectadas.
              </p>
            )}
          </div>
        )}

        {/* Result Banner */}
        {importResult && (
          <div className="p-4 bg-[#F0FDF4] border border-[#BBF7D0] rounded-md text-xs text-[#166534] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Carga masiva completada: {importResult.createdCount} creados,{' '}
                {importResult.updatedCount} actualizados y {importResult.skippedCount} omitidos.
              </span>
            </div>
            {importResult.errors.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-[#92400E]">
                {importResult.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={importing || readingFile || validRows.length === 0}
            onClick={() => void handleExecuteImport()}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
            <span>
              {importing
                ? 'Importando lote...'
                : `Importar ${validRows.length} registros al inventario`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
