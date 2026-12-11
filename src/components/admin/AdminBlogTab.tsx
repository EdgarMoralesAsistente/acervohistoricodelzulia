import { useMemo, useState } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FileText,
  Filter,
  Heading1,
  Heading2,
  Image as ImageIcon,
  Link2,
  List,
  Mail,
  Newspaper,
  Plus,
  Quote,
  Save,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  BlogArticleRecord,
  BlogPublishStatus,
  BlogSectionBlockType,
  BlogSectionRecord,
  BlogSourceRecord,
  BulletinCategoryType,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  RegisteredUser,
  SystemGeneralConfig,
} from '../../types/archive';
import {
  ArticleInstitutionalFooter,
  ArticleShareSection,
} from '../ArticleEndBlocks';
import { ArticleSectionRenderer } from '../ArticleSectionRenderer';

interface CampaignComposerPayload {
  id?: string;
  campaignId?: string;
  campaignName: string;
  subject: string;
  introText: string;
  ctaLabel?: string;
  ctaUrl?: string;
  articleIds: string[];
  segment: NewsletterCampaignRecord['segment'];
  targetInterests?: NewsletterInterestArea[];
  includeFullBulletinSubscribers?: boolean;
  recipientIds?: string[];
}

interface AdminBlogTabProps {
  blogPosts: BlogArticleRecord[];
  subscribers: NewsletterSubscriberRecord[];
  campaigns: NewsletterCampaignRecord[];
  registeredUsers?: RegisteredUser[];
  systemConfig?: SystemGeneralConfig;
  sheetsConnected: boolean;
  mailTransport?: {
    configured: boolean;
    senderEmail: string;
    providerLabel: string;
  };
  testingEmail?: boolean;
  onTestEmailDelivery?: () => Promise<void>;
  canCreateEdit: boolean;
  canApproveManage: boolean;
  canDeleteExport: boolean;
  onCreatePost: (payload: Partial<BlogArticleRecord>) => Promise<void>;
  onUpdatePost: (id: string, payload: Partial<BlogArticleRecord>) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onCreateSubscriber: (payload: {
    fullName: string;
    email: string;
    interestArea: NewsletterInterestArea;
  }) => Promise<boolean>;
  onUpdateSubscriber: (
    id: string,
    payload: Partial<NewsletterSubscriberRecord>
  ) => Promise<void>;
  onDeleteSubscriber: (id: string) => Promise<void>;
  onSaveCampaignDraft: (
    payload: CampaignComposerPayload
  ) => Promise<NewsletterCampaignRecord | null>;
  onSendCampaign: (
    payload: CampaignComposerPayload
  ) => Promise<NewsletterCampaignRecord | null>;
  onDispatchExistingCampaign: (id: string) => Promise<NewsletterCampaignRecord | null>;
  onDeleteCampaign: (id: string) => Promise<void>;
}

type BlogWorkspaceSection = 'articles' | 'subscribers' | 'marketing';

const DEFAULT_BLOG_THEMATIC_LINES: BulletinCategoryType[] = [
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];

const DEFAULT_BLOG_AUTHORS: string[] = [
  'MSc. Rafael Ángel Bracho',
  'Dra. Mariela Quintero Vílchez',
  'Lic. Sofía Urdaneta Morales',
  'Ing. Teresa Mavárez Villasmil',
  'Dr. Carlos Eduardo Parra',
  'Equipo Editorial AHEZ',
];

const NEWSLETTER_INTEREST_AREAS: NewsletterInterestArea[] = [
  'Boletín completo (artículos, noticias y eventos)',
  'Artículos de investigación histórica',
  'Noticias y nuevas catalogaciones',
  'Agenda de eventos y coloquios',
];

