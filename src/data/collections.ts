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
import type {
  ArchivalDocument,
  BulletinEntry,
  BulletinItemType,
  CollectionFund,
  ConsultationStep,
  DocumentCategory,
  FeaturedPiece,
  InstitutionInfo,
  InstitutionalBranch,
  InstitutionalMetric,
} from '../types/archive';

export const DEFAULT_INSTITUTIONS: string[] = [
  'Acervo Histórico',
  'Casa de la Capitulación',
  'Museo Histórico Rafael Urdaneta',
];

export const INSTITUTION_INFO: InstitutionInfo = {
  name: 'Acervo Histórico del Estado Zulia',
  subtitle: 'Ente Rector de la Política Archivística Regional',
  city: 'Maracaibo, Estado Zulia, Venezuela',
  address: 'Av. El Milagro con Calle 93 (Padilla), Edificio Palacio de Cóndores, PB',
  hours: 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.',
  email: 'consultas@acervohistoricozulia.gob.ve',
  phone: '+58 (261) 722-4810',
  readingRoomCapacity: '16 puestos de lectura con mesas para consulta de gran formato',
};

export const HERO_MEDIA = {
  imageUrl: heroArchiveImg,
  imageAlt:
    'Sala de consulta e investigadores examinando volúmenes históricos en el Acervo Histórico del Estado Zulia',
  caption:
    'Sala de lectura y estantería patrimonial de los fondos documentales y bibliográficos del Estado Zulia, Maracaibo.',
};

export const ARCHIVE_CATEGORIES: DocumentCategory[] = [
  'Todo',
  'Gacetas Oficiales',
  'Prensa Histórica',
  'Libros Zulianos',
  'Manuscritos',
];

export const BULLETIN_CATEGORIES: BulletinItemType[] = [
  'Todo',
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];

export const INSTITUTIONAL_METRICS: InstitutionalMetric[] = [
  {
    id: 'metric-folios',
    value: '284.000+',
    label: 'Folios y expedientes históricos',
    detail: 'Actas provinciales, protocolos y legajos coloniales y republicanos desde 1775.',
  },
  {
    id: 'metric-gacetas',
    value: '1878–2026',
    label: 'Serie hemerográfica oficial',
    detail: 'Colección continua de Gacetas Oficiales del Estado Zulia y prensa marabina.',
  },
  {
    id: 'metric-biblioteca',
    value: '18.400',
    label: 'Volúmenes zulianos catalogados',
    detail: 'Ediciones de historia regional, literatura, geografía y cronistas del Lago.',
  },
  {
    id: 'metric-instituciones',
    value: '3 sedes',
    label: 'Red patrimonial articulada',
    detail: 'Acervo Histórico, Casa de la Capitulación y Museo Histórico Rafael Urdaneta.',
  },
];

