import {
  generateStaffCode,
  getInstitutionSiglas,
  resolveInstitutionSiglasMap,
} from './institutionIds.ts';
import {
  ALL_INSTITUTIONS_VALUE,
  createSaltedPasswordHash,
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
} from './seedData.ts';
import type {
  ArchiveNetworkMember,
  ArchiveStoreState,
  AvailabilityConfig,
  BlogArticleRecord,
  EmailCampaignBlock,
  EmailCampaignBlockType,
  ExternalSheetSourceConfig,
  GuidedTourEducationLevel,
  GuidedTourOriginType,
  GuidedTourRecord,
  GuidedTourStatus,
  GuidedTourVisitorType,
  HeritageReportRecord,
  HeritageReportSource,
  HeritageReportStatus,
  InventoryAccessibilityOption,
  InventoryRecord,
  MessageTemplate,
  MessageTemplateChannel,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  AdminRoleDefinition,
  StaffAccount,
  SystemGeneralConfig,
} from './types.ts';

const ALLOWED_GOOGLE_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

export type GoogleSheetTableName =
  | 'Reservaciones'
  | 'Inventario'
  | 'Prestamos'
  | 'Usuarios'
  | 'Blog'
  | 'Prensa'
  | 'Suscriptores'
  | 'Campanas'
  | 'Campanas_Prensa'
  | 'Personal'
  | 'Roles'
  | 'Configuracion'
  | 'Plantillas'
  | 'Informes_Patrimonio'
  | 'Visitas_Guiadas';

export interface GoogleSheetSyncPayload {
  sheetName: GoogleSheetTableName;
  keyField: string;
  headers: string[];
  rows: Array<Record<string, string | number | boolean>>;
  replaceAll?: boolean;
}

export function validateGoogleSheetsWebhookUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'La URL del webhook no tiene un formato válido.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'La URL de Google Apps Script debe utilizar el protocolo seguro HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'La URL no debe incluir credenciales embebidas.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_GOOGLE_HOSTS.has(hostname)) {
    return {
      valid: false,
      error:
        'Solo se permiten dominios oficiales de Google Apps Script (script.google.com o script.googleusercontent.com).',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

function sanitizeSheetCell(value: unknown): string {
  const str = String(value ?? '');
  if (!str) return '';
  if (/^[=@\t\r]/.test(str) || /^[+-][A-Za-z(]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function forceSheetTextCell(value: unknown): string {
  const str = String(value ?? '');
  if (!str) return '';
  return str.startsWith("'") ? str : `'${str}`;
}

function formatPasswordForSheet(salt?: string, hash?: string): string {
  if (!salt || !hash) return '';
  return `scrypt$${salt}$${hash}`;
}

function parsePasswordFromSheet(
  rawCell: string,
  fallback?: { salt?: string; hash?: string }
): { passwordSalt?: string; passwordHash?: string } {
  const trimmed = rawCell.trim();
  if (!trimmed) {
    return {
      passwordSalt: fallback?.salt,
      passwordHash: fallback?.hash,
    };
  }
  const scryptMatch = trimmed.match(/^scrypt\$([a-f0-9]+)\$([a-f0-9]+)$/i);
  if (scryptMatch) {
    return {
      passwordSalt: scryptMatch[1],
      passwordHash: scryptMatch[2],
    };
  }
  if (trimmed.length >= 4 && trimmed.length <= 128) {
    const hashed = createSaltedPasswordHash(trimmed);
    return {
      passwordSalt: hashed.salt,
      passwordHash: hashed.hash,
    };
  }
  return {
    passwordSalt: fallback?.salt,
    passwordHash: fallback?.hash,
  };
}

export interface GoogleSheetRowPayload {
  ID_Reserva: string;
  Fecha_Cita: string;
  Hora_Cita: string;
  Estado: string;
  Nombre_Investigador: string;
  Cedula: string;
  Correo: string;
  Telefono: string;
  Municipio: string;
  Parroquia: string;
  Perfil_Usuario: string;
  Tipo_Registro: string;
  Institucion: string;
  Institucion_Solicitada: string;
  Tema_Consulta: string;
  Cantidad_Items: number;
  Signaturas_Solicitadas: string;
  Titulos_Solicitados: string;
  Archivologo_Asignado: string;
  Notas_Internas: string;
  Fecha_Creacion: string;
}

export const RESERVATIONS_HEADERS: string[] = [
  'ID_Reserva',
  'Fecha_Cita',
  'Hora_Cita',
  'Estado',
  'Nombre_Investigador',
  'Cedula',
  'Correo',
  'Telefono',
  'Municipio',
  'Parroquia',
  'Perfil_Usuario',
  'Tipo_Registro',
  'Institucion',
  'Institucion_Solicitada',
  'Tema_Consulta',
  'Cantidad_Items',
  'Signaturas_Solicitadas',
  'Titulos_Solicitados',
  'Archivologo_Asignado',
  'Notas_Internas',
  'Fecha_Creacion',
];

export function mapReservationToSheetRow(
  reservation: ReadingRoomReservation
): GoogleSheetRowPayload {
  const requestedInstitution =
    reservation.institution ||
    reservation.items.find((it) => Boolean(it.institution))?.institution ||
    DEFAULT_INSTITUTION;
  return {
    ID_Reserva: sanitizeSheetCell(reservation.reservationCode),
    Fecha_Cita: sanitizeSheetCell(reservation.date),
    Hora_Cita: sanitizeSheetCell(reservation.timeSlot),
    Estado: sanitizeSheetCell(reservation.status),
    Nombre_Investigador: sanitizeSheetCell(reservation.visitorName),
    Cedula: sanitizeSheetCell(reservation.visitorIdNumber),
    Correo: sanitizeSheetCell(reservation.visitorEmail),
    Telefono: sanitizeSheetCell(reservation.visitorPhone || 'No indicado'),
    Municipio: sanitizeSheetCell(reservation.municipality || 'No especificado'),
    Parroquia: sanitizeSheetCell(reservation.parish || 'No especificada'),
    Perfil_Usuario: sanitizeSheetCell(reservation.userProfile || 'Investigador'),
    Tipo_Registro: sanitizeSheetCell(
      reservation.registrationType || 'Usuario No Registrado'
    ),
    Institucion: sanitizeSheetCell(reservation.affiliation || 'Investigador independiente'),
    Institucion_Solicitada: sanitizeSheetCell(requestedInstitution),
    Tema_Consulta: sanitizeSheetCell(reservation.researchTopic),
    Cantidad_Items: reservation.items.length,
    Signaturas_Solicitadas: sanitizeSheetCell(
      reservation.items.map((item) => item.referenceCode).join(' | ')
    ),
    Titulos_Solicitados: sanitizeSheetCell(
      reservation.items.map((item) => item.title).join(' | ')
    ),
    Archivologo_Asignado: sanitizeSheetCell(reservation.assignedArchivist || ''),
    Notas_Internas: sanitizeSheetCell(reservation.internalNotes || ''),
    Fecha_Creacion: sanitizeSheetCell(reservation.createdAt),
  };
}

export function buildReservationsSheet(
  reservations: ReadingRoomReservation[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Reservaciones',
    keyField: 'ID_Reserva',
    headers: RESERVATIONS_HEADERS,
    rows: reservations.map((r) => ({ ...mapReservationToSheetRow(r) })),
    replaceAll,
  };
}

export const INVENTORY_HEADERS: string[] = [
  'ID_Interno',
  'ID_Registro',
  'Fecha_Registro',
  'Analista',
  'Tipo de Registro',
  'Institucion',
  'Titulo',
  'Subtitulo',
  'Edicion',
  'Colección de Libros',
  'Tomo',
  'Volumen',
  'Numero_Ejemplares',
  'Autores',
  'Resumen_Analitico',
  'Palabras_Clave',
  'Editorial',
  'Fecha_Publicacion',
  'Idioma',
  'Signatura_Topografica',
  'ISBN',
  'ISSN',
  'Ubicacion_Fisica',
  'URL_Imagen',
  'Observaciones',
  'QR_Payload',
  'Actualizado_En',
  'Sub-Fondo',
  'Estado_Conservacion',
  'Accesibilidad_Consulta',
];

export function mapInventoryToSheetRow(
  item: InventoryRecord,
  customSiglas?: Record<string, string>
): Record<string, string | number | boolean> {
  const institution = item.institution || DEFAULT_INSTITUTION;
  const fallbackQr = JSON.stringify({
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

  return {
    ID_Interno: sanitizeSheetCell(item.id),
    ID_Registro: sanitizeSheetCell(item.registroId),
    Fecha_Registro: sanitizeSheetCell(item.registrationDate),
    Analista: sanitizeSheetCell(item.analyst),
    'Tipo de Registro': sanitizeSheetCell(item.recordClass),
    Institucion: sanitizeSheetCell(institution),
    Titulo: sanitizeSheetCell(item.title),
    Subtitulo: sanitizeSheetCell(item.subtitle),
    Edicion: sanitizeSheetCell(item.edition),
    'Colección de Libros': sanitizeSheetCell(item.collection),
    Tomo: sanitizeSheetCell(item.tome),
    Volumen: sanitizeSheetCell(item.volume),
    Numero_Ejemplares: Number(item.copiesCount || 1),
    Autores: sanitizeSheetCell(item.authors),
    Resumen_Analitico: sanitizeSheetCell(item.analyticalSummary),
    Palabras_Clave: sanitizeSheetCell(
      Array.isArray(item.contentTags) ? item.contentTags.join(', ') : ''
    ),
    Editorial: sanitizeSheetCell(item.publisher),
    Fecha_Publicacion: sanitizeSheetCell(item.publicationDate),
    Idioma: sanitizeSheetCell(item.language || 'Español'),
    Signatura_Topografica: sanitizeSheetCell(item.topographicSignature),
    ISBN: sanitizeSheetCell(item.isbn),
    ISSN: sanitizeSheetCell(item.issn),
    Ubicacion_Fisica: sanitizeSheetCell(item.location),
    URL_Imagen: sanitizeSheetCell(item.imageUrl),
    Observaciones: sanitizeSheetCell(item.observations),
    QR_Payload: sanitizeSheetCell(item.qrPayload || fallbackQr),
    Actualizado_En: sanitizeSheetCell(item.updatedAt),
    'Sub-Fondo': sanitizeSheetCell(item.subFondo || ''),
    Estado_Conservacion: sanitizeSheetCell(
      item.conservationState || DEFAULT_CONSERVATION_STATES[0]
    ),
    Accesibilidad_Consulta: sanitizeSheetCell(
      item.accessibility || DEFAULT_ACCESSIBILITY_OPTIONS[0].name
    ),
  };
}

export function buildInventorySheet(
  records: InventoryRecord[],
  replaceAll = false,
  customSiglas?: Record<string, string>
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Inventario',
    keyField: 'ID_Registro',
    headers: INVENTORY_HEADERS,
    rows: records.map((item) => mapInventoryToSheetRow(item, customSiglas)),
    replaceAll,
  };
}

export const LOANS_HEADERS: string[] = [
  'ID_Interno',
  'Codigo_Prestamo',
  'Codigo_Reserva',
  'ID_Reserva_Interno',
  'Institucion',
  'Fecha',
  'Hora_Turno',
  'Mesa_Sala',
  'Custodio',
  'Nombre_Investigador',
  'Cedula',
  'Correo',
  'Estado',
  'Hora_Entrega',
  'Hora_Limite',
  'Hora_Devolucion',
  'Materiales_Detalle',
  'Items_JSON',
  'Notas',
  'Fecha_Creacion',
];

export function buildLoansSheet(
  loans: ReadingRoomLoan[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Prestamos',
    keyField: 'Codigo_Prestamo',
    headers: LOANS_HEADERS,
    rows: loans.map((loan) => ({
      ID_Interno: sanitizeSheetCell(loan.id),
      Codigo_Prestamo: sanitizeSheetCell(loan.loanCode),
      Codigo_Reserva: sanitizeSheetCell(loan.reservationCode || 'SALA-DIRECTO'),
      ID_Reserva_Interno: sanitizeSheetCell(loan.reservationId || ''),
      Institucion: sanitizeSheetCell(
        loan.institution || loan.items[0]?.institution || DEFAULT_INSTITUTION
      ),
      Fecha: sanitizeSheetCell(loan.date),
      Hora_Turno: sanitizeSheetCell(loan.timeSlot),
      Mesa_Sala: sanitizeSheetCell(loan.tableNumber),
      Custodio: sanitizeSheetCell(loan.custodianName),
      Nombre_Investigador: sanitizeSheetCell(loan.visitorName),
      Cedula: sanitizeSheetCell(loan.visitorIdNumber),
      Correo: sanitizeSheetCell(loan.visitorEmail),
      Estado: sanitizeSheetCell(loan.status),
      Hora_Entrega: sanitizeSheetCell(loan.checkedOutAt || ''),
      Hora_Limite: sanitizeSheetCell(loan.dueTime),
      Hora_Devolucion: sanitizeSheetCell(loan.returnedAt || ''),
      Materiales_Detalle: sanitizeSheetCell(
        loan.items
          .map((it) => `${it.referenceCode} - ${it.title} (${it.itemStatus})`)
          .join(' | ')
      ),
      Items_JSON: sanitizeSheetCell(JSON.stringify(loan.items || [])),
      Notas: sanitizeSheetCell(loan.notes || ''),
      Fecha_Creacion: sanitizeSheetCell(loan.createdAt),
    })),
    replaceAll,
  };
}

export const USERS_HEADERS: string[] = [
  'ID_Usuario',
  'Cedula',
  'Nombres',
  'Apellidos',
  'Telefono',
  'Correo',
  'Municipio',
  'Parroquia',
  'Perfil',
  'Institucion',
  'Fecha_Cumpleanos',
  'Fecha_Registro',
  'Contrasena',
  'Autoriza_Emails',
  'Fecha_Baja_Email',
];

export function buildUsersSheet(
  users: RegisteredUser[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Usuarios',
    keyField: 'Cedula',
    headers: USERS_HEADERS,
    rows: users.map((u) => ({
      ID_Usuario: sanitizeSheetCell(u.id),
      Cedula: sanitizeSheetCell(u.cedula),
      Nombres: sanitizeSheetCell(u.firstName),
      Apellidos: sanitizeSheetCell(u.lastName),
      Telefono: sanitizeSheetCell(u.phone),
      Correo: sanitizeSheetCell(u.email),
      Municipio: sanitizeSheetCell(u.municipality),
      Parroquia: sanitizeSheetCell(u.parish),
      Perfil: sanitizeSheetCell(u.profile),
      Institucion: sanitizeSheetCell(u.institution || DEFAULT_INSTITUTION),
      Fecha_Cumpleanos: sanitizeSheetCell(u.birthDate || ''),
      Fecha_Registro: sanitizeSheetCell(u.createdAt),
      Contrasena: sanitizeSheetCell(
        formatPasswordForSheet(u.passwordSalt, u.passwordHash)
      ),
      Autoriza_Emails: sanitizeSheetCell(
        u.emailConsent === false ? 'No' : 'Sí'
      ),
      Fecha_Baja_Email: sanitizeSheetCell(u.emailUnsubscribedAt || ''),
    })),
    replaceAll,
  };
}

export const BLOG_HEADERS: string[] = [
  'ID_Articulo',
  'Slug',
  'Numero_Articulo',
  'Titulo',
  'Subtitulo',
  'Categoria',
  'Edicion',
  'Fecha',
  'DOI_Folio',
  'Autor',
  'Autor_Rol',
  'Autor_Institucion',
  'Tiempo_Lectura',
  'Etiquetas',
  'Imagen_URL',
  'Imagen_Alt',
  'Imagen_Pie',
  'Signatura_Relacionada',
  'Resumen',
  'Secciones_JSON',
  'Fuentes_JSON',
  'Estado',
  'Destacado',
  'Actualizado_En',
];

export function buildBlogSheet(
  posts: BlogArticleRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Blog',
    keyField: 'ID_Articulo',
    headers: BLOG_HEADERS,
    rows: posts.map((post) => ({
      ID_Articulo: sanitizeSheetCell(post.id),
      Slug: sanitizeSheetCell(post.slug),
      Numero_Articulo: sanitizeSheetCell(post.articleNumber),
      Titulo: sanitizeSheetCell(post.title),
      Subtitulo: sanitizeSheetCell(post.subtitle),
      Categoria: sanitizeSheetCell(post.type),
      Edicion: sanitizeSheetCell(post.edition),
      Fecha: sanitizeSheetCell(post.date),
      DOI_Folio: sanitizeSheetCell(post.doiOrFolio),
      Autor: sanitizeSheetCell(post.author?.name || post.authorOrVenue),
      Autor_Rol: sanitizeSheetCell(post.author?.role || ''),
      Autor_Institucion: sanitizeSheetCell(post.author?.affiliation || ''),
      Tiempo_Lectura: sanitizeSheetCell(post.readingTimeOrSchedule || ''),
      Etiquetas: sanitizeSheetCell(
        Array.isArray(post.tags) ? post.tags.join(' | ') : ''
      ),
      Imagen_URL: sanitizeSheetCell(post.featuredImage || ''),
      Imagen_Alt: sanitizeSheetCell(post.featuredImageAlt || ''),
      Imagen_Pie: sanitizeSheetCell(post.featuredImageCaption || ''),
      Signatura_Relacionada: sanitizeSheetCell(post.relatedReferenceCode || ''),
      Resumen: sanitizeSheetCell(post.summary || ''),
      Secciones_JSON: sanitizeSheetCell(JSON.stringify(post.sections || [])),
      Fuentes_JSON: sanitizeSheetCell(JSON.stringify(post.sources || [])),
      Estado: sanitizeSheetCell(post.status),
      Destacado: post.isFeatured ? 'Sí' : 'No',
      Actualizado_En: sanitizeSheetCell(post.updatedAt),
    })),
    replaceAll,
  };
}

export const PRESS_HEADERS: string[] = [
  'ID_Noticia',
  'Slug',
  'Numero_Noticia',
  'Titulo',
  'Subtitulo',
  'Categoria',
  'Edicion',
  'Fecha',
  'DOI_Folio',
  'Autor',
  'Autor_Rol',
  'Autor_Institucion',
  'Horario_Lectura',
  'Etiquetas',
  'Imagen_URL',
  'Imagen_Alt',
  'Imagen_Pie',
  'Signatura_Relacionada',
  'Resumen',
  'Secciones_JSON',
  'Fuentes_JSON',
  'Estado',
  'Destacado',
  'Actualizado_En',
];

export function buildPressSheet(
  posts: BlogArticleRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Prensa',
    keyField: 'ID_Noticia',
    headers: PRESS_HEADERS,
    rows: posts.map((post) => ({
      ID_Noticia: sanitizeSheetCell(post.id),
      Slug: sanitizeSheetCell(post.slug),
      Numero_Noticia: sanitizeSheetCell(post.articleNumber),
      Titulo: sanitizeSheetCell(post.title),
      Subtitulo: sanitizeSheetCell(post.subtitle),
      Categoria: sanitizeSheetCell(post.type),
      Edicion: sanitizeSheetCell(post.edition),
      Fecha: sanitizeSheetCell(post.date),
      DOI_Folio: sanitizeSheetCell(post.doiOrFolio),
      Autor: sanitizeSheetCell(post.author?.name || post.authorOrVenue),
      Autor_Rol: sanitizeSheetCell(post.author?.role || ''),
      Autor_Institucion: sanitizeSheetCell(post.author?.affiliation || ''),
      Horario_Lectura: sanitizeSheetCell(post.readingTimeOrSchedule || ''),
      Etiquetas: sanitizeSheetCell(
        Array.isArray(post.tags) ? post.tags.join(' | ') : ''
      ),
      Imagen_URL: sanitizeSheetCell(post.featuredImage || ''),
      Imagen_Alt: sanitizeSheetCell(post.featuredImageAlt || ''),
      Imagen_Pie: sanitizeSheetCell(post.featuredImageCaption || ''),
      Signatura_Relacionada: sanitizeSheetCell(post.relatedReferenceCode || ''),
      Resumen: sanitizeSheetCell(post.summary || ''),
      Secciones_JSON: sanitizeSheetCell(JSON.stringify(post.sections || [])),
      Fuentes_JSON: sanitizeSheetCell(JSON.stringify(post.sources || [])),
      Estado: sanitizeSheetCell(post.status),
      Destacado: post.isFeatured ? 'Sí' : 'No',
      Actualizado_En: sanitizeSheetCell(post.updatedAt),
    })),
    replaceAll,
  };
}

export const STAFF_HEADERS: string[] = [
  'ID_Personal',
  'Codigo_Personal',
  'Nombre_Completo',
  'Cedula',
  'Correo',
  'Departamento',
  'Institucion',
  'Rol',
  'Estado',
  'Fecha_Cumpleanos',
  'Ultima_Actividad',
  'Contrasena',
];

export function buildStaffSheet(
  staffAccounts: StaffAccount[],
  roles: AdminRoleDefinition[],
  replaceAll = false
): GoogleSheetSyncPayload {
  const roleNameMap = new Map(roles.map((r) => [r.id, r.name]));
  return {
    sheetName: 'Personal',
    keyField: 'ID_Personal',
    headers: STAFF_HEADERS,
    rows: staffAccounts.map((s) => ({
      ID_Personal: sanitizeSheetCell(s.id),
      Codigo_Personal: sanitizeSheetCell(s.staffCode || s.id),
      Nombre_Completo: sanitizeSheetCell(s.fullName),
      Cedula: sanitizeSheetCell(s.cedula),
      Correo: sanitizeSheetCell(s.email),
      Departamento: sanitizeSheetCell(s.department),
      Institucion: sanitizeSheetCell(s.institution || DEFAULT_INSTITUTION),
      Rol: sanitizeSheetCell(roleNameMap.get(s.roleId) || s.roleId),
      Estado: sanitizeSheetCell(s.status),
      Fecha_Cumpleanos: sanitizeSheetCell(s.birthDate || ''),
      Ultima_Actividad: sanitizeSheetCell(s.lastActiveAt),
      Contrasena: sanitizeSheetCell(
        formatPasswordForSheet(s.passwordSalt, s.passwordHash)
      ),
    })),
    replaceAll,
  };
}

export const ROLES_HEADERS: string[] = [
  'ID_Rol',
  'Nombre',
  'Descripcion',
  'Es_Sistema',
  'Alcance_Institucional',
  'Permisos_Resumen',
  'Permisos_JSON',
];

export function buildRolesSheet(
  roles: AdminRoleDefinition[],
  replaceAll = true
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Roles',
    keyField: 'ID_Rol',
    headers: ROLES_HEADERS,
    rows: roles.map((role) => {
      const enabledModules = Object.entries(role.permissions || {})
        .filter(([, p]) => p.view || p.createEdit || p.approveManage || p.exportDelete)
        .map(([mod, p]) => {
          const flags = [
            p.view ? 'Ver' : '',
            p.createEdit ? 'Editar' : '',
            p.approveManage ? 'Aprobar' : '',
            p.exportDelete ? 'Exportar/Eliminar' : '',
          ]
            .filter(Boolean)
            .join('/');
          return `${mod}: ${flags}`;
        })
        .join(' | ');
      return {
        ID_Rol: sanitizeSheetCell(role.id),
        Nombre: sanitizeSheetCell(role.name),
        Descripcion: sanitizeSheetCell(role.description),
        Es_Sistema: role.isSystemDefault ? 'Sí' : 'No',
        Alcance_Institucional:
          role.institutionScope === 'all' || role.id === 'role-superadmin'
            ? ALL_INSTITUTIONS_VALUE
            : 'Solo institución asignada',
        Permisos_Resumen: sanitizeSheetCell(enabledModules),
        Permisos_JSON: sanitizeSheetCell(JSON.stringify(role.permissions || {})),
      };
    }),
    replaceAll,
  };
}

export const CONFIG_HEADERS: string[] = ['Clave', 'Valor', 'Actualizado_En'];

export function buildConfigSheet(
  systemConfig: SystemGeneralConfig,
  availability: AvailabilityConfig
): GoogleSheetSyncPayload {
  const now = new Date().toISOString();
  const entries: Array<[string, string | number | boolean]> = [
    ['Institucion_Nombre', systemConfig.institutionName],
    ['Subtitulo', systemConfig.subtitle],
    ['Ciudad', systemConfig.city],
    ['Direccion', systemConfig.address],
    ['Horario_Atencion', systemConfig.hours],
    ['Correo_Institucional', systemConfig.email],
    ['Telefono_Institucional', systemConfig.phone],
    ['Capacidad_Sala', systemConfig.readingRoomCapacity],
    ['Maximo_Horas_Prestamo', systemConfig.maxLoanHoursInRoom],
    ['Requiere_Cedula', systemConfig.requireIdDocument ? 'Sí' : 'No'],
    ['Solo_Lapiz', systemConfig.pencilOnly ? 'Sí' : 'No'],
    ['Sin_Flash', systemConfig.noFlashPhotography ? 'Sí' : 'No'],
    ['Guantes_Pre1900', systemConfig.glovesForPre1900 ? 'Sí' : 'No'],
    [
      'Auto_Prestamo_CheckIn',
      systemConfig.autoCreateLoanOnCheckIn ? 'Sí' : 'No',
    ],
    [
      'Reservas_Publicas_Habilitadas',
      systemConfig.publicReservationsEnabled ? 'Sí' : 'No',
    ],
    [
      'Visitas_Guiadas_Habilitadas',
      systemConfig.guidedToursEnabled !== false ? 'Sí' : 'No',
    ],
    [
      'Max_Personas_Visita_Guiada',
      Math.max(1, Math.min(300, Number(systemConfig.maxGuidedTourAttendeesPerSlot) || 40)),
    ],
    [
      'Dias_Habilitados_Semana',
      forceSheetTextCell(
        [...availability.enabledWeekdays]
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
          .join(', ')
      ),
    ],
    ['Max_Items_Por_Reserva', availability.maxItemsPerReservation],
    ['Dias_Anticipacion_Reserva', availability.advanceBookingDays],
    [
      'Bloques_Horarios',
      forceSheetTextCell(
        availability.timeSlots
          .map(
            (s) =>
              `${s.time}${s.endTime ? `–${s.endTime}` : ''} (${s.label}, cupos: ${s.capacity}, ${s.enabled ? 'Activo' : 'Inactivo'})`
          )
          .join(' | ')
      ),
    ],
    [
      'Fechas_Bloqueadas',
      forceSheetTextCell(
        availability.blockedDates.map((b) => `${b.date}: ${b.reason}`).join(' | ') ||
          'Ninguna'
      ),
    ],
    ['Agenda_JSON', sanitizeSheetCell(JSON.stringify(availability))],
    [
      'Tipos_Registro_Inventario',
      (systemConfig.inventoryClasses && systemConfig.inventoryClasses.length > 0
        ? systemConfig.inventoryClasses
        : ['Libro', 'Revista', 'Documento', 'Foto', 'Mapa', 'Plano']
      ).join(' | '),
    ],
    [
      'SubFondos_Inventario',
      (systemConfig.inventoryCollections && systemConfig.inventoryCollections.length > 0
        ? systemConfig.inventoryCollections
        : [
            'Archivo Histórico',
            'Biblioteca de Temas Zulianos',
            'Hemeroteca y Gacetas Oficiales',
            'Preservación y Digitalización',
          ]
      ).join(' | '),
    ],
    [
      'Estados_Conservacion_Inventario',
      (systemConfig.inventoryConservationStates &&
      systemConfig.inventoryConservationStates.length > 0
        ? systemConfig.inventoryConservationStates
        : DEFAULT_CONSERVATION_STATES
      ).join(' | '),
    ],
    [
      'Accesibilidad_Consulta_JSON',
      JSON.stringify(
        systemConfig.inventoryAccessibilityOptions &&
          systemConfig.inventoryAccessibilityOptions.length > 0
          ? systemConfig.inventoryAccessibilityOptions
          : DEFAULT_ACCESSIBILITY_OPTIONS
      ),
    ],
    [
      'Instituciones_Inventario',
      (systemConfig.inventoryInstitutions && systemConfig.inventoryInstitutions.length > 0
        ? systemConfig.inventoryInstitutions
        : DEFAULT_INSTITUTION_OPTIONS
      ).join(' | '),
    ],
    [
      'Siglas_Instituciones',
      JSON.stringify(
        resolveInstitutionSiglasMap(
          systemConfig.inventoryInstitutions && systemConfig.inventoryInstitutions.length > 0
            ? systemConfig.inventoryInstitutions
            : DEFAULT_INSTITUTION_OPTIONS,
          {
            ...DEFAULT_INSTITUTION_SIGLAS,
            ...(systemConfig.institutionSiglas ?? {}),
          }
        )
      ),
    ],
    [
      'Lineas_Tematicas_Blog',
      (systemConfig.blogThematicLines && systemConfig.blogThematicLines.length > 0
        ? systemConfig.blogThematicLines
        : DEFAULT_BLOG_THEMATIC_LINES
      ).join(' | '),
    ],
    [
      'Autores_Blog',
      (systemConfig.blogAuthors && systemConfig.blogAuthors.length > 0
        ? systemConfig.blogAuthors
        : DEFAULT_BLOG_AUTHORS
      ).join(' | '),
    ],
    [
      'Categorias_Prensa',
      (systemConfig.pressCategories && systemConfig.pressCategories.length > 0
        ? systemConfig.pressCategories
        : DEFAULT_PRESS_CATEGORIES
      ).join(' | '),
    ],
    [
      'Autores_Prensa',
      (systemConfig.pressAuthors && systemConfig.pressAuthors.length > 0
        ? systemConfig.pressAuthors
        : DEFAULT_PRESS_AUTHORS
      ).join(' | '),
    ],
    [
      'Red_Archivos_JSON',
      JSON.stringify(
        systemConfig.archiveNetwork && systemConfig.archiveNetwork.length > 0
          ? systemConfig.archiveNetwork
          : DEFAULT_ARCHIVE_NETWORK
      ),
    ],
    [
      'Fuentes_Externas_Google_Sheets_JSON',
      JSON.stringify(
        Array.isArray(systemConfig.externalGazetteSources)
          ? systemConfig.externalGazetteSources
          : DEFAULT_EXTERNAL_GAZETTE_SOURCES
      ),
    ],
  ];

  return {
    sheetName: 'Configuracion',
    keyField: 'Clave',
    headers: CONFIG_HEADERS,
    rows: entries.map(([key, value]) => ({
      Clave: key,
      Valor: sanitizeSheetCell(value),
      Actualizado_En: now,
    })),
    replaceAll: true,
  };
}

export const SUBSCRIBERS_HEADERS: string[] = [
  'ID_Suscriptor',
  'Folio',
  'Nombre_Completo',
  'Correo',
  'Area_Interes',
  'Origen',
  'Estado',
  'Fecha_Suscripcion',
  'Ultimo_Envio',
  'Fecha_Baja',
];

export function buildSubscribersSheet(
  subscribers: NewsletterSubscriberRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Suscriptores',
    keyField: 'ID_Suscriptor',
    headers: SUBSCRIBERS_HEADERS,
    rows: subscribers.map((s) => ({
      ID_Suscriptor: sanitizeSheetCell(s.id),
      Folio: sanitizeSheetCell(s.folio),
      Nombre_Completo: sanitizeSheetCell(s.fullName),
      Correo: sanitizeSheetCell(s.email),
      Area_Interes: sanitizeSheetCell(s.interestArea),
      Origen: sanitizeSheetCell(s.source),
      Estado: sanitizeSheetCell(s.status),
      Fecha_Suscripcion: sanitizeSheetCell(s.createdAt),
      Ultimo_Envio: sanitizeSheetCell(s.lastSentAt || ''),
      Fecha_Baja: sanitizeSheetCell(s.unsubscribedAt || ''),
    })),
    replaceAll,
  };
}

export const CAMPAIGNS_HEADERS: string[] = [
  'ID_Campana',
  'Nombre_Campana',
  'Asunto',
  'Resumen_Mensaje',
  'Articulos_Incluidos',
  'IDs_Articulos',
  'Segmento',
  'Intereses_Objetivo',
  'Incluye_Blog_Completo',
  'IDs_Destinatarios',
  'CTA_Texto',
  'CTA_URL',
  'Total_Destinatarios',
  'Enviados',
  'Fallidos',
  'Estado_Envio',
  'Detalle_Entrega',
  'Enviado_Por',
  'Fecha_Envio',
  'Bloques_JSON',
];

export function buildCampaignsSheet(
  campaigns: NewsletterCampaignRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Campanas',
    keyField: 'ID_Campana',
    headers: CAMPAIGNS_HEADERS,
    rows: campaigns.map((c) => ({
      ID_Campana: sanitizeSheetCell(c.id),
      Nombre_Campana: sanitizeSheetCell(c.campaignName || c.subject),
      Asunto: sanitizeSheetCell(c.subject),
      Resumen_Mensaje: sanitizeSheetCell(c.introText),
      Articulos_Incluidos: sanitizeSheetCell(c.articleTitles.join(' | ')),
      IDs_Articulos: sanitizeSheetCell(c.articleIds.join(', ')),
      Segmento: sanitizeSheetCell(c.segment),
      Intereses_Objetivo: sanitizeSheetCell((c.targetInterests || []).join(' | ')),
      Incluye_Blog_Completo:
        c.includeFullBulletinSubscribers === false ? 'No' : 'Sí',
      IDs_Destinatarios: sanitizeSheetCell((c.recipientIds || []).join(', ')),
      CTA_Texto: sanitizeSheetCell(c.ctaLabel || ''),
      CTA_URL: sanitizeSheetCell(c.ctaUrl || ''),
      Total_Destinatarios: Number(c.recipientCount || 0),
      Enviados: Number(c.sentCount || 0),
      Fallidos: Number(c.failedCount || 0),
      Estado_Envio: sanitizeSheetCell(c.status),
      Detalle_Entrega: sanitizeSheetCell(c.deliveryDetails),
      Enviado_Por: sanitizeSheetCell(c.sentBy),
      Fecha_Envio: sanitizeSheetCell(c.createdAt),
      Bloques_JSON:
        Array.isArray(c.blocks) && c.blocks.length > 0
          ? sanitizeSheetCell(JSON.stringify(c.blocks))
          : '',
    })),
    replaceAll,
  };
}

