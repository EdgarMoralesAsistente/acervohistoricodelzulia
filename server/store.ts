import fs from 'node:fs';
import path from 'node:path';
import {
  parseAvailabilityFromConfigRows,
  parseBlogSheetRows,
  parseCampaignsSheetRows,
  parseInventorySheetRows,
  parseLoansSheetRows,
  parseReservationsSheetRows,
  parseRolesSheetRows,
  parseStaffSheetRows,
  parseSubscribersSheetRows,
  parseSystemConfigFromConfigRows,
  parseUsersSheetRows,
  readAllSheetsFromGoogleSheets,
  validateGoogleSheetsWebhookUrl,
} from './googleSheets.ts';
import {
  createEdgarSuperAdminAccount,
  createFullAccessPermissions,
  createSeedBlogPosts,
  createSeedInventory,
  createSeedLoans,
  createSeedRoles,
  createSeedStaffAccounts,
  createSuperAdminRole,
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
  >
): string {
  return JSON.stringify({
    t: 'AHEZ-INV',
    id: item.id,
    reg: item.registroId,
    sig: item.topographicSignature,
    tit: item.title.slice(0, 120),
    aut: item.authors.slice(0, 80),
    cls: item.recordClass,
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
      id: 'res-seed-1',
      reservationCode: 'RES-2026-4108',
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
        },
        {
          id: 'doc-cartografia-1922',
          title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
          referenceCode: 'AHEZ-PD-CAR-1922-007',
          category: 'Libros Zulianos',
          fundName: 'Preservación y Digitalización',
        },
        {
          id: 'doc-posta-1856',
          title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
          referenceCode: 'AHEZ-HEM-POS-1856-0047',
          category: 'Prensa Histórica',
          fundName: 'Hemeroteca y Gacetas Oficiales',
        },
      ],
      createdAt: '2026-11-28T14:20:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-seed-2',
      reservationCode: 'RES-2026-4114',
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
        },
        {
          id: 'doc-goz-1912',
          title: 'Gaceta Oficial del Estado Zulia — Decreto de Fomento de la Escuela de Artes y Oficios',
          referenceCode: 'AHEZ-GOZ-1912-1190',
          category: 'Gacetas Oficiales',
          fundName: 'Hemeroteca y Gacetas Oficiales',
        },
      ],
      createdAt: '2026-11-29T10:05:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-seed-3',
      reservationCode: 'RES-2026-4119',
      date: '2026-12-04',
      timeSlot: '08:30',
      status: 'Confirmada',
      visitorName: 'Prof. Néstor Luis Atencio',
      visitorIdNumber: 'V-9.742.105',
      visitorEmail: 'atencio.archivo@gmail.com',
      visitorPhone: '+58 424-608-3312',
      affiliation: 'Academia de Historia del Estado Zulia',
      researchTopic: 'Actas provinciales y beneficencia sanitaria en Maracaibo del siglo XIX',
      items: [
        {
          id: 'doc-diputacion-1835',
          title: 'Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845)',
          referenceCode: 'AHEZ-AH-DPM-1835-003',
          category: 'Manuscritos',
          fundName: 'Archivo Histórico',
        },
        {
          id: 'doc-hospital-1884',
          title: 'Expediente sobre el Hospital de Chiquinquirá y Juntas de Beneficencia',
          referenceCode: 'AHEZ-AH-BEN-1884-042',
          category: 'Manuscritos',
          fundName: 'Archivo Histórico',
        },
        {
          id: 'doc-correspondencia-1869',
          title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
          referenceCode: 'AHEZ-AH-SEC-1869-019',
          category: 'Manuscritos',
          fundName: 'Archivo Histórico',
        },
        {
          id: 'doc-besson-1943',
          title: 'Historia del Estado Zulia — Tomos I al IV',
          referenceCode: 'AHEZ-BTZ-0108-BES',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
        },
      ],
      createdAt: '2026-11-30T09:15:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-seed-4',
      reservationCode: 'RES-2026-4092',
      date: '2026-11-27',
      timeSlot: '13:30',
      status: 'Completada',
      visitorName: 'Mariana Fuenmayor',
      visitorIdNumber: 'V-24.112.670',
      visitorEmail: 'mfuenmayor.arq@gmail.com',
      visitorPhone: '+58 414-690-2211',
      affiliation: 'Centro de Estudios Urbanos',
      researchTopic: 'Prensa marabina y vida cívica de fin de siglo XIX',
      items: [
        {
          id: 'doc-fonografo-1898',
          title: 'Diario El Fonógrafo — Edición Matutina de Maracaibo',
          referenceCode: 'AHEZ-HEM-FON-1898-1024',
          category: 'Prensa Histórica',
          fundName: 'Hemeroteca y Gacetas Oficiales',
        },
        {
          id: 'doc-baralt-1887',
          title: 'Resumen de la Historia de Venezuela (Edición de referencia zuliana)',
          referenceCode: 'AHEZ-BTZ-0014-BAR',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
        },
      ],
      createdAt: '2026-11-25T16:40:00.000Z',
      sheetsSyncStatus: 'No configurado',
    },
    {
      id: 'res-seed-5',
      reservationCode: 'RES-2026-4121',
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
      id: 'usr-seed-1',
      cedula: 'V-12.480.912',
      firstName: 'Beatriz',
      lastName: 'Villalobos',
      phone: '+58 414-612-8840',
      email: 'b.villalobos@luz.edu.ve',
      municipality: 'Maracaibo',
      parish: 'Olegario Villalobos',
      profile: 'Historiador',
      createdAt: '2026-10-15T10:00:00.000Z',
    },
    {
      id: 'usr-seed-2',
      cedula: 'V-19.334.210',
      firstName: 'Carlos Eduardo',
      lastName: 'Rincón',
      phone: '+58 412-655-1904',
      email: 'cerincon@investigacion.org',
      municipality: 'Maracaibo',
      parish: 'Chiquinquirá',
      profile: 'Estudiante universitario',
      createdAt: '2026-10-22T14:30:00.000Z',
    },
    {
      id: 'usr-seed-3',
      cedula: 'V-9.742.105',
      firstName: 'Néstor Luis',
      lastName: 'Atencio',
      phone: '+58 424-608-3312',
      email: 'atencio.archivo@gmail.com',
      municipality: 'San Francisco',
      parish: 'San Francisco',
      profile: 'Historiador',
      createdAt: '2026-11-04T09:10:00.000Z',
    },
    {
      id: 'usr-seed-4',
      cedula: 'V-24.112.670',
      firstName: 'Mariana',
      lastName: 'Fuenmayor',
      phone: '+58 414-690-2211',
      email: 'mfuenmayor.arq@gmail.com',
      municipality: 'Maracaibo',
      parish: 'Santa Lucía',
      profile: 'Investigador',
      createdAt: '2026-11-18T11:20:00.000Z',
    },
    {
      id: 'usr-seed-5',
      cedula: 'V-16.885.301',
      firstName: 'José Gregorio',
      lastName: 'Chourio',
      phone: '+58 416-760-4409',
      email: 'jgchourio@prensazuliana.org',
      municipality: 'Cabimas',
      parish: 'Carmen Herrera',
      profile: 'Investigador',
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
    newsletterSubscribers: [],
    newsletterCampaigns: [],
    roles: createSeedRoles(),
    staffAccounts: createSeedStaffAccounts(),
    adminCredential: null,
  };
}