export const INSTITUTIONAL_BRANCHES: InstitutionalBranch[] = [
  {
    id: 'acervo-historico',
    indexLabel: '01 · Ente Rector',
    roleLabel: 'Política Archivística y Fondo Documental',
    name: 'Acervo Histórico',
    description:
      'Sede rectora de la política archivística del Estado Zulia. Custodia los fondos manuscritos provinciales, las Gacetas Oficiales desde el siglo XIX, la prensa histórica y la Biblioteca de Temas Zulianos.',
    servicesHeading: 'Fondos bajo custodia',
    services: [
      'Archivo Histórico de la Provincia de Maracaibo (ss. XVIII–XX)',
      'Hemeroteca Oficial del Estado Zulia y prensa marabina',
      'Biblioteca de Temas Zulianos y Laboratorio de Conservación',
    ],
    imageUrl: instAcervoImg,
    imageAlt: 'Sala de archivo y consulta documental del Acervo Histórico del Estado Zulia',
    actionLabel: 'Explorar colección en catálogo',
    targetSectionId: 'catalogo',
  },
  {
    id: 'casa-capitulacion',
    indexLabel: '02 · Monumento Histórico Nacional',
    roleLabel: 'Memoria Colonial y Tratado de 1823',
    name: 'Casa de la Capitulación',
    description:
      'Residencia colonial emblemática frente a la Plaza Bolívar donde en 1823 se firmó el Tratado de Capitulación tras la Batalla Naval del Lago de Maracaibo. Conserva colección documental, cartográfica y bibliográfica sobre el período colonial e independentista.',
    servicesHeading: 'Fondos bajo custodia',
    services: [
      'Documentación de la Intendencia y Capitanía de Maracaibo (1775–1823)',
      'Fondo de la Batalla Naval del Lago y Tratado de Capitulación',
      'Cartografía histórica y mobiliario documental del siglo XIX',
    ],
    imageUrl: instCapitulacionImg,
    imageAlt: 'Fachada patrimonial e interior documental de la Casa de la Capitulación en Maracaibo',
    actionLabel: 'Explorar colección en catálogo',
    targetSectionId: 'catalogo',
  },
  {
    id: 'museo-urdaneta',
    indexLabel: '03 · Museo Histórico',
    roleLabel: 'Legado Urdanetiano y Bolivariano',
    name: 'Museo Histórico Rafael Urdaneta',
    description:
      'Institución consagrada al estudio y difusión de la vida, correspondencia, campañas militares y obra civil del General en Jefe Rafael Urdaneta. Resguarda piezas bibliográficas, impresos oficiales y fondos iconográficos de la época emancipadora.',
    servicesHeading: 'Fondos bajo custodia',
    services: [
      'Epistolario y documentos militares del General Rafael Urdaneta',
      'Biblioteca Bolivariana y de Historia de la Independencia',
      'Fondo iconográfico, medallero y prensa conmemorativa zuliana',
    ],
    imageUrl: instUrdanetaImg,
    imageAlt: 'Salas de exhibición y biblioteca histórica del Museo Histórico Rafael Urdaneta',
    actionLabel: 'Explorar colección en catálogo',
    targetSectionId: 'catalogo',
  },
];

export const COLLECTION_FUNDS: CollectionFund[] = [
  {
    id: 'archivo-historico',
    title: 'Archivo Histórico',
    fundLabel: 'Fondo Documental Primario',
    chronology: '1775 – 1958',
    volumeEstimate: '1.420 cajas y legajos',
    description:
      'Documentación original de la Provincia de Maracaibo, la Diputación Provincial, actas de cabildo, correspondencia gubernamental, causas civiles y registros portuarios.',
    highlights: [
      'Actas de la Diputación Provincial y Concejo Municipal (1830–1899)',
      'Correspondencia de Gobernadores y Jefaturas Civiles',
      'Expedientes de navegación lacustre, aduanas y comercio del café',
    ],
    defaultCategory: 'Manuscritos',
    imageUrl: collectionManuscriptsImg,
    imageAlt: 'Manuscritos históricos encuadernados del Archivo Histórico del Zulia',
  },
  {
    id: 'biblioteca-zuliana',
    title: 'Biblioteca de Temas Zulianos',
    fundLabel: 'Colección Bibliográfica Especializada',
    chronology: '1841 – 2026',
    volumeEstimate: '18.400 títulos',
    description:
      'Repertorio bibliográfico fundamental sobre historia, literatura, etnografía, derecho, arquitectura y geografía del Estado Zulia y la cuenca del Lago de Maracaibo.',
    highlights: [
      'Primeras ediciones de Rafael María Baralt, Udón Pérez y Jesús Enrique Lossada',
      'Obras completas de cronistas zulianos e historia petrolera del Zulia',
      'Tesis universitarias históricas, folletos conmemorativos y anuarios',
    ],
    defaultCategory: 'Libros Zulianos',
    imageUrl: collectionBibliotecaImg,
    imageAlt: 'Estantería de ediciones históricas en la Biblioteca de Temas Zulianos',
  },
  {
    id: 'hemeroteca-gacetas',
    title: 'Hemeroteca y Gacetas Oficiales',
    fundLabel: 'Publicaciones Oficiales y Prensa',
    chronology: '1878 – 2026',
    volumeEstimate: '4.600 tomos encuadernados',
    description:
      'Colección hemerográfica seriada de las Gacetas Oficiales del Estado Zulia junto a ejemplares fundacionales de El Fonógrafo, Panorama, La Universidad del Zulia y diarios regionales.',
    highlights: [
      'Colección oficial de Gacetas del Estado Zulia desde finales del siglo XIX',
      'Ejemplares del diario El Fonógrafo y El Avisador Maracaibero',
      'Suplementos culturales, boletines estadísticos y decretos ejecutivos',
    ],
    defaultCategory: 'Gacetas Oficiales',
    imageUrl: featuredGacetaImg,
    imageAlt: 'Tomo histórico de la Gaceta Oficial del Estado Zulia en mesa de consulta',
  },
  {
    id: 'preservacion-digitalizacion',
    title: 'Preservación y Digitalización',
    fundLabel: 'Laboratorio Técnico de Conservación',
    chronology: 'Programa continuo',
    volumeEstimate: '42.000 imágenes maestras',
    description:
      'Unidad dedicada a la estabilización física, desacidificación, encuadernación archivística y reproducción digital de alta resolución de piezas frágiles o de alta demanda.',
    highlights: [
      'Digitalización sin contacto de mapas, planos urbanos y manuscritos frágiles',
      'Control microclimático y estabilización de papel con tintas ferrogálicas',
      'Reproducción certificada para investigadores acreditados',
    ],
    defaultCategory: 'Todo',
    imageUrl: collectionPreservacionImg,
    imageAlt: 'Equipos de digitalización y conservación preventiva de documentos antiguos',
  },
];

