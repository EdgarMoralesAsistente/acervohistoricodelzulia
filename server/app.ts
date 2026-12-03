import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  buildBlogSheet,
  buildConfigSheet,
  buildInventorySheet,
  buildLoansSheet,
  buildReservationsSheet,
  buildRolesSheet,
  buildStaffSheet,
  buildUsersSheet,
  deleteGoogleSheetRows,
  syncAllTablesToGoogleSheets,
  syncSheetsBatch,
  syncSheetUpsert,
  validateGoogleSheetsWebhookUrl,
  type GoogleSheetSyncPayload,
  type GoogleSheetTableName,
} from './googleSheets.ts';
import {
  createFullAccessPermissions,
  createSuperAdminRole,
  hashPasswordWithSalt,
} from './seedData.ts';
import {
  buildInventoryQrPayload,
  computeDayAvailability,
  ensureStoreHydratedFromSheets,
  findRegisteredUserByCedula,
  markStoreHydratedNow,
  normalizeCedula,
  readStore,
  writeStore,
} from './store.ts';
import type {
  AdminRoleDefinition,
  ArchiveStoreState,
  AvailabilityConfig,
  BlogArticleRecord,
  BlogPublishStatus,
  BulletinCategoryType,
  InventoryClassType,
  InventoryRecord,
  LoanItemConditionStatus,
  LoanItemRecord,
  LoanStatus,
  ModulePermissionSet,
  PermissionModuleKey,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  ReservationStatus,
  ReservedItem,
  RolePermissionsMatrix,
  StaffAccount,
  SystemGeneralConfig,
  UserProfileType,
} from './types.ts';

const ALLOWED_USER_PROFILES = new Set<UserProfileType>([
  'Estudiante de primaria',
  'Estudiante de secundaria',
  'Estudiante universitario',
  'Investigador',
  'Historiador',
]);

const ALLOWED_BLOG_CATEGORIES = new Set<BulletinCategoryType>([
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
]);

const ALLOWED_BLOG_STATUSES = new Set<BlogPublishStatus>([
  'Publicado',
  'Borrador',
  'En revisión',
]);

const ALLOWED_LOAN_STATUSES = new Set<LoanStatus>([
  'Por entregar',
  'Activo en sala',
  'Devolución parcial',
  'Devuelto',
  'Con incidencia',
]);

const ALLOWED_LOAN_ITEM_STATUSES = new Set<LoanItemConditionStatus>([
  'En preparación',
  'Entregado en sala',
  'Devuelto',
  'Con observación',
]);

const PERMISSION_MODULES: PermissionModuleKey[] = [
  'dashboard',
  'reservations',
  'loans',
  'inventory',
  'reports',
  'blog',
  'users',
  'config',
];

const ALLOWED_INVENTORY_CLASSES = new Set<InventoryClassType>([
  'Fondo Documental',
  'Colección',
]);