export const PRESS_CAMPAIGNS_HEADERS: string[] = [...CAMPAIGNS_HEADERS];

export function buildPressCampaignsSheet(
  campaigns: NewsletterCampaignRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    ...buildCampaignsSheet(campaigns, replaceAll),
    sheetName: 'Campanas_Prensa',
  };
}

export const TEMPLATES_HEADERS: string[] = [
  'ID_Plantilla',
  'Canal',
  'Nombre',
  'Asunto',
  'Descripcion',
  'Contenido',
  'Fecha_Actualizacion',
];

export function buildTemplatesSheet(
  templates: MessageTemplate[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Plantillas',
    keyField: 'ID_Plantilla',
    headers: TEMPLATES_HEADERS,
    rows: templates.map((tpl) => ({
      ID_Plantilla: sanitizeSheetCell(tpl.id),
      Canal: sanitizeSheetCell(tpl.channel),
      Nombre: sanitizeSheetCell(tpl.name),
      Asunto: sanitizeSheetCell(tpl.subject || ''),
      Descripcion: sanitizeSheetCell(tpl.description || ''),
      Contenido: sanitizeSheetCell(tpl.body),
      Fecha_Actualizacion: sanitizeSheetCell(tpl.updatedAt),
    })),
    replaceAll,
  };
}

export const HERITAGE_REPORTS_HEADERS: string[] = [
  'ID_Informe',
  'Codigo_Oficio',
  'Referencia_Oficial',
  'Fecha_Creacion',
  'Estado',
  'Destinatario',
  'Cargo',
  'Institucion_Destino',
  'Email_Destino',
  'Telefono_Destino',
  'Tema_Patrimonio',
  'Alcance_Busqueda',
  'Titulo',
  'Narrativa',
  'Bibliografia_JSON',
  'Nota_Firma',
  'Creado_Por',
  'Ultimo_Canal_Envio',
  'Enviado_A',
  'Fecha_Envio',
  'Ultima_Actualizacion',
];

export function buildHeritageReportsSheet(
  reports: HeritageReportRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Informes_Patrimonio',
    keyField: 'ID_Informe',
    headers: HERITAGE_REPORTS_HEADERS,
    rows: reports.map((r) => ({
      ID_Informe: sanitizeSheetCell(r.id),
      Codigo_Oficio: sanitizeSheetCell(r.reportCode),
      Referencia_Oficial: sanitizeSheetCell(r.officialReference || ''),
      Fecha_Creacion: sanitizeSheetCell(r.createdAt),
      Estado: sanitizeSheetCell(r.status),
      Destinatario: sanitizeSheetCell(r.recipientName),
      Cargo: sanitizeSheetCell(r.recipientRole || ''),
      Institucion_Destino: sanitizeSheetCell(r.recipientInstitution || ''),
      Email_Destino: sanitizeSheetCell(r.recipientEmail || ''),
      Telefono_Destino: sanitizeSheetCell(r.recipientPhone || ''),
      Tema_Patrimonio: sanitizeSheetCell(r.topic),
      Alcance_Busqueda: sanitizeSheetCell(r.searchScopeLabel),
      Titulo: sanitizeSheetCell(r.title),
      Narrativa: sanitizeSheetCell(r.narrative),
      Bibliografia_JSON: sanitizeSheetCell(JSON.stringify(r.sources ?? [])),
      Nota_Firma: sanitizeSheetCell(r.signerNote || ''),
      Creado_Por: sanitizeSheetCell(r.createdBy),
      Ultimo_Canal_Envio: sanitizeSheetCell(r.lastSentChannel || ''),
      Enviado_A: sanitizeSheetCell(r.lastSentTo || ''),
      Fecha_Envio: sanitizeSheetCell(r.lastSentAt || ''),
      Ultima_Actualizacion: sanitizeSheetCell(r.updatedAt),
    })),
    replaceAll,
  };
}

const GUIDED_TOURS_HEADERS = [
  'ID_Visita',
  'Codigo_Visita',
  'Institucion',
  'Fecha',
  'Horario',
  'Estado',
  'Origen',
  'Tipo_Visitante',
  'Grupo_Institucion',
  'Nivel_Educativo',
  'Grado_Semestre',
  'Contacto_Nombre',
  'Cedula_Contacto',
  'Email_Contacto',
  'Telefono_Contacto',
  'Ciudad_Procedencia',
  'Pais_Procedencia',
  'Idioma_Preferido',
  'Cant_Estudiantes',
  'Cant_Acompanantes',
  'Asistentes_Esperados',
  'Asistentes_Reales',
  'Guia_Asignado',
  'Hora_Inicio_Real',
  'Hora_Cierre_Real',
  'Interes_Motivo',
  'Observaciones_Internas',
  'Creado_Por',
  'Fecha_Creacion',
  'Ultima_Actualizacion',
];

export function buildGuidedToursSheet(
  tours: GuidedTourRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Visitas_Guiadas',
    keyField: 'ID_Visita',
    headers: GUIDED_TOURS_HEADERS,
    rows: tours.map((t) => ({
      ID_Visita: sanitizeSheetCell(t.id),
      Codigo_Visita: sanitizeSheetCell(t.tourCode),
      Institucion: sanitizeSheetCell(t.institution),
      Fecha: sanitizeSheetCell(t.date),
      Horario: sanitizeSheetCell(t.timeSlot),
      Estado: sanitizeSheetCell(t.status),
      Origen: sanitizeSheetCell(t.originType),
      Tipo_Visitante: sanitizeSheetCell(t.visitorType),
      Grupo_Institucion: sanitizeSheetCell(t.groupName),
      Nivel_Educativo: sanitizeSheetCell(t.educationLevel || ''),
      Grado_Semestre: sanitizeSheetCell(t.gradeOrSemester || ''),
      Contacto_Nombre: sanitizeSheetCell(t.contactName),
      Cedula_Contacto: sanitizeSheetCell(t.contactIdNumber || ''),
      Email_Contacto: sanitizeSheetCell(t.contactEmail || ''),
      Telefono_Contacto: sanitizeSheetCell(t.contactPhone || ''),
      Ciudad_Procedencia: sanitizeSheetCell(t.originCity || ''),
      Pais_Procedencia: sanitizeSheetCell(t.originCountry || ''),
      Idioma_Preferido: sanitizeSheetCell(t.preferredLanguage || ''),
      Cant_Estudiantes:
        t.studentsCount !== undefined ? Number(t.studentsCount) : '',
      Cant_Acompanantes:
        t.companionsCount !== undefined ? Number(t.companionsCount) : '',
      Asistentes_Esperados: Number(t.expectedAttendees) || 1,
      Asistentes_Reales:
        t.actualAttendees !== undefined ? Number(t.actualAttendees) : '',
      Guia_Asignado: sanitizeSheetCell(t.assignedGuide || ''),
      Hora_Inicio_Real: sanitizeSheetCell(t.actualStartTime || ''),
      Hora_Cierre_Real: sanitizeSheetCell(t.actualEndTime || ''),
      Interes_Motivo: sanitizeSheetCell(t.interestNotes || ''),
      Observaciones_Internas: sanitizeSheetCell(t.internalNotes || ''),
      Creado_Por: sanitizeSheetCell(t.createdBy || ''),
      Fecha_Creacion: sanitizeSheetCell(t.createdAt),
      Ultima_Actualizacion: sanitizeSheetCell(t.updatedAt),
    })),
    replaceAll,
  };
}

export function buildAllBackendSheets(
  store: ArchiveStoreState
): GoogleSheetSyncPayload[] {
  return [
    buildReservationsSheet(store.reservations, true),
    buildInventorySheet(store.inventory, true, store.systemConfig.institutionSiglas),
    buildLoansSheet(store.loans, true),
    buildUsersSheet(store.registeredUsers, true),
    buildBlogSheet(store.blogPosts, true),
    buildPressSheet(store.pressPosts, true),
    buildSubscribersSheet(store.newsletterSubscribers, true),
    buildCampaignsSheet(store.newsletterCampaigns, true),
    buildPressCampaignsSheet(store.pressCampaigns, true),
    buildStaffSheet(store.staffAccounts, store.roles, true),
    buildRolesSheet(store.roles, true),
    buildConfigSheet(store.systemConfig, store.availability),
    buildTemplatesSheet(store.messageTemplates ?? [], true),
    buildHeritageReportsSheet(store.heritageReports ?? [], true),
    buildGuidedToursSheet(store.guidedTours ?? [], true),
  ];
}

interface AppsScriptResponseResult {
  ok: boolean;
  message: string;
  sentCount?: number;
  failedCount?: number;
  mailSupported?: boolean;
}

function interpretAppsScriptResponse(rawText: string): AppsScriptResponseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: true, message: 'Sincronizado con Google Sheets.' };
  }

  if (/^<!doctype\s+html|^<html/i.test(trimmed)) {
    return {
      ok: false,
      message:
        'Google Apps Script devolvió una página HTML de acceso en lugar de JSON. Verifique que la implementación Web App tenga permiso "Quién tiene acceso: Cualquier persona".',
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      ok?: boolean;
      error?: string;
      message?: string;
      sentCount?: number;
      failedCount?: number;
      mailSupported?: boolean;
    };
    if (parsed.ok === false) {
      return {
        ok: false,
        message:
          parsed.error ||
          parsed.message ||
          'Google Apps Script rechazó la operación.',
        sentCount: typeof parsed.sentCount === 'number' ? parsed.sentCount : undefined,
        failedCount: typeof parsed.failedCount === 'number' ? parsed.failedCount : undefined,
        mailSupported: typeof parsed.mailSupported === 'boolean' ? parsed.mailSupported : undefined,
      };
    }
    return {
      ok: true,
      message: parsed.message || 'Sincronizado con Google Sheets.',
      sentCount: typeof parsed.sentCount === 'number' ? parsed.sentCount : undefined,
      failedCount: typeof parsed.failedCount === 'number' ? parsed.failedCount : undefined,
      mailSupported: typeof parsed.mailSupported === 'boolean' ? parsed.mailSupported : undefined,
    };
  } catch {
    return { ok: true, message: 'Sincronizado con Google Sheets.' };
  }
}

async function sendGoogleSheetsRequest(
  webhookUrl: string,
  payloadBody: Record<string, unknown>,
  timeoutMs = 45000
): Promise<AppsScriptResponseResult> {
  const validation = validateGoogleSheetsWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      message: validation.error || 'Webhook de Google Sheets no configurado.',
    };
  }

  try {
    let response = await fetch(validation.normalizedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payloadBody),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    let hopCount = 0;
    while (response.status >= 300 && response.status < 400 && hopCount < 4) {
      const location = response.headers.get('location');
      if (!location) {
        return { ok: true, message: 'Payload recibido por Google Apps Script.' };
      }
      const redirectCheck = validateGoogleSheetsWebhookUrl(location);
      if (!redirectCheck.valid || !redirectCheck.normalizedUrl) {
        return {
          ok: false,
          message: 'Redirección bloqueada fuera de dominios permitidos de Google.',
        };
      }
      response = await fetch(redirectCheck.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      hopCount += 1;
    }

    const responseText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        message: `Google Apps Script respondió con código HTTP ${response.status}.`,
      };
    }

    return interpretAppsScriptResponse(responseText);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    return {
      ok: false,
      message: `No se pudo conectar con Google Sheets: ${message}`,
    };
  }
}

async function sendGoogleSheetsRequestWithRetry(
  webhookUrl: string,
  payloadBody: Record<string, unknown>,
  timeoutMs = 45000
): Promise<AppsScriptResponseResult> {
  const first = await sendGoogleSheetsRequest(webhookUrl, payloadBody, timeoutMs);
  if (first.ok) return first;
  if (/timeout|aborted|fetch failed|ECONNRESET|HTTP 5\d\d/i.test(first.message)) {
    return sendGoogleSheetsRequest(webhookUrl, payloadBody, timeoutMs);
  }
  return first;
}

export async function syncAllTablesToGoogleSheets(
  webhookUrl: string,
  store: ArchiveStoreState
): Promise<{ ok: boolean; message: string; sheetCount: number; totalRows: number }> {
  const sheets = buildAllBackendSheets(store);
  const totalRows = sheets.reduce((sum, s) => sum + s.rows.length, 0);

  // Separate lightweight sheets from large tables (> 250 rows, e.g. Inventario with 1,500+ rows)
  // so every HTTP request to Google Apps Script completes fast without hitting timeout limits.
  const LARGE_SHEET_THRESHOLD = 250;
  const CHUNK_SIZE = 400;
  const SMALL_BATCH_MAX_ROWS = 300;

  const smallSheets: GoogleSheetSyncPayload[] = [];
  const largeSheets: GoogleSheetSyncPayload[] = [];

  for (const sheet of sheets) {
    if (sheet.rows.length > LARGE_SHEET_THRESHOLD) {
      largeSheets.push(sheet);
    } else {
      smallSheets.push(sheet);
    }
  }

  // Send small sheets in grouped sync_all batches (usually 1 single request for 11 sheets)
  let currentBatch: GoogleSheetSyncPayload[] = [];
  let currentBatchRows = 0;

  const flushSmallBatch = async (): Promise<AppsScriptResponseResult | null> => {
    if (currentBatch.length === 0) return null;
    const batch = currentBatch;
    currentBatch = [];
    currentBatchRows = 0;
    return sendGoogleSheetsRequestWithRetry(
      webhookUrl,
      {
        source: 'acervo-historico-zulia',
        action: 'sync_all',
        sheets: batch,
      },
      45000
    );
  };

  for (const sheet of smallSheets) {
    if (
      currentBatch.length > 0 &&
      currentBatchRows + sheet.rows.length > SMALL_BATCH_MAX_ROWS
    ) {
      const batchRes = await flushSmallBatch();
      if (batchRes && !batchRes.ok) {
        return { ...batchRes, sheetCount: sheets.length, totalRows };
      }
    }
    currentBatch.push(sheet);
    currentBatchRows += sheet.rows.length;
  }

  const finalSmallRes = await flushSmallBatch();
  if (finalSmallRes && !finalSmallRes.ok) {
    return { ...finalSmallRes, sheetCount: sheets.length, totalRows };
  }

  // Send each large sheet in safe 400-row chunks: replaceAll=true on chunk 0, append on chunks 1..N
  for (const sheet of largeSheets) {
    const totalChunks = Math.ceil(sheet.rows.length / CHUNK_SIZE);
    for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx += 1) {
      const start = chunkIdx * CHUNK_SIZE;
      const chunkRows = sheet.rows.slice(start, start + CHUNK_SIZE);
      const res = await sendGoogleSheetsRequestWithRetry(
        webhookUrl,
        {
          source: 'acervo-historico-zulia',
          action: 'upsert_sheet',
          sheet: {
            ...sheet,
            rows: chunkRows,
            replaceAll: chunkIdx === 0 ? Boolean(sheet.replaceAll) : false,
          },
        },
        45000
      );
      if (!res.ok) {
        return {
          ok: false,
          message: `Error al sincronizar «${sheet.sheetName}» (parte ${chunkIdx + 1}/${totalChunks}): ${res.message}`,
          sheetCount: sheets.length,
          totalRows,
        };
      }
    }
  }

  return {
    ok: true,
    message: `Sincronizadas ${sheets.length} hojas (${totalRows} filas).`,
    sheetCount: sheets.length,
    totalRows,
  };
}

