import type {
  ExternalGazetteAnalyticsBucket,
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  ExternalGazettesAnalyticsResponse,
  ExternalGazetteSourceAnalytics,
  ExternalGazetteSourceStat,
  ExternalSheetSchemaType,
  ExternalSheetSourceConfig,
  GazetteDecreeRecord,
  GazetteGenericRecord,
  GazetteNaturalizationRecord,
  ScientificArticleRecord,
} from './types.ts';

const ALLOWED_EXTERNAL_GOOGLE_HOSTS = new Set([
  'docs.google.com',
  'spreadsheets.google.com',
  'script.google.com',
  'script.googleusercontent.com',
  'drive.usercontent.google.com',
]);

const CACHE_TTL_MS = 3_000;
const FETCH_TIMEOUT_MS = 25_000;

interface IndexedExternalRecord {
  record: ExternalGazetteRecord;
  searchText: string;
  adminSearchText?: string;
  gazetteTypeNorm: string;
  publicationTypeNorm?: string;
  publicationSubjectText?: string;
  yearText: string;
}

interface CachedSheetDataset {
  fetchedAt: number;
  headers: string[];
  rows: IndexedExternalRecord[];
}

const datasetCache = new Map<string, CachedSheetDataset>();
const analyticsCache = new Map<
  string,
  { fetchedAt: number; stats: ExternalGazetteSourceAnalytics }
>();

export function invalidateExternalSheetCache(sourceId?: string): void {
  if (!sourceId) {
    datasetCache.clear();
    analyticsCache.clear();
    return;
  }
  for (const key of datasetCache.keys()) {
    if (key.startsWith(`${sourceId}|`)) {
      datasetCache.delete(key);
    }
  }
  for (const key of analyticsCache.keys()) {
    if (key.startsWith(`${sourceId}|`)) {
      analyticsCache.delete(key);
    }
  }
}

export function normalizeExternalSearchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function normalizeHeaderKey(raw: string): string {
  return normalizeExternalSearchText(raw).replace(/[^a-z0-9]/g, '');
}

export function validateExternalSheetSourceUrl(rawUrl: string): {
  valid: boolean;
  kind?: 'apps_script' | 'spreadsheet';
  normalizedUrl?: string;
  spreadsheetId?: string;
  gid?: string;
  isPublishedUrl?: boolean;
  error?: string;
} {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'El enlace de Google Sheets no tiene un formato URL válido.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'El enlace debe utilizar el protocolo seguro HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'El enlace no debe incluir credenciales embebidas.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_EXTERNAL_GOOGLE_HOSTS.has(host)) {
    return {
      valid: false,
      error:
        'Solo se permiten URLs oficiales de Google Sheets (docs.google.com/spreadsheets) o Google Apps Script (script.google.com).',
    };
  }

  if (host === 'script.google.com' || host === 'script.googleusercontent.com') {
    return {
      valid: true,
      kind: 'apps_script',
      normalizedUrl: parsed.toString(),
    };
  }

  if (parsed.pathname.includes('/spreadsheets/d/e/')) {
    const hashGid = parsed.hash.match(/gid=(\d+)/)?.[1];
    const queryGid = parsed.searchParams.get('gid') || undefined;
    return {
      valid: true,
      kind: 'spreadsheet',
      normalizedUrl: parsed.toString(),
      gid: queryGid || hashGid,
      isPublishedUrl: true,
    };
  }

  const sheetMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!sheetMatch) {
    return {
      valid: false,
      error:
        'La URL de Google Sheets debe contener el identificador del documento (/spreadsheets/d/...).',
    };
  }

  const hashGid = parsed.hash.match(/gid=(\d+)/)?.[1];
  const queryGid = parsed.searchParams.get('gid') || undefined;

  return {
    valid: true,
    kind: 'spreadsheet',
    normalizedUrl: parsed.toString(),
    spreadsheetId: sheetMatch[1],
    gid: queryGid || hashGid,
    isPublishedUrl: false,
  };
}

async function fetchGoogleResourceWithRedirectGuard(
  initialUrl: string,
  acceptHeader: string
): Promise<{
  ok: boolean;
  status: number;
  text: string;
  error?: string;
}> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 6; hop += 1) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return { ok: false, status: 400, text: '', error: 'URL de redirección inválida.' };
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || !ALLOWED_EXTERNAL_GOOGLE_HOSTS.has(host)) {
      if (host === 'accounts.google.com') {
        return {
          ok: false,
          status: 403,
          text: '',
          error:
            'La hoja de Google Sheets es privada. Compártala en modo «Cualquier persona con el enlace (Lector)» o conéctela mediante Google Apps Script.',
        };
      }
      return {
        ok: false,
        status: 403,
        text: '',
        error: `Redirección bloqueada hacia dominio no permitido (${host}).`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: globalThis.Response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        headers: { Accept: acceptHeader },
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 504,
        text: '',
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'Tiempo de espera agotado al consultar Google Sheets.'
            : `Error de red al consultar Google: ${err instanceof Error ? err.message : 'desconocido'}`,
      };
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return {
          ok: false,
          status: response.status,
          text: '',
          error: 'Respuesta de redirección sin destino.',
        };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    const text = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        text,
        error: `Google respondió con estado HTTP ${response.status}. Verifique que el enlace y el nombre de la pestaña existan.`,
      };
    }

    if (
      text.trimStart().startsWith('<!DOCTYPE html') ||
      text.trimStart().startsWith('<html')
    ) {
      if (text.includes('accounts.google.com') || text.includes('ServiceLogin')) {
        return {
          ok: false,
          status: 403,
          text: '',
          error:
            'La hoja de cálculo requiere inicio de sesión. Compártala como «Cualquier persona con el enlace (Lector)» o utilice Google Apps Script.',
        };
      }
      return {
        ok: false,
        status: 422,
        text: '',
        error:
          'Google devolvió una página HTML en lugar de datos CSV/JSON. Verifique los permisos de lectura pública o el Web App de Apps Script.',
      };
    }

    return { ok: true, status: response.status, text };
  }

  return {
    ok: false,
    status: 508,
    text: '',
    error: 'Demasiadas redirecciones al consultar Google.',
  };
}

export function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function buildNormalizedCellMap(rowObj: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(rowObj)) {
    const norm = normalizeHeaderKey(k);
    if (norm && !map.has(norm)) {
      map.set(norm, String(v ?? '').trim());
    }
  }
  return map;
}

function pickCell(cellMap: Map<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = cellMap.get(normalizeHeaderKey(alias));
    if (val !== undefined && val !== '') return val;
  }
  return '';
}

