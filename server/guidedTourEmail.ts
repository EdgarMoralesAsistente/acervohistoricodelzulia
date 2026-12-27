import type { GuidedTourRecord, SystemGeneralConfig } from './types.ts';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSafeHttpUrl(raw?: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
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

function formatLongDate(ymd: string): string {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dateObj.getTime())) return ymd;
  try {
    return new Intl.DateTimeFormat('es-VE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Caracas',
    }).format(dateObj);
  } catch {
    return ymd;
  }
}

function formatSlot12h(hhmm: string): string {
  const clean = String(hhmm || '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return clean;
  const h = Number(match[1]);
  const m = match[2];
  if (!Number.isFinite(h) || h < 0 || h > 23) return clean;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function buildGuidedTourConfirmationEmail(params: {
  tour: GuidedTourRecord;
  systemConfig: SystemGeneralConfig;
  portalOrigin: string;
  slotEndTime?: string;
}): { subject: string; textBody: string; htmlBody: string } {
  const { tour, systemConfig, portalOrigin, slotEndTime } = params;
  const instName =
    (systemConfig.institutionName || '').trim() ||
    'Acervo Histórico del Estado Zulia';
  const sede = (tour.institution || '').trim() || instName;
  const dateLabel = formatLongDate(tour.date);
  const timeRangeLabel = slotEndTime
    ? `${formatSlot12h(tour.timeSlot)} – ${formatSlot12h(slotEndTime)}`
    : formatSlot12h(tour.timeSlot);
  const safePortalUrl = getSafeHttpUrl(portalOrigin);
  const subject = `Confirmación de solicitud de visita guiada · ${tour.tourCode} (${sede})`;

  const groupDetail =
    tour.visitorType === 'Institución Educativa'
      ? [
          tour.groupName,
          tour.educationLevel ? `Nivel: ${tour.educationLevel}` : '',
          tour.gradeOrSemester ? `Grado/Semestre: ${tour.gradeOrSemester}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : [
          tour.groupName,
          tour.originCity || tour.originCountry
            ? `Procedencia: ${[tour.originCity, tour.originCountry]
                .filter(Boolean)
                .join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join(' · ');

  const textBody = [
    instName.toUpperCase(),
    'SOLICITUD DE VISITA GUIADA RECIBIDA',
    '='.repeat(50),
    `Estimado(a) ${tour.contactName},`,
    '',
    `Hemos recibido su solicitud de visita guiada en ${sede}. Nuestro equipo revisará la disponibilidad y le confirmará a la brevedad.`,
    '',
    `Código de solicitud: ${tour.tourCode}`,
    `Estado actual: ${tour.status}`,
    `Fecha solicitada: ${dateLabel}`,
    `Horario: ${timeRangeLabel}`,
    `Tipo de visita: ${tour.visitorType}`,
    `Grupo / Institución: ${groupDetail || tour.groupName}`,
    `Personas esperadas: ${tour.expectedAttendees}`,
    tour.interestNotes ? `Motivo / Interés: ${tour.interestNotes}` : '',
    '',
    'Recomendaciones para su visita:',
    '• Presentarse 10 minutos antes de la hora pautada.',
    '• Evitar fotografía con flash frente a piezas y documentos históricos.',
    '• En grupos escolares, mantener acompañamiento docente durante todo el recorrido.',
    '',
    [systemConfig.address, systemConfig.phone, systemConfig.email]
      .filter(Boolean)
      .join(' · '),
    safePortalUrl ? `Portal institucional: ${safePortalUrl}` : '',
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');

  const htmlBody = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#1A1A1A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:24px 12px;background-color:#F1F5F9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0F2C59;padding:22px 28px;border-bottom:4px solid #B48A3E;">
              <p style="margin:0 0 4px 0;font-size:10px;letter-spacing:0.15em;text-transform:uppercase;color:#E6C98F;font-weight:700;">
                ${escapeHtml(instName)}
              </p>
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;color:#FFFFFF;font-weight:600;">
                Solicitud de Visita Guiada Recibida
              </h1>
              <p style="margin:6px 0 0 0;font-family:'Courier New',monospace;font-size:12px;color:#CBD5E1;">
                Código: ${escapeHtml(tour.tourCode)} &nbsp;|&nbsp; Estado: ${escapeHtml(tour.status)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px;font-size:14px;line-height:1.65;color:#1E293B;">
              <p style="margin:0 0 14px 0;">Estimado(a) <strong>${escapeHtml(tour.contactName)}</strong>,</p>
              <p style="margin:0 0 18px 0;">Hemos registrado correctamente su solicitud de visita guiada en <strong>${escapeHtml(sede)}</strong>. Nuestro equipo verificará la agenda y se pondrá en contacto para confirmar su recorrido.</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F9F9F7;border:1px solid #E2E8F0;border-left:4px solid #B48A3E;border-radius:4px;margin-bottom:18px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:1.7;">
                    <strong>Fecha:</strong> ${escapeHtml(dateLabel)}<br/>
                    <strong>Horario:</strong> ${escapeHtml(timeRangeLabel)}<br/>
                    <strong>Tipo de visitante:</strong> ${escapeHtml(tour.visitorType)}<br/>
                    <strong>Grupo / Institución:</strong> ${escapeHtml(groupDetail || tour.groupName)}<br/>
                    <strong>Personas esperadas:</strong> ${tour.expectedAttendees}
                    ${
                      tour.interestNotes
                        ? `<br/><strong>Motivo / Interés:</strong> ${escapeHtml(tour.interestNotes)}`
                        : ''
                    }
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:12px;color:#475569;"><strong>Recomendaciones para su visita:</strong></p>
              <ul style="margin:0 0 16px 0;padding-left:18px;font-size:12px;color:#475569;line-height:1.6;">
                <li>Presentarse 10 minutos antes de la hora acordada.</li>
                <li>Evitar fotografías con flash frente a documentos y piezas históricas.</li>
                <li>En visitas escolares, mantener acompañamiento docente durante todo el recorrido.</li>
              </ul>
              ${
                safePortalUrl
                  ? `<p style="margin:16px 0 0 0;"><a href="${escapeHtml(safePortalUrl)}" style="color:#0F2C59;font-weight:700;text-decoration:underline;">Visitar portal institucional</a></p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
              ${escapeHtml(
                [systemConfig.address, systemConfig.phone, systemConfig.email]
                  .filter(Boolean)
                  .join(' · ')
              )}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, textBody, htmlBody };
}

export function buildCustomGuidedTourEmail(params: {
  tour: GuidedTourRecord;
  systemConfig: SystemGeneralConfig;
  subject: string;
  messageBody: string;
  portalOrigin: string;
}): { subject: string; textBody: string; htmlBody: string } {
  const { tour, systemConfig, portalOrigin } = params;
  const instName =
    (systemConfig.institutionName || '').trim() ||
    'Acervo Histórico del Estado Zulia';
  const safePortalUrl = getSafeHttpUrl(portalOrigin);
  const subject = params.subject.trim() || `Visita guiada ${tour.tourCode} · ${instName}`;
  const paragraphsHtml = params.messageBody
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 12px 0;font-size:14px;line-height:1.65;color:#1E293B;">${escapeHtml(
          p
        ).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const htmlBody = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#1A1A1A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:24px 12px;background-color:#F1F5F9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0F2C59;padding:20px 26px;border-bottom:4px solid #B48A3E;">
              <p style="margin:0 0 3px 0;font-size:10px;letter-spacing:0.15em;text-transform:uppercase;color:#E6C98F;font-weight:700;">
                ${escapeHtml(instName)}
              </p>
              <p style="margin:0;font-family:'Courier New',monospace;font-size:12px;color:#CBD5E1;">
                Visita guiada: ${escapeHtml(tour.tourCode)} &nbsp;|&nbsp; ${escapeHtml(tour.date)} · ${escapeHtml(tour.timeSlot)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;">
              ${paragraphsHtml}
              ${
                safePortalUrl
                  ? `<p style="margin:18px 0 0 0;font-size:12px;"><a href="${escapeHtml(safePortalUrl)}" style="color:#0F2C59;text-decoration:underline;">Portal del ${escapeHtml(instName)}</a></p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:14px 26px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
              ${escapeHtml(
                [systemConfig.address, systemConfig.phone, systemConfig.email]
                  .filter(Boolean)
                  .join(' · ')
              )}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject,
    textBody: params.messageBody.trim(),
    htmlBody,
  };
}