export async function syncSheetsBatch(
  webhookUrl: string,
  sheets: GoogleSheetSyncPayload[]
): Promise<{ ok: boolean; message: string }> {
  if (sheets.length === 0) {
    return { ok: true, message: 'Sin cambios pendientes.' };
  }
  return sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'sync_all',
    sheets,
  });
}

export async function syncSheetUpsert(
  webhookUrl: string,
  sheet: GoogleSheetSyncPayload
): Promise<{ ok: boolean; message: string }> {
  if (sheet.rows.length <= 250) {
    return sendGoogleSheetsRequest(webhookUrl, {
      source: 'acervo-historico-zulia',
      action: 'upsert_sheet',
      sheet,
    });
  }

  // Chunk large bulk imports (e.g., 500-row XLSX imports) into 250-row batches
  const chunkSize = 250;
  for (let i = 0; i < sheet.rows.length; i += chunkSize) {
    const chunkRows = sheet.rows.slice(i, i + chunkSize);
    const res = await sendGoogleSheetsRequest(webhookUrl, {
      source: 'acervo-historico-zulia',
      action: 'upsert_sheet',
      sheet: {
        ...sheet,
        rows: chunkRows,
        replaceAll: i === 0 ? Boolean(sheet.replaceAll) : false,
      },
    });
    if (!res.ok) {
      return res;
    }
  }
  return {
    ok: true,
    message: `Sincronizado con Google Sheets (${sheet.rows.length} registros en ${sheet.sheetName}).`,
  };
}

export async function deleteGoogleSheetRows(
  webhookUrl: string,
  sheetName: GoogleSheetTableName,
  keyField: string,
  keys: string[]
): Promise<{ ok: boolean; message: string }> {
  if (keys.length === 0) {
    return { ok: true, message: 'Sin filas para eliminar.' };
  }
  return sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'delete_rows',
    sheetName,
    keyField,
    keys,
  });
}

export async function sendNewsletterViaGoogleAppsScript(
  webhookUrl: string,
  payload: {
    subject: string;
    htmlBody: string;
    textBody: string;
    senderName: string;
    recipients: Array<{
      email: string;
      name: string;
      subject?: string;
      htmlBody?: string;
      textBody?: string;
    }>;
  }
): Promise<AppsScriptResponseResult> {
  if (payload.recipients.length === 0) {
    return {
      ok: false,
      message: 'No hay destinatarios activos seleccionados.',
      sentCount: 0,
      failedCount: 0,
    };
  }
  return sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'send_newsletter',
    subject: payload.subject,
    htmlBody: payload.htmlBody,
    textBody: payload.textBody,
    senderName: payload.senderName,
    recipients: payload.recipients,
  });
}

export async function testNewsletterViaGoogleAppsScript(
  webhookUrl: string,
  payload: {
    testEmail: string;
    senderName: string;
  }
): Promise<AppsScriptResponseResult> {
  return sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'test_email',
    testEmail: payload.testEmail,
    senderName: payload.senderName,
  });
}

export async function postToGoogleSheetsWebhook(
  webhookUrl: string,
  rows: GoogleSheetRowPayload[]
): Promise<{ ok: boolean; message: string }> {
  return sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'upsert_sheet',
    sheet: {
      sheetName: 'Reservaciones',
      keyField: 'ID_Reserva',
      headers: RESERVATIONS_HEADERS,
      rows: rows.map((r) => ({ ...r })),
      replaceAll: false,
    },
  });
}

function unescapeSheetCell(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (str.startsWith("'") && /^[=@\t\r+-]/.test(str.slice(1))) {
    return str.slice(1);
  }
  return str;
}

export async function readAllSheetsFromGoogleSheets(webhookUrl: string): Promise<{
  ok: boolean;
  readSupported: boolean;
  sheets?: Partial<Record<GoogleSheetTableName, Array<Record<string, string>>>>;
  existingSheets?: string[];
  message: string;
}> {
  const validation = validateGoogleSheetsWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      readSupported: false,
      message: validation.error || 'Webhook de Google Sheets no configurado.',
    };
  }

  try {
    const readUrl = new URL(validation.normalizedUrl);
    readUrl.searchParams.set('action', 'read_all');

    let response = await fetch(readUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(45000),
    });

    let hopCount = 0;
    while (response.status >= 300 && response.status < 400 && hopCount < 4) {
      const location = response.headers.get('location');
      if (!location) break;
      const redirectCheck = validateGoogleSheetsWebhookUrl(location);
      if (!redirectCheck.valid || !redirectCheck.normalizedUrl) {
        return {
          ok: false,
          readSupported: false,
          message: 'Redirección bloqueada fuera de dominios permitidos de Google.',
        };
      }
      response = await fetch(redirectCheck.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(45000),
      });
      hopCount += 1;
    }

    const rawText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        readSupported: false,
        message: `Google Apps Script respondió HTTP ${response.status} al leer datos.`,
      };
    }

    if (/^<!doctype\s+html|^<html/i.test(rawText.trim())) {
      return {
        ok: false,
        readSupported: false,
        message:
          'Google Apps Script devolvió HTML en lugar de JSON. Verifique permiso "Cualquier persona".',
      };
    }

    const parsed = JSON.parse(rawText) as {
      ok?: boolean;
      readSupported?: boolean;
      existingSheets?: string[];
      data?: Partial<Record<GoogleSheetTableName, Array<Record<string, string>>>>;
      message?: string;
      error?: string;
    };

    if (parsed.ok === false) {
      return {
        ok: false,
        readSupported: Boolean(parsed.readSupported),
        message: parsed.error || parsed.message || 'No se pudieron leer las hojas.',
      };
    }

    if (!parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
      return {
        ok: true,
        readSupported: false,
        message:
          'El script actual de Google Sheets es de solo escritura. Actualice el código de Google Apps Script para habilitar lectura automática bidireccional.',
      };
    }

    return {
      ok: true,
      readSupported: true,
      sheets: parsed.data,
      existingSheets: Array.isArray(parsed.existingSheets)
        ? parsed.existingSheets.map((s) => String(s || '').trim()).filter(Boolean)
        : undefined,
      message: parsed.message || 'Datos recuperados desde Google Sheets.',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    return {
      ok: false,
      readSupported: false,
      message: `No se pudo leer desde Google Sheets: ${message}`,
    };
  }
}

