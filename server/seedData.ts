import crypto from 'node:crypto';
import type {
  AdminRoleDefinition,
  ArchiveNetworkMember,
  BlogArticleRecord,
  ExternalSheetSourceConfig,
  InventoryAccessibilityOption,
  InventoryRecord,
  MessageTemplate,
  ReadingRoomLoan,
  RolePermissionsMatrix,
  StaffAccount,
  SystemGeneralConfig,
} from './types.ts';

export const ALL_INSTITUTIONS_VALUE = 'Todas las instituciones';
export const DEFAULT_INSTITUTION = 'Acervo Histórico';
export const DEFAULT_INSTITUTION_OPTIONS: string[] = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
];
export const DEFAULT_INSTITUTION_SIGLAS: Record<string, string> = {
  'Acervo Histórico': 'AH',
  'Casa de la Capitulación': 'CC',
  'Museo Histórico Rafael Urdaneta': 'MHRU',
};
export const DEFAULT_BLOG_THEMATIC_LINES: string[] = [
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];
export const DEFAULT_BLOG_AUTHORS: string[] = [
  'MSc. Rafael Ángel Bracho',
  'Dra. Mariela Quintero Vílchez',
  'Lic. Sofía Urdaneta Morales',
  'Ing. Teresa Mavárez Villasmil',
  'Dr. Carlos Eduardo Parra',
  'Equipo Editorial AHEZ',
];
export const DEFAULT_PRESS_CATEGORIES: string[] = [
  'Nota de Prensa',
  'Coloquio y Jornada',
  'Exposición Documental',
  'Comunicado Oficial',
  'Convocatoria',
];
export const DEFAULT_PRESS_AUTHORS: string[] = [
  'Coordinación de Prensa AHEZ',
  'Dirección General AHEZ',
  'Prensa Casa de la Capitulación',
  'Prensa Museo Rafael Urdaneta',
  'Sala de Lectura y Eventos',
];
export const DEFAULT_CONSERVATION_STATES: string[] = [
  'Óptimo',
  'Estable — Consulta supervisada',
  'Digitalizado',
  'Delicado — Requiere estabilización',
  'En restauración',
];
export const DEFAULT_ACCESSIBILITY_OPTIONS: InventoryAccessibilityOption[] = [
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
];

export const DEFAULT_ARCHIVE_NETWORK: ArchiveNetworkMember[] = [
  {
    id: 'red-ahez',
    name: 'Acervo Histórico del Estado Zulia',
    siglas: 'AHEZ',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Ente Rector Archivístico Regional',
    description:
      'Custodia los fondos documentales provinciales y republicanos del Zulia, las Gacetas Oficiales desde el siglo XIX, prensa histórica y la Biblioteca de Temas Zulianos.',
    logoUrl: '/src/assets/images/logo_archivo_ahez_1796929931253.jpg',
  },
  {
    id: 'red-agn',
    name: 'Archivo General de la Nación',
    siglas: 'AGN',
    city: 'Caracas, Venezuela',
    custodialScope: 'Sistema Nacional de Archivos',
    description:
      'Organismo rector de la preservación documental nacional y enlace cooperativo de repositorios históricos regionales para normalización e intercambio archivístico.',
    logoUrl: '/src/assets/images/logo_archivo_agn_1796929931695.jpg',
  },
  {
    id: 'red-ccmh',
    name: 'Casa de la Capitulación — Museo Histórico',
    siglas: 'CCMH',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Archivo Capitular e Independencia',
    description:
      'Sede histórica de la firma de la Capitulación de Maracaibo (1823); resguarda impresos independentistas, actas diplomáticas y documentos bolivarianos.',
    logoUrl: '/logos/casa-capitulacion.svg',
  },
  {
    id: 'red-mhru',
    name: 'Museo Histórico Rafael Urdaneta',
    siglas: 'MHRU',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Colección Bolivariana y Militar',
    description:
      'Repositorio documental y museístico consagrado al epistolario, diarios de campaña y memoria histórica del General en Jefe Rafael Urdaneta.',
    logoUrl: '/src/assets/images/logo_archivo_urdaneta_1796929932106.jpg',
  },
  {
    id: 'red-ahluz',
    name: 'Archivo Histórico de la Universidad del Zulia',
    siglas: 'AHLUZ',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Memoria Académica y Universitaria',
    description:
      'Preserva actas rectorales, expedientes académicos, tesis fundacionales y publicaciones científicas que documentan la historia educativa zuliana.',
    logoUrl: '/src/assets/images/logo_archivo_luz_1796929932471.jpg',
  },
];

export const DEFAULT_EXTERNAL_GAZETTE_SOURCES: ExternalSheetSourceConfig[] = [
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
      'Base nominal de personas naturalizadas publicadas en Gacetas Oficiales (búsqueda por nombre, cédula, expediente o gaceta).',
  },
  {
    id: 'ext-articulos-cientificos',
    name: 'Artículos Científicos Arbitrados',
    schemaType: 'scientific_articles',
    sourceUrl: '',
    sheetName: 'Artículos Científicos',
    institution: 'Acervo Histórico',
    enabledInPublicCatalog: true,
    description:
      'Base documental de artículos científicos publicados en revistas, boletines y anuarios seriados arbitrados (título, autores, resumen, abstract, bibliografía e imagen).',
  },
];

export function hashPasswordWithSalt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function createSaltedPasswordHash(password: string): {
  salt: string;
  hash: string;
} {
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    salt,
    hash: hashPasswordWithSalt(password, salt),
  };
}

export function createFullAccessPermissions(): RolePermissionsMatrix {
  return {
    dashboard: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    reservations: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    guidedTours: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    loans: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    inventory: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    gazettes: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    scientificArticles: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    reports: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    heritageReports: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    blog: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    press: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    users: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    templates: { view: true, createEdit: true, approveManage: true, exportDelete: true },
    config: { view: true, createEdit: true, approveManage: true, exportDelete: true },
  };
}

export function createSuperAdminRole(): AdminRoleDefinition {
  return {
    id: 'role-superadmin',
    name: 'Superadministrador',
    description:
      'Acceso total e irrestricto a todos los módulos, instituciones, configuración, usuarios, reportes y auditoría del sistema. Rol protegido.',
    isSystemDefault: true,
    isProtected: true,
    institutionScope: 'all',
    permissions: createFullAccessPermissions(),
  };
}

export function createEdgarSuperAdminAccount(): StaffAccount {
  const initialPassword = process.env.SUPERADMIN_INITIAL_PASSWORD?.trim() || '2703';
  const salt = crypto.randomBytes(16).toString('hex');
  return {
    id: 'stf-superadmin-edgar',
    staffCode: 'STF-AHEZ-2026-0000',
    fullName: 'Edgar Morales',
    cedula: 'V-14.002.703',
    email: 'edgar@morales.com',
    department: 'Dirección Superior · Superadministración',
    institution: ALL_INSTITUTIONS_VALUE,
    roleId: 'role-superadmin',
    status: 'Activo',
    isProtected: true,
    passwordSalt: salt,
    passwordHash: hashPasswordWithSalt(initialPassword, salt),
    lastActiveAt: '2026-12-02T09:00:00.000Z',
  };
}

export const DEFAULT_SYSTEM_CONFIG: SystemGeneralConfig = {
  institutionName: 'Acervo Histórico del Estado Zulia',
  subtitle: 'Patrimonio y Memoria Documental',
  city: 'Maracaibo, Estado Zulia, Venezuela',
  address: 'Casco Histórico de Maracaibo, Av. 4 (Obispo Lazo) con Calle 95 (Venezuela)',
  hours: 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.',
  email: 'investigacion@acervohistoricozulia.gob.ve',
  phone: '+58 (261) 722-0418',
  readingRoomCapacity: 'Atención presencial previa solicitud de turno y consulta de inventario',
  maxLoanHoursInRoom: 4,
  requireIdDocument: true,
  pencilOnly: true,
  noFlashPhotography: true,
  glovesForPre1900: true,
  autoCreateLoanOnCheckIn: true,
  publicReservationsEnabled: true,
  guidedToursEnabled: true,
  maxGuidedTourAttendeesPerSlot: 40,
  inventoryClasses: ['Libro', 'Revista', 'Documento', 'Foto', 'Mapa', 'Plano'],
  inventoryCollections: [
    'Archivo Histórico',
    'Biblioteca de Temas Zulianos',
    'Hemeroteca y Gacetas Oficiales',
    'Preservación y Digitalización',
  ],
  inventoryConservationStates: [...DEFAULT_CONSERVATION_STATES],
  inventoryAccessibilityOptions: DEFAULT_ACCESSIBILITY_OPTIONS.map((item) => ({ ...item })),
  inventoryInstitutions: [...DEFAULT_INSTITUTION_OPTIONS],
  institutionSiglas: { ...DEFAULT_INSTITUTION_SIGLAS },
  blogThematicLines: [...DEFAULT_BLOG_THEMATIC_LINES],
  blogAuthors: [...DEFAULT_BLOG_AUTHORS],
  pressCategories: [...DEFAULT_PRESS_CATEGORIES],
  pressAuthors: [...DEFAULT_PRESS_AUTHORS],
  archiveNetwork: DEFAULT_ARCHIVE_NETWORK.map((item) => ({ ...item })),
  externalGazetteSources: DEFAULT_EXTERNAL_GAZETTE_SOURCES.map((item) => ({ ...item })),
};

