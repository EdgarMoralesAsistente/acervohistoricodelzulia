import crypto from 'node:crypto';
import type {
  GuidedTourRecord,
  InventoryRecord,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  StaffAccount,
} from './types.ts';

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

export function normalizeInstitutionNameKey(raw: string): string {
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

export function resolveInstitutionSiglasMap(
  institutions: string[],
  rawMap?: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  const usedSiglas = new Set<string>();

  for (const rawInst of institutions) {
    const inst = rawInst.trim();
    if (!inst) continue;

    let candidate = '';
    if (rawMap) {
      if (rawMap[inst]) {
        candidate = normalizeInstitutionSiglas(rawMap[inst]);
      } else {
        const targetKey = normalizeInstitutionNameKey(inst);
        for (const [k, v] of Object.entries(rawMap)) {
          if (normalizeInstitutionNameKey(k) === targetKey) {
            candidate = normalizeInstitutionSiglas(v);
            break;
          }
        }
      }
    }

    if (candidate.length < 2) {
      candidate = suggestInstitutionSiglas(inst);
    }
    if (candidate.length < 2) {
      candidate = candidate.padEnd(2, 'X');
    }

    let unique = candidate;
    let suffix = 2;
    while (usedSiglas.has(unique)) {
      const base = candidate.slice(0, Math.max(1, 10 - String(suffix).length));
      unique = `${base}${suffix}`;
      suffix += 1;
    }

    usedSiglas.add(unique);
    result[inst] = unique;
  }

  return result;
}

export function migrateLegacyCodeWithSiglas(
  code: string,
  prefix: 'INV' | 'PRE' | 'RES',
  institution?: string,
  customSiglas?: Record<string, string>
): string {
  const trimmed = (code || '').trim();
  if (!trimmed) return trimmed;
  const legacyRegex = new RegExp(`^${prefix}-(\\d{4})-(\\d+)$`, 'i');
  const match = trimmed.match(legacyRegex);
  if (!match) return trimmed;
  const siglas = getInstitutionSiglas(institution, customSiglas);
  return `${prefix}-${siglas}-${match[1]}-${match[2]}`;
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

export function generateInventoryRegistroId(
  institution: string | undefined,
  existingInventory: Pick<InventoryRecord, 'registroId'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(
    existingInventory.map((item) => item.registroId.toLowerCase())
  );
  const pattern = new RegExp(`^INV-${siglas}-${year}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const item of existingInventory) {
    const match = item.registroId.match(pattern);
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

export function generateReservationCode(
  institution: string | undefined,
  existingReservations: Pick<ReadingRoomReservation, 'reservationCode'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(
    existingReservations.map((r) => r.reservationCode.toLowerCase())
  );
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidate = `RES-${siglas}-${year}-${rand}`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const suffix = crypto.randomInt(10000, 99999);
  return `RES-${siglas}-${year}-${suffix}`;
}

export function generateLoanCode(
  institution: string | undefined,
  existingLoans: Pick<ReadingRoomLoan, 'loanCode'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(existingLoans.map((l) => l.loanCode.toLowerCase()));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidate = `PRE-${siglas}-${year}-${rand}`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const suffix = crypto.randomInt(10000, 99999);
  return `PRE-${siglas}-${year}-${suffix}`;
}

export function generateGuidedTourCode(
  institution: string | undefined,
  existingTours: Pick<GuidedTourRecord, 'tourCode'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(existingTours.map((t) => t.tourCode.toLowerCase()));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidate = `VIS-${siglas}-${year}-${rand}`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const suffix = crypto.randomInt(10000, 99999);
  return `VIS-${siglas}-${year}-${suffix}`;
}

export function generateRegisteredUserId(
  institution: string | undefined,
  existingUsers: Pick<RegisteredUser, 'id'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set(existingUsers.map((u) => u.id.toLowerCase()));
  const pattern = new RegExp(`^USR-${siglas}-${year}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const user of existingUsers) {
    const match = user.id.match(pattern);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }

  let seq = maxSeq + 1;
  let candidate = `USR-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  while (existingSet.has(candidate.toLowerCase())) {
    seq += 1;
    candidate = `USR-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}

export function generateStaffCode(
  institution: string | undefined,
  existingStaff: Pick<StaffAccount, 'id' | 'staffCode'>[],
  year = new Date().getFullYear(),
  customSiglas?: Record<string, string>
): string {
  const siglas = getInstitutionSiglas(institution, customSiglas);
  const existingSet = new Set<string>();
  for (const s of existingStaff) {
    existingSet.add(s.id.toLowerCase());
    if (s.staffCode) existingSet.add(s.staffCode.toLowerCase());
  }
  const pattern = new RegExp(`^STF-${siglas}-${year}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const s of existingStaff) {
    for (const val of [s.id, s.staffCode || '']) {
      const match = val.match(pattern);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
  }

  let seq = maxSeq + 1;
  let candidate = `STF-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  while (existingSet.has(candidate.toLowerCase())) {
    seq += 1;
    candidate = `STF-${siglas}-${year}-${String(seq).padStart(4, '0')}`;
  }
  return candidate;
}
