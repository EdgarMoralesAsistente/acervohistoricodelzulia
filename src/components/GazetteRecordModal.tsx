import { useEffect, useState } from 'react';
import { CalendarCheck, Check, ExternalLink, FileText, Plus, X } from 'lucide-react';
import type { ExternalGazetteRecord, ReservedItem } from '../types/archive';
import { toReservedItemFromScientificArticle } from './ScientificArticleRecordModal';

interface GazetteRecordModalProps {
  record: ExternalGazetteRecord | null;
  onClose: () => void;
  isInBasket?: boolean;
  basketWarning?: string;
  onToggleInBasket?: (item: ReservedItem) => void;
  onRequestConsultation?: (item: ReservedItem) => void;
}

function sanitizeSafeExternalUrl(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function extractGoogleDriveFileId(url: string): string | null {
  if (!url) return null;
  const pathMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('drive.google.com')) {
      const id = parsed.searchParams.get('id');
      if (id && /^[a-zA-Z0-9_-]+$/.test(id)) return id;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function toReservedItemFromGazette(record: ExternalGazetteRecord): ReservedItem {
  if (record.schemaType === 'decrees') {
    const dateParts = [record.dia, record.mes, record.fechaYear].filter(Boolean).join(' ');
    const refParts = [
      record.gazetteNumber ? `GO-${record.gazetteNumber}` : '',
      record.decreeNumber ? `DEC-${record.decreeNumber}` : '',
    ].filter(Boolean);
    return {
      id: record.id,
      title: `Gaceta Oficial N° ${record.gazetteNumber || 'S/N'}${
        record.decreeNumber ? ` · Decreto N° ${record.decreeNumber}` : ''
      }${record.ente ? ` (${record.ente})` : ''}`,
      referenceCode: refParts.join(' · ') || `GO-DEC-FILA-${record.rowNumber}`,
      category: 'Gacetas Oficiales',
      fundName: record.sourceName || 'Gacetas Oficiales - Decretos',
      institution: 'Acervo Histórico',
      ...(dateParts ? {} : {}),
    };
  }

  if (record.schemaType === 'naturalizations') {
    const refParts = [
      record.gazetteNumber ? `GO-${record.gazetteNumber}` : '',
      record.expediente ? `EXP-${record.expediente}` : '',
      record.page ? `P${record.page}` : '',
    ].filter(Boolean);
    return {
      id: record.id,
      title: `Gaceta Oficial N° ${record.gazetteNumber || 'S/N'} · Nacionalización: ${
        record.personName || 'Registro nominal'
      }${record.cedula ? ` (${record.cedula})` : ''}`,
      referenceCode: refParts.join(' · ') || `GO-NAC-FILA-${record.rowNumber}`,
      category: 'Gacetas Oficiales',
      fundName: record.sourceName || 'Gacetas Oficiales - Nacionalización',
      institution: 'Acervo Histórico',
    };
  }

  if (record.schemaType === 'scientific_articles') {
    return toReservedItemFromScientificArticle(record);
  }

  return {
    id: record.id,
    title: record.title,
    referenceCode: record.referenceCode || `EXT-FILA-${record.rowNumber}`,
    category: 'Gacetas Oficiales',
    fundName: record.sourceName || 'Base Externa',
    institution: 'Acervo Histórico',
  };
}

export function GazetteRecordModal({
  record,
  onClose,
  isInBasket = false,
  basketWarning,
  onToggleInBasket,
  onRequestConsultation,
}: GazetteRecordModalProps) {
  const [driveImgFailed, setDriveImgFailed] = useState(false);

  useEffect(() => {
    setDriveImgFailed(false);
  }, [record?.id]);

  useEffect(() => {
    if (!record) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [record, onClose]);

  if (!record || record.schemaType === 'scientific_articles') return null;

  const safeImageUrl = sanitizeSafeExternalUrl(record.imageUrl);
  const driveFileId = safeImageUrl ? extractGoogleDriveFileId(safeImageUrl) : null;
  const previewSrc = driveFileId
    ? `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1400`
    : safeImageUrl;

  const reservedItem = toReservedItemFromGazette(record);

  const headerTitle =
    record.schemaType === 'decrees'
      ? `Decreto N° ${record.decreeNumber || 'S/N'} — Gaceta Oficial N° ${
          record.gazetteNumber || 'S/N'
        }`
      : record.schemaType === 'naturalizations'
        ? record.personName || `Registro en Gaceta Oficial N° ${record.gazetteNumber || 'S/N'}`
        : record.title;

  const headerKicker =
    record.schemaType === 'decrees'
      ? `${record.sourceName} · ${record.gazetteType || 'Gaceta Oficial'}`
      : record.schemaType === 'naturalizations'
        ? `${record.sourceName} · Gaceta N° ${record.gazetteNumber || 'S/N'}`
        : record.sourceName;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-gaceta-titulo"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#B48A3E]">
              {headerKicker} ·{' '}
              <span className="font-mono tabular-nums text-[#0F2C59]">
                Fila {record.rowNumber}
              </span>
            </p>
            <h2
              id="modal-gaceta-titulo"
              className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A] leading-snug"
            >
              {headerTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha de Gaceta Oficial"
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Image / Google Drive Preview (hidden for Official Gazettes: Decrees & Naturalizations) */}
          {record.schemaType === 'decrees' || record.schemaType === 'naturalizations' ? (
            <div className="px-4 py-3.5 bg-[#F9F9F7] border border-[#E2E8F0] border-l-4 border-l-[#B48A3E] rounded-md flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-[#B48A3E] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs sm:text-sm text-[#4A5568] leading-relaxed">
                La imagen digitalizada de esta Gaceta Oficial no está disponible para visualización directa en línea. Para consultarla, añádala a su carpeta y{' '}
                <strong className="text-[#0F2C59]">solicítela en Sala de Lectura</strong> o asista presencialmente al Acervo Histórico del Estado Zulia.
              </p>
            </div>
          ) : (
            safeImageUrl && (
              <div className="bg-[#F1F0EC] border border-[#E2E8F0] rounded-md overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#4A5568] inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Imagen digitalizada</span>
                  </span>
                  <a
                    href={safeImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Abrir imagen en Google Drive</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                {!driveImgFailed && previewSrc ? (
                  <div className="p-3 flex items-center justify-center bg-[#F1F0EC]">
                    <img
                      src={previewSrc}
                      alt={headerTitle}
                      loading="lazy"
                      onError={() => setDriveImgFailed(true)}
                      className="max-h-72 w-auto object-contain rounded border border-[#E2E8F0] bg-white"
                    />
                  </div>
                ) : (
                  <div className="px-4 py-5 text-center text-xs text-[#4A5568]">
                    La vista previa directa no está disponible en este navegador. Use el botón{' '}
                    <strong className="text-[#0F2C59]">Abrir imagen en Google Drive</strong> para visualizar o descargar el facsímil completo.
                  </div>
                )}
              </div>
            )
          )}

          {/* Structured 2-Column Metadata */}
          {record.schemaType === 'decrees' && (
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-4 border-t border-b border-[#E2E8F0]">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  N° Gaceta
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums font-medium text-[#0F2C59]">
                  {record.gazetteNumber || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Ordinaria / Extraordinaria
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">
                  {record.gazetteType || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Decreto N°
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums font-medium text-[#1A1A1A]">
                  {record.decreeNumber || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Fecha (Día / Mes / Año)
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {[record.dia, record.mes, record.fechaYear].filter(Boolean).join(' · ') ||
                    'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Año de la Gaceta
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.gazetteRomanYear || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Ente emisor
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#0F2C59]">
                  {record.ente || 'No especificado'}
                </dd>
              </div>

              {(record.transcriptor || record.transcriptionDate) && (
                <>
                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                      Transcriptor
                    </dt>
                    <dd className="mt-1 text-sm text-[#1A1A1A]">
                      {record.transcriptor || 'No especificado'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                      Fecha de Transcripción
                    </dt>
                    <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                      {record.transcriptionDate || 'No especificada'}
                    </dd>
                  </div>
                </>
              )}

              <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Sumario
                </dt>
                <dd className="mt-1.5 text-sm text-[#1A1A1A] leading-relaxed whitespace-pre-line">
                  {record.sumario || 'Sin descripción registrada.'}
                </dd>
              </div>
            </dl>
          )}

          {record.schemaType === 'naturalizations' && (
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-4 border-t border-b border-[#E2E8F0]">
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Nombre de la Persona
                </dt>
                <dd className="mt-1 text-sm font-semibold text-[#0F2C59]">
                  {record.personName || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Cédula
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums font-medium text-[#1A1A1A]">
                  {record.cedula || 'No especificada'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  N° de Gaceta Oficial
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.gazetteNumber || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Tipo de Gaceta Oficial
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">
                  {record.gazetteType || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Año de la Gaceta Oficial
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.gazetteYear || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Fecha de la Gaceta Oficial
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.gazetteDate || 'No especificada'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Ubicación en página (Página / Columna / Línea)
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {[
                    record.page ? `Pág. ${record.page}` : '',
                    record.column ? `Col. ${record.column}` : '',
                    record.line ? `Lín. ${record.line}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No especificada'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Expediente
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.expediente || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Transcriptor
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">
                  {record.transcriptor || 'No especificado'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Fecha de Transcripción
                </dt>
                <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                  {record.transcriptionDate || 'No especificada'}
                </dd>
              </div>
            </dl>
          )}

          {record.schemaType === 'generic' && (
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-4 border-t border-b border-[#E2E8F0]">
              {record.fields.map((field) => (
                <div key={field.key}>
                  <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                    {field.key}
                  </dt>
                  <dd className="mt-1 text-sm text-[#1A1A1A] whitespace-pre-line break-words">
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {/* Footer */}
        {(onToggleInBasket || onRequestConsultation) && (
          <div className="border-t border-[#E2E8F0] px-6 py-4 bg-[#F9F9F7] space-y-3">
            {basketWarning && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md"
              >
                {basketWarning}
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs text-[#4A5568]">
                Puede añadir esta Gaceta Oficial a su carpeta para solicitar el tomo o facsímil en Sala de Lectura.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                {onToggleInBasket && (
                  <button
                    type="button"
                    onClick={() => onToggleInBasket(reservedItem)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isInBasket
                        ? 'bg-[#F1F0EC] text-[#0F2C59] border border-[#0F2C59]'
                        : 'bg-white text-[#1A1A1A] border border-[#E2E8F0] hover:border-[#0F2C59]'
                    }`}
                  >
                    {isInBasket ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0F2C59]" aria-hidden="true" />
                        <span>En carpeta (quitar)</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                        <span>Añadir a carpeta</span>
                      </>
                    )}
                  </button>
                )}
                {onRequestConsultation && (
                  <button
                    type="button"
                    onClick={() => onRequestConsultation(reservedItem)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <CalendarCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Reservar en sala</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
