import type {
  ArchivalDocument,
  BulletinEntry,
  BulletinItemType,
  CollectionFund,
  ConsultationStep,
  DocumentCategory,
  FeaturedPiece,
  InstitutionalBranch,
  InstitutionalMetric,
  InstitutionInfo,
} from '../types/archive';

export const ARCHIVE_CATEGORIES: DocumentCategory[] = [
  'Todo',
  'Gacetas Oficiales',
  'Prensa Histórica',
  'Libros Zulianos',
  'Manuscritos',
];

export const HERO_MEDIA = {
  imageUrl: '/src/assets/images/hero_zulia_archive_1796148182074.jpg',
  imageAlt:
    'Sala de lectura del Acervo Histórico del Estado Zulia con tomos encuadernados y legajos documentales sobre mesa de madera',
  caption:
    'Fig. 1 — Sala de consulta histórica y estantería de fondos encuadernados de los siglos XIX y XX en Maracaibo.',
};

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

export const INSTITUTIONAL_METRICS: InstitutionalMetric[] = [
  {
    id: 'chronology',
    value: '1821–2025',
    label: 'Arco histórico documental',
    detail: 'Continuidad republicana, regional y municipal del Zulia',
  },
  {
    id: 'cataloged-units',
    value: '14.800+',
    label: 'Legajos y tomos catalogados',
    detail: 'Expedientes administrativos, actas y colecciones oficiales',
  },
  {
    id: 'regional-library',
    value: '6.250+',
    label: 'Obras de Temas Zulianos',
    detail: 'Historiografía, geografía lacustre y autores regionales',
  },
  {
    id: 'researcher-services',
    value: '1.450+',
    label: 'Consultas anuales atendidas',
    detail: 'Investigadores, cronistas, tesistas y ciudadanía general',
  },
];

export const INSTITUTIONAL_BRANCHES: InstitutionalBranch[] = [
  {
    id: 'acervo-historico',
    indexLabel: '01',
    roleLabel: 'Ente Rector · Política Archivística del Estado Zulia',
    name: 'Acervo Histórico del Estado Zulia',
    description:
      'Ente rector de la política archivística en el Estado Zulia, encargado de normar, resguardar, organizar y poner al servicio público la memoria documental, cartográfica, oficial y bibliográfica de la región.',
    servicesHeading: 'Salas y servicios',
    services: [
      'Biblioteca de Temas Zulianos',
      'Mapoteca y Planoteca',
      'Archivo Documental',
      'Sección de Gacetas Oficiales',
    ],
    imageUrl: '/src/assets/images/inst_acervo_historico_1796330263798.jpg',
    imageAlt:
      'Sala de consulta, estantería archivística y mesa de mapoteca del Acervo Histórico del Estado Zulia en Maracaibo',
    actionLabel: 'Explorar fondos y salas',
    targetSectionId: 'colecciones',
  },
  {
    id: 'casa-capitulacion',
    indexLabel: '02',
    roleLabel: 'Casa Museo · Patrimonio Histórico de Maracaibo',
    name: 'La Casa de la Capitulación',
    description:
      'Histórica casa museo enclavada en el casco central de Maracaibo, dedicada al encuentro ciudadano con las artes visuales, la formación cultural y la memoria de la gesta independentista zuliana.',
    servicesHeading: 'Espacios y programación',
    services: [
      'Galería de Artes',
      'Talleres y Cursos',
      'Visitas Guiadas',
    ],
    imageUrl: '/src/assets/images/inst_casa_capitulacion_1796330264539.jpg',
    imageAlt:
      'Patio colonial con arcos y galería de arte de La Casa de la Capitulación en el casco histórico de Maracaibo',
    actionLabel: 'Información y visitas',
    targetSectionId: 'consulta',
  },
  {
    id: 'museo-urdaneta',
    indexLabel: '03',
    roleLabel: 'Museo Histórico · Memoria Militar y Republicana',
    name: 'Museo Histórico General Rafael Urdaneta',
    description:
      'Institución museística consagrada a custodiar, estudiar y difundir el legado cívico, histórico y emancipador del General en Jefe Rafael Urdaneta y la participación del Zulia en la República.',
    servicesHeading: 'Áreas museográficas',
    services: [
      'Salas históricas sobre el Gral. Rafael Urdaneta',
      'Colección documental y piezas de época',
      'Recorridos educativos e institucionales',
    ],
    imageUrl: '/src/assets/images/inst_museo_urdaneta_1796330264348.jpg',
    imageAlt:
      'Galería neoclásica con vitrinas curatoriales del Museo Histórico General Rafael Urdaneta en Maracaibo',
    actionLabel: 'Horarios y atención',
    targetSectionId: 'consulta',
  },
];

