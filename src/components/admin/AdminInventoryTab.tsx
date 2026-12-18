import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  MapPin,
  Plus,
  QrCode,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  InventoryAccessibilityOption,
  InventoryClassType,
  InventoryRecord,
  SystemGeneralConfig,
} from '../../types/archive';
import {
  downloadGoogleSheetsTemplateXlsx,
  exportInventoryXlsx,
  type InventoryImportRowPayload,
} from '../../utils/inventorySheetCsv';
import {
  AdminInventoryBulkModal,
  type BulkImportSummary,
} from './AdminInventoryBulkModal';
import { InventoryQrCard, InventoryQrModal } from './InventoryQrPanel';
import {
  formatNextInventoryRegistroId,
  getInstitutionSiglas,
  replaceCodeInstitutionSiglas,
} from '../../utils/institutionIds';

interface AdminInventoryTabProps {
  inventory: InventoryRecord[];
  systemConfig?: SystemGeneralConfig;
  currentStaffName?: string;
  currentUserInstitution?: string;
  hasGlobalInstitutionAccess?: boolean;
  canCreateEdit: boolean;
  canDeleteExport: boolean;
  onCreateItem: (
    payload: Omit<InventoryRecord, 'id' | 'updatedAt'>
  ) => Promise<InventoryRecord | null>;
  onBulkImportItems: (
    items: InventoryImportRowPayload[],
    duplicateMode: 'skip' | 'update'
  ) => Promise<BulkImportSummary | null>;
  onUpdateItem: (
    id: string,
    payload: Omit<InventoryRecord, 'id' | 'updatedAt'>
  ) => Promise<boolean>;
  onDeleteItem: (id: string) => Promise<boolean>;
  onBulkDeleteItems?: (ids: string[]) => Promise<number | null>;
}

const ARCHIVAL_IMAGE_PRESETS = [
  {
    label: 'Sin imagen predefinida (Personalizada)',
    value: '',
  },
  {
    label: 'Manuscritos y Actas Capitulares',
    value: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
  },
  {
    label: 'Gaceta Oficial del Estado Zulia',
    value: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
  {
    label: 'Biblioteca de Temas Zulianos',
    value: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    label: 'Preservación y Digitalización',
    value: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
  },
  {
    label: 'Cartografía del Lago de Maracaibo',
    value: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
  },
  {
    label: 'Hemeroteca Histórica (El Fonógrafo)',
    value: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
  },
  {
    label: 'Conservación y Restauración Documental',
    value: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
  },
];

const DEFAULT_INSTITUTION_OPTIONS = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
];

const DEFAULT_CLASS_OPTIONS = [
  'Libro',
  'Revista',
  'Documento',
  'Foto',
  'Mapa',
  'Plano',
];

const DEFAULT_SUB_FONDO_OPTIONS = [
  'Archivo Histórico',
  'Biblioteca de Temas Zulianos',
  'Hemeroteca y Gacetas Oficiales',
  'Preservación y Digitalización',
];

const DEFAULT_CONSERVATION_STATES = [
  'Óptimo',
  'Estable — Consulta supervisada',
  'Digitalizado',
  'Delicado — Requiere estabilización',
  'En restauración',
];

const DEFAULT_ACCESSIBILITY_OPTIONS: InventoryAccessibilityOption[] = [
  {
    id: 'acc-libre',
    name: 'Consulta libre',
    description:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
  },
  {
    id: 'acc-limitada',
    name: 'Consulta limitada',
    description:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
  },
  {
    id: 'acc-restringida',
    name: 'Consulta restringida',
    description:
      'Acceso reservado por fragilidad física o disposición normativa; requiere autorización previa de la Dirección.',
  },
  {
    id: 'acc-digital',
    name: 'Solo reproducción digital',
    description:
      'Original resguardado en bóveda por preservación; disponible únicamente mediante facsímil o copia digitalizada.',
  },
];

interface InventoryFormState {
  registroId: string;
  registrationDate: string;
  analyst: string;
  recordClass: InventoryClassType;
  institution: string;
  subFondo: string;
  title: string;
  subtitle: string;
  edition: string;
  collection: string;
  tome: string;
  volume: string;
  copiesCount: number;
  authors: string;
  analyticalSummary: string;
  contentTagsText: string;
  publisher: string;
  publicationDate: string;
  language: string;
  topographicSignature: string;
  isbn: string;
  issn: string;
  location: string;
  imageUrl: string;
  observations: string;
  conservationState: string;
  accessibility: string;
}

function createEmptyFormState(
  staffName: string,
  existingRegistroIds: string[],
  defaultClass = 'Libro',
  defaultInstitution = 'Acervo Histórico',
  defaultSubFondo = 'Biblioteca de Temas Zulianos',
  customSiglas?: Record<string, string>,
  defaultConservationState = 'Óptimo',
  defaultAccessibility = 'Consulta libre'
): InventoryFormState {
  return {
    registroId: formatNextInventoryRegistroId(
      defaultInstitution,
      existingRegistroIds,
      new Date().getFullYear(),
      customSiglas
    ),
    registrationDate: new Date().toISOString().slice(0, 10),
    analyst: staffName || 'Edgar Morales',
    recordClass: defaultClass,
    institution: defaultInstitution,
    subFondo: defaultSubFondo,
    title: '',
    subtitle: '',
    edition: '',
    collection: '',
    tome: '',
    volume: '',
    copiesCount: 1,
    authors: '',
    analyticalSummary: '',
    contentTagsText: '',
    publisher: '',
    publicationDate: '',
    language: 'Español',
    topographicSignature: '',
    isbn: '',
    issn: '',
    location: '',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
    observations: '',
    conservationState: defaultConservationState,
    accessibility: defaultAccessibility,
  };
}

