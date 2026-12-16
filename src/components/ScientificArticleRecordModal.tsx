import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  Check,
  ExternalLink,
  FileText,
  Plus,
  X,
} from 'lucide-react';
import type { ReservedItem, ScientificArticleRecord } from '../types/archive';

interface ScientificArticleRecordModalProps {
  record: ScientificArticleRecord | null;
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

export function toReservedItemFromScientificArticle(
  record: ScientificArticleRecord
): ReservedItem {
  const refParts = [
    record.doiOrCode ? record.doiOrCode : '',
    record.issn ? `ISSN ${record.issn}` : '',
    record.volume ? record.volume : '',
    record.issueNumber ? record.issueNumber : '',
    record.publicationYear ? record.publicationYear : '',
  ].filter(Boolean);

  return {
    id: record.id,
    title: `${record.articleTitle || 'Artículo Científico'}${
      record.authors ? ` — ${record.authors}` : ''
    }`,
    referenceCode: refParts.join(' · ') || `ART-FILA-${record.rowNumber}`,
    category: 'Artículos Científicos',
    fundName:
      record.publicationName || record.sourceName || 'Artículos Científicos',
    institution: 'Acervo Histórico',
  };
}

export function ScientificArticleRecordModal({
  record,
  onClose,
  isInBasket = false,
  basketWarning,
  onToggleInBasket,
  onRequestConsultation,
}: ScientificArticleRecordModalProps) {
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

  if (!record) return null;

  const safeImageUrl = sanitizeSafeExternalUrl(record.imageUrl);
  const safeArticleUrl = sanitizeSafeExternalUrl(record.articleUrl);
  const driveFileId = safeImageUrl ? extractGoogleDriveFileId(safeImageUrl) : null;
  const previewSrc = driveFileId
    ? `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1400`
    : safeImageUrl;

  const reservedItem = toReservedItemFromScientificArticle(record);

  const issueLabel = [
    record.volume,
    record.issueNumber,
    record.publicationDate || record.publicationYear,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-articulo-cientifico-titulo"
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
              {record.publicationType || 'Publicación Seriada Arbitrada'} ·{' '}
              <span className="text-[#0F2C59]">
                {record.publicationName || record.sourceName}
              </span>{' '}
              ·{' '}
              <span className="font-mono tabular-nums text-[#4A5568]">
                Fila {record.rowNumber}
              </span>
            </p>
            <h2
              id="modal-articulo-cientifico-titulo"
              className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A] leading-snug"
            >
              {record.articleTitle || 'Artículo Científico'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha de artículo científico"
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Quick access links / Cover preview */}
          {(safeImageUrl || safeArticleUrl) && (
            <div className="bg-[#F1F0EC] border border-[#E2E8F0] rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#4A5568] inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                  <span>Material digitalizado del artículo / publicación</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {safeImageUrl && (
                    <a
                      href={safeImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir imagen</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {safeArticleUrl && (
                    <a
                      href={safeArticleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                      <span>Ver artículo completo / PDF</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {safeImageUrl && !driveImgFailed && previewSrc && (
                <div className="p-3 flex items-center justify-center bg-[#F1F0EC]">
                  <img
                    src={previewSrc}
                    alt={record.articleTitle || record.publicationName}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setDriveImgFailed(true)}
                    className="max-h-72 w-auto object-contain rounded border border-[#E2E8F0] bg-white"
                  />
                </div>
              )}
            </div>
          )}

          {/* Structured Metadata */}
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-4 border-t border-b border-[#E2E8F0]">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Autor(es)
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[#0F2C59]">
                {record.authors || 'No especificado'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Filiación / Institución del Autor
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">
                {record.authorAffiliation || 'No especificada'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Publicación Seriada ({record.publicationType || 'Revista'})
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#1A1A1A]">
                {record.publicationName || 'No especificada'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Institución Editora
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">
                {record.publisherInstitution || 'No especificada'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Volumen / Número / Fecha
              </dt>
              <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                {issueLabel || 'No especificado'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                ISSN · Páginas
              </dt>
              <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                {[
                  record.issn ? `ISSN ${record.issn}` : '',
                  record.pages ? record.pages : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'No especificado'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Área Temática / Disciplina
              </dt>
              <dd className="mt-1 text-sm text-[#0F2C59] font-medium">
                {record.subjectArea || 'No especificada'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Idioma · DOI / Referencia
              </dt>
              <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A] break-all">
                {[record.language, record.doiOrCode].filter(Boolean).join(' · ') ||
                  'No especificado'}
              </dd>
            </div>

            {record.keywords && (
              <div className="md:col-span-2">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Palabras Clave
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">{record.keywords}</dd>
              </div>
            )}

            {record.summary && (
              <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Resumen
                </dt>
                <dd className="mt-1.5 text-sm text-[#1A1A1A] leading-relaxed whitespace-pre-line">
                  {record.summary}
                </dd>
              </div>
            )}

            {record.abstractText && (
              <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Abstract
                </dt>
                <dd className="mt-1.5 text-sm text-[#4A5568] leading-relaxed whitespace-pre-line italic">
                  {record.abstractText}
                </dd>
              </div>
            )}

            {record.articleText && (
              <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Artículo (Transcripción)
                </dt>
                <dd className="mt-1.5 text-sm text-[#1A1A1A] leading-relaxed whitespace-pre-line bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                  {record.articleText}
                </dd>
              </div>
            )}

            {record.bibliography && (
              <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Bibliografía
                </dt>
                <dd className="mt-1.5 text-xs sm:text-sm text-[#4A5568] leading-relaxed whitespace-pre-line">
                  {record.bibliography}
                </dd>
              </div>
            )}

            {(record.cataloger || record.registrationDate) && (
              <div className="md:col-span-2 pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-6 text-xs text-[#4A5568]">
                {record.cataloger && (
                  <span>
                    Catalogador: <strong className="text-[#1A1A1A]">{record.cataloger}</strong>
                  </span>
                )}
                {record.registrationDate && (
                  <span className="font-mono tabular-nums">
                    Registro: {record.registrationDate}
                  </span>
                )}
              </div>
            )}
          </dl>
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
                Puede añadir este artículo científico a su carpeta para solicitar el ejemplar físico en Sala de Lectura.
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
