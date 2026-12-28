export type ReservationStatus =
  | 'Pendiente'
  | 'Confirmada'
  | 'En sala'
  | 'Completada'
  | 'Cancelada';

export interface ReservedItem {
  id: string;
  title: string;
  referenceCode: string;
  category: string;
  fundName: string;
  institution?: string;
}

export type UserProfileType =
  | 'Estudiante de primaria'
  | 'Estudiante de secundaria'
  | 'Estudiante universitario'
  | 'Investigador'
  | 'Historiador';

export interface RegisteredUser {
  id: string;
  cedula: string;
  normalizedCedula: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  municipality: string;
  parish: string;
  profile: UserProfileType;
  institution?: string;
  birthDate?: string;
  emailConsent?: boolean;
  emailUnsubscribedAt?: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: string;
}

export interface ReadingRoomReservation {
  id: string;
  reservationCode: string;
  institution?: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // HH:mm
  status: ReservationStatus;
  visitorName: string;
  visitorIdNumber: string;
  visitorEmail: string;
  visitorPhone: string;
  affiliation: string;
  municipality?: string;
  parish?: string;
  userProfile?: UserProfileType;
  registrationType?: 'Usuario Registrado' | 'Usuario No Registrado';
  researchTopic: string;
  internalNotes?: string;
  assignedArchivist?: string;
  items: ReservedItem[];
  createdAt: string;
  sheetsSyncStatus: 'Pendiente' | 'Sincronizado' | 'No configurado' | 'Error';
  sheetsSyncedAt?: string;
}

export type LoanItemConditionStatus =
  | 'En preparación'
  | 'Entregado en sala'
  | 'Devuelto'
  | 'Con observación';

export interface LoanItemRecord {
  id: string;
  title: string;
  referenceCode: string;
  category: string;
  fundName: string;
  institution?: string;
  itemStatus: LoanItemConditionStatus;
  conservationNote?: string;
}

export type LoanStatus =
  | 'Por entregar'
  | 'Activo en sala'
  | 'Devolución parcial'
  | 'Devuelto'
  | 'Con incidencia';

export interface ReadingRoomLoan {
  id: string;
  loanCode: string;
  reservationId: string;
  reservationCode: string;
  institution?: string;
  date: string;
  timeSlot: string;
  tableNumber: string;
  custodianName: string;
  visitorName: string;
  visitorIdNumber: string;
  visitorEmail: string;
  status: LoanStatus;
  checkedOutAt?: string;
  dueTime: string;
  returnedAt?: string;
  notes?: string;
  items: LoanItemRecord[];
  createdAt: string;
}

export interface TimeSlotConfig {
  id: string;
  time: string;
  endTime?: string;
  label: string;
  enabled: boolean;
  capacity: number;
}

export interface BlockedDateConfig {
  date: string;
  reason: string;
}

export interface AvailabilityConfig {
  enabledWeekdays: number[];
  maxItemsPerReservation: number;
  advanceBookingDays: number;
  timeSlots: TimeSlotConfig[];
  blockedDates: BlockedDateConfig[];
}

export interface ArchiveNetworkMember {
  id: string;
  name: string;
  siglas: string;
  city: string;
  custodialScope: string;
  description: string;
  logoUrl: string;
  websiteUrl?: string;
}

export interface InventoryAccessibilityOption {
  id: string;
  name: string;
  description: string;
}

export type ExternalSheetSchemaType =
  | 'decrees'
  | 'naturalizations'
  | 'scientific_articles'
  | 'generic';

export interface ExternalSheetSourceConfig {
  id: string;
  name: string;
  schemaType: ExternalSheetSchemaType;
  sourceUrl: string;
  sheetName: string;
  institution?: string;
  enabledInPublicCatalog: boolean;
  description?: string;
  lastTestedAt?: string;
  lastStatus?: string;
  lastRowCount?: number;
}