export const FEATURED_PIECE: FeaturedPiece = {
  id: 'featured-gaceta-1899',
  kicker: 'Pieza Documental Destacada · Siglo XIX',
  title: 'Gaceta Oficial del Estado Zulia — Año XX, Núm. 1.042 (1899)',
  subtitle:
    'Edición original impresa en Maracaibo con decretos ejecutivos sobre reorganización administrativa, alumbrado público y obras del Puerto de Maracaibo.',
  date: '14 de octubre de 1899',
  fundName: 'Hemeroteca y Gacetas Oficiales',
  referenceCode: 'AHEZ-GOZ-1899-1042',
  conservationState: 'Estable — Encuadernación en media piel y papel trapo limpio',
  support: 'Papel verjurado impreso a dos columnas en prensa tipográfica',
  dimensions: '42 cm × 29 cm · 8 páginas foliadas',
  provenance: 'Acervo Histórico del Estado Zulia · Fondo Imprenta del Estado',
  description:
    'Este ejemplar permite reconstruir la cotidianidad jurídica y urbana de Maracaibo en el umbral del siglo XX, registrando licitaciones portuarias, presupuestos escolares y ordenanzas de sanidad pública.',
  curatorialNotes:
    'El volumen fue estabilizado en el Laboratorio de Conservación en 2024 mediante limpieza mecánica en seco y refuerzo de lomo con papel japonés, quedando disponible tanto para consulta presencial supervisada como para inspección digital en sala.',
  imageUrl: featuredGacetaImg,
  imageAlt: 'Ejemplar original de la Gaceta Oficial del Estado Zulia de 1899 sobre atril de consulta',
  caption:
    'Gaceta Oficial del Estado Zulia (1899). Ejemplar custodiado en bóveda climatizada del Acervo Histórico.',
};

export const CONSULTATION_STEPS: ConsultationStep[] = [
  {
    number: '01',
    title: 'Identificación en catálogo',
    description:
      'Localice la signatura topográfica de las piezas que desea revisar por institución, colección o autor antes de programar su visita.',
  },
  {
    number: '02',
    title: 'Solicitud de turno en sala',
    description:
      'Seleccione fecha y bloque horario desde el portal público para que el personal de custodia prepare las unidades documentales con antelación.',
  },
  {
    number: '03',
    title: 'Consulta presencial normada',
    description:
      'Presente documento de identidad vigente al ingresar. En sala rige uso exclusivo de lápiz de grafito, atril y guantes para piezas anteriores a 1900.',
  },
];