function recordToFormState(
  record: InventoryRecord,
  fallbackConservationState = 'Óptimo',
  fallbackAccessibility = 'Consulta libre'
): InventoryFormState {
  return {
    registroId: record.registroId,
    registrationDate: record.registrationDate,
    analyst: record.analyst,
    recordClass: record.recordClass,
    institution: record.institution || 'Acervo Histórico',
    subFondo: record.subFondo || '',
    title: record.title,
    subtitle: record.subtitle,
    edition: record.edition,
    collection: record.collection || '',
    tome: record.tome,
    volume: record.volume,
    copiesCount: record.copiesCount,
    authors: record.authors,
    analyticalSummary: record.analyticalSummary,
    contentTagsText: record.contentTags.join(', '),
    publisher: record.publisher,
    publicationDate: record.publicationDate,
    language: record.language,
    topographicSignature: record.topographicSignature,
    isbn: record.isbn,
    issn: record.issn,
    location: record.location,
    imageUrl: record.imageUrl,
    observations: record.observations,
    conservationState: record.conservationState || fallbackConservationState,
    accessibility: record.accessibility || fallbackAccessibility,
  };
}

export function AdminInventoryTab({
  inventory,
  systemConfig,
  currentStaffName = 'Edgar Morales',
  currentUserInstitution = 'Todas las instituciones',
  hasGlobalInstitutionAccess = true,
  canCreateEdit,
  canDeleteExport,
  onCreateItem,
  onBulkImportItems,
  onUpdateItem,
  onDeleteItem,
  onBulkDeleteItems,
}: AdminInventoryTabProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [institutionFilter, setInstitutionFilter] = useState<string>('Todas');
  const [classFilter, setClassFilter] = useState<'Todas' | InventoryClassType>('Todas');
  const [subFondoFilter, setSubFondoFilter] = useState<string>('Todas');

  const [selectedId, setSelectedId] = useState<string>(inventory[0]?.id ?? '');
  const [selectedIdsForDelete, setSelectedIdsForDelete] = useState<Set<string>>(
    () => new Set()
  );
  const [confirmBulkDelete, setConfirmBulkDelete] = useState<boolean>(false);
  const [bulkDeleting, setBulkDeleting] = useState<boolean>(false);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState<boolean>(false);
  const [showBulkModal, setShowBulkModal] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [qrModalRecord, setQrModalRecord] = useState<InventoryRecord | null>(null);
  const [qrModalJustCreated, setQrModalJustCreated] = useState<boolean>(false);

  const configuredInstitutions = useMemo(() => {
    const raw = systemConfig?.inventoryInstitutions;
    if (raw && raw.length > 0) return raw;
    return DEFAULT_INSTITUTION_OPTIONS;
  }, [systemConfig?.inventoryInstitutions]);

  const configuredClasses = useMemo(() => {
    const raw = systemConfig?.inventoryClasses;
    if (raw && raw.length > 0) return raw;
    return DEFAULT_CLASS_OPTIONS;
  }, [systemConfig?.inventoryClasses]);

  const configuredSubFondos = useMemo(() => {
    const raw = systemConfig?.inventoryCollections;
    if (raw && raw.length > 0) return raw;
    return DEFAULT_SUB_FONDO_OPTIONS;
  }, [systemConfig?.inventoryCollections]);

  const configuredConservationStates = useMemo(() => {
    const raw = systemConfig?.inventoryConservationStates;
    if (raw && raw.length > 0) return raw;
    return DEFAULT_CONSERVATION_STATES;
  }, [systemConfig?.inventoryConservationStates]);

  const configuredAccessibilityOptions = useMemo(() => {
    const raw = systemConfig?.inventoryAccessibilityOptions;
    if (raw && raw.length > 0) return raw;
    return DEFAULT_ACCESSIBILITY_OPTIONS;
  }, [systemConfig?.inventoryAccessibilityOptions]);

  const defaultInstitutionValue = useMemo(() => {
    if (
      !hasGlobalInstitutionAccess &&
      currentUserInstitution &&
      currentUserInstitution !== 'Todas las instituciones'
    ) {
      return currentUserInstitution;
    }
    if (configuredInstitutions.includes('Acervo Histórico')) {
      return 'Acervo Histórico';
    }
    return configuredInstitutions[0] || 'Acervo Histórico';
  }, [hasGlobalInstitutionAccess, currentUserInstitution, configuredInstitutions]);

  const defaultClassValue = useMemo(
    () =>
      configuredClasses.includes('Libro')
        ? 'Libro'
        : configuredClasses[0] || 'Libro',
    [configuredClasses]
  );

  const defaultSubFondoValue = useMemo(
    () =>
      configuredSubFondos.includes('Biblioteca de Temas Zulianos')
        ? 'Biblioteca de Temas Zulianos'
        : configuredSubFondos[0] || '',
    [configuredSubFondos]
  );

  const defaultConservationStateValue = useMemo(
    () => configuredConservationStates[0] || 'Óptimo',
    [configuredConservationStates]
  );

  const defaultAccessibilityValue = useMemo(
    () => configuredAccessibilityOptions[0]?.name || 'Consulta libre',
    [configuredAccessibilityOptions]
  );

  const [formState, setFormState] = useState<InventoryFormState>(() =>
    createEmptyFormState(
      currentStaffName,
      inventory.map((item) => item.registroId),
      defaultClassValue,
      defaultInstitutionValue,
      defaultSubFondoValue,
      systemConfig?.institutionSiglas,
      defaultConservationStateValue,
      defaultAccessibilityValue
    )
  );

  const filterInstitutionOptions = useMemo(() => {
    const unique = new Set<string>(
      hasGlobalInstitutionAccess ? configuredInstitutions : [defaultInstitutionValue]
    );
    for (const item of inventory) {
      if (item.institution?.trim()) unique.add(item.institution.trim());
    }
    return Array.from(unique);
  }, [hasGlobalInstitutionAccess, configuredInstitutions, defaultInstitutionValue, inventory]);

  const filterClassOptions = useMemo(() => {
    const unique = new Set<string>(configuredClasses);
    for (const item of inventory) {
      if (item.recordClass.trim()) unique.add(item.recordClass.trim());
    }
    return Array.from(unique);
  }, [configuredClasses, inventory]);

  const subFondoFilterOptions = useMemo(() => {
    const unique = new Set<string>(configuredSubFondos);
    for (const item of inventory) {
      if (item.subFondo?.trim()) unique.add(item.subFondo.trim());
    }
    return Array.from(unique);
  }, [configuredSubFondos, inventory]);

  const formInstitutionOptions = useMemo(() => {
    if (!hasGlobalInstitutionAccess) {
      return [defaultInstitutionValue];
    }
    const current = formState.institution.trim();
    if (current && !configuredInstitutions.includes(current)) {
      return [...configuredInstitutions, current];
    }
    return configuredInstitutions;
  }, [hasGlobalInstitutionAccess, defaultInstitutionValue, configuredInstitutions, formState.institution]);

  const formClassOptions = useMemo(() => {
    const current = formState.recordClass.trim();
    if (current && !configuredClasses.includes(current)) {
      return [...configuredClasses, current];
    }
    return configuredClasses;
  }, [configuredClasses, formState.recordClass]);

  const formSubFondoOptions = useMemo(() => {
    const current = formState.subFondo.trim();
    if (current && !configuredSubFondos.includes(current)) {
      return [...configuredSubFondos, current];
    }
    return configuredSubFondos;
  }, [configuredSubFondos, formState.subFondo]);

  const formConservationOptions = useMemo(() => {
    const current = formState.conservationState.trim();
    if (current && !configuredConservationStates.includes(current)) {
      return [...configuredConservationStates, current];
    }
    return configuredConservationStates;
  }, [configuredConservationStates, formState.conservationState]);

  const formAccessibilityOptions = useMemo(() => {
    const current = formState.accessibility.trim();
    const exists = configuredAccessibilityOptions.some(
      (opt) => opt.name.toLowerCase() === current.toLowerCase()
    );
    if (current && !exists) {
      return [
        ...configuredAccessibilityOptions,
        { id: 'acc-custom', name: current, description: '' },
      ];
    }
    return configuredAccessibilityOptions;
  }, [configuredAccessibilityOptions, formState.accessibility]);

  const selectedFormAccessibilityOption = useMemo(() => {
    const current = formState.accessibility.trim().toLowerCase();
    return (
      formAccessibilityOptions.find((opt) => opt.name.toLowerCase() === current) ||
      formAccessibilityOptions[0] ||
      null
    );
  }, [formAccessibilityOptions, formState.accessibility]);

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      if (
        institutionFilter !== 'Todas' &&
        (item.institution || 'Acervo Histórico') !== institutionFilter
      ) {
        return false;
      }
      if (classFilter !== 'Todas' && item.recordClass !== classFilter) return false;
      if (subFondoFilter !== 'Todas' && (item.subFondo || '') !== subFondoFilter) {
        return false;
      }
      if (!q) return true;
      return [
        item.registroId,
        item.recordClass,
        item.institution,
        item.subFondo,
        item.title,
        item.subtitle,
        item.authors,
        item.topographicSignature,
        item.collection,
        item.publisher,
        item.isbn,
        item.issn,
        item.location,
        item.conservationState,
        item.accessibility,
        item.analyst,
        item.contentTags.join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [inventory, searchQuery, institutionFilter, classFilter, subFondoFilter]);

  const selectedRecord = useMemo(() => {
    return (
      filteredInventory.find((item) => item.id === selectedId) ??
      inventory.find((item) => item.id === selectedId) ??
      filteredInventory[0] ??
      null
    );
  }, [filteredInventory, inventory, selectedId]);

  const selectedRecordAccessibilityOption = useMemo(() => {
    if (!selectedRecord?.accessibility?.trim()) return null;
    const key = selectedRecord.accessibility.trim().toLowerCase();
    return (
      configuredAccessibilityOptions.find((opt) => opt.name.toLowerCase() === key) ||
      null
    );
  }, [configuredAccessibilityOptions, selectedRecord]);

  useEffect(() => {
    setSelectedIdsForDelete((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(inventory.map((item) => item.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
      }
      if (next.size === prev.size) return prev;
      return next;
    });
  }, [inventory]);

  const checkedIdsList = useMemo(
    () => Array.from(selectedIdsForDelete),
    [selectedIdsForDelete]
  );

  const visibleSelectedCount = useMemo(
    () =>
      filteredInventory.filter((item) => selectedIdsForDelete.has(item.id)).length,
    [filteredInventory, selectedIdsForDelete]
  );

  const allVisibleChecked =
    filteredInventory.length > 0 &&
    visibleSelectedCount === filteredInventory.length;
  const someVisibleChecked =
    visibleSelectedCount > 0 && visibleSelectedCount < filteredInventory.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleChecked;
    }
  }, [someVisibleChecked]);

  useEffect(() => {
    if (checkedIdsList.length === 0 && confirmBulkDelete) {
      setConfirmBulkDelete(false);
    }
  }, [checkedIdsList.length, confirmBulkDelete]);

  const handleToggleRowCheck = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIdsForDelete((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleAllVisibleCheck = () => {
    setConfirmBulkDelete(false);
    setSelectedIdsForDelete((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        for (const item of filteredInventory) {
          next.delete(item.id);
        }
      } else {
        for (const item of filteredInventory) {
          next.add(item.id);
        }
      }
      return next;
    });
  };

  const handleExecuteBulkDelete = async () => {
    if (checkedIdsList.length === 0) return;
    setBulkDeleting(true);
    try {
      if (onBulkDeleteItems) {
        const deleted = await onBulkDeleteItems(checkedIdsList);
        if (deleted !== null) {
          setSelectedIdsForDelete(new Set());
          setConfirmBulkDelete(false);
        }
      } else {
        for (const id of checkedIdsList) {
          await onDeleteItem(id);
        }
        setSelectedIdsForDelete(new Set());
        setConfirmBulkDelete(false);
      }
    } finally {
      setBulkDeleting(false);
    }
  };

  const metrics = useMemo(() => {
    const totalRecords = inventory.length;
    const totalCopies = inventory.reduce((sum, item) => sum + (item.copiesCount || 0), 0);
    const booksAndJournalsCount = inventory.filter((item) => {
      const cls = item.recordClass.trim().toLowerCase();
      return cls === 'libro' || cls === 'revista' || cls === 'colección';
    }).length;
    const withBookCollectionCount = inventory.filter((item) =>
      Boolean((item.collection || '').trim())
    ).length;
    const otherTypesCount = totalRecords - booksAndJournalsCount;
    const withIdentifiers = inventory.filter(
      (item) => item.isbn.trim() || item.issn.trim()
    ).length;
    return {
      totalRecords,
      totalCopies,
      booksAndJournalsCount,
      withBookCollectionCount,
      otherTypesCount,
      withIdentifiers,
    };
  }, [inventory]);

  const openCreateForm = () => {
    setEditingId(null);
    setFormState(
      createEmptyFormState(
        currentStaffName,
        inventory.map((item) => item.registroId),
        defaultClassValue,
        defaultInstitutionValue,
        defaultSubFondoValue,
        systemConfig?.institutionSiglas,
        defaultConservationStateValue,
        defaultAccessibilityValue
      )
    );
    setShowForm(true);
  };

  const openEditForm = (record: InventoryRecord) => {
    setEditingId(record.id);
    setFormState(
      recordToFormState(
        record,
        defaultConservationStateValue,
        defaultAccessibilityValue
      )
    );
    setShowForm(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);

    const payload: Omit<InventoryRecord, 'id' | 'updatedAt'> = {
      registroId: formState.registroId.trim(),
      registrationDate: formState.registrationDate.trim(),
      analyst: formState.analyst.trim(),
      recordClass: formState.recordClass,
      institution: hasGlobalInstitutionAccess
        ? formState.institution.trim() || defaultInstitutionValue
        : defaultInstitutionValue,
      subFondo: formState.subFondo.trim(),
      title: formState.title.trim(),
      subtitle: formState.subtitle.trim(),
      edition: formState.edition.trim(),
      collection: formState.collection.trim(),
      tome: formState.tome.trim(),
      volume: formState.volume.trim(),
      copiesCount: Math.max(1, Number(formState.copiesCount) || 1),
      authors: formState.authors.trim(),
      analyticalSummary: formState.analyticalSummary.trim(),
      contentTags: formState.contentTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      publisher: formState.publisher.trim(),
      publicationDate: formState.publicationDate.trim(),
      language: formState.language.trim() || 'Español',
      topographicSignature: formState.topographicSignature.trim(),
      isbn: formState.isbn.trim(),
      issn: formState.issn.trim(),
      location: formState.location.trim(),
      imageUrl: formState.imageUrl.trim(),
      observations: formState.observations.trim(),
      conservationState:
        formState.conservationState.trim() || defaultConservationStateValue,
      accessibility: formState.accessibility.trim() || defaultAccessibilityValue,
    };

    try {
      if (editingId) {
        const ok = await onUpdateItem(editingId, payload);
        if (ok) {
          setShowForm(false);
          setEditingId(null);
        }
      } else {
        const created = await onCreateItem(payload);
        if (created) {
          setSearchQuery('');
          setInstitutionFilter('Todas');
          setClassFilter('Todas');
          setSubFondoFilter('Todas');
          setShowForm(false);
          setEditingId(null);
          setSelectedId(created.id);
          setQrModalRecord(created);
          setQrModalJustCreated(true);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
              Registros Catalogados
            </span>
            <Archive className="w-4 h-4 text-[#0F2C59]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
            {metrics.totalRecords}
          </p>
          <p className="mt-1 text-xs text-[#4A5568]">
            {metrics.totalCopies} ejemplares físicos en depósito
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
              Libros y Revistas
            </span>
            <BookOpen className="w-4 h-4 text-[#0F2C59]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
            {metrics.booksAndJournalsCount}
          </p>
          <p className="mt-1 text-xs text-[#4A5568]">
            {metrics.withBookCollectionCount} en colección de libros
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
              Documentos, Mapas y Fotos
            </span>
            <Layers className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
            {metrics.otherTypesCount}
          </p>
          <p className="mt-1 text-xs text-[#4A5568]">
            Expedientes, planos y archivo visual
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
              Con ISBN / ISSN Normalizado
            </span>
            <Tag className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
            {metrics.withIdentifiers}
          </p>
          <p className="mt-1 text-xs text-[#4A5568]">
            Registros con identificador internacional
          </p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search
              className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por ID, título, autor, signatura, ISBN/ISSN o etiquetas..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
            />
          </div>

          {(hasGlobalInstitutionAccess || filterInstitutionOptions.length > 1) && (
            <select
              value={institutionFilter}
              onChange={(e) => setInstitutionFilter(e.target.value)}
              aria-label="Filtrar por institución"
              className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
            >
              <option value="Todas">Todas las instituciones</option>
              {filterInstitutionOptions.map((inst) => (
                <option key={inst} value={inst}>
                  {inst}
                </option>
              ))}
            </select>
          )}

          <select
            value={classFilter}
            onChange={(e) =>
              setClassFilter(e.target.value as 'Todas' | InventoryClassType)
            }
            aria-label="Filtrar por tipo de registro"
            className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
          >
            <option value="Todas">Todos los tipos de registro</option>
            {filterClassOptions.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            value={subFondoFilter}
            onChange={(e) => setSubFondoFilter(e.target.value)}
            aria-label="Filtrar por sub-fondo"
            className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
          >
            <option value="Todas">Todos los sub-fondos</option>
            {subFondoFilterOptions.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              void downloadGoogleSheetsTemplateXlsx(currentStaffName, {
                defaultInstitution: !hasGlobalInstitutionAccess
                  ? defaultInstitutionValue
                  : institutionFilter !== 'Todas'
                    ? institutionFilter
                    : defaultInstitutionValue,
                institutions: hasGlobalInstitutionAccess
                  ? configuredInstitutions
                  : [defaultInstitutionValue],
                institutionSiglas: systemConfig?.institutionSiglas,
                classes: configuredClasses,
                collections: configuredSubFondos,
                conservationStates: configuredConservationStates,
                accessibilityOptions: configuredAccessibilityOptions,
                hasGlobalInstitutionAccess,
              })
            }
            title="Descargar plantilla .xlsx multi-institución adaptada a Configuración General"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
            <span>Plantilla (.xlsx)</span>
          </button>
          {canCreateEdit && (
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Carga masiva (.xlsx)</span>
            </button>
          )}
          {canDeleteExport && (
            <button
              type="button"
              onClick={() => void exportInventoryXlsx(filteredInventory)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar (.xlsx)</span>
            </button>
          )}
          {canCreateEdit && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <span>Nuevo registro</span>
            </button>
          )}
        </div>
      </div>

      {/* Create / Edit Complete 27-Field Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#0F2C59]/30 rounded-lg p-6 space-y-6"
        >
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                Ficha Técnica de Inventario (27 Campos)
              </p>
              <h2 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
                {editingId
                  ? `Editar registro ${formState.registroId}`
                  : 'Registrar nuevo libro o documento en inventario'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Cerrar formulario de inventario"
              className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] border border-[#E2E8F0] rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Section 1: Control de Registro */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#0F2C59]">
              1. Control de Registro, Institución y Clasificación
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-[#1A1A1A]">
                    ID o Registro *
                  </label>
                  {editingId !== null &&
                    !formState.registroId
                      .trim()
                      .toUpperCase()
                      .startsWith(
                        `INV-${getInstitutionSiglas(
                          formState.institution,
                          systemConfig?.institutionSiglas
                        )}-`
                      ) && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormState((prev) => ({
                            ...prev,
                            registroId: replaceCodeInstitutionSiglas(
                              prev.registroId,
                              'INV',
                              prev.institution,
                              systemConfig?.institutionSiglas
                            ),
                          }))
                        }
                        className="text-[11px] font-medium text-[#0F2C59] hover:text-[#B48A3E] underline cursor-pointer"
                      >
                        Sincronizar siglas (
                        {getInstitutionSiglas(
                          formState.institution,
                          systemConfig?.institutionSiglas
                        )}
                        )
                      </button>
                    )}
                </div>
                <input
                  type="text"
                  required
                  value={formState.registroId}
                  onChange={(e) =>
                    setFormState({ ...formState, registroId: e.target.value })
                  }
                  placeholder={`Ej. INV-${getInstitutionSiglas(
                    formState.institution,
                    systemConfig?.institutionSiglas
                  )}-2026-0001`}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Fecha de registro *
                </label>
                <input
                  type="date"
                  required
                  value={formState.registrationDate}
                  onChange={(e) =>
                    setFormState({ ...formState, registrationDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Analista *
                </label>
                <input
                  type="text"
                  required
                  value={formState.analyst}
                  onChange={(e) =>
                    setFormState({ ...formState, analyst: e.target.value })
                  }
                  placeholder="Nombre del analista o catalogador"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="inventory-form-institution"
                    className="block text-xs font-medium text-[#1A1A1A]"
                  >
                    Institución *
                  </label>
                  <span className="font-mono text-[10px] font-semibold uppercase text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 rounded">
                    Siglas:{' '}
                    {getInstitutionSiglas(
                      hasGlobalInstitutionAccess
                        ? formState.institution
                        : defaultInstitutionValue,
                      systemConfig?.institutionSiglas
                    )}
                  </span>
                </div>
                <select
                  id="inventory-form-institution"
                  required
                  disabled={!hasGlobalInstitutionAccess}
                  value={
                    hasGlobalInstitutionAccess
                      ? formState.institution
                      : defaultInstitutionValue
                  }
                  onChange={(e) => {
                    const nextInstitution = e.target.value;
                    setFormState((prev) => ({
                      ...prev,
                      institution: nextInstitution,
                      registroId:
                        editingId === null
                          ? formatNextInventoryRegistroId(
                              nextInstitution,
                              inventory.map((item) => item.registroId),
                              new Date().getFullYear(),
                              systemConfig?.institutionSiglas
                            )
                          : replaceCodeInstitutionSiglas(
                              prev.registroId,
                              'INV',
                              nextInstitution,
                              systemConfig?.institutionSiglas
                            ),
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {formInstitutionOptions.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst} (
                      {getInstitutionSiglas(inst, systemConfig?.institutionSiglas)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inventory-form-class"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Tipo de Registro *
                </label>
                <select
                  id="inventory-form-class"
                  required
                  value={formState.recordClass}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      recordClass: e.target.value as InventoryClassType,
                    })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  {formClassOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>

          {/* Section 2: Descripción Bibliográfica / Documental */}
          <fieldset className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#0F2C59]">
              2. Identificación Bibliográfica y Documental
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Título *
                </label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) =>
                    setFormState({ ...formState, title: e.target.value })
                  }
                  placeholder="Título completo del libro, revista, mapa o documento"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Sub-Título
                </label>
                <input
                  type="text"
                  value={formState.subtitle}
                  onChange={(e) =>
                    setFormState({ ...formState, subtitle: e.target.value })
                  }
                  placeholder="Subtítulo o descriptor secundario"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="inventory-form-subfondo"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Sub-Fondo
                </label>
                <select
                  id="inventory-form-subfondo"
                  value={formState.subFondo}
                  onChange={(e) =>
                    setFormState({ ...formState, subFondo: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  <option value="">Sin sub-fondo asignado</option>
                  {formSubFondoOptions.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inventory-form-book-collection"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Colección de Libros
                </label>
                <input
                  id="inventory-form-book-collection"
                  type="text"
                  value={formState.collection}
                  onChange={(e) =>
                    setFormState({ ...formState, collection: e.target.value })
                  }
                  placeholder="Nombre de colección editorial (si aplica)"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Autor(es)
                </label>
                <input
                  type="text"
                  value={formState.authors}
                  onChange={(e) =>
                    setFormState({ ...formState, authors: e.target.value })
                  }
                  placeholder="Autor personal o entidad emisora (separar con punto y coma)"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Edición
                </label>
                <input
                  type="text"
                  value={formState.edition}
                  onChange={(e) =>
                    setFormState({ ...formState, edition: e.target.value })
                  }
                  placeholder="Ej. 1.ª Edición / Manuscrito original"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Tomo
                </label>
                <input
                  type="text"
                  value={formState.tome}
                  onChange={(e) =>
                    setFormState({ ...formState, tome: e.target.value })
                  }
                  placeholder="Ej. Tomo I / Legajo 12"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Volúmen
                </label>
                <input
                  type="text"
                  value={formState.volume}
                  onChange={(e) =>
                    setFormState({ ...formState, volume: e.target.value })
                  }
                  placeholder="Ej. Vol. IV / 180 folios"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Cantidad de ejemplares *
                </label>
                <input
                  type="number"
                  min={1}
                  max={9999}
                  required
                  value={formState.copiesCount}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      copiesCount: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Editorial
                </label>
                <input
                  type="text"
                  value={formState.publisher}
                  onChange={(e) =>
                    setFormState({ ...formState, publisher: e.target.value })
                  }
                  placeholder="Imprenta, editorial o despacho emisor"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Fecha de publicación
                </label>
                <input
                  type="text"
                  value={formState.publicationDate}
                  onChange={(e) =>
                    setFormState({ ...formState, publicationDate: e.target.value })
                  }
                  placeholder="Ej. 1904-06-15 o 1887"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Idioma
                </label>
                <input
                  type="text"
                  value={formState.language}
                  onChange={(e) =>
                    setFormState({ ...formState, language: e.target.value })
                  }
                  placeholder="Español"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>
          </fieldset>

          {/* Section 3: Signatura, Identificadores, Ubicación e Imagen */}
          <fieldset className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#0F2C59]">
              3. Signatura, Identificadores, Ubicación Física e Imagen
            </legend>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Signatura Topográfica
                </label>
                <input
                  type="text"
                  value={formState.topographicSignature}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      topographicSignature: e.target.value,
                    })
                  }
                  placeholder="AHEZ-BTZ-0014-BAR (opcional)"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  ISBN
                </label>
                <input
                  type="text"
                  value={formState.isbn}
                  onChange={(e) =>
                    setFormState({ ...formState, isbn: e.target.value })
                  }
                  placeholder="978-980-..."
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  ISSN
                </label>
                <input
                  type="text"
                  value={formState.issn}
                  onChange={(e) =>
                    setFormState({ ...formState, issn: e.target.value })
                  }
                  placeholder="1316-0842"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Ubicación
                </label>
                <input
                  type="text"
                  value={formState.location}
                  onChange={(e) =>
                    setFormState({ ...formState, location: e.target.value })
                  }
                  placeholder="Bóveda / Sala / Estante / Caja"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Plantilla rápida de imagen institucional
                </label>
                <select
                  value={
                    ARCHIVAL_IMAGE_PRESETS.some((p) => p.value === formState.imageUrl)
                      ? formState.imageUrl
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setFormState({ ...formState, imageUrl: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  {ARCHIVAL_IMAGE_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Imagen (URL)
                </label>
                <input
                  type="text"
                  value={formState.imageUrl}
                  onChange={(e) =>
                    setFormState({ ...formState, imageUrl: e.target.value })
                  }
                  placeholder="https://... o /src/assets/images/..."
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>

            {formState.imageUrl && (
              <div className="flex items-center gap-3 p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
                <img
                  src={formState.imageUrl}
                  alt={formState.title || 'Vista previa'}
                  className="w-16 h-16 object-cover rounded border border-[#E2E8F0] bg-white shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#1A1A1A]">
                    Vista previa de la imagen asociada
                  </p>
                  <p className="text-[11px] font-mono text-[#4A5568] truncate">
                    {formState.imageUrl}
                  </p>
                </div>
              </div>
            )}
          </fieldset>

          {/* Section 4: Resumen, Etiquetas, Conservación y Accesibilidad */}
          <fieldset className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#0F2C59]">
              4. Análisis Documental, Conservación y Accesibilidad
            </legend>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Resumen Analítico
                </label>
                <textarea
                  rows={3}
                  value={formState.analyticalSummary}
                  onChange={(e) =>
                    setFormState({ ...formState, analyticalSummary: e.target.value })
                  }
                  placeholder="Descripción analítica del contenido histórico, temático o administrativo de la pieza..."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="inventory-form-conservation"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Estado de conservación *
                </label>
                <select
                  id="inventory-form-conservation"
                  required
                  value={formState.conservationState}
                  onChange={(e) =>
                    setFormState({ ...formState, conservationState: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  {formConservationOptions.map((state) => (
                    <option key={state} value={state}>
                      {state}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inventory-form-accessibility"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Accesibilidad y Consulta *
                </label>
                <select
                  id="inventory-form-accessibility"
                  required
                  value={formState.accessibility}
                  onChange={(e) =>
                    setFormState({ ...formState, accessibility: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                >
                  {formAccessibilityOptions.map((option) => (
                    <option key={option.id} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                </select>
                {selectedFormAccessibilityOption?.description && (
                  <p className="mt-1.5 text-[11px] text-[#4A5568] leading-snug">
                    {selectedFormAccessibilityOption.description}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Etiquetas de contenido (separadas por coma)
                </label>
                <input
                  type="text"
                  value={formState.contentTagsText}
                  onChange={(e) =>
                    setFormState({ ...formState, contentTagsText: e.target.value })
                  }
                  placeholder="Maracaibo, Siglo XIX, Gaceta Oficial, Historia Regional"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  value={formState.observations}
                  onChange={(e) =>
                    setFormState({ ...formState, observations: e.target.value })
                  }
                  placeholder="Notas técnicas adicionales o particularidades del ejemplar..."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-[#4A5568] bg-white border border-[#E2E8F0] rounded-md hover:border-[#0F2C59] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
            >
              {saving
                ? 'Guardando...'
                : editingId
                  ? 'Actualizar ficha de inventario'
                  : 'Registrar en inventario'}
            </button>
          </div>
        </form>
      )}

      {/* Main Master-Detail Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Table */}
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F9F9F7] flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-base font-semibold text-[#1A1A1A]">
              Base de Datos del Inventario General
            </h3>
            <span className="font-mono text-xs text-[#4A5568] tabular-nums">
              {filteredInventory.length} de {inventory.length} registros
            </span>
          </div>

          {canDeleteExport && checkedIdsList.length > 0 && (
            <div className="px-5 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[#991B1B] tabular-nums">
                  {checkedIdsList.length} registro(s) seleccionado(s)
                </span>
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => {
                    setSelectedIdsForDelete(new Set());
                    setConfirmBulkDelete(false);
                  }}
                  className="text-[#4A5568] hover:text-[#1A1A1A] underline cursor-pointer disabled:opacity-50"
                >
                  Deseleccionar todos
                </button>
              </div>

              {confirmBulkDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[#991B1B]">
                    ¿Eliminar {checkedIdsList.length} registro(s) definitivamente?
                  </span>
                  <button
                    type="button"
                    disabled={bulkDeleting}
                    onClick={() => void handleExecuteBulkDelete()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-60 rounded cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {bulkDeleting ? 'Eliminando...' : 'Confirmar eliminación'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkDeleting}
                    onClick={() => setConfirmBulkDelete(false)}
                    className="px-2.5 py-1.5 text-xs font-medium text-[#4A5568] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#991B1B] hover:bg-[#7F1D1D] rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Eliminar seleccionados ({checkedIdsList.length})</span>
                </button>
              )}
            </div>
          )}

          {filteredInventory.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#4A5568]">
              No se encontraron registros que coincidan con los filtros seleccionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    {canDeleteExport && (
                      <th className="py-3 pl-4 pr-2 w-10">
                        <input
                          ref={selectAllCheckboxRef}
                          type="checkbox"
                          checked={allVisibleChecked}
                          onChange={handleToggleAllVisibleCheck}
                          aria-label="Seleccionar todos los registros visibles"
                          title="Seleccionar todos los registros visibles"
                          className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-3 px-4">ID / Signatura</th>
                    <th className="py-3 px-4">Título y Autor(es)</th>
                    <th className="py-3 px-4">Institución · Sub-Fondo</th>
                    <th className="py-3 px-4 text-center">Ejemp.</th>
                    <th className="py-3 px-4">Ubicación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filteredInventory.map((item) => {
                    const isSelected = selectedRecord?.id === item.id;
                    const isChecked = selectedIdsForDelete.has(item.id);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => {
                          setSelectedId(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#FEF2F2]/70'
                            : isSelected
                              ? 'bg-[#EFF6FF]/70'
                              : 'hover:bg-[#F9F9F7]'
                        }`}
                      >
                        {canDeleteExport && (
                          <td
                            className="py-3 pl-4 pr-2 align-top w-10"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleRowCheck(item.id)}
                              aria-label={`Seleccionar ${item.registroId} — ${item.title}`}
                              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59] cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#0F2C59]">
                            {item.registroId}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#4A5568]">
                            {item.topographicSignature || 'Sin signatura'}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top max-w-[240px]">
                          <p className="font-medium text-[#1A1A1A] line-clamp-2">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4A5568] truncate">
                            {item.authors || 'Autor no especificado'} ·{' '}
                            <span className="font-mono">{item.publicationDate || 'S/F'}</span>
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <p className="text-[11px] font-semibold text-[#0F2C59] truncate max-w-[175px]">
                            {item.institution || 'Acervo Histórico'}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded ${
                                item.recordClass === 'Documento' ||
                                item.recordClass === 'Fondo Documental'
                                  ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                                  : 'bg-[#F0F9FF] text-[#0F2C59] border-[#BAE6FD]'
                              }`}
                            >
                              {item.recordClass}
                            </span>
                            {item.subFondo && (
                              <span className="text-[11px] text-[#4A5568] truncate max-w-[160px]">
                                {item.subFondo}
                              </span>
                            )}
                          </div>
                          {item.collection && (
                            <p className="mt-0.5 text-[10px] text-[#64748B] truncate max-w-[175px]">
                              Col. Libros: {item.collection}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-center font-mono font-semibold text-[#1A1A1A] tabular-nums">
                          {item.copiesCount}
                        </td>
                        <td className="py-3 px-4 align-top text-[11px] text-[#4A5568] max-w-[170px]">
                          <p className="line-clamp-2">{item.location || 'Por asignar'}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Detail Drawer showing all 24 fields */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
          {!selectedRecord ? (
            <div className="py-12 text-center text-sm text-[#4A5568]">
              Seleccione un registro de la tabla para consultar su ficha catalográfica completa.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] px-2 py-0.5 rounded">
                      {selectedRecord.registroId}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                      {selectedRecord.recordClass}
                    </span>
                    <span className="text-[11px] font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] px-2 py-0.5 rounded">
                      {selectedRecord.institution || 'Acervo Histórico'}
                    </span>
                  </div>
                  <h3 className="mt-2 font-serif text-lg font-semibold text-[#1A1A1A] leading-snug">
                    {selectedRecord.title}
                  </h3>
                  {selectedRecord.subtitle && (
                    <p className="mt-1 text-xs text-[#4A5568]">{selectedRecord.subtitle}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setQrModalRecord(selectedRecord);
                      setQrModalJustCreated(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded cursor-pointer whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ver QR</span>
                  </button>
                  {canCreateEdit && (
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedRecord)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                  )}
                  {canDeleteExport &&
                    (confirmDeleteId === selectedRecord.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteItem(selectedRecord.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#991B1B] rounded cursor-pointer whitespace-nowrap"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-[#4A5568] border border-[#E2E8F0] rounded cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedRecord.id)}
                        aria-label={`Eliminar ${selectedRecord.registroId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Eliminar</span>
                      </button>
                    ))}
                </div>
              </div>

              {/* Thumbnail & URL */}
              {selectedRecord.imageUrl ? (
                <div className="border border-[#E2E8F0] rounded-md overflow-hidden bg-[#F9F9F7]">
                  <img
                    src={selectedRecord.imageUrl}
                    alt={selectedRecord.title}
                    className="w-full h-44 object-cover"
                  />
                  <div className="px-3 py-2 border-t border-[#E2E8F0] flex items-center gap-2 text-[11px] font-mono text-[#4A5568]">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{selectedRecord.imageUrl}</span>
                  </div>
                </div>
              ) : (
                <div className="px-3 py-2.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md flex items-center gap-2 text-xs text-[#4A5568]">
                  <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sin imagen registrada</span>
                </div>
              )}

              {/* Generated QR Code Panel */}
              <InventoryQrCard
                record={selectedRecord}
                institutionSiglas={systemConfig?.institutionSiglas}
                compact
                onExpand={() => {
                  setQrModalRecord(selectedRecord);
                  setQrModalJustCreated(false);
                }}
              />

              {/* All 24 fields structured */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    ID o Registro
                  </dt>
                  <dd className="mt-0.5 font-mono font-medium text-[#1A1A1A]">
                    {selectedRecord.registroId}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Fecha de registro
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#1A1A1A]">
                    {selectedRecord.registrationDate}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Analista
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">{selectedRecord.analyst || '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Tipo de Registro
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#0F2C59]">
                    {selectedRecord.recordClass}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Institución
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[#0F2C59] flex items-center gap-2">
                    <span>{selectedRecord.institution || 'Acervo Histórico'}</span>
                    <span className="font-mono text-[10px] font-semibold uppercase text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] px-1.5 py-0.5 rounded">
                      {getInstitutionSiglas(
                        selectedRecord.institution,
                        systemConfig?.institutionSiglas
                      )}
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Sub-Fondo
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    {selectedRecord.subFondo || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Colección de Libros
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    {selectedRecord.collection || 'No aplica / Sin especificar'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Edición
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">{selectedRecord.edition || '—'}</dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Tomo / Volúmen
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    {[selectedRecord.tome, selectedRecord.volume].filter(Boolean).join(' · ') ||
                      '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Cantidad de ejemplares
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#1A1A1A]">
                    {selectedRecord.copiesCount}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Autor(es)
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">{selectedRecord.authors || '—'}</dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Editorial
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    {selectedRecord.publisher || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Fecha de publicación · Idioma
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    <span className="font-mono">
                      {selectedRecord.publicationDate || 'S/F'}
                    </span>{' '}
                    · {selectedRecord.language || 'Español'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Signatura Topográfica
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#0F2C59]">
                    {selectedRecord.topographicSignature || 'Sin signatura asignada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    ISBN / ISSN
                  </dt>
                  <dd className="mt-0.5 font-mono text-[#1A1A1A]">
                    {selectedRecord.isbn
                      ? `ISBN ${selectedRecord.isbn}`
                      : selectedRecord.issn
                        ? `ISSN ${selectedRecord.issn}`
                        : 'No aplica / Sin asignar'}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Ubicación
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-[#1A1A1A]">
                    <MapPin className="w-3.5 h-3.5 text-[#B48A3E] shrink-0" aria-hidden="true" />
                    <span>{selectedRecord.location || 'Por asignar'}</span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Estado de conservación
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#1A1A1A]">
                    {selectedRecord.conservationState || 'Estable — Consulta supervisada'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                    Accesibilidad y Consulta
                  </dt>
                  <dd className="mt-0.5 text-[#1A1A1A]">
                    <span className="font-medium text-[#0F2C59]">
                      {selectedRecord.accessibility || 'Consulta libre'}
                    </span>
                    {selectedRecordAccessibilityOption?.description && (
                      <p className="mt-0.5 text-[11px] text-[#4A5568] leading-snug">
                        {selectedRecordAccessibilityOption.description}
                      </p>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="pt-3 border-t border-[#E2E8F0] space-y-3 text-xs">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#4A5568] mb-1">
                    Resumen Analítico
                  </p>
                  <p className="text-[#1A1A1A] leading-relaxed">
                    {selectedRecord.analyticalSummary || 'Sin resumen analítico registrado.'}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#4A5568] mb-1.5">
                    Etiquetas de contenido
                  </p>
                  {selectedRecord.contentTags.length === 0 ? (
                    <p className="text-[#4A5568]">Sin etiquetas registradas.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedRecord.contentTags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 text-[11px] font-medium bg-[#F9F9F7] border border-[#E2E8F0] rounded text-[#1A1A1A]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] uppercase tracking-wider text-[#4A5568] mb-1">
                    Observaciones
                  </p>
                  <p className="text-[#4A5568] leading-relaxed bg-[#F9F9F7] border border-[#E2E8F0] rounded p-2.5">
                    {selectedRecord.observations || 'Sin observaciones adicionales.'}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <InventoryQrModal
        record={qrModalRecord}
        institutionSiglas={systemConfig?.institutionSiglas}
        justCreated={qrModalJustCreated}
        onClose={() => {
          setQrModalRecord(null);
          setQrModalJustCreated(false);
        }}
      />

      <AdminInventoryBulkModal
        isOpen={showBulkModal}
        existingInventory={inventory}
        analystName={currentStaffName}
        defaultInstitution={defaultInstitutionValue}
        isInstitutionLocked={!hasGlobalInstitutionAccess}
        configuredInstitutions={configuredInstitutions}
        institutionSiglas={systemConfig?.institutionSiglas}
        configuredClasses={configuredClasses}
        configuredCollections={configuredSubFondos}
        configuredConservationStates={configuredConservationStates}
        configuredAccessibilityOptions={configuredAccessibilityOptions}
        onClose={() => setShowBulkModal(false)}
        onBulkImport={async (items, duplicateMode) => {
          const summary = await onBulkImportItems(items, duplicateMode);
          if (summary && (summary.createdCount > 0 || summary.updatedCount > 0)) {
            setSearchQuery('');
            setInstitutionFilter('Todas');
            setClassFilter('Todas');
            setSubFondoFilter('Todas');
            setSelectedId('');
          }
          return summary;
        }}
      />
    </div>
  );
}