function mapRawRowToExternalRecord(
  source: ExternalSheetSourceConfig,
  rowObj: Record<string, string>,
  rowNumber: number
): IndexedExternalRecord | null {
  const hasAnyValue = Object.values(rowObj).some((v) => String(v ?? '').trim() !== '');
  if (!hasAnyValue) return null;

  const cellMap = buildNormalizedCellMap(rowObj);

  if (source.schemaType === 'decrees') {
    const fechaYear = pickCell(cellMap, ['FECHA', 'Año Fecha']);
    const dia = pickCell(cellMap, ['DIA', 'Día']);
    const mes = pickCell(cellMap, ['MES']);
    const gazetteRomanYear = pickCell(cellMap, ['AÑO', 'Año de la Gaceta', 'Año Gaceta']);
    const gazetteNumber = pickCell(cellMap, [
      'N° GACETA',
      'No GACETA',
      'Nro GACETA',
      'N° de Gaceta Oficial',
      'Gaceta',
    ]);
    const gazetteType = pickCell(cellMap, [
      'ORDINARIA / EXTRAORDINARIA',
      'Tipo de Gaceta Oficial',
      'Tipo',
    ]);
    const decreeNumber = pickCell(cellMap, [
      'DECRETO N°',
      'Decreto No',
      'N° Decreto',
      'Decreto',
    ]);
    const ente = pickCell(cellMap, ['ENTE', 'Institución', 'Organismo']);
    const sumario = pickCell(cellMap, ['SUMARIO', 'Resumen', 'Descripción']);
    const transcriptionDate = pickCell(cellMap, [
      'Fecha de Transcripción',
      'Fecha Transcripción',
    ]);
    const transcriptor = pickCell(cellMap, ['Transcriptor', 'Analista']);
    const imageUrl = pickCell(cellMap, [
      'Imagen de la Gaceta',
      'Imagen de la Cageta',
      'Imagen de la Gaceta Oficial',
      'Imagen',
      'URL Imagen',
    ]);

    const record: GazetteDecreeRecord = {
      id: `${source.id}:row-${rowNumber}`,
      sourceId: source.id,
      sourceName: source.name,
      schemaType: 'decrees',
      rowNumber,
      fechaYear,
      dia,
      mes,
      gazetteRomanYear,
      gazetteNumber,
      gazetteType,
      decreeNumber,
      ente,
      sumario,
      transcriptionDate,
      transcriptor,
      imageUrl,
    };

    const searchText = normalizeExternalSearchText(sumario);

    return {
      record,
      searchText,
      gazetteTypeNorm: normalizeExternalSearchText(gazetteType),
      yearText: normalizeExternalSearchText(fechaYear),
    };
  }

  if (source.schemaType === 'naturalizations') {
    const gazetteNumber = pickCell(cellMap, [
      'N° de Gaceta Oficial',
      'No de Gaceta Oficial',
      'N° Gaceta',
      'Gaceta',
    ]);
    const gazetteType = pickCell(cellMap, [
      'Tipo de Gaceta Oficial',
      'ORDINARIA / EXTRAORDINARIA',
      'Tipo',
    ]);
    const gazetteYear = pickCell(cellMap, [
      'Año de la Gaceta Oficial',
      'Año Gaceta',
      'Año',
    ]);
    const gazetteDate = pickCell(cellMap, [
      'Fecha de la Gaceta Oficial',
      'Fecha Gaceta',
      'Fecha',
    ]);
    const page = pickCell(cellMap, ['Página', 'Pagina', 'Pag']);
    const column = pickCell(cellMap, ['Columna', 'Col']);
    const line = pickCell(cellMap, ['Línea', 'Linea']);
    const expediente = pickCell(cellMap, ['Expediente', 'Exp']);
    const personName = pickCell(cellMap, [
      'Nombre de la Persona',
      'Nombre',
      'Persona',
      'Ciudadano',
    ]);
    const cedula = pickCell(cellMap, ['Cédula', 'Cedula', 'Documento']);
    const transcriptionDate = pickCell(cellMap, [
      'Fecha de Transcripción',
      'Fecha Transcripción',
    ]);
    const transcriptor = pickCell(cellMap, ['Transcriptor', 'Analista']);
    const imageUrl = pickCell(cellMap, [
      'Imagen de la Cageta Oficial',
      'Imagen de la Gaceta Oficial',
      'Imagen de la Gaceta',
      'Imagen',
    ]);

    const record: GazetteNaturalizationRecord = {
      id: `${source.id}:row-${rowNumber}`,
      sourceId: source.id,
      sourceName: source.name,
      schemaType: 'naturalizations',
      rowNumber,
      gazetteNumber,
      gazetteType,
      gazetteYear,
      gazetteDate,
      page,
      column,
      line,
      expediente,
      personName,
      cedula,
      transcriptionDate,
      transcriptor,
      imageUrl,
    };

    const searchText = normalizeExternalSearchText(personName);

    return {
      record,
      searchText,
      gazetteTypeNorm: normalizeExternalSearchText(gazetteType),
      yearText: normalizeExternalSearchText(`${gazetteYear} ${gazetteDate}`),
    };
  }

  if (source.schemaType === 'scientific_articles') {
    const publicationType = pickCell(cellMap, [
      'Tipo de Publicación',
      'Tipo de Publicacion',
      'Tipo Publicación',
      'Tipo',
    ]);
    const publicationName = pickCell(cellMap, [
      'Nombre de la Publicación',
      'Nombre de la Publicacion',
      'Publicación',
      'Publicacion',
      'Revista',
      'Revista / Boletín',
      'Boletín',
    ]);
    const publisherInstitution = pickCell(cellMap, [
      'Institución Editora',
      'Institucion Editora',
      'Editorial',
      'Institución',
      'Entidad Editora',
    ]);
    const issn = pickCell(cellMap, ['ISSN', 'ISBN / ISSN', 'Código ISSN']);
    const volume = pickCell(cellMap, ['Volumen', 'Vol.', 'Vol']);
    const issueNumber = pickCell(cellMap, [
      'Número / Edición',
      'Numero / Edicion',
      'Número',
      'Numero',
      'Edición',
      'Edicion',
      'N°',
    ]);
    const publicationYear = pickCell(cellMap, [
      'Año',
      'Ano',
      'Año de Publicación',
      'Año Publicación',
    ]);
    const publicationDate = pickCell(cellMap, [
      'Fecha de Publicación',
      'Fecha de Publicacion',
      'Fecha Publicación',
      'Fecha',
    ]);
    const articleTitle = pickCell(cellMap, [
      'Título del Artículo',
      'Titulo del Articulo',
      'Título',
      'Titulo',
    ]);
    const authors = pickCell(cellMap, [
      'Autor(es)',
      'Autores',
      'Autor',
      'Investigador(es)',
    ]);
    const authorAffiliation = pickCell(cellMap, [
      'Filiación / Institución del Autor',
      'Filiacion / Institucion del Autor',
      'Filiación',
      'Filiacion',
      'Afiliación',
    ]);
    const subjectArea = pickCell(cellMap, [
      'Área Temática / Disciplina',
      'Area Tematica / Disciplina',
      'Área Temática',
      'Disciplina',
      'Tema',
      'Materia',
    ]);
    const keywords = pickCell(cellMap, [
      'Palabras Clave',
      'Keywords',
      'Descriptores',
      'Etiquetas',
    ]);
    const summary = pickCell(cellMap, ['Resumen', 'Síntesis', 'Sintesis', 'Sumario']);
    const abstractText = pickCell(cellMap, ['Abstract', 'Resumen Inglés', 'English Abstract']);
    const articleText = pickCell(cellMap, [
      'Artículo',
      'Articulo',
      'Texto del Artículo',
      'Texto del Articulo',
      'Transcripción',
    ]);
    const pages = pickCell(cellMap, ['Páginas', 'Paginas', 'Página', 'Pág.']);
    const doiOrCode = pickCell(cellMap, [
      'DOI / Código de Referencia',
      'DOI / Codigo de Referencia',
      'DOI',
      'Código de Referencia',
      'Código',
    ]);
    const bibliography = pickCell(cellMap, [
      'Bibliografía',
      'Bibliografia',
      'Referencias',
      'Referencias Bibliográficas',
    ]);
    const language = pickCell(cellMap, ['Idioma', 'Lengua']);
    const imageUrl = pickCell(cellMap, [
      'URL de la Imagen',
      'Imagen',
      'Portada',
      'Imagen de la Publicación',
      'URL Imagen',
    ]);
    const articleUrl = pickCell(cellMap, [
      'URL del Artículo / PDF',
      'URL del Articulo / PDF',
      'URL del Artículo',
      'URL PDF',
      'PDF',
      'Enlace del Artículo',
    ]);
    const cataloger = pickCell(cellMap, [
      'Catalogador',
      'Transcriptor',
      'Analista',
      'Registrado por',
    ]);
    const registrationDate = pickCell(cellMap, [
      'Fecha de Registro',
      'Fecha de Transcripción',
      'Fecha Registro',
    ]);

    const record: ScientificArticleRecord = {
      id: `${source.id}:row-${rowNumber}`,
      sourceId: source.id,
      sourceName: source.name,
      schemaType: 'scientific_articles',
      rowNumber,
      publicationType,
      publicationName,
      publisherInstitution,
      issn,
      volume,
      issueNumber,
      publicationYear,
      publicationDate,
      articleTitle,
      authors,
      authorAffiliation,
      subjectArea,
      keywords,
      summary,
      abstractText,
      articleText,
      pages,
      doiOrCode,
      bibliography,
      language,
      imageUrl,
      articleUrl,
      cataloger,
      registrationDate,
    };

    const searchText = normalizeExternalSearchText(articleText);
    const adminSearchText = normalizeExternalSearchText(
      [
        articleTitle,
        authors,
        authorAffiliation,
        publicationName,
        publicationType,
        publisherInstitution,
        issn,
        subjectArea,
        keywords,
        summary,
        abstractText,
        articleText,
        doiOrCode,
        bibliography,
        publicationYear,
        publicationDate,
      ]
        .filter(Boolean)
        .join(' ')
    );

    return {
      record,
      searchText,
      adminSearchText,
      gazetteTypeNorm: '',
      publicationTypeNorm: normalizeExternalSearchText(publicationType),
      publicationSubjectText: normalizeExternalSearchText(
        `${publicationName} ${subjectArea} ${publisherInstitution}`
      ),
      yearText: normalizeExternalSearchText(`${publicationYear} ${publicationDate}`),
    };
  }

  // Generic external Google Sheet
  const fields: Array<{ key: string; value: string }> = [];
  let title = '';
  let subtitle = '';
  let date = '';
  let referenceCode = '';
  let imageUrl = '';

  for (const [k, rawVal] of Object.entries(rowObj)) {
    const key = String(k || '').trim();
    const value = String(rawVal ?? '').trim();
    if (!key || !value) continue;
    const normKey = normalizeHeaderKey(key);
    if (!imageUrl && (normKey.includes('imagen') || normKey.includes('foto') || /^https:\/\/drive\.google\.com\//i.test(value))) {
      imageUrl = value;
      continue;
    }
    fields.push({ key, value });
    if (
      !title &&
      (normKey.includes('titulo') ||
        normKey.includes('nombre') ||
        normKey.includes('asunto') ||
        normKey.includes('sumario'))
    ) {
      title = value;
    } else if (
      !subtitle &&
      (normKey.includes('ente') ||
        normKey.includes('autor') ||
        normKey.includes('descripcion') ||
        normKey.includes('tipo'))
    ) {
      subtitle = value;
    }
    if (!date && (normKey.includes('fecha') || normKey === 'ano')) {
      date = value;
    }
    if (
      !referenceCode &&
      (normKey.includes('gaceta') ||
        normKey.includes('codigo') ||
        normKey.includes('signatura') ||
        normKey.includes('decreto') ||
        normKey.includes('expediente') ||
        normKey.includes('cedula'))
    ) {
      referenceCode = value;
    }
  }

  if (!title) {
    title = fields[0]?.value || `Registro #${rowNumber}`;
  }
  if (!subtitle && fields.length > 1) {
    subtitle = fields
      .slice(1, 3)
      .map((f) => `${f.key}: ${f.value}`)
      .join(' · ');
  }

  const record: GazetteGenericRecord = {
    id: `${source.id}:row-${rowNumber}`,
    sourceId: source.id,
    sourceName: source.name,
    schemaType: 'generic',
    rowNumber,
    title,
    ...(subtitle ? { subtitle } : {}),
    ...(date ? { date } : {}),
    ...(referenceCode ? { referenceCode } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    fields,
  };

  const searchText = normalizeExternalSearchText(
    fields
      .filter((f) => {
        const hk = normalizeHeaderKey(f.key);
        return hk !== 'transcriptor' && hk !== 'analista';
      })
      .map((f) => `${f.key} ${f.value}`)
      .join(' ')
  );

  return {
    record,
    searchText,
    gazetteTypeNorm: normalizeExternalSearchText(
      fields.find((f) => normalizeHeaderKey(f.key).includes('tipo'))?.value || ''
    ),
    yearText: normalizeExternalSearchText(date),
  };
}

function buildSpreadsheetCsvCandidates(
  parsed: ReturnType<typeof validateExternalSheetSourceUrl>,
  sheetName: string
): string[] {
  if (!parsed.normalizedUrl) return [];
  if (parsed.isPublishedUrl) {
    const pubUrl = new URL(parsed.normalizedUrl);
    pubUrl.searchParams.set('output', 'csv');
    if (parsed.gid) {
      pubUrl.searchParams.set('gid', parsed.gid);
    }
    return [pubUrl.toString()];
  }

  if (!parsed.spreadsheetId) return [];
  const candidates: string[] = [];
  const trimmedSheet = sheetName.trim();
  if (trimmedSheet) {
    candidates.push(
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
        trimmedSheet
      )}`
    );
  }
  if (parsed.gid) {
    candidates.push(
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv&gid=${encodeURIComponent(
        parsed.gid
      )}`
    );
  }
  if (!trimmedSheet && !parsed.gid) {
    candidates.push(
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv`
    );
  }
  return candidates;
}

async function fetchDatasetViaCsv(
  source: ExternalSheetSourceConfig,
  parsed: ReturnType<typeof validateExternalSheetSourceUrl>
): Promise<{
  ok: boolean;
  headers: string[];
  rows: IndexedExternalRecord[];
  error?: string;
}> {
  const candidates = buildSpreadsheetCsvCandidates(parsed, source.sheetName);
  let lastError = 'No se pudo construir la URL de descarga CSV.';

  for (const csvUrl of candidates) {
    const res = await fetchGoogleResourceWithRedirectGuard(csvUrl, 'text/csv,text/plain');
    if (!res.ok) {
      lastError = res.error || lastError;
      continue;
    }

    const matrix = parseCsvMatrix(res.text);
    if (matrix.length === 0) {
      return { ok: true, headers: [], rows: [] };
    }

    const headers = matrix[0].map((h) => String(h || '').trim());
    const indexed: IndexedExternalRecord[] = [];

    for (let r = 1; r < matrix.length; r += 1) {
      const cells = matrix[r];
      const rowObj: Record<string, string> = {};
      for (let c = 0; c < headers.length; c += 1) {
        const header = headers[c];
        if (!header) continue;
        rowObj[header] = String(cells[c] ?? '');
      }
      const mapped = mapRawRowToExternalRecord(source, rowObj, r + 1);
      if (mapped) {
        indexed.push(mapped);
      }
    }

    return { ok: true, headers: headers.filter(Boolean), rows: indexed };
  }

  return { ok: false, headers: [], rows: [], error: lastError };
}

async function tryAppsScriptDirectSearch(
  source: ExternalSheetSourceConfig,
  params: {
    query: string;
    gazetteType: string;
    publicationType: string;
    publicationName: string;
    year: string;
    limit: number;
    offset: number;
    adminFullSearch?: boolean;
  }
): Promise<
  | {
      supported: true;
      ok: true;
      fieldScopedSearch: boolean;
      totalMatched: number;
      totalSourceRows?: number;
      records: ExternalGazetteRecord[];
      warning?: string;
    }
  | {
      supported: false;
      error?: string;
    }
> {
  const url = new URL(source.sourceUrl);
  url.searchParams.set('action', 'search');
  url.searchParams.set('schemaType', source.schemaType);
  if (params.adminFullSearch && source.schemaType === 'scientific_articles') {
    url.searchParams.set('searchMode', 'admin_all');
  }
  if (source.sheetName.trim()) {
    url.searchParams.set('sheetName', source.sheetName.trim());
  }
  if (params.query) url.searchParams.set('q', params.query);
  if (params.gazetteType) url.searchParams.set('gazetteType', params.gazetteType);
  if (params.publicationType) url.searchParams.set('publicationType', params.publicationType);
  if (params.publicationName) url.searchParams.set('publicationName', params.publicationName);
  if (params.year) url.searchParams.set('year', params.year);
  url.searchParams.set('limit', String(params.limit));
  url.searchParams.set('offset', String(params.offset));

  const res = await fetchGoogleResourceWithRedirectGuard(url.toString(), 'application/json');
  if (!res.ok) {
    return { supported: false, error: res.error };
  }

  let json: Record<string, unknown>;
  try {
    json = JSON.parse(res.text) as Record<string, unknown>;
  } catch {
    return { supported: false, error: 'El Apps Script no devolvió JSON válido.' };
  }

  if (json.ok !== true || json.searchSupported !== true || !Array.isArray(json.rows)) {
    return { supported: false };
  }

  const queryTokens = normalizeExternalSearchText(params.query)
    .split(/\s+/)
    .filter(Boolean);
  const adminFullSearchSupported = json.adminFullSearchSupported === true;

  // If admin inventory requested full-field search with a query, fall back cleanly to dataset read + adminSearchText if script is older
  if (
    params.adminFullSearch &&
    source.schemaType === 'scientific_articles' &&
    queryTokens.length > 0 &&
    !adminFullSearchSupported
  ) {
    return { supported: false };
  }

  const fieldScopedSearch = json.fieldScopedSearch === true;
  const articleScopedSearch = json.articleScopedSearch === true;
  const needsClientSearchRescope =
    !params.adminFullSearch &&
    (!fieldScopedSearch ||
      (source.schemaType === 'scientific_articles' && !articleScopedSearch));
  const gazetteTypeNorm = normalizeExternalSearchText(params.gazetteType);
  const publicationTypeNorm = normalizeExternalSearchText(params.publicationType);
  const publicationNameNorm = normalizeExternalSearchText(params.publicationName);
  const yearNorm = normalizeExternalSearchText(params.year);

  const indexedItems: IndexedExternalRecord[] = [];
  for (let i = 0; i < json.rows.length; i += 1) {
    const rawItem = json.rows[i];
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    const rowNumber =
      typeof item._rowNumber === 'number' && Number.isFinite(item._rowNumber)
        ? item._rowNumber
        : params.offset + i + 2;
    const rowObj: Record<string, string> = {};
    for (const [k, v] of Object.entries(item)) {
      if (k === '_rowNumber') continue;
      rowObj[k] = String(v ?? '');
    }
    const mapped = mapRawRowToExternalRecord(source, rowObj, rowNumber);
    if (mapped) indexedItems.push(mapped);
  }

  let records = indexedItems.map((m) => m.record);
  let totalMatched =
    typeof json.totalMatched === 'number' && Number.isFinite(json.totalMatched)
      ? json.totalMatched
      : records.length;
  let warning: string | undefined;

  if (needsClientSearchRescope && (queryTokens.length > 0 || publicationTypeNorm || publicationNameNorm)) {
    const filtered = filterIndexedRecords(
      indexedItems,
      queryTokens,
      gazetteTypeNorm,
      yearNorm,
      publicationTypeNorm,
      publicationNameNorm,
      false
    );
    records = filtered.map((m) => m.record);
    if (records.length < indexedItems.length) {
      totalMatched = records.length;
    }
    warning =
      source.schemaType === 'scientific_articles'
        ? 'Su Web App de Apps Script aún tiene una versión anterior que no filtra exclusivamente por el campo «Artículo». Copie el código actualizado en Configuración General → Google Sheets y guárdelo como «Nueva versión».'
        : 'Su Web App de Apps Script aún tiene la versión anterior (busca en todas las columnas). Copie el código actualizado en Configuración General → Google Sheets y créelo como «Nueva versión» en Apps Script.';
  }

  const totalSourceRows =
    typeof json.totalRows === 'number' && Number.isFinite(json.totalRows)
      ? json.totalRows
      : undefined;

  return {
    supported: true,
    ok: true,
    fieldScopedSearch,
    totalMatched,
    totalSourceRows,
    records,
    ...(warning ? { warning } : {}),
  };
}

async function fetchDatasetViaAppsScriptRead(
  source: ExternalSheetSourceConfig
): Promise<{
  ok: boolean;
  headers: string[];
  rows: IndexedExternalRecord[];
  error?: string;
}> {
  const url = new URL(source.sourceUrl);
  url.searchParams.set('action', 'read_sheet');
  if (source.sheetName.trim()) {
    url.searchParams.set('sheetName', source.sheetName.trim());
  }

  const res = await fetchGoogleResourceWithRedirectGuard(url.toString(), 'application/json');
  if (!res.ok) {
    return { ok: false, headers: [], rows: [], error: res.error };
  }

  let json: Record<string, unknown>;
  try {
    json = JSON.parse(res.text) as Record<string, unknown>;
  } catch {
    return { ok: false, headers: [], rows: [], error: 'El Apps Script no devolvió JSON válido.' };
  }

  if (json.ok !== true) {
    return {
      ok: false,
      headers: [],
      rows: [],
      error:
        typeof json.error === 'string' && json.error
          ? json.error
          : 'El Apps Script reportó un error al leer la hoja.',
    };
  }

  const rawRows = Array.isArray(json.rows) ? (json.rows as Array<Record<string, unknown>>) : [];
  const headerSet = new Set<string>();
  const indexed: IndexedExternalRecord[] = [];

  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    if (!raw || typeof raw !== 'object') continue;
    const rowObj: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k === '_rowNumber') continue;
      headerSet.add(k);
      rowObj[k] = String(v ?? '');
    }
    const mapped = mapRawRowToExternalRecord(source, rowObj, i + 2);
    if (mapped) indexed.push(mapped);
  }

  return {
    ok: true,
    headers: Array.from(headerSet),
    rows: indexed,
  };
}

async function loadExternalSourceDataset(
  source: ExternalSheetSourceConfig,
  forceRefresh = false
): Promise<{
  ok: boolean;
  headers: string[];
  rows: IndexedExternalRecord[];
  error?: string;
}> {
  const validated = validateExternalSheetSourceUrl(source.sourceUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    return {
      ok: false,
      headers: [],
      rows: [],
      error: validated.error || 'Enlace de Google Sheets no configurado.',
    };
  }

  const cacheKey = `${source.id}|${validated.normalizedUrl}|${source.sheetName.trim()}`;
  const cached = datasetCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { ok: true, headers: cached.headers, rows: cached.rows };
  }

  const loaded =
    validated.kind === 'apps_script'
      ? await fetchDatasetViaAppsScriptRead(source)
      : await fetchDatasetViaCsv(source, validated);

  if (loaded.ok) {
    datasetCache.set(cacheKey, {
      fetchedAt: Date.now(),
      headers: loaded.headers,
      rows: loaded.rows,
    });
  }

  return loaded;
}

function filterIndexedRecords(
  rows: IndexedExternalRecord[],
  tokens: string[],
  gazetteTypeNorm: string,
  yearNorm: string,
  publicationTypeNorm = '',
  publicationNameNorm = '',
  adminFullSearch = false
): IndexedExternalRecord[] {
  return rows.filter((item) => {
    if (gazetteTypeNorm && !item.gazetteTypeNorm.includes(gazetteTypeNorm)) {
      return false;
    }
    if (
      publicationTypeNorm &&
      !(item.publicationTypeNorm || '').includes(publicationTypeNorm)
    ) {
      return false;
    }
    if (
      publicationNameNorm &&
      !(item.publicationSubjectText || '').includes(publicationNameNorm)
    ) {
      return false;
    }
    if (yearNorm && !item.yearText.includes(yearNorm)) {
      return false;
    }
    const haystack =
      adminFullSearch && item.adminSearchText ? item.adminSearchText : item.searchText;
    for (const token of tokens) {
      if (!haystack.includes(token)) {
        return false;
      }
    }
    return true;
  });
}

export function getExpectedExternalSheetHeaders(
  schemaType: ExternalSheetSchemaType
): string[] {
  if (schemaType === 'decrees') {
    return [
      'FECHA',
      'DIA',
      'MES',
      'AÑO',
      'N° GACETA',
      'ORDINARIA / EXTRAORDINARIA',
      'DECRETO N°',
      'ENTE',
      'SUMARIO',
      'Fecha de Transcripción',
      'Transcriptor',
      'Imagen de la Gaceta',
    ];
  }
  if (schemaType === 'naturalizations') {
    return [
      'N° de Gaceta Oficial',
      'Tipo de Gaceta Oficial',
      'Año de la Gaceta Oficial',
      'Fecha de la Gaceta Oficial',
      'Página',
      'Columna',
      'Línea',
      'Expediente',
      'Nombre de la Persona',
      'Cédula',
      'Fecha de Transcripción',
      'Transcriptor',
      'Imagen de la Gaceta Oficial',
    ];
  }
  if (schemaType === 'scientific_articles') {
    return [
      'Tipo de Publicación',
      'Nombre de la Publicación',
      'Institución Editora',
      'ISSN',
      'Volumen',
      'Número / Edición',
      'Año',
      'Fecha de Publicación',
      'Título del Artículo',
      'Autor(es)',
      'Filiación / Institución del Autor',
      'Área Temática / Disciplina',
      'Palabras Clave',
      'Resumen',
      'Abstract',
      'Artículo',
      'Páginas',
      'DOI / Código de Referencia',
      'Bibliografía',
      'Idioma',
      'URL de la Imagen',
      'URL del Artículo / PDF',
      'Catalogador',
      'Fecha de Registro',
    ];
  }
  return [];
}

export async function testExternalSheetSource(
  source: ExternalSheetSourceConfig
): Promise<{
  ok: boolean;
  totalRows: number;
  headers: string[];
  sampleRecords: ExternalGazetteRecord[];
  message: string;
  error?: string;
}> {
  invalidateExternalSheetCache(source.id);

  const validated = validateExternalSheetSourceUrl(source.sourceUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    return {
      ok: false,
      totalRows: 0,
      headers: [],
      sampleRecords: [],
      message: validated.error || 'Indique una URL válida de Google Sheets.',
      error: validated.error || 'URL no válida.',
    };
  }

  if (validated.kind === 'apps_script') {
    const expectedHeaders = getExpectedExternalSheetHeaders(source.schemaType);
    const initRes = await postExternalAppsScriptJson(validated.normalizedUrl, {
      action: 'init_sheet',
      sheetName: source.sheetName.trim(),
      schemaType: source.schemaType,
      headers: expectedHeaders,
    });

    if (initRes.ok && initRes.json?.ok === true && initRes.json?.initSupported === true) {
      let totalRows =
        typeof initRes.json.totalRows === 'number' && Number.isFinite(initRes.json.totalRows)
          ? initRes.json.totalRows
          : 0;
      const accurateCount = initRes.json.accurateCount === true;
      const rawLastRow =
        typeof initRes.json.rawLastRow === 'number' && Number.isFinite(initRes.json.rawLastRow)
          ? initRes.json.rawLastRow
          : undefined;
      if (!accurateCount && source.schemaType === 'scientific_articles') {
        const sciStats = await tryAppsScriptStats(source);
        if (sciStats && typeof sciStats.totalRows === 'number') {
          totalRows = sciStats.totalRows;
        }
      }
      const headers = Array.isArray(initRes.json.headers)
        ? initRes.json.headers.map((h) => String(h || '').trim()).filter(Boolean)
        : expectedHeaders;
      const activeTabName =
        typeof initRes.json.sheetName === 'string' && initRes.json.sheetName.trim()
          ? initRes.json.sheetName.trim()
          : source.sheetName || 'hoja activa';
      const createdSheet = initRes.json.createdSheet === true;
      const createdHeaders = initRes.json.createdHeaders === true;
      const addedHeadersCount =
        typeof initRes.json.addedHeadersCount === 'number' ? initRes.json.addedHeadersCount : 0;

      const omittedEmptyRows =
        accurateCount && rawLastRow !== undefined && rawLastRow - 1 > totalRows
          ? rawLastRow - 1 - totalRows
          : 0;

      let statusNote = `Conexión exitosa (Apps Script escalable): ${totalRows.toLocaleString(
        'es-VE'
      )} registros reales detectados en «${activeTabName}»${
        omittedEmptyRows > 0
          ? ` (se omitieron ${omittedEmptyRows.toLocaleString('es-VE')} filas vacías residuales)`
          : ''
      }.`;
      if (!accurateCount && totalRows > 0 && source.schemaType !== 'scientific_articles') {
        statusNote +=
          ' Nota: este Apps Script aún mide la última fila física; si limpió o eliminó filas en Google Sheets, actualice el script con «Nueva versión» o elimine las filas vacías sobrantes en la hoja.';
      }
      if (createdSheet || createdHeaders) {
        statusNote = `Conexión exitosa: se preparó automáticamente la pestaña «${activeTabName}» con ${headers.length} columnas listas en Google Sheets (${totalRows.toLocaleString(
          'es-VE'
        )} registros).`;
      } else if (addedHeadersCount > 0) {
        statusNote = `Conexión exitosa: se sincronizó la pestaña «${activeTabName}» y se agregaron ${addedHeadersCount} columna(s) nueva(s) (${totalRows.toLocaleString(
          'es-VE'
        )} registros).`;
      }

      return {
        ok: true,
        totalRows,
        headers,
        sampleRecords: [],
        message: statusNote,
      };
    }

    const infoUrl = new URL(validated.normalizedUrl);
    infoUrl.searchParams.set('action', 'info');
    if (source.sheetName.trim()) {
      infoUrl.searchParams.set('sheetName', source.sheetName.trim());
    }
    const infoRes = await fetchGoogleResourceWithRedirectGuard(
      infoUrl.toString(),
      'application/json'
    );
    if (infoRes.ok) {
      try {
        const json = JSON.parse(infoRes.text) as Record<string, unknown>;
        if (json.ok === true && json.infoSupported === true) {
          let totalRows =
            typeof json.totalRows === 'number' && Number.isFinite(json.totalRows)
              ? json.totalRows
              : 0;
          const accurateCount = json.accurateCount === true;
          const rawLastRow =
            typeof json.rawLastRow === 'number' && Number.isFinite(json.rawLastRow)
              ? json.rawLastRow
              : undefined;
          if (!accurateCount && source.schemaType === 'scientific_articles') {
            const sciStats = await tryAppsScriptStats(source);
            if (sciStats && typeof sciStats.totalRows === 'number') {
              totalRows = sciStats.totalRows;
            }
          }
          const headers = Array.isArray(json.headers)
            ? json.headers.map((h) => String(h || '').trim()).filter(Boolean)
            : [];
          const sampleRaw = Array.isArray(json.sampleRows)
            ? (json.sampleRows as Array<Record<string, unknown>>)
            : [];
          const sampleRecords: ExternalGazetteRecord[] = [];
          for (let i = 0; i < sampleRaw.length; i += 1) {
            const rowObj: Record<string, string> = {};
            for (const [k, v] of Object.entries(sampleRaw[i] ?? {})) {
              if (k === '_rowNumber') continue;
              rowObj[k] = String(v ?? '');
            }
            const mapped = mapRawRowToExternalRecord(source, rowObj, i + 2);
            if (mapped) sampleRecords.push(mapped.record);
          }
          const omittedEmptyRows =
            accurateCount && rawLastRow !== undefined && rawLastRow - 1 > totalRows
              ? rawLastRow - 1 - totalRows
              : 0;
          let infoMsg = `Conexión exitosa (Apps Script escalable): ${totalRows.toLocaleString(
            'es-VE'
          )} registros reales detectados en «${source.sheetName || json.sheetName || 'hoja activa'}»${
            omittedEmptyRows > 0
              ? ` (se omitieron ${omittedEmptyRows.toLocaleString('es-VE')} filas vacías residuales)`
              : ''
          }.`;
          if (!accurateCount && totalRows > 0 && source.schemaType !== 'scientific_articles') {
            infoMsg +=
              ' Nota: este Apps Script aún mide la última fila física; si limpió o eliminó filas en Google Sheets, actualice el script con «Nueva versión» o elimine las filas vacías sobrantes en la hoja.';
          }
          return {
            ok: true,
            totalRows,
            headers,
            sampleRecords,
            message: infoMsg,
          };
        }
      } catch {
        // Fallback to standard dataset read below
      }
    }
  }

  const dataset = await loadExternalSourceDataset(source, true);
  if (!dataset.ok) {
    return {
      ok: false,
      totalRows: 0,
      headers: [],
      sampleRecords: [],
      message: dataset.error || 'No se pudo leer la hoja externa.',
      error: dataset.error,
    };
  }

  const sampleRecords = dataset.rows.slice(0, 3).map((r) => r.record);
  return {
    ok: true,
    totalRows: dataset.rows.length,
    headers: dataset.headers,
    sampleRecords,
    message: `Conexión exitosa: ${dataset.rows.length.toLocaleString(
      'es-VE'
    )} registros listos para búsqueda en «${source.name}».`,
  };
}

export async function searchExternalGazettes(params: {
  sources: ExternalSheetSourceConfig[];
  query: string;
  sourceId?: string;
  schemaType?: ExternalSheetSchemaType | '';
  gazetteType?: string;
  publicationType?: string;
  publicationName?: string;
  year?: string;
  page?: number;
  pageSize?: number;
  includeDisabledInPublic?: boolean;
  adminFullSearch?: boolean;
  forceRefresh?: boolean;
}): Promise<ExternalGazetteSearchResponse> {
  const cleanQuery = String(params.query || '').trim();
  const queryTokens = normalizeExternalSearchText(cleanQuery)
    .split(/\s+/)
    .filter(Boolean);
  const gazetteTypeNorm = normalizeExternalSearchText(params.gazetteType || '');
  const publicationTypeNorm = normalizeExternalSearchText(params.publicationType || '');
  const publicationNameNorm = normalizeExternalSearchText(params.publicationName || '');
  const yearNorm = normalizeExternalSearchText(params.year || '');
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.max(1, Math.min(50, Number(params.pageSize) || 25));
  const offset = (page - 1) * pageSize;

  const candidateSources = params.sources.filter((src) => {
    if (!params.includeDisabledInPublic && !src.enabledInPublicCatalog) return false;
    if (params.sourceId && src.id !== params.sourceId) return false;
    if (params.schemaType && src.schemaType !== params.schemaType) return false;
    return Boolean(src.sourceUrl && src.sourceUrl.trim());
  });

  if (candidateSources.length === 0) {
    return {
      ok: true,
      query: cleanQuery,
      page,
      pageSize,
      totalMatched: 0,
      hasMore: false,
      records: [],
      sourceStats: [],
      configuredSourcesCount: 0,
    };
  }

  // Single-source fast path for Apps Script scalable search
  if (candidateSources.length === 1) {
    const singleSource = candidateSources[0];
    const validated = validateExternalSheetSourceUrl(singleSource.sourceUrl);
    if (validated.valid && validated.kind === 'apps_script') {
      const direct = await tryAppsScriptDirectSearch(singleSource, {
        query: cleanQuery,
        gazetteType: params.gazetteType || '',
        publicationType: params.publicationType || '',
        publicationName: params.publicationName || '',
        year: params.year || '',
        limit: pageSize,
        offset,
        adminFullSearch: params.adminFullSearch,
      });
      if (direct.supported) {
        return {
          ok: true,
          query: cleanQuery,
          page,
          pageSize,
          totalMatched: direct.totalMatched,
          hasMore: offset + direct.records.length < direct.totalMatched,
          records: direct.records,
          sourceStats: [
            {
              sourceId: singleSource.id,
              sourceName: singleSource.name,
              schemaType: singleSource.schemaType,
              matchedCount: direct.totalMatched,
              totalSourceRows: direct.totalSourceRows,
              ...(direct.warning ? { error: direct.warning } : {}),
            },
          ],
          configuredSourcesCount: 1,
        };
      }
    }
  }

  // Multi-source or CSV/cached search
  const perSourceResults = await Promise.all(
    candidateSources.map(async (src) => {
      const validated = validateExternalSheetSourceUrl(src.sourceUrl);
      if (validated.valid && validated.kind === 'apps_script') {
        const direct = await tryAppsScriptDirectSearch(src, {
          query: cleanQuery,
          gazetteType: params.gazetteType || '',
          publicationType: params.publicationType || '',
          publicationName: params.publicationName || '',
          year: params.year || '',
          limit: pageSize + offset,
          offset: 0,
          adminFullSearch: params.adminFullSearch,
        });
        if (direct.supported) {
          return {
            source: src,
            totalSourceRows: direct.totalSourceRows,
            totalMatched: direct.totalMatched,
            records: direct.records,
            error: direct.warning as string | undefined,
          };
        }
      }

      const dataset = await loadExternalSourceDataset(src, Boolean(params.forceRefresh));
      if (!dataset.ok) {
        return {
          source: src,
          totalSourceRows: src.lastRowCount,
          totalMatched: 0,
          records: [] as ExternalGazetteRecord[],
          error: dataset.error,
        };
      }

      const matched = filterIndexedRecords(
        dataset.rows,
        queryTokens,
        gazetteTypeNorm,
        yearNorm,
        publicationTypeNorm,
        publicationNameNorm,
        Boolean(params.adminFullSearch)
      );
      return {
        source: src,
        totalSourceRows: dataset.rows.length,
        totalMatched: matched.length,
        records: matched.map((m) => m.record),
        error: undefined as string | undefined,
      };
    })
  );

  const sourceStats: ExternalGazetteSourceStat[] = perSourceResults.map((res) => ({
    sourceId: res.source.id,
    sourceName: res.source.name,
    schemaType: res.source.schemaType,
    matchedCount: res.totalMatched,
    ...(res.totalSourceRows !== undefined ? { totalSourceRows: res.totalSourceRows } : {}),
    ...(res.error ? { error: res.error } : {}),
  }));

  const totalMatched = perSourceResults.reduce((sum, r) => sum + r.totalMatched, 0);

  // Interleave/merge records across sources smoothly or slice directly for single source
  let mergedRecords: ExternalGazetteRecord[] = [];
  if (perSourceResults.length === 1) {
    const single = perSourceResults[0];
    mergedRecords =
      single.records.length > pageSize || offset === 0
        ? single.records.slice(offset, offset + pageSize)
        : single.records;
  } else {
    const combined: ExternalGazetteRecord[] = [];
    const maxLen = Math.max(0, ...perSourceResults.map((r) => r.records.length));
    for (let i = 0; i < maxLen; i += 1) {
      for (const r of perSourceResults) {
        if (i < r.records.length) {
          combined.push(r.records[i]);
        }
      }
    }
    mergedRecords = combined.slice(offset, offset + pageSize);
  }

  return {
    ok: true,
    query: cleanQuery,
    page,
    pageSize,
    totalMatched,
    hasMore: offset + mergedRecords.length < totalMatched,
    records: mergedRecords,
    sourceStats,
    configuredSourcesCount: candidateSources.length,
  };
}

function sanitizeExternalSheetCell(value: unknown): string {
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (/^[=@\t\r]/.test(str) || /^[+-][A-Za-z(]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function buildSanitizedExternalRows(
  schemaType: ExternalSheetSchemaType,
  rawRows: Array<Record<string, unknown>>
): { ok: true; rows: Array<Record<string, string>> } | { ok: false; error: string } {
  const cleanRows: Array<Record<string, string>> = [];

  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    if (!raw || typeof raw !== 'object') continue;

    if (schemaType === 'decrees') {
      const fecha = sanitizeExternalSheetCell(raw.fechaYear ?? raw.FECHA ?? '');
      const dia = sanitizeExternalSheetCell(raw.dia ?? raw.DIA ?? '');
      const mes = sanitizeExternalSheetCell(raw.mes ?? raw.MES ?? '');
      const ano = sanitizeExternalSheetCell(raw.gazetteRomanYear ?? raw['AÑO'] ?? '');
      const gaceta = sanitizeExternalSheetCell(raw.gazetteNumber ?? raw['N° GACETA'] ?? '');
      const tipo =
        sanitizeExternalSheetCell(raw.gazetteType ?? raw['ORDINARIA / EXTRAORDINARIA'] ?? '') ||
        'Ordinaria';
      const decreto = sanitizeExternalSheetCell(raw.decreeNumber ?? raw['DECRETO N°'] ?? '');
      const ente = sanitizeExternalSheetCell(raw.ente ?? raw.ENTE ?? '');
      const sumario = sanitizeExternalSheetCell(raw.sumario ?? raw.SUMARIO ?? '');
      const fechaTrans = sanitizeExternalSheetCell(
        raw.transcriptionDate ?? raw['Fecha de Transcripción'] ?? ''
      );
      const transcriptor = sanitizeExternalSheetCell(
        raw.transcriptor ?? raw['Transcriptor'] ?? ''
      );
      const imagen = sanitizeExternalSheetCell(raw.imageUrl ?? raw['Imagen de la Gaceta'] ?? '');

      if (!gaceta) {
        return {
          ok: false,
          error: 'Indique el N° de Gaceta Oficial para poder guardar los decretos.',
        };
      }
      if (!decreto && !sumario) {
        return {
          ok: false,
          error: `El decreto #${i + 1} debe incluir al menos el N° de Decreto o el Sumario.`,
        };
      }

      cleanRows.push({
        FECHA: fecha,
        DIA: dia,
        MES: mes,
        'AÑO': ano,
        'N° GACETA': gaceta,
        'ORDINARIA / EXTRAORDINARIA': tipo,
        'DECRETO N°': decreto,
        ENTE: ente,
        SUMARIO: sumario,
        'Fecha de Transcripción': fechaTrans,
        Transcriptor: transcriptor,
        'Imagen de la Gaceta': imagen,
      });
      continue;
    }

    if (schemaType === 'naturalizations') {
      const gaceta = sanitizeExternalSheetCell(
        raw.gazetteNumber ?? raw['N° de Gaceta Oficial'] ?? ''
      );
      const tipo =
        sanitizeExternalSheetCell(raw.gazetteType ?? raw['Tipo de Gaceta Oficial'] ?? '') ||
        'Ordinaria';
      const ano = sanitizeExternalSheetCell(
        raw.gazetteYear ?? raw['Año de la Gaceta Oficial'] ?? ''
      );
      const fecha = sanitizeExternalSheetCell(
        raw.gazetteDate ?? raw['Fecha de la Gaceta Oficial'] ?? ''
      );
      const pagina = sanitizeExternalSheetCell(raw.page ?? raw['Página'] ?? '');
      const columna = sanitizeExternalSheetCell(raw.column ?? raw['Columna'] ?? '');
      const linea = sanitizeExternalSheetCell(raw.line ?? raw['Línea'] ?? '');
      const expediente = sanitizeExternalSheetCell(raw.expediente ?? raw['Expediente'] ?? '');
      const nombre = sanitizeExternalSheetCell(
        raw.personName ?? raw['Nombre de la Persona'] ?? ''
      );
      const cedula = sanitizeExternalSheetCell(raw.cedula ?? raw['Cédula'] ?? '');
      const fechaTrans = sanitizeExternalSheetCell(
        raw.transcriptionDate ?? raw['Fecha de Transcripción'] ?? ''
      );
      const transcriptor = sanitizeExternalSheetCell(
        raw.transcriptor ?? raw['Transcriptor'] ?? ''
      );
      const imagen = sanitizeExternalSheetCell(
        raw.imageUrl ?? raw['Imagen de la Cageta Oficial'] ?? raw['Imagen de la Gaceta Oficial'] ?? ''
      );

      if (!gaceta) {
        return {
          ok: false,
          error: 'Indique el N° de Gaceta Oficial para registrar las personas naturalizadas.',
        };
      }
      if (!nombre) {
        return {
          ok: false,
          error: `La persona #${i + 1} debe incluir el «Nombre de la Persona».`,
        };
      }

      cleanRows.push({
        'N° de Gaceta Oficial': gaceta,
        'Tipo de Gaceta Oficial': tipo,
        'Año de la Gaceta Oficial': ano,
        'Fecha de la Gaceta Oficial': fecha,
        'Página': pagina,
        Columna: columna,
        'Línea': linea,
        Expediente: expediente,
        'Nombre de la Persona': nombre,
        'Cédula': cedula,
        'Fecha de Transcripción': fechaTrans,
        Transcriptor: transcriptor,
        'Imagen de la Cageta Oficial': imagen,
      });
      continue;
    }

    if (schemaType === 'scientific_articles') {
      const tipoPub =
        sanitizeExternalSheetCell(
          raw.publicationType ?? raw['Tipo de Publicación'] ?? ''
        ) || 'Revista Arbitrada';
      const nombrePub = sanitizeExternalSheetCell(
        raw.publicationName ?? raw['Nombre de la Publicación'] ?? ''
      );
      const editorial = sanitizeExternalSheetCell(
        raw.publisherInstitution ?? raw['Institución Editora'] ?? ''
      );
      const issn = sanitizeExternalSheetCell(raw.issn ?? raw['ISSN'] ?? '');
      const volumen = sanitizeExternalSheetCell(raw.volume ?? raw['Volumen'] ?? '');
      const numero = sanitizeExternalSheetCell(
        raw.issueNumber ?? raw['Número / Edición'] ?? ''
      );
      const ano = sanitizeExternalSheetCell(
        raw.publicationYear ?? raw['Año'] ?? ''
      );
      const fechaPub = sanitizeExternalSheetCell(
        raw.publicationDate ?? raw['Fecha de Publicación'] ?? ''
      );
      const titulo = sanitizeExternalSheetCell(
        raw.articleTitle ?? raw['Título del Artículo'] ?? ''
      );
      const autores = sanitizeExternalSheetCell(
        raw.authors ?? raw['Autor(es)'] ?? ''
      );
      const filiacion = sanitizeExternalSheetCell(
        raw.authorAffiliation ?? raw['Filiación / Institución del Autor'] ?? ''
      );
      const area = sanitizeExternalSheetCell(
        raw.subjectArea ?? raw['Área Temática / Disciplina'] ?? ''
      );
      const palabras = sanitizeExternalSheetCell(
        raw.keywords ?? raw['Palabras Clave'] ?? ''
      );
      const resumen = sanitizeExternalSheetCell(
        raw.summary ?? raw['Resumen'] ?? ''
      );
      const abstractText = sanitizeExternalSheetCell(
        raw.abstractText ?? raw['Abstract'] ?? ''
      );
      const textoArticulo = sanitizeExternalSheetCell(
        raw.articleText ?? raw['Artículo'] ?? raw['Articulo'] ?? ''
      );
      const paginas = sanitizeExternalSheetCell(
        raw.pages ?? raw['Páginas'] ?? ''
      );
      const doi = sanitizeExternalSheetCell(
        raw.doiOrCode ?? raw['DOI / Código de Referencia'] ?? ''
      );
      const bibliografia = sanitizeExternalSheetCell(
        raw.bibliography ?? raw['Bibliografía'] ?? ''
      );
      const idioma = sanitizeExternalSheetCell(
        raw.language ?? raw['Idioma'] ?? ''
      );
      const imagen = sanitizeExternalSheetCell(
        raw.imageUrl ?? raw['URL de la Imagen'] ?? ''
      );
      const pdfUrl = sanitizeExternalSheetCell(
        raw.articleUrl ?? raw['URL del Artículo / PDF'] ?? ''
      );
      const catalogador = sanitizeExternalSheetCell(
        raw.cataloger ?? raw['Catalogador'] ?? ''
      );
      const fechaReg = sanitizeExternalSheetCell(
        raw.registrationDate ?? raw['Fecha de Registro'] ?? ''
      );

      if (!nombrePub) {
        return {
          ok: false,
          error:
            'Indique el Nombre de la Publicación Seriada (Revista, Boletín, etc.) antes de guardar.',
        };
      }
      if (!titulo) {
        return {
          ok: false,
          error: `El artículo #${i + 1} debe incluir el «Título del Artículo».`,
        };
      }
      if (!autores) {
        return {
          ok: false,
          error: `El artículo #${i + 1} debe incluir al menos un «Autor(es)».`,
        };
      }

      cleanRows.push({
        'Tipo de Publicación': tipoPub,
        'Nombre de la Publicación': nombrePub,
        'Institución Editora': editorial,
        ISSN: issn,
        Volumen: volumen,
        'Número / Edición': numero,
        'Año': ano,
        'Fecha de Publicación': fechaPub,
        'Título del Artículo': titulo,
        'Autor(es)': autores,
        'Filiación / Institución del Autor': filiacion,
        'Área Temática / Disciplina': area,
        'Palabras Clave': palabras,
        Resumen: resumen,
        Abstract: abstractText,
        'Artículo': textoArticulo,
        'Páginas': paginas,
        'DOI / Código de Referencia': doi,
        'Bibliografía': bibliografia,
        Idioma: idioma,
        'URL de la Imagen': imagen,
        'URL del Artículo / PDF': pdfUrl,
        Catalogador: catalogador,
        'Fecha de Registro': fechaReg,
      });
      continue;
    }

    // Generic schema
    const genericRow: Record<string, string> = {};
    let hasValue = false;
    for (const [k, v] of Object.entries(raw)) {
      const cleanKey = String(k || '').trim();
      if (!cleanKey) continue;
      const cleanVal = sanitizeExternalSheetCell(v);
      if (cleanVal) hasValue = true;
      genericRow[cleanKey] = cleanVal;
    }
    if (!hasValue) {
      return {
        ok: false,
        error: `El registro #${i + 1} está vacío. Complete al menos un campo.`,
      };
    }
    cleanRows.push(genericRow);
  }

  if (cleanRows.length === 0) {
    return { ok: false, error: 'Agregue al menos un registro válido antes de guardar.' };
  }

  return { ok: true, rows: cleanRows };
}

