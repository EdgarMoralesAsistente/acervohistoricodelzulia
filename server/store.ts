import fs from 'node:fs';
import path from 'node:path';
import {
  buildGuidedToursSheet,
  buildHeritageReportsSheet,
  buildTemplatesSheet,
  parseAvailabilityFromConfigRows,
  parseBlogSheetRows,
  parseCampaignsSheetRows,
  parseGuidedToursSheetRows,
  parseHeritageReportsSheetRows,
  parseInventorySheetRows,
  parseLoansSheetRows,
  parsePressCampaignsSheetRows,
  parsePressSheetRows,
  parseReservationsSheetRows,
  parseRolesSheetRows,
  parseStaffSheetRows,
  parseSubscribersSheetRows,
  parseSystemConfigFromConfigRows,
  parseTemplatesSheetRows,
  parseUsersSheetRows,
  readAllSheetsFromGoogleSheets,
  readSingleSheetFromGoogleSheets,
  syncSheetsBatch,
  validateGoogleSheetsWebhookUrl,
} from './googleSheets.ts';
import {
  generateRegisteredUserId,
  generateStaffCode,
  getInstitutionSiglas,
  migrateLegacyCodeWithSiglas,
  resolveInstitutionSiglasMap,
} from './institutionIds.ts';
import {
  ALL_INSTITUTIONS_VALUE,
  createEdgarSuperAdminAccount,
  createFullAccessPermissions,
  createJournalistRole,
  createSeedBlogPosts,
  createSeedInventory,
  createSeedLoans,
  createSeedMessageTemplates,
  createSeedPressPosts,
  createSeedRoles,
  createSeedStaffAccounts,
  createSuperAdminRole,
  DEFAULT_ACCESSIBILITY_OPTIONS,
  DEFAULT_ARCHIVE_NETWORK,
  DEFAULT_BLOG_AUTHORS,
  DEFAULT_BLOG_THEMATIC_LINES,
  DEFAULT_CONSERVATION_STATES,
  DEFAULT_EXTERNAL_GAZETTE_SOURCES,
  DEFAULT_INSTITUTION,
  DEFAULT_INSTITUTION_OPTIONS,
  DEFAULT_INSTITUTION_SIGLAS,
  DEFAULT_PRESS_AUTHORS,
  DEFAULT_PRESS_CATEGORIES,
  DEFAULT_SYSTEM_CONFIG,
} from './seedData.ts';
import type {
  ArchiveStoreState,
  AvailabilityConfig,
  BlogArticleRecord,
  DayAvailability,
  InventoryRecord,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  SlotAvailability,
  StaffAccount,
} from './types.ts';

export function buildInventoryQrPayload(
  item: Pick<
    InventoryRecord,
    | 'id'
    | 'registroId'
    | 'topographicSignature'
    | 'title'
    | 'authors'
    | 'recordClass'
    | 'collection'
    | 'location'
  > & { institution?: string; subFondo?: string },
  customSiglas?: Record<string, string>
): string {
  const institution = item.institution || DEFAULT_INSTITUTION;
  return JSON.stringify({
    t: 'AHEZ-INV',
    id: item.id,
    reg: item.registroId,
    sig: item.topographicSignature,
    tit: item.title.slice(0, 120),
    aut: item.authors.slice(0, 80),
    cls: item.recordClass,
    ins: institution.slice(0, 80),
    cod: getInstitutionSiglas(institution, customSiglas),
    sub: (item.subFondo || '').slice(0, 80),
    col: item.collection.slice(0, 80),
    ubi: item.location.slice(0, 80),
  });
}

