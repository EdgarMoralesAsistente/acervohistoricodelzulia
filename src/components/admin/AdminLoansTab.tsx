import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldAlert,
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
import { InstitutionMultiSelect } from './InstitutionMultiSelect';
import { QrScannerBox } from './QrScannerBox';

interface AdminLoansTabProps {
  loans: ReadingRoomLoan[];
  reservations: ReadingRoomReservation[];
  inventory: InventoryRecord[];
  registeredUsers: RegisteredUser[];
  staffAccounts: StaffAccount[];
  availability?: AvailabilityConfig | null;
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  configuredInstitutions?: string[];
  canCreateEdit?: boolean;
  canApproveManage?: boolean;
  canDeleteExport?: boolean;
  selectedLoanId: string;
  onSelectLoanId: (id: string) => void;
  onCreateLoan: (payload: {
    reservationId?: string;
    institution?: string;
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
      institution?: string;
      visitorName?: string;
      visitorIdNumber?: string;
      visitorEmail?: string;
      date?: string;
      timeSlot?: string;
      status?: LoanStatus;
      tableNumber?: string;
      custodianName?: string;
      dueTime?: string;
      notes?: string;
      items?: LoanItemRecord[];
    }
  ) => Promise<boolean | void>;
  onDeleteLoan?: (id: string) => Promise<void>;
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

const DEFAULT_FALLBACK_INSTITUTION = 'Acervo Histórico';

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

function getLoanPrimaryInstitution(loan: ReadingRoomLoan): string {
  if (loan.institution && loan.institution !== 'Todas las instituciones') {
    return loan.institution;
  }
  return loan.items[0]?.institution || DEFAULT_FALLBACK_INSTITUTION;
}

function getLoanAllInstitutions(loan: ReadingRoomLoan): string[] {
  const set = new Set<string>();
  if (loan.institution && loan.institution !== 'Todas las instituciones') {
    set.add(loan.institution.trim());
  }
  for (const item of loan.items) {
    const inst = (item.institution || '').trim();
    if (inst) set.add(inst);
  }
  if (set.size === 0) set.add(DEFAULT_FALLBACK_INSTITUTION);
  return Array.from(set);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AdminLoansTab({
  loans,
  reservations,
  inventory,
  registeredUsers,
  staffAccounts,
  availability,
  currentUserInstitution = DEFAULT_FALLBACK_INSTITUTION,
  hasGlobalInstitutionAccess = true,
  configuredInstitutions = [],
  canCreateEdit = true,
  canApproveManage = true,
  canDeleteExport = true,
  selectedLoanId,
  onSelectLoanId,
  onCreateLoan,
  onUpdateLoan,
  onDeleteLoan,
  onJumpToReservations,
}: AdminLoansTabProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | LoanStatus>('Todos');
  const [selectedInstitutions, setSelectedInstitutions] = useState<string[]>([]);
  const [showNewLoanModal, setShowNewLoanModal] = useState<boolean>(false);

  // Full Edit Loan Modal state (requires canCreateEdit)
  const [showEditLoanModal, setShowEditLoanModal] = useState<boolean>(false);
  const [editInstitution, setEditInstitution] = useState<string>('');
  const [editVisitorName, setEditVisitorName] = useState<string>('');
  const [editVisitorIdNumber, setEditVisitorIdNumber] = useState<string>('');
  const [editVisitorEmail, setEditVisitorEmail] = useState<string>('');
  const [editDate, setEditDate] = useState<string>('');
  const [editTimeSlot, setEditTimeSlot] = useState<string>('');
  const [editDueTime, setEditDueTime] = useState<string>('');
  const [editTable, setEditTable] = useState<string>('');
  const [editCustodian, setEditCustodian] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editItems, setEditItems] = useState<LoanItemRecord[]>([]);
  const [editQuickInventoryId, setEditQuickInventoryId] = useState<string>('');
  const [editQrFeedback, setEditQrFeedback] = useState<string>('');
  const [editQrError, setEditQrError] = useState<string>('');
  const [editModalError, setEditModalError] = useState<string>('');
  const [savingEditLoan, setSavingEditLoan] = useState<boolean>(false);

  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);
  const [deletingLoan, setDeletingLoan] = useState<boolean>(false);

  const normalizedLockedInst = useMemo(() => {
    if (hasGlobalInstitutionAccess) return '';
    return currentUserInstitution && currentUserInstitution !== 'Todas las instituciones'
      ? currentUserInstitution
      : DEFAULT_FALLBACK_INSTITUTION;
  }, [hasGlobalInstitutionAccess, currentUserInstitution]);