async function postExternalAppsScriptJson(
  targetUrl: string,
  payloadBody: Record<string, unknown>
): Promise<{
  ok: boolean;
  json?: Record<string, unknown>;
  error?: string;
}> {
  let currentUrl = targetUrl;
  let method: 'POST' | 'GET' = 'POST';

  for (let hop = 0; hop < 6; hop += 1) {
    let parsed: URL;
    try {
      parsed = new URL(currentUrl);
    } catch {
      return { ok: false, error: 'URL de Google Apps Script inválida.' };
    }

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || !ALLOWED_EXTERNAL_GOOGLE_HOSTS.has(host)) {
      return {
        ok: false,
        error: `Redirección bloqueada hacia dominio no permitido (${host}).`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: globalThis.Response;
    try {
      response = await fetch(currentUrl, {
        method,
        ...(method === 'POST'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payloadBody),
            }
          : {}),
        redirect: 'manual',
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      return {
        ok: false,
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'Tiempo de espera agotado al guardar en Google Sheets.'
            : `Error de red al guardar en Google Sheets: ${err instanceof Error ? err.message : 'desconocido'}`,
      };
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return { ok: false, error: 'Redirección sin destino desde Google Apps Script.' };
      }
      currentUrl = new URL(location, currentUrl).toString();
      method = 'GET';
      continue;
    }

    const text = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        error: `Google Apps Script respondió HTTP ${response.status} al intentar guardar.`,
      };
    }

    if (
      text.trimStart().startsWith('<!DOCTYPE html') ||
      text.trimStart().startsWith('<html')
    ) {
      return {
        ok: false,
        error:
          'Google Apps Script devolvió una pantalla HTML en lugar de confirmar el guardado. Verifique los permisos del Web App («Cualquier persona»).',
      };
    }

    try {
      const parsedJson = JSON.parse(text) as Record<string, unknown>;
      return { ok: true, json: parsedJson };
    } catch {
      return {
        ok: false,
        error:
          'El Apps Script conectado aún no tiene la función de guardado (doPost). Actualice el script desde Configuración General → Google Sheets.',
      };
    }
  }

  return { ok: false, error: 'Demasiadas redirecciones al guardar en Google Apps Script.' };
}

