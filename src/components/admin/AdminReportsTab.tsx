import { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileCode2,
  FileSpreadsheet,
  Lock,
  Printer,
  QrCode,
} from 'lucide-react';
import type {
  BlogArticleRecord,
  InventoryRecord,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  ReservationStatus,
  SystemGeneralConfig,
  UserProfileType,
} from '../../types/archive';
import {
  generateReportPdf,
  type GeneratedReportPdf,
  type ReportChartSpec,
  type ReportSummaryTable,
  type ReportSummaryTableRowMeta,
} from '../../utils/reportPdf';
import { AdminQrReportPanel } from './AdminQrReportPanel';
import { InstitutionMultiSelect } from './InstitutionMultiSelect';
import { ReportChartsSection } from './ReportChartsSection';
import { ReportPdfPreviewModal } from './ReportPdfPreviewModal';

interface AdminReportsTabProps {
  reservations: ReadingRoomReservation[];
  loans: ReadingRoomLoan[];
  registeredUsers: RegisteredUser[];
  blogPosts: BlogArticleRecord[];
  pressPosts?: BlogArticleRecord[];
  inventory?: InventoryRecord[];
  systemConfig: SystemGeneralConfig;
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  canExportDelete?: boolean;
}

type ReportsWorkspaceSection = 'management' | 'qr';
type ReportType =
  | 'general'
  | 'loans'
  | 'funds'
  | 'inventory'
  | 'users'
  | 'blog'
  | 'press';

const DEFAULT_FALLBACK_INSTITUTION = 'Acervo Histórico';

const REPORT_TYPES: Array<{ id: ReportType; label: string; description: string }> = [
  {
    id: 'general',
    label: 'Informe Integral de Gestión (Archivo y Biblioteca)',
    description: 'Consolidado de turnos, atención en sala, piezas movilizadas y estado operativo.',
  },
  {
    id: 'loans',
    label: 'Informe de Circulación y Préstamos en Sala',
    description: 'Control de entregas físicas en mesa, tiempos de consulta, devoluciones e incidencias.',
  },
  {
    id: 'funds',
    label: 'Informe de Demanda por Fondos y Obras Top',
    description: 'Frecuencia de uso por fondo documental, categoría y signaturas más consultadas.',
  },
  {
    id: 'inventory',
    label: 'Informe de Inventario Patrimonial por Institución',
    description: 'Catálogo consolidado de registros, ejemplares físicos, clases y colecciones.',
  },
  {
    id: 'users',
    label: 'Informe Demográfico de Investigadores y Perfiles',
    description: 'Distribución por perfil académico, municipio y parroquia de usuarios atendidos.',
  },
  {
    id: 'blog',
    label: 'Informe de Producción Editorial (Blog)',
    description: 'Artículos divulgativos, líneas temáticas, autores y aparato de fuentes citadas.',
  },
  {
    id: 'press',
    label: 'Informe de Cobertura y Producción de Prensa y Eventos',
    description: 'Notas de prensa, eventos públicos, categorías, vocerías activas, estado editorial y fuentes documentales citadas.',
  },
];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function normalizeInst(value?: string): string {
  const trimmed = (value || '').trim();
  return !trimmed || trimmed === 'Todas las instituciones'
    ? DEFAULT_FALLBACK_INSTITUTION
    : trimmed;
}

