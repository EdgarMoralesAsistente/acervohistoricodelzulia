import writeXlsxFile, { type Row, type Sheet } from 'write-excel-file/browser';
import readXlsxFile, { type CellValue } from 'read-excel-file/browser';
import type {
  InventoryAccessibilityOption,
  InventoryClassType,
  InventoryRecord,
} from '../types/archive';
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
  'Tipo de Registro',
  'Institución',
  'Sub-Fondo',
  'Título',
  'Sub-Título',
  'Edición',
  'Colección de Libros',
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
  'Estado de conservación',
  'Accesibilidad y Consulta',
  'Imagen (URL)',
  'Observaciones',
] as const;

const INVENTORY_COLUMN_WIDTHS: { width: number }[] = [
  { width: 18 }, // ID o Registro
  { width: 17 }, // Fecha de registro
  { width: 22 }, // Analista
  { width: 20 }, // Tipo de Registro
  { width: 28 }, // Institución
  { width: 28 }, // Sub-Fondo
  { width: 40 }, // Título
  { width: 32 }, // Sub-Título
  { width: 20 }, // Edición
  { width: 30 }, // Colección de Libros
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
  { width: 28 }, // Estado de conservación
  { width: 26 }, // Accesibilidad y Consulta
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
    const isCopiesCol = index === 12;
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
  conservationStates?: string[];
  accessibilityOptions?: InventoryAccessibilityOption[];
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
    'Libro',
    'Revista',
    'Documento',
    'Foto',
    'Mapa',
    'Plano',
  ]);

  const activeCollections = dedupeNonEmptyStrings(options.collections, [
    'Archivo Histórico',
    'Biblioteca de Temas Zulianos',
    'Hemeroteca y Gacetas Oficiales',
    'Preservación y Digitalización',
  ]);

  const orderedSampleInstitutions = hasGlobalAccess
    ? dedupeNonEmptyStrings([safeDefaultInstitution, ...activeInstitutions], activeInstitutions)
    : [safeDefaultInstitution];

  const classPrimary = activeClasses.includes('Libro')
    ? 'Libro'
    : activeClasses[0] || 'Libro';
  const classSecondary = activeClasses.includes('Documento')
    ? 'Documento'
    : activeClasses[1] || classPrimary;

  const subFondoPrimary = activeCollections.includes('Biblioteca de Temas Zulianos')
    ? 'Biblioteca de Temas Zulianos'
    : activeCollections[0] || 'Biblioteca de Temas Zulianos';
  const subFondoSecondary = activeCollections.includes('Archivo Histórico')
    ? 'Archivo Histórico'
    : activeCollections[1] || subFondoPrimary;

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
    subFondoPrimary,
    'Crónica Histórica del Zulia (Fila de ejemplo — reemplazar o eliminar)',
    'Edición anotada para estudios regionales',
    '1.ª Edición',
    'Fuentes para la historia regional del Zulia',
    'Tomo I',
    'Vol. 1',
    2,
    'Juan Besson',
    'Resumen analítico de ejemplo para mostrar cómo cargar obras bibliográficas asociando su Institución, Sub-Fondo y Colección de Libros (si aplica).',
    'Historia Regional | Maracaibo | Zulia',
    'Editorial Hermanos Belloso Rossell',
    '1945',
    'Español',
    'AHEZ-BTZ-0001-EJ',
    '978-980-232-001-1',
    '',
    'Biblioteca Zuliana · Sala B · Estante 01',
    (options.conservationStates && options.conservationStates[0]) || 'Óptimo',
    (options.accessibilityOptions && options.accessibilityOptions[0]?.name) ||
      'Consulta libre',
    '',
    'Fila de ejemplo incluida como guía de formato multi-institución.',
  ];

  const sampleRowFund: (string | number)[] = [
    `EJEMPLO-${secondarySiglas}-0002`,
    today,
    safeAnalyst,
    classSecondary,
    secondaryInst,
    subFondoSecondary,
    'Expediente Administrativo de la Casa Consistorial (Fila de ejemplo)',
    'Comunicaciones oficiales y actas institucionales',
    'Manuscrito original',
    '',
    'Legajo 04',
    '42 folios',
    1,
    'Gobernación del Estado Zulia',
    'Ejemplo de documento histórico con su institución custodio, sub-fondo, signatura topográfica y ubicación física.',
    'Archivo Histórico | Capitulación | Siglo XIX',
    'Secretaría General de Gobierno',
    '1888-05-14',
    'Español',
    'AHEZ-AH-0002-EJ',
    '',
    '',
    'Bóveda Climatizada A · Estante 02 · Caja 01',
    (options.conservationStates && options.conservationStates[1]) ||
      'Estable — Consulta supervisada',
    (options.accessibilityOptions && options.accessibilityOptions[1]?.name) ||
      'Consulta limitada',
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
      subFondoSecondary,
      'Epistolario y Documentos Próceres del Zulia (Fila de ejemplo)',
      'Correspondencia militar y administrativa',
      'Edición facsimilar',
      '',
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
      (options.conservationStates && options.conservationStates[2]) || 'Digitalizado',
      (options.accessibilityOptions && options.accessibilityOptions[0]?.name) ||
        'Consulta libre',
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
    ['4. Tipo de Registro', `Opciones configuradas en Configuración General: ${activeClasses.join(' | ')}.`],
    ['5. Institución', institutionInstruction],
    ['6. Sub-Fondo', `Sub-Fondo archivístico o sección configurada: ${activeCollections.join(' | ')}.`],
    ['7. Título (Obligatorio)', 'Título principal del libro, revista, documento, mapa o plano.'],
    ['8. Sub-Título', 'Subtítulo o descriptor secundario de la obra o documento.'],
    ['9. Edición', 'Número de edición o indicación archivística (ej. 1.ª Edición, Manuscrito original).'],
    ['10. Colección de Libros', 'Nombre de la colección editorial o bibliográfica a la que pertenece el libro (opcional, dejar vacío si no aplica).'],
    ['11. Tomo / 12. Volúmen', 'Tomo, legajo, volumen o cantidad de folios según corresponda.'],
    ['13. Cantidad de ejemplares', 'Número entero mayor o igual a 1.'],
    ['14. Autor(es)', 'Autor personal o institución emisora (puede separar múltiples autores con punto y coma).'],
    ['15. Resumen Analítico', 'Síntesis del contenido histórico, temático o administrativo de la pieza.'],
    ['16. Etiquetas de contenido', 'Separe múltiples descriptores con barra vertical "|" o coma "," (ej. Maracaibo | Siglo XIX).'],
    ['17. Editorial / 18. Fecha publicación / 19. Idioma', 'Datos de edición o despacho emisor, año o fecha exacta, e idioma principal.'],
    ['20. Signatura Topográfica (Obligatorio)', 'Código único de localización archivística (ej. AHEZ-BTZ-0014-BAR).'],
    ['21. ISBN / 22. ISSN / 23. Ubicación', 'Identificadores bibliográficos normalizados y ubicación física exacta (Bóveda, Sala, Estante, Caja).'],
    ['24. Estado de conservación', `Opciones configuradas en Configuración General: ${dedupeNonEmptyStrings(options.conservationStates, ['Óptimo', 'Estable — Consulta supervisada', 'Digitalizado', 'Delicado — Requiere estabilización', 'En restauración']).join(' | ')}.`],
    ['25. Accesibilidad y Consulta', `Tipo de acceso configurado en Configuración General: ${(options.accessibilityOptions && options.accessibilityOptions.length > 0 ? options.accessibilityOptions.map((o) => o.name) : ['Consulta libre', 'Consulta limitada', 'Consulta restringida', 'Solo reproducción digital']).join(' | ')}.`],
    ['26. Imagen (URL) / 27. Observaciones', 'URL de portada o digitalización y notas adicionales de catalogación o consulta.'],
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

  const activeConservationStates = dedupeNonEmptyStrings(options.conservationStates, [
    'Óptimo',
    'Estable — Consulta supervisada',
    'Digitalizado',
    'Delicado — Requiere estabilización',
    'En restauración',
  ]);
  const activeAccessibilityOptions: InventoryAccessibilityOption[] =
    options.accessibilityOptions && options.accessibilityOptions.length > 0
      ? options.accessibilityOptions
      : [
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

  const maxCatalogRows = Math.max(
    activeInstitutions.length,
    activeClasses.length,
    activeCollections.length,
    activeConservationStates.length,
    activeAccessibilityOptions.length,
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
        value: 'Tipos de Registro Configurados',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Sub-Fondos Configurados',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Estados de Conservación',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Accesibilidad y Consulta',
        fontWeight: 'bold',
        textColor: '#FFFFFF',
        backgroundColor: '#0F2C59',
        height: 26,
        alignVertical: 'center',
      },
      {
        type: String,
        value: 'Descripción de Accesibilidad',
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
    const accOpt = activeAccessibilityOptions[i];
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
      {
        type: String,
        value: activeConservationStates[i] ?? '',
        textColor: '#1A1A1A',
        backgroundColor: bg,
        wrap: true,
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
      {
        type: String,
        value: accOpt?.name ?? '',
        textColor: '#1A1A1A',
        backgroundColor: bg,
        wrap: true,
        alignVertical: 'top',
        borderColor: '#E2E8F0',
        borderStyle: 'thin',
      },
      {
        type: String,
        value: accOpt?.description ?? '',
        textColor: '#4A5568',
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
    columns: [
      { width: 34 },
      { width: 16 },
      { width: 26 },
      { width: 34 },
      { width: 32 },
      { width: 26 },
      { width: 52 },
    ],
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
          item.subFondo || '',
          item.title,
          item.subtitle,
          item.edition,
          item.collection || '',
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
          item.conservationState || 'Estable — Consulta supervisada',
          item.accessibility || 'Consulta libre',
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
  tipo_de_registro: 'recordClass',
  tipo_registro: 'recordClass',
  tiporegistro: 'recordClass',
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
  sub_fondo: 'subFondo',
  subfondo: 'subFondo',
  titulo: 'title',
  title: 'title',
  sub_titulo: 'subtitle',
  subtitulo: 'subtitle',
  subtitle: 'subtitle',
  edicion: 'edition',
  edition: 'edition',
  coleccion_de_libros: 'collection',
  coleccion_libros: 'collection',
  coleccion_fondo: 'collection',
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
  ubicacion_fisica: 'location',
  location: 'location',
  estado_de_conservacion: 'conservationState',
  estado_conservacion: 'conservationState',
  conservacion: 'conservationState',
  conservationstate: 'conservationState',
  accesibilidad_y_consulta: 'accessibility',
  acesesibilidad_y_consulta: 'accessibility',
  accesibilidad_consulta: 'accessibility',
  accesibilidad: 'accessibility',
  accessibility: 'accessibility',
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
  configuredConservationStates?: string[];
  configuredAccessibilityNames?: string[];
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
  const normalizedHeaderKeys = headerCells.map((h) => normalizeHeaderKey(h));
  const columnFieldMap = normalizedHeaderKeys.map(
    (k) => HEADER_TO_FIELD_MAP[k] ?? null
  );
  const hasExplicitSubFondoCol = columnFieldMap.includes('subFondo');
  const hasBookCollectionHeader = normalizedHeaderKeys.some((k) =>
    ['coleccion_de_libros', 'coleccion_libros', 'coleccion_fondo'].includes(k)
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
    const baseClass: InventoryClassType =
      rawClassText || options.configuredClasses?.[0] || 'Libro';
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

    const rawSubFondo = (rowValues.subFondo || '').trim();
    const rawCollection = (rowValues.collection || '').trim();

    let resolvedSubFondo = canonicalizeOption(
      rawSubFondo,
      options.configuredCollections
    );
    let resolvedCollection = rawCollection;

    if (
      !hasExplicitSubFondoCol &&
      !hasBookCollectionHeader &&
      rawCollection &&
      options.configuredCollections?.some(
        (c) => normalizeTextForCompare(c) === normalizeTextForCompare(rawCollection)
      )
    ) {
      resolvedSubFondo = canonicalizeOption(
        rawCollection,
        options.configuredCollections
      );
      resolvedCollection = '';
    }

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
      subFondo: resolvedSubFondo,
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
      conservationState:
        canonicalizeOption(
          rowValues.conservationState ||
            options.configuredConservationStates?.[1] ||
            'Estable — Consulta supervisada',
          options.configuredConservationStates
        ) || 'Estable — Consulta supervisada',
      accessibility:
        canonicalizeOption(
          rowValues.accessibility ||
            options.configuredAccessibilityNames?.[0] ||
            'Consulta libre',
          options.configuredAccessibilityNames
        ) || 'Consulta libre',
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