export async function appendRowsToExternalSheet(params: {
  source: ExternalSheetSourceConfig;
  rawRows: Array<Record<string, unknown>>;
  mainWebhookUrl?: string;
}): Promise<{
  ok: boolean;
  appendedCount: number;
  totalRows?: number;
  message: string;
  error?: string;
}> {
  const { source, rawRows, mainWebhookUrl } = params;
  const validated = validateExternalSheetSourceUrl(source.sourceUrl);
  if (!validated.valid || !validated.normalizedUrl) {
    return {
      ok: false,
      appendedCount: 0,
      message: validated.error || 'Esta fuente de Google Sheets aún no tiene un enlace configurado.',
      error: validated.error || 'Enlace no configurado.',
    };
  }

  const sanitized = buildSanitizedExternalRows(source.schemaType, rawRows);
  if ('error' in sanitized) {
    return {
      ok: false,
      appendedCount: 0,
      message: sanitized.error,
      error: sanitized.error,
    };
  }

  if (validated.kind === 'apps_script') {
    const postRes = await postExternalAppsScriptJson(validated.normalizedUrl, {
      action: 'append_rows',
      sheetName: source.sheetName.trim(),
      schemaType: source.schemaType,
      rows: sanitized.rows,
    });
    if (!postRes.ok || !postRes.json) {
      return {
        ok: false,
        appendedCount: 0,
        message: postRes.error || 'No se pudieron enviar los registros a Google Apps Script.',
        error: postRes.error,
      };
    }
    if (postRes.json.ok !== true || postRes.json.writeSupported !== true) {
      const errMsg =
        typeof postRes.json.error === 'string' && postRes.json.error
          ? postRes.json.error
          : 'El Apps Script de esta hoja aún no incluye el guardado de nuevos registros (doPost). Copie el script actualizado en Configuración General → Google Sheets y cree una «Nueva versión» en Apps Script.';
      return {
        ok: false,
        appendedCount: 0,
        message: errMsg,
        error: errMsg,
      };
    }

    invalidateExternalSheetCache(source.id);
    const appendedCount =
      typeof postRes.json.appendedCount === 'number'
        ? postRes.json.appendedCount
        : sanitized.rows.length;
    const totalRows =
      typeof postRes.json.totalRows === 'number' ? postRes.json.totalRows : undefined;

    return {
      ok: true,
      appendedCount,
      ...(totalRows !== undefined ? { totalRows } : {}),
      message: `Se guardaron ${appendedCount} registro(s) directamente en «${source.name}» (pestaña ${
        postRes.json.sheetName || source.sheetName || 'activa'
      }).`,
    };
  }

  // Direct Google Sheets URL: try writing through main platform Apps Script if available & updated
  if (validated.spreadsheetId && mainWebhookUrl && mainWebhookUrl.trim()) {
    const mainChecked = validateExternalSheetSourceUrl(mainWebhookUrl);
    if (mainChecked.valid && mainChecked.kind === 'apps_script' && mainChecked.normalizedUrl) {
      const postRes = await postExternalAppsScriptJson(mainChecked.normalizedUrl, {
        action: 'append_external_rows',
        spreadsheetId: validated.spreadsheetId,
        sheetName: source.sheetName.trim(),
        schemaType: source.schemaType,
        rows: sanitized.rows,
      });
      if (postRes.ok && postRes.json?.ok === true && postRes.json?.writeSupported === true) {
        invalidateExternalSheetCache(source.id);
        const appendedCount =
          typeof postRes.json.appendedCount === 'number'
            ? postRes.json.appendedCount
            : sanitized.rows.length;
        const totalRows =
          typeof postRes.json.totalRows === 'number' ? postRes.json.totalRows : undefined;
        return {
          ok: true,
          appendedCount,
          ...(totalRows !== undefined ? { totalRows } : {}),
          message: `Se guardaron ${appendedCount} registro(s) en «${source.name}» (pestaña ${
            postRes.json.sheetName || source.sheetName || 'activa'
          }).`,
        };
      }
      if (postRes.ok && postRes.json?.error) {
        const errMsg = String(postRes.json.error);
        return { ok: false, appendedCount: 0, message: errMsg, error: errMsg };
      }
    }
  }

  const readOnlyNotice = `«${source.name}» está conectada actualmente solo con el enlace de lectura de Google Sheets. Para poder guardar nuevos registros desde aquí hacia ese archivo, abra ese Google Sheet → Extensiones → Apps Script, pegue el script actualizado de «Configuración General → Google Sheets» (que ya incluye guardado) y pegue aquí su enlace /exec.`;
  return {
    ok: false,
    appendedCount: 0,
    message: readOnlyNotice,
    error: readOnlyNotice,
  };
}