export async function readSingleSheetFromGoogleSheets(
  webhookUrl: string,
  sheetName: GoogleSheetTableName
): Promise<{
  ok: boolean;
  readSupported: boolean;
  rows?: Array<Record<string, string>>;
  message: string;
}> {
  const validation = validateGoogleSheetsWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      readSupported: false,
      message: validation.error || 'Webhook de Google Sheets no configurado.',
    };
  }

  try {
    const readUrl = new URL(validation.normalizedUrl);
    readUrl.searchParams.set('action', 'read_sheet');
    readUrl.searchParams.set('sheetName', sheetName);

    let response = await fetch(readUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
    });

    let hopCount = 0;
    while (response.status >= 300 && response.status < 400 && hopCount < 4) {
      const location = response.headers.get('location');
      if (!location) break;
      const redirectCheck = validateGoogleSheetsWebhookUrl(location);
      if (!redirectCheck.valid || !redirectCheck.normalizedUrl) {
        return {
          ok: false,
          readSupported: false,
          message: 'Redirección bloqueada fuera de dominios permitidos de Google.',
        };
      }
      response = await fetch(redirectCheck.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
      });
      hopCount += 1;
    }

    const rawText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        readSupported: false,
        message: `Google Apps Script respondió HTTP ${response.status} al leer ${sheetName}.`,
      };
    }

    if (/^<!doctype\s+html|^<html/i.test(rawText.trim())) {
      return {
        ok: false,
        readSupported: false,
        message:
          'Google Apps Script devolvió HTML en lugar de JSON. Verifique permiso "Cualquier persona".',
      };
    }

    const parsed = JSON.parse(rawText) as {
      ok?: boolean;
      readSupported?: boolean;
      rows?: Array<Record<string, string>>;
      data?: Partial<Record<GoogleSheetTableName, Array<Record<string, string>>>>;
      message?: string;
      error?: string;
    };

    if (parsed.ok === false) {
      return {
        ok: false,
        readSupported: Boolean(parsed.readSupported),
        message: parsed.error || parsed.message || `No se pudo leer la hoja ${sheetName}.`,
      };
    }

    if (Array.isArray(parsed.rows)) {
      return {
        ok: true,
        readSupported: true,
        rows: parsed.rows,
        message: `Hoja ${sheetName} recuperada desde Google Sheets.`,
      };
    }

    if (parsed.data && Array.isArray(parsed.data[sheetName])) {
      return {
        ok: true,
        readSupported: true,
        rows: parsed.data[sheetName],
        message: `Hoja ${sheetName} recuperada desde Google Sheets.`,
      };
    }

    return {
      ok: true,
      readSupported: false,
      message: `El script actual no devolvió filas directas para ${sheetName}.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    return {
      ok: false,
      readSupported: false,
      message: `No se pudo leer ${sheetName} desde Google Sheets: ${message}`,
    };
  }
}

function getRowCell(
  row: Record<string, string>,
  ...keys: string[]
): string {
  for (const key of keys) {
    if (row[key] !== undefined && String(row[key]).trim() !== '') {
      return unescapeSheetCell(row[key]);
    }
  }
  const normalizedEntries = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    normalizedEntries.set(
      k
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_'),
      unescapeSheetCell(v)
    );
  }
  for (const key of keys) {
    const norm = key
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    const found = normalizedEntries.get(norm);
    if (found) return found;
  }
  return '';
}

function normalizeSheetBirthDate(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const isoMatch = clean.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return '';
}

export function parseInventorySheetRows(
  rows: Array<Record<string, string>>,
  buildQrPayload: (record: InventoryRecord) => string,
  customSiglas?: Record<string, string>
): InventoryRecord[] {
  const result: InventoryRecord[] = [];
  const seenRegIds = new Set<string>();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const title = getRowCell(row, 'Titulo', 'Título', 'title');
    const topographicSignature = getRowCell(
      row,
      'Signatura_Topografica',
      'Signatura Topográfica',
      'Signatura'
    );
    const parsedInst =
      getRowCell(row, 'Institucion', 'Institución', 'institution') || DEFAULT_INSTITUTION;
    const instSiglas = getInstitutionSiglas(parsedInst, customSiglas);
    const registroId =
      getRowCell(row, 'ID_Registro', 'ID o Registro', 'ID') ||
      `INV-${instSiglas}-GS-${String(i + 1).padStart(4, '0')}`;

    if (!title || (!topographicSignature && !registroId)) {
      continue;
    }

    const regKey = registroId.toLowerCase();
    if (seenRegIds.has(regKey)) continue;
    seenRegIds.add(regKey);

    const rawClassText = getRowCell(
      row,
      'Tipo de Registro',
      'Tipo_de_Registro',
      'Tipo_Registro',
      'Clase',
      'recordClass'
    ).trim();
    const recordClass = rawClassText || 'Libro';

    const rawDate = getRowCell(row, 'Fecha_Registro', 'Fecha de registro');
    const registrationDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);

    const rawTags = getRowCell(row, 'Palabras_Clave', 'Etiquetas de contenido');
    const contentTags = rawTags
      ? rawTags
          .split(/[|,]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const copiesParsed = Number.parseInt(
      getRowCell(row, 'Numero_Ejemplares', 'Cantidad de ejemplares') || '1',
      10
    );
    const copiesCount =
      Number.isFinite(copiesParsed) && copiesParsed > 0 ? copiesParsed : 1;

    const record: InventoryRecord = {
      id:
        getRowCell(row, 'ID_Interno') ||
        `inv-${instSiglas.toLowerCase()}-gs-${registroId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      registroId,
      registrationDate,
      analyst: getRowCell(row, 'Analista') || 'Analista de Catalogación',
      recordClass,
      institution: parsedInst,
      subFondo: getRowCell(
        row,
        'Sub-Fondo',
        'Sub_Fondo',
        'SubFondo',
        'subFondo',
        'Colección',
        'Coleccion'
      ).trim(),
      title,
      subtitle: getRowCell(row, 'Subtitulo', 'Sub-Título'),
      edition: getRowCell(row, 'Edicion', 'Edición'),
      collection: getRowCell(
        row,
        'Colección de Libros',
        'Coleccion de Libros',
        'Coleccion_de_Libros',
        'Coleccion_Libros',
        'Coleccion_Fondo',
        'bookCollection'
      ).trim(),
      tome: getRowCell(row, 'Tomo'),
      volume: getRowCell(row, 'Volumen', 'Volúmen'),
      copiesCount,
      authors: getRowCell(row, 'Autores', 'Autor(es)'),
      analyticalSummary: getRowCell(row, 'Resumen_Analitico', 'Resumen Analítico'),
      contentTags,
      publisher: getRowCell(row, 'Editorial'),
      publicationDate: getRowCell(row, 'Fecha_Publicacion', 'Fecha de publicación'),
      language: getRowCell(row, 'Idioma') || 'Español',
      topographicSignature: topographicSignature || registroId,
      isbn: getRowCell(row, 'ISBN'),
      issn: getRowCell(row, 'ISSN'),
      location: getRowCell(
        row,
        'Ubicacion_Fisica',
        'Ubicación',
        'Ubicación Física',
        'Ubicacion',
        'location',
        'Estantería',
        'Estante'
      ),
      conservationState:
        getRowCell(
          row,
          'Estado_Conservacion',
          'Estado de conservación',
          'Estado de conservacion',
          'Estado_de_Conservacion',
          'conservationState'
        ).trim() || DEFAULT_CONSERVATION_STATES[1],
      accessibility:
        getRowCell(
          row,
          'Accesibilidad_Consulta',
          'Accesibilidad y Consulta',
          'Accesibilidad_y_Consulta',
          'Acesesibilidad y Consulta',
          'Accesibilidad',
          'accessibility'
        ).trim() || DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
      imageUrl: getRowCell(row, 'URL_Imagen', 'Imagen (URL)'),
      observations: getRowCell(row, 'Observaciones'),
      qrPayload: getRowCell(row, 'QR_Payload'),
      updatedAt: getRowCell(row, 'Actualizado_En') || `${registrationDate}T10:00:00.000Z`,
    };

    let hasValidQr = false;
    if (record.qrPayload) {
      try {
        const parsedQr = JSON.parse(record.qrPayload) as Record<string, unknown>;
        hasValidQr =
          parsedQr?.t === 'AHEZ-INV' &&
          parsedQr?.id === record.id &&
          parsedQr?.reg === record.registroId &&
          parsedQr?.cod === instSiglas;
      } catch {
        hasValidQr = false;
      }
    }

    if (!hasValidQr) {
      record.qrPayload = buildQrPayload(record);
    }

    result.push(record);
  }

  // Keep newest created/updated records at the top of the table & public catalog
  return result.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function parseUsersSheetRows(
  rows: Array<Record<string, string>>,
  normalizeCedulaFn: (raw: string) => string,
  existingUsers: RegisteredUser[] = []
): RegisteredUser[] {
  const users: RegisteredUser[] = [];
  const seen = new Set<string>();
  const existingByNorm = new Map(
    existingUsers.map((u) => [u.normalizedCedula, u])
  );
  const existingById = new Map(existingUsers.map((u) => [u.id, u]));
  const allowedProfiles = new Set([
    'Estudiante de primaria',
    'Estudiante de secundaria',
    'Estudiante universitario',
    'Investigador',
    'Historiador',
  ]);

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const cedula = getRowCell(row, 'Cedula', 'Cédula');
    const firstName = getRowCell(row, 'Nombres');
    const lastName = getRowCell(row, 'Apellidos');
    if (!cedula || (!firstName && !lastName)) continue;

    const norm = normalizeCedulaFn(cedula);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);

    const id = getRowCell(row, 'ID_Usuario');
    const existing =
      (id ? existingById.get(id) : undefined) ?? existingByNorm.get(norm);

    const rawProfile = getRowCell(row, 'Perfil');
    const profile = (allowedProfiles.has(rawProfile)
      ? rawProfile
      : 'Investigador') as RegisteredUser['profile'];

    const userInstitution =
      getRowCell(row, 'Institucion', 'Institución') || DEFAULT_INSTITUTION;
    const userSiglas = getInstitutionSiglas(userInstitution);
    const parsedPassword = parsePasswordFromSheet(
      getRowCell(row, 'Contrasena', 'Contraseña', 'Password', 'Clave'),
      {
        salt: existing?.passwordSalt,
        hash: existing?.passwordHash,
      }
    );

    const birthDate =
      normalizeSheetBirthDate(
        getRowCell(
          row,
          'Fecha_Cumpleanos',
          'Fecha_Cumpleaños',
          'Cumpleanos',
          'Cumpleaños',
          'Fecha_Nacimiento'
        )
      ) || existing?.birthDate;

    const rawEmailConsent = getRowCell(
      row,
      'Autoriza_Emails',
      'Autoriza_Email',
      'Autoriza_Correo',
      'Email_Consent'
    ).toLowerCase();
    const emailUnsubscribedAt =
      getRowCell(row, 'Fecha_Baja_Email', 'Fecha_Baja') ||
      existing?.emailUnsubscribedAt ||
      '';
    let emailConsent: boolean =
      existing?.emailConsent !== undefined ? existing.emailConsent : true;
    if (rawEmailConsent) {
      if (
        rawEmailConsent === 'no' ||
        rawEmailConsent === 'false' ||
        rawEmailConsent === '0' ||
        rawEmailConsent === 'dado de baja' ||
        rawEmailConsent === 'no autoriza'
      ) {
        emailConsent = false;
      } else if (
        rawEmailConsent === 'si' ||
        rawEmailConsent === 'sí' ||
        rawEmailConsent === 'true' ||
        rawEmailConsent === '1' ||
        rawEmailConsent === 'autorizado'
      ) {
        emailConsent = true;
      }
    } else if (emailUnsubscribedAt) {
      emailConsent = false;
    }

    users.push({
      id:
        id ||
        `USR-${userSiglas}-${new Date().getFullYear()}-${String(i + 1).padStart(4, '0')}`,
      cedula,
      normalizedCedula: norm,
      firstName,
      lastName,
      phone: getRowCell(row, 'Telefono', 'Teléfono'),
      email: getRowCell(row, 'Correo'),
      municipality: getRowCell(row, 'Municipio') || 'Maracaibo',
      parish: getRowCell(row, 'Parroquia') || 'Bolívar',
      profile,
      institution: userInstitution,
      ...(birthDate ? { birthDate } : {}),
      emailConsent,
      ...(emailUnsubscribedAt ? { emailUnsubscribedAt } : {}),
      passwordSalt: parsedPassword.passwordSalt,
      passwordHash: parsedPassword.passwordHash,
      createdAt: getRowCell(row, 'Fecha_Registro') || new Date().toISOString(),
    });
  }

  return users.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function parseReservationsSheetRows(
  rows: Array<Record<string, string>>,
  inventory: InventoryRecord[]
): ReadingRoomReservation[] {
  const reservations: ReadingRoomReservation[] = [];
  const seenCodes = new Set<string>();
  const validStatuses = new Set([
    'Pendiente',
    'Confirmada',
    'En sala',
    'Completada',
    'Cancelada',
  ]);

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const reservationCode = getRowCell(row, 'ID_Reserva');
    const date = getRowCell(row, 'Fecha_Cita');
    const visitorName = getRowCell(row, 'Nombre_Investigador');
    if (!reservationCode || !date || !visitorName) continue;
    if (seenCodes.has(reservationCode)) continue;
    seenCodes.add(reservationCode);

    const rawStatus = getRowCell(row, 'Estado');
    const status = (validStatuses.has(rawStatus)
      ? rawStatus
      : 'Pendiente') as ReadingRoomReservation['status'];

    const sigs = getRowCell(row, 'Signaturas_Solicitadas')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const titles = getRowCell(row, 'Titulos_Solicitados')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);

    const maxItemsLen = Math.max(sigs.length, titles.length);
    const items = [];
    for (let idx = 0; idx < maxItemsLen; idx += 1) {
      const refCode = sigs[idx] || titles[idx] || `ITEM-${idx + 1}`;
      const matched = inventory.find(
        (inv) =>
          inv.topographicSignature.toLowerCase() === refCode.toLowerCase() ||
          inv.registroId.toLowerCase() === refCode.toLowerCase()
      );
      items.push({
        id: matched?.id || `item-gs-${reservationCode}-${idx}`,
        title: titles[idx] || matched?.title || refCode,
        referenceCode: refCode,
        category: matched?.recordClass || 'Documento',
        fundName:
          matched?.subFondo ||
          matched?.collection ||
          'Acervo Histórico del Estado Zulia',
        institution: matched?.institution || DEFAULT_INSTITUTION,
      });
    }

    const rawRegType = getRowCell(row, 'Tipo_Registro');
    const registrationType =
      rawRegType === 'Usuario Registrado' || rawRegType === 'Usuario No Registrado'
        ? rawRegType
        : undefined;

    const requestedInstitution =
      getRowCell(row, 'Institucion_Solicitada', 'Institución_Solicitada') ||
      items.find((it) => Boolean(it.institution))?.institution ||
      DEFAULT_INSTITUTION;

    reservations.push({
      id: `res-${getInstitutionSiglas(requestedInstitution).toLowerCase()}-gs-${reservationCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      reservationCode,
      institution: requestedInstitution,
      date,
      timeSlot: getRowCell(row, 'Hora_Cita') || '08:30',
      status,
      visitorName,
      visitorIdNumber: getRowCell(row, 'Cedula'),
      visitorEmail: getRowCell(row, 'Correo'),
      visitorPhone: getRowCell(row, 'Telefono'),
      affiliation: getRowCell(row, 'Institucion') || 'Investigador independiente',
      municipality: getRowCell(row, 'Municipio') || undefined,
      parish: getRowCell(row, 'Parroquia') || undefined,
      userProfile: (getRowCell(row, 'Perfil_Usuario') || undefined) as ReadingRoomReservation['userProfile'],
      registrationType,
      assignedArchivist: getRowCell(row, 'Archivologo_Asignado') || undefined,
      internalNotes: getRowCell(row, 'Notas_Internas') || undefined,
      researchTopic: getRowCell(row, 'Tema_Consulta') || 'Consulta histórica en sala',
      items: items.map((it) => ({
        ...it,
        institution: it.institution || requestedInstitution,
      })),
      createdAt: getRowCell(row, 'Fecha_Creacion') || new Date().toISOString(),
      sheetsSyncStatus: 'Sincronizado',
      sheetsSyncedAt: new Date().toISOString(),
    });
  }

  return reservations.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function parseLoansSheetRows(
  rows: Array<Record<string, string>>,
  reservations: ReadingRoomReservation[],
  inventory: InventoryRecord[]
): ReadingRoomLoan[] {
  const loans: ReadingRoomLoan[] = [];
  const seen = new Set<string>();
  const validStatuses = new Set([
    'Por entregar',
    'Activo en sala',
    'Devolución parcial',
    'Devuelto',
    'Con incidencia',
  ]);

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const loanCode = getRowCell(row, 'Codigo_Prestamo');
    const date = getRowCell(row, 'Fecha');
    const visitorName = getRowCell(row, 'Nombre_Investigador');
    if (!loanCode || !date || !visitorName) continue;
    if (seen.has(loanCode)) continue;
    seen.add(loanCode);

    const reservationCode = getRowCell(row, 'Codigo_Reserva') || 'SALA-DIRECTO';
    const matchedRes = reservations.find((r) => r.reservationCode === reservationCode);
    const reservationId =
      getRowCell(row, 'ID_Reserva_Interno') || matchedRes?.id || '';

    const rawStatus = getRowCell(row, 'Estado');
    const status = (validStatuses.has(rawStatus)
      ? rawStatus
      : 'Por entregar') as ReadingRoomLoan['status'];

    let items: ReadingRoomLoan['items'] = [];
    const itemsJsonRaw = getRowCell(row, 'Items_JSON');
    if (itemsJsonRaw) {
      try {
        const parsed = JSON.parse(itemsJsonRaw);
        if (Array.isArray(parsed)) {
          items = parsed;
        }
      } catch {
        // Fallback to Materiales_Detalle parsing
      }
    }

    if (items.length === 0) {
      const detailParts = getRowCell(row, 'Materiales_Detalle')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      items = detailParts.map((part, idx) => {
        const match = part.match(/^(.+?)\s+-\s+(.+?)\s+\(([^)]+)\)$/);
        const refCode = match?.[1]?.trim() || `ITEM-${idx + 1}`;
        const title = match?.[2]?.trim() || part;
        const itemStatusRaw = match?.[3]?.trim() || 'Entregado en sala';
        const invMatch = inventory.find(
          (inv) => inv.topographicSignature.toLowerCase() === refCode.toLowerCase()
        );
        return {
          id: invMatch?.id || `loan-item-gs-${loanCode}-${idx}`,
          title,
          referenceCode: refCode,
          category: invMatch?.recordClass || 'Libro',
          fundName:
            invMatch?.subFondo || invMatch?.collection || 'Inventario General',
          institution: invMatch?.institution || DEFAULT_INSTITUTION,
          itemStatus: (itemStatusRaw as ReadingRoomLoan['items'][number]['itemStatus']),
        };
      });
    }

    const loanInstitution =
      getRowCell(row, 'Institucion', 'Institución') ||
      items[0]?.institution ||
      DEFAULT_INSTITUTION;

    loans.push({
      id:
        getRowCell(row, 'ID_Interno') ||
        `loan-${getInstitutionSiglas(loanInstitution).toLowerCase()}-gs-${loanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      loanCode,
      reservationId,
      reservationCode,
      institution: loanInstitution,
      date,
      timeSlot: getRowCell(row, 'Hora_Turno') || '08:30',
      tableNumber: getRowCell(row, 'Mesa_Sala') || 'Mesa 01 · Sala General',
      custodianName: getRowCell(row, 'Custodio') || 'Archivólogo de guardia',
      visitorName,
      visitorIdNumber: getRowCell(row, 'Cedula'),
      visitorEmail: getRowCell(row, 'Correo'),
      status,
      checkedOutAt: getRowCell(row, 'Hora_Entrega') || undefined,
      dueTime: getRowCell(row, 'Hora_Limite') || '15:30',
      returnedAt: getRowCell(row, 'Hora_Devolucion') || undefined,
      notes: getRowCell(row, 'Notas') || undefined,
      items,
      createdAt: getRowCell(row, 'Fecha_Creacion') || new Date().toISOString(),
    });
  }

  return loans.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function parseBlogSheetRows(
  rows: Array<Record<string, string>>,
  existingPosts: BlogArticleRecord[]
): BlogArticleRecord[] {
  const posts: BlogArticleRecord[] = [];
  const seenIds = new Set<string>();
  const existingById = new Map(existingPosts.map((p) => [p.id, p]));

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const id = getRowCell(row, 'ID_Articulo', 'ID_Noticia');
    const title = getRowCell(row, 'Titulo', 'Título');
    if (!id || !title || seenIds.has(id)) continue;
    seenIds.add(id);

    const existing = existingById.get(id);
    const rawCat = getRowCell(row, 'Categoria');
    const type = (rawCat
      ? rawCat.slice(0, 80)
      : existing?.type || DEFAULT_BLOG_THEMATIC_LINES[0]) as BlogArticleRecord['type'];

    const authorName =
      getRowCell(row, 'Autor') || existing?.author?.name || 'Equipo Editorial AHEZ';
    const authorRole =
      getRowCell(row, 'Autor_Rol') || existing?.author?.role || 'Investigador';
    const authorAffil =
      getRowCell(row, 'Autor_Institucion') ||
      existing?.author?.affiliation ||
      'Acervo Histórico del Estado Zulia';

    let sections = existing?.sections || [];
    const sectionsJson = getRowCell(row, 'Secciones_JSON');
    if (sectionsJson) {
      try {
        const parsed = JSON.parse(sectionsJson);
        if (Array.isArray(parsed) && parsed.length > 0) sections = parsed;
      } catch {
        // Keep existing fallback
      }
    }

    let sources = existing?.sources || [];
    const sourcesJson = getRowCell(row, 'Fuentes_JSON');
    if (sourcesJson) {
      try {
        const parsed = JSON.parse(sourcesJson);
        if (Array.isArray(parsed)) sources = parsed;
      } catch {
        // Keep existing fallback
      }
    }

    const summary = getRowCell(row, 'Resumen') || existing?.summary || title;
    const rawTags = getRowCell(row, 'Etiquetas');
    const tags = rawTags
      ? rawTags
          .split('|')
          .map((t) => t.trim())
          .filter(Boolean)
      : existing?.tags || [type];
    const statusRaw = getRowCell(row, 'Estado');
    const status = (statusRaw === 'Borrador' || statusRaw === 'Publicado' || statusRaw === 'En revisión'
      ? statusRaw
      : existing?.status || 'Publicado') as BlogArticleRecord['status'];
    const featuredRaw = getRowCell(row, 'Destacado').toLowerCase();
    const isFeatured = featuredRaw === 'sí' || featuredRaw === 'si' || featuredRaw === 'true';

    posts.push({
      id,
      slug:
        getRowCell(row, 'Slug') ||
        existing?.slug ||
        title
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-'),
      articleNumber:
        getRowCell(row, 'Numero_Articulo', 'Numero_Noticia') ||
        existing?.articleNumber ||
        'Artículo',
      type,
      edition: getRowCell(row, 'Edicion') || existing?.edition || 'Vol. VII',
      date: getRowCell(row, 'Fecha') || existing?.date || '',
      doiOrFolio: getRowCell(row, 'DOI_Folio') || existing?.doiOrFolio || 'AHEZ-BOL',
      title,
      subtitle: getRowCell(row, 'Subtitulo') || existing?.subtitle || '',
      author: {
        name: authorName,
        role: authorRole,
        affiliation: authorAffil,
      },
      authorOrVenue: `${authorName} · ${authorRole}`,
      readingTimeOrSchedule:
        getRowCell(row, 'Tiempo_Lectura', 'Horario_Lectura') ||
        existing?.readingTimeOrSchedule ||
        '5 min de lectura',
      tags,
      featuredImage:
        getRowCell(row, 'Imagen_URL') ||
        existing?.featuredImage ||
        '/src/assets/images/blog_actas_diputacion_1796151145677.jpg',
      featuredImageAlt:
        getRowCell(row, 'Imagen_Alt') || existing?.featuredImageAlt || title,
      featuredImageCaption:
        getRowCell(row, 'Imagen_Pie') || existing?.featuredImageCaption || '',
      relatedReferenceCode:
        getRowCell(row, 'Signatura_Relacionada') || existing?.relatedReferenceCode,
      summary,
      pullQuote: existing?.pullQuote,
      sections:
        sections.length > 0
          ? sections
          : [{ heading: 'Contenido', paragraphs: [summary] }],
      bodyParagraphs: existing?.bodyParagraphs || [summary],
      sources,
      status,
      isFeatured,
      updatedAt: getRowCell(row, 'Actualizado_En') || new Date().toISOString(),
    });
  }

  return posts.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function parsePressSheetRows(
  rows: Array<Record<string, string>>,
  existingPosts: BlogArticleRecord[]
): BlogArticleRecord[] {
  return parseBlogSheetRows(rows, existingPosts).map((item) => ({
    ...item,
    type: item.type || DEFAULT_PRESS_CATEGORIES[0],
  }));
}

