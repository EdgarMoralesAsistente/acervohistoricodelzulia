import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Cake,
  ClipboardList,
  Download,
  FileBarChart2,
  Lock,
  LogOut,
  Megaphone,
  Newspaper,
  RefreshCw,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import type {
  AdminRoleDefinition,
  AuthenticatedStaffProfile,
  AvailabilityConfig,
  BlogArticleRecord,
  GoogleSheetsConfig,
  GuidedTourRecord,
  HeritageReportRecord,
  HeritageReportSource,
  HeritageReportStatus,
  InventoryRecord,
  LoanItemRecord,
  LoanStatus,
  MessageTemplate,
  MessageTemplateChannel,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  PermissionModuleKey,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  ReservationStatus,
  StaffAccount,
  SystemGeneralConfig,
  UserProfileType,
} from '../types/archive';
import { DEFAULT_ARCHIVE_NETWORK } from '../data/collections';
import {
  collectBirthdayContacts,
  getLocalTodayYmd,
} from '../utils/birthdays';
import type { InventoryImportRowPayload } from '../utils/inventorySheetCsv';
import { notifySyncChange, subscribeSyncChange } from '../utils/syncChannel';
import { AdminBlogTab } from './admin/AdminBlogTab';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminExternalGazettesTab } from './admin/AdminExternalGazettesTab';
import { AdminHeritageReportsTab } from './admin/AdminHeritageReportsTab';
import type { BulkImportSummary } from './admin/AdminInventoryBulkModal';
import { AdminInventoryTab } from './admin/AdminInventoryTab';
import { AdminLoansTab } from './admin/AdminLoansTab';
import { AdminPressTab } from './admin/AdminPressTab';
import { AdminReportsTab } from './admin/AdminReportsTab';
import { AdminReservationsCrmTab } from './admin/AdminReservationsCrmTab';
import { AdminScientificArticlesTab } from './admin/AdminScientificArticlesTab';
import {
  AdminSystemConfigTab,
  type ConfigSection,
} from './admin/AdminSystemConfigTab';
import { AuthorAttributionLink } from './AuthorContactModal';

interface AdminPortalProps {
  onExitAdmin: () => void;
}

type AdminTab =
  | 'dashboard'
  | 'reservations'
  | 'loans'
  | 'inventory'
  | 'gazettes'
  | 'scientific-articles'
  | 'reports'
  | 'heritage-reports'
  | 'blog'
  | 'press'
  | 'config';

const TAB_TITLES: Record<AdminTab, string> = {
  dashboard: 'Dashboard e Indicadores de Archivo',
  reservations: 'CRM de Reservaciones y Agenda',
  loans: 'Préstamos y Circulación en Sala',
  inventory: 'Base de Datos de Inventario',
  gazettes: 'Gacetas Oficiales y Bases Externas',
  'scientific-articles': 'Artículos Científicos y Publicaciones Seriadas',
  reports: 'Reportes de Gestión Institucional',
  'heritage-reports': 'Informes Patrimoniales (Dossier Histórico)',
  blog: 'Gestión Editorial del Blog',
  press: 'Gestión de Prensa y Eventos',
  config: 'Configuración General, Usuarios y Permisos',
};