export async function updateExternalSheetRow(params: {
  source: ExternalSheetSourceConfig;
  rowNumber: number;
  rawRow: Record<string, unknown>;
  expectedTitle?: string;
}): Promise<{
  ok: boolean;
  rowNumber: number;
  totalRows?: number;
  message: string;
  error?: string;
}> {
  const { source, rowNumber, rawRow, expectedTitle } = params;
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return {
      ok: false,
      rowNumber,
      message: 'Número de fila inválido para actualizar.',
      error: 'Número de fila inválido.',
    };
  }

  const validated = validateExternalSheetSourceUrl(source.sourceUrl);
  if (!validated.valid || !validated.normalizedUrl || validated.kind !== 'apps_script') {
    const msg =
      'Para editar registros directamente desde el inventario, la hoja debe estar conectada mediante Google Apps Script (/exec).';
    return { ok: false, rowNumber, message: msg, error: msg };
  }

  const sanitized = buildSanitizedExternalRows(source.schemaType, [rawRow]);
  if ('error' in sanitized) {
    return {
      ok: false,
      rowNumber,
      message: sanitized.error,
      error: sanitized.error,
    };
  }

  const postRes = await postExternalAppsScriptJson(validated.normalizedUrl, {
    action: 'update_row',
    sheetName: source.sheetName.trim(),
    schemaType: source.schemaType,
    rowNumber,
    expectedTitle: expectedTitle ? String(expectedTitle).trim() : '',
    row: sanitized.rows[0],
  });

  if (!postRes.ok || !postRes.json) {
    const msg = postRes.error || 'No se pudo actualizar el registro en Google Sheets.';
    return { ok: false, rowNumber, message: msg, error: msg };
  }

  if (postRes.json.ok !== true || postRes.json.updateSupported !== true) {
    const rawErr =
      typeof postRes.json.error === 'string' && postRes.json.error
        ? postRes.json.error
        : '';
    const errMsg = rawErr.includes('Acción no soportada') || !rawErr
      ? 'El Apps Script de esta hoja aún tiene una versión anterior sin edición directa. Copie el script actualizado en Configuración General → Google Sheets y cree una «Nueva versión» en Apps Script.'
      : rawErr;
    return { ok: false, rowNumber, message: errMsg, error: errMsg };
  }

  invalidateExternalSheetCache(source.id);
  const totalRows =
    typeof postRes.json.totalRows === 'number' ? postRes.json.totalRows : undefined;

  return {
    ok: true,
    rowNumber,
    ...(totalRows !== undefined ? { totalRows } : {}),
    message: `Se actualizó el registro (fila ${rowNumber}) directamente en «${source.name}».`,
  };
}

