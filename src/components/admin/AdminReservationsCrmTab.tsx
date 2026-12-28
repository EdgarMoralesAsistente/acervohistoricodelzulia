import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FileSpreadsheet,
  ListFilter,
  Lock,
  Mail,
  MessageCircle,
  Search,
  ShieldAlert,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AvailabilityConfig,
  GuidedTourRecord,
  MessageTemplate,
  MessageTemplateChannel,
  ReadingRoomLoan,
  ReadingRoomReservation,
  ReservationStatus,
  StaffAccount,
  UserProfileType,
} from '../../types/archive';
import { AdminGuidedToursPanel } from './AdminGuidedToursPanel';
import { ReservationMessageModal } from './ReservationMessageModal';

interface AdminReservationsCrmTabProps {
  reservations: ReadingRoomReservation[];
  loans: ReadingRoomLoan[];
  availability: AvailabilityConfig | null;
  staffAccounts: StaffAccount[];
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  configuredInstitutions?: string[];
  canViewReservations?: boolean;
  canViewLoans?: boolean;
  canCreateLoan?: boolean;
  canCreateEdit?: boolean;
  canApproveManage?: boolean;
  canDeleteExport?: boolean;
  canViewGuidedTours?: boolean;
  canCreateEditGuidedTours?: boolean;
  canApproveManageGuidedTours?: boolean;
  canDeleteExportGuidedTours?: boolean;
  onUpdateReservation: (
    id: string,
    payload: {
      status?: ReservationStatus;
      internalNotes?: string;
      assignedArchivist?: string;
    }
  ) => Promise<void>;
  onDeleteReservation?: (id: string) => Promise<void>;
  onCreateLoanFromReservation: (reservation: ReadingRoomReservation) => Promise<void>;
  onOpenLoanById: (loanId: string) => void;
  messageTemplates?: MessageTemplate[];
  institutionName?: string;
  institutionCity?: string;
  institutionAddress?: string;
  institutionPhone?: string;
  institutionEmail?: string;
  onSendReservationEmail?: (
    reservationId: string,
    payload: { subject: string; messageBody: string }
  ) => Promise<{ ok: boolean; message: string }>;
  guidedTours?: GuidedTourRecord[];
  onCreateGuidedTour?: (
    payload: Partial<GuidedTourRecord>
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdateGuidedTour?: (
    id: string,
    payload: Partial<GuidedTourRecord>
  ) => Promise<{ ok: boolean; message?: string }>;
  onDeleteGuidedTour?: (id: string) => Promise<void>;
  onSendGuidedTourEmail?: (
    id: string,
    payload: { subject: string; messageBody: string }
  ) => Promise<{ ok: boolean; message: string }>;
}

type CrmViewMode = 'table' | 'kanban' | 'calendar';

const STATUS_LIST: ReservationStatus[] = [
  'Pendiente',
  'Confirmada',
  'En sala',
  'Completada',
  'Cancelada',
];

const PROFILE_FILTERS: Array<'Todos' | UserProfileType> = [
  'Todos',
  'Historiador',
  'Investigador',
  'Estudiante universitario',
  'Estudiante de secundaria',
  'Estudiante de primaria',
];

const FUND_FILTERS = [
  'Todos',
  'Archivo Histórico',
  'Biblioteca de Temas Zulianos',
  'Hemeroteca y Gacetas Oficiales',
  'Preservación y Digitalización',
];

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getStatusClasses(status: ReservationStatus): string {
  switch (status) {
    case 'Confirmada':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'En sala':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Pendiente':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Completada':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
    case 'Cancelada':
      return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
  }
}

const DEFAULT_FALLBACK_INSTITUTION = 'Acervo Histórico';

function getReservationInstitution(res: ReadingRoomReservation): string {
  if (res.institution && res.institution !== 'Todas las instituciones') {
    return res.institution.trim() || DEFAULT_FALLBACK_INSTITUTION;
  }
  return (res.items[0]?.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminReservationsCrmTab({
  reservations,
  loans,
  availability,
  staffAccounts,
  currentUserInstitution = DEFAULT_FALLBACK_INSTITUTION,
  hasGlobalInstitutionAccess = true,
  configuredInstitutions = [],
  canViewReservations = true,
  canViewLoans = true,
  canCreateLoan = true,
  canCreateEdit = true,
  canApproveManage = true,
  canDeleteExport = true,
  canViewGuidedTours = true,
  canCreateEditGuidedTours,
  canApproveManageGuidedTours,
  canDeleteExportGuidedTours,
  onUpdateReservation,
  onDeleteReservation,
  onCreateLoanFromReservation,
  onOpenLoanById,
  messageTemplates = [],
  institutionName = 'Acervo Histórico del Estado Zulia',
  institutionCity,
  institutionAddress,
  institutionPhone,
  institutionEmail,
  onSendReservationEmail,
  guidedTours = [],
  onCreateGuidedTour,
  onUpdateGuidedTour,
  onDeleteGuidedTour,
  onSendGuidedTourEmail,
}: AdminReservationsCrmTabProps) {
  const effectiveCanCreateEditTours = canCreateEditGuidedTours ?? canCreateEdit;
  const effectiveCanApproveManageTours = canApproveManageGuidedTours ?? canApproveManage;
  const effectiveCanDeleteExportTours = canDeleteExportGuidedTours ?? canDeleteExport;

  const [crmSection, setCrmSection] = useState<'books' | 'tours'>(() =>
    canViewReservations ? 'books' : canViewGuidedTours ? 'tours' : 'books'
  );

  useEffect(() => {
    if (crmSection === 'books' && !canViewReservations && canViewGuidedTours) {
      setCrmSection('tours');
    } else if (crmSection === 'tours' && !canViewGuidedTours && canViewReservations) {
      setCrmSection('books');
    }
  }, [crmSection, canViewReservations, canViewGuidedTours]);
  const [viewMode, setViewMode] = useState<CrmViewMode>('table');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | ReservationStatus>('Todas');
  const [profileFilter, setProfileFilter] = useState<'Todos' | UserProfileType>('Todos');
  const [fundFilter, setFundFilter] = useState<string>('Todos');
  const [institutionFilter, setInstitutionFilter] = useState<string>('Todas');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(reservations[0]?.id ?? '');
  const [messageModalTarget, setMessageModalTarget] = useState<{
    reservation: ReadingRoomReservation;
    channel: MessageTemplateChannel;
  } | null>(null);

  // Calendar view state
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(
    () => {
      const now = new Date();
      return { year: now.getFullYear(), month: now.getMonth() };
    }
  );
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Drawer editable CRM notes
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [archivistDraft, setArchivistDraft] = useState<string>('');
  const [savingNotes, setSavingNotes] = useState<boolean>(false);
  const [confirmDeleteResId, setConfirmDeleteResId] = useState<string | null>(null);
  const [deletingReservation, setDeletingReservation] = useState<boolean>(false);

  const normalizedLockedInst = useMemo(() => {
    if (hasGlobalInstitutionAccess) return '';
    return currentUserInstitution && currentUserInstitution !== 'Todas las instituciones'
      ? currentUserInstitution
      : DEFAULT_FALLBACK_INSTITUTION;
  }, [hasGlobalInstitutionAccess, currentUserInstitution]);

  const effectiveInstitutionFilter = normalizedLockedInst || institutionFilter;

  const institutionOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const inst of configuredInstitutions) {
      if (inst && inst !== 'Todas las instituciones') unique.add(inst.trim());
    }
    for (const res of reservations) {
      unique.add(getReservationInstitution(res));
      for (const item of res.items) {
        if (item.institution && item.institution.trim()) {
          unique.add(item.institution.trim());
        }
      }
    }
    if (normalizedLockedInst) unique.add(normalizedLockedInst);
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'es'));
  }, [configuredInstitutions, reservations, normalizedLockedInst]);

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reservations
      .filter((r) => {
        if (statusFilter !== 'Todas' && r.status !== statusFilter) return false;
        if (profileFilter !== 'Todos' && r.userProfile !== profileFilter) return false;
        if (
          fundFilter !== 'Todos' &&
          !r.items.some((item) => item.fundName === fundFilter)
        ) {
          return false;
        }
        const resInst = getReservationInstitution(r);
        if (
          effectiveInstitutionFilter !== 'Todas' &&
          resInst.toLowerCase() !== effectiveInstitutionFilter.toLowerCase() &&
          !r.items.some(
            (item) =>
              ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
              effectiveInstitutionFilter.toLowerCase()
          )
        ) {
          return false;
        }
        if (dateFrom && r.date < dateFrom) return false;
        if (dateTo && r.date > dateTo) return false;
        if (!q) return true;
        const haystack = [
          r.reservationCode,
          resInst,
          r.visitorName,
          r.visitorIdNumber,
          r.visitorEmail,
          r.affiliation,
          r.municipality ?? '',
          r.researchTopic,
          r.date,
          ...r.items.map(
            (i) => `${i.referenceCode} ${i.title} ${i.institution || ''}`
          ),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => `${b.date}T${b.timeSlot}`.localeCompare(`${a.date}T${a.timeSlot}`));
  }, [
    reservations,
    searchQuery,
    statusFilter,
    profileFilter,
    fundFilter,
    effectiveInstitutionFilter,
    dateFrom,
    dateTo,
  ]);

  const selectedReservation = useMemo(
    () =>
      filteredReservations.find((r) => r.id === selectedId) ??
      filteredReservations[0] ??
      null,
    [filteredReservations, selectedId]
  );

  useEffect(() => {
    setConfirmDeleteResId(null);
    if (selectedReservation) {
      setNotesDraft(selectedReservation.internalNotes ?? '');
      setArchivistDraft(selectedReservation.assignedArchivist ?? '');
    }
  }, [selectedReservation?.id]);

  const linkedLoan = useMemo(() => {
    if (!selectedReservation) return null;
    return (
      loans.find(
        (l) => l.reservationId === selectedReservation.id && l.status !== 'Devuelto'
      ) ??
      loans.find((l) => l.reservationId === selectedReservation.id) ??
      null
    );
  }, [loans, selectedReservation]);

  const hasActiveFilters =
    statusFilter !== 'Todas' ||
    profileFilter !== 'Todos' ||
    fundFilter !== 'Todos' ||
    (hasGlobalInstitutionAccess && institutionFilter !== 'Todas') ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    searchQuery.trim().length > 0;

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('Todas');
    setProfileFilter('Todos');
    setFundFilter('Todos');
    if (hasGlobalInstitutionAccess) {
      setInstitutionFilter('Todas');
    }
    setDateFrom('');
    setDateTo('');
  };

  // Calendar matrix cells (Monday-first grid)
  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6

    const cells: Array<{ iso: string; dayNum: number } | null> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(
        2,
        '0'
      )}`;
      cells.push({ iso, dayNum: d });
    }
    return cells;
  }, [calendarMonth]);

  const reservationsByDate = useMemo(() => {
    const map = new Map<string, ReadingRoomReservation[]>();
    for (const res of filteredReservations) {
      const arr = map.get(res.date) ?? [];
      arr.push(res);
      map.set(res.date, arr);
    }
    return map;
  }, [filteredReservations]);

  const selectedDateReservations = useMemo(
    () =>
      (reservationsByDate.get(selectedCalendarDate) ?? []).sort((a, b) =>
        a.timeSlot.localeCompare(b.timeSlot)
      ),
    [reservationsByDate, selectedCalendarDate]
  );

  const handleSaveCrmMeta = async () => {
    if (!selectedReservation || !canCreateEdit) return;
    setSavingNotes(true);
    try {
      await onUpdateReservation(selectedReservation.id, {
        internalNotes: notesDraft,
        assignedArchivist: archivistDraft,
      });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportReservationsCsv = () => {
    if (!canDeleteExport) return;
    const headers = [
      'ID_Reserva',
      'Institucion_Solicitada',
      'Fecha',
      'Bloque',
      'Estado',
      'Investigador',
      'Cedula',
      'Correo',
      'Perfil',
      'Tema',
      'Archivologo',
      'Piezas',
    ];
    const rows = filteredReservations.map((r) =>
      [
        r.reservationCode,
        getReservationInstitution(r),
        r.date,
        r.timeSlot,
        r.status,
        r.visitorName,
        r.visitorIdNumber,
        r.visitorEmail,
        r.userProfile || 'Investigador',
        r.researchTopic,
        r.assignedArchivist || 'Sin asignar',
        r.items.map((i) => `${i.referenceCode} (${i.title})`).join(' | '),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservaciones_crm_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* CRM Primary Section Switcher: Books vs Guided Tours */}
      <div
        role="tablist"
        aria-label="Secciones del CRM de Reservaciones"
        className="flex flex-wrap items-center gap-2 bg-white border border-[#E2E8F0] rounded-lg p-1.5 w-fit"
      >
        {canViewReservations && (
          <button
            type="button"
            role="tab"
            aria-selected={crmSection === 'books'}
            onClick={() => setCrmSection('books')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              crmSection === 'books'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <span>Libros y Documentos en Sala</span>
            <span
              className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded ${
                crmSection === 'books'
                  ? 'bg-white/15 text-[#E6C98F]'
                  : 'bg-[#F1F5F9] text-[#4A5568]'
              }`}
            >
              {reservations.length}
            </span>
          </button>
        )}
        {canViewGuidedTours && (
          <button
            type="button"
            role="tab"
            aria-selected={crmSection === 'tours'}
            onClick={() => setCrmSection('tours')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              crmSection === 'tours'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <span>Visitas Guiadas</span>
            <span
              className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded ${
                crmSection === 'tours'
                  ? 'bg-white/15 text-[#E6C98F]'
                  : 'bg-[#F1F5F9] text-[#4A5568]'
              }`}
            >
              {guidedTours.length}
            </span>
          </button>
        )}
      </div>

      {crmSection === 'tours' && canViewGuidedTours ? (
        <AdminGuidedToursPanel
          guidedTours={guidedTours}
          staffAccounts={staffAccounts}
          configuredInstitutions={configuredInstitutions}
          currentUserInstitution={currentUserInstitution}
          hasGlobalInstitutionAccess={hasGlobalInstitutionAccess}
          canCreateEdit={effectiveCanCreateEditTours}
          canApproveManage={effectiveCanApproveManageTours}
          canDeleteExport={effectiveCanDeleteExportTours}
          messageTemplates={messageTemplates}
          institutionName={institutionName}
          institutionCity={institutionCity}
          institutionAddress={institutionAddress}
          institutionPhone={institutionPhone}
          institutionEmail={institutionEmail}
          onCreateTour={
            onCreateGuidedTour ??
            (async () => ({
              ok: false,
              message: 'La creación de visitas guiadas no está disponible.',
            }))
          }
          onUpdateTour={
            onUpdateGuidedTour ??
            (async () => ({
              ok: false,
              message: 'La actualización de visitas guiadas no está disponible.',
            }))
          }
          onDeleteTour={onDeleteGuidedTour}
          onSendTourEmail={onSendGuidedTourEmail}
        />
      ) : (
        <>
      {/* Institutional Scope & Role Matrix Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#1A1A1A]">
          <Building2 className="w-4 h-4 text-[#B48A3E] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#0F2C59]">
              {hasGlobalInstitutionAccess
                ? 'Alcance global multi-institución:'
                : `Institución asignada: ${normalizedLockedInst}`}
            </span>{' '}
            <span className="text-[#4A5568]">
              {hasGlobalInstitutionAccess
                ? 'Visualiza y gestiona solicitudes de reservación de todas las instituciones integradas.'
                : 'Solo visualiza y atiende reservaciones solicitadas a su institución.'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <span
            className={`px-2 py-0.5 rounded border ${
              canCreateEdit
                ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canCreateEdit ? 'Crear / Editar activo' : 'Solo lectura notas'}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              canApproveManage
                ? 'bg-[#EFF6FF] text-[#0F2C59] border-[#BFDBFE]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canApproveManage ? 'Aprobar / Gestionar activo' : 'Sin cambios de estado'}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              canDeleteExport
                ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canDeleteExport ? 'Exportar / Eliminar activo' : 'Sin exportación/eliminación'}
          </span>
        </div>
      </div>

      {/* CRM Toolbar: Views + Search + Multi-criteria Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código RES, institución, investigador, cédula..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canDeleteExport && (
              <button
                type="button"
                onClick={handleExportReservationsCsv}
                disabled={filteredReservations.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </button>
            )}

            {/* CRM View Switcher */}
            <div
              role="group"
              aria-label="Cambiar vista del CRM de reservaciones"
              className="inline-flex items-center gap-1 p-1 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'table'
                    ? 'bg-[#0F2C59] text-white'
                    : 'text-[#4A5568] hover:text-[#1A1A1A]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tabla</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'kanban'
                    ? 'bg-[#0F2C59] text-white'
                    : 'text-[#4A5568] hover:text-[#1A1A1A]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tablero</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'calendar'
                    ? 'bg-[#0F2C59] text-white'
                    : 'text-[#4A5568] hover:text-[#1A1A1A]'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Calendario</span>
              </button>
            </div>
          </div>
        </div>

        {/* Advanced Filter Bar */}
        <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
              Estado de solicitud
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'Todas' | ReservationStatus)
              }
              className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
            >
              <option value="Todas">Todos los estados</option>
              {STATUS_LIST.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
              Perfil de investigador
            </label>
            <select
              value={profileFilter}
              onChange={(e) =>
                setProfileFilter(e.target.value as 'Todos' | UserProfileType)
              }
              className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
            >
              {PROFILE_FILTERS.map((p) => (
                <option key={p} value={p}>
                  {p === 'Todos' ? 'Todos los perfiles' : p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
              Institución {!hasGlobalInstitutionAccess ? '(bloqueada)' : ''}
            </label>
            <select
              value={effectiveInstitutionFilter}
              disabled={!hasGlobalInstitutionAccess}
              onChange={(e) => setInstitutionFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] disabled:opacity-75 disabled:cursor-not-allowed"
            >
              {hasGlobalInstitutionAccess && <option value="Todas">Todas</option>}
              {institutionOptions.map((inst) => (
                <option key={inst} value={inst}>
                  {inst}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
              Fondo documental
            </label>
            <select
              value={fundFilter}
              onChange={(e) => setFundFilter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
            >
              {FUND_FILTERS.map((f) => (
                <option key={f} value={f}>
                  {f === 'Todos' ? 'Todos los fondos' : f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
              Fecha desde
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                Fecha hasta
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
              />
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                title="Limpiar filtros"
                className="px-2.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#4A5568]">
          <span className="inline-flex items-center gap-1.5">
            <ListFilter className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {filteredReservations.length} de {reservations.length} reservaciones visibles
            </span>
          </span>
        </div>
      </div>

      {/* VIEW 1: CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-lg p-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                {MONTH_NAMES[calendarMonth.month]} {calendarMonth.year}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  aria-label="Mes anterior"
                  className="p-1.5 border border-[#E2E8F0] rounded hover:border-[#0F2C59] text-[#1A1A1A] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarMonth({ year: now.getFullYear(), month: now.getMonth() });
                    setSelectedCalendarDate(now.toISOString().slice(0, 10));
                  }}
                  className="px-2.5 py-1 text-xs font-medium border border-[#E2E8F0] rounded hover:border-[#0F2C59] text-[#0F2C59] cursor-pointer"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  aria-label="Mes siguiente"
                  className="p-1.5 border border-[#E2E8F0] rounded hover:border-[#0F2C59] text-[#1A1A1A] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
              {WEEKDAY_HEADERS.map((wd) => (
                <div key={wd} className="py-1.5">
                  {wd}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-24 bg-[#F9F9F7]/50 border border-[#E2E8F0]/50 rounded"
                    />
                  );
                }

                const dayRes = reservationsByDate.get(cell.iso) ?? [];
                const isSelected = selectedCalendarDate === cell.iso;
                const blocked = availability?.blockedDates.find((b) => b.date === cell.iso);
                const weekday = new Date(`${cell.iso}T12:00:00Z`).getUTCDay();
                const isOpenWeekday = availability
                  ? availability.enabledWeekdays.includes(weekday)
                  : weekday >= 1 && weekday <= 5;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedCalendarDate(cell.iso);
                      if (dayRes[0]) {
                        setSelectedId(dayRes[0].id);
                      }
                    }}
                    className={`min-h-24 p-2 text-left rounded border transition-colors flex flex-col justify-between cursor-pointer ${
                      isSelected
                        ? 'border-[#0F2C59] bg-[#EFF6FF]/50'
                        : blocked || !isOpenWeekday
                          ? 'border-[#E2E8F0] bg-[#F1F5F9]/70 text-[#64748B]'
                          : 'border-[#E2E8F0] bg-white hover:border-[#0F2C59]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#1A1A1A]">
                        {cell.dayNum}
                      </span>
                      {dayRes.length > 0 && (
                        <span className="font-mono text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded bg-[#0F2C59] text-white">
                          {dayRes.length}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 space-y-1 w-full">
                      {blocked ? (
                        <p className="text-[10px] text-[#991B1B] truncate">
                          Cerrado: {blocked.reason}
                        </p>
                      ) : (
                        dayRes.slice(0, 2).map((r) => (
                          <div
                            key={r.id}
                            className={`px-1.5 py-0.5 text-[10px] rounded border truncate ${getStatusClasses(
                              r.status
                            )}`}
                          >
                            <span className="font-mono">{r.timeSlot}</span> {r.visitorName}
                          </div>
                        ))
                      )}
                      {dayRes.length > 2 && (
                        <p className="text-[10px] text-[#4A5568] font-medium">
                          +{dayRes.length - 2} más
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right rail: Day Agenda + Selected CRM Drawer */}
          <div className="xl:col-span-4 space-y-5">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
                Agenda del día
              </p>
              <h3 className="mt-1 font-serif text-lg font-semibold text-[#1A1A1A] font-mono tabular-nums">
                {selectedCalendarDate}
              </h3>

              {selectedDateReservations.length === 0 ? (
                <p className="mt-3 text-xs sm:text-sm text-[#4A5568]">
                  No hay reservaciones registradas para esta fecha con los filtros actuales.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
                  {selectedDateReservations.map((res) => (
                    <li key={res.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(res.id)}
                        className={`w-full p-3 text-left transition-colors cursor-pointer ${
                          selectedReservation?.id === res.id
                            ? 'bg-[#EFF6FF]'
                            : 'hover:bg-[#F9F9F7]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#0F2C59]">
                            {res.timeSlot} h · {res.reservationCode}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-medium border rounded ${getStatusClasses(
                              res.status
                            )}`}
                          >
                            {res.status}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-[#1A1A1A]">
                          {res.visitorName}
                        </p>
                        <p className="text-[11px] font-medium text-[#0F2C59]">
                          {getReservationInstitution(res)}
                        </p>
                        <p className="text-[11px] text-[#4A5568]">
                          {res.items.length} piezas · {res.userProfile || 'Investigador'}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: KANBAN PIPELINE VIEW */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {STATUS_LIST.map((colStatus) => {
            const items = filteredReservations.filter((r) => r.status === colStatus);
            return (
              <div
                key={colStatus}
                className="bg-[#F1F0EC]/70 border border-[#E2E8F0] rounded-lg p-3 space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                  <span
                    className={`px-2 py-0.5 text-xs font-medium border rounded ${getStatusClasses(
                      colStatus
                    )}`}
                  >
                    {colStatus}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#4A5568]">
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="text-xs text-[#4A5568] py-4 text-center">Sin turnos</p>
                ) : (
                  <div className="space-y-2.5">
                    {items.map((res) => (
                      <div
                        key={res.id}
                        className={`bg-white border rounded-md p-3 space-y-2 transition-colors ${
                          selectedReservation?.id === res.id
                            ? 'border-[#0F2C59]'
                            : 'border-[#E2E8F0]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(res.id)}
                          className="w-full text-left cursor-pointer"
                        >
                          <p className="font-mono text-[11px] font-semibold text-[#0F2C59]">
                            {res.reservationCode}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-[#1A1A1A] leading-snug">
                            {res.visitorName}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#0F2C59] bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-0.5 max-w-full truncate">
                            <Building2 className="w-2.5 h-2.5 text-[#B48A3E] shrink-0" aria-hidden="true" />
                            <span className="truncate">{getReservationInstitution(res)}</span>
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-[#4A5568] tabular-nums">
                            {res.date} · {res.timeSlot}
                          </p>
                          <p className="mt-1 text-[11px] text-[#4A5568]">
                            {res.items.length} piezas · {res.userProfile || 'Investigador'}
                          </p>
                        </button>

                        {canApproveManage && (
                          <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap gap-1.5">
                              {canApproveManage && colStatus === 'Pendiente' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateReservation(res.id, { status: 'Confirmada' })
                                  }
                                  className="px-2 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded cursor-pointer"
                                >
                                  Confirmar
                                </button>
                              )}
                              {canApproveManage &&
                                (colStatus === 'Pendiente' || colStatus === 'Confirmada') && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onUpdateReservation(res.id, { status: 'En sala' })
                                    }
                                    className="px-2 py-1 text-[11px] font-medium text-white bg-[#0F2C59] rounded cursor-pointer"
                                  >
                                    Check-in en sala
                                  </button>
                                )}
                              {canApproveManage && colStatus === 'En sala' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateReservation(res.id, { status: 'Completada' })
                                  }
                                  className="px-2 py-1 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] rounded cursor-pointer"
                                >
                                  Finalizar
                                </button>
                              )}
                            </div>
                            {canApproveManage && (
                              <div className="flex items-center gap-1 ml-auto">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMessageModalTarget({
                                      reservation: res,
                                      channel: 'email',
                                    });
                                  }}
                                  title="Enviar correo con plantilla"
                                  aria-label={`Enviar correo a ${res.visitorName}`}
                                  className="inline-flex items-center justify-center p-1.5 text-[#0F2C59] bg-[#F9F9F7] hover:bg-[#0F2C59] hover:text-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded transition-colors cursor-pointer"
                                >
                                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMessageModalTarget({
                                      reservation: res,
                                      channel: 'whatsapp',
                                    });
                                  }}
                                  title="Enviar WhatsApp con plantilla"
                                  aria-label={`Enviar WhatsApp a ${res.visitorName}`}
                                  className="inline-flex items-center justify-center p-1.5 text-[#166534] bg-[#F0FDF4] hover:bg-[#166534] hover:text-white border border-[#BBF7D0] hover:border-[#166534] rounded transition-colors cursor-pointer"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 3 & SHARED CRM DETAIL DRAWER (Table + Drawer, or Drawer below Kanban/Calendar) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {viewMode === 'table' && (
          <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            {filteredReservations.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4A5568]">
                No hay reservaciones que coincidan con los filtros seleccionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                      <th className="py-3 px-4">Código / Institución</th>
                      <th className="py-3 px-4">Investigador</th>
                      <th className="py-3 px-3 text-right">Ítems</th>
                      <th className="py-3 px-4">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                    {filteredReservations.map((res) => {
                      const isSelected = selectedReservation?.id === res.id;
                      const resInstitution = getReservationInstitution(res);
                      return (
                        <tr
                          key={res.id}
                          onClick={() => setSelectedId(res.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F9F9F7]'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <p className="font-mono font-medium text-[#0F2C59] text-xs whitespace-nowrap">
                              {res.reservationCode}
                            </p>
                            <p className="font-mono text-[11px] text-[#4A5568] tabular-nums whitespace-nowrap">
                              {res.date} · {res.timeSlot}
                            </p>
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2C59] bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-0.5 max-w-[210px] truncate">
                              <Building2 className="w-3 h-3 text-[#B48A3E] shrink-0" aria-hidden="true" />
                              <span className="truncate">{resInstitution}</span>
                            </p>
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-[#1A1A1A]">{res.visitorName}</p>
                            <p className="text-xs text-[#4A5568]">
                              {res.visitorIdNumber}
                              {res.userProfile ? ` · ${res.userProfile}` : ''}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                            {res.items.length}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${getStatusClasses(
                                res.status
                              )}`}
                            >
                              {res.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* CRM Detail & Workflow Drawer */}
        <div
          className={`${
            viewMode === 'table' ? 'xl:col-span-5' : 'xl:col-span-12'
          } bg-white border border-[#E2E8F0] rounded-lg p-6`}
        >
          {selectedReservation ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <p className="font-mono text-xs text-[#0F2C59] font-medium">
                    {selectedReservation.reservationCode}
                    {selectedReservation.registrationType
                      ? ` · ${selectedReservation.registrationType}`
                      : ''}
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
                    {selectedReservation.visitorName}
                  </h3>
                  <p className="text-xs text-[#4A5568]">
                    {selectedReservation.affiliation || 'Investigador independiente'}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-0.5 text-xs font-medium border rounded ${getStatusClasses(
                      selectedReservation.status
                    )}`}
                  >
                    {selectedReservation.status}
                  </span>
                  {canApproveManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMessageModalTarget({
                            reservation: selectedReservation,
                            channel: 'email',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F2C59] bg-[#F9F9F7] hover:bg-[#0F2C59] hover:text-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded transition-colors cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMessageModalTarget({
                            reservation: selectedReservation,
                            channel: 'whatsapp',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#166534] hover:text-white border border-[#BBF7D0] hover:border-[#166534] rounded transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
                <div className="flex justify-between gap-2 sm:col-span-2 pb-1.5 border-b border-[#E2E8F0]/70">
                  <dt className="text-[#4A5568]">Institución solicitada</dt>
                  <dd className="text-[#0F2C59] font-semibold text-right">
                    {getReservationInstitution(selectedReservation)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5568]">Cita</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A] font-medium">
                    {selectedReservation.date} · {selectedReservation.timeSlot}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5568]">Cédula</dt>
                  <dd className="font-mono text-[#1A1A1A]">
                    {selectedReservation.visitorIdNumber}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5568]">Correo</dt>
                  <dd className="text-[#0F2C59] truncate">
                    {selectedReservation.visitorEmail}
                  </dd>
                </div>
                {selectedReservation.visitorPhone && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#4A5568]">Teléfono</dt>
                    <dd className="font-mono text-[#1A1A1A]">
                      {selectedReservation.visitorPhone}
                    </dd>
                  </div>
                )}
                {(selectedReservation.municipality || selectedReservation.parish) && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#4A5568]">Ubicación</dt>
                    <dd className="text-[#1A1A1A] text-right">
                      {[selectedReservation.municipality, selectedReservation.parish]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-[#4A5568]">Sheets</dt>
                  <dd className="text-[#1A1A1A]">{selectedReservation.sheetsSyncStatus}</dd>
                </div>
              </dl>

              <div className="pt-3 border-t border-[#E2E8F0]">
                <p className="text-xs font-medium text-[#4A5568]">Tema de investigación</p>
                <p className="mt-1 text-xs sm:text-sm text-[#1A1A1A] leading-relaxed">
                  {selectedReservation.researchTopic}
                </p>
              </div>

              {/* Linked Loan Integration Box */}
              <div className="p-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#0F2C59] flex items-center gap-1.5">
                    <BookOpenCheck className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                    <span>Préstamo en Sala vinculado</span>
                  </p>
                  {linkedLoan ? (
                    <p className="mt-0.5 text-xs text-[#4A5568]">
                      Código <span className="font-mono font-medium text-[#1A1A1A]">{linkedLoan.loanCode}</span> · Estado: {linkedLoan.status} ({linkedLoan.tableNumber})
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-[#4A5568]">
                      Aún no se ha emitido ficha de préstamo físico para este turno.
                    </p>
                  )}
                </div>

                {linkedLoan ? (
                  canViewLoans && (
                    <button
                      type="button"
                      onClick={() => onOpenLoanById(linkedLoan.id)}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ver préstamo
                    </button>
                  )
                ) : (
                  selectedReservation.status !== 'Cancelada' &&
                  canCreateLoan && (
                    <button
                      type="button"
                      onClick={() => void onCreateLoanFromReservation(selectedReservation)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Generar préstamo
                    </button>
                  )
                )}
              </div>

              {/* Reserved Items */}
              <div className="pt-3 border-t border-[#E2E8F0]">
                <p className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Piezas solicitadas ({selectedReservation.items.length})
                </p>
                <ul className="mt-2 divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7]">
                  {selectedReservation.items.map((item) => (
                    <li key={item.id} className="p-2.5 text-xs">
                      <span className="font-mono text-[#0F2C59] block">
                        {item.referenceCode}
                      </span>
                      <span className="font-medium text-[#1A1A1A]">{item.title}</span>
                      <span className="block text-[11px] text-[#4A5568] mt-0.5">
                        {item.institution || 'Acervo Histórico'} · {item.fundName}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* CRM Archivist Assignment & Internal Notes (requires reservations.createEdit) */}
              <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#4A5568] mb-1">
                      Archivólogo / Custodio asignado
                    </label>
                    <select
                      value={archivistDraft}
                      disabled={!canCreateEdit}
                      onChange={(e) => setArchivistDraft(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] disabled:opacity-75 disabled:cursor-not-allowed"
                    >
                      <option value="">Sin asignar</option>
                      {staffAccounts.map((st) => (
                        <option key={st.id} value={st.fullName}>
                          {st.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#4A5568] mb-1">
                    Notas internas de seguimiento (CRM)
                  </label>
                  <textarea
                    rows={2}
                    value={notesDraft}
                    disabled={!canCreateEdit}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Observaciones de verificación previa en bóveda, condiciones físicas o requisitos..."
                    className="w-full px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A] resize-y disabled:opacity-75 disabled:cursor-not-allowed"
                  />
                </div>

                {canCreateEdit ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingNotes}
                      onClick={() => void handleSaveCrmMeta()}
                      className="px-3.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded transition-colors cursor-pointer"
                    >
                      {savingNotes ? 'Guardando...' : 'Guardar seguimiento CRM'}
                    </button>
                  </div>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-[#4A5568]">
                    <Lock className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                    <span>Edición de seguimiento y asignación restringida por su rol.</span>
                  </p>
                )}
              </div>

              {/* Status transitions (requires reservations.approveManage) */}
              {canApproveManage ? (
                <div className="pt-4 border-t border-[#E2E8F0] space-y-2">
                  <p className="text-xs font-medium text-[#4A5568]">
                    Cambiar estado de solicitud
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_LIST.map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={selectedReservation.status === st}
                        onClick={() =>
                          void onUpdateReservation(selectedReservation.id, { status: st })
                        }
                        className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors ${
                          selectedReservation.status === st
                            ? 'bg-[#0F2C59] text-white border-[#0F2C59] cursor-default'
                            : 'bg-white text-[#1A1A1A] border-[#E2E8F0] hover:border-[#0F2C59] cursor-pointer'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded text-xs text-[#4A5568] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#B48A3E] shrink-0" aria-hidden="true" />
                  <span>
                    Su rol no incluye el permiso «Aprobar / Gestionar» para cambiar el estado de reservaciones.
                  </span>
                </div>
              )}

              {/* Delete Reservation Action (requires reservations.exportDelete) */}
              {canDeleteExport && onDeleteReservation && (
                <div className="pt-3 border-t border-[#E2E8F0]">
                  {confirmDeleteResId === selectedReservation.id ? (
                    <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#991B1B] font-medium">
                        ¿Eliminar la reservación {selectedReservation.reservationCode}?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteResId(null)}
                          className="px-2.5 py-1 bg-white border border-[#E2E8F0] rounded text-[#4A5568] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={deletingReservation}
                          onClick={async () => {
                            setDeletingReservation(true);
                            try {
                              await onDeleteReservation(selectedReservation.id);
                              setConfirmDeleteResId(null);
                            } finally {
                              setDeletingReservation(false);
                            }
                          }}
                          className="px-2.5 py-1 font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded cursor-pointer"
                        >
                          {deletingReservation ? 'Eliminando...' : 'Confirmar eliminación'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteResId(selectedReservation.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Eliminar reservación</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#4A5568]">
              Seleccione una reservación para consultar su ficha CRM y generar su préstamo en sala.
            </p>
          )}
        </div>
      </div>

      <ReservationMessageModal
        isOpen={Boolean(messageModalTarget)}
        reservation={messageModalTarget?.reservation ?? null}
        initialChannel={messageModalTarget?.channel ?? 'email'}
        templates={messageTemplates}
        institutionName={institutionName}
        onClose={() => setMessageModalTarget(null)}
        onSendEmail={
          onSendReservationEmail ??
          (async () => ({
            ok: false,
            message: 'El envío de correo no está disponible en este momento.',
          }))
        }
      />
        </>
      )}
    </div>
  );
}