export const COLLECTION_FUNDS: CollectionFund[] = [
  {
    id: 'archivo-historico',
    title: 'Archivo Histórico',
    fundLabel: 'Fondo Documental Primario',
    chronology: '1821–1978',
    volumeEstimate: '8.400 legajos',
    description:
      'Custodia de expedientes administrativos, actas de la Diputación Provincial, correspondencia ejecutiva, registros portuarios y patrimonio jurídico-político del Estado Zulia.',
    highlights: [
      'Actas capitulares y de gobierno regional (siglo XIX)',
      'Expedientes de obras públicas, instrucción y beneficencia',
      'Correspondencia oficial del Ejecutivo del Estado',
    ],
    defaultCategory: 'Manuscritos',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
    imageAlt:
      'Manuscritos administrativos del siglo XIX atados con cinta de algodón dentro de carpeta libre de ácido',
  },
  {
    id: 'biblioteca-zuliana',
    title: 'Biblioteca de Temas Zulianos',
    fundLabel: 'Fondo Bibliográfico Especializado',
    chronology: '1841–Presente',
    volumeEstimate: '6.250 volúmenes',
    description:
      'Colección de referencia dedicada a la producción intelectual zuliana y sobre el Zulia: historia regional, crónica urbana, lingüística, economía petrolera y geografía del Lago.',
    highlights: [
      'Primeras ediciones de Rafael María Baralt y Juan Besson',
      'Monografías municipales, folletería y tesis académicas',
      'Ensayos sobre navegación, comercio y cultura lacustre',
    ],
    defaultCategory: 'Libros Zulianos',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
    imageAlt:
      'Volúmenes históricos de historiografía venezolana y zuliana dispuestos sobre mesa de piedra caliza',
  },
  {
    id: 'hemeroteca-gacetas',
    title: 'Hemeroteca y Gacetas Oficiales',
    fundLabel: 'Fondo Hemerográfico y Normativo',
    chronology: '1856–2024',
    volumeEstimate: '4.120 tomos empastados',
    description:
      'Serie histórica de la Gaceta Oficial del Estado Zulia, leyes sancionadas, decretos ejecutivos y cabeceras fundamentales de la prensa marabina y regional.',
    highlights: [
      'Colección seriada de la Gaceta Oficial del Estado Zulia',
      'Prensa histórica: El Fonógrafo, El Posta del Comercio y Panorama',
      'Suplementos culturales y boletines mercantiles del puerto',
    ],
    defaultCategory: 'Gacetas Oficiales',
    imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
    imageAlt:
      'Ejemplar impreso de gaceta oficial del siglo XIX abierto sobre mesa de conservación textil',
  },
  {
    id: 'preservacion-digitalizacion',
    title: 'Preservación y Digitalización',
    fundLabel: 'Unidad Técnica de Conservación',
    chronology: 'Estándar ISO 18916',
    volumeEstimate: '38.500 folios digitalizados',
    description:
      'Procesos de estabilización física, desacidificación, encuadernación preventiva y captura fotográfica no invasiva para salvaguardar documentos frágiles y ampliar su acceso.',
    highlights: [
      'Digitalización cenital en cuna en V sin estrés mecánico',
      'Guarda en carpetas neutras y control microclimático',
      'Reproducción certificada para investigación académica',
    ],
    defaultCategory: 'Prensa Histórica',
    imageUrl: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
    imageAlt:
      'Especialista en conservación examinando prensa histórica con guantes de algodón sobre escáner cenital',
  },
];