export function normalizeCedula(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function extractCedulaDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function findRegisteredUserByCedula(
  users: RegisteredUser[],
  rawCedula: string
): RegisteredUser | undefined {
  const cleanFull = normalizeCedula(rawCedula);
  const cleanDigits = extractCedulaDigits(rawCedula);
  if (cleanDigits.length < 5) {
    return undefined;
  }

  const exactNormalized = users.find((u) => u.normalizedCedula === cleanFull);
  if (exactNormalized) return exactNormalized;

  // Allow matching numeric entry (e.g. "12480912") against stored "V12480912"
  if (/^\d+$/.test(cleanFull)) {
    return users.find((u) => extractCedulaDigits(u.cedula) === cleanDigits);
  }
  return undefined;
}

function resolveStoreFilePath(): string {
  if (process.env.VERCEL === '1') {
    return '/tmp/ahez-archive-store.json';
  }
  return path.resolve(process.cwd(), 'data', 'ahez-archive-store.json');
}

const DEFAULT_AVAILABILITY: AvailabilityConfig = {
  enabledWeekdays: [1, 2, 3, 4, 5], // Lunes a Viernes
  maxItemsPerReservation: 5,
  advanceBookingDays: 45,
  timeSlots: [
    { id: 'slot-0830', time: '08:30', endTime: '10:30', label: '08:30 a. m. – 10:30 a. m.', enabled: true, capacity: 4 },
    { id: 'slot-1030', time: '10:30', endTime: '12:30', label: '10:30 a. m. – 12:30 p. m.', enabled: true, capacity: 4 },
    { id: 'slot-1330', time: '13:30', endTime: '15:00', label: '01:30 p. m. – 03:00 p. m.', enabled: true, capacity: 4 },
    { id: 'slot-1430', time: '14:30', endTime: '16:00', label: '02:30 p. m. – 04:00 p. m.', enabled: false, capacity: 3 },
  ],
  blockedDates: [
    {
      date: '2026-12-24',
      reason: 'Jornada administrativa de cierre decembrino',
    },
    {
      date: '2026-12-25',
      reason: 'Feriado institucional',
    },
    {
      date: '2026-12-31',
      reason: 'Cierre de inventario anual',
    },
  ],
};

function createSeedReservations(): ReadingRoomReservation[] {
  return [
    {
      id: 'res-ah-seed-1',
      reservationCode: 'RES-AH-2026-4108',
      institution: 'Acervo Histórico',
      date: '2026-12-02',
      timeSlot: '08:30',
      status: 'Confirmada',
      visitorName: 'Dra. Beatriz Villalobos',
      visitorIdNumber: 'V-12.480.912',
      visitorEmail: 'b.villalobos@luz.edu.ve',
      visitorPhone: '+58 414-612-8840',
      affiliation: 'Universidad del Zulia · Escuela de Historia',
      researchTopic: 'Reglamentación portuaria y comercio lacustre en Maracaibo (1890–1915)',
      items: [
        {
          id: 'doc-goz-1904',
          title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842: Reglamento de Navegación Lacustre',
          referenceCode: 'AHEZ-GOZ-1904-0842',
          category: 'Gacetas Oficiales',
          fundName: 'Hemeroteca y Gacetas Oficiales',
          institution: 'Acervo Histórico',
        },
        {
          id: 'doc-posta-1856',
          title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
          referenceCode: 'AHEZ-HEM-POS-1856-0047',
          category: 'Prensa Histórica',
          fundName: 'Hemeroteca y Gacetas Oficiales',
          institution: 'Acervo Histórico',
        },
      ],
      createdAt: '2026-11-28T14:20:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-mhru-seed-2',
      reservationCode: 'RES-MHRU-2026-4114',
      institution: 'Museo Histórico Rafael Urdaneta',
      date: '2026-12-03',
      timeSlot: '10:30',
      status: 'Pendiente',
      visitorName: 'Carlos Eduardo Rincón',
      visitorIdNumber: 'V-19.334.210',
      visitorEmail: 'cerincon@investigacion.org',
      visitorPhone: '+58 412-655-1904',
      affiliation: 'Maestría en Historia Regional · Maracaibo',
      researchTopic: 'Orígenes institucionales de la Universidad del Zulia y educación técnica',
      items: [
        {
          id: 'doc-luz-1891',
          title: 'Anales de la Instalación de la Universidad del Zulia',
          referenceCode: 'AHEZ-BTZ-0049-LUZ',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
          institution: 'Museo Histórico Rafael Urdaneta',
        },
        {
          id: 'doc-besson-1943',
          title: 'Historia del Estado Zulia — Tomos I al IV',
          referenceCode: 'AHEZ-BTZ-0108-BES',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
          institution: 'Museo Histórico Rafael Urdaneta',
        },
      ],
      createdAt: '2026-11-29T10:05:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-cc-seed-3',
      reservationCode: 'RES-CC-2026-4119',
      institution: 'Casa de la Capitulación',
      date: '2026-12-04',
      timeSlot: '08:30',
      status: 'Confirmada',
      visitorName: 'Prof. Néstor Luis Atencio',
      visitorIdNumber: 'V-9.742.105',
      visitorEmail: 'atencio.archivo@gmail.com',
      visitorPhone: '+58 424-608-3312',
      affiliation: 'Academia de Historia del Estado Zulia',
      researchTopic: 'Correspondencia oficial del Ejecutivo y cartografía de la cuenca del Lago',
      items: [
        {
          id: 'doc-correspondencia-1869',
          title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
          referenceCode: 'AHEZ-AH-SEC-1869-019',
          category: 'Manuscritos',
          fundName: 'Archivo Histórico',
          institution: 'Casa de la Capitulación',
        },
        {
          id: 'doc-cartografia-1922',
          title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
          referenceCode: 'AHEZ-PD-CAR-1922-007',
          category: 'Colección',
          fundName: 'Preservación y Digitalización',
          institution: 'Casa de la Capitulación',
        },
      ],
      createdAt: '2026-11-30T09:15:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-cc-seed-4',
      reservationCode: 'RES-CC-2026-4092',
      institution: 'Casa de la Capitulación',
      date: '2026-11-27',
      timeSlot: '13:30',
      status: 'Completada',
      visitorName: 'Mariana Fuenmayor',
      visitorIdNumber: 'V-24.112.670',
      visitorEmail: 'mfuenmayor.arq@gmail.com',
      visitorPhone: '+58 414-690-2211',
      affiliation: 'Centro de Estudios Urbanos',
      researchTopic: 'Historiografía zuliana y cartografía histórica del puerto de Maracaibo',
      items: [
        {
          id: 'doc-baralt-1887',
          title: 'Resumen de la Historia de Venezuela (Edición de referencia zuliana)',
          referenceCode: 'AHEZ-BTZ-0014-BAR',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
          institution: 'Casa de la Capitulación',
        },
        {
          id: 'doc-cartografia-1922',
          title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
          referenceCode: 'AHEZ-PD-CAR-1922-007',
          category: 'Colección',
          fundName: 'Preservación y Digitalización',
          institution: 'Casa de la Capitulación',
        },
      ],
      createdAt: '2026-11-25T16:40:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-ah-seed-5',
      reservationCode: 'RES-AH-2026-4121',
      institution: 'Acervo Histórico',
      date: '2026-12-01',
      timeSlot: '10:30',
      status: 'En sala',
      visitorName: 'Lcdo. José Gregorio Chourio',
      visitorIdNumber: 'V-16.885.301',
      visitorEmail: 'jgchourio@prensazuliana.org',
      visitorPhone: '+58 416-760-4409',
      affiliation: 'Investigador independiente',
      researchTopic: 'Edición inaugural del diario Panorama y crónica regional de 1914',
      items: [
        {
          id: 'doc-panorama-1914',
          title: 'Diario Panorama — Edición Inaugural y Crónica Regional del Zulia',
          referenceCode: 'AHEZ-HEM-PAN-1914-0001',
          category: 'Prensa Histórica',
          fundName: 'Preservación y Digitalización',
          institution: 'Acervo Histórico',
        },
      ],
      createdAt: '2026-11-29T18:10:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
  ];
}

function createSeedRegisteredUsers(): RegisteredUser[] {
  const seeds: Array<Omit<RegisteredUser, 'normalizedCedula'>> = [
    {
      id: 'USR-AH-2026-0001',
      cedula: 'V-12.480.912',
      firstName: 'Beatriz',
      lastName: 'Villalobos',
      phone: '+58 414-612-8840',
      email: 'b.villalobos@luz.edu.ve',
      municipality: 'Maracaibo',
      parish: 'Olegario Villalobos',
      profile: 'Historiador',
      institution: 'Acervo Histórico',
      createdAt: '2026-10-15T10:00:00.000Z',
    },
    {
      id: 'USR-MHRU-2026-0001',
      cedula: 'V-19.334.210',
      firstName: 'Carlos Eduardo',
      lastName: 'Rincón',
      phone: '+58 412-655-1904',
      email: 'cerincon@investigacion.org',
      municipality: 'Maracaibo',
      parish: 'Chiquinquirá',
      profile: 'Estudiante universitario',
      institution: 'Museo Histórico Rafael Urdaneta',
      createdAt: '2026-10-22T14:30:00.000Z',
    },
    {
      id: 'USR-CC-2026-0001',
      cedula: 'V-9.742.105',
      firstName: 'Néstor Luis',
      lastName: 'Atencio',
      phone: '+58 424-608-3312',
      email: 'atencio.archivo@gmail.com',
      municipality: 'San Francisco',
      parish: 'San Francisco',
      profile: 'Historiador',
      institution: 'Casa de la Capitulación',
      createdAt: '2026-11-04T09:10:00.000Z',
    },
    {
      id: 'USR-CC-2026-0002',
      cedula: 'V-24.112.670',
      firstName: 'Mariana',
      lastName: 'Fuenmayor',
      phone: '+58 414-690-2211',
      email: 'mfuenmayor.arq@gmail.com',
      municipality: 'Maracaibo',
      parish: 'Santa Lucía',
      profile: 'Investigador',
      institution: 'Casa de la Capitulación',
      createdAt: '2026-11-18T11:20:00.000Z',
    },
    {
      id: 'USR-AH-2026-0002',
      cedula: 'V-16.885.301',
      firstName: 'José Gregorio',
      lastName: 'Chourio',
      phone: '+58 416-760-4409',
      email: 'jgchourio@prensazuliana.org',
      municipality: 'Cabimas',
      parish: 'Carmen Herrera',
      profile: 'Investigador',
      institution: 'Acervo Histórico',
      createdAt: '2026-11-25T15:00:00.000Z',
    },
  ];

  return seeds.map((u) => ({
    ...u,
    normalizedCedula: normalizeCedula(u.cedula),
  }));
}

function createInitialStore(): ArchiveStoreState {
  return {
    reservations: createSeedReservations(),
    loans: createSeedLoans(),
    inventory: createSeedInventory(),
    registeredUsers: createSeedRegisteredUsers(),
    availability: DEFAULT_AVAILABILITY,
    systemConfig: DEFAULT_SYSTEM_CONFIG,
    googleSheets: (() => {
      const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '';
      const checked = validateGoogleSheetsWebhookUrl(envUrl);
      const validUrl = checked.valid && checked.normalizedUrl ? checked.normalizedUrl : '';
      return {
        webhookUrl: validUrl,
        autoSync: Boolean(validUrl),
      };
    })(),
    blogPosts: createSeedBlogPosts(),
    pressPosts: createSeedPressPosts(),
    newsletterSubscribers: [],
    newsletterCampaigns: [],
    pressCampaigns: [],
    messageTemplates: createSeedMessageTemplates(),
    guidedTours: [],
    heritageReports: [],
    roles: createSeedRoles(),
    staffAccounts: createSeedStaffAccounts(),
    adminCredential: null,
  };
}

let memoryStore: ArchiveStoreState | null = null;

function ensureProtectedSuperAdmin(store: ArchiveStoreState): ArchiveStoreState {
  store.systemConfig = {
    ...DEFAULT_SYSTEM_CONFIG,
    ...(store.systemConfig ?? {}),
    inventoryClasses: (() => {
      const existingClasses = store.systemConfig?.inventoryClasses;
      const defaultClasses = [
        ...(DEFAULT_SYSTEM_CONFIG.inventoryClasses ?? [
          'Libro',
          'Revista',
          'Documento',
          'Foto',
          'Mapa',
          'Plano',
        ]),
      ];
      if (!existingClasses || existingClasses.length === 0) return defaultClasses;
      const norm = existingClasses.map((c) => c.trim().toLowerCase());
      if (
        norm.length === 2 &&
        norm.includes('fondo documental') &&
        norm.includes('colección')
      ) {
        return defaultClasses;
      }
      return existingClasses;
    })(),
    inventoryCollections:
      store.systemConfig?.inventoryCollections &&
      store.systemConfig.inventoryCollections.length > 0
        ? store.systemConfig.inventoryCollections
        : [
            ...(DEFAULT_SYSTEM_CONFIG.inventoryCollections ?? [
              'Archivo Histórico',
              'Biblioteca de Temas Zulianos',
              'Hemeroteca y Gacetas Oficiales',
              'Preservación y Digitalización',
            ]),
          ],
    inventoryConservationStates:
      store.systemConfig?.inventoryConservationStates &&
      store.systemConfig.inventoryConservationStates.length > 0
        ? store.systemConfig.inventoryConservationStates
        : [...DEFAULT_CONSERVATION_STATES],
    inventoryAccessibilityOptions:
      Array.isArray(store.systemConfig?.inventoryAccessibilityOptions) &&
      store.systemConfig.inventoryAccessibilityOptions.length > 0
        ? store.systemConfig.inventoryAccessibilityOptions
        : DEFAULT_ACCESSIBILITY_OPTIONS.map((item) => ({ ...item })),
    inventoryInstitutions:
      store.systemConfig?.inventoryInstitutions &&
      store.systemConfig.inventoryInstitutions.length > 0
        ? store.systemConfig.inventoryInstitutions
        : [...DEFAULT_INSTITUTION_OPTIONS],
    blogThematicLines:
      store.systemConfig?.blogThematicLines &&
      store.systemConfig.blogThematicLines.length > 0
        ? store.systemConfig.blogThematicLines
        : [...DEFAULT_BLOG_THEMATIC_LINES],
    blogAuthors:
      store.systemConfig?.blogAuthors &&
      store.systemConfig.blogAuthors.length > 0
        ? store.systemConfig.blogAuthors
        : [...DEFAULT_BLOG_AUTHORS],
    pressCategories:
      store.systemConfig?.pressCategories &&
      store.systemConfig.pressCategories.length > 0
        ? store.systemConfig.pressCategories
        : [...DEFAULT_PRESS_CATEGORIES],
    pressAuthors:
      store.systemConfig?.pressAuthors &&
      store.systemConfig.pressAuthors.length > 0
        ? store.systemConfig.pressAuthors
        : [...DEFAULT_PRESS_AUTHORS],
    archiveNetwork:
      Array.isArray(store.systemConfig?.archiveNetwork) &&
      store.systemConfig.archiveNetwork.length > 0
        ? store.systemConfig.archiveNetwork
        : DEFAULT_ARCHIVE_NETWORK.map((item) => ({ ...item })),
    externalGazetteSources:
      Array.isArray(store.systemConfig?.externalGazetteSources) &&
      store.systemConfig.externalGazetteSources.length > 0
        ? store.systemConfig.externalGazetteSources
        : DEFAULT_EXTERNAL_GAZETTE_SOURCES.map((item) => ({ ...item })),
  };

  const customSiglas = resolveInstitutionSiglasMap(
    store.systemConfig.inventoryInstitutions ?? [...DEFAULT_INSTITUTION_OPTIONS],
    {
      ...DEFAULT_INSTITUTION_SIGLAS,
      ...(store.systemConfig.institutionSiglas ?? {}),
    }
  );
  store.systemConfig.institutionSiglas = customSiglas;

  const configuredSubFondos = store.systemConfig.inventoryCollections ?? [];
  store.inventory = (store.inventory ?? []).map((item) => {
    const inst = item.institution || DEFAULT_INSTITUTION;
    const expectedSiglas = getInstitutionSiglas(inst, customSiglas);
    const migratedRegistroId = migrateLegacyCodeWithSiglas(
      item.registroId,
      'INV',
      inst,
      customSiglas
    );
    let resolvedSubFondo = item.subFondo;
    let resolvedCollection = item.collection ?? '';
    if (resolvedSubFondo === undefined) {
      const matchedSubFondo = configuredSubFondos.find(
        (sf) => sf.trim().toLowerCase() === resolvedCollection.trim().toLowerCase()
      );
      if (matchedSubFondo) {
        resolvedSubFondo = matchedSubFondo;
        resolvedCollection = '';
      } else {
        resolvedSubFondo = '';
      }
    }
    const defaultConservation =
      store.systemConfig.inventoryConservationStates?.[0] || DEFAULT_CONSERVATION_STATES[0];
    const defaultAccessibility =
      store.systemConfig.inventoryAccessibilityOptions?.[0]?.name ||
      DEFAULT_ACCESSIBILITY_OPTIONS[0].name;
    const normalizedItem: InventoryRecord = {
      ...item,
      registroId: migratedRegistroId,
      institution: inst,
      subFondo: resolvedSubFondo,
      collection: resolvedCollection,
      conservationState: (item.conservationState || '').trim() || defaultConservation,
      accessibility: (item.accessibility || '').trim() || defaultAccessibility,
    };

    let hasValidQr = false;
    if (normalizedItem.qrPayload) {
      try {
        const parsed = JSON.parse(normalizedItem.qrPayload) as Record<string, unknown>;
        hasValidQr =
          parsed?.t === 'AHEZ-INV' &&
          parsed?.id === normalizedItem.id &&
          parsed?.reg === normalizedItem.registroId &&
          parsed?.sig === normalizedItem.topographicSignature &&
          parsed?.ins === inst.slice(0, 80) &&
          parsed?.cod === expectedSiglas;
      } catch {
        hasValidQr = false;
      }
    }

    return {
      ...normalizedItem,
      qrPayload: hasValidQr
        ? normalizedItem.qrPayload
        : buildInventoryQrPayload(normalizedItem, customSiglas),
    };
  });

  const invByRef = new Map<string, InventoryRecord>();
  for (const inv of store.inventory) {
    if (inv.topographicSignature) {
      invByRef.set(inv.topographicSignature.toLowerCase(), inv);
    }
    if (inv.registroId) {
      invByRef.set(inv.registroId.toLowerCase(), inv);
    }
    if (inv.id) {
      invByRef.set(inv.id.toLowerCase(), inv);
    }
  }

  const migratedResCodeMap = new Map<string, string>();
  store.reservations = (store.reservations ?? []).map((res) => {
    const normalizedItems = (res.items ?? []).map((it) => ({
      ...it,
      institution:
        it.institution ||
        invByRef.get((it.referenceCode || '').toLowerCase())?.institution ||
        invByRef.get((it.id || '').toLowerCase())?.institution ||
        res.institution ||
        DEFAULT_INSTITUTION,
    }));
    const resolvedInst =
      res.institution ||
      normalizedItems[0]?.institution ||
      DEFAULT_INSTITUTION;
    const migratedResCode = migrateLegacyCodeWithSiglas(
      res.reservationCode,
      'RES',
      resolvedInst,
      customSiglas
    );
    if (migratedResCode !== res.reservationCode) {
      migratedResCodeMap.set(res.reservationCode.toLowerCase(), migratedResCode);
    }
    return {
      ...res,
      reservationCode: migratedResCode,
      institution: resolvedInst,
      items: normalizedItems,
    };
  });

  store.loans = (store.loans ?? []).map((loan) => {
    const normalizedItems = (loan.items ?? []).map((it) => ({
      ...it,
      institution:
        it.institution ||
        invByRef.get((it.referenceCode || '').toLowerCase())?.institution ||
        invByRef.get((it.id || '').toLowerCase())?.institution ||
        DEFAULT_INSTITUTION,
    }));
    const resolvedInst =
      loan.institution ||
      normalizedItems[0]?.institution ||
      DEFAULT_INSTITUTION;
    const migratedLoanCode = migrateLegacyCodeWithSiglas(
      loan.loanCode,
      'PRE',
      resolvedInst,
      customSiglas
    );
    const mappedResCode =
      (loan.reservationCode
        ? migratedResCodeMap.get(loan.reservationCode.toLowerCase())
        : undefined) ||
      (loan.reservationCode && /^RES-\d{4}-\d+$/i.test(loan.reservationCode)
        ? migrateLegacyCodeWithSiglas(loan.reservationCode, 'RES', resolvedInst, customSiglas)
        : loan.reservationCode);
    return {
      ...loan,
      loanCode: migratedLoanCode,
      reservationCode: mappedResCode,
      institution: resolvedInst,
      items: normalizedItems,
    };
  });

  const reservationInstByCedula = new Map<string, string>();
  for (const res of store.reservations) {
    const cedKey = normalizeCedula(res.visitorIdNumber || '');
    if (cedKey && res.institution && !reservationInstByCedula.has(cedKey)) {
      reservationInstByCedula.set(cedKey, res.institution);
    }
  }

  const migratedUsers: RegisteredUser[] = [];
  for (const user of store.registeredUsers ?? []) {
    const normCedula = user.normalizedCedula || normalizeCedula(user.cedula);
    const inst =
      user.institution ||
      reservationInstByCedula.get(normCedula) ||
      DEFAULT_INSTITUTION;
    const parsedYear = Number.parseInt((user.createdAt || '').slice(0, 4), 10);
    const year = Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear();
    const hasSiglasId = /^USR-[A-Z0-9]+-\d{4}-\d+$/i.test(user.id || '');
    const nextUser: RegisteredUser = {
      ...user,
      id: hasSiglasId
        ? user.id
        : generateRegisteredUserId(inst, migratedUsers, year, customSiglas),
      normalizedCedula: normCedula,
      institution: inst,
    };
    migratedUsers.push(nextUser);
  }
  store.registeredUsers = migratedUsers;

  store.roles = store.roles.map((r) => {
    const migratedId = r.id === 'role-editor-boletin' ? 'role-editor-blog' : r.id;
    const migratedName =
      r.name === 'Editor del Boletín' ? 'Editor del Blog' : r.name;
    const migratedDescription =
      r.description && r.description.includes('Boletín')
        ? r.description.replace(/Boletín/g, 'Blog')
        : r.description;
    return {
      ...r,
      id: migratedId,
      name: migratedName,
      description: migratedDescription,
      institutionScope:
        migratedId === 'role-superadmin'
          ? 'all'
          : r.institutionScope ?? (migratedId === 'role-admin-general' ? 'all' : 'assigned'),
      permissions: {
        ...r.permissions,
        inventory: r.permissions.inventory ?? {
          view: true,
          createEdit:
            migratedId === 'role-admin-general' ||
            migratedId === 'role-archivologo-jefe' ||
            migratedId === 'role-bibliotecologo',
          approveManage:
            migratedId === 'role-admin-general' || migratedId === 'role-archivologo-jefe',
          exportDelete: migratedId === 'role-admin-general' || migratedId === 'role-auditor',
        },
        press: r.permissions.press ?? {
          view:
            migratedId === 'role-superadmin' ||
            migratedId === 'role-admin-general' ||
            migratedId === 'role-periodistas' ||
            migratedId === 'role-archivologo-jefe' ||
            migratedId === 'role-bibliotecologo' ||
            migratedId === 'role-auditor',
          createEdit:
            migratedId === 'role-superadmin' ||
            migratedId === 'role-admin-general' ||
            migratedId === 'role-periodistas',
          approveManage:
            migratedId === 'role-superadmin' ||
            migratedId === 'role-admin-general' ||
            migratedId === 'role-periodistas',
          exportDelete:
            migratedId === 'role-superadmin' ||
            migratedId === 'role-admin-general' ||
            migratedId === 'role-periodistas',
        },
      },
    };
  });

  if (!store.roles.some((r) => r.id === 'role-periodistas')) {
    const journalistRole = createJournalistRole();
    const auditorIndex = store.roles.findIndex((r) => r.id === 'role-auditor');
    if (auditorIndex >= 0) {
      store.roles = [
        ...store.roles.slice(0, auditorIndex),
        journalistRole,
        ...store.roles.slice(auditorIndex),
      ];
    } else {
      store.roles = [...store.roles, journalistRole];
    }
  }

  if (!Array.isArray(store.pressPosts) || store.pressPosts.length === 0) {
    store.pressPosts = createSeedPressPosts();
  }
  if (!Array.isArray(store.pressCampaigns)) {
    store.pressCampaigns = [];
  }
  if (!Array.isArray(store.messageTemplates)) {
    store.messageTemplates = createSeedMessageTemplates();
  }
  if (!Array.isArray(store.guidedTours)) {
    store.guidedTours = [];
  }
  if (!Array.isArray(store.heritageReports)) {
    store.heritageReports = [];
  }

  const existingSuperRole = store.roles.find((r) => r.id === 'role-superadmin');
  if (!existingSuperRole) {
    store.roles = [createSuperAdminRole(), ...store.roles];
  } else {
    store.roles = store.roles.map((r) =>
      r.id === 'role-superadmin'
        ? {
            ...r,
            name: 'Superadministrador',
            isSystemDefault: true,
            isProtected: true,
            institutionScope: 'all',
            permissions: createFullAccessPermissions(),
          }
        : r
    );
  }

  const migratedStaff: StaffAccount[] = [];
  for (const s of store.staffAccounts ?? []) {
    const inst =
      s.isProtected || s.roleId === 'role-superadmin'
        ? ALL_INSTITUTIONS_VALUE
        : s.institution ||
          (s.roleId === 'role-admin-general' ? ALL_INSTITUTIONS_VALUE : DEFAULT_INSTITUTION);
    const hasSiglasCode =
      typeof s.staffCode === 'string' && /^STF-[A-Z0-9]+-\d{4}-\d+$/i.test(s.staffCode);
    const staffCode = hasSiglasCode
      ? s.staffCode
      : s.id === 'stf-superadmin-edgar' || s.email.toLowerCase() === 'edgar@morales.com'
        ? 'STF-AHEZ-2026-0000'
        : generateStaffCode(inst, migratedStaff, new Date().getFullYear(), customSiglas);
    migratedStaff.push({
      ...s,
      roleId: s.roleId === 'role-editor-boletin' ? 'role-editor-blog' : s.roleId,
      staffCode,
      institution: inst,
    });
  }
  store.staffAccounts = migratedStaff;

  store.newsletterSubscribers = (store.newsletterSubscribers ?? []).map((sub) => ({
    ...sub,
    interestArea:
      (sub.interestArea as string) === 'Boletín completo (artículos, noticias y eventos)'
        ? 'Blog completo (artículos, noticias y eventos)'
        : sub.interestArea,
    source:
      (sub.source as string) === 'Artículo Boletín' ? 'Artículo Blog' : sub.source,
  }));

  store.newsletterCampaigns = (store.newsletterCampaigns ?? []).map((cmp) => ({
    ...cmp,
    segment:
      (cmp.segment as string) === 'Boletín completo (artículos, noticias y eventos)'
        ? 'Blog completo (artículos, noticias y eventos)'
        : cmp.segment,
    targetInterests: cmp.targetInterests?.map((area) =>
      (area as string) === 'Boletín completo (artículos, noticias y eventos)'
        ? 'Blog completo (artículos, noticias y eventos)'
        : area
    ),
  }));

  const edgarIdx = store.staffAccounts.findIndex(
    (s) => s.id === 'stf-superadmin-edgar' || s.email.toLowerCase() === 'edgar@morales.com'
  );
  if (edgarIdx === -1) {
    store.staffAccounts = [createEdgarSuperAdminAccount(), ...store.staffAccounts];
  } else {
    const existingEdgar = store.staffAccounts[edgarIdx];
    const fallbackSeed =
      !existingEdgar.passwordHash || !existingEdgar.passwordSalt
        ? createEdgarSuperAdminAccount()
        : null;
    store.staffAccounts[edgarIdx] = {
      ...existingEdgar,
      id: existingEdgar.id || 'stf-superadmin-edgar',
      staffCode: existingEdgar.staffCode || 'STF-AHEZ-2026-0000',
      email: 'edgar@morales.com',
      institution: ALL_INSTITUTIONS_VALUE,
      roleId: 'role-superadmin',
      status: 'Activo',
      isProtected: true,
      passwordSalt: existingEdgar.passwordSalt || fallbackSeed?.passwordSalt,
      passwordHash: existingEdgar.passwordHash || fallbackSeed?.passwordHash,
    };
  }

  return store;
}

export function readStore(): ArchiveStoreState {
  if (memoryStore) {
    return memoryStore;
  }

  const filePath = resolveStoreFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ArchiveStoreState>;
      memoryStore = ensureProtectedSuperAdmin({
        reservations: Array.isArray(parsed.reservations)
          ? parsed.reservations
          : createSeedReservations(),
        loans: Array.isArray(parsed.loans)
          ? parsed.loans
          : createSeedLoans(),
        inventory:
          Array.isArray(parsed.inventory) && parsed.inventory.length > 0
            ? parsed.inventory
            : createSeedInventory(),
        registeredUsers: Array.isArray(parsed.registeredUsers)
          ? parsed.registeredUsers
          : createSeedRegisteredUsers(),
        availability: parsed.availability ?? DEFAULT_AVAILABILITY,
        systemConfig: parsed.systemConfig
          ? { ...DEFAULT_SYSTEM_CONFIG, ...parsed.systemConfig }
          : DEFAULT_SYSTEM_CONFIG,
        googleSheets: (() => {
          const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '';
          const checked = validateGoogleSheetsWebhookUrl(envUrl);
          const validEnvUrl = checked.valid && checked.normalizedUrl ? checked.normalizedUrl : '';
          if (parsed.googleSheets && parsed.googleSheets.webhookUrl) {
            return parsed.googleSheets;
          }
          if (validEnvUrl) {
            return {
              webhookUrl: validEnvUrl,
              autoSync: parsed.googleSheets ? Boolean(parsed.googleSheets.autoSync || validEnvUrl) : true,
              lastSyncAt: parsed.googleSheets?.lastSyncAt,
              lastSyncStatus: parsed.googleSheets?.lastSyncStatus,
            };
          }
          return parsed.googleSheets ?? { webhookUrl: '', autoSync: false };
        })(),
        blogPosts:
          Array.isArray(parsed.blogPosts) && parsed.blogPosts.length > 0
            ? parsed.blogPosts
            : createSeedBlogPosts(),
        pressPosts:
          Array.isArray(parsed.pressPosts) && parsed.pressPosts.length > 0
            ? parsed.pressPosts
            : createSeedPressPosts(),
        newsletterSubscribers: Array.isArray(parsed.newsletterSubscribers)
          ? parsed.newsletterSubscribers
          : [],
        newsletterCampaigns: Array.isArray(parsed.newsletterCampaigns)
          ? parsed.newsletterCampaigns
          : [],
        pressCampaigns: Array.isArray(parsed.pressCampaigns)
          ? parsed.pressCampaigns
          : [],
        messageTemplates: Array.isArray(parsed.messageTemplates)
          ? parsed.messageTemplates
          : createSeedMessageTemplates(),
        guidedTours: Array.isArray(parsed.guidedTours) ? parsed.guidedTours : [],
        heritageReports: Array.isArray(parsed.heritageReports)
          ? parsed.heritageReports
          : [],
        roles:
          Array.isArray(parsed.roles) && parsed.roles.length > 0
            ? parsed.roles
            : createSeedRoles(),
        staffAccounts:
          Array.isArray(parsed.staffAccounts) && parsed.staffAccounts.length > 0
            ? parsed.staffAccounts
            : createSeedStaffAccounts(),
        adminCredential: parsed.adminCredential ?? null,
      });
      return memoryStore;
    }
  } catch {
    // Fall back to fresh seeded store if file read fails
  }

  memoryStore = ensureProtectedSuperAdmin(createInitialStore());
  writeStore(memoryStore);
  return memoryStore;
}