export async function deleteExternalSheetRow(params: {
  source: ExternalSheetSourceConfig;
  rowNumber: number;
  expectedTitle?: string;
}): Promise<{
  ok: boolean;
  rowNumber: number;
  totalRows?: number;
  message: string;
  error?: string;
}> {
  const { source, rowNumber, expectedTitle } = params;
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return {
      ok: false,
      rowNumber,
      message: 'Número de fila inválido para eliminar.',
      error: 'Número de fila inválido.',
    };
  }

  const validated = validateExternalSheetSourceUrl(source.sourceUrl);
  if (!validated.valid || !validated.normalizedUrl || validated.kind !== 'apps_script') {
    const msg =
      'Para borrar registros directamente desde el inventario, la hoja debe estar conectada mediante Google Apps Script (/exec).';
    return { ok: false, rowNumber, message: msg, error: msg };
  }

  const postRes = await postExternalAppsScriptJson(validated.normalizedUrl, {
    action: 'delete_row',
    sheetName: source.sheetName.trim(),
    schemaType: source.schemaType,
    rowNumber,
    expectedTitle: expectedTitle ? String(expectedTitle).trim() : '',
  });

  if (!postRes.ok || !postRes.json) {
    const msg = postRes.error || 'No se pudo eliminar el registro en Google Sheets.';
    return { ok: false, rowNumber, message: msg, error: msg };
  }

  if (postRes.json.ok !== true || postRes.json.deleteSupported !== true) {
    const rawErr =
      typeof postRes.json.error === 'string' && postRes.json.error
        ? postRes.json.error
        : '';
    const errMsg = rawErr.includes('Acción no soportada') || !rawErr
      ? 'El Apps Script de esta hoja aún tiene una versión anterior sin borrado directo. Copie el script actualizado en Configuración General → Google Sheets y cree una «Nueva versión» en Apps Script.'
      : rawErr;
    return { ok: false, rowNumber, message: errMsg, error: errMsg };
  }

  invalidateExternalSheetCache(source.id);
  const totalRows =
    typeof postRes.json.totalRows === 'number' ? postRes.json.totalRows : undefined;

  return {
    ok: true,
    rowNumber,
    ...(totalRows !== undefined ? { totalRows } : {}),
    message: `Se eliminó el registro (fila ${rowNumber}) directamente de «${source.name}».`,
  };
}