export function parseSystemConfigFromConfigRows(
  rows: Array<Record<string, string>>,
  current: SystemGeneralConfig
): SystemGeneralConfig {
  const byKey = new Map<string, string>();
  for (const row of rows) {
    const k = getRowCell(row, 'Clave');
    const v = getRowCell(row, 'Valor');
    if (k) byKey.set(k, v);
  }

  const parseBool = (key: string, fallback: boolean): boolean => {
    const raw = byKey.get(key);
    if (!raw) return fallback;
    const norm = raw.toLowerCase().trim();
    if (norm === 'sí' || norm === 'si' || norm === 'true' || norm === '1') return true;
    if (norm === 'no' || norm === 'false' || norm === '0') return false;
    return fallback;
  };

  const maxHoursRaw = Number.parseInt(byKey.get('Maximo_Horas_Prestamo') || '', 10);

  return {
    institutionName: byKey.get('Institucion_Nombre') || current.institutionName,
    subtitle: byKey.get('Subtitulo') || current.subtitle,
    city: byKey.get('Ciudad') || current.city,
    address: byKey.get('Direccion') || current.address,
    hours: byKey.get('Horario_Atencion') || current.hours,
    email: byKey.get('Correo_Institucional') || current.email,
    phone: byKey.get('Telefono_Institucional') || current.phone,
    readingRoomCapacity: byKey.get('Capacidad_Sala') || current.readingRoomCapacity,
    maxLoanHoursInRoom:
      Number.isFinite(maxHoursRaw) && maxHoursRaw >= 1 && maxHoursRaw <= 8
        ? maxHoursRaw
        : current.maxLoanHoursInRoom,
    requireIdDocument: parseBool('Requiere_Cedula', current.requireIdDocument),
    pencilOnly: parseBool('Solo_Lapiz', current.pencilOnly),
    noFlashPhotography: parseBool('Sin_Flash', current.noFlashPhotography),
    glovesForPre1900: parseBool('Guantes_Pre1900', current.glovesForPre1900),
    autoCreateLoanOnCheckIn: parseBool(
      'Auto_Prestamo_CheckIn',
      current.autoCreateLoanOnCheckIn
    ),
    publicReservationsEnabled: parseBool(
      'Reservas_Publicas_Habilitadas',
      current.publicReservationsEnabled
    ),
    guidedToursEnabled: parseBool(
      'Visitas_Guiadas_Habilitadas',
      current.guidedToursEnabled ?? true
    ),
    maxGuidedTourAttendeesPerSlot: (() => {
      const raw = Number(byKey.get('Max_Personas_Visita_Guiada'));
      if (Number.isFinite(raw) && raw >= 1 && raw <= 300) return Math.round(raw);
      return current.maxGuidedTourAttendeesPerSlot ?? 40;
    })(),
    inventoryClasses: (() => {
      const defaultTypes = ['Libro', 'Revista', 'Documento', 'Foto', 'Mapa', 'Plano'];
      const rawNew = byKey.get('Tipos_Registro_Inventario');
      if (rawNew) {
        const list = rawNew
          .split('|')
          .map((item) => item.trim())
          .filter(Boolean);
        return list.length > 0 ? list : defaultTypes;
      }
      const rawLegacy = byKey.get('Clases_Inventario');
      if (!rawLegacy) return current.inventoryClasses ?? defaultTypes;
      const list = rawLegacy
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      const norm = list.map((item) => item.toLowerCase());
      if (
        norm.length === 2 &&
        norm.includes('fondo documental') &&
        norm.includes('colección')
      ) {
        return defaultTypes;
      }
      return list.length > 0 ? list : current.inventoryClasses ?? defaultTypes;
    })(),
    inventoryCollections: (() => {
      const raw =
        byKey.get('SubFondos_Inventario') || byKey.get('Colecciones_Inventario');
      if (!raw) {
        return (
          current.inventoryCollections ?? [
            'Archivo Histórico',
            'Biblioteca de Temas Zulianos',
            'Hemeroteca y Gacetas Oficiales',
            'Preservación y Digitalización',
          ]
        );
      }
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0
        ? list
        : current.inventoryCollections ?? [
            'Archivo Histórico',
            'Biblioteca de Temas Zulianos',
            'Hemeroteca y Gacetas Oficiales',
            'Preservación y Digitalización',
          ];
    })(),
    inventoryConservationStates: (() => {
      const raw = byKey.get('Estados_Conservacion_Inventario');
      const fallback =
        current.inventoryConservationStates &&
        current.inventoryConservationStates.length > 0
          ? current.inventoryConservationStates
          : [...DEFAULT_CONSERVATION_STATES];
      if (!raw) return fallback;
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0 ? list : fallback;
    })(),
    inventoryAccessibilityOptions: (() => {
      const rawJson = byKey.get('Accesibilidad_Consulta_JSON');
      const fallback =
        Array.isArray(current.inventoryAccessibilityOptions) &&
        current.inventoryAccessibilityOptions.length > 0
          ? current.inventoryAccessibilityOptions
          : DEFAULT_ACCESSIBILITY_OPTIONS.map((item) => ({ ...item }));
      if (!rawJson) return fallback;
      try {
        const parsed = JSON.parse(rawJson);
        if (!Array.isArray(parsed)) return fallback;
        const cleanList: InventoryAccessibilityOption[] = [];
        const seenNames = new Set<string>();
        for (let i = 0; i < parsed.length; i += 1) {
          const rec = (parsed[i] ?? {}) as Record<string, unknown>;
          const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
          if (!name) continue;
          const key = name.toLowerCase();
          if (seenNames.has(key)) continue;
          seenNames.add(key);
          cleanList.push({
            id:
              typeof rec.id === 'string' && rec.id.trim()
                ? rec.id.trim().slice(0, 80)
                : `acc-${i + 1}`,
            name,
            description:
              typeof rec.description === 'string'
                ? rec.description.trim().slice(0, 320)
                : '',
          });
        }
        return cleanList.length > 0 ? cleanList : fallback;
      } catch {
        return fallback;
      }
    })(),
    ...(() => {
      const rawInsts = byKey.get('Instituciones_Inventario');
      const parsedInsts = !rawInsts
        ? current.inventoryInstitutions ?? [...DEFAULT_INSTITUTION_OPTIONS]
        : (() => {
            const list = rawInsts
              .split('|')
              .map((item) => item.trim())
              .filter(Boolean);
            return list.length > 0
              ? list
              : current.inventoryInstitutions ?? [...DEFAULT_INSTITUTION_OPTIONS];
          })();

      let rawSiglasMap: Record<string, string> = {
        ...DEFAULT_INSTITUTION_SIGLAS,
        ...(current.institutionSiglas ?? {}),
      };
      const rawSiglasJson = byKey.get('Siglas_Instituciones');
      if (rawSiglasJson) {
        try {
          const parsedObj = JSON.parse(rawSiglasJson);
          if (parsedObj && typeof parsedObj === 'object' && !Array.isArray(parsedObj)) {
            rawSiglasMap = {
              ...rawSiglasMap,
              ...(parsedObj as Record<string, string>),
            };
          }
        } catch {
          // Ignore malformed Siglas_Instituciones JSON
        }
      }

      return {
        inventoryInstitutions: parsedInsts,
        institutionSiglas: resolveInstitutionSiglasMap(parsedInsts, rawSiglasMap),
      };
    })(),
    blogThematicLines: (() => {
      const raw =
        byKey.get('Lineas_Tematicas_Blog') ?? byKey.get('Lineas_Tematicas_Boletin');
      if (!raw) {
        return current.blogThematicLines && current.blogThematicLines.length > 0
          ? current.blogThematicLines
          : [...DEFAULT_BLOG_THEMATIC_LINES];
      }
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0
        ? list
        : current.blogThematicLines && current.blogThematicLines.length > 0
          ? current.blogThematicLines
          : [...DEFAULT_BLOG_THEMATIC_LINES];
    })(),
    blogAuthors: (() => {
      const raw = byKey.get('Autores_Blog') ?? byKey.get('Autores_Boletin');
      if (!raw) {
        return current.blogAuthors && current.blogAuthors.length > 0
          ? current.blogAuthors
          : [...DEFAULT_BLOG_AUTHORS];
      }
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0
        ? list
        : current.blogAuthors && current.blogAuthors.length > 0
          ? current.blogAuthors
          : [...DEFAULT_BLOG_AUTHORS];
    })(),
    pressCategories: (() => {
      const raw = byKey.get('Categorias_Prensa');
      if (!raw) {
        return current.pressCategories && current.pressCategories.length > 0
          ? current.pressCategories
          : [...DEFAULT_PRESS_CATEGORIES];
      }
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0
        ? list
        : current.pressCategories && current.pressCategories.length > 0
          ? current.pressCategories
          : [...DEFAULT_PRESS_CATEGORIES];
    })(),
    pressAuthors: (() => {
      const raw = byKey.get('Autores_Prensa');
      if (!raw) {
        return current.pressAuthors && current.pressAuthors.length > 0
          ? current.pressAuthors
          : [...DEFAULT_PRESS_AUTHORS];
      }
      const list = raw
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean);
      return list.length > 0
        ? list
        : current.pressAuthors && current.pressAuthors.length > 0
          ? current.pressAuthors
          : [...DEFAULT_PRESS_AUTHORS];
    })(),
    archiveNetwork: (() => {
      const rawJson = byKey.get('Red_Archivos_JSON');
      const fallback =
        current.archiveNetwork && current.archiveNetwork.length > 0
          ? current.archiveNetwork
          : DEFAULT_ARCHIVE_NETWORK.map((item) => ({ ...item }));
      if (!rawJson) return fallback;
      try {
        const parsed = JSON.parse(rawJson);
        if (!Array.isArray(parsed)) return fallback;
        const cleanList: ArchiveNetworkMember[] = [];
        for (let i = 0; i < parsed.length; i += 1) {
          const rec = (parsed[i] ?? {}) as Record<string, unknown>;
          const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 140) : '';
          if (!name) continue;
          const siglas =
            typeof rec.siglas === 'string' && rec.siglas.trim()
              ? rec.siglas.trim().toUpperCase().slice(0, 14)
              : name
                  .split(/\s+/)
                  .map((w) => w[0] || '')
                  .join('')
                  .toUpperCase()
                  .slice(0, 6) || 'ARC';
          cleanList.push({
            id:
              typeof rec.id === 'string' && rec.id.trim()
                ? rec.id.trim().slice(0, 80)
                : `red-${i + 1}`,
            name,
            siglas,
            city: typeof rec.city === 'string' ? rec.city.trim().slice(0, 120) : '',
            custodialScope:
              typeof rec.custodialScope === 'string'
                ? rec.custodialScope.trim().slice(0, 140)
                : '',
            description:
              typeof rec.description === 'string'
                ? rec.description.trim().slice(0, 500)
                : '',
            logoUrl: typeof rec.logoUrl === 'string' ? rec.logoUrl.trim().slice(0, 600) : '',
            ...(typeof rec.websiteUrl === 'string' && rec.websiteUrl.trim()
              ? { websiteUrl: rec.websiteUrl.trim().slice(0, 300) }
              : {}),
          });
        }
        return cleanList.length > 0 ? cleanList : fallback;
      } catch {
        return fallback;
      }
    })(),
    externalGazetteSources: (() => {
      const rawJson = byKey.get('Fuentes_Externas_Google_Sheets_JSON');
      const fallback =
        Array.isArray(current.externalGazetteSources) &&
        current.externalGazetteSources.length > 0
          ? current.externalGazetteSources
          : DEFAULT_EXTERNAL_GAZETTE_SOURCES.map((item) => ({ ...item }));
      if (!rawJson) return fallback;
      try {
        const parsed = JSON.parse(rawJson);
        if (!Array.isArray(parsed)) return fallback;
        const cleanList: ExternalSheetSourceConfig[] = [];
        for (let i = 0; i < parsed.length; i += 1) {
          const rec = (parsed[i] ?? {}) as Record<string, unknown>;
          const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 120) : '';
          if (!name) continue;
          const schemaType =
            rec.schemaType === 'decrees' ||
            rec.schemaType === 'naturalizations' ||
            rec.schemaType === 'scientific_articles' ||
            rec.schemaType === 'generic'
              ? rec.schemaType
              : 'generic';
          cleanList.push({
            id:
              typeof rec.id === 'string' && rec.id.trim()
                ? rec.id.trim().slice(0, 80)
                : `ext-${i + 1}`,
            name,
            schemaType,
            sourceUrl:
              typeof rec.sourceUrl === 'string' ? rec.sourceUrl.trim().slice(0, 600) : '',
            sheetName:
              typeof rec.sheetName === 'string' ? rec.sheetName.trim().slice(0, 120) : '',
            institution:
              typeof rec.institution === 'string' && rec.institution.trim()
                ? rec.institution.trim().slice(0, 120)
                : DEFAULT_INSTITUTION,
            enabledInPublicCatalog: rec.enabledInPublicCatalog !== false,
            ...(typeof rec.description === 'string' && rec.description.trim()
              ? { description: rec.description.trim().slice(0, 320) }
              : {}),
            ...(typeof rec.lastTestedAt === 'string' && rec.lastTestedAt.trim()
              ? { lastTestedAt: rec.lastTestedAt.trim().slice(0, 60) }
              : {}),
            ...(typeof rec.lastStatus === 'string' && rec.lastStatus.trim()
              ? { lastStatus: rec.lastStatus.trim().slice(0, 200) }
              : {}),
            ...(typeof rec.lastRowCount === 'number' && Number.isFinite(rec.lastRowCount)
              ? { lastRowCount: rec.lastRowCount }
              : {}),
          });
        }
        return cleanList.length > 0 ? cleanList : fallback;
      } catch {
        return fallback;
      }
    })(),
  };
}

