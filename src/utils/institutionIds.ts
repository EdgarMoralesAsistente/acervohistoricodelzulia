const SPANISH_STOP_WORDS = new Set([
  'DE',
  'DEL',
  'LA',
  'LAS',
  'EL',
  'LOS',
  'Y',
  'E',
  'EN',
  'A',
  'AL',
  'PARA',
  'POR',
  'CON',
  'SIN',
  'O',
  'U',
]);

export const KNOWN_INSTITUTION_SIGLAS: Record<string, string> = {
  'acervo historico': 'AH',
  'acervo historico del estado zulia': 'AHEZ',
  'casa de la capitulacion': 'CC',
  'museo historico rafael urdaneta': 'MHRU',
  'todas las instituciones': 'AHEZ',
};

function normalizeInstitutionNameKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeInstitutionSiglas(raw?: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

export function suggestInstitutionSiglas(institution?: string): string {
  const raw = (institution || '').trim();
  if (!raw) return 'AH';

  const normalized = normalizeInstitutionNameKey(raw);
  if (!normalized) return 'AH';
  if (KNOWN_INSTITUTION_SIGLAS[normalized]) {
    return KNOWN_INSTITUTION_SIGLAS[normalized];
  }

  const words = normalized.toUpperCase().split(' ').filter(Boolean);
  const significant = words.filter((w) => !SPANISH_STOP_WORDS.has(w));
  const targetWords = significant.length > 0 ? significant : words;

  if (targetWords.length === 1) {
    return targetWords[0].slice(0, 4);
  }

  return targetWords
    .map((w) => w[0])
    .join('')
    .slice(0, 6);
}

export function getInstitutionSiglas(
  institution?: string,
  customSiglas?: Record<string, string>
): string {
  const raw = (institution || '').trim();
  if (!raw) return 'AH';

  if (customSiglas) {
    const exact = normalizeInstitutionSiglas(customSiglas[raw]);
    if (exact.length >= 2) return exact;

    const targetKey = normalizeInstitutionNameKey(raw);
    for (const [k, v] of Object.entries(customSiglas)) {
      if (normalizeInstitutionNameKey(k) === targetKey) {
        const cleaned = normalizeInstitutionSiglas(v);
        if (cleaned.length >= 2) return cleaned;
      }
    }
  }

  return suggestInstitutionSiglas(raw);
}

export function formatNextInventoryRegistroId(
  institution: string | undefined,
  existingRegistroIds: string[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(existingRegistroIds.map((id) => id.toLowerCase()));
  const pattern = new RegExp(`^INV-${siglas}-${year}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const regId of existingRegistroIds) {
    const match = regId.match(pattern);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }

  let seq = maxSeq + 1;
  let candidate = `INV-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  while (existingSet.has(candidate.toLowerCase())) {
    seq += 1;
    candidate = `INV-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export function replaceCodeInstitutionSiglas(
  code: string,
  prefix: 'INV' | 'PRE' | 'RES' | 'USR' | 'STF',
  newInstitution?: string,
  customSiglas?: Record<string, string>
): string {
  const trimmed = (code || '').trim();
  if (!trimmed) return trimmed;
  const siglas = getInstitutionSiglas(newInstitution, customSiglas);
  const withSiglas = new RegExp(`^${prefix}-[A-Z0-9]+-(\\d{4})-(\\d+)$`, 'i');
  const m1 = trimmed.match(withSiglas);
  if (m1) {
    return `${prefix}-${siglas}-${m1[1]}-${m1[2]}`;
  }
  const legacy = new RegExp(`^${prefix}-(\\d{4})-(\\d+)$`, 'i');
  const m2 = trimmed.match(legacy);
  if (m2) {
    return `${prefix}-${siglas}-${m2[1]}-${m2[2]}`;
  }
  return trimmed;
}