function extractFourDigitYear(raw: string): string {
  const match = String(raw || '').match(/\b(1[89]\d{2}|20\d{2})\b/);
  return match ? match[1] : '';
}

function toSortedBuckets(
  map: Map<string, number>,
  limit = 6
): ExternalGazetteAnalyticsBucket[] {
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
    .slice(0, limit);
}

function computeAnalyticsFromRows(
  source: ExternalSheetSourceConfig,
  rows: IndexedExternalRecord[]
): ExternalGazetteSourceAnalytics {
  const uniqueGazettes = new Set<string>();
  const uniquePublications = new Set<string>();
  const uniqueAuthors = new Set<string>();
  const yearCounts = new Map<string, number>();
  const entityCounts = new Map<string, number>();
  const publicationCounts = new Map<string, number>();
  const subjectCounts = new Map<string, number>();
  const publicationTypeCounts = new Map<string, number>();
  let ordinaryCount = 0;
  let extraordinaryCount = 0;
  let otherTypeCount = 0;
  let withImageCount = 0;
  let withPdfCount = 0;

  for (const item of rows) {
    const rec = item.record;
    if (rec.schemaType === 'scientific_articles') {
      if (rec.imageUrl?.trim()) withImageCount += 1;
      if (rec.articleUrl?.trim()) withPdfCount += 1;

      const pubName = (rec.publicationName || '').trim();
      if (pubName) {
        uniquePublications.add(pubName.toLowerCase());
        publicationCounts.set(pubName, (publicationCounts.get(pubName) ?? 0) + 1);
      }

      const pubType = (rec.publicationType || '').trim() || 'Publicación Seriada';
      publicationTypeCounts.set(pubType, (publicationTypeCounts.get(pubType) ?? 0) + 1);

      const subject = (rec.subjectArea || '').trim();
      if (subject) {
        subjectCounts.set(subject, (subjectCounts.get(subject) ?? 0) + 1);
      }

      const rawAuthors = (rec.authors || '').trim();
      if (rawAuthors) {
        rawAuthors
          .split(/[;\n]+|,(?=\s*[A-ZÁÉÍÓÚÑ][^,]{2,})/)
          .map((a) => a.trim())
          .filter(Boolean)
          .forEach((authorName) => {
            uniqueAuthors.add(authorName.toLowerCase());
            entityCounts.set(authorName, (entityCounts.get(authorName) ?? 0) + 1);
          });
      }

      const yr =
        extractFourDigitYear(rec.publicationYear) ||
        extractFourDigitYear(rec.publicationDate);
      if (yr) yearCounts.set(yr, (yearCounts.get(yr) ?? 0) + 1);
      continue;
    }

    const typeNorm = item.gazetteTypeNorm;
    if (typeNorm.includes('extraordin')) {
      extraordinaryCount += 1;
    } else if (typeNorm.includes('ordin')) {
      ordinaryCount += 1;
    } else if (typeNorm) {
      otherTypeCount += 1;
    }

    if (rec.schemaType === 'decrees') {
      if (rec.imageUrl?.trim()) withImageCount += 1;
      const gNum = (rec.gazetteNumber || '').trim();
      if (gNum) uniqueGazettes.add(gNum.toLowerCase());
      const yr = extractFourDigitYear(rec.fechaYear) || extractFourDigitYear(rec.gazetteRomanYear);
      if (yr) yearCounts.set(yr, (yearCounts.get(yr) ?? 0) + 1);
      const ente = (rec.ente || '').trim();
      if (ente) entityCounts.set(ente, (entityCounts.get(ente) ?? 0) + 1);
    } else if (rec.schemaType === 'naturalizations') {
      if (rec.imageUrl?.trim()) withImageCount += 1;
      const gNum = (rec.gazetteNumber || '').trim();
      if (gNum) uniqueGazettes.add(gNum.toLowerCase());
      const yr = extractFourDigitYear(rec.gazetteYear) || extractFourDigitYear(rec.gazetteDate);
      if (yr) yearCounts.set(yr, (yearCounts.get(yr) ?? 0) + 1);
      const tr = (rec.transcriptor || '').trim();
      if (tr) entityCounts.set(tr, (entityCounts.get(tr) ?? 0) + 1);
    } else {
      if (rec.imageUrl?.trim()) withImageCount += 1;
      const ref = (rec.referenceCode || '').trim();
      if (ref) uniqueGazettes.add(ref.toLowerCase());
      const yr = extractFourDigitYear(rec.date || '');
      if (yr) yearCounts.set(yr, (yearCounts.get(yr) ?? 0) + 1);
    }
  }

  const yearsSorted = Array.from(yearCounts.keys()).sort();
  return {
    sourceId: source.id,
    sourceName: source.name,
    schemaType: source.schemaType,
    sheetName: source.sheetName,
    configured: true,
    enabledInPublicCatalog: source.enabledInPublicCatalog,
    statsGranularity: 'full',
    totalRows: rows.length,
    uniqueGazettesCount: uniqueGazettes.size,
    ordinaryCount,
    extraordinaryCount,
    otherTypeCount,
    withImageCount,
    ...(source.schemaType === 'scientific_articles'
      ? {
          withPdfCount,
          uniquePublicationsCount: uniquePublications.size,
          uniqueAuthorsCount: uniqueAuthors.size,
          topPublications: toSortedBuckets(publicationCounts, 6),
          topSubjects: toSortedBuckets(subjectCounts, 6),
          publicationTypeBreakdown: toSortedBuckets(publicationTypeCounts, 6),
        }
      : {}),
    yearMin: yearsSorted[0] || '',
    yearMax: yearsSorted[yearsSorted.length - 1] || '',
    topYears: toSortedBuckets(yearCounts, 6),
    topEntities: toSortedBuckets(entityCounts, 6),
  };
}

