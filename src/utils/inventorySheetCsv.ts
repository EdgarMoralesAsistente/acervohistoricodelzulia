import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/browser';
import readXlsxFile, { type CellValue } from 'read-excel-file/browser';
import type { InventoryClassType, InventoryRecord } from '../types/archive';
import { getInstitutionSiglas } from './institutionIds';

export type InventoryImportRowPayload = Omit<InventoryRecord, 'id' | 'updatedAt' | 'qrPayload'>;

export interface ParsedSheetRowResult {
  rowNumber: number;
  isSampleRow: boolean;
  isValid: boolean;
  validationError?: string;
  payload: InventoryImportRowPayload;
}

export interface ParsedInventorySheetResult {
  rows: ParsedSheetRowResult[];
  error?: string;
}

export const GOOGLE_SHEETS_TEMPLATE_HEADERS = [
  'ID o Registro',
  'Fecha de registro',
  'Analista',
  'Clase',
  'Institución',
  'Título',
  'Sub-Título',
  'Edición',
  'Colección',
  'Tomo',
  'Volúmen',
  'Cantidad de ejemplares',
  'Autor(es)',
  'Resumen Analítico',
  'Etiquetas de contenido',
  'Editorial',
  'Fecha de publicación',
  'Idioma',
  'Signatura Topográfica',
  'ISBN',
  'ISSN',
  'Ubicación',
  'Imagen (URL)',
  'Observaciones',
] as const;

const INVENTORY_COLUMN_WIDTHS: { width: number }[] = [
  { width: 18 }, // ID o Registro
  { width: 17 }, // Fecha de registro
  { width: 22 }, // Analista
  { width: 20 }, // Clase
  { width: 28 }, // Institución
  { width: 40 }, // Título
  { width: 32 }, // Sub-Título
  { width: 20 }, // Edición
  { width: 28 }, // Colección
  { width: 15 }, // Tomo
  { width: 15 }, // Volúmen
  { width: 16 }, // Cantidad de ejemplares
  { width: 30 }, // Autor(es)
  { width: 46 }, // Resumen Analítico
  { width: 32 }, // Etiquetas de contenido
  { width: 28 }, // Editorial
  { width: 19 }, // Fecha de publicación
  { width: 14 }, // Idioma
  { width: 24 }, // Signatura Topográfica
  { width: 19 }, // ISBN
  { width: 16 }, // ISSN
  { width: 34 }, // Ubicación
  { width: 32 }, // Imagen (URL)
  { width: 34 }, // Observaciones
];

function buildHeaderRow(): Row {
  return GOOGLE_SHEETS_TEMPLATE_HEADERS.map((header) => ({
    type: String,
    value: header,
    fontWeight: 'bold' as const,
    textColor: '#FFFFFF',
    backgroundColor: '#0F2C59',
    align: 'center' as const,
    alignVertical: 'center' as const,
    wrap: true,
    height: 30,
    borderColor: '#0B2246',
    borderStyle: 'thin' as const,
  }));
}

function buildDataRow(
  cells: (string | number)[],
  backgroundColor: string
): Row {
  return cells.map((cell, index) => {
    const isCopiesCol = index === 11;
    if (isCopiesCol) {
      const numeric = typeof cell === 'number' ? cell : Number.parseInt(String(cell), 10) || 1;
      return {
        type: Number,
        value: numeric,
        backgroundColor,
        textColor: '#1A1A1A',
        align: 'center' as const,
        alignVertical: 'top' as const,
        borderColor: '#E2E8F0',
        borderStyle: 'thin' as const,
      };
    }

    return {
      type: String,
      value: String(cell ?? ''),
      backgroundColor,
      textColor: '#1A1A1A',
      align: 'left' as const,
      alignVertical: 'top' as const,
      wrap: true,
      borderColor: '#E2E8F0',
      borderStyle: 'thin' as const,
    };
  });
}

export interface InventoryTemplateOptions {
  defaultInstitution?: string;
  institutions?: string[];
  institutionSiglas?: Record<string, string>;
  classes?: string[];
  collections?: string[];
  hasGlobalInstitutionAccess?: boolean;
}

function dedupeNonEmptyStrings(values: string[] | undefined, fallback: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const source = values && values.length > 0 ? values : fallback;
  for (const raw of source) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result.length > 0 ? result : fallback;
}