export function writeStore(nextState: ArchiveStoreState): void {
  memoryStore = nextState;
  const filePath = resolveStoreFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(nextState, null, 2), 'utf-8');
  } catch {
    // Graceful fallback to in-memory state on read-only environments
  }
}

let lastSheetsHydrationAt = 0;
let lastConfigHydrationAt = 0;
let hydrationInFlight: Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> | null = null;
let availabilityHydrationInFlight: Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> | null = null;

const HYDRATION_TTL_MS = 2_500;
const NON_VERCEL_HYDRATION_TTL_MS = 10_000;

export function markStoreHydratedNow(): void {
  const now = Date.now();
  lastSheetsHydrationAt = now;
  lastConfigHydrationAt = now;
}

function resolveEffectiveWebhookUrl(store: ArchiveStoreState): string {
  const storeUrl = store.googleSheets.webhookUrl?.trim() || '';
  if (storeUrl) return storeUrl;
  const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '';
  if (!envUrl) return '';
  const checked = validateGoogleSheetsWebhookUrl(envUrl);
  if (checked.valid && checked.normalizedUrl) {
    store.googleSheets = {
      ...store.googleSheets,
      webhookUrl: checked.normalizedUrl,
      autoSync: store.googleSheets.autoSync !== false,
    };
    return checked.normalizedUrl;
  }
  return '';
}

