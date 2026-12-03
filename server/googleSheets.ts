import type { ReadingRoomReservation } from './types.ts';

const ALLOWED_GOOGLE_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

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

export interface GoogleSheetRowPayload {
  ID_Reserva: string;
  Fecha_Cita: string;
  Hora_Cita: string;
  Estado: string;
  Nombre_Investigador: string;
  Cedula: string;
  Correo: string;
  Telefono: string;
  Institucion: string;
  Municipio: string;
  Parroquia: string;
  Perfil_Usuario: string;
  Tema_Consulta: string;
  Cantidad_Items: number;
  Signaturas_Solicitadas: string;
  Titulos_Solicitados: string;
  Fecha_Creacion: string;
}

export function mapReservationToSheetRow(
  reservation: ReadingRoomReservation
): GoogleSheetRowPayload {
  return {
    ID_Reserva: reservation.reservationCode,
    Fecha_Cita: reservation.date,
    Hora_Cita: reservation.timeSlot,
    Estado: reservation.status,
    Nombre_Investigador: reservation.visitorName,
    Cedula: reservation.visitorIdNumber,
    Correo: reservation.visitorEmail,
    Telefono: reservation.visitorPhone || 'No indicado',
    Institucion: reservation.affiliation || 'Investigador independiente',
    Municipio: reservation.municipality || 'No especificado',
    Parroquia: reservation.parish || 'No especificada',
    Perfil_Usuario: reservation.userProfile || 'Investigador',
    Tema_Consulta: reservation.researchTopic,
    Cantidad_Items: reservation.items.length,
    Signaturas_Solicitadas: reservation.items.map((item) => item.referenceCode).join(' | '),
    Titulos_Solicitados: reservation.items.map((item) => item.title).join(' | '),
    Fecha_Creacion: reservation.createdAt,
  };
}

export async function postToGoogleSheetsWebhook(
  webhookUrl: string,
  rows: GoogleSheetRowPayload[]
): Promise<{ ok: boolean; message: string }> {
  const validation = validateGoogleSheetsWebhookUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return {
      ok: false,
      message: validation.error || 'Webhook de Google Sheets no configurado.',
    };
  }

  const body = JSON.stringify({
    source: 'acervo-historico-zulia',
    action: 'upsert_reservations',
    rows,
  });

  try {
    const response = await fetch(validation.normalizedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });

    // Google Apps Script web apps commonly respond with 302 redirecting to script.googleusercontent.com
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
          signal: AbortSignal.timeout(8000),
        });
        if (followRes.ok) {
          return { ok: true, message: 'Sincronizado con Google Sheets.' };
        }
      }
      return { ok: true, message: 'Payload recibido por Google Apps Script.' };
    }

    if (!response.ok) {
      return {
        ok: false,
        message: `Google Apps Script respondió con código HTTP ${response.status}.`,
      };
    }

    return { ok: true, message: 'Sincronizado con Google Sheets.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error de conexión';
    return { ok: false, message: `No se pudo conectar con Google Sheets: ${message}` };
  }
}
