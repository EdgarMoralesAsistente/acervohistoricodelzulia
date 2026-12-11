import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  buildBlogSheet,
  buildCampaignsSheet,
  buildConfigSheet,
  buildInventorySheet,
  buildLoansSheet,
  buildReservationsSheet,
  buildRolesSheet,
  buildStaffSheet,
  buildSubscribersSheet,
  buildUsersSheet,
  deleteGoogleSheetRows,
  sendNewsletterViaGoogleAppsScript,
  syncAllTablesToGoogleSheets,
  syncSheetsBatch,
  syncSheetUpsert,
  testNewsletterViaGoogleAppsScript,
  validateGoogleSheetsWebhookUrl,
  type GoogleSheetSyncPayload,
  type GoogleSheetTableName,
} from './googleSheets.ts';
import {
  getDirectMailConfigStatus,
  sendNewsletterViaDirectSmtp,
  sendTestEmailViaDirectSmtp,
} from './mailer.ts';
import {
  generateInventoryRegistroId,
  generateLoanCode,
  generateRegisteredUserId,
  generateReservationCode,
  generateStaffCode,
  getInstitutionSiglas,
  normalizeInstitutionNameKey,
  normalizeInstitutionSiglas,
  replaceCodeInstitutionSiglas,
  resolveInstitutionSiglasMap,
} from './institutionIds.ts';
import {
  ALL_INSTITUTIONS_VALUE,
  createFullAccessPermissions,
  createSaltedPasswordHash,
  createSuperAdminRole,
  DEFAULT_ARCHIVE_NETWORK,
  DEFAULT_BLOG_AUTHORS,
  DEFAULT_BLOG_THEMATIC_LINES,
  DEFAULT_INSTITUTION,
  DEFAULT_INSTITUTION_OPTIONS,
  DEFAULT_INSTITUTION_SIGLAS,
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
  ArchiveNetworkMember,
  ArchiveStoreState,
  AvailabilityConfig,
  BlogArticleRecord,
  BlogPublishStatus,
  BlogSectionBlockType,
  BlogSectionRecord,
  BulletinCategoryType,
  InventoryClassType,
  InventoryRecord,
  LoanItemConditionStatus,
  LoanItemRecord,
  LoanStatus,
  ModulePermissionSet,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  NewsletterSubscriberSource,
  NewsletterSubscriberStatus,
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

function getConfiguredBlogThematicLines(store: ArchiveStoreState): string[] {
  return store.systemConfig.blogThematicLines &&
    store.systemConfig.blogThematicLines.length > 0
    ? store.systemConfig.blogThematicLines
    : [...DEFAULT_BLOG_THEMATIC_LINES];
}

function getConfiguredBlogAuthors(store: ArchiveStoreState): string[] {
  return store.systemConfig.blogAuthors &&
    store.systemConfig.blogAuthors.length > 0
    ? store.systemConfig.blogAuthors
    : [...DEFAULT_BLOG_AUTHORS];
}

function getConfiguredArchiveNetwork(store: ArchiveStoreState): ArchiveNetworkMember[] {
  return store.systemConfig.archiveNetwork &&
    store.systemConfig.archiveNetwork.length > 0
    ? store.systemConfig.archiveNetwork
    : DEFAULT_ARCHIVE_NETWORK.map((item) => ({ ...item }));
}

function sanitizeArchiveNetworkList(raw: unknown): ArchiveNetworkMember[] {
  if (!Array.isArray(raw)) return [];
  const list: ArchiveNetworkMember[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const rec = (raw[i] ?? {}) as Record<string, unknown>;
    const name = sanitizeText(rec.name, 140);
    if (!name) continue;
    let id = sanitizeText(rec.id, 80) || `red-${Date.now()}-${i + 1}`;
    if (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);

    const rawSiglas = sanitizeText(rec.siglas, 14).toUpperCase();
    const siglas =
      rawSiglas ||
      name
        .split(/\s+/)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 6) ||
      'ARC';

    const rawLogo = sanitizeText(rec.logoUrl, 600);
    const logoUrl = rawLogo ? sanitizeImageUrl(rawLogo, '') : '';
    const rawWebsite = sanitizeText(rec.websiteUrl, 300);
    const websiteUrl =
      rawWebsite && /^https?:\/\//i.test(rawWebsite)
        ? sanitizeImageUrl(rawWebsite, '')
        : '';

    list.push({
      id,
      name,
      siglas,
      city: sanitizeText(rec.city, 120),
      custodialScope: sanitizeText(rec.custodialScope, 140),
      description: sanitizeText(rec.description, 500),
      logoUrl,
      ...(websiteUrl ? { websiteUrl } : {}),
    });
  }
  return list.slice(0, 40);
}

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

function sanitizeCatalogOptionList(
  raw: unknown,
  fallback: string[]
): string[] {
  if (!Array.isArray(raw)) return fallback;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const entry of raw) {
    const text = sanitizeText(entry, 80);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
    if (cleaned.length >= 60) break;
  }
  return cleaned;
}

const ALLOWED_NEWSLETTER_INTERESTS = new Set<NewsletterInterestArea>([
  'Boletín completo (artículos, noticias y eventos)',
  'Artículos de investigación histórica',
  'Noticias y nuevas catalogaciones',
  'Agenda de eventos y coloquios',
]);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeOptionalCtaUrl(raw: unknown): string {
  const clean = sanitizeText(raw, 500);
  if (!clean) return '';
  if (clean.startsWith('/')) {
    const base = process.env.APP_URL?.trim();
    if (base && /^https?:\/\//i.test(base)) {
      try {
        return new URL(clean, base).toString();
      } catch {
        return '';
      }
    }
    return '';
  }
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

export function buildNewsletterEmailContent(params: {
  institutionName: string;
  institutionSubtitle?: string;
  institutionCity?: string;
  institutionAddress: string;
  institutionHours?: string;
  institutionPhone?: string;
  institutionEmail: string;
  shareUrl?: string;
  subject: string;
  introText: string;
  segmentLabel?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  articles: BlogArticleRecord[];
}): { htmlBody: string; textBody: string } {
  const safeInst = escapeHtml(params.institutionName);
  const safeSubtitle = escapeHtml(
    params.institutionSubtitle || 'Patrimonio y Memoria Documental'
  );
  const safeCity = escapeHtml(
    params.institutionCity || 'Maracaibo, Estado Zulia, Venezuela'
  );
  const safeAddress = escapeHtml(params.institutionAddress);
  const safeHours = escapeHtml(
    params.institutionHours || 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.'
  );
  const safePhone = escapeHtml(params.institutionPhone || '');
  const safeEmail = escapeHtml(params.institutionEmail);
  const safeSubject = escapeHtml(params.subject);
  const safeSegment = params.segmentLabel ? escapeHtml(params.segmentLabel) : '';
  const safeIntro = escapeHtml(params.introText).replace(/\n/g, '<br />');
  const safeCtaLabel = params.ctaLabel ? escapeHtml(params.ctaLabel) : '';
  const safeCtaUrl = sanitizeOptionalCtaUrl(params.ctaUrl);

  const resolvedShareUrl =
    safeCtaUrl ||
    sanitizeOptionalCtaUrl(params.shareUrl) ||
    sanitizeOptionalCtaUrl(process.env.APP_URL) ||
    'https://acervohistoricozulia.gob.ve/#boletin';

  const shareText = `${params.subject} — ${params.institutionName}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}\n${resolvedShareUrl}`
  )}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}&url=${encodeURIComponent(resolvedShareUrl)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    resolvedShareUrl
  )}`;
  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    resolvedShareUrl
  )}`;
  const mailShareUrl = `mailto:?subject=${encodeURIComponent(
    shareText
  )}&body=${encodeURIComponent(
    `Le comparto esta edición del Boletín Histórico Institucional del ${params.institutionName}:\n\n${params.subject}\n${resolvedShareUrl}`
  )}`;

  const articleHtmlBlocks = params.articles
    .map((art) => {
      const safeTitle = escapeHtml(art.title);
      const safeSub = escapeHtml(art.subtitle || '');
      const safeSummary = escapeHtml(art.summary);
      const safeAuthor = escapeHtml(art.author?.name || 'Equipo Editorial');
      const safeEdition = escapeHtml(`${art.edition} · ${art.date}`);
      const safeRef = escapeHtml(art.doiOrFolio);
      const safeTags = (art.tags || []).map((t) => `#${escapeHtml(t)}`).join(' · ');
      return `
        <div style="margin-bottom:20px;padding:18px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:6px;">
          <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#B48A3E;font-weight:bold;">
            ${escapeHtml(art.type)} · ${safeEdition}
          </p>
          <h2 style="margin:0 0 6px 0;font-family:Georgia,serif;font-size:20px;color:#0F2C59;line-height:1.3;">
            ${safeTitle}
          </h2>
          ${safeSub ? `<p style="margin:0 0 10px 0;font-size:13px;color:#4A5568;font-style:italic;">${safeSub}</p>` : ''}
          <p style="margin:0 0 10px 0;font-size:14px;color:#1A1A1A;line-height:1.6;">
            ${safeSummary}
          </p>
          <p style="margin:0;font-size:12px;color:#4A5568;">
            <strong>Autoría:</strong> ${safeAuthor} &nbsp;|&nbsp; <strong>Ref.:</strong> ${safeRef}
          </p>
          ${safeTags ? `<p style="margin:6px 0 0 0;font-size:11px;color:#64748B;">${safeTags}</p>` : ''}
        </div>
      `;
    })
    .join('\n');

  const ctaHtml =
    safeCtaLabel && safeCtaUrl
      ? `<div style="margin:22px 0 4px 0;">
           <a href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;background:#0F2C59;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px;">
             ${safeCtaLabel}
           </a>
         </div>`
      : '';

  const shareHtml = `
    <div style="margin-top:22px;padding:16px 18px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:6px;">
      <p style="margin:0 0 4px 0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#B48A3E;font-weight:700;">
        Difusión y Red Académica
      </p>
      <p style="margin:0 0 12px 0;font-size:12px;color:#4A5568;line-height:1.5;">
        Comparta esta edición del Boletín en redes sociales o reenvíela a colegas, docentes e investigadores interesados en la historia del Zulia:
      </p>
      <div>
        <a href="${escapeHtml(whatsappShareUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 6px 6px 0;padding:7px 12px;background:#F9F9F7;border:1px solid #CBD5E1;border-radius:4px;font-size:12px;font-weight:600;color:#0F2C59;text-decoration:none;">
          WhatsApp
        </a>
        <a href="${escapeHtml(xShareUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 6px 6px 0;padding:7px 12px;background:#F9F9F7;border:1px solid #CBD5E1;border-radius:4px;font-size:12px;font-weight:600;color:#0F2C59;text-decoration:none;">
          X (Twitter)
        </a>
        <a href="${escapeHtml(facebookShareUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 6px 6px 0;padding:7px 12px;background:#F9F9F7;border:1px solid #CBD5E1;border-radius:4px;font-size:12px;font-weight:600;color:#0F2C59;text-decoration:none;">
          Facebook
        </a>
        <a href="${escapeHtml(linkedInShareUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 6px 6px 0;padding:7px 12px;background:#F9F9F7;border:1px solid #CBD5E1;border-radius:4px;font-size:12px;font-weight:600;color:#0F2C59;text-decoration:none;">
          LinkedIn
        </a>
        <a href="${escapeHtml(mailShareUrl)}" style="display:inline-block;margin:0 0 6px 0;padding:7px 12px;background:#0F2C59;border:1px solid #0F2C59;border-radius:4px;font-size:12px;font-weight:600;color:#FFFFFF;text-decoration:none;">
          Enviar a otra persona
        </a>
      </div>
    </div>
  `.trim();

  const htmlBody = `
    <div style="background:#F9F9F7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1A1A1A;">
      <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
        <div style="background:#0F2C59;padding:24px 28px;color:#FFFFFF;">
          <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#E6C98F;">
            Boletín Histórico Institucional
          </p>
          <h1 style="margin:8px 0 0 0;font-family:Georgia,serif;font-size:22px;font-weight:600;color:#FFFFFF;">
            ${safeInst}
          </h1>
          ${
            safeSegment
              ? `<p style="margin:8px 0 0 0;font-size:12px;color:#CBD5E1;">Edición dirigida a: ${safeSegment}</p>`
              : ''
          }
        </div>
        <div style="padding:24px 28px;background:#F9F9F7;">
          <p style="margin:0 0 14px 0;font-family:Georgia,serif;font-size:18px;font-weight:600;color:#1A1A1A;">
            ${safeSubject}
          </p>
          ${
            safeIntro
              ? `<p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#334155;">${safeIntro}</p>`
              : ''
          }
          ${articleHtmlBlocks}
          ${ctaHtml}
          ${shareHtml}
        </div>
        <div style="padding:22px 28px;background:#0F2C59;border-top:3px solid #B48A3E;font-size:12px;color:#E2E8F0;line-height:1.6;">
          <p style="margin:0;font-size:10px;letter-spacing:1.8px;text-transform:uppercase;color:#E6C98F;font-weight:700;">
            ${safeSubtitle}
          </p>
          <p style="margin:4px 0 6px 0;font-family:Georgia,serif;font-size:16px;font-weight:600;color:#FFFFFF;">
            ${safeInst}
          </p>
          <p style="margin:0 0 12px 0;font-size:12px;color:#CBD5E1;">
            Institución encargada de custodiar, catalogar y difundir el patrimonio documental, hemerográfico y bibliográfico del Estado Zulia.
          </p>
          <p style="margin:0 0 3px 0;">
            <strong style="color:#FFFFFF;">Sede:</strong> ${safeAddress} · ${safeCity}
          </p>
          <p style="margin:0 0 3px 0;">
            <strong style="color:#FFFFFF;">Horario de atención en sala:</strong> ${safeHours}
          </p>
          <p style="margin:0 0 12px 0;">
            ${safePhone ? `<strong style="color:#FFFFFF;">Teléfono:</strong> ${safePhone} &nbsp;|&nbsp; ` : ''}<strong style="color:#FFFFFF;">Correo:</strong> <a href="mailto:${safeEmail}" style="color:#E6C98F;text-decoration:underline;">${safeEmail}</a>
          </p>
          <div style="padding-top:10px;border-top:1px solid rgba(255,255,255,0.18);font-size:11px;color:#CBD5E1;">
            © ${new Date().getFullYear()} ${safeInst} · <a href="${escapeHtml(resolvedShareUrl)}" target="_blank" rel="noopener noreferrer" style="color:#E6C98F;text-decoration:underline;">Consultar Boletín y Catálogo Digital</a>
          </div>
        </div>
      </div>
    </div>
  `.trim();

  const textArticles = params.articles
    .map(
      (art, i) =>
        `${i + 1}. ${art.title}\n   ${art.type} · ${art.edition} (${art.date}) · Ref: ${art.doiOrFolio}\n   Autor: ${art.author?.name || 'Equipo Editorial'}\n   ${art.summary}`
    )
    .join('\n\n');

  const textBody = [
    `${params.institutionName} — Boletín Histórico`,
    params.segmentLabel ? `Segmento: ${params.segmentLabel}` : '',
    `Asunto: ${params.subject}`,
    params.introText ? `\n${params.introText}` : '',
    textArticles ? `\nARTÍCULOS INCLUIDOS:\n\n${textArticles}` : '',
    safeCtaLabel && safeCtaUrl ? `\n${safeCtaLabel}: ${safeCtaUrl}` : '',
    `\nCOMPARTIR ESTE BOLETÍN:\nEnlace directo: ${resolvedShareUrl}\nWhatsApp: ${whatsappShareUrl}`,
    `\n---\n${params.institutionName} (${params.institutionSubtitle || 'Patrimonio y Memoria Documental'})\n${params.institutionAddress} · ${params.institutionCity || 'Maracaibo, Estado Zulia, Venezuela'}\nHorario: ${params.institutionHours || 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.'}${params.institutionPhone ? `\nTeléfono: ${params.institutionPhone}` : ''}\nCorreo: ${params.institutionEmail}`,
  ]
    .filter(Boolean)
    .join('\n');

  return { htmlBody, textBody };
}

