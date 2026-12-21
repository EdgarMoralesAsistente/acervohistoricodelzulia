import type { ReadingRoomReservation, SystemGeneralConfig } from './types.ts';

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

function formatLongSpanishDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return isoDate;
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
    return isoDate;
  }
}

function formatTime12h(hhmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return hhmm;
  const h = Number(match[1]);
  const m = match[2];
  if (Number.isNaN(h)) return hhmm;
  const period = h >= 12 ? 'p. m.' : 'a. m.';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

export interface ReservationConfirmationEmailPayload {
  subject: string;
  textBody: string;
  htmlBody: string;
}

export function buildReservationConfirmationEmail(params: {
  reservation: ReadingRoomReservation;
  systemConfig: SystemGeneralConfig;
  slotEndTime?: string;
  portalOrigin: string;
}): ReservationConfirmationEmailPayload {
  const { reservation, systemConfig, slotEndTime, portalOrigin } = params;

  const institutionName =
    (systemConfig.institutionName || '').trim() ||
    'Acervo Histórico del Estado Zulia';
  const requestedSite =
    (reservation.institution || '').trim() ||
    (reservation.items[0]?.institution || '').trim() ||
    institutionName;
  const safePortalUrl = getSafeHttpUrl(portalOrigin);
  const fullName = (reservation.visitorName || 'Estimado(a) investigador(a)').trim();
  const firstName = fullName.split(/\s+/)[0] || fullName;
  const formattedDate = formatLongSpanishDate(reservation.date);
  const formattedTime = slotEndTime
    ? `${formatTime12h(reservation.timeSlot)} – ${formatTime12h(slotEndTime)}`
    : formatTime12h(reservation.timeSlot);

  const itemsCount = reservation.items.length;
  const piecesLabel =
    itemsCount === 1
      ? '1 pieza reservada'
      : `${itemsCount} piezas reservadas`;

  const visitRecommendations: string[] = [];
  if (systemConfig.requireIdDocument) {
    visitRecommendations.push(
      'Presentar su documento de identidad vigente junto con este código de reservación.'
    );
  }
  if (systemConfig.pencilOnly) {
    visitRecommendations.push(
      'Llevar lápiz de grafito para sus notas (cuidamos el papel evitando tintas líquidas).'
    );
  }
  if (systemConfig.noFlashPhotography) {
    visitRecommendations.push(
      'Si desea registrar una referencia visual, puede tomar fotografías sin flash.'
    );
  }
  if (systemConfig.glovesForPre1900) {
    visitRecommendations.push(
      'Para ejemplares anteriores a 1900, nuestro equipo le facilitará guantes de conservación.'
    );
  }
  if (visitRecommendations.length === 0) {
    visitRecommendations.push(
      'Presentar su documento de identidad vigente junto con este código de reservación.'
    );
  }

  const subject = `Su espacio en la memoria zuliana está reservado · Código ${reservation.reservationCode}`;

  const contactAddress = [systemConfig.address, systemConfig.city]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(', ');
  const contactHours = (systemConfig.hours || '').trim();
  const contactEmail = (systemConfig.email || '').trim();
  const contactPhone = (systemConfig.phone || '').trim();

  const textItems = reservation.items
    .map(
      (item, idx) =>
        `  ${idx + 1}. ${item.title}\n     Signatura: ${item.referenceCode} | Fondo: ${item.fundName || 'General'}`
    )
    .join('\n');

  const textRecommendations = visitRecommendations
    .map((rec) => `  • ${rec}`)
    .join('\n');

  const textBody = [
    `${institutionName.toUpperCase()}`,
    `Confirmación de Reservación en Sala de Lectura`,
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    '',
    `Estimado(a) ${firstName},`,
    '',
    `¡Qué alegría saber que pronto estará con nosotros! Hemos recibido su solicitud y nuestro equipo de sala ya se prepara con especial esmero para recibirle.`,
    '',
    `Cada vez que un investigador, estudiante o ciudadano solicita consultar un documento, la memoria escrita del Zulia vuelve a cobrar vida. Para nosotros es un verdadero honor acompañarle en su búsqueda.`,
    '',
    `PASE DIGITAL DE CONSULTA`,
    `• Código de reservación: ${reservation.reservationCode}`,
    `• Sede / Institución: ${requestedSite}`,
    `• Fecha programada: ${formattedDate}`,
    `• Horario del turno: ${formattedTime}`,
    `• Titular: ${fullName} (${reservation.visitorIdNumber})`,
    `• Tema de investigación: ${reservation.researchTopic}`,
    `• Estado: ${reservation.status} (en revisión y preparación por sala)`,
    '',
    `DOCUMENTOS RESERVADOS (${piecesLabel}):`,
    textItems,
    '',
    `PARA QUE SU VISITA SEA CÓMODA Y MEMORABLE:`,
    textRecommendations,
    '',
    contactAddress ? `Ubicación: ${contactAddress}` : '',
    contactHours ? `Horario de atención: ${contactHours}` : '',
    contactPhone ? `Teléfono: ${contactPhone}` : '',
    contactEmail ? `Correo institucional: ${contactEmail}` : '',
    '',
    `UNA NOTA CERCANA DE NUESTRO EQUIPO:`,
    `En el Acervo Histórico estamos poniendo un esfuerzo sincero en modernizar nuestra atención, cuidar cada folio con rigor y ofrecerle un espacio cercano, ágil y digno de la historia que compartimos. Cuando viva su visita —o si desde ya le resultó útil nuestra plataforma— nos encantaría y ayudaría enormemente que compartiera unas líneas o una fotografía de su experiencia en sus redes sociales. Que más personas descubran que este patrimonio está vivo y abierto para todos es la mejor recompensa para nuestro equipo.`,
    '',
    `Será un placer abrirle las puertas de la memoria zuliana.`,
    '',
    `Con aprecio y compromiso institucional,`,
    `Equipo de Atención e Investigación en Sala`,
    `${institutionName}`,
    safePortalUrl ? `Portal web: ${safePortalUrl}` : '',
    '',
    `---`,
    `Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  const htmlItems = reservation.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:12px 14px;border-bottom:1px solid #E2E8F0;vertical-align:top;width:30px;font-family:Consolas,'Courier New',monospace;font-size:12px;font-weight:700;color:#B48A3E;">
          ${String(idx + 1).padStart(2, '0')}
        </td>
        <td style="padding:12px 14px 12px 0;border-bottom:1px solid #E2E8F0;vertical-align:top;">
          <div style="font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:600;color:#1A1A1A;line-height:1.35;">
            ${escapeHtml(item.title)}
          </div>
          <div style="margin-top:4px;font-size:12px;color:#4A5568;line-height:1.4;">
            <span style="font-family:Consolas,'Courier New',monospace;font-weight:600;color:#0F2C59;">${escapeHtml(item.referenceCode)}</span>
            <span style="color:#CBD5E1;margin:0 6px;">·</span>
            <span>${escapeHtml(item.fundName || 'Fondo General')}</span>
            ${
              item.category
                ? `<span style="color:#CBD5E1;margin:0 6px;">·</span><span>${escapeHtml(item.category)}</span>`
                : ''
            }
          </div>
        </td>
      </tr>`
    )
    .join('');

  const htmlRecommendations = visitRecommendations
    .map(
      (rec) => `
      <tr>
        <td style="padding:5px 10px 5px 0;vertical-align:top;color:#B48A3E;font-size:14px;line-height:1.45;width:18px;">&#8226;</td>
        <td style="padding:5px 0;font-size:13.5px;line-height:1.55;color:#334155;">${escapeHtml(rec)}</td>
      </tr>`
    )
    .join('');

  const htmlBody = `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F1F0EC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      ¡Todo listo para recibirle, ${escapeHtml(firstName)}! Código ${escapeHtml(reservation.reservationCode)} · ${escapeHtml(formattedDate)} (${escapeHtml(formattedTime)}).
    </div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F1F0EC;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:620px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
            <!-- Letterhead -->
            <tr>
              <td style="background-color:#0F2C59;padding:28px 32px 24px 32px;border-top:4px solid #B48A3E;border-bottom:2px solid #B48A3E;text-align:left;">
                <p style="margin:0;font-size:10.5px;letter-spacing:2px;text-transform:uppercase;color:#E6C98F;font-weight:700;">
                  Sala de Lectura · Confirmación de Reservación
                </p>
                <h1 style="margin:8px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;color:#FFFFFF;line-height:1.25;">
                  ${escapeHtml(institutionName)}
                </h1>
                <p style="margin:6px 0 0 0;font-size:12.5px;color:#D7E0EE;letter-spacing:0.3px;">
                  Patrimonio y Memoria Documental · ${escapeHtml(systemConfig.city || 'Maracaibo, Estado Zulia')}
                </p>
              </td>
            </tr>

            <!-- Warm Greeting -->
            <tr>
              <td style="padding:30px 32px 10px 32px;">
                <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:600;color:#0F2C59;line-height:1.3;">
                  Estimado(a) ${escapeHtml(firstName)}, ¡qué alegría recibirle!
                </p>
                <p style="margin:14px 0 0 0;font-size:14.5px;line-height:1.7;color:#334155;">
                  Su solicitud ha sido registrada con éxito y nuestro equipo ya se encuentra preparándose con especial dedicación para atenderle. Cada vez que una persona cruza nuestras puertas para consultar un libro, una gaceta o un manuscrito, la historia escrita del Zulia vuelve a cobrar vida.
                </p>
                <p style="margin:12px 0 0 0;font-size:14.5px;line-height:1.7;color:#334155;">
                  Gracias por confiar en el <strong style="color:#0F2C59;">${escapeHtml(institutionName)}</strong> para su investigación. Aquí tiene su pase digital con todos los detalles de su visita:
                </p>
              </td>
            </tr>

            <!-- Digital Pass Card -->
            <tr>
              <td style="padding:18px 32px 8px 32px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F9F9F7;border:1px solid #E2E8F0;border-left:4px solid #0F2C59;border-radius:8px;overflow:hidden;">
                  <tr>
                    <td style="padding:18px 22px;border-bottom:1px solid #E2E8F0;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                        <tr>
                          <td style="vertical-align:middle;">
                            <span style="display:block;font-size:10px;text-transform:uppercase;letter-spacing:1.6px;color:#64748B;font-weight:700;">
                              Código de Reservación
                            </span>
                            <span style="display:block;margin-top:4px;font-family:Consolas,'Courier New',monospace;font-size:21px;font-weight:700;color:#0F2C59;letter-spacing:0.6px;">
                              ${escapeHtml(reservation.reservationCode)}
                            </span>
                          </td>
                          <td align="right" style="vertical-align:middle;">
                            <span style="display:inline-block;padding:5px 11px;background-color:#FFFFFF;border:1px solid #E6C98F;border-radius:4px;font-size:11px;font-weight:700;color:#9A6E1C;text-transform:uppercase;letter-spacing:0.8px;">
                              ${escapeHtml(reservation.status)}
                            </span>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 22px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="font-size:13.5px;">
                        <tr>
                          <td style="padding:5px 0;color:#64748B;width:140px;vertical-align:top;">Sede / Institución</td>
                          <td style="padding:5px 0;color:#0F2C59;font-weight:600;">${escapeHtml(requestedSite)}</td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;color:#64748B;vertical-align:top;">Fecha programada</td>
                          <td style="padding:5px 0;color:#1A1A1A;font-weight:600;">${escapeHtml(formattedDate)}</td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;color:#64748B;vertical-align:top;">Horario del turno</td>
                          <td style="padding:5px 0;color:#1A1A1A;font-family:Consolas,'Courier New',monospace;font-weight:600;">${escapeHtml(formattedTime)}</td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;color:#64748B;vertical-align:top;">Investigador(a)</td>
                          <td style="padding:5px 0;color:#1A1A1A;">${escapeHtml(fullName)} · <span style="font-family:Consolas,'Courier New',monospace;color:#4A5568;">${escapeHtml(reservation.visitorIdNumber)}</span></td>
                        </tr>
                        <tr>
                          <td style="padding:5px 0;color:#64748B;vertical-align:top;">Tema de consulta</td>
                          <td style="padding:5px 0;color:#334155;">${escapeHtml(reservation.researchTopic)}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Reserved Items -->
            <tr>
              <td style="padding:20px 32px 6px 32px;">
                <p style="margin:0 0 10px 0;font-size:11px;text-transform:uppercase;letter-spacing:1.6px;color:#B48A3E;font-weight:700;">
                  Material documental reservado (${escapeHtml(piecesLabel)})
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-top:1px solid #E2E8F0;background-color:#FFFFFF;">
                  ${htmlItems}
                </table>
              </td>
            </tr>

            <!-- Preparation Checklist -->
            <tr>
              <td style="padding:20px 32px 6px 32px;">
                <p style="margin:0 0 8px 0;font-size:11px;text-transform:uppercase;letter-spacing:1.6px;color:#0F2C59;font-weight:700;">
                  Para que su visita sea cómoda y fluida
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                  ${htmlRecommendations}
                </table>
              </td>
            </tr>

            <!-- Subtle, heartfelt social-sharing & pride note -->
            <tr>
              <td style="padding:22px 32px 10px 32px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#FAF8F3;border:1px solid #EFE4CC;border-left:3px solid #B48A3E;border-radius:6px;">
                  <tr>
                    <td style="padding:18px 20px;">
                      <p style="margin:0 0 8px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:600;color:#0F2C59;">
                        Un esfuerzo compartido por nuestra memoria
                      </p>
                      <p style="margin:0;font-size:13.5px;line-height:1.68;color:#475569;">
                        En el Acervo Histórico estamos poniendo un esfuerzo sincero en modernizar nuestros servicios, cuidar cada documento con rigor y brindar una atención cercana, ágil y digna de la historia que nos une. Cuando viva su visita —o si desde ya disfrutó usar esta plataforma— <strong style="color:#0F2C59;">nos encantaría y ayudaría mucho si en algún momento comparte su experiencia en sus redes sociales</strong>. Contar lo que aquí se construye inspira a más estudiantes, historiadores y familias a reencontrarse con nuestra memoria viva.
                      </p>
                      <p style="margin:10px 0 0 0;font-size:12.5px;font-style:italic;color:#786440;">
                        Si nos etiqueta al compartir su jornada, será un verdadero gusto leerle y agradecerle personalmente.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Contact Info & CTA -->
            <tr>
              <td style="padding:20px 32px 26px 32px;">
                ${
                  contactAddress || contactHours || contactPhone || contactEmail
                    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-top:1px solid #E2E8F0;padding-top:16px;margin-bottom:20px;font-size:12.5px;color:#4A5568;line-height:1.6;">
                        <tr>
                          <td>
                            ${contactAddress ? `<div><strong style="color:#0F2C59;">Ubicación:</strong> ${escapeHtml(contactAddress)}</div>` : ''}
                            ${contactHours ? `<div><strong style="color:#0F2C59;">Horario:</strong> ${escapeHtml(contactHours)}</div>` : ''}
                            ${
                              contactPhone || contactEmail
                                ? `<div>${contactPhone ? `<strong style="color:#0F2C59;">Teléfono:</strong> ${escapeHtml(contactPhone)}` : ''}${contactPhone && contactEmail ? ' &nbsp;·&nbsp; ' : ''}${contactEmail ? `<strong style="color:#0F2C59;">Correo:</strong> <a href="mailto:${escapeHtml(contactEmail)}" style="color:#0F2C59;text-decoration:underline;">${escapeHtml(contactEmail)}</a>` : ''}</div>`
                                : ''
                            }
                          </td>
                        </tr>
                      </table>`
                    : ''
                }

                <p style="margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#334155;">
                  Será un verdadero honor abrirle las puertas de nuestra Sala de Lectura.<br />
                  <strong style="color:#0F2C59;">Equipo de Atención e Investigación en Sala</strong><br />
                  <span style="font-size:12.5px;color:#64748B;">${escapeHtml(institutionName)}</span>
                </p>

                ${
                  safePortalUrl
                    ? `<a href="${escapeHtml(safePortalUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 22px;background-color:#0F2C59;color:#FFFFFF;font-size:13px;font-weight:600;text-decoration:none;border-radius:6px;letter-spacing:0.2px;">
                        Volver al Portal y Catálogo Digital
                      </a>`
                    : ''
                }
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#F9F9F7;border-top:1px solid #E2E8F0;padding:16px 32px;text-align:center;">
                <p style="margin:0;font-size:11px;color:#64748B;line-height:1.5;">
                  Este correo confirma la recepción de su solicitud en línea. Si necesita ajustar la fecha o los documentos solicitados, responda a nuestro correo institucional o acérquese a la sede indicando el código <strong style="color:#0F2C59;font-family:Consolas,'Courier New',monospace;">${escapeHtml(reservation.reservationCode)}</strong>.
                </p>
                <p style="margin:8px 0 0 0;font-size:10.5px;color:#94A3B8;">
                  Diseño y desarrollo de la plataforma: <a href="mailto:edgarmorales.asistente@gmail.com" style="color:#0F2C59;text-decoration:underline;">Lcdo. Edgar Morales</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`.trim();

  return {
    subject,
    textBody,
    htmlBody,
  };
}

export function buildCustomReservationEmail(params: {
  reservation: ReadingRoomReservation;
  systemConfig: SystemGeneralConfig;
  subject: string;
  bodyText: string;
  portalOrigin: string;
}): ReservationConfirmationEmailPayload {
  const { reservation, systemConfig, subject, bodyText, portalOrigin } = params;
  const institutionName =
    (systemConfig.institutionName || '').trim() ||
    'Acervo Histórico del Estado Zulia';
  const requestedSite =
    (reservation.institution || '').trim() ||
    (reservation.items[0]?.institution || '').trim() ||
    institutionName;
  const safePortalUrl = getSafeHttpUrl(portalOrigin);
  const cleanSubject = subject.trim() || `Mensaje de ${institutionName} · Código ${reservation.reservationCode}`;
  const cleanBody = bodyText.trim();

  const htmlParagraphs = cleanBody
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin:0 0 14px 0;font-size:14.5px;line-height:1.7;color:#334155;white-space:pre-line;">${escapeHtml(block)}</p>`
    )
    .join('');

  const contactAddress = [systemConfig.address, systemConfig.city]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(', ');
  const contactHours = (systemConfig.hours || '').trim();
  const contactEmail = (systemConfig.email || '').trim();
  const contactPhone = (systemConfig.phone || '').trim();

  const textBody = [
    cleanBody,
    '',
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `${institutionName} · ${requestedSite}`,
    `Código de reservación: ${reservation.reservationCode}`,
    contactAddress ? `Ubicación: ${contactAddress}` : '',
    contactHours ? `Horario: ${contactHours}` : '',
    contactPhone ? `Teléfono: ${contactPhone}` : '',
    contactEmail ? `Correo: ${contactEmail}` : '',
    safePortalUrl ? `Portal web: ${safePortalUrl}` : '',
    '',
    `---`,
    `Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)`,
  ]
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n');

  const htmlBody = `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(cleanSubject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F1F0EC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F1F0EC;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="background-color:#0F2C59;padding:24px 30px;border-top:4px solid #B48A3E;border-bottom:2px solid #B48A3E;text-align:left;">
                <p style="margin:0;font-size:10.5px;letter-spacing:1.8px;text-transform:uppercase;color:#E6C98F;font-weight:700;">
                  Sala de Lectura · ${escapeHtml(requestedSite)}
                </p>
                <h1 style="margin:6px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:21px;font-weight:600;color:#FFFFFF;line-height:1.25;">
                  ${escapeHtml(institutionName)}
                </h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 30px 18px 30px;">
                ${htmlParagraphs}
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:20px;background-color:#F9F9F7;border:1px solid #E2E8F0;border-left:3px solid #0F2C59;border-radius:6px;">
                  <tr>
                    <td style="padding:12px 16px;font-size:12.5px;color:#475569;line-height:1.55;">
                      <div><strong style="color:#0F2C59;">Código de reservación:</strong> <span style="font-family:Consolas,'Courier New',monospace;font-weight:600;">${escapeHtml(reservation.reservationCode)}</span></div>
                      <div><strong style="color:#0F2C59;">Cita programada:</strong> ${escapeHtml(formatLongSpanishDate(reservation.date))} · ${escapeHtml(formatTime12h(reservation.timeSlot))}</div>
                    </td>
                  </tr>
                </table>
                ${
                  safePortalUrl
                    ? `<div style="margin-top:20px;">
                        <a href="${escapeHtml(safePortalUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 20px;background-color:#0F2C59;color:#FFFFFF;font-size:13px;font-weight:600;text-decoration:none;border-radius:6px;">
                          Ir al Portal Institucional
                        </a>
                      </div>`
                    : ''
                }
              </td>
            </tr>
            <tr>
              <td style="background-color:#F9F9F7;border-top:1px solid #E2E8F0;padding:16px 30px;text-align:center;">
                <p style="margin:0;font-size:11px;color:#64748B;line-height:1.55;">
                  ${[contactAddress, contactHours, contactPhone].filter(Boolean).map(escapeHtml).join(' · ')}
                  ${contactEmail ? `<br /><a href="mailto:${escapeHtml(contactEmail)}" style="color:#0F2C59;text-decoration:underline;">${escapeHtml(contactEmail)}</a>` : ''}
                </p>
                <p style="margin:8px 0 0 0;font-size:10.5px;color:#94A3B8;">
                  Diseño y desarrollo de la plataforma: <a href="mailto:edgarmorales.asistente@gmail.com" style="color:#0F2C59;text-decoration:underline;">Lcdo. Edgar Morales</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`.trim();

  return {
    subject: cleanSubject,
    textBody,
    htmlBody,
  };
}

