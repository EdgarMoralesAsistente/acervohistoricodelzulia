import type {
  ArchivalDocument,
  ArchiveNetworkMember,
  BulletinEntry,
  BulletinItemType,
  CollectionFund,
  ConsultationStep,
  FeaturedPiece,
  InstitutionInfo,
  InstitutionalBranch,
  InstitutionalMetric,
} from '../types/archive';

export const INSTITUTION_INFO: InstitutionInfo = {
  name: 'Acervo Histórico del Estado Zulia',
  subtitle: 'Patrimonio y Memoria Documental',
  city: 'Maracaibo, Estado Zulia, Venezuela',
  address: 'Casco Histórico de Maracaibo, Av. 4 (Obispo Lazo) con Calle 95 (Venezuela)',
  hours: 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.',
  email: 'investigacion@acervohistoricozulia.gob.ve',
  phone: '+58 (261) 722-0418',
  readingRoomCapacity: 'Atención presencial previa solicitud de turno y consulta de inventario',
};

export const HERO_MEDIA = {
  imageUrl: '/src/assets/images/hero_zulia_archive_1796148182074.jpg',
  imageAlt:
    'Sala de lectura e investigación del Acervo Histórico del Estado Zulia con estanterías documentales y mobiliario de conservación',
  caption:
    'Sala Principal de Investigadores y bóveda climatizada de resguardo documental en Maracaibo.',
};

export const DEFAULT_INSTITUTIONS: string[] = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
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

export const INSTITUTIONAL_BRANCHES: InstitutionalBranch[] = [
  {
    id: 'acervo-historico',
    indexLabel: '01',
    roleLabel: 'Sede Rectora · Casco Histórico',
    name: 'Acervo Histórico',
    description:
      'Archivo general y centro de preservación del Estado Zulia. Resguarda series ejecutivas, Gacetas Oficiales, hemeroteca histórica decimonónica y laboratorio de restauración.',
    servicesHeading: 'Fondos y servicios',
    services: [
      'Archivo Histórico Provincial y Republicano',
      'Hemeroteca y Gacetas Oficiales',
      'Sala de Lectura y Paleografía',
    ],
    imageUrl: '/src/assets/images/inst_acervo_historico_1796330263798.jpg',
    imageAlt: 'Fachada institucional del Acervo Histórico del Estado Zulia en Maracaibo',
    actionLabel: 'Consultar fondos de esta sede',
    targetSectionId: 'catalogo',
  },
  {
    id: 'casa-capitulacion',
    indexLabel: '02',
    roleLabel: 'Patrimonio Histórico · Plaza Bolívar',
    name: 'Casa de la Capitulación',
    description:
      'Monumento Histórico Nacional donde se suscribió la Capitulación de Maracaibo en 1823. Alberga la Biblioteca de Temas Zulianos y mapoteca lacustre.',
    servicesHeading: 'Fondos y servicios',
    services: [
      'Biblioteca de Temas Zulianos',
      'Mapoteca e Hidrografía del Lago',
      'Sala de Conferencias y Coloquios',
    ],
    imageUrl: '/src/assets/images/inst_casa_capitulacion_1796330264539.jpg',
    imageAlt: 'Casa de la Capitulación en el centro histórico de Maracaibo',
    actionLabel: 'Consultar fondos de esta sede',
    targetSectionId: 'catalogo',
  },
  {
    id: 'museo-urdaneta',
    indexLabel: '03',
    roleLabel: 'Archivo y Museo · Cerro El Zamuro',
    name: 'Museo Histórico Rafael Urdaneta',
    description:
      'Institución dedicada a la memoria bolivariana y del General en Jefe Rafael Urdaneta, con colecciones epistolares, expedientes de beneficencia y exhibiciones permanentes.',
    servicesHeading: 'Fondos y servicios',
    services: [
      'Colección Epistolar y Militar',
      'Expedientes de Beneficencia y Educación',
      'Visitas Guiadas e Investigación Académica',
    ],
    imageUrl: '/src/assets/images/inst_museo_urdaneta_1796330264348.jpg',
    imageAlt: 'Sala museográfica del Museo Histórico Rafael Urdaneta en Maracaibo',
    actionLabel: 'Consultar fondos de esta sede',
    targetSectionId: 'catalogo',
  },
];

