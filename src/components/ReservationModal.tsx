import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ARCHIVAL_DOCUMENTS } from '../data/collections';
import { notifySyncChange, subscribeSyncChange } from '../utils/syncChannel';
import type {
  ArchivalDocument,
  DayAvailability,
  ReadingRoomReservation,
  RegisteredUser,
  ReservedItem,
  TimeSlotConfig,
  UserProfileType,
} from '../types/archive';

interface ReservationModalProps {
  isOpen: boolean;
  catalogDocuments?: ArchivalDocument[];
  configuredInstitutions?: string[];
  publicReservationsEnabled?: boolean;
  basketItems: ReservedItem[];
  maxItems: number;
  onRemoveItem: (id: string) => void;
  onAddItem: (item: ReservedItem) => boolean;
  onClearBasket: () => void;
  onReservationCreated?: () => void;
  onClose: () => void;
}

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

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const WEEKDAY_FULL_LABELS: Record<number, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  0: 'Domingo',
};

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const USER_PROFILES: UserProfileType[] = [
  'Estudiante de primaria',
  'Estudiante de secundaria',
  'Estudiante universitario',
  'Investigador',
  'Historiador',
];

const ZULIA_MUNICIPALITIES = [
  'Maracaibo',
  'San Francisco',
  'Cabimas',
  'Lagunillas',
  'Mara',
  'Almirante Padilla',
  'Miranda',
  'Santa Rita',
  'Simón Bolívar',
  'Valmore Rodríguez',
  'Baralt',
  'Machiques de Perijá',
  'Rosario de Perijá',
  'Jesús Enrique Lossada',
  'La Cañada de Urdaneta',
  'Catatumbo',
  'Colón',
  'Francisco Javier Pulgar',
  'Jesús María Semprún',
  'Sucre',
  'Guajira',
  'Otro municipio / estado',
];