async function tryAppsScriptStats(
  source: ExternalSheetSourceConfig
): Promise<ExternalGazetteSourceAnalytics | null> {
  const url = new URL(source.sourceUrl);
  url.searchParams.set('action', 'stats');
  url.searchParams.set('schemaType', source.schemaType);
  if (source.sheetName.trim()) {
    url.searchParams.set('sheetName', source.sheetName.trim());
  }

  const res = await fetchGoogleResourceWithRedirectGuard(url.toString(), 'application/json');
  if (!res.ok) return null;

  let json: Record<string, unknown>;
  try {
    json = JSON.parse(res.text) as Record<string, unknown>;
  } catch {
    return null;
  }

  if (json.ok !== true || json.statsSupported !== true) {
    return null;
  }

  const parseBuckets = (raw: unknown): ExternalGazetteAnalyticsBucket[] => {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const obj = item as Record<string, unknown>;
        const label = String(obj.label || '').trim();
        const count = Number(obj.count || 0);
        if (!label || !Number.isFinite(count) || count <= 0) return null;
        return { label, count };
      })
      .filter((b): b is ExternalGazetteAnalyticsBucket => b !== null)
      .slice(0, 6);
  };

  return {
    sourceId: source.id,
    sourceName: source.name,
    schemaType: source.schemaType,
    sheetName: String(json.sheetName || source.sheetName || ''),
    configured: true,
    enabledInPublicCatalog: source.enabledInPublicCatalog,
    statsGranularity: 'full',
    totalRows: Math.max(0, Number(json.totalRows) || 0),
    uniqueGazettesCount: Math.max(0, Number(json.uniqueGazettesCount) || 0),
    ordinaryCount: Math.max(0, Number(json.ordinaryCount) || 0),
    extraordinaryCount: Math.max(0, Number(json.extraordinaryCount) || 0),
    otherTypeCount: Math.max(0, Number(json.otherTypeCount) || 0),
    withImageCount: Math.max(0, Number(json.withImageCount) || 0),
    ...(source.schemaType === 'scientific_articles'
      ? {
          withPdfCount: Math.max(0, Number(json.withPdfCount) || 0),
          uniquePublicationsCount: Math.max(0, Number(json.uniquePublicationsCount) || 0),
          uniqueAuthorsCount: Math.max(0, Number(json.uniqueAuthorsCount) || 0),
          topPublications: parseBuckets(json.topPublications),
          topSubjects: parseBuckets(json.topSubjects),
          publicationTypeBreakdown: parseBuckets(json.publicationTypeBreakdown),
        }
      : {}),
    yearMin: String(json.yearMin || '').trim(),
    yearMax: String(json.yearMax || '').trim(),
    topYears: parseBuckets(json.topYears),
    topEntities: parseBuckets(json.topEntities),
  };
}

export async function getExternalGazettesAnalytics(
  sources: ExternalSheetSourceConfig[],
  forceRefresh = false
): Promise<ExternalGazettesAnalyticsResponse> {
  const perSource = await Promise.all(
    sources.map(async (src): Promise<ExternalGazetteSourceAnalytics> => {
      const validated = validateExternalSheetSourceUrl(src.sourceUrl);
      if (!validated.valid || !validated.normalizedUrl) {
        return {
          sourceId: src.id,
          sourceName: src.name,
          schemaType: src.schemaType,
          sheetName: src.sheetName,
          configured: false,
          enabledInPublicCatalog: src.enabledInPublicCatalog,
          statsGranularity: 'unconfigured',
          totalRows: 0,
          uniqueGazettesCount: 0,
          ordinaryCount: 0,
          extraordinaryCount: 0,
          otherTypeCount: 0,
          withImageCount: 0,
          yearMin: '',
          yearMax: '',
          topYears: [],
          topEntities: [],
        };
      }

      const cacheKey = `${src.id}|${validated.normalizedUrl}|${src.sheetName.trim()}`;
      const cached = analyticsCache.get(cacheKey);
      if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return {
          ...cached.stats,
          sourceName: src.name,
          enabledInPublicCatalog: src.enabledInPublicCatalog,
        };
      }

      let result: ExternalGazetteSourceAnalytics;

      if (validated.kind === 'apps_script') {
        const scriptStats = await tryAppsScriptStats(src);
        if (scriptStats) {
          result = scriptStats;
        } else {
          const infoRes = await testExternalSheetSource(src);
          if (infoRes.ok && infoRes.totalRows <= 12_000) {
            const dataset = await loadExternalSourceDataset(src, forceRefresh);
            if (dataset.ok) {
              result = computeAnalyticsFromRows(src, dataset.rows);
            } else {
              result = {
                sourceId: src.id,
                sourceName: src.name,
                schemaType: src.schemaType,
                sheetName: src.sheetName,
                configured: true,
                enabledInPublicCatalog: src.enabledInPublicCatalog,
                statsGranularity: 'count_only',
                totalRows: infoRes.totalRows,
                uniqueGazettesCount: 0,
                ordinaryCount: 0,
                extraordinaryCount: 0,
                otherTypeCount: 0,
                withImageCount: 0,
                yearMin: '',
                yearMax: '',
                topYears: [],
                topEntities: [],
              };
            }
          } else if (infoRes.ok) {
            result = {
              sourceId: src.id,
              sourceName: src.name,
              schemaType: src.schemaType,
              sheetName: src.sheetName,
              configured: true,
              enabledInPublicCatalog: src.enabledInPublicCatalog,
              statsGranularity: 'count_only',
              totalRows: infoRes.totalRows,
              uniqueGazettesCount: 0,
              ordinaryCount: 0,
              extraordinaryCount: 0,
              otherTypeCount: 0,
              withImageCount: 0,
              yearMin: '',
              yearMax: '',
              topYears: [],
              topEntities: [],
            };
          } else if (typeof src.lastRowCount === 'number' && src.lastRowCount > 0) {
            result = {
              sourceId: src.id,
              sourceName: src.name,
              schemaType: src.schemaType,
              sheetName: src.sheetName,
              configured: true,
              enabledInPublicCatalog: src.enabledInPublicCatalog,
              statsGranularity: 'count_only',
              totalRows: src.lastRowCount,
              uniqueGazettesCount: 0,
              ordinaryCount: 0,
              extraordinaryCount: 0,
              otherTypeCount: 0,
              withImageCount: 0,
              yearMin: '',
              yearMax: '',
              topYears: [],
              topEntities: [],
              error: infoRes.error,
            };
          } else {
            result = {
              sourceId: src.id,
              sourceName: src.name,
              schemaType: src.schemaType,
              sheetName: src.sheetName,
              configured: true,
              enabledInPublicCatalog: src.enabledInPublicCatalog,
              statsGranularity: 'error',
              totalRows: 0,
              uniqueGazettesCount: 0,
              ordinaryCount: 0,
              extraordinaryCount: 0,
              otherTypeCount: 0,
              withImageCount: 0,
              yearMin: '',
              yearMax: '',
              topYears: [],
              topEntities: [],
              error: infoRes.error || 'No se pudo consultar la base externa.',
            };
          }
        }
      } else {
        const dataset = await loadExternalSourceDataset(src, forceRefresh);
        if (dataset.ok) {
          result = computeAnalyticsFromRows(src, dataset.rows);
        } else if (typeof src.lastRowCount === 'number' && src.lastRowCount > 0) {
          result = {
            sourceId: src.id,
            sourceName: src.name,
            schemaType: src.schemaType,
            sheetName: src.sheetName,
            configured: true,
            enabledInPublicCatalog: src.enabledInPublicCatalog,
            statsGranularity: 'count_only',
            totalRows: src.lastRowCount,
            uniqueGazettesCount: 0,
            ordinaryCount: 0,
            extraordinaryCount: 0,
            otherTypeCount: 0,
            withImageCount: 0,
            yearMin: '',
            yearMax: '',
            topYears: [],
            topEntities: [],
            error: dataset.error,
          };
        } else {
          result = {
            sourceId: src.id,
            sourceName: src.name,
            schemaType: src.schemaType,
            sheetName: src.sheetName,
            configured: true,
            enabledInPublicCatalog: src.enabledInPublicCatalog,
            statsGranularity: 'error',
            totalRows: 0,
            uniqueGazettesCount: 0,
            ordinaryCount: 0,
            extraordinaryCount: 0,
            otherTypeCount: 0,
            withImageCount: 0,
            yearMin: '',
            yearMax: '',
            topYears: [],
            topEntities: [],
            error: dataset.error || 'No se pudo consultar la hoja de cálculo.',
          };
        }
      }

      if (result.statsGranularity !== 'error') {
        analyticsCache.set(cacheKey, { fetchedAt: Date.now(), stats: result });
      }
      return result;
    })
  );

  const configuredSources = perSource.filter((s) => s.configured);
  const gazetteConfiguredSources = configuredSources.filter(
    (s) => s.schemaType !== 'scientific_articles'
  );
  const scientificConfiguredSources = configuredSources.filter(
    (s) => s.schemaType === 'scientific_articles'
  );

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    configuredSourcesCount: gazetteConfiguredSources.length,
    publicEnabledCount: gazetteConfiguredSources.filter((s) => s.enabledInPublicCatalog)
      .length,
    totalRecords: gazetteConfiguredSources.reduce((sum, s) => sum + s.totalRows, 0),
    decreesTotal: gazetteConfiguredSources
      .filter((s) => s.schemaType === 'decrees')
      .reduce((sum, s) => sum + s.totalRows, 0),
    naturalizationsTotal: gazetteConfiguredSources
      .filter((s) => s.schemaType === 'naturalizations')
      .reduce((sum, s) => sum + s.totalRows, 0),
    uniqueGazettesTotal: gazetteConfiguredSources.reduce(
      (sum, s) => sum + s.uniqueGazettesCount,
      0
    ),
    ordinaryTotal: gazetteConfiguredSources.reduce((sum, s) => sum + s.ordinaryCount, 0),
    extraordinaryTotal: gazetteConfiguredSources.reduce(
      (sum, s) => sum + s.extraordinaryCount,
      0
    ),
    withImageTotal: gazetteConfiguredSources.reduce(
      (sum, s) => sum + s.withImageCount,
      0
    ),
    scientificArticlesTotal: scientificConfiguredSources.reduce(
      (sum, s) => sum + s.totalRows,
      0
    ),
    scientificConfiguredCount: scientificConfiguredSources.length,
    scientificPublicEnabledCount: scientificConfiguredSources.filter(
      (s) => s.enabledInPublicCatalog
    ).length,
    scientificUniquePublicationsTotal: scientificConfiguredSources.reduce(
      (sum, s) => sum + (s.uniquePublicationsCount ?? 0),
      0
    ),
    scientificUniqueAuthorsTotal: scientificConfiguredSources.reduce(
      (sum, s) => sum + (s.uniqueAuthorsCount ?? 0),
      0
    ),
    scientificWithImageTotal: scientificConfiguredSources.reduce(
      (sum, s) => sum + s.withImageCount,
      0
    ),
    scientificWithPdfTotal: scientificConfiguredSources.reduce(
      (sum, s) => sum + (s.withPdfCount ?? 0),
      0
    ),
    sources: perSource,
  };
}

