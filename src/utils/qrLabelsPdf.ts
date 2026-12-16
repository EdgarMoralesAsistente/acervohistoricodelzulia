import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { InventoryRecord } from '../types/archive';
import { getCanonicalInventoryQrString } from './inventoryQr';
import type { GeneratedReportPdf } from './reportPdf';

export type QrLabelLayoutFormat = 'grid-2col' | 'grid-3col' | 'single-detail';

export interface QrLabelPrintEntry {
  record: InventoryRecord;
  copies: number;
}

export interface GenerateQrLabelsPdfInput {
  institutionName: string;
  institutionSiglas?: Record<string, string>;
  reportTitle: string;
  locationSummary: string;
  layout: QrLabelLayoutFormat;
  entries: QrLabelPrintEntry[];
  signerNote?: string;
}

function truncateToWidth(doc: jsPDF, text: string, maxWidthMm: number): string {
  const clean = (text || '').trim();
  if (!clean) return '—';
  if (doc.getTextWidth(clean) <= maxWidthMm) return clean;
  let cut = clean;
  while (cut.length > 3 && doc.getTextWidth(`${cut}…`) > maxWidthMm) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

export async function generateQrLabelsPdf(
  input: GenerateQrLabelsPdfInput
): Promise<GeneratedReportPdf> {
  const expanded: InventoryRecord[] = [];
  for (const entry of input.entries) {
    const qty = Math.max(1, Math.min(24, Math.floor(entry.copies || 1)));
    for (let i = 0; i < qty; i += 1) {
      expanded.push(entry.record);
    }
  }

  // Generate high-contrast scannable QR PNG data URLs once per unique record
  const qrCache = new Map<string, string>();
  for (const item of expanded) {
    if (qrCache.has(item.id)) continue;
    const payload = getCanonicalInventoryQrString(item, input.institutionSiglas);
    const dataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 3,
      width: 440,
      color: {
        dark: '#0F2C59',
        light: '#FFFFFF',
      },
    });
    qrCache.set(item.id, dataUrl);
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 215.9
  const pageH = doc.internal.pageSize.getHeight(); // 279.4
  const marginX = 12;
  const contentW = pageW - marginX * 2; // 191.9
  const startY = 25;
  const bottomLimitY = pageH - 14;
  const availH = bottomLimitY - startY;

  const cols =
    input.layout === 'grid-3col' ? 3 : input.layout === 'grid-2col' ? 2 : 1;
  const rowsPerPage =
    input.layout === 'grid-3col' ? 6 : input.layout === 'grid-2col' ? 5 : 3;
  const perPage = cols * rowsPerPage;
  const gapX = input.layout === 'grid-3col' ? 4.5 : input.layout === 'grid-2col' ? 6 : 0;
  const gapY = input.layout === 'grid-3col' ? 4 : input.layout === 'grid-2col' ? 5 : 7;

  const cellW = (contentW - gapX * (cols - 1)) / cols;
  const cellH = (availH - gapY * (rowsPerPage - 1)) / rowsPerPage;

  const totalPages = Math.max(1, Math.ceil(expanded.length / perPage));
  const generatedStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const drawPageChrome = (pageNum: number) => {
    doc.setFillColor(15, 44, 89);
    doc.rect(marginX, 9, contentW, 0.9, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 44, 89);
    doc.text(
      `${input.institutionName.toUpperCase()} · REPORTE DE ETIQUETAS QR`,
      marginX,
      13.8
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(74, 85, 104);
    const metaLine = `${input.reportTitle} · Ubicación: ${input.locationSummary} · ${expanded.length} etiqueta(s)`;
    doc.text(truncateToWidth(doc, metaLine, contentW - 30), marginX, 18.5);

    doc.text(`Pág. ${pageNum}/${totalPages}`, pageW - marginX, 13.8, {
      align: 'right',
    });
    doc.text(generatedStamp, pageW - marginX, 18.5, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, 21, pageW - marginX, 21);

    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      truncateToWidth(
        doc,
        input.signerNote ||
          'Recorte por las líneas guía para adherir al libro o expediente. Compatible con auditoría de estanterías y Préstamos en Sala.',
        contentW
      ),
      marginX,
      pageH - 7.8
    );
    doc.setFontSize(6);
    doc.setTextColor(120, 132, 150);
    doc.text(
      'Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)',
      marginX,
      pageH - 4.0
    );
  };

  for (let i = 0; i < expanded.length; i += 1) {
    const pageIndex = Math.floor(i / perPage);
    const indexOnPage = i % perPage;
    if (indexOnPage === 0) {
      if (pageIndex > 0) doc.addPage();
      drawPageChrome(pageIndex + 1);
    }

    const col = indexOnPage % cols;
    const row = Math.floor(indexOnPage / cols);
    const x = marginX + col * (cellW + gapX);
    const y = startY + row * (cellH + gapY);

    const record = expanded[i];
    const qrDataUrl = qrCache.get(record.id);

    // Outer dashed cut guide
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.setLineDashPattern([1.6, 1.4], 0);
    doc.rect(x, y, cellW, cellH);
    doc.setLineDashPattern([], 0);

    // Top institutional accent bar inside sticker
    doc.setFillColor(15, 44, 89);
    doc.rect(x, y, cellW, input.layout === 'single-detail' ? 7 : 5.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(input.layout === 'grid-3col' ? 5.6 : 6.4);
    doc.setTextColor(255, 255, 255);
    const instLabel = (record.institution || 'Acervo Histórico').trim();
    const headerLabel =
      input.layout === 'grid-3col'
        ? `${instLabel.slice(0, 18).toUpperCase()} · ${record.registroId}`
        : `${instLabel.toUpperCase()} · ${record.registroId}`;
    doc.text(
      truncateToWidth(doc, headerLabel, cellW - 4),
      x + 2.2,
      y + (input.layout === 'single-detail' ? 4.8 : 3.7)
    );

    if (input.layout === 'single-detail') {
      const qrSize = 48;
      const qrX = x + 4.5;
      const qrY = y + 11.5;
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      }

      const textX = qrX + qrSize + 6;
      const textW = cellW - (qrSize + 14);

      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(180, 138, 62);
      doc.text(
        `${record.registroId} · ${record.recordClass.toUpperCase()}`,
        textX,
        y + 15.0
      );

      doc.setFont('courier', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 44, 89);
      doc.text(
        truncateToWidth(doc, `Signatura: ${record.topographicSignature}`, textW),
        textX,
        y + 20.5
      );

      doc.setFont('times', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(26, 26, 26);
      const titleLines = doc.splitTextToSize(record.title || 'Sin título', textW) as string[];
      doc.text(titleLines.slice(0, 2), textX, y + 26.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 44, 89);
      doc.text(
        truncateToWidth(doc, `Institución: ${instLabel}`, textW),
        textX,
        y + 39.0
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(74, 85, 104);
      doc.text(
        truncateToWidth(doc, `Autoría: ${record.authors || 'Institucional'}`, textW),
        textX,
        y + 44.0
      );
      doc.text(
        truncateToWidth(
          doc,
          `Sub-Fondo: ${record.subFondo || record.collection || 'General'}`,
          textW
        ),
        textX,
        y + 49.0
      );
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 44, 89);
      doc.text(
        truncateToWidth(doc, `Ubicación: ${record.location || 'Por asignar'}`, textW),
        textX,
        y + 54.0
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(100, 116, 139);
      doc.text(
        truncateToWidth(
          doc,
          `Tipo: ${record.recordClass || 'Documento'} · Ejemplares: ${record.copiesCount ?? 1} · Escaneable en Sala y Auditoría`,
          textW
        ),
        textX,
        y + 59.8
      );
    } else if (input.layout === 'grid-2col') {
      const qrSize = 31;
      const qrX = x + 3;
      const qrY = y + 8.5;
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      }

      const textX = qrX + qrSize + 3.5;
      const textW = cellW - (qrSize + 8.5);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 44, 89);
      doc.text(
        truncateToWidth(doc, record.topographicSignature || record.registroId, textW),
        textX,
        y + 11.5
      );

      doc.setFont('times', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(26, 26, 26);
      const titleLines = doc.splitTextToSize(record.title || 'Sin título', textW) as string[];
      doc.text(titleLines.slice(0, 2), textX, y + 16.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(74, 85, 104);
      doc.text(
        truncateToWidth(doc, record.authors || instLabel, textW),
        textX,
        y + 27.5
      );
      doc.text(
        truncateToWidth(
          doc,
          `${instLabel} · ${record.subFondo || record.collection || 'General'}`,
          textW
        ),
        textX,
        y + 31.8
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(180, 138, 62);
      doc.text(
        truncateToWidth(doc, `Ub: ${record.location || 'Por asignar'}`, textW),
        textX,
        y + 37.5
      );
    } else {
      // grid-3col compact sticker
      const qrSize = 23.5;
      const qrX = x + 2.2;
      const qrY = y + 8.2;
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      }

      const textX = qrX + qrSize + 2.3;
      const textW = cellW - (qrSize + 6.2);

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 44, 89);
      doc.text(
        truncateToWidth(doc, record.topographicSignature || record.registroId, textW),
        textX,
        y + 10.6
      );

      doc.setFont('times', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(26, 26, 26);
      const titleLines = doc.splitTextToSize(record.title || 'Sin título', textW) as string[];
      doc.text(titleLines.slice(0, 2), textX, y + 14.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(74, 85, 104);
      doc.text(
        truncateToWidth(
          doc,
          record.subFondo || record.collection || record.recordClass,
          textW
        ),
        textX,
        y + 24.8
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(180, 138, 62);
      doc.text(
        truncateToWidth(doc, record.location || 'Sin ubicación', textW),
        textX,
        y + 29.8
      );
    }
  }

  if (expanded.length === 0) {
    drawPageChrome(1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(74, 85, 104);
    doc.text(
      'No se seleccionaron etiquetas QR para generar el reporte.',
      pageW / 2,
      80,
      { align: 'center' }
    );
  }

  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });
  const slugLoc = (input.locationSummary || 'todas')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);
  const filename = `etiquetas_qr_${slugLoc || 'inventario'}_${new Date()
    .toISOString()
    .slice(0, 10)}.pdf`;

  return {
    filename,
    blob,
    dataBytes,
    pageCount: totalPages,
    orientation: 'portrait',
  };
}
