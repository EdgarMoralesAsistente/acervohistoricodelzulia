import type {
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  ExternalGazetteSourceStat,
  ExternalSheetSchemaType,
  ExternalSheetSourceConfig,
  GazetteDecreeRecord,
  GazetteGenericRecord,
  GazetteNaturalizationRecord,
} from './types.ts';

const ALLOWED_EXTERNAL_GOOGLE_HOSTS = new Set([
  'docs.google.com',
  'spreadsheets.google.com',
  'script.google.com',
  'script.googleusercontent.com',
  'drive.usercontent.google.com',
]);

const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 25_000;

interface IndexedExternalRecord {
  record: ExternalGazetteRecord;
  searchText: string;
  gazetteTypeNorm: string;
  yearText: string;
}

interface CachedSheetDataset {
  fetchedAt: number;
  headers: string[];
  rows: IndexedExternalRecord[];
}

const datasetCache = new Map<string, CachedSheetDataset>();

export function invalidateExternalSheetCache(sourceId?: string): void {
  if (!sourceId) {
    datasetCache.clear();
    return;
  }
  for (const key of datasetCache.keys()) {
    if (key.startsWith(`${sourceId}|`)) {
      datasetCache.delete(key);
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
    year: string;
    limit: number;
    offset: number;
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
  if (source.sheetName.trim()) {
    url.searchParams.set('sheetName', source.sheetName.trim());
  }
  if (params.query) url.searchParams.set('q', params.query);
  if (params.gazetteType) url.searchParams.set('gazetteType', params.gazetteType);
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

  const fieldScopedSearch = json.fieldScopedSearch === true;
  const queryTokens = normalizeExternalSearchText(params.query)
    .split(/\s+/)
    .filter(Boolean);
  const gazetteTypeNorm = normalizeExternalSearchText(params.gazetteType);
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

  if (!fieldScopedSearch && queryTokens.length > 0) {
    const filtered = filterIndexedRecords(
      indexedItems,
      queryTokens,
      gazetteTypeNorm,
      yearNorm
    );
    records = filtered.map((m) => m.record);
    if (records.length < indexedItems.length) {
      totalMatched = records.length;
    }
    warning =
      'Su Web App de Apps Script aún tiene la versión anterior (busca en todas las columnas). Copie el código actualizado en Configuración General → Google Sheets y créelo como «Nueva versión» en Apps Script.';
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
  yearNorm: string
): IndexedExternalRecord[] {
  return rows.filter((item) => {
    if (gazetteTypeNorm && !item.gazetteTypeNorm.includes(gazetteTypeNorm)) {
      return false;
    }
    if (yearNorm && !item.yearText.includes(yearNorm)) {
      return false;
    }
    for (const token of tokens) {
      if (!item.searchText.includes(token)) {
        return false;
      }
    }
    return true;
  });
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
          const totalRows =
            typeof json.totalRows === 'number' && Number.isFinite(json.totalRows)
              ? json.totalRows
              : 0;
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
          return {
            ok: true,
            totalRows,
            headers,
            sampleRecords,
            message: `Conexión exitosa (Apps Script escalable): ${totalRows.toLocaleString(
              'es-VE'
            )} registros detectados en «${source.sheetName || json.sheetName || 'hoja activa'}».`,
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
  year?: string;
  page?: number;
  pageSize?: number;
  includeDisabledInPublic?: boolean;
}): Promise<ExternalGazetteSearchResponse> {
  const cleanQuery = String(params.query || '').trim();
  const queryTokens = normalizeExternalSearchText(cleanQuery)
    .split(/\s+/)
    .filter(Boolean);
  const gazetteTypeNorm = normalizeExternalSearchText(params.gazetteType || '');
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
        year: params.year || '',
        limit: pageSize,
        offset,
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
          year: params.year || '',
          limit: pageSize + offset,
          offset: 0,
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

      const dataset = await loadExternalSourceDataset(src, false);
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
        yearNorm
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