export function parseRolesSheetRows(
  rows: Array<Record<string, string>>,
  currentRoles: AdminRoleDefinition[]
): AdminRoleDefinition[] {
  const parsed: AdminRoleDefinition[] = [];
  const currentById = new Map(currentRoles.map((r) => [r.id, r]));
  const seen = new Set<string>();

  for (const row of rows) {
    const rawId = getRowCell(row, 'ID_Rol');
    const id = rawId === 'role-editor-boletin' ? 'role-editor-blog' : rawId;
    const rawName = getRowCell(row, 'Nombre');
    const name = rawName === 'Editor del Boletín' ? 'Editor del Blog' : rawName;
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);

    const existing = currentById.get(id);
    let permissions = existing?.permissions;
    const permJson = getRowCell(row, 'Permisos_JSON');
    if (permJson) {
      try {
        const obj = JSON.parse(permJson);
        if (obj && typeof obj === 'object') {
          const rawPerms = obj as Partial<AdminRoleDefinition['permissions']>;
          const cloneSet = (
            candidate?: Partial<AdminRoleDefinition['permissions']['dashboard']>,
            fallback?: AdminRoleDefinition['permissions']['dashboard']
          ): AdminRoleDefinition['permissions']['dashboard'] => ({
            view: typeof candidate?.view === 'boolean' ? candidate.view : Boolean(fallback?.view),
            createEdit:
              typeof candidate?.createEdit === 'boolean'
                ? candidate.createEdit
                : Boolean(fallback?.createEdit),
            approveManage:
              typeof candidate?.approveManage === 'boolean'
                ? candidate.approveManage
                : Boolean(fallback?.approveManage),
            exportDelete:
              typeof candidate?.exportDelete === 'boolean'
                ? candidate.exportDelete
                : Boolean(fallback?.exportDelete),
          });
          const reservations = cloneSet(rawPerms.reservations, existing?.permissions.reservations);
          const inventory = cloneSet(rawPerms.inventory, existing?.permissions.inventory);
          const reports = cloneSet(rawPerms.reports, existing?.permissions.reports);
          const config = cloneSet(rawPerms.config, existing?.permissions.config);
          permissions = {
            dashboard: cloneSet(rawPerms.dashboard, existing?.permissions.dashboard),
            reservations,
            guidedTours: rawPerms.guidedTours
              ? cloneSet(rawPerms.guidedTours, reservations)
              : cloneSet(reservations),
            loans: cloneSet(rawPerms.loans, existing?.permissions.loans),
            inventory,
            gazettes: rawPerms.gazettes
              ? cloneSet(rawPerms.gazettes, inventory)
              : cloneSet(inventory),
            scientificArticles: rawPerms.scientificArticles
              ? cloneSet(rawPerms.scientificArticles, inventory)
              : cloneSet(inventory),
            reports,
            heritageReports: rawPerms.heritageReports
              ? cloneSet(rawPerms.heritageReports, reports)
              : cloneSet(reports),
            blog: cloneSet(rawPerms.blog, existing?.permissions.blog),
            press: cloneSet(rawPerms.press, existing?.permissions.press),
            users: cloneSet(rawPerms.users, existing?.permissions.users),
            templates: rawPerms.templates
              ? cloneSet(rawPerms.templates, config)
              : cloneSet(config),
            config,
          };
        }
      } catch {
        // Keep existing permissions
      }
    }
    if (!permissions) continue;

    const rawScope = getRowCell(row, 'Alcance_Institucional').toLowerCase();
    const institutionScope: 'assigned' | 'all' =
      id === 'role-superadmin'
        ? 'all'
        : rawScope
          ? rawScope.includes('todas') || rawScope === 'all'
            ? 'all'
            : 'assigned'
          : existing?.institutionScope ?? (id === 'role-admin-general' ? 'all' : 'assigned');

    const rawDesc = getRowCell(row, 'Descripcion');
    const cleanDesc =
      rawDesc && rawDesc.includes('Boletín')
        ? rawDesc.replace(/Boletín/g, 'Blog')
        : rawDesc;

    parsed.push({
      id,
      name,
      description: cleanDesc || existing?.description || '',
      isSystemDefault:
        getRowCell(row, 'Es_Sistema').toLowerCase() === 'sí' ||
        Boolean(existing?.isSystemDefault),
      isProtected: existing?.isProtected,
      institutionScope,
      permissions,
    });
  }

  return parsed.length > 0 ? parsed : currentRoles;
}

export function parseStaffSheetRows(
  rows: Array<Record<string, string>>,
  existingStaff: StaffAccount[],
  roles: AdminRoleDefinition[]
): StaffAccount[] {
  const byId = new Map(existingStaff.map((s) => [s.id, s]));
  const byEmail = new Map(existingStaff.map((s) => [s.email.toLowerCase(), s]));
  const roleIdByName = new Map(roles.map((r) => [r.name.toLowerCase(), r.id]));
  const validRoleIds = new Set(roles.map((r) => r.id));

  const next: StaffAccount[] = [];
  const seenIds = new Set<string>();

  for (const row of rows) {
    const id = getRowCell(row, 'ID_Personal');
    const fullName = getRowCell(row, 'Nombre_Completo');
    const email = getRowCell(row, 'Correo').toLowerCase();
    if (!id || !fullName || !email || seenIds.has(id)) continue;
    seenIds.add(id);

    const existing = byId.get(id) ?? byEmail.get(email);
    const rolRaw = getRowCell(row, 'Rol');
    const normalizedRolRaw =
      rolRaw === 'role-editor-boletin'
        ? 'role-editor-blog'
        : rolRaw.toLowerCase() === 'editor del boletín'
          ? 'Editor del Blog'
          : rolRaw;
    const resolvedRoleId =
      (validRoleIds.has(normalizedRolRaw)
        ? normalizedRolRaw
        : roleIdByName.get(normalizedRolRaw.toLowerCase())) ||
      existing?.roleId ||
      'role-archivologo-jefe';

    const statusRaw = getRowCell(row, 'Estado');
    const status = statusRaw === 'Suspendido' ? 'Suspendido' : 'Activo';

    const rawInst = getRowCell(row, 'Institucion', 'Institución', 'institution');
    const institution =
      resolvedRoleId === 'role-superadmin'
        ? ALL_INSTITUTIONS_VALUE
        : rawInst ||
          existing?.institution ||
          (resolvedRoleId === 'role-admin-general' ? ALL_INSTITUTIONS_VALUE : DEFAULT_INSTITUTION);

    const staffCode =
      getRowCell(row, 'Codigo_Personal') ||
      existing?.staffCode ||
      (id === 'stf-superadmin-edgar'
        ? 'STF-AHEZ-2026-0000'
        : generateStaffCode(institution, next));

    const parsedPassword = parsePasswordFromSheet(
      getRowCell(row, 'Contrasena', 'Contraseña', 'Password', 'Clave'),
      {
        salt: existing?.passwordSalt,
        hash: existing?.passwordHash,
      }
    );

    const staffBirthDate =
      normalizeSheetBirthDate(
        getRowCell(
          row,
          'Fecha_Cumpleanos',
          'Fecha_Cumpleaños',
          'Cumpleanos',
          'Cumpleaños',
          'Fecha_Nacimiento'
        )
      ) || existing?.birthDate;

    next.push({
      id,
      staffCode,
      fullName,
      cedula: getRowCell(row, 'Cedula') || existing?.cedula || '',
      email,
      department: getRowCell(row, 'Departamento') || existing?.department || 'Archivo General',
      institution,
      roleId: resolvedRoleId,
      status,
      isProtected: existing?.isProtected,
      ...(staffBirthDate ? { birthDate: staffBirthDate } : {}),
      passwordSalt: parsedPassword.passwordSalt,
      passwordHash: parsedPassword.passwordHash,
      lastActiveAt:
        getRowCell(row, 'Ultima_Actividad') ||
        existing?.lastActiveAt ||
        new Date().toISOString(),
    });
  }

  return next.length > 0 ? next : existingStaff;
}