export const ARCHIVAL_DOCUMENTS: ArchivalDocument[] = [
  {
    id: 'doc-01',
    title: 'Gaceta Oficial del Estado Zulia. Serie Completa 1898–1902',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    collection: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1898–1902',
    year: 1898,
    authors: 'Imprenta Oficial del Estado Zulia',
    authorOrIssuer: 'Imprenta Oficial del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1898-04',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Tomo encuadernado en cartoné y lomo de tela',
    extent: '412 páginas · Formato gran folio',
    summary:
      'Decretos ejecutivos, resoluciones de Hacienda, contratos portuarios y nombramientos municipales de Maracaibo.',
    transcriptExcerpt:
      '«Resolución por la cual se dispone la inspección mensual de los muelles del Lago y la reparación de la Aduana Principal de Maracaibo.»',
  },
  {
    id: 'doc-02',
    title: 'Resumen de la Historia de Venezuela (Edición de París, 1841)',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    collection: 'Biblioteca de Temas Zulianos',
    institution: 'Acervo Histórico',
    date: '1841',
    year: 1841,
    authors: 'Rafael María Baralt · Ramón Díaz',
    authorOrIssuer: 'Rafael María Baralt · Ramón Díaz',
    referenceCode: 'AHEZ-BTZ-0012-BAR',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Impreso en papel de trapo, encuadernación en piel época',
    extent: '3 volúmenes en octavo mayor',
    summary:
      'Primera edición parisina en la Imprenta de H. Fournier y Compañía con litografías originales de próceres de la independencia.',
    transcriptExcerpt:
      '«Maracaibo, situada a orillas del hermoso lago que lleva su nombre, conserva en sus anales la constancia de su comercio y cultura.»',
  },
  {
    id: 'doc-03',
    title: 'Diario El Fonógrafo: Colección Conmemorativa del Centenario',
    category: 'Prensa Histórica',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    collection: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1911',
    year: 1911,
    authors: 'Eduardo López Rivas (Director)',
    authorOrIssuer: 'Eduardo López Rivas (Director)',
    referenceCode: 'AHEZ-HEM-FON-1911',
    conservationState: 'Digitalizado',
    support: 'Prensa diaria encuadernada y copia maestra TIFF',
    extent: '365 números en 2 tomos',
    summary:
      'Crónicas urbanas de Maracaibo, cartelera teatral del Teatro Baralt, avisos navieros y correspondencia literaria.',
    transcriptExcerpt:
      '«Anoche se estrenó en el Teatro Baralt la velada literaria en honor al Centenario, con concurrencia de las corporaciones académicas de la ciudad.»',
  },
  {
    id: 'doc-04',
    title: 'Actas de la Diputación Provincial de Maracaibo (1832–1845)',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    collection: 'Archivo Histórico',
    institution: 'Casa de la Capitulación',
    date: '1832–1845',
    year: 1832,
    authors: 'Diputación Provincial de Maracaibo',
    authorOrIssuer: 'Diputación Provincial de Maracaibo',
    referenceCode: 'AHEZ-AH-DPM-019',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Manuscrito sobre papel sellado con tinta ferrogálica',
    extent: '186 folios manuscritos rectos y vueltos',
    summary:
      'Ordenanzas sobre caminos vecinales hacia Perijá y Trujillo, escuelas de primeras letras y rentas municipales.',
    transcriptExcerpt:
      '«En la sala capitular de Maracaibo, reunidos los señores diputados provinciales, se acordó destinar fondos para la escuela pública de San Juan de Dios.»',
  },
  {
    id: 'doc-05',
    title: 'Historia del Estado Zulia (Tomo I y II)',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    collection: 'Biblioteca de Temas Zulianos',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1957',
    year: 1957,
    authors: 'Juan Besson',
    authorOrIssuer: 'Juan Besson',
    referenceCode: 'AHEZ-BTZ-0108-BES',
    conservationState: 'Óptimo',
    support: 'Impreso moderno, encuadernación en percalina azul',
    extent: '2 volúmenes ilustrados',
    summary:
      'Obra de referencia historiográfica sobre la evolución política, económica y cultural del territorio zuliano desde el período colonial.',
    transcriptExcerpt:
      '«Las fuentes primarias de los archivos locales ofrecen testimonio directo del tránsito de la provincia hacia la modernidad republicana.»',
  },
  {
    id: 'doc-06',
    title: 'Plano Hidrográfico y Comercial de la Barra y Lago de Maracaibo',
    category: 'Manuscritos',
    fundId: 'preservacion-digitalizacion',
    fundName: 'Preservación y Digitalización',
    collection: 'Preservación y Digitalización',
    institution: 'Acervo Histórico',
    date: '1887',
    year: 1887,
    authors: 'Comisión de Fomento e Ingenieros del Estado',
    authorOrIssuer: 'Comisión de Fomento e Ingenieros del Estado',
    referenceCode: 'AHEZ-PD-MAP-007',
    conservationState: 'Digitalizado',
    support: 'Plano entelado a tinta y acuarela, digitalizado a 600 ppp',
    extent: '1 hoja de 92 cm × 64 cm',
    summary:
      'Levantamiento batimétrico de los canales de acceso al Lago, ubicación de faros, muelles y rutas de vapores.',
    transcriptExcerpt:
      '«Canal de San Carlos: sonda mínima verificada en pleamar y señalización de bajos arenosos frente a la Isla de Zapara.»',
  },
  {
    id: 'doc-07',
    title: 'Gaceta Oficial del Estado Zulia — Ley de División Político-Territorial',
    category: 'Gacetas Oficiales',
    fundId: 'hemeroteca-gacetas',
    fundName: 'Hemeroteca y Gacetas Oficiales',
    collection: 'Hemeroteca y Gacetas Oficiales',
    institution: 'Acervo Histórico',
    date: '1924',
    year: 1924,
    authors: 'Asamblea Legislativa del Estado Zulia',
    authorOrIssuer: 'Asamblea Legislativa del Estado Zulia',
    referenceCode: 'AHEZ-GOZ-1924-318',
    conservationState: 'Óptimo',
    support: 'Impreso oficial encuadernado',
    extent: '64 páginas',
    summary:
      'Delimitación de los distritos Maracaibo, Bolívar, Colón, Mara, Miranda, Páez, Perijá, Sucre y Urdaneta.',
    transcriptExcerpt:
      '«Artículo 1°. El territorio del Estado Zulia se divide para su régimen político y administrativo en nueve distritos y sus respectivas parroquias.»',
  },
  {
    id: 'doc-08',
    title: 'Registro de Entradas Marítimas y Aduana de Maracaibo (1874)',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    collection: 'Archivo Histórico',
    institution: 'Casa de la Capitulación',
    date: '1874',
    year: 1874,
    authors: 'Administración de Aduana de Maracaibo',
    authorOrIssuer: 'Administración de Aduana de Maracaibo',
    referenceCode: 'AHEZ-AH-ADU-1874',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Libro foliado manuscrito en pasta dura',
    extent: '240 folios',
    summary:
      'Asientos diarios de goletas, bergantines y vapores procedentes de Curazao, Nueva York y puertos europeos con carga de exportación.',
    transcriptExcerpt:
      '«Entró en puerto goleta nacional procedente de La Guaira y Curazao consignada a la casa comercial de esta plaza con carga general.»',
  },
  {
    id: 'doc-09',
    title: 'Capitulación de Maracaibo de 1823: Actas y Ratificación de Morales',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    collection: 'Archivo Histórico',
    institution: 'Casa de la Capitulación',
    date: '1823',
    year: 1823,
    authors: 'Comisionados del Ejército Republicano y Capitanía General',
    authorOrIssuer: 'Comisionados del Ejército Republicano y Capitanía General',
    referenceCode: 'AHEZ-CC-CAP-1823',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Copia testimoniada coetánea en pliego de papel sellado',
    extent: '38 folios encuadernados',
    summary:
      'Instrumento diplomático y militar suscrito en la Casa de la Capitulación tras la victoria naval patriota del 24 de julio de 1823 en el Lago de Maracaibo.',
    transcriptExcerpt:
      '«En la ciudad de Maracaibo, a tres de agosto de mil ochocientos veinte y tres, reunidos los comisionados para acordar los artículos de capitulación de esta plaza.»',
  },
  {
    id: 'doc-10',
    title: 'Memorias del General Rafael Urdaneta y Documentos de la Campaña Admirable',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    collection: 'Biblioteca de Temas Zulianos',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1888',
    year: 1888,
    authors: 'Amenodoro Urdaneta · Nephtalí Urdaneta',
    authorOrIssuer: 'Amenodoro Urdaneta · Nephtalí Urdaneta',
    referenceCode: 'AHEZ-MHU-0041-URD',
    conservationState: 'Estable — Consulta supervisada',
    support: 'Edición decimonónica impresa en Caracas, empastado en tela azul',
    extent: '620 páginas',
    summary:
      'Compilación anotada de los apuntamientos autobiográficos, partes de campaña y correspondencia política del General en Jefe Rafael Urdaneta.',
    transcriptExcerpt:
      '«Ningún sacrificio estimé excesivo cuando se trataba de sostener la unión republicana y el honor de las armas libertadoras.»',
  },
  {
    id: 'doc-11',
    title: 'Epistolario Selecto y Órdenes Generales del General Rafael Urdaneta (1815–1845)',
    category: 'Manuscritos',
    fundId: 'archivo-historico',
    fundName: 'Archivo Histórico',
    collection: 'Archivo Histórico',
    institution: 'Museo Histórico Rafael Urdaneta',
    date: '1815–1845',
    year: 1815,
    authors: 'General en Jefe Rafael Urdaneta',
    authorOrIssuer: 'General en Jefe Rafael Urdaneta',
    referenceCode: 'AHEZ-MHU-EPI-014',
    conservationState: 'Digitalizado',
    support: 'Expediente facsimilar y copia digital maestra en alta resolución',
    extent: '114 folios catalogados',
    summary:
      'Cartas oficiales sobre defensa de la frontera occidental, gobernación de Maracaibo y organización administrativa de la República.',
    transcriptExcerpt:
      '«Cuartel General en Maracaibo: disponga V. S. el inventario puntual de pertrechos y el socorro de las guarniciones del Lago.»',
  },
  {
    id: 'doc-12',
    title: 'La Universidad del Zulia: Anales de su Instalación y Primeras Cátedras',
    category: 'Libros Zulianos',
    fundId: 'biblioteca-zuliana',
    fundName: 'Biblioteca de Temas Zulianos',
    collection: 'Biblioteca de Temas Zulianos',
    institution: 'Acervo Histórico',
    date: '1891',
    year: 1891,
    authors: 'Francisco Ochoa (Rector Fundador)',
    authorOrIssuer: 'Francisco Ochoa (Rector Fundador)',
    referenceCode: 'AHEZ-BTZ-0049-LUZ',
    conservationState: 'Óptimo',
    support: 'Edición conmemorativa tipográfica de Maracaibo',
    extent: '148 páginas',
    summary:
      'Discursos inaugurales del 11 de septiembre de 1891, nómina de catedráticos fundadores y reglamento de facultades.',
    transcriptExcerpt:
      '«Queda solemnemente instalada la Universidad del Zulia como foco permanente de ciencia, derecho y letras para todo el occidente.»',
  },
];