export const FEATURED_PIECE: FeaturedPiece = {
  id: 'pieza-gaceta-1898',
  kicker: 'Pieza Documental Destacada',
  title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N° 514',
  subtitle:
    'Edición ordinaria y extraordinaria relativa a obras portuarias, instrucción pública y administración civil en Maracaibo.',
  date: '14 de mayo de 1898',
  fundName: 'Hemeroteca y Gacetas Oficiales',
  referenceCode: 'AHEZ-GOZ-1898-0514',
  conservationState: 'Estable · Encuadernación original en media piel y papel de trapo',
  support: 'Impreso tipográfico sobre papel verjurado',
  dimensions: '31,5 × 22,0 cm · 16 páginas foliadas',
  provenance: 'Fondo Secretaría General de Gobierno del Estado Zulia (transferencia histórica)',
  description:
    'Este ejemplar reúne resoluciones de la Secretaría General sobre el mantenimiento del muelle de Maracaibo, asignaciones presupuestarias para escuelas primarias y el registro oficial de ordenanzas distritales vigentes a finales del siglo XIX.',
  curatorialNotes:
    'La pieza presenta tintas tipográficas estables con leve oxidación perimetral propia del papel de fines del siglo XIX. Se encuentra estabilizada en guarda de conservación libre de ácido y disponible tanto en facsímil digital de alta resolución como bajo consulta supervisada en sala.',
  imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  imageAlt:
    'Tomo encuadernado de gaceta oficial del siglo XIX abierto sobre mesa de conservación con regla métrica museográfica',
  caption:
    'Fig. 2 — Registro visual de conservación en mesa textil neutra con escala métrica de referencia.',
};