export const INSTITUTIONAL_METRICS: InstitutionalMetric[] = [
  {
    id: 'metric-chronology',
    value: '1831–2026',
    label: 'Cobertura cronológica',
    detail: 'Actas provinciales, decretos republicanos y series administrativas continuas del Zulia.',
  },
  {
    id: 'metric-gazettes',
    value: '62.000+',
    label: 'Registros en Gacetas Oficiales',
    detail: 'Decretos nacionales y registros de naturalización indexados para búsqueda inmediata.',
  },
  {
    id: 'metric-preservation',
    value: 'ISO 18916',
    label: 'Estándar de preservación',
    detail: 'Resguardo en bóveda climatizada, papel neutro libre de ácido y digitalización cenital.',
  },
  {
    id: 'metric-access',
    value: '3 Sedes',
    label: 'Red de atención presencial',
    detail: 'Acceso gratuito en Maracaibo previa reserva de turno en línea en Sala de Lectura.',
  },
];

export const COLLECTION_FUNDS: CollectionFund[] = [
  {
    id: 'archivo-historico',
    title: 'Archivo Histórico del Zulia',
    fundLabel: 'Fondo 01 · Documentación Primaria',
    chronology: '1831–1960',
    volumeEstimate: '4.800+ legajos',
    description:
      'Documentación manuscrita e institucional generada por la Diputación Provincial, Secretaría General de Gobierno, jefaturas civiles y juntas de beneficencia.',
    highlights: [
      'Actas de la Diputación Provincial de Maracaibo',
      'Copiadores de correspondencia oficial del Ejecutivo',
      'Expedientes de salud pública y obras cantonales',
    ],
    defaultCategory: 'Manuscritos',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
    imageAlt: 'Manuscritos originales encuadernados del Archivo Histórico del Zulia',
  },
  {
    id: 'biblioteca-zuliana',
    title: 'Biblioteca de Temas Zulianos',
    fundLabel: 'Fondo 02 · Bibliografía Regional',
    chronology: '1850–Presente',
    volumeEstimate: '11.200+ volúmenes',
    description:
      'Colección bibliográfica especializada en historiografía, geografía, literatura, derecho e historia universitaria de la cuenca del Lago de Maracaibo.',
    highlights: [
      'Obras clásicas de Rafael María Baralt y Juan Besson',
      'Anales fundacionales de la Universidad del Zulia',
      'Monografías municipales, crónicas y folletería zuliana',
    ],
    defaultCategory: 'Libros Zulianos',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
    imageAlt: 'Estantería patrimonial de la Biblioteca de Temas Zulianos',
  },
  {
    id: 'hemeroteca-gacetas',
    title: 'Hemeroteca y Gacetas Oficiales',
    fundLabel: 'Fondo 03 · Prensa y Legislación',
    chronology: '1856–1980',
    volumeEstimate: '62.600+ asientos',
    description:
      'Colecciones seriadas de la Gaceta Oficial del Estado Zulia, Gacetas Oficiales de Decretos y Nacionalización, y prensa histórica marabina.',
    highlights: [
      'Buscador nominal de Gacetas Oficiales de Nacionalización',
      'Índice por sumario y ente emisor en Gacetas de Decretos',
      'Diarios históricos El Fonógrafo, El Posta del Comercio y Panorama',
    ],
    defaultCategory: 'Gacetas Oficiales',
    imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
    imageAlt: 'Ejemplar original de Gaceta Oficial del Estado Zulia abierto sobre soporte museográfico',
  },
  {
    id: 'preservacion-digitalizacion',
    title: 'Preservación y Digitalización',
    fundLabel: 'Fondo 04 · Cartografía y Facsímiles',
    chronology: '1884–2026',
    volumeEstimate: '2.400+ láminas',
    description:
      'Unidad técnica dedicada a la estabilización físico-química, captura cenital a 600 DPI y resguardo de planos portuarios, mapas lacustres y facsímiles.',
    highlights: [
      'Cartografía hidrográfica de la cuenca del Lago de Maracaibo',
      'Protocolos de desacidificación y papel japonés',
      'Copias digitales certificadas para protección de originales',
    ],
    defaultCategory: 'Prensa Histórica',
    imageUrl: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
    imageAlt: 'Estación de captura cenital y conservación preventiva del Acervo Histórico',
  },
];