const COMMON_PARISHES = [
  'Bolívar',
  'Chiquinquirá',
  'Olegario Villalobos',
  'Santa Lucía',
  'Coquivacoa',
  'Juana de Ávila',
  'Cristo de Aranza',
  'Cacique Mara',
  'Cecilio Acosta',
  'Caracciolo Parra Pérez',
  'San Francisco',
  'Domitila Flores',
  'Carmen Herrera',
  'Alonso de Ojeda',
];

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatSlot12h(hhmm: string): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function ReservationModal({
  isOpen,
  catalogDocuments = ARCHIVAL_DOCUMENTS,
  configuredInstitutions = [],
  publicReservationsEnabled = true,
  basketItems,
  maxItems,
  onRemoveItem,
  onAddItem,
  onClearBasket,
  onReservationCreated,
  onClose,
}: ReservationModalProps) {
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(today.getMonth());
  const [monthDays, setMonthDays] = useState<DayAvailability[]>([]);
  const [availabilityConfig, setAvailabilityConfig] = useState<{
    enabledWeekdays: number[];
    timeSlots: TimeSlotConfig[];
  } | null>(null);
  const [loadingMonth, setLoadingMonth] = useState<boolean>(false);
  const [availabilitySyncTick, setAvailabilitySyncTick] = useState<number>(0);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [quickAddId, setQuickAddId] = useState<string>('');
  const [selectedInstitution, setSelectedInstitution] = useState<string>('');

  const [userMode, setUserMode] = useState<'registered' | 'unregistered'>('registered');

  // Registered user real-time lookup state
  const [lookupCedula, setLookupCedula] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupStatus, setLookupStatus] = useState<
    'idle' | 'found' | 'not_found' | 'error'
  >('idle');
  const [foundUser, setFoundUser] = useState<RegisteredUser | null>(null);

  // Unregistered user registration form state
  const [regCedula, setRegCedula] = useState<string>('');
  const [firstName, setFirstName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');
  const [visitorPhone, setVisitorPhone] = useState<string>('');
  const [visitorEmail, setVisitorEmail] = useState<string>('');
  const [municipality, setMunicipality] = useState<string>('Maracaibo');
  const [parish, setParish] = useState<string>('');
  const [userProfile, setUserProfile] = useState<UserProfileType>('Investigador');
  const [visitorBirthDate, setVisitorBirthDate] = useState<string>('');
  const [emailConsent, setEmailConsent] = useState<boolean>(false);

  const [researchTopic, setResearchTopic] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [confirmedReservation, setConfirmedReservation] =
    useState<ReadingRoomReservation | null>(null);
  const [confirmationEmailSent, setConfirmationEmailSent] = useState<boolean>(false);
  const [confirmationEmailMessage, setConfirmationEmailMessage] = useState<string>('');

  const todayIso = getTodayIso();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const institutionOptions = useMemo(() => {
    const unique = new Map<string, string>();
    const addInst = (raw?: string) => {
      const clean = (raw || '').trim();
      if (!clean || clean === 'Todas las instituciones') return;
      const key = clean.toLowerCase();
      if (!unique.has(key)) unique.set(key, clean);
    };
    for (const inst of configuredInstitutions) addInst(inst);
    for (const doc of catalogDocuments) addInst(doc.institution || 'Acervo Histórico');
    for (const item of basketItems) addInst(item.institution || 'Acervo Histórico');
    if (unique.size === 0) {
      addInst('Acervo Histórico');
      addInst('Casa de la Capitulación');
      addInst('Museo Histórico Rafael Urdaneta');
    }
    return Array.from(unique.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [configuredInstitutions, catalogDocuments, basketItems]);

  const lockedBasketInstitution = useMemo(() => {
    if (basketItems.length === 0) return '';
    return (basketItems[0].institution || 'Acervo Histórico').trim() || 'Acervo Histórico';
  }, [basketItems]);

  const activeInstitution =
    lockedBasketInstitution ||
    selectedInstitution ||
    institutionOptions[0] ||
    'Acervo Histórico';

  useEffect(() => {
    if (lockedBasketInstitution) {
      setSelectedInstitution(lockedBasketInstitution);
    } else if (!selectedInstitution && institutionOptions[0]) {
      setSelectedInstitution(institutionOptions[0]);
    }
  }, [lockedBasketInstitution, selectedInstitution, institutionOptions]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setConfirmedReservation(null);
    setConfirmationEmailSent(false);
    setConfirmationEmailMessage('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const fetchMonth = async () => {
      setLoadingMonth(true);
      try {
        const res = await fetch(
          `/api/availability?month=${encodeURIComponent(toMonthKey(viewYear, viewMonth))}&fresh=1&_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) throw new Error('Error consultando disponibilidad');
        const data = (await res.json()) as {
          days: DayAvailability[];
          config?: {
            enabledWeekdays?: number[];
            timeSlots?: TimeSlotConfig[];
          };
        };
        if (!cancelled) {
          setMonthDays(data.days || []);
          if (data.config) {
            setAvailabilityConfig({
              enabledWeekdays: Array.isArray(data.config.enabledWeekdays)
                ? data.config.enabledWeekdays
                : [],
              timeSlots: Array.isArray(data.config.timeSlots)
                ? data.config.timeSlots.filter((s) => s.enabled)
                : [],
            });
          }
          // Auto-select first open upcoming date if none selected in this month
          setSelectedDate((prev) => {
            const stillValid = data.days.find(
              (d) => d.date === prev && d.isOpen && d.date >= todayIso
            );
            if (stillValid) return prev;
            const firstAvailable = data.days.find(
              (d) => d.isOpen && d.date >= todayIso
            );
            return firstAvailable ? firstAvailable.date : '';
          });
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('No se pudo cargar la disponibilidad del calendario.');
        }
      } finally {
        if (!cancelled) {
          setLoadingMonth(false);
        }
      }
    };

    void fetchMonth();
    return () => {
      cancelled = true;
    };
  }, [isOpen, viewYear, viewMonth, todayIso, availabilitySyncTick]);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeSyncChange((message) => {
      if (message.source === 'admin') {
        setAvailabilitySyncTick((t) => t + 1);
      }
    });
  }, [isOpen]);

  const selectedDayData = useMemo(
    () => monthDays.find((d) => d.date === selectedDate) ?? null,
    [monthDays, selectedDate]
  );

  useEffect(() => {
    if (!selectedDayData) {
      setSelectedTime('');
      return;
    }
    const currentValid = selectedDayData.slots.find(
      (s) => s.time === selectedTime && s.available
    );
    if (!currentValid) {
      const firstSlot = selectedDayData.slots.find((s) => s.available);
      setSelectedTime(firstSlot ? firstSlot.time : '');
    }
  }, [selectedDayData, selectedTime]);

  // Real-time lookup in registered users database when userMode === 'registered'
  useEffect(() => {
    if (!isOpen || userMode !== 'registered') return;

    const digits = lookupCedula.replace(/\D/g, '');
    if (digits.length < 5) {
      setFoundUser(null);
      setLookupStatus('idle');
      setLookupLoading(false);
      return;
    }

    let cancelled = false;
    setLookupLoading(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/users/lookup?cedula=${encodeURIComponent(lookupCedula.trim())}`
        );
        if (cancelled) return;
        if (res.status === 404) {
          setFoundUser(null);
          setLookupStatus('not_found');
          return;
        }
        if (!res.ok) {
          setFoundUser(null);
          setLookupStatus('error');
          return;
        }
        const data = (await res.json()) as { found: boolean; user?: RegisteredUser };
        if (data.found && data.user) {
          setFoundUser(data.user);
          setLookupStatus('found');
        } else {
          setFoundUser(null);
          setLookupStatus('not_found');
        }
      } catch {
        if (!cancelled) {
          setFoundUser(null);
          setLookupStatus('error');
        }
      } finally {
        if (!cancelled) {
          setLookupLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, userMode, lookupCedula]);

  if (!isOpen) return null;

  const firstDayOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  // Convert Sunday=0..Saturday=6 into Monday-first offset 0..6
  const leadingEmptyCells = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;

  const availableToQuickAdd = catalogDocuments.filter((doc) => {
    const alreadyInBasket = basketItems.some((item) => item.id === doc.id);
    if (alreadyInBasket) return false;
    const docInst = (doc.institution || 'Acervo Histórico').trim().toLowerCase();
    return docInst === activeInstitution.trim().toLowerCase();
  });

  const handleQuickAdd = (docId: string) => {
    setQuickAddId('');
    const found = catalogDocuments.find((d) => d.id === docId);
    if (!found) return;
    const ok = onAddItem({
      id: found.id,
      title: found.title,
      referenceCode: found.referenceCode,
      category: found.category,
      fundName: found.fundName,
      institution: (found.institution || '').trim() || 'Acervo Histórico',
    });
    if (!ok) {
      setErrorMsg(
        `Solo puede reservar documentos pertenecientes a una misma institución por cada reserva («${activeInstitution}»).`
      );
    } else {
      setErrorMsg('');
    }
  };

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

  const handleSubmitReservation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!publicReservationsEnabled) {
      setErrorMsg(
        'Las reservaciones en línea están temporalmente deshabilitadas por mantenimiento administrativo.'
      );
      return;
    }

    if (basketItems.length === 0) {
      setErrorMsg('Debe seleccionar al menos un documento o libro para reservar su turno.');
      return;
    }

    const uniqueBasketInstitutions = new Set(
      basketItems.map((it) =>
        ((it.institution || 'Acervo Histórico').trim() || 'Acervo Histórico').toLowerCase()
      )
    );
    if (uniqueBasketInstitutions.size > 1) {
      setErrorMsg(
        'Solo puede reservar documentos pertenecientes a una misma institución por cada reserva. Retire las piezas de otra institución antes de confirmar.'
      );
      return;
    }

    if (!selectedDate || !selectedTime) {
      setErrorMsg('Seleccione una fecha y un bloque horario disponible en el calendario.');
      return;
    }

    if (userMode === 'registered') {
      if (!foundUser) {
        setErrorMsg(
          'Ingrese una cédula registrada válida para cargar sus datos o seleccione «Usuario No Registrado».'
        );
        return;
      }
    } else {
      if (
        !regCedula.trim() ||
        !firstName.trim() ||
        !lastName.trim() ||
        !visitorPhone.trim() ||
        !visitorEmail.trim() ||
        !municipality.trim() ||
        !parish.trim()
      ) {
        setErrorMsg(
          'Complete todos los campos del registro: cédula, nombre, apellido, teléfono, correo, municipio y parroquia.'
        );
        return;
      }
    }

    if (!researchTopic.trim()) {
      setErrorMsg('Indique el tema de investigación o propósito de la consulta.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload =
        userMode === 'registered'
          ? {
              institution: activeInstitution,
              date: selectedDate,
              timeSlot: selectedTime,
              registrationMode: 'registered',
              visitorIdNumber: foundUser!.cedula,
              researchTopic: researchTopic.trim(),
              items: basketItems,
            }
          : {
              institution: activeInstitution,
              date: selectedDate,
              timeSlot: selectedTime,
              registrationMode: 'unregistered',
              visitorIdNumber: regCedula.trim(),
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              visitorPhone: visitorPhone.trim(),
              visitorEmail: visitorEmail.trim(),
              municipality: municipality.trim(),
              parish: parish.trim(),
              userProfile,
              birthDate: visitorBirthDate.trim() || undefined,
              emailConsent,
              researchTopic: researchTopic.trim(),
              items: basketItems,
            };

      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as {
        reservation?: ReadingRoomReservation;
        confirmationEmailSent?: boolean;
        confirmationEmailMessage?: string;
        error?: string;
      };

      if (!response.ok || !data.reservation) {
        setErrorMsg(data.error || 'No fue posible registrar la reservación.');
        return;
      }

      setConfirmedReservation(data.reservation);
      setConfirmationEmailSent(Boolean(data.confirmationEmailSent));
      setConfirmationEmailMessage(data.confirmationEmailMessage || '');
      onClearBasket();
      notifySyncChange('public');
      onReservationCreated?.();
    } catch {
      setErrorMsg('Error de conexión al enviar la reservación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-reserva-titulo"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#B48A3E]">
              Sala de Lectura · Maracaibo
            </p>
            <h2
              id="modal-reserva-titulo"
              className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]"
            >
              Confirmar reservación de documentos en sala
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de reservación"
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {confirmedReservation ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="w-6 h-6 text-[#0F2C59] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h3 className="font-serif text-2xl font-semibold text-[#1A1A1A]">
                  Reservación enviada al administrador
                </h3>
                <p className="mt-1 text-sm text-[#4A5568] leading-relaxed">
                  Su solicitud fue registrada en la bandeja de la Sala de Lectura. Presente el código de reservación al ingresar con su documento de identidad vigente.
                </p>
                {confirmationEmailSent ? (
                  <p className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md">
                    <Mail className="w-3.5 h-3.5 text-[#B48A3E] shrink-0" aria-hidden="true" />
                    <span>
                      {confirmationEmailMessage ||
                        `Enviamos su pase digital y confirmación a ${confirmedReservation.visitorEmail}.`}
                    </span>
                  </p>
                ) : confirmationEmailMessage ? (
                  <p className="mt-2.5 inline-flex items-start gap-2 px-3 py-2 text-xs text-[#7C4A03] bg-[#FFFBEB] border border-[#FDE68A] rounded-md leading-relaxed">
                    <Mail className="w-3.5 h-3.5 text-[#B48A3E] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Su reservación quedó registrada correctamente, pero el correo automático no pudo enviarse: {confirmationEmailMessage}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <dl className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-5 space-y-2.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Código de reservación</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                    {confirmedReservation.reservationCode}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Institución solicitada</dt>
                  <dd className="font-medium text-[#0F2C59] text-right">
                    {confirmedReservation.institution ||
                      confirmedReservation.items[0]?.institution ||
                      'Acervo Histórico'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Fecha programada</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A]">
                    {confirmedReservation.date}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Horario del turno</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A]">
                    {(() => {
                      const matchedSlot = selectedDayData?.slots.find(
                        (s) => s.time === confirmedReservation.timeSlot
                      );
                      return matchedSlot?.endTime
                        ? `${formatSlot12h(confirmedReservation.timeSlot)} – ${formatSlot12h(matchedSlot.endTime)}`
                        : `${confirmedReservation.timeSlot} h`;
                    })()}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Investigador</dt>
                  <dd className="text-[#1A1A1A] text-right">
                    {confirmedReservation.visitorName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Correo</dt>
                  <dd className="text-[#1A1A1A] text-right break-all">
                    {confirmedReservation.visitorEmail}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Estado inicial</dt>
                  <dd className="font-medium text-[#B48A3E]">
                    {confirmedReservation.status}
                  </dd>
                </div>
              </dl>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                  Piezas reservadas ({confirmedReservation.items.length})
                </p>
                <ul className="mt-3 divide-y divide-[#E2E8F0]">
                  {confirmedReservation.items.map((item) => (
                    <li key={item.id} className="py-2 text-xs sm:text-sm">
                      <span className="font-mono text-[#0F2C59] block">
                        {item.referenceCode}
                      </span>
                      <span className="text-[#1A1A1A] font-medium">{item.title}</span>
                      <span className="block text-[11px] text-[#4A5568]">
                        {item.institution || 'Acervo Histórico'} · {item.fundName}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                Volver al portal
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
            {/* Left 5 cols: Consultation Basket Review */}
            <div className="lg:col-span-5 p-6 bg-[#F9F9F7] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                    Documentos seleccionados
                  </h3>
                  <p className="text-xs text-[#4A5568]">
                    Máximo permitido por turno: {maxItems} piezas
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#0F2C59] tabular-nums">
                  {basketItems.length} / {maxItems}
                </span>
              </div>

              {/* Single-Institution Field & Guardrail */}
              <div className="bg-white border border-[#E2E8F0] rounded-md p-3.5 space-y-1.5">
                <label
                  htmlFor="reservation-institution-select"
                  className="block text-xs font-medium text-[#1A1A1A]"
                >
                  Institución a la que pertenece el documento *
                </label>
                <select
                  id="reservation-institution-select"
                  value={activeInstitution}
                  disabled={Boolean(lockedBasketInstitution)}
                  onChange={(e) => {
                    setSelectedInstitution(e.target.value);
                    setQuickAddId('');
                    setErrorMsg('');
                  }}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-medium bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#0F2C59] disabled:opacity-85 disabled:cursor-not-allowed"
                >
                  {institutionOptions.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#4A5568] leading-snug">
                  {lockedBasketInstitution
                    ? `Bloqueado a «${lockedBasketInstitution}». Solo puede reservar documentos de una misma institución por cada reserva (vacíe la carpeta si desea cambiar de institución).`
                    : 'Solo podrá incluir documentos pertenecientes a la institución seleccionada en esta reserva.'}
                </p>
              </div>

              {basketItems.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-md p-4 text-xs sm:text-sm text-[#4A5568]">
                  Su carpeta de consulta está vacía. Agregue documentos de <strong className="text-[#0F2C59]">{activeInstitution}</strong> desde el catálogo o seleccione uno a continuación.
                </div>
              ) : (
                <ul className="bg-white border border-[#E2E8F0] rounded-md divide-y divide-[#E2E8F0]">
                  {basketItems.map((item) => (
                    <li
                      key={item.id}
                      className="p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[#0F2C59] tabular-nums">
                          {item.referenceCode}
                        </p>
                        <p className="text-xs sm:text-sm font-medium text-[#1A1A1A] leading-snug mt-0.5">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#4A5568] mt-0.5">
                          {item.institution || 'Acervo Histórico'} · {item.fundName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={`Quitar ${item.title}`}
                        className="p-1.5 text-[#4A5568] hover:text-[#9A3412] hover:bg-[#F9F9F7] rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {basketItems.length < maxItems && (
                <div>
                  <label
                    htmlFor="quick-add-document"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                  >
                    Añadir pieza de «{activeInstitution}»
                  </label>
                  {availableToQuickAdd.length > 0 ? (
                    <select
                      id="quick-add-document"
                      value={quickAddId}
                      onChange={(e) => handleQuickAdd(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                    >
                      <option value="">Seleccionar documento o libro...</option>
                      {availableToQuickAdd.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.referenceCode} — {doc.title} ({doc.institution || 'Acervo Histórico'})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md px-3 py-2">
                      No hay más piezas disponibles en «{activeInstitution}» para agregar a esta solicitud.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Right 7 cols: Calendly-style Calendar + Slots + Visitor Form */}
            <form
              onSubmit={handleSubmitReservation}
              className="lg:col-span-7 p-6 space-y-6"
              noValidate
            >
              {!publicReservationsEnabled && (
                <div
                  role="status"
                  className="px-4 py-3 text-xs sm:text-sm text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] rounded-md"
                >
                  Las reservaciones en línea están temporalmente deshabilitadas desde la Consola de Administración.
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="px-4 py-3 text-xs sm:text-sm text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                >
                  {errorMsg}
                </div>
              )}

              {availabilityConfig && (
                <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-3.5 py-2.5 text-xs text-[#4A5568] flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <strong className="text-[#1A1A1A]">Días habilitados:</strong>{' '}
                    {availabilityConfig.enabledWeekdays.length > 0
                      ? WEEKDAY_ORDER.filter((wd) =>
                          availabilityConfig.enabledWeekdays.includes(wd)
                        )
                          .map((wd) => WEEKDAY_FULL_LABELS[wd])
                          .join(', ')
                      : 'Sin días habilitados'}
                  </span>
                  {availabilityConfig.timeSlots.length > 0 && (() => {
                    const sorted = [...availabilityConfig.timeSlots].sort((a, b) =>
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

              {/* Step 1: Calendar & Time Slots */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-7">
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                      <Calendar className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                      <span>1. Seleccione fecha</span>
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
                      <span className="px-2 text-xs sm:text-sm font-semibold text-[#1A1A1A] min-w-[118px] text-center">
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

                  <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#4A5568] mb-1.5">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div key={wd} className="py-1">
                        {wd}
                      </div>
                    ))}
                  </div>

                  {loadingMonth ? (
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
                        const isSelected = selectedDate === day.date;

                        return (
                          <button
                            key={day.date}
                            type="button"
                            disabled={!canSelect}
                            onClick={() => setSelectedDate(day.date)}
                            title={day.reason}
                            aria-label={`${day.date}${canSelect ? ` (${day.totalRemaining} cupos disponibles)` : ' (No disponible)'}`}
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

                  {!loadingMonth &&
                    monthDays.length > 0 &&
                    !monthDays.some((d) => d.isOpen && d.date >= todayIso) && (
                      <p className="mt-2 text-[11px] text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded px-2.5 py-1.5">
                        No quedan fechas disponibles en este mes según los días habilitados por la institución.
                      </p>
                    )}
                </div>

                {/* Available Time Slots */}
                <div className="md:col-span-5">
                  <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#4A5568] mb-3">
                    <Clock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>2. Horario disponible</span>
                  </div>

                  {!selectedDate || !selectedDayData ? (
                    <p className="text-xs text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3">
                      Seleccione un día habilitado en el calendario para consultar los bloques horarios.
                    </p>
                  ) : !selectedDayData.isOpen ? (
                    <p className="text-xs text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3">
                      {selectedDayData.reason || 'Sin cupos disponibles en esta fecha.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(() => {
                        const sorted = [...selectedDayData.slots].sort((a, b) =>
                          a.time.localeCompare(b.time)
                        );
                        const firstStart = sorted[0]?.time;
                        const lastEnd = sorted.reduce<string>((latest, s) => {
                          const c = s.endTime || s.time;
                          return !latest || c > latest ? c : latest;
                        }, '');
                        return (
                          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded px-2.5 py-1.5 space-y-0.5">
                            <p className="text-[11px] text-[#4A5568] font-mono tabular-nums">
                              Fecha: {selectedDate}
                            </p>
                            {firstStart && lastEnd && (
                              <p className="text-[11px] font-medium text-[#0F2C59]">
                                Horario de servicio: {formatSlot12h(firstStart)} –{' '}
                                {formatSlot12h(lastEnd)}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                      <div className="space-y-1.5">
                        {selectedDayData.slots.map((slot) => {
                          const active = selectedTime === slot.time;
                          const displayRange =
                            slot.endTime && !slot.label.includes('–') && !slot.label.includes('-')
                              ? `${slot.label} – ${formatSlot12h(slot.endTime)}`
                              : slot.label;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setSelectedTime(slot.time)}
                              className={`w-full px-3 py-2 rounded-md border text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                                active
                                  ? 'bg-[#0F2C59] text-white border-[#0F2C59] cursor-pointer'
                                  : slot.available
                                    ? 'bg-white text-[#1A1A1A] border-[#E2E8F0] hover:border-[#0F2C59] cursor-pointer'
                                    : 'bg-[#F9F9F7] text-[#94A3B8] border-[#E2E8F0] cursor-not-allowed'
                              }`}
                            >
                              <span className="font-mono tabular-nums font-medium">
                                {displayRange}
                              </span>
                              <span
                                className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                  active ? 'text-[#E6C98F]' : 'text-[#4A5568]'
                                }`}
                              >
                                {slot.available ? `${slot.remaining} cupos` : 'Completo'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2: Visitor Form (Selected Focus Element) */}
              <div className="pt-5 border-t border-[#E2E8F0] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                    3. Datos del usuario
                  </p>

                  {/* Mode Selector: Usuario Registrado vs Usuario No Registrado */}
                  <div
                    role="group"
                    aria-label="Tipo de usuario"
                    className="inline-flex p-1 bg-[#F1F0EC] border border-[#E2E8F0] rounded-md"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setUserMode('registered');
                        setErrorMsg('');
                      }}
                      aria-pressed={userMode === 'registered'}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        userMode === 'registered'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Usuario Registrado</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMode('unregistered');
                        setErrorMsg('');
                      }}
                      aria-pressed={userMode === 'unregistered'}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        userMode === 'unregistered'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Usuario No Registrado</span>
                    </button>
                  </div>
                </div>

                {userMode === 'registered' ? (
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor="lookup-cedula"
                        className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                      >
                        N° de Cédula de identidad *
                      </label>
                      <div className="relative">
                        <Search
                          className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="lookup-cedula"
                          type="text"
                          value={lookupCedula}
                          onChange={(e) => setLookupCedula(e.target.value)}
                          placeholder="Ingrese su cédula (ej. V-12.480.912 o 12480912)..."
                          className="w-full pl-9 pr-4 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[#4A5568]">
                        Búsqueda en tiempo real en la base de datos de investigadores y usuarios registrados.
                      </p>
                    </div>

                    {lookupLoading && (
                      <div className="px-4 py-3 text-xs text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
                        Buscando cédula en la base de datos...
                      </div>
                    )}

                    {!lookupLoading && lookupStatus === 'found' && foundUser && (
                      <div className="bg-[#F9F9F7] border border-[#0F2C59]/30 rounded-md p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                          <span className="text-xs font-semibold text-[#0F2C59]">
                            Usuario localizado en base de datos
                          </span>
                          <span className="font-mono text-xs text-[#1A1A1A] font-medium">
                            {foundUser.cedula}
                          </span>
                        </div>
                        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                          <div>
                            <dt className="text-[#4A5568]">Nombre y apellido</dt>
                            <dd className="font-medium text-[#1A1A1A]">
                              {foundUser.firstName} {foundUser.lastName}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#4A5568]">Perfil de usuario</dt>
                            <dd className="font-medium text-[#1A1A1A]">
                              {foundUser.profile}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[#4A5568]">Teléfono</dt>
                            <dd className="font-mono text-[#1A1A1A]">{foundUser.phone}</dd>
                          </div>
                          <div>
                            <dt className="text-[#4A5568]">Email</dt>
                            <dd className="text-[#1A1A1A] break-all">{foundUser.email}</dd>
                          </div>
                          <div>
                            <dt className="text-[#4A5568]">Municipio</dt>
                            <dd className="text-[#1A1A1A]">{foundUser.municipality}</dd>
                          </div>
                          <div>
                            <dt className="text-[#4A5568]">Parroquia</dt>
                            <dd className="text-[#1A1A1A]">{foundUser.parish}</dd>
                          </div>
                          <div className="sm:col-span-2">
                            <dt className="text-[#4A5568]">Autorización de comunicaciones por email</dt>
                            <dd className="mt-0.5">
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${
                                  foundUser.emailConsent === false
                                    ? 'text-[#4A5568] bg-[#F1F5F9] border-[#CBD5E1]'
                                    : 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                }`}
                              >
                                {foundUser.emailConsent === false
                                  ? foundUser.emailUnsubscribedAt
                                    ? `Dado de baja (${new Date(foundUser.emailUnsubscribedAt).toLocaleDateString('es-VE')})`
                                    : 'No autoriza envíos por email'
                                  : 'Autorizado para recibir emails del Acervo Histórico'}
                              </span>
                            </dd>
                          </div>
                        </dl>
                      </div>
                    )}

                    {!lookupLoading && lookupStatus === 'not_found' && (
                      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-[#92400E]">
                          No se encontró ningún usuario registrado con la cédula{' '}
                          <strong className="font-mono">{lookupCedula}</strong>.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setRegCedula(lookupCedula.trim());
                            setUserMode('unregistered');
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded transition-colors cursor-pointer shrink-0"
                        >
                          Registrarme con esta cédula
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                    <p className="text-xs text-[#4A5568]">
                      Complete su registro de usuario. Su N° de Cédula quedará guardado como clave para futuras reservaciones.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="reg-cedula"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          N° de Cédula de identidad (clave) *
                        </label>
                        <input
                          id="reg-cedula"
                          type="text"
                          required
                          value={regCedula}
                          onChange={(e) => setRegCedula(e.target.value)}
                          placeholder="Ej. V-18.450.320"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-perfil"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Perfil de usuario *
                        </label>
                        <select
                          id="reg-perfil"
                          value={userProfile}
                          onChange={(e) =>
                            setUserProfile(e.target.value as UserProfileType)
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        >
                          {USER_PROFILES.map((profile) => (
                            <option key={profile} value={profile}>
                              {profile}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-nombre"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Nombre *
                        </label>
                        <input
                          id="reg-nombre"
                          type="text"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="Ej. María Eugenia"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-apellido"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Apellido *
                        </label>
                        <input
                          id="reg-apellido"
                          type="text"
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="Ej. Urdaneta"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-telefono"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Teléfono *
                        </label>
                        <input
                          id="reg-telefono"
                          type="tel"
                          required
                          value={visitorPhone}
                          onChange={(e) => setVisitorPhone(e.target.value)}
                          placeholder="+58 414-000-0000"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-email"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Email *
                        </label>
                        <input
                          id="reg-email"
                          type="email"
                          required
                          value={visitorEmail}
                          onChange={(e) => setVisitorEmail(e.target.value)}
                          placeholder="usuario@correo.com"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reg-municipio"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Municipio *
                        </label>
                        <select
                          id="reg-municipio"
                          value={municipality}
                          onChange={(e) => setMunicipality(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        >
                          {ZULIA_MUNICIPALITIES.map((mun) => (
                            <option key={mun} value={mun}>
                              {mun}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-parroquia"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Parroquia *
                        </label>
                        <input
                          id="reg-parroquia"
                          type="text"
                          list="parroquias-zulia-list"
                          required
                          value={parish}
                          onChange={(e) => setParish(e.target.value)}
                          placeholder="Ej. Chiquinquirá"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                        <datalist id="parroquias-zulia-list">
                          {COMMON_PARISHES.map((p) => (
                            <option key={p} value={p} />
                          ))}
                        </datalist>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="reg-cumpleanos"
                          className="block text-xs font-medium text-[#1A1A1A] mb-1"
                        >
                          Fecha de nacimiento / cumpleaños (opcional)
                        </label>
                        <input
                          id="reg-cumpleanos"
                          type="date"
                          min="1900-01-01"
                          max={todayIso}
                          value={visitorBirthDate}
                          onChange={(e) => setVisitorBirthDate(e.target.value)}
                          className="w-full sm:w-1/2 px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                        />
                      </div>

                      <div className="sm:col-span-2 pt-1">
                        <label
                          htmlFor="reg-email-consent"
                          className="flex items-start gap-2.5 p-3 bg-white border border-[#E2E8F0] rounded-md cursor-pointer hover:border-[#0F2C59]/60 transition-colors"
                        >
                          <input
                            id="reg-email-consent"
                            type="checkbox"
                            checked={emailConsent}
                            onChange={(e) => setEmailConsent(e.target.checked)}
                            className="mt-0.5 rounded border-[#CBD5E1] text-[#0F2C59] focus:ring-[#0F2C59]"
                          />
                          <span className="text-xs text-[#1A1A1A] leading-relaxed">
                            <strong>Autorización de envío de emails (Buenas prácticas anti-spam):</strong>{' '}
                            Autorizo al Acervo Histórico del Estado Zulia a enviarme correos electrónicos institucionales, entregas del Blog histórico y comunicados académicos.{' '}
                            <span className="text-[#4A5568]">
                              (Opcional; podrá darse de baja automáticamente con un clic en cualquier correo).
                            </span>
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="res-tema"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    Tema de investigación o propósito de la consulta *
                  </label>
                  <textarea
                    id="res-tema"
                    rows={2}
                    required
                    value={researchTopic}
                    onChange={(e) => setResearchTopic(e.target.value)}
                    placeholder="Describa brevemente el propósito de su consulta en sala..."
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:text-[#1A1A1A] rounded-md transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    basketItems.length === 0 ||
                    !selectedDate ||
                    !selectedTime ||
                    (userMode === 'registered' && !foundUser)
                  }
                  className={`px-5 py-2 text-xs sm:text-sm font-medium text-white rounded-md transition-colors ${
                    submitting ||
                    basketItems.length === 0 ||
                    !selectedDate ||
                    !selectedTime ||
                    (userMode === 'registered' && !foundUser)
                      ? 'bg-[#94A3B8] cursor-not-allowed'
                      : 'bg-[#0F2C59] hover:bg-[#0B2246] cursor-pointer'
                  }`}
                >
                  {submitting
                    ? 'Procesando...'
                    : userMode === 'unregistered'
                      ? 'Registrar y confirmar reservación'
                      : 'Confirmar reservación'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
