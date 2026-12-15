import type { InventoryRecord } from '../types/archive';
import { getInstitutionSiglas } from './institutionIds';

export interface ParsedInventoryQrPayload {
  t: 'AHEZ-INV';
  id: string;
  reg: string;
  sig: string;
  tit: string;
  aut: string;
  cls: string;
  ins?: string;
  cod?: string;
  sub?: string;
  col: string;
  ubi: string;
}

export interface ScannedInventoryBookResult {
  matchedRecord: InventoryRecord | null;
  id: string;
  registroId: string;
  topographicSignature: string;
  title: string;
  authors: string;
  recordClass: string;
  institution: string;
  subFondo?: string;
  collection: string;
  location: string;
  observations: string;
  copiesCount?: number;
}

export function buildInventoryQrPayload(
  item: Pick<
    InventoryRecord,
    | 'id'
    | 'registroId'
    | 'topographicSignature'
    | 'title'
    | 'authors'
    | 'recordClass'
    | 'collection'
    | 'location'
  > & { institution?: string; subFondo?: string },
  customSiglas?: Record<string, string>
): string {
  const institution = item.institution || 'Acervo Histórico';
  const payload: ParsedInventoryQrPayload = {
    t: 'AHEZ-INV',
    id: item.id,
    reg: item.registroId,
    sig: item.topographicSignature,
    tit: item.title.slice(0, 120),
    aut: item.authors.slice(0, 80),
    cls: item.recordClass,
    ins: institution.slice(0, 80),
    cod: getInstitutionSiglas(institution, customSiglas),
    sub: (item.subFondo || '').slice(0, 80),
    col: (item.collection || '').slice(0, 80),
    ubi: item.location.slice(0, 80),
  };
  return JSON.stringify(payload);
}

export function getCanonicalInventoryQrString(
  item: InventoryRecord,
  customSiglas?: Record<string, string>
): string {
  const raw = item.qrPayload?.trim();
  if (raw && raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Partial<ParsedInventoryQrPayload>;
      const inst = item.institution || 'Acervo Histórico';
      const expectedSiglas = getInstitutionSiglas(inst, customSiglas);
      if (
        parsed.t === 'AHEZ-INV' &&
        parsed.id === item.id &&
        parsed.reg === item.registroId &&
        parsed.sig === item.topographicSignature &&
        parsed.ins === inst.slice(0, 80) &&
        parsed.cod === expectedSiglas
      ) {
        return raw;
      }
    } catch {
      // Rebuild canonical QR JSON when cached payload is malformed
    }
  }
  return buildInventoryQrPayload(item, customSiglas);
}

export function parseInventoryQrScan(
  rawText: string,
  inventory: InventoryRecord[]
): ScannedInventoryBookResult | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Try JSON payload produced by AHEZ inventory QR generator
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<ParsedInventoryQrPayload>;
      const byId = parsed.id
        ? inventory.find((item) => item.id === parsed.id)
        : undefined;
      const byReg = parsed.reg
        ? inventory.find(
            (item) =>
              item.registroId.toLowerCase() === String(parsed.reg).toLowerCase()
          )
        : undefined;
      const bySig = parsed.sig
        ? inventory.find(
            (item) =>
              item.topographicSignature.toLowerCase() ===
              String(parsed.sig).toLowerCase()
          )
        : undefined;

      const matched = byId ?? byReg ?? bySig ?? null;

      if (matched) {
        return {
          matchedRecord: matched,
          id: matched.id,
          registroId: matched.registroId,
          topographicSignature: matched.topographicSignature,
          title: matched.title,
          authors: matched.authors,
          recordClass: matched.recordClass,
          institution: matched.institution || 'Acervo Histórico',
          subFondo: matched.subFondo || '',
          collection: matched.collection,
          location: matched.location,
          observations: matched.observations,
          copiesCount: matched.copiesCount,
        };
      }

      if (parsed.tit && (parsed.sig || parsed.reg)) {
        return {
          matchedRecord: null,
          id: String(parsed.id || `qr-${Date.now()}`),
          registroId: String(parsed.reg || 'S/R'),
          topographicSignature: String(parsed.sig || parsed.reg || ''),
          title: String(parsed.tit),
          authors: String(parsed.aut || ''),
          recordClass: String(parsed.cls || 'Libro'),
          institution: String(parsed.ins || 'Acervo Histórico'),
          subFondo: String(parsed.sub || ''),
          collection: String(parsed.col || ''),
          location: String(parsed.ubi || ''),
          observations: '',
        };
      }
    } catch {
      // Fall through to plain-text code lookup
    }
  }

  // 2. Fallback: match plain registroId, topographicSignature, or internal id
  const lower = trimmed.toLowerCase();
  const matched = inventory.find(
    (item) =>
      item.registroId.toLowerCase() === lower ||
      item.topographicSignature.toLowerCase() === lower ||
      item.id.toLowerCase() === lower
  );

  if (!matched) return null;

  return {
    matchedRecord: matched,
    id: matched.id,
    registroId: matched.registroId,
    topographicSignature: matched.topographicSignature,
    title: matched.title,
    authors: matched.authors,
    recordClass: matched.recordClass,
    institution: matched.institution || 'Acervo Histórico',
    subFondo: matched.subFondo || '',
    collection: matched.collection,
    location: matched.location,
    observations: matched.observations,
    copiesCount: matched.copiesCount,
  };
}