let memoryStore: ArchiveStoreState | null = null;

function ensureProtectedSuperAdmin(store: ArchiveStoreState): ArchiveStoreState {
  store.inventory = (store.inventory ?? []).map((item) => ({
    ...item,
    qrPayload: item.qrPayload || buildInventoryQrPayload(item),
  }));

  store.roles = store.roles.map((r) => ({
    ...r,
    permissions: {
      ...r.permissions,
      inventory: r.permissions.inventory ?? {
        view: true,
        createEdit: r.id === 'role-admin-general' || r.id === 'role-archivologo-jefe' || r.id === 'role-bibliotecologo',
        approveManage: r.id === 'role-admin-general' || r.id === 'role-archivologo-jefe',
        exportDelete: r.id === 'role-admin-general' || r.id === 'role-auditor',
      },
    },
  }));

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
            permissions: createFullAccessPermissions(),
          }
        : r
    );
  }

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
      email: 'edgar@morales.com',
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
        newsletterSubscribers: Array.isArray(parsed.newsletterSubscribers)
          ? parsed.newsletterSubscribers
          : [],
        newsletterCampaigns: Array.isArray(parsed.newsletterCampaigns)
          ? parsed.newsletterCampaigns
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
let hydrationInFlight: Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> | null = null;

const HYDRATION_TTL_MS = 2_500;