export async function ensureConfigOnlyHydratedFromSheets(): Promise<ArchiveStoreState> {
  const store = readStore();
  const webhookUrl = resolveEffectiveWebhookUrl(store);
  if (!webhookUrl) return store;

  const isVercel = process.env.VERCEL === '1';
  const configTtl = isVercel ? 1_500 : NON_VERCEL_HYDRATION_TTL_MS;
  if (lastConfigHydrationAt > 0 && Date.now() - lastConfigHydrationAt <= configTtl) {
    return store;
  }

  const singleRes = await readSingleSheetFromGoogleSheets(webhookUrl, 'Configuracion');
  if (singleRes.ok && singleRes.readSupported && Array.isArray(singleRes.rows)) {
    if (singleRes.rows.length > 0) {
      store.availability = parseAvailabilityFromConfigRows(
        singleRes.rows,
        store.availability
      );
      store.systemConfig = parseSystemConfigFromConfigRows(
        singleRes.rows,
        store.systemConfig
      );
      writeStore(store);
    }
    lastConfigHydrationAt = Date.now();
    return store;
  }

  if (lastSheetsHydrationAt === 0) {
    await ensureStoreHydratedFromSheets(true);
  }
  return readStore();
}

export async function ensureAvailabilityHydratedFromSheets(
  force = false
): Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> {
  const store = readStore();
  const webhookUrl = resolveEffectiveWebhookUrl(store);
  if (!webhookUrl) {
    return {
      store,
      syncedFromSheets: false,
      readSupported: false,
      message: 'Google Sheets no configurado.',
    };
  }

  const isVercel = process.env.VERCEL === '1';
  const ttl = isVercel ? HYDRATION_TTL_MS : NON_VERCEL_HYDRATION_TTL_MS;
  const shouldRefresh =
    isVercel ||
    (force && store.googleSheets.autoSync !== false) ||
    lastConfigHydrationAt === 0 ||
    Date.now() - lastConfigHydrationAt > ttl;

  if (!shouldRefresh) {
    return {
      store,
      syncedFromSheets: false,
      readSupported: true,
      message: 'Disponibilidad local activa.',
    };
  }

  if (availabilityHydrationInFlight) {
    return availabilityHydrationInFlight;
  }

  availabilityHydrationInFlight = (async () => {
    try {
      const needReservationsRefresh =
        lastSheetsHydrationAt === 0 ||
        Date.now() - lastSheetsHydrationAt > ttl;

      const [configRes, reservationsRes] = await Promise.all([
        readSingleSheetFromGoogleSheets(webhookUrl, 'Configuracion'),
        needReservationsRefresh
          ? readSingleSheetFromGoogleSheets(webhookUrl, 'Reservaciones')
          : Promise.resolve(null),
      ]);

      if (!configRes.ok || !configRes.readSupported || !Array.isArray(configRes.rows)) {
        return ensureStoreHydratedFromSheets(force || isVercel);
      }

      let changed = false;
      if (configRes.rows.length > 0) {
        store.availability = parseAvailabilityFromConfigRows(
          configRes.rows,
          store.availability
        );
        store.systemConfig = parseSystemConfigFromConfigRows(
          configRes.rows,
          store.systemConfig
        );
        changed = true;
      }

      if (
        reservationsRes &&
        reservationsRes.ok &&
        reservationsRes.readSupported &&
        Array.isArray(reservationsRes.rows) &&
        reservationsRes.rows.length > 0
      ) {
        const existingIdByCode = new Map(
          store.reservations.map((r) => [r.reservationCode, r.id])
        );
        const parsedReservations = parseReservationsSheetRows(
          reservationsRes.rows,
          store.inventory
        ).map((sr) => ({
          ...sr,
          id: existingIdByCode.get(sr.reservationCode) || sr.id,
        }));
        if (parsedReservations.length > 0) {
          store.reservations = parsedReservations;
          changed = true;
        }
        lastSheetsHydrationAt = Date.now();
      }

      lastConfigHydrationAt = Date.now();
      if (changed) {
        writeStore(store);
      }

      return {
        store,
        syncedFromSheets: changed,
        readSupported: true,
        message: changed
          ? 'Disponibilidad sincronizada desde Google Sheets.'
          : 'Google Sheets consultado sin cambios.',
      };
    } finally {
      availabilityHydrationInFlight = null;
    }
  })();

  return availabilityHydrationInFlight;
}

