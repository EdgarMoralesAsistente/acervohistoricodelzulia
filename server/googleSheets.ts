import type {
  ArchiveStoreState,
  AvailabilityConfig,
  BlogArticleRecord,
  InventoryRecord,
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
  | 'Boletin'
  | 'Personal'
  | 'Roles'
  | 'Configuracion';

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
  Institucion: string;
  Tema_Consulta: string;
  Cantidad_Items: number;
  Signaturas_Solicitadas: string;
  Titulos_Solicitados: string;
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
  'Institucion',
  'Tema_Consulta',
  'Cantidad_Items',
  'Signaturas_Solicitadas',
  'Titulos_Solicitados',
  'Fecha_Creacion',
];

export function mapReservationToSheetRow(
  reservation: ReadingRoomReservation
): GoogleSheetRowPayload {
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
    Institucion: sanitizeSheetCell(reservation.affiliation || 'Investigador independiente'),
    Tema_Consulta: sanitizeSheetCell(reservation.researchTopic),
    Cantidad_Items: reservation.items.length,
    Signaturas_Solicitadas: sanitizeSheetCell(
      reservation.items.map((item) => item.referenceCode).join(' | ')
    ),
    Titulos_Solicitados: sanitizeSheetCell(
      reservation.items.map((item) => item.title).join(' | ')
    ),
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
  'Clase',
  'Titulo',
  'Subtitulo',
  'Edicion',
  'Coleccion_Fondo',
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
];

export function mapInventoryToSheetRow(
  item: InventoryRecord
): Record<string, string | number | boolean> {
  const fallbackQr = JSON.stringify({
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

  return {
    ID_Interno: sanitizeSheetCell(item.id),
    ID_Registro: sanitizeSheetCell(item.registroId),
    Fecha_Registro: sanitizeSheetCell(item.registrationDate),
    Analista: sanitizeSheetCell(item.analyst),
    Clase: sanitizeSheetCell(item.recordClass),
    Titulo: sanitizeSheetCell(item.title),
    Subtitulo: sanitizeSheetCell(item.subtitle),
    Edicion: sanitizeSheetCell(item.edition),
    Coleccion_Fondo: sanitizeSheetCell(item.collection),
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
  };
}

export function buildInventorySheet(
  records: InventoryRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Inventario',
    keyField: 'ID_Registro',
    headers: INVENTORY_HEADERS,
    rows: records.map(mapInventoryToSheetRow),
    replaceAll,
  };
}

export const LOANS_HEADERS: string[] = [
  'ID_Interno',
  'Codigo_Prestamo',
  'Codigo_Reserva',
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
  'Fecha_Registro',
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
      Fecha_Registro: sanitizeSheetCell(u.createdAt),
    })),
    replaceAll,
  };
}

export const BLOG_HEADERS: string[] = [
  'ID_Articulo',
  'Numero_Articulo',
  'Titulo',
  'Subtitulo',
  'Categoria',
  'Edicion',
  'Fecha',
  'DOI_Folio',
  'Autor',
  'Estado',
  'Destacado',
  'Actualizado_En',
];

export function buildBlogSheet(
  posts: BlogArticleRecord[],
  replaceAll = false
): GoogleSheetSyncPayload {
  return {
    sheetName: 'Boletin',
    keyField: 'ID_Articulo',
    headers: BLOG_HEADERS,
    rows: posts.map((post) => ({
      ID_Articulo: sanitizeSheetCell(post.id),
      Numero_Articulo: sanitizeSheetCell(post.articleNumber),
      Titulo: sanitizeSheetCell(post.title),
      Subtitulo: sanitizeSheetCell(post.subtitle),
      Categoria: sanitizeSheetCell(post.type),
      Edicion: sanitizeSheetCell(post.edition),
      Fecha: sanitizeSheetCell(post.date),
      DOI_Folio: sanitizeSheetCell(post.doiOrFolio),
      Autor: sanitizeSheetCell(post.author?.name || post.authorOrVenue),
      Estado: sanitizeSheetCell(post.status),
      Destacado: post.isFeatured ? 'Sí' : 'No',
      Actualizado_En: sanitizeSheetCell(post.updatedAt),
    })),
    replaceAll,
  };
}

