import blogActasImg from '../assets/images/blog_actas_diputacion_1796151145677.jpg';
import blogCartografiaImg from '../assets/images/blog_cartografia_lago_1796151147410.jpg';
import blogConservacionImg from '../assets/images/blog_conservacion_papel_1796151146266.jpg';
import blogPrensaImg from '../assets/images/blog_prensa_fonografo_1796151146981.jpg';
import collectionBibliotecaImg from '../assets/images/collection_biblioteca_zuliana_1796148183624.jpg';
import collectionManuscriptsImg from '../assets/images/collection_manuscripts_1796148182189.jpg';
import collectionPreservacionImg from '../assets/images/collection_preservacion_digital_1796148183448.jpg';
import featuredGacetaImg from '../assets/images/featured_gaceta_zulia_1796148181577.jpg';
import heroArchiveImg from '../assets/images/hero_zulia_archive_1796148182074.jpg';
import instAcervoImg from '../assets/images/inst_acervo_historico_1796330263798.jpg';
import instCapitulacionImg from '../assets/images/inst_casa_capitulacion_1796330264539.jpg';
import instUrdanetaImg from '../assets/images/inst_museo_urdaneta_1796330264348.jpg';
import logoAgnImg from '../assets/images/logo_archivo_agn_1796929931695.jpg';
import logoAhezImg from '../assets/images/logo_archivo_ahez_1796929931253.jpg';
import logoLuzImg from '../assets/images/logo_archivo_luz_1796929932471.jpg';
import logoUrdanetaImg from '../assets/images/logo_archivo_urdaneta_1796929932106.jpg';
import type {
  ArchivalDocument,
  ArchiveNetworkMember,
  BulletinEntry,
  BulletinItemType,
  CollectionFund,
  ConsultationStep,
  FeaturedPiece,
  InstitutionalBranch,
  InstitutionalMetric,
  InstitutionInfo,
} from '../types/archive';

export const DEFAULT_INSTITUTIONS: string[] = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
];

