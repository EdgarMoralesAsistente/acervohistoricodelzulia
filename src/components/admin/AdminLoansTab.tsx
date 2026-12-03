import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Plus,
  QrCode,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AvailabilityConfig,
  InventoryRecord,
  LoanItemConditionStatus,
  LoanItemRecord,
  LoanStatus,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  StaffAccount,
} from '../../types/archive';
import {
  parseInventoryQrScan,
  type ScannedInventoryBookResult,
} from '../../utils/inventoryQr';
import { QrScannerBox } from './QrScannerBox';

interface AdminLoansTabProps {
  loans: ReadingRoomLoan[];
  reservations: ReadingRoomReservation[];
  inventory: InventoryRecord[];
  registeredUsers: RegisteredUser[];
  staffAccounts: StaffAccount[];
  availability?: AvailabilityConfig | null;
  selectedLoanId: string;
  onSelectLoanId: (id: string) => void;
  onCreateLoan: (payload: {
    reservationId?: string;
    visitorName?: string;
    visitorIdNumber?: string;
    visitorEmail?: string;
    items?: LoanItemRecord[];
    tableNumber: string;
    custodianName: string;
    dueTime: string;
    notes: string;
    deliverImmediately: boolean;
  }) => Promise<boolean>;
  onUpdateLoan: (
    id: string,
    payload: {
      status?: LoanStatus;
      tableNumber?: string;
      custodianName?: string;
      notes?: string;
      items?: LoanItemRecord[];
    }
  ) => Promise<void>;
  onJumpToReservations: () => void;
}

const LOAN_STATUS_FILTERS: Array<'Todos' | LoanStatus> = [
  'Todos',
  'Por entregar',
  'Activo en sala',
  'Devolución parcial',
  'Devuelto',
  'Con incidencia',
];

const ITEM_STATUS_OPTIONS: LoanItemConditionStatus[] = [
  'En preparación',
  'Entregado en sala',
  'Devuelto',
  'Con observación',
];

function getLoanStatusClasses(status: LoanStatus): string {
  switch (status) {
    case 'Activo en sala':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Por entregar':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Devolución parcial':
      return 'text-[#B48A3E] bg-[#FEFCE8] border-[#FDE047]';
    case 'Devuelto':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'Con incidencia':
      return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
  }
}