export function AdminReportsTab({
  reservations,
  loans,
  registeredUsers,
  blogPosts,
  pressPosts = [],
  inventory = [],
  systemConfig,
  currentUserInstitution = DEFAULT_FALLBACK_INSTITUTION,
  hasGlobalInstitutionAccess = true,
  canExportDelete = true,
}: AdminReportsTabProps) {
  const [activeSection, setActiveSection] =
    useState<ReportsWorkspaceSection>('management');
  const [reportType, setReportType] = useState<ReportType>('general');
  const [reportTitle, setReportTitle] = useState<string>(
    'Informe Técnico de Gestión Documental y Sala de Lectura'
  );
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | ReservationStatus>('Todos');
  const [profileFilter, setProfileFilter] = useState<'Todos' | UserProfileType>('Todos');
  const [selectedInstitutions, setSelectedInstitutions] = useState<string[]>([]);
  const [includeKpis, setIncludeKpis] = useState<boolean>(true);
  const [includeCharts, setIncludeCharts] = useState<boolean>(true);
  const [includeTable, setIncludeTable] = useState<boolean>(true);
  const [signerNote, setSignerNote] = useState<string>(
    'Emitido por la Coordinación de Archivo y Sala de Investigadores · Maracaibo, Estado Zulia.'
  );
  const [previewPdf, setPreviewPdf] = useState<GeneratedReportPdf | null>(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState<string>('');

  const lockedInstitution = useMemo(() => {
    if (hasGlobalInstitutionAccess) return '';
    return currentUserInstitution && currentUserInstitution !== 'Todas las instituciones'
      ? currentUserInstitution
      : DEFAULT_FALLBACK_INSTITUTION;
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

  const matchesSelectedInstitution = useMemo(() => {
    return (inst?: string): boolean => {
      if (effectiveInstitutionSet.size === 0) return true;
      return effectiveInstitutionSet.has(normalizeInst(inst).toLowerCase());
    };
  }, [effectiveInstitutionSet]);

  const institutionsSummaryLabel = useMemo(() => {
    if (effectiveInstitutions.length === 0) return 'Todas las instituciones';
    return effectiveInstitutions.join(', ');
  }, [effectiveInstitutions]);

  const institutionOptions = useMemo(() => {
    const unique = new Set<string>(
      systemConfig.inventoryInstitutions && systemConfig.inventoryInstitutions.length > 0
        ? systemConfig.inventoryInstitutions
        : ['Acervo Histórico', 'Casa de la Capitulación', 'Museo Histórico Rafael Urdaneta']
    );
    for (const inv of inventory) {
      const inst = (inv.institution || '').trim();
      if (inst) unique.add(inst);
    }
    for (const res of reservations) {
      for (const item of res.items) {
        const inst = (item.institution || '').trim();
        if (inst) unique.add(inst);
      }
    }
    for (const loan of loans) {
      if (loan.institution && loan.institution !== 'Todas las instituciones') {
        unique.add(loan.institution.trim());
      }
      for (const item of loan.items) {
        const inst = (item.institution || '').trim();
        if (inst) unique.add(inst);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'es'));
  }, [systemConfig.inventoryInstitutions, inventory, reservations, loans]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => matchesSelectedInstitution(item.institution));
  }, [inventory, matchesSelectedInstitution]);

  const filteredReservations = useMemo(() => {
    return reservations.filter((r) => {
      if (dateFrom && r.date < dateFrom) return false;
      if (dateTo && r.date > dateTo) return false;
      if (statusFilter !== 'Todos' && r.status !== statusFilter) return false;
      if (profileFilter !== 'Todos' && r.userProfile !== profileFilter) return false;
      if (effectiveInstitutionSet.size > 0) {
        return r.items.some((item) => matchesSelectedInstitution(item.institution));
      }
      return true;
    });
  }, [
    reservations,
    dateFrom,
    dateTo,
    statusFilter,
    profileFilter,
    effectiveInstitutionSet,
    matchesSelectedInstitution,
  ]);

  const filteredLoans = useMemo(() => {
    return loans.filter((l) => {
      if (dateFrom && l.date < dateFrom) return false;
      if (dateTo && l.date > dateTo) return false;
      if (effectiveInstitutionSet.size > 0) {
        const loanMatch =
          Boolean(l.institution && l.institution !== 'Todas las instituciones') &&
          matchesSelectedInstitution(l.institution);
        const itemMatch = l.items.some((item) =>
          matchesSelectedInstitution(item.institution)
        );
        return loanMatch || itemMatch;
      }
      return true;
    });
  }, [loans, dateFrom, dateTo, effectiveInstitutionSet, matchesSelectedInstitution]);

  const filteredUsers = useMemo(() => {
    return registeredUsers.filter((u) => {
      if (profileFilter !== 'Todos' && u.profile !== profileFilter) return false;
      if (effectiveInstitutionSet.size > 0) {
        const userDigits = u.cedula.replace(/\D/g, '');
        const userEmail = u.email.trim().toLowerCase();
        const inRes = filteredReservations.some(
          (r) =>
            (userDigits && r.visitorIdNumber.replace(/\D/g, '') === userDigits) ||
            (userEmail && r.visitorEmail.trim().toLowerCase() === userEmail)
        );
        const inLoans = filteredLoans.some(
          (l) =>
            (userDigits && l.visitorIdNumber.replace(/\D/g, '') === userDigits) ||
            (userEmail && l.visitorEmail.trim().toLowerCase() === userEmail)
        );
        return inRes || inLoans;
      }
      return true;
    });
  }, [
    registeredUsers,
    profileFilter,
    effectiveInstitutionSet,
    filteredReservations,
    filteredLoans,
  ]);

  const reportPayload = useMemo<{
    generatedAt: string;
    headers: string[];
    rows: Array<Array<string | number>>;
    kpis: Array<{ label: string; value: string }>;
    charts: ReportChartSpec[];
    supplementaryTables?: ReportSummaryTable[];
  }>(() => {
    const generatedAt = new Date().toISOString();
    const palette = ['#0F2C59', '#B48A3E', '#166534', '#1D4ED8', '#0E7490', '#475569'];

    const scopeItems = <T extends { institution?: string }>(items: T[]): T[] => {
      if (effectiveInstitutionSet.size === 0) return items;
      const matched = items.filter((it) => matchesSelectedInstitution(it.institution));
      return matched;
    };

    if (reportType === 'loans') {
      const headers = [
        'Codigo_Prestamo',
        'Codigo_Reserva',
        'Fecha',
        'Horario',
        'Mesa',
        'Investigador',
        'Cedula',
        'Custodio',
        'Instituciones',
        'Piezas',
        'Estado',
        'Entrega',
        'Devolucion',
      ];
      const rows = filteredLoans.map((l) => {
        const itemsInScope = scopeItems(l.items);
        const insts = Array.from(
          new Set(
            (itemsInScope.length > 0 ? itemsInScope : [{ institution: l.institution }]).map((i) =>
              normalizeInst(i.institution)
            )
          )
        );
        return [
          l.loanCode,
          l.reservationCode,
          l.date,
          l.timeSlot,
          l.tableNumber,
          l.visitorName,
          l.visitorIdNumber,
          l.custodianName,
          insts.join(' | '),
          itemsInScope.length,
          l.status,
          l.checkedOutAt ?? 'Pendiente',
          l.returnedAt ?? 'En curso',
        ];
      });
      const totalPieces = filteredLoans.reduce(
        (s, l) => s + scopeItems(l.items).length,
        0
      );
      const kpis = [
        { label: 'Préstamos en período', value: String(filteredLoans.length) },
        {
          label: 'Activos en sala',
          value: String(
            filteredLoans.filter((l) => l.status === 'Activo en sala').length
          ),
        },
        {
          label: 'Devueltos íntegros',
          value: String(filteredLoans.filter((l) => l.status === 'Devuelto').length),
        },
        {
          label: 'Piezas circuladas',
          value: String(totalPieces),
        },
      ];
      const statusPalette: Array<{ status: ReadingRoomLoan['status']; color: string }> = [
        { status: 'Por entregar', color: '#D97706' },
        { status: 'Activo en sala', color: '#1D4ED8' },
        { status: 'Devolución parcial', color: '#B48A3E' },
        { status: 'Devuelto', color: '#166534' },
        { status: 'Con incidencia', color: '#991B1B' },
      ];
      const loanStatusData = statusPalette.map((entry) => ({
        label: entry.status,
        value: filteredLoans.filter((l) => l.status === entry.status).length,
        color: entry.color,
      }));

      const tableMap = new Map<string, { loans: number; items: number }>();
      const custodianMap = new Map<string, number>();
      const instLoansMap = new Map<string, { loans: number; items: number }>();
      for (const l of filteredLoans) {
        const itemsInScope = scopeItems(l.items);
        const tableKey = l.tableNumber || 'Sin mesa';
        const prevT = tableMap.get(tableKey) ?? { loans: 0, items: 0 };
        prevT.loans += 1;
        prevT.items += itemsInScope.length;
        tableMap.set(tableKey, prevT);

        const custKey = l.custodianName || 'Sin asignar';
        custodianMap.set(custKey, (custodianMap.get(custKey) ?? 0) + 1);

        const loanInsts = new Set(
          (itemsInScope.length > 0 ? itemsInScope : [{ institution: l.institution }]).map((i) =>
            normalizeInst(i.institution)
          )
        );
        for (const instName of loanInsts) {
          const prevI = instLoansMap.get(instName) ?? { loans: 0, items: 0 };
          prevI.loans += 1;
          prevI.items += itemsInScope.filter(
            (it) => normalizeInst(it.institution) === instName
          ).length;
          instLoansMap.set(instName, prevI);
        }
      }

      const tableBars = Array.from(tableMap.entries())
        .sort((a, b) => b[1].items - a[1].items)
        .map(([table, info], idx) => ({
          label: table,
          value: info.items,
          hint: `${info.loans} prést.`,
          color: idx === 0 ? '#0F2C59' : idx === 1 ? '#B48A3E' : '#475569',
        }));

      const custodianBars = Array.from(custodianMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name, count], idx) => ({
          label: name,
          value: count,
          color: idx % 2 === 0 ? '#0F2C59' : '#B48A3E',
        }));

      const instBars = Array.from(instLoansMap.entries())
        .sort((a, b) => b[1].loans - a[1].loans)
        .map(([instName, info], idx) => ({
          label: instName,
          value: info.loans,
          hint: `${info.items} piezas`,
          color: palette[idx % palette.length],
        }));

      const returnedCount = filteredLoans.filter((l) => l.status === 'Devuelto').length;
      const returnRate =
        filteredLoans.length > 0
          ? Math.round((returnedCount / filteredLoans.length) * 100)
          : 0;

      const charts: ReportChartSpec[] = [
        {
          id: 'loans-status-donut',
          title: 'Estado Operativo de Préstamos',
          subtitle: 'Distribución de entregas en sala, devoluciones e incidencias',
          kind: 'donut',
          unitLabel: 'préstamos',
          insight:
            filteredLoans.length > 0
              ? `Tasa de devolución completa: ${returnRate}% (${returnedCount} de ${filteredLoans.length} préstamos).`
              : undefined,
          data: loanStatusData,
        },
        {
          id: 'loans-table-hbar',
          title: 'Piezas Circuladas por Mesa de Lectura',
          subtitle: 'Volumen físico movilizado según estación de consulta',
          kind: 'hbar',
          unitLabel: 'piezas',
          insight: tableBars[0]
            ? `Mayor carga en ${tableBars[0].label} con ${tableBars[0].value} piezas atendidas.`
            : undefined,
          data: tableBars,
        },
        {
          id: 'loans-custodian-vbar',
          title: 'Préstamos Gestionados por Custodio',
          subtitle: 'Distribución de carga operativa del personal en sala',
          kind: 'vbar',
          unitLabel: 'préstamos',
          insight: custodianBars[0]
            ? `Custodio con mayor volumen: ${custodianBars[0].label} (${custodianBars[0].value} préstamos).`
            : undefined,
          data: custodianBars,
        },
      ];

      if (effectiveInstitutions.length !== 1 && instBars.length > 0) {
        charts.push({
          id: 'loans-institution-hbar',
          title: 'Comparativa de Préstamos por Institución',
          subtitle: 'Distribución multi-institucional de expedientes y piezas prestadas',
          kind: 'hbar',
          unitLabel: 'préstamos',
          insight: `Institución con mayor circulación: ${instBars[0].label} (${instBars[0].value} préstamos).`,
          data: instBars,
        });
      }

      return { generatedAt, headers, rows, kpis, charts };
    }

    if (reportType === 'funds') {
      const counts = new Map<
        string,
        {
          code: string;
          title: string;
          institution: string;
          fund: string;
          category: string;
          requests: number;
        }
      >();
      for (const res of filteredReservations) {
        if (res.status === 'Cancelada') continue;
        for (const item of scopeItems(res.items)) {
          const itemInst = normalizeInst(item.institution);
          const key = `${item.referenceCode}|||${itemInst}`;
          const prev = counts.get(key);
          if (prev) {
            prev.requests += 1;
          } else {
            counts.set(key, {
              code: item.referenceCode,
              title: item.title,
              institution: itemInst,
              fund: item.fundName,
              category: item.category,
              requests: 1,
            });
          }
        }
      }
      const ranked = Array.from(counts.values()).sort((a, b) => b.requests - a.requests);
      const headers = [
        'Signatura',
        'Titulo',
        'Institucion',
        'Fondo_Documental',
        'Categoria',
        'Solicitudes',
      ];
      const rows = ranked.map((r) => [
        r.code,
        r.title,
        r.institution,
        r.fund,
        r.category,
        r.requests,
      ]);
      const totalHits = ranked.reduce((s, r) => s + r.requests, 0);
      const kpis = [
        { label: 'Signaturas distintas consultadas', value: String(ranked.length) },
        { label: 'Total solicitudes de piezas', value: String(totalHits) },
        { label: 'Fondo líder', value: ranked[0]?.fund ?? 'N/D' },
        { label: 'Turnos analizados', value: String(filteredReservations.length) },
      ];
      const fundMap = new Map<string, number>();
      const catMap = new Map<string, number>();
      const instMap = new Map<string, number>();
      for (const r of ranked) {
        fundMap.set(r.fund, (fundMap.get(r.fund) ?? 0) + r.requests);
        catMap.set(r.category, (catMap.get(r.category) ?? 0) + r.requests);
        instMap.set(r.institution, (instMap.get(r.institution) ?? 0) + r.requests);
      }

      const fundBars = Array.from(fundMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([fund, count], idx) => ({
          label: fund,
          value: count,
          hint: totalHits > 0 ? `${Math.round((count / totalHits) * 100)}%` : undefined,
          color: palette[idx % palette.length],
        }));

      const categoryDonut = Array.from(catMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([cat, count], idx) => ({
          label: cat,
          value: count,
          color: palette[idx % palette.length],
        }));

      const topSignatures = ranked.slice(0, 6).map((r, idx) => ({
        label: r.code,
        value: r.requests,
        hint: r.category,
        color: idx === 0 ? '#B48A3E' : '#0F2C59',
      }));

      const instBars = Array.from(instMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([instName, count], idx) => ({
          label: instName,
          value: count,
          hint: totalHits > 0 ? `${Math.round((count / totalHits) * 100)}%` : undefined,
          color: palette[idx % palette.length],
        }));

      const charts: ReportChartSpec[] = [
        {
          id: 'funds-demand-hbar',
          title: 'Demanda por Fondo Documental',
          subtitle: 'Solicitudes acumuladas por colección archivística',
          kind: 'hbar',
          unitLabel: 'solicitudes',
          insight: fundBars[0]
            ? `El fondo "${fundBars[0].label}" concentra el ${
                totalHits > 0 ? Math.round((fundBars[0].value / totalHits) * 100) : 0
              }% de las consultas.`
            : undefined,
          data: fundBars,
        },
        {
          id: 'funds-category-donut',
          title: 'Participación por Tipología Documental',
          subtitle: 'Proporción por tipo de soporte físico o bibliográfico',
          kind: 'donut',
          unitLabel: 'piezas',
          insight: categoryDonut[0]
            ? `Soporte predominante: ${categoryDonut[0].label} (${categoryDonut[0].value} solicitudes).`
            : undefined,
          data: categoryDonut,
        },
        {
          id: 'funds-top-vbar',
          title: 'Top 6 Signaturas Más Consultadas',
          subtitle: 'Obras y expedientes prioritarios para digitalización preventiva',
          kind: 'vbar',
          unitLabel: 'solicitudes',
          insight: ranked[0]
            ? `Pieza líder: ${ranked[0].code} — ${ranked[0].title.slice(0, 52)}.`
            : undefined,
          data: topSignatures,
        },
      ];

      if (effectiveInstitutions.length !== 1 && instBars.length > 0) {
        charts.push({
          id: 'funds-institution-hbar',
          title: 'Demanda Comparativa por Institución',
          subtitle: 'Solicitudes acumuladas en las instituciones integradas',
          kind: 'hbar',
          unitLabel: 'solicitudes',
          insight: `Institución con mayor demanda: ${instBars[0].label} (${instBars[0].value} solicitudes).`,
          data: instBars,
        });
      }

      return { generatedAt, headers, rows, kpis, charts };
    }

    if (reportType === 'inventory') {
      const headers = [
        'Registro_ID',
        'Signatura',
        'Institucion',
        'Tipo_de_Registro',
        'Sub_Fondo',
        'Coleccion_de_Libros',
        'Titulo',
        'Autores',
        'Ubicacion_Fisica',
        'Ejemplares',
      ];
      const rows = filteredInventory.map((item) => [
        item.registroId,
        item.topographicSignature,
        normalizeInst(item.institution),
        item.recordClass,
        item.subFondo || 'Sin sub-fondo',
        item.collection || '—',
        item.title,
        item.authors || 'No especificado',
        item.location || 'Por asignar',
        item.copiesCount || 1,
      ]);

      const totalCopies = filteredInventory.reduce(
        (sum, item) => sum + (item.copiesCount || 1),
        0
      );
      const distinctLocations = new Set(
        filteredInventory.map((item) => (item.location || '').trim()).filter(Boolean)
      );
      const distinctInsts = new Set(
        filteredInventory.map((item) => normalizeInst(item.institution))
      );

      const kpis = [
        { label: 'Títulos / Registros catalogados', value: String(filteredInventory.length) },
        { label: 'Total ejemplares físicos', value: String(totalCopies) },
        { label: 'Instituciones representadas', value: String(distinctInsts.size) },
        { label: 'Estanterías / Ubicaciones', value: String(distinctLocations.size) },
      ];

      const instMap = new Map<string, { titles: number; copies: number }>();
      const classMap = new Map<string, number>();
      const subFondoMap = new Map<string, number>();

      for (const item of filteredInventory) {
        const inst = normalizeInst(item.institution);
        const prevI = instMap.get(inst) ?? { titles: 0, copies: 0 };
        prevI.titles += 1;
        prevI.copies += item.copiesCount || 1;
        instMap.set(inst, prevI);

        const cls = item.recordClass || 'Sin tipo de registro';
        classMap.set(cls, (classMap.get(cls) ?? 0) + 1);

        const sub = item.subFondo || 'Sin sub-fondo';
        subFondoMap.set(sub, (subFondoMap.get(sub) ?? 0) + 1);
      }

      const instBars = Array.from(instMap.entries())
        .sort((a, b) => b[1].titles - a[1].titles)
        .map(([instName, info], idx) => ({
          label: instName,
          value: info.titles,
          hint: `${info.copies} ej.`,
          color: palette[idx % palette.length],
        }));

      const classDonut = Array.from(classMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([cls, count], idx) => ({
          label: cls,
          value: count,
          color: palette[idx % palette.length],
        }));

      const subFondoBars = Array.from(subFondoMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([sub, count], idx) => ({
          label: sub,
          value: count,
          color: palette[idx % palette.length],
        }));

      const charts: ReportChartSpec[] = [
        {
          id: 'inventory-institution-hbar',
          title: 'Distribución del Inventario por Institución',
          subtitle: 'Cantidad de registros catalogados y ejemplares físicos por sede',
          kind: 'hbar',
          unitLabel: 'registros',
          insight: instBars[0]
            ? `Mayor acervo en ${instBars[0].label} (${instBars[0].value} registros · ${instBars[0].hint}).`
            : undefined,
          data: instBars,
        },
        {
          id: 'inventory-class-donut',
          title: 'Composición por Tipo de Registro',
          subtitle: 'Proporción entre Libros, Revistas, Documentos, Fotos, Mapas y Planos',
          kind: 'donut',
          unitLabel: 'registros',
          insight: classDonut[0]
            ? `Tipo predominante: ${classDonut[0].label} (${classDonut[0].value} registros).`
            : undefined,
          data: classDonut,
        },
        {
          id: 'inventory-collection-vbar',
          title: 'Registros por Sub-Fondo',
          subtitle: 'Volumen catalogado en cada sub-fondo institucional',
          kind: 'vbar',
          unitLabel: 'registros',
          insight: subFondoBars[0]
            ? `Sub-Fondo más nutrido: ${subFondoBars[0].label} (${subFondoBars[0].value} registros).`
            : undefined,
          data: subFondoBars,
        },
      ];

      return { generatedAt, headers, rows, kpis, charts };
    }

    if (reportType === 'users') {
      const headers = [
        'Cedula',
        'Nombre',
        'Apellido',
        'Perfil',
        'Municipio',
        'Parroquia',
        'Correo',
        'Telefono',
        'Fecha_Registro',
      ];
      const rows = filteredUsers.map((u) => [
        u.cedula,
        u.firstName,
        u.lastName,
        u.profile,
        u.municipality,
        u.parish,
        u.email,
        u.phone,
        u.createdAt.slice(0, 10),
      ]);
      const munSet = new Set(filteredUsers.map((u) => u.municipality));
      const kpis = [
        { label: 'Usuarios en alcance', value: String(filteredUsers.length) },
        {
          label: 'Historiadores e Investigadores',
          value: String(
            filteredUsers.filter(
              (u) => u.profile === 'Historiador' || u.profile === 'Investigador'
            ).length
          ),
        },
        {
          label: 'Comunidad estudiantil',
          value: String(
            filteredUsers.filter((u) => u.profile.startsWith('Estudiante')).length
          ),
        },
        { label: 'Municipios representados', value: String(munSet.size) },
      ];
      const profilePalette: Array<{ profile: UserProfileType; color: string }> = [
        { profile: 'Historiador', color: '#0F2C59' },
        { profile: 'Investigador', color: '#B48A3E' },
        { profile: 'Estudiante universitario', color: '#1D4ED8' },
        { profile: 'Estudiante de secundaria', color: '#166534' },
        { profile: 'Estudiante de primaria', color: '#0E7490' },
      ];
      const profileDonut = profilePalette.map((p) => ({
        label: p.profile,
        value: filteredUsers.filter((u) => u.profile === p.profile).length,
        color: p.color,
      }));

      const munMap = new Map<
        string,
        { count: number; profiles: Map<string, number> }
      >();
      const parishPairMap = new Map<
        string,
        { municipality: string; parish: string; count: number; profiles: Map<string, number> }
      >();

      for (const u of filteredUsers) {
        const m = u.municipality || 'No especificado';
        const p = u.parish || 'No especificada';

        const munEntry = munMap.get(m) ?? {
          count: 0,
          profiles: new Map<string, number>(),
        };
        munEntry.count += 1;
        munEntry.profiles.set(u.profile, (munEntry.profiles.get(u.profile) ?? 0) + 1);
        munMap.set(m, munEntry);

        const pairKey = `${m}|||${p}`;
        const existingPair = parishPairMap.get(pairKey) ?? {
          municipality: m,
          parish: p,
          count: 0,
          profiles: new Map<string, number>(),
        };
        existingPair.count += 1;
        existingPair.profiles.set(
          u.profile,
          (existingPair.profiles.get(u.profile) ?? 0) + 1
        );
        parishPairMap.set(pairKey, existingPair);
      }

      const sortedMunicipalities = Array.from(munMap.entries()).sort(
        (a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])
      );

      const integratedRows: Array<Array<string | number>> = [];
      const integratedMeta: ReportSummaryTableRowMeta[] = [];
      const totalUsersCount = filteredUsers.length;

      for (const [munName, munInfo] of sortedMunicipalities) {
        const parishesOfMun = Array.from(parishPairMap.values())
          .filter((entry) => entry.municipality === munName)
          .sort((a, b) => b.count - a.count || a.parish.localeCompare(b.parish));

        const munTotalPct =
          totalUsersCount > 0 ? Math.round((munInfo.count / totalUsersCount) * 100) : 0;
        const munProfilesText = Array.from(munInfo.profiles.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([prof, cnt]) => `${prof} (${cnt})`)
          .join(' · ');

        integratedRows.push([
          `${munName} (${parishesOfMun.length} ${
            parishesOfMun.length === 1 ? 'parroquia' : 'parroquias'
          })`,
          '',
          munInfo.count,
          `${munTotalPct}% del total`,
          munProfilesText,
        ]);
        integratedMeta.push({
          isGroupHeader: true,
          barRatio: totalUsersCount > 0 ? munInfo.count / totalUsersCount : 0,
          barColor: '#0F2C59',
        });

        for (const pEntry of parishesOfMun) {
          const pctInMun =
            munInfo.count > 0 ? Math.round((pEntry.count / munInfo.count) * 100) : 0;
          const pctInTotal =
            totalUsersCount > 0
              ? Math.round((pEntry.count / totalUsersCount) * 100)
              : 0;
          const parishProfilesText = Array.from(pEntry.profiles.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([prof, cnt]) => `${prof} (${cnt})`)
            .join(' · ');

          integratedRows.push([
            `   » ${pEntry.parish}`,
            '',
            pEntry.count,
            `${pctInMun}% mun. · ${pctInTotal}% total`,
            parishProfilesText,
          ]);
          integratedMeta.push({
            isGroupHeader: false,
            barRatio: munInfo.count > 0 ? pEntry.count / munInfo.count : 0,
            barColor: '#B48A3E',
          });
        }
      }

      const charts: ReportChartSpec[] = [
        {
          id: 'users-profile-donut',
          title: 'Segmentación por Perfil Académico',
          subtitle:
            effectiveInstitutions.length > 0
              ? `Investigadores con actividad en: ${institutionsSummaryLabel}`
              : 'Composición de usuarios según nivel o línea de investigación',
          kind: 'donut',
          unitLabel: 'usuarios',
          insight: profileDonut.some((p) => p.value > 0)
            ? `Perfil mayoritario: ${
                [...profileDonut].sort((a, b) => b.value - a.value)[0]?.label ?? 'N/D'
              }.`
            : undefined,
          data: profileDonut,
        },
      ];

      const supplementaryTables: ReportSummaryTable[] = [
        {
          id: 'users-integrated-geo-table',
          title: 'Distribución Geográfica Integrada: Municipios y Parroquias',
          subtitle:
            'Tabla jerárquica unificada que muestra cada municipio junto a sus parroquias, con barra proporcional, cantidad de usuarios, porcentaje y perfiles académicos.',
          legend: [
            {
              label: 'Municipio (% sobre total general)',
              color: '#0F2C59',
            },
            {
              label: 'Parroquia (% dentro de su municipio)',
              color: '#B48A3E',
            },
          ],
          headers: [
            'Municipio / Parroquia',
            'Distribución (Barra)',
            'Cantidad',
            'Porcentaje',
            'Perfiles Registrados',
          ],
          barColumnIndex: 1,
          rows: integratedRows,
          rowMeta: integratedMeta,
        },
      ];

      return { generatedAt, headers, rows, kpis, charts, supplementaryTables };
    }

    if (reportType === 'blog') {
      const headers = [
        'Folio_Blog',
        'Edicion',
        'Linea_Tematica',
        'Titulo',
        'Autor',
        'Estado',
        'Etiquetas',
        'Fuentes_Citadas',
      ];
      const rows = blogPosts.map((b) => [
        b.doiOrFolio,
        b.edition,
        b.type,
        b.title,
        b.author.name,
        b.status,
        b.tags.join(' | '),
        b.sources.length,
      ]);
      const kpis = [
        { label: 'Artículos totales', value: String(blogPosts.length) },
        {
          label: 'Artículos publicados',
          value: String(blogPosts.filter((b) => b.status === 'Publicado').length),
        },
        {
          label: 'Borradores / Revisión',
          value: String(blogPosts.filter((b) => b.status !== 'Publicado').length),
        },
        {
          label: 'Fuentes citadas totales',
          value: String(blogPosts.reduce((s, b) => s + b.sources.length, 0)),
        },
      ];
      const blogStatusDonut = [
        {
          label: 'Publicado',
          value: blogPosts.filter((b) => b.status === 'Publicado').length,
          color: '#166534',
        },
        {
          label: 'En revisión',
          value: blogPosts.filter((b) => b.status === 'En revisión').length,
          color: '#D97706',
        },
        {
          label: 'Borrador',
          value: blogPosts.filter((b) => b.status === 'Borrador').length,
          color: '#475569',
        },
      ];

      const typeMap = new Map<string, { articles: number; sources: number }>();
      for (const b of blogPosts) {
        const key = b.type || 'General';
        const prev = typeMap.get(key) ?? { articles: 0, sources: 0 };
        prev.articles += 1;
        prev.sources += b.sources.length;
        typeMap.set(key, prev);
      }
      const typePalette = ['#0F2C59', '#B48A3E', '#1D4ED8', '#0E7490', '#166534'];
      const typeBars = Array.from(typeMap.entries())
        .sort((a, b) => b[1].articles - a[1].articles)
        .map(([type, info], idx) => ({
          label: type,
          value: info.articles,
          hint: `${info.sources} fuentes`,
          color: typePalette[idx % typePalette.length],
        }));

      const totalSources = blogPosts.reduce((s, b) => s + b.sources.length, 0);
      const avgSources =
        blogPosts.length > 0 ? (totalSources / blogPosts.length).toFixed(1) : '0.0';

      const charts: ReportChartSpec[] = [
        {
          id: 'blog-status-donut',
          title: 'Estado Editorial del Blog',
          subtitle: 'Distribución entre publicaciones activas, revisión y borradores',
          kind: 'donut',
          unitLabel: 'artículos',
          insight: `Promedio de rigor documental: ${avgSources} fuentes primarias/bibliográficas por artículo.`,
          data: blogStatusDonut,
        },
        {
          id: 'blog-type-hbar',
          title: 'Artículos por Línea Temática',
          subtitle: 'Cobertura divulgativa y respaldo de fuentes citadas',
          kind: 'hbar',
          unitLabel: 'artículos',
          insight: typeBars[0]
            ? `Línea más prolífica: ${typeBars[0].label} (${typeBars[0].value} artículos · ${typeBars[0].hint}).`
            : undefined,
          data: typeBars,
        },
      ];

      return { generatedAt, headers, rows, kpis, charts };
    }

    if (reportType === 'press') {
      const headers = [
        'Folio_Prensa',
        'Edicion',
        'Categoria_Prensa_Evento',
        'Titulo',
        'Voceria_Redaccion',
        'Fecha_Publicacion',
        'Estado',
        'Destacado',
        'Etiquetas',
        'Fuentes_Citadas',
      ];
      const rows = pressPosts.map((p) => [
        p.doiOrFolio,
        p.edition,
        p.type,
        p.title,
        p.author.name,
        p.date,
        p.status,
        p.isFeatured ? 'Sí' : 'No',
        p.tags.join(' | '),
        p.sources.length,
      ]);

      const publishedCount = pressPosts.filter((p) => p.status === 'Publicado').length;
      const inReviewCount = pressPosts.filter((p) => p.status === 'En revisión').length;
      const draftCount = pressPosts.filter((p) => p.status === 'Borrador').length;
      const featuredCount = pressPosts.filter(
        (p) => p.status === 'Publicado' && p.isFeatured
      ).length;
      const totalSources = pressPosts.reduce((s, p) => s + p.sources.length, 0);
      const publicationRate =
        pressPosts.length > 0
          ? Math.round((publishedCount / pressPosts.length) * 100)
          : 0;

      const catMap = new Map<
        string,
        { total: number; published: number; sources: number; authors: Set<string> }
      >();
      const authorMap = new Map<string, { total: number; published: number }>();

      for (const p of pressPosts) {
        const catKey = (p.type || '').trim() || 'General';
        const prevCat = catMap.get(catKey) ?? {
          total: 0,
          published: 0,
          sources: 0,
          authors: new Set<string>(),
        };
        prevCat.total += 1;
        if (p.status === 'Publicado') prevCat.published += 1;
        prevCat.sources += p.sources.length;
        if (p.author?.name) prevCat.authors.add(p.author.name);
        catMap.set(catKey, prevCat);

        const authKey = (p.author?.name || '').trim() || 'Prensa AHEZ';
        const prevAuth = authorMap.get(authKey) ?? { total: 0, published: 0 };
        prevAuth.total += 1;
        if (p.status === 'Publicado') prevAuth.published += 1;
        authorMap.set(authKey, prevAuth);
      }

      const kpis = [
        { label: 'Notas y eventos totales', value: String(pressPosts.length) },
        {
          label: 'Publicados en portal',
          value: `${publishedCount} (${publicationRate}%)`,
        },
        {
          label: 'En revisión / Borrador',
          value: String(inReviewCount + draftCount),
        },
        {
          label: 'Vocerías activas / Fuentes',
          value: `${authorMap.size} voc. · ${totalSources} f.`,
        },
      ];

      const pressStatusDonut = [
        { label: 'Publicado', value: publishedCount, color: '#166534' },
        { label: 'En revisión', value: inReviewCount, color: '#D97706' },
        { label: 'Borrador', value: draftCount, color: '#475569' },
      ];

      const sortedCategories = Array.from(catMap.entries()).sort(
        (a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], 'es')
      );
      const categoryBars = sortedCategories.map(([cat, info], idx) => ({
        label: cat,
        value: info.total,
        hint: `${info.published} pub.`,
        color: palette[idx % palette.length],
      }));

      const sortedAuthors = Array.from(authorMap.entries()).sort(
        (a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], 'es')
      );
      const authorBars = sortedAuthors.map(([author, info], idx) => ({
        label: author,
        value: info.total,
        hint: `${info.published} pub.`,
        color: idx % 2 === 0 ? '#0F2C59' : '#B48A3E',
      }));

      const charts: ReportChartSpec[] = [
        {
          id: 'press-status-donut',
          title: 'Estado Editorial de Prensa y Eventos',
          subtitle: 'Proporción de notas y eventos publicados, en revisión y en borrador',
          kind: 'donut',
          unitLabel: 'publicaciones',
          insight: `Tasa de publicación: ${publicationRate}% (${featuredCount} destacada(s) en portada).`,
          data: pressStatusDonut,
        },
        {
          id: 'press-category-hbar',
          title: 'Cobertura por Categoría de Prensa / Evento',
          subtitle: 'Distribución de notas, comunicados, exposiciones y convocatorias',
          kind: 'hbar',
          unitLabel: 'notas/eventos',
          insight: categoryBars[0]
            ? `Categoría de mayor cobertura: ${categoryBars[0].label} (${categoryBars[0].value} registros · ${categoryBars[0].hint}).`
            : undefined,
          data: categoryBars,
        },
        {
          id: 'press-author-vbar',
          title: 'Producción por Vocería / Redacción',
          subtitle: 'Participación editorial de periodistas, voceros y coordinaciones',
          kind: 'vbar',
          unitLabel: 'notas/eventos',
          insight: authorBars[0]
            ? `Vocería con mayor producción: ${authorBars[0].label} (${authorBars[0].value} registros).`
            : undefined,
          data: authorBars,
        },
      ];

      const maxCatCount = sortedCategories[0]?.[1].total || 1;
      const summaryRows: Array<Array<string | number>> = sortedCategories.map(
        ([cat, info]) => {
          const sharePct =
            pressPosts.length > 0
              ? Math.round((info.total / pressPosts.length) * 100)
              : 0;
          return [
            cat,
            '',
            info.total,
            `${info.published} (${sharePct}% del total)`,
            Array.from(info.authors).join(' · ') || 'Prensa AHEZ',
          ];
        }
      );
      const summaryMeta: ReportSummaryTableRowMeta[] = sortedCategories.map(
        ([, info]) => ({
          isGroupHeader: false,
          barRatio: maxCatCount > 0 ? info.total / maxCatCount : 0,
          barColor: '#0F2C59',
        })
      );

      const supplementaryTables: ReportSummaryTable[] = [
        {
          id: 'press-coverage-summary-table',
          title: 'Resumen de Cobertura por Categoría de Prensa y Eventos',
          subtitle:
            'Volumen producido, publicaciones activas en portal y vocerías participantes por categoría editorial.',
          headers: [
            'Categoría de Prensa / Evento',
            'Distribución (Barra)',
            'Total Notas',
            'Publicadas (% Total)',
            'Vocerías Participantes',
          ],
          barColumnIndex: 1,
          rows: summaryRows,
          rowMeta: summaryMeta,
        },
      ];

      return { generatedAt, headers, rows, kpis, charts, supplementaryTables };
    }

    // Default: 'general'
    const headers = [
      'Codigo_Reserva',
      'Fecha',
      'Hora',
      'Estado',
      'Investigador',
      'Cedula',
      'Perfil',
      'Municipio',
      'Instituciones',
      'Piezas',
      'Signaturas',
    ];
    const rows = filteredReservations.map((r) => {
      const itemsInScope = scopeItems(r.items);
      return [
        r.reservationCode,
        r.date,
        r.timeSlot,
        r.status,
        r.visitorName,
        r.visitorIdNumber,
        r.userProfile ?? 'No especificado',
        r.municipality ?? 'Maracaibo',
        Array.from(
          new Set(itemsInScope.map((i) => normalizeInst(i.institution)))
        ).join(' | '),
        itemsInScope.length,
        itemsInScope.map((i) => i.referenceCode).join(' | '),
      ];
    });
    const totalRequestedItems = filteredReservations.reduce(
      (sum, r) => sum + scopeItems(r.items).length,
      0
    );
    const kpis = [
      { label: 'Turnos en período', value: String(filteredReservations.length) },
      {
        label: 'Atendidos / Completados',
        value: String(
          filteredReservations.filter((r) => r.status === 'Completada').length
        ),
      },
      {
        label: 'Piezas solicitadas',
        value: String(totalRequestedItems),
      },
      {
        label: 'Préstamos registrados',
        value: String(filteredLoans.length),
      },
    ];
    const statusDonut = [
      {
        label: 'Completada',
        value: filteredReservations.filter((r) => r.status === 'Completada').length,
        color: '#166534',
      },
      {
        label: 'Confirmada',
        value: filteredReservations.filter((r) => r.status === 'Confirmada').length,
        color: '#0F2C59',
      },
      {
        label: 'En sala',
        value: filteredReservations.filter((r) => r.status === 'En sala').length,
        color: '#1D4ED8',
      },
      {
        label: 'Pendiente',
        value: filteredReservations.filter((r) => r.status === 'Pendiente').length,
        color: '#D97706',
      },
      {
        label: 'Cancelada',
        value: filteredReservations.filter((r) => r.status === 'Cancelada').length,
        color: '#991B1B',
      },
    ];

    const slotMap = new Map<string, number>();
    const profileMap = new Map<string, number>();
    const instRequestsMap = new Map<string, { turns: number; pieces: number }>();

    for (const r of filteredReservations) {
      const slot = r.timeSlot || 'Sin horario';
      slotMap.set(slot, (slotMap.get(slot) ?? 0) + 1);
      const prof = r.userProfile ?? 'No especificado';
      profileMap.set(prof, (profileMap.get(prof) ?? 0) + 1);

      const itemsInScope = scopeItems(r.items);
      const instsInTurn = new Set(itemsInScope.map((it) => normalizeInst(it.institution)));
      for (const instName of instsInTurn) {
        const prev = instRequestsMap.get(instName) ?? { turns: 0, pieces: 0 };
        prev.turns += 1;
        prev.pieces += itemsInScope.filter(
          (it) => normalizeInst(it.institution) === instName
        ).length;
        instRequestsMap.set(instName, prev);
      }
    }

    const slotBars = Array.from(slotMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([slot, count]) => ({
        label: slot,
        value: count,
        color: '#0F2C59',
      }));

    const peakSlot = [...slotBars].sort((a, b) => b.value - a.value)[0];
    const profileBars = Array.from(profileMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([profile, count], idx) => ({
        label: profile,
        value: count,
        hint:
          filteredReservations.length > 0
            ? `${Math.round((count / filteredReservations.length) * 100)}%`
            : undefined,
        color: palette[idx % palette.length],
      }));

    const instBars = Array.from(instRequestsMap.entries())
      .sort((a, b) => b[1].pieces - a[1].pieces)
      .map(([instName, info], idx) => ({
        label: instName,
        value: info.pieces,
        hint: `${info.turns} turnos`,
        color: palette[idx % palette.length],
      }));

    const completedOrActive = filteredReservations.filter(
      (r) => r.status !== 'Cancelada'
    ).length;
    const effectiveRate =
      filteredReservations.length > 0
        ? Math.round((completedOrActive / filteredReservations.length) * 100)
        : 0;

    const charts: ReportChartSpec[] = [
      {
        id: 'general-status-donut',
        title: 'Distribución de Turnos por Estado',
        subtitle: 'Seguimiento operativo desde solicitud hasta cierre en sala',
        kind: 'donut',
        unitLabel: 'turnos',
        insight:
          filteredReservations.length > 0
            ? `Efectividad no cancelada: ${effectiveRate}% de las solicitudes del período.`
            : undefined,
        data: statusDonut,
      },
      {
        id: 'general-timeslot-vbar',
        title: 'Demanda por Franja Horaria',
        subtitle: 'Concentración de turnos según bloque del calendario de atención',
        kind: 'vbar',
        unitLabel: 'turnos',
        insight: peakSlot
          ? `Franja pico: ${peakSlot.label} con ${peakSlot.value} reservaciones registradas.`
          : undefined,
        data: slotBars,
      },
      {
        id: 'general-profile-hbar',
        title: 'Participación por Perfil de Usuario',
        subtitle: 'Segmentación académica de investigadores atendidos en el período',
        kind: 'hbar',
        unitLabel: 'turnos',
        insight: profileBars[0]
          ? `Segmento principal: ${profileBars[0].label} (${profileBars[0].hint ?? '0%'}).`
          : undefined,
        data: profileBars,
      },
    ];

    if (effectiveInstitutions.length !== 1 && instBars.length > 0) {
      charts.push({
        id: 'general-institution-hbar',
        title: 'Piezas Solicitadas por Institución',
        subtitle: 'Consolidado comparativo multi-institucional de consultas',
        kind: 'hbar',
        unitLabel: 'piezas',
        insight: `Institución con mayor demanda: ${instBars[0].label} (${instBars[0].value} piezas · ${instBars[0].hint}).`,
        data: instBars,
      });
    }

    return { generatedAt, headers, rows, kpis, charts };
  }, [
    reportType,
    filteredReservations,
    filteredLoans,
    filteredInventory,
    filteredUsers,
    blogPosts,
    pressPosts,
    effectiveInstitutions,
    effectiveInstitutionSet,
    matchesSelectedInstitution,
    institutionsSummaryLabel,
  ]);

  const handleDownloadCsv = () => {
    if (!canExportDelete) return;
    const csvLines = [
      reportPayload.headers.join(','),
      ...reportPayload.rows.map((row) => row.map(escapeCsvCell).join(',')),
    ];
    triggerFileDownload(
      `informe_${reportType}_ahez_${new Date().toISOString().slice(0, 10)}.csv`,
      '\uFEFF' + csvLines.join('\n'),
      'text/csv;charset=utf-8;'
    );
  };

  const handleDownloadJson = () => {
    if (!canExportDelete) return;
    const doc = {
      institution: systemConfig.institutionName,
      reportType,
      title: reportTitle,
      filters: {
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        statusFilter,
        profileFilter,
        institutions:
          effectiveInstitutions.length === 0 ? 'Todas' : effectiveInstitutions,
      },
      generatedAt: reportPayload.generatedAt,
      kpis: includeKpis ? reportPayload.kpis : undefined,
      summaryTables:
        (includeCharts || includeTable) && reportPayload.supplementaryTables?.length
          ? reportPayload.supplementaryTables
          : undefined,
      columns: reportPayload.headers,
      rows: includeTable ? reportPayload.rows : undefined,
      note: signerNote,
      platformCredits:
        'Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)',
    };
    triggerFileDownload(
      `informe_${reportType}_ahez_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(doc, null, 2),
      'application/json;charset=utf-8;'
    );
  };

  const handleOpenPdfPreview = () => {
    if (!canExportDelete) return;
    const activeReportMeta = REPORT_TYPES.find((t) => t.id === reportType);
    const filterParts: string[] = [];
    if (dateFrom || dateTo) {
      filterParts.push(`Período: ${dateFrom || 'Inicio'} a ${dateTo || 'Actual'}`);
    }
    filterParts.push(
      `Instituciones (${
        effectiveInstitutions.length === 0 ? 'Todas' : effectiveInstitutions.length
      }): ${institutionsSummaryLabel}`
    );
    if (statusFilter !== 'Todos') {
      filterParts.push(`Estado: ${statusFilter}`);
    }
    if (profileFilter !== 'Todos') {
      filterParts.push(`Perfil: ${profileFilter}`);
    }

    const generated = generateReportPdf({
      institutionName: systemConfig.institutionName,
      reportTitle,
      reportTypeLabel: activeReportMeta?.label ?? reportTitle,
      reportType,
      generatedAt: reportPayload.generatedAt,
      filtersSummary: filterParts.join(' · '),
      includeKpis,
      kpis: reportPayload.kpis,
      includeCharts,
      charts: reportPayload.charts,
      supplementaryTables: reportPayload.supplementaryTables,
      includeTable,
      headers: reportPayload.headers,
      rows: reportPayload.rows,
      signerNote,
    });
    setPreviewPdfTitle(reportTitle);
    setPreviewPdf(generated);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation between Management Reports and QR Label Reports */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-1.5 inline-flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setActiveSection('management')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'management'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>Informes de Gestión</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('qr')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'qr'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>Reporte y Etiquetas QR</span>
            <span
              className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                activeSection === 'qr'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F1F5F9] text-[#0F2C59]'
              }`}
            >
              {filteredInventory.length}
            </span>
          </button>
        </div>

        <p className="text-xs text-[#4A5568]">
          {activeSection === 'qr'
            ? 'Planillas imprimibles para rotular libros, auditar estanterías y agilizar Préstamos en Sala'
            : 'Reportes estadísticos, de inventario y demográficos para 1, varias o todas las instituciones'}
        </p>
      </div>

      {activeSection === 'qr' ? (
        <AdminQrReportPanel
          inventory={inventory}
          systemConfig={systemConfig}
          currentUserInstitution={currentUserInstitution}
          hasGlobalInstitutionAccess={hasGlobalInstitutionAccess}
          canExportDelete={canExportDelete}
          onOpenPdfPreview={(pdf, title) => {
            setPreviewPdfTitle(title);
            setPreviewPdf(pdf);
          }}
        />
      ) : (
        <>
          {/* Report Configurator */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                  Generador Configurable de Informes de Gestión
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                  Seleccione el tipo de reporte, integre datos de una, varias o todas las instituciones autorizadas y descargue en CSV, JSON o PDF.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canExportDelete ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Descargar CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Descargar JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenPdfPreview}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                      <span>Imprimir / PDF</span>
                    </button>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Descarga y exportación restringida por rol</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Tipo de informe institucional
                </label>
                <select
                  value={reportType}
                  onChange={(e) => {
                    const nextType = e.target.value as ReportType;
                    setReportType(nextType);
                    const found = REPORT_TYPES.find((t) => t.id === nextType);
                    if (found) setReportTitle(found.label);
                  }}
                  className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  {REPORT_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Fecha desde
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Fecha hasta
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Título del encabezado del informe
                </label>
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Filtrar estado de reserva
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'Todos' | ReservationStatus)
                  }
                  className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  <option value="Todos">Todos</option>
                  <option value="Pendiente">Pendiente</option>
                  <option value="Confirmada">Confirmada</option>
                  <option value="En sala">En sala</option>
                  <option value="Completada">Completada</option>
                  <option value="Cancelada">Cancelada</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                  Filtrar perfil de usuario
                </label>
                <select
                  value={profileFilter}
                  onChange={(e) =>
                    setProfileFilter(e.target.value as 'Todos' | UserProfileType)
                  }
                  className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                >
                  <option value="Todos">Todos</option>
                  <option value="Historiador">Historiador</option>
                  <option value="Investigador">Investigador</option>
                  <option value="Estudiante universitario">Estudiante universitario</option>
                  <option value="Estudiante de secundaria">Estudiante de secundaria</option>
                  <option value="Estudiante de primaria">Estudiante de primaria</option>
                </select>
              </div>

              <div className="md:col-span-2 lg:col-span-4">
                <InstitutionMultiSelect
                  id="reports-institution-multi-select"
                  label="Instituciones incluidas en el informe"
                  helperText="Seleccione 1, varias o todas las instituciones"
                  options={institutionOptions}
                  selectedInstitutions={selectedInstitutions}
                  onChange={setSelectedInstitutions}
                  hasGlobalAccess={hasGlobalInstitutionAccess}
                  lockedInstitution={lockedInstitution}
                  allLabel="Todas las instituciones"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs sm:text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeKpis}
                  onChange={(e) => setIncludeKpis(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <span>Incluir resumen de indicadores (KPIs)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCharts}
                  onChange={(e) => setIncludeCharts(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <span>Incluir gráficos analíticos</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTable}
                  onChange={(e) => setIncludeTable(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                />
                <span>Incluir tabla de registros detallados</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1A1A1A] mb-1.5">
                Nota de cierre / pie institucional
              </label>
              <input
                type="text"
                value={signerNote}
                onChange={(e) => setSignerNote(e.target.value)}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
              />
            </div>
          </div>

          {/* Live Preview Sheet */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8 space-y-6">
            <div className="pb-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  {systemConfig.institutionName} · Reporte Oficial
                </p>
                <h3 className="mt-1 font-serif text-2xl font-semibold text-[#1A1A1A]">
                  {reportTitle}
                </h3>
                <p className="mt-1 text-xs text-[#4A5568]">
                  Alcance: <strong className="text-[#0F2C59]">{institutionsSummaryLabel}</strong>
                </p>
                <p className="mt-0.5 text-xs text-[#4A5568] font-mono tabular-nums">
                  Generado: {reportPayload.generatedAt.slice(0, 16).replace('T', ' ')} UTC ·
                  Registros: {reportPayload.rows.length}
                </p>
              </div>
              <div className="text-xs text-[#4A5568] sm:text-right print:hidden">
                <span className="inline-flex items-center gap-1.5 text-[#0F2C59] font-medium">
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vista previa en tiempo real</span>
                </span>
              </div>
            </div>

            {includeKpis && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {reportPayload.kpis.map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4"
                  >
                    <p className="text-xs text-[#4A5568]">{kpi.label}</p>
                    <p className="mt-1 font-mono text-xl font-semibold text-[#0F2C59] tabular-nums">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {includeCharts && <ReportChartsSection charts={reportPayload.charts} />}

            {includeCharts &&
              reportPayload.supplementaryTables &&
              reportPayload.supplementaryTables.map((summaryTable) => (
                <div
                  key={summaryTable.id}
                  className="border border-[#E2E8F0] rounded-md overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#F9F9F7] border-b border-[#E2E8F0] space-y-1.5">
                    <h4 className="font-serif text-base font-semibold text-[#0F2C59]">
                      {summaryTable.title}
                    </h4>
                    {summaryTable.subtitle && (
                      <p className="text-xs text-[#4A5568]">{summaryTable.subtitle}</p>
                    )}
                    {summaryTable.legend && summaryTable.legend.length > 0 && (
                      <div className="flex flex-wrap items-center gap-4 pt-1">
                        {summaryTable.legend.map((entry) => (
                          <span
                            key={entry.label}
                            className="inline-flex items-center gap-1.5 text-[11px] text-[#4A5568]"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: entry.color }}
                              aria-hidden="true"
                            />
                            <span>{entry.label}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#0F2C59] text-[11px] font-semibold uppercase tracking-wider text-white">
                          {summaryTable.headers.map((col) => (
                            <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] text-xs">
                        {summaryTable.rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={summaryTable.headers.length}
                              className="py-6 text-center text-[#4A5568]"
                            >
                              Sin datos disponibles para el criterio seleccionado.
                            </td>
                          </tr>
                        ) : (
                          summaryTable.rows.map((row, idx) => {
                            const meta = summaryTable.rowMeta?.[idx];
                            const isGroup = Boolean(meta?.isGroupHeader);
                            return (
                              <tr
                                key={idx}
                                className={
                                  isGroup
                                    ? 'bg-[#EFF6FF]/75 hover:bg-[#EFF6FF]'
                                    : 'bg-white hover:bg-[#F9F9F7]'
                                }
                              >
                                {row.map((cell, cIdx) => {
                                  if (cIdx === summaryTable.barColumnIndex && meta) {
                                    const pctWidth = Math.max(
                                      0,
                                      Math.min(100, Math.round((meta.barRatio ?? 0) * 100))
                                    );
                                    return (
                                      <td key={cIdx} className="py-2 px-3 min-w-[160px]">
                                        <div className="h-2.5 w-full bg-[#E2E8F0] rounded overflow-hidden">
                                          <div
                                            className="h-full rounded transition-all duration-300"
                                            style={{
                                              width: `${
                                                pctWidth > 0 ? Math.max(4, pctWidth) : 0
                                              }%`,
                                              backgroundColor: meta.barColor || '#0F2C59',
                                            }}
                                          />
                                        </div>
                                      </td>
                                    );
                                  }

                                  return (
                                    <td
                                      key={cIdx}
                                      className={`py-2 px-3 ${
                                        cIdx === 0
                                          ? isGroup
                                            ? 'font-semibold text-[#0F2C59] whitespace-nowrap'
                                            : 'pl-6 text-[#1A1A1A] whitespace-nowrap'
                                          : cIdx === 2 || cIdx === 3
                                            ? `font-mono tabular-nums whitespace-nowrap ${
                                                isGroup
                                                  ? 'font-semibold text-[#0F2C59]'
                                                  : 'text-[#1A1A1A]'
                                              }`
                                            : 'text-[#4A5568]'
                                      }`}
                                    >
                                      {String(cell)}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

            {includeTable && (
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                      {reportPayload.headers.map((col) => (
                        <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                          {col.replace(/_/g, ' ')}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs">
                    {reportPayload.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={reportPayload.headers.length}
                          className="py-8 text-center text-[#4A5568]"
                        >
                          Sin registros para el criterio seleccionado.
                        </td>
                      </tr>
                    ) : (
                      reportPayload.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#F9F9F7]">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="py-2 px-3 text-[#1A1A1A] max-w-xs truncate"
                            >
                              {String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4A5568]">
              <p>{signerNote}</p>
              <p className="text-[11px] text-[#64748B] shrink-0">
                Diseño y desarrollo de la plataforma:{' '}
                <a
                  href="mailto:edgarmorales.asistente@gmail.com"
                  className="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-2"
                >
                  Lcdo. Edgar Morales
                </a>
              </p>
            </div>
          </div>
        </>
      )}

      <ReportPdfPreviewModal
        pdf={previewPdf}
        reportTitle={previewPdfTitle || reportTitle}
        onClose={() => setPreviewPdf(null)}
      />
    </div>
  );
}