function sanitizeOptionalImageUrl(value: unknown): string {
  const clean = sanitizeText(value, 400);
  if (!clean) return '';
  if (clean.startsWith('/src/assets/') || clean.startsWith('/')) {
    return clean;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function parseContentTags(raw: unknown): string[] {
  const sourceList = Array.isArray(raw)
    ? raw.map((item) => sanitizeText(item, 60))
    : typeof raw === 'string'
      ? raw.split(',').map((item) => sanitizeText(item, 60))
      : [];
  return Array.from(new Set(sourceList.filter(Boolean))).slice(0, 15);
}

function sanitizeImageUrl(value: unknown, fallback: string): string {
  const clean = sanitizeText(value, 300);
  if (!clean) return fallback;
  if (clean.startsWith('/src/assets/') || clean.startsWith('/')) {
    return clean;
  }
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return fallback;
}

type PublicDocumentCategory =
  | 'Gacetas Oficiales'
  | 'Prensa Histórica'
  | 'Libros Zulianos'
  | 'Manuscritos';

type PublicFundId =
  | 'archivo-historico'
  | 'biblioteca-zuliana'
  | 'hemeroteca-gacetas'
  | 'preservacion-digitalizacion';

function mapInventoryRecordToPublicDocument(item: InventoryRecord) {
  const haystack = `${item.collection} ${item.title} ${item.topographicSignature} ${item.recordClass}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let category: PublicDocumentCategory = 'Libros Zulianos';
  if (haystack.includes('gaceta') || haystack.includes('-goz-')) {
    category = 'Gacetas Oficiales';
  } else if (
    haystack.includes('prensa') ||
    haystack.includes('diario') ||
    haystack.includes('fonografo') ||
    haystack.includes('panorama') ||
    haystack.includes('posta') ||
    haystack.includes('-hem-')
  ) {
    category = 'Prensa Histórica';
  } else if (
    item.recordClass === 'Fondo Documental' ||
    haystack.includes('archivo historico') ||
    haystack.includes('manuscrito') ||
    haystack.includes('acta') ||
    haystack.includes('expediente') ||
    haystack.includes('-ah-')
  ) {
    category = 'Manuscritos';
  }

  let fundId: PublicFundId = 'biblioteca-zuliana';
  if (haystack.includes('hemeroteca') || haystack.includes('gaceta')) {
    fundId = 'hemeroteca-gacetas';
  } else if (
    haystack.includes('preservacion') ||
    haystack.includes('digitalizacion') ||
    haystack.includes('cartografia') ||
    haystack.includes('mapoteca')
  ) {
    fundId = 'preservacion-digitalizacion';
  } else if (
    item.recordClass === 'Fondo Documental' ||
    haystack.includes('archivo historico')
  ) {
    fundId = 'archivo-historico';
  }

  const dateText = (item.publicationDate || item.registrationDate || '').trim();
  const yearMatch = dateText.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  const parsedYear = yearMatch
    ? Number.parseInt(yearMatch[1], 10)
    : new Date().getFullYear();

  return {
    id: item.id,
    title: item.subtitle ? `${item.title} — ${item.subtitle}` : item.title,
    category,
    fundId,
    fundName: item.collection || 'Acervo Histórico del Estado Zulia',
    date: dateText || item.registrationDate,
    year: parsedYear,
    authorOrIssuer:
      item.authors || item.publisher || 'Acervo Histórico del Estado Zulia',
    referenceCode: item.topographicSignature || item.registroId,
    conservationState:
      item.observations || `Disponible para consulta (${item.copiesCount || 1} ej.)`,
    support:
      [item.edition, item.tome, item.volume, item.language]
        .filter(Boolean)
        .join(' · ') || item.recordClass,
    extent: `${item.copiesCount || 1} ${
      (item.copiesCount || 1) === 1 ? 'ejemplar' : 'ejemplares'
    }${item.location ? ` · ${item.location}` : ''}`,
    summary:
      item.analyticalSummary ||
      item.subtitle ||
      `${item.recordClass} perteneciente a ${item.collection || 'la institución'} (Registro ${item.registroId}).`,
    transcriptExcerpt:
      item.contentTags.length > 0
        ? `Descriptores: ${item.contentTags.join(', ')}`
        : undefined,
    imageUrl: item.imageUrl || undefined,
  };
}

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

interface SessionPayload {
  staffId: string;
  email: string;
  roleId: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  adminStaff?: StaffAccount;
  adminPermissions?: RolePermissionsMatrix;
}

function sanitizeStaffForClient(
  staff: StaffAccount
): Omit<StaffAccount, 'passwordSalt' | 'passwordHash'> {
  const { passwordSalt: _salt, passwordHash: _hash, ...safe } = staff;
  return safe;
}

function resolveStaffSessionProfile(store: ArchiveStoreState, staff: StaffAccount) {
  const isSuper = Boolean(staff.isProtected || staff.roleId === 'role-superadmin');
  const matchedRole = store.roles.find((r) => r.id === staff.roleId);
  const permissions: RolePermissionsMatrix = isSuper
    ? createFullAccessPermissions()
    : matchedRole?.permissions ?? createFullAccessPermissions();

  return {
    id: staff.id,
    fullName: staff.fullName,
    email: staff.email,
    department: staff.department,
    roleId: staff.roleId,
    roleName: isSuper ? 'Superadministrador' : matchedRole?.name || 'Personal',
    isProtected: Boolean(staff.isProtected),
    permissions,
  };
}

function signAdminToken(staff: StaffAccount): string {
  const payload: SessionPayload = {
    staffId: staff.id,
    email: staff.email,
    roleId: staff.roleId,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyAdminToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as SessionPayload;
    if (!parsed.staffId || !parsed.email || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function safeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

async function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso restringido. Inicie sesión administrativa.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión administrativa expirada o inválida.' });
    return;
  }

  const { store } = await ensureStoreHydratedFromSheets();
  const staff = store.staffAccounts.find(
    (s) => s.id === payload.staffId && s.email.toLowerCase() === payload.email.toLowerCase()
  );
  if (!staff || staff.status !== 'Activo') {
    res.status(401).json({ error: 'Cuenta administrativa inactiva o no autorizada.' });
    return;
  }

  const authReq = req as AuthenticatedRequest;
  authReq.adminStaff = staff;
  authReq.adminPermissions = resolveStaffSessionProfile(store, staff).permissions;
  next();
}

function requirePermission(
  moduleKey: PermissionModuleKey,
  action: keyof ModulePermissionSet
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authReq = req as AuthenticatedRequest;
    const staff = authReq.adminStaff;
    const permissions = authReq.adminPermissions;
    if (!staff || !permissions) {
      res.status(401).json({ error: 'Sesión administrativa requerida.' });
      return;
    }
    if (staff.isProtected || staff.roleId === 'role-superadmin') {
      next();
      return;
    }
    if (!permissions[moduleKey]?.[action]) {
      res.status(403).json({
        error: 'Su perfil actual no posee permisos para ejecutar esta acción.',
      });
      return;
    }
    next();
  };
}

function isIsoDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function syncSheetsIfAutoEnabled(
  store: ArchiveStoreState,
  sheets: GoogleSheetSyncPayload[]
): Promise<{ synced: boolean; message: string }> {
  if (!store.googleSheets.autoSync || !store.googleSheets.webhookUrl) {
    return {
      synced: false,
      message: store.googleSheets.webhookUrl
        ? 'Sincronización automática desactivada.'
        : 'Google Sheets no configurado.',
    };
  }
  const result =
    sheets.length === 1
      ? await syncSheetUpsert(store.googleSheets.webhookUrl, sheets[0])
      : await syncSheetsBatch(store.googleSheets.webhookUrl, sheets);
  store.googleSheets.lastSyncAt = new Date().toISOString();
  store.googleSheets.lastSyncStatus = result.message;
  writeStore(store);
  return { synced: result.ok, message: result.message };
}

async function deleteSheetRowsIfAutoEnabled(
  store: ArchiveStoreState,
  sheetName: GoogleSheetTableName,
  keyField: string,
  keys: string[]
): Promise<{ synced: boolean; message: string }> {
  if (!store.googleSheets.autoSync || !store.googleSheets.webhookUrl) {
    return {
      synced: false,
      message: store.googleSheets.webhookUrl
        ? 'Sincronización automática desactivada.'
        : 'Google Sheets no configurado.',
    };
  }
  const result = await deleteGoogleSheetRows(
    store.googleSheets.webhookUrl,
    sheetName,
    keyField,
    keys
  );
  store.googleSheets.lastSyncAt = new Date().toISOString();
  store.googleSheets.lastSyncStatus = result.message;
  writeStore(store);
  return { synced: result.ok, message: result.message };
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate'
    );
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'acervo-historico-zulia' });
  });

  // Public: Published blog posts, live catalog inventory, and public institution config
  app.get('/api/public/content', async (_req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const publishedPosts = store.blogPosts
      .filter((post) => post.status === 'Publicado')
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

    res.json({
      blogPosts: publishedPosts,
      catalogDocuments: store.inventory.map(mapInventoryRecordToPublicDocument),
      institution: {
        name: store.systemConfig.institutionName,
        subtitle: store.systemConfig.subtitle,
        city: store.systemConfig.city,
        address: store.systemConfig.address,
        hours: store.systemConfig.hours,
        email: store.systemConfig.email,
        phone: store.systemConfig.phone,
        readingRoomCapacity: store.systemConfig.readingRoomCapacity,
        publicReservationsEnabled: store.systemConfig.publicReservationsEnabled,
      },
    });
  });

  // Public: Calendar availability for a specific month or single date
  app.get('/api/availability', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const monthParam = typeof req.query.month === 'string' ? req.query.month.trim() : '';

    if (dateParam) {
      if (!isIsoDateString(dateParam)) {
        res.status(400).json({ error: 'Formato de fecha inválido (use YYYY-MM-DD).' });
        return;
      }
      const day = computeDayAvailability(store, dateParam);
      res.json({
        config: {
          enabledWeekdays: store.availability.enabledWeekdays,
          maxItemsPerReservation: store.availability.maxItemsPerReservation,
          advanceBookingDays: store.availability.advanceBookingDays,
          timeSlots: store.availability.timeSlots.filter((s) => s.enabled),
        },
        day,
      });
      return;
    }

    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [year, month] = monthParam.split('-').map(Number);
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const days = [];
      for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        days.push(computeDayAvailability(store, iso));
      }
      res.json({
        config: {
          enabledWeekdays: store.availability.enabledWeekdays,
          maxItemsPerReservation: store.availability.maxItemsPerReservation,
          advanceBookingDays: store.availability.advanceBookingDays,
          timeSlots: store.availability.timeSlots.filter((s) => s.enabled),
        },
        days,
      });
      return;
    }

    res.json({
      config: store.availability,
    });
  });

  // Public: Real-time exact cédula lookup in registered users database
  app.get('/api/users/lookup', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const cedula = sanitizeText(req.query.cedula, 40);
    if (!cedula) {
      res.status(400).json({ found: false, error: 'Ingrese un número de cédula.' });
      return;
    }

    const user = findRegisteredUserByCedula(store.registeredUsers, cedula);
    if (!user) {
      res.status(404).json({ found: false });
      return;
    }

    res.json({
      found: true,
      user: {
        id: user.id,
        cedula: user.cedula,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        email: user.email,
        municipality: user.municipality,
        parish: user.parish,
        profile: user.profile,
        createdAt: user.createdAt,
      },
    });
  });

  // Public: Create reading room reservation (supports registered lookup and new user registration)
  app.post('/api/reservations', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    if (!store.systemConfig.publicReservationsEnabled) {
      res.status(403).json({
        error:
          'Las reservaciones en línea están temporalmente deshabilitadas por mantenimiento administrativo.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;

    const date = sanitizeText(body.date, 10);
    const timeSlot = sanitizeText(body.timeSlot, 5);
    const registrationMode =
      body.registrationMode === 'registered' ? 'registered' : 'unregistered';
    const researchTopic = sanitizeText(body.researchTopic, 500);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!isIsoDateString(date) || !/^\d{2}:\d{2}$/.test(timeSlot)) {
      res.status(400).json({ error: 'Seleccione una fecha y hora válidas.' });
      return;
    }

    if (!researchTopic) {
      res.status(400).json({
        error: 'Indique el tema de investigación o propósito de la consulta.',
      });
      return;
    }

    let visitorName = '';
    let visitorIdNumber = '';
    let visitorEmail = '';
    let visitorPhone = '';
    let municipality = '';
    let parish = '';
    let userProfile: UserProfileType | undefined;
    let affiliation = '';
    let createdNewUser: RegisteredUser | null = null;

    if (registrationMode === 'registered') {
      const cedulaInput = sanitizeText(body.visitorIdNumber, 40);
      const existingUser = findRegisteredUserByCedula(
        store.registeredUsers,
        cedulaInput
      );
      if (!existingUser) {
        res.status(404).json({
          error:
            'No se encontró un usuario registrado con esa cédula. Verifique el número o seleccione «Usuario No Registrado».',
        });
        return;
      }

      visitorName = `${existingUser.firstName} ${existingUser.lastName}`.trim();
      visitorIdNumber = existingUser.cedula;
      visitorEmail = existingUser.email;
      visitorPhone = existingUser.phone;
      municipality = existingUser.municipality;
      parish = existingUser.parish;
      userProfile = existingUser.profile;
      affiliation = `${existingUser.profile} · ${existingUser.municipality}`;
    } else {
      const cedula = sanitizeText(body.visitorIdNumber, 40);
      const firstName = sanitizeText(body.firstName, 80);
      const lastName = sanitizeText(body.lastName, 80);
      const phone = sanitizeText(body.visitorPhone, 40);
      const email = sanitizeText(body.visitorEmail, 140);
      const mun = sanitizeText(body.municipality, 80);
      const par = sanitizeText(body.parish, 80);
      const rawProfile = sanitizeText(body.userProfile, 60) as UserProfileType;

      if (!cedula || !firstName || !lastName || !phone || !email || !mun || !par) {
        res.status(400).json({
          error:
            'Complete todos los campos del registro: cédula, nombre, apellido, teléfono, correo, municipio y parroquia.',
        });
        return;
      }

      if (cedula.replace(/\D/g, '').length < 5) {
        res.status(400).json({
          error: 'Ingrese un número de cédula de identidad válido.',
        });
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
        return;
      }

      if (!ALLOWED_USER_PROFILES.has(rawProfile)) {
        res.status(400).json({ error: 'Seleccione un perfil de usuario válido.' });
        return;
      }

      const duplicateUser = findRegisteredUserByCedula(store.registeredUsers, cedula);
      if (duplicateUser) {
        res.status(409).json({
          error:
            'Esta cédula ya está registrada en la base de datos. Seleccione «Usuario Registrado» para cargar sus datos automáticamente.',
        });
        return;
      }

      const newUser: RegisteredUser = {
        id: `usr-${crypto.randomUUID()}`,
        cedula,
        normalizedCedula: normalizeCedula(cedula),
        firstName,
        lastName,
        phone,
        email,
        municipality: mun,
        parish: par,
        profile: rawProfile,
        createdAt: new Date().toISOString(),
      };

      store.registeredUsers = [newUser, ...store.registeredUsers];
      createdNewUser = newUser;

      visitorName = `${firstName} ${lastName}`;
      visitorIdNumber = cedula;
      visitorEmail = email;
      visitorPhone = phone;
      municipality = mun;
      parish = par;
      userProfile = rawProfile;
      affiliation = `${rawProfile} · ${mun}`;
    }

    const maxItems = store.availability.maxItemsPerReservation;
    if (rawItems.length === 0 || rawItems.length > maxItems) {
      res.status(400).json({
        error: `Debe seleccionar entre 1 y ${maxItems} documentos o libros por turno.`,
      });
      return;
    }

    const items: ReservedItem[] = rawItems
      .map((item) => {
        const record = (item ?? {}) as Record<string, unknown>;
        return {
          id: sanitizeText(record.id, 80),
          title: sanitizeText(record.title, 200),
          referenceCode: sanitizeText(record.referenceCode, 60),
          category: sanitizeText(record.category, 60),
          fundName: sanitizeText(record.fundName, 100),
        };
      })
      .filter((item) => item.id && item.title && item.referenceCode);

    if (items.length === 0 || items.length > maxItems) {
      res.status(400).json({ error: 'Lista de documentos seleccionados inválida.' });
      return;
    }

    const dayAvailability = computeDayAvailability(store, date);
    if (!dayAvailability.isOpen) {
      res.status(409).json({
        error: dayAvailability.reason || 'La fecha seleccionada no está disponible.',
      });
      return;
    }

    const slot = dayAvailability.slots.find((s) => s.time === timeSlot);
    if (!slot || !slot.available) {
      res.status(409).json({
        error: 'El bloque horario seleccionado ya no cuenta con cupos disponibles.',
      });
      return;
    }

    const reservationCode = `RES-${new Date().getFullYear()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const newReservation: ReadingRoomReservation = {
      id: `res-${crypto.randomUUID()}`,
      reservationCode,
      date,
      timeSlot,
      status: 'Pendiente',
      visitorName,
      visitorIdNumber,
      visitorEmail,
      visitorPhone,
      affiliation,
      municipality,
      parish,
      userProfile,
      registrationType:
        registrationMode === 'registered'
          ? 'Usuario Registrado'
          : 'Usuario No Registrado',
      researchTopic,
      items,
      createdAt: new Date().toISOString(),
      sheetsSyncStatus: store.googleSheets.webhookUrl ? 'Pendiente' : 'No configurado',
    };

    if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
      const sheetsToSync: GoogleSheetSyncPayload[] = [
        buildReservationsSheet([newReservation]),
      ];
      if (createdNewUser) {
        sheetsToSync.push(buildUsersSheet([createdNewUser]));
      }
      const syncResult =
        sheetsToSync.length === 1
          ? await syncSheetUpsert(store.googleSheets.webhookUrl, sheetsToSync[0])
          : await syncSheetsBatch(store.googleSheets.webhookUrl, sheetsToSync);
      newReservation.sheetsSyncStatus = syncResult.ok ? 'Sincronizado' : 'Error';
      if (syncResult.ok) {
        newReservation.sheetsSyncedAt = new Date().toISOString();
      }
      store.googleSheets.lastSyncAt = new Date().toISOString();
      store.googleSheets.lastSyncStatus = syncResult.message;
    }

    store.reservations = [newReservation, ...store.reservations];
    writeStore(store);
    markStoreHydratedNow();

    res.status(201).json({
      reservation: newReservation,
    });
  });

  // Admin auth status
  app.get('/api/admin/status', (_req, res) => {
    res.json({
      configured: true,
      requiresInitialClaim: false,
    });
  });

  // Admin login with Email + Password
  app.post('/api/admin/login', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = sanitizeText(body.email, 140).toLowerCase();
    const password = typeof body.password === 'string' ? body.password.trim() : '';

    if (!email || !password) {
      res.status(400).json({
        error: 'Ingrese su correo electrónico y contraseña para continuar.',
      });
      return;
    }

    const staff = store.staffAccounts.find((s) => s.email.toLowerCase() === email);
    if (!staff || !staff.passwordSalt || !staff.passwordHash) {
      res.status(401).json({ error: 'Correo electrónico o contraseña incorrectos.' });
      return;
    }

    if (staff.status !== 'Activo') {
      res.status(403).json({
        error: 'Esta cuenta administrativa se encuentra suspendida.',
      });
      return;
    }

    const candidateHash = hashPasswordWithSalt(password, staff.passwordSalt);
    if (!safeCompareStrings(candidateHash, staff.passwordHash)) {
      res.status(401).json({ error: 'Correo electrónico o contraseña incorrectos.' });
      return;
    }

    staff.lastActiveAt = new Date().toISOString();
    writeStore(store);

    const token = signAdminToken(staff);
    res.json({
      token,
      currentUser: resolveStaffSessionProfile(store, staff),
    });
  });

  // Admin: Fetch full dashboard overview across all management modules
  app.get('/api/admin/overview', requireAdminAuth, async (req, res) => {
    const forceSheets = req.query.forceSheets === '1';
    const { store } = await ensureStoreHydratedFromSheets(forceSheets);
    const authReq = req as AuthenticatedRequest;
    res.json({
      currentUser: authReq.adminStaff
        ? resolveStaffSessionProfile(store, authReq.adminStaff)
        : null,
      reservations: store.reservations,
      loans: store.loans,
      inventory: store.inventory,
      registeredUsers: store.registeredUsers,
      availability: store.availability,
      systemConfig: store.systemConfig,
      googleSheets: store.googleSheets,
      blogPosts: store.blogPosts,
      roles: store.roles,
      staffAccounts: store.staffAccounts.map(sanitizeStaffForClient),
    });
  });

  // Admin: Update reservation status, internal notes, or archivist assignment (and auto-create loan on check-in)
  app.patch(
    '/api/admin/reservations/:id',
    requireAdminAuth,
    requirePermission('reservations', 'approveManage'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;

    const target = store.reservations.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Reservación no encontrada.' });
      return;
    }

    let autoCreatedLoan: ReadingRoomLoan | null = null;
    if (body.status !== undefined) {
      const nextStatus = sanitizeText(body.status, 30) as ReservationStatus;
      const validStatuses: ReservationStatus[] = [
        'Pendiente',
        'Confirmada',
        'En sala',
        'Completada',
        'Cancelada',
      ];
      if (!validStatuses.includes(nextStatus)) {
        res.status(400).json({ error: 'Estado de reservación inválido.' });
        return;
      }
      target.status = nextStatus;

      if (nextStatus === 'En sala' && store.systemConfig.autoCreateLoanOnCheckIn) {
        const hasOpenLoan = store.loans.some(
          (l) => l.reservationId === target.id && l.status !== 'Devuelto'
        );
        if (!hasOpenLoan) {
          const nowTime = new Date().toTimeString().slice(0, 5);
          const matchingSlot = store.availability.timeSlots.find(
            (s) => s.time === target.timeSlot
          );
          const newLoan: ReadingRoomLoan = {
            id: `loan-${crypto.randomUUID()}`,
            loanCode: `PRE-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            reservationId: target.id,
            reservationCode: target.reservationCode,
            date: target.date,
            timeSlot: target.timeSlot,
            tableNumber: 'Mesa 01 · Sala General',
            custodianName: target.assignedArchivist || 'Archivólogo de guardia',
            visitorName: target.visitorName,
            visitorIdNumber: target.visitorIdNumber,
            visitorEmail: target.visitorEmail,
            status: 'Activo en sala',
            checkedOutAt: nowTime,
            dueTime: matchingSlot?.endTime || '15:30',
            notes: `Préstamo iniciado automáticamente desde check-in de reservación ${target.reservationCode}.`,
            items: target.items.map((item) => ({
              ...item,
              itemStatus: 'Entregado en sala',
            })),
            createdAt: new Date().toISOString(),
          };
          store.loans = [newLoan, ...store.loans];
          autoCreatedLoan = newLoan;
        }
      }
    }

    if (body.internalNotes !== undefined) {
      target.internalNotes = sanitizeText(body.internalNotes, 600);
    }

    if (body.assignedArchivist !== undefined) {
      target.assignedArchivist = sanitizeText(body.assignedArchivist, 120);
    }

    if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
      const sheetsToSync: GoogleSheetSyncPayload[] = [
        buildReservationsSheet([target]),
      ];
      if (autoCreatedLoan) {
        sheetsToSync.push(buildLoansSheet([autoCreatedLoan]));
      }
      const syncResult =
        sheetsToSync.length === 1
          ? await syncSheetUpsert(store.googleSheets.webhookUrl, sheetsToSync[0])
          : await syncSheetsBatch(store.googleSheets.webhookUrl, sheetsToSync);
      target.sheetsSyncStatus = syncResult.ok ? 'Sincronizado' : 'Error';
      if (syncResult.ok) {
        target.sheetsSyncedAt = new Date().toISOString();
      }
      store.googleSheets.lastSyncAt = new Date().toISOString();
      store.googleSheets.lastSyncStatus = syncResult.message;
    }

    writeStore(store);
    markStoreHydratedNow();
    res.json({
      reservation: target,
      loans: store.loans,
      googleSheets: store.googleSheets,
    });
  });

  // Admin: Create loan linked to an existing reservation OR directly from Inventory QR scan
  app.post(
    '/api/admin/loans',
    requireAdminAuth,
    requirePermission('loans', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Record<string, unknown>;
    const reservationId = sanitizeText(body.reservationId, 100);
    const tableNumber = sanitizeText(body.tableNumber, 60) || 'Mesa 01 · Sala General';
    const custodianName = sanitizeText(body.custodianName, 120) || 'Archivólogo de guardia';
    const dueTime = /^\d{2}:\d{2}$/.test(sanitizeText(body.dueTime, 5))
      ? sanitizeText(body.dueTime, 5)
      : '15:30';
    const notes = sanitizeText(body.notes, 500);
    const deliverImmediately = Boolean(body.deliverImmediately);

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const customItems: LoanItemRecord[] = rawItems
      .map((raw, idx) => {
        const rec = (raw ?? {}) as Record<string, unknown>;
        const title = sanitizeText(rec.title, 240);
        const referenceCode = sanitizeText(rec.referenceCode, 80);
        if (!title || !referenceCode) return null;
        const matchedInv = store.inventory.find(
          (inv) =>
            inv.id === sanitizeText(rec.id, 100) ||
            inv.topographicSignature.toLowerCase() === referenceCode.toLowerCase()
        );
        return {
          id: sanitizeText(rec.id, 100) || matchedInv?.id || `loan-item-${Date.now()}-${idx}`,
          title: matchedInv?.title || title,
          referenceCode: matchedInv?.topographicSignature || referenceCode,
          category: sanitizeText(rec.category, 80) || matchedInv?.recordClass || 'Colección',
          fundName:
            sanitizeText(rec.fundName, 120) ||
            matchedInv?.collection ||
            'Inventario General',
          itemStatus: deliverImmediately ? 'Entregado en sala' : 'En preparación',
          conservationNote:
            sanitizeText(rec.conservationNote, 240) ||
            matchedInv?.observations ||
            undefined,
        } as LoanItemRecord;
      })
      .filter((item): item is LoanItemRecord => item !== null)
      .slice(0, store.availability.maxItemsPerReservation || 5);

    const now = new Date();
    const nowTime = now.toTimeString().slice(0, 5);
    const todayIso = now.toISOString().slice(0, 10);

    if (reservationId) {
      const reservation = store.reservations.find((r) => r.id === reservationId);
      if (!reservation) {
        res.status(404).json({ error: 'No se encontró la reservación vinculada.' });
        return;
      }

      if (reservation.status === 'Cancelada') {
        res.status(409).json({
          error: 'No se puede generar un préstamo sobre una reservación cancelada.',
        });
        return;
      }

      const existingOpen = store.loans.find(
        (l) => l.reservationId === reservation.id && l.status !== 'Devuelto'
      );
      if (existingOpen) {
        res.status(409).json({
          error: `Ya existe un préstamo activo (${existingOpen.loanCode}) vinculado a esta reservación.`,
        });
        return;
      }

      const itemsForLoan: LoanItemRecord[] =
        customItems.length > 0
          ? customItems
          : reservation.items.map((item) => ({
              ...item,
              itemStatus: deliverImmediately ? 'Entregado en sala' : 'En preparación',
            }));

      const loan: ReadingRoomLoan = {
        id: `loan-${crypto.randomUUID()}`,
        loanCode: `PRE-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        reservationId: reservation.id,
        reservationCode: reservation.reservationCode,
        date: reservation.date,
        timeSlot: reservation.timeSlot,
        tableNumber,
        custodianName,
        visitorName: reservation.visitorName,
        visitorIdNumber: reservation.visitorIdNumber,
        visitorEmail: reservation.visitorEmail,
        status: deliverImmediately ? 'Activo en sala' : 'Por entregar',
        checkedOutAt: deliverImmediately ? nowTime : undefined,
        dueTime,
        notes,
        items: itemsForLoan,
        createdAt: now.toISOString(),
      };

      reservation.status = deliverImmediately ? 'En sala' : 'Confirmada';
      if (!reservation.assignedArchivist) {
        reservation.assignedArchivist = custodianName;
      }

      store.loans = [loan, ...store.loans];
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildLoansSheet([loan]),
        buildReservationsSheet([reservation]),
      ]);

      res.status(201).json({
        loan,
        reservation,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
      return;
    }

    // Direct in-room loan via Inventory QR scan (without prior online reservation)
    const visitorName = sanitizeText(body.visitorName, 140);
    const visitorIdNumber = sanitizeText(body.visitorIdNumber, 40);
    const visitorEmail = sanitizeText(body.visitorEmail, 140) || 'consulta.sala@acervozulia.gob.ve';

    if (!visitorName || !visitorIdNumber) {
      res.status(400).json({
        error: 'Indique el nombre y número de cédula del investigador o seleccione una reservación.',
      });
      return;
    }

    if (customItems.length === 0) {
      res.status(400).json({
        error: 'Escanee al menos un código QR del inventario para registrar el préstamo en sala.',
      });
      return;
    }

    const loan: ReadingRoomLoan = {
      id: `loan-${crypto.randomUUID()}`,
      loanCode: `PRE-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      reservationId: '',
      reservationCode: 'SALA-DIRECTO',
      date: todayIso,
      timeSlot: nowTime,
      tableNumber,
      custodianName,
      visitorName,
      visitorIdNumber,
      visitorEmail,
      status: deliverImmediately ? 'Activo en sala' : 'Por entregar',
      checkedOutAt: deliverImmediately ? nowTime : undefined,
      dueTime,
      notes,
      items: customItems,
      createdAt: now.toISOString(),
    };

    store.loans = [loan, ...store.loans];
    writeStore(store);
    markStoreHydratedNow();

    const sheetsSync = await syncSheetsIfAutoEnabled(store, [buildLoansSheet([loan])]);

    res.status(201).json({ loan, googleSheets: store.googleSheets, sheetsSync });
  });

  // Admin: Update loan status, item-level delivery/return, or conservation notes
  app.patch(
    '/api/admin/loans/:id',
    requireAdminAuth,
    requirePermission('loans', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;

    const loan = store.loans.find((l) => l.id === id);
    if (!loan) {
      res.status(404).json({ error: 'Registro de préstamo no encontrado.' });
      return;
    }

    if (body.tableNumber !== undefined) {
      loan.tableNumber = sanitizeText(body.tableNumber, 60) || loan.tableNumber;
    }
    if (body.custodianName !== undefined) {
      loan.custodianName = sanitizeText(body.custodianName, 120) || loan.custodianName;
    }
    if (body.dueTime !== undefined && /^\d{2}:\d{2}$/.test(sanitizeText(body.dueTime, 5))) {
      loan.dueTime = sanitizeText(body.dueTime, 5);
    }
    if (body.notes !== undefined) {
      loan.notes = sanitizeText(body.notes, 500);
    }

    if (Array.isArray(body.items)) {
      const updatesById = new Map<
        string,
        { itemStatus: LoanItemConditionStatus; conservationNote?: string }
      >();
      for (const rawItem of body.items) {
        const rec = (rawItem ?? {}) as Record<string, unknown>;
        const itemId = sanitizeText(rec.id, 80);
        const itemStatus = sanitizeText(rec.itemStatus, 40) as LoanItemConditionStatus;
        if (itemId && ALLOWED_LOAN_ITEM_STATUSES.has(itemStatus)) {
          updatesById.set(itemId, {
            itemStatus,
            conservationNote: sanitizeText(rec.conservationNote, 240) || undefined,
          });
        }
      }

      loan.items = loan.items.map((item) => {
        const patch = updatesById.get(item.id);
        return patch ? { ...item, ...patch } : item;
      });
    }

    if (body.status !== undefined) {
      const nextStatus = sanitizeText(body.status, 40) as LoanStatus;
      if (!ALLOWED_LOAN_STATUSES.has(nextStatus)) {
        res.status(400).json({ error: 'Estado de préstamo inválido.' });
        return;
      }
      loan.status = nextStatus;

      const nowTime = new Date().toTimeString().slice(0, 5);
      if (nextStatus === 'Activo en sala') {
        loan.checkedOutAt = loan.checkedOutAt || nowTime;
        loan.returnedAt = undefined;
        loan.items = loan.items.map((it) =>
          it.itemStatus === 'En preparación' ? { ...it, itemStatus: 'Entregado en sala' } : it
        );
      } else if (nextStatus === 'Devuelto') {
        loan.checkedOutAt = loan.checkedOutAt || nowTime;
        loan.returnedAt = nowTime;
        loan.items = loan.items.map((it) =>
          it.itemStatus === 'Con observación' ? it : { ...it, itemStatus: 'Devuelto' }
        );
      }
    }

    // Keep linked reservation in sync
    const linkedReservation = store.reservations.find((r) => r.id === loan.reservationId);
    if (linkedReservation && linkedReservation.status !== 'Cancelada') {
      if (loan.status === 'Activo en sala' || loan.status === 'Devolución parcial') {
        linkedReservation.status = 'En sala';
      } else if (loan.status === 'Devuelto') {
        linkedReservation.status = 'Completada';
      }
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsToSync: GoogleSheetSyncPayload[] = [buildLoansSheet([loan])];
    if (linkedReservation) {
      sheetsToSync.push(buildReservationsSheet([linkedReservation]));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

    res.json({
      loan,
      reservation: linkedReservation,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Update Calendly-style availability configuration
  app.put(
    '/api/admin/availability',
    requireAdminAuth,
    requirePermission('config', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Partial<AvailabilityConfig>;

    const enabledWeekdays = Array.isArray(body.enabledWeekdays)
      ? body.enabledWeekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      : store.availability.enabledWeekdays;

    const maxItems =
      typeof body.maxItemsPerReservation === 'number' &&
      body.maxItemsPerReservation >= 1 &&
      body.maxItemsPerReservation <= 10
        ? Math.floor(body.maxItemsPerReservation)
        : store.availability.maxItemsPerReservation;

    const timeSlots = Array.isArray(body.timeSlots)
      ? body.timeSlots
          .map((slot) => {
            const start = sanitizeText(slot.time, 5);
            const rawEnd = sanitizeText(slot.endTime, 5);
            const endTime =
              /^\d{2}:\d{2}$/.test(rawEnd) && rawEnd > start ? rawEnd : undefined;
            const label = sanitizeText(slot.label, 60);
            return {
              id: sanitizeText(slot.id, 40) || `slot-${crypto.randomUUID().slice(0, 6)}`,
              time: start,
              endTime,
              label: label || (endTime ? `${start} – ${endTime}` : start),
              enabled: Boolean(slot.enabled),
              capacity: Math.max(1, Math.min(30, Number(slot.capacity) || 1)),
            };
          })
          .filter((slot) => /^\d{2}:\d{2}$/.test(slot.time))
          .sort((a, b) => a.time.localeCompare(b.time))
      : store.availability.timeSlots;

    const blockedDates = Array.isArray(body.blockedDates)
      ? body.blockedDates
          .map((b) => ({
            date: sanitizeText(b.date, 10),
            reason: sanitizeText(b.reason, 140) || 'Fecha no disponible',
          }))
          .filter((b) => isIsoDateString(b.date))
      : store.availability.blockedDates;

    store.availability = {
      enabledWeekdays,
      maxItemsPerReservation: maxItems,
      advanceBookingDays: store.availability.advanceBookingDays,
      timeSlots,
      blockedDates,
    };

    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildConfigSheet(store.systemConfig, store.availability),
    ]);
    res.json({
      availability: store.availability,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Save Google Sheets Webhook settings
  app.put(
    '/api/admin/sheets',
    requireAdminAuth,
    requirePermission('config', 'createEdit'),
    (req, res) => {
    const store = readStore();
    const body = req.body as Record<string, unknown>;
    const rawUrl = sanitizeText(body.webhookUrl, 300);
    const autoSync =
      body.autoSync !== undefined ? Boolean(body.autoSync) : Boolean(rawUrl);

    const validation = validateGoogleSheetsWebhookUrl(rawUrl);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    store.googleSheets = {
      ...store.googleSheets,
      webhookUrl: validation.normalizedUrl || '',
      autoSync,
    };
    writeStore(store);

    res.json({ googleSheets: store.googleSheets });
  });

  // Admin: Trigger full sync of all 8 backend tables to Google Sheets webhook
  app.post(
    '/api/admin/sheets/sync',
    requireAdminAuth,
    requirePermission('config', 'approveManage'),
    async (_req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    if (!store.googleSheets.webhookUrl) {
      res.status(400).json({
        error: 'Configure primero la URL del Web App de Google Apps Script.',
      });
      return;
    }

    const result = await syncAllTablesToGoogleSheets(
      store.googleSheets.webhookUrl,
      store
    );

    const now = new Date().toISOString();
    store.googleSheets.lastSyncAt = now;
    store.googleSheets.lastSyncStatus = result.ok
      ? `Todas las hojas sincronizadas (${result.sheetCount} hojas, ${result.totalRows} filas).`
      : result.message;

    store.reservations = store.reservations.map((r) => ({
      ...r,
      sheetsSyncStatus: result.ok ? 'Sincronizado' : 'Error',
      sheetsSyncedAt: result.ok ? now : r.sheetsSyncedAt,
    }));

    writeStore(store);
    markStoreHydratedNow();

    if (!result.ok) {
      res.status(502).json({ error: result.message, googleSheets: store.googleSheets });
      return;
    }

    res.json({
      message: `Sincronización completa: ${result.sheetCount} hojas creadas/actualizadas`,
      syncedCount: result.totalRows,
      syncedSheets: result.sheetCount,
      googleSheets: store.googleSheets,
      reservations: store.reservations,
    });
  });

  // Admin: Pull/recover data from Google Sheets into backend store
  app.post(
    '/api/admin/sheets/pull',
    requireAdminAuth,
    requirePermission('config', 'approveManage'),
    async (_req, res) => {
      const store = readStore();
      if (!store.googleSheets.webhookUrl) {
        res.status(400).json({
          error: 'Configure primero la URL del Web App de Google Apps Script.',
        });
        return;
      }

      const result = await ensureStoreHydratedFromSheets(true);
      if (!result.readSupported) {
        res.status(422).json({
          error: result.message,
          readSupported: false,
        });
        return;
      }

      res.json({
        message: result.message,
        syncedFromSheets: result.syncedFromSheets,
        readSupported: true,
        inventory: result.store.inventory,
        reservations: result.store.reservations,
        loans: result.store.loans,
        registeredUsers: result.store.registeredUsers,
        availability: result.store.availability,
        systemConfig: result.store.systemConfig,
        blogPosts: result.store.blogPosts,
        roles: result.store.roles,
        staffAccounts: result.store.staffAccounts.map(sanitizeStaffForClient),
        googleSheets: result.store.googleSheets,
      });
    }
  );

  // Admin: Update General System Configuration
  app.put(
    '/api/admin/system-config',
    requireAdminAuth,
    requirePermission('config', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Partial<SystemGeneralConfig>;

    const nextConfig: SystemGeneralConfig = {
      institutionName:
        sanitizeText(body.institutionName, 120) || store.systemConfig.institutionName,
      subtitle: sanitizeText(body.subtitle, 120) || store.systemConfig.subtitle,
      city: sanitizeText(body.city, 120) || store.systemConfig.city,
      address: sanitizeText(body.address, 220) || store.systemConfig.address,
      hours: sanitizeText(body.hours, 120) || store.systemConfig.hours,
      email: sanitizeText(body.email, 140) || store.systemConfig.email,
      phone: sanitizeText(body.phone, 60) || store.systemConfig.phone,
      readingRoomCapacity:
        sanitizeText(body.readingRoomCapacity, 180) ||
        store.systemConfig.readingRoomCapacity,
      maxLoanHoursInRoom: Math.max(
        1,
        Math.min(8, Number(body.maxLoanHoursInRoom) || store.systemConfig.maxLoanHoursInRoom)
      ),
      requireIdDocument:
        body.requireIdDocument !== undefined
          ? Boolean(body.requireIdDocument)
          : store.systemConfig.requireIdDocument,
      pencilOnly:
        body.pencilOnly !== undefined
          ? Boolean(body.pencilOnly)
          : store.systemConfig.pencilOnly,
      noFlashPhotography:
        body.noFlashPhotography !== undefined
          ? Boolean(body.noFlashPhotography)
          : store.systemConfig.noFlashPhotography,
      glovesForPre1900:
        body.glovesForPre1900 !== undefined
          ? Boolean(body.glovesForPre1900)
          : store.systemConfig.glovesForPre1900,
      autoCreateLoanOnCheckIn:
        body.autoCreateLoanOnCheckIn !== undefined
          ? Boolean(body.autoCreateLoanOnCheckIn)
          : store.systemConfig.autoCreateLoanOnCheckIn,
      publicReservationsEnabled:
        body.publicReservationsEnabled !== undefined
          ? Boolean(body.publicReservationsEnabled)
          : store.systemConfig.publicReservationsEnabled,
    };

    store.systemConfig = nextConfig;
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildConfigSheet(store.systemConfig, store.availability),
    ]);
    res.json({
      systemConfig: store.systemConfig,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Blog (Boletín) CRUD
  app.post(
    '/api/admin/blog',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Record<string, unknown>;

    const title = sanitizeText(body.title, 220);
    const subtitle = sanitizeText(body.subtitle, 280);
    const summary = sanitizeText(body.summary, 1000);
    const type = sanitizeText(body.type, 60) as BulletinCategoryType;
    const status = (sanitizeText(body.status, 30) || 'Borrador') as BlogPublishStatus;

    if (!title || !summary) {
      res.status(400).json({ error: 'Ingrese al menos el título y el resumen científico del artículo.' });
      return;
    }

    if (!ALLOWED_BLOG_CATEGORIES.has(type)) {
      res.status(400).json({ error: 'Categoría temática del Boletín inválida.' });
      return;
    }

    if (!ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({ error: 'Estado de publicación inválido.' });
      return;
    }

    const authorObj = (body.author ?? {}) as Record<string, unknown>;
    const authorName = sanitizeText(authorObj.name, 120) || 'Equipo Editorial AHEZ';
    const authorRole = sanitizeText(authorObj.role, 120) || 'Investigador Institucional';
    const authorAffiliation =
      sanitizeText(authorObj.affiliation, 140) || 'Acervo Histórico del Estado Zulia';

    const rawTags = Array.isArray(body.tags) ? body.tags : [];
    const tags = rawTags
      .map((t) => sanitizeText(t, 50))
      .filter(Boolean)
      .slice(0, 8);

    const rawSections = Array.isArray(body.sections) ? body.sections : [];
    const sections = rawSections
      .map((s) => {
        const rec = (s ?? {}) as Record<string, unknown>;
        const heading = sanitizeText(rec.heading, 160);
        const paragraphs = Array.isArray(rec.paragraphs)
          ? rec.paragraphs.map((p) => sanitizeText(p, 2400)).filter(Boolean)
          : [];
        return { heading, paragraphs };
      })
      .filter((s) => s.heading && s.paragraphs.length > 0);

    const rawSources = Array.isArray(body.sources) ? body.sources : [];
    const sources = rawSources
      .map((src, idx) => {
        const rec = (src ?? {}) as Record<string, unknown>;
        const sourceType: 'Fuente primaria' | 'Hemerografía' | 'Bibliografía' =
          rec.sourceType === 'Hemerografía' || rec.sourceType === 'Bibliografía'
            ? rec.sourceType
            : 'Fuente primaria';
        const citation = sanitizeText(rec.citation, 400);
        const archiveCode = sanitizeText(rec.archiveCode, 60) || undefined;
        return {
          id: sanitizeText(rec.id, 60) || `src-${Date.now()}-${idx}`,
          sourceType,
          citation,
          archiveCode,
        };
      })
      .filter((s) => s.citation);

    const isFeatured = Boolean(body.isFeatured);
    if (isFeatured) {
      store.blogPosts = store.blogPosts.map((p) => ({ ...p, isFeatured: false }));
    }

    const slug = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);

    const newPost: BlogArticleRecord = {
      id: `bol-${crypto.randomUUID()}`,
      slug: slug || `articulo-${Date.now()}`,
      articleNumber:
        sanitizeText(body.articleNumber, 60) ||
        `Art. ${String(store.blogPosts.length + 1).padStart(2, '0')} · Boletín`,
      type,
      edition: sanitizeText(body.edition, 60) || 'Vol. VII · N.º 43',
      date:
        sanitizeText(body.date, 60) ||
        new Date().toLocaleDateString('es-VE', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }),
      doiOrFolio:
        sanitizeText(body.doiOrFolio, 60) ||
        `AHEZ-BOL-${new Date().getFullYear()}-${String(store.blogPosts.length + 1).padStart(3, '0')}`,
      title,
      subtitle: subtitle || summary.slice(0, 140),
      author: {
        name: authorName,
        role: authorRole,
        affiliation: authorAffiliation,
      },
      authorOrVenue: `${authorName} · ${type}`,
      readingTimeOrSchedule:
        sanitizeText(body.readingTimeOrSchedule, 50) || '6 min de lectura',
      tags: tags.length > 0 ? tags : ['Zulia', 'Archivo Histórico'],
      featuredImage: sanitizeImageUrl(
        body.featuredImage,
        '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg'
      ),
      featuredImageAlt:
        sanitizeText(body.featuredImageAlt, 240) || `Ilustración documental: ${title}`,
      featuredImageCaption:
        sanitizeText(body.featuredImageCaption, 260) ||
        `Fig. — Registro visual asociado al artículo «${title}».`,
      summary,
      pullQuote:
        body.pullQuote && typeof body.pullQuote === 'object'
          ? {
              text: sanitizeText((body.pullQuote as Record<string, unknown>).text, 400),
              attribution:
                sanitizeText((body.pullQuote as Record<string, unknown>).attribution, 140) ||
                authorName,
            }
          : undefined,
      sections:
        sections.length > 0
          ? sections
          : [{ heading: '01. Desarrollo de la investigación', paragraphs: [summary] }],
      bodyParagraphs:
        sections.flatMap((s) => s.paragraphs).slice(0, 3) || [summary],
      sources,
      relatedReferenceCode: sanitizeText(body.relatedReferenceCode, 60) || undefined,
      status,
      isFeatured,
      updatedAt: new Date().toISOString(),
    };

    if (newPost.pullQuote && !newPost.pullQuote.text) {
      delete newPost.pullQuote;
    }

    store.blogPosts = [newPost, ...store.blogPosts];
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildBlogSheet(isFeatured ? store.blogPosts : [newPost], isFeatured),
    ]);
    res.status(201).json({
      post: newPost,
      blogPosts: store.blogPosts,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  app.put(
    '/api/admin/blog/:id',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;
    const idx = store.blogPosts.findIndex((p) => p.id === id);

    if (idx === -1) {
      res.status(404).json({ error: 'Artículo del Boletín no encontrado.' });
      return;
    }

    const existing = store.blogPosts[idx];
    const title = sanitizeText(body.title, 220) || existing.title;
    const summary = sanitizeText(body.summary, 1000) || existing.summary;
    const type = (sanitizeText(body.type, 60) || existing.type) as BulletinCategoryType;
    const status = (sanitizeText(body.status, 30) || existing.status) as BlogPublishStatus;

    if (!ALLOWED_BLOG_CATEGORIES.has(type) || !ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({ error: 'Categoría o estado de publicación inválido.' });
      return;
    }

    const authorObj = (body.author ?? existing.author) as Record<string, unknown>;
    const authorName = sanitizeText(authorObj.name, 120) || existing.author.name;
    const authorRole = sanitizeText(authorObj.role, 120) || existing.author.role;
    const authorAffiliation =
      sanitizeText(authorObj.affiliation, 140) || existing.author.affiliation;

    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => sanitizeText(t, 50)).filter(Boolean).slice(0, 8)
      : existing.tags;

    const sections = Array.isArray(body.sections)
      ? body.sections
          .map((s) => {
            const rec = (s ?? {}) as Record<string, unknown>;
            return {
              heading: sanitizeText(rec.heading, 160),
              paragraphs: Array.isArray(rec.paragraphs)
                ? rec.paragraphs.map((p) => sanitizeText(p, 2400)).filter(Boolean)
                : [],
            };
          })
          .filter((s) => s.heading && s.paragraphs.length > 0)
      : existing.sections;

    const sources = Array.isArray(body.sources)
      ? body.sources
          .map((src, sIdx) => {
            const rec = (src ?? {}) as Record<string, unknown>;
            const sourceType: 'Fuente primaria' | 'Hemerografía' | 'Bibliografía' =
              rec.sourceType === 'Hemerografía' || rec.sourceType === 'Bibliografía'
                ? rec.sourceType
                : 'Fuente primaria';
            return {
              id: sanitizeText(rec.id, 60) || `src-${Date.now()}-${sIdx}`,
              sourceType,
              citation: sanitizeText(rec.citation, 400),
              archiveCode: sanitizeText(rec.archiveCode, 60) || undefined,
            };
          })
          .filter((s) => s.citation)
      : existing.sources;

    const isFeatured =
      body.isFeatured !== undefined ? Boolean(body.isFeatured) : existing.isFeatured;
    if (isFeatured) {
      store.blogPosts = store.blogPosts.map((p) => ({ ...p, isFeatured: false }));
    }

    const updated: BlogArticleRecord = {
      ...existing,
      title,
      subtitle: sanitizeText(body.subtitle, 280) || existing.subtitle,
      type,
      edition: sanitizeText(body.edition, 60) || existing.edition,
      date: sanitizeText(body.date, 60) || existing.date,
      doiOrFolio: sanitizeText(body.doiOrFolio, 60) || existing.doiOrFolio,
      articleNumber: sanitizeText(body.articleNumber, 60) || existing.articleNumber,
      readingTimeOrSchedule:
        sanitizeText(body.readingTimeOrSchedule, 50) || existing.readingTimeOrSchedule,
      author: {
        name: authorName,
        role: authorRole,
        affiliation: authorAffiliation,
      },
      authorOrVenue: `${authorName} · ${type}`,
      tags: tags.length > 0 ? tags : existing.tags,
      featuredImage: sanitizeImageUrl(body.featuredImage, existing.featuredImage),
      featuredImageAlt:
        sanitizeText(body.featuredImageAlt, 240) || existing.featuredImageAlt,
      featuredImageCaption:
        sanitizeText(body.featuredImageCaption, 260) || existing.featuredImageCaption,
      summary,
      sections: sections.length > 0 ? sections : existing.sections,
      sources,
      relatedReferenceCode:
        body.relatedReferenceCode !== undefined
          ? sanitizeText(body.relatedReferenceCode, 60) || undefined
          : existing.relatedReferenceCode,
      status,
      isFeatured,
      updatedAt: new Date().toISOString(),
    };

    if (body.pullQuote && typeof body.pullQuote === 'object') {
      const pqText = sanitizeText((body.pullQuote as Record<string, unknown>).text, 400);
      const pqAttr =
        sanitizeText((body.pullQuote as Record<string, unknown>).attribution, 140) ||
        authorName;
      updated.pullQuote = pqText ? { text: pqText, attribution: pqAttr } : undefined;
    }

    store.blogPosts[idx] = updated;
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildBlogSheet(isFeatured ? store.blogPosts : [updated], isFeatured),
    ]);
    res.json({
      post: updated,
      blogPosts: store.blogPosts,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  app.delete(
    '/api/admin/blog/:id',
    requireAdminAuth,
    requirePermission('blog', 'exportDelete'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const next = store.blogPosts.filter((p) => p.id !== id);
    if (next.length === store.blogPosts.length) {
      res.status(404).json({ error: 'Artículo no encontrado.' });
      return;
    }
    store.blogPosts = next;
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await deleteSheetRowsIfAutoEnabled(
      store,
      'Boletin',
      'ID_Articulo',
      [id]
    );
    res.json({
      blogPosts: store.blogPosts,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Inventory Database Bulk Import (Google Sheets / CSV / XLSX)
  app.post(
    '/api/admin/inventory/bulk',
    requireAdminAuth,
    requirePermission('inventory', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const body = (req.body ?? {}) as {
        items?: unknown[];
        duplicateMode?: 'skip' | 'update';
      };

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        res.status(400).json({
          error: 'No se recibieron registros para importar al inventario.',
        });
        return;
      }
      if (rawItems.length > 500) {
        res.status(400).json({
          error: 'El lote excede el máximo de 500 registros por carga masiva.',
        });
        return;
      }

      const duplicateMode = body.duplicateMode === 'update' ? 'update' : 'skip';
      const year = new Date().getFullYear();
      let autoSeq = store.inventory.length + 1;

      const nextInventory = [...store.inventory];
      const existingByRegId = new Map<string, number>();
      nextInventory.forEach((item, idx) => {
        existingByRegId.set(item.registroId.toLowerCase(), idx);
      });

      const createdRecords: InventoryRecord[] = [];
      const updatedRecords: InventoryRecord[] = [];
      let updatedCount = 0;
      let skippedCount = 0;
      const rowErrors: string[] = [];

      for (let i = 0; i < rawItems.length; i += 1) {
        const raw = (rawItems[i] ?? {}) as Record<string, unknown>;
        const rowLabel = `Fila ${i + 1}`;
        const title = sanitizeText(raw.title, 260);
        const topographicSignature = sanitizeText(raw.topographicSignature, 100);

        if (!title || !topographicSignature) {
          skippedCount += 1;
          rowErrors.push(
            `${rowLabel}: falta Título o Signatura Topográfica (omitida).`
          );
          continue;
        }

        const rawClassNormalized = sanitizeText(raw.recordClass, 40)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const recordClass: InventoryClassType =
          rawClassNormalized.includes('fondo') ? 'Fondo Documental' : 'Colección';

        let registroId = sanitizeText(raw.registroId, 60);
        if (!registroId) {
          while (
            existingByRegId.has(`inv-${year}-${String(autoSeq).padStart(4, '0')}`)
          ) {
            autoSeq += 1;
          }
          registroId = `INV-${year}-${String(autoSeq).padStart(4, '0')}`;
          autoSeq += 1;
        }

        const rawDate = sanitizeText(raw.registrationDate, 20);
        const registrationDate = isIsoDateString(rawDate)
          ? rawDate
          : new Date().toISOString().slice(0, 10);

        const copiesCount = Math.max(
          1,
          Math.min(9999, Math.floor(Number(raw.copiesCount) || 1))
        );

        const existingIndex = existingByRegId.get(registroId.toLowerCase());
        if (existingIndex !== undefined) {
          if (duplicateMode === 'skip' || existingIndex < 0) {
            skippedCount += 1;
            rowErrors.push(
              `${rowLabel} (${registroId}): ID ya existente (omitido).`
            );
            continue;
          }
          const existing = nextInventory[existingIndex];
          const updatedRecord: InventoryRecord = {
            ...existing,
            registroId,
            registrationDate,
            analyst:
              sanitizeText(raw.analyst, 120) ||
              existing.analyst ||
              authReq.adminStaff?.fullName ||
              'Analista de Catalogación',
            recordClass,
            title,
            subtitle: sanitizeText(raw.subtitle, 280),
            edition: sanitizeText(raw.edition, 120),
            collection:
              sanitizeText(raw.collection, 140) ||
              existing.collection ||
              (recordClass === 'Fondo Documental'
                ? 'Archivo Histórico'
                : 'Biblioteca de Temas Zulianos'),
            tome: sanitizeText(raw.tome, 80),
            volume: sanitizeText(raw.volume, 80),
            copiesCount,
            authors: sanitizeText(raw.authors, 240),
            analyticalSummary: sanitizeText(raw.analyticalSummary, 2500),
            contentTags: parseContentTags(raw.contentTags),
            publisher: sanitizeText(raw.publisher, 180),
            publicationDate: sanitizeText(raw.publicationDate, 60),
            language: sanitizeText(raw.language, 60) || 'Español',
            topographicSignature,
            isbn: sanitizeText(raw.isbn, 60),
            issn: sanitizeText(raw.issn, 60),
            location: sanitizeText(raw.location, 220),
            imageUrl:
              raw.imageUrl !== undefined
                ? sanitizeOptionalImageUrl(raw.imageUrl)
                : existing.imageUrl,
            observations: sanitizeText(raw.observations, 1200),
            updatedAt: new Date().toISOString(),
          };
          updatedRecord.qrPayload = buildInventoryQrPayload(updatedRecord);
          nextInventory[existingIndex] = updatedRecord;
          updatedRecords.push(updatedRecord);
          updatedCount += 1;
          continue;
        }

        const newRecord: InventoryRecord = {
          id: `inv-${crypto.randomUUID()}`,
          registroId,
          registrationDate,
          analyst:
            sanitizeText(raw.analyst, 120) ||
            authReq.adminStaff?.fullName ||
            'Analista de Catalogación',
          recordClass,
          title,
          subtitle: sanitizeText(raw.subtitle, 280),
          edition: sanitizeText(raw.edition, 120),
          collection:
            sanitizeText(raw.collection, 140) ||
            (recordClass === 'Fondo Documental'
              ? 'Archivo Histórico'
              : 'Biblioteca de Temas Zulianos'),
          tome: sanitizeText(raw.tome, 80),
          volume: sanitizeText(raw.volume, 80),
          copiesCount,
          authors: sanitizeText(raw.authors, 240),
          analyticalSummary: sanitizeText(raw.analyticalSummary, 2500),
          contentTags: parseContentTags(raw.contentTags),
          publisher: sanitizeText(raw.publisher, 180),
          publicationDate: sanitizeText(raw.publicationDate, 60),
          language: sanitizeText(raw.language, 60) || 'Español',
          topographicSignature,
          isbn: sanitizeText(raw.isbn, 60),
          issn: sanitizeText(raw.issn, 60),
          location: sanitizeText(raw.location, 220),
          imageUrl: sanitizeOptionalImageUrl(raw.imageUrl),
          observations: sanitizeText(raw.observations, 1200),
          updatedAt: new Date().toISOString(),
        };
        newRecord.qrPayload = buildInventoryQrPayload(newRecord);

        createdRecords.push(newRecord);
        existingByRegId.set(registroId.toLowerCase(), -1);
      }

      store.inventory = [...createdRecords.reverse(), ...nextInventory];
      writeStore(store);
      markStoreHydratedNow();

      const changedRecords = [...createdRecords, ...updatedRecords];
      const sheetsSync =
        changedRecords.length > 0
          ? await syncSheetsIfAutoEnabled(store, [
              buildInventorySheet(changedRecords),
            ])
          : { synced: false, message: 'Sin registros nuevos o actualizados para sincronizar.' };

      res.status(201).json({
        createdCount: createdRecords.length,
        updatedCount,
        skippedCount,
        errors: rowErrors.slice(0, 20),
        inventory: store.inventory,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  // Admin: Inventory Database CRUD
  app.post(
    '/api/admin/inventory',
    requireAdminAuth,
    requirePermission('inventory', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const title = sanitizeText(body.title, 260);
      const topographicSignature = sanitizeText(body.topographicSignature, 100);
      const recordClass = sanitizeText(body.recordClass, 40) as InventoryClassType;

      if (!title || !topographicSignature) {
        res.status(400).json({
          error: 'Ingrese al menos el Título y la Signatura Topográfica del ejemplar.',
        });
        return;
      }

      if (!ALLOWED_INVENTORY_CLASSES.has(recordClass)) {
        res.status(400).json({
          error: 'Seleccione una clase válida: Fondo Documental o Colección.',
        });
        return;
      }

      let registroId = sanitizeText(body.registroId, 60);
      if (!registroId) {
        const year = new Date().getFullYear();
        let seq = store.inventory.length + 1;
        while (
          store.inventory.some(
            (item) =>
              item.registroId.toLowerCase() ===
              `inv-${year}-${String(seq).padStart(4, '0')}`
          )
        ) {
          seq += 1;
        }
        registroId = `INV-${year}-${String(seq).padStart(4, '0')}`;
      } else if (
        store.inventory.some(
          (item) => item.registroId.toLowerCase() === registroId.toLowerCase()
        )
      ) {
        res.status(409).json({
          error: `Ya existe un registro de inventario con el ID «${registroId}».`,
        });
        return;
      }

      const rawDate = sanitizeText(body.registrationDate, 20);
      const registrationDate = isIsoDateString(rawDate)
        ? rawDate
        : new Date().toISOString().slice(0, 10);

      const copiesCount = Math.max(
        1,
        Math.min(9999, Math.floor(Number(body.copiesCount) || 1))
      );

      const newRecord: InventoryRecord = {
        id: `inv-${crypto.randomUUID()}`,
        registroId,
        registrationDate,
        analyst:
          sanitizeText(body.analyst, 120) ||
          authReq.adminStaff?.fullName ||
          'Analista de Catalogación',
        recordClass,
        title,
        subtitle: sanitizeText(body.subtitle, 280),
        edition: sanitizeText(body.edition, 120),
        collection:
          sanitizeText(body.collection, 140) ||
          (recordClass === 'Fondo Documental'
            ? 'Archivo Histórico'
            : 'Biblioteca de Temas Zulianos'),
        tome: sanitizeText(body.tome, 80),
        volume: sanitizeText(body.volume, 80),
        copiesCount,
        authors: sanitizeText(body.authors, 240),
        analyticalSummary: sanitizeText(body.analyticalSummary, 2500),
        contentTags: parseContentTags(body.contentTags),
        publisher: sanitizeText(body.publisher, 180),
        publicationDate: sanitizeText(body.publicationDate, 60),
        language: sanitizeText(body.language, 60) || 'Español',
        topographicSignature,
        isbn: sanitizeText(body.isbn, 60),
        issn: sanitizeText(body.issn, 60),
        location: sanitizeText(body.location, 220),
        imageUrl: sanitizeOptionalImageUrl(body.imageUrl),
        observations: sanitizeText(body.observations, 1200),
        updatedAt: new Date().toISOString(),
      };
      newRecord.qrPayload = buildInventoryQrPayload(newRecord);

      store.inventory = [newRecord, ...store.inventory];
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildInventorySheet([newRecord]),
      ]);
      res.status(201).json({
        record: newRecord,
        inventory: store.inventory,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.put(
    '/api/admin/inventory/:id',
    requireAdminAuth,
    requirePermission('inventory', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const idx = store.inventory.findIndex((item) => item.id === id);

      if (idx === -1) {
        res.status(404).json({ error: 'Registro de inventario no encontrado.' });
        return;
      }

      const existing = store.inventory[idx];
      const title =
        body.title !== undefined ? sanitizeText(body.title, 260) : existing.title;
      const topographicSignature =
        body.topographicSignature !== undefined
          ? sanitizeText(body.topographicSignature, 100)
          : existing.topographicSignature;
      const recordClass = (
        body.recordClass !== undefined
          ? sanitizeText(body.recordClass, 40)
          : existing.recordClass
      ) as InventoryClassType;

      if (!title || !topographicSignature) {
        res.status(400).json({
          error: 'El Título y la Signatura Topográfica son obligatorios.',
        });
        return;
      }

      if (!ALLOWED_INVENTORY_CLASSES.has(recordClass)) {
        res.status(400).json({
          error: 'Clase inválida. Debe ser Fondo Documental o Colección.',
        });
        return;
      }

      const nextRegistroId =
        body.registroId !== undefined
          ? sanitizeText(body.registroId, 60) || existing.registroId
          : existing.registroId;

      if (
        store.inventory.some(
          (item) =>
            item.id !== id &&
            item.registroId.toLowerCase() === nextRegistroId.toLowerCase()
        )
      ) {
        res.status(409).json({
          error: `Ya existe otro registro de inventario con el ID «${nextRegistroId}».`,
        });
        return;
      }

      const rawDate =
        body.registrationDate !== undefined
          ? sanitizeText(body.registrationDate, 20)
          : existing.registrationDate;

      const updated: InventoryRecord = {
        ...existing,
        registroId: nextRegistroId,
        registrationDate: isIsoDateString(rawDate) ? rawDate : existing.registrationDate,
        analyst:
          body.analyst !== undefined
            ? sanitizeText(body.analyst, 120) || existing.analyst
            : existing.analyst,
        recordClass,
        title,
        subtitle:
          body.subtitle !== undefined
            ? sanitizeText(body.subtitle, 280)
            : existing.subtitle,
        edition:
          body.edition !== undefined
            ? sanitizeText(body.edition, 120)
            : existing.edition,
        collection:
          body.collection !== undefined
            ? sanitizeText(body.collection, 140)
            : existing.collection,
        tome: body.tome !== undefined ? sanitizeText(body.tome, 80) : existing.tome,
        volume:
          body.volume !== undefined ? sanitizeText(body.volume, 80) : existing.volume,
        copiesCount:
          body.copiesCount !== undefined
            ? Math.max(1, Math.min(9999, Math.floor(Number(body.copiesCount) || 1)))
            : existing.copiesCount,
        authors:
          body.authors !== undefined
            ? sanitizeText(body.authors, 240)
            : existing.authors,
        analyticalSummary:
          body.analyticalSummary !== undefined
            ? sanitizeText(body.analyticalSummary, 2500)
            : existing.analyticalSummary,
        contentTags:
          body.contentTags !== undefined
            ? parseContentTags(body.contentTags)
            : existing.contentTags,
        publisher:
          body.publisher !== undefined
            ? sanitizeText(body.publisher, 180)
            : existing.publisher,
        publicationDate:
          body.publicationDate !== undefined
            ? sanitizeText(body.publicationDate, 60)
            : existing.publicationDate,
        language:
          body.language !== undefined
            ? sanitizeText(body.language, 60) || 'Español'
            : existing.language,
        topographicSignature,
        isbn: body.isbn !== undefined ? sanitizeText(body.isbn, 60) : existing.isbn,
        issn: body.issn !== undefined ? sanitizeText(body.issn, 60) : existing.issn,
        location:
          body.location !== undefined
            ? sanitizeText(body.location, 220)
            : existing.location,
        imageUrl:
          body.imageUrl !== undefined
            ? sanitizeOptionalImageUrl(body.imageUrl)
            : existing.imageUrl,
        observations:
          body.observations !== undefined
            ? sanitizeText(body.observations, 1200)
            : existing.observations,
        updatedAt: new Date().toISOString(),
      };
      updated.qrPayload = buildInventoryQrPayload(updated);

      store.inventory[idx] = updated;
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildInventorySheet([updated]),
      ]);
      res.json({
        record: updated,
        inventory: store.inventory,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.delete(
    '/api/admin/inventory/:id',
    requireAdminAuth,
    requirePermission('inventory', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const target = store.inventory.find((item) => item.id === id);
      if (!target) {
        res.status(404).json({ error: 'Registro de inventario no encontrado.' });
        return;
      }
      store.inventory = store.inventory.filter((item) => item.id !== id);
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Inventario',
        'ID_Registro',
        [target.registroId]
      );
      res.json({
        inventory: store.inventory,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  // Admin: Registered Visitors / Researchers Directory
  app.post(
    '/api/admin/users',
    requireAdminAuth,
    requirePermission('users', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Record<string, unknown>;
    const cedula = sanitizeText(body.cedula, 40);
    const firstName = sanitizeText(body.firstName, 80);
    const lastName = sanitizeText(body.lastName, 80);
    const phone = sanitizeText(body.phone, 40);
    const email = sanitizeText(body.email, 140);
    const municipality = sanitizeText(body.municipality, 80);
    const parish = sanitizeText(body.parish, 80);
    const profile = sanitizeText(body.profile, 60) as UserProfileType;

    if (!cedula || !firstName || !lastName || !email || !municipality || !parish) {
      res.status(400).json({ error: 'Complete todos los campos del perfil de usuario.' });
      return;
    }
    if (!ALLOWED_USER_PROFILES.has(profile)) {
      res.status(400).json({ error: 'Perfil de usuario inválido.' });
      return;
    }
    if (findRegisteredUserByCedula(store.registeredUsers, cedula)) {
      res.status(409).json({ error: 'Ya existe un investigador registrado con esa cédula.' });
      return;
    }

    const newUser: RegisteredUser = {
      id: `usr-${crypto.randomUUID()}`,
      cedula,
      normalizedCedula: normalizeCedula(cedula),
      firstName,
      lastName,
      phone,
      email,
      municipality,
      parish,
      profile,
      createdAt: new Date().toISOString(),
    };

    store.registeredUsers = [newUser, ...store.registeredUsers];
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildUsersSheet([newUser]),
    ]);
    res.status(201).json({
      user: newUser,
      registeredUsers: store.registeredUsers,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  app.patch(
    '/api/admin/users/:id',
    requireAdminAuth,
    requirePermission('users', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;
    const user = store.registeredUsers.find((u) => u.id === id);

    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }

    if (body.firstName !== undefined) {
      user.firstName = sanitizeText(body.firstName, 80) || user.firstName;
    }
    if (body.lastName !== undefined) {
      user.lastName = sanitizeText(body.lastName, 80) || user.lastName;
    }
    if (body.phone !== undefined) {
      user.phone = sanitizeText(body.phone, 40) || user.phone;
    }
    if (body.email !== undefined) {
      const nextEmail = sanitizeText(body.email, 140);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        res.status(400).json({ error: 'Correo electrónico inválido.' });
        return;
      }
      user.email = nextEmail;
    }
    if (body.municipality !== undefined) {
      user.municipality = sanitizeText(body.municipality, 80) || user.municipality;
    }
    if (body.parish !== undefined) {
      user.parish = sanitizeText(body.parish, 80) || user.parish;
    }
    if (body.profile !== undefined) {
      const nextProfile = sanitizeText(body.profile, 60) as UserProfileType;
      if (!ALLOWED_USER_PROFILES.has(nextProfile)) {
        res.status(400).json({ error: 'Perfil de usuario inválido.' });
        return;
      }
      user.profile = nextProfile;
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildUsersSheet([user]),
    ]);
    res.json({
      user,
      registeredUsers: store.registeredUsers,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Role Permissions Matrix
  app.put(
    '/api/admin/roles',
    requireAdminAuth,
    requirePermission('users', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as { roles?: unknown[] };
      if (!Array.isArray(body.roles) || body.roles.length === 0) {
        res.status(400).json({ error: 'Lista de roles y permisos inválida.' });
        return;
      }

      const sanitizedRoles: AdminRoleDefinition[] = [];
      for (const rawRole of body.roles) {
        const r = (rawRole ?? {}) as Record<string, unknown>;
        const id = sanitizeText(r.id, 60);
        const name = sanitizeText(r.name, 80);
        if (!id || !name) continue;
        if (id === 'role-superadmin') {
          sanitizedRoles.push(createSuperAdminRole());
          continue;
        }
        const rawPerms = (r.permissions ?? {}) as Record<string, Record<string, unknown>>;
        const permissions = {} as AdminRoleDefinition['permissions'];
        for (const mod of PERMISSION_MODULES) {
          const p = rawPerms[mod] ?? {};
          permissions[mod] = {
            view: Boolean(p.view),
            createEdit: Boolean(p.createEdit),
            approveManage: Boolean(p.approveManage),
            exportDelete: Boolean(p.exportDelete),
          };
        }
        sanitizedRoles.push({
          id,
          name,
          description: sanitizeText(r.description, 240),
          isSystemDefault: Boolean(r.isSystemDefault),
          isProtected: false,
          permissions,
        });
      }

      if (!sanitizedRoles.some((r) => r.id === 'role-superadmin')) {
        sanitizedRoles.unshift(createSuperAdminRole());
      }

      if (sanitizedRoles.length === 0) {
        res.status(400).json({ error: 'No se recibieron roles válidos.' });
        return;
      }

      store.roles = sanitizedRoles;
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildRolesSheet(store.roles, true),
        buildStaffSheet(store.staffAccounts, store.roles, true),
      ]);
      res.json({
        roles: store.roles,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  // Admin: Institutional Staff Accounts
  app.post(
    '/api/admin/staff',
    requireAdminAuth,
    requirePermission('users', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const fullName = sanitizeText(body.fullName, 120);
      const cedula = sanitizeText(body.cedula, 40);
      const email = sanitizeText(body.email, 140).toLowerCase();
      const department = sanitizeText(body.department, 120);
      const roleId = sanitizeText(body.roleId, 60);
      const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';

      if (!fullName || !cedula || !email || !department || !roleId) {
        res.status(400).json({ error: 'Complete todos los campos del funcionario institucional.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
        return;
      }
      if (store.staffAccounts.some((s) => s.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo.' });
        return;
      }
      if (!store.roles.some((r) => r.id === roleId)) {
        res.status(400).json({ error: 'El rol asignado no existe.' });
        return;
      }
      if (rawPassword && rawPassword.length < 4) {
        res.status(400).json({
          error: 'La contraseña asignada debe tener al menos 4 caracteres.',
        });
        return;
      }

      const salt = rawPassword ? crypto.randomBytes(16).toString('hex') : undefined;
      const hash =
        rawPassword && salt ? hashPasswordWithSalt(rawPassword, salt) : undefined;

      const staff: StaffAccount = {
        id: `stf-${crypto.randomUUID()}`,
        fullName,
        cedula,
        email,
        department,
        roleId,
        status: body.status === 'Suspendido' ? 'Suspendido' : 'Activo',
        isProtected: false,
        passwordSalt: salt,
        passwordHash: hash,
        lastActiveAt: new Date().toISOString(),
      };

      store.staffAccounts = [...store.staffAccounts, staff];
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildStaffSheet([staff], store.roles),
      ]);
      res.status(201).json({
        staff: sanitizeStaffForClient(staff),
        staffAccounts: store.staffAccounts.map(sanitizeStaffForClient),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.patch(
    '/api/admin/staff/:id',
    requireAdminAuth,
    requirePermission('users', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const body = req.body as Record<string, unknown>;
      const target = store.staffAccounts.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Cuenta de personal no encontrada.' });
        return;
      }

      const isProtectedTarget = Boolean(
        target.isProtected ||
          target.email.toLowerCase() === 'edgar@morales.com' ||
          target.id === 'stf-superadmin-edgar'
      );

      if (isProtectedTarget) {
        if (
          (body.roleId !== undefined && sanitizeText(body.roleId, 60) !== 'role-superadmin') ||
          body.status === 'Suspendido'
        ) {
          res.status(403).json({
            error:
              'La cuenta del Superadministrador principal está protegida y no puede suspenderse ni cambiar de rol.',
          });
          return;
        }
      }

      if (body.roleId !== undefined) {
        const nextRole = sanitizeText(body.roleId, 60);
        if (!store.roles.some((r) => r.id === nextRole)) {
          res.status(400).json({ error: 'Rol inválido.' });
          return;
        }
        target.roleId = nextRole;
      }
      if (body.status === 'Activo' || body.status === 'Suspendido') {
        target.status = body.status;
      }
      if (body.department !== undefined) {
        target.department = sanitizeText(body.department, 120) || target.department;
      }

      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildStaffSheet([target], store.roles),
      ]);
      res.json({
        staff: sanitizeStaffForClient(target),
        staffAccounts: store.staffAccounts.map(sanitizeStaffForClient),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.delete(
    '/api/admin/staff/:id',
    requireAdminAuth,
    requirePermission('users', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const target = store.staffAccounts.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Cuenta de personal no encontrada.' });
        return;
      }

      const isProtectedTarget = Boolean(
        target.isProtected ||
          target.email.toLowerCase() === 'edgar@morales.com' ||
          target.id === 'stf-superadmin-edgar' ||
          target.roleId === 'role-superadmin'
      );

      if (isProtectedTarget) {
        res.status(403).json({
          error:
            'El usuario Superadministrador principal está protegido y nunca puede ser eliminado.',
        });
        return;
      }

      store.staffAccounts = store.staffAccounts.filter((s) => s.id !== id);
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Personal',
        'ID_Personal',
        [id]
      );
      res.json({
        staffAccounts: store.staffAccounts.map(sanitizeStaffForClient),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  return app;
}