const AUTO_CREATE_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
let lastAutoCreateAttemptAt = 0;
let autoCreatedForWebhookUrl = '';

export async function ensureStoreHydratedFromSheets(
  force = false
): Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> {
  const store = readStore();
  const webhookUrl = resolveEffectiveWebhookUrl(store);

  if (!webhookUrl) {
    return {
      store,
      syncedFromSheets: false,
      readSupported: false,
      message: 'Google Sheets no configurado.',
    };
  }

  const now = Date.now();
  const isVercel = process.env.VERCEL === '1';
  const ttl = isVercel ? HYDRATION_TTL_MS : NON_VERCEL_HYDRATION_TTL_MS;
  const shouldRefresh =
    force ||
    lastSheetsHydrationAt === 0 ||
    now - lastSheetsHydrationAt > ttl;

  if (!shouldRefresh) {
    return {
      store,
      syncedFromSheets: false,
      readSupported: true,
      message: 'Caché reciente activa.',
    };
  }

  if (hydrationInFlight) {
    return hydrationInFlight;
  }

  hydrationInFlight = (async () => {
    try {
      const readRes = await readAllSheetsFromGoogleSheets(webhookUrl);
      if (!readRes.ok || !readRes.readSupported || !readRes.sheets) {
        if (readRes.ok && !readRes.readSupported) {
          lastSheetsHydrationAt = Date.now();
        }
        return {
          store,
          syncedFromSheets: false,
          readSupported: readRes.readSupported,
          message: readRes.message,
        };
      }

      const sheets = readRes.sheets;
      let changed = false;

      if (Array.isArray(sheets.Configuracion) && sheets.Configuracion.length > 0) {
        const previousExternalById = new Map(
          (store.systemConfig.externalGazetteSources ?? []).map((src) => [src.id, src])
        );
        store.availability = parseAvailabilityFromConfigRows(
          sheets.Configuracion,
          store.availability
        );
        const parsedSystemConfig = parseSystemConfigFromConfigRows(
          sheets.Configuracion,
          store.systemConfig
        );
        if (Array.isArray(parsedSystemConfig.externalGazetteSources)) {
          parsedSystemConfig.externalGazetteSources =
            parsedSystemConfig.externalGazetteSources.map((src) => {
              const prev = previousExternalById.get(src.id);
              if (
                prev &&
                prev.sourceUrl.trim() === src.sourceUrl.trim() &&
                prev.sheetName.trim() === src.sheetName.trim() &&
                prev.lastTestedAt &&
                (!src.lastTestedAt || prev.lastTestedAt > src.lastTestedAt)
              ) {
                return {
                  ...src,
                  lastTestedAt: prev.lastTestedAt,
                  ...(prev.lastRowCount !== undefined
                    ? { lastRowCount: prev.lastRowCount }
                    : {}),
                  ...(prev.lastStatus ? { lastStatus: prev.lastStatus } : {}),
                };
              }
              return src;
            });
        }
        store.systemConfig = parsedSystemConfig;
        changed = true;
      }

      if (Array.isArray(sheets.Inventario) && sheets.Inventario.length > 0) {
        const activeSiglas = store.systemConfig.institutionSiglas;
        const parsedInventory = parseInventorySheetRows(
          sheets.Inventario,
          (rec) => buildInventoryQrPayload(rec, activeSiglas),
          activeSiglas
        );
        if (parsedInventory.length > 0) {
          store.inventory = parsedInventory;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Usuarios) && sheets.Usuarios.length > 0) {
        const parsedUsers = parseUsersSheetRows(
          sheets.Usuarios,
          normalizeCedula,
          store.registeredUsers
        );
        if (parsedUsers.length > 0) {
          store.registeredUsers = parsedUsers;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Reservaciones) && sheets.Reservaciones.length > 0) {
        const existingIdByCode = new Map(
          store.reservations.map((r) => [r.reservationCode, r.id])
        );
        const parsedReservations = parseReservationsSheetRows(
          sheets.Reservaciones,
          store.inventory
        ).map((sr) => ({
          ...sr,
          id: existingIdByCode.get(sr.reservationCode) || sr.id,
        }));
        if (parsedReservations.length > 0) {
          store.reservations = parsedReservations;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Prestamos) && sheets.Prestamos.length > 0) {
        const parsedLoans = parseLoansSheetRows(
          sheets.Prestamos,
          store.reservations,
          store.inventory
        );
        if (parsedLoans.length > 0) {
          store.loans = parsedLoans;
          changed = true;
        }
      }

      const legacySheets = sheets as Record<string, Record<string, string>[] | undefined>;
      const sheetBlogRows =
        Array.isArray(sheets.Blog) && sheets.Blog.length > 0
          ? sheets.Blog
          : Array.isArray(legacySheets.Boletin)
            ? legacySheets.Boletin
            : [];
      if (sheetBlogRows.length > 0) {
        const parsedPosts = parseBlogSheetRows(sheetBlogRows, store.blogPosts);
        if (parsedPosts.length > 0) {
          store.blogPosts = parsedPosts;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Prensa) && sheets.Prensa.length > 0) {
        const parsedPress = parsePressSheetRows(sheets.Prensa, store.pressPosts);
        if (parsedPress.length > 0) {
          store.pressPosts = parsedPress;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Suscriptores) && sheets.Suscriptores.length > 0) {
        const parsedSubs = parseSubscribersSheetRows(sheets.Suscriptores);
        if (parsedSubs.length > 0) {
          store.newsletterSubscribers = parsedSubs;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Campanas) && sheets.Campanas.length > 0) {
        const parsedCampaigns = parseCampaignsSheetRows(sheets.Campanas);
        if (parsedCampaigns.length > 0) {
          store.newsletterCampaigns = parsedCampaigns;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Campanas_Prensa) && sheets.Campanas_Prensa.length > 0) {
        const parsedPressCampaigns = parsePressCampaignsSheetRows(sheets.Campanas_Prensa);
        if (parsedPressCampaigns.length > 0) {
          store.pressCampaigns = parsedPressCampaigns;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Plantillas) && sheets.Plantillas.length > 0) {
        const parsedTemplates = parseTemplatesSheetRows(sheets.Plantillas);
        if (parsedTemplates.length > 0) {
          store.messageTemplates = parsedTemplates;
          changed = true;
        }
      }

      if (
        Array.isArray(sheets.Informes_Patrimonio) &&
        sheets.Informes_Patrimonio.length > 0
      ) {
        const parsedReports = parseHeritageReportsSheetRows(
          sheets.Informes_Patrimonio
        );
        if (parsedReports.length > 0) {
          store.heritageReports = parsedReports;
          changed = true;
        }
      }

      if (
        Array.isArray(sheets.Visitas_Guiadas) &&
        sheets.Visitas_Guiadas.length > 0
      ) {
        const parsedTours = parseGuidedToursSheetRows(sheets.Visitas_Guiadas);
        if (parsedTours.length > 0) {
          store.guidedTours = parsedTours;
          changed = true;
        }
      }

      if (Array.isArray(sheets.Roles) && sheets.Roles.length > 0) {
        store.roles = parseRolesSheetRows(sheets.Roles, store.roles);
        changed = true;
      }

      if (Array.isArray(sheets.Personal) && sheets.Personal.length > 0) {
        store.staffAccounts = parseStaffSheetRows(
          sheets.Personal,
          store.staffAccounts,
          store.roles
        );
        changed = true;
      }

      ensureProtectedSuperAdmin(store);

      // Non-destructively ensure newer tabs (Plantillas, Informes_Patrimonio) exist in Google Sheets
      const existingSheetNames = readRes.existingSheets
        ? new Set(readRes.existingSheets.map((n) => n.trim()))
        : null;
      const isPlantillasMissing = existingSheetNames
        ? !existingSheetNames.has('Plantillas')
        : !Object.prototype.hasOwnProperty.call(sheets, 'Plantillas');
      const isHeritageReportsMissing = existingSheetNames
        ? !existingSheetNames.has('Informes_Patrimonio')
        : !Object.prototype.hasOwnProperty.call(sheets, 'Informes_Patrimonio');
      const isGuidedToursMissing = existingSheetNames
        ? !existingSheetNames.has('Visitas_Guiadas')
        : !Object.prototype.hasOwnProperty.call(sheets, 'Visitas_Guiadas');

      const missingPayloads = [];
      if (isPlantillasMissing) {
        missingPayloads.push(buildTemplatesSheet(store.messageTemplates ?? [], false));
      }
      if (isHeritageReportsMissing) {
        missingPayloads.push(
          buildHeritageReportsSheet(store.heritageReports ?? [], false)
        );
      }
      if (isGuidedToursMissing) {
        missingPayloads.push(buildGuidedToursSheet(store.guidedTours ?? [], false));
      }

      const nowAfterRead = Date.now();
      const alreadyVerifiedThisUrl = autoCreatedForWebhookUrl === webhookUrl;
      const canAttemptAutoCreate =
        missingPayloads.length > 0 &&
        (!alreadyVerifiedThisUrl || (Boolean(existingSheetNames) && force)) &&
        (lastAutoCreateAttemptAt === 0 ||
          alreadyVerifiedThisUrl ||
          nowAfterRead - lastAutoCreateAttemptAt > AUTO_CREATE_RETRY_COOLDOWN_MS);

      let autoCreatedMessage = '';
      if (canAttemptAutoCreate) {
        lastAutoCreateAttemptAt = nowAfterRead;
        try {
          const syncRes = await syncSheetsBatch(webhookUrl, missingPayloads);
          if (syncRes.ok) {
            autoCreatedForWebhookUrl = webhookUrl;
            const createdNames = missingPayloads.map((p) => p.sheetName).join(', ');
            autoCreatedMessage = ` Hojas verificadas/creadas automáticamente: ${createdNames}.`;
            console.log(`[sheets-schema]${autoCreatedMessage}`);
          } else {
            console.warn(
              '[sheets-schema] No se pudieron crear hojas faltantes automáticamente:',
              syncRes.message
            );
          }
        } catch (err) {
          console.warn(
            '[sheets-schema] Error al crear hojas faltantes automáticamente:',
            err instanceof Error ? err.message : String(err)
          );
        }
      }

      const completedAt = Date.now();
      lastSheetsHydrationAt = completedAt;
      lastConfigHydrationAt = completedAt;
      if (changed) {
        writeStore(store);
      }

      return {
        store,
        syncedFromSheets: changed,
        readSupported: true,
        message:
          (changed
            ? `Datos sincronizados desde Google Sheets (${store.inventory.length} registros en inventario, ${store.reservations.length} reservaciones, ${store.loans.length} préstamos).`
            : 'Google Sheets consultado sin diferencias pendientes.') + autoCreatedMessage,
      };
    } finally {
      hydrationInFlight = null;
    }
  })();

  return hydrationInFlight;
}

