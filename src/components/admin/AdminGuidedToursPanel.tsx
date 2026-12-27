import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Landmark,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GuidedTourEducationLevel,
  GuidedTourOriginType,
  GuidedTourRecord,
  GuidedTourStatus,
  GuidedTourVisitorType,
  MessageTemplate,
  MessageTemplateChannel,
  StaffAccount,
} from '../../types/archive';
import { generateGuidedTourPdf } from '../../utils/guidedTourPdf';
import type { GeneratedReportPdf } from '../../utils/reportPdf';
import { ReportPdfPreviewModal } from './ReportPdfPreviewModal';

interface AdminGuidedToursPanelProps {
  guidedTours: GuidedTourRecord[];
  staffAccounts: StaffAccount[];
  configuredInstitutions?: string[];
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  canCreateEdit?: boolean;
  canApproveManage?: boolean;
  canDeleteExport?: boolean;
  messageTemplates?: MessageTemplate[];
  institutionName?: string;
  institutionCity?: string;
  institutionAddress?: string;
  institutionPhone?: string;
  institutionEmail?: string;
  onCreateTour: (payload: Partial<GuidedTourRecord>) => Promise<{ ok: boolean; message?: string }>;
  onUpdateTour: (
    id: string,
    payload: Partial<GuidedTourRecord>
  ) => Promise<{ ok: boolean; message?: string }>;
  onDeleteTour?: (id: string) => Promise<void>;
  onSendTourEmail?: (
    id: string,
    payload: { subject: string; messageBody: string }
  ) => Promise<{ ok: boolean; message: string }>;
}

type CrmViewMode = 'table' | 'kanban' | 'calendar';

const TOUR_STATUSES: GuidedTourStatus[] = [
  'Pendiente',
  'Confirmada',
  'En recorrido',
  'Realizada',
  'Cancelada',
];