export interface GazetteDecreeRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  schemaType: 'decrees';
  rowNumber: number;
  fechaYear: string;
  dia: string;
  mes: string;
  gazetteRomanYear: string;
  gazetteNumber: string;
  gazetteType: string;
  decreeNumber: string;
  ente: string;
  sumario: string;
  transcriptionDate?: string;
  transcriptor?: string;
  imageUrl: string;
}

export interface GazetteNaturalizationRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  schemaType: 'naturalizations';
  rowNumber: number;
  gazetteNumber: string;
  gazetteType: string;
  gazetteYear: string;
  gazetteDate: string;
  page: string;
  column: string;
  line: string;
  expediente: string;
  personName: string;
  cedula: string;
  transcriptionDate: string;
  transcriptor: string;
  imageUrl: string;
}

export interface ScientificArticleRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  schemaType: 'scientific_articles';
  rowNumber: number;
  publicationType: string;
  publicationName: string;
  publisherInstitution: string;
  issn: string;
  volume: string;
  issueNumber: string;
  publicationYear: string;
  publicationDate: string;
  articleTitle: string;
  authors: string;
  authorAffiliation: string;
  subjectArea: string;
  keywords: string;
  summary: string;
  abstractText: string;
  articleText: string;
  pages: string;
  doiOrCode: string;
  bibliography: string;
  language: string;
  imageUrl: string;
  articleUrl: string;
  cataloger: string;
  registrationDate: string;
}

export interface GazetteGenericRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  schemaType: 'generic';
  rowNumber: number;
  title: string;
  subtitle?: string;
  date?: string;
  referenceCode?: string;
  imageUrl?: string;
  fields: Array<{ key: string; value: string }>;
}

export type ExternalGazetteRecord =
  | GazetteDecreeRecord
  | GazetteNaturalizationRecord
  | ScientificArticleRecord
  | GazetteGenericRecord;

export interface PublicExternalGazetteSource {
  id: string;
  name: string;
  schemaType: ExternalSheetSchemaType;
  sheetName: string;
  institution?: string;
  enabledInPublicCatalog: boolean;
  configured: boolean;
  description?: string;
  lastRowCount?: number;
  lastStatus?: string;
}

export interface ExternalGazetteSourceStat {
  sourceId: string;
  sourceName: string;
  schemaType: ExternalSheetSchemaType;
  matchedCount: number;
  totalSourceRows?: number;
  error?: string;
}

export interface ExternalGazetteSearchResponse {
  ok: boolean;
  query: string;
  page: number;
  pageSize: number;
  totalMatched: number;
  hasMore: boolean;
  records: ExternalGazetteRecord[];
  sourceStats: ExternalGazetteSourceStat[];
  configuredSourcesCount: number;
}

export interface ExternalGazetteAnalyticsBucket {
  label: string;
  count: number;
}

export interface ExternalGazetteSourceAnalytics {
  sourceId: string;
  sourceName: string;
  schemaType: ExternalSheetSchemaType;
  sheetName: string;
  configured: boolean;
  enabledInPublicCatalog: boolean;
  statsGranularity: 'full' | 'count_only' | 'unconfigured' | 'error';
  totalRows: number;
  uniqueGazettesCount: number;
  ordinaryCount: number;
  extraordinaryCount: number;
  otherTypeCount: number;
  withImageCount: number;
  withPdfCount?: number;
  uniquePublicationsCount?: number;
  uniqueAuthorsCount?: number;
  yearMin: string;
  yearMax: string;
  topYears: ExternalGazetteAnalyticsBucket[];
  topEntities: ExternalGazetteAnalyticsBucket[];
  topPublications?: ExternalGazetteAnalyticsBucket[];
  topSubjects?: ExternalGazetteAnalyticsBucket[];
  publicationTypeBreakdown?: ExternalGazetteAnalyticsBucket[];
  error?: string;
}

