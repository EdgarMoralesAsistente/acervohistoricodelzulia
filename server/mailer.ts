import nodemailer from 'nodemailer';

export interface DirectMailConfigStatus {
  configured: boolean;
  senderEmail: string;
  providerLabel: string;
}

interface DirectSmtpConfig {
  senderEmail: string;
  providerLabel: string;
  transporterOptions:
    | {
        service: 'gmail';
        auth: {
          user: string;
          pass: string;
        };
        connectionTimeout: number;
        greetingTimeout: number;
        socketTimeout: number;
      }
    | {
        host: string;
        port: number;
        secure: boolean;
        auth: {
          user: string;
          pass: string;
        };
        connectionTimeout: number;
        greetingTimeout: number;
        socketTimeout: number;
      };
}

function cleanEnvValue(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function resolveDirectSmtpConfig(): DirectSmtpConfig | null {
  const gmailUser = cleanEnvValue(process.env.GMAIL_USER);
  const gmailAppPassword = cleanEnvValue(process.env.GMAIL_APP_PASSWORD).replace(
    /\s+/g,
    ''
  );

  if (gmailUser && gmailAppPassword) {
    return {
      senderEmail: gmailUser,
      providerLabel: `Gmail SMTP directo (${gmailUser})`,
      transporterOptions: {
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailAppPassword,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      },
    };
  }

  const smtpHost = cleanEnvValue(process.env.SMTP_HOST);
  const smtpUser = cleanEnvValue(process.env.SMTP_USER);
  const smtpPass = cleanEnvValue(process.env.SMTP_PASS);
  const smtpPort = Number.parseInt(cleanEnvValue(process.env.SMTP_PORT) || '465', 10) || 465;
  const smtpFrom = cleanEnvValue(process.env.SMTP_FROM_EMAIL) || smtpUser;

  if (smtpHost && smtpUser && smtpPass && smtpFrom) {
    return {
      senderEmail: smtpFrom,
      providerLabel: `SMTP directo (${smtpFrom})`,
      transporterOptions: {
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      },
    };
  }

  return null;
}

export function getDirectMailConfigStatus(): DirectMailConfigStatus {
  const cfg = resolveDirectSmtpConfig();
  if (!cfg) {
    return {
      configured: false,
      senderEmail: '',
      providerLabel: '',
    };
  }
  return {
    configured: true,
    senderEmail: cfg.senderEmail,
    providerLabel: cfg.providerLabel,
  };
}

function sanitizeHeaderUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const clean = raw.replace(/[\r\n<>]/g, '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '';
}

export async function sendNewsletterViaDirectSmtp(payload: {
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
    unsubscribeUrl?: string;
    listUnsubscribeUrl?: string;
  }>;
}): Promise<{
  ok: boolean;
  sentCount: number;
  failedCount: number;
  message: string;
}> {
  const cfg = resolveDirectSmtpConfig();
  if (!cfg) {
    return {
      ok: false,
      sentCount: 0,
      failedCount: payload.recipients.length,
      message: 'El envío directo por SMTP/Gmail no está configurado en el servidor.',
    };
  }

  if (payload.recipients.length === 0) {
    return {
      ok: false,
      sentCount: 0,
      failedCount: 0,
      message: 'No hay destinatarios activos seleccionados.',
    };
  }

  const transporter = nodemailer.createTransport(cfg.transporterOptions);
  const safeSenderName = (payload.senderName || 'Acervo Histórico del Estado Zulia')
    .replace(/["\r\n]/g, '')
    .trim();

  let sentCount = 0;
  let failedCount = 0;
  let lastError = '';

  for (const recipient of payload.recipients) {
    const email = (recipient.email || '').trim();
    if (!email) continue;
    const itemSubject = recipient.subject || payload.subject;
    const itemText = recipient.textBody || payload.textBody || itemSubject;
    const itemHtml = recipient.htmlBody || payload.htmlBody || undefined;
    const oneClickUrl = sanitizeHeaderUrl(
      recipient.listUnsubscribeUrl || recipient.unsubscribeUrl
    );
    const headers: Record<string, string> | undefined = oneClickUrl
      ? {
          'List-Unsubscribe': `<${oneClickUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }
      : undefined;
    try {
      await transporter.sendMail({
        from: `"${safeSenderName}" <${cfg.senderEmail}>`,
        to: email,
        subject: itemSubject,
        text: itemText,
        html: itemHtml,
        ...(headers ? { headers } : {}),
      });
      sentCount += 1;
    } catch (err) {
      failedCount += 1;
      lastError = err instanceof Error ? err.message : 'Error SMTP desconocido';
    }
  }

  if (sentCount > 0) {
    return {
      ok: true,
      sentCount,
      failedCount,
      message: `Blog enviado desde ${cfg.senderEmail} a ${sentCount} suscriptor(es)${
        failedCount > 0 ? ` (${failedCount} con error).` : '.'
      }`,
    };
  }

  return {
    ok: false,
    sentCount: 0,
    failedCount: Math.max(failedCount, payload.recipients.length),
    message: `No se pudo enviar el blog desde ${cfg.senderEmail}: ${
      lastError || 'verifique GMAIL_USER y GMAIL_APP_PASSWORD.'
    }`,
  };
}

export async function sendTestEmailViaDirectSmtp(params: {
  recipientEmail: string;
  senderName: string;
}): Promise<{ ok: boolean; message: string; senderEmail?: string }> {
  const cfg = resolveDirectSmtpConfig();
  if (!cfg) {
    return {
      ok: false,
      message: 'El envío directo por Gmail/SMTP no está configurado.',
    };
  }

  const transporter = nodemailer.createTransport(cfg.transporterOptions);
  const safeSenderName = (params.senderName || 'Acervo Histórico del Estado Zulia')
    .replace(/["\r\n]/g, '')
    .trim();

  try {
    await transporter.sendMail({
      from: `"${safeSenderName}" <${cfg.senderEmail}>`,
      to: params.recipientEmail,
      subject: `Prueba de envío — ${safeSenderName}`,
      text: `Confirmación técnica: el envío automático de correos desde ${cfg.senderEmail} está funcionando correctamente.\n\n---\nDiseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)`,
      html: `<div style="font-family:Georgia,serif;color:#1A1A1A;padding:20px;border:1px solid #E2E8F0;border-radius:6px;background:#F9F9F7;"><p style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#B48A3E;margin:0 0 8px;">${safeSenderName}</p><h2 style="margin:0 0 12px;color:#0F2C59;">Envío de correo verificado</h2><p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;margin:0 0 16px;">Este correo confirma que la cuenta <strong>${cfg.senderEmail}</strong> ya está habilitada para enviar campañas del Blog Histórico automáticamente.</p><p style="font-family:Arial,sans-serif;font-size:11px;color:#64748B;border-top:1px solid #E2E8F0;padding-top:10px;margin:0;">Diseño y desarrollo de la plataforma: <a href="mailto:edgarmorales.asistente@gmail.com" style="color:#0F2C59;text-decoration:underline;">Lcdo. Edgar Morales</a></p></div>`,
    });
    return {
      ok: true,
      senderEmail: cfg.senderEmail,
      message: `Correo de prueba enviado exitosamente desde ${cfg.senderEmail} hacia ${params.recipientEmail}.`,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Error SMTP';
    return {
      ok: false,
      senderEmail: cfg.senderEmail,
      message: `Error al autenticar envío directo con ${cfg.senderEmail}: ${detail}`,
    };
  }
}

export async function sendSingleEmailViaDirectSmtp(params: {
  recipientEmail: string;
  senderName: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  replyTo?: string;
}): Promise<{ ok: boolean; message: string; senderEmail?: string }> {
  const cfg = resolveDirectSmtpConfig();
  if (!cfg) {
    return {
      ok: false,
      message: 'El envío directo por Gmail/SMTP no está configurado.',
    };
  }

  const transporter = nodemailer.createTransport(cfg.transporterOptions);
  const safeSenderName = (params.senderName || 'Acervo Histórico del Estado Zulia')
    .replace(/["\r\n]/g, '')
    .trim();
  const cleanReplyTo = (params.replyTo || '').trim();
  const validReplyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo)
    ? cleanReplyTo
    : undefined;

  try {
    await transporter.sendMail({
      from: `"${safeSenderName}" <${cfg.senderEmail}>`,
      to: params.recipientEmail,
      ...(validReplyTo ? { replyTo: validReplyTo } : {}),
      subject: params.subject,
      text: params.textBody,
      html: params.htmlBody,
    });
    return {
      ok: true,
      senderEmail: cfg.senderEmail,
      message: `Mensaje enviado exitosamente hacia ${params.recipientEmail}.`,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Error SMTP';
    console.error(`[direct-smtp] Error sending to ${params.recipientEmail}: ${detail}`);
    return {
      ok: false,
      senderEmail: cfg.senderEmail,
      message: `No se pudo enviar el correo desde ${cfg.senderEmail}: ${detail}`,
    };
  }
}