export async function downloadGoogleSheetsTemplateXlsx(
  analystName: string,
  optionsOrDefaultInstitution: string | InventoryTemplateOptions = 'Acervo Histórico'
): Promise<void> {
  const options: InventoryTemplateOptions =
    typeof optionsOrDefaultInstitution === 'string'
      ? { defaultInstitution: optionsOrDefaultInstitution }
      : optionsOrDefaultInstitution;

  const today = new Date().toISOString().slice(0, 10);
  const safeAnalyst = analystName || 'Edgar Morales';
  const hasGlobalAccess = options.hasGlobalInstitutionAccess ?? true;
  const safeDefaultInstitution =
    (options.defaultInstitution || '').trim() || 'Acervo Histórico';

  const activeInstitutions = hasGlobalAccess
    ? dedupeNonEmptyStrings(options.institutions, [
        safeDefaultInstitution,
        'Acervo Histórico',
        'Casa de la Capitulación',
        'Museo Histórico Rafael Urdaneta',
      ])
    : [safeDefaultInstitution];

  const activeClasses = dedupeNonEmptyStrings(options.classes, [
    'Colección',
    'Fondo Documental',
  ]);

  const activeCollections = dedupeNonEmptyStrings(options.collections, [
    'Biblioteca de Temas Zulianos',
    'Archivo Histórico',
    'Hemeroteca y Gacetas Oficiales',
    'Preservación y Digitalización',
  ]);

  const orderedSampleInstitutions = hasGlobalAccess
    ? dedupeNonEmptyStrings([safeDefaultInstitution, ...activeInstitutions], activeInstitutions)
    : [safeDefaultInstitution];

  const classPrimary = activeClasses.includes('Colección')
    ? 'Colección'
    : activeClasses[0] || 'Colección';
  const classSecondary = activeClasses.includes('Fondo Documental')
    ? 'Fondo Documental'
    : activeClasses[1] || classPrimary;

  const colPrimary = activeCollections.includes('Biblioteca de Temas Zulianos')
    ? 'Biblioteca de Temas Zulianos'
    : activeCollections[0] || 'Biblioteca de Temas Zulianos';
  const colSecondary = activeCollections.includes('Archivo Histórico')
    ? 'Archivo Histórico'
    : activeCollections[1] || colPrimary;

  const primaryInst = orderedSampleInstitutions[0] || safeDefaultInstitution;
  const secondaryInst =
    orderedSampleInstitutions[1] || orderedSampleInstitutions[0] || safeDefaultInstitution;

  const primarySiglas = getInstitutionSiglas(primaryInst, options.institutionSiglas);
  const secondarySiglas = getInstitutionSiglas(secondaryInst, options.institutionSiglas);

  const sampleRowBook: (string | number)[] = [
    `EJEMPLO-${primarySiglas}-0001`,
    today,
    safeAnalyst,
    classPrimary,
    primaryInst,
    'Crónica Histórica del Zulia (Fila de ejemplo — reemplazar o eliminar)',
    'Edición anotada para estudios regionales',
    '1.ª Edición',
    colPrimary,
    'Tomo I',
    'Vol. 1',
    2,
    'Juan Besson',
    'Resumen analítico de ejemplo para mostrar cómo cargar obras bibliográficas asociando su Institución custodio.',
    'Historia Regional | Maracaibo | Zulia',
    'Editorial Hermanos Belloso Rossell',
    '1945',
    'Español',
    'AHEZ-BTZ-0001-EJ',
    '978-980-232-001-1',
    '',
    'Biblioteca Zuliana · Sala B · Estante 01',
    '',
    'Fila de ejemplo incluida como guía de formato multi-institución.',
  ];

  const sampleRowFund: (string | number)[] = [
    `EJEMPLO-${secondarySiglas}-0002`,
    today,
    safeAnalyst,
    classSecondary,
    secondaryInst,
    'Expediente Administrativo de la Casa Consistorial (Fila de ejemplo)',
    'Comunicaciones oficiales y actas institucionales',
    'Manuscrito original',
    colSecondary,
    'Legajo 04',
    '42 folios',
    1,
    'Gobernación del Estado Zulia',
    'Ejemplo de documento histórico con su institución custodio, signatura topográfica y ubicación física.',
    'Archivo Histórico | Capitulación | Siglo XIX',
    'Secretaría General de Gobierno',
    '1888-05-14',
    'Español',
    'AHEZ-AH-0002-EJ',
    '',
    '',
    'Bóveda Climatizada A · Estante 02 · Caja 01',
    '',
    'Consulta supervisada con guantes de algodón.',
  ];

  const sampleDataRows: Row[] = [
    buildHeaderRow(),
    buildDataRow(sampleRowBook, '#F9F9F7'),
    buildDataRow(sampleRowFund, '#FFFFFF'),
  ];

  if (hasGlobalAccess && orderedSampleInstitutions.length >= 3) {
    const thirdInst = orderedSampleInstitutions[2];
    const thirdSiglas = getInstitutionSiglas(thirdInst, options.institutionSiglas);
    const sampleRowThird: (string | number)[] = [
      `EJEMPLO-${thirdSiglas}-0003`,
      today,
      safeAnalyst,
      classSecondary,
      thirdInst,
      'Epistolario y Documentos Próceres del Zulia (Fila de ejemplo)',
      'Correspondencia militar y administrativa',
      'Edición facsimilar',
      colSecondary,
      'Carpeta 02',
      '18 folios',
      1,
      'General Rafael Urdaneta',
      'Ejemplo adicional para demostrar la carga simultánea de registros pertenecientes a distintas instituciones.',
      'Independencia | Zulia | Museo Histórico',
      'Fondo Documental Regional',
      '1831-09-12',
      'Español',
      `${thirdSiglas}-AH-0003-EJ`,
      '',
      '',
      'Sala Histórica · Vitrina 03',
      '',
      'Fila de ejemplo para una tercera institución configurada.',
    ];
    sampleDataRows.push(buildDataRow(sampleRowThird, '#F9F9F7'));
  }

  const mainSheet: Sheet<never> = {
    sheet: 'Inventario',
    stickyRowsCount: 1,
    columns: INVENTORY_COLUMN_WIDTHS,
    data: sampleDataRows,
  };

  const institutionInstruction = hasGlobalAccess
    ? `Institución o archivo custodio al que pertenece el registro. Valores configurados actualmente: ${activeInstitutions.join(' | ')}. Puede copiar el nombre exacto desde la hoja "Catalogo_Configuracion". Si queda vacío, se asignará "${safeDefaultInstitution}".`
    : `Su cuenta tiene alcance exclusivo para "${safeDefaultInstitution}". Los registros importados se asignarán automáticamente a esa institución (filas con otra institución serán omitidas).`;

  const activeSiglasExamples = activeInstitutions
    .map((inst) => `INV-${getInstitutionSiglas(inst, options.institutionSiglas)}-...`)
    .join(', ');

  const guideRows: [string, string][] = [
    ['Campo / Columna', 'Instrucciones de llenado para migración masiva multi-institución (.xlsx)'],
    ['1. ID o Registro', `Código único del inventario con siglas institucionales (ej. INV-${getInstitutionSiglas(safeDefaultInstitution, options.institutionSiglas)}-2026-0020; prefijos configurados: ${activeSiglasExamples}). Si lo deja vacío, el sistema generará el ID correlativo con las siglas de la institución y su código QR automáticamente.`],
    ['2. Fecha de registro', 'Formato recomendado AAAA-MM-DD (ej. 2026-12-08). Si se omite, se asigna la fecha del día de carga.'],
    ['3. Analista', 'Nombre del catalogador o analista responsable del registro.'],
    ['4. Clase', `Opciones configuradas en Configuración General: ${activeClasses.join(' | ')}.`],
    ['5. Institución', institutionInstruction],
    ['6. Título (Obligatorio)', 'Título principal del libro, gaceta, mapa o expediente documental.'],
    ['7. Sub-Título', 'Subtítulo o descriptor secundario de la obra o documento.'],
    ['8. Edición', 'Número de edición o indicación archivística (ej. 1.ª Edición, Manuscrito original).'],
    ['9. Colección', `Opciones configuradas en Configuración General: ${activeCollections.join(' | ')}.`],
    ['10. Tomo / 11. Volúmen', 'Tomo, legajo, volumen o cantidad de folios según corresponda.'],
    ['12. Cantidad de ejemplares', 'Número entero mayor o igual a 1.'],
    ['13. Autor(es)', 'Autor personal o institución emisora (puede separar múltiples autores con punto y coma).'],
    ['14. Resumen Analítico', 'Síntesis del contenido histórico, temático o administrativo de la pieza.'],
    ['15. Etiquetas de contenido', 'Separe múltiples descriptores con barra vertical "|" o coma "," (ej. Maracaibo | Siglo XIX).'],
    ['16. Editorial / 17. Fecha publicación / 18. Idioma', 'Datos de edición o despacho emisor, año o fecha exacta, e idioma principal.'],
    ['19. Signatura Topográfica (Obligatorio)', 'Código único de localización archivística (ej. AHEZ-BTZ-0014-BAR).'],
    ['20. ISBN / 21. ISSN / 22. Ubicación', 'Identificadores bibliográficos normalizados y ubicación física exacta (Bóveda, Sala, Estante, Caja).'],
    ['23. Imagen (URL) / 24. Observaciones', 'URL de portada o digitalización y notas de conservación o consulta.'],
    ['Encabezados y filas EJEMPLO-*', 'La fila 1 (encabezados) nunca se importa como registro. Las filas EJEMPLO-* pueden eliminarse o ser omitidas automáticamente durante la carga (máximo 500 registros por lote).'],
  ];

  const guideSheet: Sheet<never> = {
    sheet: 'Guia_de_Llenado',
    stickyRowsCount: 1,
    columns: [{ width: 34 }, { width: 92 }],
    data: guideRows.map(([colA, colB], idx) =>
      idx === 0
        ? [
            {
              type: String,
              value: colA,
              fontWeight: 'bold',
              textColor: '#FFFFFF',
              backgroundColor: '#0F2C59',
              height: 26,
              alignVertical: 'center',
            },
            {
              type: String,
              value: colB,
              fontWeight: 'bold',
              textColor: '#FFFFFF',
              backgroundColor: '#0F2C59',
              height: 26,
              alignVertical: 'center',
            },
          ]
        : [
            {
              type: String,
              value: colA,
              fontWeight: 'bold',
              textColor: '#0F2C59',
              backgroundColor: idx % 2 === 1 ? '#F9F9F7' : '#FFFFFF',
              wrap: true,
              alignVertical: 'top',
              borderColor: '#E2E8F0',
              borderStyle: 'thin',
            },
            {
              type: String,
              value: colB,
              textColor: '#1A1A1A',
              backgroundColor: idx % 2 === 1 ? '#F9F9F7' : '#FFFFFF',
              wrap: true,
              alignVertical: 'top',
              borderColor: '#E2E8F0',
              borderStyle: 'thin',
            },
          ]
    ),
  };

  const maxCatalogRows = Math.max(
    activeInstitutions.length,
    activeClasses.length,
    activeCollections.length,
    1
  );

  const catalogRows: Row[] = [
    [
      {
        type: String,
        value: 'Instituciones Configuradas',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Siglas (ID / QR)',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Clases Configuradas',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Colecciones / Fondos Configurados',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
    ],
  ];

  for (let i = 0; i < maxCatalogRows; i += 1) {
    const bg = i % 2 === 0 ? '#F9F9F7' : '#FFFFFF';
    const instValue = activeInstitutions[i] ?? '';
    const siglasValue = instValue
      ? getInstitutionSiglas(instValue, options.institutionSiglas)
      : '';
    catalogRows.push([
      {
        type: String,
        value: instValue,
        textColor: '#1A1A1A',
        backgroundColor: bg,
        wrap: true,
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
      {
        type: String,
        value: siglasValue,
        fontWeight: 'bold',
        textColor: '#0F2C59',
        backgroundColor: bg,
        align: 'center',
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
      {
        type: String,
        value: activeClasses[i] ?? '',
        textColor: '#1A1A1A',
        backgroundColor: bg,
        wrap: true,
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
      {
        type: String,
        value: activeCollections[i] ?? '',
        textColor: '#1A1A1A',
        backgroundColor: bg,
        wrap: true,
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
    ]);
  }

  const catalogSheet: Sheet<never> = {
    sheet: 'Catalogo_Configuracion',
    stickyRowsCount: 1,
    columns: [{ width: 38 }, { width: 18 }, { width: 28 }, { width: 40 }],
    data: catalogRows,
  };

  const fileSlug = hasGlobalAccess
    ? 'multi_institucion'
    : safeDefaultInstitution
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'institucion';

  await writeXlsxFile([mainSheet, guideSheet, catalogSheet], {
    fontFamily: 'Calibri',
    fontSize: 11,
  }).toFile(`plantilla_migracion_inventario_${fileSlug}.xlsx`);
}

export async function exportInventoryXlsx(records: InventoryRecord[]): Promise<void> {
  const rows: Row[] = [buildHeaderRow()];

  records.forEach((item, index) => {
    const bg = index % 2 === 0 ? '#FFFFFF' : '#F9F9F7';
    rows.push(
      buildDataRow(
        [
          item.registroId,
          item.registrationDate,
          item.analyst,
          item.recordClass,
          item.institution || 'Acervo Histórico',
          item.title,
          item.subtitle,
          item.edition,
          item.collection,
          item.tome,
          item.volume,
          item.copiesCount,
          item.authors,
          item.analyticalSummary,
          item.contentTags.join(' | '),
          item.publisher,
          item.publicationDate,
          item.language,
          item.topographicSignature,
          item.isbn,
          item.issn,
          item.location,
          item.imageUrl,
          item.observations,
        ],
        bg
      )
    );
  });

  await writeXlsxFile(rows, {
    sheet: 'Inventario',
    stickyRowsCount: 1,
    columns: INVENTORY_COLUMN_WIDTHS,
  }, {
    fontFamily: 'Calibri',
    fontSize: 11,
  }).toFile(`inventario_acervo_zulia_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const HEADER_TO_FIELD_MAP: Record<string, keyof InventoryImportRowPayload | 'contentTagsRaw'> = {
  id_o_registro: 'registroId',
  id_registro: 'registroId',
  id: 'registroId',
  registro: 'registroId',
  registroid: 'registroId',
  fecha_de_registro: 'registrationDate',
  fecha_registro: 'registrationDate',
  registrationdate: 'registrationDate',
  analista: 'analyst',
  analyst: 'analyst',
  clase: 'recordClass',
  clase_fondo_documental_o_coleccion: 'recordClass',
  recordclass: 'recordClass',
  institucion: 'institution',
  institucion_custodia: 'institution',
  institucion_o_archivo: 'institution',
  archivo_custodio: 'institution',
  sede: 'institution',
  institution: 'institution',
  entidad: 'institution',
  titulo: 'title',
  title: 'title',
  sub_titulo: 'subtitle',
  subtitulo: 'subtitle',
  subtitle: 'subtitle',
  edicion: 'edition',
  edition: 'edition',
  coleccion: 'collection',
  collection: 'collection',
  tomo: 'tome',
  tome: 'tome',
  volumen: 'volume',
  volume: 'volume',
  cantidad_de_ejemplares: 'copiesCount',
  cantidad_ejemplares: 'copiesCount',
  ejemplares: 'copiesCount',
  copiescount: 'copiesCount',
  autor_es: 'authors',
  autores: 'authors',
  autor: 'authors',
  authors: 'authors',
  resumen_analitico: 'analyticalSummary',
  resumen: 'analyticalSummary',
  analyticalsummary: 'analyticalSummary',
  etiquetas_de_contenido: 'contentTagsRaw',
  etiquetas_contenido: 'contentTagsRaw',
  etiquetas: 'contentTagsRaw',
  contenttags: 'contentTagsRaw',
  editorial: 'publisher',
  publisher: 'publisher',
  fecha_de_publicacion: 'publicationDate',
  fecha_publicacion: 'publicationDate',
  publicationdate: 'publicationDate',
  idioma: 'language',
  language: 'language',
  signatura_topografica: 'topographicSignature',
  signatura: 'topographicSignature',
  topographicsignature: 'topographicSignature',
  isbn: 'isbn',
  issn: 'issn',
  ubicacion: 'location',
  location: 'location',
  imagen_url: 'imageUrl',
  imagen: 'imageUrl',
  imageurl: 'imageUrl',
  observaciones: 'observations',
  observations: 'observations',
};

function detectDelimiter(headerLine: string): ',' | ';' | '\t' {
  const tabs = (headerLine.match(/\t/g) || []).length;
  if (tabs >= 3) return '\t';
  const semicolons = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  return semicolons > commas ? ';' : ',';
}

function parseDelimitedText(text: string, delimiter: ',' | ';' | '\t'): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function cellValueToString(val: CellValue | null | undefined): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? '' : val.toISOString().slice(0, 10);
  }
  return String(val);
}

export interface InventorySheetParseOptions {
  configuredInstitutions?: string[];
  configuredClasses?: string[];
  configuredCollections?: string[];
  lockToDefaultInstitution?: boolean;
}

function normalizeTextForCompare(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function canonicalizeOption(rawValue: string, options?: string[]): string {
  const trimmed = rawValue.trim();
  if (!trimmed || !options || options.length === 0) return trimmed;
  const target = normalizeTextForCompare(trimmed);
  const match = options.find((opt) => normalizeTextForCompare(opt) === target);
  return match || trimmed;
}

export function parseSpreadsheetMatrix(
  rawMatrix: string[][],
  defaultAnalyst: string,
  defaultInstitution = 'Acervo Histórico',
  options: InventorySheetParseOptions = {}
): ParsedInventorySheetResult {
  const matrix = rawMatrix.filter((row) => row.some((cell) => cell.trim() !== ''));

  if (matrix.length < 2) {
    return {
      rows: [],
      error:
        'Se requiere al menos la fila de encabezados y una fila de datos. Descargue la plantilla (.xlsx) para usar la estructura exacta.',
    };
  }

  const headerCells = matrix[0];
  const columnFieldMap = headerCells.map(
    (h) => HEADER_TO_FIELD_MAP[normalizeHeaderKey(h)] ?? null
  );

  const hasTitleCol = columnFieldMap.includes('title');
  const hasSignatureCol = columnFieldMap.includes('topographicSignature');
  if (!hasTitleCol || !hasSignatureCol) {
    return {
      rows: [],
      error:
        'No se detectaron las columnas obligatorias «Título» y «Signatura Topográfica». Verifique que está usando los encabezados de la plantilla .xlsx.',
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const parsedRows: ParsedSheetRowResult[] = [];
  const safeDefaultInstitution =
    canonicalizeOption(defaultInstitution, options.configuredInstitutions) ||
    'Acervo Histórico';

  for (let rIdx = 1; rIdx < matrix.length; rIdx += 1) {
    const cells = matrix[rIdx];
    const rowValues: Record<string, string> = {};

    columnFieldMap.forEach((fieldKey, cIdx) => {
      if (!fieldKey) return;
      rowValues[fieldKey] = (cells[cIdx] ?? '').trim();
    });

    const rawClassText = (rowValues.recordClass || '').trim();
    const rawClass = rawClassText
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const baseClass: InventoryClassType = !rawClassText
      ? options.configuredClasses?.[0] || 'Colección'
      : rawClass === 'fondo documental'
        ? 'Fondo Documental'
        : rawClass === 'coleccion'
          ? 'Colección'
          : rawClassText;
    const recordClass = canonicalizeOption(baseClass, options.configuredClasses);

    const rawInstitution = (rowValues.institution || '').trim();
    const canonicalRawInstitution = canonicalizeOption(
      rawInstitution,
      options.configuredInstitutions
    );
    const resolvedInstitution = canonicalRawInstitution || safeDefaultInstitution;

    const tagsRaw = rowValues.contentTagsRaw || '';
    const contentTags = tagsRaw
      .split(/[|,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const copiesParsed = Number.parseInt(rowValues.copiesCount || '1', 10);
    const copiesCount =
      Number.isFinite(copiesParsed) && copiesParsed > 0 ? copiesParsed : 1;

    const registroId = rowValues.registroId || '';
    const title = rowValues.title || '';
    const topographicSignature = rowValues.topographicSignature || '';

    const rawCollection = (rowValues.collection || '').trim();
    const defaultColForClass =
      recordClass === 'Fondo Documental'
        ? options.configuredCollections?.find((c) =>
            normalizeTextForCompare(c).includes('archivo')
          ) ||
          options.configuredCollections?.[0] ||
          'Archivo Histórico'
        : options.configuredCollections?.[0] || 'Biblioteca de Temas Zulianos';
    const resolvedCollection =
      canonicalizeOption(rawCollection, options.configuredCollections) ||
      defaultColForClass;

    const payload: InventoryImportRowPayload = {
      registroId,
      registrationDate: /^\d{4}-\d{2}-\d{2}$/.test(rowValues.registrationDate || '')
        ? rowValues.registrationDate
        : today,
      analyst: rowValues.analyst || defaultAnalyst || 'Edgar Morales',
      recordClass,
      institution: options.lockToDefaultInstitution
        ? safeDefaultInstitution
        : resolvedInstitution,
      title,
      subtitle: rowValues.subtitle || '',
      edition: rowValues.edition || '',
      collection: resolvedCollection,
      tome: rowValues.tome || '',
      volume: rowValues.volume || '',
      copiesCount,
      authors: rowValues.authors || '',
      analyticalSummary: rowValues.analyticalSummary || '',
      contentTags,
      publisher: rowValues.publisher || '',
      publicationDate: rowValues.publicationDate || '',
      language: rowValues.language || 'Español',
      topographicSignature,
      isbn: rowValues.isbn || '',
      issn: rowValues.issn || '',
      location: rowValues.location || '',
      imageUrl: rowValues.imageUrl || '',
      observations: rowValues.observations || '',
    };

    const isSampleRow =
      registroId.toUpperCase().startsWith('EJEMPLO-') ||
      title.toLowerCase().includes('(fila de ejemplo');

    let validationError: string | undefined;
    if (!title) {
      validationError = 'Falta Título';
    } else if (!topographicSignature) {
      validationError = 'Falta Signatura Topográfica';
    } else if (
      options.lockToDefaultInstitution &&
      canonicalRawInstitution &&
      normalizeTextForCompare(canonicalRawInstitution) !==
        normalizeTextForCompare(safeDefaultInstitution)
    ) {
      validationError = `Institución «${canonicalRawInstitution}» fuera de su alcance (${safeDefaultInstitution})`;
    }

    parsedRows.push({
      rowNumber: rIdx + 1,
      isSampleRow,
      isValid: !validationError,
      validationError,
      payload,
    });
  }

  return { rows: parsedRows };
}

export function parseGoogleSheetsImportText(
  rawText: string,
  defaultAnalyst: string,
  defaultInstitution = 'Acervo Histórico',
  options: InventorySheetParseOptions = {}
): ParsedInventorySheetResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { rows: [], error: 'El archivo o texto pegado está vacío.' };
  }

  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  const delimiter = detectDelimiter(firstLine);
  const matrix = parseDelimitedText(trimmed, delimiter);
  return parseSpreadsheetMatrix(matrix, defaultAnalyst, defaultInstitution, options);
}

export async function parseInventoryImportFile(
  file: File,
  defaultAnalyst: string,
  defaultInstitution = 'Acervo Histórico',
  options: InventorySheetParseOptions = {}
): Promise<ParsedInventorySheetResult> {
  const lowerName = file.name.toLowerCase();
  const isXlsx =
    lowerName.endsWith('.xlsx') ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (isXlsx) {
    try {
      const sheets = await readXlsxFile(file);
      if (!sheets || sheets.length === 0) {
        return {
          rows: [],
          error: 'El archivo .xlsx no contiene hojas de cálculo legibles.',
        };
      }

      const matchingSheet =
        sheets.find((sheetItem) => {
          const firstNonEmpty = sheetItem.data.find((row) =>
            row.some((cell) => cellValueToString(cell).trim() !== '')
          );
          if (!firstNonEmpty) return false;
          const mapped = firstNonEmpty.map(
            (cell) => HEADER_TO_FIELD_MAP[normalizeHeaderKey(cellValueToString(cell))] ?? null
          );
          return mapped.includes('title') && mapped.includes('topographicSignature');
        }) ??
        sheets.find((s) => s.sheet.toLowerCase() === 'inventario') ??
        sheets[0];

      const stringMatrix = matchingSheet.data.map((row) =>
        row.map((cell) => cellValueToString(cell))
      );

      return parseSpreadsheetMatrix(
        stringMatrix,
        defaultAnalyst,
        defaultInstitution,
        options
      );
    } catch {
      return {
        rows: [],
        error:
          'No se pudo leer el archivo .xlsx. Asegúrese de que sea un libro de Excel válido (.xlsx) y no un archivo .xls antiguo ni un archivo dañado.',
      };
    }
  }

  const text = await file.text();
  return parseGoogleSheetsImportText(text, defaultAnalyst, defaultInstitution, options);
}