const EDU_LEVELS: GuidedTourEducationLevel[] = [
  'Primaria',
  'Secundaria',
  'Universitario',
  'Mixto / Otro',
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

function getTourStatusBadge(status: GuidedTourStatus): string {
  switch (status) {
    case 'Confirmada':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'En recorrido':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Pendiente':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Realizada':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
    case 'Cancelada':
      return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
  }
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function applyTourTemplateVars(
  raw: string,
  tour: GuidedTourRecord,
  institutionName: string
): string {
  const firstName = (tour.contactName || 'visitante').trim().split(/\s+/)[0] || 'visitante';
  const groupSummary =
    tour.visitorType === 'Institución Educativa'
      ? `${tour.groupName}${tour.educationLevel ? ` (${tour.educationLevel})` : ''}`
      : tour.groupName;
  const map: Record<string, string> = {
    '{primer_nombre}': firstName,
    '{nombre}': tour.contactName || tour.groupName,
    '{codigo}': tour.tourCode,
    '{fecha}': tour.date,
    '{hora}': tour.timeSlot,
    '{sede}': tour.institution || institutionName,
    '{institucion}': institutionName,
    '{tema}': `${groupSummary} · ${tour.actualAttendees ?? tour.expectedAttendees} personas`,
    '{documentos}': `Visita guiada (${tour.visitorType})`,
  };
  let output = raw;
  for (const [token, val] of Object.entries(map)) {
    output = output.split(token).join(val);
  }
  return output;
}

function normalizePhoneForWa(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('4')) {
    return `58${digits}`;
  }
  return digits;
}

export function AdminGuidedToursPanel({
  guidedTours,
  staffAccounts,
  configuredInstitutions = [],
  currentUserInstitution = 'Acervo Histórico',
  hasGlobalInstitutionAccess = true,
  canCreateEdit = true,
  canApproveManage = true,
  canDeleteExport = true,
  messageTemplates = [],
  institutionName = 'Acervo Histórico del Estado Zulia',
  institutionCity,
  institutionAddress,
  institutionPhone,
  institutionEmail,
  onCreateTour,
  onUpdateTour,
  onDeleteTour,
  onSendTourEmail,
}: AdminGuidedToursPanelProps) {
  const [viewMode, setViewMode] = useState<CrmViewMode>('table');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | GuidedTourStatus>('Todas');
  const [visitorFilter, setVisitorFilter] = useState<'Todos' | GuidedTourVisitorType>('Todos');
  const [levelFilter, setLevelFilter] = useState<'Todos' | GuidedTourEducationLevel>('Todos');
  const [originFilter, setOriginFilter] = useState<'Todos' | GuidedTourOriginType>('Todos');
  const [institutionFilter, setInstitutionFilter] = useState<string>('Todas');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string>(guidedTours[0]?.id ?? '');

  // Calendar state
  const today = new Date();
  const [calYear, setCalYear] = useState<number>(today.getFullYear());
  const [calMonth, setCalMonth] = useState<number>(today.getMonth());

  // Detail editor state
  const [draftGuide, setDraftGuide] = useState<string>('');
  const [draftActualAttendees, setDraftActualAttendees] = useState<string>('');
  const [draftStartTime, setDraftStartTime] = useState<string>('');
  const [draftEndTime, setDraftEndTime] = useState<string>('');
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [savingDetail, setSavingDetail] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Walk-in / quick create modal
  const [walkInOpen, setWalkInOpen] = useState<boolean>(false);
  const [wkOrigin, setWkOrigin] = useState<GuidedTourOriginType>('Sin cita previa');
  const [wkStatus, setWkStatus] = useState<GuidedTourStatus>('Realizada');
  const [wkVisitorType, setWkVisitorType] =
    useState<GuidedTourVisitorType>('Turista / Particular');
  const [wkInstitution, setWkInstitution] = useState<string>(
    configuredInstitutions[0] || currentUserInstitution || 'Acervo Histórico'
  );
  const [wkDate, setWkDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [wkTimeSlot, setWkTimeSlot] = useState<string>(
    `${String(new Date().getHours()).padStart(2, '0')}:00`
  );
  const [wkGroupName, setWkGroupName] = useState<string>('');
  const [wkLevel, setWkLevel] = useState<GuidedTourEducationLevel>('Secundaria');
  const [wkGrade, setWkGrade] = useState<string>('');
  const [wkContactName, setWkContactName] = useState<string>('');
  const [wkEmail, setWkEmail] = useState<string>('');
  const [wkPhone, setWkPhone] = useState<string>('');
  const [wkCity, setWkCity] = useState<string>('Maracaibo');
  const [wkCountry, setWkCountry] = useState<string>('Venezuela');
  const [wkStudents, setWkStudents] = useState<string>('20');
  const [wkCompanions, setWkCompanions] = useState<string>('2');
  const [wkAttendees, setWkAttendees] = useState<string>('2');
  const [wkGuide, setWkGuide] = useState<string>('');
  const [wkNotes, setWkNotes] = useState<string>('');
  const [creatingWalkIn, setCreatingWalkIn] = useState<boolean>(false);
  const [walkInError, setWalkInError] = useState<string>('');

  // Messaging modal
  const [msgTarget, setMsgTarget] = useState<{
    tour: GuidedTourRecord;
    channel: MessageTemplateChannel;
  } | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [msgSubject, setMsgSubject] = useState<string>('');
  const [msgBody, setMsgBody] = useState<string>('');
  const [sendingMsg, setSendingMsg] = useState<boolean>(false);
  const [msgFeedback, setMsgFeedback] = useState<string>('');

  // PDF preview
  const [previewPdf, setPreviewPdf] = useState<GeneratedReportPdf | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  const institutionOptions = useMemo(() => {
    const set = new Set<string>(configuredInstitutions.filter(Boolean));
    for (const t of guidedTours) {
      if (t.institution) set.add(t.institution);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [configuredInstitutions, guidedTours]);

  const filteredTours = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return guidedTours.filter((t) => {
      if (statusFilter !== 'Todas' && t.status !== statusFilter) return false;
      if (visitorFilter !== 'Todos' && t.visitorType !== visitorFilter) return false;
      if (levelFilter !== 'Todos' && t.educationLevel !== levelFilter) return false;
      if (originFilter !== 'Todos' && t.originType !== originFilter) return false;
      if (institutionFilter !== 'Todas' && t.institution !== institutionFilter) return false;
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      if (q) {
        const hay = [
          t.tourCode,
          t.groupName,
          t.contactName,
          t.contactEmail,
          t.contactPhone,
          t.originCity,
          t.originCountry,
          t.assignedGuide,
          t.institution,
          t.educationLevel,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    guidedTours,
    searchQuery,
    statusFilter,
    visitorFilter,
    levelFilter,
    originFilter,
    institutionFilter,
    dateFrom,
    dateTo,
  ]);

  const selectedTour = useMemo(
    () =>
      filteredTours.find((t) => t.id === selectedId) ||
      guidedTours.find((t) => t.id === selectedId) ||
      filteredTours[0] ||
      null,
    [filteredTours, guidedTours, selectedId]
  );

  useEffect(() => {
    if (!selectedTour) return;
    setDraftGuide(selectedTour.assignedGuide || '');
    setDraftActualAttendees(
      selectedTour.actualAttendees !== undefined ? String(selectedTour.actualAttendees) : ''
    );
    setDraftStartTime(selectedTour.actualStartTime || '');
    setDraftEndTime(selectedTour.actualEndTime || '');
    setDraftNotes(selectedTour.internalNotes || '');
  }, [selectedTour?.id]);

  // Quick KPIs
  const kpis = useMemo(() => {
    const total = filteredTours.length;
    const totalAttendees = filteredTours
      .filter((t) => t.status !== 'Cancelada')
      .reduce((sum, t) => sum + (t.actualAttendees ?? t.expectedAttendees ?? 0), 0);
    const schools = filteredTours.filter(
      (t) => t.visitorType === 'Institución Educativa'
    ).length;
    const walkIns = filteredTours.filter((t) => t.originType === 'Sin cita previa').length;
    return { total, totalAttendees, schools, walkIns };
  }, [filteredTours]);

  const openMessageModal = (tour: GuidedTourRecord, channel: MessageTemplateChannel) => {
    setMsgTarget({ tour, channel });
    setMsgFeedback('');
    const candidates = messageTemplates.filter((tpl) => tpl.channel === channel);
    const preferred =
      candidates.find((tpl) => tpl.name.toLowerCase().includes('visita guiada')) ||
      candidates[0];
    if (preferred) {
      setSelectedTemplateId(preferred.id);
      setMsgSubject(applyTourTemplateVars(preferred.subject || '', tour, institutionName));
      setMsgBody(applyTourTemplateVars(preferred.body, tour, institutionName));
    } else {
      setSelectedTemplateId('');
      setMsgSubject(`Visita guiada ${tour.tourCode} · ${tour.institution}`);
      setMsgBody(
        `Hola ${tour.contactName}, le contactamos desde ${tour.institution} respecto a su visita guiada (${tour.tourCode}) pautada para el ${tour.date} a las ${tour.timeSlot}.`
      );
    }
  };

  const handleTemplateSelect = (tplId: string) => {
    setSelectedTemplateId(tplId);
    if (!msgTarget) return;
    const found = messageTemplates.find((tpl) => tpl.id === tplId);
    if (!found) return;
    setMsgSubject(
      applyTourTemplateVars(found.subject || '', msgTarget.tour, institutionName)
    );
    setMsgBody(applyTourTemplateVars(found.body, msgTarget.tour, institutionName));
  };

  const handleSaveDetail = async () => {
    if (!selectedTour) return;
    setSavingDetail(true);
    setFeedback(null);
    const res = await onUpdateTour(selectedTour.id, {
      assignedGuide: draftGuide.trim() || undefined,
      actualAttendees:
        draftActualAttendees.trim() !== ''
          ? Math.max(0, Number.parseInt(draftActualAttendees, 10) || 0)
          : undefined,
      actualStartTime: draftStartTime.trim() || undefined,
      actualEndTime: draftEndTime.trim() || undefined,
      internalNotes: draftNotes.trim() || undefined,
    });
    setSavingDetail(false);
    setFeedback({
      kind: res.ok ? 'ok' : 'err',
      text: res.message || (res.ok ? 'Cambios guardados.' : 'No se pudo actualizar.'),
    });
  };

  const handleQuickStatus = async (tour: GuidedTourRecord, status: GuidedTourStatus) => {
    setFeedback(null);
    const payload: Partial<GuidedTourRecord> = { status };
    if (status === 'Realizada' && tour.actualAttendees === undefined) {
      payload.actualAttendees = tour.expectedAttendees;
    }
    const res = await onUpdateTour(tour.id, payload);
    setFeedback({
      kind: res.ok ? 'ok' : 'err',
      text: res.ok
        ? `Visita ${tour.tourCode} actualizada a «${status}».`
        : res.message || 'No se pudo cambiar el estado.',
    });
  };

  const handleOpenPdf = (tour: GuidedTourRecord) => {
    const pdf = generateGuidedTourPdf({
      tour,
      institutionName,
      city: institutionCity,
      address: institutionAddress,
      phone: institutionPhone,
      email: institutionEmail,
    });
    setPreviewTitle(
      `${tour.status === 'Realizada' ? 'Constancia' : 'Comprobante'} · ${tour.tourCode}`
    );
    setPreviewPdf(pdf);
  };

  const handleExportCsv = () => {
    if (!canDeleteExport) return;
    const headers = [
      'Codigo_Visita',
      'Institucion',
      'Fecha',
      'Horario',
      'Estado',
      'Origen',
      'Tipo_Visitante',
      'Grupo_Plantel',
      'Nivel_Educativo',
      'Contacto',
      'Email',
      'Telefono',
      'Procedencia',
      'Esperados',
      'Reales',
      'Guia_Asignado',
      'Inicio_Real',
      'Cierre_Real',
    ];
    const lines = [
      headers.join(','),
      ...filteredTours.map((t) =>
        [
          t.tourCode,
          t.institution,
          t.date,
          t.timeSlot,
          t.status,
          t.originType,
          t.visitorType,
          t.groupName,
          t.educationLevel || '',
          t.contactName,
          t.contactEmail || '',
          t.contactPhone || '',
          [t.originCity, t.originCountry].filter(Boolean).join(', '),
          t.expectedAttendees,
          t.actualAttendees ?? '',
          t.assignedGuide || '',
          t.actualStartTime || '',
          t.actualEndTime || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `visitas_guiadas_ahez_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalkInError('');
    if (!wkContactName.trim() && !wkGroupName.trim()) {
      setWalkInError('Indique el nombre del contacto o grupo/institución.');
      return;
    }
    setCreatingWalkIn(true);
    const expected =
      wkVisitorType === 'Institución Educativa'
        ? Math.max(
            1,
            (Number.parseInt(wkStudents, 10) || 0) +
              (Number.parseInt(wkCompanions, 10) || 0)
          )
        : Math.max(1, Number.parseInt(wkAttendees, 10) || 1);

    const res = await onCreateTour({
      institution: hasGlobalInstitutionAccess ? wkInstitution : currentUserInstitution,
      date: wkDate,
      timeSlot: wkTimeSlot,
      originType: wkOrigin,
      status: wkStatus,
      visitorType: wkVisitorType,
      groupName: wkGroupName.trim() || wkContactName.trim(),
      ...(wkVisitorType === 'Institución Educativa'
        ? {
            educationLevel: wkLevel,
            gradeOrSemester: wkGrade.trim() || undefined,
            studentsCount: Number.parseInt(wkStudents, 10) || 0,
            companionsCount: Number.parseInt(wkCompanions, 10) || 0,
          }
        : {}),
      contactName: wkContactName.trim() || wkGroupName.trim(),
      contactEmail: wkEmail.trim() || undefined,
      contactPhone: wkPhone.trim() || undefined,
      originCity: wkCity.trim() || undefined,
      originCountry: wkCountry.trim() || undefined,
      expectedAttendees: expected,
      ...(wkStatus === 'Realizada' ? { actualAttendees: expected } : {}),
      assignedGuide: wkGuide.trim() || undefined,
      internalNotes: wkNotes.trim() || undefined,
    });
    setCreatingWalkIn(false);
    if (!res.ok) {
      setWalkInError(res.message || 'No se pudo registrar la visita guiada.');
      return;
    }
    setWalkInOpen(false);
    setWkGroupName('');
    setWkContactName('');
    setWkEmail('');
    setWkPhone('');
    setWkNotes('');
    setFeedback({ kind: 'ok', text: res.message || 'Visita guiada registrada.' });
  };

  const handleSendMessageSubmit = async () => {
    if (!msgTarget) return;
    if (msgTarget.channel === 'whatsapp') {
      const waDigits = normalizePhoneForWa(msgTarget.tour.contactPhone);
      if (!waDigits) {
        setMsgFeedback('Esta visita no tiene un teléfono/WhatsApp válido.');
        return;
      }
      const url = `https://wa.me/${waDigits}?text=${encodeURIComponent(msgBody)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      setMsgTarget(null);
      return;
    }

    if (!onSendTourEmail) return;
    setSendingMsg(true);
    setMsgFeedback('');
    const res = await onSendTourEmail(msgTarget.tour.id, {
      subject: msgSubject,
      messageBody: msgBody,
    });
    setSendingMsg(false);
    if (!res.ok) {
      setMsgFeedback(res.message || 'No se pudo enviar el correo.');
      return;
    }
    setFeedback({ kind: 'ok', text: res.message });
    setMsgTarget(null);
  };

  // Calendar matrix
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(calYear, calMonth, 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ date: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i += 1) cells.push({ date: null, day: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      const ymd = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ date: ymd, day: d });
    }
    return cells;
  }, [calYear, calMonth]);

  return (
    <div className="space-y-5">
      {/* KPI strip + actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#4A5568]">
            Visitas visibles
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
            {kpis.total}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#4A5568]">
            Personas atendidas / esp.
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#166534] tabular-nums">
            {kpis.totalAttendees}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#4A5568]">
            Instituciones educativas
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#B48A3E] tabular-nums">
            {kpis.schools}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-3.5">
          <p className="text-[11px] uppercase tracking-wider text-[#4A5568]">
            Llegadas sin cita previa
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0E7490] tabular-nums">
            {kpis.walkIns}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-md border text-xs ${
            feedback.kind === 'ok'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toolbar & Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar código VIS, plantel, turista, guía..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCreateEdit && (
              <button
                type="button"
                onClick={() => {
                  setWkOrigin('Sin cita previa');
                  setWkStatus('Realizada');
                  setWalkInError('');
                  setWalkInOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#E6C98F]" />
                <span>Registrar visita sin cita</span>
              </button>
            )}
            {canDeleteExport && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            )}
            <div className="inline-flex items-center border border-[#E2E8F0] rounded-md p-0.5 bg-[#F9F9F7]">
              {([
                { id: 'table', label: 'Tabla', icon: Table2 },
                { id: 'kanban', label: 'Tablero', icon: Columns3 },
                { id: 'calendar', label: 'Calendario', icon: CalendarIcon },
              ] as const).map((mode) => {
                const Icon = mode.icon;
                const active = viewMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setViewMode(mode.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer ${
                      active ? 'bg-[#0F2C59] text-white' : 'text-[#4A5568] hover:text-[#1A1A1A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'Todas' | GuidedTourStatus)}
            className="px-2.5 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
          >
            <option value="Todas">Todos los estados</option>
            {TOUR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={visitorFilter}
            onChange={(e) =>
              setVisitorFilter(e.target.value as 'Todos' | GuidedTourVisitorType)
            }
            className="px-2.5 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
          >
            <option value="Todos">Todos los tipos</option>
            <option value="Institución Educativa">Institución Educativa</option>
            <option value="Turista / Particular">Turista / Particular</option>
          </select>

          <select
            value={levelFilter}
            onChange={(e) =>
              setLevelFilter(e.target.value as 'Todos' | GuidedTourEducationLevel)
            }
            className="px-2.5 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
          >
            <option value="Todos">Todos los niveles</option>
            {EDU_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={originFilter}
            onChange={(e) =>
              setOriginFilter(e.target.value as 'Todos' | GuidedTourOriginType)
            }
            className="px-2.5 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
          >
            <option value="Todos">Todo origen</option>
            <option value="Reservación previa">Reservación previa</option>
            <option value="Sin cita previa">Sin cita previa</option>
          </select>

          <select
            value={institutionFilter}
            onChange={(e) => setInstitutionFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
          >
            <option value="Todas">Todas las sedes</option>
            {institutionOptions.map((inst) => (
              <option key={inst} value={inst}>
                {inst}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Fecha desde"
              className="px-1.5 py-1.5 text-[11px] font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Fecha hasta"
              className="px-1.5 py-1.5 text-[11px] font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>
      </div>

      {/* Calendar View */}
      {viewMode === 'calendar' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (calMonth === 0) {
                  setCalMonth(11);
                  setCalYear((y) => y - 1);
                } else {
                  setCalMonth((m) => m - 1);
                }
              }}
              className="p-1.5 rounded border border-[#E2E8F0] hover:border-[#0F2C59] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="font-serif text-lg font-semibold text-[#0F2C59]">
              {MONTH_NAMES[calMonth]} {calYear}
            </h3>
            <button
              type="button"
              onClick={() => {
                if (calMonth === 11) {
                  setCalMonth(0);
                  setCalYear((y) => y + 1);
                } else {
                  setCalMonth((m) => m + 1);
                }
              }}
              className="p-1.5 rounded border border-[#E2E8F0] hover:border-[#0F2C59] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#4A5568]">
            {WEEKDAY_HEADERS.map((h) => (
              <div key={h} className="py-1">
                {h}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              if (!cell.date) {
                return <div key={`empty-${idx}`} className="min-h-[84px] bg-[#F8FAFC] rounded" />;
              }
              const dayTours = filteredTours.filter((t) => t.date === cell.date);
              return (
                <div
                  key={cell.date}
                  className="min-h-[84px] border border-[#E2E8F0] rounded p-1.5 bg-white space-y-1"
                >
                  <p className="text-[11px] font-mono text-[#64748B]">{cell.day}</p>
                  {dayTours.slice(0, 3).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full text-left text-[10px] px-1.5 py-0.5 rounded border truncate cursor-pointer ${getTourStatusBadge(
                        t.status
                      )}`}
                      title={`${t.timeSlot} · ${t.groupName} (${t.expectedAttendees} pers.)`}
                    >
                      {t.timeSlot} {t.groupName}
                    </button>
                  ))}
                  {dayTours.length > 3 && (
                    <p className="text-[10px] text-[#64748B]">+{dayTours.length - 3} más</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Kanban View */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {TOUR_STATUSES.map((colStatus) => {
            const items = filteredTours.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${getTourStatusBadge(
                      colStatus
                    )}`}
                  >
                    {colStatus}
                  </span>
                  <span className="font-mono text-xs text-[#64748B]">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] text-center py-6">Sin visitas</p>
                ) : (
                  items.map((tour) => (
                    <div
                      key={tour.id}
                      onClick={() => setSelectedId(tour.id)}
                      className={`bg-white border rounded-md p-3 space-y-1.5 cursor-pointer transition-colors ${
                        selectedTour?.id === tour.id
                          ? 'border-[#0F2C59] ring-1 ring-[#0F2C59]/20'
                          : 'border-[#E2E8F0] hover:border-[#0F2C59]/50'
                      }`}
                    >
                      <p className="font-mono text-[11px] text-[#64748B]">{tour.tourCode}</p>
                      <p className="text-xs font-semibold text-[#1A1A1A] leading-snug">
                        {tour.groupName}
                      </p>
                      <p className="text-[11px] text-[#4A5568]">
                        {tour.date} · {tour.timeSlot} ·{' '}
                        {tour.actualAttendees ?? tour.expectedAttendees} pers.
                      </p>
                      {canApproveManage && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {colStatus === 'Pendiente' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleQuickStatus(tour, 'Confirmada');
                              }}
                              className="px-2 py-0.5 text-[10px] font-medium rounded bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0] cursor-pointer"
                            >
                              Confirmar
                            </button>
                          )}
                          {(colStatus === 'Pendiente' || colStatus === 'Confirmada') && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleQuickStatus(tour, 'En recorrido');
                              }}
                              className="px-2 py-0.5 text-[10px] font-medium rounded bg-[#0F2C59] text-white cursor-pointer"
                            >
                              Iniciar
                            </button>
                          )}
                          {colStatus === 'En recorrido' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleQuickStatus(tour, 'Realizada');
                              }}
                              className="px-2 py-0.5 text-[10px] font-medium rounded bg-[#166534] text-white cursor-pointer"
                            >
                              Marcar realizada
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Table + Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {viewMode === 'table' && (
          <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Grupo / Visitante</th>
                    <th className="py-2.5 px-3">Fecha / Hora</th>
                    <th className="py-2.5 px-3">Pers.</th>
                    <th className="py-2.5 px-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredTours.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-[#64748B]">
                        No hay visitas guiadas registradas con los filtros actuales.
                      </td>
                    </tr>
                  ) : (
                    filteredTours.map((tour) => {
                      const active = selectedTour?.id === tour.id;
                      return (
                        <tr
                          key={tour.id}
                          onClick={() => setSelectedId(tour.id)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-[#EFF6FF]' : 'hover:bg-[#F9F9F7]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap text-[#0F2C59]">
                            {tour.tourCode}
                            {tour.originType === 'Sin cita previa' && (
                              <span className="block text-[10px] font-sans text-[#0E7490]">
                                Sin cita
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#1A1A1A] flex items-center gap-1.5">
                              {tour.visitorType === 'Institución Educativa' ? (
                                <GraduationCap className="w-3.5 h-3.5 text-[#B48A3E] shrink-0" />
                              ) : (
                                <Landmark className="w-3.5 h-3.5 text-[#0F2C59] shrink-0" />
                              )}
                              <span className="truncate max-w-[200px]">{tour.groupName}</span>
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {tour.educationLevel
                                ? `${tour.educationLevel} · ${tour.contactName}`
                                : tour.contactName}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap text-[#334155]">
                            {tour.date}
                            <span className="block text-[11px] text-[#64748B]">
                              {tour.timeSlot}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#0F2C59]">
                            {tour.actualAttendees ?? tour.expectedAttendees}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-block text-[11px] px-2 py-0.5 rounded border whitespace-nowrap ${getTourStatusBadge(
                                tour.status
                              )}`}
                            >
                              {tour.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Detail Preview & Action Panel */}
        <div
          className={`${
            viewMode === 'table' ? 'xl:col-span-5' : 'xl:col-span-12'
          } bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4`}
        >
          {!selectedTour ? (
            <p className="text-sm text-[#64748B] text-center py-8">
              Seleccione una visita guiada para ver el detalle y gestionar su seguimiento.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <p className="font-mono text-xs text-[#64748B]">
                    {selectedTour.tourCode} · {selectedTour.originType}
                  </p>
                  <h3 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                    {selectedTour.groupName}
                  </h3>
                  <p className="text-xs text-[#4A5568]">
                    {selectedTour.institution} · {selectedTour.visitorType}
                    {selectedTour.educationLevel ? ` (${selectedTour.educationLevel})` : ''}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded border ${getTourStatusBadge(
                    selectedTour.status
                  )}`}
                >
                  {selectedTour.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <p>
                  <strong className="text-[#4A5568]">Fecha / Hora:</strong>{' '}
                  <span className="font-mono">
                    {selectedTour.date} {selectedTour.timeSlot}
                  </span>
                </p>
                <p>
                  <strong className="text-[#4A5568]">Esperados:</strong>{' '}
                  <span className="font-mono">{selectedTour.expectedAttendees}</span>
                </p>
                <p>
                  <strong className="text-[#4A5568]">Contacto:</strong>{' '}
                  {selectedTour.contactName}
                </p>
                <p>
                  <strong className="text-[#4A5568]">Procedencia:</strong>{' '}
                  {[selectedTour.originCity, selectedTour.originCountry]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </p>
                {selectedTour.contactEmail && (
                  <p className="col-span-2 truncate">
                    <strong className="text-[#4A5568]">Email:</strong>{' '}
                    {selectedTour.contactEmail}
                  </p>
                )}
                {selectedTour.contactPhone && (
                  <p className="col-span-2">
                    <strong className="text-[#4A5568]">Teléfono / WhatsApp:</strong>{' '}
                    <span className="font-mono">{selectedTour.contactPhone}</span>
                  </p>
                )}
                {selectedTour.interestNotes && (
                  <p className="col-span-2 text-[#334155] bg-[#F9F9F7] border border-[#E2E8F0] rounded p-2">
                    <strong>Motivo / Interés:</strong> {selectedTour.interestNotes}
                  </p>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenPdf(selectedTour)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded-md cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>
                    {selectedTour.status === 'Realizada'
                      ? 'Constancia PDF'
                      : 'Comprobante PDF'}
                  </span>
                </button>
                {selectedTour.contactEmail && onSendTourEmail && (
                  <button
                    type="button"
                    onClick={() => openMessageModal(selectedTour, 'email')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] hover:border-[#0F2C59] rounded-md cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </button>
                )}
                {selectedTour.contactPhone && (
                  <button
                    type="button"
                    onClick={() => openMessageModal(selectedTour, 'whatsapp')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] hover:border-[#166534] rounded-md cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                )}
                {canDeleteExport && onDeleteTour && (
                  <button
                    type="button"
                    onClick={() => void onDeleteTour(selectedTour.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar</span>
                  </button>
                )}
              </div>

              {/* Status quick buttons */}
              {canApproveManage && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E2E8F0]">
                  {TOUR_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={selectedTour.status === st}
                      onClick={() => void handleQuickStatus(selectedTour, st)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer disabled:opacity-50 ${
                        selectedTour.status === st
                          ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                          : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#0F2C59]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}

              {/* Execution tracking form */}
              <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs font-semibold text-[#0F2C59]">
                  Control de ejecución y asistencia real
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#4A5568] mb-1">
                      Guía / responsable asignado
                    </label>
                    <input
                      type="text"
                      list="guided-tour-staff-list"
                      value={draftGuide}
                      onChange={(e) => setDraftGuide(e.target.value)}
                      placeholder="Nombre del guía o funcionario"
                      className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                    />
                    <datalist id="guided-tour-staff-list">
                      {staffAccounts.map((st) => (
                        <option key={st.id} value={st.fullName} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#4A5568] mb-1">
                      Asistentes reales
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={draftActualAttendees}
                      onChange={(e) => setDraftActualAttendees(e.target.value)}
                      placeholder={String(selectedTour.expectedAttendees)}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[11px] text-[#4A5568] mb-1">
                        Inicio real
                      </label>
                      <input
                        type="time"
                        value={draftStartTime}
                        onChange={(e) => setDraftStartTime(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#4A5568] mb-1">
                        Cierre real
                      </label>
                      <input
                        type="time"
                        value={draftEndTime}
                        onChange={(e) => setDraftEndTime(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#4A5568] mb-1">
                      Observaciones internas del recorrido
                    </label>
                    <textarea
                      rows={2}
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder="Notas sobre puntualidad, salas visitadas, incidencias..."
                      className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                    />
                  </div>
                </div>

                {canCreateEdit && (
                  <button
                    type="button"
                    disabled={savingDetail}
                    onClick={() => void handleSaveDetail()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {savingDetail && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Guardar control de visita</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Walk-in / Quick Create Modal */}
      {walkInOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-lg border border-[#E2E8F0] shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0F2C59] text-white border-b-4 border-[#B48A3E]">
              <h3 className="font-serif text-lg font-semibold">
                Registrar visita guiada (sin cita o programada)
              </h3>
              <button
                type="button"
                onClick={() => setWalkInOpen(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateWalkIn} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Origen</label>
                  <select
                    value={wkOrigin}
                    onChange={(e) => setWkOrigin(e.target.value as GuidedTourOriginType)}
                    className="w-full px-2.5 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  >
                    <option value="Sin cita previa">Sin cita previa</option>
                    <option value="Reservación previa">Reservación previa</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Estado inicial</label>
                  <select
                    value={wkStatus}
                    onChange={(e) => setWkStatus(e.target.value as GuidedTourStatus)}
                    className="w-full px-2.5 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  >
                    {TOUR_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Tipo de visitante</label>
                  <select
                    value={wkVisitorType}
                    onChange={(e) =>
                      setWkVisitorType(e.target.value as GuidedTourVisitorType)
                    }
                    className="w-full px-2.5 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  >
                    <option value="Turista / Particular">Turista / Particular</option>
                    <option value="Institución Educativa">Institución Educativa</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Sede</label>
                  <select
                    value={wkInstitution}
                    disabled={!hasGlobalInstitutionAccess}
                    onChange={(e) => setWkInstitution(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md disabled:opacity-60"
                  >
                    {institutionOptions.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Fecha</label>
                  <input
                    type="date"
                    value={wkDate}
                    onChange={(e) => setWkDate(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Hora</label>
                  <input
                    type="time"
                    value={wkTimeSlot}
                    onChange={(e) => setWkTimeSlot(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium mb-1">
                    {wkVisitorType === 'Institución Educativa'
                      ? 'Nombre del plantel / universidad *'
                      : 'Nombre de grupo o familia (opcional)'}
                  </label>
                  <input
                    type="text"
                    value={wkGroupName}
                    onChange={(e) => setWkGroupName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                {wkVisitorType === 'Institución Educativa' ? (
                  <>
                    <div>
                      <label className="block font-medium mb-1">Nivel educativo</label>
                      <select
                        value={wkLevel}
                        onChange={(e) =>
                          setWkLevel(e.target.value as GuidedTourEducationLevel)
                        }
                        className="w-full px-2.5 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      >
                        {EDU_LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Grado / Semestre</label>
                      <input
                        type="text"
                        value={wkGrade}
                        onChange={(e) => setWkGrade(e.target.value)}
                        className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Estudiantes</label>
                      <input
                        type="number"
                        min={1}
                        value={wkStudents}
                        onChange={(e) => setWkStudents(e.target.value)}
                        className="w-full px-3 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Acompañantes</label>
                      <input
                        type="number"
                        min={0}
                        value={wkCompanions}
                        onChange={(e) => setWkCompanions(e.target.value)}
                        className="w-full px-3 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block font-medium mb-1">Cantidad de personas</label>
                      <input
                        type="number"
                        min={1}
                        value={wkAttendees}
                        onChange={(e) => setWkAttendees(e.target.value)}
                        className="w-full px-3 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Ciudad / País</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={wkCity}
                          onChange={(e) => setWkCity(e.target.value)}
                          placeholder="Ciudad"
                          className="w-full px-2 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        />
                        <input
                          type="text"
                          value={wkCountry}
                          onChange={(e) => setWkCountry(e.target.value)}
                          placeholder="País"
                          className="w-full px-2 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-medium mb-1">Responsable / Contacto *</label>
                  <input
                    type="text"
                    value={wkContactName}
                    onChange={(e) => setWkContactName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Guía asignado</label>
                  <input
                    type="text"
                    list="guided-tour-staff-list"
                    value={wkGuide}
                    onChange={(e) => setWkGuide(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Email (opcional)</label>
                  <input
                    type="email"
                    value={wkEmail}
                    onChange={(e) => setWkEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">WhatsApp / Tel. (opcional)</label>
                  <input
                    type="tel"
                    value={wkPhone}
                    onChange={(e) => setWkPhone(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium mb-1">Observaciones</label>
                  <textarea
                    rows={2}
                    value={wkNotes}
                    onChange={(e) => setWkNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              {walkInError && (
                <div className="flex items-start gap-2 rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[#991B1B]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{walkInError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setWalkInOpen(false)}
                  className="px-4 py-2 border border-[#CBD5E1] rounded-md cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingWalkIn}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer disabled:opacity-60"
                >
                  {creatingWalkIn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar visita</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email / WhatsApp Template Modal */}
      {msgTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-lg border border-[#E2E8F0] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0F2C59] text-white border-b-4 border-[#B48A3E]">
              <h3 className="font-serif text-base font-semibold">
                {msgTarget.channel === 'email'
                  ? `Enviar correo · ${msgTarget.tour.tourCode}`
                  : `Enviar WhatsApp · ${msgTarget.tour.tourCode}`}
              </h3>
              <button
                type="button"
                onClick={() => setMsgTarget(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Plantilla</label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleTemplateSelect(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  <option value="">Personalizado</option>
                  {messageTemplates
                    .filter((tpl) => tpl.channel === msgTarget.channel)
                    .map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                </select>
              </div>
              {msgTarget.channel === 'email' && (
                <div>
                  <label className="block font-medium mb-1">Asunto</label>
                  <input
                    type="text"
                    value={msgSubject}
                    onChange={(e) => setMsgSubject(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              )}
              <div>
                <label className="block font-medium mb-1">Mensaje</label>
                <textarea
                  rows={7}
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md leading-relaxed"
                />
              </div>
              {msgFeedback && (
                <p className="text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                  {msgFeedback}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setMsgTarget(null)}
                  className="px-4 py-2 border border-[#CBD5E1] rounded-md cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={sendingMsg}
                  onClick={() => void handleSendMessageSubmit()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-white rounded-md cursor-pointer disabled:opacity-60 ${
                    msgTarget.channel === 'whatsapp'
                      ? 'bg-[#166534] hover:bg-[#14532D]'
                      : 'bg-[#0F2C59] hover:bg-[#0B2246]'
                  }`}
                >
                  {sendingMsg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {msgTarget.channel === 'whatsapp' ? 'Abrir WhatsApp' : 'Enviar correo'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ReportPdfPreviewModal
        pdf={previewPdf}
        reportTitle={previewTitle}
        onClose={() => setPreviewPdf(null)}
      />
    </div>
  );
}