export function parseIsoDateWeekday(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return utcDate.getUTCDay();
}

export function computeDayAvailability(
  store: ArchiveStoreState,
  dateStr: string
): DayAvailability {
  const { availability, reservations } = store;
  const blocked = availability.blockedDates.find((b) => b.date === dateStr);
  const weekday = parseIsoDateWeekday(dateStr);
  const isWeekdayOpen = availability.enabledWeekdays.includes(weekday);

  if (blocked) {
    return {
      date: dateStr,
      isOpen: false,
      reason: blocked.reason || 'Fecha cerrada por agenda institucional',
      totalRemaining: 0,
      slots: [],
    };
  }

  if (!isWeekdayOpen) {
    return {
      date: dateStr,
      isOpen: false,
      reason: 'Día no laborable en Sala de Lectura',
      totalRemaining: 0,
      slots: [],
    };
  }

  const activeStatuses = new Set(['Pendiente', 'Confirmada', 'En sala', 'Completada']);
  const slots: SlotAvailability[] = availability.timeSlots
    .filter((slot) => slot.enabled)
    .map((slot) => {
      const booked = reservations.filter(
        (res) =>
          res.date === dateStr &&
          res.timeSlot === slot.time &&
          activeStatuses.has(res.status)
      ).length;
      const remaining = Math.max(0, slot.capacity - booked);
      return {
        time: slot.time,
        endTime: slot.endTime,
        label: slot.label,
        capacity: slot.capacity,
        booked,
        remaining,
        available: remaining > 0,
      };
    });

  const totalRemaining = slots.reduce((sum, s) => sum + s.remaining, 0);

  return {
    date: dateStr,
    isOpen: totalRemaining > 0,
    reason: totalRemaining === 0 ? 'Sin cupos disponibles en esta fecha' : undefined,
    totalRemaining,
    slots,
  };
}