export function markStoreHydratedNow(): void {
  lastSheetsHydrationAt = Date.now();
}

export async function ensureStoreHydratedFromSheets(
  force = false
): Promise<{
  store: ArchiveStoreState;
  syncedFromSheets: boolean;
  readSupported: boolean;
  message: string;
}> {
  const store = readStore();
  const webhookUrl =
    store.googleSheets.webhookUrl?.trim() ||
    process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() ||
    '';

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
  const shouldRefresh =
    force ||
    lastSheetsHydrationAt === 0 ||
    (isVercel && now - lastSheetsHydrationAt > HYDRATION_TTL_MS);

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

      if (Array.isArray(sheets.Inventario) && sheets.Inventario.length > 0) {
        const parsedInventory = parseInventorySheetRows(
          sheets.Inventario,
          buildInventoryQrPayload
        );
        if (parsedInventory.length > 0) {
          if (force || isVercel) {
            store.inventory = parsedInventory;
          } else {
            const byReg = new Map<string, InventoryRecord>();
            for (const item of store.inventory) {
              byReg.set(item.registroId.toLowerCase(), item);
            }
            for (const sheetItem of parsedInventory) {
              const key = sheetItem.registroId.toLowerCase();
              const existing = byReg.get(key);
              if (!existing || (sheetItem.updatedAt || '') >= (existing.updatedAt || '')) {
                byReg.set(key, sheetItem);
              }
            }
            store.inventory = Array.from(byReg.values()).sort((a, b) =>
              (b.updatedAt || '').localeCompare(a.updatedAt || '')
            );
          }
          changed = true;
        }
      }

      if (Array.isArray(sheets.Usuarios) && sheets.Usuarios.length > 0) {
        const parsedUsers = parseUsersSheetRows(sheets.Usuarios, normalizeCedula);
        if (parsedUsers.length > 0) {
          if (force || isVercel) {
            store.registeredUsers = parsedUsers;
          } else {
            const byCed = new Map<string, RegisteredUser>();
            for (const u of store.registeredUsers) byCed.set(u.normalizedCedula, u);
            for (const su of parsedUsers) {
              if (!byCed.has(su.normalizedCedula)) {
                byCed.set(su.normalizedCedula, su);
              }
            }
            store.registeredUsers = Array.from(byCed.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
          }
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
          if (force || isVercel) {
            store.reservations = parsedReservations;
          } else {
            const byCode = new Map<string, ReadingRoomReservation>();
            for (const r of store.reservations) byCode.set(r.reservationCode, r);
            for (const sr of parsedReservations) {
              if (!byCode.has(sr.reservationCode)) {
                byCode.set(sr.reservationCode, sr);
              }
            }
            store.reservations = Array.from(byCode.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
          }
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
          if (force || isVercel) {
            store.loans = parsedLoans;
          } else {
            const byLoanCode = new Map<string, ReadingRoomLoan>();
            for (const l of store.loans) byLoanCode.set(l.loanCode, l);
            for (const sl of parsedLoans) {
              if (!byLoanCode.has(sl.loanCode)) {
                byLoanCode.set(sl.loanCode, sl);
              }
            }
            store.loans = Array.from(byLoanCode.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
          }
          changed = true;
        }
      }

      if (Array.isArray(sheets.Boletin) && sheets.Boletin.length > 0) {
        const parsedPosts = parseBlogSheetRows(sheets.Boletin, store.blogPosts);
        if (parsedPosts.length > 0) {
          if (force || isVercel) {
            store.blogPosts = parsedPosts;
          } else {
            const byId = new Map<string, BlogArticleRecord>();
            for (const p of store.blogPosts) byId.set(p.id, p);
            for (const sp of parsedPosts) {
              const existing = byId.get(sp.id);
              if (!existing || (sp.updatedAt || '') >= (existing.updatedAt || '')) {
                byId.set(sp.id, sp);
              }
            }
            store.blogPosts = Array.from(byId.values()).sort((a, b) =>
              (b.updatedAt || '').localeCompare(a.updatedAt || '')
            );
          }
          changed = true;
        }
      }

      if (Array.isArray(sheets.Suscriptores) && sheets.Suscriptores.length > 0) {
        const parsedSubs = parseSubscribersSheetRows(sheets.Suscriptores);
        if (parsedSubs.length > 0) {
          if (force || isVercel) {
            store.newsletterSubscribers = parsedSubs;
          } else {
            const byEmail = new Map(
              store.newsletterSubscribers.map((s) => [s.email.toLowerCase(), s])
            );
            for (const ss of parsedSubs) {
              if (!byEmail.has(ss.email.toLowerCase())) {
                byEmail.set(ss.email.toLowerCase(), ss);
              }
            }
            store.newsletterSubscribers = Array.from(byEmail.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
          }
          changed = true;
        }
      }

      if (Array.isArray(sheets.Campanas) && sheets.Campanas.length > 0) {
        const parsedCampaigns = parseCampaignsSheetRows(sheets.Campanas);
        if (parsedCampaigns.length > 0) {
          if (force || isVercel) {
            store.newsletterCampaigns = parsedCampaigns;
          } else {
            const byId = new Map(store.newsletterCampaigns.map((c) => [c.id, c]));
            for (const sc of parsedCampaigns) {
              if (!byId.has(sc.id)) {
                byId.set(sc.id, sc);
              }
            }
            store.newsletterCampaigns = Array.from(byId.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
          }
          changed = true;
        }
      }

      if (Array.isArray(sheets.Roles) && sheets.Roles.length > 0) {
        if (force || isVercel) {
          store.roles = parseRolesSheetRows(sheets.Roles, store.roles);
          changed = true;
        }
      }

      if (Array.isArray(sheets.Personal) && sheets.Personal.length > 0) {
        if (force || isVercel) {
          store.staffAccounts = parseStaffSheetRows(
            sheets.Personal,
            store.staffAccounts,
            store.roles
          );
          changed = true;
        }
      }

      if (Array.isArray(sheets.Configuracion) && sheets.Configuracion.length > 0) {
        if (force || isVercel) {
          store.availability = parseAvailabilityFromConfigRows(
            sheets.Configuracion,
            store.availability
          );
          store.systemConfig = parseSystemConfigFromConfigRows(
            sheets.Configuracion,
            store.systemConfig
          );
          changed = true;
        }
      }

      ensureProtectedSuperAdmin(store);
      lastSheetsHydrationAt = Date.now();
      if (changed) {
        writeStore(store);
      }

      return {
        store,
        syncedFromSheets: changed,
        readSupported: true,
        message: changed
          ? `Datos sincronizados desde Google Sheets (${store.inventory.length} registros en inventario, ${store.reservations.length} reservaciones, ${store.loans.length} préstamos).`
          : 'Google Sheets consultado sin diferencias pendientes.',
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
