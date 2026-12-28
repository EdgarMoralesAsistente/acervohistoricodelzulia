import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  buildBlogSheet,
  buildCampaignsSheet,
  buildConfigSheet,
  buildGuidedToursSheet,
  buildHeritageReportsSheet,
  buildInventorySheet,
  buildLoansSheet,
  buildPressCampaignsSheet,
  buildPressSheet,
  buildReservationsSheet,
  buildRolesSheet,
  buildStaffSheet,
  buildSubscribersSheet,
  buildTemplatesSheet,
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
  sendSingleEmailViaDirectSmtp,
  sendTestEmailViaDirectSmtp,
} from './mailer.ts';
import {
  buildCustomReservationEmail,
  buildReservationConfirmationEmail,
} from './reservationEmail.ts';
import {
  buildCustomGuidedTourEmail,
  buildGuidedTourConfirmationEmail,
} from './guidedTourEmail.ts';
import {
  buildHeritageReportEmail,
  generateHeritageNarrativeWithGemini,
  generateReportExecutiveSummaryWithGemini,
} from './heritageReportService.ts';
import {
  generateGuidedTourCode,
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
  appendRowsToExternalSheet,
  deleteExternalSheetRow,
  getExternalGazettesAnalytics,
  invalidateExternalSheetCache,
  searchExternalGazettes,
  testExternalSheetSource,
  updateExternalSheetRow,
  validateExternalSheetSourceUrl,
} from './externalSheets.ts';
import {
  ALL_INSTITUTIONS_VALUE,
  createFullAccessPermissions,
  createSaltedPasswordHash,
  createSuperAdminRole,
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
  hashPasswordWithSalt,
} from './seedData.ts';
import {
  buildInventoryQrPayload,
  computeDayAvailability,
  ensureAvailabilityHydratedFromSheets,
  ensureConfigOnlyHydratedFromSheets,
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
  EmailCampaignBlock,
  EmailCampaignBlockType,
  ExternalSheetSchemaType,
  ExternalSheetSourceConfig,
  GuidedTourEducationLevel,
  GuidedTourOriginType,
  GuidedTourRecord,
  GuidedTourStatus,
  GuidedTourVisitorType,
  InventoryAccessibilityOption,
  InventoryClassType,
  InventoryRecord,
  LoanItemConditionStatus,
  LoanItemRecord,
  LoanStatus,
  HeritageReportRecord,
  HeritageReportSource,
  HeritageReportSourceType,
  HeritageReportStatus,
  MessageTemplate,
  MessageTemplateChannel,
  ModulePermissionSet,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  NewsletterSubscriberSource,
  NewsletterSubscriberStatus,
  PermissionModuleKey,
  PublicExternalGazetteSource,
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

function getConfiguredPressCategories(store: ArchiveStoreState): string[] {
  return store.systemConfig.pressCategories &&
    store.systemConfig.pressCategories.length > 0
    ? store.systemConfig.pressCategories
    : [...DEFAULT_PRESS_CATEGORIES];
}

function getConfiguredPressAuthors(store: ArchiveStoreState): string[] {
  return store.systemConfig.pressAuthors &&
    store.systemConfig.pressAuthors.length > 0
    ? store.systemConfig.pressAuthors
    : [...DEFAULT_PRESS_AUTHORS];
}

function getConfiguredArchiveNetwork(store: ArchiveStoreState): ArchiveNetworkMember[] {
  return store.systemConfig.archiveNetwork &&
    store.systemConfig.archiveNetwork.length > 0
    ? store.systemConfig.archiveNetwork
    : DEFAULT_ARCHIVE_NETWORK.map((item) => ({ ...item }));
}

function getConfiguredExternalGazetteSources(
  store: ArchiveStoreState
): ExternalSheetSourceConfig[] {
  return Array.isArray(store.systemConfig.externalGazetteSources) &&
    store.systemConfig.externalGazetteSources.length > 0
    ? store.systemConfig.externalGazetteSources
    : DEFAULT_EXTERNAL_GAZETTE_SOURCES.map((item) => ({ ...item }));
}

function toPublicExternalGazetteSources(
  sources: ExternalSheetSourceConfig[]
): PublicExternalGazetteSource[] {
  return sources.map((src) => ({
    id: src.id,
    name: src.name,
    schemaType: src.schemaType,
    sheetName: src.sheetName,
    institution: src.institution || DEFAULT_INSTITUTION,
    enabledInPublicCatalog: src.enabledInPublicCatalog !== false,
    configured: Boolean(src.sourceUrl && src.sourceUrl.trim()),
    description: src.description,
    lastRowCount: src.lastRowCount,
    lastStatus: src.lastStatus,
  }));
}

function sanitizeExternalGazetteSourcesList(raw: unknown): {
  list: ExternalSheetSourceConfig[];
  error?: string;
} {
  if (!Array.isArray(raw)) {
    return { list: [] };
  }
  const list: ExternalSheetSourceConfig[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const rec = (raw[i] ?? {}) as Record<string, unknown>;
    const name = sanitizeText(rec.name, 120);
    if (!name) continue;
    let id = sanitizeText(rec.id, 80) || `ext-sheet-${Date.now()}-${i + 1}`;
    if (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);

    const schemaType: ExternalSheetSchemaType =
      rec.schemaType === 'decrees' ||
      rec.schemaType === 'naturalizations' ||
      rec.schemaType === 'scientific_articles' ||
      rec.schemaType === 'generic'
        ? rec.schemaType
        : 'generic';

    const rawUrl = sanitizeText(rec.sourceUrl, 600);
    if (rawUrl) {
      const checked = validateExternalSheetSourceUrl(rawUrl);
      if (!checked.valid) {
        return {
          list: [],
          error: `En «${name}»: ${checked.error || 'URL de Google Sheets inválida.'}`,
        };
      }
    }

    const rowCount =
      typeof rec.lastRowCount === 'number' && Number.isFinite(rec.lastRowCount)
        ? Math.max(0, Math.floor(rec.lastRowCount))
        : undefined;

    list.push({
      id,
      name,
      schemaType,
      sourceUrl: rawUrl,
      sheetName: sanitizeText(rec.sheetName, 120),
      institution: sanitizeText(rec.institution, 120) || DEFAULT_INSTITUTION,
      enabledInPublicCatalog: rec.enabledInPublicCatalog !== false,
      ...(sanitizeText(rec.description, 320)
        ? { description: sanitizeText(rec.description, 320) }
        : {}),
      ...(sanitizeText(rec.lastTestedAt, 60)
        ? { lastTestedAt: sanitizeText(rec.lastTestedAt, 60) }
        : {}),
      ...(sanitizeText(rec.lastStatus, 200)
        ? { lastStatus: sanitizeText(rec.lastStatus, 200) }
        : {}),
      ...(rowCount !== undefined ? { lastRowCount: rowCount } : {}),
    });
    if (list.length >= 30) break;
  }
  return { list };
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
  'guidedTours',
  'loans',
  'inventory',
  'gazettes',
  'scientificArticles',
  'reports',
  'heritageReports',
  'blog',
  'press',
  'users',
  'templates',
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

function sanitizeAccessibilityOptionsList(
  raw: unknown
): InventoryAccessibilityOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: InventoryAccessibilityOption[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const rec = (raw[i] ?? {}) as Record<string, unknown>;
    const name = sanitizeText(rec.name, 80);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const id = sanitizeText(rec.id, 80) || `acc-${Date.now()}-${i + 1}`;
    const description = sanitizeText(rec.description, 320);
    cleaned.push({ id, name, description });
    if (cleaned.length >= 60) break;
  }
  return cleaned;
}

const ALLOWED_NEWSLETTER_INTERESTS = new Set<NewsletterInterestArea>([
  'Blog completo (artículos, noticias y eventos)',
  'Artículos de investigación histórica',
  'Noticias y nuevas catalogaciones',
  'Agenda de eventos y coloquios',
]);

function normalizeNewsletterInterestInput(raw: string): NewsletterInterestArea | string {
  if (raw === 'Boletín completo (artículos, noticias y eventos)') {
    return 'Blog completo (artículos, noticias y eventos)';
  }
  return raw;
}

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
  unsubscribeUrl?: string;
  subject: string;
  introText: string;
  blocks?: EmailCampaignBlock[];
  segmentLabel?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  isBirthdayCampaign?: boolean;
  campaignKind?: 'blog' | 'press';
  articles: BlogArticleRecord[];
}): { htmlBody: string; textBody: string } {
  const isPressKind = params.campaignKind === 'press';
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
  const safeUnsubscribeUrl = sanitizeOptionalCtaUrl(params.unsubscribeUrl);

  const resolvedShareUrl =
    safeCtaUrl ||
    sanitizeOptionalCtaUrl(params.shareUrl) ||
    sanitizeOptionalCtaUrl(process.env.APP_URL) ||
    `https://acervohistoricozulia.gob.ve/${isPressKind ? '#prensa' : '#blog'}`;

  let authorContactUrl = 'mailto:edgarmorales.asistente@gmail.com';
  try {
    const shareOrigin = new URL(resolvedShareUrl).origin;
    if (shareOrigin && /^https?:\/\//i.test(shareOrigin)) {
      authorContactUrl = `${shareOrigin}/?contacto=autor`;
    }
  } catch {
    // Keep mailto fallback
  }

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
    `Le comparto esta edición ${isPressKind ? 'de Prensa y Eventos' : 'del Blog Histórico Institucional'} del ${params.institutionName}:\n\n${params.subject}\n${resolvedShareUrl}`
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
        ${
          isPressKind
            ? 'Comparta esta nota de prensa y agenda de eventos en redes sociales o reenvíela a colegas, medios e investigadores interesados en el patrimonio del Zulia:'
            : 'Comparta esta edición del Blog en redes sociales o reenvíela a colegas, docentes e investigadores interesados en la historia del Zulia:'
        }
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

  const unsubscribeHtml = safeUnsubscribeUrl
    ? `
      <div style="margin-top:14px;padding:12px 14px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.22);border-radius:6px;">
        <p style="margin:0 0 8px 0;font-size:11px;color:#E2E8F0;line-height:1.5;">
          Recibe este correo electrónico por estar registrado con autorización o suscrito a la lista de envíos del <strong>${safeInst}</strong>. En cumplimiento de las buenas prácticas anti-spam, puede cancelar su suscripción automáticamente en cualquier momento:
        </p>
        <a href="${escapeHtml(safeUnsubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:7px 14px;background:#FFFFFF;color:#0F2C59;text-decoration:none;font-size:11px;font-weight:700;border-radius:4px;">
          Darse de baja / Cancelar suscripción
        </a>
      </div>
    `.trim()
    : '';

  const renderDynamicBlocksHtml = () => {
    if (!params.blocks || params.blocks.length === 0) {
      return `
        ${
          safeIntro
            ? `<p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#334155;">${safeIntro}</p>`
            : ''
        }
        ${articleHtmlBlocks}
      `.trim();
    }

    let articlesRendered = false;
    const chunks = params.blocks.map((block) => {
      if (block.type === 'articles') {
        if (articlesRendered) return '';
        articlesRendered = true;
        return articleHtmlBlocks;
      }
      if (block.type === 'divider') {
        return '<hr style="border:none;border-top:1px solid #CBD5E1;margin:20px 0;" />';
      }
      if (block.type === 'cta') {
        const label = block.ctaLabel ? escapeHtml(block.ctaLabel) : '';
        const url = sanitizeOptionalCtaUrl(block.ctaUrl);
        if (!label || !url) return '';
        return `
          <div style="margin:18px 0;">
            <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 20px;background:#0F2C59;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:6px;">
              ${label}
            </a>
          </div>
        `.trim();
      }
      if (block.type === 'callout') {
        const heading = block.heading ? escapeHtml(block.heading) : '';
        const body = block.content ? escapeHtml(block.content).replace(/\n/g, '<br />') : '';
        if (!heading && !body) return '';
        return `
          <div style="margin:0 0 18px 0;padding:15px 18px;background:#FFFFFF;border:1px solid #E2E8F0;border-left:4px solid #B48A3E;border-radius:6px;">
            ${heading ? `<p style="margin:0 0 6px 0;font-family:Georgia,serif;font-size:15px;font-weight:700;color:#0F2C59;">${heading}</p>` : ''}
            ${body ? `<p style="margin:0;font-size:13.5px;line-height:1.65;color:#334155;">${body}</p>` : ''}
          </div>
        `.trim();
      }
      // type === 'text'
      const heading = block.heading ? escapeHtml(block.heading) : '';
      const body = block.content ? escapeHtml(block.content).replace(/\n/g, '<br />') : '';
      if (!heading && !body) return '';
      return `
        <div style="margin:0 0 18px 0;">
          ${heading ? `<h3 style="margin:0 0 6px 0;font-family:Georgia,serif;font-size:16px;font-weight:600;color:#0F2C59;">${heading}</h3>` : ''}
          ${body ? `<p style="margin:0;font-size:14px;line-height:1.65;color:#334155;">${body}</p>` : ''}
        </div>
      `.trim();
    });

    return chunks.filter(Boolean).join('\n');
  };

  const mainContentHtml = renderDynamicBlocksHtml();

  const htmlBody = `
    <div style="background:#F9F9F7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1A1A1A;">
      <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
        <div style="background:#0F2C59;padding:24px 28px;color:#FFFFFF;">
          <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#E6C98F;">
            ${
              params.isBirthdayCampaign
                ? 'Celebración Institucional · Feliz Cumpleaños'
                : isPressKind
                  ? 'Prensa y Eventos Institucional'
                  : 'Blog Histórico Institucional'
            }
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
          ${mainContentHtml}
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
            © ${new Date().getFullYear()} ${safeInst} · <a href="${escapeHtml(resolvedShareUrl)}" target="_blank" rel="noopener noreferrer" style="color:#E6C98F;text-decoration:underline;">${isPressKind ? 'Consultar Prensa y Eventos Digitales' : 'Consultar Blog y Catálogo Digital'}</a>
            <div style="margin-top:6px;font-size:10px;color:#94A3B8;">
              Diseño y desarrollo de la plataforma: <a href="${escapeHtml(authorContactUrl)}" target="_blank" rel="noopener noreferrer" style="color:#E6C98F;text-decoration:underline;">Lcdo. Edgar Morales</a>
            </div>
          </div>
          ${unsubscribeHtml}
        </div>
      </div>
    </div>
  `.trim();

  const textArticles = params.articles
    .map(
      (art, i) =>
        `${i + 1}. ${art.title}\n   ${art.type} · ${art.edition} (${art.date}) · Ref: ${art.doiOrFolio}\n   Autoría: ${art.author?.name || 'Equipo Editorial'}\n   ${art.summary}`
    )
    .join('\n\n');

  const articlesTextHeading = isPressKind
    ? 'NOTICIAS Y EVENTOS INCLUIDOS:'
    : 'ARTÍCULOS INCLUIDOS:';

  const renderDynamicBlocksText = (): string[] => {
    if (!params.blocks || params.blocks.length === 0) {
      return [
        params.introText ? `\n${params.introText}` : '',
        textArticles ? `\n${articlesTextHeading}\n\n${textArticles}` : '',
      ].filter(Boolean);
    }

    let articlesRendered = false;
    const chunks: string[] = [];
    for (const block of params.blocks) {
      if (block.type === 'articles') {
        if (!articlesRendered && textArticles) {
          chunks.push(`\n${articlesTextHeading}\n\n${textArticles}`);
        }
        articlesRendered = true;
      } else if (block.type === 'divider') {
        chunks.push('\n----------------------------------------');
      } else if (block.type === 'cta') {
        const url = sanitizeOptionalCtaUrl(block.ctaUrl);
        if (block.ctaLabel && url) {
          chunks.push(`\n${block.ctaLabel}: ${url}`);
        }
      } else if (block.type === 'callout' || block.type === 'text') {
        const parts = [block.heading?.trim(), block.content?.trim()].filter(Boolean);
        if (parts.length > 0) {
          chunks.push(`\n${parts.join('\n')}`);
        }
      }
    }
    return chunks;
  };

  const textBody = [
    `${params.institutionName} — ${
      params.isBirthdayCampaign
        ? 'Felicitación de Cumpleaños'
        : isPressKind
          ? 'Prensa y Eventos'
          : 'Blog Histórico'
    }`,
    params.segmentLabel ? `Segmento: ${params.segmentLabel}` : '',
    `Asunto: ${params.subject}`,
    ...renderDynamicBlocksText(),
    safeCtaLabel && safeCtaUrl ? `\n${safeCtaLabel}: ${safeCtaUrl}` : '',
    `\n${isPressKind ? 'COMPARTIR ESTA NOTA DE PRENSA:' : 'COMPARTIR ESTE BLOG:'}\nEnlace directo: ${resolvedShareUrl}\nWhatsApp: ${whatsappShareUrl}`,
    safeUnsubscribeUrl
      ? `\nBAJA AUTOMÁTICA (ANTI-SPAM):\nSi no desea recibir más correos electrónicos de nuestra lista, puede darse de baja automáticamente aquí:\n${safeUnsubscribeUrl}`
      : '',
    `\n---\n${params.institutionName} (${params.institutionSubtitle || 'Patrimonio y Memoria Documental'})\n${params.institutionAddress} · ${params.institutionCity || 'Maracaibo, Estado Zulia, Venezuela'}\nHorario: ${params.institutionHours || 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.'}${params.institutionPhone ? `\nTeléfono: ${params.institutionPhone}` : ''}\nCorreo: ${params.institutionEmail}\nDiseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)`,
  ]
    .filter(Boolean)
    .join('\n');

  return { htmlBody, textBody };
}

function resolveCampaignSegmentation(params: {
  subscribers: NewsletterSubscriberRecord[];
  registeredUsers: RegisteredUser[];
  staffAccounts?: StaffAccount[];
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
  const suppressedEmailSet = new Set<string>();
  for (const sub of params.subscribers) {
    if (sub.status === 'Dado de baja' && sub.email) {
      suppressedEmailSet.add(sub.email.trim().toLowerCase());
    }
  }
  for (const user of params.registeredUsers) {
    if (user.emailConsent === false && user.email) {
      suppressedEmailSet.add(user.email.trim().toLowerCase());
    }
  }

  const activeSubscribers = params.subscribers.filter((s) => {
    if (s.status !== 'Activo') return false;
    const emailKey = (s.email || '').trim().toLowerCase();
    return Boolean(emailKey) && !suppressedEmailSet.has(emailKey);
  });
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

  if (params.rawSegment === 'Cumpleaños') {
    segment = 'Cumpleaños';
  } else if (params.rawSegment === 'No registrados como usuario') {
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

  if (segment === 'Cumpleaños') {
    const todayMmDd = getCaracasTodayYmd().slice(5, 10);
    const birthdayContacts: Array<{
      id: string;
      fullName: string;
      email: string;
      birthDate: string;
    }> = [];
    const seenEmails = new Set<string>();

    for (const staff of params.staffAccounts ?? []) {
      if (staff.status !== 'Activo' || !staff.email || !staff.birthDate) continue;
      if (!isIsoDateString(staff.birthDate)) continue;
      const emailKey = staff.email.trim().toLowerCase();
      if (suppressedEmailSet.has(emailKey)) continue;
      seenEmails.add(emailKey);
      birthdayContacts.push({
        id: staff.id,
        fullName: staff.fullName,
        email: staff.email,
        birthDate: staff.birthDate,
      });
    }

    for (const user of params.registeredUsers) {
      if (!user.email || !user.birthDate) continue;
      if (user.emailConsent === false) continue;
      if (!isIsoDateString(user.birthDate)) continue;
      const emailKey = user.email.trim().toLowerCase();
      if (suppressedEmailSet.has(emailKey)) continue;
      if (seenEmails.has(emailKey)) continue;
      seenEmails.add(emailKey);
      birthdayContacts.push({
        id: user.id,
        fullName: `${user.firstName} ${user.lastName}`.trim(),
        email: user.email,
        birthDate: user.birthDate,
      });
    }

    const matchedBirthdays =
      recipientIdSet.size > 0
        ? birthdayContacts.filter((c) => recipientIdSet.has(c.id))
        : birthdayContacts.filter((c) => c.birthDate.slice(5, 10) === todayMmDd);

    const targetSubscribers: NewsletterSubscriberRecord[] = matchedBirthdays.map((c) => ({
      id: c.id,
      folio: `CUMP-${c.id}`,
      fullName: c.fullName,
      email: c.email,
      interestArea: 'Blog completo (artículos, noticias y eventos)',
      source: 'Portal Web',
      status: 'Activo',
      createdAt: new Date().toISOString(),
    }));

    return {
      segment,
      targetInterests: [],
      recipientIds,
      targetSubscribers,
      segmentLabel: 'Cumpleaños (Personal y Usuarios)',
    };
  }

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
      sub.interestArea === 'Blog completo (artículos, noticias y eventos)'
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
  const clean = sanitizeText(value, 1200);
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

function mapInventoryRecordToPublicDocument(
  item: InventoryRecord,
  accessibilityOptions: InventoryAccessibilityOption[] = DEFAULT_ACCESSIBILITY_OPTIONS
) {
  const effectiveSubFondo = (item.subFondo || '').trim();
  const effectiveBookCollection = (item.collection || '').trim();
  const haystack = `${effectiveSubFondo} ${effectiveBookCollection} ${item.title} ${item.topographicSignature} ${item.recordClass}`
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
    item.recordClass === 'Documento' ||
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
    item.recordClass === 'Documento' ||
    haystack.includes('archivo historico')
  ) {
    fundId = 'archivo-historico';
  }

  const dateText = (item.publicationDate || item.registrationDate || '').trim();
  const yearMatch = dateText.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  const parsedYear = yearMatch
    ? Number.parseInt(yearMatch[1], 10)
    : new Date().getFullYear();

  const resolvedAccessibilityName =
    (item.accessibility || '').trim() ||
    accessibilityOptions[0]?.name ||
    DEFAULT_ACCESSIBILITY_OPTIONS[0].name;
  const normalizedAccKey = resolvedAccessibilityName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const matchedAccessibility = accessibilityOptions.find(
    (opt) =>
      opt.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim() === normalizedAccKey
  );

  return {
    id: item.id,
    title: item.subtitle ? `${item.title} — ${item.subtitle}` : item.title,
    category,
    recordClass: item.recordClass || 'Libro',
    fundId,
    fundName:
      effectiveSubFondo ||
      effectiveBookCollection ||
      'Acervo Histórico del Estado Zulia',
    subFondo: effectiveSubFondo,
    collection: effectiveBookCollection,
    institution: item.institution || DEFAULT_INSTITUTION,
    date: dateText || item.registrationDate,
    year: parsedYear,
    authors: item.authors.trim(),
    authorOrIssuer:
      item.authors || item.publisher || 'Acervo Histórico del Estado Zulia',
    referenceCode: item.topographicSignature || item.registroId,
    conservationState:
      (item.conservationState || '').trim() || DEFAULT_CONSERVATION_STATES[1],
    accessibility: resolvedAccessibilityName,
    accessibilityDescription: matchedAccessibility?.description || '',
    location: (item.location || '').trim() || 'Por asignar',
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
      `${item.recordClass} perteneciente a ${
        effectiveSubFondo || effectiveBookCollection || 'la institución'
      } (Registro ${item.registroId}).`,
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

function createUnsubscribeToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`ahez-unsubscribe:${normalized}`)
    .digest('hex')
    .slice(0, 32);
}

function verifyUnsubscribeToken(email: string, token: string): boolean {
  const normalized = email.trim().toLowerCase();
  const cleanToken = token.trim().toLowerCase();
  if (!normalized || !/^[a-f0-9]{32}$/.test(cleanToken)) return false;
  const expected = createUnsubscribeToken(normalized);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleanToken, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolvePortalBaseUrl(req?: Request): string {
  if (req) {
    const headerOrigin = sanitizeOptionalCtaUrl(req.headers.origin);
    if (headerOrigin) return headerOrigin.replace(/\/+$/, '');
    const rawHost = String(req.get('x-forwarded-host') || req.get('host') || '');
    const cleanHost = rawHost.split(',')[0].trim();
    if (cleanHost && /^[a-z0-9.-]+(?::\d+)?$/i.test(cleanHost)) {
      const rawProto = String(req.get('x-forwarded-proto') || req.protocol || 'https')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto = rawProto === 'http' ? 'http' : 'https';
      return `${proto}://${cleanHost}`;
    }
  }
  const envAppUrl = sanitizeOptionalCtaUrl(process.env.APP_URL);
  if (envAppUrl) return envAppUrl.replace(/\/+$/, '');
  const vercelUrl = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    ''
  ).trim();
  if (vercelUrl && /^[a-z0-9.-]+$/i.test(vercelUrl)) {
    return `https://${vercelUrl}`;
  }
  return 'https://acervohistoricozulia.gob.ve';
}

function buildRecipientUnsubscribeLinks(
  portalBaseUrl: string,
  recipientEmail: string
): { unsubscribeUrl: string; listUnsubscribeUrl: string } {
  const cleanBase = portalBaseUrl.replace(/\/+$/, '');
  const normalizedEmail = recipientEmail.trim().toLowerCase();
  const token = createUnsubscribeToken(normalizedEmail);
  const qs = `email=${encodeURIComponent(normalizedEmail)}&token=${encodeURIComponent(token)}`;
  return {
    unsubscribeUrl: `${cleanBase}/?baja=1&${qs}`,
    listUnsubscribeUrl: `${cleanBase}/api/newsletter/unsubscribe-one-click?${qs}`,
  };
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

function clonePermissionSet(
  candidate?: Partial<ModulePermissionSet>,
  fallback?: ModulePermissionSet
): ModulePermissionSet {
  return {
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
  };
}

function normalizeRolePermissions(
  raw?: Partial<RolePermissionsMatrix>
): RolePermissionsMatrix {
  if (!raw) return createFullAccessPermissions();
  const reservations = clonePermissionSet(raw.reservations);
  const inventory = clonePermissionSet(raw.inventory);
  const reports = clonePermissionSet(raw.reports);
  const config = clonePermissionSet(raw.config);
  return {
    dashboard: clonePermissionSet(raw.dashboard),
    reservations,
    guidedTours: raw.guidedTours
      ? clonePermissionSet(raw.guidedTours, reservations)
      : clonePermissionSet(reservations),
    loans: clonePermissionSet(raw.loans),
    inventory,
    gazettes: raw.gazettes
      ? clonePermissionSet(raw.gazettes, inventory)
      : clonePermissionSet(inventory),
    scientificArticles: raw.scientificArticles
      ? clonePermissionSet(raw.scientificArticles, inventory)
      : clonePermissionSet(inventory),
    reports,
    heritageReports: raw.heritageReports
      ? clonePermissionSet(raw.heritageReports, reports)
      : clonePermissionSet(reports),
    blog: clonePermissionSet(raw.blog),
    press: clonePermissionSet(raw.press),
    users: clonePermissionSet(raw.users),
    templates: raw.templates
      ? clonePermissionSet(raw.templates, config)
      : clonePermissionSet(config),
    config,
  };
}

function resolveStaffSessionProfile(store: ArchiveStoreState, staff: StaffAccount) {
  const isSuper = Boolean(staff.isProtected || staff.roleId === 'role-superadmin');
  const matchedRole = store.roles.find((r) => r.id === staff.roleId);
  const permissions: RolePermissionsMatrix = isSuper
    ? createFullAccessPermissions()
    : normalizeRolePermissions(matchedRole?.permissions);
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

function requireAnyPermission(
  moduleKeys: PermissionModuleKey[],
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
    if (!moduleKeys.some((key) => Boolean(permissions[key]?.[action]))) {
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

function getCaracasTodayYmd(now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function sanitizeOptionalBirthDate(raw: unknown): {
  valid: boolean;
  value: string;
} {
  if (raw === undefined || raw === null) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '' };
  }
  const trimmed = raw.trim().slice(0, 10);
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { valid: false, value: '' };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const todayYmd = getCaracasTodayYmd();
  const maxYear = Number(todayYmd.slice(0, 4)) || new Date().getUTCFullYear();
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > maxYear ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return { valid: false, value: '' };
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return { valid: false, value: '' };
  }
  if (trimmed > todayYmd) {
    return { valid: false, value: '' };
  }
  return { valid: true, value: trimmed };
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
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'acervo-historico-zulia' });
  });

  // Public: Published blog posts, press posts, live catalog inventory, and public institution config
  app.get('/api/public/content', async (_req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const publishedPosts = store.blogPosts
      .filter((post) => post.status === 'Publicado')
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    const publishedPressPosts = store.pressPosts
      .filter((post) => post.status === 'Publicado')
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

    const accessibilityOptions =
      store.systemConfig.inventoryAccessibilityOptions &&
      store.systemConfig.inventoryAccessibilityOptions.length > 0
        ? store.systemConfig.inventoryAccessibilityOptions
        : DEFAULT_ACCESSIBILITY_OPTIONS;

    res.json({
      blogPosts: publishedPosts,
      pressPosts: publishedPressPosts,
      catalogDocuments: store.inventory.map((item) =>
        mapInventoryRecordToPublicDocument(item, accessibilityOptions)
      ),
      inventoryClasses: store.systemConfig.inventoryClasses ?? [
        'Libro',
        'Revista',
        'Documento',
        'Foto',
        'Mapa',
        'Plano',
      ],
      inventoryCollections: store.systemConfig.inventoryCollections ?? [],
      inventoryConservationStates:
        store.systemConfig.inventoryConservationStates ?? DEFAULT_CONSERVATION_STATES,
      inventoryAccessibilityOptions: accessibilityOptions,
      inventoryInstitutions:
        store.systemConfig.inventoryInstitutions ?? DEFAULT_INSTITUTION_OPTIONS,
      institutionSiglas:
        store.systemConfig.institutionSiglas ?? DEFAULT_INSTITUTION_SIGLAS,
      blogThematicLines: getConfiguredBlogThematicLines(store),
      blogAuthors: getConfiguredBlogAuthors(store),
      pressCategories: getConfiguredPressCategories(store),
      pressAuthors: getConfiguredPressAuthors(store),
      archiveNetwork: getConfiguredArchiveNetwork(store),
      externalGazetteSources: toPublicExternalGazetteSources(
        getConfiguredExternalGazetteSources(store)
      ),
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
        guidedToursEnabled: store.systemConfig.guidedToursEnabled ?? true,
        maxGuidedTourAttendeesPerSlot:
          store.systemConfig.maxGuidedTourAttendeesPerSlot ?? 40,
      },
    });
  });

  // Public: External Google Sheets gazette sources metadata (without raw URLs)
  app.get('/api/public/gazettes/sources', async (_req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    res.json({
      ok: true,
      sources: toPublicExternalGazetteSources(getConfiguredExternalGazetteSources(store)),
    });
  });

  // Public: Server-side search across configured external Google Sheets (Decretos, Nacionalización, Artículos Científicos y futuras hojas)
  app.get('/api/public/gazettes/search', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const sources = getConfiguredExternalGazetteSources(store);
    const q = sanitizeText(req.query.q, 200);
    const sourceId = sanitizeText(req.query.sourceId, 80);
    const rawSchema = sanitizeText(req.query.schemaType, 30);
    const schemaType: ExternalSheetSchemaType | '' =
      rawSchema === 'decrees' ||
      rawSchema === 'naturalizations' ||
      rawSchema === 'scientific_articles' ||
      rawSchema === 'generic'
        ? rawSchema
        : '';
    const gazetteType = sanitizeText(req.query.gazetteType, 40);
    const publicationType = sanitizeText(req.query.publicationType, 80);
    const publicationName = sanitizeText(req.query.publicationName, 140);
    const year = sanitizeText(req.query.year, 20);
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.max(
      1,
      Math.min(50, Number.parseInt(String(req.query.pageSize || '25'), 10) || 25)
    );

    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    if (forceRefresh) {
      invalidateExternalSheetCache(sourceId || undefined);
    }

    const result = await searchExternalGazettes({
      sources,
      query: q,
      sourceId: sourceId || undefined,
      schemaType,
      gazetteType: gazetteType || undefined,
      publicationType: publicationType || undefined,
      publicationName: publicationName || undefined,
      year: year || undefined,
      page,
      pageSize,
      includeDisabledInPublic: false,
      forceRefresh,
    });

    const liveCountsById = new Map<string, number>();
    for (const stat of result.sourceStats || []) {
      if (!stat.error && typeof stat.totalSourceRows === 'number') {
        liveCountsById.set(stat.sourceId, stat.totalSourceRows);
      }
    }
    if (liveCountsById.size > 0) {
      let countsChanged = false;
      const nowIso = new Date().toISOString();
      const reconciledSources = sources.map((src) => {
        const liveCount = liveCountsById.get(src.id);
        if (liveCount !== undefined && src.lastRowCount !== liveCount) {
          countsChanged = true;
          return {
            ...src,
            lastRowCount: liveCount,
            lastTestedAt: nowIso,
            lastStatus: `Conexión activa: ${liveCount.toLocaleString('es-VE')} registros reales detectados en «${src.sheetName || src.name}».`,
          };
        }
        return src;
      });
      if (countsChanged) {
        store.systemConfig = {
          ...store.systemConfig,
          externalGazetteSources: reconciledSources,
        };
        writeStore(store);
      }
    }

    const isHiddenImageField = (key: string, value: string): boolean => {
      const normKey = key
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (
        normKey.includes('imagen') ||
        normKey.includes('foto') ||
        normKey.includes('facsimil') ||
        normKey.includes('drive') ||
        ((normKey.includes('url') || normKey.includes('enlace') || normKey.includes('link')) &&
          /^https?:\/\//i.test(value.trim()))
      ) {
        return true;
      }
      if (/^https?:\/\/(drive\.google\.com|lh\d+\.googleusercontent\.com)\//i.test(value.trim())) {
        return true;
      }
      return false;
    };

    const publicResult = {
      ...result,
      records: result.records.map((rec) => {
        if (rec.schemaType === 'scientific_articles') {
          return rec;
        }
        if (rec.schemaType === 'generic') {
          return {
            ...rec,
            imageUrl: '',
            fields: rec.fields.filter((f) => !isHiddenImageField(f.key, f.value)),
          };
        }
        return { ...rec, imageUrl: '' };
      }),
    };

    res.json(publicResult);
  });

  // Public: Calendar availability for a specific month or single date
  app.get('/api/availability', async (req, res) => {
    const forceFresh = req.query.fresh === '1';
    const { store } = await ensureAvailabilityHydratedFromSheets(forceFresh);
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
        emailConsent: user.emailConsent !== false,
        emailUnsubscribedAt: user.emailUnsubscribedAt,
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

      const birthDateCheck = sanitizeOptionalBirthDate(body.birthDate);
      if (!birthDateCheck.valid) {
        res.status(400).json({
          error: 'Ingrese una fecha de cumpleaños válida (formato YYYY-MM-DD).',
        });
        return;
      }

      const emailConsent = Boolean(body.emailConsent);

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
        emailConsent,
        ...(birthDateCheck.value ? { birthDate: birthDateCheck.value } : {}),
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

    if (process.env.VERCEL === '1') {
      await ensureAvailabilityHydratedFromSheets(true);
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

    let syncedConsentSubscriber: NewsletterSubscriberRecord | null = null;
    if (createdNewUser) {
      store.registeredUsers = [createdNewUser, ...store.registeredUsers];
      const normalizedUserEmail = createdNewUser.email.trim().toLowerCase();
      const existingSubIdx = store.newsletterSubscribers.findIndex(
        (s) => s.email.trim().toLowerCase() === normalizedUserEmail
      );
      if (createdNewUser.emailConsent) {
        if (existingSubIdx >= 0) {
          const updatedSub: NewsletterSubscriberRecord = {
            ...store.newsletterSubscribers[existingSubIdx],
            fullName: `${createdNewUser.firstName} ${createdNewUser.lastName}`.trim(),
            status: 'Activo',
            unsubscribedAt: undefined,
          };
          store.newsletterSubscribers[existingSubIdx] = updatedSub;
          syncedConsentSubscriber = updatedSub;
        } else {
          const subSiglas = getInstitutionSiglas(
            store.systemConfig.institutionName,
            store.systemConfig.institutionSiglas
          );
          const createdSub: NewsletterSubscriberRecord = {
            id: `sub-${subSiglas.toLowerCase()}-${crypto.randomUUID()}`,
            folio: `BOL-${subSiglas}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            fullName: `${createdNewUser.firstName} ${createdNewUser.lastName}`.trim(),
            email: normalizedUserEmail,
            interestArea: 'Blog completo (artículos, noticias y eventos)',
            source: 'Registro de Usuario',
            status: 'Activo',
            createdAt: new Date().toISOString(),
          };
          store.newsletterSubscribers = [createdSub, ...store.newsletterSubscribers];
          syncedConsentSubscriber = createdSub;
        }
      }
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

    const recipientEmail = (newReservation.visitorEmail || '').trim();
    const hasValidRecipient = Boolean(
      recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)
    );
    const directStatus = getDirectMailConfigStatus();
    const shouldSyncSheets = Boolean(
      store.googleSheets.autoSync && store.googleSheets.webhookUrl
    );

    const runSheetsSync = async (): Promise<void> => {
      if (!shouldSyncSheets) return;
      const sheetsToSync: GoogleSheetSyncPayload[] = [
        buildReservationsSheet([newReservation]),
      ];
      if (createdNewUser) {
        sheetsToSync.push(buildUsersSheet([createdNewUser]));
      }
      if (syncedConsentSubscriber) {
        sheetsToSync.push(buildSubscribersSheet([syncedConsentSubscriber]));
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
    };

    let confirmationEmailSent = false;
    let confirmationEmailMessage = '';
    let confirmationEmailMode: 'smtp' | 'apps_script' | 'none' | 'error' = 'none';

    const sendConfirmationViaAppsScript = async (
      senderName: string,
      emailPayload: { subject: string; htmlBody: string; textBody: string }
    ): Promise<{ sent: boolean; message: string }> => {
      const scriptRes = await sendNewsletterViaGoogleAppsScript(
        store.googleSheets.webhookUrl,
        {
          subject: emailPayload.subject,
          htmlBody: emailPayload.htmlBody,
          textBody: emailPayload.textBody,
          senderName,
          // Omit per-recipient copies of htmlBody/textBody so Apps Script uses top-level fields (halves payload size).
          recipients: [
            {
              email: recipientEmail,
              name: newReservation.visitorName,
            },
          ],
        }
      );

      if (scriptRes.ok && scriptRes.mailSupported === true) {
        return {
          sent: true,
          message: `Enviamos la confirmación y su pase digital a ${recipientEmail}.`,
        };
      }

      if (scriptRes.ok && scriptRes.mailSupported !== true) {
        console.error(
          `[reservation-email] Apps Script did not report mailSupported=true for ${newReservation.reservationCode}. Response: ${scriptRes.message}`
        );
        return {
          sent: false,
          message:
            'El Web App de Google Apps Script actual no tiene activo el módulo de correo. En Configuración General → Google Sheets, copie el código actualizado, ejecute «autorizarEnvioCorreos» y publique una «Nueva versión».',
        };
      }

      console.error(
        `[reservation-email] Apps Script error for ${newReservation.reservationCode}: ${scriptRes.message}`
      );
      return {
        sent: false,
        message:
          /permission|MailApp|autoriz/i.test(scriptRes.message)
            ? `${scriptRes.message} — Ejecute «autorizarEnvioCorreos» en Google Apps Script y publique una «Nueva versión», o configure GMAIL_USER y GMAIL_APP_PASSWORD en Vercel.`
            : scriptRes.message ||
              'No fue posible enviar el correo de confirmación mediante Google Apps Script.',
      };
    };

    const runEmailDelivery = async (): Promise<void> => {
      if (!hasValidRecipient) {
        confirmationEmailMode = 'none';
        confirmationEmailMessage =
          'No se envió correo automático porque la reservación no incluye una dirección de correo válida.';
        return;
      }

      try {
        const senderName =
          (store.systemConfig.institutionName || '').trim() ||
          'Acervo Histórico del Estado Zulia';
        const emailPayload = buildReservationConfirmationEmail({
          reservation: newReservation,
          systemConfig: store.systemConfig,
          slotEndTime: slot.endTime,
          portalOrigin: resolvePortalBaseUrl(req),
        });

        let smtpErrorMessage = '';
        if (directStatus.configured) {
          const smtpRes = await sendSingleEmailViaDirectSmtp({
            recipientEmail,
            senderName,
            subject: emailPayload.subject,
            textBody: emailPayload.textBody,
            htmlBody: emailPayload.htmlBody,
            replyTo: store.systemConfig.email,
          });
          if (smtpRes.ok) {
            confirmationEmailSent = true;
            confirmationEmailMode = 'smtp';
            confirmationEmailMessage = `Enviamos la confirmación y su pase digital a ${recipientEmail}.`;
            return;
          }
          smtpErrorMessage = smtpRes.message;
          console.error(
            `[reservation-email] Direct SMTP failed for ${newReservation.reservationCode}: ${smtpErrorMessage}`
          );
        }

        if (store.googleSheets.webhookUrl) {
          const scriptAttempt = await sendConfirmationViaAppsScript(
            senderName,
            emailPayload
          );
          confirmationEmailSent = scriptAttempt.sent;
          confirmationEmailMode = scriptAttempt.sent ? 'apps_script' : 'error';
          confirmationEmailMessage = scriptAttempt.sent
            ? scriptAttempt.message
            : smtpErrorMessage
              ? `${smtpErrorMessage} | Respaldo Apps Script: ${scriptAttempt.message}`
              : scriptAttempt.message;
          return;
        }

        if (smtpErrorMessage) {
          confirmationEmailMode = 'error';
          confirmationEmailMessage = smtpErrorMessage;
          return;
        }

        confirmationEmailMode = 'none';
        confirmationEmailMessage =
          'El servicio de correo aún no está configurado en el servidor (configure GMAIL_USER y GMAIL_APP_PASSWORD en Vercel o conecte Google Apps Script con permisos de correo).';
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Error inesperado';
        console.error(
          `[reservation-email] Unexpected error for ${newReservation.reservationCode}: ${detail}`
        );
        confirmationEmailSent = false;
        confirmationEmailMode = 'error';
        confirmationEmailMessage =
          'No fue posible enviar el correo de confirmación en este momento.';
      }
    };

    if (directStatus.configured) {
      // Run Sheets sync and direct SMTP in parallel to stay well within serverless timeouts.
      await Promise.all([runSheetsSync(), runEmailDelivery()]);
    } else {
      // Avoid concurrent calls to the same Google Apps Script deployment.
      await runSheetsSync();
      await runEmailDelivery();
    }

    store.reservations = [newReservation, ...store.reservations];
    writeStore(store);
    markStoreHydratedNow();

    res.status(201).json({
      reservation: newReservation,
      confirmationEmailSent,
      confirmationEmailMode,
      confirmationEmailMessage,
    });
  });

  const authorContactRateMap = new Map<string, number[]>();
  const ALLOWED_AUTHOR_SUBJECTS = new Set([
    'Felicitar por la plataforma',
    'Quiero una plataforma parecida',
    'Otro',
  ]);

  // Public: Author contact form (routes directly to edgarmorales.asistente@gmail.com)
  app.post('/api/public/author-contact', async (req, res) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'unknown')
        .split(',')[0]
        .trim() || 'unknown';
    const now = Date.now();
    const recentHits = (authorContactRateMap.get(clientIp) || []).filter(
      (ts) => now - ts < 10 * 60 * 1000
    );
    if (recentHits.length >= 5) {
      res.status(429).json({
        ok: false,
        error:
          'Ha realizado varios envíos seguidos. Por favor, espere unos minutos antes de enviar otra consulta.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const firstName = sanitizeText(body.firstName, 100).replace(/[\r\n]+/g, ' ');
    const lastName = sanitizeText(body.lastName, 100).replace(/[\r\n]+/g, ' ');
    const rawCountryDigits = sanitizeText(body.whatsappCountryCode, 10).replace(/\D/g, '');
    const whatsappCountryCode = rawCountryDigits ? `+${rawCountryDigits}` : '';
    let whatsappLocalDigits = sanitizeText(body.whatsappNumber, 30).replace(/\D/g, '');
    if (
      whatsappCountryCode === '+58' &&
      whatsappLocalDigits.startsWith('58') &&
      whatsappLocalDigits.length >= 12
    ) {
      whatsappLocalDigits = whatsappLocalDigits.slice(2);
    }
    if (whatsappCountryCode === '+58' && whatsappLocalDigits.startsWith('0')) {
      whatsappLocalDigits = whatsappLocalDigits.slice(1);
    }
    const subjectOption = sanitizeText(body.subjectOption, 80);
    const customSubject = sanitizeText(body.customSubject, 140).replace(/[\r\n]+/g, ' ');
    const message = sanitizeText(body.message, 4000);

    if (!firstName) {
      res.status(400).json({ ok: false, error: 'El campo Nombre es obligatorio.' });
      return;
    }
    if (!lastName) {
      res.status(400).json({ ok: false, error: 'El campo Apellido es obligatorio.' });
      return;
    }
    if (!/^\+[1-9]\d{0,3}$/.test(whatsappCountryCode)) {
      res.status(400).json({
        ok: false,
        error: 'El código de país del WhatsApp no es válido.',
      });
      return;
    }
    if (!whatsappLocalDigits) {
      res.status(400).json({ ok: false, error: 'El campo WhatsApp es obligatorio.' });
      return;
    }
    if (whatsappCountryCode === '+58' && !/^[24]\d{9}$/.test(whatsappLocalDigits)) {
      res.status(400).json({
        ok: false,
        error:
          'Para Venezuela (+58), ingrese un número de WhatsApp válido de 10 dígitos (ej. 414 123 4567).',
      });
      return;
    }
    if (
      whatsappCountryCode !== '+58' &&
      (whatsappLocalDigits.length < 7 || whatsappLocalDigits.length > 14)
    ) {
      res.status(400).json({
        ok: false,
        error: 'Ingrese un número de WhatsApp válido (entre 7 y 14 dígitos).',
      });
      return;
    }
    const whatsappDigitsOnly = `${rawCountryDigits}${whatsappLocalDigits}`;
    if (
      !/^\d{8,15}$/.test(whatsappDigitsOnly) ||
      /^(\d)\1{6,}$/.test(whatsappLocalDigits)
    ) {
      res.status(400).json({
        ok: false,
        error: 'El número internacional de WhatsApp ingresado no es válido.',
      });
      return;
    }
    const whatsappFormatted =
      whatsappCountryCode === '+58' && whatsappLocalDigits.length === 10
        ? `+58 ${whatsappLocalDigits.slice(0, 3)}-${whatsappLocalDigits.slice(3, 6)}-${whatsappLocalDigits.slice(6)}`
        : `${whatsappCountryCode} ${whatsappLocalDigits}`;
    const whatsappChatUrl = `https://wa.me/${whatsappDigitsOnly}`;

    if (!ALLOWED_AUTHOR_SUBJECTS.has(subjectOption)) {
      res.status(400).json({ ok: false, error: 'Seleccione un Asunto válido.' });
      return;
    }
    if (subjectOption === 'Otro' && !customSubject) {
      res.status(400).json({
        ok: false,
        error: 'Especifique cuál es el asunto cuando seleccione «Otro».',
      });
      return;
    }
    if (!message) {
      res.status(400).json({ ok: false, error: 'El campo Consulta es obligatorio.' });
      return;
    }

    const resolvedSubject =
      subjectOption === 'Otro' ? `Otro: ${customSubject}` : subjectOption;

    const store = await ensureConfigOnlyHydratedFromSheets();
    const institutionName =
      store.systemConfig.institutionName || 'Acervo Histórico del Estado Zulia';
    const fullName = `${firstName} ${lastName}`.trim();
    const portalOrigin = resolvePortalBaseUrl(req);
    const sentAt = new Date().toLocaleString('es-VE', {
      timeZone: 'America/Caracas',
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const emailSubject = `[Contacto Plataforma] ${resolvedSubject} — ${fullName}`.slice(0, 180);
    const textBody = [
      `Nueva consulta desde la plataforma: ${institutionName}`,
      `Fecha y hora: ${sentAt}`,
      `Origen: ${portalOrigin}`,
      '',
      `Nombre: ${firstName}`,
      `Apellido: ${lastName}`,
      `WhatsApp: ${whatsappFormatted} (${whatsappChatUrl})`,
      `Asunto: ${resolvedSubject}`,
      '',
      'Consulta:',
      message,
    ].join('\n');

    const htmlBody = `
      <div style="background:#F9F9F7;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1A1A1A;">
        <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;">
          <div style="background:#0F2C59;padding:20px 24px;color:#FFFFFF;border-bottom:3px solid #B48A3E;">
            <p style="margin:0;font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#E6C98F;font-weight:700;">
              Contacto · Diseño y Desarrollo de la Plataforma
            </p>
            <h1 style="margin:6px 0 0 0;font-family:Georgia,serif;font-size:20px;font-weight:600;color:#FFFFFF;">
              ${escapeHtml(institutionName)}
            </h1>
          </div>
          <div style="padding:22px 24px;">
            <p style="margin:0 0 14px 0;font-size:13px;color:#4A5568;">
              Un visitante ha enviado una consulta mediante el formulario de contacto de autoría de la plataforma:
            </p>
            <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
              <tr>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;background:#F9F9F7;font-weight:600;width:130px;color:#0F2C59;">Nombre</td>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;">${escapeHtml(firstName)}</td>
              </tr>
              <tr>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;background:#F9F9F7;font-weight:600;color:#0F2C59;">Apellido</td>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;">${escapeHtml(lastName)}</td>
              </tr>
              <tr>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;background:#F9F9F7;font-weight:600;color:#0F2C59;">WhatsApp</td>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;">
                  <a href="${whatsappChatUrl}" target="_blank" rel="noopener noreferrer" style="color:#0F2C59;font-weight:600;text-decoration:underline;">${escapeHtml(whatsappFormatted)}</a>
                </td>
              </tr>
              <tr>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;background:#F9F9F7;font-weight:600;color:#0F2C59;">Asunto</td>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;font-weight:600;">${escapeHtml(resolvedSubject)}</td>
              </tr>
              <tr>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;background:#F9F9F7;font-weight:600;color:#0F2C59;">Fecha</td>
                <td style="padding:7px 10px;border:1px solid #E2E8F0;">${escapeHtml(sentAt)}</td>
              </tr>
            </table>
            <div style="padding:14px 16px;background:#F9F9F7;border:1px solid #E2E8F0;border-left:4px solid #B48A3E;border-radius:6px;">
              <p style="margin:0 0 6px 0;font-size:11px;text-transform:uppercase;letter-spacing:1px;font-weight:700;color:#0F2C59;">
                Consulta
              </p>
              <p style="margin:0;font-size:14px;line-height:1.65;color:#1A1A1A;white-space:pre-line;">
                ${escapeHtml(message)}
              </p>
            </div>
            <p style="margin:14px 0 0 0;font-size:11px;color:#64748B;">
              Enviado desde: <a href="${escapeHtml(portalOrigin)}" style="color:#0F2C59;">${escapeHtml(portalOrigin)}</a>
            </p>
          </div>
        </div>
      </div>
    `.trim();

    const AUTHOR_RECIPIENT = 'edgarmorales.asistente@gmail.com';
    const directStatus = getDirectMailConfigStatus();

    if (directStatus.configured) {
      const smtpRes = await sendSingleEmailViaDirectSmtp({
        recipientEmail: AUTHOR_RECIPIENT,
        senderName: institutionName,
        subject: emailSubject,
        textBody,
        htmlBody,
      });
      if (!smtpRes.ok) {
        res.status(502).json({ ok: false, error: smtpRes.message });
        return;
      }
      authorContactRateMap.set(clientIp, [...recentHits, now]);
      res.json({
        ok: true,
        message: 'Su consulta ha sido enviada correctamente al correo edgarmorales.asistente@gmail.com.',
      });
      return;
    }

    if (store.googleSheets.webhookUrl) {
      const scriptRes = await sendNewsletterViaGoogleAppsScript(
        store.googleSheets.webhookUrl,
        {
          subject: emailSubject,
          htmlBody,
          textBody,
          senderName: institutionName,
          recipients: [
            {
              email: AUTHOR_RECIPIENT,
              name: 'Lcdo. Edgar Morales',
              subject: emailSubject,
              htmlBody,
              textBody,
            },
          ],
        }
      );

      if (scriptRes.ok && scriptRes.mailSupported === true) {
        authorContactRateMap.set(clientIp, [...recentHits, now]);
        res.json({
          ok: true,
          message:
            'Su consulta ha sido enviada correctamente al correo edgarmorales.asistente@gmail.com.',
        });
        return;
      }

      res.status(502).json({
        ok: false,
        error:
          scriptRes.message ||
          'No se pudo enviar el correo mediante el Web App de Google Apps Script configurado.',
      });
      return;
    }

    res.status(503).json({
      ok: false,
      error:
        'El servicio de envío de correos aún no está configurado en el servidor (Gmail SMTP o Google Apps Script).',
    });
  });

  // Public: Newsletter subscription from web portal or bulletin article modal
  app.post('/api/newsletter/subscribe', async (req, res) => {
    const { store } = await ensureStoreHydratedFromSheets();
    const body = (req.body ?? {}) as Record<string, unknown>;

    const fullName = sanitizeText(body.fullName, 140);
    const email = sanitizeText(body.email, 140).toLowerCase();
    const rawInterest = normalizeNewsletterInterestInput(
      sanitizeText(body.interestArea, 120)
    ) as NewsletterInterestArea;
    const acceptedTerms = Boolean(body.acceptedTerms);
    const source: NewsletterSubscriberSource =
      body.source === 'Artículo Blog' || body.source === 'Artículo Boletín'
        ? 'Artículo Blog'
        : 'Portal Web';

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
          'Confirme la autorización de envío para recibir cada entrega del Blog por correo electrónico.',
      });
      return;
    }

    const interestArea: NewsletterInterestArea = ALLOWED_NEWSLETTER_INTERESTS.has(rawInterest)
      ? rawInterest
      : 'Blog completo (artículos, noticias y eventos)';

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
        unsubscribedAt: undefined,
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

    const updatedUsers: RegisteredUser[] = [];
    for (const user of store.registeredUsers) {
      if ((user.email || '').trim().toLowerCase() === email) {
        user.emailConsent = true;
        user.emailUnsubscribedAt = undefined;
        updatedUsers.push(user);
      }
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsToSync: GoogleSheetSyncPayload[] = [buildSubscribersSheet([subscriber])];
    if (updatedUsers.length > 0) {
      sheetsToSync.push(buildUsersSheet(updatedUsers));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

    res.status(existingIdx >= 0 ? 200 : 201).json({
      subscriber,
      folio: subscriber.folio,
      sheetsSync,
    });
  });

  const applyEmailOptOut = (
    store: ArchiveStoreState,
    email: string,
    optedOutAtIso: string
  ) => {
    const targetEmail = email.trim().toLowerCase();
    const touchedSubscribers: NewsletterSubscriberRecord[] = [];
    const touchedUsers: RegisteredUser[] = [];

    for (const sub of store.newsletterSubscribers) {
      if ((sub.email || '').trim().toLowerCase() === targetEmail) {
        sub.status = 'Dado de baja';
        sub.unsubscribedAt = sub.unsubscribedAt || optedOutAtIso;
        touchedSubscribers.push(sub);
      }
    }

    for (const user of store.registeredUsers) {
      if ((user.email || '').trim().toLowerCase() === targetEmail) {
        user.emailConsent = false;
        user.emailUnsubscribedAt = user.emailUnsubscribedAt || optedOutAtIso;
        touchedUsers.push(user);
      }
    }

    return { touchedSubscribers, touchedUsers };
  };

  const applyEmailOptIn = (store: ArchiveStoreState, email: string) => {
    const targetEmail = email.trim().toLowerCase();
    const touchedSubscribers: NewsletterSubscriberRecord[] = [];
    const touchedUsers: RegisteredUser[] = [];

    for (const sub of store.newsletterSubscribers) {
      if ((sub.email || '').trim().toLowerCase() === targetEmail) {
        sub.status = 'Activo';
        sub.unsubscribedAt = undefined;
        touchedSubscribers.push(sub);
      }
    }

    for (const user of store.registeredUsers) {
      if ((user.email || '').trim().toLowerCase() === targetEmail) {
        user.emailConsent = true;
        user.emailUnsubscribedAt = undefined;
        touchedUsers.push(user);
      }
    }

    return { touchedSubscribers, touchedUsers };
  };

  // Public: Automatic anti-spam one-click unsubscribe from email links (HMAC verified)
  app.post('/api/newsletter/unsubscribe', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = sanitizeText(body.email, 160).toLowerCase();
    const token = sanitizeText(body.token, 80);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Dirección de correo inválida.' });
      return;
    }

    if (!verifyUnsubscribeToken(email, token)) {
      res.status(403).json({
        error: 'El enlace de baja no es válido o no pudo ser verificado.',
      });
      return;
    }

    const { store } = await ensureStoreHydratedFromSheets();
    const nowIso = new Date().toISOString();
    const { touchedSubscribers, touchedUsers } = applyEmailOptOut(store, email, nowIso);

    writeStore(store);
    markStoreHydratedNow();

    const sheetsToSync: GoogleSheetSyncPayload[] = [];
    if (touchedSubscribers.length > 0) {
      sheetsToSync.push(buildSubscribersSheet(touchedSubscribers));
    }
    if (touchedUsers.length > 0) {
      sheetsToSync.push(buildUsersSheet(touchedUsers));
    }
    const sheetsSync =
      sheetsToSync.length > 0 ? await syncSheetsIfAutoEnabled(store, sheetsToSync) : null;

    res.json({
      ok: true,
      email,
      status: 'Dado de baja',
      unsubscribedAt:
        touchedSubscribers[0]?.unsubscribedAt ||
        touchedUsers[0]?.emailUnsubscribedAt ||
        nowIso,
      updatedSubscribersCount: touchedSubscribers.length,
      updatedUsersCount: touchedUsers.length,
      sheetsSync,
    });
  });

  // Public: Allow immediate reactivation from the unsubscribe confirmation screen using the same HMAC token
  app.post('/api/newsletter/resubscribe', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = sanitizeText(body.email, 160).toLowerCase();
    const token = sanitizeText(body.token, 80);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Dirección de correo inválida.' });
      return;
    }

    if (!verifyUnsubscribeToken(email, token)) {
      res.status(403).json({
        error: 'El enlace de reactivación no es válido o no pudo ser verificado.',
      });
      return;
    }

    const { store } = await ensureStoreHydratedFromSheets();
    const { touchedSubscribers, touchedUsers } = applyEmailOptIn(store, email);

    writeStore(store);
    markStoreHydratedNow();

    const sheetsToSync: GoogleSheetSyncPayload[] = [];
    if (touchedSubscribers.length > 0) {
      sheetsToSync.push(buildSubscribersSheet(touchedSubscribers));
    }
    if (touchedUsers.length > 0) {
      sheetsToSync.push(buildUsersSheet(touchedUsers));
    }
    const sheetsSync =
      sheetsToSync.length > 0 ? await syncSheetsIfAutoEnabled(store, sheetsToSync) : null;

    res.json({
      ok: true,
      email,
      status: 'Activo',
      updatedSubscribersCount: touchedSubscribers.length,
      updatedUsersCount: touchedUsers.length,
      sheetsSync,
    });
  });

  // Public: RFC 8058 List-Unsubscribe=One-Click POST endpoint for email providers
  app.post('/api/newsletter/unsubscribe-one-click', async (req, res) => {
    const email = sanitizeText(
      req.query.email ?? (req.body as Record<string, unknown> | undefined)?.email,
      160
    ).toLowerCase();
    const token = sanitizeText(
      req.query.token ?? (req.body as Record<string, unknown> | undefined)?.token,
      80
    );

    if (!email || !verifyUnsubscribeToken(email, token)) {
      res.status(403).json({ error: 'Invalid unsubscribe signature.' });
      return;
    }

    const { store } = await ensureStoreHydratedFromSheets();
    const nowIso = new Date().toISOString();
    const { touchedSubscribers, touchedUsers } = applyEmailOptOut(store, email, nowIso);
    writeStore(store);
    markStoreHydratedNow();

    const sheetsToSync: GoogleSheetSyncPayload[] = [];
    if (touchedSubscribers.length > 0) {
      sheetsToSync.push(buildSubscribersSheet(touchedSubscribers));
    }
    if (touchedUsers.length > 0) {
      sheetsToSync.push(buildUsersSheet(touchedUsers));
    }
    if (sheetsToSync.length > 0) {
      await syncSheetsIfAutoEnabled(store, sheetsToSync);
    }

    res.status(200).json({ ok: true, status: 'Dado de baja' });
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
    const canSeeGuidedTours =
      !profile ||
      isSuper ||
      Boolean(
        profile.permissions.guidedTours?.view ||
          profile.permissions.dashboard?.view ||
          profile.permissions.reports?.view
      );
    const canSeeHeritageReports =
      !profile ||
      isSuper ||
      Boolean(
        profile.permissions.heritageReports?.view ||
          profile.permissions.reports?.view ||
          profile.permissions.dashboard?.view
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
      pressPosts: store.pressPosts,
      newsletterSubscribers: store.newsletterSubscribers,
      newsletterCampaigns: store.newsletterCampaigns,
      pressCampaigns: store.pressCampaigns,
      messageTemplates: store.messageTemplates ?? [],
      heritageReports: !canSeeHeritageReports ? [] : (store.heritageReports ?? []),
      guidedTours: !canSeeGuidedTours
        ? []
        : (store.guidedTours ?? []).filter((t) =>
            !profile || profile.hasGlobalInstitutionAccess
              ? true
              : matchesStaffInstitution(t.institution, profile.institution, false)
          ),
      roles: store.roles.map((r) =>
        r.id === 'role-superadmin'
          ? { ...r, permissions: createFullAccessPermissions() }
          : { ...r, permissions: normalizeRolePermissions(r.permissions) }
      ),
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
          category: sanitizeText(rec.category, 80) || matchedInv?.recordClass || 'Libro',
          fundName:
            sanitizeText(rec.fundName, 120) ||
            matchedInv?.subFondo ||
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
          category: sanitizeText(rec.category, 80) || matchedInv?.recordClass || 'Libro',
          fundName:
            sanitizeText(rec.fundName, 120) ||
            matchedInv?.subFondo ||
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
    const store = await ensureConfigOnlyHydratedFromSheets();
    const body = req.body as Partial<AvailabilityConfig> & {
      forceSheetsSync?: boolean;
    };

    const enabledWeekdays = Array.isArray(body.enabledWeekdays)
      ? Array.from(
          new Set(
            body.enabledWeekdays.filter(
              (d) => Number.isInteger(d) && d >= 0 && d <= 6
            )
          )
        ).sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
      : store.availability.enabledWeekdays;

    const maxItems =
      typeof body.maxItemsPerReservation === 'number' &&
      body.maxItemsPerReservation >= 1 &&
      body.maxItemsPerReservation <= 10
        ? Math.floor(body.maxItemsPerReservation)
        : store.availability.maxItemsPerReservation;

    if (Array.isArray(body.timeSlots)) {
      const invalidSlot = body.timeSlots.find((slot) => {
        const start = sanitizeText(slot.time, 5);
        const rawEnd = sanitizeText(slot.endTime, 5);
        return (
          /^\d{2}:\d{2}$/.test(start) &&
          rawEnd.length > 0 &&
          (!/^\d{2}:\d{2}$/.test(rawEnd) || rawEnd <= start)
        );
      });
      if (invalidSlot) {
        res.status(400).json({
          error:
            'La hora final debe ser posterior a la hora de inicio en todos los bloques horarios.',
        });
        return;
      }
    }

    const timeSlots = Array.isArray(body.timeSlots)
      ? body.timeSlots
          .map((slot) => {
            const start = sanitizeText(slot.time, 5);
            const rawEnd = sanitizeText(slot.endTime, 5);
            const endTime =
              /^\d{2}:\d{2}$/.test(rawEnd) && rawEnd > start ? rawEnd : undefined;
            const label = sanitizeText(slot.label, 80);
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

    const configPayload = buildConfigSheet(store.systemConfig, store.availability);
    let sheetsSync: { synced: boolean; message: string };
    if (body.forceSheetsSync && store.googleSheets.webhookUrl) {
      const result = await syncSheetUpsert(store.googleSheets.webhookUrl, configPayload);
      store.googleSheets.lastSyncAt = new Date().toISOString();
      store.googleSheets.lastSyncStatus = result.message;
      writeStore(store);
      sheetsSync = { synced: result.ok, message: result.message };
    } else {
      sheetsSync = await syncSheetsIfAutoEnabled(store, [configPayload]);
    }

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
        pressPosts: result.store.pressPosts,
        newsletterSubscribers: result.store.newsletterSubscribers,
        newsletterCampaigns: result.store.newsletterCampaigns,
        pressCampaigns: result.store.pressCampaigns,
        messageTemplates: result.store.messageTemplates ?? [],
        heritageReports: result.store.heritageReports ?? [],
        guidedTours: (result.store.guidedTours ?? []).filter((t) =>
          actorProfile.hasGlobalInstitutionAccess
            ? true
            : matchesStaffInstitution(t.institution, actorProfile.institution, false)
        ),
        roles: result.store.roles,
        staffAccounts: filterStaffForProfile(result.store.staffAccounts, actorProfile),
        googleSheets: result.store.googleSheets,
      });
    }
  );

  // Admin: Send a custom/template email directly to a reservation visitor
  app.post(
    '/api/admin/reservations/:id/send-email',
    requireAdminAuth,
    requirePermission('reservations', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const reservation = store.reservations.find((r) => r.id === req.params.id);
      if (!reservation) {
        res.status(404).json({ error: 'Reservación no encontrada.' });
        return;
      }
      if (!isReservationInStaffScope(reservation, store, profile)) {
        res.status(403).json({
          error: 'No tiene permisos para enviar correos a reservaciones de otra institución.',
        });
        return;
      }

      const recipientEmail = (reservation.visitorEmail || '').trim();
      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
        res.status(400).json({
          error: 'Esta reservación no tiene una dirección de correo electrónico válida.',
        });
        return;
      }

      const body = req.body as { subject?: unknown; messageBody?: unknown };
      const subject = sanitizeText(body.subject, 220);
      const messageBody =
        typeof body.messageBody === 'string'
          ? body.messageBody.replace(/\r\n/g, '\n').trim().slice(0, 8000)
          : '';

      if (!subject || !messageBody) {
        res.status(400).json({
          error: 'Complete el asunto y el contenido del mensaje antes de enviar.',
        });
        return;
      }

      const senderName =
        (store.systemConfig.institutionName || '').trim() ||
        'Acervo Histórico del Estado Zulia';
      const emailPayload = buildCustomReservationEmail({
        reservation,
        systemConfig: store.systemConfig,
        subject,
        bodyText: messageBody,
        portalOrigin: resolvePortalBaseUrl(req),
      });

      const directStatus = getDirectMailConfigStatus();
      let smtpError = '';
      if (directStatus.configured) {
        const smtpRes = await sendSingleEmailViaDirectSmtp({
          recipientEmail,
          senderName,
          subject: emailPayload.subject,
          textBody: emailPayload.textBody,
          htmlBody: emailPayload.htmlBody,
          replyTo: store.systemConfig.email,
        });
        if (smtpRes.ok) {
          res.json({
            ok: true,
            mode: 'smtp',
            message: `Correo enviado correctamente a ${recipientEmail}.`,
          });
          return;
        }
        smtpError = smtpRes.message;
      }

      if (store.googleSheets.webhookUrl) {
        const scriptRes = await sendNewsletterViaGoogleAppsScript(
          store.googleSheets.webhookUrl,
          {
            subject: emailPayload.subject,
            htmlBody: emailPayload.htmlBody,
            textBody: emailPayload.textBody,
            senderName,
            recipients: [
              {
                email: recipientEmail,
                name: reservation.visitorName,
              },
            ],
          }
        );
        if (scriptRes.ok && scriptRes.mailSupported === true) {
          res.json({
            ok: true,
            mode: 'apps_script',
            message: `Correo enviado correctamente a ${recipientEmail}.`,
          });
          return;
        }
        res.status(502).json({
          error: smtpError
            ? `${smtpError} | Respaldo Apps Script: ${scriptRes.message}`
            : scriptRes.mailSupported !== true && scriptRes.ok
              ? 'El Web App de Google Apps Script no incluye el módulo de correo actualizado.'
              : scriptRes.message || 'No fue posible enviar el correo.',
        });
        return;
      }

      res.status(502).json({
        error:
          smtpError ||
          'El servicio de correo no está configurado en el servidor (configure GMAIL_USER / GMAIL_APP_PASSWORD o Google Apps Script).',
      });
    }
  );

  // Admin: List message templates (Email & WhatsApp)
  app.get(
    '/api/admin/templates',
    requireAdminAuth,
    requireAnyPermission(['templates', 'reservations', 'guidedTours', 'config'], 'view'),
    async (_req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      res.json({ messageTemplates: store.messageTemplates ?? [] });
    }
  );

  // Admin: Create message template (auto-syncs Plantillas sheet in Google Sheets)
  app.post(
    '/api/admin/templates',
    requireAdminAuth,
    requirePermission('templates', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const rawChannel = sanitizeText(body.channel, 20).toLowerCase();
      const channel: MessageTemplateChannel =
        rawChannel === 'whatsapp' ? 'whatsapp' : 'email';
      const name = sanitizeText(body.name, 120);
      const subject = sanitizeText(body.subject, 220);
      const description = sanitizeText(body.description, 280);
      const content =
        typeof body.body === 'string'
          ? body.body.replace(/\r\n/g, '\n').trim().slice(0, 6000)
          : '';

      if (!name || !content) {
        res.status(400).json({
          error: 'Indique un nombre y el contenido de la plantilla.',
        });
        return;
      }
      if (channel === 'email' && !subject) {
        res.status(400).json({
          error: 'Las plantillas de correo electrónico requieren un asunto.',
        });
        return;
      }

      const prefix = channel === 'whatsapp' ? 'tpl-wa' : 'tpl-email';
      const newTemplate: MessageTemplate = {
        id: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
        name,
        channel,
        ...(channel === 'email' && subject ? { subject } : {}),
        ...(description ? { description } : {}),
        body: content,
        updatedAt: new Date().toISOString(),
      };

      store.messageTemplates = [newTemplate, ...(store.messageTemplates ?? [])];
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildTemplatesSheet([newTemplate], false)
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.status(201).json({
        template: newTemplate,
        messageTemplates: store.messageTemplates,
        googleSheets: store.googleSheets,
      });
    }
  );

  // Admin: Update message template
  app.patch(
    '/api/admin/templates/:id',
    requireAdminAuth,
    requirePermission('templates', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const templates = store.messageTemplates ?? [];
      const idx = templates.findIndex((t) => t.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({ error: 'Plantilla no encontrada.' });
        return;
      }

      const existing = templates[idx];
      const body = req.body as Record<string, unknown>;
      const rawChannel =
        body.channel !== undefined
          ? sanitizeText(body.channel, 20).toLowerCase()
          : existing.channel;
      const channel: MessageTemplateChannel =
        rawChannel === 'whatsapp' ? 'whatsapp' : 'email';
      const name =
        body.name !== undefined ? sanitizeText(body.name, 120) : existing.name;
      const subject =
        body.subject !== undefined
          ? sanitizeText(body.subject, 220)
          : existing.subject || '';
      const description =
        body.description !== undefined
          ? sanitizeText(body.description, 280)
          : existing.description || '';
      const content =
        body.body !== undefined
          ? typeof body.body === 'string'
            ? body.body.replace(/\r\n/g, '\n').trim().slice(0, 6000)
            : ''
          : existing.body;

      if (!name || !content) {
        res.status(400).json({
          error: 'Indique un nombre y el contenido de la plantilla.',
        });
        return;
      }
      if (channel === 'email' && !subject) {
        res.status(400).json({
          error: 'Las plantillas de correo electrónico requieren un asunto.',
        });
        return;
      }

      const updatedTemplate: MessageTemplate = {
        id: existing.id,
        name,
        channel,
        ...(channel === 'email' && subject ? { subject } : {}),
        ...(description ? { description } : {}),
        body: content,
        updatedAt: new Date().toISOString(),
      };

      store.messageTemplates = templates.map((t, i) =>
        i === idx ? updatedTemplate : t
      );
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildTemplatesSheet([updatedTemplate], false)
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.json({
        template: updatedTemplate,
        messageTemplates: store.messageTemplates,
        googleSheets: store.googleSheets,
      });
    }
  );

  // Admin: Delete message template
  app.delete(
    '/api/admin/templates/:id',
    requireAdminAuth,
    requirePermission('templates', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const templates = store.messageTemplates ?? [];
      const target = templates.find((t) => t.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Plantilla no encontrada.' });
        return;
      }

      store.messageTemplates = templates.filter((t) => t.id !== req.params.id);
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await deleteGoogleSheetRows(
          store.googleSheets.webhookUrl,
          'Plantillas',
          'ID_Plantilla',
          [target.id]
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.json({
        ok: true,
        deletedId: target.id,
        messageTemplates: store.messageTemplates,
        googleSheets: store.googleSheets,
      });
    }
  );

  // ============================================================================
  // HERITAGE REPORTS (Informes Patrimoniales)
  // ============================================================================

  const normalizeHeritageSourcesInput = (raw: unknown): HeritageReportSource[] => {
    if (!Array.isArray(raw)) return [];
    const normalized: HeritageReportSource[] = [];
    for (let i = 0; i < Math.min(raw.length, 40); i += 1) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const title = sanitizeText(obj.title, 320);
      if (!title) continue;
      const rawType = sanitizeText(obj.sourceType, 20).toLowerCase();
      const sourceType: HeritageReportSourceType =
        rawType === 'gaceta' || rawType === 'articulo' ? rawType : 'inventario';
      const analyticalSummary =
        typeof obj.analyticalSummary === 'string'
          ? obj.analyticalSummary.replace(/\r\n/g, '\n').trim().slice(0, 6000)
          : '';
      normalized.push({
        citationNumber: i + 1,
        sourceId: sanitizeText(obj.sourceId, 120) || `src-${i + 1}`,
        sourceType,
        title,
        ...(sanitizeText(obj.subtitle, 280)
          ? { subtitle: sanitizeText(obj.subtitle, 280) }
          : {}),
        ...(sanitizeText(obj.authors, 280)
          ? { authors: sanitizeText(obj.authors, 280) }
          : {}),
        ...(sanitizeText(obj.publicationDate, 80)
          ? { publicationDate: sanitizeText(obj.publicationDate, 80) }
          : {}),
        ...(sanitizeText(obj.publisher, 200)
          ? { publisher: sanitizeText(obj.publisher, 200) }
          : {}),
        ...(sanitizeText(obj.edition, 120)
          ? { edition: sanitizeText(obj.edition, 120) }
          : {}),
        ...(sanitizeText(obj.collection, 160)
          ? { collection: sanitizeText(obj.collection, 160) }
          : {}),
        ...(sanitizeText(obj.subFondo, 160)
          ? { subFondo: sanitizeText(obj.subFondo, 160) }
          : {}),
        ...(sanitizeText(obj.institution, 160)
          ? { institution: sanitizeText(obj.institution, 160) }
          : {}),
        ...(sanitizeText(obj.topographicSignature, 120)
          ? { topographicSignature: sanitizeText(obj.topographicSignature, 120) }
          : {}),
        ...(sanitizeText(obj.externalUrl, 400)
          ? { externalUrl: sanitizeText(obj.externalUrl, 400) }
          : {}),
        analyticalSummary,
      });
    }
    return normalized.map((s, idx) => ({ ...s, citationNumber: idx + 1 }));
  };

  // Admin: List heritage reports
  app.get(
    '/api/admin/heritage-reports',
    requireAdminAuth,
    requirePermission('heritageReports', 'view'),
    async (_req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      res.json({ heritageReports: store.heritageReports ?? [] });
    }
  );

  // Admin: Generate long narrative heritage report from selected sources' Resumen Analítico using Gemini
  app.post(
    '/api/admin/heritage-reports/generate',
    requireAdminAuth,
    requirePermission('heritageReports', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const topic = sanitizeText(body.topic, 240);
      const sources = normalizeHeritageSourcesInput(body.sources);

      if (!topic) {
        res.status(400).json({
          error: 'Indique el tema o patrimonio sobre el cual desea redactar el informe.',
        });
        return;
      }
      if (sources.length === 0) {
        res.status(400).json({
          error: 'Seleccione al menos una fuente documental antes de generar el informe.',
        });
        return;
      }

      try {
        const generated = await generateHeritageNarrativeWithGemini({
          topic,
          officialReference: sanitizeText(body.officialReference, 120) || undefined,
          recipientName: sanitizeText(body.recipientName, 160) || undefined,
          recipientRole: sanitizeText(body.recipientRole, 160) || undefined,
          recipientInstitution:
            sanitizeText(body.recipientInstitution, 180) || undefined,
          sources,
          institutionName: store.systemConfig.institutionName,
        });
        res.json({
          ok: true,
          title: generated.title,
          narrative: generated.narrative,
          sources,
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No fue posible generar la narración histórica.';
        console.error('[heritage-reports/generate] Error:', msg);
        res.status(502).json({ error: msg });
      }
    }
  );

  // Admin: Generate optional executive narrative summary strictly grounded in report KPIs & module totals
  app.post(
    '/api/admin/reports/executive-summary',
    requireAdminAuth,
    requirePermission('reports', 'view'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const reportTitle = sanitizeText(body.reportTitle, 240) || 'Informe de Gestión';
      const periodLabel = sanitizeText(body.periodLabel, 140) || 'Histórico completo';
      const institutionsLabel =
        sanitizeText(body.institutionsLabel, 240) || 'Todas las instituciones';

      const rawKpis = Array.isArray(body.kpis) ? body.kpis : [];
      const kpis = rawKpis
        .slice(0, 12)
        .map((entry) => {
          const obj = entry as Record<string, unknown>;
          return {
            label: sanitizeText(obj?.label, 120),
            value: sanitizeText(obj?.value, 80),
          };
        })
        .filter((k) => k.label && k.value);

      const rawRows = Array.isArray(body.moduleRows) ? body.moduleRows : [];
      const moduleRows = rawRows
        .slice(0, 40)
        .map((entry) => {
          const obj = entry as Record<string, unknown>;
          return {
            label: sanitizeText(obj?.label, 140),
            total: sanitizeText(obj?.total, 80) || undefined,
            period: sanitizeText(obj?.period, 80) || undefined,
            indicator: sanitizeText(obj?.indicator, 140) || undefined,
            note: sanitizeText(obj?.note, 180) || undefined,
          };
        })
        .filter((r) => r.label);

      const rawHighlights = Array.isArray(body.highlights) ? body.highlights : [];
      const highlights = rawHighlights
        .slice(0, 12)
        .map((h) => sanitizeText(h, 220))
        .filter(Boolean);

      if (kpis.length === 0 && moduleRows.length === 0) {
        res.status(400).json({
          error:
            'No hay indicadores ni datos consolidados suficientes para redactar el resumen ejecutivo.',
        });
        return;
      }

      try {
        const summary = await generateReportExecutiveSummaryWithGemini({
          reportTitle,
          periodLabel,
          institutionsLabel,
          kpis,
          moduleRows,
          highlights,
          institutionName: store.systemConfig.institutionName,
        });
        res.json({ ok: true, summary });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No fue posible redactar el resumen ejecutivo.';
        console.error('[reports/executive-summary] Error:', msg);
        res.status(502).json({ error: msg });
      }
    }
  );

  // Admin: Create / save heritage report (auto-syncs Informes_Patrimonio sheet)
  app.post(
    '/api/admin/heritage-reports',
    requireAdminAuth,
    requirePermission('heritageReports', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const body = req.body as Record<string, unknown>;

      const topic = sanitizeText(body.topic, 240);
      const title = sanitizeText(body.title, 240);
      const narrative =
        typeof body.narrative === 'string'
          ? body.narrative.replace(/\r\n/g, '\n').trim().slice(0, 60000)
          : '';
      const sources = normalizeHeritageSourcesInput(body.sources);

      if (!topic || !title || !narrative) {
        res.status(400).json({
          error: 'Complete el tema, el título y el contenido narrativo del informe.',
        });
        return;
      }

      const rawStatus = sanitizeText(body.status, 20);
      const status: HeritageReportStatus =
        rawStatus === 'Emitido' || rawStatus === 'Enviado' ? rawStatus : 'Borrador';

      const year = new Date().getFullYear();
      const existingCount = (store.heritageReports ?? []).length;
      const reportCode =
        sanitizeText(body.reportCode, 60) ||
        `INF-PAT-${year}-${String(existingCount + 1).padStart(3, '0')}`;
      const nowIso = new Date().toISOString();

      const newReport: HeritageReportRecord = {
        id: `hrep-${crypto.randomUUID().slice(0, 10)}`,
        reportCode,
        status,
        ...(sanitizeText(body.officialReference, 120)
          ? { officialReference: sanitizeText(body.officialReference, 120) }
          : {}),
        recipientName:
          sanitizeText(body.recipientName, 160) || 'Autoridad / Funcionario Solicitante',
        ...(sanitizeText(body.recipientRole, 160)
          ? { recipientRole: sanitizeText(body.recipientRole, 160) }
          : {}),
        ...(sanitizeText(body.recipientInstitution, 180)
          ? { recipientInstitution: sanitizeText(body.recipientInstitution, 180) }
          : {}),
        ...(sanitizeText(body.recipientEmail, 160)
          ? { recipientEmail: sanitizeText(body.recipientEmail, 160) }
          : {}),
        ...(sanitizeText(body.recipientPhone, 60)
          ? { recipientPhone: sanitizeText(body.recipientPhone, 60) }
          : {}),
        topic,
        searchScopeLabel:
          sanitizeText(body.searchScopeLabel, 180) || 'Biblioteca de Temas Zulianos',
        title,
        narrative,
        sources,
        ...(sanitizeText(body.signerNote, 360)
          ? { signerNote: sanitizeText(body.signerNote, 360) }
          : {}),
        createdBy: authReq.adminStaff?.fullName || 'Personal autorizado',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.heritageReports = [newReport, ...(store.heritageReports ?? [])];
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildHeritageReportsSheet([newReport], false)
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.status(201).json({
        report: newReport,
        heritageReports: store.heritageReports,
        googleSheets: store.googleSheets,
        message: `Informe ${newReport.reportCode} guardado en el historial.`,
      });
    }
  );

  // Admin: Update heritage report
  app.patch(
    '/api/admin/heritage-reports/:id',
    requireAdminAuth,
    requirePermission('heritageReports', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const reports = store.heritageReports ?? [];
      const idx = reports.findIndex((r) => r.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({ error: 'Informe patrimonial no encontrado.' });
        return;
      }

      const existing = reports[idx];
      const body = req.body as Record<string, unknown>;
      const rawStatus =
        body.status !== undefined ? sanitizeText(body.status, 20) : existing.status;
      const status: HeritageReportStatus =
        rawStatus === 'Emitido' || rawStatus === 'Enviado' ? rawStatus : 'Borrador';

      const title =
        body.title !== undefined ? sanitizeText(body.title, 240) : existing.title;
      const topic =
        body.topic !== undefined ? sanitizeText(body.topic, 240) : existing.topic;
      const narrative =
        body.narrative !== undefined && typeof body.narrative === 'string'
          ? body.narrative.replace(/\r\n/g, '\n').trim().slice(0, 60000)
          : existing.narrative;

      if (!topic || !title || !narrative) {
        res.status(400).json({
          error: 'Complete el tema, el título y el contenido narrativo del informe.',
        });
        return;
      }

      const nextSources =
        body.sources !== undefined
          ? normalizeHeritageSourcesInput(body.sources)
          : existing.sources;

      const updated: HeritageReportRecord = {
        ...existing,
        status,
        topic,
        title,
        narrative,
        sources: nextSources,
        officialReference:
          body.officialReference !== undefined
            ? sanitizeText(body.officialReference, 120) || undefined
            : existing.officialReference,
        recipientName:
          body.recipientName !== undefined
            ? sanitizeText(body.recipientName, 160) || existing.recipientName
            : existing.recipientName,
        recipientRole:
          body.recipientRole !== undefined
            ? sanitizeText(body.recipientRole, 160) || undefined
            : existing.recipientRole,
        recipientInstitution:
          body.recipientInstitution !== undefined
            ? sanitizeText(body.recipientInstitution, 180) || undefined
            : existing.recipientInstitution,
        recipientEmail:
          body.recipientEmail !== undefined
            ? sanitizeText(body.recipientEmail, 160) || undefined
            : existing.recipientEmail,
        recipientPhone:
          body.recipientPhone !== undefined
            ? sanitizeText(body.recipientPhone, 60) || undefined
            : existing.recipientPhone,
        searchScopeLabel:
          body.searchScopeLabel !== undefined
            ? sanitizeText(body.searchScopeLabel, 180) || existing.searchScopeLabel
            : existing.searchScopeLabel,
        signerNote:
          body.signerNote !== undefined
            ? sanitizeText(body.signerNote, 360) || undefined
            : existing.signerNote,
        updatedAt: new Date().toISOString(),
      };

      store.heritageReports = reports.map((r, i) => (i === idx ? updated : r));
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildHeritageReportsSheet([updated], false)
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.json({
        report: updated,
        heritageReports: store.heritageReports,
        googleSheets: store.googleSheets,
        message: `Informe ${updated.reportCode} actualizado.`,
      });
    }
  );

  // Admin: Delete heritage report
  app.delete(
    '/api/admin/heritage-reports/:id',
    requireAdminAuth,
    requirePermission('heritageReports', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const reports = store.heritageReports ?? [];
      const target = reports.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Informe patrimonial no encontrado.' });
        return;
      }

      store.heritageReports = reports.filter((r) => r.id !== req.params.id);
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await deleteGoogleSheetRows(
          store.googleSheets.webhookUrl,
          'Informes_Patrimonio',
          'ID_Informe',
          [target.id]
        );
        store.googleSheets.lastSyncAt = new Date().toISOString();
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.json({
        ok: true,
        deletedId: target.id,
        heritageReports: store.heritageReports,
        googleSheets: store.googleSheets,
        message: `Informe ${target.reportCode} eliminado del historial.`,
      });
    }
  );

  // Admin: Send full heritage report in the body of an institutional email (no attachment)
  app.post(
    '/api/admin/heritage-reports/:id/send-email',
    requireAdminAuth,
    requirePermission('heritageReports', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const reports = store.heritageReports ?? [];
      const idx = reports.findIndex((r) => r.id === req.params.id);
      if (idx < 0) {
        res.status(404).json({
          error: 'Guarde primero el informe patrimonial antes de enviarlo por correo.',
        });
        return;
      }

      const existing = reports[idx];
      const body = req.body as {
        recipientEmail?: unknown;
        subject?: unknown;
        introNote?: unknown;
      };
      const recipientEmail = (
        sanitizeText(body.recipientEmail, 160) ||
        existing.recipientEmail ||
        ''
      ).trim();

      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
        res.status(400).json({
          error: 'Indique una dirección de correo electrónico válida para el destinatario.',
        });
        return;
      }

      const subject = sanitizeText(body.subject, 240);
      const introNote =
        typeof body.introNote === 'string'
          ? body.introNote.replace(/\r\n/g, '\n').trim().slice(0, 2000)
          : '';

      const senderName =
        (store.systemConfig.institutionName || '').trim() ||
        'Acervo Histórico del Estado Zulia';

      const emailPayload = buildHeritageReportEmail({
        report: existing,
        systemConfig: store.systemConfig,
        subject: subject || undefined,
        introNote: introNote || undefined,
        portalOrigin: resolvePortalBaseUrl(req),
      });

      const directStatus = getDirectMailConfigStatus();
      let sentOk = false;
      let sentMode: 'smtp' | 'apps_script' | null = null;
      let smtpError = '';

      if (directStatus.configured) {
        const smtpRes = await sendSingleEmailViaDirectSmtp({
          recipientEmail,
          senderName,
          subject: emailPayload.subject,
          textBody: emailPayload.textBody,
          htmlBody: emailPayload.htmlBody,
          replyTo: store.systemConfig.email,
        });
        if (smtpRes.ok) {
          sentOk = true;
          sentMode = 'smtp';
        } else {
          smtpError = smtpRes.message;
        }
      }

      if (!sentOk && store.googleSheets.webhookUrl) {
        const scriptRes = await sendNewsletterViaGoogleAppsScript(
          store.googleSheets.webhookUrl,
          {
            subject: emailPayload.subject,
            htmlBody: emailPayload.htmlBody,
            textBody: emailPayload.textBody,
            senderName,
            recipients: [
              {
                email: recipientEmail,
                name: existing.recipientName,
              },
            ],
          }
        );
        if (scriptRes.ok && scriptRes.mailSupported === true) {
          sentOk = true;
          sentMode = 'apps_script';
        } else {
          res.status(502).json({
            error: smtpError
              ? `${smtpError} | Respaldo Apps Script: ${scriptRes.message}`
              : scriptRes.mailSupported !== true && scriptRes.ok
                ? 'El Web App de Google Apps Script no incluye el módulo de correo actualizado.'
                : scriptRes.message || 'No fue posible enviar el informe por correo.',
          });
          return;
        }
      }

      if (!sentOk) {
        res.status(502).json({
          error:
            smtpError ||
            'El servicio de correo no está configurado en el servidor (configure GMAIL_USER / GMAIL_APP_PASSWORD o Google Apps Script).',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const updated: HeritageReportRecord = {
        ...existing,
        recipientEmail,
        status: 'Enviado',
        lastSentAt: nowIso,
        lastSentChannel: 'email',
        lastSentTo: recipientEmail,
        updatedAt: nowIso,
      };
      store.heritageReports = reports.map((r, i) => (i === idx ? updated : r));
      if (store.googleSheets.autoSync && store.googleSheets.webhookUrl) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildHeritageReportsSheet([updated], false)
        );
        store.googleSheets.lastSyncAt = nowIso;
        store.googleSheets.lastSyncStatus = syncRes.message;
      }
      writeStore(store);
      markStoreHydratedNow();

      res.json({
        ok: true,
        mode: sentMode,
        report: updated,
        heritageReports: store.heritageReports,
        googleSheets: store.googleSheets,
        message: `Informe ${updated.reportCode} enviado correctamente a ${recipientEmail}.`,
      });
    }
  );

  // =========================================================================
  // Guided Tours (Visitas Guiadas) — Public Booking & Admin CRM Endpoints
  // =========================================================================
  function isGuidedTourInStaffScope(
    tour: GuidedTourRecord,
    profile: ReturnType<typeof resolveStaffSessionProfile>
  ): boolean {
    if (profile.hasGlobalInstitutionAccess) return true;
    return matchesStaffInstitution(tour.institution, profile.institution, false);
  }

  function computeGuidedTourDayAvailability(
    store: ArchiveStoreState,
    date: string,
    institutionFilter?: string
  ) {
    const maxAttendees = Math.max(
      1,
      Math.min(300, Number(store.systemConfig.maxGuidedTourAttendeesPerSlot) || 40)
    );
    const blocked = (store.availability.blockedDates ?? []).find((b) => b.date === date);
    const [yy, mm, dd] = date.split('-').map(Number);
    const utcDay =
      yy && mm && dd ? new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay() : -1;
    const isWeekdayOpen =
      utcDay >= 0 && (store.availability.enabledWeekdays ?? [1, 2, 3, 4, 5]).includes(utcDay);

    if (blocked) {
      return {
        date,
        isOpen: false,
        reason: blocked.reason || 'Fecha bloqueada en agenda institucional.',
        maxAttendeesPerSlot: maxAttendees,
        slots: [],
      };
    }
    if (!isWeekdayOpen) {
      return {
        date,
        isOpen: false,
        reason: 'No hay atención ni recorridos programados este día de la semana.',
        maxAttendeesPerSlot: maxAttendees,
        slots: [],
      };
    }

    const activeTours = (store.guidedTours ?? []).filter(
      (t) =>
        t.date === date &&
        t.status !== 'Cancelada' &&
        (!institutionFilter ||
          normalizeInstitutionNameKey(t.institution) ===
            normalizeInstitutionNameKey(institutionFilter))
    );

    const enabledSlots = (store.availability.timeSlots ?? [])
      .filter((s) => s.enabled)
      .sort((a, b) => a.time.localeCompare(b.time));
    const slots = enabledSlots.map((slot) => {
      const slotTours = activeTours.filter((t) => t.timeSlot === slot.time);
      const bookedAttendees = slotTours.reduce(
        (sum, t) =>
          sum + Math.max(0, Number(t.actualAttendees ?? t.expectedAttendees) || 0),
        0
      );
      const remainingAttendees = Math.max(0, maxAttendees - bookedAttendees);
      return {
        time: slot.time,
        ...(slot.endTime ? { endTime: slot.endTime } : {}),
        label: slot.label,
        capacityAttendees: maxAttendees,
        bookedAttendees,
        remainingAttendees,
        toursCount: slotTours.length,
        available: remainingAttendees > 0,
      };
    });

    return {
      date,
      isOpen: slots.length > 0,
      ...(slots.length === 0
        ? { reason: 'No hay franjas horarias habilitadas para visitas guiadas.' }
        : {}),
      maxAttendeesPerSlot: maxAttendees,
      slots,
    };
  }

  function sanitizeGuidedTourStatus(raw: unknown, fallback: GuidedTourStatus): GuidedTourStatus {
    const val = String(raw || '').trim();
    if (
      val === 'Pendiente' ||
      val === 'Confirmada' ||
      val === 'En recorrido' ||
      val === 'Realizada' ||
      val === 'Cancelada'
    ) {
      return val;
    }
    return fallback;
  }

  function sanitizeGuidedTourVisitorType(raw: unknown): GuidedTourVisitorType {
    return String(raw || '').trim() === 'Institución Educativa'
      ? 'Institución Educativa'
      : 'Turista / Particular';
  }

  function sanitizeGuidedTourEducationLevel(
    raw: unknown
  ): GuidedTourEducationLevel | undefined {
    const val = String(raw || '').trim();
    if (
      val === 'Primaria' ||
      val === 'Secundaria' ||
      val === 'Universitario' ||
      val === 'Mixto / Otro'
    ) {
      return val;
    }
    return undefined;
  }

  function parseOptionalCount(raw: unknown, max = 500): number | undefined {
    if (raw === undefined || raw === null || raw === '') return undefined;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.min(max, Math.round(n));
  }

  // Public: Guided tour availability by month or single date & institution (synced with general book reservation schedule)
  app.get('/api/public/guided-tours/availability', async (req, res) => {
    const forceFresh = req.query.fresh === '1';
    const { store } = await ensureAvailabilityHydratedFromSheets(forceFresh);
    const date = sanitizeText(req.query.date, 20);
    const monthParam = sanitizeText(req.query.month, 20);
    const institution = sanitizeText(req.query.institution, 160);
    const maxAttendeesPerSlot = Math.max(
      1,
      Math.min(300, Number(store.systemConfig.maxGuidedTourAttendeesPerSlot) || 40)
    );
    const enabledSlots = (store.availability.timeSlots ?? [])
      .filter((s) => s.enabled)
      .sort((a, b) => a.time.localeCompare(b.time));
    const sharedConfig = {
      enabledWeekdays: store.availability.enabledWeekdays ?? [],
      timeSlots: enabledSlots,
      maxAttendeesPerSlot,
    };

    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [year, month] = monthParam.split('-').map(Number);
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const days = [];
      for (let d = 1; d <= daysInMonth; d += 1) {
        const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (store.systemConfig.guidedToursEnabled === false) {
          days.push({
            date: iso,
            isOpen: false,
            reason:
              'Las reservaciones en línea de visitas guiadas están temporalmente deshabilitadas.',
            maxAttendeesPerSlot,
            slots: [],
          });
        } else {
          days.push(computeGuidedTourDayAvailability(store, iso, institution || undefined));
        }
      }
      res.json({
        config: sharedConfig,
        days,
      });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Formato de fecha inválido (use YYYY-MM-DD o month=YYYY-MM).' });
      return;
    }
    if (store.systemConfig.guidedToursEnabled === false) {
      res.json({
        date,
        isOpen: false,
        reason:
          'Las reservaciones en línea de visitas guiadas están temporalmente deshabilitadas.',
        maxAttendeesPerSlot,
        slots: [],
      });
      return;
    }
    res.json(computeGuidedTourDayAvailability(store, date, institution || undefined));
  });

  // Public: Create guided tour reservation request
  app.post('/api/public/guided-tours', async (req, res) => {
    const { store } = await ensureAvailabilityHydratedFromSheets(true);
    if (store.systemConfig.guidedToursEnabled === false) {
      res.status(403).json({
        error: 'Las solicitudes en línea de visitas guiadas se encuentran pausadas.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const date = sanitizeText(body.date, 20);
    const timeSlot = sanitizeText(body.timeSlot, 20);
    const configuredInsts =
      store.systemConfig.inventoryInstitutions &&
      store.systemConfig.inventoryInstitutions.length > 0
        ? store.systemConfig.inventoryInstitutions
        : DEFAULT_INSTITUTION_OPTIONS;
    const requestedInst = sanitizeText(body.institution, 160);
    const institution =
      configuredInsts.find(
        (i: string) =>
          normalizeInstitutionNameKey(i) === normalizeInstitutionNameKey(requestedInst)
      ) ||
      requestedInst ||
      configuredInsts[0] ||
      DEFAULT_INSTITUTION;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Seleccione una fecha válida para la visita.' });
      return;
    }
    if (!timeSlot) {
      res.status(400).json({ error: 'Seleccione un horario disponible.' });
      return;
    }

    const visitorType = sanitizeGuidedTourVisitorType(body.visitorType);
    const contactName = sanitizeText(body.contactName, 160);
    const contactEmail = sanitizeText(body.contactEmail, 180).toLowerCase();
    const contactPhone = sanitizeText(body.contactPhone, 60);
    const groupName =
      sanitizeText(body.groupName, 200) ||
      (visitorType === 'Turista / Particular' ? contactName : '');

    if (!contactName) {
      res.status(400).json({ error: 'Indique el nombre del contacto o responsable.' });
      return;
    }
    if (visitorType === 'Institución Educativa' && !groupName) {
      res.status(400).json({
        error: 'Indique el nombre de la institución educativa o plantel.',
      });
      return;
    }
    if (!contactEmail && !contactPhone) {
      res.status(400).json({
        error: 'Indique al menos un correo electrónico o teléfono/WhatsApp de contacto.',
      });
      return;
    }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      res.status(400).json({ error: 'El correo electrónico ingresado no es válido.' });
      return;
    }

    const studentsCount =
      visitorType === 'Institución Educativa'
        ? parseOptionalCount(body.studentsCount, 300)
        : undefined;
    const companionsCount =
      visitorType === 'Institución Educativa'
        ? parseOptionalCount(body.companionsCount, 100)
        : undefined;
    const expectedInput = parseOptionalCount(body.expectedAttendees, 300);
    const expectedAttendees = Math.max(
      1,
      expectedInput ??
        ((studentsCount ?? 0) + (companionsCount ?? 0) > 0
          ? (studentsCount ?? 0) + (companionsCount ?? 0)
          : 1)
    );

    const dayAvail = computeGuidedTourDayAvailability(store, date, institution);
    if (!dayAvail.isOpen) {
      res.status(409).json({
        error: dayAvail.reason || 'La fecha seleccionada no está disponible.',
      });
      return;
    }
    const slotInfo = dayAvail.slots.find((s) => s.time === timeSlot);
    if (!slotInfo) {
      res.status(409).json({
        error: 'El horario seleccionado no se encuentra habilitado.',
      });
      return;
    }
    if (expectedAttendees > slotInfo.remainingAttendees) {
      res.status(409).json({
        error:
          slotInfo.remainingAttendees === 0
            ? `El horario ${timeSlot} ya alcanzó el cupo máximo (${dayAvail.maxAttendeesPerSlot} personas). Elija otro bloque o fecha.`
            : `El horario ${timeSlot} solo tiene cupo para ${slotInfo.remainingAttendees} personas adicionales (máx. ${dayAvail.maxAttendeesPerSlot} por horario).`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const tourCode = generateGuidedTourCode(
      institution,
      store.guidedTours ?? [],
      Number(date.slice(0, 4)) || new Date().getFullYear(),
      store.systemConfig.institutionSiglas
    );
    const educationLevel =
      visitorType === 'Institución Educativa'
        ? sanitizeGuidedTourEducationLevel(body.educationLevel) || 'Secundaria'
        : undefined;

    const newTour: GuidedTourRecord = {
      id: `vis-${crypto.randomUUID().slice(0, 8)}`,
      tourCode,
      institution,
      date,
      timeSlot,
      status: 'Pendiente',
      originType: 'Reservación previa',
      visitorType,
      groupName: groupName || contactName,
      ...(educationLevel ? { educationLevel } : {}),
      ...(visitorType === 'Institución Educativa' && sanitizeText(body.gradeOrSemester, 120)
        ? { gradeOrSemester: sanitizeText(body.gradeOrSemester, 120) }
        : {}),
      contactName,
      ...(sanitizeText(body.contactIdNumber, 40)
        ? { contactIdNumber: sanitizeText(body.contactIdNumber, 40) }
        : {}),
      ...(contactEmail ? { contactEmail } : {}),
      ...(contactPhone ? { contactPhone } : {}),
      ...(sanitizeText(body.originCity, 120)
        ? { originCity: sanitizeText(body.originCity, 120) }
        : {}),
      ...(sanitizeText(body.originCountry, 120)
        ? { originCountry: sanitizeText(body.originCountry, 120) }
        : {}),
      ...(sanitizeText(body.preferredLanguage, 60)
        ? { preferredLanguage: sanitizeText(body.preferredLanguage, 60) }
        : {}),
      ...(studentsCount !== undefined ? { studentsCount } : {}),
      ...(companionsCount !== undefined ? { companionsCount } : {}),
      expectedAttendees,
      ...(sanitizeText(body.interestNotes, 500)
        ? { interestNotes: sanitizeText(body.interestNotes, 500) }
        : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
      sheetsSyncStatus: store.googleSheets.webhookUrl ? 'Pendiente' : 'No configurado',
    };

    store.guidedTours = [newTour, ...(store.guidedTours ?? [])];

    const directStatus = getDirectMailConfigStatus();
    const hasValidEmail = Boolean(
      contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
    );
    let emailSent = false;
    let confirmationEmailMode: 'smtp' | 'apps_script' | 'none' | 'error' = 'none';
    let confirmationEmailMessage = '';

    const runSheetsSync = async (): Promise<void> => {
      if (!store.googleSheets.webhookUrl || !store.googleSheets.autoSync) {
        return;
      }
      const syncRes = await syncSheetUpsert(
        store.googleSheets.webhookUrl,
        buildGuidedToursSheet([newTour], false)
      );
      newTour.sheetsSyncStatus = syncRes.ok ? 'Sincronizado' : 'Error';
      if (syncRes.ok) {
        newTour.sheetsSyncedAt = new Date().toISOString();
        store.googleSheets.lastSyncAt = newTour.sheetsSyncedAt;
      }
      store.googleSheets.lastSyncStatus = syncRes.message;
    };

    const runEmailDelivery = async (): Promise<void> => {
      if (!hasValidEmail) {
        confirmationEmailMode = 'none';
        confirmationEmailMessage =
          'No se envió correo automático porque no se indicó una dirección de correo válida.';
        return;
      }

      try {
        const senderName =
          (store.systemConfig.institutionName || '').trim() ||
          'Acervo Histórico del Estado Zulia';
        const emailPayload = buildGuidedTourConfirmationEmail({
          tour: newTour,
          systemConfig: store.systemConfig,
          portalOrigin: resolvePortalBaseUrl(req),
          slotEndTime: slotInfo.endTime,
        });

        let smtpErrorMessage = '';
        if (directStatus.configured) {
          const smtpRes = await sendSingleEmailViaDirectSmtp({
            recipientEmail: contactEmail,
            senderName,
            subject: emailPayload.subject,
            textBody: emailPayload.textBody,
            htmlBody: emailPayload.htmlBody,
            replyTo: store.systemConfig.email,
          });
          if (smtpRes.ok) {
            emailSent = true;
            confirmationEmailMode = 'smtp';
            confirmationEmailMessage = `Enviamos la confirmación de su visita guiada a ${contactEmail}.`;
            return;
          }
          smtpErrorMessage = smtpRes.message;
          console.error(
            `[guided-tour-email] Direct SMTP failed for ${newTour.tourCode}: ${smtpErrorMessage}`
          );
        }

        if (store.googleSheets.webhookUrl) {
          const scriptRes = await sendNewsletterViaGoogleAppsScript(
            store.googleSheets.webhookUrl,
            {
              subject: emailPayload.subject,
              htmlBody: emailPayload.htmlBody,
              textBody: emailPayload.textBody,
              senderName,
              recipients: [
                {
                  email: contactEmail,
                  name: newTour.contactName,
                },
              ],
            }
          );
          if (scriptRes.ok && scriptRes.mailSupported === true) {
            emailSent = true;
            confirmationEmailMode = 'apps_script';
            confirmationEmailMessage = `Enviamos la confirmación de su visita guiada a ${contactEmail}.`;
            return;
          }
          if (scriptRes.ok && scriptRes.mailSupported !== true) {
            console.error(
              `[guided-tour-email] Apps Script did not report mailSupported=true for ${newTour.tourCode}.`
            );
            confirmationEmailMode = 'error';
            confirmationEmailMessage =
              'El correo no pudo enviarse porque el Web App de Google Apps Script no tiene activo el módulo de correo. Ejecute «autorizarEnvioCorreos» y publique una «Nueva versión», o configure GMAIL_USER y GMAIL_APP_PASSWORD en Vercel.';
            return;
          }
          console.error(
            `[guided-tour-email] Apps Script error for ${newTour.tourCode}: ${scriptRes.message}`
          );
          confirmationEmailMode = 'error';
          confirmationEmailMessage = smtpErrorMessage
            ? `${smtpErrorMessage} | Respaldo Apps Script: ${scriptRes.message}`
            : /permission|MailApp|autoriz/i.test(scriptRes.message)
              ? `${scriptRes.message} — Ejecute «autorizarEnvioCorreos» en Google Apps Script y publique una «Nueva versión».`
              : scriptRes.message ||
                'No fue posible enviar el correo de confirmación mediante Google Apps Script.';
          return;
        }

        if (smtpErrorMessage) {
          confirmationEmailMode = 'error';
          confirmationEmailMessage = smtpErrorMessage;
          return;
        }

        confirmationEmailMode = 'none';
        confirmationEmailMessage =
          'El servicio de correo aún no está configurado en el servidor (configure GMAIL_USER y GMAIL_APP_PASSWORD en Vercel o conecte Google Apps Script con permisos de correo).';
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Error inesperado';
        console.error(
          `[guided-tour-email] Unexpected error for ${newTour.tourCode}: ${detail}`
        );
        emailSent = false;
        confirmationEmailMode = 'error';
        confirmationEmailMessage =
          'No fue posible enviar el correo de confirmación en este momento.';
      }
    };

    if (directStatus.configured) {
      await Promise.all([runSheetsSync(), runEmailDelivery()]);
    } else {
      await runSheetsSync();
      await runEmailDelivery();
    }

    writeStore(store);
    markStoreHydratedNow();

    res.status(201).json({
      ok: true,
      tour: newTour,
      emailSent,
      confirmationEmailMode,
      confirmationEmailMessage,
      message: `Solicitud de visita guiada registrada con el código ${newTour.tourCode}.`,
    });
  });

  // Admin: List guided tours (scoped by institution)
  app.get(
    '/api/admin/guided-tours',
    requireAdminAuth,
    requirePermission('guidedTours', 'view'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const guidedTours = (store.guidedTours ?? []).filter((t) =>
        isGuidedTourInStaffScope(t, profile)
      );
      res.json({ guidedTours });
    }
  );

  // Admin: Create scheduled or walk-in (Sin cita previa) guided tour
  app.post(
    '/api/admin/guided-tours',
    requireAdminAuth,
    requirePermission('guidedTours', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const body = req.body as Record<string, unknown>;

      const institutionInput = sanitizeText(body.institution, 160);
      const institution = profile.hasGlobalInstitutionAccess
        ? institutionInput || DEFAULT_INSTITUTION
        : profile.institution || DEFAULT_INSTITUTION;

      const todayYmd = new Date().toISOString().slice(0, 10);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(sanitizeText(body.date, 20))
        ? sanitizeText(body.date, 20)
        : todayYmd;
      const timeSlot = sanitizeText(body.timeSlot, 20) || '09:00';
      const originType: GuidedTourOriginType =
        sanitizeText(body.originType, 40) === 'Reservación previa'
          ? 'Reservación previa'
          : 'Sin cita previa';
      const visitorType = sanitizeGuidedTourVisitorType(body.visitorType);
      const contactName = sanitizeText(body.contactName, 160);
      const groupName =
        sanitizeText(body.groupName, 200) ||
        (visitorType === 'Turista / Particular' ? contactName : '');

      if (!contactName && !groupName) {
        res.status(400).json({
          error: 'Indique al menos el nombre del contacto o de la institución/grupo.',
        });
        return;
      }

      const studentsCount = parseOptionalCount(body.studentsCount, 500);
      const companionsCount = parseOptionalCount(body.companionsCount, 200);
      const expectedInput = parseOptionalCount(body.expectedAttendees, 500);
      const expectedAttendees = Math.max(
        1,
        expectedInput ??
          ((studentsCount ?? 0) + (companionsCount ?? 0) > 0
            ? (studentsCount ?? 0) + (companionsCount ?? 0)
            : 1)
      );
      const actualAttendees = parseOptionalCount(body.actualAttendees, 500);
      const defaultStatus: GuidedTourStatus =
        originType === 'Sin cita previa' ? 'Realizada' : 'Confirmada';
      const status = sanitizeGuidedTourStatus(body.status, defaultStatus);
      const nowIso = new Date().toISOString();

      const newTour: GuidedTourRecord = {
        id: `vis-${crypto.randomUUID().slice(0, 8)}`,
        tourCode: generateGuidedTourCode(
          institution,
          store.guidedTours ?? [],
          Number(date.slice(0, 4)) || new Date().getFullYear(),
          store.systemConfig.institutionSiglas
        ),
        institution,
        date,
        timeSlot,
        status,
        originType,
        visitorType,
        groupName: groupName || contactName,
        ...(sanitizeGuidedTourEducationLevel(body.educationLevel)
          ? { educationLevel: sanitizeGuidedTourEducationLevel(body.educationLevel) }
          : {}),
        ...(sanitizeText(body.gradeOrSemester, 120)
          ? { gradeOrSemester: sanitizeText(body.gradeOrSemester, 120) }
          : {}),
        contactName: contactName || groupName,
        ...(sanitizeText(body.contactIdNumber, 40)
          ? { contactIdNumber: sanitizeText(body.contactIdNumber, 40) }
          : {}),
        ...(sanitizeText(body.contactEmail, 180)
          ? { contactEmail: sanitizeText(body.contactEmail, 180).toLowerCase() }
          : {}),
        ...(sanitizeText(body.contactPhone, 60)
          ? { contactPhone: sanitizeText(body.contactPhone, 60) }
          : {}),
        ...(sanitizeText(body.originCity, 120)
          ? { originCity: sanitizeText(body.originCity, 120) }
          : {}),
        ...(sanitizeText(body.originCountry, 120)
          ? { originCountry: sanitizeText(body.originCountry, 120) }
          : {}),
        ...(sanitizeText(body.preferredLanguage, 60)
          ? { preferredLanguage: sanitizeText(body.preferredLanguage, 60) }
          : {}),
        ...(studentsCount !== undefined ? { studentsCount } : {}),
        ...(companionsCount !== undefined ? { companionsCount } : {}),
        expectedAttendees,
        ...(actualAttendees !== undefined
          ? { actualAttendees }
          : status === 'Realizada'
            ? { actualAttendees: expectedAttendees }
            : {}),
        ...(sanitizeText(body.interestNotes, 500)
          ? { interestNotes: sanitizeText(body.interestNotes, 500) }
          : {}),
        ...(sanitizeText(body.assignedGuide, 160)
          ? { assignedGuide: sanitizeText(body.assignedGuide, 160) }
          : {}),
        ...(sanitizeText(body.internalNotes, 1000)
          ? { internalNotes: sanitizeText(body.internalNotes, 1000) }
          : {}),
        ...(sanitizeText(body.actualStartTime, 20)
          ? { actualStartTime: sanitizeText(body.actualStartTime, 20) }
          : {}),
        ...(sanitizeText(body.actualEndTime, 20)
          ? { actualEndTime: sanitizeText(body.actualEndTime, 20) }
          : {}),
        createdBy: profile.fullName,
        createdAt: nowIso,
        updatedAt: nowIso,
        sheetsSyncStatus: store.googleSheets.webhookUrl ? 'Pendiente' : 'No configurado',
      };

      store.guidedTours = [newTour, ...(store.guidedTours ?? [])];

      if (store.googleSheets.webhookUrl && store.googleSheets.autoSync) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildGuidedToursSheet([newTour], false)
        );
        newTour.sheetsSyncStatus = syncRes.ok ? 'Sincronizado' : 'Error';
        if (syncRes.ok) {
          newTour.sheetsSyncedAt = new Date().toISOString();
          store.googleSheets.lastSyncAt = newTour.sheetsSyncedAt;
        }
        store.googleSheets.lastSyncStatus = syncRes.message;
      }

      writeStore(store);
      markStoreHydratedNow();

      res.status(201).json({
        ok: true,
        tour: newTour,
        guidedTours: (store.guidedTours ?? []).filter((t) =>
          isGuidedTourInStaffScope(t, profile)
        ),
        googleSheets: store.googleSheets,
        message: `Visita guiada ${newTour.tourCode} registrada correctamente.`,
      });
    }
  );

  // Admin: Update guided tour status, guide, actual attendees, times, notes
  app.patch(
    '/api/admin/guided-tours/:id',
    requireAdminAuth,
    requirePermission('guidedTours', 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const idx = (store.guidedTours ?? []).findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Visita guiada no encontrada.' });
        return;
      }
      const existing = store.guidedTours[idx];
      if (!isGuidedTourInStaffScope(existing, profile)) {
        res.status(403).json({
          error: 'No tiene permisos para modificar visitas de otra institución.',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      if (
        body.status !== undefined &&
        body.status !== existing.status &&
        !profile.permissions.guidedTours.approveManage
      ) {
        res.status(403).json({
          error: 'Su rol no tiene permisos para cambiar el estado de visitas guiadas.',
        });
        return;
      }

      const nextStatus =
        body.status !== undefined
          ? sanitizeGuidedTourStatus(body.status, existing.status)
          : existing.status;

      const nextActualAttendees =
        body.actualAttendees !== undefined
          ? body.actualAttendees === '' || body.actualAttendees === null
            ? undefined
            : parseOptionalCount(body.actualAttendees, 500)
          : existing.actualAttendees;

      const updated: GuidedTourRecord = {
        ...existing,
        status: nextStatus,
        ...(body.date && /^\d{4}-\d{2}-\d{2}$/.test(sanitizeText(body.date, 20))
          ? { date: sanitizeText(body.date, 20) }
          : {}),
        ...(body.timeSlot ? { timeSlot: sanitizeText(body.timeSlot, 20) } : {}),
        ...(body.assignedGuide !== undefined
          ? { assignedGuide: sanitizeText(body.assignedGuide, 160) || undefined }
          : {}),
        ...(body.internalNotes !== undefined
          ? { internalNotes: sanitizeText(body.internalNotes, 1000) || undefined }
          : {}),
        ...(body.actualStartTime !== undefined
          ? { actualStartTime: sanitizeText(body.actualStartTime, 20) || undefined }
          : {}),
        ...(body.actualEndTime !== undefined
          ? { actualEndTime: sanitizeText(body.actualEndTime, 20) || undefined }
          : {}),
        actualAttendees:
          nextActualAttendees !== undefined
            ? nextActualAttendees
            : nextStatus === 'Realizada'
              ? existing.expectedAttendees
              : undefined,
        updatedAt: new Date().toISOString(),
        sheetsSyncStatus: store.googleSheets.webhookUrl ? 'Pendiente' : 'No configurado',
      };

      store.guidedTours[idx] = updated;

      if (store.googleSheets.webhookUrl && store.googleSheets.autoSync) {
        const syncRes = await syncSheetUpsert(
          store.googleSheets.webhookUrl,
          buildGuidedToursSheet([updated], false)
        );
        updated.sheetsSyncStatus = syncRes.ok ? 'Sincronizado' : 'Error';
        if (syncRes.ok) {
          updated.sheetsSyncedAt = new Date().toISOString();
          store.googleSheets.lastSyncAt = updated.sheetsSyncedAt;
        }
        store.googleSheets.lastSyncStatus = syncRes.message;
      }

      writeStore(store);
      markStoreHydratedNow();

      res.json({
        ok: true,
        tour: updated,
        guidedTours: (store.guidedTours ?? []).filter((t) =>
          isGuidedTourInStaffScope(t, profile)
        ),
        googleSheets: store.googleSheets,
      });
    }
  );

  // Admin: Delete guided tour
  app.delete(
    '/api/admin/guided-tours/:id',
    requireAdminAuth,
    requirePermission('guidedTours', 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const target = (store.guidedTours ?? []).find((t) => t.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Visita guiada no encontrada.' });
        return;
      }
      if (!isGuidedTourInStaffScope(target, profile)) {
        res.status(403).json({
          error: 'No tiene permisos para eliminar visitas de otra institución.',
        });
        return;
      }

      store.guidedTours = (store.guidedTours ?? []).filter((t) => t.id !== req.params.id);

      if (store.googleSheets.webhookUrl && store.googleSheets.autoSync) {
        const delRes = await deleteGoogleSheetRows(
          store.googleSheets.webhookUrl,
          'Visitas_Guiadas',
          'ID_Visita',
          [target.id]
        );
        store.googleSheets.lastSyncStatus = delRes.message;
      }

      writeStore(store);
      markStoreHydratedNow();

      res.json({
        ok: true,
        guidedTours: (store.guidedTours ?? []).filter((t) =>
          isGuidedTourInStaffScope(t, profile)
        ),
        googleSheets: store.googleSheets,
      });
    }
  );

  // Admin: Send custom/template email for a guided tour
  app.post(
    '/api/admin/guided-tours/:id/send-email',
    requireAdminAuth,
    requirePermission('guidedTours', 'approveManage'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const authReq = req as AuthenticatedRequest;
      const profile = resolveStaffSessionProfile(store, authReq.adminStaff!);
      const tour = (store.guidedTours ?? []).find((t) => t.id === req.params.id);
      if (!tour) {
        res.status(404).json({ error: 'Visita guiada no encontrada.' });
        return;
      }
      if (!isGuidedTourInStaffScope(tour, profile)) {
        res.status(403).json({
          error: 'No tiene permisos para enviar correos a visitas de otra institución.',
        });
        return;
      }

      const recipientEmail = (tour.contactEmail || '').trim();
      if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
        res.status(400).json({
          error: 'Esta visita guiada no tiene un correo electrónico válido registrado.',
        });
        return;
      }

      const body = req.body as { subject?: unknown; messageBody?: unknown };
      const subject = sanitizeText(body.subject, 220);
      const messageBody =
        typeof body.messageBody === 'string'
          ? body.messageBody.replace(/\r\n/g, '\n').trim().slice(0, 8000)
          : '';
      if (!subject || !messageBody) {
        res.status(400).json({
          error: 'Complete el asunto y el mensaje antes de enviar.',
        });
        return;
      }

      const emailPayload = buildCustomGuidedTourEmail({
        tour,
        systemConfig: store.systemConfig,
        subject,
        messageBody,
        portalOrigin: resolvePortalBaseUrl(req),
      });

      const directStatus = getDirectMailConfigStatus();
      if (!directStatus.configured) {
        res.status(400).json({
          error:
            'El motor de correo directo (GMAIL_USER / GMAIL_APP_PASSWORD) no está configurado en el servidor.',
        });
        return;
      }

      const smtpRes = await sendSingleEmailViaDirectSmtp({
        recipientEmail,
        senderName:
          (store.systemConfig.institutionName || '').trim() ||
          'Acervo Histórico del Estado Zulia',
        subject: emailPayload.subject,
        textBody: emailPayload.textBody,
        htmlBody: emailPayload.htmlBody,
        replyTo: store.systemConfig.email,
      });

      if (!smtpRes.ok) {
        res.status(502).json({
          error: smtpRes.message || 'No fue posible enviar el correo electrónico.',
        });
        return;
      }

      res.json({
        ok: true,
        message: `Correo enviado correctamente a ${recipientEmail}.`,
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
        error: 'Debe mantener al menos una opción en el campo «Tipo de Registro».',
      });
      return;
    }

    if (
      Array.isArray(body.inventoryCollections) &&
      sanitizeCatalogOptionList(body.inventoryCollections, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Sub-Fondo».',
      });
      return;
    }

    if (
      Array.isArray(body.inventoryConservationStates) &&
      sanitizeCatalogOptionList(body.inventoryConservationStates, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Estado de conservación».',
      });
      return;
    }

    if (
      Array.isArray(body.inventoryAccessibilityOptions) &&
      sanitizeAccessibilityOptionsList(body.inventoryAccessibilityOptions).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Accesibilidad y Consulta».',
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
      Array.isArray(body.pressCategories) &&
      sanitizeCatalogOptionList(body.pressCategories, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Categoría de Prensa y Eventos».',
      });
      return;
    }

    if (
      Array.isArray(body.pressAuthors) &&
      sanitizeCatalogOptionList(body.pressAuthors, []).length === 0
    ) {
      res.status(400).json({
        error: 'Debe mantener al menos una opción en el campo «Vocería / Autor de Prensa».',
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

    let validatedExternalSources = getConfiguredExternalGazetteSources(store);
    if (body.externalGazetteSources !== undefined) {
      const parsedExternal = sanitizeExternalGazetteSourcesList(
        body.externalGazetteSources
      );
      if (parsedExternal.error) {
        res.status(400).json({ error: parsedExternal.error });
        return;
      }
      validatedExternalSources = parsedExternal.list;
    }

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
      guidedToursEnabled:
        body.guidedToursEnabled !== undefined
          ? Boolean(body.guidedToursEnabled)
          : store.systemConfig.guidedToursEnabled ?? true,
      maxGuidedTourAttendeesPerSlot: (() => {
        if (body.maxGuidedTourAttendeesPerSlot === undefined) {
          return store.systemConfig.maxGuidedTourAttendeesPerSlot ?? 40;
        }
        const raw = Number(body.maxGuidedTourAttendeesPerSlot);
        if (!Number.isFinite(raw)) {
          return store.systemConfig.maxGuidedTourAttendeesPerSlot ?? 40;
        }
        return Math.max(1, Math.min(300, Math.round(raw)));
      })(),
      inventoryClasses: (() => {
        const current = store.systemConfig.inventoryClasses ?? [
          'Libro',
          'Revista',
          'Documento',
          'Foto',
          'Mapa',
          'Plano',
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
      inventoryConservationStates: (() => {
        const current =
          store.systemConfig.inventoryConservationStates &&
          store.systemConfig.inventoryConservationStates.length > 0
            ? store.systemConfig.inventoryConservationStates
            : [...DEFAULT_CONSERVATION_STATES];
        if (body.inventoryConservationStates === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.inventoryConservationStates, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      inventoryAccessibilityOptions: (() => {
        const current =
          Array.isArray(store.systemConfig.inventoryAccessibilityOptions) &&
          store.systemConfig.inventoryAccessibilityOptions.length > 0
            ? store.systemConfig.inventoryAccessibilityOptions
            : DEFAULT_ACCESSIBILITY_OPTIONS.map((item) => ({ ...item }));
        if (body.inventoryAccessibilityOptions === undefined) return current;
        const parsed = sanitizeAccessibilityOptionsList(body.inventoryAccessibilityOptions);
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
      pressCategories: (() => {
        const current = getConfiguredPressCategories(store);
        if (body.pressCategories === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.pressCategories, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      pressAuthors: (() => {
        const current = getConfiguredPressAuthors(store);
        if (body.pressAuthors === undefined) return current;
        const parsed = sanitizeCatalogOptionList(body.pressAuthors, current);
        return parsed.length > 0 ? parsed : current;
      })(),
      archiveNetwork: (() => {
        const current = getConfiguredArchiveNetwork(store);
        if (body.archiveNetwork === undefined) return current;
        const parsed = sanitizeArchiveNetworkList(body.archiveNetwork);
        return parsed.length > 0 ? parsed : current;
      })(),
      externalGazetteSources: validatedExternalSources,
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
    invalidateExternalSheetCache();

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

  // Admin: Test connectivity & column mapping of an external Google Sheet (Decretos / Nacionalización / Generic)
  app.post(
    '/api/admin/external-sheets/test',
    requireAdminAuth,
    requirePermission('config', 'view'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const sourceId = sanitizeText(body.id, 80) || 'ext-test';
      const existing = getConfiguredExternalGazetteSources(store).find(
        (s) => s.id === sourceId
      );

      const schemaType: ExternalSheetSchemaType =
        body.schemaType === 'decrees' ||
        body.schemaType === 'naturalizations' ||
        body.schemaType === 'scientific_articles' ||
        body.schemaType === 'generic'
          ? body.schemaType
          : existing?.schemaType || 'generic';

      const sourceToTest: ExternalSheetSourceConfig = {
        id: sourceId,
        name: sanitizeText(body.name, 120) || existing?.name || 'Hoja externa',
        schemaType,
        sourceUrl:
          sanitizeText(body.sourceUrl, 600) || existing?.sourceUrl || '',
        sheetName:
          body.sheetName !== undefined
            ? sanitizeText(body.sheetName, 120)
            : existing?.sheetName || '',
        institution:
          sanitizeText(body.institution, 120) ||
          existing?.institution ||
          DEFAULT_INSTITUTION,
        enabledInPublicCatalog:
          body.enabledInPublicCatalog !== undefined
            ? Boolean(body.enabledInPublicCatalog)
            : existing?.enabledInPublicCatalog !== false,
      };

      invalidateExternalSheetCache(sourceId);
      const testResult = await testExternalSheetSource(sourceToTest);

      if (existing && testResult.ok) {
        const nowIso = new Date().toISOString();
        const updatedSources = getConfiguredExternalGazetteSources(store).map((src) =>
          src.id === existing.id
            ? {
                ...src,
                sourceUrl: sourceToTest.sourceUrl || src.sourceUrl,
                sheetName: sourceToTest.sheetName,
                schemaType: sourceToTest.schemaType,
                name: sourceToTest.name,
                lastTestedAt: nowIso,
                lastRowCount: testResult.totalRows,
                lastStatus: testResult.message.slice(0, 200),
              }
            : src
        );
        store.systemConfig = {
          ...store.systemConfig,
          externalGazetteSources: updatedSources,
        };
        writeStore(store);
      }

      res.json(testResult);
    }
  );

  // Admin: Search across all configured external Google Sheets (including drafts/disabled)
  app.get(
    '/api/admin/external-sheets/search',
    requireAdminAuth,
    requireAnyPermission(['inventory', 'gazettes', 'scientificArticles'], 'view'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const sources = getConfiguredExternalGazetteSources(store);
      const q = sanitizeText(req.query.q, 200);
      const sourceId = sanitizeText(req.query.sourceId, 80);
      const rawSchema = sanitizeText(req.query.schemaType, 30);
      const schemaType: ExternalSheetSchemaType | '' =
        rawSchema === 'decrees' ||
        rawSchema === 'naturalizations' ||
        rawSchema === 'scientific_articles' ||
        rawSchema === 'generic'
          ? rawSchema
          : '';
      const gazetteType = sanitizeText(req.query.gazetteType, 40);
      const publicationType = sanitizeText(req.query.publicationType, 80);
      const publicationName = sanitizeText(req.query.publicationName, 140);
      const year = sanitizeText(req.query.year, 20);
      const adminFullSearch =
        req.query.adminFullSearch === '1' || req.query.adminFullSearch === 'true';
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      if (forceRefresh) {
        invalidateExternalSheetCache(sourceId || undefined);
      }
      const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
      const pageSize = Math.max(
        1,
        Math.min(50, Number.parseInt(String(req.query.pageSize || '25'), 10) || 25)
      );

      const result = await searchExternalGazettes({
        sources,
        query: q,
        sourceId: sourceId || undefined,
        schemaType,
        gazetteType: gazetteType || undefined,
        publicationType: publicationType || undefined,
        publicationName: publicationName || undefined,
        year: year || undefined,
        page,
        pageSize,
        includeDisabledInPublic: true,
        adminFullSearch,
        forceRefresh,
      });

      const liveCountsById = new Map<string, number>();
      for (const stat of result.sourceStats || []) {
        if (!stat.error && typeof stat.totalSourceRows === 'number') {
          liveCountsById.set(stat.sourceId, stat.totalSourceRows);
        }
      }
      if (liveCountsById.size > 0) {
        let countsChanged = false;
        const nowIso = new Date().toISOString();
        const reconciledSources = sources.map((src) => {
          const liveCount = liveCountsById.get(src.id);
          if (liveCount !== undefined && src.lastRowCount !== liveCount) {
            countsChanged = true;
            return {
              ...src,
              lastRowCount: liveCount,
              lastTestedAt: nowIso,
              lastStatus: `Conexión activa: ${liveCount.toLocaleString('es-VE')} registros reales detectados en «${src.sheetName || src.name}».`,
            };
          }
          return src;
        });
        if (countsChanged) {
          store.systemConfig = {
            ...store.systemConfig,
            externalGazetteSources: reconciledSources,
          };
          writeStore(store);
        }
      }

      res.json(result);
    }
  );

  // Admin: Fetch column headers of an external Google Sheet (used for generic future sheets)
  app.get(
    '/api/admin/external-sheets/headers',
    requireAdminAuth,
    requireAnyPermission(['inventory', 'gazettes', 'scientificArticles'], 'view'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const sourceId = sanitizeText(req.query.sourceId, 80);
      if (!sourceId) {
        res.status(400).json({ ok: false, error: 'Indique el sourceId.' });
        return;
      }
      const source = getConfiguredExternalGazetteSources(store).find(
        (s) => s.id === sourceId
      );
      if (!source || !source.sourceUrl?.trim()) {
        res.status(404).json({
          ok: false,
          error: 'Fuente externa no encontrada o sin enlace configurado.',
        });
        return;
      }
      const testResult = await testExternalSheetSource(source);
      res.json({
        ok: testResult.ok,
        headers: testResult.headers,
        totalRows: testResult.totalRows,
        error: testResult.error,
      });
    }
  );

  // Admin: Aggregated analytics for Gacetas Oficiales & Artículos Científicos on Dashboard & Inventory
  app.get(
    '/api/admin/external-sheets/analytics',
    requireAdminAuth,
    requireAnyPermission(
      ['dashboard', 'inventory', 'gazettes', 'scientificArticles', 'reports'],
      'view'
    ),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const sources = getConfiguredExternalGazetteSources(store);
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const analytics = await getExternalGazettesAnalytics(sources, forceRefresh);

      const liveAnalyticsById = new Map(
        analytics.sources
          .filter(
            (s) =>
              s.configured &&
              !s.error &&
              (s.statsGranularity === 'full' || s.statsGranularity === 'count_only')
          )
          .map((s) => [s.sourceId, s] as const)
      );

      let countsChanged = false;
      const nowIso = new Date().toISOString();
      const updatedSources = sources.map((src) => {
        const live = liveAnalyticsById.get(src.id);
        if (!live) return src;
        if (src.lastRowCount !== live.totalRows) {
          countsChanged = true;
          return {
            ...src,
            lastRowCount: live.totalRows,
            lastTestedAt: nowIso,
            lastStatus: `Conexión verificada en vivo: ${live.totalRows.toLocaleString(
              'es-VE'
            )} registros reales detectados en «${live.sheetName || src.sheetName || 'hoja activa'}».`,
          };
        }
        return src;
      });

      if (countsChanged) {
        store.systemConfig = {
          ...store.systemConfig,
          externalGazetteSources: updatedSources,
        };
        writeStore(store);
        void syncSheetsIfAutoEnabled(store, [
          buildConfigSheet(store.systemConfig, store.availability),
        ]).catch(() => {
          // Non-blocking metadata update
        });
      }

      res.json({
        ...analytics,
        externalGazetteSources: updatedSources,
      });
    }
  );

  // Admin: Append one or multiple gazette/article records to a configured external Google Sheet
  app.post(
    '/api/admin/external-sheets/append',
    requireAdminAuth,
    requireAnyPermission(['inventory', 'gazettes', 'scientificArticles'], 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const sourceId = sanitizeText(body.sourceId, 80);
      if (!sourceId) {
        res.status(400).json({
          ok: false,
          error: 'Seleccione a cuál base de Google Sheets desea enviar los registros.',
        });
        return;
      }

      const source = getConfiguredExternalGazetteSources(store).find(
        (s) => s.id === sourceId
      );
      if (!source) {
        res.status(404).json({
          ok: false,
          error: 'No se encontró la configuración de esa hoja externa.',
        });
        return;
      }

      if (!Array.isArray(body.rows) || body.rows.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'Agregue al menos un registro para guardar en Google Sheets.',
        });
        return;
      }
      if (body.rows.length > 200) {
        res.status(400).json({
          ok: false,
          error: 'El lote no puede superar los 200 registros por envío.',
        });
        return;
      }

      const rawRows = body.rows.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object' && !Array.isArray(item))
      );

      const writeResult = await appendRowsToExternalSheet({
        source,
        rawRows,
        mainWebhookUrl: store.googleSheets.webhookUrl,
      });

      if (!writeResult.ok) {
        res.status(400).json(writeResult);
        return;
      }

      const nowIso = new Date().toISOString();
      const nextCount =
        writeResult.totalRows !== undefined
          ? writeResult.totalRows
          : source.lastRowCount !== undefined
            ? source.lastRowCount + writeResult.appendedCount
            : undefined;

      const updatedSources = getConfiguredExternalGazetteSources(store).map((src) =>
        src.id === source.id
          ? {
              ...src,
              ...(nextCount !== undefined ? { lastRowCount: nextCount } : {}),
              lastTestedAt: nowIso,
              lastStatus: writeResult.message.slice(0, 200),
            }
          : src
      );

      store.systemConfig = {
        ...store.systemConfig,
        externalGazetteSources: updatedSources,
      };
      writeStore(store);

      // Best-effort sync updated row count metadata to main Configuracion sheet
      void syncSheetsIfAutoEnabled(store, [
        buildConfigSheet(store.systemConfig, store.availability),
      ]).catch(() => {
        // Non-blocking metadata update
      });

      res.json({
        ...writeResult,
        totalRows: nextCount,
        externalGazetteSources: updatedSources,
      });
    }
  );

  // Admin: Update a specific row in a configured external Google Sheet
  app.put(
    '/api/admin/external-sheets/row',
    requireAdminAuth,
    requireAnyPermission(['inventory', 'gazettes', 'scientificArticles'], 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = req.body as Record<string, unknown>;
      const sourceId = sanitizeText(body.sourceId, 80);
      const rowNumber = Number(body.rowNumber);
      const expectedTitle = sanitizeText(body.expectedTitle, 240);

      if (!sourceId) {
        res.status(400).json({ ok: false, error: 'Indique el identificador de la hoja.' });
        return;
      }
      const source = getConfiguredExternalGazetteSources(store).find(
        (s) => s.id === sourceId
      );
      if (!source) {
        res.status(404).json({ ok: false, error: 'No se encontró la hoja externa configurada.' });
        return;
      }
      if (!body.row || typeof body.row !== 'object' || Array.isArray(body.row)) {
        res.status(400).json({ ok: false, error: 'Faltan los datos del registro a actualizar.' });
        return;
      }

      const updateResult = await updateExternalSheetRow({
        source,
        rowNumber,
        rawRow: body.row as Record<string, unknown>,
        expectedTitle: expectedTitle || undefined,
      });

      if (!updateResult.ok) {
        res.status(400).json(updateResult);
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedSources = getConfiguredExternalGazetteSources(store).map((src) =>
        src.id === source.id
          ? {
              ...src,
              ...(updateResult.totalRows !== undefined
                ? { lastRowCount: updateResult.totalRows }
                : {}),
              lastTestedAt: nowIso,
              lastStatus: updateResult.message.slice(0, 200),
            }
          : src
      );
      store.systemConfig = {
        ...store.systemConfig,
        externalGazetteSources: updatedSources,
      };
      writeStore(store);

      const updatedSource = updatedSources.find((s) => s.id === source.id);
      res.json({
        ...updateResult,
        updatedSource,
        externalGazetteSources: updatedSources,
      });
    }
  );

  // Admin: Delete a specific row from a configured external Google Sheet
  app.delete(
    '/api/admin/external-sheets/row',
    requireAdminAuth,
    requireAnyPermission(['inventory', 'gazettes', 'scientificArticles'], 'exportDelete'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = (req.body || {}) as Record<string, unknown>;
      const sourceId = sanitizeText(body.sourceId ?? req.query.sourceId, 80);
      const rowNumber = Number(body.rowNumber ?? req.query.rowNumber);
      const expectedTitle = sanitizeText(
        body.expectedTitle ?? req.query.expectedTitle,
        240
      );

      if (!sourceId) {
        res.status(400).json({ ok: false, error: 'Indique el identificador de la hoja.' });
        return;
      }
      const source = getConfiguredExternalGazetteSources(store).find(
        (s) => s.id === sourceId
      );
      if (!source) {
        res.status(404).json({ ok: false, error: 'No se encontró la hoja externa configurada.' });
        return;
      }

      const deleteResult = await deleteExternalSheetRow({
        source,
        rowNumber,
        expectedTitle: expectedTitle || undefined,
      });

      if (!deleteResult.ok) {
        res.status(400).json(deleteResult);
        return;
      }

      const nowIso = new Date().toISOString();
      const nextCount =
        deleteResult.totalRows !== undefined
          ? deleteResult.totalRows
          : typeof source.lastRowCount === 'number'
            ? Math.max(0, source.lastRowCount - 1)
            : undefined;

      const updatedSources = getConfiguredExternalGazetteSources(store).map((src) =>
        src.id === source.id
          ? {
              ...src,
              ...(nextCount !== undefined ? { lastRowCount: nextCount } : {}),
              lastTestedAt: nowIso,
              lastStatus: deleteResult.message.slice(0, 200),
            }
          : src
      );
      store.systemConfig = {
        ...store.systemConfig,
        externalGazetteSources: updatedSources,
      };
      writeStore(store);

      void syncSheetsIfAutoEnabled(store, [
        buildConfigSheet(store.systemConfig, store.availability),
      ]).catch(() => {
        // Non-blocking
      });

      const updatedSource = updatedSources.find((s) => s.id === source.id);
      res.json({
        ...deleteResult,
        totalRows: nextCount,
        updatedSource,
        externalGazetteSources: updatedSources,
      });
    }
  );

  // Shared editorial CRUD handler for Blog and Prensa y Eventos
  const handleCreateEditorialPost = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const { store } = await ensureStoreHydratedFromSheets();
    const body = req.body as Record<string, unknown>;

    const title = sanitizeText(body.title, 220);
    const subtitle = sanitizeText(body.subtitle, 280);
    const summary = sanitizeText(body.summary, 1000);
    const rawType = sanitizeText(body.type, 80);
    const status = (sanitizeText(body.status, 30) || 'Borrador') as BlogPublishStatus;

    if (!title || !summary) {
      res.status(400).json({
        error: isPress
          ? 'Ingrese al menos el título y el resumen de la noticia o evento.'
          : 'Ingrese al menos el título y el resumen científico del artículo.',
      });
      return;
    }

    const configuredCategories = isPress
      ? getConfiguredPressCategories(store)
      : getConfiguredBlogThematicLines(store);
    const matchedType = configuredCategories.find(
      (line) => line.toLowerCase() === rawType.toLowerCase()
    );
    if (!matchedType) {
      res.status(400).json({
        error: isPress
          ? 'Categoría de Prensa y Eventos inválida.'
          : 'Línea temática del Blog inválida.',
      });
      return;
    }
    const type: BulletinCategoryType = matchedType;

    if (!ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({ error: 'Estado de publicación inválido.' });
      return;
    }

    const authorObj = (body.author ?? {}) as Record<string, unknown>;
    const configuredAuthors = isPress
      ? getConfiguredPressAuthors(store)
      : getConfiguredBlogAuthors(store);
    const rawAuthorName =
      sanitizeText(authorObj.name, 120) ||
      configuredAuthors[0] ||
      (isPress ? 'Coordinación de Prensa AHEZ' : 'Equipo Editorial AHEZ');
    const matchedAuthor = configuredAuthors.find(
      (item) => item.toLowerCase() === rawAuthorName.toLowerCase()
    );
    if (!matchedAuthor) {
      res.status(400).json({
        error: isPress
          ? 'Vocería / autor inválido para Prensa y Eventos.'
          : 'Autor(es) inválido(s) para el Blog.',
      });
      return;
    }
    const authorName = matchedAuthor;
    const authorRole =
      sanitizeText(authorObj.role, 120) ||
      (isPress ? 'Periodista / Divulgación' : 'Investigador Institucional');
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
    const listKey = isPress ? 'pressPosts' : 'blogPosts';
    if (isFeatured) {
      store[listKey] = store[listKey].map((p) => ({ ...p, isFeatured: false }));
    }

    const slug = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);

    const postSiglas = getInstitutionSiglas(
      authorAffiliation || store.systemConfig.institutionName
    );
    const currentCollection = store[listKey];
    const newPost: BlogArticleRecord = {
      id: `${isPress ? 'prn' : 'bol'}-${postSiglas.toLowerCase()}-${crypto.randomUUID()}`,
      slug: slug || `${isPress ? 'prensa' : 'articulo'}-${Date.now()}`,
      articleNumber:
        sanitizeText(body.articleNumber, 60) ||
        `${isPress ? 'Prensa' : 'Art.'} ${String(currentCollection.length + 1).padStart(2, '0')} · ${isPress ? 'AHEZ' : 'Blog'}`,
      type,
      edition: sanitizeText(body.edition, 60) || (isPress ? 'Prensa AHEZ · 2026' : 'Vol. VII · N.º 43'),
      date:
        sanitizeText(body.date, 60) ||
        new Date().toLocaleDateString('es-VE', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }),
      doiOrFolio:
        sanitizeText(body.doiOrFolio, 60) ||
        `${postSiglas}-${isPress ? 'PRN' : 'BOL'}-${new Date().getFullYear()}-${String(currentCollection.length + 1).padStart(3, '0')}`,
      title,
      subtitle: subtitle || summary.slice(0, 140),
      author: {
        name: authorName,
        role: authorRole,
        affiliation: authorAffiliation,
      },
      authorOrVenue: `${authorName} · ${type}`,
      readingTimeOrSchedule:
        sanitizeText(body.readingTimeOrSchedule, 50) ||
        (isPress ? 'Nota informativa · 4 min' : '6 min de lectura'),
      tags: tags.length > 0 ? tags : isPress ? ['Prensa AHEZ', 'Zulia'] : ['Zulia', 'Archivo Histórico'],
      featuredImage: sanitizeImageUrl(
        body.featuredImage,
        isPress
          ? '/src/assets/images/inst_acervo_historico_1796330263798.jpg'
          : '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg'
      ),
      featuredImageAlt:
        sanitizeText(body.featuredImageAlt, 240) ||
        `${isPress ? 'Fotografía institucional' : 'Ilustración documental'}: ${title}`,
      featuredImageCaption:
        sanitizeText(body.featuredImageCaption, 260) ||
        `Fig. — Registro visual asociado a «${title}».`,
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
          : [
              {
                blockType: 'section',
                heading: isPress ? '01. Desarrollo de la información' : '01. Desarrollo de la investigación',
                paragraphs: [summary],
              },
            ],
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

    store[listKey] = [newPost, ...store[listKey]];
    writeStore(store);
    markStoreHydratedNow();
    const sheetBuilder = isPress ? buildPressSheet : buildBlogSheet;
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      sheetBuilder(isFeatured ? store[listKey] : [newPost], isFeatured),
    ]);
    res.status(201).json({
      post: newPost,
      [listKey]: store[listKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleUpdateEditorialPost = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const listKey = isPress ? 'pressPosts' : 'blogPosts';
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const body = req.body as Record<string, unknown>;
    const idx = store[listKey].findIndex((p) => p.id === id);

    if (idx === -1) {
      res.status(404).json({
        error: isPress ? 'Noticia o evento no encontrado.' : 'Artículo del Blog no encontrado.',
      });
      return;
    }

    const existing = store[listKey][idx];
    const title = sanitizeText(body.title, 220) || existing.title;
    const summary = sanitizeText(body.summary, 1000) || existing.summary;
    const rawType = sanitizeText(body.type, 80) || existing.type;
    const status = (sanitizeText(body.status, 30) || existing.status) as BlogPublishStatus;

    const configuredCategories = isPress
      ? getConfiguredPressCategories(store)
      : getConfiguredBlogThematicLines(store);
    const matchedType =
      configuredCategories.find(
        (line) => line.toLowerCase() === rawType.toLowerCase()
      ) ||
      (rawType.toLowerCase() === existing.type.toLowerCase() ? existing.type : '');

    if (!matchedType || !ALLOWED_BLOG_STATUSES.has(status)) {
      res.status(400).json({
        error: isPress
          ? 'Categoría o estado de publicación inválido.'
          : 'Línea temática o estado de publicación inválido.',
      });
      return;
    }
    const type: BulletinCategoryType = matchedType;

    const authorObj = (body.author ?? existing.author) as Record<string, unknown>;
    const configuredAuthors = isPress
      ? getConfiguredPressAuthors(store)
      : getConfiguredBlogAuthors(store);
    const rawAuthorName = sanitizeText(authorObj.name, 120) || existing.author.name;
    const matchedAuthor =
      configuredAuthors.find(
        (item) => item.toLowerCase() === rawAuthorName.toLowerCase()
      ) ||
      (rawAuthorName.toLowerCase() === existing.author.name.toLowerCase()
        ? existing.author.name
        : '');
    if (!matchedAuthor) {
      res.status(400).json({
        error: isPress
          ? 'Vocería / autor inválido para Prensa y Eventos.'
          : 'Autor(es) inválido(s) para el Blog.',
      });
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
      store[listKey] = store[listKey].map((p) => ({ ...p, isFeatured: false }));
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

    store[listKey][idx] = updated;
    writeStore(store);
    markStoreHydratedNow();
    const sheetBuilder = isPress ? buildPressSheet : buildBlogSheet;
    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      sheetBuilder(isFeatured ? store[listKey] : [updated], isFeatured),
    ]);
    res.json({
      post: updated,
      [listKey]: store[listKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleDeleteEditorialPost = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const listKey = isPress ? 'pressPosts' : 'blogPosts';
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const next = store[listKey].filter((p) => p.id !== id);
    if (next.length === store[listKey].length) {
      res.status(404).json({
        error: isPress ? 'Noticia o evento no encontrado.' : 'Artículo no encontrado.',
      });
      return;
    }
    store[listKey] = next;
    writeStore(store);
    markStoreHydratedNow();
    const sheetsSync = await deleteSheetRowsIfAutoEnabled(
      store,
      isPress ? 'Prensa' : 'Blog',
      isPress ? 'ID_Noticia' : 'ID_Articulo',
      [id]
    );
    res.json({
      [listKey]: store[listKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  // Admin: Blog CRUD
  app.post(
    '/api/admin/blog',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    (req, res) => handleCreateEditorialPost('blog', req, res)
  );
  app.put(
    '/api/admin/blog/:id',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    (req, res) => handleUpdateEditorialPost('blog', req, res)
  );
  app.delete(
    '/api/admin/blog/:id',
    requireAdminAuth,
    requirePermission('blog', 'exportDelete'),
    (req, res) => handleDeleteEditorialPost('blog', req, res)
  );

  // Admin: Prensa y Eventos CRUD
  app.post(
    '/api/admin/press',
    requireAdminAuth,
    requirePermission('press', 'createEdit'),
    (req, res) => handleCreateEditorialPost('press', req, res)
  );
  app.put(
    '/api/admin/press/:id',
    requireAdminAuth,
    requirePermission('press', 'createEdit'),
    (req, res) => handleUpdateEditorialPost('press', req, res)
  );
  app.delete(
    '/api/admin/press/:id',
    requireAdminAuth,
    requirePermission('press', 'exportDelete'),
    (req, res) => handleDeleteEditorialPost('press', req, res)
  );

  // Admin: Newsletter Subscribers & Email Marketing Campaigns (shared across Blog and Prensa y Eventos)
  app.post(
    '/api/admin/newsletter/subscribers',
    requireAdminAuth,
    requireAnyPermission(['blog', 'press'], 'createEdit'),
    async (req, res) => {
      const { store } = await ensureStoreHydratedFromSheets();
      const body = (req.body ?? {}) as Record<string, unknown>;
      const fullName = sanitizeText(body.fullName, 140);
      const email = sanitizeText(body.email, 140).toLowerCase();
      const rawInterest = normalizeNewsletterInterestInput(
        sanitizeText(body.interestArea, 120)
      ) as NewsletterInterestArea;

      if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({
          error: 'Ingrese un nombre completo y un correo electrónico válido.',
        });
        return;
      }

      if (store.newsletterSubscribers.some((s) => s.email.toLowerCase() === email)) {
        res.status(409).json({
          error: 'Este correo ya está registrado en la lista de suscriptores del Blog y Prensa.',
        });
        return;
      }

      const interestArea: NewsletterInterestArea = ALLOWED_NEWSLETTER_INTERESTS.has(rawInterest)
        ? rawInterest
        : 'Blog completo (artículos, noticias y eventos)';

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
    requireAnyPermission(['blog', 'press'], 'createEdit'),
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
      const touchedUsers: RegisteredUser[] = [];
      if (body.status === 'Activo' || body.status === 'Dado de baja') {
        target.status = body.status as NewsletterSubscriberStatus;
        const targetEmail = (target.email || '').trim().toLowerCase();
        if (target.status === 'Dado de baja') {
          const optOutAt = target.unsubscribedAt || new Date().toISOString();
          target.unsubscribedAt = optOutAt;
          for (const user of store.registeredUsers) {
            if ((user.email || '').trim().toLowerCase() === targetEmail) {
              user.emailConsent = false;
              user.emailUnsubscribedAt = optOutAt;
              touchedUsers.push(user);
            }
          }
        } else {
          target.unsubscribedAt = undefined;
          for (const user of store.registeredUsers) {
            if ((user.email || '').trim().toLowerCase() === targetEmail) {
              user.emailConsent = true;
              user.emailUnsubscribedAt = undefined;
              touchedUsers.push(user);
            }
          }
        }
      }

      writeStore(store);
      markStoreHydratedNow();
      const sheetsToSync: GoogleSheetSyncPayload[] = [buildSubscribersSheet([target])];
      if (touchedUsers.length > 0) {
        sheetsToSync.push(buildUsersSheet(touchedUsers));
      }
      const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

      res.json({
        subscriber: target,
        newsletterSubscribers: store.newsletterSubscribers,
        registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
        googleSheets: store.googleSheets,
        sheetsSync,
      });
    }
  );

  app.delete(
    '/api/admin/newsletter/subscribers/:id',
    requireAdminAuth,
    requireAnyPermission(['blog', 'press'], 'exportDelete'),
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

  const resolveRecipientPersonalizationValues = (
    recipient: NewsletterSubscriberRecord,
    store: ArchiveStoreState
  ) => {
    const emailKey = (recipient.email || '').trim().toLowerCase();
    const matchedUser = store.registeredUsers.find(
      (u) => (u.email || '').trim().toLowerCase() === emailKey
    );
    const matchedStaff = store.staffAccounts.find(
      (s) => (s.email || '').trim().toLowerCase() === emailKey
    );

    const fullName =
      (matchedUser ? `${matchedUser.firstName} ${matchedUser.lastName}`.trim() : '') ||
      (matchedStaff?.fullName || '').trim() ||
      (recipient.fullName || '').trim() ||
      'Estimado(a) miembro de nuestra comunidad';

    const firstSpaceIdx = fullName.indexOf(' ');
    const firstName =
      (matchedUser?.firstName || '').trim() ||
      (firstSpaceIdx > 0 ? fullName.slice(0, firstSpaceIdx).trim() : fullName);
    const lastName =
      (matchedUser?.lastName || '').trim() ||
      (firstSpaceIdx > 0 ? fullName.slice(firstSpaceIdx + 1).trim() : '');

    return {
      firstName,
      lastName,
      fullName,
      email: (recipient.email || '').trim(),
      profile:
        (
          matchedUser?.profile ||
          matchedStaff?.department ||
          (recipient.source &&
          recipient.source !== 'Portal Web' &&
          recipient.source !== 'Artículo Blog'
            ? recipient.source
            : 'Suscriptor del Blog')
        ).trim(),
      institution: (
        matchedUser?.institution ||
        matchedStaff?.institution ||
        store.systemConfig.institutionName ||
        'Acervo Histórico del Estado Zulia'
      ).trim(),
      municipality: (matchedUser?.municipality || '').trim(),
      interest: (
        recipient.interestArea || 'Blog completo (artículos, noticias y eventos)'
      ).trim(),
    };
  };

  const applyPersonalizationVariables = (
    template: string,
    values: {
      firstName: string;
      lastName: string;
      fullName: string;
      email: string;
      profile: string;
      institution: string;
      municipality: string;
      interest: string;
    }
  ): string => {
    if (!template) return '';
    const replaced = template
      .replace(/\[\s*(?:nombre|primer_nombre)\s*\]|\{\{\s*primer_nombre\s*\}\}/gi, values.firstName)
      .replace(/\[\s*apellidos?\s*\]|\{\{\s*apellidos?\s*\}\}/gi, values.lastName)
      .replace(/\[\s*nombre_completo\s*\]|\{\{\s*nombre(?:_completo)?\s*\}\}/gi, values.fullName)
      .replace(/\[\s*(?:correo|email)\s*\]|\{\{\s*(?:correo|email)\s*\}\}/gi, values.email)
      .replace(/\[\s*perfil\s*\]|\{\{\s*perfil\s*\}\}/gi, values.profile)
      .replace(/\[\s*instituci[oó]n\s*\]|\{\{\s*instituci[oó]n\s*\}\}/gi, values.institution)
      .replace(/\[\s*municipio\s*\]|\{\{\s*municipio\s*\}\}/gi, values.municipality)
      .replace(/\[\s*inter[eé]s\s*\]|\{\{\s*inter[eé]s\s*\}\}/gi, values.interest);

    return replaced
      .replace(/[^\S\r\n]{2,}/g, ' ')
      .replace(/[^\S\r\n]+([,.;:!?])/g, '$1')
      .trim();
  };

  const CAMPAIGN_VARIABLE_REGEX =
    /\[\s*(?:nombre|primer_nombre|apellidos?|nombre_completo|correo|email|perfil|instituci[oó]n|municipio|inter[eé]s)\s*\]|\{\{\s*(?:nombre|primer_nombre|apellidos?|nombre_completo|correo|email|perfil|instituci[oó]n|municipio|inter[eé]s)\s*\}\}/i;

  const sanitizeCampaignBlocks = (raw: unknown): EmailCampaignBlock[] | undefined => {
    if (!Array.isArray(raw)) return undefined;
    const validTypes = new Set<EmailCampaignBlockType>([
      'text',
      'articles',
      'callout',
      'cta',
      'divider',
    ]);
    const blocks: EmailCampaignBlock[] = [];
    for (let i = 0; i < raw.length && blocks.length < 30; i += 1) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const type = sanitizeText(obj.type, 24) as EmailCampaignBlockType;
      if (!validTypes.has(type)) continue;
      const id = sanitizeText(obj.id, 80) || `blk-${i + 1}`;
      const heading = sanitizeText(obj.heading, 200);
      const content = sanitizeText(obj.content, 3000);
      const ctaLabel = sanitizeText(obj.ctaLabel, 80);
      const ctaUrl = sanitizeOptionalCtaUrl(sanitizeText(obj.ctaUrl, 500));
      blocks.push({
        id,
        type,
        ...(heading ? { heading } : {}),
        ...(content ? { content } : {}),
        ...(ctaLabel ? { ctaLabel } : {}),
        ...(ctaUrl ? { ctaUrl } : {}),
      });
    }
    return blocks.length > 0 ? blocks : undefined;
  };

  const deriveIntroFromBlocks = (blocks?: EmailCampaignBlock[]): string => {
    if (!blocks || blocks.length === 0) return '';
    return blocks
      .filter((b) => b.type === 'text' || b.type === 'callout')
      .map((b) => [b.heading?.trim(), b.content?.trim()].filter(Boolean).join('\n'))
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 2400);
  };

  const campaignBlocksHaveContent = (blocks?: EmailCampaignBlock[]): boolean => {
    if (!blocks || blocks.length === 0) return false;
    return blocks.some(
      (b) =>
        ((b.type === 'text' || b.type === 'callout') &&
          (Boolean(b.content?.trim()) || Boolean(b.heading?.trim()))) ||
        (b.type === 'cta' && Boolean(b.ctaLabel?.trim()) && Boolean(b.ctaUrl?.trim()))
    );
  };

  const executeCampaignDispatch = async (params: {
    store: ArchiveStoreState;
    campaign: NewsletterCampaignRecord;
    targetSubscribers: NewsletterSubscriberRecord[];
    selectedArticles: BlogArticleRecord[];
    segmentLabel: string;
    actorName: string;
    shareUrl?: string;
    portalBaseUrl?: string;
    campaignKind?: 'blog' | 'press';
  }): Promise<NewsletterCampaignRecord> => {
    const {
      store,
      campaign,
      targetSubscribers,
      selectedArticles,
      segmentLabel,
      actorName,
      shareUrl,
      portalBaseUrl,
      campaignKind = 'blog',
    } = params;
    const isPressCampaign = campaignKind === 'press';
    const campaignListKey = isPressCampaign ? 'pressCampaigns' : 'newsletterCampaigns';
    const isBirthdayCampaign = campaign.segment === 'Cumpleaños';
    const blocksHaveToken = (campaign.blocks ?? []).some(
      (b) =>
        CAMPAIGN_VARIABLE_REGEX.test(b.heading || '') ||
        CAMPAIGN_VARIABLE_REGEX.test(b.content || '') ||
        CAMPAIGN_VARIABLE_REGEX.test(b.ctaLabel || '')
    );
    const hasPersonalizationToken =
      isBirthdayCampaign ||
      blocksHaveToken ||
      CAMPAIGN_VARIABLE_REGEX.test(campaign.subject) ||
      CAMPAIGN_VARIABLE_REGEX.test(campaign.introText);
    const resolvedPortalOrigin = (
      portalBaseUrl ||
      (shareUrl ? shareUrl.replace(/\/#(?:blog|prensa)\/?$/i, '') : '') ||
      resolvePortalBaseUrl()
    ).replace(/\/+$/, '');

    const personalizeBlocks = (
      blocks: EmailCampaignBlock[] | undefined,
      values: ReturnType<typeof resolveRecipientPersonalizationValues>
    ): EmailCampaignBlock[] | undefined => {
      if (!blocks || blocks.length === 0) return undefined;
      return blocks.map((block) => ({
        ...block,
        ...(block.heading
          ? { heading: applyPersonalizationVariables(block.heading, values) }
          : {}),
        ...(block.content
          ? { content: applyPersonalizationVariables(block.content, values) }
          : {}),
        ...(block.ctaLabel
          ? { ctaLabel: applyPersonalizationVariables(block.ctaLabel, values) }
          : {}),
      }));
    };

    const buildContentForRecipient = (recipient: NewsletterSubscriberRecord) => {
      const personalValues = hasPersonalizationToken
        ? resolveRecipientPersonalizationValues(recipient, store)
        : null;
      const personalizedSubject =
        hasPersonalizationToken && personalValues
          ? applyPersonalizationVariables(campaign.subject, personalValues)
          : campaign.subject;
      const personalizedIntro =
        hasPersonalizationToken && personalValues
          ? applyPersonalizationVariables(campaign.introText, personalValues)
          : campaign.introText;
      const personalizedBlocks =
        hasPersonalizationToken && personalValues
          ? personalizeBlocks(campaign.blocks, personalValues)
          : campaign.blocks;
      const { unsubscribeUrl, listUnsubscribeUrl } = buildRecipientUnsubscribeLinks(
        resolvedPortalOrigin,
        recipient.email
      );
      const content = buildNewsletterEmailContent({
        institutionName: store.systemConfig.institutionName,
        institutionSubtitle: store.systemConfig.subtitle,
        institutionCity: store.systemConfig.city,
        institutionAddress: store.systemConfig.address,
        institutionHours: store.systemConfig.hours,
        institutionPhone: store.systemConfig.phone,
        institutionEmail: store.systemConfig.email,
        shareUrl,
        unsubscribeUrl,
        subject: personalizedSubject,
        introText: personalizedIntro,
        blocks: personalizedBlocks,
        segmentLabel,
        ctaLabel: campaign.ctaLabel,
        ctaUrl: campaign.ctaUrl,
        isBirthdayCampaign,
        campaignKind,
        articles: selectedArticles,
      });
      return {
        subject: personalizedSubject,
        htmlBody: content.htmlBody,
        textBody: content.textBody,
        unsubscribeUrl,
        listUnsubscribeUrl,
      };
    };

    const fallbackSampleValues = {
      firstName: 'Estimado(a)',
      lastName: 'investigador(a)',
      fullName: 'Estimado(a) investigador(a)',
      email: store.systemConfig.email,
      profile: 'Investigador',
      institution: store.systemConfig.institutionName,
      municipality: store.systemConfig.city,
      interest: 'Blog completo (artículos, noticias y eventos)',
    };

    const fallbackSampleContent = buildNewsletterEmailContent({
      institutionName: store.systemConfig.institutionName,
      institutionSubtitle: store.systemConfig.subtitle,
      institutionCity: store.systemConfig.city,
      institutionAddress: store.systemConfig.address,
      institutionHours: store.systemConfig.hours,
      institutionPhone: store.systemConfig.phone,
      institutionEmail: store.systemConfig.email,
      shareUrl,
      unsubscribeUrl: targetSubscribers[0]
        ? buildRecipientUnsubscribeLinks(resolvedPortalOrigin, targetSubscribers[0].email)
            .unsubscribeUrl
        : undefined,
      subject: applyPersonalizationVariables(campaign.subject, fallbackSampleValues),
      introText: applyPersonalizationVariables(campaign.introText, fallbackSampleValues),
      blocks: personalizeBlocks(campaign.blocks, fallbackSampleValues),
      segmentLabel,
      ctaLabel: campaign.ctaLabel,
      ctaUrl: campaign.ctaUrl,
      isBirthdayCampaign,
      campaignKind,
      articles: selectedArticles,
    });

    const directMailStatus = getDirectMailConfigStatus();
    const nowIso = new Date().toISOString();
    let sentCount = 0;
    let failedCount = 0;
    let status: NewsletterCampaignRecord['status'] = 'Registrada (sin webhook)';
    let deliveryDetails =
      'Campaña guardada en historial. Configure el envío directo por Gmail (GMAIL_USER / GMAIL_APP_PASSWORD) o el Web App de Google Apps Script para enviar correos automáticamente.';

    const personalizedRecipients = targetSubscribers.map((s) => {
      const personal = buildContentForRecipient(s);
      return {
        email: s.email,
        name: s.fullName,
        subject: personal.subject,
        htmlBody: personal.htmlBody,
        textBody: personal.textBody,
        unsubscribeUrl: personal.unsubscribeUrl,
        listUnsubscribeUrl: personal.listUnsubscribeUrl,
      };
    });

    if (directMailStatus.configured) {
      const smtpRes = await sendNewsletterViaDirectSmtp({
        subject: campaign.subject,
        htmlBody: fallbackSampleContent.htmlBody,
        textBody: fallbackSampleContent.textBody,
        senderName: store.systemConfig.institutionName,
        recipients: personalizedRecipients,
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

      if (sentCount > 0 && !isBirthdayCampaign) {
        const deliveredSet = new Set(targetSubscribers.map((s) => s.id));
        store.newsletterSubscribers = store.newsletterSubscribers.map((s) =>
          deliveredSet.has(s.id) ? { ...s, lastSentAt: nowIso } : s
        );
      }
    } else if (store.googleSheets.webhookUrl) {
      const dispatchRes = await sendNewsletterViaGoogleAppsScript(
        store.googleSheets.webhookUrl,
        {
          subject: personalizedRecipients[0]?.subject || campaign.subject,
          htmlBody:
            personalizedRecipients[0]?.htmlBody || fallbackSampleContent.htmlBody,
          textBody:
            personalizedRecipients[0]?.textBody || fallbackSampleContent.textBody,
          senderName: store.systemConfig.institutionName,
          recipients: personalizedRecipients.map((r) => ({
            email: r.email,
            name: r.name,
            subject: r.subject,
            htmlBody: r.htmlBody,
            textBody: r.textBody,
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
        deliveryDetails = isBirthdayCampaign
          ? `Felicitación enviada a ${sentCount} destinatario(s)${
              failedCount > 0 ? ` (${failedCount} con error).` : '.'
            }`
          : dispatchRes.message;

        if (sentCount > 0 && !isBirthdayCampaign) {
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

    const existingIdx = store[campaignListKey].findIndex(
      (c) => c.id === updatedCampaign.id
    );
    if (existingIdx >= 0) {
      store[campaignListKey][existingIdx] = updatedCampaign;
    } else {
      store[campaignListKey] = [updatedCampaign, ...store[campaignListKey]];
    }

    writeStore(store);
    markStoreHydratedNow();

    return updatedCampaign;
  };

  // Shared Email Marketing Campaign handlers for Blog and Prensa y Eventos
  const handleCreateCampaignDraft = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const postListKey = isPress ? 'pressPosts' : 'blogPosts';
    const campaignListKey = isPress ? 'pressCampaigns' : 'newsletterCampaigns';
    const sheetBuilder = isPress ? buildPressCampaignsSheet : buildCampaignsSheet;
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const body = (req.body ?? {}) as Record<string, unknown>;

    const campaignName = sanitizeText(body.campaignName, 160);
    const subject = sanitizeText(body.subject, 200);
    const blocks = sanitizeCampaignBlocks(body.blocks);
    const introText = sanitizeText(body.introText, 2400) || deriveIntroFromBlocks(blocks);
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

    const selectedArticles = store[postListKey].filter((p) =>
      rawArticleIds.includes(p.id)
    );
    if (selectedArticles.length === 0 && !introText && !campaignBlocksHaveContent(blocks)) {
      res.status(400).json({
        error: isPress
          ? 'Seleccione al menos una noticia o evento de Prensa o redacte contenido en algún bloque.'
          : 'Seleccione al menos un artículo del Blog o redacte contenido en algún bloque.',
      });
      return;
    }

    const resolved = resolveCampaignSegmentation({
      subscribers: store.newsletterSubscribers,
      registeredUsers: store.registeredUsers,
      staffAccounts: store.staffAccounts,
      rawSegment: sanitizeText(body.segment, 120),
      rawTargetInterests: body.targetInterests,
      includeFullBulletinSubscribers,
      rawRecipientIds: body.recipientIds,
    });

    const cmpSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
    const draftCampaign: NewsletterCampaignRecord = {
      id: `${isPress ? 'cmpp' : 'cmp'}-${cmpSiglas.toLowerCase()}-${crypto.randomUUID()}`,
      campaignName: campaignName || subject,
      subject,
      introText,
      ...(blocks ? { blocks } : {}),
      ctaLabel: ctaLabel || undefined,
      ctaUrl: ctaUrl || undefined,
      articleIds: selectedArticles.map((a) => a.id),
      articleTitles: selectedArticles.map((a) => a.title),
      segment: resolved.segment,
      targetInterests:
        resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
      includeFullBulletinSubscribers,
      recipientIds:
        (resolved.segment === 'Selección manual' || resolved.segment === 'Cumpleaños') &&
        resolved.recipientIds.length > 0
          ? resolved.recipientIds
          : undefined,
      recipientCount: resolved.targetSubscribers.length,
      sentCount: 0,
      failedCount: 0,
      status: 'Borrador',
      deliveryDetails: `Borrador listo para ${resolved.targetSubscribers.length} destinatario(s) en «${resolved.segmentLabel}».`,
      createdAt: new Date().toISOString(),
      sentBy:
        authReq.adminStaff?.fullName ||
        (isPress ? 'Coordinación de Prensa AHEZ' : 'Equipo Editorial AHEZ'),
    };

    store[campaignListKey] = [draftCampaign, ...store[campaignListKey]];
    writeStore(store);
    markStoreHydratedNow();

    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      sheetBuilder([draftCampaign]),
    ]);

    res.status(201).json({
      campaign: draftCampaign,
      [campaignListKey]: store[campaignListKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleUpdateCampaignDraft = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const postListKey = isPress ? 'pressPosts' : 'blogPosts';
    const campaignListKey = isPress ? 'pressCampaigns' : 'newsletterCampaigns';
    const sheetBuilder = isPress ? buildPressCampaignsSheet : buildCampaignsSheet;
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const id = sanitizeText(req.params.id, 100);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const idx = store[campaignListKey].findIndex((c) => c.id === id);

    if (idx === -1) {
      res.status(404).json({ error: 'Campaña no encontrada.' });
      return;
    }

    const existing = store[campaignListKey][idx];
    const campaignName = sanitizeText(body.campaignName, 160) || existing.campaignName;
    const subject = sanitizeText(body.subject, 200) || existing.subject;
    const blocks =
      body.blocks !== undefined ? sanitizeCampaignBlocks(body.blocks) : existing.blocks;
    const introText =
      body.introText !== undefined
        ? sanitizeText(body.introText, 2400) || deriveIntroFromBlocks(blocks)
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

    const selectedArticles = store[postListKey].filter((p) =>
      rawArticleIds.includes(p.id)
    );
    if (selectedArticles.length === 0 && !introText && !campaignBlocksHaveContent(blocks)) {
      res.status(400).json({
        error: isPress
          ? 'Seleccione al menos una noticia o evento de Prensa o redacte contenido en algún bloque.'
          : 'Seleccione al menos un artículo del Blog o redacte contenido en algún bloque.',
      });
      return;
    }

    const resolved = resolveCampaignSegmentation({
      subscribers: store.newsletterSubscribers,
      registeredUsers: store.registeredUsers,
      staffAccounts: store.staffAccounts,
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
      ...(blocks ? { blocks } : { blocks: undefined }),
      ctaLabel: ctaLabel || undefined,
      ctaUrl: ctaUrl || undefined,
      articleIds: selectedArticles.map((a) => a.id),
      articleTitles: selectedArticles.map((a) => a.title),
      segment: resolved.segment,
      targetInterests:
        resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
      includeFullBulletinSubscribers,
      recipientIds:
        (resolved.segment === 'Selección manual' || resolved.segment === 'Cumpleaños') &&
        resolved.recipientIds.length > 0
          ? resolved.recipientIds
          : undefined,
      recipientCount: resolved.targetSubscribers.length,
      status: existing.status === 'Enviada' ? existing.status : 'Borrador',
      deliveryDetails:
        existing.status === 'Enviada'
          ? existing.deliveryDetails
          : `Borrador actualizado para ${resolved.targetSubscribers.length} destinatario(s) en «${resolved.segmentLabel}».`,
      sentBy: authReq.adminStaff?.fullName || existing.sentBy,
    };

    store[campaignListKey][idx] = updated;
    writeStore(store);
    markStoreHydratedNow();

    const sheetsSync = await syncSheetsIfAutoEnabled(store, [
      sheetBuilder([updated]),
    ]);

    res.json({
      campaign: updated,
      [campaignListKey]: store[campaignListKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleSendSavedCampaign = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const postListKey = isPress ? 'pressPosts' : 'blogPosts';
    const campaignListKey = isPress ? 'pressCampaigns' : 'newsletterCampaigns';
    const sheetBuilder = isPress ? buildPressCampaignsSheet : buildCampaignsSheet;
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const id = sanitizeText(req.params.id, 100);
    const existing = store[campaignListKey].find((c) => c.id === id);

    if (!existing) {
      res.status(404).json({ error: 'Campaña no encontrada.' });
      return;
    }

    const resolved = resolveCampaignSegmentation({
      subscribers: store.newsletterSubscribers,
      registeredUsers: store.registeredUsers,
      staffAccounts: store.staffAccounts,
      rawSegment: existing.segment,
      rawTargetInterests: existing.targetInterests,
      includeFullBulletinSubscribers: existing.includeFullBulletinSubscribers !== false,
      rawRecipientIds: existing.recipientIds,
    });

    if (resolved.targetSubscribers.length === 0) {
      res.status(400).json({
        error:
          existing.segment === 'Cumpleaños'
            ? 'No existen usuarios o funcionarios activos seleccionados ni cumpleañeros con fecha registrada para hoy.'
            : 'No existen suscriptores activos en la segmentación configurada para esta campaña.',
      });
      return;
    }

    const selectedArticles = store[postListKey].filter((p) =>
      existing.articleIds.includes(p.id)
    );

    const portalBaseUrl = resolvePortalBaseUrl(req);
    const shareUrl = `${portalBaseUrl}/${isPress ? '#prensa' : '#blog'}`;

    const sentCampaign = await executeCampaignDispatch({
      store,
      campaign: existing,
      targetSubscribers: resolved.targetSubscribers,
      selectedArticles,
      segmentLabel: resolved.segmentLabel,
      actorName:
        authReq.adminStaff?.fullName ||
        (isPress ? 'Coordinación de Prensa AHEZ' : 'Equipo Editorial AHEZ'),
      shareUrl,
      portalBaseUrl,
      campaignKind: kind,
    });

    const sheetsToSync: GoogleSheetSyncPayload[] = [
      sheetBuilder([sentCampaign]),
    ];
    if (sentCampaign.sentCount > 0 && sentCampaign.segment !== 'Cumpleaños') {
      sheetsToSync.push(buildSubscribersSheet(store.newsletterSubscribers, true));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

    res.json({
      campaign: sentCampaign,
      [campaignListKey]: store[campaignListKey],
      newsletterSubscribers: store.newsletterSubscribers,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleDeleteSavedCampaign = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const campaignListKey = isPress ? 'pressCampaigns' : 'newsletterCampaigns';
    const { store } = await ensureStoreHydratedFromSheets();
    const id = sanitizeText(req.params.id, 100);
    const target = store[campaignListKey].find((c) => c.id === id);

    if (!target) {
      res.status(404).json({ error: 'Campaña no encontrada.' });
      return;
    }

    store[campaignListKey] = store[campaignListKey].filter((c) => c.id !== id);
    writeStore(store);
    markStoreHydratedNow();

    const sheetsSync = await deleteSheetRowsIfAutoEnabled(
      store,
      isPress ? 'Campanas_Prensa' : 'Campanas',
      'ID_Campana',
      [id]
    );

    res.json({
      [campaignListKey]: store[campaignListKey],
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  const handleSendImmediateCampaign = async (
    kind: 'blog' | 'press',
    req: Request,
    res: Response
  ) => {
    const isPress = kind === 'press';
    const postListKey = isPress ? 'pressPosts' : 'blogPosts';
    const campaignListKey = isPress ? 'pressCampaigns' : 'newsletterCampaigns';
    const sheetBuilder = isPress ? buildPressCampaignsSheet : buildCampaignsSheet;
    const { store } = await ensureStoreHydratedFromSheets();
    const authReq = req as AuthenticatedRequest;
    const body = (req.body ?? {}) as Record<string, unknown>;

    const campaignId = sanitizeText(body.campaignId, 100);
    const campaignName = sanitizeText(body.campaignName, 160);
    const subject = sanitizeText(body.subject, 200);
    const blocks = sanitizeCampaignBlocks(body.blocks);
    const introText = sanitizeText(body.introText, 2400) || deriveIntroFromBlocks(blocks);
    const ctaLabel = sanitizeText(body.ctaLabel, 80);
    const ctaUrl = sanitizeOptionalCtaUrl(sanitizeText(body.ctaUrl, 500));
    const rawArticleIds = Array.isArray(body.articleIds)
      ? body.articleIds.map((id) => sanitizeText(id, 100)).filter(Boolean)
      : [];
    const includeFullBulletinSubscribers =
      body.includeFullBulletinSubscribers !== false;

    if (!subject) {
      res.status(400).json({
        error: isPress
          ? 'Indique el asunto del correo electrónico para enviar Prensa y Eventos.'
          : 'Indique el asunto del correo electrónico para enviar el Blog.',
      });
      return;
    }

    const selectedArticles = store[postListKey].filter((p) =>
      rawArticleIds.includes(p.id)
    );
    if (selectedArticles.length === 0 && !introText && !campaignBlocksHaveContent(blocks)) {
      res.status(400).json({
        error: isPress
          ? 'Seleccione al menos una noticia o evento de Prensa o redacte contenido en algún bloque.'
          : 'Seleccione al menos un artículo del Blog o redacte contenido en algún bloque.',
      });
      return;
    }

    const resolved = resolveCampaignSegmentation({
      subscribers: store.newsletterSubscribers,
      registeredUsers: store.registeredUsers,
      staffAccounts: store.staffAccounts,
      rawSegment: sanitizeText(body.segment, 120),
      rawTargetInterests: body.targetInterests,
      includeFullBulletinSubscribers,
      rawRecipientIds: body.recipientIds,
    });

    if (resolved.targetSubscribers.length === 0) {
      res.status(400).json({
        error:
          resolved.segment === 'Cumpleaños'
            ? 'No existen usuarios o funcionarios activos seleccionados ni cumpleañeros con fecha registrada para hoy.'
            : 'No existen suscriptores activos en el segmento seleccionado para realizar el envío.',
      });
      return;
    }

    const sendCmpSiglas = getInstitutionSiglas(store.systemConfig.institutionName);
    const baseCampaign: NewsletterCampaignRecord = {
      id:
        campaignId && store[campaignListKey].some((c) => c.id === campaignId)
          ? campaignId
          : `${isPress ? 'cmpp' : 'cmp'}-${sendCmpSiglas.toLowerCase()}-${crypto.randomUUID()}`,
      campaignName: campaignName || subject,
      subject,
      introText,
      ...(blocks ? { blocks } : {}),
      ctaLabel: ctaLabel || undefined,
      ctaUrl: ctaUrl || undefined,
      articleIds: selectedArticles.map((a) => a.id),
      articleTitles: selectedArticles.map((a) => a.title),
      segment: resolved.segment,
      targetInterests:
        resolved.targetInterests.length > 0 ? resolved.targetInterests : undefined,
      includeFullBulletinSubscribers,
      recipientIds:
        (resolved.segment === 'Selección manual' || resolved.segment === 'Cumpleaños') &&
        resolved.recipientIds.length > 0
          ? resolved.recipientIds
          : undefined,
      recipientCount: resolved.targetSubscribers.length,
      sentCount: 0,
      failedCount: 0,
      status: 'Borrador',
      deliveryDetails: '',
      createdAt: new Date().toISOString(),
      sentBy:
        authReq.adminStaff?.fullName ||
        (isPress ? 'Coordinación de Prensa AHEZ' : 'Equipo Editorial AHEZ'),
    };

    const portalBaseUrl = resolvePortalBaseUrl(req);
    const shareUrl = `${portalBaseUrl}/${isPress ? '#prensa' : '#blog'}`;

    const campaign = await executeCampaignDispatch({
      store,
      campaign: baseCampaign,
      targetSubscribers: resolved.targetSubscribers,
      selectedArticles,
      segmentLabel: resolved.segmentLabel,
      actorName:
        authReq.adminStaff?.fullName ||
        (isPress ? 'Coordinación de Prensa AHEZ' : 'Equipo Editorial AHEZ'),
      shareUrl,
      portalBaseUrl,
      campaignKind: kind,
    });

    const sheetsToSync: GoogleSheetSyncPayload[] = [
      sheetBuilder([campaign]),
    ];
    if (campaign.sentCount > 0 && campaign.segment !== 'Cumpleaños') {
      sheetsToSync.push(buildSubscribersSheet(store.newsletterSubscribers, true));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);

    res.status(201).json({
      campaign,
      [campaignListKey]: store[campaignListKey],
      newsletterSubscribers: store.newsletterSubscribers,
      googleSheets: store.googleSheets,
      sheetsSync,
    });
  };

  // Blog Campaign routes
  app.post(
    '/api/admin/newsletter/campaigns',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    (req, res) => handleCreateCampaignDraft('blog', req, res)
  );
  app.put(
    '/api/admin/newsletter/campaigns/:id',
    requireAdminAuth,
    requirePermission('blog', 'createEdit'),
    (req, res) => handleUpdateCampaignDraft('blog', req, res)
  );
  app.post(
    '/api/admin/newsletter/campaigns/:id/send',
    requireAdminAuth,
    requirePermission('blog', 'approveManage'),
    (req, res) => handleSendSavedCampaign('blog', req, res)
  );
  app.delete(
    '/api/admin/newsletter/campaigns/:id',
    requireAdminAuth,
    requirePermission('blog', 'exportDelete'),
    (req, res) => handleDeleteSavedCampaign('blog', req, res)
  );
  app.post(
    '/api/admin/newsletter/send',
    requireAdminAuth,
    requirePermission('blog', 'approveManage'),
    (req, res) => handleSendImmediateCampaign('blog', req, res)
  );

  // Prensa y Eventos Campaign routes
  app.post(
    '/api/admin/press/campaigns',
    requireAdminAuth,
    requirePermission('press', 'createEdit'),
    (req, res) => handleCreateCampaignDraft('press', req, res)
  );
  app.put(
    '/api/admin/press/campaigns/:id',
    requireAdminAuth,
    requirePermission('press', 'createEdit'),
    (req, res) => handleUpdateCampaignDraft('press', req, res)
  );
  app.post(
    '/api/admin/press/campaigns/:id/send',
    requireAdminAuth,
    requirePermission('press', 'approveManage'),
    (req, res) => handleSendSavedCampaign('press', req, res)
  );
  app.delete(
    '/api/admin/press/campaigns/:id',
    requireAdminAuth,
    requirePermission('press', 'exportDelete'),
    (req, res) => handleDeleteSavedCampaign('press', req, res)
  );
  app.post(
    '/api/admin/press/send',
    requireAdminAuth,
    requirePermission('press', 'approveManage'),
    (req, res) => handleSendImmediateCampaign('press', req, res)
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
      Boolean(profile.permissions.press?.approveManage) ||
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

      for (let i = 0; i < rawItems.length; i += 1) {
        const raw = (rawItems[i] ?? {}) as Record<string, unknown>;
        const rowLabel = `Fila ${i + 1}`;
        const title = sanitizeText(raw.title, 260);
        const topographicSignature = sanitizeText(raw.topographicSignature, 100);

        if (!title) {
          skippedCount += 1;
          rowErrors.push(
            `${rowLabel}: falta Título (omitida).`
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
        const baseClass: InventoryClassType =
          rawClassText || store.systemConfig.inventoryClasses?.[0] || 'Libro';
        const recordClass = canonicalizeConfigOption(
          baseClass,
          store.systemConfig.inventoryClasses
        );
        const requestedSubFondo = canonicalizeConfigOption(
          sanitizeText(raw.subFondo, 140),
          store.systemConfig.inventoryCollections
        );
        const requestedCollection = sanitizeText(raw.collection, 140);
        const configuredAccessibilityNames = (
          store.systemConfig.inventoryAccessibilityOptions ?? DEFAULT_ACCESSIBILITY_OPTIONS
        ).map((opt) => opt.name);
        const requestedConservationState = canonicalizeConfigOption(
          sanitizeText(raw.conservationState, 120) ||
            store.systemConfig.inventoryConservationStates?.[1] ||
            DEFAULT_CONSERVATION_STATES[1],
          store.systemConfig.inventoryConservationStates ?? DEFAULT_CONSERVATION_STATES
        );
        const requestedAccessibility = canonicalizeConfigOption(
          sanitizeText(raw.accessibility, 120) ||
            configuredAccessibilityNames[0] ||
            DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
          configuredAccessibilityNames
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
            subFondo:
              raw.subFondo !== undefined
                ? requestedSubFondo
                : existing.subFondo || '',
            collection:
              raw.collection !== undefined
                ? requestedCollection
                : existing.collection || '',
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
            conservationState:
              raw.conservationState !== undefined
                ? requestedConservationState
                : existing.conservationState || DEFAULT_CONSERVATION_STATES[1],
            accessibility:
              raw.accessibility !== undefined
                ? requestedAccessibility
                : existing.accessibility || DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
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
          subFondo: requestedSubFondo,
          collection: requestedCollection,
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
          conservationState: requestedConservationState,
          accessibility: requestedAccessibility,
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

      if (!title) {
        res.status(400).json({
          error: 'Ingrese al menos el Título del ejemplar.',
        });
        return;
      }

      if (!recordClass) {
        res.status(400).json({
          error: 'Seleccione un tipo de registro válido.',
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
        subFondo: canonicalizeConfigOption(
          sanitizeText(body.subFondo, 140),
          store.systemConfig.inventoryCollections
        ),
        collection: sanitizeText(body.collection, 140),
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
        conservationState: canonicalizeConfigOption(
          sanitizeText(body.conservationState, 120) ||
            store.systemConfig.inventoryConservationStates?.[1] ||
            DEFAULT_CONSERVATION_STATES[1],
          store.systemConfig.inventoryConservationStates ?? DEFAULT_CONSERVATION_STATES
        ),
        accessibility: canonicalizeConfigOption(
          sanitizeText(body.accessibility, 120) ||
            store.systemConfig.inventoryAccessibilityOptions?.[0]?.name ||
            DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
          (
            store.systemConfig.inventoryAccessibilityOptions ??
            DEFAULT_ACCESSIBILITY_OPTIONS
          ).map((opt) => opt.name)
        ),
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

      if (!title) {
        res.status(400).json({
          error: 'El Título es obligatorio.',
        });
        return;
      }

      if (!recordClass) {
        res.status(400).json({
          error: 'Seleccione un tipo de registro válido.',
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
        subFondo:
          body.subFondo !== undefined
            ? canonicalizeConfigOption(
                sanitizeText(body.subFondo, 140),
                store.systemConfig.inventoryCollections
              )
            : existing.subFondo || '',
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
        conservationState:
          body.conservationState !== undefined
            ? canonicalizeConfigOption(
                sanitizeText(body.conservationState, 120) ||
                  existing.conservationState ||
                  DEFAULT_CONSERVATION_STATES[1],
                store.systemConfig.inventoryConservationStates ??
                  DEFAULT_CONSERVATION_STATES
              )
            : existing.conservationState || DEFAULT_CONSERVATION_STATES[1],
        accessibility:
          body.accessibility !== undefined
            ? canonicalizeConfigOption(
                sanitizeText(body.accessibility, 120) ||
                  existing.accessibility ||
                  DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
                (
                  store.systemConfig.inventoryAccessibilityOptions ??
                  DEFAULT_ACCESSIBILITY_OPTIONS
                ).map((opt) => opt.name)
              )
            : existing.accessibility || DEFAULT_ACCESSIBILITY_OPTIONS[0].name,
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

    const birthDateCheck = sanitizeOptionalBirthDate(body.birthDate);
    if (!birthDateCheck.valid) {
      res.status(400).json({
        error: 'Ingrese una fecha de cumpleaños válida (YYYY-MM-DD).',
      });
      return;
    }

    const emailConsent =
      body.emailConsent !== undefined ? Boolean(body.emailConsent) : false;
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
      emailConsent,
      ...(birthDateCheck.value ? { birthDate: birthDateCheck.value } : {}),
      ...(passwordCreds
        ? { passwordSalt: passwordCreds.salt, passwordHash: passwordCreds.hash }
        : {}),
      createdAt: new Date().toISOString(),
    };

    store.registeredUsers = [newUser, ...store.registeredUsers];

    const normalizedEmail = email.trim().toLowerCase();
    const existingSubIdx = store.newsletterSubscribers.findIndex(
      (s) => s.email.trim().toLowerCase() === normalizedEmail
    );
    let syncedSubscriber: NewsletterSubscriberRecord | null = null;
    if (emailConsent) {
      if (existingSubIdx >= 0) {
        const updatedSub: NewsletterSubscriberRecord = {
          ...store.newsletterSubscribers[existingSubIdx],
          fullName: `${firstName} ${lastName}`.trim(),
          status: 'Activo',
          unsubscribedAt: undefined,
        };
        store.newsletterSubscribers[existingSubIdx] = updatedSub;
        syncedSubscriber = updatedSub;
      } else {
        const subSiglas = getInstitutionSiglas(
          store.systemConfig.institutionName,
          store.systemConfig.institutionSiglas
        );
        const createdSub: NewsletterSubscriberRecord = {
          id: `sub-${subSiglas.toLowerCase()}-${crypto.randomUUID()}`,
          folio: `BOL-${subSiglas}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          fullName: `${firstName} ${lastName}`.trim(),
          email: normalizedEmail,
          interestArea: 'Blog completo (artículos, noticias y eventos)',
          source: 'Registro de Usuario',
          status: 'Activo',
          createdAt: new Date().toISOString(),
        };
        store.newsletterSubscribers = [createdSub, ...store.newsletterSubscribers];
        syncedSubscriber = createdSub;
      }
    } else if (existingSubIdx >= 0) {
      const optOutAt =
        store.newsletterSubscribers[existingSubIdx].unsubscribedAt ||
        new Date().toISOString();
      const updatedSub: NewsletterSubscriberRecord = {
        ...store.newsletterSubscribers[existingSubIdx],
        status: 'Dado de baja',
        unsubscribedAt: optOutAt,
      };
      store.newsletterSubscribers[existingSubIdx] = updatedSub;
      syncedSubscriber = updatedSub;
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsToSync: GoogleSheetSyncPayload[] = [buildUsersSheet([newUser])];
    if (syncedSubscriber) {
      sheetsToSync.push(buildSubscribersSheet([syncedSubscriber]));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);
    res.status(201).json({
      user: sanitizeRegisteredUserForClient(newUser),
      registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
      newsletterSubscribers: store.newsletterSubscribers,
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
    if (body.birthDate !== undefined) {
      const birthDateCheck = sanitizeOptionalBirthDate(body.birthDate);
      if (!birthDateCheck.valid) {
        res.status(400).json({
          error: 'Ingrese una fecha de cumpleaños válida (YYYY-MM-DD).',
        });
        return;
      }
      user.birthDate = birthDateCheck.value || undefined;
    }

    const touchedSubscribers: NewsletterSubscriberRecord[] = [];
    if (typeof body.emailConsent === 'boolean') {
      user.emailConsent = body.emailConsent;
      const targetEmail = (user.email || '').trim().toLowerCase();
      if (body.emailConsent) {
        user.emailUnsubscribedAt = undefined;
        for (const sub of store.newsletterSubscribers) {
          if ((sub.email || '').trim().toLowerCase() === targetEmail) {
            sub.status = 'Activo';
            sub.unsubscribedAt = undefined;
            touchedSubscribers.push(sub);
          }
        }
      } else {
        const optOutAt = user.emailUnsubscribedAt || new Date().toISOString();
        user.emailUnsubscribedAt = optOutAt;
        for (const sub of store.newsletterSubscribers) {
          if ((sub.email || '').trim().toLowerCase() === targetEmail) {
            sub.status = 'Dado de baja';
            sub.unsubscribedAt = optOutAt;
            touchedSubscribers.push(sub);
          }
        }
      }
    }

    writeStore(store);
    markStoreHydratedNow();
    const sheetsToSync: GoogleSheetSyncPayload[] = [buildUsersSheet([user])];
    if (touchedSubscribers.length > 0) {
      sheetsToSync.push(buildSubscribersSheet(touchedSubscribers));
    }
    const sheetsSync = await syncSheetsIfAutoEnabled(store, sheetsToSync);
    res.json({
      user: sanitizeRegisteredUserForClient(user),
      registeredUsers: store.registeredUsers.map(sanitizeRegisteredUserForClient),
      newsletterSubscribers: store.newsletterSubscribers,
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

      const birthDateCheck = sanitizeOptionalBirthDate(body.birthDate);
      if (!birthDateCheck.valid) {
        res.status(400).json({
          error: 'Ingrese una fecha de cumpleaños válida (YYYY-MM-DD).',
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
        ...(birthDateCheck.value ? { birthDate: birthDateCheck.value } : {}),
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
      if (body.birthDate !== undefined) {
        const birthDateCheck = sanitizeOptionalBirthDate(body.birthDate);
        if (!birthDateCheck.valid) {
          res.status(400).json({
            error: 'Ingrese una fecha de cumpleaños válida (YYYY-MM-DD).',
          });
          return;
        }
        target.birthDate = birthDateCheck.value || undefined;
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