export function AdminLoansTab({
  loans,
  reservations,
  inventory,
  registeredUsers,
  staffAccounts,
  availability,
  selectedLoanId,
  onSelectLoanId,
  onCreateLoan,
  onUpdateLoan,
  onJumpToReservations,
}: AdminLoansTabProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | LoanStatus>('Todos');
  const [showNewLoanModal, setShowNewLoanModal] = useState<boolean>(false);

  // Eligible reservations (not cancelled, not already having an open non-returned loan)
  const eligibleReservations = useMemo(() => {
    const openReservationIds = new Set(
      loans.filter((l) => l.status !== 'Devuelto').map((l) => l.reservationId)
    );
    return reservations.filter(
      (r) =>
        r.status !== 'Cancelada' &&
        r.status !== 'Completada' &&
        !openReservationIds.has(r.id)
    );
  }, [reservations, loans]);

  // Modal state
  const [loanMode, setLoanMode] = useState<'direct' | 'reservation'>('direct');
  const [newResId, setNewResId] = useState<string>('');
  const [visitorCedulaSearch, setVisitorCedulaSearch] = useState<string>('');
  const [visitorName, setVisitorName] = useState<string>('');
  const [visitorIdNumber, setVisitorIdNumber] = useState<string>('');
  const [visitorEmail, setVisitorEmail] = useState<string>('');
  const [scannedItems, setScannedItems] = useState<LoanItemRecord[]>([]);
  const [lastScannedBook, setLastScannedBook] =
    useState<ScannedInventoryBookResult | null>(null);
  const [qrFeedback, setQrFeedback] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [quickInventoryId, setQuickInventoryId] = useState<string>('');

  const [newTable, setNewTable] = useState<string>('Mesa 01 · Sala General');
  const [newCustodian, setNewCustodian] = useState<string>(
    staffAccounts[0]?.fullName ?? 'Archivólogo de guardia'
  );
  const [newDueTime, setNewDueTime] = useState<string>('15:00');
  const [newNotes, setNewNotes] = useState<string>('');
  const [deliverNow, setDeliverNow] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');

  const filteredLoans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return loans.filter((loan) => {
      if (statusFilter !== 'Todos' && loan.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        loan.loanCode,
        loan.reservationCode,
        loan.visitorName,
        loan.visitorIdNumber,
        loan.tableNumber,
        ...loan.items.map((i) => `${i.referenceCode} ${i.title}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [loans, searchTerm, statusFilter]);

  const selectedLoan = useMemo(
    () =>
      filteredLoans.find((l) => l.id === selectedLoanId) ?? filteredLoans[0] ?? null,
    [filteredLoans, selectedLoanId]
  );

  const stats = useMemo(() => {
    return {
      total: loans.length,
      pending: loans.filter((l) => l.status === 'Por entregar').length,
      active: loans.filter(
        (l) => l.status === 'Activo en sala' || l.status === 'Devolución parcial'
      ).length,
      returned: loans.filter((l) => l.status === 'Devuelto').length,
    };
  }, [loans]);

  const matchedReservationForLastScan = useMemo(() => {
    if (!lastScannedBook) return null;
    const sig = lastScannedBook.topographicSignature.toLowerCase();
    return (
      eligibleReservations.find((res) =>
        res.items.some((item) => item.referenceCode.toLowerCase() === sig)
      ) ?? null
    );
  }, [lastScannedBook, eligibleReservations]);

  const serviceWindow = useMemo(() => {
    const enabled = (availability?.timeSlots ?? [])
      .filter((s) => s.enabled)
      .sort((a, b) => a.time.localeCompare(b.time));
    if (enabled.length === 0) return null;
    const start = enabled[0].time;
    const end = enabled.reduce<string>((latest, slot) => {
      const c = slot.endTime || slot.time;
      return !latest || c > latest ? c : latest;
    }, '');
    return { start, end };
  }, [availability]);

  const resetModal = () => {
    const defaultRes = eligibleReservations[0];
    const matchedSlot = defaultRes
      ? availability?.timeSlots.find((s) => s.time === defaultRes.timeSlot)
      : undefined;
    setLoanMode(eligibleReservations.length > 0 ? 'reservation' : 'direct');
    setNewResId(defaultRes?.id ?? '');
    setVisitorCedulaSearch('');
    setVisitorName('');
    setVisitorIdNumber('');
    setVisitorEmail('');
    setScannedItems([]);
    setLastScannedBook(null);
    setQrFeedback('');
    setQrError('');
    setQuickInventoryId('');
    setNewDueTime(matchedSlot?.endTime || serviceWindow?.end || '15:00');
    setNewNotes('');
    setModalError('');
    setDeliverNow(true);
  };

  const openModal = () => {
    resetModal();
    setShowNewLoanModal(true);
  };

  const addScannedBookToLoan = (parsed: ScannedInventoryBookResult) => {
    setLastScannedBook(parsed);
    setQrError('');
    setModalError('');

    const itemToAdd: LoanItemRecord = {
      id: parsed.id,
      title: parsed.title,
      referenceCode: parsed.topographicSignature,
      category: parsed.recordClass,
      fundName: parsed.collection,
      itemStatus: deliverNow ? 'Entregado en sala' : 'En preparación',
      conservationNote: parsed.observations || undefined,
    };

    setScannedItems((prev) => {
      const alreadyExists = prev.some(
        (it) =>
          it.id === itemToAdd.id ||
          it.referenceCode.toLowerCase() === itemToAdd.referenceCode.toLowerCase()
      );
      if (alreadyExists) {
        setQrFeedback(
          `El ejemplar «${parsed.title}» (${parsed.topographicSignature}) ya está incluido en este préstamo.`
        );
        return prev;
      }
      if (prev.length >= 5) {
        setQrError('Se alcanzó el límite de 5 piezas por préstamo en sala.');
        return prev;
      }
      setQrFeedback(
        `QR reconocido: se autocompletaron los datos de «${parsed.title}» (${parsed.registroId}).`
      );
      return [...prev, itemToAdd];
    });

    if (parsed.observations) {
      setNewNotes((prev) => {
        if (!prev.trim()) {
          return `${parsed.registroId}: ${parsed.observations}`;
        }
        return prev.includes(parsed.registroId)
          ? prev
          : `${prev} | ${parsed.registroId}: ${parsed.observations}`;
      });
    }
  };

  const handleQrDecoded = (rawText: string) => {
    const parsed = parseInventoryQrScan(rawText, inventory);
    if (!parsed) {
      setQrError(
        'El código escaneado no corresponde a un registro válido del inventario del Acervo.'
      );
      setQrFeedback('');
      return;
    }
    addScannedBookToLoan(parsed);
  };

  const handleLookupVisitorByCedula = (rawQuery: string) => {
    setVisitorCedulaSearch(rawQuery);
    const digits = rawQuery.replace(/\D/g, '');
    if (digits.length < 5) return;
    const found = registeredUsers.find(
      (u) => u.cedula.replace(/\D/g, '') === digits
    );
    if (found) {
      setVisitorName(`${found.firstName} ${found.lastName}`);
      setVisitorIdNumber(found.cedula);
      setVisitorEmail(found.email);
    }
  };

  const handleCreateSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setModalError('');

    if (loanMode === 'reservation') {
      const targetResId = newResId || eligibleReservations[0]?.id;
      if (!targetResId) {
        setModalError(
          'No hay reservaciones disponibles para vincular. Cambie a «Préstamo directo con QR».'
        );
        return;
      }
      setSubmitting(true);
      try {
        const ok = await onCreateLoan({
          reservationId: targetResId,
          items: scannedItems.length > 0 ? scannedItems : undefined,
          tableNumber: newTable,
          custodianName: newCustodian,
          dueTime: newDueTime,
          notes: newNotes,
          deliverImmediately: deliverNow,
        });
        if (ok) {
          setShowNewLoanModal(false);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Direct loan with scanned QR items
    if (!visitorName.trim() || !visitorIdNumber.trim()) {
      setModalError('Ingrese el nombre completo y la cédula de identidad del investigador.');
      return;
    }
    if (scannedItems.length === 0) {
      setModalError(
        'Escanee al menos un código QR (o seleccione un libro del inventario) para registrar el préstamo.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const ok = await onCreateLoan({
        visitorName: visitorName.trim(),
        visitorIdNumber: visitorIdNumber.trim(),
        visitorEmail: visitorEmail.trim(),
        items: scannedItems,
        tableNumber: newTable,
        custodianName: newCustodian,
        dueTime: newDueTime,
        notes: newNotes,
        deliverImmediately: deliverNow,
      });
      if (ok) {
        setShowNewLoanModal(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectedReservationObj = useMemo(
    () => eligibleReservations.find((r) => r.id === (newResId || eligibleReservations[0]?.id)) ?? null,
    [eligibleReservations, newResId]
  );

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <p className="text-xs text-[#4A5568]">Total préstamos</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <p className="text-xs text-[#4A5568]">Por entregar</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#92400E] tabular-nums">
            {stats.pending}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <p className="text-xs text-[#4A5568]">Activos en sala</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
            {stats.active}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <p className="text-xs text-[#4A5568]">Devueltos a bóveda</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#166534] tabular-nums">
            {stats.returned}
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar préstamo (PRE), reserva (RES), investigador o signatura..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
            />
          </div>

          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
            <span>Registrar préstamo en sala (QR)</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {LOAN_STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0F2C59] text-white'
                  : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:text-[#1A1A1A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Loans Table + Item-Level Circulation Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          {filteredLoans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#4A5568]">
              No se encontraron préstamos para los filtros aplicados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-4">Préstamo / Origen</th>
                    <th className="py-3 px-4">Investigador y Mesa</th>
                    <th className="py-3 px-3 text-right">Piezas</th>
                    <th className="py-3 px-4">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredLoans.map((loan) => {
                    const isSelected = selectedLoan?.id === loan.id;
                    return (
                      <tr
                        key={loan.id}
                        onClick={() => onSelectLoanId(loan.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F9F9F7]'
                        }`}
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#0F2C59] text-xs">
                            {loan.loanCode}
                          </p>
                          <p className="font-mono text-[11px] text-[#4A5568]">
                            {loan.reservationCode} · {loan.date}
                          </p>
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-[#1A1A1A]">{loan.visitorName}</p>
                          <p className="text-xs text-[#4A5568]">
                            {loan.tableNumber} · Límite {loan.dueTime} h
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {loan.items.length}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${getLoanStatusClasses(
                              loan.status
                            )}`}
                          >
                            {loan.status}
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

        {/* Loan Item-by-Item Control Drawer */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6">
          {selectedLoan ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <p className="font-mono text-xs text-[#0F2C59] font-medium flex items-center gap-1.5">
                    <span>{selectedLoan.loanCode}</span>
                    <ArrowRight className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                    <span>{selectedLoan.reservationCode}</span>
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
                    {selectedLoan.visitorName}
                  </h3>
                  <p className="text-xs text-[#4A5568]">
                    {selectedLoan.visitorIdNumber} · {selectedLoan.tableNumber}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 text-xs font-medium border rounded ${getLoanStatusClasses(
                    selectedLoan.status
                  )}`}
                >
                  {selectedLoan.status}
                </span>
              </div>

              <dl className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Custodio responsable</dt>
                  <dd className="text-[#1A1A1A] font-medium">{selectedLoan.custodianName}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Fecha y horario turno</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A]">
                    {selectedLoan.date} · {selectedLoan.timeSlot} – {selectedLoan.dueTime}
                  </dd>
                </div>
                {selectedLoan.checkedOutAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A5568]">Entrega en sala</dt>
                    <dd className="font-mono tabular-nums text-[#0F2C59]">
                      {selectedLoan.checkedOutAt} h
                    </dd>
                  </div>
                )}
                {selectedLoan.returnedAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#4A5568]">Devolución registrada</dt>
                    <dd className="font-mono tabular-nums text-[#166534]">
                      {selectedLoan.returnedAt} h
                    </dd>
                  </div>
                )}
              </dl>

              {selectedLoan.notes && (
                <div className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded text-xs text-[#4A5568]">
                  {selectedLoan.notes}
                </div>
              )}

              {/* Per-Item Circulation & Conservation State */}
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568] flex items-center gap-1.5">
                  <BookOpenCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Control individual de piezas ({selectedLoan.items.length})</span>
                </p>

                <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7]">
                  {selectedLoan.items.map((item) => (
                    <li key={item.id} className="p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[#0F2C59] block">
                            {item.referenceCode}
                          </span>
                          <span className="font-medium text-[#1A1A1A]">{item.title}</span>
                        </div>

                        <select
                          value={item.itemStatus}
                          aria-label={`Estado de ${item.referenceCode}`}
                          onChange={(e) => {
                            const nextItemStatus = e.target
                              .value as LoanItemConditionStatus;
                            const nextItems = selectedLoan.items.map((it) =>
                              it.id === item.id
                                ? { ...it, itemStatus: nextItemStatus }
                                : it
                            );
                            const allReturned = nextItems.every(
                              (it) => it.itemStatus === 'Devuelto'
                            );
                            const someReturned = nextItems.some(
                              (it) => it.itemStatus === 'Devuelto'
                            );
                            const hasObs = nextItems.some(
                              (it) => it.itemStatus === 'Con observación'
                            );
                            const derivedStatus: LoanStatus = hasObs
                              ? 'Con incidencia'
                              : allReturned
                                ? 'Devuelto'
                                : someReturned
                                  ? 'Devolución parcial'
                                  : selectedLoan.status;
                            void onUpdateLoan(selectedLoan.id, {
                              items: nextItems,
                              status: derivedStatus,
                            });
                          }}
                          className="px-2 py-1 text-[11px] bg-white border border-[#E2E8F0] rounded text-[#1A1A1A] shrink-0"
                        >
                          {ITEM_STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      {item.conservationNote && (
                        <p className="text-[11px] text-[#4A5568] italic">
                          Nota: {item.conservationNote}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Bulk Loan Workflow Actions */}
              <div className="pt-4 border-t border-[#E2E8F0] space-y-2">
                <p className="text-xs font-medium text-[#4A5568]">
                  Acciones rápidas (sincroniza automáticamente con la reservación)
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedLoan.status !== 'Activo en sala' &&
                    selectedLoan.status !== 'Devuelto' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateLoan(selectedLoan.id, { status: 'Activo en sala' })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
                      >
                        Entregar piezas en sala
                      </button>
                    )}

                  {selectedLoan.status !== 'Devuelto' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateLoan(selectedLoan.id, { status: 'Devuelto' })
                      }
                      className="px-3 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded cursor-pointer"
                    >
                      Registrar devolución total
                    </button>
                  )}

                  {selectedLoan.status !== 'Con incidencia' &&
                    selectedLoan.status !== 'Devuelto' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateLoan(selectedLoan.id, { status: 'Con incidencia' })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded cursor-pointer"
                      >
                        Reportar incidencia
                      </button>
                    )}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#4A5568]">
              Seleccione un préstamo para gestionar la entrega y devolución de piezas en sala.
            </p>
          )}
        </div>
      </div>

      {/* MODAL: REGISTRAR NUEVO PRÉSTAMO EN SALA CON ESCÁNER QR */}
      {showNewLoanModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-loan-modal-title"
          className="fixed inset-0 z-50 bg-[#0F2C59]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowNewLoanModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  Sala de Lectura · Control de Circulación
                </p>
                <h2
                  id="new-loan-modal-title"
                  className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]"
                >
                  Registrar Nuevo Préstamo en Sala
                </h2>
                <p className="mt-0.5 text-xs text-[#4A5568]">
                  Escanee el código QR del libro o documento en inventario para autocompletar automáticamente sus datos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewLoanModal(false)}
                aria-label="Cerrar modal de préstamo"
                className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-5">
              {/* 1. QR Scanner + Inventory Autocomplete */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
                <QrScannerBox onDecodedText={handleQrDecoded} />

                {/* Quick fallback selector from Inventory */}
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                  <label className="text-[11px] font-medium text-[#4A5568] shrink-0">
                    O seleccionar del inventario:
                  </label>
                  <select
                    value={quickInventoryId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setQuickInventoryId(id);
                      const inv = inventory.find((item) => item.id === id);
                      if (inv) {
                        addScannedBookToLoan({
                          matchedRecord: inv,
                          id: inv.id,
                          registroId: inv.registroId,
                          topographicSignature: inv.topographicSignature,
                          title: inv.title,
                          authors: inv.authors,
                          recordClass: inv.recordClass,
                          collection: inv.collection,
                          location: inv.location,
                          observations: inv.observations,
                          copiesCount: inv.copiesCount,
                        });
                        setQuickInventoryId('');
                      }
                    }}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
                  >
                    <option value="">-- Elegir obra registrada en inventario --</option>
                    {inventory.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.registroId} · {inv.topographicSignature} — {inv.title}
                      </option>
                    ))}
                  </select>
                </div>

                {qrFeedback && (
                  <div className="flex items-start gap-2 px-3 py-2 text-xs text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{qrFeedback}</span>
                  </div>
                )}

                {qrError && (
                  <div className="px-3 py-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded">
                    {qrError}
                  </div>
                )}

                {/* Autocompleted Book Details Card */}
                {lastScannedBook && (
                  <div className="bg-white border border-[#0F2C59]/30 rounded-md p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0F2C59]">
                        {lastScannedBook.registroId} · {lastScannedBook.topographicSignature}
                      </span>
                      <span className="text-[11px] font-medium text-[#B48A3E]">
                        {lastScannedBook.recordClass} · {lastScannedBook.collection}
                      </span>
                    </div>
                    <p className="font-serif text-sm font-semibold text-[#1A1A1A]">
                      {lastScannedBook.title}
                    </p>
                    <p className="text-[#4A5568]">
                      <span className="font-medium text-[#1A1A1A]">Autor(es):</span>{' '}
                      {lastScannedBook.authors || 'No especificado'} ·{' '}
                      <span className="font-medium text-[#1A1A1A]">Ubicación:</span>{' '}
                      {lastScannedBook.location || 'Depósito General'}
                    </p>
                    {matchedReservationForLastScan && loanMode !== 'reservation' && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setLoanMode('reservation');
                            setNewResId(matchedReservationForLastScan.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] rounded cursor-pointer"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Vincular con reservación activa{' '}
                            {matchedReservationForLastScan.reservationCode} (
                            {matchedReservationForLastScan.visitorName})
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Scanned Items List */}
                {scannedItems.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                      Piezas autocompletadas para el préstamo ({scannedItems.length}/5)
                    </p>
                    <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded bg-white">
                      {scannedItems.map((item) => (
                        <li
                          key={item.id}
                          className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[#0F2C59]">
                              {item.referenceCode} · {item.category}
                            </p>
                            <p className="font-medium text-[#1A1A1A] truncate">
                              {item.title}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setScannedItems((prev) =>
                                prev.filter((it) => it.id !== item.id)
                              )
                            }
                            aria-label={`Quitar ${item.referenceCode}`}
                            className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* 2. Loan Mode: Direct QR vs Linked Reservation */}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setLoanMode('direct')}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      loanMode === 'direct'
                        ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border-[#E2E8F0] hover:text-[#1A1A1A]'
                    }`}
                  >
                    Préstamo directo en sala (con QR)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoanMode('reservation')}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      loanMode === 'reservation'
                        ? 'bg-[#0F2C59] text-white border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border-[#E2E8F0] hover:text-[#1A1A1A]'
                    }`}
                  >
                    Vincular a reservación previa ({eligibleReservations.length})
                  </button>
                </div>

                {loanMode === 'reservation' ? (
                  <div className="space-y-3 p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#1A1A1A]">
                        Reservación vinculada *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewLoanModal(false);
                          onJumpToReservations();
                        }}
                        className="text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
                      >
                        Consultar CRM de reservaciones
                      </button>
                    </div>
                    {eligibleReservations.length === 0 ? (
                      <p className="text-xs text-[#4A5568]">
                        No hay reservaciones pendientes o confirmadas. Utilice «Préstamo directo en sala (con QR)».
                      </p>
                    ) : (
                      <>
                        <select
                          value={newResId || eligibleReservations[0]?.id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setNewResId(nextId);
                            const resObj = eligibleReservations.find((r) => r.id === nextId);
                            const matchedSlot = resObj
                              ? availability?.timeSlots.find((s) => s.time === resObj.timeSlot)
                              : undefined;
                            if (matchedSlot?.endTime) {
                              setNewDueTime(matchedSlot.endTime);
                            }
                          }}
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded"
                        >
                          {eligibleReservations.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.reservationCode} · {r.visitorName} ({r.date} {r.timeSlot} ·{' '}
                              {r.items.length} ítems)
                            </option>
                          ))}
                        </select>
                        {selectedReservationObj && scannedItems.length === 0 && (
                          <p className="text-[11px] text-[#4A5568]">
                            Se incluirán automáticamente los {selectedReservationObj.items.length}{' '}
                            ítems de esta reserva, o escanee un QR arriba para sustituir/verificar piezas.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#1A1A1A] flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>Datos del Investigador / Lector en Sala</span>
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={visitorCedulaSearch}
                          onChange={(e) => handleLookupVisitorByCedula(e.target.value)}
                          placeholder="Buscar cédula registrada..."
                          className="px-2.5 py-1 text-xs font-mono bg-white border border-[#E2E8F0] rounded w-48"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                          Cédula de identidad *
                        </label>
                        <input
                          type="text"
                          required={loanMode === 'direct'}
                          value={visitorIdNumber}
                          onChange={(e) => {
                            setVisitorIdNumber(e.target.value);
                            handleLookupVisitorByCedula(e.target.value);
                          }}
                          placeholder="V-12.480.912"
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                          Nombre y apellido *
                        </label>
                        <input
                          type="text"
                          required={loanMode === 'direct'}
                          value={visitorName}
                          onChange={(e) => setVisitorName(e.target.value)}
                          placeholder="Nombre del investigador"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                          Correo electrónico
                        </label>
                        <input
                          type="email"
                          value={visitorEmail}
                          onChange={(e) => setVisitorEmail(e.target.value)}
                          placeholder="investigador@correo.com"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Room Table, Custodian, Due Time, Conservation Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Mesa asignada
                  </label>
                  <select
                    value={newTable}
                    onChange={(e) => setNewTable(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  >
                    <option value="Mesa 01 · Sala General">Mesa 01 · Sala General</option>
                    <option value="Mesa 02 · Sala General">Mesa 02 · Sala General</option>
                    <option value="Mesa 03 · Fondo Documental">Mesa 03 · Fondo Documental</option>
                    <option value="Mesa 04 · Hemeroteca">Mesa 04 · Hemeroteca</option>
                    <option value="Mesa 05 · Consulta Especial">Mesa 05 · Consulta Especial</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Custodio / Archivólogo
                  </label>
                  <select
                    value={newCustodian}
                    onChange={(e) => setNewCustodian(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  >
                    {staffAccounts.map((s) => (
                      <option key={s.id} value={s.fullName}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Hora límite de devolución
                  </label>
                  <input
                    type="time"
                    value={newDueTime}
                    onChange={(e) => setNewDueTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                  {serviceWindow && (
                    <p className="mt-1 text-[10px] text-[#4A5568] font-mono">
                      Servicio en sala: {serviceWindow.start} – {serviceWindow.end} h
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Observaciones de entrega / conservación
                  </label>
                  <input
                    type="text"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Se autocompleta con las notas de conservación al escanear el QR..."
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                </div>
                <div className="sm:col-span-4 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[#1A1A1A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deliverNow}
                      onChange={(e) => setDeliverNow(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                    />
                    <span>Entregar ya en mesa</span>
                  </label>
                </div>
              </div>

              {modalError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                >
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowNewLoanModal(false)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
                >
                  {submitting ? 'Registrando...' : 'Confirmar registro de préstamo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