export interface ExternalGazettesAnalyticsResponse {
  ok: boolean;
  generatedAt: string;
  configuredSourcesCount: number;
  publicEnabledCount: number;
  totalRecords: number;
  decreesTotal: number;
  naturalizationsTotal: number;
  uniqueGazettesTotal: number;
  ordinaryTotal: number;
  extraordinaryTotal: number;
  withImageTotal: number;
  scientificArticlesTotal: number;
  scientificConfiguredCount: number;
  scientificPublicEnabledCount: number;
  scientificUniquePublicationsTotal: number;
  scientificUniqueAuthorsTotal: number;
  scientificWithImageTotal: number;
  scientificWithPdfTotal: number;
  sources: ExternalGazetteSourceAnalytics[];
  externalGazetteSources?: ExternalSheetSourceConfig[];
}

export interface SystemGeneralConfig {
  institutionName: string;
  subtitle: string;
  city: string;
  address: string;
  hours: string;
  email: string;
  phone: string;
  readingRoomCapacity: string;
  maxLoanHoursInRoom: number;
  requireIdDocument: boolean;
  pencilOnly: boolean;
  noFlashPhotography: boolean;
  glovesForPre1900: boolean;
  autoCreateLoanOnCheckIn: boolean;
  publicReservationsEnabled: boolean;
  guidedToursEnabled?: boolean;
  maxGuidedTourAttendeesPerSlot?: number;
  inventoryClasses?: string[];
  inventoryCollections?: string[];
  inventoryConservationStates?: string[];
  inventoryAccessibilityOptions?: InventoryAccessibilityOption[];
  inventoryInstitutions?: string[];
  institutionSiglas?: Record<string, string>;
  blogThematicLines?: string[];
  blogAuthors?: string[];
  pressCategories?: string[];
  pressAuthors?: string[];
  archiveNetwork?: ArchiveNetworkMember[];
  externalGazetteSources?: ExternalSheetSourceConfig[];
}

export interface GoogleSheetsConfig {
  webhookUrl: string;
  autoSync: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: string;
}

export type BulletinCategoryType = string;

export type BlogPublishStatus = 'Publicado' | 'Borrador' | 'En revisión';

export interface BlogAuthorRecord {
  name: string;
  role: string;
  affiliation: string;
}

export interface BlogSourceRecord {
  id: string;
  sourceType: 'Fuente primaria' | 'Hemerografía' | 'Bibliografía';
  citation: string;
  archiveCode?: string;
}

export type BlogSectionBlockType =
  | 'section'
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'quote'
  | 'image'
  | 'list'
  | 'callout';

export interface BlogSectionRecord {
  blockType?: BlogSectionBlockType;
  heading: string;
  paragraphs: string[];
  attribution?: string;
  imageUrl?: string;
  imageCaption?: string;
}

export interface BlogArticleRecord {
  id: string;
  slug: string;
  articleNumber: string;
  type: BulletinCategoryType;
  edition: string;
  date: string;
  doiOrFolio: string;
  title: string;
  subtitle: string;
  author: BlogAuthorRecord;
  authorOrVenue: string;
  readingTimeOrSchedule: string;
  tags: string[];
  featuredImage: string;
  featuredImageAlt: string;
  featuredImageCaption: string;
  summary: string;
  pullQuote?: {
    text: string;
    attribution: string;
  };
  sections: BlogSectionRecord[];
  bodyParagraphs: string[];
  sources: BlogSourceRecord[];
  relatedReferenceCode?: string;
  status: BlogPublishStatus;
  isFeatured: boolean;
  updatedAt: string;
}

export type InventoryClassType = string;

export interface InventoryRecord {
  id: string;
  registroId: string;
  registrationDate: string;
  analyst: string;
  recordClass: InventoryClassType;
  institution: string;
  subFondo: string;
  title: string;
  subtitle: string;
  edition: string;
  collection: string;
  tome: string;
  volume: string;
  copiesCount: number;
  authors: string;
  analyticalSummary: string;
  contentTags: string[];
  publisher: string;
  publicationDate: string;
  language: string;
  topographicSignature: string;
  isbn: string;
  issn: string;
  location: string;
  conservationState: string;
  accessibility: string;
  imageUrl: string;
  observations: string;
  qrPayload?: string;
  updatedAt: string;
}

