import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  downloadGeneratedPdf,
  type GeneratedReportPdf,
} from '../../utils/reportPdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface ReportPdfPreviewModalProps {
  pdf: GeneratedReportPdf | null;
  reportTitle: string;
  onClose: () => void;
}

export function ReportPdfPreviewModal({
  pdf,
  reportTitle,
  onClose,
}: ReportPdfPreviewModalProps) {
  const pagesContainerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rendering, setRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string>('');
  const [renderedPages, setRenderedPages] = useState<number>(0);

  useEffect(() => {
    if (!pdf) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pdf, onClose]);

  useEffect(() => {
    if (!pdf || !pagesContainerRef.current) return;

    let cancelled = false;
    const container = pagesContainerRef.current;
    container.innerHTML = '';
    setRendering(true);
    setRenderError('');
    setRenderedPages(0);

    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    const renderPdfPages = async () => {
      try {
        // Pass a fresh Uint8Array copy because PDF.js transfers the buffer to its worker
        loadingTask = pdfjsLib.getDocument({
          data: pdf.dataBytes.slice(),
        });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          await pdfDoc.cleanup();
          return;
        }

        const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
        const targetCssScale = 1.18 * zoom;

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) break;

          const cssViewport = page.getViewport({ scale: targetCssScale });
          const renderViewport = page.getViewport({
            scale: targetCssScale * deviceScale,
          });

          const wrapper = document.createElement('div');
          wrapper.className =
            'bg-white border border-[#CBD5E1] shadow-sm rounded-sm overflow-hidden mx-auto';
          wrapper.style.width = `${Math.round(cssViewport.width)}px`;

          const pageBadge = document.createElement('div');
          pageBadge.className =
            'px-3 py-1 bg-[#F9F9F7] border-b border-[#E2E8F0] text-[10px] font-mono text-[#4A5568] flex items-center justify-between';
          pageBadge.innerHTML = `<span>Página ${pageNum} de ${pdfDoc.numPages}</span><span>${
            pdf.orientation === 'landscape' ? 'Carta Horizontal' : 'Carta Vertical'
          }</span>`;

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(renderViewport.width);
          canvas.height = Math.round(renderViewport.height);
          canvas.style.width = `${Math.round(cssViewport.width)}px`;
          canvas.style.height = `${Math.round(cssViewport.height)}px`;
          canvas.style.display = 'block';

          wrapper.appendChild(pageBadge);
          wrapper.appendChild(canvas);
          container.appendChild(wrapper);

          await page.render({
            canvas,
            viewport: renderViewport,
          }).promise;

          if (!cancelled) {
            setRenderedPages(pageNum);
          }
        }

        await pdfDoc.cleanup();
        if (loadingTask) {
          await loadingTask.destroy();
        }
      } catch (err) {
        if (!cancelled) {
          setRenderError(
            err instanceof Error
              ? `No se pudo renderizar la vista previa (${err.message}). Aún puede descargar el PDF directamente.`
              : 'No se pudo renderizar la vista previa del PDF.'
          );
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    };

    void renderPdfPages();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [pdf, zoom]);

  if (!pdf) return null;

  const sizeKb = Math.max(1, Math.round(pdf.blob.size / 1024));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-modal-title"
      className="fixed inset-0 z-50 bg-[#0F2C59]/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[90vh] bg-white border border-[#E2E8F0] rounded-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Toolbar */}
        <div className="px-5 py-3.5 bg-[#F9F9F7] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#0F2C59] text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B48A3E]">
                Vista Previa de Documento PDF
              </p>
              <h3
                id="pdf-preview-modal-title"
                className="font-serif text-base font-semibold text-[#1A1A1A] truncate"
              >
                {reportTitle}
              </h3>
              <p className="text-[11px] font-mono text-[#4A5568]">
                {pdf.filename} · {pdf.pageCount}{' '}
                {pdf.pageCount === 1 ? 'página' : 'páginas'} · {sizeKb} KB
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center bg-white border border-[#E2E8F0] rounded-md">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                aria-label="Reducir zoom"
                className="p-2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span className="px-2 text-xs font-mono text-[#1A1A1A] tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                aria-label="Aumentar zoom"
                className="p-2 text-[#4A5568] hover:text-[#0F2C59] cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => downloadGeneratedPdf(pdf)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>Descargar .PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa del PDF"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#4A5568] hover:text-[#1A1A1A] bg-white border border-[#E2E8F0] rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* Scrollable PDF Pages Canvas Area */}
        <div className="flex-1 overflow-auto bg-[#E5E7EB] p-4 sm:p-6">
          {rendering && (
            <div className="mb-4 flex items-center justify-center gap-2 text-xs font-medium text-[#0F2C59]">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>
                Renderizando vista previa del PDF ({renderedPages} de {pdf.pageCount})...
              </span>
            </div>
          )}

          {renderError && (
            <div className="max-w-xl mx-auto mb-4 flex items-start gap-2 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#991B1B]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{renderError}</span>
            </div>
          )}

          <div ref={pagesContainerRef} className="space-y-5" />
        </div>

        <div className="px-5 py-2 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] shrink-0">
          <span>Documento institucional · Vista previa</span>
          <span>
            Diseño y desarrollo de la plataforma:{' '}
            <a
              href="mailto:edgarmorales.asistente@gmail.com"
              className="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-2"
            >
              Lcdo. Edgar Morales
            </a>
          </span>
        </div>
      </div>
    </div>
  );
}