const IMAGE_PRESETS = [
  {
    label: 'Actas manuscritas en cuna (1835)',
    url: '/src/assets/images/blog_actas_diputacion_1796151145677.jpg',
  },
  {
    label: 'Carta hidrográfica del Lago',
    url: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
  },
  {
    label: 'Imprenta y tipos móviles',
    url: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
  },
  {
    label: 'Laboratorio de conservación',
    url: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
  },
  {
    label: 'Gaceta Oficial del Estado Zulia',
    url: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
];

interface SectionBlockOption {
  type: BlogSectionBlockType;
  label: string;
  description: string;
}

const SECTION_BLOCK_OPTIONS: SectionBlockOption[] = [
  {
    type: 'section',
    label: 'Sección numerada (Título + Párrafos)',
    description: 'Bloque editorial completo con encabezado y desarrollo',
  },
  {
    type: 'heading',
    label: 'Título',
    description: 'Encabezado principal de sección',
  },
  {
    type: 'subheading',
    label: 'Subtítulo',
    description: 'Encabezado secundario o apartado temático',
  },
  {
    type: 'paragraph',
    label: 'Párrafo',
    description: 'Texto narrativo o análisis documental continuo',
  },
  {
    type: 'quote',
    label: 'Cita destacada',
    description: 'Cita textual o transcripción paleográfica con atribución',
  },
  {
    type: 'image',
    label: 'Imagen',
    description: 'Documento digitalizado o fotografía con pie de figura',
  },
  {
    type: 'list',
    label: 'Lista de viñetas',
    description: 'Enumeración de hallazgos, fechas o puntos clave',
  },
  {
    type: 'callout',
    label: 'Nota / Recuadro documental',
    description: 'Aclaratoria archivística o nota metodológica',
  },
];

function getBlockTypeLabel(blockType?: BlogSectionBlockType): string {
  const match = SECTION_BLOCK_OPTIONS.find((opt) => opt.type === (blockType || 'section'));
  return match ? match.label : 'Sección numerada (Título + Párrafos)';
}

function createSectionByBlockType(
  blockType: BlogSectionBlockType,
  nextIndex: number
): BlogSectionRecord {
  const padded = String(nextIndex).padStart(2, '0');
  switch (blockType) {
    case 'heading':
      return {
        blockType: 'heading',
        heading: `${padded}. Nuevo título de sección`,
        paragraphs: [],
      };
    case 'subheading':
      return {
        blockType: 'subheading',
        heading: 'Subtítulo o apartado analítico',
        paragraphs: [],
      };
    case 'paragraph':
      return {
        blockType: 'paragraph',
        heading: '',
        paragraphs: [''],
      };
    case 'quote':
      return {
        blockType: 'quote',
        heading: '',
        paragraphs: [''],
        attribution: '',
      };
    case 'image':
      return {
        blockType: 'image',
        heading: '',
        paragraphs: [],
        imageUrl: IMAGE_PRESETS[0].url,
        imageCaption: 'Fig. — Descripción archivística de la imagen',
      };
    case 'list':
      return {
        blockType: 'list',
        heading: 'Puntos clave del hallazgo',
        paragraphs: ['Primer elemento documental\nSegundo elemento documental'],
      };
    case 'callout':
      return {
        blockType: 'callout',
        heading: 'Nota archivística',
        paragraphs: [''],
      };
    case 'section':
    default:
      return {
        blockType: 'section',
        heading: `${padded}. Nueva sección`,
        paragraphs: [''],
      };
  }
}

function getBlogStatusClasses(status: BlogPublishStatus): string {
  switch (status) {
    case 'Publicado':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'En revisión':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Borrador':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
  }
}

function getCampaignStatusClasses(status: NewsletterCampaignRecord['status']): string {
  switch (status) {
    case 'Borrador':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
    case 'Enviada':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'Parcial':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Registrada (sin webhook)':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Error':
      return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadSubscribersCsv(
  subscribers: NewsletterSubscriberRecord[],
  registeredUserByEmail: Map<string, RegisteredUser>
): void {
  const headers = [
    'Folio',
    'Nombre_Completo',
    'Correo',
    'Area_Interes',
    'Origen',
    'Registro_Usuario',
    'Perfil_Usuario',
    'Estado',
    'Fecha_Suscripcion',
    'Ultimo_Envio',
  ];
  const lines = [headers.join(',')];
  for (const sub of subscribers) {
    const matchedUser = registeredUserByEmail.get(
      (sub.email || '').trim().toLowerCase()
    );
    lines.push(
      [
        sub.folio,
        sub.fullName,
        sub.email,
        sub.interestArea,
        sub.source,
        matchedUser ? 'Usuario registrado' : 'No registrado',
        matchedUser?.profile || '',
        sub.status,
        sub.createdAt,
        sub.lastSentAt || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `suscriptores_boletin_ahez_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface EditorDraft {
  id?: string;
  title: string;
  subtitle: string;
  type: BulletinCategoryType;
  status: BlogPublishStatus;
  edition: string;
  date: string;
  doiOrFolio: string;
  readingTimeOrSchedule: string;
  authorName: string;
  authorRole: string;
  authorAffiliation: string;
  tagsText: string;
  featuredImage: string;
  featuredImageAlt: string;
  featuredImageCaption: string;
  summary: string;
  pullQuoteText: string;
  pullQuoteAttribution: string;
  relatedReferenceCode: string;
  isFeatured: boolean;
  sections: BlogSectionRecord[];
  sources: BlogSourceRecord[];
}

function createEmptyDraft(
  defaultThematicLine: string,
  defaultAuthorName: string
): EditorDraft {
  return {
    title: '',
    subtitle: '',
    type: defaultThematicLine,
    status: 'Borrador',
    edition: 'Vol. VII · N.º 43',
    date: new Date().toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    doiOrFolio: `AHEZ-BOL-${new Date().getFullYear()}-043-01`,
    readingTimeOrSchedule: '6 min de lectura',
    authorName: defaultAuthorName,
    authorRole: 'Investigador Institucional',
    authorAffiliation: 'Acervo Histórico del Estado Zulia',
    tagsText: 'Maracaibo, Zulia, Archivo Histórico',
    featuredImage: IMAGE_PRESETS[0].url,
    featuredImageAlt: '',
    featuredImageCaption: '',
    summary: '',
    pullQuoteText: '',
    pullQuoteAttribution: '',
    relatedReferenceCode: '',
    isFeatured: false,
    sections: [
      {
        blockType: 'section',
        heading: '01. Introducción y contexto documental',
        paragraphs: [''],
      },
    ],
    sources: [
      {
        id: `src-${Date.now()}`,
        sourceType: 'Fuente primaria',
        citation: '',
        archiveCode: '',
      },
    ],
  };
}

function postToDraft(post: BlogArticleRecord): EditorDraft {
  return {
    id: post.id,
    title: post.title,
    subtitle: post.subtitle,
    type: post.type,
    status: post.status,
    edition: post.edition,
    date: post.date,
    doiOrFolio: post.doiOrFolio,
    readingTimeOrSchedule: post.readingTimeOrSchedule,
    authorName: post.author.name,
    authorRole: post.author.role,
    authorAffiliation: post.author.affiliation,
    tagsText: post.tags.join(', '),
    featuredImage: post.featuredImage,
    featuredImageAlt: post.featuredImageAlt,
    featuredImageCaption: post.featuredImageCaption,
    summary: post.summary,
    pullQuoteText: post.pullQuote?.text ?? '',
    pullQuoteAttribution: post.pullQuote?.attribution ?? '',
    relatedReferenceCode: post.relatedReferenceCode ?? '',
    isFeatured: post.isFeatured,
    sections:
      post.sections.length > 0
        ? post.sections.map((s) => ({
            blockType: s.blockType || 'section',
            heading: s.heading,
            paragraphs: [...s.paragraphs],
            attribution: s.attribution,
            imageUrl: s.imageUrl,
            imageCaption: s.imageCaption,
          }))
        : [{ blockType: 'section', heading: '01. Desarrollo', paragraphs: [post.summary] }],
    sources: post.sources.map((s) => ({ ...s })),
  };
}

export function AdminBlogTab({
  blogPosts,
  subscribers,
  campaigns,
  registeredUsers = [],
  systemConfig,
  sheetsConnected,
  mailTransport,
  testingEmail = false,
  onTestEmailDelivery,
  canCreateEdit,
  canApproveManage,
  canDeleteExport,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onCreateSubscriber,
  onUpdateSubscriber,
  onDeleteSubscriber,
  onSaveCampaignDraft,
  onSendCampaign,
  onDispatchExistingCampaign,
  onDeleteCampaign,
}: AdminBlogTabProps) {
  const [section, setSection] = useState<BlogWorkspaceSection>('articles');

  // --- Articles state ---
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | BlogPublishStatus>('Todos');
  const [editingDraft, setEditingDraft] = useState<EditorDraft | null>(null);
  const [showSectionTypeMenu, setShowSectionTypeMenu] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  const thematicLines = useMemo(() => {
    const configured = systemConfig?.blogThematicLines;
    if (configured && configured.length > 0) return configured;
    return DEFAULT_BLOG_THEMATIC_LINES;
  }, [systemConfig?.blogThematicLines]);

  const editorThematicOptions = useMemo(() => {
    if (
      editingDraft?.type &&
      !thematicLines.some(
        (opt) => opt.toLowerCase() === editingDraft.type.toLowerCase()
      )
    ) {
      return [...thematicLines, editingDraft.type];
    }
    return thematicLines;
  }, [editingDraft?.type, thematicLines]);

  const defaultNewArticleLine = useMemo(
    () =>
      thematicLines.includes('Historia Urbana')
        ? 'Historia Urbana'
        : thematicLines[0] || DEFAULT_BLOG_THEMATIC_LINES[0],
    [thematicLines]
  );

  const blogAuthors = useMemo(() => {
    const configured = systemConfig?.blogAuthors;
    if (configured && configured.length > 0) return configured;
    return DEFAULT_BLOG_AUTHORS;
  }, [systemConfig?.blogAuthors]);

  const editorAuthorOptions = useMemo(() => {
    if (
      editingDraft?.authorName &&
      !blogAuthors.some(
        (opt) => opt.toLowerCase() === editingDraft.authorName.toLowerCase()
      )
    ) {
      return [...blogAuthors, editingDraft.authorName];
    }
    return blogAuthors;
  }, [editingDraft?.authorName, blogAuthors]);

  const defaultNewArticleAuthor = useMemo(
    () => blogAuthors[0] || DEFAULT_BLOG_AUTHORS[0],
    [blogAuthors]
  );

  // --- Subscribers state ---
  const [subSearch, setSubSearch] = useState<string>('');
  const [subStatusFilter, setSubStatusFilter] = useState<'Todos' | 'Activo' | 'Dado de baja'>(
    'Todos'
  );
  const [subInterestFilter, setSubInterestFilter] = useState<'Todos' | NewsletterInterestArea>(
    'Todos'
  );
  const [subRegistrationFilter, setSubRegistrationFilter] = useState<
    'Todos' | 'Registrado' | 'No registrado'
  >('Todos');
  const [newSubName, setNewSubName] = useState<string>('');
  const [newSubEmail, setNewSubEmail] = useState<string>('');
  const [newSubInterest, setNewSubInterest] = useState<NewsletterInterestArea>(
    'Boletín completo (artículos, noticias y eventos)'
  );
  const [addingSubscriber, setAddingSubscriber] = useState<boolean>(false);

  // --- Email Marketing Segmented Campaign Generator state ---
  const publishedPosts = useMemo(
    () => blogPosts.filter((p) => p.status === 'Publicado'),
    [blogPosts]
  );
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [campaignName, setCampaignName] = useState<string>(() => {
    const monthLabel = new Date().toLocaleDateString('es-VE', {
      month: 'long',
      year: 'numeric',
    });
    return `Boletín Institucional AHEZ — ${monthLabel}`;
  });
  const [campaignSubject, setCampaignSubject] = useState<string>(() => {
    const first = blogPosts.find((p) => p.status === 'Publicado') ?? blogPosts[0];
    return first
      ? `Boletín Histórico AHEZ — ${first.title}`
      : 'Nueva edición del Boletín del Acervo Histórico del Estado Zulia';
  });
  const [campaignIntro, setCampaignIntro] = useState<string>(
    'Estimado lector e investigador: ponemos a su disposición las más recientes investigaciones documentales, transcripciones paleográficas y reseñas de nuestro acervo zuliano.'
  );
  const [ctaLabel, setCtaLabel] = useState<string>('Explorar el portal del Acervo Histórico');
  const [ctaUrl, setCtaUrl] = useState<string>('');
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>(() => {
    const first = blogPosts.find((p) => p.status === 'Publicado') ?? blogPosts[0];
    return first ? [first.id] : [];
  });
  const [segmentationMode, setSegmentationMode] = useState<
    'all' | 'unregistered' | 'interests' | 'manual'
  >('all');
  const [selectedInterests, setSelectedInterests] = useState<NewsletterInterestArea[]>([
    'Artículos de investigación histórica',
  ]);
  const [includeFullBulletin, setIncludeFullBulletin] = useState<boolean>(true);
  const [manualRecipientIds, setManualRecipientIds] = useState<string[]>([]);
  const [showRecipientsList, setShowRecipientsList] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [sendingCampaign, setSendingCampaign] = useState<boolean>(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [copiedEmails, setCopiedEmails] = useState<boolean>(false);
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);

  const filteredPosts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return blogPosts.filter((p) => {
      if (statusFilter !== 'Todos' && p.status !== statusFilter) return false;
      if (!q) return true;
      return [p.title, p.author.name, p.type, p.doiOrFolio, p.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [blogPosts, searchTerm, statusFilter]);

  const registeredUserByEmail = useMemo(() => {
    const map = new Map<string, RegisteredUser>();
    for (const user of registeredUsers) {
      const normalizedEmail = (user.email || '').trim().toLowerCase();
      if (normalizedEmail && !map.has(normalizedEmail)) {
        map.set(normalizedEmail, user);
      }
    }
    return map;
  }, [registeredUsers]);

  const activeSubscribers = useMemo(
    () => subscribers.filter((s) => s.status === 'Activo'),
    [subscribers]
  );

  const registeredSubscribersCount = useMemo(
    () =>
      subscribers.filter((s) =>
        registeredUserByEmail.has((s.email || '').trim().toLowerCase())
      ).length,
    [subscribers, registeredUserByEmail]
  );

  const activeUnregisteredSubscribers = useMemo(
    () =>
      activeSubscribers.filter(
        (s) => !registeredUserByEmail.has((s.email || '').trim().toLowerCase())
      ),
    [activeSubscribers, registeredUserByEmail]
  );

  const interestCounts = useMemo(() => {
    const counts: Record<NewsletterInterestArea, number> = {
      'Boletín completo (artículos, noticias y eventos)': 0,
      'Artículos de investigación histórica': 0,
      'Noticias y nuevas catalogaciones': 0,
      'Agenda de eventos y coloquios': 0,
    };
    for (const sub of activeSubscribers) {
      counts[sub.interestArea] = (counts[sub.interestArea] ?? 0) + 1;
    }
    return counts;
  }, [activeSubscribers]);

  const resolvedSegmentType: NewsletterCampaignRecord['segment'] = useMemo(() => {
    if (segmentationMode === 'all') return 'Todos los activos';
    if (segmentationMode === 'unregistered') return 'No registrados como usuario';
    if (segmentationMode === 'manual') return 'Selección manual';
    if (selectedInterests.length === 1) return selectedInterests[0];
    if (selectedInterests.length > 1) return 'Intereses múltiples';
    return 'Todos los activos';
  }, [segmentationMode, selectedInterests]);

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (subStatusFilter !== 'Todos' && s.status !== subStatusFilter) return false;
      if (subInterestFilter !== 'Todos' && s.interestArea !== subInterestFilter) {
        return false;
      }
      const isRegistered = registeredUserByEmail.has(
        (s.email || '').trim().toLowerCase()
      );
      if (subRegistrationFilter === 'Registrado' && !isRegistered) return false;
      if (subRegistrationFilter === 'No registrado' && isRegistered) return false;
      if (!q) return true;
      return [s.fullName, s.email, s.folio, s.interestArea, s.source]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [
    subscribers,
    subSearch,
    subStatusFilter,
    subInterestFilter,
    subRegistrationFilter,
    registeredUserByEmail,
  ]);

  const matchedCampaignRecipients = useMemo(() => {
    return activeSubscribers.filter((sub) => {
      if (segmentationMode === 'all') return true;
      if (segmentationMode === 'unregistered') {
        return !registeredUserByEmail.has((sub.email || '').trim().toLowerCase());
      }
      if (segmentationMode === 'manual') {
        return manualRecipientIds.includes(sub.id);
      }
      if (selectedInterests.length === 0) return false;
      if (selectedInterests.includes(sub.interestArea)) return true;
      if (
        includeFullBulletin &&
        sub.interestArea === 'Boletín completo (artículos, noticias y eventos)'
      ) {
        return true;
      }
      return false;
    });
  }, [
    activeSubscribers,
    segmentationMode,
    selectedInterests,
    includeFullBulletin,
    manualRecipientIds,
    registeredUserByEmail,
  ]);

  const selectedArticlesForEmail = useMemo(
    () => blogPosts.filter((p) => selectedArticleIds.includes(p.id)),
    [blogPosts, selectedArticleIds]
  );

  const handleGenerateTemplateForInterest = (
    target: 'all' | NewsletterInterestArea
  ) => {
    const monthYear = new Date().toLocaleDateString('es-VE', {
      month: 'long',
      year: 'numeric',
    });
    const topPublished = publishedPosts.slice(0, 3);

    if (target === 'all' || target === 'Boletín completo (artículos, noticias y eventos)') {
      if (target === 'all') {
        setSegmentationMode('all');
      } else {
        setSegmentationMode('interests');
        setSelectedInterests([target]);
      }
      setCampaignName(`Edición General Boletín — ${monthYear}`);
      setCampaignSubject(
        topPublished[0]
          ? `Boletín Histórico AHEZ — ${topPublished[0].title}`
          : `Nueva entrega del Boletín Histórico del Estado Zulia (${monthYear})`
      );
      setCampaignIntro(
        'Estimado suscriptor e investigador: compartimos la edición completa del Boletín del Acervo Histórico del Estado Zulia, con artículos arbitrados, nuevas catalogaciones documentales y próximos encuentros académicos.'
      );
      setSelectedArticleIds(topPublished.map((p) => p.id));
      setCtaLabel('Leer el Boletín completo en el portal');
      return;
    }

    setSegmentationMode('interests');
    setSelectedInterests([target]);

    if (target === 'Artículos de investigación histórica') {
      const researchPosts = publishedPosts
        .filter(
          (p) =>
            p.type === 'Paleografía y Diplomática' ||
            p.type === 'Historia Urbana' ||
            p.type === 'Cartografía y Economía'
        )
        .slice(0, 3);
      const chosen = researchPosts.length > 0 ? researchPosts : topPublished;
      setCampaignName(`Serie Investigación Histórica — ${monthYear}`);
      setCampaignSubject(
        chosen[0]
          ? `Investigación Histórica AHEZ — ${chosen[0].title}`
          : `Nuevos artículos de investigación histórica (${monthYear})`
      );
      setCampaignIntro(
        'Estimado investigador: ponemos a su alcance los más recientes estudios historiográficos, transcripciones paleográficas y análisis de fuentes primarias elaborados sobre los fondos del Acervo Histórico del Estado Zulia.'
      );
      setSelectedArticleIds(chosen.map((p) => p.id));
      setCtaLabel('Consultar fuentes primarias en el archivo');
    } else if (target === 'Noticias y nuevas catalogaciones') {
      const catalogPosts = publishedPosts
        .filter(
          (p) =>
            p.type === 'Conservación Científica' || p.type === 'Hemerografía'
        )
        .slice(0, 2);
      setCampaignName(`Novedades y Catalogaciones — ${monthYear}`);
      setCampaignSubject(
        `Novedades y Nuevas Catalogaciones del Acervo Histórico del Zulia`
      );
      setCampaignIntro(
        'Le informamos sobre los nuevos fondos documentales, tomos de la Biblioteca de Temas Zulianos y ediciones hemerográficas incorporadas recientemente al catálogo público para consulta presencial en sala.'
      );
      setSelectedArticleIds(
        (catalogPosts.length > 0 ? catalogPosts : topPublished.slice(0, 1)).map(
          (p) => p.id
        )
      );
      setCtaLabel('Explorar catálogo actualizado');
    } else if (target === 'Agenda de eventos y coloquios') {
      setCampaignName(`Agenda de Eventos y Coloquios — ${monthYear}`);
      setCampaignSubject(
        `Agenda de Eventos, Coloquios y Visitas — Acervo Histórico del Zulia`
      );
      setCampaignIntro(
        'Le invitamos a conocer la programación de coloquios historiográficos, jornadas de divulgación documental y horarios habilitados de nuestra Sala de Lectura y espacios culturales asociados en Maracaibo.'
      );
      setSelectedArticleIds([]);
      setCtaLabel('Reservar visita o consulta en sala');
    }
  };

  const handleToggleInterestSelection = (area: NewsletterInterestArea) => {
    setSegmentationMode('interests');
    setSelectedInterests((prev) => {
      if (prev.includes(area)) {
        return prev.length > 1 ? prev.filter((item) => item !== area) : prev;
      }
      return [...prev, area];
    });
  };

  const handleGenerateUnregisteredInviteCampaign = () => {
    const monthYear = new Date().toLocaleDateString('es-VE', {
      month: 'long',
      year: 'numeric',
    });
    const consultationPortalUrl =
      typeof window !== 'undefined' &&
      window.location?.origin &&
      /^https?:\/\//i.test(window.location.origin)
        ? `${window.location.origin}/#consulta`
        : '';

    setEditingCampaignId(null);
    setSegmentationMode('unregistered');
    setCampaignName(`Invitación a registro de usuario — ${monthYear}`);
    setCampaignSubject(
      'Complete su registro de usuario — Acervo Histórico del Estado Zulia'
    );
    setCampaignIntro(
      'Estimado suscriptor del Boletín Histórico: detectamos que ya forma parte de nuestra lista de lectores, pero aún no ha formalizado su registro en la base de datos de usuarios del portal.\n\nAl registrarse como usuario podrá solicitar turnos de consulta en Sala de Lectura, reservar fondos documentales y recibir seguimiento personalizado de sus solicitudes de investigación.'
    );
    setSelectedArticleIds([]);
    setCtaLabel('Registrarme como usuario en el portal');
    setCtaUrl(consultationPortalUrl);
    setSection('marketing');
  };

  const handleLoadCampaignIntoComposer = (
    cmp: NewsletterCampaignRecord,
    asDraftEdit: boolean
  ) => {
    setEditingCampaignId(asDraftEdit ? cmp.id : null);
    setCampaignName(
      asDraftEdit
        ? cmp.campaignName || cmp.subject
        : `${cmp.campaignName || cmp.subject} (Copia)`
    );
    setCampaignSubject(cmp.subject);
    setCampaignIntro(cmp.introText);
    setCtaLabel(cmp.ctaLabel || '');
    setCtaUrl(cmp.ctaUrl || '');
    setSelectedArticleIds(cmp.articleIds);
    setIncludeFullBulletin(cmp.includeFullBulletinSubscribers !== false);

    if (cmp.segment === 'Todos los activos') {
      setSegmentationMode('all');
    } else if (cmp.segment === 'No registrados como usuario') {
      setSegmentationMode('unregistered');
    } else if (cmp.segment === 'Selección manual') {
      setSegmentationMode('manual');
      setManualRecipientIds(cmp.recipientIds || []);
    } else {
      setSegmentationMode('interests');
      setSelectedInterests(
        cmp.targetInterests && cmp.targetInterests.length > 0
          ? cmp.targetInterests
          : cmp.segment !== 'Intereses múltiples'
            ? [cmp.segment]
            : ['Boletín completo (artículos, noticias y eventos)']
      );
    }
    setSection('marketing');
  };

  const handlePrepareArticleDispatch = (post: BlogArticleRecord) => {
    setEditingCampaignId(null);
    setSelectedArticleIds([post.id]);
    setCampaignName(`Difusión artículo — ${post.edition}`);
    setCampaignSubject(`Boletín AHEZ (${post.edition}) — ${post.title}`);
    setCampaignIntro(
      `Compartimos la nueva entrega de nuestra línea «${post.type}», preparada por ${post.author.name}: ${post.subtitle || post.title}.`
    );
    setSegmentationMode('interests');
    setSelectedInterests(['Artículos de investigación histórica']);
    setSection('marketing');
  };

  const handleToggleArticleSelection = (articleId: string) => {
    setSelectedArticleIds((prev) =>
      prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [...prev, articleId]
    );
  };

  const handleAddSubscriberSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!newSubName.trim() || !newSubEmail.trim()) return;
    setAddingSubscriber(true);
    try {
      const ok = await onCreateSubscriber({
        fullName: newSubName.trim(),
        email: newSubEmail.trim(),
        interestArea: newSubInterest,
      });
      if (ok) {
        setNewSubName('');
        setNewSubEmail('');
      }
    } finally {
      setAddingSubscriber(false);
    }
  };

  const buildCampaignPayload = (): CampaignComposerPayload => ({
    id: editingCampaignId ?? undefined,
    campaignId: editingCampaignId ?? undefined,
    campaignName: campaignName.trim() || campaignSubject.trim(),
    subject: campaignSubject.trim(),
    introText: campaignIntro.trim(),
    ctaLabel: ctaLabel.trim() || undefined,
    ctaUrl: ctaUrl.trim() || undefined,
    articleIds: selectedArticleIds,
    segment: resolvedSegmentType,
    targetInterests: segmentationMode === 'interests' ? selectedInterests : undefined,
    includeFullBulletinSubscribers:
      segmentationMode === 'interests' ? includeFullBulletin : true,
    recipientIds: segmentationMode === 'manual' ? manualRecipientIds : undefined,
  });

  const handleSaveDraftClick = async () => {
    if (!campaignSubject.trim()) return;
    setSavingDraft(true);
    try {
      const saved = await onSaveCampaignDraft(buildCampaignPayload());
      if (saved) {
        setEditingCampaignId(saved.id);
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDispatchCampaign = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (matchedCampaignRecipients.length === 0) return;
    setSendingCampaign(true);
    try {
      const sent = await onSendCampaign(buildCampaignPayload());
      if (sent) {
        setEditingCampaignId(null);
      }
    } finally {
      setSendingCampaign(false);
    }
  };

  const handleCopyRecipients = async () => {
    const emails = matchedCampaignRecipients.map((r) => r.email).join(', ');
    if (!emails) return;
    try {
      await navigator.clipboard.writeText(emails);
      setCopiedEmails(true);
      window.setTimeout(() => setCopiedEmails(false), 2000);
    } catch {
      setCopiedEmails(false);
    }
  };

  const previewShareUrl = useMemo(() => {
    const trimmed = ctaUrl.trim();
    if (trimmed) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.toString();
        }
      } catch {
        // Ignore invalid preview CTA URL
      }
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/#boletin`;
    }
    return 'https://acervohistoricozulia.gob.ve/#boletin';
  }, [ctaUrl]);

  const institutionFooter = useMemo(
    () => ({
      name: systemConfig?.institutionName || 'Acervo Histórico del Estado Zulia',
      subtitle: systemConfig?.subtitle || 'Patrimonio y Memoria Documental',
      city: systemConfig?.city || 'Maracaibo, Estado Zulia, Venezuela',
      address:
        systemConfig?.address ||
        'Casco Histórico de Maracaibo, Av. 4 (Obispo Lazo) con Calle 95 (Venezuela)',
      hours: systemConfig?.hours || 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.',
      phone: systemConfig?.phone || '+58 (261) 722-0418',
      email: systemConfig?.email || 'investigacion@acervohistoricozulia.gob.ve',
    }),
    [systemConfig]
  );

  const shareTextPayload = `${campaignSubject.trim() || 'Boletín Histórico Institucional'} — ${institutionFooter.name}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${shareTextPayload}\n${previewShareUrl}`
  )}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareTextPayload
  )}&url=${encodeURIComponent(previewShareUrl)}`;
  const facebookShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    previewShareUrl
  )}`;
  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    previewShareUrl
  )}`;
  const mailShareUrl = `mailto:?subject=${encodeURIComponent(
    shareTextPayload
  )}&body=${encodeURIComponent(
    `Le comparto esta edición del Boletín Histórico Institucional del ${institutionFooter.name}:\n\n${campaignSubject.trim() || 'Boletín Histórico'}\n${previewShareUrl}`
  )}`;

  const gmailComposeUrl = useMemo(() => {
    const bccList = matchedCampaignRecipients.map((r) => r.email).join(',');
    const articlesDigest = selectedArticlesForEmail
      .map((art) => `• ${art.title} (${art.edition}) — ${art.summary}`)
      .join('\n\n');
    const bodyParts = [
      campaignIntro.trim(),
      articlesDigest ? `ARTÍCULOS DEL BOLETÍN:\n\n${articlesDigest}` : '',
      ctaLabel.trim() ? `${ctaLabel.trim()}: ${previewShareUrl}` : previewShareUrl,
      `— ${institutionFooter.name}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    return `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(
      bccList
    )}&su=${encodeURIComponent(
      campaignSubject.trim() || 'Boletín Histórico AHEZ'
    )}&body=${encodeURIComponent(bodyParts)}`;
  }, [
    matchedCampaignRecipients,
    selectedArticlesForEmail,
    campaignIntro,
    campaignSubject,
    ctaLabel,
    previewShareUrl,
    institutionFooter.name,
  ]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(previewShareUrl);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setCopiedShareLink(false);
    }
  };

  const handleSaveDraft = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingDraft) return;
    setSaving(true);
    try {
      const payload: Partial<BlogArticleRecord> = {
        title: editingDraft.title,
        subtitle: editingDraft.subtitle,
        type: editingDraft.type,
        status: editingDraft.status,
        edition: editingDraft.edition,
        date: editingDraft.date,
        doiOrFolio: editingDraft.doiOrFolio,
        readingTimeOrSchedule: editingDraft.readingTimeOrSchedule,
        author: {
          name: editingDraft.authorName || 'Equipo Editorial AHEZ',
          role: editingDraft.authorRole,
          affiliation: editingDraft.authorAffiliation,
        },
        tags: editingDraft.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        featuredImage: editingDraft.featuredImage,
        featuredImageAlt: editingDraft.featuredImageAlt,
        featuredImageCaption: editingDraft.featuredImageCaption,
        summary: editingDraft.summary,
        pullQuote: editingDraft.pullQuoteText.trim()
          ? {
              text: editingDraft.pullQuoteText.trim(),
              attribution:
                editingDraft.pullQuoteAttribution.trim() || editingDraft.authorName,
            }
          : undefined,
        relatedReferenceCode: editingDraft.relatedReferenceCode.trim() || undefined,
        isFeatured: editingDraft.isFeatured,
        sections: editingDraft.sections
          .map((s) => {
            const blockType = s.blockType || 'section';
            const heading = s.heading.trim();
            const paragraphs = s.paragraphs.map((p) => p.trim()).filter(Boolean);
            const attribution = s.attribution?.trim() || undefined;
            const imageUrl = s.imageUrl?.trim() || undefined;
            const imageCaption = s.imageCaption?.trim() || undefined;
            return {
              blockType,
              heading,
              paragraphs,
              ...(attribution ? { attribution } : {}),
              ...(imageUrl ? { imageUrl } : {}),
              ...(imageCaption ? { imageCaption } : {}),
            };
          })
          .filter((s) => Boolean(s.heading || s.paragraphs.length > 0 || s.imageUrl)),
        sources: editingDraft.sources.filter((s) => s.citation.trim().length > 0),
      };

      if (editingDraft.id) {
        await onUpdatePost(editingDraft.id, payload);
      } else {
        await onCreatePost(payload);
      }
      setEditingDraft(null);
      setShowSectionTypeMenu(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddSectionBlock = (blockType: BlogSectionBlockType) => {
    if (!editingDraft) return;
    const nextSection = createSectionByBlockType(
      blockType,
      editingDraft.sections.length + 1
    );
    setEditingDraft({
      ...editingDraft,
      sections: [...editingDraft.sections, nextSection],
    });
    setShowSectionTypeMenu(false);
  };

  const handleMoveSectionBlock = (index: number, direction: -1 | 1) => {
    if (!editingDraft) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= editingDraft.sections.length) return;
    const next = [...editingDraft.sections];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setEditingDraft({ ...editingDraft, sections: next });
  };

  const articlePreviewUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/#boletin`;
    }
    return 'https://acervohistoricozulia.gob.ve/#boletin';
  }, []);

  if (editingDraft) {
    return (
      <form
        onSubmit={handleSaveDraft}
        className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
              Editor Científico del Boletín
            </p>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
              {editingDraft.id
                ? 'Editar artículo institucional'
                : 'Redactar nuevo artículo del Boletín'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditingDraft(null)}
              className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar artículo'}
            </button>
          </div>
        </div>

        {/* Core Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Título del artículo *
            </label>
            <input
              type="text"
              required
              value={editingDraft.title}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, title: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Línea temática *
            </label>
            <select
              value={editingDraft.type}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  type: e.target.value as BulletinCategoryType,
                })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              {editorThematicOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Estado editorial
            </label>
            <select
              value={editingDraft.status}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  status: e.target.value as BlogPublishStatus,
                })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              <option value="Publicado">Publicado</option>
              <option value="En revisión">En revisión</option>
              <option value="Borrador">Borrador</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Subtítulo o bajada editorial
            </label>
            <input
              type="text"
              value={editingDraft.subtitle}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, subtitle: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Edición
            </label>
            <input
              type="text"
              value={editingDraft.edition}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, edition: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Folio / Referencia AHEZ
            </label>
            <input
              type="text"
              value={editingDraft.doiOrFolio}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, doiOrFolio: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>

        {/* Author + Tags + Featured Image */}
        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Autor(es) *
            </label>
            <select
              required
              value={editingDraft.authorName}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorName: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              {editorAuthorOptions.map((authorOpt) => (
                <option key={authorOpt} value={authorOpt}>
                  {authorOpt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Cargo / Especialidad
            </label>
            <input
              type="text"
              value={editingDraft.authorRole}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorRole: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Afiliación institucional
            </label>
            <input
              type="text"
              value={editingDraft.authorAffiliation}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorAffiliation: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Etiquetas (separadas por coma)
            </label>
            <input
              type="text"
              value={editingDraft.tagsText}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, tagsText: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Signatura principal vinculada
            </label>
            <input
              type="text"
              value={editingDraft.relatedReferenceCode}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  relatedReferenceCode: e.target.value,
                })
              }
              placeholder="Ej. AHEZ-GOZ-1898-0514"
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Imagen destacada del archivo
            </label>
            <select
              value={editingDraft.featuredImage}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, featuredImage: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              {IMAGE_PRESETS.map((img) => (
                <option key={img.url} value={img.url}>
                  {img.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Pie de figura (Fig.)
            </label>
            <input
              type="text"
              value={editingDraft.featuredImageCaption}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  featuredImageCaption: e.target.value,
                })
              }
              placeholder="Fig. — Descripción archivística de la imagen destacada"
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>

        {/* Summary & Featured Toggle */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Resumen científico (Abstract) *
            </label>
            <textarea
              rows={3}
              required
              value={editingDraft.summary}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, summary: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#1A1A1A] cursor-pointer">
            <input
              type="checkbox"
              checked={editingDraft.isFeatured}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, isFeatured: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
            />
            <span>Marcar como artículo destacado en la portada del Boletín</span>
          </label>
        </div>

        {/* Split Editor & Live Preview starting from Cuerpo del artículo */}
        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Article Body Sections & Sources */}
          <div className="xl:col-span-7 space-y-6">
            {/* Sections */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                    Cuerpo del artículo (Secciones numeradas)
                  </h3>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Combine títulos, subtítulos, párrafos, citas destacadas, imágenes o listas; los cambios se reflejan en la vista previa derecha.
                  </p>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={showSectionTypeMenu}
                    onClick={() => setShowSectionTypeMenu((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Añadir sección</span>
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  {showSectionTypeMenu && (
                    <div
                      role="menu"
                      aria-label="Seleccionar tipo de sección o elemento"
                      className="absolute right-0 mt-1.5 w-72 bg-white border border-[#E2E8F0] rounded-lg shadow-lg z-30 py-1.5 divide-y divide-[#F1F5F9]"
                    >
                      <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                        Elegir tipo de elemento o sección
                      </p>
                      <div className="py-1">
                        {SECTION_BLOCK_OPTIONS.map((option) => (
                          <button
                            key={option.type}
                            type="button"
                            role="menuitem"
                            onClick={() => handleAddSectionBlock(option.type)}
                            className="w-full px-3 py-2 text-left hover:bg-[#F9F9F7] flex items-start gap-2.5 transition-colors cursor-pointer"
                          >
                            <span className="mt-0.5 text-[#0F2C59] shrink-0">
                              {option.type === 'heading' && <Heading1 className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'subheading' && <Heading2 className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'paragraph' && <AlignLeft className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'quote' && <Quote className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'image' && <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'list' && <List className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'callout' && <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />}
                              {option.type === 'section' && <FileText className="w-3.5 h-3.5" aria-hidden="true" />}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-medium text-[#1A1A1A]">
                                {option.label}
                              </span>
                              <span className="block text-[11px] text-[#64748B] leading-snug">
                                {option.description}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {editingDraft.sections.map((sec, idx) => {
                  const blockType = sec.blockType || 'section';
                  const isPresetUrl = IMAGE_PRESETS.some(
                    (preset) => preset.url === (sec.imageUrl || '')
                  );

                  return (
                    <div
                      key={idx}
                      className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-2.5"
                    >
                      {/* Block Header Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#0F2C59] tabular-nums">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                          <select
                            aria-label={`Tipo de elemento ${idx + 1}`}
                            value={blockType}
                            onChange={(e) => {
                              const nextType = e.target.value as BlogSectionBlockType;
                              const next = [...editingDraft.sections];
                              next[idx] = {
                                ...sec,
                                blockType: nextType,
                                imageUrl:
                                  nextType === 'image'
                                    ? sec.imageUrl || IMAGE_PRESETS[0].url
                                    : sec.imageUrl,
                              };
                              setEditingDraft({ ...editingDraft, sections: next });
                            }}
                            className="px-2 py-1 text-xs font-medium bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
                          >
                            {SECTION_BLOCK_OPTIONS.map((opt) => (
                              <option key={opt.type} value={opt.type}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            title="Subir bloque"
                            onClick={() => handleMoveSectionBlock(idx, -1)}
                            className="p-1 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-35 rounded cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === editingDraft.sections.length - 1}
                            title="Bajar bloque"
                            onClick={() => handleMoveSectionBlock(idx, 1)}
                            className="p-1 text-[#4A5568] hover:text-[#0F2C59] disabled:opacity-35 rounded cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          {editingDraft.sections.length > 1 && (
                            <button
                              type="button"
                              title="Eliminar elemento"
                              onClick={() =>
                                setEditingDraft({
                                  ...editingDraft,
                                  sections: editingDraft.sections.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Block-specific inputs */}
                      {(blockType === 'section' ||
                        blockType === 'heading' ||
                        blockType === 'subheading' ||
                        blockType === 'list' ||
                        blockType === 'callout') && (
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) => {
                            const next = [...editingDraft.sections];
                            next[idx] = { ...sec, heading: e.target.value };
                            setEditingDraft({ ...editingDraft, sections: next });
                          }}
                          placeholder={
                            blockType === 'heading'
                              ? 'Título de sección (ej. 02. Análisis diplomático)'
                              : blockType === 'subheading'
                                ? 'Subtítulo de apartado'
                                : blockType === 'list'
                                  ? 'Título de la lista (opcional)'
                                  : blockType === 'callout'
                                    ? 'Encabezado de nota documental (ej. Nota metodológica)'
                                    : 'Título de sección (ej. 01. Análisis diplomático)'
                          }
                          className="w-full px-3 py-1.5 text-sm font-medium bg-white border border-[#E2E8F0] rounded"
                        />
                      )}

                      {(blockType === 'section' ||
                        blockType === 'paragraph' ||
                        blockType === 'list' ||
                        blockType === 'callout') && (
                        <textarea
                          rows={blockType === 'callout' ? 3 : 4}
                          value={sec.paragraphs.join(blockType === 'list' ? '\n' : '\n\n')}
                          onChange={(e) => {
                            const next = [...editingDraft.sections];
                            next[idx] = {
                              ...sec,
                              paragraphs:
                                blockType === 'list'
                                  ? e.target.value.split('\n')
                                  : e.target.value.split(/\n{2,}/),
                            };
                            setEditingDraft({ ...editingDraft, sections: next });
                          }}
                          placeholder={
                            blockType === 'list'
                              ? 'Escriba cada elemento de la lista en una línea separada...'
                              : blockType === 'callout'
                                ? 'Redacte el texto de la nota documental o aclaratoria...'
                                : 'Redacte los párrafos (separe párrafos con una línea en blanco)...'
                          }
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded"
                        />
                      )}

                      {blockType === 'quote' && (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={sec.paragraphs.join('\n\n')}
                            onChange={(e) => {
                              const next = [...editingDraft.sections];
                              next[idx] = {
                                ...sec,
                                paragraphs: e.target.value.split(/\n{2,}/),
                              };
                              setEditingDraft({ ...editingDraft, sections: next });
                            }}
                            placeholder="Texto literal de la cita destacada o transcripción..."
                            className="w-full px-3 py-2 text-xs sm:text-sm font-serif italic bg-white border border-[#E2E8F0] rounded"
                          />
                          <input
                            type="text"
                            value={sec.attribution ?? ''}
                            onChange={(e) => {
                              const next = [...editingDraft.sections];
                              next[idx] = { ...sec, attribution: e.target.value };
                              setEditingDraft({ ...editingDraft, sections: next });
                            }}
                            placeholder="Atribución o fuente documental (ej. Acta Capitular de 1811, fol. 4v)"
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                          />
                        </div>
                      )}

                      {blockType === 'image' && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              aria-label={`Imagen de galería para elemento ${idx + 1}`}
                              value={isPresetUrl ? sec.imageUrl || '' : '__custom__'}
                              onChange={(e) => {
                                const val = e.target.value;
                                const next = [...editingDraft.sections];
                                next[idx] = {
                                  ...sec,
                                  imageUrl: val === '__custom__' ? sec.imageUrl || '' : val,
                                };
                                setEditingDraft({ ...editingDraft, sections: next });
                              }}
                              className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                            >
                              {IMAGE_PRESETS.map((img) => (
                                <option key={img.url} value={img.url}>
                                  {img.label}
                                </option>
                              ))}
                              <option value="__custom__">URL personalizada...</option>
                            </select>

                            <input
                              type="text"
                              value={sec.imageUrl ?? ''}
                              onChange={(e) => {
                                const next = [...editingDraft.sections];
                                next[idx] = { ...sec, imageUrl: e.target.value };
                                setEditingDraft({ ...editingDraft, sections: next });
                              }}
                              placeholder="/src/assets/... o https://..."
                              className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                            />
                          </div>

                          <input
                            type="text"
                            value={sec.imageCaption ?? ''}
                            onChange={(e) => {
                              const next = [...editingDraft.sections];
                              next[idx] = { ...sec, imageCaption: e.target.value };
                              setEditingDraft({ ...editingDraft, sections: next });
                            }}
                            placeholder="Pie de figura (ej. Fig. 2 — Detalle cartográfico del Lago de Maracaibo)"
                            className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                          />
                        </div>
                      )}

                      {(blockType === 'heading' || blockType === 'subheading') && (
                        <p className="text-[11px] text-[#64748B]">
                          Elemento tipográfico: {getBlockTypeLabel(blockType)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sources */}
            <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                  Fuentes documentales y bibliografía citada
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setEditingDraft({
                      ...editingDraft,
                      sources: [
                        ...editingDraft.sources,
                        {
                          id: `src-${Date.now()}`,
                          sourceType: 'Fuente primaria',
                          citation: '',
                          archiveCode: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Añadir fuente</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {editingDraft.sources.map((src, idx) => (
                  <div
                    key={src.id}
                    className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                  >
                    <select
                      value={src.sourceType}
                      onChange={(e) => {
                        const next = [...editingDraft.sources];
                        next[idx] = {
                          ...src,
                          sourceType: e.target.value as BlogSourceRecord['sourceType'],
                        };
                        setEditingDraft({ ...editingDraft, sources: next });
                      }}
                      className="md:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                    >
                      <option value="Fuente primaria">Fuente primaria</option>
                      <option value="Hemerografía">Hemerografía</option>
                      <option value="Bibliografía">Bibliografía</option>
                    </select>
                    <input
                      type="text"
                      value={src.citation}
                      onChange={(e) => {
                        const next = [...editingDraft.sources];
                        next[idx] = { ...src, citation: e.target.value };
                        setEditingDraft({ ...editingDraft, sources: next });
                      }}
                      placeholder="Cita archivística o bibliográfica completa..."
                      className="md:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                    />
                    <input
                      type="text"
                      value={src.archiveCode ?? ''}
                      onChange={(e) => {
                        const next = [...editingDraft.sources];
                        next[idx] = { ...src, archiveCode: e.target.value };
                        setEditingDraft({ ...editingDraft, sources: next });
                      }}
                      placeholder="Signatura AHEZ"
                      className="md:col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDraft({
                          ...editingDraft,
                          sources: editingDraft.sources.filter((_, i) => i !== idx),
                        })
                      }
                      className="md:col-span-1 p-1.5 text-[#991B1B] justify-self-end cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Automatic End-of-Article Blocks Notice */}
            <div className="p-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-xs text-[#4A5568]">
              <strong className="text-[#0F2C59]">Cierre institucional automático:</strong> Todo artículo incluye al final, por defecto, la sección de{' '}
              <span className="font-medium text-[#1A1A1A]">Difusión y Red Académica</span> para compartirlo y el{' '}
              <span className="font-medium text-[#1A1A1A]">Pie de Página</span> institucional (visible en la vista previa derecha).
            </div>
          </div>

          {/* Right 5 cols: Live Article Preview */}
          <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden xl:sticky xl:top-4">
            <div className="px-5 py-3.5 bg-[#F9F9F7] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Vista previa del artículo
              </p>
              <span className="text-[11px] font-mono tabular-nums text-[#0F2C59]">
                {editingDraft.sections.length} elemento(s)
              </span>
            </div>

            <div className="p-4 bg-[#F1F5F9]">
              <div className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden shadow-xs">
                {/* Institutional Header Banner */}
                <div className="bg-[#0F2C59] px-5 py-4 text-white">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#E6C98F]">
                    Boletín Histórico Institucional
                  </p>
                  <p className="mt-1 font-serif text-base font-semibold">
                    {institutionFooter.name}
                  </p>
                  <p className="mt-1 text-[11px] text-[#CBD5E1]">
                    {editingDraft.type} · {editingDraft.edition || 'Edición en curso'} ·{' '}
                    <span className="font-mono">{editingDraft.doiOrFolio}</span>
                  </p>
                </div>

                {/* Live Article Canvas */}
                <div className="p-5 bg-[#F9F9F7] space-y-4 max-h-[72vh] overflow-y-auto">
                  <div className="space-y-1.5">
                    <p className="font-serif text-lg font-semibold text-[#1A1A1A] leading-snug text-balance">
                      {editingDraft.title.trim() || 'Título del artículo del Boletín'}
                    </p>
                    {editingDraft.subtitle.trim() && (
                      <p className="text-xs font-medium text-[#0F2C59] leading-relaxed">
                        {editingDraft.subtitle}
                      </p>
                    )}
                    <p className="text-[11px] text-[#4A5568] pt-0.5">
                      Por{' '}
                      <span className="font-medium text-[#1A1A1A]">
                        {editingDraft.authorName.trim() || 'Autor por definir'}
                      </span>{' '}
                      · {editingDraft.authorRole} ·{' '}
                      <span className="font-mono tabular-nums">{editingDraft.date}</span>
                    </p>
                  </div>

                  {editingDraft.featuredImage && (
                    <figure className="space-y-1.5">
                      <img
                        src={editingDraft.featuredImage}
                        alt={editingDraft.featuredImageAlt || editingDraft.title || 'Imagen destacada'}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[16/10] object-cover rounded border border-[#E2E8F0] bg-[#F1F0EC]"
                      />
                      {editingDraft.featuredImageCaption.trim() && (
                        <figcaption className="text-[11px] font-serif italic text-[#4A5568] leading-snug">
                          {editingDraft.featuredImageCaption}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {editingDraft.summary.trim() && (
                    <div className="bg-white border border-[#E2E8F0] rounded p-3.5 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                        Resumen
                      </p>
                      <p className="text-xs text-[#334155] leading-relaxed">
                        {editingDraft.summary}
                      </p>
                    </div>
                  )}

                  {/* Dynamic Body Elements */}
                  <div className="space-y-3.5">
                    {editingDraft.sections.map((sec, sIdx) => (
                      <ArticleSectionRenderer
                        key={`preview-sec-${sIdx}`}
                        section={sec}
                        sectionIndex={sIdx}
                        compact
                      />
                    ))}
                  </div>

                  {/* Legacy Pull Quote if present */}
                  {editingDraft.pullQuoteText.trim() && (
                    <blockquote className="py-3.5 border-y border-[#E2E8F0] space-y-1">
                      <p className="font-serif italic text-sm text-[#1A1A1A] leading-relaxed">
                        «{editingDraft.pullQuoteText.trim()}»
                      </p>
                      <footer className="text-[11px] text-[#4A5568]">
                        —{' '}
                        {editingDraft.pullQuoteAttribution.trim() ||
                          editingDraft.authorName ||
                          'Archivo Histórico'}
                      </footer>
                    </blockquote>
                  )}

                  {/* Sources Preview */}
                  {editingDraft.sources.some((s) => s.citation.trim().length > 0) && (
                    <div className="bg-white border border-[#E2E8F0] rounded p-3.5 space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                        Fuentes documentales y bibliografía
                      </p>
                      <ol className="space-y-1.5 text-[11px] text-[#334155]">
                        {editingDraft.sources
                          .filter((s) => s.citation.trim().length > 0)
                          .map((src, idx) => (
                            <li key={src.id} className="leading-snug">
                              <span className="font-mono text-[#0F2C59] mr-1">
                                [{idx + 1}]
                              </span>
                              <span className="font-medium text-[#1A1A1A]">
                                {src.sourceType}:
                              </span>{' '}
                              {src.citation}
                              {src.archiveCode && (
                                <span className="font-mono text-[#4A5568]">
                                  {' '}
                                  ({src.archiveCode})
                                </span>
                              )}
                            </li>
                          ))}
                      </ol>
                    </div>
                  )}

                  {/* Default Share Section ("Difusión y Red Académica") */}
                  <ArticleShareSection
                    title={editingDraft.title}
                    edition={editingDraft.edition}
                    shareUrl={articlePreviewUrl}
                    institutionName={institutionFooter.name}
                    compact
                  />
                </div>

                {/* Default Institutional Footer ("Pie de Página") */}
                <ArticleInstitutionalFooter
                  institution={institutionFooter}
                  portalUrl={articlePreviewUrl}
                  compact
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar inside Blog / Boletín */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-1.5 inline-flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setSection('articles')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'articles'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Newspaper className="w-4 h-4" aria-hidden="true" />
            <span>Artículos del Boletín</span>
            <span
              className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                section === 'articles' ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#0F2C59]'
              }`}
            >
              {blogPosts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('subscribers')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'subscribers'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Suscriptores</span>
            <span
              className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                section === 'subscribers'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F1F5F9] text-[#0F2C59]'
              }`}
            >
              {activeSubscribers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('marketing')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === 'marketing'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>Email Marketing y Envíos</span>
            {campaigns.length > 0 && (
              <span
                className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                  section === 'marketing'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F1F5F9] text-[#0F2C59]'
                }`}
              >
                {campaigns.length}
              </span>
            )}
          </button>
        </div>

        <p className="text-xs text-[#4A5568]">
          Sincronizado con hojas <span className="font-mono font-medium text-[#0F2C59]">Boletin</span>,{' '}
          <span className="font-mono font-medium text-[#0F2C59]">Suscriptores</span> y{' '}
          <span className="font-mono font-medium text-[#0F2C59]">Campanas</span> en Google Sheets
        </p>
      </div>

      {/* SECTION 1: ARTICLES */}
      {section === 'articles' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search
                  className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar artículo del Boletín, autor o etiqueta..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['Todos', 'Publicado', 'En revisión', 'Borrador'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {canCreateEdit && (
              <button
                type="button"
                onClick={() =>
                  setEditingDraft(
                    createEmptyDraft(defaultNewArticleLine, defaultNewArticleAuthor)
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>Nuevo artículo del Boletín</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-5">Artículo</th>
                    <th className="py-3 px-4">Autor y Línea</th>
                    <th className="py-3 px-3 text-right">Fuentes</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-[#F9F9F7]">
                      <td className="py-3 px-5 max-w-md">
                        <div className="flex items-start gap-3">
                          <img
                            src={post.featuredImage}
                            alt={post.featuredImageAlt}
                            className="w-14 h-10 object-cover rounded border border-[#E2E8F0] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[#0F2C59]">
                              {post.doiOrFolio} · {post.edition}
                              {post.isFeatured ? ' · Destacado' : ''}
                            </p>
                            <p className="font-medium text-[#1A1A1A] line-clamp-1">
                              {post.title}
                            </p>
                            <p className="text-[11px] text-[#4A5568] truncate">
                              {post.tags.map((t) => `#${t}`).join(' · ')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-[#1A1A1A]">{post.author.name}</p>
                        <p className="text-xs text-[#4A5568]">{post.type}</p>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {post.sources.length}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 text-xs font-medium border rounded ${getBlogStatusClasses(
                            post.status
                          )}`}
                        >
                          {post.status}
                        </span>
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="Preparar envío por Email Marketing"
                            onClick={() => handlePrepareArticleDispatch(post)}
                            className="p-1.5 rounded border border-[#E2E8F0] text-[#0F2C59] hover:border-[#0F2C59] hover:bg-[#EFF6FF] cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>

                          {canCreateEdit && (
                            <>
                              <button
                                type="button"
                                title={post.isFeatured ? 'Artículo destacado' : 'Destacar en portada'}
                                onClick={() =>
                                  void onUpdatePost(post.id, { isFeatured: !post.isFeatured })
                                }
                                className={`p-1.5 rounded border cursor-pointer ${
                                  post.isFeatured
                                    ? 'text-[#B48A3E] border-[#B48A3E] bg-[#FFFBEB]'
                                    : 'text-[#4A5568] border-[#E2E8F0] hover:border-[#0F2C59]'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                title={
                                  post.status === 'Publicado'
                                    ? 'Mover a borrador'
                                    : 'Publicar en el Boletín'
                                }
                                onClick={() =>
                                  void onUpdatePost(post.id, {
                                    status: post.status === 'Publicado' ? 'Borrador' : 'Publicado',
                                  })
                                }
                                className="p-1.5 rounded border border-[#E2E8F0] text-[#0F2C59] hover:border-[#0F2C59] cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                title="Editar artículo"
                                onClick={() => setEditingDraft(postToDraft(post))}
                                className="p-1.5 rounded border border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}

                          {canDeleteExport && (
                            <button
                              type="button"
                              title="Eliminar artículo"
                              onClick={() => void onDeletePost(post.id)}
                              className="p-1.5 rounded border border-[#E2E8F0] text-[#991B1B] hover:border-[#991B1B] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: NEWSLETTER SUBSCRIBERS */}
      {section === 'subscribers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <p className="text-xs font-medium text-[#4A5568]">Total suscriptores</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-[#1A1A1A] tabular-nums">
                {subscribers.length}
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <p className="text-xs font-medium text-[#4A5568]">Activos para envío</p>
              <p className="mt-1 font-serif text-2xl font-semibold text-[#166534] tabular-nums">
                {activeSubscribers.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                {subscribers.length - activeSubscribers.length} dados de baja
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <p className="text-xs font-medium text-[#4A5568]">
                Registrados como usuario
              </p>
              <p className="mt-1 font-serif text-2xl font-semibold text-[#0F2C59] tabular-nums">
                {registeredSubscribersCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Coinciden en base de usuarios
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
              <p className="text-xs font-medium text-[#4A5568]">
                No registrados como usuario
              </p>
              <p className="mt-1 font-serif text-2xl font-semibold text-[#92400E] tabular-nums">
                {subscribers.length - registeredSubscribersCount}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
                {activeUnregisteredSubscribers.length} activos para invitar
              </p>
            </div>
          </div>

          {canCreateEdit && (
            <form
              onSubmit={handleAddSubscriberSubmit}
              className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <h2 className="font-serif text-base font-semibold text-[#1A1A1A]">
                  Agregar suscriptor manualmente
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Nombre y apellido *
                  </label>
                  <input
                    type="text"
                    required
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="Ej. Dra. Carmen Elena Rincón"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={newSubEmail}
                    onChange={(e) => setNewSubEmail(e.target.value)}
                    placeholder="investigador@correo.com"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
                    Área de interés
                  </label>
                  <select
                    value={newSubInterest}
                    onChange={(e) =>
                      setNewSubInterest(e.target.value as NewsletterInterestArea)
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  >
                    {NEWSLETTER_INTEREST_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={addingSubscriber}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-60 rounded-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                    <span>{addingSubscriber ? 'Guardando...' : 'Registrar'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search
                  className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Buscar por nombre, correo o folio..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <select
                value={subRegistrationFilter}
                onChange={(e) =>
                  setSubRegistrationFilter(
                    e.target.value as 'Todos' | 'Registrado' | 'No registrado'
                  )
                }
                aria-label="Filtrar por registro de usuario"
                className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              >
                <option value="Todos">Todos (registro de usuario)</option>
                <option value="Registrado">Registrado como usuario</option>
                <option value="No registrado">No registrado como usuario</option>
              </select>

              <select
                value={subStatusFilter}
                onChange={(e) =>
                  setSubStatusFilter(e.target.value as 'Todos' | 'Activo' | 'Dado de baja')
                }
                aria-label="Filtrar por estado de suscripción"
                className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              >
                <option value="Todos">Todos los estados</option>
                <option value="Activo">Activos</option>
                <option value="Dado de baja">Dados de baja</option>
              </select>

              <select
                value={subInterestFilter}
                onChange={(e) =>
                  setSubInterestFilter(
                    e.target.value as 'Todos' | NewsletterInterestArea
                  )
                }
                aria-label="Filtrar por área de interés"
                className="px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md max-w-[230px]"
              >
                <option value="Todos">Todas las áreas de interés</option>
                {NEWSLETTER_INTEREST_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={activeUnregisteredSubscribers.length === 0}
                onClick={handleGenerateUnregisteredInviteCampaign}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>
                  Invitar a registrarse ({activeUnregisteredSubscribers.length})
                </span>
              </button>

              <button
                type="button"
                disabled={subscribers.length === 0}
                onClick={() =>
                  downloadSubscribersCsv(filteredSubscribers, registeredUserByEmail)
                }
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-5">Suscriptor</th>
                    <th className="py-3 px-4">Área de interés</th>
                    <th className="py-3 px-4">Origen</th>
                    <th className="py-3 px-4">Registro de usuario</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4">Último envío</th>
                    <th className="py-3 px-5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {filteredSubscribers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 px-5 text-center text-xs sm:text-sm text-[#4A5568]"
                      >
                        No hay suscriptores registrados con los filtros actuales. Quienes se suscriban desde el portal público o desde cualquier artículo aparecerán aquí automáticamente.
                      </td>
                    </tr>
                  ) : (
                    filteredSubscribers.map((sub) => {
                      const matchedUser = registeredUserByEmail.get(
                        (sub.email || '').trim().toLowerCase()
                      );

                      return (
                        <tr key={sub.id} className="hover:bg-[#F9F9F7]">
                          <td className="py-3 px-5">
                            <p className="font-mono text-[11px] text-[#B48A3E]">
                              {sub.folio}
                            </p>
                            <p className="font-medium text-[#1A1A1A]">{sub.fullName}</p>
                            <p className="text-xs text-[#4A5568] break-all">
                              {sub.email}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#1A1A1A] max-w-[220px]">
                            {sub.interestArea}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5568] whitespace-nowrap">
                            {sub.source}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {matchedUser ? (
                              <div className="space-y-0.5">
                                <span className="inline-block px-2.5 py-0.5 text-xs font-medium border rounded text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]">
                                  Usuario registrado
                                </span>
                                <p className="text-[11px] text-[#4A5568]">
                                  {matchedUser.profile} ·{' '}
                                  <span className="font-mono">{matchedUser.cedula}</span>
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="inline-block px-2.5 py-0.5 text-xs font-medium border rounded text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]">
                                  No registrado
                                </span>
                                <p className="text-[11px] text-[#64748B]">
                                  Sin ficha en usuarios
                                </p>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2.5 py-0.5 text-xs font-medium border rounded ${
                                sub.status === 'Activo'
                                  ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                  : 'text-[#4A5568] bg-[#F1F5F9] border-[#CBD5E1]'
                              }`}
                            >
                              {sub.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs font-mono text-[#4A5568] whitespace-nowrap">
                            {sub.lastSentAt
                              ? new Date(sub.lastSentAt).toLocaleDateString('es-VE')
                              : 'Pendiente'}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canCreateEdit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onUpdateSubscriber(sub.id, {
                                      status:
                                        sub.status === 'Activo'
                                          ? 'Dado de baja'
                                          : 'Activo',
                                    })
                                  }
                                  className="px-2.5 py-1 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer"
                                >
                                  {sub.status === 'Activo' ? 'Dar de baja' : 'Reactivar'}
                                </button>
                              )}
                              {canDeleteExport && (
                                <button
                                  type="button"
                                  title="Eliminar suscriptor"
                                  onClick={() => void onDeleteSubscriber(sub.id)}
                                  className="p-1.5 rounded border border-[#E2E8F0] text-[#991B1B] hover:border-[#991B1B] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: EMAIL MARKETING & SEGMENTED CAMPAIGN GENERATOR */}
      {section === 'marketing' && (
        <div className="space-y-6">
          {mailTransport?.configured ? (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#166534]">
              <p>
                <strong>Envío directo desde Gmail activo ({mailTransport.senderEmail}):</strong> los boletines se enviarán directamente desde su correo sin depender de Google Apps Script.
              </p>
              {onTestEmailDelivery && (
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={() => void onTestEmailDelivery()}
                  className="px-3 py-1.5 text-xs font-medium text-[#166534] bg-white border border-[#BBF7D0] hover:border-[#166534] rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {testingEmail ? 'Enviando prueba...' : 'Enviar correo de prueba'}
                </button>
              )}
            </div>
          ) : sheetsConnected ? (
            <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#4A5568]">
              <p>
                Envío automático vía <strong>Google Apps Script</strong>. Si obtiene error de permisos en <code className="font-mono text-[#0F2C59]">MailApp.sendEmail</code>, ejecute <strong className="font-mono text-[#0F2C59]">autorizarEnvioCorreos</strong> en su Apps Script y publique una <strong>Nueva versión</strong>, o use el botón <strong>Abrir en Gmail (CCO)</strong> abajo.
              </p>
              {onTestEmailDelivery && (
                <button
                  type="button"
                  disabled={testingEmail}
                  onClick={() => void onTestEmailDelivery()}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {testingEmail ? 'Probando envío...' : 'Probar envío de correo'}
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-4 text-xs sm:text-sm text-[#92400E]">
              Para enviar correos automáticamente al pulsar <strong>Enviar campaña</strong>, active el envío directo con Gmail en el servidor o conecte su <strong>Google Apps Script</strong> en{' '}
              <span className="font-semibold">Configuración General → Google Sheets</span>. También puede usar <strong>Abrir en Gmail (CCO)</strong> o copiar los correos.
            </div>
          )}

          {/* Audience Segmentation Overview & One-Click Segmented Campaign Generator */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
                  Generador de Campañas Segmentadas por Interés
                </p>
                <h2 className="mt-0.5 font-serif text-lg font-semibold text-[#1A1A1A]">
                  Audiencia activa por área de interés del Boletín
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateUnregisteredInviteCampaign}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] hover:border-[#B48A3E] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Invitar a no registrados ({activeUnregisteredSubscribers.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateTemplateForInterest('all')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Generar edición general ({activeSubscribers.length})</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {NEWSLETTER_INTEREST_AREAS.map((area) => {
                const directCount = interestCounts[area] ?? 0;
                const fullCount =
                  interestCounts['Boletín completo (artículos, noticias y eventos)'] ?? 0;
                const reachCount =
                  area === 'Boletín completo (artículos, noticias y eventos)'
                    ? directCount
                    : includeFullBulletin
                      ? directCount + fullCount
                      : directCount;
                const isSelected =
                  segmentationMode === 'interests' && selectedInterests.includes(area);

                return (
                  <div
                    key={area}
                    className={`border rounded-lg p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#EFF6FF]/60 border-[#0F2C59]'
                        : 'bg-[#F9F9F7] border-[#E2E8F0]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1A1A1A] leading-snug">
                          {area}
                        </p>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#0F2C59] shrink-0">
                          {directCount}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#4A5568] tabular-nums">
                        {area === 'Boletín completo (artículos, noticias y eventos)'
                          ? 'Reciben todas las entregas temáticas'
                          : `Alcance total con Boletín completo: ${reachCount} suscriptor(es)`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGenerateTemplateForInterest(area)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] hover:bg-[#0F2C59] hover:text-white rounded-md transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Generar campaña</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left 7 cols: Segmented Campaign Builder */}
            <form
              onSubmit={handleDispatchCampaign}
              className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5"
            >
              <div className="pb-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
                    {editingCampaignId ? 'Editando Borrador de Campaña' : 'Paso 1 y 2 · Configurar y Enviar'}
                  </p>
                  <h2 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
                    Crear y enviar campaña segmentada
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingCampaignId && (
                    <button
                      type="button"
                      onClick={() => setEditingCampaignId(null)}
                      className="px-2.5 py-1 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded cursor-pointer"
                    >
                      Cancelar edición
                    </button>
                  )}
                  <span className="font-mono tabular-nums text-xs px-2.5 py-1 rounded bg-[#F9F9F7] border border-[#E2E8F0] text-[#0F2C59]">
                    {matchedCampaignRecipients.length} destinatario(s)
                  </span>
                </div>
              </div>

              {/* Segmentation Selector */}
              <div className="space-y-3 p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1A1A]">
                    <Filter className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Segmentación de destinatarios</span>
                  </span>
                  <div className="inline-flex flex-wrap rounded-md border border-[#E2E8F0] bg-white p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setSegmentationMode('all')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        segmentationMode === 'all'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      Todos ({activeSubscribers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSegmentationMode('unregistered')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        segmentationMode === 'unregistered'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      No registrados ({activeUnregisteredSubscribers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSegmentationMode('interests')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        segmentationMode === 'interests'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      Por intereses
                    </button>
                    <button
                      type="button"
                      onClick={() => setSegmentationMode('manual')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        segmentationMode === 'manual'
                          ? 'bg-[#0F2C59] text-white'
                          : 'text-[#4A5568] hover:text-[#1A1A1A]'
                      }`}
                    >
                      Manual ({manualRecipientIds.length})
                    </button>
                  </div>
                </div>

                {segmentationMode === 'unregistered' && (
                  <div className="p-3 bg-white border border-[#E2E8F0] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <p className="text-[#4A5568] leading-relaxed">
                      Segmento dinámico: solo incluye suscriptores activos cuyo correo aún no figura en la base de datos de{' '}
                      <span className="font-medium text-[#1A1A1A]">Usuarios</span> (
                      <strong className="font-mono tabular-nums text-[#92400E]">
                        {activeUnregisteredSubscribers.length}
                      </strong>{' '}
                      de {activeSubscribers.length} activos).
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateUnregisteredInviteCampaign}
                      className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cargar plantilla de invitación
                    </button>
                  </div>
                )}

                {segmentationMode === 'interests' && (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-[11px] text-[#4A5568]">
                      Seleccione uno o varios intereses registrados por los suscriptores:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {NEWSLETTER_INTEREST_AREAS.map((area) => {
                        const checked = selectedInterests.includes(area);
                        const count = interestCounts[area] ?? 0;
                        return (
                          <label
                            key={area}
                            className={`flex items-start justify-between gap-2 p-2.5 rounded border text-xs cursor-pointer transition-colors ${
                              checked
                                ? 'bg-white border-[#0F2C59] text-[#1A1A1A]'
                                : 'bg-white/60 border-[#E2E8F0] text-[#4A5568] hover:bg-white'
                            }`}
                          >
                            <span className="flex items-start gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleInterestSelection(area)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59]"
                              />
                              <span className="font-medium leading-snug">{area}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0F2C59] shrink-0">
                              {count}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#1A1A1A] pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeFullBulletin}
                        onChange={(e) => setIncludeFullBulletin(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59]"
                      />
                      <span>
                        Incluir también a suscriptores de «Boletín completo» (+
                        <span className="font-mono tabular-nums font-medium">
                          {interestCounts['Boletín completo (artículos, noticias y eventos)'] ?? 0}
                        </span>
                        )
                      </span>
                    </label>
                  </div>
                )}

                {segmentationMode === 'manual' && (
                  <div className="max-h-44 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-white">
                    {activeSubscribers.length === 0 ? (
                      <p className="p-3 text-xs text-[#4A5568]">
                        No hay suscriptores activos registrados todavía.
                      </p>
                    ) : (
                      activeSubscribers.map((sub) => {
                        const checked = manualRecipientIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className="flex items-center justify-between gap-3 p-2.5 text-xs cursor-pointer hover:bg-[#F9F9F7]"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setManualRecipientIds((prev) =>
                                    prev.includes(sub.id)
                                      ? prev.filter((id) => id !== sub.id)
                                      : [...prev, sub.id]
                                  )
                                }
                                className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59]"
                              />
                              <span className="font-medium text-[#1A1A1A] truncate">
                                {sub.fullName}
                              </span>
                            </span>
                            <span className="font-mono text-[11px] text-[#4A5568] truncate">
                              {sub.email}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Matched Recipients Summary & Toggle */}
                <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                  {matchedCampaignRecipients.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <span className="text-[#92400E]">
                        No hay suscriptores activos en este segmento todavía.
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('subscribers')}
                        className="text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
                      >
                        Ir a Suscriptores →
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-[#4A5568]">
                        Destinatarios listos:{' '}
                        <strong className="text-[#0F2C59] tabular-nums">
                          {matchedCampaignRecipients.length} suscriptor(es) activo(s)
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRecipientsList((v) => !v)}
                        className="text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
                      >
                        {showRecipientsList
                          ? 'Ocultar destinatarios'
                          : 'Ver lista de destinatarios'}
                      </button>
                    </>
                  )}
                </div>

                {showRecipientsList && matchedCampaignRecipients.length > 0 && (
                  <div className="max-h-36 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded bg-white text-[11px]">
                    {matchedCampaignRecipients.map((r) => {
                      const isReg = registeredUserByEmail.has(
                        (r.email || '').trim().toLowerCase()
                      );
                      return (
                        <div
                          key={r.id}
                          className="px-3 py-1.5 flex items-center justify-between gap-3"
                        >
                          <span className="font-medium text-[#1A1A1A] truncate">
                            {r.fullName}{' '}
                            <span className="font-normal text-[#64748B]">({r.email})</span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                isReg
                                  ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                  : 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]'
                              }`}
                            >
                              {isReg ? 'Registrado' : 'No registrado'}
                            </span>
                            <span className="text-[#4A5568] truncate max-w-[150px] hidden sm:inline">
                              {r.interestArea}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="campaign-name"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                  >
                    Nombre de la campaña (control interno)
                  </label>
                  <input
                    id="campaign-name"
                    type="text"
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    placeholder="Ej. Edición Diciembre — Investigación"
                    className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>

                <div>
                  <label
                    htmlFor="campaign-subject"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                  >
                    Asunto del correo electrónico *
                  </label>
                  <input
                    id="campaign-subject"
                    type="text"
                    required
                    value={campaignSubject}
                    onChange={(e) => setCampaignSubject(e.target.value)}
                    placeholder="Ej. Boletín Histórico Vol. VII — Nuevos hallazgos"
                    className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="campaign-intro"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  Mensaje editorial / Cuerpo de la campaña
                </label>
                <textarea
                  id="campaign-intro"
                  rows={3}
                  value={campaignIntro}
                  onChange={(e) => setCampaignIntro(e.target.value)}
                  placeholder="Redacte el mensaje de apertura o convocatoria para este segmento..."
                  className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#1A1A1A]">
                    Artículos del Boletín incluidos ({selectedArticleIds.length})
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedArticleIds(publishedPosts.map((p) => p.id))
                      }
                      className="font-medium text-[#0F2C59] hover:underline cursor-pointer"
                    >
                      Incluir publicados ({publishedPosts.length})
                    </button>
                    {selectedArticleIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedArticleIds([])}
                        className="text-[#4A5568] hover:underline cursor-pointer"
                      >
                        Limpiar selección
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7]">
                  {blogPosts.map((post) => {
                    const checked = selectedArticleIds.includes(post.id);
                    return (
                      <label
                        key={post.id}
                        className="flex items-start gap-3 p-3 cursor-pointer hover:bg-white transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleArticleSelection(post.id)}
                          className="mt-1 h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-[#0F2C59]">
                              {post.edition} · {post.type}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded border ${getBlogStatusClasses(
                                post.status
                              )}`}
                            >
                              {post.status}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-medium text-[#1A1A1A] mt-0.5">
                            {post.title}
                          </p>
                          <p className="text-[11px] text-[#4A5568]">
                            {post.author.name} · {post.doiOrFolio}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
                <div>
                  <label
                    htmlFor="campaign-cta-label"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                  >
                    Texto de botón opcional en el correo
                  </label>
                  <input
                    id="campaign-cta-label"
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Ej. Leer en el portal institucional"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
                <div>
                  <label
                    htmlFor="campaign-cta-url"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                  >
                    Enlace destino del botón (URL https://...)
                  </label>
                  <input
                    id="campaign-cta-url"
                    type="url"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="https://tu-sitio.vercel.app/#boletin"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={matchedCampaignRecipients.length === 0}
                    onClick={() => void handleCopyRecipients()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {copiedEmails
                        ? 'Correos copiados'
                        : `Copiar correos (${matchedCampaignRecipients.length})`}
                    </span>
                  </button>

                  {matchedCampaignRecipients.length > 0 && (
                    <a
                      href={gmailComposeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abre una ventana de redacción en tu Gmail con los destinatarios en copia oculta (CCO)"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                      <span>Abrir en Gmail (CCO)</span>
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {canCreateEdit && (
                    <button
                      type="button"
                      disabled={
                        savingDraft ||
                        sendingCampaign ||
                        !campaignSubject.trim() ||
                        (selectedArticleIds.length === 0 && !campaignIntro.trim())
                      }
                      onClick={() => void handleSaveDraftClick()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Save className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                      <span>
                        {savingDraft
                          ? 'Guardando...'
                          : editingCampaignId
                            ? 'Actualizar borrador'
                            : 'Guardar borrador'}
                      </span>
                    </button>
                  )}

                  {canApproveManage && (
                    <button
                      type="submit"
                      disabled={
                        sendingCampaign ||
                        savingDraft ||
                        matchedCampaignRecipients.length === 0 ||
                        !campaignSubject.trim() ||
                        (selectedArticleIds.length === 0 && !campaignIntro.trim())
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Send className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                      <span>
                        {sendingCampaign
                          ? 'Enviando correos...'
                          : `Enviar automáticamente a ${matchedCampaignRecipients.length} suscriptor(es)`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* Right 5 cols: Live Email Newsletter Preview */}
            <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F9F9F7] border-b border-[#E2E8F0] flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                  Vista previa del correo
                </p>
                <span className="text-[11px] font-mono tabular-nums text-[#0F2C59]">
                  {selectedArticlesForEmail.length} artículo(s)
                </span>
              </div>

              <div className="p-4 bg-[#F1F5F9]">
                <div className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden shadow-xs">
                  <div className="bg-[#0F2C59] px-5 py-4 text-white">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-[#E6C98F]">
                      Boletín Histórico Institucional
                    </p>
                    <p className="mt-1 font-serif text-base font-semibold">
                      {institutionFooter.name}
                    </p>
                    <p className="mt-1 text-[11px] text-[#CBD5E1]">
                      Edición dirigida a:{' '}
                      {segmentationMode === 'interests' && selectedInterests.length > 0
                        ? selectedInterests.join(' · ')
                        : resolvedSegmentType}
                    </p>
                  </div>

                  <div className="p-5 bg-[#F9F9F7] space-y-4">
                    <p className="font-serif text-base font-semibold text-[#1A1A1A]">
                      {campaignSubject || 'Asunto del boletín'}
                    </p>
                    {campaignIntro && (
                      <p className="text-xs text-[#334155] leading-relaxed whitespace-pre-line">
                        {campaignIntro}
                      </p>
                    )}

                    <div className="space-y-3">
                      {selectedArticlesForEmail.length === 0 ? (
                        <p className="text-xs italic text-[#4A5568] bg-white border border-[#E2E8F0] rounded p-3">
                          Campaña comunicacional sin artículos adjuntos (puede incluir artículos desde el panel izquierdo).
                        </p>
                      ) : (
                        selectedArticlesForEmail.map((art) => (
                          <div
                            key={art.id}
                            className="bg-white border border-[#E2E8F0] rounded p-3.5 space-y-1.5"
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                              {art.type} · {art.edition}
                            </p>
                            <p className="font-serif text-sm font-semibold text-[#0F2C59]">
                              {art.title}
                            </p>
                            <p className="text-xs text-[#1A1A1A]/85 line-clamp-3 leading-relaxed">
                              {art.summary}
                            </p>
                            <p className="text-[11px] text-[#4A5568]">
                              {art.author.name} · <span className="font-mono">{art.doiOrFolio}</span>
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    {ctaLabel.trim() && ctaUrl.trim() && (
                      <div className="pt-1">
                        <span className="inline-block px-4 py-2 text-xs font-semibold text-white bg-[#0F2C59] rounded">
                          {ctaLabel.trim()}
                        </span>
                      </div>
                    )}

                    {/* Share on Social Networks & with Colleagues */}
                    <div className="bg-white border border-[#E2E8F0] rounded p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#B48A3E]">
                          <Share2 className="w-3 h-3" aria-hidden="true" />
                          <span>Difusión y Red Académica</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleCopyShareLink()}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F2C59] hover:text-[#B48A3E] cursor-pointer"
                        >
                          {copiedShareLink ? (
                            <>
                              <Check className="w-3 h-3" aria-hidden="true" />
                              <span>Enlace copiado</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              <span>Copiar enlace</span>
                            </>
                          )}
                        </button>
                      </div>

                      <p className="text-[11px] text-[#4A5568] leading-snug">
                        Comparta esta edición del Boletín en redes sociales o reenvíela a colegas, docentes e investigadores interesados en la historia del Zulia:
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={whatsappShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors"
                        >
                          WhatsApp
                        </a>
                        <a
                          href={xShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors"
                        >
                          X (Twitter)
                        </a>
                        <a
                          href={facebookShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors"
                        >
                          Facebook
                        </a>
                        <a
                          href={linkedInShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors"
                        >
                          LinkedIn
                        </a>
                        <a
                          href={mailShareUrl}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded transition-colors"
                        >
                          <Mail className="w-3 h-3 text-[#E6C98F]" aria-hidden="true" />
                          <span>Enviar a otra persona</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Institutional Footer */}
                  <div className="px-5 py-4 bg-[#0F2C59] border-t-[3px] border-[#B48A3E] text-[#E2E8F0] space-y-2.5">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
                        {institutionFooter.subtitle}
                      </p>
                      <p className="mt-0.5 font-serif text-sm font-semibold text-white">
                        {institutionFooter.name}
                      </p>
                      <p className="mt-1 text-[11px] text-[#CBD5E1] leading-relaxed">
                        Institución encargada de custodiar, catalogar y difundir el patrimonio documental, hemerográfico y bibliográfico del Estado Zulia.
                      </p>
                    </div>

                    <div className="text-[11px] space-y-0.5 leading-relaxed">
                      <p>
                        <strong className="text-white">Sede:</strong> {institutionFooter.address} ·{' '}
                        {institutionFooter.city}
                      </p>
                      <p>
                        <strong className="text-white">Horario de atención en sala:</strong>{' '}
                        {institutionFooter.hours}
                      </p>
                      <p>
                        {institutionFooter.phone && (
                          <>
                            <strong className="text-white">Teléfono:</strong>{' '}
                            {institutionFooter.phone} ·{' '}
                          </>
                        )}
                        <strong className="text-white">Correo:</strong>{' '}
                        <span className="text-[#E6C98F] underline">{institutionFooter.email}</span>
                      </p>
                    </div>

                    <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#CBD5E1]">
                      <span>
                        © {new Date().getFullYear()} {institutionFooter.name}
                      </span>
                      <a
                        href={previewShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#E6C98F] hover:text-white underline"
                      >
                        Consultar Boletín y Catálogo Digital
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Campaign History Table */}
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Campañas Creadas e Historial de Envíos
                </h3>
                <p className="text-xs text-[#4A5568]">
                  Borradores y envíos segmentados sincronizados con la hoja Campanas de Google Sheets.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                    <th className="py-3 px-5">Campaña y Asunto</th>
                    <th className="py-3 px-4">Segmento e Intereses</th>
                    <th className="py-3 px-4">Artículos</th>
                    <th className="py-3 px-4 text-right">Entregados</th>
                    <th className="py-3 px-4">Estado y Detalle</th>
                    <th className="py-3 px-5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 px-5 text-center text-xs sm:text-sm text-[#4A5568]"
                      >
                        Aún no se han creado campañas del Boletín. Seleccione un área de interés arriba o configure su primera campaña en el formulario.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((cmp) => {
                      const segmentSummary =
                        cmp.targetInterests && cmp.targetInterests.length > 0
                          ? cmp.targetInterests.join(' · ')
                          : cmp.segment;
                      const canInstantSend =
                        canApproveManage &&
                        (cmp.status === 'Borrador' ||
                          cmp.status === 'Error' ||
                          cmp.status === 'Registrada (sin webhook)');

                      return (
                        <tr key={cmp.id} className="hover:bg-[#F9F9F7]">
                          <td className="py-3 px-5 max-w-xs">
                            <p className="font-mono text-[11px] text-[#4A5568]">
                              {new Date(cmp.createdAt).toLocaleString('es-VE')} · {cmp.sentBy}
                            </p>
                            {cmp.campaignName && cmp.campaignName !== cmp.subject && (
                              <p className="text-xs font-semibold text-[#0F2C59]">
                                {cmp.campaignName}
                              </p>
                            )}
                            <p className="font-medium text-[#1A1A1A]">{cmp.subject}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#1A1A1A] max-w-xs">
                            <p>{segmentSummary}</p>
                            {cmp.targetInterests &&
                              cmp.targetInterests.length > 0 &&
                              cmp.includeFullBulletinSubscribers !== false && (
                                <p className="text-[11px] text-[#64748B]">
                                  + Boletín completo
                                </p>
                              )}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4A5568] max-w-xs">
                            {cmp.articleTitles.length > 0
                              ? cmp.articleTitles.join(' · ')
                              : 'Comunicado editorial'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {cmp.sentCount}/{cmp.recipientCount}
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${getCampaignStatusClasses(
                                cmp.status
                              )}`}
                            >
                              {cmp.status}
                            </span>
                            <p className="mt-1 text-[11px] text-[#4A5568] line-clamp-2">
                              {cmp.deliveryDetails}
                            </p>
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canInstantSend && (
                                <button
                                  type="button"
                                  disabled={dispatchingId === cmp.id}
                                  title="Enviar ahora a suscriptores del segmento"
                                  onClick={async () => {
                                    setDispatchingId(cmp.id);
                                    try {
                                      await onDispatchExistingCampaign(cmp.id);
                                    } finally {
                                      setDispatchingId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 rounded cursor-pointer"
                                >
                                  <Send className="w-3 h-3 text-[#B48A3E]" aria-hidden="true" />
                                  <span>
                                    {dispatchingId === cmp.id ? 'Enviando...' : 'Enviar'}
                                  </span>
                                </button>
                              )}

                              {canCreateEdit && (
                                <button
                                  type="button"
                                  title={
                                    cmp.status === 'Borrador'
                                      ? 'Editar borrador'
                                      : 'Duplicar campaña en el editor'
                                  }
                                  onClick={() =>
                                    handleLoadCampaignIntoComposer(
                                      cmp,
                                      cmp.status === 'Borrador'
                                    )
                                  }
                                  className="p-1.5 rounded border border-[#E2E8F0] text-[#0F2C59] hover:border-[#0F2C59] cursor-pointer"
                                >
                                  {cmp.status === 'Borrador' ? (
                                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>
                              )}

                              {canDeleteExport && (
                                <button
                                  type="button"
                                  title="Eliminar campaña"
                                  onClick={() => void onDeleteCampaign(cmp.id)}
                                  className="p-1.5 rounded border border-[#E2E8F0] text-[#991B1B] hover:border-[#991B1B] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