export type PermissionModuleKey =
  | 'dashboard'
  | 'reservations'
  | 'guidedTours'
  | 'loans'
  | 'inventory'
  | 'gazettes'
  | 'scientificArticles'
  | 'reports'
  | 'heritageReports'
  | 'blog'
  | 'press'
  | 'users'
  | 'templates'
  | 'config';

export interface ModulePermissionSet {
  view: boolean;
  createEdit: boolean;
  approveManage: boolean;
  exportDelete: boolean;
}

export type RolePermissionsMatrix = Record<PermissionModuleKey, ModulePermissionSet>;

export interface AdminRoleDefinition {
  id: string;
  name: string;
  description: string;
  isSystemDefault: boolean;
  isProtected?: boolean;
  institutionScope?: 'assigned' | 'all';
  permissions: RolePermissionsMatrix;
}

export interface StaffAccount {
  id: string;
  staffCode?: string;
  fullName: string;
  cedula: string;
  email: string;
  department: string;
  institution: string;
  roleId: string;
  status: 'Activo' | 'Suspendido';
  isProtected?: boolean;
  birthDate?: string;
  passwordSalt?: string;
  passwordHash?: string;
  lastActiveAt: string;
}

export interface AdminCredentialRecord {
  salt: string;
  hash: string;
  createdAt: string;
}

export type NewsletterInterestArea =
  | 'Blog completo (artículos, noticias y eventos)'
  | 'Artículos de investigación histórica'
  | 'Noticias y nuevas catalogaciones'
  | 'Agenda de eventos y coloquios';

export type NewsletterSubscriberSource =
  | 'Portal Web'
  | 'Artículo Blog'
  | 'Registro de Usuario'
  | 'Administrador';

export type NewsletterSubscriberStatus = 'Activo' | 'Dado de baja';

export interface NewsletterSubscriberRecord {
  id: string;
  folio: string;
  fullName: string;
  email: string;
  interestArea: NewsletterInterestArea;
  source: NewsletterSubscriberSource;
  status: NewsletterSubscriberStatus;
  createdAt: string;
  lastSentAt?: string;
  unsubscribedAt?: string;
}

export type NewsletterCampaignStatus =
  | 'Borrador'
  | 'Enviada'
  | 'Parcial'
  | 'Registrada (sin webhook)'
  | 'Error';

export type EmailCampaignBlockType =
  | 'text'
  | 'articles'
  | 'callout'
  | 'cta'
  | 'divider';