  const institutionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const inst of configuredInstitutions) {
      if (inst && inst !== 'Todas las instituciones') {
        counts.set(inst, 0);
      }
    }
    for (const inv of inventory) {
      const inst = (inv.institution || '').trim();
      if (inst && !counts.has(inst)) counts.set(inst, 0);
    }
    for (const loan of loans) {
      for (const inst of getLoanAllInstitutions(loan)) {
        counts.set(inst, (counts.get(inst) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [configuredInstitutions, inventory, loans]);

  const institutionOptionsList = useMemo(
    () => institutionCounts.map((entry) => entry.name),
    [institutionCounts]
  );

  // Eligible reservations (scoped by institution for non-global staff)
  const eligibleReservations = useMemo(() => {
    const openReservationIds = new Set(
      loans.filter((l) => l.status !== 'Devuelto').map((l) => l.reservationId)
    );
    return reservations.filter((r) => {
      if (r.status === 'Cancelada' || r.status === 'Completada') return false;
      if (openReservationIds.has(r.id)) return false;
      if (!hasGlobalInstitutionAccess && normalizedLockedInst) {
        return r.items.some(
          (item) =>
            ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
            normalizedLockedInst.toLowerCase()
        );
      }
      return true;
    });
  }, [reservations, loans, hasGlobalInstitutionAccess, normalizedLockedInst]);

  // Modal state
  const [loanMode, setLoanMode] = useState<'direct' | 'reservation'>('direct');
  const [modalInstitution, setModalInstitution] = useState<string>(
    normalizedLockedInst || 'Todas'
  );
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
    const activeInstSet =
      !hasGlobalInstitutionAccess && normalizedLockedInst
        ? new Set([normalizedLockedInst.toLowerCase()])
        : new Set(selectedInstitutions.map((i) => i.toLowerCase()));

    return loans.filter((loan) => {
      if (statusFilter !== 'Todos' && loan.status !== statusFilter) return false;
      if (activeInstSet.size > 0) {
        const loanInsts = getLoanAllInstitutions(loan).map((i) => i.toLowerCase());
        if (!loanInsts.some((inst) => activeInstSet.has(inst))) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = [
        loan.loanCode,
        loan.reservationCode,
        getLoanPrimaryInstitution(loan),
        loan.visitorName,
        loan.visitorIdNumber,
        loan.tableNumber,
        ...loan.items.map(
          (i) => `${i.referenceCode} ${i.title} ${i.institution || ''}`
        ),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    loans,
    searchTerm,
    statusFilter,
    selectedInstitutions,
    hasGlobalInstitutionAccess,
    normalizedLockedInst,
  ]);

  const selectedLoan = useMemo(
    () =>
      filteredLoans.find((l) => l.id === selectedLoanId) ?? filteredLoans[0] ?? null,
    [filteredLoans, selectedLoanId]
  );

  // Sync drawer confirmation state when selectedLoan changes
  useEffect(() => {
    setConfirmDeleteLoanId(null);
  }, [selectedLoan]);

  const stats = useMemo(() => {
    return {
      total: filteredLoans.length,
      pending: filteredLoans.filter((l) => l.status === 'Por entregar').length,
      active: filteredLoans.filter(
        (l) => l.status === 'Activo en sala' || l.status === 'Devolución parcial'
      ).length,
      returned: filteredLoans.filter((l) => l.status === 'Devuelto').length,
    };
  }, [filteredLoans]);

  const modalScopedInventory = useMemo(() => {
    if (!hasGlobalInstitutionAccess && normalizedLockedInst) {
      return inventory.filter(
        (item) =>
          ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
          normalizedLockedInst.toLowerCase()
      );
    }
    if (modalInstitution && modalInstitution !== 'Todas') {
      return inventory.filter(
        (item) =>
          ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
          modalInstitution.toLowerCase()
      );
    }
    return inventory;
  }, [inventory, hasGlobalInstitutionAccess, normalizedLockedInst, modalInstitution]);

  const editScopedInventory = useMemo(() => {
    if (!hasGlobalInstitutionAccess && normalizedLockedInst) {
      return inventory.filter(
        (item) =>
          ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
          normalizedLockedInst.toLowerCase()
      );
    }
    if (editInstitution && editInstitution !== 'Todas') {
      return inventory.filter(
        (item) =>
          ((item.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
          editInstitution.toLowerCase()
      );
    }
    return inventory;
  }, [inventory, hasGlobalInstitutionAccess, normalizedLockedInst, editInstitution]);

  const modalScopedReservations = useMemo(() => {
    if (!hasGlobalInstitutionAccess || modalInstitution === 'Todas') {
      return eligibleReservations;
    }
    return eligibleReservations.filter((res) =>
      res.items.some(
        (it) =>
          ((it.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION).toLowerCase() ===
          modalInstitution.toLowerCase()
      )
    );
  }, [eligibleReservations, hasGlobalInstitutionAccess, modalInstitution]);

  const matchedReservationForLastScan = useMemo(() => {
    if (!lastScannedBook) return null;
    const sig = (lastScannedBook.topographicSignature || lastScannedBook.registroId).toLowerCase();
    return (
      modalScopedReservations.find((res) =>
        res.items.some((item) => item.referenceCode.toLowerCase() === sig)
      ) ?? null
    );
  }, [lastScannedBook, modalScopedReservations]);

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
    const defaultInst =
      !hasGlobalInstitutionAccess && normalizedLockedInst
        ? normalizedLockedInst
        : selectedInstitutions.length === 1
          ? selectedInstitutions[0]
          : 'Todas';
    const defaultRes = eligibleReservations[0];
    const matchedSlot = defaultRes
      ? availability?.timeSlots.find((s) => s.time === defaultRes.timeSlot)
      : undefined;
    setModalInstitution(defaultInst);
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
    setDeliverNow(canApproveManage);
  };

  const openModal = () => {
    if (!canCreateEdit) return;
    resetModal();
    setShowNewLoanModal(true);
  };

  const addScannedBookToLoan = (parsed: ScannedInventoryBookResult) => {
    const itemInst = (parsed.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION;
    if (
      !hasGlobalInstitutionAccess &&
      normalizedLockedInst &&
      itemInst.toLowerCase() !== normalizedLockedInst.toLowerCase()
    ) {
      setQrError(
        `El ejemplar «${parsed.title}» pertenece a «${itemInst}». Su usuario solo puede prestar ejemplares de «${normalizedLockedInst}».`
      );
      setQrFeedback('');
      return;
    }

    setLastScannedBook(parsed);
    setQrError('');
    setModalError('');

    if (hasGlobalInstitutionAccess && modalInstitution === 'Todas') {
      setModalInstitution(itemInst);
    }

    const effectiveDeliver = canApproveManage && deliverNow;

    const itemToAdd: LoanItemRecord = {
      id: parsed.id,
      title: parsed.title,
      referenceCode: parsed.topographicSignature || parsed.registroId,
      category: parsed.recordClass,
      fundName: parsed.subFondo || parsed.collection || 'Inventario General',
      institution: itemInst,
      itemStatus: effectiveDeliver ? 'Entregado en sala' : 'En preparación',
      conservationNote: parsed.observations || undefined,
    };

    setScannedItems((prev) => {
      const alreadyExists = prev.some(
        (it) =>
          it.id === itemToAdd.id ||
          (itemToAdd.referenceCode &&
            it.referenceCode.toLowerCase() === itemToAdd.referenceCode.toLowerCase())
      );
      if (alreadyExists) {
        setQrFeedback(
          `El ejemplar «${parsed.title}» (${itemToAdd.referenceCode}) ya está incluido en este préstamo.`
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
        'El código escaneado no corresponde a un registro válido del inventario autorizado para su institución.'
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
    if (!canCreateEdit) return;
    setModalError('');

    const effectiveDeliverNow = canApproveManage && deliverNow;

    if (loanMode === 'reservation') {
      const targetResId = newResId || modalScopedReservations[0]?.id;
      if (!targetResId) {
        setModalError(
          'No hay reservaciones disponibles para vincular. Cambie a «Préstamo directo con QR».'
        );
        return;
      }
      const targetRes = modalScopedReservations.find((r) => r.id === targetResId);
      const derivedInst =
        !hasGlobalInstitutionAccess && normalizedLockedInst
          ? normalizedLockedInst
          : modalInstitution !== 'Todas'
            ? modalInstitution
            : targetRes?.items[0]?.institution || DEFAULT_FALLBACK_INSTITUTION;

      setSubmitting(true);
      try {
        const ok = await onCreateLoan({
          reservationId: targetResId,
          institution: derivedInst,
          items: scannedItems.length > 0 ? scannedItems : undefined,
          tableNumber: newTable,
          custodianName: newCustodian,
          dueTime: newDueTime,
          notes: newNotes,
          deliverImmediately: effectiveDeliverNow,
        });
        if (ok) {
          setShowNewLoanModal(false);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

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

    const derivedInst =
      !hasGlobalInstitutionAccess && normalizedLockedInst
        ? normalizedLockedInst
        : modalInstitution !== 'Todas'
          ? modalInstitution
          : scannedItems[0]?.institution || DEFAULT_FALLBACK_INSTITUTION;

    setSubmitting(true);
    try {
      const ok = await onCreateLoan({
        institution: derivedInst,
        visitorName: visitorName.trim(),
        visitorIdNumber: visitorIdNumber.trim(),
        visitorEmail: visitorEmail.trim(),
        items: scannedItems,
        tableNumber: newTable,
        custodianName: newCustodian,
        dueTime: newDueTime,
        notes: newNotes,
        deliverImmediately: effectiveDeliverNow,
      });
      if (ok) {
        setShowNewLoanModal(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = () => {
    if (!selectedLoan || !canCreateEdit) return;
    setEditInstitution(
      !hasGlobalInstitutionAccess && normalizedLockedInst
        ? normalizedLockedInst
        : getLoanPrimaryInstitution(selectedLoan)
    );
    setEditVisitorName(selectedLoan.visitorName);
    setEditVisitorIdNumber(selectedLoan.visitorIdNumber);
    setEditVisitorEmail(selectedLoan.visitorEmail || '');
    setEditDate(selectedLoan.date);
    setEditTimeSlot(selectedLoan.timeSlot);
    setEditDueTime(selectedLoan.dueTime);
    setEditTable(selectedLoan.tableNumber);
    setEditCustodian(selectedLoan.custodianName);
    setEditNotes(selectedLoan.notes || '');
    setEditItems(selectedLoan.items.map((it) => ({ ...it })));
    setEditQuickInventoryId('');
    setEditQrFeedback('');
    setEditQrError('');
    setEditModalError('');
    setShowEditLoanModal(true);
  };

  const addBookToEditLoan = (parsed: ScannedInventoryBookResult) => {
    const itemInst = (parsed.institution || '').trim() || DEFAULT_FALLBACK_INSTITUTION;
    if (
      !hasGlobalInstitutionAccess &&
      normalizedLockedInst &&
      itemInst.toLowerCase() !== normalizedLockedInst.toLowerCase()
    ) {
      setEditQrError(
        `El ejemplar «${parsed.title}» pertenece a «${itemInst}». Su usuario solo puede incorporar piezas de «${normalizedLockedInst}».`
      );
      setEditQrFeedback('');
      return;
    }

    setEditQrError('');
    setEditModalError('');

    const itemToAdd: LoanItemRecord = {
      id: parsed.id,
      title: parsed.title,
      referenceCode: parsed.topographicSignature || parsed.registroId,
      category: parsed.recordClass,
      fundName: parsed.subFondo || parsed.collection || 'Inventario General',
      institution: itemInst,
      itemStatus:
        selectedLoan?.status === 'Activo en sala' ? 'Entregado en sala' : 'En preparación',
      conservationNote: parsed.observations || undefined,
    };

    setEditItems((prev) => {
      const exists = prev.some(
        (it) =>
          it.id === itemToAdd.id ||
          (itemToAdd.referenceCode &&
            it.referenceCode.toLowerCase() === itemToAdd.referenceCode.toLowerCase())
      );
      if (exists) {
        setEditQrFeedback(
          `El ejemplar «${parsed.title}» (${itemToAdd.referenceCode}) ya figura en este préstamo.`
        );
        return prev;
      }
      if (prev.length >= 5) {
        setEditQrError('Un préstamo en sala admite hasta 5 piezas simultáneas.');
        return prev;
      }
      setEditQrFeedback(
        `Ejemplar «${parsed.title}» (${parsed.registroId}) agregado a la edición del préstamo.`
      );
      return [...prev, itemToAdd];
    });
  };

  const handleEditQrDecoded = (rawText: string) => {
    const parsed = parseInventoryQrScan(rawText, inventory);
    if (!parsed) {
      setEditQrError(
        'El código escaneado no corresponde a un registro válido del inventario autorizado para su institución.'
      );
      setEditQrFeedback('');
      return;
    }
    addBookToEditLoan(parsed);
  };

  const handleEditCedulaLookup = (rawCedula: string) => {
    setEditVisitorIdNumber(rawCedula);
    const digits = rawCedula.replace(/\D/g, '');
    if (digits.length < 5) return;
    const found = registeredUsers.find((u) => u.cedula.replace(/\D/g, '') === digits);
    if (found) {
      setEditVisitorName(`${found.firstName} ${found.lastName}`.trim());
      setEditVisitorEmail(found.email);
    }
  };

  const handleSaveEditLoan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedLoan || !canCreateEdit) return;
    setEditModalError('');

    if (!editVisitorName.trim() || !editVisitorIdNumber.trim()) {
      setEditModalError('El nombre y la cédula del investigador son obligatorios.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editDate)) {
      setEditModalError('Indique una fecha válida para el préstamo.');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(editTimeSlot) || !/^\d{2}:\d{2}$/.test(editDueTime)) {
      setEditModalError('Indique horarios válidos de inicio y límite de devolución.');
      return;
    }
    if (editItems.length === 0) {
      setEditModalError('El préstamo debe contener al menos una pieza o documento.');
      return;
    }

    setSavingEditLoan(true);
    try {
      const result = await onUpdateLoan(selectedLoan.id, {
        ...(hasGlobalInstitutionAccess && editInstitution && editInstitution !== 'Todas'
          ? { institution: editInstitution }
          : {}),
        visitorName: editVisitorName.trim(),
        visitorIdNumber: editVisitorIdNumber.trim(),
        visitorEmail: editVisitorEmail.trim(),
        date: editDate,
        timeSlot: editTimeSlot,
        dueTime: editDueTime,
        tableNumber: editTable.trim() || selectedLoan.tableNumber,
        custodianName: editCustodian.trim() || selectedLoan.custodianName,
        notes: editNotes.trim(),
        items: editItems,
      });
      if (result !== false) {
        setShowEditLoanModal(false);
      }
    } finally {
      setSavingEditLoan(false);
    }
  };

  const handleExportLoansCsv = () => {
    if (!canDeleteExport) return;
    const headers = [
      'Codigo_Prestamo',
      'Codigo_Reserva',
      'Institucion',
      'Fecha',
      'Horario',
      'Hora_Limite',
      'Mesa',
      'Custodio',
      'Investigador',
      'Cedula',
      'Estado',
      'Piezas',
      'Signaturas',
      'Entrega',
      'Devolucion',
      'Notas',
    ];
    const rows = filteredLoans.map((l) =>
      [
        l.loanCode,
        l.reservationCode,
        getLoanAllInstitutions(l).join(' | '),
        l.date,
        l.timeSlot,
        l.dueTime,
        l.tableNumber,
        l.custodianName,
        l.visitorName,
        l.visitorIdNumber,
        l.status,
        l.items.length,
        l.items.map((i) => `${i.referenceCode} (${i.itemStatus})`).join(' | '),
        l.checkedOutAt || 'Pendiente',
        l.returnedAt || 'En curso',
        l.notes || '',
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
    link.download = `prestamos_sala_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const selectedReservationObj = useMemo(
    () =>
      modalScopedReservations.find(
        (r) => r.id === (newResId || modalScopedReservations[0]?.id)
      ) ?? null,
    [modalScopedReservations, newResId]
  );

  return (
    <div className="space-y-6">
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
                ? 'Visualiza y gestiona préstamos de todas las instituciones integradas.'
                : 'Solo visualiza y gestiona préstamos y piezas pertenecientes a su institución.'}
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
            {canCreateEdit ? 'Crear / Editar activo' : 'Solo lectura creación'}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              canApproveManage
                ? 'bg-[#EFF6FF] text-[#0F2C59] border-[#BFDBFE]'
                : 'bg-[#F1F5F9] text-[#4A5568] border-[#CBD5E1]'
            }`}
          >
            {canApproveManage ? 'Aprobar / Gestionar activo' : 'Sin flujo entrega/devolución'}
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

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
          <p className="text-xs text-[#4A5568]">Préstamos visibles</p>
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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canDeleteExport && (
              <button
                type="button"
                onClick={handleExportLoansCsv}
                disabled={filteredLoans.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </button>
            )}

            {canCreateEdit ? (
              <button
                type="button"
                onClick={openModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>Registrar préstamo en sala (QR)</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#4A5568] bg-[#F1F5F9] border border-[#CBD5E1] rounded-md">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Creación restringida por rol</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 pt-1">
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

          <div className="w-full lg:w-72 shrink-0">
            <InstitutionMultiSelect
              id="loans-institution-filter"
              label=""
              options={institutionCounts}
              selectedInstitutions={selectedInstitutions}
              onChange={setSelectedInstitutions}
              hasGlobalAccess={hasGlobalInstitutionAccess}
              lockedInstitution={normalizedLockedInst}
              allLabel="Todas las instituciones"
              compact
            />
          </div>
        </div>
      </div>

      {/* Loans Table + Item-Level Circulation Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          {filteredLoans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#4A5568]">
              No se encontraron préstamos para los filtros e institución seleccionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-4">Préstamo / Institución</th>
                    <th className="py-3 px-4">Investigador y Mesa</th>
                    <th className="py-3 px-3 text-right">Piezas</th>
                    <th className="py-3 px-4">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredLoans.map((loan) => {
                    const isSelected = selectedLoan?.id === loan.id;
                    const primaryInst = getLoanPrimaryInstitution(loan);
                    const allInsts = getLoanAllInstitutions(loan);
                    return (
                      <tr
                        key={loan.id}
                        onClick={() => onSelectLoanId(loan.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#EFF6FF]/60' : 'hover:bg-[#F9F9F7]'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <p className="font-mono font-semibold text-[#0F2C59] text-xs whitespace-nowrap">
                            {loan.loanCode}
                          </p>
                          <p className="font-mono text-[11px] text-[#4A5568] whitespace-nowrap">
                            {loan.reservationCode} · {loan.date}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2C59] bg-[#F8FAFC] border border-[#E2E8F0] rounded px-1.5 py-0.5 max-w-[210px] truncate">
                            <Building2 className="w-3 h-3 text-[#B48A3E] shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {allInsts.length > 1 ? allInsts.join(' · ') : primaryInst}
                            </span>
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
                  className={`px-2.5 py-0.5 text-xs font-medium border rounded shrink-0 ${getLoanStatusClasses(
                    selectedLoan.status
                  )}`}
                >
                  {selectedLoan.status}
                </span>
              </div>

              <dl className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Institución</dt>
                  <dd className="text-[#0F2C59] font-semibold text-right">
                    {getLoanAllInstitutions(selectedLoan).join(' · ')}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#4A5568]">Custodio responsable</dt>
                  <dd className="text-[#1A1A1A] font-medium text-right">
                    {selectedLoan.custodianName}
                  </dd>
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

              {/* Edit Registered Loan Trigger (requires loans.createEdit) */}
              {canCreateEdit && (
                <div>
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59]/40 hover:bg-[#0F2C59] hover:text-white rounded transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Editar préstamo registrado</span>
                  </button>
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
                          {item.institution && (
                            <span className="block text-[11px] text-[#4A5568]">
                              {item.institution} · {item.fundName}
                            </span>
                          )}
                        </div>

                        {canApproveManage ? (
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
                        ) : (
                          <span className="px-2 py-0.5 text-[11px] bg-white border border-[#E2E8F0] rounded text-[#4A5568] shrink-0">
                            {item.itemStatus}
                          </span>
                        )}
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

              {/* Bulk Loan Workflow Actions (requires loans.approveManage) */}
              {canApproveManage ? (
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
              ) : (
                <div className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded text-xs text-[#4A5568] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#B48A3E] shrink-0" aria-hidden="true" />
                  <span>
                    Su rol no incluye el permiso «Aprobar / Gestionar» para registrar entregas, devoluciones o incidencias en sala.
                  </span>
                </div>
              )}

              {/* Delete Loan Action (requires loans.exportDelete) */}
              {canDeleteExport && onDeleteLoan && (
                <div className="pt-3 border-t border-[#E2E8F0]">
                  {confirmDeleteLoanId === selectedLoan.id ? (
                    <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#991B1B] font-medium">
                        ¿Eliminar el préstamo {selectedLoan.loanCode}?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLoanId(null)}
                          className="px-2.5 py-1 bg-white border border-[#E2E8F0] rounded text-[#4A5568] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={deletingLoan}
                          onClick={async () => {
                            setDeletingLoan(true);
                            try {
                              await onDeleteLoan(selectedLoan.id);
                              setConfirmDeleteLoanId(null);
                            } finally {
                              setDeletingLoan(false);
                            }
                          }}
                          className="px-2.5 py-1 font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded cursor-pointer"
                        >
                          {deletingLoan ? 'Eliminando...' : 'Confirmar eliminación'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLoanId(selectedLoan.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Eliminar registro de préstamo</span>
                    </button>
                  )}
                </div>
              )}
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
              {/* Institutional Context Selector for Loan */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="modal-loan-institution"
                    className="block text-xs font-semibold text-[#0F2C59]"
                  >
                    Institución gestora del préstamo
                  </label>
                  <p className="text-[11px] text-[#4A5568]">
                    {hasGlobalInstitutionAccess
                      ? 'Filtre el inventario y reservaciones por institución o elija automáticamente al escanear.'
                      : 'Bloqueado a la institución asignada a su cuenta.'}
                  </p>
                </div>
                {hasGlobalInstitutionAccess ? (
                  <select
                    id="modal-loan-institution"
                    value={modalInstitution}
                    onChange={(e) => {
                      setModalInstitution(e.target.value);
                      setQuickInventoryId('');
                    }}
                    className="px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A] sm:w-64"
                  >
                    <option value="Todas">Todas (detectar por pieza)</option>
                    {institutionOptionsList.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#0F2C59]">
                    <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>{normalizedLockedInst}</span>
                  </span>
                )}
              </div>

              {/* 1. QR Scanner + Inventory Autocomplete */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
                <QrScannerBox onDecodedText={handleQrDecoded} />

                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                  <label className="text-[11px] font-medium text-[#4A5568] shrink-0">
                    O seleccionar del inventario:
                  </label>
                  <select
                    value={quickInventoryId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setQuickInventoryId(id);
                      const inv = modalScopedInventory.find((item) => item.id === id);
                      if (inv) {
                        addScannedBookToLoan({
                          matchedRecord: inv,
                          id: inv.id,
                          registroId: inv.registroId,
                          topographicSignature: inv.topographicSignature,
                          title: inv.title,
                          authors: inv.authors,
                          recordClass: inv.recordClass,
                          institution: inv.institution || DEFAULT_FALLBACK_INSTITUTION,
                          subFondo: inv.subFondo || '',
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
                    <option value="">
                      -- Elegir obra registrada ({modalScopedInventory.length} disponibles) --
                    </option>
                    {modalScopedInventory.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.registroId} · {inv.topographicSignature} — {inv.title} (
                        {inv.institution || DEFAULT_FALLBACK_INSTITUTION})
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

                {lastScannedBook && (
                  <div className="bg-white border border-[#0F2C59]/30 rounded-md p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0F2C59]">
                        {lastScannedBook.registroId} · {lastScannedBook.topographicSignature}
                      </span>
                      <span className="text-[11px] font-medium text-[#B48A3E]">
                        {lastScannedBook.institution} · {lastScannedBook.recordClass}
                        {(lastScannedBook.subFondo || lastScannedBook.collection)
                          ? ` · ${lastScannedBook.subFondo || lastScannedBook.collection}`
                          : ''}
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
                              {item.institution ? ` · ${item.institution}` : ''}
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
                    Vincular a reservación previa ({modalScopedReservations.length})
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
                    {modalScopedReservations.length === 0 ? (
                      <p className="text-xs text-[#4A5568]">
                        No hay reservaciones disponibles para esta institución. Utilice «Préstamo directo en sala (con QR)».
                      </p>
                    ) : (
                      <>
                        <select
                          value={newResId || modalScopedReservations[0]?.id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setNewResId(nextId);
                            const resObj = modalScopedReservations.find(
                              (r) => r.id === nextId
                            );
                            const matchedSlot = resObj
                              ? availability?.timeSlots.find((s) => s.time === resObj.timeSlot)
                              : undefined;
                            if (matchedSlot?.endTime) {
                              setNewDueTime(matchedSlot.endTime);
                            }
                          }}
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded"
                        >
                          {modalScopedReservations.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.reservationCode} · {r.visitorName} ({r.date} {r.timeSlot} ·{' '}
                              {r.items.length} ítems)
                            </option>
                          ))}
                        </select>
                        {selectedReservationObj && scannedItems.length === 0 && (
                          <p className="text-[11px] text-[#4A5568]">
                            Se incluirán automáticamente las piezas autorizadas de esta reserva, o escanee un QR arriba para verificar piezas específicas.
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
                      checked={canApproveManage && deliverNow}
                      disabled={!canApproveManage}
                      onChange={(e) => setDeliverNow(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] disabled:opacity-60"
                    />
                    <span>
                      {canApproveManage
                        ? 'Entregar ya en mesa'
                        : 'Solo «Por entregar» (sin aprobar entrega)'}
                    </span>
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
      {/* MODAL: EDITAR PRÉSTAMO EN SALA REGISTRADO */}
      {showEditLoanModal && selectedLoan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-loan-modal-title"
          className="fixed inset-0 z-50 bg-[#0F2C59]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowEditLoanModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  Edición de Préstamo · <span className="font-mono text-[#0F2C59]">{selectedLoan.loanCode}</span>
                </p>
                <h2
                  id="edit-loan-modal-title"
                  className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]"
                >
                  Modificar Préstamo en Sala
                </h2>
                <p className="mt-0.5 text-xs text-[#4A5568]">
                  Actualice los datos del investigador, horario, mesa, custodio, observaciones o las piezas prestadas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditLoanModal(false)}
                aria-label="Cerrar edición de préstamo"
                className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEditLoan} className="space-y-5">
              {/* Institutional Context */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="edit-loan-institution"
                    className="block text-xs font-semibold text-[#0F2C59]"
                  >
                    Institución responsable del préstamo
                  </label>
                  <p className="text-[11px] text-[#4A5568]">
                    {hasGlobalInstitutionAccess
                      ? 'Seleccione o cambie la institución asociada a este registro.'
                      : 'Bloqueado a la institución asignada a su cuenta.'}
                  </p>
                </div>
                {hasGlobalInstitutionAccess ? (
                  <select
                    id="edit-loan-institution"
                    value={editInstitution}
                    onChange={(e) => {
                      setEditInstitution(e.target.value);
                      setEditQuickInventoryId('');
                    }}
                    className="px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A] sm:w-64"
                  >
                    {Array.from(
                      new Set([
                        ...institutionOptionsList,
                        ...(editInstitution ? [editInstitution] : []),
                      ])
                    ).map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] rounded text-[#0F2C59]">
                    <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>{normalizedLockedInst}</span>
                  </span>
                )}
              </div>

              {/* Researcher details */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
                <p className="text-xs font-semibold text-[#0F2C59] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Datos del Investigador</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                      Cédula de identidad *
                    </label>
                    <input
                      type="text"
                      required
                      value={editVisitorIdNumber}
                      onChange={(e) => handleEditCedulaLookup(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                      Nombre y apellido *
                    </label>
                    <input
                      type="text"
                      required
                      value={editVisitorName}
                      onChange={(e) => setEditVisitorName(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={editVisitorEmail}
                      onChange={(e) => setEditVisitorEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded"
                    />
                  </div>
                </div>
              </div>

              {/* Schedule, Table, Custodian */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Fecha del préstamo *
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Hora de inicio *
                  </label>
                  <input
                    type="time"
                    required
                    value={editTimeSlot}
                    onChange={(e) => setEditTimeSlot(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Hora límite devolución *
                  </label>
                  <input
                    type="time"
                    required
                    value={editDueTime}
                    onChange={(e) => setEditDueTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Mesa asignada
                  </label>
                  <input
                    type="text"
                    list="edit-loan-table-presets"
                    value={editTable}
                    onChange={(e) => setEditTable(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  />
                  <datalist id="edit-loan-table-presets">
                    <option value="Mesa 01 · Sala General" />
                    <option value="Mesa 02 · Sala General" />
                    <option value="Mesa 03 · Fondo Documental" />
                    <option value="Mesa 04 · Hemeroteca" />
                    <option value="Mesa 05 · Consulta Especial" />
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Custodio / Archivólogo
                  </label>
                  <select
                    value={editCustodian}
                    onChange={(e) => setEditCustodian(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                  >
                    {!staffAccounts.some((s) => s.fullName === editCustodian) &&
                      editCustodian && (
                        <option value={editCustodian}>{editCustodian}</option>
                      )}
                    {staffAccounts.map((s) => (
                      <option key={s.id} value={s.fullName}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Observaciones de sala / conservación
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded resize-y"
                />
              </div>

              {/* Manage Loaned Pieces */}
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F2C59]">
                    Piezas incluidas en el préstamo ({editItems.length}/5)
                  </p>
                  <span className="text-[11px] text-[#4A5568]">
                    Mínimo 1 pieza requerida
                  </span>
                </div>

                <QrScannerBox onDecodedText={handleEditQrDecoded} />

                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <label className="text-[11px] font-medium text-[#4A5568] shrink-0">
                    Añadir del inventario:
                  </label>
                  <select
                    value={editQuickInventoryId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setEditQuickInventoryId(id);
                      const inv = editScopedInventory.find((item) => item.id === id);
                      if (inv) {
                        addBookToEditLoan({
                          matchedRecord: inv,
                          id: inv.id,
                          registroId: inv.registroId,
                          topographicSignature: inv.topographicSignature,
                          title: inv.title,
                          authors: inv.authors,
                          recordClass: inv.recordClass,
                          institution: inv.institution || DEFAULT_FALLBACK_INSTITUTION,
                          subFondo: inv.subFondo || '',
                          collection: inv.collection,
                          location: inv.location,
                          observations: inv.observations,
                          copiesCount: inv.copiesCount,
                        });
                        setEditQuickInventoryId('');
                      }
                    }}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
                  >
                    <option value="">
                      -- Agregar obra registrada ({editScopedInventory.length} disponibles) --
                    </option>
                    {editScopedInventory.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.registroId} · {inv.topographicSignature} — {inv.title} (
                        {inv.institution || DEFAULT_FALLBACK_INSTITUTION})
                      </option>
                    ))}
                  </select>
                </div>

                {editQrFeedback && (
                  <div className="flex items-start gap-2 px-3 py-2 text-xs text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{editQrFeedback}</span>
                  </div>
                )}

                {editQrError && (
                  <div className="px-3 py-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded">
                    {editQrError}
                  </div>
                )}

                <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded bg-white">
                  {editItems.map((item) => (
                    <li key={item.id} className="p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-[#0F2C59]">
                            {item.referenceCode} · {item.category}
                            {item.institution ? ` · ${item.institution}` : ''}
                          </p>
                          <p className="font-medium text-[#1A1A1A]">{item.title}</p>
                        </div>
                        <button
                          type="button"
                          disabled={editItems.length <= 1}
                          onClick={() =>
                            setEditItems((prev) => prev.filter((it) => it.id !== item.id))
                          }
                          title={
                            editItems.length <= 1
                              ? 'El préstamo debe conservar al menos 1 pieza'
                              : `Quitar ${item.referenceCode}`
                          }
                          aria-label={`Quitar ${item.referenceCode}`}
                          className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={item.conservationNote || ''}
                        onChange={(e) =>
                          setEditItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id
                                ? { ...it, conservationNote: e.target.value }
                                : it
                            )
                          )
                        }
                        placeholder="Nota de conservación o estado de esta pieza..."
                        className="w-full px-2.5 py-1 text-[11px] bg-[#F9F9F7] border border-[#E2E8F0] rounded"
                      />
                    </li>
                  ))}
                </ul>
              </div>

              {editModalError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                >
                  {editModalError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowEditLoanModal(false)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEditLoan}
                  className="px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
                >
                  {savingEditLoan ? 'Guardando cambios...' : 'Guardar cambios del préstamo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
