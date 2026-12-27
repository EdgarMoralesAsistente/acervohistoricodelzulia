import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GraduationCap,
  Landmark,
  Loader2,
  Mail,
  Users,
  X,
} from 'lucide-react';
import type {
  GuidedTourDayAvailability,
  GuidedTourEducationLevel,
  GuidedTourRecord,
  GuidedTourVisitorType,
  TimeSlotConfig,
} from '../types/archive';
import { generateGuidedTourPdf } from '../utils/guidedTourPdf';
import { subscribeSyncChange } from '../utils/syncChannel';

interface GuidedTourModalProps {
  isOpen: boolean;
  configuredInstitutions: string[];
  guidedToursEnabled: boolean;
  maxAttendeesFallback?: number;
  institutionName: string;
  institutionCity?: string;
  institutionAddress?: string;
  institutionPhone?: string;
  institutionEmail?: string;
  onClose: () => void;
}

const EDUCATION_LEVELS: GuidedTourEducationLevel[] = [
  'Primaria',
  'Secundaria',
  'Universitario',
  'Mixto / Otro',
];

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_FULL_LABELS: Record<number, string> = {
  0: 'Dom',
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
};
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

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function formatSlot12h(hhmm: string): string {
  const clean = String(hhmm || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return clean;
  const h = Number(match[1]);
  const m = match[2];
  if (!Number.isFinite(h) || h < 0 || h > 23) return clean;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function GuidedTourModal({
  isOpen,
  configuredInstitutions,
  guidedToursEnabled,
  maxAttendeesFallback = 40,
  institutionName,
  institutionCity,
  institutionAddress,
  institutionPhone,
  institutionEmail,
  onClose,
}: GuidedTourModalProps) {
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [visitorType, setVisitorType] = useState<GuidedTourVisitorType>(
    'Institución Educativa'
  );
  const [institution, setInstitution] = useState<string>(
    configuredInstitutions[0] || 'Acervo Histórico'
  );
  const todayIso = useMemo(() => getTodayIso(), []);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [date, setDate] = useState<string>('');
  const [timeSlot, setTimeSlot] = useState<string>('');
  const [monthDays, setMonthDays] = useState<GuidedTourDayAvailability[]>([]);
  const [sharedAvailConfig, setSharedAvailConfig] = useState<{
    enabledWeekdays: number[];
    timeSlots: TimeSlotConfig[];
    maxAttendeesPerSlot: number;
  } | null>(null);
  const [loadingAvail, setLoadingAvail] = useState<boolean>(false);
  const [availError, setAvailError] = useState<string>('');
  const [availabilitySyncTick, setAvailabilitySyncTick] = useState<number>(0);

  // Visitor fields
  const [groupName, setGroupName] = useState<string>('');
  const [educationLevel, setEducationLevel] =
    useState<GuidedTourEducationLevel>('Secundaria');
  const [gradeOrSemester, setGradeOrSemester] = useState<string>('');
  const [studentsCount, setStudentsCount] = useState<string>('20');
  const [companionsCount, setCompanionsCount] = useState<string>('2');
  const [expectedVisitors, setExpectedVisitors] = useState<string>('2');
  const [contactName, setContactName] = useState<string>('');
  const [contactIdNumber, setContactIdNumber] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');
  const [originCity, setOriginCity] = useState<string>('Maracaibo');
  const [originCountry, setOriginCountry] = useState<string>('Venezuela');
  const [preferredLanguage, setPreferredLanguage] = useState<string>('Español');
  const [interestNotes, setInterestNotes] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [createdTour, setCreatedTour] = useState<GuidedTourRecord | null>(null);
  const [emailSent, setEmailSent] = useState<boolean>(false);
  const [emailFeedbackMessage, setEmailFeedbackMessage] = useState<string>('');

  const loadMonthAvailability = useCallback(
    async (year: number, monthIndex: number, targetInst: string) => {
      setLoadingAvail(true);
      setAvailError('');
      try {
        const params = new URLSearchParams({
          month: toMonthKey(year, monthIndex),
          fresh: '1',
          _t: String(Date.now()),
          ...(targetInst ? { institution: targetInst } : {}),
        });
        const res = await fetch(
          `/api/public/guided-tours/availability?${params.toString()}`,
          { cache: 'no-store' }
        );
        const data = (await res.json().catch(() => ({}))) as {
          days?: GuidedTourDayAvailability[];
          config?: {
            enabledWeekdays?: number[];
            timeSlots?: TimeSlotConfig[];
            maxAttendeesPerSlot?: number;
          };
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'No se pudo consultar la disponibilidad.');
        }
        const days = Array.isArray(data.days) ? data.days : [];
        setMonthDays(days);
        if (data.config) {
          setSharedAvailConfig({
            enabledWeekdays: Array.isArray(data.config.enabledWeekdays)
              ? data.config.enabledWeekdays
              : [],
            timeSlots: Array.isArray(data.config.timeSlots)
              ? data.config.timeSlots.filter((s) => s.enabled)
              : [],
            maxAttendeesPerSlot: data.config.maxAttendeesPerSlot ?? maxAttendeesFallback,
          });
        }
        setDate((prev) => {
          const stillValid = days.find(
            (d) => d.date === prev && d.isOpen && d.date >= todayIso
          );
          if (stillValid) return prev;
          const firstOpen = days.find((d) => d.isOpen && d.date >= todayIso);
          return firstOpen ? firstOpen.date : '';
        });
      } catch (err) {
        setAvailError(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar la disponibilidad de horarios.'
        );
        setMonthDays([]);
      } finally {
        setLoadingAvail(false);
      }
    },
    [maxAttendeesFallback, todayIso]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (configuredInstitutions.length > 0 && !configuredInstitutions.includes(institution)) {
      setInstitution(configuredInstitutions[0]);
    }
  }, [isOpen, configuredInstitutions, institution]);

  useEffect(() => {
    if (!isOpen || !guidedToursEnabled) return;
    void loadMonthAvailability(viewYear, viewMonth, institution);
  }, [
    isOpen,
    guidedToursEnabled,
    viewYear,
    viewMonth,
    institution,
    availabilitySyncTick,
    loadMonthAvailability,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeSyncChange((message) => {
      if (message.source === 'admin') {
        setAvailabilitySyncTick((t) => t + 1);
      }
    });
  }, [isOpen]);

  const dayAvailability = useMemo(
    () => monthDays.find((d) => d.date === date) ?? null,
    [monthDays, date]
  );

  useEffect(() => {
    if (!dayAvailability) {
      setTimeSlot('');
      return;
    }
    const firstAvailable = dayAvailability.slots.find((s) => s.available);
    setTimeSlot((prev) => {
      if (prev && dayAvailability.slots.some((s) => s.time === prev && s.available)) {
        return prev;
      }
      return firstAvailable?.time || '';
    });
  }, [dayAvailability]);

  const leadingEmptyCells = useMemo(() => {
    const firstJsDay = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    return (firstJsDay + 6) % 7;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleClose = () => {
    setStep('form');
    setSubmitError('');
    setCreatedTour(null);
    setEmailSent(false);
    setEmailFeedbackMessage('');
    onClose();
  };

  if (!isOpen) return null;

  const computedTotalAttendees =
    visitorType === 'Institución Educativa'
      ? Math.max(
          1,
          (Number.parseInt(studentsCount, 10) || 0) +
            (Number.parseInt(companionsCount, 10) || 0)
        )
      : Math.max(1, Number.parseInt(expectedVisitors, 10) || 1);

  const selectedSlotInfo = dayAvailability?.slots.find((s) => s.time === timeSlot);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!date) {
      setSubmitError('Seleccione una fecha disponible en el calendario.');
      return;
    }
    if (!timeSlot) {
      setSubmitError('Seleccione un horario disponible para su visita guiada.');
      return;
    }
    if (!contactName.trim()) {
      setSubmitError('Indique el nombre del responsable o visitante principal.');
      return;
    }
    if (visitorType === 'Institución Educativa' && !groupName.trim()) {
      setSubmitError('Indique el nombre de la institución educativa o plantel.');
      return;
    }
    if (!contactEmail.trim()) {
      setSubmitError(
        'Indique un correo electrónico para enviarle la confirmación de su visita guiada.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/guided-tours', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution,
          date,
          timeSlot,
          visitorType,
          groupName:
            groupName.trim() ||
            (visitorType === 'Turista / Particular' ? contactName.trim() : ''),
          ...(visitorType === 'Institución Educativa'
            ? {
                educationLevel,
                gradeOrSemester: gradeOrSemester.trim() || undefined,
                studentsCount: Number.parseInt(studentsCount, 10) || 0,
                companionsCount: Number.parseInt(companionsCount, 10) || 0,
              }
            : {}),
          expectedAttendees: computedTotalAttendees,
          contactName: contactName.trim(),
          contactIdNumber: contactIdNumber.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          originCity: originCity.trim() || undefined,
          originCountry: originCountry.trim() || undefined,
          preferredLanguage: preferredLanguage.trim() || undefined,
          interestNotes: interestNotes.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tour?: GuidedTourRecord;
        emailSent?: boolean;
        confirmationEmailMessage?: string;
        error?: string;
      };
      if (!res.ok || !data.tour) {
        throw new Error(
          data.error || 'No se pudo registrar su solicitud de visita guiada.'
        );
      }
      setCreatedTour(data.tour);
      setEmailSent(Boolean(data.emailSent));
      setEmailFeedbackMessage(data.confirmationEmailMessage || '');
      setStep('success');
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar su solicitud de visita guiada.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPassPdf = () => {
    if (!createdTour) return;
    const pdf = generateGuidedTourPdf({
      tour: createdTour,
      institutionName,
      city: institutionCity,
      address: institutionAddress,
      phone: institutionPhone,
      email: institutionEmail,
    });
    const url = URL.createObjectURL(pdf.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = pdf.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-tour-modal-title"
    >
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-lg bg-white border border-[#E2E8F0] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 bg-[#0F2C59] text-white px-5 py-4 sm:px-6 border-b-4 border-[#B48A3E]">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
              {institutionName}
            </p>
            <h2
              id="guided-tour-modal-title"
              className="mt-0.5 font-serif text-xl sm:text-2xl font-semibold"
            >
              Solicitar Visita Guiada
            </h2>
            <p className="mt-0.5 text-xs text-[#CBD5E1]">
              Recorridos educativos y patrimoniales para instituciones y turistas
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-md text-[#CBD5E1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {!guidedToursEnabled ? (
            <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-5 text-sm text-[#92400E] space-y-2">
              <p className="font-semibold">
                Reservaciones de visitas guiadas temporalmente pausadas
              </p>
              <p className="text-xs leading-relaxed">
                En este momento las solicitudes en línea están cerradas. Puede comunicarse directamente con la sede institucional para consultar disponibilidad presencial.
              </p>
            </div>
          ) : step === 'success' && createdTour ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-[#166534]">
                <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-serif text-lg font-semibold">
                    ¡Solicitud de visita guiada registrada!
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm">
                    Su código de seguimiento es{' '}
                    <strong className="font-mono">{createdTour.tourCode}</strong>. Nuestro equipo revisará la solicitud y confirmará su recorrido.
                  </p>
                </div>
              </div>

              {createdTour.contactEmail && (
                <div
                  className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs ${
                    emailSent
                      ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0F2C59]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                  }`}
                >
                  <Mail className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {emailFeedbackMessage ||
                      (emailSent
                        ? `Enviamos la confirmación de su visita guiada a ${createdTour.contactEmail}.`
                        : `Solicitud guardada. No se pudo confirmar el envío automático al correo ${createdTour.contactEmail}.`)}
                  </span>
                </div>
              )}

              <div className="rounded-md border border-[#E2E8F0] bg-[#F9F9F7] p-4 text-xs sm:text-sm space-y-1.5">
                <p>
                  <strong className="text-[#0F2C59]">Sede:</strong>{' '}
                  {createdTour.institution}
                </p>
                <p>
                  <strong className="text-[#0F2C59]">Fecha y horario:</strong>{' '}
                  <span className="font-mono">
                    {createdTour.date} · {createdTour.timeSlot}
                  </span>
                </p>
                <p>
                  <strong className="text-[#0F2C59]">Grupo / Institución:</strong>{' '}
                  {createdTour.groupName} ({createdTour.visitorType})
                </p>
                <p>
                  <strong className="text-[#0F2C59]">Personas esperadas:</strong>{' '}
                  <span className="font-mono">{createdTour.expectedAttendees}</span>
                </p>
                <p>
                  <strong className="text-[#0F2C59]">Responsable:</strong>{' '}
                  {createdTour.contactName}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPassPdf}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded-md transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Descargar comprobante PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
                >
                  Finalizar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Visitor Type Switch */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4A5568] mb-2">
                  Tipo de visitante
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVisitorType('Institución Educativa')}
                    className={`flex items-center gap-2.5 p-3 rounded-md border text-left transition-colors cursor-pointer ${
                      visitorType === 'Institución Educativa'
                        ? 'bg-[#EFF6FF] border-[#0F2C59] text-[#0F2C59]'
                        : 'bg-[#F9F9F7] border-[#E2E8F0] text-[#4A5568] hover:border-[#0F2C59]'
                    }`}
                  >
                    <GraduationCap className="w-5 h-5 shrink-0 text-[#B48A3E]" />
                    <div>
                      <p className="text-sm font-semibold">Institución Educativa</p>
                      <p className="text-[11px] opacity-80">
                        Primaria, secundaria o universitario
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisitorType('Turista / Particular')}
                    className={`flex items-center gap-2.5 p-3 rounded-md border text-left transition-colors cursor-pointer ${
                      visitorType === 'Turista / Particular'
                        ? 'bg-[#EFF6FF] border-[#0F2C59] text-[#0F2C59]'
                        : 'bg-[#F9F9F7] border-[#E2E8F0] text-[#4A5568] hover:border-[#0F2C59]'
                    }`}
                  >
                    <Landmark className="w-5 h-5 shrink-0 text-[#B48A3E]" />
                    <div>
                      <p className="text-sm font-semibold">Turista / Particular</p>
                      <p className="text-[11px] opacity-80">
                        Familias, visitantes o grupos independientes
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Institution, Shared Schedule Info, Calendar & Time Slots */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Sede a visitar
                  </label>
                  <select
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full sm:w-1/2 px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                  >
                    {(configuredInstitutions.length > 0
                      ? configuredInstitutions
                      : ['Acervo Histórico']
                    ).map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>

                {sharedAvailConfig && (
                  <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-3.5 py-2.5 text-xs text-[#4A5568] flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      <strong className="text-[#1A1A1A]">Días habilitados:</strong>{' '}
                      {sharedAvailConfig.enabledWeekdays.length > 0
                        ? WEEKDAY_ORDER.filter((wd) =>
                            sharedAvailConfig.enabledWeekdays.includes(wd)
                          )
                            .map((wd) => WEEKDAY_FULL_LABELS[wd])
                            .join(', ')
                        : 'Sin días habilitados'}
                    </span>
                    {sharedAvailConfig.timeSlots.length > 0 && (() => {
                      const sorted = [...sharedAvailConfig.timeSlots].sort((a, b) =>
                        a.time.localeCompare(b.time)
                      );
                      const start = sorted[0]?.time;
                      const end = sorted.reduce<string>((latest, s) => {
                        const c = s.endTime || s.time;
                        return !latest || c > latest ? c : latest;
                      }, '');
                      return start && end ? (
                        <span>
                          <strong className="text-[#1A1A1A]">Horario de atención:</strong>{' '}
                          {formatSlot12h(start)} – {formatSlot12h(end)}
                        </span>
                      ) : null;
                    })()}
                  </div>
                )}

                {availError && (
                  <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded px-3 py-2">
                    {availError}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-7">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                        <Calendar className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>1. Seleccione fecha *</span>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handlePrevMonth}
                          aria-label="Mes anterior"
                          className="p-1.5 border border-[#E2E8F0] rounded hover:border-[#0F2C59] text-[#1A1A1A] cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="px-2 text-xs sm:text-sm font-semibold text-[#1A1A1A] min-w-[116px] text-center">
                          {MONTH_NAMES[viewMonth]} {viewYear}
                        </span>
                        <button
                          type="button"
                          onClick={handleNextMonth}
                          aria-label="Mes siguiente"
                          className="p-1.5 border border-[#E2E8F0] rounded hover:border-[#0F2C59] text-[#1A1A1A] cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#4A5568] mb-1">
                      {WEEKDAY_HEADERS.map((wd) => (
                        <div key={wd} className="py-1">
                          {wd}
                        </div>
                      ))}
                    </div>

                    {loadingAvail ? (
                      <div className="grid grid-cols-7 gap-1">
                        {Array.from({ length: 28 }).map((_, idx) => (
                          <div
                            key={idx}
                            className="h-9 rounded bg-[#F1F0EC] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-7 gap-1">
                        {Array.from({ length: leadingEmptyCells }).map((_, idx) => (
                          <div key={`empty-${idx}`} className="h-9" />
                        ))}
                        {monthDays.map((day) => {
                          const dayNumber = Number(day.date.slice(8, 10));
                          const isPast = day.date < todayIso;
                          const canSelect = day.isOpen && !isPast;
                          const isSelected = date === day.date;

                          return (
                            <button
                              key={day.date}
                              type="button"
                              disabled={!canSelect}
                              onClick={() => setDate(day.date)}
                              title={day.reason}
                              aria-label={`${day.date}${canSelect ? ' (Disponible)' : ' (No disponible)'}`}
                              className={`h-9 rounded text-xs font-mono tabular-nums transition-colors ${
                                isSelected
                                  ? 'bg-[#0F2C59] text-white font-semibold cursor-pointer'
                                  : canSelect
                                    ? 'bg-[#F9F9F7] text-[#1A1A1A] border border-[#E2E8F0] hover:border-[#0F2C59] hover:text-[#0F2C59] cursor-pointer'
                                    : 'text-[#CBD5E1] bg-white cursor-not-allowed'
                              }`}
                            >
                              {dayNumber}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {!loadingAvail &&
                      monthDays.length > 0 &&
                      !monthDays.some((d) => d.isOpen && d.date >= todayIso) && (
                        <p className="mt-2 text-[11px] text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded px-2.5 py-1.5">
                          No quedan fechas disponibles en este mes según la agenda configurada.
                        </p>
                      )}
                  </div>

                  <div className="md:col-span-5">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                        <Clock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>2. Horario *</span>
                      </span>
                      <span className="text-[11px] text-[#4A5568]">
                        Aforo{' '}
                        {dayAvailability?.maxAttendeesPerSlot ??
                          sharedAvailConfig?.maxAttendeesPerSlot ??
                          maxAttendeesFallback}
                        /turno
                      </span>
                    </div>

                    {!date || !dayAvailability ? (
                      <p className="text-xs text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3">
                        Seleccione un día habilitado en el calendario para ver los horarios disponibles.
                      </p>
                    ) : !dayAvailability.isOpen ? (
                      <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded px-3 py-2">
                        {dayAvailability.reason ||
                          'No hay horarios disponibles para esta fecha.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {dayAvailability.slots.map((slot) => {
                          const active = timeSlot === slot.time;
                          const enoughRoom =
                            slot.remainingAttendees >= computedTotalAttendees;
                          const rangeLabel = slot.endTime
                            ? `${formatSlot12h(slot.time)} – ${formatSlot12h(slot.endTime)}`
                            : formatSlot12h(slot.time);
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setTimeSlot(slot.time)}
                              className={`w-full px-3 py-2.5 text-left text-xs rounded-md border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-between gap-2 ${
                                active
                                  ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                                  : enoughRoom
                                    ? 'bg-[#F9F9F7] text-[#1A1A1A] border-[#CBD5E1] hover:border-[#0F2C59]'
                                    : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="block font-mono font-semibold truncate">
                                  {rangeLabel}
                                </span>
                                {slot.label && (
                                  <span className="block text-[10px] opacity-80 truncate">
                                    {slot.label}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-mono shrink-0 opacity-90">
                                {slot.remainingAttendees} cupos
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {selectedSlotInfo &&
                      computedTotalAttendees > selectedSlotInfo.remainingAttendees && (
                        <p className="mt-2 text-[11px] text-[#991B1B]">
                          El grupo ({computedTotalAttendees} personas) excede el cupo restante ({selectedSlotInfo.remainingAttendees}) de este horario.
                        </p>
                      )}
                  </div>
                </div>
              </div>

              {/* Adaptive Fields */}
              {visitorType === 'Institución Educativa' ? (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F9F9F7] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#0F2C59]">
                    Datos de la institución educativa
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Nombre del plantel / universidad *
                      </label>
                      <input
                        type="text"
                        required
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="Ej: U.E. Liceo Baralt / Universidad del Zulia"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Nivel educativo *
                      </label>
                      <select
                        value={educationLevel}
                        onChange={(e) =>
                          setEducationLevel(e.target.value as GuidedTourEducationLevel)
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      >
                        {EDUCATION_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Grado / Año / Semestre
                      </label>
                      <input
                        type="text"
                        value={gradeOrSemester}
                        onChange={(e) => setGradeOrSemester(e.target.value)}
                        placeholder="Ej: 4.º año, 3.er semestre"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Cantidad de estudiantes *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        required
                        value={studentsCount}
                        onChange={(e) => setStudentsCount(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Docentes / acompañantes
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={companionsCount}
                        onChange={(e) => setCompanionsCount(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F9F9F7] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#0F2C59]">
                    Datos de procedencia y grupo
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Nombre de familia o grupo (opcional)
                      </label>
                      <input
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="Ej: Familia Mendoza"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#B48A3E]" />
                          Cantidad de visitantes *
                        </span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={expectedVisitors}
                        onChange={(e) => setExpectedVisitors(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        Ciudad de procedencia
                      </label>
                      <input
                        type="text"
                        value={originCity}
                        onChange={(e) => setOriginCity(e.target.value)}
                        placeholder="Ej: Caracas, Mérida, Bogotá"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                        País
                      </label>
                      <input
                        type="text"
                        value={originCountry}
                        onChange={(e) => setOriginCountry(e.target.value)}
                        placeholder="Ej: Venezuela"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    {visitorType === 'Institución Educativa'
                      ? 'Docente / responsable *'
                      : 'Nombre y apellido *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Cédula / documento (opcional)
                  </label>
                  <input
                    type="text"
                    value={contactIdNumber}
                    onChange={(e) => setContactIdNumber(e.target.value)}
                    placeholder="Ej: V-12345678"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Correo electrónico (confirmación) *
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Ej: 0414-1234567"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Idioma preferido
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  >
                    <option value="Español">Español</option>
                    <option value="Inglés">Inglés</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Motivo o tema de interés (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={interestNotes}
                    onChange={(e) => setInterestNotes(e.target.value)}
                    placeholder="Ej: Historia colonial de Maracaibo, arquitectura, archivos fotográficos..."
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              {submitError && (
                <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs text-[#4A5568]">
                  Total estimado:{' '}
                  <strong className="font-mono text-[#0F2C59]">
                    {computedTotalAttendees}{' '}
                    {computedTotalAttendees === 1 ? 'persona' : 'personas'}
                  </strong>
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-4 py-2 text-sm font-medium text-[#4A5568] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {submitting ? 'Enviando solicitud...' : 'Solicitar visita guiada'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