export const HERO_MEDIA = {
  imageUrl: heroArchiveImg,
  imageAlt:
    'Sala de lectura e investigación del Acervo Histórico del Estado Zulia con volúmenes encuadernados y mesa de consulta documental',
  caption:
    'Sala de Investigadores del Acervo Histórico del Estado Zulia · Maracaibo.',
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

export const DEFAULT_ARCHIVE_NETWORK: ArchiveNetworkMember[] = [
  {
    id: 'red-ahez',
    name: 'Acervo Histórico del Estado Zulia',
    siglas: 'AHEZ',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Ente Rector Archivístico Regional',
    description:
      'Custodia los fondos documentales provinciales y republicanos del Zulia, las Gacetas Oficiales desde el siglo XIX, prensa histórica y la Biblioteca de Temas Zulianos.',
    logoUrl: logoAhezImg,
  },
  {
    id: 'red-agn',
    name: 'Archivo General de la Nación',
    siglas: 'AGN',
    city: 'Caracas, Venezuela',
    custodialScope: 'Sistema Nacional de Archivos',
    description:
      'Organismo rector de la preservación documental nacional y enlace cooperativo de repositorios históricos regionales para normalización e intercambio archivístico.',
    logoUrl: logoAgnImg,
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
    logoUrl: logoUrdanetaImg,
  },
  {
    id: 'red-ahluz',
    name: 'Archivo Histórico de la Universidad del Zulia',
    siglas: 'AHLUZ',
    city: 'Maracaibo, Estado Zulia',
    custodialScope: 'Memoria Académica y Universitaria',
    description:
      'Preserva actas rectorales, expedientes académicos, tesis fundacionales y publicaciones científicas que documentan la historia educativa zuliana.',
    logoUrl: logoLuzImg,
  },
];

export const INSTITUTIONAL_BRANCHES: InstitutionalBranch[] = [
  {
    id: 'acervo-historico',
    indexLabel: '01',
    roleLabel: 'Sede Central y Ente Rector',
    name: 'Acervo Histórico',
    description:
      'Resguarda los fondos administrativos, actas de la Diputación Provincial, la colección seriada de Gacetas Oficiales y la prensa histórica regional bajo control microclimático.',
    servicesHeading: 'Fondos y servicios en sede',
    services: [
      'Archivo Histórico y Actas Capitulares (siglos XVIII–XX)',
      'Hemeroteca Oficial y Prensa Histórica de Maracaibo',
      'Laboratorio Técnico de Preservación y Digitalización',
    ],
    imageUrl: instAcervoImg,
    imageAlt: 'Fachada patrimonial y sala de lectura del Acervo Histórico del Estado Zulia',
    actionLabel: 'Consultar catálogo AHEZ',
    targetSectionId: 'catalogo',
  },
  {
    id: 'casa-capitulacion',
    indexLabel: '02',
    roleLabel: 'Patrimonio Capitular e Independencia',
    name: 'Casa de la Capitulación',
    description:
      'Monumento histórico donde se suscribió la Capitulación de Maracaibo (1823). Conserva bibliografía historiográfica zuliana, cartas hidrográficas y copiadores republicanos.',
    servicesHeading: 'Custodia y atención en sala',
    services: [
      'Colección historiográfica y tratados de emancipación',
      'Cartografía lacustre y planos portuarios del siglo XIX–XX',
      'Consulta programada y visitas académicas guiadas',
    ],
    imageUrl: instCapitulacionImg,
    imageAlt: 'Patio colonial y galería de la Casa de la Capitulación en Maracaibo',
    actionLabel: 'Explorar sede Capitulación',
    targetSectionId: 'catalogo',
  },
  {
    id: 'museo-urdaneta',
    indexLabel: '03',
    roleLabel: 'Archivo Bolivariano y Regional',
    name: 'Museo Histórico Rafael Urdaneta',
    description:
      'Espacio consagrado a la memoria del prócer zuliano Rafael Urdaneta y la historia institucional de la región; custodia ediciones conmemorativas, expedientes cívicos y obras de referencia.',
    servicesHeading: 'Colecciones destacadas',
    services: [
      'Biblioteca de Temas Zulianos y ediciones universitarias',
      'Expedientes civiles, beneficencia y memorias oficiales',
      'Salas expositivas y consulta documental acreditada',
    ],
    imageUrl: instUrdanetaImg,
    imageAlt: 'Sala museográfica del Museo Histórico Rafael Urdaneta en Maracaibo',
    actionLabel: 'Explorar sede Urdaneta',
    targetSectionId: 'catalogo',
  },
];

export const INSTITUTIONAL_METRICS: InstitutionalMetric[] = [
  {
    id: 'metric-folios',
    value: '180.000+',
    label: 'Folios y piezas documentales',
    detail: 'Series manuscritas, actas capitulares, expedientes administrativos y legajos históricos.',
  },
  {
    id: 'metric-periodicos',
    value: '1856–1985',
    label: 'Arco hemerográfico regional',
    detail: 'Gacetas Oficiales, El Posta del Comercio, El Fonógrafo y prensa histórica del Zulia.',
  },
  {
    id: 'metric-biblioteca',
    value: '14.200+',
    label: 'Volúmenes en biblioteca zuliana',
    detail: 'Obras historiográficas, ensayos cívicos, anales universitarios y bibliografía de referencia.',
  },
  {
    id: 'metric-digital',
    value: '92.000',
    label: 'Capturas digitales máster',
    detail: 'Imágenes cenitales calibradas bajo normativa ISO 18916 para preservación preventiva.',
  },
];

export const COLLECTION_FUNDS: CollectionFund[] = [
  {
    id: 'archivo-historico',
    title: 'Archivo Histórico',
    fundLabel: 'Sub-Fondo Documental Primario',
    chronology: '1790 – 1950',
    volumeEstimate: '48.500 folios catalogados',
    description:
      'Reúne actas de la Diputación Provincial, copiadores de correspondencia oficial del Ejecutivo Regional, ordenanzas cantonales y expedientes de juntas de beneficencia.',
    highlights: [
      'Libros capitulares y deliberaciones provinciales del siglo XIX',
      'Correspondencia administrativa con cantones de Perijá, Colón y Bolívar',
      'Documentación hospitalaria, instrucción pública y hacienda regional',
    ],
    defaultCategory: 'Manuscritos',
    imageUrl: collectionManuscriptsImg,
    imageAlt: 'Manuscritos originales en tinta ferrogálica sobre papel verjurado del Archivo Histórico',
  },
  {
    id: 'biblioteca-zuliana',
    title: 'Biblioteca de Temas Zulianos',
    fundLabel: 'Fondo Bibliográfico Especializado',
    chronology: '1841 – Actualidad',
    volumeEstimate: '14.200 volúmenes impresos',
    description:
      'Colección consagrada a la producción intelectual, historiográfica y literaria sobre la cuenca del Lago de Maracaibo, incluyendo ediciones príncipe y obras de consulta.',
    highlights: [
      'Clásicos de la historiografía venezolana y zuliana (Baralt, Besson)',
      'Anales de la instalación de la Universidad del Zulia y crónicas urbanas',
      'Colecciones editoriales conmemorativas de imprentas marabinas',
    ],
    defaultCategory: 'Libros Zulianos',
    imageUrl: collectionBibliotecaImg,
    imageAlt: 'Estantería patrimonial de la Biblioteca de Temas Zulianos con tomos empastados',
  },
  {
    id: 'hemeroteca-gacetas',
    title: 'Hemeroteca y Gacetas Oficiales',
    fundLabel: 'Serie Legislativa y Prensa Diaria',
    chronology: '1856 – 1980',
    volumeEstimate: '6.800 ejemplares seriados',
    description:
      'Compila la colección de Gacetas Oficiales del Estado Zulia junto con títulos fundacionales de la prensa comercial, portuaria y literaria de Maracaibo.',
    highlights: [
      'Gacetas Oficiales ordinarias y extraordinarias desde el siglo XIX',
      'Colecciones de El Posta del Comercio, El Fonógrafo y Diario Panorama',
      'Registros portuarios de cabotaje, decretos y legislación regional',
    ],
    defaultCategory: 'Gacetas Oficiales',
    imageUrl: blogPrensaImg,
    imageAlt: 'Tipos móviles tipográficos y prensa histórica en la Hemeroteca del Estado Zulia',
  },
  {
    id: 'preservacion-digitalizacion',
    title: 'Preservación y Digitalización',
    fundLabel: 'Laboratorio Técnico y Resguardo Digital',
    chronology: 'Normativa ISO 18916',
    volumeEstimate: '92.000 imágenes máster',
    description:
      'Unidad técnica encargada de la estabilización fisicoquímica del papel, desacidificación preventiva, control microclimático y captura cenital de alta resolución para consulta pública.',
    highlights: [
      'Digitalización cenital sin estrés mecánico en cunas en V',
      'Conservación preventiva de planos hidrográficos y prensa de gran formato',
      'Guardas neutras libres de ácido certificadas bajo norma internacional',
    ],
    defaultCategory: 'Prensa Histórica',
    imageUrl: collectionPreservacionImg,
    imageAlt: 'Laboratorio de preservación y digitalización documental del AHEZ',
  },
];

export const FEATURED_PIECE: FeaturedPiece = {
  id: 'featured-goz-1898-0514',
  kicker: 'Pieza Documental Destacada del Mes',
  title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N.º 514',
  subtitle:
    'Resoluciones ejecutivas sobre obras del muelle de Maracaibo, alumbrado público urbano y fomento de escuelas primarias de distrito.',
  date: '14 de mayo de 1898',
  fundName: 'Hemeroteca y Gacetas Oficiales',
  referenceCode: 'AHEZ-GOZ-1898-0514',
  conservationState: 'Digitalizado',
  accessibility: 'Consulta libre',
  accessibilityDescription:
    'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
  location: 'Hemeroteca Central · Estante 04 · Caja Neutro 12',
  support: 'Papel impreso tipográfico de época, 16 páginas foliadas',
  dimensions: '31,5 × 22,0 cm (formato cuarto mayor)',
  provenance: 'Imprenta del Estado Zulia · Colección Hemerográfica Oficial (ingreso 1974)',
  description:
    'Ejemplar íntegro correspondiente a la última década del siglo XIX que ilustra la administración portuaria y urbanística de Maracaibo en torno a la calle Comercio y la Plaza Baralt.',
  curatorialNotes:
    'Pieza sometida a limpieza mecánica superficial en seco y consolidación menor de lomo en el Laboratorio de Conservación. Disponible para consulta en facsímil digital y examen presencial bajo protocolo de sala.',
  imageUrl: featuredGacetaImg,
  imageAlt:
    'Ejemplar original de la Gaceta Oficial del Estado Zulia, Año XXVI, N° 514 sobre mesa museográfica',
  caption:
    'Gaceta Oficial del Estado Zulia (14 de mayo de 1898), Año XXVI, N.º 514. Fondo Hemeroteca Oficial.',
};

export const CONSULTATION_STEPS: ConsultationStep[] = [
  {
    number: '01',
    title: 'Identificación referencial en el catálogo',
    description:
      'Localice las piezas documentales, libros zulianos o volúmenes hemerográficos de interés mediante el buscador multi-institución y verifique su sede custodia y signatura topográfica.',
  },
  {
    number: '02',
    title: 'Solicitud de turno y carpeta de consulta',
    description:
      'Seleccione hasta cinco registros pertenecientes a una misma institución custodia y reserve fecha y horario en Sala de Lectura para su preparación anticipada en bóveda.',
  },
  {
    number: '03',
    title: 'Acreditación y normativa de conservación',
    description:
      'Presente su documento de identidad vigente al ingresar. La consulta de piezas anteriores a 1900 requiere uso de guantes de nitrilo, lápiz de grafito y atriles neutros sin flash.',
  },
];

export const ARCHIVAL_DOCUMENTS: ArchivalDocument[] = [
  {
    id: 'doc-dpm-1835',
    title: 'Libro de Actas de la Diputación Provincial de Maracaibo (1831–1845)',
    category: 'Manuscritos',
    recordClass: 'Documento',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    subFondo: 'Archivo Histórico',
    collection: '',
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
    support: 'Papel verjurado europeo, tinta ferrogálica, 214 folios útiles',
    extent: '214 ff. · Bóveda Climatizada A',
    summary:
      'Volumen manuscrito de 214 folios útiles en tinta ferrogálica sobre papel verjurado europeo. Registra ordenanzas fiscales tempranas, designación de preceptores de primeras letras y obras de infraestructura cantonal entre 1831 y 1845.',
    transcriptExcerpt: 'Diputación Provincial, Siglo XIX, Actas Capitulares, Hacienda Local, Maracaibo',
    imageUrl: collectionManuscriptsImg,
  },
  {
    id: 'doc-goz-1898',
    title: 'Gaceta Oficial del Estado Zulia — Año XXVI, N° 514',
    category: 'Gacetas Oficiales',
    recordClass: 'Revista',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    collection: '',
    institution: 'Acervo Histórico',
    date: '1898-05-14',
    year: 1898,
    authors: 'Secretaría General de Gobierno del Estado Zulia',
    authorOrIssuer: 'Secretaría General de Gobierno del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1898-0514',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    accessibilityDescription:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    location: 'Hemeroteca Central · Estante 04 · Caja Neutro 12',
    support: 'Impreso oficial tipográfico, 16 páginas foliadas',
    extent: '16 pp. · Hemeroteca Central',
    summary:
      'Ejemplar impreso de 16 páginas foliadas que compila resoluciones ejecutivas sobre el mantenimiento del muelle de Maracaibo, alumbrado público urbano y partidas para escuelas primarias de distrito.',
    transcriptExcerpt: 'Gaceta Oficial, Muelle de Maracaibo, Instrucción Pública, Siglo XIX',
    imageUrl: featuredGacetaImg,
  },
  {
    id: 'doc-goz-1904',
    title: 'Gaceta Oficial del Estado Zulia — Año XXXI, N° 842',
    category: 'Gacetas Oficiales',
    recordClass: 'Revista',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    collection: '',
    institution: 'Acervo Histórico',
    date: '1904-03-18',
    year: 1904,
    authors: 'Ejecutivo del Estado Zulia',
    authorOrIssuer: 'Ejecutivo del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1904-0842',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    accessibilityDescription:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    location: 'Hemeroteca Central · Estante 05 · Tomo Anual 1904',
    support: 'Tomo anual encuadernado en media piel',
    extent: 'Año XXXI · Hemeroteca Central',
    summary:
      'Normativa regional sobre cabotaje lacustre, derechos de atraque, matrícula de vapores mercantes y señalización de la barra de Maracaibo.',
    transcriptExcerpt: 'Navegación Lacustre, Lago de Maracaibo, Aduana, Reglamentación',
    imageUrl: featuredGacetaImg,
  },
  {
    id: 'doc-baralt-1887',
    title: 'Resumen de la Historia de Venezuela',
    category: 'Libros Zulianos',
    recordClass: 'Libro',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Clásicos de la Historiografía Zuliana',
    institution: 'Casa de la Capitulación',
    date: '1887',
    year: 1887,
    authors: 'Rafael María Baralt; Ramón Díaz',
    authorOrIssuer: 'Rafael María Baralt; Ramón Díaz',
    referenceCode: 'AHEZ-BTZ-0014-BAR',
    conservationState: 'Óptimo',
    accessibility: 'Consulta libre',
    accessibilityDescription:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    location: 'Biblioteca Zuliana · Sala B · Estante 02 · Anaquel 01',
    support: 'Edición impresa empastada, Tomos I–III',
    extent: '3 tomos · Biblioteca Zuliana',
    summary:
      'Obra clásica de la historiografía venezolana redactada por Rafael María Baralt que examina las instituciones coloniales, la emancipación y la organización temprana de la República.',
    transcriptExcerpt: 'Historiografía, Rafael María Baralt, Zulia, Independencia',
    imageUrl: collectionBibliotecaImg,
  },
  {
    id: 'doc-besson-1943',
    title: 'Historia del Estado Zulia',
    category: 'Libros Zulianos',
    recordClass: 'Libro',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Clásicos de la Historiografía Zuliana',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1943–1951',
    year: 1943,
    authors: 'Juan Besson',
    authorOrIssuer: 'Juan Besson',
    referenceCode: 'AHEZ-BTZ-0108-BES',
    conservationState: 'Óptimo',
    accessibility: 'Consulta libre',
    accessibilityDescription:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    location: 'Biblioteca Zuliana · Sala B · Estante 03 · Anaquel 04',
    support: 'Encuadernación holandesa, Tomos I–IV',
    extent: 'Serie completa · Biblioteca Zuliana',
    summary:
      'Investigación monumental sobre el desarrollo histórico del Zulia desde las comunidades originarias de la cuenca hasta la consolidación urbana y petrolera de mediados del siglo XX.',
    transcriptExcerpt: 'Historia Regional, Juan Besson, Maracaibo, Petróleo, Cultura Zuliana',
    imageUrl: collectionBibliotecaImg,
  },
  {
    id: 'doc-fonografo-1898',
    title: 'Diario El Fonógrafo — Edición Matutina de Maracaibo',
    category: 'Prensa Histórica',
    recordClass: 'Revista',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    collection: '',
    institution: 'Acervo Histórico',
    date: '1898-10-24',
    year: 1898,
    authors: 'Eduardo López Rivas (Director)',
    authorOrIssuer: 'Imprenta Americana',
    referenceCode: 'AHEZ-HEM-FON-1898-1024',
    conservationState: 'Delicado — Requiere estabilización',
    accessibility: 'Solo reproducción digital',
    accessibilityDescription:
      'Original resguardado en bóveda por preservación; disponible únicamente mediante facsímil o copia digitalizada.',
    location: 'Hemeroteca Histórica · Estante Horizontal 02 · Bandeja 05',
    support: 'Papel prensa de gran formato encuadernado',
    extent: 'Año XX · N.º 1024',
    summary:
      'Prensa diaria marabina de circulación regional con cobertura sobre alumbrado público, acueducto, vapores en el puerto y avisos literarios.',
    transcriptExcerpt: 'Prensa Histórica, El Fonógrafo, Eduardo López Rivas, Hemerografía',
    imageUrl: blogPrensaImg,
  },
  {
    id: 'doc-panorama-1914',
    title: 'Diario Panorama — Edición Inaugural',
    category: 'Prensa Histórica',
    recordClass: 'Revista',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    subFondo: 'Preservación y Digitalización',
    collection: '',
    institution: 'Acervo Histórico',
    date: '1914-12-01',
    year: 1914,
    authors: 'Ramón Villasmil y colaboradores',
    authorOrIssuer: 'Talleres Gráficos Panorama',
    referenceCode: 'AHEZ-HEM-PAN-1914-0001',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta libre',
    accessibilityDescription:
      'Acceso directo en Sala de Lectura y consulta presencial sin restricciones especiales.',
    location: 'Unidad de Preservación Digital · Estante 01 · Caja 02',
    support: 'Edición facsimilar y captura digital 600 DPI',
    extent: 'Año I · N.º 1',
    summary:
      'Primer número fundacional del diario Panorama editado en Maracaibo en 1914, con boletín agrícola, crónicas municipales y noticias internacionales.',
    transcriptExcerpt: 'Prensa Zuliana, Panorama, Periodismo, 1914',
    imageUrl: collectionPreservacionImg,
  },
  {
    id: 'doc-cartografia-1922',
    title: 'Memoria Hidrológica y Cartografía de la Cuenca del Lago de Maracaibo',
    category: 'Manuscritos',
    recordClass: 'Mapa',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    subFondo: 'Preservación y Digitalización',
    collection: '',
    institution: 'Casa de la Capitulación',
    date: '1922',
    year: 1922,
    authors: 'Comisión Técnica de Ingenieros del Zulia',
    authorOrIssuer: 'Tipografía Panorama · Maracaibo',
    referenceCode: 'AHEZ-PD-CAR-1922-007',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Mapoteca Climatizada · Planera 03 · Gaveta 02',
    support: 'Impreso técnico con 4 láminas cartográficas plegables',
    extent: '78 pp. + 4 láminas · Mapoteca',
    summary:
      'Estudio hidrográfico con cuatro cartas desplegables que detallan profundidades entre Punta de Palmas y San Carlos, así como el circuito fluvial de Encontrados y La Ceiba.',
    transcriptExcerpt: 'Cartografía, Hidrografía, Lago de Maracaibo, Catatumbo, Ingeniería',
    imageUrl: blogCartografiaImg,
  },
  {
    id: 'doc-sec-1869',
    title: 'Copiador de Correspondencia Oficial del Ejecutivo Regional',
    category: 'Manuscritos',
    recordClass: 'Documento',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    subFondo: 'Archivo Histórico',
    collection: '',
    institution: 'Casa de la Capitulación',
    date: '1869',
    year: 1869,
    authors: 'Secretaría General del Estado Soberano del Zulia',
    authorOrIssuer: 'Secretaría General del Estado Soberano del Zulia',
    referenceCode: 'AHEZ-AH-SEC-1869-019',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Bóveda Climatizada A · Estante 02 · Anaquel 01',
    support: 'Libro copiador manuscrito encuadernado en pergamino',
    extent: '180 folios · Bóveda Climatizada A',
    summary:
      'Registro diario de comunicaciones administrativas enviadas a autoridades locales de Perijá, Colón, Bolívar y Maracaibo sobre escuelas públicas y rentas.',
    transcriptExcerpt: 'Correspondencia Oficial, Estado Soberano del Zulia, 1869, Manuscritos',
    imageUrl: collectionManuscriptsImg,
  },
  {
    id: 'doc-ben-1884',
    title: 'Expediente sobre el Hospital de Chiquinquirá y Juntas de Beneficencia',
    category: 'Manuscritos',
    recordClass: 'Documento',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    subFondo: 'Archivo Histórico',
    collection: '',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1884',
    year: 1884,
    authors: 'Junta Administradora de Beneficencia de Maracaibo',
    authorOrIssuer: 'Junta Administradora de Beneficencia de Maracaibo',
    referenceCode: 'AHEZ-AH-BEN-1884-042',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Bóveda Climatizada A · Estante 03 · Caja ISO 18916-08',
    support: 'Legajo manuscrito en guarda libre de ácido ISO 18916',
    extent: '64 folios · Legajo 42',
    summary:
      'Documentación contable y asistencial sobre el funcionamiento de la sala de clínica y dispensario gratuito del Hospital de Chiquinquirá en 1884.',
    transcriptExcerpt: 'Salud Pública, Hospital de Chiquinquirá, Beneficencia, 1884',
    imageUrl: blogConservacionImg,
  },
  {
    id: 'doc-luz-1891',
    title: 'Anales de la Instalación de la Universidad del Zulia',
    category: 'Libros Zulianos',
    recordClass: 'Libro',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    subFondo: 'Biblioteca de Temas Zulianos',
    collection: 'Ediciones Conmemorativas Universitarias',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1891-09-11',
    year: 1891,
    authors: 'Rectorado y Consejo Universitario de LUZ; Francisco Ochoa',
    authorOrIssuer: 'Imprenta Americana',
    referenceCode: 'AHEZ-BTZ-0049-LUZ',
    conservationState: 'Digitalizado',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Biblioteca Zuliana · Sala B · Estante 01 · Vitrina Especial',
    support: 'Edición impresa conmemorativa en papel de algodón',
    extent: '94 páginas · Vitrina Especial',
    summary:
      'Memoria solemne de la instalación de la Universidad del Zulia el 11 de septiembre de 1891 en el antiguo Colegio Federal de Primera Categoría.',
    transcriptExcerpt: 'Universidad del Zulia, Educación Superior, 1891, Francisco Ochoa',
    imageUrl: collectionBibliotecaImg,
  },
  {
    id: 'doc-posta-1856',
    title: 'El Posta del Comercio — Periódico Mercantil y Literario de Maracaibo',
    category: 'Prensa Histórica',
    recordClass: 'Revista',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    subFondo: 'Hemeroteca y Gacetas Oficiales',
    collection: '',
    institution: 'Acervo Histórico',
    date: '1856-07-12',
    year: 1856,
    authors: 'Imprenta de Maracaibo',
    authorOrIssuer: 'Imprenta de Maracaibo',
    referenceCode: 'AHEZ-HEM-POS-1856-0047',
    conservationState: 'Estable — Consulta supervisada',
    accessibility: 'Consulta limitada',
    accessibilityDescription:
      'Requiere uso de guantes de nitrilo, lápiz de grafito, atril neutro y supervisión en sala.',
    location: 'Hemeroteca Histórica · Estante 01 · Carpeta Neutra 04',
    support: 'Papel verjurado en carpeta neutra',
    extent: '4 páginas · N.º 47',
    summary:
      'Hoja mercantil semanal con registros de cabotaje, exportaciones por la Aduana de Maracaibo y ensayos cívicos de mediados del siglo XIX.',
    transcriptExcerpt: 'Prensa Mercantil, Aduana, Café y Cacao, 1856',
    imageUrl: blogPrensaImg,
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
    featuredImage: blogActasImg,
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
    featuredImage: blogCartografiaImg,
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
    featuredImage: blogPrensaImg,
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
    featuredImage: blogConservacionImg,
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
    featuredImage: featuredGacetaImg,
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
  },
];

export const PRESS_CATEGORIES: string[] = [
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
    featuredImage: featuredGacetaImg,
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
        heading: 'Alcance de la entrega documental',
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
    featuredImage: blogCartografiaImg,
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
    featuredImage: instUrdanetaImg,
    featuredImageAlt:
      'Sala museográfica del Museo Histórico Rafael Urdaneta en Maracaibo con vitrinas iluminadas',
    featuredImageCaption:
      'Vista de la sala expositiva con control microclimático en el Museo Histórico Rafael Urdaneta.',
    relatedReferenceCode: 'AHEZ-AH-DPM-1835-003',
    summary:
      'La exposición presenta el proceso de estabilización de las actas provinciales tempranas del Zulia, acercando al público escolar e investigadores la materialidad del papel verjurado y las tintas ferrogálicas.',
    sections: [
      {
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
    featuredImage: instAcervoImg,
    featuredImageAlt:
      'Edificio sede del Acervo Histórico del Estado Zulia en el casco central de Maracaibo',
    featuredImageCaption:
      'Sede institucional del Acervo Histórico del Estado Zulia, Av. Obispo Lazo, Maracaibo.',
    summary:
      'Invitamos a historiadores, archiveros, cronistas y tesistas universitarios a postular artículos originales sustentados en expedientes manuscritos, prensa decimonónica o bibliografía zuliana de nuestra red.',
    sections: [
      {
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
  },
];