export function createSeedLoans(): ReadingRoomLoan[] {
  return [
    {
      id: 'loan-seed-1',
      loanCode: 'PRE-AH-2026-0814',
      reservationId: 'res-seed-5',
      reservationCode: 'RES-AH-2026-4121',
      institution: 'Acervo Histórico',
      date: '2026-12-01',
      timeSlot: '10:30',
      tableNumber: 'Mesa 01 · Hemeroteca',
      custodianName: 'Lic. Sofía Urdaneta Morales',
      visitorName: 'Lcdo. José Gregorio Chourio',
      visitorIdNumber: 'V-16.885.301',
      visitorEmail: 'jgchourio@prensazuliana.org',
      status: 'Activo en sala',
      checkedOutAt: '10:35',
      dueTime: '14:30',
      notes: 'Consulta de ejemplar digitalizado y verificación de portada original con guantes.',
      createdAt: '2026-12-01T10:35:00.000Z',
      items: [
        {
          id: 'doc-panorama-1914',
          title: 'Diario Panorama — Edición Inaugural y Crónica Regional del Zulia',
          referenceCode: 'AHEZ-HEM-PAN-1914-0001',
          category: 'Prensa Histórica',
          fundName: 'Preservación y Digitalización',
          institution: 'Acervo Histórico',
          itemStatus: 'Entregado en sala',
          conservationNote: 'Consulta sobre atril inclinado a 110°.',
        },
      ],
    },
    {
      id: 'loan-seed-2',
      loanCode: 'PRE-AH-2026-0815',
      reservationId: 'res-seed-1',
      reservationCode: 'RES-AH-2026-4108',
      institution: 'Acervo Histórico',
      date: '2026-12-02',
      timeSlot: '08:30',
      tableNumber: 'Mesa 03 · Fondo Documental',
      custodianName: 'MSc. Rafael Ángel Bracho',
      visitorName: 'Dra. Beatriz Villalobos',
      visitorIdNumber: 'V-12.480.912',
      visitorEmail: 'b.villalobos@luz.edu.ve',
      status: 'Por entregar',
      dueTime: '12:30',
      notes: 'Piezas separadas en carro de traslado previo a la llegada de la investigadora.',
      createdAt: '2026-12-01T16:10:00.000Z',
      items: [
        {
          id: 'doc-goz-1904',
          title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842: Reglamento de Navegación Lacustre',
          referenceCode: 'AHEZ-GOZ-1904-0842',
          category: 'Gacetas Oficiales',
          fundName: 'Hemeroteca y Gacetas Oficiales',
          institution: 'Acervo Histórico',
          itemStatus: 'En preparación',
        },
        {
          id: 'doc-posta-1856',
          title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
          referenceCode: 'AHEZ-HEM-POS-1856-0047',
          category: 'Prensa Histórica',
          fundName: 'Hemeroteca y Gacetas Oficiales',
          institution: 'Acervo Histórico',
          itemStatus: 'En preparación',
        },
      ],
    },
    {
      id: 'loan-seed-3',
      loanCode: 'PRE-CC-2026-0801',
      reservationId: 'res-seed-4',
      reservationCode: 'RES-CC-2026-4092',
      institution: 'Casa de la Capitulación',
      date: '2026-11-27',
      timeSlot: '13:30',
      tableNumber: 'Mesa 02 · Sala General',
      custodianName: 'Ing. Teresa Mavárez Villasmil',
      visitorName: 'Mariana Fuenmayor',
      visitorIdNumber: 'V-24.112.670',
      visitorEmail: 'mfuenmayor.arq@gmail.com',
      status: 'Devuelto',
      checkedOutAt: '13:32',
      dueTime: '15:30',
      returnedAt: '15:18',
      notes: 'Reintegro íntegro a bóveda climatizada sin novedades físicas.',
      createdAt: '2026-11-27T13:32:00.000Z',
      items: [
        {
          id: 'doc-baralt-1887',
          title: 'Resumen de la Historia de Venezuela (Edición de referencia zuliana)',
          referenceCode: 'AHEZ-BTZ-0014-BAR',
          category: 'Libros Zulianos',
          fundName: 'Biblioteca de Temas Zulianos',
          institution: 'Casa de la Capitulación',
          itemStatus: 'Devuelto',
        },
        {
          id: 'doc-cartografia-1922',
          title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
          referenceCode: 'AHEZ-PD-CAR-1922-007',
          category: 'Colección',
          fundName: 'Preservación y Digitalización',
          institution: 'Casa de la Capitulación',
          itemStatus: 'Devuelto',
          conservationNote: 'Verificar estado de láminas plegables al reintegrar.',
        },
      ],
    },
  ];
}

