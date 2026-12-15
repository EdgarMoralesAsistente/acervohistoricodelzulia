import { useEffect } from 'react';
import { CalendarCheck, Check, Plus, X } from 'lucide-react';
import type { ArchivalDocument, FeaturedPiece } from '../types/archive';
import { ArchivalImage } from './ArchivalImage';

export type InspectableRecord =
  | { kind: 'document'; data: ArchivalDocument }
  | { kind: 'featured'; data: FeaturedPiece };

interface DocumentModalProps {
  record: InspectableRecord | null;
  basketWarning?: string;
  onClose: () => void;
  isInBasket: boolean;
  onToggleInBasket: () => void;
  onRequestConsultation: () => void;
}

export function DocumentModal({
  record,
  basketWarning,
  onClose,
  isInBasket,
  onToggleInBasket,
  onRequestConsultation,
}: DocumentModalProps) {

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

  const isFeatured = record.kind === 'featured';
  const title = record.data.title;
  const referenceCode = record.data.referenceCode;
  const date = record.data.date;
  const fundName = record.data.fundName;
  const conservationState =
    record.data.conservationState || 'Estable — Consulta supervisada';
  const accessibility = record.data.accessibility || 'Consulta libre';
  const accessibilityDescription = record.data.accessibilityDescription || '';
  const locationValue = !isFeatured
    ? record.data.location?.trim() || 'Por asignar'
    : record.data.location?.trim() || record.data.provenance;
  const collectionValue = !isFeatured
    ? record.data.collection?.trim() || 'No aplica / Sin especificar'
    : fundName;
  const subFondoValue =
    !isFeatured && record.data.subFondo?.trim()
      ? record.data.subFondo.trim()
      : fundName;
  const authorValue = !isFeatured
    ? record.data.authors?.trim() || record.data.authorOrIssuer
    : record.data.provenance;
  const imageUrl = record.data.imageUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ficha-titulo"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#B48A3E]">
              Ficha Técnica de Archivo ·{' '}
              <span className="font-mono tabular-nums text-[#0F2C59]">{referenceCode}</span>
            </p>
            <h2
              id="modal-ficha-titulo"
              className="mt-1 font-serif text-xl sm:text-2xl font-semibold text-[#1A1A1A]"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha técnica"
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6">
          {imageUrl && (
            <div className="bg-[#F1F0EC] border border-[#E2E8F0] rounded-md overflow-hidden">
              <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-white">
                <span className="text-xs text-[#4A5568]">Registro visual de referencia</span>
              </div>
              <div className="p-3 flex items-center justify-center bg-[#F1F0EC]">
                <ArchivalImage
                  src={imageUrl}
                  alt={isFeatured ? record.data.imageAlt : title}
                  fallbackLabel={title}
                  aspectClassName="aspect-[16/10]"
                  fit="contain"
                />
              </div>
            </div>
          )}

          {/* Structured Metadata in Two Columns */}
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-4 border-t border-b border-[#E2E8F0]">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Institución custodia
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#0F2C59]">
                {isFeatured
                  ? 'Acervo Histórico'
                  : (record.data.institution && record.data.institution.trim()) ||
                    'Acervo Histórico'}
              </dd>
            </div>

            {!isFeatured && record.data.recordClass?.trim() ? (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Tipo de Registro
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">
                  {record.data.recordClass.trim()}
                </dd>
              </div>
            ) : (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Sub-Fondo
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">{subFondoValue}</dd>
              </div>
            )}

            {!isFeatured && record.data.recordClass?.trim() && (
              <div>
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                  Sub-Fondo
                </dt>
                <dd className="mt-1 text-sm text-[#1A1A1A]">{subFondoValue}</dd>
              </div>
            )}

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Colección
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">{collectionValue}</dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Fecha
              </dt>
              <dd className="mt-1 text-sm font-mono tabular-nums text-[#1A1A1A]">
                {date}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Autor(es)
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">{authorValue}</dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Ubicación
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">{locationValue}</dd>
            </div>

            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Estado de conservación
              </dt>
              <dd className="mt-1 text-sm text-[#1A1A1A]">{conservationState}</dd>
            </div>

            <div className="md:col-span-2 pt-3 border-t border-[#E2E8F0]">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-[#4A5568]">
                Accesibilidad y Consulta
              </dt>
              <dd className="mt-1 space-y-1">
                <p className="text-sm font-medium text-[#0F2C59]">{accessibility}</p>
                {accessibilityDescription && (
                  <p className="text-xs text-[#4A5568] leading-relaxed">
                    {accessibilityDescription}
                  </p>
                )}
              </dd>
            </div>
          </dl>

          {/* Resumen Analítico & Etiquetas de Contenido */}
          <div className="space-y-4">
            <div>
              <h3 className="font-serif text-base font-semibold text-[#1A1A1A]">
                Resumen Analítico
              </h3>
              <p className="mt-1.5 text-sm text-[#4A5568] leading-relaxed">
                {isFeatured ? record.data.description : record.data.summary}
              </p>
            </div>

            <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-[#4A5568]">
                {isFeatured ? 'Notas curatoriales' : 'Etiquetas de Contenido'}
              </p>
              <p className="mt-2 font-serif italic text-sm text-[#1A1A1A] leading-relaxed">
                «{isFeatured ? record.data.curatorialNotes : record.data.transcriptExcerpt}»
              </p>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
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
              Para revisar el original o solicitar reproducción, reserve un turno con la signatura (solo 1 institución por reserva).
            </p>
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onToggleInBasket}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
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
            <button
              type="button"
              onClick={onRequestConsultation}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>Reservar turno</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