export const STAFF_HEADERS: string[] = [
  'ID_Personal',
  'Nombre_Completo',
  'Cedula',
  'Correo',
  'Departamento',
  'Rol',
  'Estado',
  'Ultima_Actividad',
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
      Nombre_Completo: sanitizeSheetCell(s.fullName),
      Cedula: sanitizeSheetCell(s.cedula),
      Correo: sanitizeSheetCell(s.email),
      Departamento: sanitizeSheetCell(s.department),
      Rol: sanitizeSheetCell(roleNameMap.get(s.roleId) || s.roleId),
      Estado: sanitizeSheetCell(s.status),
      Ultima_Actividad: sanitizeSheetCell(s.lastActiveAt),
    })),
    replaceAll,
  };
}

export const ROLES_HEADERS: string[] = [
  'ID_Rol',
  'Nombre',
  'Descripcion',
  'Es_Sistema',
  'Permisos_Resumen',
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
        Permisos_Resumen: sanitizeSheetCell(enabledModules),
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
    ['Dias_Habilitados_Semana', availability.enabledWeekdays.join(', ')],
    ['Max_Items_Por_Reserva', availability.maxItemsPerReservation],
    ['Dias_Anticipacion_Reserva', availability.advanceBookingDays],
    [
      'Bloques_Horarios',
      availability.timeSlots
        .map(
          (s) =>
            `${s.time}${s.endTime ? `–${s.endTime}` : ''} (${s.label}, cupos: ${s.capacity}, ${s.enabled ? 'Activo' : 'Inactivo'})`
        )
        .join(' | '),
    ],
    [
      'Fechas_Bloqueadas',
      availability.blockedDates
        .map((b) => `${b.date}: ${b.reason}`)
        .join(' | ') || 'Ninguna',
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

export function buildAllBackendSheets(
  store: ArchiveStoreState
): GoogleSheetSyncPayload[] {
  return [
    buildReservationsSheet(store.reservations, true),
    buildInventorySheet(store.inventory, true),
    buildLoansSheet(store.loans, true),
    buildUsersSheet(store.registeredUsers, true),
    buildBlogSheet(store.blogPosts, true),
    buildStaffSheet(store.staffAccounts, store.roles, true),
    buildRolesSheet(store.roles, true),
    buildConfigSheet(store.systemConfig, store.availability),
  ];
}

function interpretAppsScriptResponse(rawText: string): {
  ok: boolean;
  message: string;
} {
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
    };
    if (parsed.ok === false) {
      return {
        ok: false,
        message:
          parsed.error ||
          parsed.message ||
          'Google Apps Script rechazó la sincronización.',
      };
    }
    return {
      ok: true,
      message: parsed.message || 'Sincronizado con Google Sheets.',
    };
  } catch {
    return { ok: true, message: 'Sincronizado con Google Sheets.' };
  }
}

async function sendGoogleSheetsRequest(
  webhookUrl: string,
  payloadBody: Record<string, unknown>
): Promise<{ ok: boolean; message: string }> {
  const validation = validateGoogleSheetsWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      message: validation.error || 'Webhook de Google Sheets no configurado.',
    };
  }

  try {
    const response = await fetch(validation.normalizedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payloadBody),
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (location) {
        const redirectCheck = validateGoogleSheetsWebhookUrl(location);
        if (!redirectCheck.valid || !redirectCheck.normalizedUrl) {
          return {
            ok: false,
            message: 'Redirección bloqueada fuera de dominios permitidos de Google.',
          };
        }
        const followRes = await fetch(redirectCheck.normalizedUrl, {
          method: 'GET',
          redirect: 'error',
          signal: AbortSignal.timeout(20000),
        });
        const followText = await followRes.text();
        if (!followRes.ok) {
          return {
            ok: false,
            message: `Google Apps Script respondió con código HTTP ${followRes.status}.`,
          };
        }
        return interpretAppsScriptResponse(followText);
      }
      return { ok: true, message: 'Payload recibido por Google Apps Script.' };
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

export async function syncAllTablesToGoogleSheets(
  webhookUrl: string,
  store: ArchiveStoreState
): Promise<{ ok: boolean; message: string; sheetCount: number; totalRows: number }> {
  const sheets = buildAllBackendSheets(store);
  const totalRows = sheets.reduce((sum, s) => sum + s.rows.length, 0);
  const result = await sendGoogleSheetsRequest(webhookUrl, {
    source: 'acervo-historico-zulia',
    action: 'sync_all',
    sheets,
  });
  return {
    ...result,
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