export const ARCHIVAL_DOCUMENTS: ArchivalDocument[] = [
  {
    id: 'doc-goz-1904',
    title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842: Reglamento de Navegación Lacustre',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    date: '18 de marzo de 1904',
    year: 1904,
    authorOrIssuer: 'Ejecutivo del Estado Zulia · Imprenta del Estado',
    referenceCode: 'AHEZ-GOZ-1904-0842',
    conservationState: 'Digitalizado',
    support: 'Papel impreso encuadernado en tomo anual',
    extent: '12 folios',
    summary:
      'Disposiciones sobre cabotaje, derechos de atraque en el puerto de Maracaibo y señalización de la barra del Lago.',
    transcriptExcerpt:
      'Artículo 1°: Toda embarcación destinada al tráfico mercantil entre los puertos interiores del Lago y la rada de Maracaibo deberá presentar matrícula vigente ante la Capitanía.',
    imageUrl: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
  {
    id: 'doc-goz-1912',
    title: 'Gaceta Oficial del Estado Zulia — Decreto de Fomento de la Escuela de Artes y Oficios',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    date: '9 de noviembre de 1912',
    year: 1912,
    authorOrIssuer: 'Presidencia del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1912-1190',
    conservationState: 'Óptimo',
    support: 'Impreso oficial en papel prensa',
    extent: '8 folios',
    summary:
      'Normativa fundacional para la enseñanza técnica de tipografía, carpintería naval y teneduría de libros en Maracaibo.',
    transcriptExcerpt:
      'Considerando que el desarrollo comercial e industrial de esta capital exige la formación metódica de artesanos e instructores técnicos...',
  },
  {
    id: 'doc-fonografo-1898',
    title: 'Diario El Fonógrafo — Edición Matutina de Maracaibo',
    category: 'Prensa Histórica',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    date: '24 de octubre de 1898',
    year: 1898,
    authorOrIssuer: 'Redacción de Eduardo López Rivas',
    referenceCode: 'AHEZ-HEM-FON-1898-1024',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Hemerografía encuadernada de gran formato',
    extent: '4 páginas',
    summary:
      'Crónicas urbanas sobre el alumbrado público, movimiento de vapores en el puerto, avisos literarios y correspondencia comercial con los Andes.',
    transcriptExcerpt:
      'En la sesión vespertina celebrada en la Casa Consistorial se examinó el proyecto de extensión de acueducto hacia los barrios del norte.',
    imageUrl: '/src/assets/images/collection_preservacion_digital_1796148183448.jpg',
  },
  {
    id: 'doc-panorama-1914',
    title: 'Diario Panorama — Edición Inaugural y Crónica Regional del Zulia',
    category: 'Prensa Histórica',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    date: '1 de diciembre de 1914',
    year: 1914,
    authorOrIssuer: 'Ramón Villasmil y colaboradores · Maracaibo',
    referenceCode: 'AHEZ-HEM-PAN-1914-0001',
    conservationState: 'Digitalizado',
    support: 'Captura digital en alta resolución desde ejemplar conservado',
    extent: '6 páginas',
    summary:
      'Registro periodístico de la vida cívica marabina, noticias internacionales de 1914 y boletín agrícola y pecuario del occidente venezolano.',
    transcriptExcerpt:
      'Aparece hoy este diario con el firme propósito de servir de tribuna imparcial al progreso material y cultural del Estado Zulia.',
  },
  {
    id: 'doc-posta-1856',
    title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
    category: 'Prensa Histórica',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    date: '12 de julio de 1856',
    year: 1856,
    authorOrIssuer: 'Imprenta de Maracaibo',
    referenceCode: 'AHEZ-HEM-POS-1856-0047',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Papel verjurado impreso',
    extent: '4 páginas',
    summary:
      'Listado de exportaciones de café y cacao por la aduana de Maracaibo, arribos de goletas y ensayos breves sobre instrucción pública.',
    transcriptExcerpt:
      'Entradas de puerto en la semana corriente: Goleta nacional Nueva Esperanza procedente de La Guaira con cargamento mixto.',
  },
  {
    id: 'doc-baralt-1887',
    title: 'Resumen de la Historia de Venezuela (Edición de referencia zuliana)',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    date: '1887 (Original 1841)',
    year: 1887,
    authorOrIssuer: 'Rafael María Baralt y Ramón Díaz',
    referenceCode: 'AHEZ-BTZ-0014-BAR',
    conservationState: 'Óptimo',
    support: 'Volumen empastado en tela editorial con lomo dorado',
    extent: '3 tomos · 1.120 páginas',
    summary:
      'Obra cumbre de la historiografía venezolana redactada por el polígrafo marabino Rafael María Baralt, fundamental en el acervo bibliográfico regional.',
    transcriptExcerpt:
      'La historia de los pueblos requiere examinar con serenidad sus instituciones, sus costumbres civiles y la memoria de sus primeros cronistas.',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    id: 'doc-besson-1943',
    title: 'Historia del Estado Zulia — Tomos I al IV',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    date: '1943–1951',
    year: 1943,
    authorOrIssuer: 'Juan Besson · Editorial Hermanos Belloso Rossell',
    referenceCode: 'AHEZ-BTZ-0108-BES',
    conservationState: 'Óptimo',
    support: 'Volúmenes impresos en Maracaibo, encuadernación holandesa',
    extent: '4 tomos ilustrados',
    summary:
      'Compendio clásico que abarca desde los pobladores originarios de la cuenca del Lago hasta las transformaciones urbanas y petroleras del siglo XX.',
    transcriptExcerpt:
      'Maracaibo conservó durante centurias una fisonomía propia marcada por su vocación portuaria, sus institutos docentes y su prensa independiente.',
    imageUrl: '/src/assets/images/collection_biblioteca_zuliana_1796148183624.jpg',
  },
  {
    id: 'doc-luz-1891',
    title: 'Anales de la Instalación de la Universidad del Zulia',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    date: '11 de septiembre de 1891',
    year: 1891,
    authorOrIssuer: 'Rectorado y Consejo Universitario · Imprenta Americana',
    referenceCode: 'AHEZ-BTZ-0049-LUZ',
    conservationState: 'Digitalizado',
    support: 'Folleto conmemorativo en papel de algodón',
    extent: '94 páginas',
    summary:
      'Discursos inaugurales del Dr. Francisco Ochoa, nómina de cátedras fundacionales de Derecho, Medicina y Ciencias Políticas, y estatutos académicos.',
    transcriptExcerpt:
      'Instalada solemnemente la ilustre Universidad del Zulia en el antiguo Colegio Federal de Primera Categoría, queda abierto el claustro a la juventud occidental.',
  },
  {
    id: 'doc-diputacion-1835',
    title: 'Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845)',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    date: '1831–1845',
    year: 1835,
    authorOrIssuer: 'Diputación Provincial de Maracaibo',
    referenceCode: 'AHEZ-AH-DPM-1835-003',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Manuscrito en tinta ferrogálica sobre papel verjurado cosido a mano',
    extent: '214 folios útiles',
    summary:
      'Deliberaciones tempranas sobre caminos hacia Perijá y Gibraltar, rentas municipales, escuelas cantonales y policía urbana.',
    transcriptExcerpt:
      'En la ciudad de Maracaibo, a quince de noviembre de mil ochocientos treinta y cinco, reunidos los señores diputados en sala capitular...',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
  },
  {
    id: 'doc-correspondencia-1869',
    title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    date: '1869',
    year: 1869,
    authorOrIssuer: 'Secretaría General del Estado Soberano del Zulia',
    referenceCode: 'AHEZ-AH-SEC-1869-019',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Libro copiador manuscrito encuadernado en pergamino',
    extent: '180 folios',
    summary:
      'Oficios dirigidos a jefaturas civiles de distrito, aduanas, juntas de instrucción y tribunales de primera instancia del Zulia.',
    transcriptExcerpt:
      'Sírvase remitir a este Despacho relación circunstanciada del estado de las escuelas públicas y puentes vecinales de ese distrito.',
    imageUrl: '/src/assets/images/collection_manuscripts_1796148182189.jpg',
  },
  {
    id: 'doc-hospital-1884',
    title: 'Expediente sobre el Hospital de Chiquinquirá y Juntas de Beneficencia',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    date: '1884',
    year: 1884,
    authorOrIssuer: 'Junta Administradora de Beneficencia de Maracaibo',
    referenceCode: 'AHEZ-AH-BEN-1884-042',
    conservationState: 'Digitalizado',
    support: 'Expediente manuscrito con anexos contables',
    extent: '64 folios',
    summary:
      'Cuentas de botica, donaciones vecinales, reglamentos de asistencia sanitaria y memorias médicas del Maracaibo decimonónico.',
    transcriptExcerpt:
      'Estado demostrativo de ingresos por suscripción pública y egresos destinados a la sala de clínica y dispensario gratuito.',
  },
  {
    id: 'doc-cartografia-1922',
    title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
    category: 'Libros Zulianos',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    date: '1922',
    year: 1922,
    authorOrIssuer: 'Comisión Técnica de Ingenieros del Zulia',
    referenceCode: 'AHEZ-PD-CAR-1922-007',
    conservationState: 'Digitalizado',
    support: 'Monografía impresa con láminas plegables estabilizadas',
    extent: '78 páginas y 4 cartas desplegables',
    summary:
      'Estudio batimétrico preliminar, rutas de vapores lacustres, puertos de Encontrados y La Ceiba, y dinámica fluvial del Catatumbo.',
    transcriptExcerpt:
      'Las cartas adjuntas registran los sondajes practicados entre Punta de Palmas y San Carlos para seguridad de la navegación regional.',
  },
];

export const CONSULTATION_STEPS: ConsultationStep[] = [
  {
    number: '01',
    title: 'Identificación previa en el catálogo',
    description:
      'Consulte las signaturas de referencia (código AHEZ) de los legajos, tomos hemerográficos o volúmenes bibliográficos que requiere revisar antes de su visita.',
  },
  {
    number: '02',
    title: 'Solicitud de turno y reserva en sala',
    description:
      'Envíe su solicitud mediante el formulario institucional o correo electrónico indicando tema de investigación, fecha estimada y códigos solicitados.',
  },
  {
    number: '03',
    title: 'Normativa de consulta presencial',
    description:
      'El ingreso a la Sala de Investigadores requiere documento de identidad vigente, uso exclusivo de lápiz de grafito, libreta y dispositivos sin flash; los documentos anteriores a 1900 se consultan con guantes y atriles.',
  },
  {
    number: '04',
    title: 'Reproducciones y orientación bibliotecológica',
    description:
      'El equipo de archivología y bibliotecología ofrece orientación referencial y gestiona copias digitales certificadas sujetas al estado de conservación de cada soporte.',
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
    articleNumber: 'Art. 01 · Boletín N.º 42',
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
    tags: [
      'Paleografía',
      'Diputación Provincial',
      'Siglo XIX',
      'Tinta ferrogálica',
      'Maracaibo',
    ],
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
      'Tras la reorganización constitucional de la República en 1830, la Diputación Provincial de Maracaibo asumió competencias decisivas sobre rentas locales, apertura de caminos hacia Perijá y Gibraltar, policía urbana y escuelas cantonales.',
      'La observación mediante luz rasante identificó filigranas ligures y catalanas en más del setenta por ciento de los bifolios, confirmando el abastecimiento portuario directo de papel de trapo.',
      'Las deliberaciones transcritas documentan el financiamiento de muelles menores y la designación de preceptores de primeras letras en los cantones zulianos.',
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
  },
  {
    id: 'bol-art-cartografia-cuenca-lago',
    slug: 'hidrografia-vapores-derroteros-lago-maracaibo-1870-1925',
    articleNumber: 'Art. 02 · Boletín N.º 42',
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
    tags: [
      'Lago de Maracaibo',
      'Cartografía histórica',
      'Navegación a vapor',
      'Aduana',
      'Comercio andino',
    ],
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
          'La preservación digital de las cuatro cartas plegables de 1922 permite hoy superponer topónimos portuarios desaparecidos sobre sistemas de información geográfica contemporáneos.',
        ],
      },
    ],
    bodyParagraphs: [
      'La articulación mercantil del occidente venezolano dependió críticamente de las condiciones batimétricas entre Punta de Palmas, San Carlos y Zapara.',
      'El cruce de manifiestos de carga con los levantamientos cartográficos confirma el papel central de los vapores de rueda trasera en el comercio andino-zuliano.',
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
  },
  {
    id: 'bol-art-prensa-tipografia-maracaibo',
    slug: 'talleres-tipograficos-esfera-publica-maracaibo-1856-1917',
    articleNumber: 'Art. 03 · Boletín N.º 41',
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
    tags: [
      'Prensa histórica',
      'Tipografía',
      'El Fonógrafo',
      'Eduardo López Rivas',
      'Hemerografía',
    ],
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
          'El cotejo de ejemplares entre 1898 y la edición inaugural de Panorama en diciembre de 1914 demuestra la aceleración de los ciclos informativos y la aparición de secciones fijas dedicadas a ciencia aplicada, ferrocarriles y economía pecuaria.',
        ],
      },
      {
        heading: '02. Conservación de la prensa en gran formato',
        paragraphs: [
          'Debido al alto contenido de lignina presente en el papel prensa de cambio de siglo, estos volúmenes empastados presentan mayor fragilidad mecánica que los impresos en papel de trapo. La Unidad de Hemeroteca prioriza la consulta mediante copias digitales calibradas para preservar las costuras originales.',
        ],
      },
    ],
    bodyParagraphs: [
      'En julio de 1856, El Posta del Comercio circulaba en formato menor combinando listas aduaneras con breves ensayos sobre instrucción pública.',
      'El cotejo entre El Fonógrafo y la edición inaugural de Panorama en 1914 demuestra la aceleración de los ciclos informativos en el occidente venezolano.',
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
  },
  {
    id: 'bol-art-conservacion-microclima-tropical',
    slug: 'estabilizacion-fisicoquimica-microclima-colecciones-tropicales',
    articleNumber: 'Art. 04 · Boletín N.º 41',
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
    tags: [
      'Conservación preventiva',
      'ISO 18916',
      'Digitalización cenital',
      'Acidez del papel',
      'Preservación',
    ],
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
          'Cada pieza intervenida recibió limpieza mecánica en seco con goma rallada libre de azufre y consolidación de desgarros perimetrales con papel japonés Kozo de 9 g/m² adherido mediante metilcelulosa reversible.',
        ],
      },
      {
        heading: '02. Captura cenital sin estrés mecánico',
        paragraphs: [
          'Previo al ingreso definitivo en cajas de polipropileno inerte y carpetas neutras certificadas bajo norma ISO 18916, los volúmenes fueron capturados en escáner cenital con cuna en V e iluminación LED libre de radiación ultravioleta, garantizando copias maestras a 400 ppp para consulta pública.',
        ],
      },
    ],
    bodyParagraphs: [
      'Los soportes celulósicos almacenados en zonas cálido-húmedas experimentan hidrólisis ácida acelerada cuando la humedad relativa supera el 65%.',
      'Las capturas cenitales con cuna en V e iluminación libre de radiación ultravioleta garantizan copias maestras a 400 ppp sin forzar los lomos originales.',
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
  },
  {
    id: 'bol-art-alumbrado-ordenanzas-maracaibo',
    slug: 'alumbrado-publico-muelle-policia-urbana-gaceta-oficial-1888-1912',
    articleNumber: 'Art. 05 · Boletín N.º 40',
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
    tags: [
      'Historia urbana',
      'Gaceta Oficial',
      'Plaza Baralt',
      'Alumbrado público',
      'Legislación regional',
    ],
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
          'La coincidencia entre gasto portuario, ordenanzas de higiene y asignaciones para escuelas primarias evidencia una política integral de equipamiento urbano previa a la expansión petrolera de la década de 1920.',
        ],
      },
      {
        heading: '02. De los gremios artesanales a la Escuela de Artes y Oficios',
        paragraphs: [
          'El análisis se completa con el decreto de noviembre de 1912 que fomentó la enseñanza metódica de tipografía, carpintería naval y teneduría de libros, respondiendo a la demanda de mano de obra técnica para mantener tanto las instalaciones portuarias como la naciente red de alumbrado.',
        ],
      },
    ],
    bodyParagraphs: [
      'En la edición N.º 514 de la Gaceta Oficial del Estado Zulia se publicaron partidas para el muelle de Maracaibo junto a reglamentos de alumbrado en arterias principales.',
      'El decreto de 1912 sobre la Escuela de Artes y Oficios consolidó la formación técnica vinculada al puerto y los servicios urbanos.',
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
  },
];

