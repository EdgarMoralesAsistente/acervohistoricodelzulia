import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  MapPin,
  Printer,
  QrCode,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import type {
  InventoryClassType,
  InventoryRecord,
  SystemGeneralConfig,
} from '../../types/archive';
import {
  getCanonicalInventoryQrString,
  parseInventoryQrScan,
} from '../../utils/inventoryQr';
import {
  generateQrLabelsPdf,
  type QrLabelLayoutFormat,
  type QrLabelPrintEntry,
} from '../../utils/qrLabelsPdf';
import type { GeneratedReportPdf } from '../../utils/reportPdf';
import { InstitutionMultiSelect } from './InstitutionMultiSelect';
import { QrScannerBox } from './QrScannerBox';

interface AdminQrReportPanelProps {
  inventory: InventoryRecord[];
  systemConfig: SystemGeneralConfig;
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  canExportDelete?: boolean;
  onOpenPdfPreview: (pdf: GeneratedReportPdf, title: string) => void;
}

type QrSelectionMode = 'location' | 'single';

interface AuditScanLog {
  key: string;
  registroId: string;
  topographicSignature: string;
  title: string;
  actualLocation: string;
  status: 'Verificado' | 'Fuera de ubicación' | 'No encontrado';
  scannedAt: string;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(filename: string, content: string): void {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const UNASSIGNED_LOCATION_KEY = '__UNASSIGNED__';

export function AdminQrReportPanel({
  inventory,
  systemConfig,
  currentUserInstitution = 'Acervo Histórico',
  hasGlobalInstitutionAccess = true,
  canExportDelete = true,
  onOpenPdfPreview,
}: AdminQrReportPanelProps) {
  const [selectionMode, setSelectionMode] = useState<QrSelectionMode>('location');
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [locationDropdownOpen, setLocationDropdownOpen] = useState<boolean>(false);
  const [locationOptionSearch, setLocationOptionSearch] = useState<string>('');
  const locationPickerRef = useRef<HTMLDivElement | null>(null);
  const [classFilter, setClassFilter] = useState<'Todas' | InventoryClassType>('Todas');
  const [selectedInstitutions, setSelectedInstitutions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  const [singleSearch, setSingleSearch] = useState<string>('');
  const [singleRecordId, setSingleRecordId] = useState<string>(
    () => inventory[0]?.id ?? ''
  );
  const [singleCopies, setSingleCopies] = useState<number>(2);
  const [layoutFormat, setLayoutFormat] = useState<QrLabelLayoutFormat>('grid-2col');
  const [reportHeaderTitle, setReportHeaderTitle] = useState<string>(
    'Reporte de Etiquetas QR por Ubicación en Estantería'
  );
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});

  // Optional shelf audit scanner state
  const [showAuditScanner, setShowAuditScanner] = useState<boolean>(false);
  const [verifiedRecordIds, setVerifiedRecordIds] = useState<Set<string>>(() => new Set());
  const [auditLogs, setAuditLogs] = useState<AuditScanLog[]>([]);
  const [auditNotice, setAuditNotice] = useState<string>('');

  const lockedInstitution = useMemo(() => {
    if (hasGlobalInstitutionAccess) return '';
    return currentUserInstitution && currentUserInstitution !== 'Todas las instituciones'
      ? currentUserInstitution
      : 'Acervo Histórico';
  }, [hasGlobalInstitutionAccess, currentUserInstitution]);

  const effectiveInstitutions = useMemo(() => {
    if (!hasGlobalInstitutionAccess && lockedInstitution) {
      return [lockedInstitution];
    }
    return selectedInstitutions;
  }, [hasGlobalInstitutionAccess, lockedInstitution, selectedInstitutions]);

  const effectiveInstitutionSet = useMemo(
    () => new Set(effectiveInstitutions.map((i) => i.trim().toLowerCase())),
    [effectiveInstitutions]
  );

  const qrInstitutionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    const configured =
      systemConfig.inventoryInstitutions && systemConfig.inventoryInstitutions.length > 0
        ? systemConfig.inventoryInstitutions
        : ['Acervo Histórico', 'Casa de la Capitulación', 'Museo Histórico Rafael Urdaneta'];
    for (const inst of configured) {
      if (inst && inst !== 'Todas las instituciones') {
        counts.set(inst, 0);
      }
    }
    for (const item of inventory) {
      const inst = (item.institution || '').trim() || 'Acervo Histórico';
      counts.set(inst, (counts.get(inst) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [systemConfig.inventoryInstitutions, inventory]);

  const institutionScopedInventory = useMemo(() => {
    if (effectiveInstitutionSet.size === 0) return inventory;
    return inventory.filter((item) => {
      const inst = ((item.institution || '').trim() || 'Acervo Histórico').toLowerCase();
      return effectiveInstitutionSet.has(inst);
    });
  }, [inventory, effectiveInstitutionSet]);

  // Extract distinct physical shelf values strictly from Inventario "ubicación" (location) field
  const locationOptions = useMemo(() => {
    const counts = new Map<string, number>();
    let unassignedCount = 0;

    for (const item of institutionScopedInventory) {
      const loc = (item.location || '').trim();
      if (!loc) {
        unassignedCount += 1;
      } else {
        counts.set(loc, (counts.get(loc) ?? 0) + 1);
      }
    }

    const sorted = Array.from(counts.entries())
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) =>
        a.location.localeCompare(b.location, 'es', { sensitivity: 'base' })
      );

    return { sorted, unassignedCount };
  }, [institutionScopedInventory]);

  // Prune any selected shelf if inventory updates and a shelf no longer exists
  useEffect(() => {
    setSelectedLocations((prev) => {
      if (prev.length === 0) return prev;
      const validSet = new Set(locationOptions.sorted.map((o) => o.location));
      if (locationOptions.unassignedCount > 0) {
        validSet.add(UNASSIGNED_LOCATION_KEY);
      }
      const next = prev.filter((loc) => validSet.has(loc));
      return next.length === prev.length ? prev : next;
    });
  }, [locationOptions]);

  // Close shelf multi-select popover on outside click or Escape
  useEffect(() => {
    if (!locationDropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        locationPickerRef.current &&
        !locationPickerRef.current.contains(event.target as Node)
      ) {
        setLocationDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLocationDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [locationDropdownOpen]);

  // Keep selected singleRecordId valid when inventory updates
  useEffect(() => {
    if (!singleRecordId && inventory[0]) {
      setSingleRecordId(inventory[0].id);
    } else if (singleRecordId && !inventory.some((i) => i.id === singleRecordId)) {
      setSingleRecordId(inventory[0]?.id ?? '');
    }
  }, [inventory, singleRecordId]);

  const qrClassOptions = useMemo(() => {
    const unique = new Set<string>(
      systemConfig.inventoryClasses && systemConfig.inventoryClasses.length > 0
        ? systemConfig.inventoryClasses
        : ['Libro', 'Revista', 'Documento', 'Foto', 'Mapa', 'Plano']
    );
    for (const item of inventory) {
      if (item.recordClass.trim()) unique.add(item.recordClass.trim());
    }
    return Array.from(unique);
  }, [systemConfig.inventoryClasses, inventory]);

  const filteredLocationChoices = useMemo(() => {
    const q = locationOptionSearch.trim().toLowerCase();
    if (!q) return locationOptions.sorted;
    return locationOptions.sorted.filter((opt) =>
      opt.location.toLowerCase().includes(q)
    );
  }, [locationOptions.sorted, locationOptionSearch]);

  const selectedLocationsSet = useMemo(
    () => new Set(selectedLocations),
    [selectedLocations]
  );

  const selectedLocationsRecordCount = useMemo(() => {
    if (selectedLocations.length === 0) return institutionScopedInventory.length;
    let total = 0;
    for (const opt of locationOptions.sorted) {
      if (selectedLocationsSet.has(opt.location)) {
        total += opt.count;
      }
    }
    if (selectedLocationsSet.has(UNASSIGNED_LOCATION_KEY)) {
      total += locationOptions.unassignedCount;
    }
    return total;
  }, [institutionScopedInventory.length, locationOptions, selectedLocations.length, selectedLocationsSet]);

  const locationMatchedRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return institutionScopedInventory
      .filter((item) => {
        const loc = (item.location || '').trim();
        if (selectedLocationsSet.size > 0) {
          const matchesShelf =
            loc === ''
              ? selectedLocationsSet.has(UNASSIGNED_LOCATION_KEY)
              : selectedLocationsSet.has(loc);
          if (!matchesShelf) return false;
        }
        if (classFilter !== 'Todas' && item.recordClass !== classFilter) {
          return false;
        }
        if (!q) return true;
        return [
          item.registroId,
          item.topographicSignature,
          item.title,
          item.authors,
          item.institution,
          item.subFondo,
          item.collection,
          item.location,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        const locCmp = (a.location || '').localeCompare(b.location || '', 'es');
        if (locCmp !== 0) return locCmp;
        return a.topographicSignature.localeCompare(b.topographicSignature, 'es');
      });
  }, [institutionScopedInventory, selectedLocationsSet, classFilter, searchQuery]);

  const singleFilteredList = useMemo(() => {
    const q = singleSearch.trim().toLowerCase();
    if (!q) return institutionScopedInventory;
    return institutionScopedInventory.filter((item) =>
      [
        item.registroId,
        item.topographicSignature,
        item.title,
        item.authors,
        item.institution,
        item.location,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [institutionScopedInventory, singleSearch]);

  const selectedSingleRecord = useMemo(
    () =>
      institutionScopedInventory.find((i) => i.id === singleRecordId) ??
      singleFilteredList[0] ??
      null,
    [institutionScopedInventory, singleRecordId, singleFilteredList]
  );

  // Build final list of print entries
  const printEntries: QrLabelPrintEntry[] = useMemo(() => {
    if (selectionMode === 'single') {
      if (!selectedSingleRecord) return [];
      return [
        {
          record: selectedSingleRecord,
          copies: Math.max(1, Math.min(24, singleCopies)),
        },
      ];
    }

    return locationMatchedRecords
      .filter((item) => !excludedIds.has(item.id))
      .map((record) => ({ record, copies: 1 }));
  }, [
    selectionMode,
    selectedSingleRecord,
    singleCopies,
    locationMatchedRecords,
    excludedIds,
  ]);

  const expandedPreviewLabels = useMemo(() => {
    const list: Array<{ key: string; record: InventoryRecord; copyIndex: number }> = [];
    for (const entry of printEntries) {
      for (let c = 0; c < entry.copies; c += 1) {
        list.push({
          key: `${entry.record.id}-${c}`,
          record: entry.record,
          copyIndex: c + 1,
        });
      }
    }
    return list;
  }, [printEntries]);

  // Generate QR PNG data URLs for live preview
  useEffect(() => {
    let active = true;
    const uniqueRecords = Array.from(
      new Map(printEntries.map((e) => [e.record.id, e.record])).values()
    );

    const run = async () => {
      const nextMap: Record<string, string> = {};
      for (const rec of uniqueRecords) {
        try {
          const url = await QRCode.toDataURL(
            getCanonicalInventoryQrString(rec, systemConfig.institutionSiglas),
            {
              errorCorrectionLevel: 'M',
              margin: 3,
              width: 320,
              color: { dark: '#0F2C59', light: '#FFFFFF' },
            }
          );
          nextMap[rec.id] = url;
        } catch {
          // Skip failed QR
        }
      }
      if (active) {
        setQrImages(nextMap);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [printEntries, systemConfig.institutionSiglas]);

  const activeLocationLabel = useMemo(() => {
    if (selectionMode === 'single') {
      return selectedSingleRecord?.location || 'Registro individual';
    }
    if (selectedLocations.length === 0) return 'Todas las ubicaciones';
    const labels = selectedLocations.map((loc) =>
      loc === UNASSIGNED_LOCATION_KEY ? 'Sin ubicación asignada' : loc
    );
    if (labels.length <= 3) return labels.join(' · ');
    return `${labels.slice(0, 2).join(' · ')} (+${labels.length - 2} más)`;
  }, [selectionMode, selectedSingleRecord, selectedLocations]);

  const handleToggleShelfSelection = (shelfKey: string) => {
    setSelectedLocations((prev) =>
      prev.includes(shelfKey)
        ? prev.filter((item) => item !== shelfKey)
        : [...prev, shelfKey]
    );
  };

  const handleSelectSingleShelf = (shelfKey: string) => {
    setSelectedLocations([shelfKey]);
    setLocationDropdownOpen(false);
  };

  const handleSelectAllShelvesIndividual = () => {
    const allKeys = locationOptions.sorted.map((o) => o.location);
    if (locationOptions.unassignedCount > 0) {
      allKeys.push(UNASSIGNED_LOCATION_KEY);
    }
    setSelectedLocations(allKeys);
  };

  const handleToggleItemIncluded = (id: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllLocationItems = () => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      for (const item of locationMatchedRecords) {
        next.delete(item.id);
      }
      return next;
    });
  };

  const handleClearLocationItems = () => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      for (const item of locationMatchedRecords) {
        next.add(item.id);
      }
      return next;
    });
  };

  const handleGeneratePdf = async () => {
    if (printEntries.length === 0) return;
    setGeneratingPdf(true);
    try {
      const pdf = await generateQrLabelsPdf({
        institutionName: systemConfig.institutionName,
        institutionSiglas: systemConfig.institutionSiglas,
        reportTitle:
          reportHeaderTitle.trim() ||
          'Reporte de Etiquetas QR por Ubicación en Estantería',
        locationSummary: activeLocationLabel,
        layout: layoutFormat,
        entries: printEntries,
        signerNote:
          'Recorte las etiquetas por las guías punteadas para adherirlas al lomo o cubierta. Escaneables para auditoría de estantería y Préstamos en Sala.',
      });
      onOpenPdfPreview(pdf, reportHeaderTitle.trim() || 'Etiquetas QR');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleExportLabelsCsv = () => {
    if (printEntries.length === 0) return;
    const headers = [
      'Registro_ID',
      'Signatura_Topografica',
      'Titulo',
      'Autores',
      'Institucion',
      'Tipo_de_Registro',
      'Sub_Fondo',
      'Coleccion_de_Libros',
      'Ubicacion',
      'Copias',
      'Payload_QR',
    ];
    const rows = printEntries.map(({ record, copies }) =>
      [
        record.registroId,
        record.topographicSignature,
        record.title,
        record.authors,
        record.institution || 'Acervo Histórico',
        record.recordClass,
        record.subFondo || '',
        record.collection || '',
        record.location || 'Por asignar',
        copies,
        getCanonicalInventoryQrString(record, systemConfig.institutionSiglas),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerCsvDownload(
      `reporte_qr_ubicacion_${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
  };

  const handleAuditQrDecoded = (rawText: string) => {
    const parsed = parseInventoryQrScan(rawText, inventory);
    const nowTime = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (!parsed) {
      setAuditNotice(
        'El código QR escaneado no corresponde a un registro activo del Inventario.'
      );
      setAuditLogs((prev) => [
        {
          key: `scan-${Date.now()}`,
          registroId: 'NO IDENTIFICADO',
          topographicSignature: rawText.slice(0, 32),
          title: 'Código externo o sin coincidencia en Inventario',
          actualLocation: 'Desconocida',
          status: 'No encontrado',
          scannedAt: nowTime,
        },
        ...prev,
      ]);
      return;
    }

    const expectedSet = new Set(locationMatchedRecords.map((r) => r.id));
    const matchesCurrentLocation =
      selectionMode === 'single'
        ? selectedSingleRecord?.id === parsed.id
        : expectedSet.has(parsed.id);

    if (matchesCurrentLocation) {
      setVerifiedRecordIds((prev) => {
        const next = new Set(prev);
        next.add(parsed.id);
        return next;
      });
      setAuditNotice(
        `Verificado en estantería: ${parsed.registroId} · ${parsed.title}`
      );
    } else {
      setAuditNotice(
        `Alerta de ubicación: ${parsed.registroId} pertenece a «${
          parsed.location || 'Sin ubicación'
        }», no a «${activeLocationLabel}».`
      );
    }

    setAuditLogs((prev) => [
      {
        key: `scan-${Date.now()}-${parsed.id}`,
        registroId: parsed.registroId,
        topographicSignature: parsed.topographicSignature,
        title: parsed.title,
        actualLocation: parsed.location || 'Sin ubicación',
        status: matchesCurrentLocation ? 'Verificado' : 'Fuera de ubicación',
        scannedAt: nowTime,
      },
      ...prev,
    ]);
  };

  const handleExportAuditCsv = () => {
    const targetList =
      selectionMode === 'single' && selectedSingleRecord
        ? [selectedSingleRecord]
        : locationMatchedRecords;
    const headers = [
      'Ubicacion_Auditada',
      'Registro_ID',
      'Signatura_Topografica',
      'Titulo',
      'Ubicacion_Registrada',
      'Estado_Auditoria',
    ];
    const rows = targetList.map((rec) =>
      [
        activeLocationLabel,
        rec.registroId,
        rec.topographicSignature,
        rec.title,
        rec.location || 'Por asignar',
        verifiedRecordIds.has(rec.id) ? 'Verificado con QR' : 'Pendiente / No escaneado',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    triggerCsvDownload(
      `auditoria_estanteria_qr_${new Date().toISOString().slice(0, 10)}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
  };

  const auditExpectedCount =
    selectionMode === 'single'
      ? selectedSingleRecord
        ? 1
        : 0
      : locationMatchedRecords.length;
  const auditVerifiedCount =
    selectionMode === 'single'
      ? selectedSingleRecord && verifiedRecordIds.has(selectedSingleRecord.id)
        ? 1
        : 0
      : locationMatchedRecords.filter((r) => verifiedRecordIds.has(r.id)).length;

  return (
    <div className="space-y-6">
      {/* Control Panel (hidden when printing directly) */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
              Rotulación Archivística y Control Físico en Estantería
            </p>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
              Generador de Reportes y Etiquetas QR para Libros
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
              Genere planillas de etiquetas QR por ubicación física o para un ejemplar específico, listas para imprimir y adherir en cada libro para auditorías de estanterías y Préstamos en Sala.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canExportDelete && (
              <>
                <button
                  type="button"
                  disabled={printEntries.length === 0}
                  onClick={handleExportLabelsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </button>
                <button
                  type="button"
                  disabled={printEntries.length === 0}
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Imprimir directo</span>
                </button>
                <button
                  type="button"
                  disabled={printEntries.length === 0 || generatingPdf}
                  onClick={() => void handleGeneratePdf()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>
                    {generatingPdf
                      ? 'Generando PDF...'
                      : `Generar PDF de Etiquetas (${expandedPreviewLabels.length})`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mode Switcher + Layout Format */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F9F9F7] p-1 self-start">
            <button
              type="button"
              onClick={() => {
                setSelectionMode('location');
                setReportHeaderTitle(
                  'Reporte de Etiquetas QR por Ubicación en Estantería'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                selectionMode === 'location'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Listado por Ubicación / Estantería</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectionMode('single');
                setReportHeaderTitle('Etiqueta QR Individual de Libro / Documento');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                selectionMode === 'single'
                  ? 'bg-[#0F2C59] text-white'
                  : 'text-[#4A5568] hover:text-[#1A1A1A]'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Libro o Registro Específico</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium text-[#4A5568]">
              Formato de etiqueta:
            </label>
            <select
              value={layoutFormat}
              onChange={(e) =>
                setLayoutFormat(e.target.value as QrLabelLayoutFormat)
              }
              className="px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
            >
              <option value="grid-2col">
                2 columnas · Estándar libro (10 etiquetas/hoja)
              </option>
              <option value="grid-3col">
                3 columnas · Compacta lomo/caja (18 etiquetas/hoja)
              </option>
              <option value="single-detail">
                Ficha ampliada · Detalle completo (3 fichas/hoja)
              </option>
            </select>

            <button
              type="button"
              onClick={() => setShowAuditScanner((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                showAuditScanner
                  ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                  : 'bg-white text-[#0F2C59] border-[#E2E8F0] hover:border-[#0F2C59]'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>
                {showAuditScanner
                  ? 'Ocultar auditoría de estantería'
                  : 'Auditar estantería con escáner QR'}
              </span>
            </button>
          </div>
        </div>

        {/* Mode 1: Location-based batch selection */}
        {selectionMode === 'location' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4" ref={locationPickerRef}>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="qr-location-select"
                    className="block text-xs font-medium text-[#1A1A1A]"
                  >
                    Ubicación Física / Estantería *
                  </label>
                  <span className="text-[11px] text-[#4A5568]">
                    Origen: Inventario · 1 o varios estantes
                  </span>
                </div>

                <div className="relative">
                  <button
                    id="qr-location-select"
                    type="button"
                    aria-expanded={locationDropdownOpen}
                    onClick={() => setLocationDropdownOpen((open) => !open)}
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md text-[#1A1A1A] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                  >
                    <span className="truncate">
                      {selectedLocations.length === 0
                        ? `Todas las ubicaciones (${institutionScopedInventory.length} reg. · ${locationOptions.sorted.length} est.)`
                        : selectedLocations.length === 1
                          ? `${
                              selectedLocations[0] === UNASSIGNED_LOCATION_KEY
                                ? 'Sin ubicación asignada'
                                : selectedLocations[0]
                            } (${selectedLocationsRecordCount} reg.)`
                          : `${selectedLocations.length} estantes seleccionados (${selectedLocationsRecordCount} reg.)`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#4A5568] shrink-0 transition-transform ${
                        locationDropdownOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {locationDropdownOpen && (
                    <div className="absolute left-0 right-0 z-30 mt-1.5 bg-white border border-[#E2E8F0] rounded-md shadow-lg overflow-hidden">
                      <div className="p-2.5 bg-[#F9F9F7] border-b border-[#E2E8F0] space-y-2">
                        <div className="relative">
                          <Search
                            className="w-3.5 h-3.5 text-[#4A5568] absolute left-2.5 top-1/2 -translate-y-1/2"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            value={locationOptionSearch}
                            onChange={(e) => setLocationOptionSearch(e.target.value)}
                            placeholder="Buscar estante en Inventario..."
                            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSelectedLocations([])}
                            className={`font-medium cursor-pointer ${
                              selectedLocations.length === 0
                                ? 'text-[#0F2C59] underline'
                                : 'text-[#4A5568] hover:text-[#0F2C59]'
                            }`}
                          >
                            Ver todas las ubicaciones
                          </button>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleSelectAllShelvesIndividual}
                              className="text-[#0F2C59] hover:underline cursor-pointer"
                            >
                              Marcar todos
                            </button>
                            {selectedLocations.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedLocations([])}
                                className="text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
                              >
                                Limpiar ({selectedLocations.length})
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="max-h-60 overflow-y-auto divide-y divide-[#F1F5F9]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLocations([]);
                            setLocationDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            selectedLocations.length === 0
                              ? 'bg-[#0F2C59]/10 text-[#0F2C59] font-semibold'
                              : 'text-[#1A1A1A] hover:bg-[#F9F9F7]'
                          }`}
                        >
                          <span>Todas las ubicaciones de Inventario</span>
                          <span className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                            {institutionScopedInventory.length}
                          </span>
                        </button>

                        {filteredLocationChoices.length === 0 &&
                        locationOptions.unassignedCount === 0 ? (
                          <p className="px-3 py-4 text-center text-xs text-[#4A5568]">
                            No se encontraron ubicaciones en el Inventario.
                          </p>
                        ) : (
                          filteredLocationChoices.map((opt) => {
                            const checked = selectedLocationsSet.has(opt.location);
                            return (
                              <div
                                key={opt.location}
                                className={`px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#F9F9F7] ${
                                  checked ? 'bg-[#F8FAFC]' : ''
                                }`}
                              >
                                <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      handleToggleShelfSelection(opt.location)
                                    }
                                    className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59] shrink-0"
                                  />
                                  <span
                                    className={`truncate ${
                                      checked
                                        ? 'font-medium text-[#0F2C59]'
                                        : 'text-[#1A1A1A]'
                                    }`}
                                    title={opt.location}
                                  >
                                    {opt.location}
                                  </span>
                                </label>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                                    ({opt.count})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectSingleShelf(opt.location)
                                    }
                                    className="text-[11px] font-medium text-[#0F2C59] hover:underline cursor-pointer"
                                  >
                                    Solo este
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}

                        {locationOptions.unassignedCount > 0 && (
                          <div
                            className={`px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#F9F9F7] ${
                              selectedLocationsSet.has(UNASSIGNED_LOCATION_KEY)
                                ? 'bg-[#F8FAFC]'
                                : ''
                            }`}
                          >
                            <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selectedLocationsSet.has(
                                  UNASSIGNED_LOCATION_KEY
                                )}
                                onChange={() =>
                                  handleToggleShelfSelection(UNASSIGNED_LOCATION_KEY)
                                }
                                className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59] shrink-0"
                              />
                              <span className="truncate text-[#4A5568]">
                                Sin ubicación asignada
                              </span>
                            </label>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                                ({locationOptions.unassignedCount})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectSingleShelf(UNASSIGNED_LOCATION_KEY)
                                }
                                className="text-[11px] font-medium text-[#0F2C59] hover:underline cursor-pointer"
                              >
                                Solo este
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="px-3 py-2 bg-[#F9F9F7] border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#4A5568]">
                          {selectedLocations.length === 0
                            ? 'Mostrando todas las ubicaciones'
                            : `${selectedLocations.length} estante(s) seleccionado(s)`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLocationDropdownOpen(false)}
                          className="px-2.5 py-1 font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
                        >
                          Aplicar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {selectedLocations.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {selectedLocations.map((loc) => (
                      <span
                        key={loc}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#F9F9F7] border border-[#CBD5E1] text-[#0F2C59] rounded max-w-full"
                      >
                        <span className="truncate max-w-[230px]">
                          {loc === UNASSIGNED_LOCATION_KEY
                            ? 'Sin ubicación asignada'
                            : loc}
                        </span>
                        <button
                          type="button"
                          aria-label={`Quitar ${loc}`}
                          onClick={() => handleToggleShelfSelection(loc)}
                          className="text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSelectedLocations([])}
                      className="text-[11px] text-[#4A5568] hover:text-[#0F2C59] underline cursor-pointer ml-1"
                    >
                      Mostrar todas
                    </button>
                  </div>
                )}
              </div>

              <div className="md:col-span-3">
                <InstitutionMultiSelect
                  id="qr-institution-filter"
                  label="Institución(es)"
                  helperText="1, varias o todas"
                  options={qrInstitutionOptions}
                  selectedInstitutions={selectedInstitutions}
                  onChange={setSelectedInstitutions}
                  hasGlobalAccess={hasGlobalInstitutionAccess}
                  lockedInstitution={lockedInstitution}
                  allLabel="Todas las instituciones"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="qr-class-filter"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  Tipo de Registro
                </label>
                <select
                  id="qr-class-filter"
                  value={classFilter}
                  onChange={(e) =>
                    setClassFilter(e.target.value as 'Todas' | InventoryClassType)
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  <option value="Todas">Todas</option>
                  {qrClassOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="qr-batch-search"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  Filtrar por título, signatura o ID
                </label>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="qr-batch-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ej. INV-AH-2026, INV-CC, AHEZ-BTZ..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                  />
                </div>
              </div>
            </div>

            <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F9F9F7] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#4A5568]">
                  Mostrando{' '}
                  <strong className="text-[#1A1A1A] tabular-nums">
                    {locationMatchedRecords.length}
                  </strong>{' '}
                  registros en{' '}
                  <strong className="text-[#0F2C59]">{activeLocationLabel}</strong> ·{' '}
                  <strong className="text-[#0F2C59] tabular-nums">
                    {printEntries.length}
                  </strong>{' '}
                  seleccionados para imprimir
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSelectAllLocationItems}
                    className="font-medium text-[#0F2C59] hover:underline cursor-pointer"
                  >
                    Seleccionar todos
                  </button>
                  <button
                    type="button"
                    onClick={handleClearLocationItems}
                    className="text-[#4A5568] hover:underline cursor-pointer"
                  >
                    Deseleccionar todos
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-[#E2E8F0]">
                {locationMatchedRecords.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[#4A5568]">
                    No hay libros o documentos que coincidan con la ubicación y filtros seleccionados.
                  </p>
                ) : (
                  locationMatchedRecords.map((item) => {
                    const checked = !excludedIds.has(item.id);
                    const isAudited = verifiedRecordIds.has(item.id);
                    return (
                      <label
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[#F9F9F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleItemIncluded(item.id)}
                            className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] shrink-0"
                          />
                          <span className="font-mono text-[#0F2C59] font-medium shrink-0">
                            {item.registroId}
                          </span>
                          <span className="font-mono text-[#4A5568] shrink-0 hidden sm:inline">
                            {item.topographicSignature}
                          </span>
                          <span className="font-medium text-[#1A1A1A] truncate">
                            {item.title}
                          </span>
                        </span>

                        <span className="flex items-center gap-2 shrink-0 text-[11px]">
                          {isAudited && (
                            <span className="text-[#166534] font-semibold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Auditado
                            </span>
                          )}
                          <span className="text-[#0F2C59] font-medium hidden md:inline truncate max-w-[140px]">
                            {item.institution || 'Acervo Histórico'}
                          </span>
                          <span className="text-[#4A5568] truncate max-w-[180px]">
                            {item.location || 'Por asignar'}
                          </span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Mode 2: Single specific book / document selection */}
        {selectionMode === 'single' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="qr-single-search"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Buscar libro o documento
              </label>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="qr-single-search"
                  type="search"
                  value={singleSearch}
                  onChange={(e) => setSingleSearch(e.target.value)}
                  placeholder="Título, signatura o Registro ID..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="qr-single-select"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Libro / Documento específico *
              </label>
              <select
                id="qr-single-select"
                value={selectedSingleRecord?.id ?? ''}
                onChange={(e) => setSingleRecordId(e.target.value)}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
              >
                {singleFilteredList.length === 0 ? (
                  <option value="">Sin coincidencias en inventario</option>
                ) : (
                  singleFilteredList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.registroId} · {item.topographicSignature} — {item.title} (
                      {item.location || 'Sin ubicación'})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="qr-single-copies"
                className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
              >
                Copias a imprimir
              </label>
              <input
                id="qr-single-copies"
                type="number"
                min={1}
                max={24}
                value={singleCopies}
                onChange={(e) =>
                  setSingleCopies(
                    Math.max(1, Math.min(24, Number(e.target.value) || 1))
                  )
                }
                className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="qr-report-title"
            className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
          >
            Título del encabezado de la planilla QR
          </label>
          <input
            id="qr-report-title"
            type="text"
            value={reportHeaderTitle}
            onChange={(e) => setReportHeaderTitle(e.target.value)}
            className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
          />
        </div>
      </div>

      {/* Optional Shelf Audit QR Scanner */}
      {showAuditScanner && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4 print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
                <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auditoría de Estantería con Lector QR</span>
              </p>
              <h3 className="mt-0.5 font-serif text-lg font-semibold text-[#1A1A1A]">
                Verificación física en: {activeLocationLabel}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono tabular-nums px-2.5 py-1 bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] rounded">
                {auditVerifiedCount}/{auditExpectedCount} verificados
              </span>
              {canExportDelete && (
                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  disabled={auditExpectedCount === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exportar acta de auditoría CSV</span>
                </button>
              )}
              {auditLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedRecordIds(new Set());
                    setAuditLogs([]);
                    setAuditNotice('');
                  }}
                  className="px-2.5 py-1.5 text-xs text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
                >
                  Reiniciar conteo
                </button>
              )}
            </div>
          </div>

          <QrScannerBox onDecodedText={handleAuditQrDecoded} />

          {auditNotice && (
            <p className="text-xs font-medium px-3.5 py-2 rounded border bg-[#F9F9F7] border-[#E2E8F0] text-[#0F2C59]">
              {auditNotice}
            </p>
          )}

          {auditLogs.length > 0 && (
            <div className="max-h-44 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md text-xs">
              {auditLogs.slice(0, 15).map((log) => (
                <div
                  key={log.key}
                  className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {log.status === 'Verificado' ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#166534] shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-[#92400E] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="font-mono font-medium text-[#0F2C59]">
                      {log.registroId}
                    </span>
                    <span className="text-[#1A1A1A] truncate">{log.title}</span>
                  </div>
                  <span className="text-[11px] text-[#4A5568] shrink-0">
                    {log.status} · {log.actualLocation} · {log.scannedAt}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Printable QR Label Sheet Preview */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8 space-y-5 print:border-none print:p-0">
        <div className="pb-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              {systemConfig.institutionName} · Etiquetas de Inventario QR
            </p>
            <h3 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
              {reportHeaderTitle || 'Reporte de Etiquetas QR'}
            </h3>
            <p className="mt-1 text-xs text-[#4A5568]">
              Ubicación: <strong className="text-[#0F2C59]">{activeLocationLabel}</strong> ·{' '}
              <span className="font-mono tabular-nums">
                {expandedPreviewLabels.length} etiqueta(s)
              </span>{' '}
              listas para recortar y adherir
            </p>
          </div>
          <p className="text-[11px] text-[#4A5568] print:hidden">
            Formato: Carta Vertical · Compatible con auditorías y Préstamos en Sala
          </p>
        </div>

        {expandedPreviewLabels.length === 0 ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-8 text-center text-xs sm:text-sm text-[#4A5568]">
            Seleccione al menos un libro o ubicación en el configurador superior para previsualizar e imprimir sus etiquetas QR.
          </div>
        ) : (
          <div
            className={`grid gap-4 ${
              layoutFormat === 'grid-3col'
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3'
                : layoutFormat === 'grid-2col'
                  ? 'grid-cols-1 md:grid-cols-2 print:grid-cols-2'
                  : 'grid-cols-1'
            }`}
          >
            {expandedPreviewLabels.map(({ key, record }) => {
              const qrUrl = qrImages[record.id];
              return (
                <div
                  key={key}
                  className="border border-dashed border-[#94A3B8] bg-white rounded-sm overflow-hidden flex flex-col break-inside-avoid"
                >
                  <div className="bg-[#0F2C59] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white flex items-center justify-between gap-2">
                    <span className="truncate">
                      {record.institution || systemConfig.institutionName}
                    </span>
                    <span className="font-mono text-[#E6C98F] shrink-0">
                      {record.registroId}
                    </span>
                  </div>

                  <div
                    className={`p-3 flex items-center gap-3 ${
                      layoutFormat === 'single-detail' ? 'sm:p-4 sm:gap-5' : ''
                    }`}
                  >
                    <div className="border border-[#E2E8F0] bg-white p-1 rounded-xs shrink-0">
                      {qrUrl ? (
                        <img
                          src={qrUrl}
                          alt={`QR ${record.registroId}`}
                          className={
                            layoutFormat === 'single-detail'
                              ? 'w-28 h-28'
                              : layoutFormat === 'grid-3col'
                                ? 'w-20 h-20'
                                : 'w-24 h-24'
                          }
                        />
                      ) : (
                        <div
                          className={`${
                            layoutFormat === 'single-detail'
                              ? 'w-28 h-28'
                              : layoutFormat === 'grid-3col'
                                ? 'w-20 h-20'
                                : 'w-24 h-24'
                          } flex items-center justify-center text-[10px] text-[#64748B]`}
                        >
                          QR...
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-mono text-xs font-bold text-[#0F2C59] truncate">
                        {record.topographicSignature}
                      </p>
                      <p
                        className={`font-serif font-semibold text-[#1A1A1A] leading-snug line-clamp-2 ${
                          layoutFormat === 'single-detail' ? 'text-base' : 'text-xs sm:text-sm'
                        }`}
                      >
                        {record.title}
                      </p>
                      {layoutFormat !== 'grid-3col' && (
                        <p className="text-[11px] text-[#4A5568] truncate">
                          {record.authors || 'Autor institucional'}
                          {(record.subFondo || record.collection)
                            ? ` · ${record.subFondo || record.collection}`
                            : ''}
                        </p>
                      )}
                      <p className="text-[11px] font-medium text-[#B48A3E] truncate">
                        Ubicación: {record.location || 'Por asignar'}
                      </p>
                      {layoutFormat === 'single-detail' && (
                        <p className="text-[11px] text-[#4A5568]">
                          Institución: {record.institution || systemConfig.institutionName} · Tipo:{' '}
                          {record.recordClass}
                          {record.subFondo ? ` · Sub-Fondo: ${record.subFondo}` : ''}
                          {record.collection ? ` · Col. Libros: ${record.collection}` : ''}
                          {record.publicationDate ? ` · Año: ${record.publicationDate}` : ''} · Ejemplares:{' '}
                          {record.copiesCount ?? 1}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>Reporte de etiquetas QR · {systemConfig.institutionName}</span>
          <span>
            Diseño y desarrollo de la plataforma:{' '}
            <a
              href="mailto:edgarmorales.asistente@gmail.com"
              className="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-2"
            >
              Lcdo. Edgar Morales
            </a>
          </span>
        </div>
      </div>
    </div>
  );
}