export interface EmailCampaignBlock {
  id: string;
  type: EmailCampaignBlockType;
  heading?: string;
  content?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface NewsletterCampaignRecord {
  id: string;
  campaignName?: string;
  subject: string;
  introText: string;
  blocks?: EmailCampaignBlock[];
  ctaLabel?: string;
  ctaUrl?: string;
  articleIds: string[];
  articleTitles: string[];
  segment:
    | 'Todos los activos'
    | 'No registrados como usuario'
    | 'Cumpleaños'
    | NewsletterInterestArea
    | 'Intereses múltiples'
    | 'Selección manual';
  targetInterests?: NewsletterInterestArea[];
  includeFullBulletinSubscribers?: boolean;
  recipientIds?: string[];
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: NewsletterCampaignStatus;
  deliveryDetails: string;
  createdAt: string;
  sentBy: string;
}

export type MessageTemplateChannel = 'email' | 'whatsapp';

export interface MessageTemplate {
  id: string;
  name: string;
  channel: MessageTemplateChannel;
  subject?: string;
  body: string;
  description?: string;
  updatedAt: string;
}

export type HeritageReportStatus = 'Borrador' | 'Emitido' | 'Enviado';
export type HeritageReportSourceType = 'inventario' | 'gaceta' | 'articulo';

export interface HeritageReportSource {
  citationNumber: number;
  sourceId: string;
  sourceType: HeritageReportSourceType;
  title: string;
  subtitle?: string;
  authors?: string;
  publicationDate?: string;
  publisher?: string;
  edition?: string;
  collection?: string;
  subFondo?: string;
  institution?: string;
  topographicSignature?: string;
  externalUrl?: string;
  analyticalSummary: string;
}

export interface HeritageReportRecord {
  id: string;
  reportCode: string;
  status: HeritageReportStatus;
  officialReference?: string;
  recipientName: string;
  recipientRole?: string;
  recipientInstitution?: string;
  recipientEmail?: string;
  recipientPhone?: string;
  topic: string;
  searchScopeLabel: string;
  title: string;
  narrative: string;
  sources: HeritageReportSource[];
  signerNote?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastSentAt?: string;
  lastSentChannel?: 'email' | 'whatsapp';
  lastSentTo?: string;
}

export type GuidedTourStatus =
  | 'Pendiente'
  | 'Confirmada'
  | 'En recorrido'
  | 'Realizada'
  | 'Cancelada';

export type GuidedTourVisitorType =
  | 'Institución Educativa'
  | 'Turista / Particular';

export type GuidedTourEducationLevel =
  | 'Primaria'
  | 'Secundaria'
  | 'Universitario'
  | 'Mixto / Otro';

export type GuidedTourOriginType = 'Reservación previa' | 'Sin cita previa';

export interface GuidedTourRecord {
  id: string;
  tourCode: string; // VIS-<SIGLAS>-YYYY-XXXX
  institution: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // HH:mm
  status: GuidedTourStatus;
  originType: GuidedTourOriginType;
  visitorType: GuidedTourVisitorType;
  groupName: string;
  educationLevel?: GuidedTourEducationLevel;
  gradeOrSemester?: string;
  contactName: string;
  contactIdNumber?: string;
  contactEmail?: string;
  contactPhone?: string;
  originCity?: string;
  originCountry?: string;
  preferredLanguage?: string;
  studentsCount?: number;
  companionsCount?: number;
  expectedAttendees: number;
  actualAttendees?: number;
  interestNotes?: string;
  assignedGuide?: string;
  internalNotes?: string;
  actualStartTime?: string;
  actualEndTime?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  sheetsSyncStatus: 'Pendiente' | 'Sincronizado' | 'No configurado' | 'Error';
  sheetsSyncedAt?: string;
}

export interface ArchiveStoreState {
  reservations: ReadingRoomReservation[];
  loans: ReadingRoomLoan[];
  guidedTours: GuidedTourRecord[];
  inventory: InventoryRecord[];
  registeredUsers: RegisteredUser[];
  availability: AvailabilityConfig;
  systemConfig: SystemGeneralConfig;
  googleSheets: GoogleSheetsConfig;
  blogPosts: BlogArticleRecord[];
  pressPosts: BlogArticleRecord[];
  newsletterSubscribers: NewsletterSubscriberRecord[];
  newsletterCampaigns: NewsletterCampaignRecord[];
  pressCampaigns: NewsletterCampaignRecord[];
  messageTemplates: MessageTemplate[];
  heritageReports: HeritageReportRecord[];
  roles: AdminRoleDefinition[];
  staffAccounts: StaffAccount[];
  adminCredential: AdminCredentialRecord | null;
}

export interface SlotAvailability {
  time: string;
  endTime?: string;
  label: string;
  capacity: number;
  booked: number;
  remaining: number;
  available: boolean;
}

export interface DayAvailability {
  date: string;
  isOpen: boolean;
  reason?: string;
  totalRemaining: number;
  slots: SlotAvailability[];
}