const DEFAULT_SYSTEM_CONFIG_FALLBACK: SystemGeneralConfig = {
  institutionName: 'Acervo Histórico del Estado Zulia',
  subtitle: 'Patrimonio y Memoria Documental',
  city: 'Maracaibo, Estado Zulia, Venezuela',
  address: 'Av. El Milagro, Palacio de los Cóndores / Sede Hemerográfica, Maracaibo',
  hours: 'Lunes a viernes · 8:30 a. m. – 3:30 p. m.',
  email: 'consultas@acervozulia.gob.ve',
  phone: '+58 (261) 722-4190',
  readingRoomCapacity: '18 puestos de lectura · Máx. 5 documentos o libros por turno',
  maxLoanHoursInRoom: 3,
  requireIdDocument: true,
  pencilOnly: true,
  noFlashPhotography: true,
  glovesForPre1900: true,
  autoCreateLoanOnCheckIn: true,
  publicReservationsEnabled: true,
  guidedToursEnabled: true,
  maxGuidedTourAttendeesPerSlot: 40,
  inventoryInstitutions: [
    'Acervo Histórico',
    'Casa de la Capitulación',
    'Museo Histórico Rafael Urdaneta',
  ],
  institutionSiglas: {
    'Acervo Histórico': 'AH',
    'Casa de la Capitulación': 'CC',
    'Museo Histórico Rafael Urdaneta': 'MHRU',
  },
  inventoryClasses: ['Libro', 'Revista', 'Documento', 'Foto', 'Mapa', 'Plano'],
  inventoryCollections: [
    'Archivo Histórico',
    'Biblioteca de Temas Zulianos',
    'Hemeroteca y Gacetas Oficiales',
    'Preservación y Digitalización',
  ],
  inventoryConservationStates: [
    'Óptimo',
    'Estable — Consulta supervisada',
    'Digitalizado',
    'Delicado — Requiere estabilización',
    'En restauración',
  ],
  inventoryAccessibilityOptions: [
    {
      id: 'acc-libre',
      name: 'Consulta libre',
      description:
        'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    },
    {
      id: 'acc-limitada',
      name: 'Consulta limitada',
      description:
        'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    },
    {
      id: 'acc-restringida',
      name: 'Consulta restringida',
      description:
        'Acceso reservado por fragilidad física o disposición normativa; requiere autorización previa de la Dirección.',
    },
    {
      id: 'acc-digital',
      name: 'Solo reproducción digital',
      description:
        'Original resguardado en bóveda por preservación; disponible únicamente mediante facsímil o copia digitalizada.',
    },
  ],
  blogThematicLines: [
    'Paleografía y Diplomática',
    'Cartografía y Economía',
    'Hemerografía',
    'Conservación Científica',
    'Historia Urbana',
  ],
  blogAuthors: [
    'MSc. Rafael Ángel Bracho',
    'Dra. Mariela Quintero Vílchez',
    'Lic. Sofía Urdaneta Morales',
    'Ing. Teresa Mavárez Villasmil',
    'Dr. Carlos Eduardo Parra',
    'Equipo Editorial AHEZ',
  ],
  pressCategories: [
    'Nota de Prensa',
    'Coloquio y Jornada',
    'Exposición Documental',
    'Comunicado Oficial',
    'Convocatoria',
  ],
  pressAuthors: [
    'Coordinación de Prensa AHEZ',
    'Equipo de Divulgación Cultural',
    'Dirección General AHEZ',
    'Red de Archivos del Zulia',
  ],
  archiveNetwork: DEFAULT_ARCHIVE_NETWORK,
  externalGazetteSources: [
    {
      id: 'ext-gacetas-decretos',
      name: 'Gacetas Oficiales - Decretos',
      schemaType: 'decrees',
      sourceUrl: '',
      sheetName: 'DATA',
      institution: 'Acervo Histórico',
      enabledInPublicCatalog: true,
      description:
        'Índice documental de Decretos Nacionales publicados en Gacetas Oficiales Ordinarias y Extraordinarias.',
    },
    {
      id: 'ext-gacetas-nacionalizacion',
      name: 'Gacetas Oficiales - Nacionalización',
      schemaType: 'naturalizations',
      sourceUrl: '',
      sheetName: 'Gacetas Oficiales - Nacionalización',
      institution: 'Acervo Histórico',
      enabledInPublicCatalog: true,
      description:
        'Base nominal de personas naturalizadas publicadas en Gacetas Oficiales.',
    },
    {
      id: 'ext-articulos-cientificos',
      name: 'Artículos Científicos',
      schemaType: 'scientific_articles',
      sourceUrl: '',
      sheetName: 'Artículos Científicos',
      institution: 'Acervo Histórico',
      enabledInPublicCatalog: true,
      description:
        'Índice hemerográfico de artículos científicos publicados en revistas arbitradas, boletines y anuarios.',
    },
  ],
};

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadReservationsCsv(reservations: ReadingRoomReservation[]): void {
  const headers = [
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

  const lines = [headers.join(',')];
  for (const r of reservations) {
    lines.push(
      [
        r.reservationCode,
        r.date,
        r.timeSlot,
        r.status,
        r.visitorName,
        r.visitorIdNumber,
        r.visitorEmail,
        r.visitorPhone || '',
        r.municipality || '',
        r.parish || '',
        r.userProfile || '',
        r.affiliation || '',
        r.researchTopic,
        r.items.length,
        r.items.map((i) => i.referenceCode).join(' | '),
        r.items.map((i) => i.title).join(' | '),
        r.createdAt,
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
  link.download = `reservaciones_acervo_zulia_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminPortal({ onExitAdmin }: AdminPortalProps) {
  // Authentication state kept strictly in component memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthenticatedStaffProfile | null>(null);
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  // Store slices
  const [reservations, setReservations] = useState<ReadingRoomReservation[]>([]);
  const [loans, setLoans] = useState<ReadingRoomLoan[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [availability, setAvailability] = useState<AvailabilityConfig | null>(null);
  const [systemConfig, setSystemConfig] = useState<SystemGeneralConfig>(
    DEFAULT_SYSTEM_CONFIG_FALLBACK
  );
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>({
    webhookUrl: '',
    autoSync: false,
  });
  const [blogPosts, setBlogPosts] = useState<BlogArticleRecord[]>([]);
  const [pressPosts, setPressPosts] = useState<BlogArticleRecord[]>([]);
  const [newsletterSubscribers, setNewsletterSubscribers] = useState<
    NewsletterSubscriberRecord[]
  >([]);
  const [newsletterCampaigns, setNewsletterCampaigns] = useState<
    NewsletterCampaignRecord[]
  >([]);
  const [pressCampaigns, setPressCampaigns] = useState<
    NewsletterCampaignRecord[]
  >([]);
  const [roles, setRoles] = useState<AdminRoleDefinition[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [messageTemplates, setMessageTemplates] = useState<MessageTemplate[]>([]);
  const [heritageReports, setHeritageReports] = useState<HeritageReportRecord[]>([]);
  const [guidedTours, setGuidedTours] = useState<GuidedTourRecord[]>([]);

  // Cross-tab selections and async flags
  const [selectedLoanId, setSelectedLoanId] = useState<string>('');
  const [configSubTabRequest, setConfigSubTabRequest] = useState<ConfigSection | null>(null);
  const [birthdayPresetRequest, setBirthdayPresetRequest] = useState<{
    nonce: number;
    recipientId?: string;
  } | null>(null);
  const [dismissedBirthdayBannerYmd, setDismissedBirthdayBannerYmd] = useState<string>('');
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [statusFeedback, setStatusFeedback] = useState<string>('');
  const [statusError, setStatusError] = useState<string>('');

  const [savingSystem, setSavingSystem] = useState<boolean>(false);
  const [savingCalendar, setSavingCalendar] = useState<boolean>(false);
  const [savingSheets, setSavingSheets] = useState<boolean>(false);
  const [syncingSheets, setSyncingSheets] = useState<boolean>(false);
  const [pullingSheets, setPullingSheets] = useState<boolean>(false);
  const [testingEmail, setTestingEmail] = useState<boolean>(false);
  const [mailTransport, setMailTransport] = useState<{
    configured: boolean;
    senderEmail: string;
    providerLabel: string;
  }>({ configured: false, senderEmail: '', providerLabel: '' });
  const [savingRoles, setSavingRoles] = useState<boolean>(false);
  const availabilitySaveTimerRef = useRef<number | null>(null);
  const availabilityRequestSeqRef = useRef<number>(0);
  const availabilityLatestRef = useRef<AvailabilityConfig | null>(null);
  const pendingAvailabilitySaveRef = useRef<AvailabilityConfig | null>(null);
  const authTokenLatestRef = useRef<string>('');
  const systemConfigSaveTimerRef = useRef<number | null>(null);
  const activeTabRef = useRef<AdminTab>(activeTab);
  const editingConfigGuardRef = useRef<boolean>(false);
  const lastOverviewSyncAtRef = useRef<number>(0);
  const overviewInFlightRef = useRef<boolean>(false);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!authToken) {
      const frameId = window.requestAnimationFrame(() => {
        emailInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frameId);
    }
    return undefined;
  }, [authToken]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    availabilityLatestRef.current = availability;
  }, [availability]);

  useEffect(() => {
    authTokenLatestRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    editingConfigGuardRef.current =
      savingSystem ||
      savingCalendar ||
      availabilitySaveTimerRef.current !== null ||
      systemConfigSaveTimerRef.current !== null;
  }, [savingSystem, savingCalendar]);

  useEffect(() => {
    return () => {
      if (availabilitySaveTimerRef.current !== null) {
        window.clearTimeout(availabilitySaveTimerRef.current);
        availabilitySaveTimerRef.current = null;
        const pendingAvail = pendingAvailabilitySaveRef.current;
        const token = authTokenLatestRef.current;
        pendingAvailabilitySaveRef.current = null;
        if (pendingAvail && token) {
          void fetch('/api/admin/availability', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(pendingAvail),
            keepalive: true,
          }).catch(() => undefined);
        }
      }
      if (systemConfigSaveTimerRef.current !== null) {
        window.clearTimeout(systemConfigSaveTimerRef.current);
      }
    };
  }, []);

  const loadOverview = useCallback(
    async (
      token: string,
      options?: { silent?: boolean; forceSheets?: boolean }
    ) => {
      const silent = Boolean(options?.silent);
      const forceSheets = Boolean(options?.forceSheets);
      if (silent && overviewInFlightRef.current && !forceSheets) {
        return;
      }
      overviewInFlightRef.current = true;
      if (!silent) {
        setLoadingData(true);
        setStatusError('');
      }
      try {
        const query = forceSheets
          ? `forceSheets=1&_t=${Date.now()}`
          : `_t=${Date.now()}`;
        const res = await fetch(`/api/admin/overview?${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          setAuthToken('');
          setCurrentUser(null);
          setAuthError('Su sesión administrativa expiró. Ingrese nuevamente para continuar.');
          return;
        }
        if (!res.ok) throw new Error('Error cargando datos');
        const data = (await res.json()) as {
          currentUser?: AuthenticatedStaffProfile | null;
          reservations: ReadingRoomReservation[];
          loans: ReadingRoomLoan[];
          inventory?: InventoryRecord[];
          registeredUsers: RegisteredUser[];
          availability: AvailabilityConfig;
          systemConfig: SystemGeneralConfig;
          googleSheets: GoogleSheetsConfig;
          blogPosts: BlogArticleRecord[];
          pressPosts?: BlogArticleRecord[];
          newsletterSubscribers?: NewsletterSubscriberRecord[];
          newsletterCampaigns?: NewsletterCampaignRecord[];
          pressCampaigns?: NewsletterCampaignRecord[];
          roles: AdminRoleDefinition[];
          staffAccounts: StaffAccount[];
          messageTemplates?: MessageTemplate[];
          heritageReports?: HeritageReportRecord[];
          guidedTours?: GuidedTourRecord[];
          mailTransport?: {
            configured: boolean;
            senderEmail: string;
            providerLabel: string;
          };
        };

        if (data.currentUser) {
          setCurrentUser(data.currentUser);
          const isSuperProfile = Boolean(
            data.currentUser.isProtected ||
              data.currentUser.roleId === 'role-superadmin'
          );
          if (!isSuperProfile) {
            const tabOrder: AdminTab[] = [
              'dashboard',
              'reservations',
              'loans',
              'inventory',
              'gazettes',
              'scientific-articles',
              'reports',
              'heritage-reports',
              'blog',
              'press',
              'config',
            ];
            const canViewWithPerms = (tab: AdminTab) =>
              tab === 'config'
                ? Boolean(
                    data.currentUser?.permissions?.config?.view ||
                      data.currentUser?.permissions?.templates?.view ||
                      data.currentUser?.permissions?.users?.view
                  )
                : tab === 'reservations'
                  ? Boolean(
                      data.currentUser?.permissions?.reservations?.view ||
                        data.currentUser?.permissions?.guidedTours?.view
                    )
                  : tab === 'gazettes'
                    ? Boolean(data.currentUser?.permissions?.gazettes?.view)
                    : tab === 'scientific-articles'
                      ? Boolean(data.currentUser?.permissions?.scientificArticles?.view)
                      : tab === 'heritage-reports'
                        ? Boolean(data.currentUser?.permissions?.heritageReports?.view)
                        : Boolean(data.currentUser?.permissions?.[tab]?.view);
            if (!canViewWithPerms(activeTabRef.current)) {
              const firstAllowed = tabOrder.find(canViewWithPerms);
              if (firstAllowed) {
                setActiveTab(firstAllowed);
              }
            }
          }
        }
        setReservations(data.reservations ?? []);
        setLoans(data.loans ?? []);
        setInventory(data.inventory ?? []);
        setRegisteredUsers(data.registeredUsers ?? []);

        const skipConfigOverwrite =
          silent &&
          (activeTabRef.current === 'config' ||
            editingConfigGuardRef.current ||
            availabilitySaveTimerRef.current !== null ||
            systemConfigSaveTimerRef.current !== null);

        if (!skipConfigOverwrite) {
          setAvailability(data.availability ?? null);
          if (data.systemConfig) {
            setSystemConfig({
              ...DEFAULT_SYSTEM_CONFIG_FALLBACK,
              ...data.systemConfig,
              inventoryInstitutions:
                data.systemConfig.inventoryInstitutions &&
                data.systemConfig.inventoryInstitutions.length > 0
                  ? data.systemConfig.inventoryInstitutions
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryInstitutions,
              inventoryClasses:
                data.systemConfig.inventoryClasses &&
                data.systemConfig.inventoryClasses.length > 0
                  ? data.systemConfig.inventoryClasses
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryClasses,
              inventoryCollections:
                data.systemConfig.inventoryCollections &&
                data.systemConfig.inventoryCollections.length > 0
                  ? data.systemConfig.inventoryCollections
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryCollections,
              inventoryConservationStates:
                data.systemConfig.inventoryConservationStates &&
                data.systemConfig.inventoryConservationStates.length > 0
                  ? data.systemConfig.inventoryConservationStates
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryConservationStates,
              inventoryAccessibilityOptions:
                Array.isArray(data.systemConfig.inventoryAccessibilityOptions) &&
                data.systemConfig.inventoryAccessibilityOptions.length > 0
                  ? data.systemConfig.inventoryAccessibilityOptions
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryAccessibilityOptions,
              institutionSiglas: {
                ...DEFAULT_SYSTEM_CONFIG_FALLBACK.institutionSiglas,
                ...(data.systemConfig.institutionSiglas ?? {}),
              },
              blogThematicLines:
                data.systemConfig.blogThematicLines &&
                data.systemConfig.blogThematicLines.length > 0
                  ? data.systemConfig.blogThematicLines
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.blogThematicLines,
              blogAuthors:
                data.systemConfig.blogAuthors &&
                data.systemConfig.blogAuthors.length > 0
                  ? data.systemConfig.blogAuthors
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.blogAuthors,
              pressCategories:
                data.systemConfig.pressCategories &&
                data.systemConfig.pressCategories.length > 0
                  ? data.systemConfig.pressCategories
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.pressCategories,
              pressAuthors:
                data.systemConfig.pressAuthors &&
                data.systemConfig.pressAuthors.length > 0
                  ? data.systemConfig.pressAuthors
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.pressAuthors,
              archiveNetwork:
                Array.isArray(data.systemConfig.archiveNetwork) &&
                data.systemConfig.archiveNetwork.length > 0
                  ? data.systemConfig.archiveNetwork
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.archiveNetwork,
              externalGazetteSources:
                Array.isArray(data.systemConfig.externalGazetteSources) &&
                data.systemConfig.externalGazetteSources.length > 0
                  ? data.systemConfig.externalGazetteSources
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.externalGazetteSources,
            });
          }
          if (data.googleSheets) setSheetsConfig(data.googleSheets);
        }

        setBlogPosts(data.blogPosts ?? []);
        setPressPosts(data.pressPosts ?? []);
        setNewsletterSubscribers(data.newsletterSubscribers ?? []);
        setNewsletterCampaigns(data.newsletterCampaigns ?? []);
        setPressCampaigns(data.pressCampaigns ?? []);
        setRoles(data.roles ?? []);
        setStaffAccounts(data.staffAccounts ?? []);
        setMessageTemplates(data.messageTemplates ?? []);
        setHeritageReports(data.heritageReports ?? []);
        setGuidedTours(data.guidedTours ?? []);
        if (data.mailTransport) {
          setMailTransport(data.mailTransport);
        }
        if (data.loans && data.loans.length > 0) {
          setSelectedLoanId((prev) => prev || data.loans[0].id);
        }
        lastOverviewSyncAtRef.current = Date.now();
      } catch {
        if (!silent) {
          setStatusError('No se pudieron cargar los módulos administrativos.');
        }
      } finally {
        overviewInFlightRef.current = false;
        if (!silent) {
          setLoadingData(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!authToken) return;

    void loadOverview(authToken);

    const unsubscribe = subscribeSyncChange((message) => {
      if (message.source === 'public') {
        void loadOverview(authToken, { silent: true, forceSheets: true });
      }
    });

    const FOCUS_REFRESH_THROTTLE_MS = 45_000;
    const BACKGROUND_POLL_MS = 30_000;

    const handleFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastOverviewSyncAtRef.current < FOCUS_REFRESH_THROTTLE_MS) {
        return;
      }
      void loadOverview(authToken, { silent: true });
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOverview(authToken, { silent: true });
      }
    }, BACKGROUND_POLL_MS);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [authToken, loadOverview]);

  useEffect(() => {
    if (authToken && activeTab === 'reports') {
      void loadOverview(authToken, { silent: true, forceSheets: true });
    }
  }, [activeTab, authToken, loadOverview]);

  const handleAuthSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');

    const cleanEmail = emailInput.trim();
    const cleanPassword = passwordInput.trim();
    if (!cleanEmail || !cleanPassword) {
      setAuthError('Ingrese su correo electrónico y contraseña.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPassword }),
      });
      const data = (await res.json()) as {
        token?: string;
        currentUser?: AuthenticatedStaffProfile;
        error?: string;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'No fue posible iniciar sesión.');
        return;
      }
      setPasswordInput('');
      setEmailInput('');
      setCurrentUser(data.currentUser ?? null);
      setAuthToken(data.token);
    } catch {
      setAuthError('Error de conexión con el servidor administrativo.');
    } finally {
      setAuthLoading(false);
    }
  };

  // --- Handlers: Reservations CRM ---
  const handleUpdateReservation = async (
    id: string,
    payload: {
      status?: ReservationStatus;
      internalNotes?: string;
      assignedArchivist?: string;
    }
  ) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/reservations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        reservation?: ReadingRoomReservation;
        loans?: ReadingRoomLoan[];
        error?: string;
      };
      if (!res.ok || !data.reservation) {
        setStatusError(data.error || 'No se pudo actualizar la reservación.');
        return;
      }
      setReservations((prev) =>
        prev.map((item) => (item.id === id ? data.reservation! : item))
      );
      if (Array.isArray(data.loans)) {
        setLoans(data.loans);
      }
      setStatusFeedback(
        `Reservación ${data.reservation.reservationCode} actualizada (${data.reservation.status}).`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al actualizar la reservación.');
    }
  };

  const handleDeleteReservation = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/reservations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        deletedId?: string;
        reservationCode?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusError(data.error || 'No se pudo eliminar la reservación.');
        return;
      }
      setReservations((prev) => prev.filter((item) => item.id !== id));
      setStatusFeedback(
        `Reservación ${data.reservationCode || id} eliminada del CRM.`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar la reservación.');
    }
  };

  // --- Handlers: Loans ---
  const handleCreateLoan = async (payload: {
    reservationId?: string;
    visitorName?: string;
    visitorIdNumber?: string;
    visitorEmail?: string;
    items?: LoanItemRecord[];
    tableNumber: string;
    custodianName: string;
    dueTime: string;
    notes: string;
    deliverImmediately: boolean;
  }): Promise<boolean> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/loans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        loan?: ReadingRoomLoan;
        reservation?: ReadingRoomReservation;
        error?: string;
      };
      if (!res.ok || !data.loan) {
        setStatusError(data.error || 'No se pudo generar el préstamo en sala.');
        return false;
      }
      setLoans((prev) => [data.loan!, ...prev]);
      setSelectedLoanId(data.loan.id);
      if (data.reservation) {
        setReservations((prev) =>
          prev.map((r) => (r.id === data.reservation!.id ? data.reservation! : r))
        );
      }
      setStatusFeedback(
        `Préstamo ${data.loan.loanCode} generado (${data.loan.reservationCode}).`
      );
      notifySyncChange('admin');
      return true;
    } catch {
      setStatusError('Error de conexión al registrar el préstamo.');
      return false;
    }
  };

  const handleCreateLoanFromReservation = async (reservation: ReadingRoomReservation) => {
    await handleCreateLoan({
      reservationId: reservation.id,
      tableNumber: 'Mesa 01 · Sala General',
      custodianName: reservation.assignedArchivist || 'Archivólogo de guardia',
      dueTime: '15:30',
      notes: `Generado desde CRM para la consulta «${reservation.researchTopic}».`,
      deliverImmediately: true,
    });
    setActiveTab('loans');
  };

  const handleUpdateLoan = async (
    id: string,
    payload: {
      institution?: string;
      visitorName?: string;
      visitorIdNumber?: string;
      visitorEmail?: string;
      date?: string;
      timeSlot?: string;
      status?: LoanStatus;
      tableNumber?: string;
      custodianName?: string;
      dueTime?: string;
      notes?: string;
      items?: LoanItemRecord[];
    }
  ): Promise<boolean> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/loans/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        loan?: ReadingRoomLoan;
        reservation?: ReadingRoomReservation;
        error?: string;
      };
      if (!res.ok || !data.loan) {
        setStatusError(data.error || 'No se pudo actualizar el préstamo.');
        return false;
      }
      setLoans((prev) => prev.map((l) => (l.id === id ? data.loan! : l)));
      if (data.reservation) {
        setReservations((prev) =>
          prev.map((r) => (r.id === data.reservation!.id ? data.reservation! : r))
        );
      }
      setStatusFeedback(
        `Préstamo ${data.loan.loanCode} actualizado («${data.loan.status}»).`
      );
      notifySyncChange('admin');
      return true;
    } catch {
      setStatusError('Error de conexión al actualizar el préstamo.');
      return false;
    }
  };

  const handleDeleteLoan = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/loans/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        deletedId?: string;
        loanCode?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusError(data.error || 'No se pudo eliminar el préstamo.');
        return;
      }
      setLoans((prev) => prev.filter((l) => l.id !== id));
      setSelectedLoanId((prev) => (prev === id ? '' : prev));
      setStatusFeedback(`Préstamo ${data.loanCode || id} eliminado del registro.`);
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar el préstamo.');
    }
  };

  // --- Handlers: Blog ---
  const handleCreateBlogPost = async (payload: Partial<BlogArticleRecord>) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/blog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        post?: BlogArticleRecord;
        blogPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.blogPosts) {
        setStatusError(data.error || 'No se pudo crear el artículo del Blog.');
        return;
      }
      setBlogPosts(data.blogPosts);
      setStatusFeedback(
        `Artículo «${data.post?.title ?? 'Blog'}» guardado en el Blog institucional.`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al publicar artículo en el Blog.');
    }
  };

  const handleUpdateBlogPost = async (id: string, payload: Partial<BlogArticleRecord>) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        post?: BlogArticleRecord;
        blogPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.blogPosts) {
        setStatusError(data.error || 'No se pudo actualizar el artículo.');
        return;
      }
      setBlogPosts(data.blogPosts);
      setStatusFeedback(`Artículo «${data.post?.title ?? ''}» actualizado correctamente.`);
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al guardar cambios del artículo.');
    }
  };

  const handleDeleteBlogPost = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/blog/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        blogPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.blogPosts) {
        setStatusError(data.error || 'No se pudo eliminar el artículo.');
        return;
      }
      setBlogPosts(data.blogPosts);
      setStatusFeedback('Artículo eliminado del Blog.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al eliminar el artículo.');
    }
  };

  // --- Handlers: Prensa y Eventos ---
  const handleCreatePressPost = async (payload: Partial<BlogArticleRecord>) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/press', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        post?: BlogArticleRecord;
        pressPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.pressPosts) {
        setStatusError(data.error || 'No se pudo crear la noticia o evento.');
        return;
      }
      setPressPosts(data.pressPosts);
      setStatusFeedback(
        `Publicación «${data.post?.title ?? 'Prensa'}» guardada en Prensa y Eventos.`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al guardar la noticia o evento en Prensa.');
    }
  };

  const handleUpdatePressPost = async (id: string, payload: Partial<BlogArticleRecord>) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/press/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        post?: BlogArticleRecord;
        pressPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.pressPosts) {
        setStatusError(data.error || 'No se pudo actualizar la nota o evento.');
        return;
      }
      setPressPosts(data.pressPosts);
      setStatusFeedback(
        `Publicación «${data.post?.title ?? ''}» actualizada en Prensa y Eventos.`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al guardar cambios en Prensa y Eventos.');
    }
  };

  const handleDeletePressPost = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/press/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        pressPosts?: BlogArticleRecord[];
        error?: string;
      };
      if (!res.ok || !data.pressPosts) {
        setStatusError(data.error || 'No se pudo eliminar la publicación de Prensa.');
        return;
      }
      setPressPosts(data.pressPosts);
      setStatusFeedback('Publicación eliminada de Prensa y Eventos.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al eliminar la publicación de Prensa.');
    }
  };

  // --- Handlers: Newsletter Subscribers & Email Marketing Campaigns ---
  const handleCreateSubscriber = async (payload: {
    fullName: string;
    email: string;
    interestArea: NewsletterInterestArea;
  }): Promise<boolean> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/newsletter/subscribers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        subscriber?: NewsletterSubscriberRecord;
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        sheetsSync?: { synced: boolean; message: string };
        error?: string;
      };
      if (!res.ok || !data.newsletterSubscribers) {
        setStatusError(data.error || 'No se pudo agregar al suscriptor.');
        return false;
      }
      setNewsletterSubscribers(data.newsletterSubscribers);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      const sheetNote = data.sheetsSync?.synced
        ? ' y sincronizado en Google Sheets (Suscriptores).'
        : '.';
      setStatusFeedback(
        `Suscriptor «${data.subscriber?.fullName ?? payload.fullName}» incorporado${sheetNote}`
      );
      notifySyncChange('admin');
      return true;
    } catch {
      setStatusError('Error de conexión al registrar el suscriptor.');
      return false;
    }
  };

  const handleUpdateSubscriber = async (
    id: string,
    payload: Partial<NewsletterSubscriberRecord>
  ) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/newsletter/subscribers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        subscriber?: NewsletterSubscriberRecord;
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        registeredUsers?: RegisteredUser[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.newsletterSubscribers) {
        setStatusError(data.error || 'No se pudo actualizar el suscriptor.');
        return;
      }
      setNewsletterSubscribers(data.newsletterSubscribers);
      if (Array.isArray(data.registeredUsers)) {
        setRegisteredUsers(data.registeredUsers);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        `Suscriptor «${data.subscriber?.email ?? ''}» actualizado (${data.subscriber?.status ?? ''}).`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al actualizar el suscriptor.');
    }
  };

  const handleDeleteSubscriber = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/newsletter/subscribers/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.newsletterSubscribers) {
        setStatusError(data.error || 'No se pudo eliminar el suscriptor.');
        return;
      }
      setNewsletterSubscribers(data.newsletterSubscribers);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback('Suscriptor eliminado de la lista del Blog.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar el suscriptor.');
    }
  };

  const handleSaveCampaignDraft = async (payload: {
    id?: string;
    campaignName: string;
    subject: string;
    introText: string;
    blocks?: import('../types/archive').EmailCampaignBlock[];
    ctaLabel?: string;
    ctaUrl?: string;
    articleIds: string[];
    segment: NewsletterCampaignRecord['segment'];
    targetInterests?: NewsletterInterestArea[];
    includeFullBulletinSubscribers?: boolean;
    recipientIds?: string[];
  }): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const endpoint = payload.id
        ? `/api/admin/newsletter/campaigns/${encodeURIComponent(payload.id)}`
        : '/api/admin/newsletter/campaigns';
      const method = payload.id ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        newsletterCampaigns?: NewsletterCampaignRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo guardar el borrador de campaña.');
        return null;
      }
      if (Array.isArray(data.newsletterCampaigns)) {
        setNewsletterCampaigns(data.newsletterCampaigns);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        `Campaña «${data.campaign.campaignName || data.campaign.subject}» guardada como borrador (${data.campaign.recipientCount} destinatarios en el segmento).`
      );
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al guardar la campaña.');
      return null;
    }
  };

  const handleDispatchExistingCampaign = async (
    id: string
  ): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(
        `/api/admin/newsletter/campaigns/${encodeURIComponent(id)}/send`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        newsletterCampaigns?: NewsletterCampaignRecord[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo enviar la campaña.');
        return null;
      }
      if (Array.isArray(data.newsletterCampaigns)) {
        setNewsletterCampaigns(data.newsletterCampaigns);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);

      if (data.campaign.status === 'Error') {
        setStatusError(`El envío registró un error: ${data.campaign.deliveryDetails}`);
      } else if (data.campaign.status === 'Registrada (sin webhook)') {
        setStatusFeedback(
          `Campaña registrada para ${data.campaign.recipientCount} destinatarios. Configure y actualice su Google Apps Script para enviar los correos automáticamente.`
        );
      } else {
        setStatusFeedback(
          `Campaña «${data.campaign.campaignName || data.campaign.subject}» enviada (${data.campaign.sentCount}/${data.campaign.recipientCount} correos entregados) y registrada en Google Sheets.`
        );
      }
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al enviar la campaña.');
      return null;
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(
        `/api/admin/newsletter/campaigns/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        newsletterCampaigns?: NewsletterCampaignRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.newsletterCampaigns) {
        setStatusError(data.error || 'No se pudo eliminar la campaña.');
        return;
      }
      setNewsletterCampaigns(data.newsletterCampaigns);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback('Campaña eliminada del historial.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar la campaña.');
    }
  };

  const handleSendNewsletterCampaign = async (payload: {
    campaignId?: string;
    campaignName?: string;
    subject: string;
    introText: string;
    blocks?: import('../types/archive').EmailCampaignBlock[];
    ctaLabel?: string;
    ctaUrl?: string;
    articleIds: string[];
    segment: NewsletterCampaignRecord['segment'];
    targetInterests?: NewsletterInterestArea[];
    includeFullBulletinSubscribers?: boolean;
    recipientIds?: string[];
  }): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/newsletter/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        newsletterCampaigns?: NewsletterCampaignRecord[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo procesar el envío del Blog.');
        return null;
      }
      if (Array.isArray(data.newsletterCampaigns)) {
        setNewsletterCampaigns(data.newsletterCampaigns);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);

      if (data.campaign.status === 'Error') {
        setStatusError(
          `El envío registró un error: ${data.campaign.deliveryDetails}`
        );
      } else if (data.campaign.status === 'Registrada (sin webhook)') {
        setStatusFeedback(
          `Campaña registrada para ${data.campaign.recipientCount} destinatarios. Configure y actualice su Google Apps Script para el envío automático por correo.`
        );
      } else {
        setStatusFeedback(
          `Campaña del Blog enviada (${data.campaign.sentCount}/${data.campaign.recipientCount} correos entregados) y guardada en Google Sheets.`
        );
      }
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al enviar la campaña del Blog.');
      return null;
    }
  };

  const handleSavePressCampaignDraft = async (payload: {
    id?: string;
    campaignName: string;
    subject: string;
    introText: string;
    blocks?: import('../types/archive').EmailCampaignBlock[];
    ctaLabel?: string;
    ctaUrl?: string;
    articleIds: string[];
    segment: NewsletterCampaignRecord['segment'];
    targetInterests?: NewsletterInterestArea[];
    includeFullBulletinSubscribers?: boolean;
    recipientIds?: string[];
  }): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const endpoint = payload.id
        ? `/api/admin/press/campaigns/${encodeURIComponent(payload.id)}`
        : '/api/admin/press/campaigns';
      const method = payload.id ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        pressCampaigns?: NewsletterCampaignRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo guardar el borrador de Prensa.');
        return null;
      }
      if (Array.isArray(data.pressCampaigns)) {
        setPressCampaigns(data.pressCampaigns);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        `Campaña de Prensa «${data.campaign.campaignName || data.campaign.subject}» guardada como borrador (${data.campaign.recipientCount} destinatarios en el segmento).`
      );
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al guardar la campaña de Prensa.');
      return null;
    }
  };

  const handleDispatchExistingPressCampaign = async (
    id: string
  ): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(
        `/api/admin/press/campaigns/${encodeURIComponent(id)}/send`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        pressCampaigns?: NewsletterCampaignRecord[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo enviar la campaña de Prensa.');
        return null;
      }
      if (Array.isArray(data.pressCampaigns)) {
        setPressCampaigns(data.pressCampaigns);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);

      if (data.campaign.status === 'Error') {
        setStatusError(`El envío registró un error: ${data.campaign.deliveryDetails}`);
      } else if (data.campaign.status === 'Registrada (sin webhook)') {
        setStatusFeedback(
          `Campaña registrada para ${data.campaign.recipientCount} destinatarios. Configure y actualice su Google Apps Script para enviar los correos automáticamente.`
        );
      } else {
        setStatusFeedback(
          `Campaña de Prensa «${data.campaign.campaignName || data.campaign.subject}» enviada (${data.campaign.sentCount}/${data.campaign.recipientCount} correos entregados) y registrada en Google Sheets.`
        );
      }
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al enviar la campaña de Prensa.');
      return null;
    }
  };

  const handleDeletePressCampaign = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(
        `/api/admin/press/campaigns/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        pressCampaigns?: NewsletterCampaignRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.pressCampaigns) {
        setStatusError(data.error || 'No se pudo eliminar la campaña de Prensa.');
        return;
      }
      setPressCampaigns(data.pressCampaigns);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback('Campaña de Prensa eliminada del historial.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar la campaña de Prensa.');
    }
  };

  const handleSendPressCampaign = async (payload: {
    campaignId?: string;
    campaignName?: string;
    subject: string;
    introText: string;
    blocks?: import('../types/archive').EmailCampaignBlock[];
    ctaLabel?: string;
    ctaUrl?: string;
    articleIds: string[];
    segment: NewsletterCampaignRecord['segment'];
    targetInterests?: NewsletterInterestArea[];
    includeFullBulletinSubscribers?: boolean;
    recipientIds?: string[];
  }): Promise<NewsletterCampaignRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/press/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return null;
      }
      const data = (await res.json()) as {
        campaign?: NewsletterCampaignRecord;
        pressCampaigns?: NewsletterCampaignRecord[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        setStatusError(data.error || 'No se pudo procesar el envío de Prensa y Eventos.');
        return null;
      }
      if (Array.isArray(data.pressCampaigns)) {
        setPressCampaigns(data.pressCampaigns);
      }
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);

      if (data.campaign.status === 'Error') {
        setStatusError(
          `El envío registró un error: ${data.campaign.deliveryDetails}`
        );
      } else if (data.campaign.status === 'Registrada (sin webhook)') {
        setStatusFeedback(
          `Campaña registrada para ${data.campaign.recipientCount} destinatarios. Configure y actualice su Google Apps Script para el envío automático por correo.`
        );
      } else {
        setStatusFeedback(
          `Campaña de Prensa enviada (${data.campaign.sentCount}/${data.campaign.recipientCount} correos entregados) y guardada en Google Sheets.`
        );
      }
      notifySyncChange('admin');
      return data.campaign;
    } catch {
      setStatusError('Error de conexión al enviar la campaña de Prensa.');
      return null;
    }
  };

  const handleTestEmailDelivery = async () => {
    setStatusFeedback('');
    setStatusError('');
    setTestingEmail(true);
    try {
      const res = await fetch('/api/admin/newsletter/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          testEmail: currentUser?.email || mailTransport.senderEmail || systemConfig.email,
        }),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        mailTransport?: {
          configured: boolean;
          senderEmail: string;
          providerLabel: string;
        };
      };
      if (data.mailTransport) {
        setMailTransport(data.mailTransport);
      }
      if (!res.ok || !data.ok) {
        setStatusError(
          data.error || data.message || 'No se pudo completar la prueba de envío de correo.'
        );
        return;
      }
      setStatusFeedback(data.message || 'Correo de prueba enviado correctamente.');
    } catch {
      setStatusError('Error de conexión al probar el envío de correo.');
    } finally {
      setTestingEmail(false);
    }
  };

  // --- Handlers: Inventory Database ---
  const handleCreateInventoryItem = async (
    payload: Omit<InventoryRecord, 'id' | 'updatedAt'>
  ): Promise<InventoryRecord | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return null;
      }
      const data = (await res.json()) as {
        record?: InventoryRecord;
        inventory?: InventoryRecord[];
        googleSheets?: GoogleSheetsConfig;
        sheetsSync?: { synced: boolean; message: string };
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setStatusError(data.error || 'No se pudo registrar la pieza en el inventario.');
        return null;
      }
      setInventory(data.inventory);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      const sheetNote = data.sheetsSync?.synced
        ? ' y respaldado en Google Sheets.'
        : data.sheetsSync && sheetsConfig.autoSync && sheetsConfig.webhookUrl
          ? ` (Aviso Google Sheets: ${data.sheetsSync.message}).`
          : '.';
      setStatusFeedback(
        `Registro «${data.record?.registroId ?? ''} — ${data.record?.title ?? ''}» incorporado al inventario con código QR generado${sheetNote}`
      );
      notifySyncChange('admin');
      return data.record ?? null;
    } catch {
      setStatusError('Error de conexión al crear el registro de inventario.');
      return null;
    }
  };

  const handleBulkImportInventory = async (
    items: InventoryImportRowPayload[],
    duplicateMode: 'skip' | 'update'
  ): Promise<BulkImportSummary | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/inventory/bulk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ items, duplicateMode }),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return null;
      }
      const data = (await res.json()) as {
        createdCount?: number;
        updatedCount?: number;
        skippedCount?: number;
        errors?: string[];
        inventory?: InventoryRecord[];
        googleSheets?: GoogleSheetsConfig;
        sheetsSync?: { synced: boolean; message: string };
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setStatusError(data.error || 'No se pudo completar la carga masiva.');
        return null;
      }
      setInventory(data.inventory);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      const summary: BulkImportSummary = {
        createdCount: data.createdCount ?? 0,
        updatedCount: data.updatedCount ?? 0,
        skippedCount: data.skippedCount ?? 0,
        errors: data.errors ?? [],
      };
      const sheetNote = data.sheetsSync?.synced
        ? ' y sincronizado en Google Sheets'
        : data.sheetsSync && sheetsConfig.autoSync && sheetsConfig.webhookUrl
          ? ` — Aviso Google Sheets: ${data.sheetsSync.message}`
          : '';
      setStatusFeedback(
        `Carga masiva completada: ${summary.createdCount} registros creados, ${summary.updatedCount} actualizados y ${summary.skippedCount} omitidos (con códigos QR generados${sheetNote}).`
      );
      notifySyncChange('admin');
      return summary;
    } catch {
      setStatusError('Error de conexión al procesar la carga masiva.');
      return null;
    }
  };

  const handleUpdateInventoryItem = async (
    id: string,
    payload: Omit<InventoryRecord, 'id' | 'updatedAt'>
  ): Promise<boolean> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/inventory/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return false;
      }
      const data = (await res.json()) as {
        record?: InventoryRecord;
        inventory?: InventoryRecord[];
        googleSheets?: GoogleSheetsConfig;
        sheetsSync?: { synced: boolean; message: string };
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setStatusError(data.error || 'No se pudo actualizar la ficha de inventario.');
        return false;
      }
      setInventory(data.inventory);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      const sheetNote = data.sheetsSync?.synced
        ? ' y actualizada en Google Sheets.'
        : '.';
      setStatusFeedback(
        `Ficha «${data.record?.registroId ?? ''}» actualizada en la base de datos${sheetNote}`
      );
      notifySyncChange('admin');
      return true;
    } catch {
      setStatusError('Error de conexión al actualizar la ficha de inventario.');
      return false;
    }
  };

  const handleDeleteInventoryItem = async (id: string): Promise<boolean> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/inventory/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return false;
      }
      const data = (await res.json()) as {
        inventory?: InventoryRecord[];
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setStatusError(data.error || 'No se pudo eliminar el registro del inventario.');
        return false;
      }
      setInventory(data.inventory);
      setStatusFeedback('Registro eliminado de la base de datos de inventario.');
      notifySyncChange('admin');
      return true;
    } catch {
      setStatusError('Error de conexión al eliminar el registro de inventario.');
      return false;
    }
  };

  const handleBulkDeleteInventoryItems = async (
    ids: string[]
  ): Promise<number | null> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/inventory/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ ids }),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return null;
      }
      const data = (await res.json()) as {
        deletedCount?: number;
        inventory?: InventoryRecord[];
        googleSheets?: GoogleSheetsConfig;
        sheetsSync?: { synced: boolean; message: string };
        error?: string;
      };
      if (!res.ok || !data.inventory) {
        setStatusError(
          data.error || 'No se pudieron eliminar los registros seleccionados.'
        );
        return null;
      }
      setInventory(data.inventory);
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      const count = data.deletedCount ?? ids.length;
      const sheetNote = data.sheetsSync?.synced
        ? ' y sincronizado en Google Sheets'
        : data.sheetsSync && sheetsConfig.autoSync && sheetsConfig.webhookUrl
          ? ` — Aviso Google Sheets: ${data.sheetsSync.message}`
          : '';
      setStatusFeedback(
        `Se eliminaron ${count} registro(s) del inventario${sheetNote}.`
      );
      notifySyncChange('admin');
      return count;
    } catch {
      setStatusError(
        'Error de conexión al eliminar los registros seleccionados del inventario.'
      );
      return null;
    }
  };

  // --- Handlers: Users, Staff & Permissions Matrix ---
  const handleSaveRoles = async () => {
    setSavingRoles(true);
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ roles }),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        roles?: AdminRoleDefinition[];
        error?: string;
      };
      if (!res.ok || !data.roles) {
        setStatusError(data.error || 'No se pudo guardar la matriz de permisos.');
        return;
      }
      setRoles(data.roles);
      setStatusFeedback('Matriz de permisos por rol actualizada.');
      notifySyncChange('admin');
      void loadOverview(authToken, { silent: true });
    } catch {
      setStatusError('Error de conexión al guardar la matriz de permisos.');
    } finally {
      setSavingRoles(false);
    }
  };

  const handleCreateStaff = async (payload: {
    fullName: string;
    cedula: string;
    email: string;
    department: string;
    institution: string;
    roleId: string;
    password?: string;
    birthDate?: string;
  }) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return;
      }
      const data = (await res.json()) as {
        staffAccounts?: StaffAccount[];
        error?: string;
      };
      if (!res.ok || !data.staffAccounts) {
        setStatusError(data.error || 'No se pudo registrar al funcionario.');
        return;
      }
      setStaffAccounts(data.staffAccounts);
      setStatusFeedback(`Funcionario ${payload.fullName} incorporado a la nómina del sistema.`);
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al registrar funcionario.');
    }
  };

  const handleUpdateStaff = async (
    id: string,
    payload: {
      roleId?: string;
      status?: 'Activo' | 'Suspendido';
      institution?: string;
      password?: string;
      birthDate?: string;
    }
  ) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/staff/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return;
      }
      const data = (await res.json()) as {
        staffAccounts?: StaffAccount[];
        error?: string;
      };
      if (!res.ok || !data.staffAccounts) {
        setStatusError(data.error || 'No se pudo actualizar la cuenta institucional.');
        return;
      }
      setStaffAccounts(data.staffAccounts);
      setStatusFeedback(
        payload.password !== undefined
          ? 'Contraseña de funcionario actualizada y sincronizada.'
          : payload.birthDate !== undefined
            ? 'Fecha de cumpleaños de funcionario actualizada.'
            : 'Cuenta institucional actualizada.'
      );
      notifySyncChange('admin');
      void loadOverview(authToken, { silent: true });
    } catch {
      setStatusError('Error al actualizar cuenta de personal.');
    }
  };

  const handleDeleteStaff = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/staff/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.status === 401) {
        setAuthToken('');
        setCurrentUser(null);
        return;
      }
      const data = (await res.json()) as {
        staffAccounts?: StaffAccount[];
        error?: string;
      };
      if (!res.ok || !data.staffAccounts) {
        setStatusError(data.error || 'No se pudo eliminar la cuenta institucional.');
        return;
      }
      setStaffAccounts(data.staffAccounts);
      setStatusFeedback('Cuenta de personal eliminada del directorio.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar la cuenta.');
    }
  };

  const handleCreateVisitorUser = async (payload: {
    cedula: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    municipality: string;
    parish: string;
    profile: UserProfileType;
    institution?: string;
    password?: string;
    birthDate?: string;
    emailConsent?: boolean;
  }) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        registeredUsers?: RegisteredUser[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        error?: string;
      };
      if (!res.ok || !data.registeredUsers) {
        setStatusError(data.error || 'No se pudo registrar el perfil de investigador.');
        return;
      }
      setRegisteredUsers(data.registeredUsers);
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      setStatusFeedback(
        `Usuario ${payload.firstName} ${payload.lastName} (${payload.cedula}) registrado.`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al registrar perfil de usuario.');
    }
  };

  const handleUpdateVisitorUser = async (
    id: string,
    payload: Partial<RegisteredUser> & { password?: string }
  ) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        registeredUsers?: RegisteredUser[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        error?: string;
      };
      if (!res.ok || !data.registeredUsers) {
        setStatusError(data.error || 'No se pudo actualizar el perfil del investigador.');
        return;
      }
      setRegisteredUsers(data.registeredUsers);
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      setStatusFeedback(
        payload.password !== undefined
          ? 'Contraseña de usuario actualizada y sincronizada.'
          : payload.birthDate !== undefined
            ? 'Fecha de cumpleaños de usuario actualizada.'
            : payload.emailConsent !== undefined
              ? payload.emailConsent
                ? 'Autorización de correos activada para el usuario.'
                : 'Usuario marcado como «Dado de baja / No autoriza correos».'
              : 'Perfil de investigador actualizado.'
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error al actualizar perfil de investigador.');
    }
  };

  // --- Handlers: System Config, Calendar Availability & Google Sheets ---
  const persistSystemConfig = useCallback(
    async (targetConfig: SystemGeneralConfig, silent = false): Promise<boolean> => {
      setSavingSystem(true);
      if (!silent) {
        setStatusFeedback('');
      }
      setStatusError('');
      try {
        const res = await fetch('/api/admin/system-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(targetConfig),
        });
        if (res.status === 401) {
          setAuthToken('');
          return false;
        }
        const data = (await res.json()) as {
          systemConfig?: SystemGeneralConfig;
          inventory?: InventoryRecord[];
          error?: string;
        };
        if (!res.ok || !data.systemConfig) {
          setStatusError(data.error || 'No se pudo guardar la configuración general.');
          return false;
        }
        setSystemConfig({
          ...DEFAULT_SYSTEM_CONFIG_FALLBACK,
          ...data.systemConfig,
          institutionSiglas: {
            ...DEFAULT_SYSTEM_CONFIG_FALLBACK.institutionSiglas,
            ...(data.systemConfig.institutionSiglas ?? {}),
          },
        });
        if (Array.isArray(data.inventory)) {
          setInventory(data.inventory);
        }
        setStatusFeedback('Configuración general institucional guardada.');
        notifySyncChange('admin');
        return true;
      } catch {
        setStatusError('Error de conexión al guardar la configuración general.');
        return false;
      } finally {
        setSavingSystem(false);
      }
    },
    [authToken]
  );

  const handleSystemConfigChange = (
    next: SystemGeneralConfig,
    immediate = false
  ) => {
    setSystemConfig(next);
    if (systemConfigSaveTimerRef.current !== null) {
      window.clearTimeout(systemConfigSaveTimerRef.current);
      systemConfigSaveTimerRef.current = null;
    }
    if (immediate) {
      void persistSystemConfig(next, true);
    }
  };

  const handleSaveSystemConfig = async (
    overrideConfig?: SystemGeneralConfig
  ): Promise<boolean> => {
    if (systemConfigSaveTimerRef.current !== null) {
      window.clearTimeout(systemConfigSaveTimerRef.current);
      systemConfigSaveTimerRef.current = null;
    }
    return persistSystemConfig(overrideConfig ?? systemConfig, false);
  };

  const persistAvailability = useCallback(
    async (
      targetAvailability: AvailabilityConfig,
      silent = false,
      forceSheetsSync = false
    ) => {
      const invalidSlot = targetAvailability.timeSlots.find(
        (slot) =>
          slot.endTime &&
          /^\d{2}:\d{2}$/.test(slot.endTime) &&
          slot.endTime <= slot.time
      );
      if (invalidSlot) {
        setStatusError(
          'Revise los bloques horarios: en cada bloque la hora final debe ser posterior a la hora de inicio.'
        );
        return;
      }
      const requestSeq = availabilityRequestSeqRef.current + 1;
      availabilityRequestSeqRef.current = requestSeq;
      setSavingCalendar(true);
      if (!silent) {
        setStatusFeedback('');
      }
      setStatusError('');
      try {
        const res = await fetch('/api/admin/availability', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            ...targetAvailability,
            ...(forceSheetsSync ? { forceSheetsSync: true } : {}),
          }),
        });
        if (res.status === 401) {
          setAuthToken('');
          return;
        }
        const data = (await res.json()) as {
          availability?: AvailabilityConfig;
          googleSheets?: GoogleSheetsConfig;
          sheetsSync?: { synced: boolean; message: string };
          error?: string;
        };
        if (!res.ok || !data.availability) {
          setStatusError(data.error || 'No se pudo guardar la configuración del calendario.');
          return;
        }
        if (requestSeq === availabilityRequestSeqRef.current) {
          setAvailability(data.availability);
        }
        if (data.googleSheets) setSheetsConfig(data.googleSheets);

        if (data.sheetsSync?.synced) {
          setStatusFeedback(
            'Disponibilidad de calendario y horarios actualizada y sincronizada con Google Sheets y el portal público.'
          );
        } else if (data.googleSheets?.webhookUrl) {
          setStatusFeedback('');
          setStatusError(
            `Disponibilidad guardada en el servidor, pero no se pudo sincronizar con Google Sheets (${data.sheetsSync?.message || 'error de sincronización'}). Presione «Guardar disponibilidad» o verifique Integración Google Sheets para reflejar el cambio en Vercel.`
          );
        } else {
          setStatusFeedback(
            'Disponibilidad de calendario y horarios actualizada en el portal público.'
          );
        }
        notifySyncChange('admin');
      } catch {
        setStatusError('Error de conexión al guardar disponibilidad.');
      } finally {
        if (requestSeq === availabilityRequestSeqRef.current) {
          setSavingCalendar(false);
        }
      }
    },
    [authToken]
  );

  const handleAvailabilityChange = (
    next: AvailabilityConfig,
    immediate = false,
    skipPersist = false
  ) => {
    availabilityLatestRef.current = next;
    setAvailability(next);
    if (availabilitySaveTimerRef.current !== null) {
      window.clearTimeout(availabilitySaveTimerRef.current);
      availabilitySaveTimerRef.current = null;
    }
    pendingAvailabilitySaveRef.current = null;
    if (skipPersist) {
      return;
    }
    if (immediate) {
      void persistAvailability(next, true);
    } else {
      pendingAvailabilitySaveRef.current = next;
      availabilitySaveTimerRef.current = window.setTimeout(() => {
        availabilitySaveTimerRef.current = null;
        pendingAvailabilitySaveRef.current = null;
        void persistAvailability(next, true);
      }, 450);
    }
  };

  const handleSaveAvailability = async (overrideAvailability?: AvailabilityConfig) => {
    const target = overrideAvailability ?? availabilityLatestRef.current ?? availability;
    if (!target) return;
    availabilityLatestRef.current = target;
    pendingAvailabilitySaveRef.current = null;
    if (availabilitySaveTimerRef.current !== null) {
      window.clearTimeout(availabilitySaveTimerRef.current);
      availabilitySaveTimerRef.current = null;
    }
    await persistAvailability(target, false, true);
  };

  const handleSaveSheetsConfig = async () => {
    setSavingSheets(true);
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/sheets', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(sheetsConfig),
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.googleSheets) {
        setStatusError(data.error || 'No se pudo guardar la URL de Google Sheets.');
        return;
      }
      setSheetsConfig(data.googleSheets);
      setStatusFeedback('Configuración de Google Sheets guardada.');
    } catch {
      setStatusError('Error al guardar la configuración de Google Sheets.');
    } finally {
      setSavingSheets(false);
    }
  };

  const handleSyncAllSheets = async () => {
    setSyncingSheets(true);
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/sheets/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        message?: string;
        syncedCount?: number;
        syncedSheets?: number;
        googleSheets?: GoogleSheetsConfig;
        reservations?: ReadingRoomReservation[];
        error?: string;
      };
      if (!res.ok) {
        setStatusError(data.error || 'Fallo al sincronizar con Google Sheets.');
        if (data.googleSheets) setSheetsConfig(data.googleSheets);
        return;
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      if (data.reservations) setReservations(data.reservations);
      setStatusFeedback(
        `${data.message || 'Sincronización completada'} (${data.syncedCount ?? 0} filas totales).`
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('No fue posible contactar el webhook de Google Sheets.');
    } finally {
      setSyncingSheets(false);
    }
  };

  const handlePullSheetsData = async () => {
    setPullingSheets(true);
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/sheets/pull', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json()) as {
        message?: string;
        inventory?: InventoryRecord[];
        reservations?: ReadingRoomReservation[];
        loans?: ReadingRoomLoan[];
        registeredUsers?: RegisteredUser[];
        availability?: AvailabilityConfig;
        systemConfig?: SystemGeneralConfig;
        blogPosts?: BlogArticleRecord[];
        pressPosts?: BlogArticleRecord[];
        newsletterSubscribers?: NewsletterSubscriberRecord[];
        newsletterCampaigns?: NewsletterCampaignRecord[];
        pressCampaigns?: NewsletterCampaignRecord[];
        roles?: AdminRoleDefinition[];
        staffAccounts?: StaffAccount[];
        messageTemplates?: MessageTemplate[];
        heritageReports?: HeritageReportRecord[];
        guidedTours?: GuidedTourRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok) {
        setStatusError(
          data.error || 'No se pudieron recuperar los datos desde Google Sheets.'
        );
        return;
      }
      if (Array.isArray(data.inventory)) setInventory(data.inventory);
      if (Array.isArray(data.reservations)) setReservations(data.reservations);
      if (Array.isArray(data.loans)) setLoans(data.loans);
      if (Array.isArray(data.registeredUsers)) setRegisteredUsers(data.registeredUsers);
      if (data.availability) setAvailability(data.availability);
      if (data.systemConfig) {
        setSystemConfig({
          ...DEFAULT_SYSTEM_CONFIG_FALLBACK,
          ...data.systemConfig,
          institutionSiglas: {
            ...DEFAULT_SYSTEM_CONFIG_FALLBACK.institutionSiglas,
            ...(data.systemConfig.institutionSiglas ?? {}),
          },
        });
      }
      if (Array.isArray(data.blogPosts)) setBlogPosts(data.blogPosts);
      if (Array.isArray(data.pressPosts)) setPressPosts(data.pressPosts);
      if (Array.isArray(data.newsletterSubscribers)) {
        setNewsletterSubscribers(data.newsletterSubscribers);
      }
      if (Array.isArray(data.newsletterCampaigns)) {
        setNewsletterCampaigns(data.newsletterCampaigns);
      }
      if (Array.isArray(data.pressCampaigns)) {
        setPressCampaigns(data.pressCampaigns);
      }
      if (Array.isArray(data.roles)) setRoles(data.roles);
      if (Array.isArray(data.staffAccounts)) setStaffAccounts(data.staffAccounts);
      if (Array.isArray(data.messageTemplates)) {
        setMessageTemplates(data.messageTemplates);
      }
      if (Array.isArray(data.heritageReports)) {
        setHeritageReports(data.heritageReports);
      }
      if (Array.isArray(data.guidedTours)) {
        setGuidedTours(data.guidedTours);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        data.message || 'Registros recuperados desde Google Sheets correctamente.'
      );
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al leer los datos desde Google Sheets.');
    } finally {
      setPullingSheets(false);
    }
  };

  const handleCreateTemplate = async (payload: {
    name: string;
    channel: MessageTemplateChannel;
    subject?: string;
    description?: string;
    body: string;
  }): Promise<boolean> => {
    if (!authToken) return false;
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/templates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        template?: MessageTemplate;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.template) {
        setStatusError(data.error || 'No se pudo crear la plantilla.');
        return false;
      }
      setMessageTemplates((prev) => [data.template!, ...prev]);
      setStatusFeedback(
        data.message || 'Plantilla creada y sincronizada correctamente.'
      );
      return true;
    } catch {
      setStatusError('Error de conexión al crear la plantilla.');
      return false;
    }
  };

  const handleUpdateTemplate = async (
    id: string,
    payload: {
      name: string;
      channel: MessageTemplateChannel;
      subject?: string;
      description?: string;
      body: string;
    }
  ): Promise<boolean> => {
    if (!authToken) return false;
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/templates/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        template?: MessageTemplate;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.template) {
        setStatusError(data.error || 'No se pudo actualizar la plantilla.');
        return false;
      }
      setMessageTemplates((prev) =>
        prev.map((t) => (t.id === id ? data.template! : t))
      );
      setStatusFeedback(
        data.message || 'Plantilla actualizada y sincronizada correctamente.'
      );
      return true;
    } catch {
      setStatusError('Error de conexión al actualizar la plantilla.');
      return false;
    }
  };

  const handleDeleteTemplate = async (id: string): Promise<boolean> => {
    if (!authToken) return false;
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/templates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setAuthToken('');
        return false;
      }
      const data = (await res.json()) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusError(data.error || 'No se pudo eliminar la plantilla.');
        return false;
      }
      setMessageTemplates((prev) => prev.filter((t) => t.id !== id));
      setStatusFeedback(
        data.message || 'Plantilla eliminada correctamente.'
      );
      return true;
    } catch {
      setStatusError('Error de conexión al eliminar la plantilla.');
      return false;
    }
  };

  const handleSendReservationEmail = async (
    reservationId: string,
    payload: { subject: string; messageBody: string }
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authToken) {
      return { ok: false, message: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const res = await fetch(
        `/api/admin/reservations/${encodeURIComponent(reservationId)}/send-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, message: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || data.ok === false) {
        return {
          ok: false,
          message:
            data.error ||
            data.message ||
            'No se pudo enviar el correo al usuario.',
        };
      }
      setStatusFeedback(data.message || 'Correo enviado al usuario correctamente.');
      return {
        ok: true,
        message: data.message || 'Correo enviado correctamente.',
      };
    } catch {
      return {
        ok: false,
        message: 'Error de conexión al enviar el correo electrónico.',
      };
    }
  };

  // --- Handlers: Guided Tours ---
  const handleCreateGuidedTour = async (
    payload: Partial<GuidedTourRecord>
  ): Promise<{ ok: boolean; message?: string }> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch('/api/admin/guided-tours', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, message: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json().catch(() => ({}))) as {
        tour?: GuidedTourRecord;
        guidedTours?: GuidedTourRecord[];
        googleSheets?: GoogleSheetsConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.tour) {
        const msg = data.error || 'No se pudo registrar la visita guiada.';
        setStatusError(msg);
        return { ok: false, message: msg };
      }
      if (Array.isArray(data.guidedTours)) {
        setGuidedTours(data.guidedTours);
      } else {
        setGuidedTours((prev) => [data.tour!, ...prev]);
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        data.message ||
          `Visita guiada ${data.tour.tourCode} registrada (${data.tour.status}).`
      );
      notifySyncChange('admin');
      return { ok: true, message: data.message || `Visita ${data.tour.tourCode} registrada.` };
    } catch {
      const msg = 'Error de conexión al registrar la visita guiada.';
      setStatusError(msg);
      return { ok: false, message: msg };
    }
  };

  const handleUpdateGuidedTour = async (
    id: string,
    payload: Partial<GuidedTourRecord>
  ): Promise<{ ok: boolean; message?: string }> => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/guided-tours/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, message: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json().catch(() => ({}))) as {
        tour?: GuidedTourRecord;
        guidedTours?: GuidedTourRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok || !data.tour) {
        const msg = data.error || 'No se pudo actualizar la visita guiada.';
        setStatusError(msg);
        return { ok: false, message: msg };
      }
      if (Array.isArray(data.guidedTours)) {
        setGuidedTours(data.guidedTours);
      } else {
        setGuidedTours((prev) =>
          prev.map((item) => (item.id === id ? data.tour! : item))
        );
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        `Visita guiada ${data.tour.tourCode} actualizada (${data.tour.status}).`
      );
      notifySyncChange('admin');
      return { ok: true, message: `Visita ${data.tour.tourCode} actualizada.` };
    } catch {
      const msg = 'Error de conexión al actualizar la visita guiada.';
      setStatusError(msg);
      return { ok: false, message: msg };
    }
  };

  const handleDeleteGuidedTour = async (id: string) => {
    setStatusFeedback('');
    setStatusError('');
    try {
      const res = await fetch(`/api/admin/guided-tours/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (res.status === 401) {
        setAuthToken('');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        guidedTours?: GuidedTourRecord[];
        googleSheets?: GoogleSheetsConfig;
        error?: string;
      };
      if (!res.ok) {
        setStatusError(data.error || 'No se pudo eliminar la visita guiada.');
        return;
      }
      if (Array.isArray(data.guidedTours)) {
        setGuidedTours(data.guidedTours);
      } else {
        setGuidedTours((prev) => prev.filter((item) => item.id !== id));
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback('Visita guiada eliminada del CRM.');
      notifySyncChange('admin');
    } catch {
      setStatusError('Error de conexión al eliminar la visita guiada.');
    }
  };

  const handleSendGuidedTourEmail = async (
    id: string,
    payload: { subject: string; messageBody: string }
  ): Promise<{ ok: boolean; message: string }> => {
    if (!authToken) {
      return { ok: false, message: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const res = await fetch(
        `/api/admin/guided-tours/${encodeURIComponent(id)}/send-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, message: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || data.ok === false) {
        return {
          ok: false,
          message:
            data.error ||
            data.message ||
            'No se pudo enviar el correo sobre la visita guiada.',
        };
      }
      setStatusFeedback(data.message || 'Correo enviado al solicitante correctamente.');
      return {
        ok: true,
        message: data.message || 'Correo enviado correctamente.',
      };
    } catch {
      return {
        ok: false,
        message: 'Error de conexión al enviar el correo electrónico.',
      };
    }
  };

  const handleGenerateHeritageNarrative = async (payload: {
    topic: string;
    officialReference?: string;
    recipientName?: string;
    recipientRole?: string;
    recipientInstitution?: string;
    sources: HeritageReportSource[];
  }): Promise<{ ok: boolean; title?: string; narrative?: string; error?: string }> => {
    if (!authToken) {
      return { ok: false, error: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const res = await fetch('/api/admin/heritage-reports/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, error: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        title?: string;
        narrative?: string;
        error?: string;
      };
      if (!res.ok || !data.narrative) {
        return {
          ok: false,
          error: data.error || 'No se pudo generar la narración histórica.',
        };
      }
      return { ok: true, title: data.title, narrative: data.narrative };
    } catch {
      return {
        ok: false,
        error: 'Error de conexión al generar el informe patrimonial.',
      };
    }
  };

  const handleSaveHeritageReport = async (payload: {
    id?: string;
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
  }): Promise<{
    ok: boolean;
    report?: HeritageReportRecord;
    message?: string;
    error?: string;
  }> => {
    if (!authToken) {
      return { ok: false, error: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const isEdit = Boolean(payload.id);
      const url = isEdit
        ? `/api/admin/heritage-reports/${encodeURIComponent(payload.id!)}`
        : '/api/admin/heritage-reports';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, error: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json()) as {
        report?: HeritageReportRecord;
        heritageReports?: HeritageReportRecord[];
        googleSheets?: GoogleSheetsConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.report) {
        return {
          ok: false,
          error: data.error || 'No se pudo guardar el informe patrimonial.',
        };
      }
      if (Array.isArray(data.heritageReports)) {
        setHeritageReports(data.heritageReports);
      } else {
        setHeritageReports((prev) =>
          isEdit
            ? prev.map((r) => (r.id === data.report!.id ? data.report! : r))
            : [data.report!, ...prev]
        );
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(data.message || 'Informe guardado en el historial.');
      return { ok: true, report: data.report, message: data.message };
    } catch {
      return {
        ok: false,
        error: 'Error de conexión al guardar el informe patrimonial.',
      };
    }
  };

  const handleDeleteHeritageReport = async (
    id: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> => {
    if (!authToken) {
      return { ok: false, error: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const res = await fetch(
        `/api/admin/heritage-reports/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, error: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json()) as {
        heritageReports?: HeritageReportRecord[];
        googleSheets?: GoogleSheetsConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          error: data.error || 'No se pudo eliminar el informe.',
        };
      }
      if (Array.isArray(data.heritageReports)) {
        setHeritageReports(data.heritageReports);
      } else {
        setHeritageReports((prev) => prev.filter((r) => r.id !== id));
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(data.message || 'Informe eliminado del historial.');
      return { ok: true, message: data.message };
    } catch {
      return {
        ok: false,
        error: 'Error de conexión al eliminar el informe.',
      };
    }
  };

  const handleSendHeritageReportEmail = async (
    id: string,
    payload: { recipientEmail: string; subject: string; introNote: string }
  ): Promise<{ ok: boolean; report?: HeritageReportRecord; message: string }> => {
    if (!authToken) {
      return { ok: false, message: 'Sesión expirada. Ingrese nuevamente.' };
    }
    try {
      const res = await fetch(
        `/api/admin/heritage-reports/${encodeURIComponent(id)}/send-email`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      if (res.status === 401) {
        setAuthToken('');
        return { ok: false, message: 'Su sesión expiró. Ingrese nuevamente.' };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        report?: HeritageReportRecord;
        heritageReports?: HeritageReportRecord[];
        googleSheets?: GoogleSheetsConfig;
        message?: string;
        error?: string;
      };
      if (!res.ok || data.ok === false) {
        return {
          ok: false,
          message:
            data.error ||
            data.message ||
            'No se pudo enviar el informe por correo electrónico.',
        };
      }
      if (Array.isArray(data.heritageReports)) {
        setHeritageReports(data.heritageReports);
      } else if (data.report) {
        setHeritageReports((prev) =>
          prev.map((r) => (r.id === data.report!.id ? data.report! : r))
        );
      }
      if (data.googleSheets) setSheetsConfig(data.googleSheets);
      setStatusFeedback(
        data.message || 'Informe patrimonial enviado por correo correctamente.'
      );
      return {
        ok: true,
        report: data.report,
        message: data.message || 'Informe enviado correctamente.',
      };
    } catch {
      return {
        ok: false,
        message: 'Error de conexión al enviar el informe por correo.',
      };
    }
  };

  const todayYmd = getLocalTodayYmd().ymd;
  const birthdayContacts = useMemo(
    () => collectBirthdayContacts(registeredUsers, staffAccounts),
    [registeredUsers, staffAccounts]
  );
  const todayBirthdays = useMemo(
    () => birthdayContacts.filter((c) => c.isToday && c.emailAllowed),
    [birthdayContacts]
  );
  const birthdayCampaignSentToday = useMemo(
    () =>
      [...newsletterCampaigns, ...pressCampaigns].some((cmp) => {
        if (cmp.segment !== 'Cumpleaños') return false;
        if (cmp.status !== 'Enviada' && cmp.status !== 'Parcial') return false;
        const created = new Date(cmp.createdAt);
        if (Number.isNaN(created.getTime())) return false;
        return getLocalTodayYmd(created).ymd === todayYmd;
      }),
    [newsletterCampaigns, pressCampaigns, todayYmd]
  );

  const navCounts = useMemo(
    () => ({
      pendingReservations: reservations.filter((r) => r.status === 'Pendiente').length,
      activeLoans: loans.filter(
        (l) => l.status === 'Activo en sala' || l.status === 'Por entregar' || l.status === 'Devolución parcial'
      ).length,
      inventoryTotal: inventory.length,
      todayBirthdays: todayBirthdays.length,
    }),
    [reservations, loans, inventory, todayBirthdays]
  );

  // Unauthenticated view
  if (!authToken) {
    return (
      <div className="min-h-screen bg-[#F9F9F7] flex flex-col">
        <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-8 h-16 flex items-center justify-between">
          <span className="font-serif text-base sm:text-lg font-semibold text-[#0F2C59]">
            Acervo Histórico del Estado Zulia · Administración
          </span>
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#4A5568] hover:text-[#0F2C59] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver al portal público</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg p-6 sm:p-8">
            <div className="flex items-center gap-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#B48A3E]">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>Acceso Institucional</span>
            </div>

            <h1 className="mt-2 font-serif text-2xl font-semibold text-[#1A1A1A]">
              Ingresar a la Consola de Administración
            </h1>
            <p className="mt-2 text-sm text-[#4A5568] leading-relaxed">
              Ingrese su correo electrónico y contraseña institucional para acceder al panel de gestión del Acervo Histórico del Estado Zulia.
            </p>

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 text-xs text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                >
                  {authError}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  Email
                </label>
                <input
                  ref={emailInputRef}
                  id="admin-email"
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="usuario@institucion.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1.5"
                >
                  Contraseña
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full px-5 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                {authLoading ? 'Verificando...' : 'Ingresar al panel'}
              </button>
            </form>
          </div>
        </main>

        <footer className="px-4 sm:px-8 py-3 border-t border-[#E2E8F0] bg-white text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
          <span>
            © {new Date().getFullYear()} {systemConfig.institutionName}
          </span>
          <span>
            <AuthorAttributionLink linkClassName="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-2 cursor-pointer" />
          </span>
        </footer>
      </div>
    );
  }

  const hasModulePermission = (
    mod: PermissionModuleKey,
    action: 'view' | 'createEdit' | 'approveManage' | 'exportDelete'
  ): boolean => {
    if (!currentUser || currentUser.isProtected || currentUser.roleId === 'role-superadmin') {
      return true;
    }
    return Boolean(currentUser.permissions?.[mod]?.[action]);
  };

  const canViewModule = (mod: AdminTab): boolean => {
    if (mod === 'config') {
      return (
        hasModulePermission('config', 'view') ||
        hasModulePermission('templates', 'view') ||
        hasModulePermission('users', 'view')
      );
    }
    if (mod === 'reservations') {
      return (
        hasModulePermission('reservations', 'view') ||
        hasModulePermission('guidedTours', 'view')
      );
    }
    if (mod === 'gazettes') {
      return hasModulePermission('gazettes', 'view');
    }
    if (mod === 'scientific-articles') {
      return hasModulePermission('scientificArticles', 'view');
    }
    if (mod === 'heritage-reports') {
      return hasModulePermission('heritageReports', 'view');
    }
    return hasModulePermission(mod, 'view');
  };

  return (
    <div className="min-h-screen bg-[#F9F9F7] flex flex-col lg:flex-row">
      {/* Sidebar (260px, hidden on print) */}
      <aside className="lg:w-64 lg:sticky lg:top-0 lg:h-dvh bg-[#0F2C59] text-[#F9F9F7] shrink-0 flex flex-col print:hidden">
        <div className="p-4 sm:p-5 pb-4 border-b border-white/15 shrink-0">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#E6C98F]">
            Consola de Administración
          </p>
          <h1 className="mt-1 font-serif text-lg font-semibold text-white">
            Acervo Histórico del Zulia
          </h1>
          {currentUser && (
            <div className="mt-3 pt-3 border-t border-white/10">
              <p className="text-xs font-semibold text-white truncate">
                {currentUser.fullName}
              </p>
              <p className="text-[11px] text-[#E6C98F] truncate">
                {currentUser.roleName}
              </p>
              <p className="mt-0.5 text-[10px] text-[#E2E8F0]/80 truncate">
                {currentUser.institution || 'Todas las instituciones'}
              </p>
            </div>
          )}
        </div>

        <nav
          aria-label="Navegación administrativa"
          className="p-4 sm:p-5 space-y-1 lg:flex-1 lg:min-h-0 lg:overflow-y-auto"
        >
            {canViewModule('dashboard') && (
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Dashboard</span>
              </button>
            )}

            {canViewModule('reservations') && (
              <button
                type="button"
                onClick={() => setActiveTab('reservations')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'reservations'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Reservaciones (CRM)</span>
                </span>
                {navCounts.pendingReservations > 0 && (
                  <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded bg-[#B48A3E] text-white">
                    {navCounts.pendingReservations}
                  </span>
                )}
              </button>
            )}

            {canViewModule('loans') && (
              <button
                type="button"
                onClick={() => setActiveTab('loans')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'loans'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <BookOpenCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Préstamos en Sala</span>
                </span>
                {navCounts.activeLoans > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                      activeTab === 'loans'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {navCounts.activeLoans}
                  </span>
                )}
              </button>
            )}

            {canViewModule('inventory') && (
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'inventory'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Inventario</span>
                </span>
                {navCounts.inventoryTotal > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                      activeTab === 'inventory'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {navCounts.inventoryTotal}
                  </span>
                )}
              </button>
            )}

            {canViewModule('gazettes') && (
              <button
                type="button"
                onClick={() => setActiveTab('gazettes')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'gazettes'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Gacetas Oficiales</span>
                </span>
                {(systemConfig.externalGazetteSources ?? []).filter(
                  (s) => s.schemaType !== 'scientific_articles' && Boolean(s.sourceUrl?.trim())
                ).length > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                      activeTab === 'gazettes'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {
                      (systemConfig.externalGazetteSources ?? []).filter(
                        (s) => s.schemaType !== 'scientific_articles' && Boolean(s.sourceUrl?.trim())
                      ).length
                    }
                  </span>
                )}
              </button>
            )}

            {canViewModule('scientific-articles') && (
              <button
                type="button"
                onClick={() => setActiveTab('scientific-articles')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'scientific-articles'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Artículos Científicos</span>
                </span>
                {(systemConfig.externalGazetteSources ?? []).filter(
                  (s) => s.schemaType === 'scientific_articles' && Boolean(s.sourceUrl?.trim())
                ).length > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded ${
                      activeTab === 'scientific-articles'
                        ? 'bg-[#0F2C59] text-white'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {
                      (systemConfig.externalGazetteSources ?? []).filter(
                        (s) => s.schemaType === 'scientific_articles' && Boolean(s.sourceUrl?.trim())
                      ).length
                    }
                  </span>
                )}
              </button>
            )}

            {canViewModule('reports') && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'reports'
                      ? 'bg-white text-[#0F2C59]'
                      : 'text-[#E2E8F0] hover:bg-white/10'
                  }`}
                >
                  <FileBarChart2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Reportes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('heritage-reports')}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'heritage-reports'
                      ? 'bg-white text-[#0F2C59]'
                      : 'text-[#E2E8F0] hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Informes Patrimoniales</span>
                  </span>
                  {heritageReports.length > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                        activeTab === 'heritage-reports'
                          ? 'bg-[#0F2C59] text-white'
                          : 'bg-white/15 text-[#E6C98F]'
                      }`}
                    >
                      {heritageReports.length}
                    </span>
                  )}
                </button>
              </>
            )}

            {canViewModule('blog') && (
              <button
                type="button"
                onClick={() => setActiveTab('blog')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'blog'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Newspaper className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Blog</span>
                </span>
                {navCounts.todayBirthdays > 0 && (
                  <span
                    title="Cumpleaños registrados hoy"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-full ${
                      activeTab === 'blog'
                        ? 'bg-[#B48A3E] text-white'
                        : 'bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    <Cake className="w-2.5 h-2.5" aria-hidden="true" />
                    {navCounts.todayBirthdays}
                  </span>
                )}
              </button>
            )}

            {canViewModule('press') && (
              <button
                type="button"
                onClick={() => setActiveTab('press')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'press'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Prensa y Eventos</span>
                </span>
              </button>
            )}

            {canViewModule('config') && (
              <button
                type="button"
                onClick={() => setActiveTab('config')}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'config'
                    ? 'bg-white text-[#0F2C59]'
                    : 'text-[#E2E8F0] hover:bg-white/10'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Configuración General</span>
              </button>
            )}
        </nav>

        <div className="px-4 py-3 sm:px-5 sm:py-4 border-t border-white/15 shrink-0 bg-[#0F2C59] grid grid-cols-2 lg:grid-cols-1 gap-1.5">
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full inline-flex items-center justify-center lg:justify-start gap-2 px-3 py-2 text-xs font-medium text-[#E2E8F0] hover:text-white bg-white/5 lg:bg-transparent hover:bg-white/10 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Ir al portal público</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthToken('');
              setCurrentUser(null);
            }}
            className="w-full inline-flex items-center justify-center lg:justify-start gap-2 px-3 py-2 text-xs font-medium text-[#E6C98F] hover:text-white bg-white/5 lg:bg-transparent hover:bg-white/10 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb left, 1-2 primary actions right */}
        <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-8 h-16 flex items-center justify-between gap-4 print:hidden">
          <div className="text-xs sm:text-sm text-[#4A5568] truncate">
            <span>Administración</span>
            <span className="mx-2" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-[#1A1A1A]">{TAB_TITLES[activeTab]}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {(hasModulePermission('reservations', 'exportDelete') ||
              hasModulePermission('reports', 'exportDelete')) && (
              <button
                type="button"
                onClick={() => downloadReservationsCsv(reservations)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadOverview(authToken, { forceSheets: true })}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Actualizar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 space-y-6">
          {todayBirthdays.length > 0 && dismissedBirthdayBannerYmd !== todayYmd && (
            <div
              role="status"
              className="px-4 py-3.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-3 print:hidden"
            >
              <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1A1A1A]">
                <Cake className="w-4 h-4 text-[#B48A3E] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <span className="font-semibold text-[#92400E]">
                    {todayBirthdays.length === 1
                      ? 'Cumpleaños hoy:'
                      : `${todayBirthdays.length} cumpleaños hoy:`}
                  </span>{' '}
                  <span>
                    {todayBirthdays
                      .map((c) => `${c.fullName} (${c.kind})`)
                      .join(' · ')}
                  </span>
                  <span className="block text-[11px] text-[#4A5568] mt-0.5">
                    {birthdayCampaignSentToday
                      ? 'Ya se registró un envío de felicitación de cumpleaños en la jornada de hoy.'
                      : 'Pendiente por enviar correo de felicitación personalizado desde Email Marketing.'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canViewModule('blog') && (
                  <button
                    type="button"
                    onClick={() => {
                      setBirthdayPresetRequest({ nonce: Date.now() });
                      setActiveTab('blog');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Cake className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                    <span>Cargar plantilla y felicitar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDismissedBirthdayBannerYmd(todayYmd)}
                  aria-label="Ocultar aviso de cumpleaños por hoy"
                  className="p-1.5 text-[#4A5568] hover:text-[#1A1A1A] bg-white border border-[#FDE68A] rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {statusFeedback && (
            <div
              role="status"
              className="px-4 py-3 text-xs sm:text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md print:hidden"
            >
              {statusFeedback}
            </div>
          )}
          {statusError && (
            <div
              role="alert"
              className="px-4 py-3 text-xs sm:text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md print:hidden"
            >
              {statusError}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <AdminDashboardTab
              authToken={authToken}
              reservations={reservations}
              loans={loans}
              registeredUsers={registeredUsers}
              staffAccounts={staffAccounts}
              blogPosts={blogPosts}
              pressPosts={pressPosts}
              inventory={inventory}
              guidedTours={guidedTours}
              newsletterSubscribers={newsletterSubscribers}
              availability={availability}
              externalGazetteSources={systemConfig.externalGazetteSources}
              canOpenGazettes={canViewModule('gazettes')}
              canOpenSheetsConfig={hasModulePermission('config', 'view')}
              onNavigateTab={(tab) => {
                if (tab === 'config-users') {
                  setConfigSubTabRequest('users');
                  setActiveTab('config');
                  return;
                }
                if (tab === 'config-sheets') {
                  setConfigSubTabRequest('sheets');
                  setActiveTab('config');
                  return;
                }
                setActiveTab(tab);
              }}
              onPrepareBirthdayEmail={
                canViewModule('blog')
                  ? (recipientId) => {
                      setBirthdayPresetRequest({ nonce: Date.now(), recipientId });
                      setActiveTab('blog');
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'reservations' && (
            <AdminReservationsCrmTab
              reservations={reservations}
              loans={loans}
              availability={availability}
              staffAccounts={staffAccounts}
              currentUserInstitution={currentUser?.institution}
              hasGlobalInstitutionAccess={Boolean(
                currentUser?.hasGlobalInstitutionAccess
              )}
              configuredInstitutions={
                systemConfig.inventoryInstitutions &&
                systemConfig.inventoryInstitutions.length > 0
                  ? systemConfig.inventoryInstitutions
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryInstitutions!
              }
              canViewReservations={hasModulePermission('reservations', 'view')}
              canViewLoans={hasModulePermission('loans', 'view')}
              canCreateLoan={hasModulePermission('loans', 'createEdit')}
              canCreateEdit={hasModulePermission('reservations', 'createEdit')}
              canApproveManage={hasModulePermission('reservations', 'approveManage')}
              canDeleteExport={hasModulePermission('reservations', 'exportDelete')}
              canViewGuidedTours={hasModulePermission('guidedTours', 'view')}
              canCreateEditGuidedTours={hasModulePermission('guidedTours', 'createEdit')}
              canApproveManageGuidedTours={hasModulePermission('guidedTours', 'approveManage')}
              canDeleteExportGuidedTours={hasModulePermission('guidedTours', 'exportDelete')}
              onUpdateReservation={handleUpdateReservation}
              onDeleteReservation={handleDeleteReservation}
              onCreateLoanFromReservation={handleCreateLoanFromReservation}
              onOpenLoanById={(loanId) => {
                setSelectedLoanId(loanId);
                setActiveTab('loans');
              }}
              messageTemplates={messageTemplates}
              institutionName={systemConfig.institutionName}
              institutionCity={systemConfig.city}
              institutionAddress={systemConfig.address}
              institutionPhone={systemConfig.phone}
              institutionEmail={systemConfig.email}
              onSendReservationEmail={handleSendReservationEmail}
              guidedTours={guidedTours}
              onCreateGuidedTour={handleCreateGuidedTour}
              onUpdateGuidedTour={handleUpdateGuidedTour}
              onDeleteGuidedTour={handleDeleteGuidedTour}
              onSendGuidedTourEmail={handleSendGuidedTourEmail}
            />
          )}

          {activeTab === 'loans' && (
            <AdminLoansTab
              loans={loans}
              reservations={reservations}
              inventory={inventory}
              registeredUsers={registeredUsers}
              staffAccounts={staffAccounts}
              availability={availability}
              currentUserInstitution={currentUser?.institution}
              hasGlobalInstitutionAccess={Boolean(
                currentUser?.hasGlobalInstitutionAccess
              )}
              configuredInstitutions={
                systemConfig.inventoryInstitutions &&
                systemConfig.inventoryInstitutions.length > 0
                  ? systemConfig.inventoryInstitutions
                  : DEFAULT_SYSTEM_CONFIG_FALLBACK.inventoryInstitutions!
              }
              canCreateEdit={hasModulePermission('loans', 'createEdit')}
              canApproveManage={hasModulePermission('loans', 'approveManage')}
              canDeleteExport={hasModulePermission('loans', 'exportDelete')}
              selectedLoanId={selectedLoanId}
              onSelectLoanId={setSelectedLoanId}
              onCreateLoan={handleCreateLoan}
              onUpdateLoan={handleUpdateLoan}
              onDeleteLoan={handleDeleteLoan}
              onJumpToReservations={() => setActiveTab('reservations')}
            />
          )}

          {activeTab === 'inventory' && (
            <AdminInventoryTab
              inventory={inventory}
              systemConfig={systemConfig}
              currentStaffName={currentUser?.fullName}
              currentUserInstitution={currentUser?.institution}
              hasGlobalInstitutionAccess={Boolean(
                currentUser?.hasGlobalInstitutionAccess
              )}
              canCreateEdit={hasModulePermission('inventory', 'createEdit')}
              canDeleteExport={hasModulePermission('inventory', 'exportDelete')}
              onCreateItem={handleCreateInventoryItem}
              onBulkImportItems={handleBulkImportInventory}
              onUpdateItem={handleUpdateInventoryItem}
              onDeleteItem={handleDeleteInventoryItem}
              onBulkDeleteItems={handleBulkDeleteInventoryItems}
            />
          )}

          {activeTab === 'gazettes' && canViewModule('gazettes') && (
            <AdminExternalGazettesTab
              authToken={authToken}
              systemConfig={systemConfig}
              currentStaffName={currentUser?.fullName || ''}
              canCreateEdit={hasModulePermission('gazettes', 'createEdit')}
              canOpenConfig={hasModulePermission('config', 'view')}
              onOpenSheetsConfig={() => {
                setConfigSubTabRequest('sheets');
                setActiveTab('config');
              }}
              onExternalSourcesUpdated={(nextSources) =>
                setSystemConfig((prev) => ({
                  ...prev,
                  externalGazetteSources: nextSources,
                }))
              }
            />
          )}

          {activeTab === 'scientific-articles' &&
            canViewModule('scientific-articles') && (
              <AdminScientificArticlesTab
                authToken={authToken}
                systemConfig={systemConfig}
                currentStaffName={currentUser?.fullName || ''}
                canCreateEdit={hasModulePermission('scientificArticles', 'createEdit')}
                canDeleteExport={hasModulePermission('scientificArticles', 'exportDelete')}
                canOpenConfig={hasModulePermission('config', 'view')}
                onOpenSheetsConfig={() => {
                  setConfigSubTabRequest('sheets');
                  setActiveTab('config');
                }}
                onExternalSourcesUpdated={(nextSources) =>
                  setSystemConfig((prev) => ({
                    ...prev,
                    externalGazetteSources: nextSources,
                  }))
                }
              />
            )}

          {activeTab === 'reports' && (
            <AdminReportsTab
              authToken={authToken}
              reservations={reservations}
              loans={loans}
              registeredUsers={registeredUsers}
              blogPosts={blogPosts}
              pressPosts={pressPosts}
              inventory={inventory}
              heritageReports={heritageReports}
              guidedTours={guidedTours}
              newsletterSubscribers={newsletterSubscribers}
              newsletterCampaigns={newsletterCampaigns}
              pressCampaigns={pressCampaigns}
              messageTemplates={messageTemplates}
              staffAccounts={staffAccounts}
              systemConfig={systemConfig}
              currentUserInstitution={currentUser?.institution}
              hasGlobalInstitutionAccess={Boolean(
                currentUser?.hasGlobalInstitutionAccess
              )}
              canExportDelete={hasModulePermission('reports', 'exportDelete')}
            />
          )}

          {activeTab === 'heritage-reports' && (
            <AdminHeritageReportsTab
              authToken={authToken}
              inventory={inventory}
              systemConfig={systemConfig}
              heritageReports={heritageReports}
              canCreateEdit={hasModulePermission('heritageReports', 'createEdit')}
              canApproveManage={hasModulePermission('heritageReports', 'approveManage')}
              canExportDelete={hasModulePermission('heritageReports', 'exportDelete')}
              onGenerateNarrative={handleGenerateHeritageNarrative}
              onSaveReport={handleSaveHeritageReport}
              onDeleteReport={handleDeleteHeritageReport}
              onSendReportEmail={handleSendHeritageReportEmail}
            />
          )}

          {activeTab === 'blog' && (
            <AdminBlogTab
              blogPosts={blogPosts}
              subscribers={newsletterSubscribers}
              campaigns={newsletterCampaigns}
              registeredUsers={registeredUsers}
              staffAccounts={staffAccounts}
              systemConfig={systemConfig}
              sheetsConnected={Boolean(sheetsConfig.webhookUrl)}
              mailTransport={mailTransport}
              testingEmail={testingEmail}
              onTestEmailDelivery={handleTestEmailDelivery}
              birthdayPresetRequest={birthdayPresetRequest}
              onClearBirthdayPresetRequest={() => setBirthdayPresetRequest(null)}
              canCreateEdit={hasModulePermission('blog', 'createEdit')}
              canApproveManage={hasModulePermission('blog', 'approveManage')}
              canDeleteExport={hasModulePermission('blog', 'exportDelete')}
              onCreatePost={handleCreateBlogPost}
              onUpdatePost={handleUpdateBlogPost}
              onDeletePost={handleDeleteBlogPost}
              onCreateSubscriber={handleCreateSubscriber}
              onUpdateSubscriber={handleUpdateSubscriber}
              onDeleteSubscriber={handleDeleteSubscriber}
              onSaveCampaignDraft={handleSaveCampaignDraft}
              onSendCampaign={handleSendNewsletterCampaign}
              onDispatchExistingCampaign={handleDispatchExistingCampaign}
              onDeleteCampaign={handleDeleteCampaign}
            />
          )}

          {activeTab === 'press' && (
            <AdminPressTab
              pressPosts={pressPosts}
              subscribers={newsletterSubscribers}
              campaigns={pressCampaigns}
              registeredUsers={registeredUsers}
              staffAccounts={staffAccounts}
              systemConfig={systemConfig}
              sheetsConnected={Boolean(sheetsConfig.webhookUrl)}
              mailTransport={mailTransport}
              testingEmail={testingEmail}
              onTestEmailDelivery={handleTestEmailDelivery}
              birthdayPresetRequest={birthdayPresetRequest}
              onClearBirthdayPresetRequest={() => setBirthdayPresetRequest(null)}
              canCreateEdit={hasModulePermission('press', 'createEdit')}
              canApproveManage={hasModulePermission('press', 'approveManage')}
              canDeleteExport={hasModulePermission('press', 'exportDelete')}
              onCreatePost={handleCreatePressPost}
              onUpdatePost={handleUpdatePressPost}
              onDeletePost={handleDeletePressPost}
              onCreateSubscriber={handleCreateSubscriber}
              onUpdateSubscriber={handleUpdateSubscriber}
              onDeleteSubscriber={handleDeleteSubscriber}
              onSaveCampaignDraft={handleSavePressCampaignDraft}
              onSendCampaign={handleSendPressCampaign}
              onDispatchExistingCampaign={handleDispatchExistingPressCampaign}
              onDeleteCampaign={handleDeletePressCampaign}
              onOpenSystemConfig={
                hasModulePermission('config', 'view')
                  ? () => {
                      setConfigSubTabRequest('general');
                      setActiveTab('config');
                      window.setTimeout(() => {
                        document
                          .getElementById('cfg-press-catalogs')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'config' && availability && (
            <AdminSystemConfigTab
              authToken={authToken}
              systemConfig={systemConfig}
              availability={availability}
              sheetsConfig={sheetsConfig}
              hasGlobalInstitutionAccess={Boolean(
                currentUser?.hasGlobalInstitutionAccess
              )}
              canViewSystemSections={hasModulePermission('config', 'view')}
              canCreateEditSystem={hasModulePermission('config', 'createEdit')}
              canApproveManageSystem={hasModulePermission('config', 'approveManage')}
              canDeleteExportSystem={hasModulePermission('config', 'exportDelete')}
              canViewUsersSection={hasModulePermission('users', 'view')}
              canCreateEditUsers={hasModulePermission('users', 'createEdit')}
              canApproveManageUsers={hasModulePermission('users', 'approveManage')}
              canDeleteExportUsers={hasModulePermission('users', 'exportDelete')}
              canViewTemplates={hasModulePermission('templates', 'view')}
              canCreateEditTemplates={hasModulePermission('templates', 'createEdit')}
              canDeleteExportTemplates={hasModulePermission('templates', 'exportDelete')}
              requestedSubTab={configSubTabRequest}
              onClearRequestedSubTab={() => setConfigSubTabRequest(null)}
              savingSystem={savingSystem}
              savingCalendar={savingCalendar}
              savingSheets={savingSheets}
              syncingSheets={syncingSheets}
              pullingSheets={pullingSheets}
              mailTransport={mailTransport}
              testingEmail={testingEmail}
              onChangeSystemConfig={handleSystemConfigChange}
              onChangeAvailability={handleAvailabilityChange}
              onChangeSheetsConfig={setSheetsConfig}
              onSaveSystemConfig={handleSaveSystemConfig}
              onSaveAvailability={handleSaveAvailability}
              onSaveSheetsConfig={handleSaveSheetsConfig}
              onSyncAllSheets={handleSyncAllSheets}
              onPullAllSheets={handlePullSheetsData}
              onTestEmailDelivery={handleTestEmailDelivery}
              messageTemplates={messageTemplates}
              onCreateTemplate={handleCreateTemplate}
              onUpdateTemplate={handleUpdateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              roles={roles}
              staffAccounts={staffAccounts}
              registeredUsers={registeredUsers}
              currentUser={currentUser}
              savingRoles={savingRoles}
              onChangeRoles={setRoles}
              onSaveRoles={handleSaveRoles}
              onCreateStaff={handleCreateStaff}
              onUpdateStaff={handleUpdateStaff}
              onDeleteStaff={handleDeleteStaff}
              onCreateVisitorUser={handleCreateVisitorUser}
              onUpdateVisitorUser={handleUpdateVisitorUser}
            />
          )}
        </main>

        <footer className="px-4 sm:px-8 py-3 border-t border-[#E2E8F0] bg-white text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span>
            © {new Date().getFullYear()} {systemConfig.institutionName} · Consola de Administración
          </span>
          <span>
            <AuthorAttributionLink linkClassName="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-2 cursor-pointer" />
          </span>
        </footer>
      </div>
    </div>
  );
}