export const BULLETIN_ENTRIES: BulletinEntry[] = [
  {
    id: 'bol-01',
    slug: 'actas-diputacion-provincial-maracaibo-1832',
    articleNumber: 'ARTÍCULO 01',
    type: 'Paleografía y Diplomática',
    edition: 'Núm. 42 · Año XVI',
    date: 'Marzo 2026',
    title: 'Las Actas de la Diputación Provincial de Maracaibo (1832–1845): gobierno local, escuelas y caminos',
    subtitle:
      'Estudio diplomático y transcripción comentada del libro capitular que documenta la organización municipal tras la reconstitución republicana de Venezuela.',
    author: {
      name: 'Dra. Carmen Elena Villalobos',
      role: 'Paleógrafa Titular',
      affiliation: 'Acervo Histórico del Estado Zulia',
    },
    authorOrVenue: 'Dra. Carmen Elena Villalobos · Acervo Histórico',
    readingTimeOrSchedule: '8 min de lectura',
    tags: ['Actas Provinciales', 'Siglo XIX', 'Paleografía', 'Instrucción Pública'],
    featuredImage: blogActasImg,
    featuredImageAlt:
      'Folio manuscrito original de las Actas de la Diputación Provincial de Maracaibo de 1832',
    featuredImageCaption:
      'Folio 14r del libro de Actas de la Diputación Provincial (AHEZ-AH-DPM-019).',
    summary:
      'El análisis paleográfico de las primeras sesiones provinciales revela cómo el cabildo maracaibero articuló presupuestos escolares, mantenimiento de calzadas y arbitrios sobre el tráfico lacustre.',
    pullQuote: {
      text: 'Cada ordenanza de la Diputación Provincial traducía en presupuesto concreto la aspiración ciudadana de sostener escuelas de primeras letras en las parroquias del Lago.',
      attribution: 'Dra. Carmen Elena Villalobos, estudio introductorio al Legajo 019',
    },
    sections: [
      {
        heading: 'Estructura diplomática y escribanía capitular',
        paragraphs: [
          'El volumen AHEZ-AH-DPM-019 reúne ciento ochenta y seis folios en papel sellado de cuarto grado, redactados en letra procesal encadenada tardía con tinta ferrogálica de notable permanencia cromática.',
          'Cada sesión consigna la fórmula de apertura en la Sala Capitular, el quórum de diputados por cantón y el margen izquierdo reservado para extractar la materia tratada.',
        ],
      },
      {
        heading: 'Infraestructura lacustre e instrucción pública',
        paragraphs: [
          'Entre 1834 y 1842 predominan los acuerdos dedicados al sostenimiento de las escuelas de Santa Bárbara, San Juan de Dios y El Empedrado, junto a reparaciones en los embarcaderos de Gibraltar y Puertos de Altagracia.',
        ],
      },
    ],
    bodyParagraphs: [
      'El volumen AHEZ-AH-DPM-019 reúne ciento ochenta y seis folios en papel sellado de cuarto grado, redactados en letra procesal encadenada tardía con tinta ferrogálica.',
    ],
    sources: [
      {
        id: 'src-bol-01-a',
        sourceType: 'Fuente primaria',
        citation: 'Actas de la Diputación Provincial de Maracaibo (1832–1845), fols. 1r–186v.',
        archiveCode: 'AHEZ-AH-DPM-019',
      },
      {
        id: 'src-bol-01-b',
        sourceType: 'Bibliografía',
        citation: 'Besson, Juan. Historia del Estado Zulia, Tomo II. Maracaibo, 1957.',
        archiveCode: 'AHEZ-BTZ-0108-BES',
      },
    ],
    relatedReferenceCode: 'AHEZ-AH-DPM-019',
    doiOrFolio: 'BOL-AHEZ-2026-042-01',
  },
  {
    id: 'bol-02',
    slug: 'cartografia-hidrografica-barra-maracaibo-1887',
    articleNumber: 'ARTÍCULO 02',
    type: 'Cartografía y Economía',
    edition: 'Núm. 42 · Año XVI',
    date: 'Febrero 2026',
    title: 'Sondas, faros y vapores: el Plano Hidrográfico de la Barra de Maracaibo de 1887',
    subtitle:
      'Lectura técnica de la cartografía náutica conservada en el Laboratorio de Digitalización para comprender el circuito exportador del café andino.',
    author: {
      name: 'Ing. Hist. Marcos Tulio Parra',
      role: 'Investigador de Cartografía Histórica',
      affiliation: 'Acervo Histórico del Estado Zulia',
    },
    authorOrVenue: 'Ing. Hist. Marcos Tulio Parra',
    readingTimeOrSchedule: '6 min de lectura',
    tags: ['Cartografía', 'Lago de Maracaibo', 'Aduana', 'Comercio Marítimo'],
    featuredImage: blogCartografiaImg,
    featuredImageAlt:
      'Plano hidrográfico acuarelado de la Barra y el Lago de Maracaibo fechado en 1887',
    featuredImageCaption:
      'Detalle de la Isla de Zapara y canal de San Carlos en el plano AHEZ-PD-MAP-007.',
    summary:
      'El levantamiento de 1887 documenta los calados críticos entre el Castillo de San Carlos y la ciudad portuaria de Maracaibo durante el auge del tráfico de vapores.',
    sections: [
      {
        heading: 'Batimetría y navegación de gran calado',
        paragraphs: [
          'La hoja cartográfica de 92 por 64 centímetros registra sondeos en pies ingleses a lo largo del canal principal, diferenciando bancos arenosos estacionales y rutas de balizamiento nocturno.',
        ],
      },
    ],
    bodyParagraphs: [
      'La hoja cartográfica de 92 por 64 centímetros registra sondeos a lo largo del canal principal de la Barra de Maracaibo.',
    ],
    sources: [
      {
        id: 'src-bol-02-a',
        sourceType: 'Fuente primaria',
        citation: 'Plano Hidrográfico y Comercial de la Barra y Lago de Maracaibo (1887).',
        archiveCode: 'AHEZ-PD-MAP-007',
      },
      {
        id: 'src-bol-02-b',
        sourceType: 'Fuente primaria',
        citation: 'Registro de Entradas Marítimas y Aduana de Maracaibo (1874).',
        archiveCode: 'AHEZ-AH-ADU-1874',
      },
    ],
    relatedReferenceCode: 'AHEZ-PD-MAP-007',
    doiOrFolio: 'BOL-AHEZ-2026-042-02',
  },
  {
    id: 'bol-03',
    slug: 'estabilizacion-papel-tintas-ferrogalicas',
    articleNumber: 'ARTÍCULO 03',
    type: 'Conservación Científica',
    edition: 'Núm. 41 · Año XV',
    date: 'Enero 2026',
    title: 'Protocolos de conservación preventiva para tintas ferrogálicas y papel sellado del siglo XIX',
    subtitle:
      'Informe técnico del Laboratorio de Conservación sobre control de pH, limpieza mecánica y digitalización sin contacto.',
    author: {
      name: 'Lic. Mariana Urdaneta Rincón',
      role: 'Coordinadora de Conservación',
      affiliation: 'Laboratorio Técnico AHEZ',
    },
    authorOrVenue: 'Lic. Mariana Urdaneta Rincón',
    readingTimeOrSchedule: '5 min de lectura',
    tags: ['Conservación', 'Digitalización', 'Tintas Ferrogálicas'],
    featuredImage: blogConservacionImg,
    featuredImageAlt:
      'Mesa técnica de restauración documental con herramientas de conservación preventiva',
    featuredImageCaption:
      'Proceso de estabilización en seco y consolidación de bordes en folios decimonónicos.',
    summary:
      'Las intervenciones no invasivas y la captura maestra a 600 ppp permiten preservar manuscritos vulnerables sin interrumpir el servicio a investigadores.',
    sections: [
      {
        heading: 'Diagnóstico de acidez y migración férrica',
        paragraphs: [
          'Antes de someter cualquier legajo a digitalización, el equipo mide el pH superficial del soporte y evalúa el halo de oxidación alrededor de los trazos de tinta.',
        ],
      },
    ],
    bodyParagraphs: [
      'Antes de someter cualquier legajo a digitalización, el equipo mide el pH superficial del soporte.',
    ],
    sources: [
      {
        id: 'src-bol-03-a',
        sourceType: 'Fuente primaria',
        citation: 'Expediente técnico de estabilización AHEZ-LAB-2025-11.',
        archiveCode: 'AHEZ-PD-MAP-007',
      },
    ],
    relatedReferenceCode: 'AHEZ-GOZ-1898-04',
    doiOrFolio: 'BOL-AHEZ-2026-041-03',
  },
  {
    id: 'bol-04',
    slug: 'diario-el-fonografo-vida-cultural-maracaibo-1911',
    articleNumber: 'ARTÍCULO 04',
    type: 'Hemerografía',
    edition: 'Núm. 41 · Año XV',
    date: 'Diciembre 2025',
    title: 'Crónica urbana y modernidad tipográfica en El Fonógrafo de Maracaibo (1911)',
    subtitle:
      'Revisión hemerográfica de los avisos mercantiles, veladas del Teatro Baralt y correspondencia intelectual del Centenario.',
    author: {
      name: 'Prof. Luis Guillermo Fuenmayor',
      role: 'Investigador Hemerográfico',
      affiliation: 'Acervo Histórico del Estado Zulia',
    },
    authorOrVenue: 'Prof. Luis Guillermo Fuenmayor',
    readingTimeOrSchedule: '7 min de lectura',
    tags: ['El Fonógrafo', 'Hemerografía', 'Teatro Baralt', 'Maracaibo'],
    featuredImage: blogPrensaImg,
    featuredImageAlt:
      'Ejemplar encuadernado de prensa histórica marabina del año 1911 en mesa de lectura',
    featuredImageCaption:
      'Portada del tomo conmemorativo de El Fonógrafo (AHEZ-HEM-FON-1911).',
    summary:
      'La colección de 1911 ofrece una radiografía precisa del intercambio cultural, la imprenta zuliana y las redes comerciales de Maracaibo.',
    sections: [
      {
        heading: 'Prensa, imprenta y esfera pública regional',
        paragraphs: [
          'Los talleres tipográficos dirigidos por Eduardo López Rivas convirtieron las páginas de El Fonógrafo en un foro privilegiado para historiadores, poetas y cronistas locales.',
        ],
      },
    ],
    bodyParagraphs: [
      'Los talleres tipográficos dirigidos por Eduardo López Rivas hicieron de El Fonógrafo un foro regional.',
    ],
    sources: [
      {
        id: 'src-bol-04-a',
        sourceType: 'Hemerografía',
        citation: 'El Fonógrafo. Maracaibo, Año XXXII, enero–diciembre de 1911.',
        archiveCode: 'AHEZ-HEM-FON-1911',
      },
    ],
    relatedReferenceCode: 'AHEZ-HEM-FON-1911',
    doiOrFolio: 'BOL-AHEZ-2025-041-04',
  },
];