export function parseAvailabilityFromConfigRows(
  rows: Array<Record<string, string>>,
  current: AvailabilityConfig
): AvailabilityConfig {
  const byKey = new Map<string, string>();
  const byKeyLower = new Map<string, string>();
  for (const row of rows) {
    const k = getRowCell(row, 'Clave').trim();
    const rawV = getRowCell(row, 'Valor');
    const v = rawV.startsWith("'") ? rawV.slice(1) : rawV;
    if (k) {
      byKey.set(k, v);
      byKeyLower.set(k.toLowerCase(), v);
    }
  }
  const getCfgVal = (key: string): string | undefined =>
    byKey.get(key) ?? byKeyLower.get(key.toLowerCase());

  const next: AvailabilityConfig = { ...current };

  let hasAgendaJsonWeekdays = false;
  let hasAgendaJsonSlots = false;
  const agendaJsonRaw = getCfgVal('Agenda_JSON');
  if (agendaJsonRaw) {
    try {
      const parsed = JSON.parse(agendaJsonRaw) as Partial<AvailabilityConfig>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (Array.isArray(parsed.enabledWeekdays)) {
          next.enabledWeekdays = Array.from(
            new Set(
              parsed.enabledWeekdays.filter(
                (d): d is number => Number.isInteger(d) && d >= 0 && d <= 6
              )
            )
          ).sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
          hasAgendaJsonWeekdays = true;
        }
        if (
          typeof parsed.maxItemsPerReservation === 'number' &&
          Number.isFinite(parsed.maxItemsPerReservation) &&
          parsed.maxItemsPerReservation >= 1 &&
          parsed.maxItemsPerReservation <= 20
        ) {
          next.maxItemsPerReservation = Math.floor(parsed.maxItemsPerReservation);
        }
        if (
          typeof parsed.advanceBookingDays === 'number' &&
          Number.isFinite(parsed.advanceBookingDays) &&
          parsed.advanceBookingDays >= 1 &&
          parsed.advanceBookingDays <= 365
        ) {
          next.advanceBookingDays = Math.floor(parsed.advanceBookingDays);
        }
        if (Array.isArray(parsed.timeSlots)) {
          const cleanSlots = parsed.timeSlots
            .filter(
              (s): s is AvailabilityConfig['timeSlots'][number] =>
                Boolean(s) &&
                typeof s === 'object' &&
                typeof s.time === 'string' &&
                /^\d{2}:\d{2}$/.test(s.time)
            )
            .map((s, idx) => ({
              id:
                typeof s.id === 'string' && s.id.trim()
                  ? s.id.trim()
                  : `slot-gs-${idx}-${s.time.replace(':', '')}`,
              time: s.time,
              endTime:
                typeof s.endTime === 'string' &&
                /^\d{2}:\d{2}$/.test(s.endTime) &&
                s.endTime > s.time
                  ? s.endTime
                  : undefined,
              label:
                typeof s.label === 'string' && s.label.trim()
                  ? s.label.trim()
                  : s.time,
              enabled: Boolean(s.enabled),
              capacity: Math.max(1, Math.min(30, Number(s.capacity) || 4)),
            }))
            .sort((a, b) => a.time.localeCompare(b.time));
          next.timeSlots = cleanSlots;
          hasAgendaJsonSlots = true;
        }
        if (Array.isArray(parsed.blockedDates)) {
          next.blockedDates = parsed.blockedDates
            .filter(
              (b): b is { date: string; reason: string } =>
                Boolean(b) &&
                typeof b === 'object' &&
                typeof b.date === 'string' &&
                /^\d{4}-\d{2}-\d{2}$/.test(b.date)
            )
            .map((b) => ({
              date: b.date,
              reason:
                typeof b.reason === 'string' && b.reason.trim()
                  ? b.reason.trim()
                  : 'Fecha bloqueada',
            }));
        }
      }
    } catch {
      // Ignore malformed Agenda_JSON and fall back to individual Configuracion keys
    }
  }

  const WEEKDAY_TOKEN_MAP: Record<string, number> = {
    '0': 0,
    domingo: 0,
    dom: 0,
    '1': 1,
    lunes: 1,
    lun: 1,
    '2': 2,
    martes: 2,
    mar: 2,
    '3': 3,
    miercoles: 3,
    miércoles: 3,
    mie: 3,
    mié: 3,
    '4': 4,
    jueves: 4,
    jue: 4,
    '5': 5,
    viernes: 5,
    vie: 5,
    '6': 6,
    sabado: 6,
    sábado: 6,
    sab: 6,
    sáb: 6,
  };

  const weekdaysRaw = getCfgVal('Dias_Habilitados_Semana');
  if (weekdaysRaw !== undefined) {
    const tokens = weekdaysRaw
      .split(/[,;|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      if (!hasAgendaJsonWeekdays) {
        next.enabledWeekdays = [];
      }
    } else {
      let hasCorruptedDateToken = false;
      const parsedDays = tokens
        .map((token) => {
          const lower = token.toLowerCase();
          if (Object.prototype.hasOwnProperty.call(WEEKDAY_TOKEN_MAP, lower)) {
            return WEEKDAY_TOKEN_MAP[lower];
          }
          const n = Number(token);
          if (Number.isInteger(n) && n >= 0 && n <= 6) {
            return n;
          }
          hasCorruptedDateToken = true;
          return -1;
        })
        .filter((n) => n >= 0 && n <= 6);
      if (parsedDays.length > 0 && !(hasAgendaJsonWeekdays && hasCorruptedDateToken)) {
        next.enabledWeekdays = Array.from(new Set(parsedDays)).sort(
          (a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b)
        );
      }
    }
  }

  const maxItemsRaw = getCfgVal('Max_Items_Por_Reserva');
  if (maxItemsRaw) {
    const n = Number.parseInt(maxItemsRaw, 10);
    if (Number.isFinite(n) && n >= 1 && n <= 20) {
      next.maxItemsPerReservation = n;
    }
  }

  const advanceRaw = getCfgVal('Dias_Anticipacion_Reserva');
  if (advanceRaw) {
    const n = Number.parseInt(advanceRaw, 10);
    if (Number.isFinite(n) && n >= 1 && n <= 365) {
      next.advanceBookingDays = n;
    }
  }

  const blockedRaw = getCfgVal('Fechas_Bloqueadas');
  if (blockedRaw !== undefined) {
    if (blockedRaw === 'Ninguna' || blockedRaw === '') {
      next.blockedDates = [];
    } else {
      const parsedBlocked = blockedRaw
        .split('|')
        .map((chunk) => chunk.trim())
        .map((chunk) => {
          const match = chunk.match(/^(\d{4}-\d{2}-\d{2}):\s*(.*)$/);
          if (!match) return null;
          return { date: match[1], reason: match[2].trim() || 'Fecha bloqueada' };
        })
        .filter((x): x is { date: string; reason: string } => x !== null);
      if (parsedBlocked.length > 0) {
        next.blockedDates = parsedBlocked;
      }
    }
  }

  const slotsRaw = getCfgVal('Bloques_Horarios');
  if (!hasAgendaJsonSlots && slotsRaw) {
    const parsedSlots = slotsRaw
      .split('|')
      .map((chunk, idx) => {
        const match = chunk
          .trim()
          .match(
            /^(\d{1,2}:\d{2})(?:[–-](\d{1,2}:\d{2}))?\s*\((.+),\s*cupos:\s*(\d+),\s*(Activo|Inactivo)\)$/i
          );
        if (!match) return null;
        const normalizeHHMM = (val: string) => {
          const [h, m] = val.split(':');
          return `${h.padStart(2, '0')}:${m}`;
        };
        const time = normalizeHHMM(match[1]);
        const endTime = match[2] ? normalizeHHMM(match[2]) : undefined;
        return {
          id: `slot-gs-${idx}-${time.replace(':', '')}`,
          time,
          endTime: endTime && endTime > time ? endTime : undefined,
          label: match[3].trim(),
          capacity: Math.max(1, Math.min(30, Number.parseInt(match[4], 10) || 4)),
          enabled: match[5].toLowerCase() === 'activo',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.time.localeCompare(b.time));
    if (parsedSlots.length > 0) {
      next.timeSlots = parsedSlots;
    }
  }

  return next;
}

const ALLOWED_NEWSLETTER_INTERESTS = new Set<NewsletterInterestArea>([
  'Blog completo (artículos, noticias y eventos)',
  'Artículos de investigación histórica',
  'Noticias y nuevas catalogaciones',
  'Agenda de eventos y coloquios',
]);

function normalizeInterestValue(raw: string): string {
  if (raw === 'Boletín completo (artículos, noticias y eventos)') {
    return 'Blog completo (artículos, noticias y eventos)';
  }
  return raw;
}

export function parseSubscribersSheetRows(
  rows: Array<Record<string, string>>
): NewsletterSubscriberRecord[] {
  const result: NewsletterSubscriberRecord[] = [];
  const seenEmails = new Set<string>();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const email = getRowCell(row, 'Correo', 'Email').trim().toLowerCase();
    const fullName = getRowCell(row, 'Nombre_Completo', 'Nombre', 'Nombre completo');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (seenEmails.has(email)) continue;
    seenEmails.add(email);

    const rawInterest = normalizeInterestValue(
      getRowCell(row, 'Area_Interes', 'Contenido de interés')
    );
    const interestArea: NewsletterInterestArea = ALLOWED_NEWSLETTER_INTERESTS.has(
      rawInterest as NewsletterInterestArea
    )
      ? (rawInterest as NewsletterInterestArea)
      : 'Blog completo (artículos, noticias y eventos)';

    const rawSource = getRowCell(row, 'Origen');
    const source: NewsletterSubscriberRecord['source'] =
      rawSource === 'Artículo Blog' || rawSource === 'Artículo Boletín'
        ? 'Artículo Blog'
        : rawSource === 'Registro de Usuario'
          ? 'Registro de Usuario'
          : rawSource === 'Administrador'
            ? 'Administrador'
            : 'Portal Web';

    const rawStatus = getRowCell(row, 'Estado');
    const status: NewsletterSubscriberRecord['status'] =
      rawStatus === 'Dado de baja' ? 'Dado de baja' : 'Activo';
    const unsubscribedAt = getRowCell(row, 'Fecha_Baja') || undefined;

    result.push({
      id: getRowCell(row, 'ID_Suscriptor') || `sub-gs-${i + 1}`,
      folio: getRowCell(row, 'Folio') || `BLG-${new Date().getFullYear()}-${String(1000 + i)}`,
      fullName: fullName || email.split('@')[0],
      email,
      interestArea,
      source,
      status,
      createdAt: getRowCell(row, 'Fecha_Suscripcion') || new Date().toISOString(),
      lastSentAt: getRowCell(row, 'Ultimo_Envio') || undefined,
      ...(unsubscribedAt ? { unsubscribedAt } : {}),
    });
  }

  return result.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function parseCampaignsSheetRows(
  rows: Array<Record<string, string>>
): NewsletterCampaignRecord[] {
  const result: NewsletterCampaignRecord[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] ?? {};
    const id = getRowCell(row, 'ID_Campana');
    const subject = getRowCell(row, 'Asunto');
    if (!id || !subject || seenIds.has(id)) continue;
    seenIds.add(id);

    const rawStatus = getRowCell(row, 'Estado_Envio');
    const status: NewsletterCampaignRecord['status'] =
      rawStatus === 'Borrador' ||
      rawStatus === 'Enviada' ||
      rawStatus === 'Parcial' ||
      rawStatus === 'Error' ||
      rawStatus === 'Registrada (sin webhook)'
        ? rawStatus
        : 'Enviada';

    const articleTitles = getRowCell(row, 'Articulos_Incluidos')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const articleIds = getRowCell(row, 'IDs_Articulos')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const rawSegment = normalizeInterestValue(getRowCell(row, 'Segmento'));
    const segment: NewsletterCampaignRecord['segment'] =
      rawSegment === 'Todos los activos' ||
      rawSegment === 'No registrados como usuario' ||
      rawSegment === 'Cumpleaños' ||
      rawSegment === 'Selección manual' ||
      rawSegment === 'Intereses múltiples' ||
      ALLOWED_NEWSLETTER_INTERESTS.has(rawSegment as NewsletterInterestArea)
        ? (rawSegment as NewsletterCampaignRecord['segment'])
        : 'Todos los activos';

    const rawTargetInterests = getRowCell(row, 'Intereses_Objetivo')
      .split('|')
      .map((s) => normalizeInterestValue(s.trim()))
      .filter((s): s is NewsletterInterestArea =>
        ALLOWED_NEWSLETTER_INTERESTS.has(s as NewsletterInterestArea)
      );

    const includeFullRaw = getRowCell(
      row,
      'Incluye_Blog_Completo',
      'Incluye_Boletin_Completo'
    ).toLowerCase();
    const includeFullBulletinSubscribers =
      includeFullRaw === 'no' || includeFullRaw === 'false' ? false : true;

    const recipientIds = getRowCell(row, 'IDs_Destinatarios')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let parsedBlocks: EmailCampaignBlock[] | undefined;
    const rawBlocksJson = getRowCell(row, 'Bloques_JSON');
    if (rawBlocksJson) {
      try {
        const parsed = JSON.parse(rawBlocksJson);
        if (Array.isArray(parsed)) {
          const validTypes = new Set<EmailCampaignBlockType>([
            'text',
            'articles',
            'callout',
            'cta',
            'divider',
          ]);
          const normalized = parsed
            .filter(
              (item): item is Record<string, unknown> =>
                Boolean(item) &&
                typeof item === 'object' &&
                validTypes.has(String((item as Record<string, unknown>).type) as EmailCampaignBlockType)
            )
            .map((item, idx) => ({
              id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `blk-${idx + 1}`,
              type: item.type as EmailCampaignBlockType,
              ...(typeof item.heading === 'string' && item.heading.trim()
                ? { heading: item.heading.trim() }
                : {}),
              ...(typeof item.content === 'string' && item.content.trim()
                ? { content: item.content }
                : {}),
              ...(typeof item.ctaLabel === 'string' && item.ctaLabel.trim()
                ? { ctaLabel: item.ctaLabel.trim() }
                : {}),
              ...(typeof item.ctaUrl === 'string' && item.ctaUrl.trim()
                ? { ctaUrl: item.ctaUrl.trim() }
                : {}),
            }));
          if (normalized.length > 0) {
            parsedBlocks = normalized;
          }
        }
      } catch {
        // Ignore malformed blocks JSON
      }
    }

    result.push({
      id,
      campaignName: getRowCell(row, 'Nombre_Campana') || undefined,
      subject,
      introText: getRowCell(row, 'Resumen_Mensaje'),
      ...(parsedBlocks ? { blocks: parsedBlocks } : {}),
      ctaLabel: getRowCell(row, 'CTA_Texto') || undefined,
      ctaUrl: getRowCell(row, 'CTA_URL') || undefined,
      articleIds,
      articleTitles,
      segment,
      targetInterests: rawTargetInterests.length > 0 ? rawTargetInterests : undefined,
      includeFullBulletinSubscribers,
      recipientIds: recipientIds.length > 0 ? recipientIds : undefined,
      recipientCount: Number.parseInt(getRowCell(row, 'Total_Destinatarios') || '0', 10) || 0,
      sentCount: Number.parseInt(getRowCell(row, 'Enviados') || '0', 10) || 0,
      failedCount: Number.parseInt(getRowCell(row, 'Fallidos') || '0', 10) || 0,
      status,
      deliveryDetails: getRowCell(row, 'Detalle_Entrega'),
      sentBy: getRowCell(row, 'Enviado_Por') || 'Equipo Editorial',
      createdAt: getRowCell(row, 'Fecha_Envio') || new Date().toISOString(),
    });
  }

  return result.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function parsePressCampaignsSheetRows(
  rows: Array<Record<string, string>>
): NewsletterCampaignRecord[] {
  return parseCampaignsSheetRows(rows);
}

export function parseTemplatesSheetRows(
  rows: Array<Record<string, string>>
): MessageTemplate[] {
  const result: MessageTemplate[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const id = getRowCell(row, 'ID_Plantilla');
    const name = getRowCell(row, 'Nombre');
    const body = getRowCell(row, 'Contenido');
    const rawChannel = getRowCell(row, 'Canal').toLowerCase();
    const channel: MessageTemplateChannel =
      rawChannel === 'whatsapp' ? 'whatsapp' : 'email';

    if (!id || !name || !body || seen.has(id)) continue;
    seen.add(id);

    const subject = getRowCell(row, 'Asunto');
    const description = getRowCell(row, 'Descripcion');
    const updatedAt = getRowCell(row, 'Fecha_Actualizacion') || new Date().toISOString();

    result.push({
      id,
      name,
      channel,
      ...(subject ? { subject } : {}),
      ...(description ? { description } : {}),
      body,
      updatedAt,
    });
  }

  return result;
}

export function parseHeritageReportsSheetRows(
  rows: Array<Record<string, string>>
): HeritageReportRecord[] {
  const result: HeritageReportRecord[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const id = getRowCell(row, 'ID_Informe');
    const title = getRowCell(row, 'Titulo');
    const topic = getRowCell(row, 'Tema_Patrimonio');
    if (!id || (!title && !topic) || seen.has(id)) continue;
    seen.add(id);

    const rawStatus = getRowCell(row, 'Estado');
    const status: HeritageReportStatus =
      rawStatus === 'Emitido' || rawStatus === 'Enviado' ? rawStatus : 'Borrador';

    let sources: HeritageReportSource[] = [];
    const rawBib = getRowCell(row, 'Bibliografia_JSON');
    if (rawBib) {
      try {
        const parsed = JSON.parse(rawBib);
        if (Array.isArray(parsed)) {
          sources = parsed.filter(
            (s): s is HeritageReportSource =>
              Boolean(s) && typeof s === 'object' && typeof s.title === 'string'
          );
        }
      } catch {
        sources = [];
      }
    }

    const rawChannel = getRowCell(row, 'Ultimo_Canal_Envio').toLowerCase();
    const lastSentChannel =
      rawChannel === 'email' || rawChannel === 'whatsapp'
        ? (rawChannel as 'email' | 'whatsapp')
        : undefined;

    const createdAt = getRowCell(row, 'Fecha_Creacion') || new Date().toISOString();
    const updatedAt = getRowCell(row, 'Ultima_Actualizacion') || createdAt;
    const officialReference = getRowCell(row, 'Referencia_Oficial');
    const recipientRole = getRowCell(row, 'Cargo');
    const recipientInstitution = getRowCell(row, 'Institucion_Destino');
    const recipientEmail = getRowCell(row, 'Email_Destino');
    const recipientPhone = getRowCell(row, 'Telefono_Destino');
    const signerNote = getRowCell(row, 'Nota_Firma');
    const lastSentTo = getRowCell(row, 'Enviado_A');
    const lastSentAt = getRowCell(row, 'Fecha_Envio');

    result.push({
      id,
      reportCode: getRowCell(row, 'Codigo_Oficio') || id,
      status,
      ...(officialReference ? { officialReference } : {}),
      recipientName: getRowCell(row, 'Destinatario') || 'Solicitante institucional',
      ...(recipientRole ? { recipientRole } : {}),
      ...(recipientInstitution ? { recipientInstitution } : {}),
      ...(recipientEmail ? { recipientEmail } : {}),
      ...(recipientPhone ? { recipientPhone } : {}),
      topic: topic || title,
      searchScopeLabel:
        getRowCell(row, 'Alcance_Busqueda') || 'Biblioteca de Temas Zulianos',
      title: title || `Informe Patrimonial: ${topic}`,
      narrative: getRowCell(row, 'Narrativa'),
      sources,
      ...(signerNote ? { signerNote } : {}),
      createdBy: getRowCell(row, 'Creado_Por') || 'Personal autorizado',
      createdAt,
      updatedAt,
      ...(lastSentAt ? { lastSentAt } : {}),
      ...(lastSentChannel ? { lastSentChannel } : {}),
      ...(lastSentTo ? { lastSentTo } : {}),
    });
  }

  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function parseGuidedToursSheetRows(
  rows: Array<Record<string, string>>
): GuidedTourRecord[] {
  const result: GuidedTourRecord[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const id = getRowCell(row, 'ID_Visita');
    const tourCode = getRowCell(row, 'Codigo_Visita') || id;
    const contactName = getRowCell(row, 'Contacto_Nombre');
    const groupName = getRowCell(row, 'Grupo_Institucion');
    if (!id || (!contactName && !groupName) || seen.has(id)) continue;
    seen.add(id);

    const rawStatus = getRowCell(row, 'Estado');
    const status: GuidedTourStatus =
      rawStatus === 'Confirmada' ||
      rawStatus === 'En recorrido' ||
      rawStatus === 'Realizada' ||
      rawStatus === 'Cancelada'
        ? rawStatus
        : 'Pendiente';

    const rawOrigin = getRowCell(row, 'Origen');
    const originType: GuidedTourOriginType =
      rawOrigin === 'Sin cita previa' ? 'Sin cita previa' : 'Reservación previa';

    const rawVisitorType = getRowCell(row, 'Tipo_Visitante');
    const visitorType: GuidedTourVisitorType =
      rawVisitorType === 'Institución Educativa'
        ? 'Institución Educativa'
        : 'Turista / Particular';

    const rawLevel = getRowCell(row, 'Nivel_Educativo');
    const educationLevel: GuidedTourEducationLevel | undefined =
      rawLevel === 'Primaria' ||
      rawLevel === 'Secundaria' ||
      rawLevel === 'Universitario' ||
      rawLevel === 'Mixto / Otro'
        ? rawLevel
        : undefined;

    const parseOptNum = (val: string): number | undefined => {
      if (!val.trim()) return undefined;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined;
    };

    const studentsCount = parseOptNum(getRowCell(row, 'Cant_Estudiantes'));
    const companionsCount = parseOptNum(getRowCell(row, 'Cant_Acompanantes'));
    const expectedRaw = parseOptNum(getRowCell(row, 'Asistentes_Esperados'));
    const actualAttendees = parseOptNum(getRowCell(row, 'Asistentes_Reales'));

    const createdAt = getRowCell(row, 'Fecha_Creacion') || new Date().toISOString();
    const updatedAt = getRowCell(row, 'Ultima_Actualizacion') || createdAt;

    result.push({
      id,
      tourCode,
      institution: getRowCell(row, 'Institucion') || DEFAULT_INSTITUTION,
      date: getRowCell(row, 'Fecha') || createdAt.slice(0, 10),
      timeSlot: getRowCell(row, 'Horario') || '09:00',
      status,
      originType,
      visitorType,
      groupName: groupName || contactName || 'Visitantes',
      ...(educationLevel ? { educationLevel } : {}),
      ...(getRowCell(row, 'Grado_Semestre')
        ? { gradeOrSemester: getRowCell(row, 'Grado_Semestre') }
        : {}),
      contactName: contactName || groupName || 'Visitante',
      ...(getRowCell(row, 'Cedula_Contacto')
        ? { contactIdNumber: getRowCell(row, 'Cedula_Contacto') }
        : {}),
      ...(getRowCell(row, 'Email_Contacto')
        ? { contactEmail: getRowCell(row, 'Email_Contacto') }
        : {}),
      ...(getRowCell(row, 'Telefono_Contacto')
        ? { contactPhone: getRowCell(row, 'Telefono_Contacto') }
        : {}),
      ...(getRowCell(row, 'Ciudad_Procedencia')
        ? { originCity: getRowCell(row, 'Ciudad_Procedencia') }
        : {}),
      ...(getRowCell(row, 'Pais_Procedencia')
        ? { originCountry: getRowCell(row, 'Pais_Procedencia') }
        : {}),
      ...(getRowCell(row, 'Idioma_Preferido')
        ? { preferredLanguage: getRowCell(row, 'Idioma_Preferido') }
        : {}),
      ...(studentsCount !== undefined ? { studentsCount } : {}),
      ...(companionsCount !== undefined ? { companionsCount } : {}),
      expectedAttendees: Math.max(1, expectedRaw ?? 1),
      ...(actualAttendees !== undefined ? { actualAttendees } : {}),
      ...(getRowCell(row, 'Interes_Motivo')
        ? { interestNotes: getRowCell(row, 'Interes_Motivo') }
        : {}),
      ...(getRowCell(row, 'Guia_Asignado')
        ? { assignedGuide: getRowCell(row, 'Guia_Asignado') }
        : {}),
      ...(getRowCell(row, 'Observaciones_Internas')
        ? { internalNotes: getRowCell(row, 'Observaciones_Internas') }
        : {}),
      ...(getRowCell(row, 'Hora_Inicio_Real')
        ? { actualStartTime: getRowCell(row, 'Hora_Inicio_Real') }
        : {}),
      ...(getRowCell(row, 'Hora_Cierre_Real')
        ? { actualEndTime: getRowCell(row, 'Hora_Cierre_Real') }
        : {}),
      ...(getRowCell(row, 'Creado_Por')
        ? { createdBy: getRowCell(row, 'Creado_Por') }
        : {}),
      createdAt,
      updatedAt,
      sheetsSyncStatus: 'Sincronizado',
      sheetsSyncedAt: updatedAt,
    });
  }

  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
