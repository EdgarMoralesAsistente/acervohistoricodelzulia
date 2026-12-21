import type { ReadingRoomReservation } from '../types/archive';

export interface TemplateVariableHint {
  token: string;
  label: string;
}

export const TEMPLATE_VARIABLES: TemplateVariableHint[] = [
  { token: '{primer_nombre}', label: 'Primer nombre' },
  { token: '{nombre}', label: 'Nombre completo' },
  { token: '{codigo}', label: 'Código RES' },
  { token: '{sede}', label: 'Sede / Institución' },
  { token: '{fecha}', label: 'Fecha de cita' },
  { token: '{hora}', label: 'Hora de cita' },
  { token: '{estado}', label: 'Estado' },
  { token: '{tema}', label: 'Tema de consulta' },
  { token: '{documentos}', label: 'Lista de piezas' },
  { token: '{cedula}', label: 'Cédula' },
  { token: '{institucion}', label: 'Ente rector' },
];

export function formatReservationDateEs(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return isoDate || '';
  const [, year, month, day] = match;
  const dateObj = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day), 12, 0, 0)
  );
  if (Number.isNaN(dateObj.getTime())) return isoDate;
  try {
    const formatted = new Intl.DateTimeFormat('es-VE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dateObj);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return `${day}/${month}/${year}`;
  }
}

export function formatReservationTime12h(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return hhmm || '';
  const h = Number(match[1]);
  const m = match[2];
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

export function renderReservationTemplate(
  rawText: string,
  reservation: ReadingRoomReservation,
  institutionName = 'Acervo Histórico del Estado Zulia'
): string {
  const fullName = (reservation.visitorName || '').trim() || 'Investigador(a)';
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const site =
    (reservation.institution || '').trim() ||
    (reservation.items[0]?.institution || '').trim() ||
    institutionName;
  const docsList =
    reservation.items.length > 0
      ? reservation.items
          .map((item) => `• ${item.title} (${item.referenceCode})`)
          .join('\n')
      : '• Sin piezas especificadas';

  const replacements: Record<string, string> = {
    '{nombre}': fullName,
    '{primer_nombre}': firstName,
    '{codigo}': reservation.reservationCode || '',
    '{sede}': site,
    '{fecha}': formatReservationDateEs(reservation.date),
    '{hora}': formatReservationTime12h(reservation.timeSlot),
    '{estado}': reservation.status || '',
    '{tema}': reservation.researchTopic || '',
    '{documentos}': docsList,
    '{cedula}': reservation.visitorIdNumber || '',
    '{institucion}': institutionName,
  };

  let output = rawText;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output;
}

export function normalizePhoneForWhatsApp(rawPhone: string): string {
  let digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Common Venezuelan local mobile formats: 0414xxxxxxx (11 digits) or 414xxxxxxx (10 digits)
  if (digits.startsWith('0') && digits.length === 11) {
    return `58${digits.slice(1)}`;
  }
  if (!digits.startsWith('58') && digits.length === 10 && /^4(12|14|16|24|26)/.test(digits)) {
    return `58${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawPhone: string, message: string): string {
  const digits = normalizePhoneForWhatsApp(rawPhone);
  const encodedText = encodeURIComponent(message || '');
  if (digits) {
    return `https://wa.me/${digits}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}