export const FEATURED_PIECE: FeaturedPiece = {
  id: 'featured-goz-1898',
  kicker: 'Pieza Destacada del Trimestre',
  title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N.º 514',
  subtitle:
    'Resoluciones ejecutivas sobre obras portuarias del muelle de Maracaibo, alumbrado público urbano y partidas de instrucción pública cantonal.',
  date: '14 de mayo de 1898',
  fundName: 'Hemeroteca y Gacetas Oficiales',
  referenceCode: 'AHEZ-GOZ-1898-0514',
  conservationState: 'Estabilizado y digitalizado (600 DPI)',
  accessibility: 'Consulta libre',
  accessibilityDescription:
    'Acceso directo en Sala de Lectura y consulta presencial mediante facsímil calibrado.',
  location: 'Hemeroteca Central · Estante 04 · Caja Neutro 12',
  support: 'Papel impreso industrial de finales del siglo XIX en guarda libre de ácido',
  dimensions: '31 × 22 cm · 16 páginas foliadas',
  provenance: 'Secretaría General de Gobierno del Estado Zulia · Imprenta del Estado',
  description:
    'Edición ordinaria que concentra en un mismo ejemplar decretos administrativos clave para comprender la modernización portuaria y urbana de Maracaibo en el tránsito hacia el siglo XX.',
  curatorialNotes:
    'Estabilizada en el Laboratorio de Preservación del AHEZ bajo estándares ISO 18916 y capturada sin estrés mecánico en cuna en V.',
  imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  imageAlt:
    'Ejemplar original de la Gaceta Oficial del Estado Zulia N.º 514 de 1898 abierto sobre mesa museográfica',
  caption:
    'Gaceta Oficial del Estado Zulia, Año XXVI, N.º 514 (14 de mayo de 1898). Custodia del Acervo Histórico del Estado Zulia.',
};

export const CONSULTATION_STEPS: ConsultationStep[] = [
  {
    number: '01',
    title: 'Localice las referencias en el catálogo',
    description:
      'Busque por título, autor, palabra clave o signatura topográfica en el catálogo institucional y en las bases externas de Gacetas Oficiales.',
  },
  {
    number: '02',
    title: 'Agregue hasta cinco piezas a su cesta',
    description:
      'Seleccione los legajos, tomos o ejemplares hemerográficos que desea examinar y solicite su turno en línea eligiendo sede, fecha y horario.',
  },
  {
    number: '03',
    title: 'Asista con acreditación y normas de sala',
    description:
      'Presente su cédula de identidad en la sede seleccionada. El uso de lápiz de grafito, guantes de nitrilo y atril neutro es obligatorio para manuscritos anteriores a 1900.',
  },
];