function resolveCampaignSegmentation(params: {
  subscribers: NewsletterSubscriberRecord[];
  registeredUsers: RegisteredUser[];
  rawSegment: string;
  rawTargetInterests: unknown;
  includeFullBulletinSubscribers: boolean;
  rawRecipientIds: unknown;
}): {
  segment: NewsletterCampaignRecord['segment'];
  targetInterests: NewsletterInterestArea[];
  recipientIds: string[];
  targetSubscribers: NewsletterSubscriberRecord[];
  segmentLabel: string;
} {
  const activeSubscribers = params.subscribers.filter((s) => s.status === 'Activo');
  const registeredEmailSet = new Set(
    params.registeredUsers
      .map((u) => (u.email || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const parsedInterests = Array.isArray(params.rawTargetInterests)
    ? Array.from(
        new Set(
          params.rawTargetInterests
            .map((v) => sanitizeText(v, 120) as NewsletterInterestArea)
            .filter((v) => ALLOWED_NEWSLETTER_INTERESTS.has(v))
        )
      )
    : [];

  const recipientIds = Array.isArray(params.rawRecipientIds)
    ? Array.from(
        new Set(params.rawRecipientIds.map((id) => sanitizeText(id, 100)).filter(Boolean))
      )
    : [];

  let segment: NewsletterCampaignRecord['segment'] = 'Todos los activos';
  let targetInterests: NewsletterInterestArea[] = [];

  if (params.rawSegment === 'No registrados como usuario') {
    segment = 'No registrados como usuario';
  } else if (params.rawSegment === 'Selección manual') {
    segment = 'Selección manual';
  } else if (
    params.rawSegment === 'Intereses múltiples' ||
    parsedInterests.length > 1
  ) {
    if (parsedInterests.length === 1) {
      segment = parsedInterests[0];
      targetInterests = parsedInterests;
    } else if (parsedInterests.length > 1) {
      segment = 'Intereses múltiples';
      targetInterests = parsedInterests;
    }
  } else if (ALLOWED_NEWSLETTER_INTERESTS.has(params.rawSegment as NewsletterInterestArea)) {
    segment = params.rawSegment as NewsletterInterestArea;
    targetInterests = [segment];
  } else if (parsedInterests.length === 1) {
    segment = parsedInterests[0];
    targetInterests = parsedInterests;
  }

  const recipientIdSet = new Set(recipientIds);
  const interestSet = new Set(targetInterests);

  const targetSubscribers = activeSubscribers.filter((sub) => {
    if (segment === 'Todos los activos') return true;
    if (segment === 'No registrados como usuario') {
      return !registeredEmailSet.has((sub.email || '').trim().toLowerCase());
    }
    if (segment === 'Selección manual') {
      return recipientIdSet.has(sub.id);
    }
    if (interestSet.has(sub.interestArea)) return true;
    if (
      params.includeFullBulletinSubscribers &&
      sub.interestArea === 'Boletín completo (artículos, noticias y eventos)'
    ) {
      return true;
    }
    return false;
  });

  const segmentLabel =
    segment === 'Intereses múltiples'
      ? targetInterests.join(' · ')
      : segment;

  return {
    segment,
    targetInterests,
    recipientIds,
    targetSubscribers,
    segmentLabel,
  };
}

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
    collection: item.collection.trim(),
    institution: item.institution || DEFAULT_INSTITUTION,
    date: dateText || item.registrationDate,
    year: parsedYear,
    authors: item.authors.trim(),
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

let inMemoryFallbackSessionSecret: string | null = null;

function getSessionSecret(): string {
  const explicitSecret = process.env.SESSION_SECRET?.trim();
  if (explicitSecret) {
    return explicitSecret;
  }

  // Derive a deterministic signing key from server-only private env vars so
  // multiple Vercel serverless instances / cold starts share identical session verification
  // even when SESSION_SECRET is not explicitly configured.
  const privateEnvParts = [
    process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '',
    process.env.GMAIL_APP_PASSWORD?.trim() || '',
    process.env.SMTP_PASS?.trim() || '',
    process.env.ADMIN_PASSCODE?.trim() || '',
    process.env.SUPERADMIN_INITIAL_PASSWORD?.trim() || '',
    process.env.GEMINI_API_KEY?.trim() &&
    process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ? process.env.GEMINI_API_KEY.trim()
      : '',
  ].filter(Boolean);

  if (privateEnvParts.length > 0) {
    return crypto
      .createHmac('sha256', privateEnvParts.join('|'))
      .update('ahez-admin-session-v1')
      .digest('hex');
  }

  if (!inMemoryFallbackSessionSecret) {
    inMemoryFallbackSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return inMemoryFallbackSessionSecret;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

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
): Omit<StaffAccount, 'passwordSalt' | 'passwordHash'> & { hasPassword: boolean } {
  const { passwordSalt: _salt, passwordHash: _hash, ...safe } = staff;
  return {
    ...safe,
    hasPassword: Boolean(staff.passwordSalt && staff.passwordHash),
  };
}

function sanitizeRegisteredUserForClient(
  user: RegisteredUser
): Omit<RegisteredUser, 'passwordSalt' | 'passwordHash'> & { hasPassword: boolean } {
  const { passwordSalt: _salt, passwordHash: _hash, ...safe } = user;
  return {
    ...safe,
    hasPassword: Boolean(user.passwordSalt && user.passwordHash),
  };
}

function resolveStaffSessionProfile(store: ArchiveStoreState, staff: StaffAccount) {
  const isSuper = Boolean(staff.isProtected || staff.roleId === 'role-superadmin');
  const matchedRole = store.roles.find((r) => r.id === staff.roleId);
  const permissions: RolePermissionsMatrix = isSuper
    ? createFullAccessPermissions()
    : matchedRole?.permissions ?? createFullAccessPermissions();
  const institutionScope: 'assigned' | 'all' = isSuper
    ? 'all'
    : matchedRole?.institutionScope === 'all'
      ? 'all'
      : 'assigned';
  const institution = isSuper
    ? ALL_INSTITUTIONS_VALUE
    : staff.institution ||
      (staff.roleId === 'role-admin-general' ? ALL_INSTITUTIONS_VALUE : DEFAULT_INSTITUTION);
  const hasGlobalInstitutionAccess =
    isSuper || (institutionScope === 'all' && institution === ALL_INSTITUTIONS_VALUE);

  return {
    id: staff.id,
    staffCode: staff.staffCode || staff.id,
    fullName: staff.fullName,
    email: staff.email,
    department: staff.department,
    institution,
    institutionScope,
    hasGlobalInstitutionAccess,
    roleId: staff.roleId,
    roleName: isSuper ? 'Superadministrador' : matchedRole?.name || 'Personal',
    isProtected: Boolean(staff.isProtected),
    permissions,
  };
}

function matchesStaffInstitution(
  recordInstitution: string | undefined,
  scopedInstitution: string,
  hasGlobal: boolean
): boolean {
  if (hasGlobal) return true;
  return (
    (recordInstitution || DEFAULT_INSTITUTION).trim().toLowerCase() ===
    scopedInstitution.trim().toLowerCase()
  );
}

function resolveItemInstitution(
  item: { id?: string; referenceCode?: string; institution?: string },
  store: ArchiveStoreState
): string {
  if (item.institution) return item.institution;
  const matched = store.inventory.find(
    (inv) =>
      (item.id && inv.id === item.id) ||
      (item.referenceCode &&
        inv.topographicSignature.toLowerCase() === item.referenceCode.toLowerCase())
  );
  return matched?.institution || DEFAULT_INSTITUTION;
}

function isCollectionInStaffScope(
  items: Array<{ id?: string; referenceCode?: string; institution?: string }>,
  store: ArchiveStoreState,
  profile: ReturnType<typeof resolveStaffSessionProfile>
): boolean {
  if (profile.hasGlobalInstitutionAccess) return true;
  return items.some((it) =>
    matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
  );
}

function resolveReservationInstitution(
  res: ReadingRoomReservation,
  store: ArchiveStoreState
): string {
  if (res.institution && res.institution !== ALL_INSTITUTIONS_VALUE) {
    return res.institution;
  }
  if (res.items.length > 0) {
    return resolveItemInstitution(res.items[0], store);
  }
  return DEFAULT_INSTITUTION;
}

function isReservationInStaffScope(
  res: ReadingRoomReservation,
  store: ArchiveStoreState,
  profile: ReturnType<typeof resolveStaffSessionProfile>
): boolean {
  if (profile.hasGlobalInstitutionAccess) return true;
  if (
    res.institution &&
    res.institution !== ALL_INSTITUTIONS_VALUE &&
    matchesStaffInstitution(res.institution, profile.institution, false)
  ) {
    return true;
  }
  return isCollectionInStaffScope(res.items, store, profile);
}

function resolveLoanInstitution(
  loan: ReadingRoomLoan,
  store: ArchiveStoreState
): string {
  if (loan.institution && loan.institution !== ALL_INSTITUTIONS_VALUE) {
    return loan.institution;
  }
  if (loan.items.length > 0) {
    return resolveItemInstitution(loan.items[0], store);
  }
  return DEFAULT_INSTITUTION;
}

function isLoanInStaffScope(
  loan: ReadingRoomLoan,
  store: ArchiveStoreState,
  profile: ReturnType<typeof resolveStaffSessionProfile>
): boolean {
  if (profile.hasGlobalInstitutionAccess) return true;
  if (
    loan.institution &&
    matchesStaffInstitution(loan.institution, profile.institution, false)
  ) {
    return true;
  }
  return loan.items.some((it) =>
    matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
  );
}

function scopeLoanForProfile(
  loan: ReadingRoomLoan,
  store: ArchiveStoreState,
  profile: ReturnType<typeof resolveStaffSessionProfile>
): ReadingRoomLoan {
  if (profile.hasGlobalInstitutionAccess) {
    return {
      ...loan,
      institution: resolveLoanInstitution(loan, store),
    };
  }
  const scopedItems = loan.items.filter((it) =>
    matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
  );
  return {
    ...loan,
    institution: profile.institution,
    items: scopedItems.length > 0 ? scopedItems : loan.items,
  };
}

function filterInventoryForProfile(
  inventory: InventoryRecord[],
  profile: ReturnType<typeof resolveStaffSessionProfile>
): InventoryRecord[] {
  if (profile.hasGlobalInstitutionAccess) return inventory;
  return inventory.filter((item) =>
    matchesStaffInstitution(item.institution, profile.institution, false)
  );
}

function filterStaffForProfile(
  staffAccounts: StaffAccount[],
  profile: ReturnType<typeof resolveStaffSessionProfile>
): Array<Omit<StaffAccount, 'passwordSalt' | 'passwordHash'> & { hasPassword: boolean }> {
  const scoped = profile.hasGlobalInstitutionAccess
    ? staffAccounts
    : staffAccounts.filter((s) =>
        matchesStaffInstitution(s.institution, profile.institution, false)
      );
  return scoped.map(sanitizeStaffForClient);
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
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyAdminToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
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
      inventoryCollections: store.systemConfig.inventoryCollections ?? [],
      inventoryInstitutions:
        store.systemConfig.inventoryInstitutions ?? DEFAULT_INSTITUTION_OPTIONS,
      institutionSiglas:
        store.systemConfig.institutionSiglas ?? DEFAULT_INSTITUTION_SIGLAS,
      blogThematicLines: getConfiguredBlogThematicLines(store),
      blogAuthors: getConfiguredBlogAuthors(store),
      archiveNetwork: getConfiguredArchiveNetwork(store),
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
        const id = sanitizeText(record.id, 80);
        const referenceCode = sanitizeText(record.referenceCode, 60);
        const matchedInv = store.inventory.find(
          (inv) =>
            (id && inv.id === id) ||
            (referenceCode &&
              inv.topographicSignature.toLowerCase() === referenceCode.toLowerCase())
        );
        return {
          id,
          title: sanitizeText(record.title, 200),
          referenceCode,
          category: sanitizeText(record.category, 60),
          fundName: sanitizeText(record.fundName, 100),
          institution:
            matchedInv?.institution ||
            sanitizeText(record.institution, 120) ||
            DEFAULT_INSTITUTION,
        };
      })
      .filter((item) => item.id && item.title && item.referenceCode);

    if (items.length === 0 || items.length > maxItems) {
      res.status(400).json({ error: 'Lista de documentos seleccionados inválida.' });
      return;
    }

    const uniqueItemInstitutions = new Map<string, string>();
    for (const item of items) {
      const displayInst = (item.institution || DEFAULT_INSTITUTION).trim() || DEFAULT_INSTITUTION;
      const key = displayInst.toLowerCase();
      if (!uniqueItemInstitutions.has(key)) {
        uniqueItemInstitutions.set(key, displayInst);
      }
    }

    if (uniqueItemInstitutions.size > 1) {
      res.status(400).json({
        error:
          'Solo puede reservar documentos pertenecientes a una misma institución por cada reservación. Retire los ejemplares de otra institución para continuar.',
      });
      return;
    }

    const resolvedInstitution =
      Array.from(uniqueItemInstitutions.values())[0] || DEFAULT_INSTITUTION;
    const requestedInstitution = sanitizeText(body.institution, 120);
    if (
      requestedInstitution &&
      requestedInstitution.toLowerCase() !== resolvedInstitution.toLowerCase()
    ) {
      res.status(400).json({
        error: `La institución seleccionada («${requestedInstitution}») no coincide con la institución de los documentos solicitados («${resolvedInstitution}»).`,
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

      createdNewUser = {
        id: generateRegisteredUserId(
          resolvedInstitution,
          store.registeredUsers,
          new Date().getFullYear(),
          store.systemConfig.institutionSiglas
        ),
        cedula,
        normalizedCedula: normalizeCedula(cedula),
        firstName,
        lastName,
        phone,
        email,
        municipality: mun,
        parish: par,
        profile: rawProfile,
        institution: resolvedInstitution,
        createdAt: new Date().toISOString(),
      };

      visitorName = `${firstName} ${lastName}`;
      visitorIdNumber = cedula;
      visitorEmail = email;
      visitorPhone = phone;
      municipality = mun;
      parish = par;
      userProfile = rawProfile;
      affiliation = `${rawProfile} · ${mun}`;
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

    if (createdNewUser) {
      store.registeredUsers = [createdNewUser, ...store.registeredUsers];
    }

    const resSiglas = getInstitutionSiglas(
      resolvedInstitution,
      store.systemConfig.institutionSiglas
    );
    const reservationCode = generateReservationCode(
      resolvedInstitution,
      store.reservations,
      new Date().getFullYear(),
      store.systemConfig.institutionSiglas
    );

    const newReservation: ReadingRoomReservation = {
      id: `res-${resSiglas.toLowerCase()}-${crypto.randomUUID()}`,
      reservationCode,
      institution: resolvedInstitution,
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

  // Public: Newsletter subscription from web portal or bulletin article modal
  app.post('/api/newsletter/subscribe', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = (req.body ?? {}) as Record<string, unknown>;

    const fullName = sanitizeText(body.fullName, 140);
    const email = sanitizeText(body.email, 140).toLowerCase();
    const rawInterest = sanitizeText(body.interestArea, 120) as NewsletterInterestArea;
    const acceptedTerms = Boolean(body.acceptedTerms);
    const source: NewsletterSubscriberSource =
      body.source === 'Artículo Boletín' ? 'Artículo Boletín' : 'Portal Web';

    if (!fullName) {
      res.status(400).json({
        error: 'Ingrese su nombre y apellido para registrar la suscripción.',
      });
      return;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({
        error: 'Ingrese una dirección de correo electrónico válida.',
      });
      return;
    }

    if (!acceptedTerms) {
      res.status(400).json({
        error:
          'Confirme la autorización de envío para recibir cada entrega del Boletín por correo electrónico.',
      });
      return;
    }

    const interestArea: NewsletterInterestArea = ALLOWED_NEWSLETTER_INTERESTS.has(rawInterest)
      ? rawInterest
      : 'Boletín completo (artículos, noticias y eventos)';

    const existingIdx = store.newsletterSubscribers.findIndex(
      (s) => s.email.toLowerCase() === email
    );

    let subscriber: NewsletterSubscriberRecord;
    if (existingIdx >= 0) {
      const existing = store.newsletterSubscribers[existingIdx];
      subscriber = {
        ...existing,
        fullName,
        interestArea,
        source,
        status: 'Activo',
      };
      store.newsletterSubscribers[existingIdx] = subscriber;
    } else {
      const subSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
      subscriber = {
        id: `sub-${subSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        folio: `BOL-${subSiglas}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        fullName,
        email,
        interestArea,
        source,
        status: 'Activo',
        createdAt: new Date().toISOString(),
      };
      store.newsletterSubscribers = [subscriber, ...store.newsletterSubscribers];
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildSubscribersSheet([subscriber]),
    ]);

    res.status(existingIdx >= 0 ? 200 : 201).json({
      subscriber,
      folio: subscriber.folio,
      sheetsSync,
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
    const profile = authReq.adminStaff
      ? resolveStaffSessionProfile(store, authReq.adminStaff)
      : null;

    const isSuper = Boolean(
      authReq.adminStaff?.isProtected || authReq.adminStaff?.roleId === 'role-superadmin'
    );
    const canSeeLoans =
      !profile ||
      isSuper ||
      Boolean(
        profile.permissions.loans?.view ||
          profile.permissions.dashboard?.view ||
          profile.permissions.reports?.view
      );
    const canSeeReservations =
      !profile ||
      isSuper ||
      Boolean(
        profile.permissions.reservations?.view ||
          profile.permissions.loans?.createEdit ||
          profile.permissions.dashboard?.view ||
          profile.permissions.reports?.view
      );

    const scopedInventory = profile
      ? filterInventoryForProfile(store.inventory, profile)
      : store.inventory;
    const scopedReservations = !canSeeReservations
      ? []
      : profile
        ? store.reservations
            .filter((r) => isReservationInStaffScope(r, store, profile))
            .map((r) => ({ ...r, institution: resolveReservationInstitution(r, store) }))
        : store.reservations.map((r) => ({
            ...r,
            institution: resolveReservationInstitution(r, store),
          }));
    const scopedLoans = !canSeeLoans
      ? []
      : profile
        ? store.loans
            .filter((l) => isLoanInStaffScope(l, store, profile))
            .map((l) => scopeLoanForProfile(l, store, profile))
        : store.loans;
    const scopedStaff = profile
      ? filterStaffForProfile(store.staffAccounts, profile)
      : store.staffAccounts.map(sanitizeStaffForClient);

    res.json({
      currentUser: profile,
      reservations: scopedReservations,
      loans: scopedLoans,
      inventory: scopedInventory,
      registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
      availability: store.availability,
      systemConfig: store.systemConfig,
      googleSheets: store.googleSheets,
      blogPosts: store.blogPosts,
      newsletterSubscribers: store.newsletterSubscribers,
      newsletterCampaigns: store.newsletterCampaigns,
      roles: store.roles,
      staffAccounts: scopedStaff,
      mailTransport: getDirectMailConfigStatus(),
    });
  });

  // Admin: Update reservation status (approveManage), internal notes or archivist assignment (createEdit)
  app.patch(
    '/api/admin/reservations/:id',
    requireAdminAuth,
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
    const isSuper = Boolean(
      authReq.adminStaff?.isProtected || authReq.adminStaff?.roleId === 'role-superadmin'
    );
    const canCreateEdit = isSuper || Boolean(profile.permissions.reservations?.createEdit);
    const canApproveManage =
      isSuper || Boolean(profile.permissions.reservations?.approveManage);

    if (!canCreateEdit && !canApproveManage) {
      res.status(403).json({
        error:
          'Su perfil actual no posee permisos para editar ni gestionar reservaciones en el CRM.',
      });
      return;
    }

    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;

    const target = store.reservations.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Reservación no encontrada.' });
      return;
    }

    if (!isReservationInStaffScope(target, store, profile)) {
      res.status(403).json({
        error: `Esta reservación no corresponde a la institución asignada a su cuenta (${profile.institution}).`,
      });
      return;
    }

    const wantsStatusUpdate =
      body.status !== undefined && sanitizeText(body.status, 30) !== target.status;
    if (wantsStatusUpdate && !canApproveManage) {
      res.status(403).json({
        error:
          'Su perfil no posee el permiso «Aprobar / Gestionar» en Reservaciones (CRM) para cambiar el estado de la solicitud.',
      });
      return;
    }

    const wantsCrmMetaUpdate =
      (body.internalNotes !== undefined &&
        sanitizeText(body.internalNotes, 600) !== (target.internalNotes || '')) ||
      (body.assignedArchivist !== undefined &&
        sanitizeText(body.assignedArchivist, 120) !== (target.assignedArchivist || ''));
    if (wantsCrmMetaUpdate && !canCreateEdit) {
      res.status(403).json({
        error:
          'Su perfil no posee el permiso «Crear / Editar» en Reservaciones (CRM) para actualizar notas o archivólogo asignado.',
      });
      return;
    }

    target.institution = resolveReservationInstitution(target, store);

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
          const scopedTargetItems = profile.hasGlobalInstitutionAccess
            ? target.items
            : target.items.filter((item) =>
                matchesStaffInstitution(
                  resolveItemInstitution(item, store),
                  profile.institution,
                  false
                )
              );
          const loanItemsToCreate =
            scopedTargetItems.length > 0 ? scopedTargetItems : target.items;
          const loanInstitution = profile.hasGlobalInstitutionAccess
            ? resolveReservationInstitution(target, store)
            : profile.institution;
          const loanSiglas = getInstitutionSiglas(
            loanInstitution,
            store.systemConfig.institutionSiglas
          );
          const newLoan: ReadingRoomLoan = {
            id: `loan-${loanSiglas.toLowerCase()}-${crypto.randomUUID()}`,
            loanCode: generateLoanCode(
              loanInstitution,
              store.loans,
              new Date().getFullYear(),
              store.systemConfig.institutionSiglas
            ),
            reservationId: target.id,
            reservationCode: target.reservationCode,
            institution: loanInstitution,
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
            items: loanItemsToCreate.map((item) => ({
              ...item,
              institution: resolveItemInstitution(item, store),
              itemStatus: 'Entregado en sala',
            })),
            createdAt: new Date().toISOString(),
          };
          store.loans = [newLoan, ...store.loans];
          autoCreatedLoan = newLoan;
        }
      }
    }

    if (body.internalNotes !== undefined && canCreateEdit) {
      target.internalNotes = sanitizeText(body.internalNotes, 600);
    }

    if (body.assignedArchivist !== undefined && canCreateEdit) {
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
    const scopedLoans = store.loans
      .filter((l) => isLoanInStaffScope(l, store, profile))
      .map((l) => scopeLoanForProfile(l, store, profile));
    res.json({
      reservation: target,
      loans: scopedLoans,
      googleSheets: store.googleSheets,
    });
  });

  // Admin: Delete a reservation record (requires reservations.exportDelete + institutional scope)
  app.delete(
    '/api/admin/reservations/:id',
    requireAdminAuth,
    requirePermission('reservations', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const id = sanitizeText(req.params.id, 100);

      const target = store.reservations.find((r) => r.id === id);
      if (!target) {
        res.status(404).json({ error: 'Reservación no encontrada.' });
        return;
      }

      if (!isReservationInStaffScope(target, store, profile)) {
        res.status(403).json({
          error: `No puede eliminar reservaciones de otra institución (institución asignada: ${profile.institution}).`,
        });
        return;
      }

      store.reservations = store.reservations.filter((r) => r.id !== id);
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Reservaciones',
        'ID_Reserva',
        [target.reservationCode]
      );

      res.json({
        deletedId: id,
        reservationCode: target.reservationCode,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  // Admin: Create loan linked to an existing reservation OR directly from Inventory QR scan
  app.post(
    '/api/admin/loans',
    requireAdminAuth,
    requirePermission('loans', 'createEdit'),
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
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
          institution:
            sanitizeText(rec.institution, 120) ||
            matchedInv?.institution ||
            DEFAULT_INSTITUTION,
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

    const requestedInstitution = sanitizeText(body.institution, 120);

    if (reservationId) {
      const reservation = store.reservations.find((r) => r.id === reservationId);
      if (!reservation) {
        res.status(404).json({ error: 'No se encontró la reservación vinculada.' });
        return;
      }

      if (!isCollectionInStaffScope(reservation.items, store, profile)) {
        res.status(403).json({
          error: `No tiene acceso a reservaciones de otra institución (su institución asignada es ${profile.institution}).`,
        });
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

      if (
        !profile.hasGlobalInstitutionAccess &&
        customItems.some(
          (it) =>
            !matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
        )
      ) {
        res.status(403).json({
          error: `Solo puede registrar préstamos con ejemplares pertenecientes a ${profile.institution}.`,
        });
        return;
      }

      const reservationItemsMapped: LoanItemRecord[] = reservation.items.map((item) => ({
        ...item,
        institution: resolveItemInstitution(item, store),
        itemStatus: deliverImmediately ? 'Entregado en sala' : 'En preparación',
      }));
      const scopedReservationItems = profile.hasGlobalInstitutionAccess
        ? reservationItemsMapped
        : reservationItemsMapped.filter((it) =>
            matchesStaffInstitution(it.institution, profile.institution, false)
          );

      const itemsForLoan: LoanItemRecord[] =
        customItems.length > 0 ? customItems : scopedReservationItems;

      if (itemsForLoan.length === 0) {
        res.status(403).json({
          error: `Esta reservación no contiene piezas pertenecientes a ${profile.institution}.`,
        });
        return;
      }

      const loanInstitution = profile.hasGlobalInstitutionAccess
        ? requestedInstitution || resolveItemInstitution(itemsForLoan[0], store)
        : profile.institution;

      const loanSiglas = getInstitutionSiglas(
        loanInstitution,
        store.systemConfig.institutionSiglas
      );
      const loan: ReadingRoomLoan = {
        id: `loan-${loanSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        loanCode: generateLoanCode(
          loanInstitution,
          store.loans,
          now.getFullYear(),
          store.systemConfig.institutionSiglas
        ),
        reservationId: reservation.id,
        reservationCode: reservation.reservationCode,
        institution: loanInstitution,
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
        loan: scopeLoanForProfile(loan, store, profile),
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

    if (
      !profile.hasGlobalInstitutionAccess &&
      customItems.some(
        (it) => !matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
      )
    ) {
      res.status(403).json({
        error: `Solo puede registrar préstamos de ejemplares pertenecientes a ${profile.institution}.`,
      });
      return;
    }

    const loanInstitution = profile.hasGlobalInstitutionAccess
      ? requestedInstitution || resolveItemInstitution(customItems[0], store)
      : profile.institution;

    const directLoanSiglas = getInstitutionSiglas(
      loanInstitution,
      store.systemConfig.institutionSiglas
    );
    const loan: ReadingRoomLoan = {
      id: `loan-${directLoanSiglas.toLowerCase()}-${crypto.randomUUID()}`,
      loanCode: generateLoanCode(
        loanInstitution,
        store.loans,
        now.getFullYear(),
        store.systemConfig.institutionSiglas
      ),
      reservationId: '',
      reservationCode: 'SALA-DIRECTO',
      institution: loanInstitution,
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

    res.status(201).json({
      loan: scopeLoanForProfile(loan, store, profile),
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Edit registered loan (createEdit) or circulation workflow (approveManage)
  app.patch(
    '/api/admin/loans/:id',
    requireAdminAuth,
    async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
    const isSuper = Boolean(
      authReq.adminStaff?.isProtected || authReq.adminStaff?.roleId === 'role-superadmin'
    );
    const canCreateEdit = isSuper || Boolean(profile.permissions.loans?.createEdit);
    const canApproveManage = isSuper || Boolean(profile.permissions.loans?.approveManage);

    if (!canCreateEdit && !canApproveManage) {
      res.status(403).json({
        error: 'Su perfil actual no posee permisos para editar ni gestionar préstamos en sala.',
      });
      return;
    }

    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;

    const loan = store.loans.find((l) => l.id === id);
    if (!loan) {
      res.status(404).json({ error: 'Registro de préstamo no encontrado.' });
      return;
    }
    const previousLoanCode = loan.loanCode;

    if (!isLoanInStaffScope(loan, store, profile)) {
      res.status(403).json({
        error: `No tiene acceso a préstamos de otra institución (institución asignada: ${profile.institution}).`,
      });
      return;
    }

    const existingItemsMap = new Map(loan.items.map((it) => [it.id, it]));
    const scopedExistingItems = profile.hasGlobalInstitutionAccess
      ? loan.items
      : loan.items.filter((it) =>
          matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
        );
    const hiddenOutOfScopeItems = profile.hasGlobalInstitutionAccess
      ? []
      : loan.items.filter(
          (it) =>
            !matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
        );

    const rawItemsProvided = Array.isArray(body.items);
    let wantsItemStructureOrNotesChange = false;
    let wantsItemStatusTransition = false;

    if (rawItemsProvided) {
      const incomingIds = (body.items as unknown[])
        .map((raw) => sanitizeText(((raw ?? {}) as Record<string, unknown>).id, 80))
        .filter(Boolean);
      const currentScopedIds = scopedExistingItems.map((it) => it.id);
      if (
        incomingIds.length !== currentScopedIds.length ||
        incomingIds.some((itemId, idx) => itemId !== currentScopedIds[idx])
      ) {
        wantsItemStructureOrNotesChange = true;
      }

      for (const rawItem of body.items as unknown[]) {
        const rec = (rawItem ?? {}) as Record<string, unknown>;
        const itemId = sanitizeText(rec.id, 80);
        const existingItem = existingItemsMap.get(itemId);
        if (!existingItem) {
          wantsItemStructureOrNotesChange = true;
          continue;
        }
        if (
          !profile.hasGlobalInstitutionAccess &&
          !matchesStaffInstitution(resolveItemInstitution(existingItem, store), profile.institution, false)
        ) {
          res.status(403).json({
            error: `No puede modificar piezas pertenecientes a otra institución (su institución asignada: ${profile.institution}).`,
          });
          return;
        }
        const incomingNote =
          rec.conservationNote !== undefined ? sanitizeText(rec.conservationNote, 240) : undefined;
        if (
          incomingNote !== undefined &&
          incomingNote !== (existingItem.conservationNote || '')
        ) {
          wantsItemStructureOrNotesChange = true;
        }
        const itemStatus = sanitizeText(rec.itemStatus, 40) as LoanItemConditionStatus;
        if (ALLOWED_LOAN_ITEM_STATUSES.has(itemStatus) && itemStatus !== existingItem.itemStatus) {
          wantsItemStatusTransition = true;
        }
      }
    }

    const wantsMetadataUpdate =
      (body.tableNumber !== undefined &&
        sanitizeText(body.tableNumber, 60) !== '' &&
        sanitizeText(body.tableNumber, 60) !== loan.tableNumber) ||
      (body.custodianName !== undefined &&
        sanitizeText(body.custodianName, 120) !== '' &&
        sanitizeText(body.custodianName, 120) !== loan.custodianName) ||
      (body.dueTime !== undefined &&
        /^\d{2}:\d{2}$/.test(sanitizeText(body.dueTime, 5)) &&
        sanitizeText(body.dueTime, 5) !== loan.dueTime) ||
      (body.notes !== undefined && sanitizeText(body.notes, 500) !== (loan.notes || '')) ||
      (body.visitorName !== undefined &&
        sanitizeText(body.visitorName, 140) !== loan.visitorName) ||
      (body.visitorIdNumber !== undefined &&
        sanitizeText(body.visitorIdNumber, 40) !== loan.visitorIdNumber) ||
      (body.visitorEmail !== undefined &&
        sanitizeText(body.visitorEmail, 140) !== loan.visitorEmail) ||
      (body.date !== undefined && sanitizeText(body.date, 10) !== loan.date) ||
      (body.timeSlot !== undefined && sanitizeText(body.timeSlot, 5) !== loan.timeSlot) ||
      (body.institution !== undefined &&
        sanitizeText(body.institution, 120) !== resolveLoanInstitution(loan, store)) ||
      wantsItemStructureOrNotesChange;

    if (wantsMetadataUpdate && !canCreateEdit) {
      res.status(403).json({
        error:
          'Su perfil no posee el permiso «Crear / Editar» en Préstamos en Sala para modificar datos o piezas del préstamo.',
      });
      return;
    }

    const wantsLoanStatusTransition =
      body.status !== undefined && sanitizeText(body.status, 40) !== loan.status;

    if ((wantsLoanStatusTransition || wantsItemStatusTransition) && !canApproveManage) {
      res.status(403).json({
        error:
          'Su perfil no posee el permiso «Aprobar / Gestionar» en Préstamos en Sala para registrar entregas, devoluciones o incidencias.',
      });
      return;
    }

    if (canCreateEdit) {
      if (body.visitorName !== undefined) {
        const nextVisitorName = sanitizeText(body.visitorName, 140);
        if (!nextVisitorName) {
          res.status(400).json({ error: 'El nombre del investigador no puede quedar vacío.' });
          return;
        }
        loan.visitorName = nextVisitorName;
      }
      if (body.visitorIdNumber !== undefined) {
        const nextCedula = sanitizeText(body.visitorIdNumber, 40);
        if (!nextCedula) {
          res.status(400).json({ error: 'La cédula del investigador no puede quedar vacía.' });
          return;
        }
        loan.visitorIdNumber = nextCedula;
      }
      if (body.visitorEmail !== undefined) {
        const nextEmail = sanitizeText(body.visitorEmail, 140);
        if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
          res.status(400).json({ error: 'Ingrese un correo electrónico válido para el investigador.' });
          return;
        }
        loan.visitorEmail = nextEmail || loan.visitorEmail;
      }
      if (body.date !== undefined) {
        const nextDate = sanitizeText(body.date, 10);
        if (!isIsoDateString(nextDate)) {
          res.status(400).json({ error: 'Ingrese una fecha válida (AAAA-MM-DD).' });
          return;
        }
        loan.date = nextDate;
      }
      if (body.timeSlot !== undefined) {
        const nextTimeSlot = sanitizeText(body.timeSlot, 5);
        if (!/^\d{2}:\d{2}$/.test(nextTimeSlot)) {
          res.status(400).json({ error: 'Ingrese una hora de inicio válida (HH:MM).' });
          return;
        }
        loan.timeSlot = nextTimeSlot;
      }
      if (body.tableNumber !== undefined) {
        loan.tableNumber = sanitizeText(body.tableNumber, 60) || loan.tableNumber;
      }
      if (body.custodianName !== undefined) {
        loan.custodianName = sanitizeText(body.custodianName, 120) || loan.custodianName;
      }
      if (body.dueTime !== undefined) {
        const nextDue = sanitizeText(body.dueTime, 5);
        if (!/^\d{2}:\d{2}$/.test(nextDue)) {
          res.status(400).json({ error: 'Ingrese una hora límite válida (HH:MM).' });
          return;
        }
        loan.dueTime = nextDue;
      }
      if (body.notes !== undefined) {
        loan.notes = sanitizeText(body.notes, 500);
      }
      if (body.institution !== undefined) {
        const nextInst = sanitizeText(body.institution, 120);
        if (nextInst) {
          if (
            !profile.hasGlobalInstitutionAccess &&
            !matchesStaffInstitution(nextInst, profile.institution, false)
          ) {
            res.status(403).json({
              error: `Solo puede asignar el préstamo a su institución (${profile.institution}).`,
            });
            return;
          }
          loan.institution = nextInst;
          loan.loanCode = replaceCodeInstitutionSiglas(
            loan.loanCode,
            'PRE',
            nextInst,
            store.systemConfig.institutionSiglas
          );
        }
      }
    }

    if (rawItemsProvided) {
      const maxLoanItems = Math.max(store.availability.maxItemsPerReservation || 5, 5);
      const parsedItems: LoanItemRecord[] = [];
      const seenIds = new Set<string>();

      for (const rawItem of body.items as unknown[]) {
        const rec = (rawItem ?? {}) as Record<string, unknown>;
        const rawId = sanitizeText(rec.id, 100);
        const existingItem = rawId ? existingItemsMap.get(rawId) : undefined;

        if (existingItem) {
          const itemStatus = sanitizeText(rec.itemStatus, 40) as LoanItemConditionStatus;
          const nextNote =
            canCreateEdit && rec.conservationNote !== undefined
              ? sanitizeText(rec.conservationNote, 240) || undefined
              : existingItem.conservationNote;
          if (!seenIds.has(existingItem.id)) {
            parsedItems.push({
              ...existingItem,
              institution: resolveItemInstitution(existingItem, store),
              itemStatus:
                canApproveManage && ALLOWED_LOAN_ITEM_STATUSES.has(itemStatus)
                  ? itemStatus
                  : existingItem.itemStatus,
              conservationNote: nextNote,
            });
            seenIds.add(existingItem.id);
          }
          continue;
        }

        // Newly added item during loan edit (requires canCreateEdit)
        const referenceCode = sanitizeText(rec.referenceCode, 80);
        const title = sanitizeText(rec.title, 240);
        const matchedInv = store.inventory.find(
          (inv) =>
            (rawId && inv.id === rawId) ||
            (referenceCode &&
              inv.topographicSignature.toLowerCase() === referenceCode.toLowerCase())
        );
        const resolvedId = rawId || matchedInv?.id || `loan-item-${Date.now()}-${parsedItems.length}`;
        const resolvedTitle = matchedInv?.title || title;
        const resolvedRef = matchedInv?.topographicSignature || referenceCode;
        if (!resolvedTitle || !resolvedRef || seenIds.has(resolvedId)) continue;

        const resolvedInst =
          matchedInv?.institution ||
          sanitizeText(rec.institution, 120) ||
          DEFAULT_INSTITUTION;
        if (
          !profile.hasGlobalInstitutionAccess &&
          !matchesStaffInstitution(resolvedInst, profile.institution, false)
        ) {
          res.status(403).json({
            error: `El ejemplar «${resolvedTitle}» pertenece a «${resolvedInst}». Solo puede incorporar piezas de ${profile.institution}.`,
          });
          return;
        }

        const requestedStatus = sanitizeText(rec.itemStatus, 40) as LoanItemConditionStatus;
        const defaultNewStatus: LoanItemConditionStatus =
          loan.status === 'Activo en sala' ? 'Entregado en sala' : 'En preparación';

        parsedItems.push({
          id: resolvedId,
          title: resolvedTitle,
          referenceCode: resolvedRef,
          category: sanitizeText(rec.category, 80) || matchedInv?.recordClass || 'Colección',
          fundName:
            sanitizeText(rec.fundName, 120) ||
            matchedInv?.collection ||
            'Inventario General',
          institution: resolvedInst,
          itemStatus:
            canApproveManage && ALLOWED_LOAN_ITEM_STATUSES.has(requestedStatus)
              ? requestedStatus
              : defaultNewStatus,
          conservationNote:
            sanitizeText(rec.conservationNote, 240) ||
            matchedInv?.observations ||
            undefined,
        });
        seenIds.add(resolvedId);
      }

      if (parsedItems.length === 0) {
        res.status(400).json({
          error: 'El préstamo debe conservar al menos una pieza o documento.',
        });
        return;
      }

      const combinedItems = [
        ...parsedItems.slice(0, maxLoanItems),
        ...hiddenOutOfScopeItems,
      ];
      loan.items = combinedItems;
    }

    if (body.status !== undefined) {
      const nextStatus = sanitizeText(body.status, 40) as LoanStatus;
      if (!ALLOWED_LOAN_STATUSES.has(nextStatus)) {
        res.status(400).json({ error: 'Estado de préstamo inválido.' });
        return;
      }

      const nowTime = new Date().toTimeString().slice(0, 5);
      if (nextStatus === 'Activo en sala') {
        loan.checkedOutAt = loan.checkedOutAt || nowTime;
        loan.returnedAt = undefined;
        loan.items = loan.items.map((it) => {
          const inScope =
            profile.hasGlobalInstitutionAccess ||
            matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false);
          return inScope && it.itemStatus === 'En preparación'
            ? { ...it, itemStatus: 'Entregado en sala' }
            : it;
        });
        loan.status = nextStatus;
      } else if (nextStatus === 'Devuelto') {
        loan.checkedOutAt = loan.checkedOutAt || nowTime;
        loan.items = loan.items.map((it) => {
          const inScope =
            profile.hasGlobalInstitutionAccess ||
            matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false);
          return !inScope || it.itemStatus === 'Con observación'
            ? it
            : { ...it, itemStatus: 'Devuelto' };
        });
        const allItemsReturned = loan.items.every(
          (it) => it.itemStatus === 'Devuelto' || it.itemStatus === 'Con observación'
        );
        if (allItemsReturned) {
          loan.returnedAt = nowTime;
          loan.status = 'Devuelto';
        } else {
          loan.status = 'Devolución parcial';
        }
      } else {
        loan.status = nextStatus;
      }
    }

    if (
      !(
        profile.hasGlobalInstitutionAccess &&
        body.institution !== undefined &&
        sanitizeText(body.institution, 120) !== ''
      )
    ) {
      loan.institution = resolveLoanInstitution(loan, store);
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
    if (previousLoanCode !== loan.loanCode) {
      await deleteSheetRowsIfAutoEnabled(store, 'Prestamos', 'Codigo_Prestamo', [
        previousLoanCode,
      ]);
    }
    const sheetsToSync: GoogleSheetSyncPayload[] = [buildLoansSheet([loan])];
    if (linkedReservation) {
      sheetsToSync.push(buildReservationsSheet([linkedReservation]));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

    res.json({
      loan: scopeLoanForProfile(loan, store, profile),
      reservation: linkedReservation,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  });

  // Admin: Delete a loan record (requires loans.exportDelete + institutional scope)
  app.delete(
    '/api/admin/loans/:id',
    requireAdminAuth,
    requirePermission('loans', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const id = sanitizeText(req.params.id, 100);

      const target = store.loans.find((l) => l.id === id);
      if (!target) {
        res.status(404).json({ error: 'Registro de préstamo no encontrado.' });
        return;
      }

      if (!isLoanInStaffScope(target, store, profile)) {
        res.status(403).json({
          error: `No puede eliminar préstamos de otra institución (institución asignada: ${profile.institution}).`,
        });
        return;
      }

      if (
        !profile.hasGlobalInstitutionAccess &&
        target.items.some(
          (it) =>
            !matchesStaffInstitution(resolveItemInstitution(it, store), profile.institution, false)
        )
      ) {
        res.status(403).json({
          error: 'Este préstamo incluye piezas custodiadas por otra institución y solo puede ser eliminado por una coordinación global.',
        });
        return;
      }

      store.loans = store.loans.filter((l) => l.id !== id);
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Prestamos',
        'Codigo_Prestamo',
        [target.loanCode]
      );

      res.json({
        deletedId: id,
        loanCode: target.loanCode,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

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
    async (req, res) => {
      const store = readStore();
      const authReq = req as AuthenticatedRequest;
      const actorProfile = resolveStaffSessionProfile(store, authReq.adminStaff!);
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

      const nextProfile = resolveStaffSessionProfile(result.store, authReq.adminStaff!);
      res.json({
        message: result.message,
        syncedFromSheets: result.syncedFromSheets,
        readSupported: true,
        inventory: filterInventoryForProfile(result.store.inventory, nextProfile),
        reservations: nextProfile.hasGlobalInstitutionAccess
          ? result.store.reservations.map((r) => ({
              ...r,
              institution: resolveReservationInstitution(r, result.store),
            }))
          : result.store.reservations
              .filter((r) => isReservationInStaffScope(r, result.store, nextProfile))
              .map((r) => ({
                ...r,
                institution: resolveReservationInstitution(r, result.store),
              })),
        loans: result.store.loans
          .filter((l) => isLoanInStaffScope(l, result.store, nextProfile))
          .map((l) => scopeLoanForProfile(l, result.store, nextProfile)),
        registeredUsers: result.store.registeredUsers.map(sanitizeRegisteredUserForClient),
        availability: result.store.availability,
        systemConfig: result.store.systemConfig,
        blogPosts: result.store.blogPosts,
        newsletterSubscribers: result.store.newsletterSubscribers,
        newsletterCampaigns: result.store.newsletterCampaigns,
        roles: result.store.roles,
        staffAccounts: filterStaffForProfile(result.store.staffAccounts, actorProfile),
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
    const authReq = req as AuthenticatedRequest;
    const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
    const body = req.body as Partial<SystemGeneralConfig>;

    const nextInstitutions = (() => {
      const current =
        store.systemConfig.inventoryInstitutions ?? [...DEFAULT_INSTITUTION_OPTIONS];
      if (body.inventoryInstitutions === undefined) return current;
      if (!profile.hasGlobalInstitutionAccess) return current;
      const parsed = sanitizeCatalogOptionList(body.inventoryInstitutions, current);
      return parsed.length > 0 ? parsed : current;
    })();

    if (
      Array.isArray(body.inventoryClasses) &&
      sanitizeCatalogOptionList(body.inventoryClasses, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Clase».',
      });
      return;
    }

    if (
      Array.isArray(body.inventoryCollections) &&
      sanitizeCatalogOptionList(body.inventoryCollections, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Colección».',
      });
      return;
    }

    if (
      Array.isArray(body.blogThematicLines) &&
      sanitizeCatalogOptionList(body.blogThematicLines, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Línea Temática».',
      });
      return;
    }

    if (
      Array.isArray(body.blogAuthors) &&
      sanitizeCatalogOptionList(body.blogAuthors, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Autor(es)».',
      });
      return;
    }

    if (
      Array.isArray(body.archiveNetwork) &&
      sanitizeArchiveNetworkList(body.archiveNetwork).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos un archivo en «Red de Archivos».',
      });
      return;
    }

    if (
      Array.isArray(body.inventoryInstitutions) &&
      profile.hasGlobalInstitutionAccess &&
      sanitizeCatalogOptionList(body.inventoryInstitutions, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Institución».',
      });
      return;
    }

    const previousSiglasMap = resolveInstitutionSiglasMap(
      store.systemConfig.inventoryInstitutions ?? [...DEFAULT_INSTITUTION_OPTIONS],
      {
        ...DEFAULT_INSTITUTION_SIGLAS,
        ...(store.systemConfig.institutionSiglas ?? {}),
      }
    );

    const incomingSiglasRaw: Record<string, string> = {};
    if (
      profile.hasGlobalInstitutionAccess &&
      body.institutionSiglas !== undefined &&
      body.institutionSiglas !== null &&
      typeof body.institutionSiglas === 'object' &&
      !Array.isArray(body.institutionSiglas)
    ) {
      for (const [k, v] of Object.entries(body.institutionSiglas as Record<string, unknown>)) {
        if (typeof v === 'string') {
          incomingSiglasRaw[k] = v;
        }
      }

      const seenSiglas = new Map<string, string>();
      for (const inst of nextInstitutions) {
        const provided = incomingSiglasRaw[inst];
        if (provided !== undefined) {
          const norm = normalizeInstitutionSiglas(provided);
          if (norm.length < 2) {
            res.status(400).json({
              error: `Las siglas de «${inst}» deben tener entre 2 y 10 caracteres alfanuméricos.`,
            });
            return;
          }
          const conflictInst = seenSiglas.get(norm);
          if (conflictInst && conflictInst !== inst) {
            res.status(400).json({
              error: `Las siglas «${norm}» ya están asignadas a «${conflictInst}». Cada institución debe tener siglas únicas.`,
            });
            return;
          }
          seenSiglas.set(norm, inst);
        }
      }
    }

    const nextSiglasMap = profile.hasGlobalInstitutionAccess
      ? resolveInstitutionSiglasMap(nextInstitutions, {
          ...previousSiglasMap,
          ...incomingSiglasRaw,
        })
      : previousSiglasMap;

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
      inventoryClasses: (() => {
        const current = store.systemConfig.inventoryClasses ?? [
          'Fondo Documental',
          'Colección',
        ];
        if (body.inventoryClasses === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.inventoryClasses, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      inventoryCollections: (() => {
        const current = store.systemConfig.inventoryCollections ?? [
          'Archivo Histórico',
          'Biblioteca de Temas Zulianos',
          'Hemeroteca y Gacetas Oficiales',
          'Preservación y Digitalización',
        ];
        if (body.inventoryCollections === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.inventoryCollections, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      inventoryInstitutions: nextInstitutions,
      institutionSiglas: nextSiglasMap,
      blogThematicLines: (() => {
        const current = getConfiguredBlogThematicLines(store);
        if (body.blogThematicLines === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.blogThematicLines, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      blogAuthors: (() => {
        const current = getConfiguredBlogAuthors(store);
        if (body.blogAuthors === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.blogAuthors, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      archiveNetwork: (() => {
        const current = getConfiguredArchiveNetwork(store);
        if (body.archiveNetwork === undefined) return current;
        const parsed = sanitizeArchiveNetworkList(body.archiveNetwork);
        return parsed.length > 0 ? parsed : current;
      })(),
    };

    // Propagate changed institution siglas to inventory IDs & QR payloads
    const prevSiglasByInstNorm = new Map<string, string>();
    for (const [k, v] of Object.entries(previousSiglasMap)) {
      prevSiglasByInstNorm.set(normalizeInstitutionNameKey(k), v);
    }

    const updatedInventoryRecords: InventoryRecord[] = [];
    const oldRegistroIdsToDelete: string[] = [];
    const usedRegistroIds = new Set(store.inventory.map((i) => i.registroId.toLowerCase()));

    if (profile.hasGlobalInstitutionAccess) {
      store.inventory = store.inventory.map((item) => {
        const inst = item.institution || DEFAULT_INSTITUTION;
        const instKey = normalizeInstitutionNameKey(inst);
        const newSig = getInstitutionSiglas(inst, nextSiglasMap);
        const oldSig = prevSiglasByInstNorm.get(instKey) || getInstitutionSiglas(inst, previousSiglasMap);

        let nextRegId = item.registroId;
        if (oldSig && newSig && oldSig !== newSig) {
          const oldPattern = new RegExp(`^INV-${oldSig}-(\\d{4}-\\d+)$`, 'i');
          const match = item.registroId.match(oldPattern);
          if (match) {
            const candidate = `INV-${newSig}-${match[1]}`;
            if (
              candidate.toLowerCase() === item.registroId.toLowerCase() ||
              !usedRegistroIds.has(candidate.toLowerCase())
            ) {
              usedRegistroIds.delete(item.registroId.toLowerCase());
              usedRegistroIds.add(candidate.toLowerCase());
              oldRegistroIdsToDelete.push(item.registroId);
              nextRegId = candidate;
            }
          }
        }

        const expectedQr = buildInventoryQrPayload(
          { ...item, registroId: nextRegId, institution: inst },
          nextSiglasMap
        );
        if (nextRegId !== item.registroId || expectedQr !== item.qrPayload) {
          const nextItem: InventoryRecord = {
            ...item,
            registroId: nextRegId,
            qrPayload: expectedQr,
            updatedAt: new Date().toISOString(),
          };
          updatedInventoryRecords.push(nextItem);
          return nextItem;
        }
        return item;
      });
    }

    store.systemConfig = nextConfig;
    writeStore(store);
    markStoreHydratedNow();

    if (oldRegistroIdsToDelete.length > 0) {
      await deleteSheetRowsIfAutoEnabled(
        store,
        'Inventario',
        'ID_Registro',
        oldRegistroIdsToDelete
      );
    }
    const sheetsPayloads: GoogleSheetSyncPayload[] = [
      buildConfigSheet(store.systemConfig, store.availability),
    ];
    if (updatedInventoryRecords.length > 0) {
      sheetsPayloads.push(
        buildInventorySheet(updatedInventoryRecords, false, nextSiglasMap)
      );
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsPayloads);
    res.json({
      systemConfig: store.systemConfig,
      inventory: filterInventoryForProfile(store.inventory, profile),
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
    const rawType = sanitizeText(body.type, 80);
    const status = (sanitizeText(body.status, 30) || 'Borrador') as BlogPublishStatus;

    if (!title || !summary) {
      res.status(400).json({ error: 'Ingrese al menos el título y el resumen científico del artículo.' });
      return;
    }

    const configuredThematicLines = getConfiguredBlogThematicLines(store);
    const matchedType = configuredThematicLines.find(
      (line) => line.toLowerCase() === rawType.toLowerCase()
    );
    if (!matchedType) {
      res.status(400).json({ error: 'Línea temática del Boletín inválida.' });
      return;
    }
    const type: BulletinCategoryType = matchedType;

    if (!ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({ error: 'Estado de publicación inválido.' });
      return;
    }

    const authorObj = (body.author ?? {}) as Record<string, unknown>;
    const configuredAuthors = getConfiguredBlogAuthors(store);
    const rawAuthorName =
      sanitizeText(authorObj.name, 120) ||
      configuredAuthors[0] ||
      'Equipo Editorial AHEZ';
    const matchedAuthor = configuredAuthors.find(
      (item) => item.toLowerCase() === rawAuthorName.toLowerCase()
    );
    if (!matchedAuthor) {
      res.status(400).json({ error: 'Autor(es) inválido(s) para el Boletín.' });
      return;
    }
    const authorName = matchedAuthor;
    const authorRole = sanitizeText(authorObj.role, 120) || 'Investigador Institucional';
    const authorAffiliation =
      sanitizeText(authorObj.affiliation, 140) || 'Acervo Histórico del Estado Zulia';

    const rawTags = Array.isArray(body.tags) ? body.tags : [];
    const tags = rawTags
      .map((t) => sanitizeText(t, 50))
      .filter(Boolean)
      .slice(0, 8);

    const rawSections = Array.isArray(body.sections) ? body.sections : [];
    const allowedBlockTypes = new Set<BlogSectionBlockType>([
      'section',
      'heading',
      'subheading',
      'paragraph',
      'quote',
      'image',
      'list',
      'callout',
    ]);
    const sections: BlogSectionRecord[] = rawSections
      .map((s) => {
        const rec = (s ?? {}) as Record<string, unknown>;
        const rawBlock = sanitizeText(rec.blockType, 30) as BlogSectionBlockType;
        const blockType: BlogSectionBlockType = allowedBlockTypes.has(rawBlock)
          ? rawBlock
          : 'section';
        const heading = sanitizeText(rec.heading, 200);
        const paragraphs = Array.isArray(rec.paragraphs)
          ? rec.paragraphs.map((p) => sanitizeText(p, 2400)).filter(Boolean)
          : [];
        const attribution = sanitizeText(rec.attribution, 180) || undefined;
        const imageUrl = rec.imageUrl
          ? sanitizeImageUrl(rec.imageUrl, '') || undefined
          : undefined;
        const imageCaption = sanitizeText(rec.imageCaption, 260) || undefined;
        return {
          blockType,
          heading,
          paragraphs,
          ...(attribution ? { attribution } : {}),
          ...(imageUrl ? { imageUrl } : {}),
          ...(imageCaption ? { imageCaption } : {}),
        };
      })
      .filter((s) => Boolean(s.heading || s.paragraphs.length > 0 || s.imageUrl));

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

    const blogSiglas = getInstitutionSiglas(
      authorAffiliation || store.systemConfig.institutionName
    );
    const newPost: BlogArticleRecord = {
      id: `bol-${blogSiglas.toLowerCase()}-${crypto.randomUUID()}`,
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
        `${blogSiglas}-BOL-${new Date().getFullYear()}-${String(store.blogPosts.length + 1).padStart(3, '0')}`,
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
          : [{ blockType: 'section', heading: '01. Desarrollo de la investigación', paragraphs: [summary] }],
      bodyParagraphs: (() => {
        const extracted = sections.flatMap((s) => s.paragraphs).filter(Boolean).slice(0, 3);
        return extracted.length > 0 ? extracted : [summary];
      })(),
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
    const rawType = sanitizeText(body.type, 80) || existing.type;
    const status = (sanitizeText(body.status, 30) || existing.status) as BlogPublishStatus;

    const configuredThematicLines = getConfiguredBlogThematicLines(store);
    const matchedType =
      configuredThematicLines.find(
        (line) => line.toLowerCase() === rawType.toLowerCase()
      ) ||
      (rawType.toLowerCase() === existing.type.toLowerCase() ? existing.type : '');

    if (!matchedType || !ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({ error: 'Línea temática o estado de publicación inválido.' });
      return;
    }
    const type: BulletinCategoryType = matchedType;

    const authorObj = (body.author ?? existing.author) as Record<string, unknown>;
    const configuredAuthors = getConfiguredBlogAuthors(store);
    const rawAuthorName = sanitizeText(authorObj.name, 120) || existing.author.name;
    const matchedAuthor =
      configuredAuthors.find(
        (item) => item.toLowerCase() === rawAuthorName.toLowerCase()
      ) ||
      (rawAuthorName.toLowerCase() === existing.author.name.toLowerCase()
        ? existing.author.name
        : '');
    if (!matchedAuthor) {
      res.status(400).json({ error: 'Autor(es) inválido(s) para el Boletín.' });
      return;
    }
    const authorName = matchedAuthor;
    const authorRole = sanitizeText(authorObj.role, 120) || existing.author.role;
    const authorAffiliation =
      sanitizeText(authorObj.affiliation, 140) || existing.author.affiliation;

    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => sanitizeText(t, 50)).filter(Boolean).slice(0, 8)
      : existing.tags;

    const allowedPutBlockTypes = new Set<BlogSectionBlockType>([
      'section',
      'heading',
      'subheading',
      'paragraph',
      'quote',
      'image',
      'list',
      'callout',
    ]);
    const sections: BlogSectionRecord[] = Array.isArray(body.sections)
      ? body.sections
          .map((s) => {
            const rec = (s ?? {}) as Record<string, unknown>;
            const rawBlock = sanitizeText(rec.blockType, 30) as BlogSectionBlockType;
            const blockType: BlogSectionBlockType = allowedPutBlockTypes.has(rawBlock)
              ? rawBlock
              : 'section';
            const heading = sanitizeText(rec.heading, 200);
            const paragraphs = Array.isArray(rec.paragraphs)
              ? rec.paragraphs.map((p) => sanitizeText(p, 2400)).filter(Boolean)
              : [];
            const attribution = sanitizeText(rec.attribution, 180) || undefined;
            const imageUrl = rec.imageUrl
              ? sanitizeImageUrl(rec.imageUrl, '') || undefined
              : undefined;
            const imageCaption = sanitizeText(rec.imageCaption, 260) || undefined;
            return {
              blockType,
              heading,
              paragraphs,
              ...(attribution ? { attribution } : {}),
              ...(imageUrl ? { imageUrl } : {}),
              ...(imageCaption ? { imageCaption } : {}),
            };
          })
          .filter((s) => Boolean(s.heading || s.paragraphs.length > 0 || s.imageUrl))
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

  // Admin: Newsletter Subscribers & Email Marketing Campaigns
  app.post(
    '/api/admin/newsletter/subscribers',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = sanitizeText(body.fullName, 140);
      const email = sanitizeText(body.email, 140).toLowerCase();
      const rawInterest = sanitizeText(body.interestArea, 120) as NewsletterInterestArea;

      if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({
          error: 'Ingrese un nombre completo y un correo electrónico válido.',
        });
        return;
      }

      if (store.newsletterSubscribers.some((s) => s.email.toLowerCase() === email)) {
        res.status(409).json({
          error: 'Este correo ya está registrado en la lista de suscriptores del Boletín.',
        });
        return;
      }

      const interestArea: NewsletterInterestArea = ALLOWED_NEWSLETTER_INTERESTS.has(rawInterest)
        ? rawInterest
        : 'Boletín completo (artículos, noticias y eventos)';

      const adminSubSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
      const subscriber: NewsletterSubscriberRecord = {
        id: `sub-${adminSubSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        folio: `BOL-${adminSubSiglas}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        fullName,
        email,
        interestArea,
        source: 'Administrador',
        status: 'Activo',
        createdAt: new Date().toISOString(),
      };

      store.newsletterSubscribers = [subscriber, ...store.newsletterSubscribers];
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildSubscribersSheet([subscriber]),
      ]);

      res.status(201).json({
        subscriber,
        newsletterSubscribers: store.newsletterSubscribers,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.patch(
    '/api/admin/newsletter/subscribers/:id',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const target = store.newsletterSubscribers.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Suscriptor no encontrado.' });
        return;
      }

      if (body.fullName !== undefined) {
        const cleanName = sanitizeText(body.fullName, 140);
        if (cleanName) target.fullName = cleanName;
      }
      if (body.interestArea !== undefined) {
        const nextInterest = sanitizeText(body.interestArea, 120) as NewsletterInterestArea;
        if (ALLOWED_NEWSLETTER_INTERESTS.has(nextInterest)) {
          target.interestArea = nextInterest;
        }
      }
      if (body.status === 'Activo' || body.status === 'Dado de baja') {
        target.status = body.status as NewsletterSubscriberStatus;
      }

      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildSubscribersSheet([target]),
      ]);

      res.json({
        subscriber: target,
        newsletterSubscribers: store.newsletterSubscribers,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.delete(
    '/api/admin/newsletter/subscribers/:id',
    requireAdminAuth,
    requirePermission('blog', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const target = store.newsletterSubscribers.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Suscriptor no encontrado.' });
        return;
      }

      store.newsletterSubscribers = store.newsletterSubscribers.filter((s) => s.id !== id);
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Suscriptores',
        'ID_Suscriptor',
        [id]
      );

      res.json({
        newsletterSubscribers: store.newsletterSubscribers,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  const executeCampaignDispatch = async (params: {
    store: ArchiveStoreState;
    campaign: NewsletterCampaignRecord;
    targetSubscribers: NewsletterSubscriberRecord[];
    selectedArticles: BlogArticleRecord[];
    segmentLabel: string;
    actorName: string;
    shareUrl?: string;
  }): Promise<NewsletterCampaignRecord> => {
    const {
      store,
      campaign,
      targetSubscribers,
      selectedArticles,
      segmentLabel,
      actorName,
      shareUrl,
    } = params;
    const { htmlBody, textBody } = buildNewsletterEmailContent({
      institutionName: store.systemConfig.institutionName,
      institutionSubtitle: store.systemConfig.subtitle,
      institutionCity: store.systemConfig.city,
      institutionAddress: store.systemConfig.address,
      institutionHours: store.systemConfig.hours,
      institutionPhone: store.systemConfig.phone,
      institutionEmail: store.systemConfig.email,
      shareUrl,
      subject: campaign.subject,
      introText: campaign.introText,
      segmentLabel,
      ctaLabel: campaign.ctaLabel,
      ctaUrl: campaign.ctaUrl,
      articles: selectedArticles,
    });

    const directMailStatus = getDirectMailConfigStatus();
    const nowIso = new Date().toISOString();
    let sentCount = 0;
    let failedCount = 0;
    let status: NewsletterCampaignRecord['status'] = 'Registrada (sin webhook)';
    let deliveryDetails =
      'Campaña guardada en historial. Configure el envío directo por Gmail (GMAIL_USER / GMAIL_APP_PASSWORD) o el Web App de Google Apps Script para enviar correos automáticamente.';

    if (directMailStatus.configured) {
      const smtpRes = await sendNewsletterViaDirectSmtp({
        subject: campaign.subject,
        htmlBody,
        textBody,
        senderName: store.systemConfig.institutionName,
        recipients: targetSubscribers.map((s) => ({
          email: s.email,
          name: s.fullName,
        })),
      });

      sentCount = smtpRes.sentCount;
      failedCount = smtpRes.failedCount;
      status =
        sentCount === 0 && failedCount > 0
          ? 'Error'
          : failedCount > 0
            ? 'Parcial'
            : 'Enviada';
      deliveryDetails = smtpRes.message;

      if (sentCount > 0) {
        const deliveredSet = new Set(targetSubscribers.map((s) => s.id));
        store.newsletterSubscribers = store.newsletterSubscribers.map((s) =>
          deliveredSet.has(s.id) ? { ...s, lastSentAt: nowIso } : s
        );
      }
    } else if (store.googleSheets.webhookUrl) {
      const dispatchRes = await sendNewsletterViaGoogleAppsScript(
        store.googleSheets.webhookUrl,
        {
          subject: campaign.subject,
          htmlBody,
          textBody,
          senderName: store.systemConfig.institutionName,
          recipients: targetSubscribers.map((s) => ({
            email: s.email,
            name: s.fullName,
          })),
        }
      );

      if (dispatchRes.ok && dispatchRes.mailSupported !== true) {
        status = 'Error';
        failedCount = targetSubscribers.length;
        deliveryDetails =
          'El Web App de Google Apps Script actual no incluye el módulo de envío de correos. Copie el código actualizado desde Configuración General → Google Sheets y publique una Nueva versión.';
      } else if (dispatchRes.ok) {
        sentCount = dispatchRes.sentCount ?? targetSubscribers.length;
        failedCount = dispatchRes.failedCount ?? 0;
        status =
          sentCount === 0 && failedCount > 0
            ? 'Error'
            : failedCount > 0
              ? 'Parcial'
              : 'Enviada';
        deliveryDetails = dispatchRes.message;

        if (sentCount > 0) {
          const deliveredSet = new Set(targetSubscribers.map((s) => s.id));
          store.newsletterSubscribers = store.newsletterSubscribers.map((s) =>
            deliveredSet.has(s.id) ? { ...s, lastSentAt: nowIso } : s
          );
        }
      } else {
        status = 'Error';
        sentCount = dispatchRes.sentCount ?? 0;
        failedCount = dispatchRes.failedCount ?? targetSubscribers.length;
        deliveryDetails = /permission|MailApp/i.test(dispatchRes.message)
          ? `${dispatchRes.message} — Solución: en Google Apps Script ejecute la función "autorizarEnvioCorreos" para aprobar el permiso de correo y publique una "Nueva versión" (actualizando la URL si creó una nueva implementación), o active GMAIL_USER y GMAIL_APP_PASSWORD en el servidor.`
          : dispatchRes.message;
      }
    }

    const updatedCampaign: NewsletterCampaignRecord = {
      ...campaign,
      recipientCount: targetSubscribers.length,
      sentCount,
      failedCount,
      status,
      deliveryDetails,
      createdAt: nowIso,
      sentBy: actorName,
    };

    const existingIdx = store.newsletterCampaigns.findIndex(
      (c) => c.id === updatedCampaign.id
    );
    if (existingIdx >= 0) {
      store.newsletterCampaigns[existingIdx] = updatedCampaign;
    } else {
      store.newsletterCampaigns = [updatedCampaign, ...store.newsletterCampaigns];
    }

    writeStore(store);
    markStoreHydratedNow();

    return updatedCampaign;
  };

  // Create or save a segmented email campaign draft (or send immediately if mode === 'send')
  app.post(
    '/api/admin/newsletter/campaigns',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const campaignName = sanitizeText(body.campaignName, 160);
      const subject = sanitizeText(body.subject, 200);
      const introText = sanitizeText(body.introText, 2400);
      const ctaLabel = sanitizeText(body.ctaLabel, 80);
      const ctaUrl = sanitizeOptionalCtaUrl(sanitizeText(body.ctaUrl, 500));
      const rawArticleIds = Array.isArray(body.articleIds)
        ? body.articleIds.map((id) => sanitizeText(id, 100)).filter(Boolean)
        : [];
      const includeFullBulletinSubscribers =
        body.includeFullBulletinSubscribers !== false;

      if (!subject) {
        res.status(400).json({
          error: 'Indique el asunto del correo electrónico para la campaña.',
        });
        return;
      }

      const selectedArticles = store.blogPosts.filter((p) =>
        rawArticleIds.includes(p.id)
      );
      if (selectedArticles.length === 0 && !introText) {
        res.status(400).json({
          error: 'Seleccione al menos un artículo del Boletín o redacte un mensaje editorial.',
        });
        return;
      }

      const resolved = resolveCampaignSegmentation({
        subscribers: store.newsletterSubscribers,
        registeredUsers: store.registeredUsers,
        rawSegment: sanitizeText(body.segment, 120),
        rawTargetInterests: body.targetInterests,
        includeFullBulletinSubscribers,
        rawRecipientIds: body.recipientIds,
      });

      const cmpSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
      const draftCampaign: NewsletterCampaignRecord = {
        id: `cmp-${cmpSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        campaignName: campaignName || subject,
        subject,
        introText,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
        articleIds: selectedArticles.map((a) => a.id),
        articleTitles: selectedArticles.map((a) => a.title),
        segment: resolved.segment,
        targetInterests:
          resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
        includeFullBulletinSubscribers,
        recipientIds:
          resolved.segment === 'Selección manual' ? resolved.recipientIds : undefined,
        recipientCount: resolved.targetSubscribers.length,
        sentCount: 0,
        failedCount: 0,
        status: 'Borrador',
        deliveryDetails: `Borrador listo para ${resolved.targetSubscribers.length} suscriptor(es) activos en «${resolved.segmentLabel}».`,
        createdAt: new Date().toISOString(),
        sentBy: authReq.adminStaff?.fullName || 'Equipo Editorial AHEZ',
      };

      store.newsletterCampaigns = [draftCampaign, ...store.newsletterCampaigns];
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildCampaignsSheet([draftCampaign]),
      ]);

      res.status(201).json({
        campaign: draftCampaign,
        newsletterCampaigns: store.newsletterCampaigns,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.put(
    '/api/admin/newsletter/campaigns/:id',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const id = sanitizeText(req.params.id, 100);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const idx = store.newsletterCampaigns.findIndex((c) => c.id === id);

      if (idx === -1) {
        res.status(404).json({ error: 'Campaña no encontrada.' });
        return;
      }

      const existing = store.newsletterCampaigns[idx];
      const campaignName = sanitizeText(body.campaignName, 160) || existing.campaignName;
      const subject = sanitizeText(body.subject, 200) || existing.subject;
      const introText =
        body.introText !== undefined
          ? sanitizeText(body.introText, 2400)
          : existing.introText;
      const ctaLabel =
        body.ctaLabel !== undefined
          ? sanitizeText(body.ctaLabel, 80)
          : existing.ctaLabel || '';
      const ctaUrl =
        body.ctaUrl !== undefined
          ? sanitizeOptionalCtaUrl(sanitizeText(body.ctaUrl, 500))
          : sanitizeOptionalCtaUrl(existing.ctaUrl || '');
      const rawArticleIds = Array.isArray(body.articleIds)
        ? body.articleIds.map((aid) => sanitizeText(aid, 100)).filter(Boolean)
        : existing.articleIds;
      const includeFullBulletinSubscribers =
        body.includeFullBulletinSubscribers !== undefined
          ? body.includeFullBulletinSubscribers !== false
          : existing.includeFullBulletinSubscribers !== false;

      const selectedArticles = store.blogPosts.filter((p) =>
        rawArticleIds.includes(p.id)
      );
      if (selectedArticles.length === 0 && !introText) {
        res.status(400).json({
          error: 'Seleccione al menos un artículo del Boletín o redacte un mensaje editorial.',
        });
        return;
      }

      const resolved = resolveCampaignSegmentation({
        subscribers: store.newsletterSubscribers,
        registeredUsers: store.registeredUsers,
        rawSegment:
          body.segment !== undefined
            ? sanitizeText(body.segment, 120)
            : existing.segment,
        rawTargetInterests:
          body.targetInterests !== undefined
            ? body.targetInterests
            : existing.targetInterests,
        includeFullBulletinSubscribers,
        rawRecipientIds:
          body.recipientIds !== undefined ? body.recipientIds : existing.recipientIds,
      });

      const updated: NewsletterCampaignRecord = {
        ...existing,
        campaignName: campaignName || subject,
        subject,
        introText,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
        articleIds: selectedArticles.map((a) => a.id),
        articleTitles: selectedArticles.map((a) => a.title),
        segment: resolved.segment,
        targetInterests:
          resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
        includeFullBulletinSubscribers,
        recipientIds:
          resolved.segment === 'Selección manual' ? resolved.recipientIds : undefined,
        recipientCount: resolved.targetSubscribers.length,
        status: existing.status === 'Enviada' ? existing.status : 'Borrador',
        deliveryDetails:
          existing.status === 'Enviada'
            ? existing.deliveryDetails
            : `Borrador actualizado para ${resolved.targetSubscribers.length} suscriptor(es) activos en «${resolved.segmentLabel}».`,
        sentBy: authReq.adminStaff?.fullName || existing.sentBy,
      };

      store.newsletterCampaigns[idx] = updated;
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildCampaignsSheet([updated]),
      ]);

      res.json({
        campaign: updated,
        newsletterCampaigns: store.newsletterCampaigns,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.post(
    '/api/admin/newsletter/campaigns/:id/send',
    requireAdminAuth,
    requirePermission('blog', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const id = sanitizeText(req.params.id, 100);
      const existing = store.newsletterCampaigns.find((c) => c.id === id);

      if (!existing) {
        res.status(404).json({ error: 'Campaña no encontrada.' });
        return;
      }

      const resolved = resolveCampaignSegmentation({
        subscribers: store.newsletterSubscribers,
        registeredUsers: store.registeredUsers,
        rawSegment: existing.segment,
        rawTargetInterests: existing.targetInterests,
        includeFullBulletinSubscribers: existing.includeFullBulletinSubscribers !== false,
        rawRecipientIds: existing.recipientIds,
      });

      if (resolved.targetSubscribers.length === 0) {
        res.status(400).json({
          error:
            'No existen suscriptores activos en la segmentación configurada para esta campaña.',
        });
        return;
      }

      const selectedArticles = store.blogPosts.filter((p) =>
        existing.articleIds.includes(p.id)
      );

      const reqOrigin =
        sanitizeOptionalCtaUrl(req.headers.origin) ||
        (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
      const shareUrl = reqOrigin ? `${reqOrigin.replace(/\/+$/, '')}/#boletin` : undefined;

      const sentCampaign = await executeCampaignDispatch({
        store,
        campaign: existing,
        targetSubscribers: resolved.targetSubscribers,
        selectedArticles,
        segmentLabel: resolved.segmentLabel,
        actorName: authReq.adminStaff?.fullName || 'Equipo Editorial AHEZ',
        shareUrl,
      });

      const sheetsToSync: GoogleSheetSyncPayload[] = [
        buildCampaignsSheet([sentCampaign]),
      ];
      if (sentCampaign.sentCount > 0) {
        sheetsToSync.push(buildSubscribersSheet(store.newsletterSubscribers, true));
      }
      const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

      res.json({
        campaign: sentCampaign,
        newsletterCampaigns: store.newsletterCampaigns,
        newsletterSubscribers: store.newsletterSubscribers,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.delete(
    '/api/admin/newsletter/campaigns/:id',
    requireAdminAuth,
    requirePermission('blog', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const id = sanitizeText(req.params.id, 100);
      const target = store.newsletterCampaigns.find((c) => c.id === id);

      if (!target) {
        res.status(404).json({ error: 'Campaña no encontrada.' });
        return;
      }

      store.newsletterCampaigns = store.newsletterCampaigns.filter((c) => c.id !== id);
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Campanas',
        'ID_Campana',
        [id]
      );

      res.json({
        newsletterCampaigns: store.newsletterCampaigns,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.post(
    '/api/admin/newsletter/send',
    requireAdminAuth,
    requirePermission('blog', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const campaignId = sanitizeText(body.campaignId, 100);
      const campaignName = sanitizeText(body.campaignName, 160);
      const subject = sanitizeText(body.subject, 200);
      const introText = sanitizeText(body.introText, 2400);
      const ctaLabel = sanitizeText(body.ctaLabel, 80);
      const ctaUrl = sanitizeOptionalCtaUrl(sanitizeText(body.ctaUrl, 500));
      const rawArticleIds = Array.isArray(body.articleIds)
        ? body.articleIds.map((id) => sanitizeText(id, 100)).filter(Boolean)
        : [];
      const includeFullBulletinSubscribers =
        body.includeFullBulletinSubscribers !== false;

      if (!subject) {
        res.status(400).json({
          error: 'Indique el asunto del correo electrónico para enviar el Boletín.',
        });
        return;
      }

      const selectedArticles = store.blogPosts.filter((p) =>
        rawArticleIds.includes(p.id)
      );
      if (selectedArticles.length === 0 && !introText) {
        res.status(400).json({
          error: 'Seleccione al menos un artículo del Boletín o redacte un mensaje editorial.',
        });
        return;
      }

      const resolved = resolveCampaignSegmentation({
        subscribers: store.newsletterSubscribers,
        registeredUsers: store.registeredUsers,
        rawSegment: sanitizeText(body.segment, 120),
        rawTargetInterests: body.targetInterests,
        includeFullBulletinSubscribers,
        rawRecipientIds: body.recipientIds,
      });

      if (resolved.targetSubscribers.length === 0) {
        res.status(400).json({
          error:
            'No existen suscriptores activos en el segmento seleccionado para realizar el envío.',
        });
        return;
      }

      const sendCmpSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
      const baseCampaign: NewsletterCampaignRecord = {
        id:
          campaignId && store.newsletterCampaigns.some((c) => c.id === campaignId)
            ? campaignId
            : `cmp-${sendCmpSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        campaignName: campaignName || subject,
        subject,
        introText,
        ctaLabel: ctaLabel || undefined,
        ctaUrl: ctaUrl || undefined,
        articleIds: selectedArticles.map((a) => a.id),
        articleTitles: selectedArticles.map((a) => a.title),
        segment: resolved.segment,
        targetInterests:
          resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
        includeFullBulletinSubscribers,
        recipientIds:
          resolved.segment === 'Selección manual' ? resolved.recipientIds : undefined,
        recipientCount: resolved.targetSubscribers.length,
        sentCount: 0,
        failedCount: 0,
        status: 'Borrador',
        deliveryDetails: '',
        createdAt: new Date().toISOString(),
        sentBy: authReq.adminStaff?.fullName || 'Equipo Editorial AHEZ',
      };

      const reqOrigin =
        sanitizeOptionalCtaUrl(req.headers.origin) ||
        (req.get('host') ? `${req.protocol}://${req.get('host')}` : '');
      const shareUrl = reqOrigin ? `${reqOrigin.replace(/\/+$/, '')}/#boletin` : undefined;

      const campaign = await executeCampaignDispatch({
        store,
        campaign: baseCampaign,
        targetSubscribers: resolved.targetSubscribers,
        selectedArticles,
        segmentLabel: resolved.segmentLabel,
        actorName: authReq.adminStaff?.fullName || 'Equipo Editorial AHEZ',
        shareUrl,
      });

      const sheetsToSync: GoogleSheetSyncPayload[] = [
        buildCampaignsSheet([campaign]),
      ];
      if (campaign.sentCount > 0) {
        sheetsToSync.push(buildSubscribersSheet(store.newsletterSubscribers, true));
      }
      const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

      res.status(201).json({
        campaign,
        newsletterCampaigns: store.newsletterCampaigns,
        newsletterSubscribers: store.newsletterSubscribers,
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.post('/api/admin/newsletter/test', requireAdminAuth, async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
    const isSuper = Boolean(
      authReq.adminStaff?.isProtected || authReq.adminStaff?.roleId === 'role-superadmin'
    );
    const canTest =
      isSuper ||
      Boolean(profile.permissions.blog?.approveManage) ||
      Boolean(profile.permissions.config?.approveManage);

    if (!canTest) {
      res.status(403).json({
        error: 'Su perfil actual no tiene permisos para probar el envío de correos.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const directStatus = getDirectMailConfigStatus();
    const parseValidEmail = (raw: unknown): string => {
      const candidate = sanitizeText(raw, 160).toLowerCase();
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate) ? candidate : '';
    };
    const targetEmail =
      parseValidEmail(body.testEmail) ||
      parseValidEmail(authReq.adminStaff?.email) ||
      parseValidEmail(directStatus.senderEmail) ||
      parseValidEmail(store.systemConfig.email);

    if (!targetEmail) {
      res.status(400).json({
        error: 'Indique una dirección de correo válida para recibir la prueba.',
      });
      return;
    }

    if (directStatus.configured) {
      const result = await sendTestEmailViaDirectSmtp({
        recipientEmail: targetEmail,
        senderName: store.systemConfig.institutionName,
      });
      res.status(result.ok ? 200 : 400).json({
        ok: result.ok,
        mode: 'smtp',
        mailTransport: directStatus,
        message: result.message,
      });
      return;
    }

    if (!store.googleSheets.webhookUrl) {
      res.status(400).json({
        ok: false,
        mode: 'none',
        mailTransport: directStatus,
        error:
          'No hay un método de envío configurado. Configure la URL de Google Apps Script o las variables GMAIL_USER / GMAIL_APP_PASSWORD en el servidor.',
      });
      return;
    }

    const scriptRes = await testNewsletterViaGoogleAppsScript(
      store.googleSheets.webhookUrl,
      {
        testEmail: targetEmail,
        senderName: store.systemConfig.institutionName,
      }
    );

    if (!scriptRes.ok) {
      res.status(400).json({
        ok: false,
        mode: 'apps_script',
        mailTransport: directStatus,
        error: scriptRes.message,
      });
      return;
    }

    if (scriptRes.mailSupported !== true) {
      res.status(400).json({
        ok: false,
        mode: 'apps_script',
        mailTransport: directStatus,
        error:
          'El script actual en esa URL no tiene la versión actualizada con pruebas de correo. Copie el script actualizado, ejecute "autorizarEnvioCorreos" y publique una Nueva versión.',
      });
      return;
    }

    res.json({
      ok: true,
      mode: 'apps_script',
      mailTransport: directStatus,
      message: scriptRes.message,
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
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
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

      const canonicalizeConfigOption = (
        value: string,
        configuredList?: string[]
      ): string => {
        const trimmed = value.trim();
        if (!trimmed || !configuredList || configuredList.length === 0) {
          return trimmed;
        }
        const norm = (v: string) =>
          v
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ');
        const target = norm(trimmed);
        return configuredList.find((opt) => norm(opt) === target) || trimmed;
      };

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

        const requestedInstitution = canonicalizeConfigOption(
          sanitizeText(raw.institution, 120),
          store.systemConfig.inventoryInstitutions
        );
        if (
          !profile.hasGlobalInstitutionAccess &&
          requestedInstitution &&
          !matchesStaffInstitution(
            requestedInstitution,
            profile.institution,
            false
          )
        ) {
          skippedCount += 1;
          rowErrors.push(
            `${rowLabel}: institución «${requestedInstitution}» fuera de su alcance (${profile.institution}).`
          );
          continue;
        }
        const resolvedInstitution = profile.hasGlobalInstitutionAccess
          ? requestedInstitution || DEFAULT_INSTITUTION
          : profile.institution;

        const rawClassText = sanitizeText(raw.recordClass, 80);
        const rawClassNormalized = rawClassText
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const baseClass: InventoryClassType = !rawClassText
          ? store.systemConfig.inventoryClasses?.[0] || 'Colección'
          : rawClassNormalized === 'fondo documental'
            ? 'Fondo Documental'
            : rawClassNormalized === 'coleccion'
              ? 'Colección'
              : rawClassText;
        const recordClass = canonicalizeConfigOption(
          baseClass,
          store.systemConfig.inventoryClasses
        );
        const requestedCollection = canonicalizeConfigOption(
          sanitizeText(raw.collection, 140),
          store.systemConfig.inventoryCollections
        );

        let registroId = sanitizeText(raw.registroId, 60);
        if (!registroId) {
          registroId = generateInventoryRegistroId(
            resolvedInstitution,
            [...nextInventory, ...createdRecords],
            year,
            store.systemConfig.institutionSiglas
          );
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
          if (
            !matchesStaffInstitution(
              existing.institution,
              profile.institution,
              profile.hasGlobalInstitutionAccess
            )
          ) {
            skippedCount += 1;
            rowErrors.push(
              `${rowLabel} (${registroId}): pertenece a otra institución y no puede actualizarse desde esta cuenta.`
            );
            continue;
          }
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
            institution: profile.hasGlobalInstitutionAccess
              ? requestedInstitution || existing.institution || DEFAULT_INSTITUTION
              : profile.institution,
            title,
            subtitle: sanitizeText(raw.subtitle, 280),
            edition: sanitizeText(raw.edition, 120),
            collection:
              requestedCollection ||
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
          updatedRecord.qrPayload = buildInventoryQrPayload(
            updatedRecord,
            store.systemConfig.institutionSiglas
          );
          nextInventory[existingIndex] = updatedRecord;
          updatedRecords.push(updatedRecord);
          updatedCount += 1;
          continue;
        }

        const invSiglas = getInstitutionSiglas(
          resolvedInstitution,
          store.systemConfig.institutionSiglas
        );
        const newRecord: InventoryRecord = {
          id: `inv-${invSiglas.toLowerCase()}-${crypto.randomUUID()}`,
          registroId,
          registrationDate,
          analyst:
            sanitizeText(raw.analyst, 120) ||
            authReq.adminStaff?.fullName ||
            'Analista de Catalogación',
          recordClass,
          institution: resolvedInstitution,
          title,
          subtitle: sanitizeText(raw.subtitle, 280),
          edition: sanitizeText(raw.edition, 120),
          collection:
            requestedCollection ||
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
        newRecord.qrPayload = buildInventoryQrPayload(
          newRecord,
          store.systemConfig.institutionSiglas
        );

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
              buildInventorySheet(
                changedRecords,
                false,
                store.systemConfig.institutionSiglas
              ),
            ])
          : { synced: false, message: 'Sin registros nuevos o actualizados para sincronizar.' };

      res.status(201).json({
        createdCount: createdRecords.length,
        updatedCount,
        skippedCount,
        errors: rowErrors.slice(0, 20),
        inventory: filterInventoryForProfile(store.inventory, profile),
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
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const body = (req.body ?? {}) as Record<string, unknown>;

      const title = sanitizeText(body.title, 260);
      const topographicSignature = sanitizeText(body.topographicSignature, 100);
      const recordClass = sanitizeText(body.recordClass, 80) as InventoryClassType;
      const requestedInstitution = sanitizeText(body.institution, 120);

      if (!title || !topographicSignature) {
        res.status(400).json({
          error: 'Ingrese al menos el Título y la Signatura Topográfica del ejemplar.',
        });
        return;
      }

      if (!recordClass) {
        res.status(400).json({
          error: 'Seleccione una clase válida para el registro.',
        });
        return;
      }

      if (
        !profile.hasGlobalInstitutionAccess &&
        requestedInstitution &&
        requestedInstitution.toLowerCase() !== profile.institution.toLowerCase()
      ) {
        res.status(403).json({
          error: `Su cuenta solo puede registrar ejemplares para ${profile.institution}.`,
        });
        return;
      }

      const institution = profile.hasGlobalInstitutionAccess
        ? requestedInstitution || DEFAULT_INSTITUTION
        : profile.institution;

      let registroId = sanitizeText(body.registroId, 60);
      if (!registroId) {
        registroId = generateInventoryRegistroId(
          institution,
          store.inventory,
          new Date().getFullYear(),
          store.systemConfig.institutionSiglas
        );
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

      const invSiglas = getInstitutionSiglas(
        institution,
        store.systemConfig.institutionSiglas
      );
      const newRecord: InventoryRecord = {
        id: `inv-${invSiglas.toLowerCase()}-${crypto.randomUUID()}`,
        registroId,
        registrationDate,
        analyst:
          sanitizeText(body.analyst, 120) ||
          authReq.adminStaff?.fullName ||
          'Analista de Catalogación',
        recordClass,
        institution,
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
      newRecord.qrPayload = buildInventoryQrPayload(
        newRecord,
        store.systemConfig.institutionSiglas
      );

      store.inventory = [newRecord, ...store.inventory];
      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildInventorySheet([newRecord], false, store.systemConfig.institutionSiglas),
      ]);
      res.status(201).json({
        record: newRecord,
        inventory: filterInventoryForProfile(store.inventory, profile),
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
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const id = sanitizeText(req.params.id, 100);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const idx = store.inventory.findIndex((item) => item.id === id);

      if (idx === -1) {
        res.status(404).json({ error: 'Registro de inventario no encontrado.' });
        return;
      }

      const existing = store.inventory[idx];
      if (
        !matchesStaffInstitution(
          existing.institution,
          profile.institution,
          profile.hasGlobalInstitutionAccess
        )
      ) {
        res.status(403).json({
          error: `No tiene permisos para editar registros de ${existing.institution || DEFAULT_INSTITUTION}.`,
        });
        return;
      }

      if (
        !profile.hasGlobalInstitutionAccess &&
        body.institution !== undefined &&
        sanitizeText(body.institution, 120).toLowerCase() !==
          profile.institution.toLowerCase()
      ) {
        res.status(403).json({
          error: `No puede reasignar este registro fuera de ${profile.institution}.`,
        });
        return;
      }

      const title =
        body.title !== undefined ? sanitizeText(body.title, 260) : existing.title;
      const topographicSignature =
        body.topographicSignature !== undefined
          ? sanitizeText(body.topographicSignature, 100)
          : existing.topographicSignature;
      const recordClass = (
        body.recordClass !== undefined
          ? sanitizeText(body.recordClass, 80)
          : existing.recordClass
      ) as InventoryClassType;

      if (!title || !topographicSignature) {
        res.status(400).json({
          error: 'El Título y la Signatura Topográfica son obligatorios.',
        });
        return;
      }

      if (!recordClass) {
        res.status(400).json({
          error: 'Seleccione una clase válida para el registro.',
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
        institution: profile.hasGlobalInstitutionAccess
          ? body.institution !== undefined
            ? sanitizeText(body.institution, 120) || existing.institution || DEFAULT_INSTITUTION
            : existing.institution || DEFAULT_INSTITUTION
          : profile.institution,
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
      updated.qrPayload = buildInventoryQrPayload(
        updated,
        store.systemConfig.institutionSiglas
      );

      const previousRegistroId = existing.registroId;
      store.inventory[idx] = updated;
      writeStore(store);
      markStoreHydratedNow();
      if (previousRegistroId !== updated.registroId) {
        await deleteSheetRowsIfAutoEnabled(store, 'Inventario', 'ID_Registro', [
          previousRegistroId,
        ]);
      }
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildInventorySheet([updated], false, store.systemConfig.institutionSiglas),
      ]);
      res.json({
        record: updated,
        inventory: filterInventoryForProfile(store.inventory, profile),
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
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const id = sanitizeText(req.params.id, 100);
      const target = store.inventory.find((item) => item.id === id);
      if (!target) {
        res.status(404).json({ error: 'Registro de inventario no encontrado.' });
        return;
      }
      if (
        !matchesStaffInstitution(
          target.institution,
          profile.institution,
          profile.hasGlobalInstitutionAccess
        )
      ) {
        res.status(403).json({
          error: `No tiene permisos para eliminar registros de ${target.institution || DEFAULT_INSTITUTION}.`,
        });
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
        inventory: filterInventoryForProfile(store.inventory, profile),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.post(
    '/api/admin/inventory/bulk-delete',
    requireAdminAuth,
    requirePermission('inventory', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const body = (req.body ?? {}) as { ids?: unknown };
      const rawIds = Array.isArray(body.ids) ? body.ids : [];

      const sanitizedIds = Array.from(
        new Set(
          rawIds
            .map((raw) => sanitizeText(raw, 100))
            .filter(Boolean)
        )
      );

      if (sanitizedIds.length === 0) {
        res.status(400).json({
          error: 'Seleccione al menos un registro del inventario para eliminar.',
        });
        return;
      }

      if (sanitizedIds.length > 500) {
        res.status(400).json({
          error: 'Solo se pueden eliminar hasta 500 registros por lote.',
        });
        return;
      }

      const idSet = new Set(sanitizedIds);
      const targets = store.inventory.filter((item) => idSet.has(item.id));
      if (targets.length === 0) {
        res.status(404).json({
          error: 'No se encontraron los registros seleccionados en el inventario.',
        });
        return;
      }

      if (
        !profile.hasGlobalInstitutionAccess &&
        targets.some(
          (item) => !matchesStaffInstitution(item.institution, profile.institution, false)
        )
      ) {
        res.status(403).json({
          error: `No tiene permisos para eliminar registros ajenos a ${profile.institution}.`,
        });
        return;
      }

      store.inventory = store.inventory.filter((item) => !idSet.has(item.id));
      writeStore(store);
      markStoreHydratedNow();

      const sheetsSync = await deleteSheetRowsIfAutoEnabled(
        store,
        'Inventario',
        'ID_Registro',
        targets.map((item) => item.registroId)
      );

      res.json({
        deletedCount: targets.length,
        inventory: filterInventoryForProfile(store.inventory, profile),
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
    const authReq = req as AuthenticatedRequest;
    const staffProfile = resolveStaffSessionProfile(store, authReq.adminStaff!);
    const body = req.body as Record<string, unknown>;
    const cedula = sanitizeText(body.cedula, 40);
    const firstName = sanitizeText(body.firstName, 80);
    const lastName = sanitizeText(body.lastName, 80);
    const phone = sanitizeText(body.phone, 40);
    const email = sanitizeText(body.email, 140);
    const municipality = sanitizeText(body.municipality, 80);
    const parish = sanitizeText(body.parish, 80);
    const profile = sanitizeText(body.profile, 60) as UserProfileType;
    const requestedInstitution = sanitizeText(body.institution, 120);
    const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';
    const userInstitution = staffProfile.hasGlobalInstitutionAccess
      ? requestedInstitution || DEFAULT_INSTITUTION
      : staffProfile.institution;

    if (!cedula || !firstName || !lastName || !email || !municipality || !parish) {
      res.status(400).json({ error: 'Complete todos los campos del perfil de usuario.' });
      return;
    }
    if (!ALLOWED_USER_PROFILES.has(profile)) {
      res.status(400).json({ error: 'Perfil de usuario inválido.' });
      return;
    }
    if (rawPassword && (rawPassword.length < 4 || rawPassword.length > 128)) {
      res.status(400).json({
        error: 'La contraseña asignada debe tener entre 4 y 128 caracteres.',
      });
      return;
    }
    if (findRegisteredUserByCedula(store.registeredUsers, cedula)) {
      res.status(409).json({ error: 'Ya existe un investigador registrado con esa cédula.' });
      return;
    }

    const passwordCreds = rawPassword ? createSaltedPasswordHash(rawPassword) : null;

    const newUser: RegisteredUser = {
      id: generateRegisteredUserId(
        userInstitution,
        store.registeredUsers,
        new Date().getFullYear(),
        store.systemConfig.institutionSiglas
      ),
      cedula,
      normalizedCedula: normalizeCedula(cedula),
      firstName,
      lastName,
      phone,
      email,
      municipality,
      parish,
      profile,
      institution: userInstitution,
      ...(passwordCreds
        ? { passwordSalt: passwordCreds.salt, passwordHash: passwordCreds.hash }
        : {}),
      createdAt: new Date().toISOString(),
    };

    store.registeredUsers = [newUser, ...store.registeredUsers];
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildUsersSheet([newUser]),
    ]);
    res.status(201).json({
      user: sanitizeRegisteredUserForClient(newUser),
      registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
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
    if (body.institution !== undefined) {
      const nextInst = sanitizeText(body.institution, 120);
      if (nextInst) {
        user.institution = nextInst;
        user.id = replaceCodeInstitutionSiglas(
          user.id,
          'USR',
          nextInst,
          store.systemConfig.institutionSiglas
        );
      }
    }
    if (body.profile !== undefined) {
      const nextProfile = sanitizeText(body.profile, 60) as UserProfileType;
      if (!ALLOWED_USER_PROFILES.has(nextProfile)) {
        res.status(400).json({ error: 'Perfil de usuario inválido.' });
        return;
      }
      user.profile = nextProfile;
    }
    if (body.password !== undefined) {
      const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';
      if (rawPassword.length < 4 || rawPassword.length > 128) {
        res.status(400).json({
          error: 'La contraseña asignada debe tener entre 4 y 128 caracteres.',
        });
        return;
      }
      const passwordCreds = createSaltedPasswordHash(rawPassword);
      user.passwordSalt = passwordCreds.salt;
      user.passwordHash = passwordCreds.hash;
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      buildUsersSheet([user]),
    ]);
    res.json({
      user: sanitizeRegisteredUserForClient(user),
      registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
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
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      if (!profile.hasGlobalInstitutionAccess) {
        res.status(403).json({
          error:
            'Solo los perfiles rectores con alcance en todas las instituciones pueden modificar la matriz global de roles.',
        });
        return;
      }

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
        const institutionScope: 'assigned' | 'all' =
          r.institutionScope === 'all' ? 'all' : 'assigned';

        sanitizedRoles.push({
          id,
          name,
          description: sanitizeText(r.description, 240),
          isSystemDefault: Boolean(r.isSystemDefault),
          isProtected: false,
          institutionScope,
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
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const body = req.body as Record<string, unknown>;
      const fullName = sanitizeText(body.fullName, 120);
      const cedula = sanitizeText(body.cedula, 40);
      const email = sanitizeText(body.email, 140).toLowerCase();
      const department = sanitizeText(body.department, 120);
      const requestedInstitution = sanitizeText(body.institution, 120);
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
      const targetRole = store.roles.find((r) => r.id === roleId);
      if (!targetRole) {
        res.status(400).json({ error: 'El rol asignado no existe.' });
        return;
      }
      if (!profile.hasGlobalInstitutionAccess) {
        if (
          targetRole.id === 'role-superadmin' ||
          targetRole.institutionScope === 'all'
        ) {
          res.status(403).json({
            error:
              'No posee permisos para asignar roles globales o de ente rector.',
          });
          return;
        }
        if (
          requestedInstitution &&
          requestedInstitution.toLowerCase() !== profile.institution.toLowerCase()
        ) {
          res.status(403).json({
            error: `Solo puede registrar funcionarios para su institución (${profile.institution}).`,
          });
          return;
        }
      }

      const institution = profile.hasGlobalInstitutionAccess
        ? requestedInstitution ||
          (targetRole.institutionScope === 'all'
            ? ALL_INSTITUTIONS_VALUE
            : DEFAULT_INSTITUTION)
        : profile.institution;

      if (rawPassword && (rawPassword.length < 4 || rawPassword.length > 128)) {
        res.status(400).json({
          error: 'La contraseña asignada debe tener entre 4 y 128 caracteres.',
        });
        return;
      }

      const passwordCreds = rawPassword ? createSaltedPasswordHash(rawPassword) : null;
      const salt = passwordCreds?.salt;
      const hash = passwordCreds?.hash;

      const staffCode = generateStaffCode(
        institution,
        store.staffAccounts,
        new Date().getFullYear(),
        store.systemConfig.institutionSiglas
      );
      const staff: StaffAccount = {
        id: staffCode,
        staffCode,
        fullName,
        cedula,
        email,
        department,
        institution,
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
        staffAccounts: filterStaffForProfile(store.staffAccounts, profile),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.patch(
    '/api/admin/staff/:id',
    requireAdminAuth,
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const isSuper = Boolean(
        authReq.adminStaff?.isProtected || authReq.adminStaff?.roleId === 'role-superadmin'
      );
      const canCreateEdit = isSuper || Boolean(profile.permissions.users?.createEdit);
      const canApproveManage =
        isSuper || Boolean(profile.permissions.users?.approveManage);

      if (!canCreateEdit && !canApproveManage) {
        res.status(403).json({
          error: 'No posee permisos para modificar cuentas de personal.',
        });
        return;
      }

      const id = sanitizeText(req.params.id, 100);
      const body = req.body as Record<string, unknown>;
      const target = store.staffAccounts.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Cuenta de personal no encontrada.' });
        return;
      }

      if (
        !matchesStaffInstitution(
          target.institution,
          profile.institution,
          profile.hasGlobalInstitutionAccess
        )
      ) {
        res.status(403).json({
          error: `No puede modificar cuentas de personal de otra institución (${target.institution || DEFAULT_INSTITUTION}).`,
        });
        return;
      }

      if (
        (body.roleId !== undefined ||
          body.institution !== undefined ||
          body.status !== undefined) &&
        !canApproveManage
      ) {
        res.status(403).json({
          error: 'Requiere permiso «Aprobar / Gestionar» para cambiar rol, estado o institución.',
        });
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
          body.status === 'Suspendido' ||
          (body.institution !== undefined &&
            sanitizeText(body.institution, 120) !== ALL_INSTITUTIONS_VALUE)
        ) {
          res.status(403).json({
            error:
              'La cuenta del Superadministrador principal está protegida y mantiene acceso global permanente.',
          });
          return;
        }
        if (
          body.password !== undefined &&
          authReq.adminStaff?.id !== target.id &&
          !authReq.adminStaff?.isProtected
        ) {
          res.status(403).json({
            error:
              'Solo el Superadministrador titular puede modificar su propia contraseña.',
          });
          return;
        }
      }

      if (body.roleId !== undefined) {
        const nextRole = sanitizeText(body.roleId, 60);
        const matchedNextRole = store.roles.find((r) => r.id === nextRole);
        if (!matchedNextRole) {
          res.status(400).json({ error: 'Rol inválido.' });
          return;
        }
        if (
          !profile.hasGlobalInstitutionAccess &&
          (matchedNextRole.id === 'role-superadmin' ||
            matchedNextRole.institutionScope === 'all')
        ) {
          res.status(403).json({
            error: 'No posee permisos para asignar roles de alcance global.',
          });
          return;
        }
        target.roleId = nextRole;
      }
      if (body.institution !== undefined && !isProtectedTarget) {
        const nextInst = sanitizeText(body.institution, 120);
        if (!nextInst) {
          res.status(400).json({ error: 'Indique una institución válida.' });
          return;
        }
        if (
          !profile.hasGlobalInstitutionAccess &&
          nextInst.toLowerCase() !== profile.institution.toLowerCase()
        ) {
          res.status(403).json({
            error: `Solo puede asignar cuentas a ${profile.institution}.`,
          });
          return;
        }
        target.institution = nextInst;
        target.staffCode = replaceCodeInstitutionSiglas(
          target.staffCode ||
            generateStaffCode(
              nextInst,
              store.staffAccounts,
              new Date().getFullYear(),
              store.systemConfig.institutionSiglas
            ),
          'STF',
          nextInst,
          store.systemConfig.institutionSiglas
        );
      }
      if (body.status === 'Activo' || body.status === 'Suspendido') {
        target.status = body.status;
      }
      if (body.department !== undefined) {
        target.department = sanitizeText(body.department, 120) || target.department;
      }
      if (body.password !== undefined) {
        const rawPassword = typeof body.password === 'string' ? body.password.trim() : '';
        if (rawPassword.length < 4 || rawPassword.length > 128) {
          res.status(400).json({
            error: 'La contraseña asignada debe tener entre 4 y 128 caracteres.',
          });
          return;
        }
        const passwordCreds = createSaltedPasswordHash(rawPassword);
        target.passwordSalt = passwordCreds.salt;
        target.passwordHash = passwordCreds.hash;
      }

      writeStore(store);
      markStoreHydratedNow();
      const sheetsSync = await syncSheetsIfAutoEnabled(store, [
        buildStaffSheet([target], store.roles),
      ]);
      res.json({
        staff: sanitizeStaffForClient(target),
        staffAccounts: filterStaffForProfile(store.staffAccounts, profile),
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
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const id = sanitizeText(req.params.id, 100);
      const target = store.staffAccounts.find((s) => s.id === id);

      if (!target) {
        res.status(404).json({ error: 'Cuenta de personal no encontrada.' });
        return;
      }

      if (
        !matchesStaffInstitution(
          target.institution,
          profile.institution,
          profile.hasGlobalInstitutionAccess
        )
      ) {
        res.status(403).json({
          error: `No puede eliminar cuentas pertenecientes a ${target.institution || DEFAULT_INSTITUTION}.`,
        });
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
        staffAccounts: filterStaffForProfile(store.staffAccounts, profile),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  return app;
}