export function createSeedBlogPosts(): BlogArticleRecord[] {
  const now = '2026-11-25T10:00:00.000Z';
  return [
    {
      id: 'bol-art-actas-diputacion-1835',
      slug: 'diplomatica-tintas-ferrogalicas-diputacion-maracaibo-1831-1845',
      articleNumber: 'Art. 01 · Blog N.º 42',
      type: 'Paleografía y Diplomática',
      edition: 'Vol. VII · N.º 42',
      date: '25 de noviembre de 2026',
      doiOrFolio: 'AHEZ-BOL-2026-042-01',
      title:
        'Diplomática y tintas ferrogálicas en las Actas de la Diputación Provincial de Maracaibo (1831–1845)',
      subtitle:
        'Análisis paleográfico, estructura formular y estabilización material de los primeros libros capitulares republicanos del Zulia.',
      author: {
        name: 'MSc. Rafael Ángel Bracho',
        role: 'Jefe de Paleografía y Diplomática',
        affiliation: 'Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'MSc. Rafael Ángel Bracho · Paleografía y Diplomática',
      readingTimeOrSchedule: '8 min de lectura',
      tags: ['Paleografía', 'Diputación Provincial', 'Siglo XIX', 'Tinta ferrogálica', 'Maracaibo'],
      featuredImage: '/src/assets/images/blog_actas_diputacion_1796151145677.jpg',
      featuredImageAlt:
        'Libro manuscrito de actas provinciales de 1835 abierto sobre cuna de conservación con escritura en tinta ferrogálica',
      featuredImageCaption:
        'Fig. 1 — Folio recto de las Actas Capitulares de la Provincia de Maracaibo (1835) dispuesto sobre soporte neutro para lectura paleográfica.',
      relatedReferenceCode: 'AHEZ-AH-DPM-1835-003',
      summary:
        'Examen codicológico y diplomático de los 214 folios útiles del Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845). El estudio reconstruye la tipología jurídica de las ordenanzas tempranas y documenta la estabilidad química de las tintas ferrogálicas sobre papel verjurado europeo.',
      pullQuote: {
        text: 'Cada folio capitular de la Diputación Provincial articula no solo la voluntad fiscal del cabildo marabino, sino la materialidad exacta de su administración temprana: papel de trapo verjurado, costura en cuadernillos y tinta preparada con agallas y sulfato de hierro.',
        attribution: 'MSc. Rafael Ángel Bracho, Nota de Investigación AHEZ N.º 42',
      },
      sections: [
        {
          heading: '01. Estructura diplomática de las actas provinciales',
          paragraphs: [
            'Tras la reorganización constitucional de la República en 1830, la Diputación Provincial de Maracaibo asumió competencias decisivas sobre rentas locales, apertura de caminos hacia Perijá y Gibraltar, policía urbana y escuelas cantonales. La lectura sistemática del volumen AHEZ-AH-DPM-1835-003 revela una matriz formular estricta compuesta por data tópica y crónica, nómina de diputados asistentes, exposición de mociones fiscales y validación rubricada del secretario.',
            'Desde el punto de vista de la diplomática contemporánea, la transición entre la caligrafía procesal heredada del período colonial tardío y la letra bastarda española de mediados del siglo XIX queda registrada en los cambios de mano ocurridos entre 1834 y 1839, permitiendo datar intervenciones de amanuenses específicos sin firma explícita.',
          ],
        },
        {
          heading: '02. Materialidad del papel verjurado y comportamiento de las tintas',
          paragraphs: [
            'La observación mediante luz rasante y lupas binoculares de 10x identificó filigranas ligures y catalanas en más del setenta por ciento de los bifolios, confirmando el abastecimiento portuario directo de papel de trapo de algodón y lino por vía marítima. El pH superficial medido en zonas sin carga escrituraria promedia 5,8, valor notablemente estable frente a papeles industriales posteriores a 1860.',
            'En los márgenes de mayor densidad de trazo se detecta migración moderada de iones ferrosos por acidez intrínseca de la tinta ferrogálica, razón por la cual los tomos permanecen en estantería climatizada con lectura restringida mediante cunas de apertura controlada a 110 grados.',
          ],
        },
        {
          heading: '03. Relevancia historiográfica para la infraestructura cantonal',
          paragraphs: [
            'Más allá de su valor físico, las deliberaciones transcritas documentan el financiamiento de muelles menores, la regulación del abasto de carnes y granos y la designación de preceptores de primeras letras en los cantones de Altagracia, Zulia y Perijá. Estas fuentes primarias están disponibles en transcripción parcial y consulta supervisada en la Sala de Investigadores.',
          ],
        },
      ],
      bodyParagraphs: [
        'Tras la reorganización constitucional de la República en 1830, la Diputación Provincial de Maracaibo asumió competencias decisivas sobre rentas locales.',
      ],
      sources: [
        {
          id: 'src-dpm-1835',
          sourceType: 'Fuente primaria',
          citation:
            'Diputación Provincial de Maracaibo (1831–1845). Libro de Actas de Sesiones Ordinarias y Extraordinarias, ff. 1–214. Fondo Archivo Histórico del Estado Zulia.',
          archiveCode: 'AHEZ-AH-DPM-1835-003',
        },
        {
          id: 'src-sec-1869',
          sourceType: 'Fuente primaria',
          citation:
            'Secretaría General del Estado Soberano del Zulia (1869). Copiador de Correspondencia Oficial y Oficios de Distrito, ff. 12–48.',
          archiveCode: 'AHEZ-AH-SEC-1869-019',
        },
        {
          id: 'src-besson-1943',
          sourceType: 'Bibliografía',
          citation:
            'Besson, J. (1943). Historia del Estado Zulia, Tomo II. Maracaibo: Editorial Hermanos Belloso Rossell.',
          archiveCode: 'AHEZ-BTZ-0108-BES',
        },
        {
          id: 'src-diplomatica-ref',
          sourceType: 'Bibliografía',
          citation:
            'Real Díaz, J. J. (1991). Estudio diplomático del documento indiano. Madrid: Dirección de Archivos Estatales.',
        },
      ],
      status: 'Publicado',
      isFeatured: true,
      updatedAt: now,
    },
    {
      id: 'bol-art-cartografia-cuenca-lago',
      slug: 'hidrografia-vapores-derroteros-lago-maracaibo-1870-1925',
      articleNumber: 'Art. 02 · Blog N.º 42',
      type: 'Cartografía y Economía',
      edition: 'Vol. VII · N.º 42',
      date: '18 de noviembre de 2026',
      doiOrFolio: 'AHEZ-BOL-2026-042-02',
      title:
        'Hidrografía, vapores lacustres y derroteros mercantiles en la cuenca del Lago de Maracaibo (1870–1925)',
      subtitle:
        'Reconstrucción cartográfica del circuito fluvial entre Maracaibo, Encontrados y La Ceiba según memorias de ingeniería y reglamentos de capitanía.',
      author: {
        name: 'Dra. Mariela Quintero Vílchez',
        role: 'Investigadora Titular de Historia Económica',
        affiliation: 'Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'Dra. Mariela Quintero Vílchez · Historia Económica',
      readingTimeOrSchedule: '7 min de lectura',
      tags: ['Lago de Maracaibo', 'Cartografía histórica', 'Navegación a vapor', 'Aduana', 'Comercio andino'],
      featuredImage: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
      featuredImageAlt:
        'Carta hidrográfica histórica del siglo XIX con rosa de los vientos y compás de bronce sobre mesa de archivo',
      featuredImageCaption:
        'Fig. 2 — Lámina batimétrica y trazado de sondajes costeros con instrumentos de medición de época en custodia del AHEZ.',
      relatedReferenceCode: 'AHEZ-PD-CAR-1922-007',
      summary:
        'Análisis espacial de los circuitos comerciales que articularon los puertos de embarque andinos con la aduana de Maracaibo antes de la consolidación vial terrestre. Se contrastan cartas hidrográficas de 1922 con reglamentos de navegación de 1904 y listas de arribo portuarias.',
      pullQuote: {
        text: 'Durante más de medio siglo, el Lago de Maracaibo y el río Catatumbo no fueron una frontera natural, sino una autopista líquida de calado medido palmo a palmo por capitanes y agrimensores.',
        attribution: 'Dra. Mariela Quintero Vílchez, Archivo Técnico Lacustre',
      },
      sections: [
        {
          heading: '01. La barra de Maracaibo y las limitaciones de calado',
          paragraphs: [
            'La articulación mercantil del occidente venezolano y el norte de Santander dependió críticamente de las condiciones batimétricas entre Punta de Palmas, San Carlos y Zapara. Las cartas desplegables de la Comisión Técnica de Ingenieros de 1922 registran variaciones estacionales de profundidad que obligaban al transbordo en embarcaciones de fondo plano.',
            'El Reglamento de Navegación Lacustre sancionado en la Gaceta Oficial de marzo de 1904 estableció señalización luminosa obligatoria, matrícula renovable ante la Capitanía de Puerto y aranceles diferenciados por tonelaje neto de registro.',
          ],
        },
        {
          heading: '02. Corredores agroexportadores: Encontrados, Bobures y La Ceiba',
          paragraphs: [
            'El cruce de manifiestos de carga con los levantamientos cartográficos confirma que los vapores de rueda trasera —con calados inferiores a cuatro pies— concentraron el traslado de café tachirense, cacao surlaguense y madera tintórea hacia los almacenes de la calle Comercio.',
          ],
        },
      ],
      bodyParagraphs: [
        'La articulación mercantil del occidente venezolano dependió críticamente de las condiciones batimétricas entre Punta de Palmas, San Carlos y Zapara.',
      ],
      sources: [
        {
          id: 'src-car-1922',
          sourceType: 'Fuente primaria',
          citation:
            'Comisión Técnica de Ingenieros del Zulia (1922). Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo. Láminas I–IV.',
          archiveCode: 'AHEZ-PD-CAR-1922-007',
        },
        {
          id: 'src-goz-1904',
          sourceType: 'Fuente primaria',
          citation:
            'Ejecutivo del Estado Zulia (18 de marzo de 1904). Reglamento de Navegación Lacustre. Gaceta Oficial del Estado Zulia, Año XXXI, N.º 842.',
          archiveCode: 'AHEZ-GOZ-1904-0842',
        },
        {
          id: 'src-posta-1856',
          sourceType: 'Hemerografía',
          citation:
            'Entradas de puerto y exportación de frutos por la Aduana de Maracaibo (12 de julio de 1856). El Posta del Comercio, p. 2.',
          archiveCode: 'AHEZ-HEM-POS-1856-0047',
        },
        {
          id: 'src-cardozo-lago',
          sourceType: 'Bibliografía',
          citation:
            'Cardozo Galué, G. (1991). Maracaibo y su región histórica: el circuito agroexportador 1830–1860. Maracaibo: Editorial de la Universidad del Zulia.',
        },
      ],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: now,
    },
    {
      id: 'bol-art-prensa-tipografia-maracaibo',
      slug: 'talleres-tipograficos-esfera-publica-maracaibo-1856-1917',
      articleNumber: 'Art. 03 · Blog N.º 41',
      type: 'Hemerografía',
      edition: 'Vol. VII · N.º 41',
      date: '04 de noviembre de 2026',
      doiOrFolio: 'AHEZ-BOL-2026-041-03',
      title:
        'Talleres tipográficos y esfera pública en Maracaibo: de El Posta del Comercio a El Fonógrafo (1856–1917)',
      subtitle:
        'Estudio hemerográfico sobre la tecnología de tipos móviles, los corresponsales comerciales y la formación de opinión cívica regional.',
      author: {
        name: 'Lic. Sofía Urdaneta Morales',
        role: 'Coordinadora de Hemeroteca Histórica',
        affiliation: 'Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'Lic. Sofía Urdaneta Morales · Hemeroteca Histórica',
      readingTimeOrSchedule: '6 min de lectura',
      tags: ['Prensa histórica', 'Tipografía', 'El Fonógrafo', 'Eduardo López Rivas', 'Hemerografía'],
      featuredImage: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
      featuredImageAlt:
        'Cajetín de tipos móviles metálicos, componedor de bronce y prueba tipográfica de periódico decimonónico sobre mesa de roble',
      featuredImageCaption:
        'Fig. 3 — Composición tipográfica con tipos de plomo y galera de bronce representativa de los talleres gráficos de finales del siglo XIX.',
      relatedReferenceCode: 'AHEZ-HEM-FON-1898-1024',
      summary:
        'Revisión de sesenta años de evolución periodística marabina a partir de colecciones seriadas del AHEZ. Se analizan cambios en formato, densidad de columnas, importación de prensas mecánicas y profesionalización de la crónica urbana.',
      pullQuote: {
        text: 'En el taller de Eduardo López Rivas, la noticia portuaria convivía en la misma plana con la crítica literaria y el debate sanitario sobre el acueducto de Maracaibo.',
        attribution: 'Lic. Sofía Urdaneta Morales, Estudio Hemerográfico AHEZ',
      },
      sections: [
        {
          heading: '01. De la hoja mercantil de cuatro planas al diario moderno',
          paragraphs: [
            'En julio de 1856, El Posta del Comercio circulaba en formato menor con papel verjurado importado, combinando listas aduaneras de café y cacao con breves ensayos sobre instrucción pública. Cuatro décadas más tarde, El Fonógrafo introdujo composición multi-columna de seis cuerpos, grabados comerciales y corresponsalías telegráficas.',
          ],
        },
        {
          heading: '02. Conservación de la prensa en gran formato',
          paragraphs: [
            'Debido al alto contenido de lignina presente en el papel prensa de cambio de siglo, estos volúmenes empastados presentan mayor fragilidad mecánica que los impresos en papel de trapo. La Unidad de Hemeroteca prioriza la consulta mediante copias digitales calibradas.',
          ],
        },
      ],
      bodyParagraphs: [
        'En julio de 1856, El Posta del Comercio circulaba en formato menor combinando listas aduaneras con breves ensayos sobre instrucción pública.',
      ],
      sources: [
        {
          id: 'src-fon-1898',
          sourceType: 'Hemerografía',
          citation:
            'López Rivas, E. (Dir.) (24 de octubre de 1898). El Fonógrafo. Edición matutina de Maracaibo, Año XX.',
          archiveCode: 'AHEZ-HEM-FON-1898-1024',
        },
        {
          id: 'src-pan-1914',
          sourceType: 'Hemerografía',
          citation:
            'Villasmil, R. (Dir.) (1 de diciembre de 1914). Panorama. Edición inaugural, pp. 1–6.',
          archiveCode: 'AHEZ-HEM-PAN-1914-0001',
        },
        {
          id: 'src-baralt-1887',
          sourceType: 'Bibliografía',
          citation:
            'Baralt, R. M. y Díaz, R. (1887). Resumen de la Historia de Venezuela. Edición de referencia zuliana, 3 tomos.',
          archiveCode: 'AHEZ-BTZ-0014-BAR',
        },
      ],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: now,
    },
    {
      id: 'bol-art-conservacion-microclima-tropical',
      slug: 'estabilizacion-fisicoquimica-microclima-colecciones-tropicales',
      articleNumber: 'Art. 04 · Blog N.º 41',
      type: 'Conservación Científica',
      edition: 'Vol. VII · N.º 41',
      date: '22 de octubre de 2026',
      doiOrFolio: 'AHEZ-BOL-2026-041-04',
      title:
        'Estabilización fisicoquímica y control microclimático para fondos documentales en climas tropicales lacustres',
      subtitle:
        'Protocolos de desacidificación preventiva, consolidación con papel japonés y digitalización cenital en la sede del AHEZ.',
      author: {
        name: 'Ing. Teresa Mavárez Villasmil',
        role: 'Especialista en Conservación Preventiva',
        affiliation: 'Unidad Técnica de Preservación — AHEZ',
      },
      authorOrVenue: 'Ing. Teresa Mavárez Villasmil · Conservación Preventiva',
      readingTimeOrSchedule: '7 min de lectura',
      tags: ['Conservación preventiva', 'ISO 18916', 'Digitalización cenital', 'Acidez del papel', 'Preservación'],
      featuredImage: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
      featuredImageAlt:
        'Mesa de trabajo de laboratorio de conservación documental con rollos de papel japonés, pesas de bronce, tiras medidoras de pH y tomo abierto',
      featuredImageCaption:
        'Fig. 4 — Estación de intervención menor y monitoreo de pH superficial en el taller de conservación del Acervo Histórico.',
      relatedReferenceCode: 'AHEZ-AH-BEN-1884-042',
      summary:
        'Informe técnico sobre la metodología aplicada en la estabilización de 42 tomos de Gacetas Oficiales (1890–1915) y expedientes de beneficencia de 1884 sometidos a alta humedad relativa ambiental en la cuenca de Maracaibo.',
      pullQuote: {
        text: 'En un entorno costero lacustre, controlar la oscilación higrométrica entre 45% y 55% de humedad relativa resulta tan determinante como cualquier tratamiento químico puntual.',
        attribution: 'Ing. Teresa Mavárez Villasmil, Laboratorio de Preservación AHEZ',
      },
      sections: [
        {
          heading: '01. Diagnóstico de acidez y degradación celulósica',
          paragraphs: [
            'Los soportes celulósicos almacenados en zonas cálido-húmedas experimentan hidrólisis ácida acelerada cuando la humedad relativa supera de forma sostenida el 65%. Las pruebas no destructivas aplicadas al expediente del Hospital de Chiquinquirá (1884) permitieron zonificar manchas de oxidación sin alterar las tintas solubles.',
          ],
        },
        {
          heading: '02. Captura cenital sin estrés mecánico',
          paragraphs: [
            'Previo al ingreso definitivo en cajas de polipropileno inerte y carpetas neutras certificadas bajo norma ISO 18916, los volúmenes fueron capturados en escáner cenital con cuna en V e iluminación LED libre de radiación ultravioleta.',
          ],
        },
      ],
      bodyParagraphs: [
        'Los soportes celulósicos almacenados en zonas cálido-húmedas experimentan hidrólisis ácida acelerada cuando la humedad relativa supera el 65%.',
      ],
      sources: [
        {
          id: 'src-ben-1884',
          sourceType: 'Fuente primaria',
          citation:
            'Junta Administradora de Beneficencia de Maracaibo (1884). Expediente sobre el Hospital de Chiquinquirá y cuentas de botica, 64 ff.',
          archiveCode: 'AHEZ-AH-BEN-1884-042',
        },
        {
          id: 'src-iso-18916',
          sourceType: 'Bibliografía',
          citation:
            'International Organization for Standardization (2007). ISO 18916: Imaging materials — Processed imaging materials — Photographic activity test for enclosure materials.',
        },
        {
          id: 'src-goz-1904-cons',
          sourceType: 'Fuente primaria',
          citation:
            'Archivo de Laboratorio AHEZ (2026). Protocolo de estabilización de la serie Gaceta Oficial 1890–1915 (42 tomos empastados).',
          archiveCode: 'AHEZ-GOZ-1904-0842',
        },
      ],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: now,
    },
    {
      id: 'bol-art-alumbrado-ordenanzas-maracaibo',
      slug: 'alumbrado-publico-muelle-policia-urbana-gaceta-oficial-1888-1912',
      articleNumber: 'Art. 05 · Blog N.º 40',
      type: 'Historia Urbana',
      edition: 'Vol. VII · N.º 40',
      date: '14 de octubre de 2026',
      doiOrFolio: 'AHEZ-BOL-2026-040-05',
      title:
        'Alumbrado público, muelle y policía urbana en Maracaibo según la Gaceta Oficial (1888–1912)',
      subtitle:
        'Lectura jurídico-administrativa de resoluciones ejecutivas, contratos de faroles y fomento de artes mecánicas en el casco histórico.',
      author: {
        name: 'Dr. Carlos Eduardo Parra',
        role: 'Historiador Asociado · Miembro Correspondiente',
        affiliation: 'Universidad del Zulia / Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'Dr. Carlos Eduardo Parra · Historia Urbana',
      readingTimeOrSchedule: '6 min de lectura',
      tags: ['Historia urbana', 'Gaceta Oficial', 'Plaza Baralt', 'Alumbrado público', 'Legislación regional'],
      featuredImage: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
      featuredImageAlt:
        'Ejemplar original de la Gaceta Oficial del Estado Zulia abierto sobre mesa textil museográfica con regla métrica',
      featuredImageCaption:
        'Fig. 5 — Gaceta Oficial del Estado Zulia, Año XXVI, N.º 514 (14 de mayo de 1898), resguardada en la Hemeroteca Oficial del AHEZ.',
      relatedReferenceCode: 'AHEZ-GOZ-1898-0514',
      summary:
        'Aproximación normativa a la modernización nocturna del casco central de Maracaibo y su frente portuario mediante el análisis cruzado de la Gaceta Oficial de 1898, decretos educativos de 1912 y ordenanzas de ornato público.',
      pullQuote: {
        text: 'Iluminar la calle Comercio y el muelle equivalía a extender la jornada mercantil del puerto y consolidar un nuevo orden cívico nocturno en torno a la Plaza Baralt.',
        attribution: 'Dr. Carlos Eduardo Parra, Cátedra de Historia Urbana Zuliana',
      },
      sections: [
        {
          heading: '01. Resoluciones de la Secretaría General sobre el frente portuario',
          paragraphs: [
            'En la edición N.º 514 de la Gaceta Oficial del Estado Zulia (14 de mayo de 1898), la Secretaría General publicó simultáneamente partidas de mantenimiento para el muelle de Maracaibo y reglamentos sobre el encendido reglamentario de faroles en arterias principales.',
          ],
        },
        {
          heading: '02. De los gremios artesanales a la Escuela de Artes y Oficios',
          paragraphs: [
            'El análisis se completa con el decreto de noviembre de 1912 que fomentó la enseñanza metódica de tipografía, carpintería naval y teneduría de libros, respondiendo a la demanda de mano de obra técnica para mantener las instalaciones portuarias.',
          ],
        },
      ],
      bodyParagraphs: [
        'En la edición N.º 514 de la Gaceta Oficial del Estado Zulia se publicaron partidas para el muelle de Maracaibo junto a reglamentos de alumbrado.',
      ],
      sources: [
        {
          id: 'src-goz-1898',
          sourceType: 'Fuente primaria',
          citation:
            'Secretaría General de Gobierno del Estado Zulia (14 de mayo de 1898). Resoluciones sobre muelle e instrucción pública. Gaceta Oficial del Estado Zulia, Año XXVI, N.º 514.',
          archiveCode: 'AHEZ-GOZ-1898-0514',
        },
        {
          id: 'src-goz-1912',
          sourceType: 'Fuente primaria',
          citation:
            'Presidencia del Estado Zulia (9 de noviembre de 1912). Decreto de Fomento de la Escuela de Artes y Oficios.',
          archiveCode: 'AHEZ-GOZ-1912-1190',
        },
        {
          id: 'src-luz-1891',
          sourceType: 'Bibliografía',
          citation:
            'Rectorado de la Universidad del Zulia (1891). Anales de la Instalación de la Universidad del Zulia. Maracaibo: Imprenta Americana.',
          archiveCode: 'AHEZ-BTZ-0049-LUZ',
        },
      ],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: now,
    },
  ];
}

export function createSeedPressPosts(): BlogArticleRecord[] {
  const now = '2026-12-08T10:00:00.000Z';
  return [
    {
      id: 'prn-nota-digitalizacion-gacetas-1890',
      slug: 'jornada-digitalizacion-cenital-gacetas-oficiales-zulia',
      articleNumber: 'Prensa N.º 18 · Sala Institucional',
      type: 'Nota de Prensa',
      edition: 'Prensa AHEZ · 2026',
      date: '08 de diciembre de 2026',
      doiOrFolio: 'AHEZ-PRN-2026-018',
      title:
        'El Acervo Histórico habilita 42 nuevos tomos digitalizados de la Gaceta Oficial del Estado Zulia (1890–1915)',
      subtitle:
        'La nueva remesa hemerográfica incorpora captura cenital a 600 DPI y ya puede solicitarse mediante reserva en línea para consulta en Sala de Lectura.',
      author: {
        name: 'Coordinación de Prensa AHEZ',
        role: 'Oficina de Prensa y Divulgación',
        affiliation: 'Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'Coordinación de Prensa AHEZ · Sede Central Maracaibo',
      readingTimeOrSchedule: 'Lectura institucional · 4 min',
      tags: ['Digitalización', 'Gaceta Oficial', 'Hemeroteca', 'Acceso Abierto', 'Maracaibo'],
      featuredImage: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
      featuredImageAlt:
        'Ejemplar de la Gaceta Oficial del Estado Zulia preparado sobre soporte museográfico en el Acervo Histórico',
      featuredImageCaption:
        'Fig. 1 — Tomos restaurados y digitalizados de la serie Gaceta Oficial disponibles en Sala de Lectura.',
      relatedReferenceCode: 'AHEZ-GOZ-1898-0514',
      summary:
        'La Dirección Técnica del Acervo Histórico culminó la estabilización preventiva y digitalización cenital de 42 volúmenes de Gacetas Oficiales comprendidos entre 1890 y 1915, garantizando su preservación frente a manipulaciones frecuentes.',
      pullQuote: {
        text: 'Poner en acceso digital las series decimonónicas de la Gaceta Oficial protege los soportes originales mientras amplía las posibilidades de estudio para historiadores y estudiantes.',
        attribution: 'Dirección General — Acervo Histórico del Estado Zulia',
      },
      sections: [
        {
          blockType: 'section',
          heading: '01. Alcance de la entrega documental',
          paragraphs: [
            'Las imágenes maestras fueron generadas sin estrés mecánico en cunas en V bajo norma ISO 18916, permitiendo consultar decretos ejecutivos, presupuestos cantonales y resoluciones sobre instrucción pública y puerto de Maracaibo.',
            'Los usuarios acreditados pueden localizar las referencias en el catálogo en línea y programar su turno en cualquiera de las tres sedes adscritas.',
          ],
        },
      ],
      bodyParagraphs: [
        'La Dirección Técnica del Acervo Histórico culminó la estabilización preventiva y digitalización cenital de 42 volúmenes de Gacetas Oficiales comprendidos entre 1890 y 1915.',
      ],
      sources: [
        {
          id: 'src-prn-goz-1',
          sourceType: 'Fuente primaria',
          citation:
            'Serie Gaceta Oficial del Estado Zulia (1890–1915), Hemeroteca Central del AHEZ.',
          archiveCode: 'AHEZ-GOZ-1898-0514',
        },
      ],
      status: 'Publicado',
      isFeatured: true,
      updatedAt: now,
    },
    {
      id: 'prn-evento-coloquio-cartografia-lago',
      slug: 'coloquio-regional-cartografia-navegacion-lago-maracaibo',
      articleNumber: 'Evento · Agenda Cultural',
      type: 'Coloquio y Jornada',
      edition: 'Agenda 2026',
      date: '15 de diciembre de 2026',
      doiOrFolio: 'AHEZ-PRN-2026-017',
      title:
        'Coloquio de Historia Lacustre: Puertos, vapores y mapas históricos de la cuenca de Maracaibo',
      subtitle:
        'Mesa académica con historiadores, cartógrafos y conservadores en la Sala de Conferencias de la Casa de la Capitulación.',
      author: {
        name: 'Prensa Casa de la Capitulación',
        role: 'Enlace Cultural y Eventos',
        affiliation: 'Red de Archivos del Zulia',
      },
      authorOrVenue: 'Casa de la Capitulación · Plaza Bolívar, Maracaibo',
      readingTimeOrSchedule: '15 dic · 9:30 a. m. – 12:30 p. m.',
      tags: ['Coloquio', 'Lago de Maracaibo', 'Cartografía', 'Casa de la Capitulación', 'Entrada libre'],
      featuredImage: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
      featuredImageAlt:
        'Carta hidrográfica histórica del Lago de Maracaibo con instrumentos de medición cartográfica',
      featuredImageCaption:
        'Mapa hidrográfico del Archivo Técnico Lacustre que acompañará las ponencias del coloquio.',
      relatedReferenceCode: 'AHEZ-PD-CAR-1922-007',
      summary:
        'Encuentro abierto al público universitario y comunidad investigadora dedicado al examen de las cartas batimétricas de 1922 y los registros portuarios de cabotaje entre Maracaibo, Encontrados y La Ceiba.',
      pullQuote: {
        text: 'El diálogo entre fuentes cartográficas y registros aduaneros revela la red económica que vertebró el occidente venezolano durante más de un siglo.',
        attribution: 'Comité Organizador del Coloquio Regional AHEZ',
      },
      sections: [
        {
          blockType: 'section',
          heading: 'Programa y participación',
          paragraphs: [
            'La jornada contará con tres ponencias magistrales y la exhibición comentada de cuatro láminas plegables restauradas recientemente en el laboratorio del AHEZ. Entrada libre hasta completar aforo.',
          ],
        },
      ],
      bodyParagraphs: [
        'Encuentro abierto al público universitario dedicado al examen de las cartas batimétricas de 1922.',
      ],
      sources: [
        {
          id: 'src-prn-col-1',
          sourceType: 'Fuente primaria',
          citation:
            'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo (1922). Mapoteca AHEZ.',
          archiveCode: 'AHEZ-PD-CAR-1922-007',
        },
      ],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: '2026-12-06T15:00:00.000Z',
    },
    {
      id: 'prn-expo-actas-diputacion-urdaneta',
      slug: 'exposicion-documental-actas-provinciales-museo-urdaneta',
      articleNumber: 'Exposición · Temporada II',
      type: 'Exposición Documental',
      edition: 'Muestra Temporal',
      date: '02 de diciembre de 2026',
      doiOrFolio: 'AHEZ-PRN-2026-016',
      title:
        'Inauguración de la muestra «Tintas de República: Actas Capitulares de Maracaibo 1831–1845»',
      subtitle:
        'Exhibición vitrinada de facsímiles, instrumentos de conservación preventiva y manuscritos originales en el Museo Histórico Rafael Urdaneta.',
      author: {
        name: 'Prensa Museo Rafael Urdaneta',
        role: 'Divulgación Museográfica',
        affiliation: 'Museo Histórico Rafael Urdaneta',
      },
      authorOrVenue: 'Museo Histórico Rafael Urdaneta · Galería Principal',
      readingTimeOrSchedule: 'Lun a Vie · 8:30 a. m. – 3:00 p. m.',
      tags: ['Exposición', 'Museo Urdaneta', 'Manuscritos', 'Siglo XIX', 'Patrimonio'],
      featuredImage: '/src/assets/images/inst_museo_urdaneta_1796330264348.jpg',
      featuredImageAlt:
        'Sala museográfica del Museo Histórico Rafael Urdaneta en Maracaibo con vitrinas iluminadas',
      featuredImageCaption:
        'Vista de la sala expositiva con control microclimático en el Museo Histórico Rafael Urdaneta.',
      relatedReferenceCode: 'AHEZ-AH-DPM-1835-003',
      summary:
        'La exposición presenta el proceso de estabilización de las actas provinciales tempranas del Zulia, acercando al público escolar e investigadores la materialidad del papel verjurado y las tintas ferrogálicas.',
      sections: [
        {
          blockType: 'section',
          heading: 'Visitas guiadas institucionales',
          paragraphs: [
            'Se ofrecen recorridos comentados para delegaciones académicas y cátedras de historia regional previa coordinación con la Sala de Lectura y Eventos.',
          ],
        },
      ],
      bodyParagraphs: [
        'La exposición presenta el proceso de estabilización de las actas provinciales tempranas del Zulia.',
      ],
      sources: [],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: '2026-12-02T11:30:00.000Z',
    },
    {
      id: 'prn-convocatoria-jornada-investigadores-2027',
      slug: 'convocatoria-boletin-investigaciones-archivo-historico-2027',
      articleNumber: 'Convocatoria · Ed. 2027',
      type: 'Convocatoria',
      edition: 'Prensa AHEZ · 2026',
      date: '20 de noviembre de 2026',
      doiOrFolio: 'AHEZ-PRN-2026-015',
      title:
        'Convocatoria abierta para envío de reseñas documentales y estudios hemerográficos primer trimestre 2027',
      subtitle:
        'El comité editorial recibe contribuciones basadas en fondos custodiados en el Acervo Histórico, Casa de la Capitulación y Museo Rafael Urdaneta.',
      author: {
        name: 'Sala de Lectura y Eventos',
        role: 'Coordinación Académica y Prensa',
        affiliation: 'Acervo Histórico del Estado Zulia',
      },
      authorOrVenue: 'Acervo Histórico del Estado Zulia · Casco Histórico',
      readingTimeOrSchedule: 'Cierre de recepción: 30 de enero de 2027',
      tags: ['Convocatoria', 'Investigadores', 'Publicaciones', 'Historia Regional'],
      featuredImage: '/src/assets/images/inst_acervo_historico_1796330263798.jpg',
      featuredImageAlt:
        'Edificio sede del Acervo Histórico del Estado Zulia en el casco central de Maracaibo',
      featuredImageCaption:
        'Sede institucional del Acervo Histórico del Estado Zulia, Av. Obispo Lazo, Maracaibo.',
      summary:
        'Invitamos a historiadores, archiveros, cronistas y tesistas universitarios a postular artículos originales sustentados en expedientes manuscritos, prensa decimonónica o bibliografía zuliana de nuestra red.',
      sections: [
        {
          blockType: 'section',
          heading: 'Lineamientos editoriales',
          paragraphs: [
            'Las propuestas deben citar las signaturas topográficas correspondientes y ajustarse a una extensión entre 1.500 y 3.000 palabras. El personal de sala brindará orientación bibliográfica previa.',
          ],
        },
      ],
      bodyParagraphs: [
        'Invitamos a historiadores y tesistas universitarios a postular artículos originales sustentados en nuestros fondos.',
      ],
      sources: [],
      status: 'Publicado',
      isFeatured: false,
      updatedAt: '2026-11-20T14:00:00.000Z',
    },
  ];
}

export function createJournalistRole(): AdminRoleDefinition {
  return {
    id: 'role-periodistas',
    name: 'Periodistas',
    description:
      'Redacción, edición por bloques, publicación y difusión por correo de noticias de prensa, comunicados y agenda de eventos del Acervo Histórico.',
    isSystemDefault: true,
    institutionScope: 'assigned',
    permissions: {
      dashboard: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      reservations: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      guidedTours: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      loans: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      inventory: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      gazettes: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      scientificArticles: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      reports: { view: true, createEdit: false, approveManage: false, exportDelete: true },
      heritageReports: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      blog: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      press: { view: true, createEdit: true, approveManage: true, exportDelete: true },
      users: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      templates: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      config: { view: false, createEdit: false, approveManage: false, exportDelete: false },
    },
  };
}

export function createSeedRoles(): AdminRoleDefinition[] {
  return [
    createSuperAdminRole(),
    {
      id: 'role-admin-general',
      name: 'Administrador General',
      description: 'Control integral del sistema, configuración general, seguridad, personal y aprobación de fondos.',
      isSystemDefault: true,
      institutionScope: 'all',
      permissions: createFullAccessPermissions(),
    },
    {
      id: 'role-archivologo-jefe',
      name: 'Archivólogo Jefe',
      description: 'Supervisión de reservaciones, entrega de legajos primarios en sala y emisión de informes de conservación.',
      isSystemDefault: true,
      institutionScope: 'assigned',
      permissions: {
        dashboard: { view: true, createEdit: false, approveManage: true, exportDelete: true },
        reservations: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        guidedTours: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        loans: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        inventory: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        gazettes: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        scientificArticles: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        reports: { view: true, createEdit: true, approveManage: true, exportDelete: true },
        heritageReports: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        blog: { view: true, createEdit: true, approveManage: false, exportDelete: false },
        press: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        users: { view: true, createEdit: true, approveManage: false, exportDelete: false },
        templates: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        config: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      },
    },
    {
      id: 'role-bibliotecologo',
      name: 'Bibliotecólogo de Sala',
      description: 'Atención diaria de Sala de Lectura, verificación de turnos y registro de préstamos y devoluciones.',
      isSystemDefault: true,
      institutionScope: 'assigned',
      permissions: {
        dashboard: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reservations: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        guidedTours: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        loans: { view: true, createEdit: true, approveManage: true, exportDelete: false },
        inventory: { view: true, createEdit: true, approveManage: false, exportDelete: false },
        gazettes: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        scientificArticles: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reports: { view: true, createEdit: false, approveManage: false, exportDelete: true },
        heritageReports: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        blog: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        press: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        users: { view: true, createEdit: true, approveManage: false, exportDelete: false },
        templates: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        config: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      },
    },
    {
      id: 'role-editor-blog',
      name: 'Editor del Blog',
      description: 'Redacción, revisión científica, etiquetado, fuentes y publicación de artículos en el Blog.',
      isSystemDefault: true,
      institutionScope: 'assigned',
      permissions: {
        dashboard: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reservations: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        guidedTours: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        loans: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        inventory: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        gazettes: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        scientificArticles: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reports: { view: true, createEdit: false, approveManage: false, exportDelete: true },
        heritageReports: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        blog: { view: true, createEdit: true, approveManage: true, exportDelete: true },
        press: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        users: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        templates: { view: false, createEdit: false, approveManage: false, exportDelete: false },
        config: { view: false, createEdit: false, approveManage: false, exportDelete: false },
      },
    },
    createJournalistRole(),
    {
      id: 'role-auditor',
      name: 'Consultor / Auditor',
      description: 'Acceso de solo lectura a métricas de gestión, reportes e indicadores estadísticos sin capacidad de edición.',
      isSystemDefault: true,
      institutionScope: 'assigned',
      permissions: {
        dashboard: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reservations: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        guidedTours: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        loans: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        inventory: { view: true, createEdit: false, approveManage: false, exportDelete: true },
        gazettes: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        scientificArticles: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        reports: { view: true, createEdit: false, approveManage: false, exportDelete: true },
        heritageReports: { view: true, createEdit: false, approveManage: false, exportDelete: true },
        blog: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        press: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        users: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        templates: { view: true, createEdit: false, approveManage: false, exportDelete: false },
        config: { view: true, createEdit: false, approveManage: false, exportDelete: false },
      },
    },
  ];
}

export function createSeedStaffAccounts(): StaffAccount[] {
  return [
    createEdgarSuperAdminAccount(),
    {
      id: 'stf-1',
      staffCode: 'STF-AHEZ-2026-0001',
      fullName: 'MSc. Rafael Ángel Bracho',
      cedula: 'V-11.204.881',
      email: 'r.bracho@acervohistoricozulia.gob.ve',
      department: 'Dirección de Archivo y Paleografía',
      institution: ALL_INSTITUTIONS_VALUE,
      roleId: 'role-admin-general',
      status: 'Activo',
      lastActiveAt: '2026-12-02T08:15:00.000Z',
    },
    {
      id: 'stf-2',
      staffCode: 'STF-AH-2026-0001',
      fullName: 'Lic. Sofía Urdaneta Morales',
      cedula: 'V-15.890.312',
      email: 's.urdaneta@acervohistoricozulia.gob.ve',
      department: 'Coordinación de Hemeroteca Histórica',
      institution: 'Acervo Histórico',
      roleId: 'role-editor-blog',
      status: 'Activo',
      lastActiveAt: '2026-12-01T16:40:00.000Z',
    },
    {
      id: 'stf-3',
      staffCode: 'STF-CC-2026-0001',
      fullName: 'Ing. Teresa Mavárez Villasmil',
      cedula: 'V-17.445.009',
      email: 't.mavarez@acervohistoricozulia.gob.ve',
      department: 'Unidad de Preservación y Conservación',
      institution: 'Casa de la Capitulación',
      roleId: 'role-archivologo-jefe',
      status: 'Activo',
      lastActiveAt: '2026-12-01T15:12:00.000Z',
    },
    {
      id: 'stf-4',
      staffCode: 'STF-MHRU-2026-0001',
      fullName: 'Lcdo. Alberto Pirela Zambrano',
      cedula: 'V-20.118.674',
      email: 'a.pirela@acervohistoricozulia.gob.ve',
      department: 'Sala de Lectura e Investigadores',
      institution: 'Museo Histórico Rafael Urdaneta',
      roleId: 'role-bibliotecologo',
      status: 'Activo',
      lastActiveAt: '2026-12-02T08:02:00.000Z',
    },
  ];
}

export function createSeedInventory(): InventoryRecord[] {
  const updatedAt = '2026-12-01T10:00:00.000Z';
  return [
    {
      id: 'inv-seed-01',
      registroId: 'INV-AH-2026-0001',
      registrationDate: '2026-10-08',
      analyst: 'MSc. Rafael Ángel Bracho',
      recordClass: 'Documento',
      institution: 'Acervo Histórico',
      subFondo: 'Archivo Histórico',
      title: 'Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845)',
      subtitle: 'Sesiones ordinarias, rentas locales, caminos cantonales y escuelas públicas',
      edition: 'Manuscrito único original',
      collection: '',
      tome: 'Tomo I',
      volume: 'Vol. 03',
      copiesCount: 1,
      authors: 'Diputación Provincial de Maracaibo',
      analyticalSummary:
        'Volumen manuscrito de 214 folios útiles en tinta ferrogálica sobre papel verjurado europeo. Registra ordenanzas fiscales tempranas, designación de preceptores de primeras letras y obras de infraestructura cantonal entre 1831 y 1845.',
      contentTags: ['Diputación Provincial', 'Siglo XIX', 'Actas Capitulares', 'Hacienda Local', 'Maracaibo'],
      publisher: 'Secretaría de la Diputación Provincial',
      publicationDate: '1831–1845',
      language: 'Español',
      topographicSignature: 'AHEZ-AH-DPM-1835-003',
      isbn: '',
      issn: '',
      location: 'Bóveda Climatizada A · Estante 01 · Anaquel 02',
      conservationState: 'Estable — Consulta supervisada',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
      observations: 'Consulta exclusivamente supervisada en cuna de conservación a 110° con uso obligatorio de guantes de nitrilo.',
      updatedAt,
    },
    {
      id: 'inv-seed-02',
      registroId: 'INV-AH-2026-0002',
      registrationDate: '2026-10-12',
      analyst: 'Ing. Teresa Mavárez Villasmil',
      recordClass: 'Revista',
      institution: 'Acervo Histórico',
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N° 514',
      subtitle: 'Obras portuarias, instrucción pública y administración civil en Maracaibo',
      edition: 'Edición Oficial Ordinaria',
      collection: '',
      tome: 'Año XXVI',
      volume: 'N.º 514',
      copiesCount: 2,
      authors: 'Secretaría General de Gobierno del Estado Zulia',
      analyticalSummary:
        'Ejemplar impreso de 16 páginas foliadas que compila resoluciones ejecutivas sobre el mantenimiento del muelle de Maracaibo, alumbrado público urbano y partidas para escuelas primarias de distrito.',
      contentTags: ['Gaceta Oficial', 'Muelle de Maracaibo', 'Instrucción Pública', 'Siglo XIX'],
      publisher: 'Imprenta del Estado Zulia',
      publicationDate: '1898-05-14',
      language: 'Español',
      topographicSignature: 'AHEZ-GOZ-1898-0514',
      isbn: '',
      issn: '1316-0514',
      location: 'Hemeroteca Central · Estante 04 · Caja Neutro 12',
      conservationState: 'Digitalizado',
      accessibility: 'Consulta libre',
      imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
      observations: 'Ejemplar estabilizado en guarda libre de ácido; cuenta con facsímil digital calibrado.',
      updatedAt,
    },
    {
      id: 'inv-seed-03',
      registroId: 'INV-AH-2026-0003',
      registrationDate: '2026-10-15',
      analyst: 'Lic. Sofía Urdaneta Morales',
      recordClass: 'Revista',
      institution: 'Acervo Histórico',
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842',
      subtitle: 'Reglamento de Navegación Lacustre y Capitanía de Puerto',
      edition: '1.ª Edición Oficial',
      collection: '',
      tome: 'Año XXXI',
      volume: 'N.º 842',
      copiesCount: 2,
      authors: 'Ejecutivo del Estado Zulia',
      analyticalSummary:
        'Normativa regional sobre cabotaje lacustre, derechos de atraque, matrícula de vapores mercantes y señalización de la barra de Maracaibo.',
      contentTags: ['Navegación Lacustre', 'Lago de Maracaibo', 'Aduana', 'Reglamentación'],
      publisher: 'Imprenta del Estado',
      publicationDate: '1904-03-18',
      language: 'Español',
      topographicSignature: 'AHEZ-GOZ-1904-0842',
      isbn: '',
      issn: '1316-0842',
      location: 'Hemeroteca Central · Estante 05 · Tomo Anual 1904',
      conservationState: 'Digitalizado',
      accessibility: 'Consulta libre',
      imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
      observations: 'Digitalizado íntegramente. Encuadernación en media piel en buen estado.',
      updatedAt,
    },
    {
      id: 'inv-seed-04',
      registroId: 'INV-CC-2026-0004',
      registrationDate: '2026-10-18',
      analyst: 'Lcdo. Alberto Pirela Zambrano',
      recordClass: 'Libro',
      institution: 'Casa de la Capitulación',
      subFondo: 'Biblioteca de Temas Zulianos',
      title: 'Resumen de la Historia de Venezuela',
      subtitle: 'Edición de referencia zuliana desde el período indígena hasta 1830',
      edition: '2.ª Edición de Curazao / Referencia Zuliana',
      collection: 'Colección Clásicos de la Historiografía Zuliana',
      tome: 'Tomos I–III',
      volume: 'Vol. 14',
      copiesCount: 3,
      authors: 'Rafael María Baralt; Ramón Díaz',
      analyticalSummary:
        'Obra clásica de la historiografía venezolana redactada por Rafael María Baralt que examina las instituciones coloniales, la emancipación y la organización temprana de la República.',
      contentTags: ['Historiografía', 'Rafael María Baralt', 'Zulia', 'Independencia'],
      publisher: 'Imprenta de A. Bethencourt e Hijos',
      publicationDate: '1887',
      language: 'Español',
      topographicSignature: 'AHEZ-BTZ-0014-BAR',
      isbn: '978-980-232-014-1',
      issn: '',
      location: 'Biblioteca Zuliana · Sala B · Estante 02 · Anaquel 01',
      conservationState: 'Óptimo',
      accessibility: 'Consulta libre',
      imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
      observations: 'Un ejemplar destinado a exhibición vitrina y dos ejemplares disponibles para consulta en sala.',
      updatedAt,
    },
    {
      id: 'inv-seed-05',
      registroId: 'INV-MHRU-2026-0005',
      registrationDate: '2026-10-21',
      analyst: 'Lcdo. Alberto Pirela Zambrano',
      recordClass: 'Libro',
      institution: 'Museo Histórico Rafael Urdaneta',
      subFondo: 'Biblioteca de Temas Zulianos',
      title: 'Historia del Estado Zulia',
      subtitle: 'Compendio cronológico e institucional regional (Tomos I al IV)',
      edition: '1.ª Edición Maracaibo',
      collection: 'Colección Historia Regional del Zulia',
      tome: 'Tomos I–IV',
      volume: 'Serie Completa',
      copiesCount: 4,
      authors: 'Juan Besson',
      analyticalSummary:
        'Investigación monumental sobre el desarrollo histórico del Zulia desde las comunidades originarias de la cuenca hasta la consolidación urbana y petrolera de mediados del siglo XX.',
      contentTags: ['Historia Regional', 'Juan Besson', 'Maracaibo', 'Petróleo', 'Cultura Zuliana'],
      publisher: 'Editorial Hermanos Belloso Rossell',
      publicationDate: '1943–1951',
      language: 'Español',
      topographicSignature: 'AHEZ-BTZ-0108-BES',
      isbn: '978-980-232-108-7',
      issn: '',
      location: 'Biblioteca Zuliana · Sala B · Estante 03 · Anaquel 04',
      conservationState: 'Óptimo',
      accessibility: 'Consulta libre',
      imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
      observations: 'Encuadernación holandesa en excelente estado de conservación.',
      updatedAt,
    },
    {
      id: 'inv-seed-06',
      registroId: 'INV-AH-2026-0006',
      registrationDate: '2026-10-25',
      analyst: 'Lic. Sofía Urdaneta Morales',
      recordClass: 'Revista',
      institution: 'Acervo Histórico',
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      title: 'Diario El Fonógrafo — Edición Matutina de Maracaibo',
      subtitle: 'Crónicas urbanas, movimiento portuario y correspondencia andina',
      edition: 'Año XX · N.º 1024',
      collection: '',
      tome: 'Tomo 1898-II',
      volume: 'Vol. XX',
      copiesCount: 1,
      authors: 'Eduardo López Rivas (Director)',
      analyticalSummary:
        'Prensa diaria marabina de circulación regional con cobertura sobre alumbrado público, acueducto, vapores en el puerto y avisos literarios.',
      contentTags: ['Prensa Histórica', 'El Fonógrafo', 'Eduardo López Rivas', 'Hemerografía'],
      publisher: 'Imprenta Americana',
      publicationDate: '1898-10-24',
      language: 'Español',
      topographicSignature: 'AHEZ-HEM-FON-1898-1024',
      isbn: '',
      issn: '1315-1898',
      location: 'Hemeroteca Histórica · Estante Horizontal 02 · Bandeja 05',
      conservationState: 'Delicado — Requiere estabilización',
      accessibility: 'Solo reproducción digital',
      imageUrl: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
      observations: 'Papel prensa de gran formato con fragilidad en pliegues; priorizar lectura en copia digital.',
      updatedAt,
    },
    {
      id: 'inv-seed-07',
      registroId: 'INV-AH-2026-0007',
      registrationDate: '2026-10-28',
      analyst: 'Lic. Sofía Urdaneta Morales',
      recordClass: 'Revista',
      institution: 'Acervo Histórico',
      subFondo: 'Preservación y Digitalización',
      title: 'Diario Panorama — Edición Inaugural',
      subtitle: 'Crónica regional del Zulia, comercio agropecuario y prensa nacional',
      edition: 'Año I · N.º 1',
      collection: '',
      tome: 'Tomo I (1914)',
      volume: 'Edición Facsimilar y Digital',
      copiesCount: 2,
      authors: 'Ramón Villasmil y colaboradores',
      analyticalSummary:
        'Primer número fundacional del diario Panorama editado en Maracaibo en 1914, con boletín agrícola, crónicas municipales y noticias internacionales.',
      contentTags: ['Prensa Zuliana', 'Panorama', 'Periodismo', '1914'],
      publisher: 'Talleres Gráficos Panorama',
      publicationDate: '1914-12-01',
      language: 'Español',
      topographicSignature: 'AHEZ-HEM-PAN-1914-0001',
      isbn: '',
      issn: '1315-1914',
      location: 'Unidad de Preservación Digital · Estante 01 · Caja 02',
      conservationState: 'Digitalizado',
      accessibility: 'Consulta libre',
      imageUrl: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
      observations: 'Ejemplar capturado en alta resolución a 600 DPI.',
      updatedAt,
    },
    {
      id: 'inv-seed-08',
      registroId: 'INV-CC-2026-0008',
      registrationDate: '2026-11-02',
      analyst: 'Ing. Teresa Mavárez Villasmil',
      recordClass: 'Mapa',
      institution: 'Casa de la Capitulación',
      subFondo: 'Preservación y Digitalización',
      title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
      subtitle: 'Sondajes batimétricos, rutas de vapores y dinámica fluvial del Catatumbo',
      edition: '1.ª Edición Técnica',
      collection: '',
      tome: 'Único',
      volume: '78 pp. + 4 láminas plegables',
      copiesCount: 2,
      authors: 'Comisión Técnica de Ingenieros del Zulia',
      analyticalSummary:
        'Estudio hidrográfico con cuatro cartas desplegables que detallan profundidades entre Punta de Palmas y San Carlos, así como el circuito fluvial de Encontrados y La Ceiba.',
      contentTags: ['Cartografía', 'Hidrografía', 'Lago de Maracaibo', 'Catatumbo', 'Ingeniería'],
      publisher: 'Tipografía Panorama · Maracaibo',
      publicationDate: '1922',
      language: 'Español',
      topographicSignature: 'AHEZ-PD-CAR-1922-007',
      isbn: '',
      issn: '',
      location: 'Mapoteca Climatizada · Planera 03 · Gaveta 02',
      conservationState: 'Estable — Consulta supervisada',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
      observations: 'Láminas desplegables reforzadas con papel japonés en bisagras.',
      updatedAt,
    },
    {
      id: 'inv-seed-09',
      registroId: 'INV-CC-2026-0009',
      registrationDate: '2026-11-06',
      analyst: 'MSc. Rafael Ángel Bracho',
      recordClass: 'Documento',
      institution: 'Casa de la Capitulación',
      subFondo: 'Archivo Histórico',
      title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
      subtitle: 'Oficios a jefaturas civiles de distrito, aduanas y juntas de instrucción',
      edition: 'Manuscrito único',
      collection: '',
      tome: 'Libro Copiador 1869',
      volume: '180 folios',
      copiesCount: 1,
      authors: 'Secretaría General del Estado Soberano del Zulia',
      analyticalSummary:
        'Registro diario de comunicaciones administrativas enviadas a autoridades locales de Perijá, Colón, Bolívar y Maracaibo sobre escuelas públicas y rentas.',
      contentTags: ['Correspondencia Oficial', 'Estado Soberano del Zulia', '1869', 'Manuscritos'],
      publisher: 'Secretaría General de Gobierno',
      publicationDate: '1869',
      language: 'Español',
      topographicSignature: 'AHEZ-AH-SEC-1869-019',
      isbn: '',
      issn: '',
      location: 'Bóveda Climatizada A · Estante 02 · Anaquel 01',
      conservationState: 'Estable — Consulta supervisada',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
      observations: 'Encuadernado en pergamino; lectura autorizada solo con guantes.',
      updatedAt,
    },
    {
      id: 'inv-seed-10',
      registroId: 'INV-MHRU-2026-0010',
      registrationDate: '2026-11-10',
      analyst: 'Ing. Teresa Mavárez Villasmil',
      recordClass: 'Documento',
      institution: 'Museo Histórico Rafael Urdaneta',
      subFondo: 'Archivo Histórico',
      title: 'Expediente sobre el Hospital de Chiquinquirá y Juntas de Beneficencia',
      subtitle: 'Cuentas de botica, donaciones vecinales y reglamentos sanitarios',
      edition: 'Expediente original',
      collection: '',
      tome: 'Legajo 42',
      volume: '64 folios',
      copiesCount: 1,
      authors: 'Junta Administradora de Beneficencia de Maracaibo',
      analyticalSummary:
        'Documentación contable y asistencial sobre el funcionamiento de la sala de clínica y dispensario gratuito del Hospital de Chiquinquirá en 1884.',
      contentTags: ['Salud Pública', 'Hospital de Chiquinquirá', 'Beneficencia', '1884'],
      publisher: 'Junta de Beneficencia de Maracaibo',
      publicationDate: '1884',
      language: 'Español',
      topographicSignature: 'AHEZ-AH-BEN-1884-042',
      isbn: '',
      issn: '',
      location: 'Bóveda Climatizada A · Estante 03 · Caja ISO 18916-08',
      conservationState: 'Digitalizado',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
      observations: 'Desacidificación preventiva ejecutada en octubre 2026; digitalizado completo.',
      updatedAt,
    },
    {
      id: 'inv-seed-11',
      registroId: 'INV-MHRU-2026-0011',
      registrationDate: '2026-11-15',
      analyst: 'Lcdo. Alberto Pirela Zambrano',
      recordClass: 'Libro',
      institution: 'Museo Histórico Rafael Urdaneta',
      subFondo: 'Biblioteca de Temas Zulianos',
      title: 'Anales de la Instalación de la Universidad del Zulia',
      subtitle: 'Discursos inaugurales, cátedras fundacionales y estatutos académicos',
      edition: 'Edición Conmemorativa',
      collection: 'Colección Historia Universitaria',
      tome: 'Único',
      volume: '94 páginas',
      copiesCount: 2,
      authors: 'Rectorado y Consejo Universitario de LUZ; Francisco Ochoa',
      analyticalSummary:
        'Memoria solemne de la instalación de la Universidad del Zulia el 11 de septiembre de 1891 en el antiguo Colegio Federal de Primera Categoría.',
      contentTags: ['Universidad del Zulia', 'Educación Superior', '1891', 'Francisco Ochoa'],
      publisher: 'Imprenta Americana',
      publicationDate: '1891-09-11',
      language: 'Español',
      topographicSignature: 'AHEZ-BTZ-0049-LUZ',
      isbn: '',
      issn: '',
      location: 'Biblioteca Zuliana · Sala B · Estante 01 · Vitrina Especial',
      conservationState: 'Digitalizado',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
      observations: 'Papel de algodón con leve tostado en bordes; copia digital disponible.',
      updatedAt,
    },
    {
      id: 'inv-seed-12',
      registroId: 'INV-AH-2026-0012',
      registrationDate: '2026-11-20',
      analyst: 'Lic. Sofía Urdaneta Morales',
      recordClass: 'Revista',
      institution: 'Acervo Histórico',
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
      subtitle: 'Exportaciones aduaneras de café y cacao, goletas e instrucción pública',
      edition: 'N.º 47',
      collection: '',
      tome: 'Tomo 1856',
      volume: '4 páginas',
      copiesCount: 1,
      authors: 'Imprenta de Maracaibo',
      analyticalSummary:
        'Hoja mercantil semanal con registros de cabotaje, exportaciones por la Aduana de Maracaibo y ensayos cívicos de mediados del siglo XIX.',
      contentTags: ['Prensa Mercantil', 'Aduana', 'Café y Cacao', '1856'],
      publisher: 'Imprenta de Maracaibo',
      publicationDate: '1856-07-12',
      language: 'Español',
      topographicSignature: 'AHEZ-HEM-POS-1856-0047',
      isbn: '',
      issn: '',
      location: 'Hemeroteca Histórica · Estante 01 · Carpeta Neutra 04',
      conservationState: 'Estable — Consulta supervisada',
      accessibility: 'Consulta limitada',
      imageUrl: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
      observations: 'Papel verjurado estable; consulta bajo supervisión directa.',
      updatedAt,
    },
  ];
}

export function createSeedMessageTemplates(): MessageTemplate[] {
  const updatedAt = '2026-12-21T10:00:00.000Z';
  return [
    {
      id: 'tpl-email-confirmacion',
      name: 'Confirmación de turno en Sala',
      channel: 'email',
      subject: 'Confirmación de su cita en {sede} · Código {codigo}',
      description: 'Se envía cuando el administrador confirma una reservación pendiente.',
      body: `Estimado(a) {primer_nombre},

Nos complace confirmar que su solicitud de consulta en {sede} ha sido aprobada y nuestro equipo ya se encuentra preparando el material reservado para recibirle.

Detalles de su cita:
• Código: {codigo}
• Fecha: {fecha}
• Hora: {hora}
• Tema: {tema}

Documentos reservados:
{documentos}

Recuerde presentar su documento de identidad vigente y traer lápiz de grafito para sus anotaciones.

¡Será un gusto abrirle las puertas de nuestra memoria documental!`,
      updatedAt,
    },
    {
      id: 'tpl-email-recordatorio',
      name: 'Recordatorio de visita',
      channel: 'email',
      subject: 'Recordatorio de su visita a {sede} · {fecha}',
      description: 'Recordatorio breve antes de la fecha programada de consulta.',
      body: `Hola {primer_nombre},

Le recordamos que tiene un turno reservado en {sede} para consultar el material solicitado:

• Código: {codigo}
• Fecha: {fecha}
• Hora: {hora}

Documentos preparados:
{documentos}

Si necesita reprogramar su cita o ajustar el listado de documentos, responda a este correo indicando su código {codigo}.

Le esperamos con mucho gusto.`,
      updatedAt,
    },
    {
      id: 'tpl-email-agradecimiento',
      name: 'Agradecimiento post-visita',
      channel: 'email',
      subject: 'Gracias por visitar {sede} · Código {codigo}',
      description: 'Cierre cercano tras completar la consulta, con invitación sutil a compartir.',
      body: `Estimado(a) {primer_nombre},

¡Gracias por visitarnos y permitirnos acompañarle en su investigación sobre «{tema}»!

En el {institucion} estamos poniendo un esfuerzo sincero por brindar una atención cercana, ágil y digna de nuestro patrimonio. Si su experiencia fue positiva, nos encantaría y ayudaría mucho que compartiera unas palabras o una fotografía en sus redes sociales para que más personas descubran que este archivo está vivo y abierto para todos.

Las puertas de nuestra Sala de Lectura siempre estarán abiertas para usted.`,
      updatedAt,
    },
    {
      id: 'tpl-wa-confirmacion',
      name: 'Confirmación de turno',
      channel: 'whatsapp',
      description: 'Mensaje rápido de confirmación por WhatsApp.',
      body: `Hola {primer_nombre} 👋 Le escribimos de *{sede}* para confirmar su reservación *{codigo}* ✅

📅 Fecha: {fecha}
⏰ Hora: {hora}
📚 Documentos:
{documentos}

Recuerde presentar su documento de identidad vigente y traer lápiz de grafito. ¡Será un gusto recibirle!`,
      updatedAt,
    },
    {
      id: 'tpl-wa-recordatorio',
      name: 'Recordatorio de cita',
      channel: 'whatsapp',
      description: 'Aviso amistoso previo a la visita programada.',
      body: `Hola {primer_nombre} 😊 Le recordamos su turno en *{sede}* ({codigo}):

📅 {fecha} a las {hora}

Ya tenemos sus materiales previstos para consulta. Si necesita reprogramar, avísenos por este medio. ¡Le esperamos!`,
      updatedAt,
    },
    {
      id: 'tpl-wa-agradecimiento',
      name: 'Agradecimiento post-visita',
      channel: 'whatsapp',
      description: 'Mensaje cordial al finalizar la visita con invitación sutil a compartir.',
      body: `Hola {primer_nombre}, muchas gracias por visitar *{sede}* hoy 🙏✨

Estamos esforzándonos cada día por ofrecerle el mejor servicio. Si disfrutó la atención y nuestra plataforma, nos encantaría y ayudaría mucho que compartiera su experiencia en sus redes sociales. ¡Hasta una próxima investigación!`,
      updatedAt,
    },
    {
      id: 'tpl-email-visita-confirmacion',
      name: 'Visita guiada: Confirmación',
      channel: 'email',
      subject: 'Confirmación de visita guiada en {sede} · Código {codigo}',
      description: 'Confirmación para grupos escolares o turistas con visita guiada reservada.',
      body: `Estimado(a) {primer_nombre},

Nos complace confirmar su visita guiada en {sede}. Será un honor recibirles para recorrer nuestras instalaciones y compartir la historia viva del Estado Zulia.

Detalles de su recorrido:
• Código: {codigo}
• Fecha: {fecha}
• Hora: {hora}
• Grupo / Motivo: {tema}

Recomendaciones para el recorrido:
• Llegar 10 minutos antes de la hora pautada.
• Mantener el grupo acompañado durante el recorrido por las salas históricas.
• Evitar el uso de flash fotográfico ante documentos y piezas patrimoniales.

¡Les esperamos con mucho entusiasmo!`,
      updatedAt,
    },
    {
      id: 'tpl-email-visita-agradecimiento',
      name: 'Visita guiada: Agradecimiento',
      channel: 'email',
      subject: '¡Gracias por visitar {sede}! · Código {codigo}',
      description: 'Agradecimiento luego de completar una visita guiada escolar o turística.',
      body: `Estimado(a) {primer_nombre},

Muchas gracias por acompañarnos en la visita guiada a {sede} junto a su grupo («{tema}»).

Esperamos que el recorrido haya sido enriquecedor e inspirador. Las puertas del {institucion} permanecen siempre abiertas para nuevas actividades educativas, culturales y de investigación.

Si desea compartir fotografías o un comentario en sus redes sociales, nos ayudará enormemente a que más instituciones y visitantes descubran nuestro patrimonio.`,
      updatedAt,
    },
    {
      id: 'tpl-wa-visita-confirmacion',
      name: 'Visita guiada: Confirmación',
      channel: 'whatsapp',
      description: 'Confirmación rápida por WhatsApp para visitas guiadas.',
      body: `Hola {primer_nombre} 👋 Le escribimos de *{sede}* para confirmar su *visita guiada* (*{codigo}*) ✅

📅 Fecha: {fecha}
⏰ Hora: {hora}
👥 Grupo / Motivo: {tema}

Recomendación: llegar 10 minutos antes y evitar flash fotográfico. ¡Será un gusto recibirles!`,
      updatedAt,
    },
    {
      id: 'tpl-wa-visita-agradecimiento',
      name: 'Visita guiada: Agradecimiento',
      channel: 'whatsapp',
      description: 'Agradecimiento por WhatsApp tras concluir el recorrido guiado.',
      body: `Hola {primer_nombre}, muchas gracias por su visita guiada a *{sede}* hoy 🏛️✨

Esperamos que hayan disfrutado mucho el recorrido con *{tema}*. ¡Las puertas del {institucion} siempre están abiertas para ustedes!`,
      updatedAt,
    },
  ];
}