export const ARCHIVAL_DOCUMENTS: ArchivalDocument[] = [
  {
    id: 'inv-seed-01',
    title: 'Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845)',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    recordClass: 'Documento',
    subFondo: 'Archivo Histórico',
    institution: 'Acervo Histórico',
    date: '1831–1845',
    year: 1835,
    authors: 'Diputación Provincial de Maracaibo',
    authorOrIssuer: 'Diputación Provincial de Maracaibo',
    referenceCode: 'AHEZ-AH-DPM-1835-003',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Bóveda Climatizada A · Estante 01 · Anaquel 02',
    support: 'Papel verjurado europeo, tinta ferrogálica',
    extent: '214 folios útiles · Tomo I',
    summary:
      'Volumen manuscrito que registra ordenanzas fiscales tempranas, designación de preceptores de primeras letras y obras de infraestructura cantonal entre 1831 y 1845.',
    transcriptExcerpt:
      '«En la ciudad de Maracaibo, reunidos los señores diputados en sesión ordinaria, se acordó destinar ramo de propios para el sostenimiento de la escuela primaria y reparo del camino de Perijá...»',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
  },
  {
    id: 'inv-seed-02',
    title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N° 514',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    recordClass: 'Revista',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1898-05-14',
    year: 1898,
    authors: 'Secretaría General de Gobierno del Estado Zulia',
    authorOrIssuer: 'Secretaría General de Gobierno del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1898-0514',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    location: 'Hemeroteca Central · Estante 04 · Caja Neutro 12',
    support: 'Impreso oficial en guarda libre de ácido',
    extent: '16 páginas · 2 ejemplares',
    summary:
      'Ejemplar impreso que compila resoluciones ejecutivas sobre el mantenimiento del muelle de Maracaibo, alumbrado público urbano y partidas para escuelas primarias de distrito.',
    transcriptExcerpt:
      '«Resolución de la Secretaría General disponiendo la erogación ordinaria para faroles del frente portuario y reparación de tablazones del muelle principal...»',
    imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
  {
    id: 'inv-seed-03',
    title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    recordClass: 'Revista',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1904-03-18',
    year: 1904,
    authors: 'Ejecutivo del Estado Zulia',
    authorOrIssuer: 'Ejecutivo del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1904-0842',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    location: 'Hemeroteca Central · Estante 05 · Tomo Anual 1904',
    support: 'Impreso encuadernado en media piel',
    extent: '12 páginas · 2 ejemplares',
    summary:
      'Normativa regional sobre cabotaje lacustre, derechos de atraque, matrícula de vapores mercantes y señalización de la barra de Maracaibo.',
    transcriptExcerpt:
      '«Todo buque de vapor o vela dedicado al tráfico lacustre entre Maracaibo, Encontrados y La Ceiba deberá presentar patente de matrícula ante la Capitanía de Puerto...»',
    imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
  {
    id: 'inv-seed-04',
    title: 'Resumen de la Historia de Venezuela',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    recordClass: 'Libro',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Colección Clásicos de la Historiografía Zuliana',
    institution: 'Casa de la Capitulación',
    date: '1887',
    year: 1887,
    authors: 'Rafael María Baralt; Ramón Díaz',
    authorOrIssuer: 'Rafael María Baralt; Ramón Díaz',
    referenceCode: 'AHEZ-BTZ-0014-BAR',
    conservationState: 'Óptimo',
    accessibility: 'Consulta libre',
    location: 'Biblioteca Zuliana · Sala B · Estante 02 · Anaquel 01',
    support: 'Edición impresa empastada en tela editorial',
    extent: 'Tomos I–III · 3 ejemplares',
    summary:
      'Obra clásica de la historiografía venezolana redactada por Rafael María Baralt que examina las instituciones coloniales, la emancipación y la organización temprana de la República.',
    transcriptExcerpt:
      '«Exposición metódica de los acontecimientos políticos, geográficos y militares de Venezuela desde las provincias originarias hasta la disolución de Colombia...»',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    id: 'inv-seed-05',
    title: 'Historia del Estado Zulia',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    recordClass: 'Libro',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Colección Historia Regional del Zulia',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1943–1951',
    year: 1943,
    authors: 'Juan Besson',
    authorOrIssuer: 'Juan Besson',
    referenceCode: 'AHEZ-BTZ-0108-BES',
    conservationState: 'Óptimo',
    accessibility: 'Consulta libre',
    location: 'Biblioteca Zuliana · Sala B · Estante 03 · Anaquel 04',
    support: 'Encuadernación holandesa en cuatro tomos',
    extent: 'Tomos I–IV · Serie Completa',
    summary:
      'Investigación monumental sobre el desarrollo histórico del Zulia desde las comunidades originarias de la cuenca hasta la consolidación urbana y petrolera de mediados del siglo XX.',
    transcriptExcerpt:
      '«Crónica documentada de la gobernación provincial, los cabildos de Maracaibo y Gibraltar y la evolución cívica y económica del Estado Zulia...»',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    id: 'inv-seed-06',
    title: 'Diario El Fonógrafo — Edición Matutina de Maracaibo',
    category: 'Prensa Histórica',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    recordClass: 'Revista',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1898-10-24',
    year: 1898,
    authors: 'Eduardo López Rivas (Director)',
    authorOrIssuer: 'Imprenta Americana · Eduardo López Rivas',
    referenceCode: 'AHEZ-HEM-FON-1898-1024',
    conservationState: 'Delicado — Requiere estabilización',
    accessibility: 'Solo reproducción digital',
    location: 'Hemeroteca Histórica · Estante Horizontal 02 · Bandeja 05',
    support: 'Papel prensa de gran formato (consulta en copia digital)',
    extent: '4 páginas de seis columnas',
    summary:
      'Prensa diaria marabina de circulación regional con cobertura sobre alumbrado público, acueducto, vapores en el puerto y avisos literarios.',
    transcriptExcerpt:
      '«Movimiento marítimo del puerto de Maracaibo, correspondencia telegráfica de los Andes y sección mercantil sobre cotizaciones de café y cacao...»',
    imageUrl: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
  },
  {
    id: 'inv-seed-07',
    title: 'Diario Panorama — Edición Inaugural',
    category: 'Prensa Histórica',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    recordClass: 'Revista',
    subFondo: 'Preservación y Digitalización',
    institution: 'Acervo Histórico',
    date: '1914-12-01',
    year: 1914,
    authors: 'Ramón Villasmil y colaboradores',
    authorOrIssuer: 'Talleres Gráficos Panorama',
    referenceCode: 'AHEZ-HEM-PAN-1914-0001',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    location: 'Unidad de Preservación Digital · Estante 01 · Caja 02',
    support: 'Edición facsimilar y captura digital 600 DPI',
    extent: 'Tomo I (1914) · 2 ejemplares',
    summary:
      'Primer número fundacional del diario Panorama editado en Maracaibo en 1914, con boletín agrícola, crónicas municipales y noticias internacionales.',
    transcriptExcerpt:
      '«Editorial inaugural consagrado al progreso regional del Zulia, la navegación del Lago y la crónica cotidiana de la ciudad de Maracaibo...»',
    imageUrl: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
  },
  {
    id: 'inv-seed-08',
    title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
    category: 'Manuscritos',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    recordClass: 'Mapa',
    subFondo: 'Preservación y Digitalización',
    institution: 'Casa de la Capitulación',
    date: '1922',
    year: 1922,
    authors: 'Comisión Técnica de Ingenieros del Zulia',
    authorOrIssuer: 'Tipografía Panorama · Maracaibo',
    referenceCode: 'AHEZ-PD-CAR-1922-007',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    location: 'Mapoteca Climatizada · Planera 03 · Gaveta 02',
    support: 'Impreso con cuatro cartas hidrográficas desplegables',
    extent: '78 pp. + 4 láminas plegables',
    summary:
      'Estudio hidrográfico con cuatro cartas desplegables que detallan profundidades entre Punta de Palmas y San Carlos, así como el circuito fluvial de Encontrados y La Ceiba.',
    transcriptExcerpt:
      '«Sondajes batimétricos de la barra interior y canal de navegación hacia los puertos fluviales del Catatumbo y Escalante...»',
    imageUrl: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
  },
  {
    id: 'inv-seed-09',
    title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    recordClass: 'Documento',
    subFondo: 'Archivo Histórico',
    institution: 'Casa de la Capitulación',
    date: '1869',
    year: 1869,
    authors: 'Secretaría General del Estado Soberano del Zulia',
    authorOrIssuer: 'Secretaría General de Gobierno',
    referenceCode: 'AHEZ-AH-SEC-1869-019',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    location: 'Bóveda Climatizada A · Estante 02 · Anaquel 01',
    support: 'Libro copiador encuadernado en pergamino',
    extent: '180 folios útiles',
    summary:
      'Registro diario de comunicaciones administrativas enviadas a autoridades locales de Perijá, Colón, Bolívar y Maracaibo sobre escuelas públicas y rentas.',
    transcriptExcerpt:
      '«Oficio circular dirigido a los jefes civiles de distrito sobre recaudación de derechos municipales y provisión de maestros...»',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
  },
  {
    id: 'inv-seed-10',
    title: 'Expediente sobre el Hospital de Chiquinquirá y Juntas de Beneficencia',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    recordClass: 'Documento',
    subFondo: 'Archivo Histórico',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1884',
    year: 1884,
    authors: 'Junta Administradora de Beneficencia de Maracaibo',
    authorOrIssuer: 'Junta de Beneficencia de Maracaibo',
    referenceCode: 'AHEZ-AH-BEN-1884-042',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta limitada',
    location: 'Bóveda Climatizada A · Estante 03 · Caja ISO 18916-08',
    support: 'Expediente manuscrito desacidificado y digitalizado',
    extent: '64 folios · Legajo 42',
    summary:
      'Documentación contable y asistencial sobre el funcionamiento de la sala de clínica y dispensario gratuito del Hospital de Chiquinquirá en 1884.',
    transcriptExcerpt:
      '«Relación mensual de medicinas suministradas en la botica de caridad y donativos suscritos por el comercio de Maracaibo...»',
    imageUrl: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
  },
  {
    id: 'inv-seed-11',
    title: 'Anales de la Instalación de la Universidad del Zulia',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    recordClass: 'Libro',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Colección Historia Universitaria',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1891-09-11',
    year: 1891,
    authors: 'Rectorado y Consejo Universitario de LUZ; Francisco Ochoa',
    authorOrIssuer: 'Imprenta Americana · Universidad del Zulia',
    referenceCode: 'AHEZ-BTZ-0049-LUZ',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta limitada',
    location: 'Biblioteca Zuliana · Sala B · Estante 01 · Vitrina Especial',
    support: 'Impreso conmemorativo en papel de algodón',
    extent: '94 páginas · 2 ejemplares',
    summary:
      'Memoria solemne de la instalación de la Universidad del Zulia el 11 de septiembre de 1891 en el antiguo Colegio Federal de Primera Categoría.',
    transcriptExcerpt:
      '«Discurso de orden pronunciado por el Rector Doctor Francisco Ochoa con motivo de la apertura solemne de las cátedras universitarias del Zulia...»',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    id: 'inv-seed-12',
    title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
    category: 'Prensa Histórica',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    recordClass: 'Revista',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1856-07-12',
    year: 1856,
    authors: 'Imprenta de Maracaibo',
    authorOrIssuer: 'Imprenta de Maracaibo',
    referenceCode: 'AHEZ-HEM-POS-1856-0047',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    location: 'Hemeroteca Histórica · Estante 01 · Carpeta Neutra 04',
    support: 'Papel verjurado de cuatro planas',
    extent: '4 páginas · N.º 47',
    summary:
      'Hoja mercantil semanal con registros de cabotaje, exportaciones por la Aduana de Maracaibo y ensayos cívicos de mediados del siglo XIX.',
    transcriptExcerpt:
      '«Razón de frutos exportados en goletas con destino a Curazao y Nueva York durante la segunda semana de julio de 1856...»',
    imageUrl: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
  },
];

export const BULLETIN_CATEGORIES: BulletinItemType[] = [
  'Todo',
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];

export const BULLETIN_ENTRIES: BulletinEntry[] = [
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
          'Tras la reorganización constitucional de la República en 1830, la Diputación Provincial de Maracaibo asumió competencias decisivas sobre rentas locales, apertura de caminos hacia Perijá y Gibraltar, policía urbana y escuelas cantonales.',
        ],
      },
      {
        heading: '02. Materialidad del papel verjurado y comportamiento de las tintas',
        paragraphs: [
          'La observación mediante luz rasante y lupas binoculares de 10x identificó filigranas ligures y catalanas en más del setenta por ciento de los bifolios.',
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
          'Diputación Provincial de Maracaibo (1831–1845). Libro de Actas de Sesiones Ordinarias y Extraordinarias, ff. 1–214.',
        archiveCode: 'AHEZ-AH-DPM-1835-003',
      },
    ],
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
      'Análisis espacial de los circuitos comerciales que articularon los puertos de embarque andinos con la aduana de Maracaibo antes de la consolidación vial terrestre.',
    pullQuote: {
      text: 'Durante más de medio siglo, el Lago de Maracaibo y el río Catatumbo no fueron una frontera natural, sino una autopista líquida de calado medido palmo a palmo por capitanes y agrimensores.',
      attribution: 'Dra. Mariela Quintero Vílchez, Archivo Técnico Lacustre',
    },
    sections: [
      {
        heading: '01. La barra de Maracaibo y las limitaciones de calado',
        paragraphs: [
          'La articulación mercantil del occidente venezolano y el norte de Santander dependió críticamente de las condiciones batimétricas entre Punta de Palmas, San Carlos y Zapara.',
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
          'Comisión Técnica de Ingenieros del Zulia (1922). Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo.',
        archiveCode: 'AHEZ-PD-CAR-1922-007',
      },
    ],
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
      'Revisión de sesenta años de evolución periodística marabina a partir de colecciones seriadas del AHEZ.',
    sections: [
      {
        heading: '01. De la hoja mercantil de cuatro planas al diario moderno',
        paragraphs: [
          'En julio de 1856, El Posta del Comercio circulaba en formato menor con papel verjurado importado, combinando listas aduaneras con ensayos cívicos.',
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
        citation: 'López Rivas, E. (Dir.) (24 de octubre de 1898). El Fonógrafo. Maracaibo.',
        archiveCode: 'AHEZ-HEM-FON-1898-1024',
      },
    ],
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
      'Mesa de trabajo de laboratorio de conservación documental con rollos de papel japonés, pesas de bronce y tiras medidoras de pH',
    featuredImageCaption:
      'Fig. 4 — Estación de intervención menor y monitoreo de pH superficial en el taller de conservación del Acervo Histórico.',
    relatedReferenceCode: 'AHEZ-AH-BEN-1884-042',
    summary:
      'Informe técnico sobre la metodología aplicada en la estabilización de 42 tomos de Gacetas Oficiales (1890–1915) y expedientes de beneficencia de 1884.',
    sections: [
      {
        heading: '01. Diagnóstico de acidez y degradación celulósica',
        paragraphs: [
          'Los soportes celulósicos almacenados en zonas cálido-húmedas experimentan hidrólisis ácida acelerada cuando la humedad relativa supera el 65%.',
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
          'Junta Administradora de Beneficencia de Maracaibo (1884). Expediente sobre el Hospital de Chiquinquirá, 64 ff.',
        archiveCode: 'AHEZ-AH-BEN-1884-042',
      },
    ],
  },
];

export const PRESS_CATEGORIES: BulletinItemType[] = [
  'Todo',
  'Nota de Prensa',
  'Coloquio y Jornada',
  'Exposición Documental',
  'Comunicado Oficial',
  'Convocatoria',
];

export const PRESS_ENTRIES: BulletinEntry[] = [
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
      'La Dirección Técnica del Acervo Histórico culminó la estabilización preventiva y digitalización cenital de 42 volúmenes de Gacetas Oficiales comprendidos entre 1890 y 1915.',
    sections: [
      {
        blockType: 'section',
        heading: '01. Alcance de la entrega documental',
        paragraphs: [
          'Las imágenes maestras fueron generadas sin estrés mecánico en cunas en V bajo norma ISO 18916, permitiendo consultar decretos ejecutivos, presupuestos cantonales y resoluciones.',
        ],
      },
    ],
    bodyParagraphs: [
      'La Dirección Técnica del Acervo Histórico culminó la estabilización preventiva y digitalización cenital de 42 volúmenes de Gacetas Oficiales comprendidos entre 1890 y 1915.',
    ],
    sources: [],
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
      'Encuentro abierto al público universitario y comunidad investigadora dedicado al examen de las cartas batimétricas de 1922 y los registros portuarios de cabotaje.',
    sections: [
      {
        blockType: 'section',
        heading: 'Programa y participación',
        paragraphs: [
          'La jornada contará con tres ponencias magistrales y la exhibición comentada de cuatro láminas plegables restauradas recientemente.',
        ],
      },
    ],
    bodyParagraphs: [
      'Encuentro abierto al público universitario dedicado al examen de las cartas batimétricas de 1922.',
    ],
    sources: [],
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
      'La exposición presenta el proceso de estabilización de las actas provinciales tempranas del Zulia, acercando al público la materialidad del papel verjurado.',
    sections: [
      {
        blockType: 'section',
        heading: 'Visitas guiadas institucionales',
        paragraphs: [
          'Se ofrecen recorridos comentados para delegaciones académicas previa coordinación con la Sala de Lectura y Eventos.',
        ],
      },
    ],
    bodyParagraphs: [
      'La exposición presenta el proceso de estabilización de las actas provinciales tempranas del Zulia.',
    ],
    sources: [],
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
      'Invitamos a historiadores, archiveros, cronistas y tesistas universitarios a postular artículos originales sustentados en expedientes manuscritos o hemerografía de nuestra red.',
    sections: [
      {
        blockType: 'section',
        heading: 'Lineamientos editoriales',
        paragraphs: [
          'Las propuestas deben citar las signaturas topográficas correspondientes y ajustarse a una extensión entre 1.500 y 3.000 palabras.',
        ],
      },
    ],
    bodyParagraphs: [
      'Invitamos a historiadores y tesistas universitarios a postular artículos originales sustentados en nuestros fondos.',
    ],
    sources: [],
  },
];
