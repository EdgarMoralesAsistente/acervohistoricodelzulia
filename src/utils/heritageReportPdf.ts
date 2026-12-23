import { jsPDF } from 'jspdf';
import type { HeritageReportRecord, HeritageReportSource } from '../types/archive';
import type { GeneratedReportPdf } from './reportPdf';
import { buildWhatsAppUrl } from './messageTemplates';

export function formatHeritageCitationLine(source: HeritageReportSource): string {
  const parts: string[] = [];
  if (source.authors?.trim()) {
    parts.push(`${source.authors.trim().replace(/\.+$/, '')}.`);
  }
  const titleText = source.subtitle?.trim()
    ? `${source.title.trim()}: ${source.subtitle.trim()}`
    : source.title.trim();
  parts.push(`"${titleText}".`);
  if (source.edition?.trim()) {
    parts.push(`${source.edition.trim().replace(/\.+$/, '')}.`);
  }
  if (source.publisher?.trim()) {
    parts.push(`${source.publisher.trim().replace(/\.+$/, '')}.`);
  }
  if (source.publicationDate?.trim()) {
    parts.push(`${source.publicationDate.trim().replace(/\.+$/, '')}.`);
  }
  const originDetails: string[] = [];
  if (source.subFondo?.trim()) originDetails.push(source.subFondo.trim());
  if (
    source.collection?.trim() &&
    source.collection.trim() !== source.subFondo?.trim()
  ) {
    originDetails.push(source.collection.trim());
  }
  if (source.institution?.trim()) originDetails.push(source.institution.trim());
  if (source.topographicSignature?.trim()) {
    originDetails.push(`Signatura: ${source.topographicSignature.trim()}`);
  }
  if (originDetails.length > 0) {
    parts.push(`[${originDetails.join(' · ')}].`);
  }
  return parts.join(' ');
}

function formatLongSpanishDate(isoOrYmd?: string): string {
  const raw = String(isoOrYmd || '').trim();
  if (!raw) return new Date().toLocaleDateString('es-VE');
  const dateObj = new Date(raw);
  if (Number.isNaN(dateObj.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat('es-VE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dateObj);
  } catch {
    return raw.slice(0, 10);
  }
}

export function buildHeritageWhatsAppMessage(
  report: HeritageReportRecord,
  institutionName = 'Acervo Histórico del Estado Zulia'
): string {
  const plainSnippet = report.narrative
    .replace(/^##\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);

  const lines = [
    `*${institutionName}*`,
    'Informe Patrimonial de Documentación Histórica',
    '',
    `Estimado(a) ${report.recipientName}${
      report.recipientRole ? ` (${report.recipientRole})` : ''
    }:`,
    '',
    `Remitimos referencia del informe documental elaborado respecto a *${report.topic}*.`,
    `• Código: ${report.reportCode}`,
    report.officialReference ? `• Oficio: ${report.officialReference}` : '',
    `• Título: ${report.title}`,
    `• Fuentes bibliográficas consultadas: ${report.sources.length} (${report.searchScopeLabel})`,
    '',
    plainSnippet ? `Extracto: "${plainSnippet}${report.narrative.length > 320 ? '…' : ''}"` : '',
    '',
    report.recipientEmail
      ? `El informe completo con sus citas numéricas y bibliografía también se encuentra disponible para envío/consulta en el correo ${report.recipientEmail}.`
      : 'Quedamos a su disposición para remitirle el documento completo en formato PDF o vía correo electrónico.',
  ].filter(Boolean);

  return lines.join('\n');
}

export function buildHeritageWhatsAppUrl(
  report: HeritageReportRecord,
  institutionName = 'Acervo Histórico del Estado Zulia'
): string {
  return buildWhatsAppUrl(
    report.recipientPhone || '',
    buildHeritageWhatsAppMessage(report, institutionName)
  );
}

export function generateHeritageReportPdf(params: {
  report: HeritageReportRecord;
  institutionName: string;
  institutionSubtitle?: string;
  institutionAddress?: string;
  institutionEmail?: string;
  institutionPhone?: string;
}): GeneratedReportPdf {
  const {
    report,
    institutionName,
    institutionSubtitle = 'Documentación Histórica y Patrimonio Cultural',
    institutionAddress = '',
    institutionEmail = '',
    institutionPhone = '',
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;
  const topMarginSubsequent = 22;
  const bottomMargin = 22;
  const maxY = pageHeight - bottomMargin;

  // Color palette matching institutional design system
  const NAVY: [number, number, number] = [15, 44, 89]; // #0F2C59
  const BRONZE: [number, number, number] = [180, 138, 62]; // #B48A3E
  const GOLD_SOFT: [number, number, number] = [230, 201, 143]; // #E6C98F
  const PARCHMENT: [number, number, number] = [249, 249, 247]; // #F9F9F7
  const BORDER: [number, number, number] = [226, 232, 240]; // #E2E8F0
  const INK: [number, number, number] = [26, 26, 26]; // #1A1A1A
  const MUTED: [number, number, number] = [74, 85, 104]; // #4A5568

  const formattedDate = formatLongSpanishDate(report.updatedAt || report.createdAt);

  // Page 1 Header Banner
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(...BRONZE);
  doc.rect(0, 34, pageWidth, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...GOLD_SOFT);
  doc.text(institutionName.toUpperCase(), marginX, 12);

  doc.setFont('times', 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Informe Patrimonial de Documentación Histórica', marginX, 21.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  const metaHeaderParts = [
    `Código: ${report.reportCode}`,
    report.officialReference ? `Oficio: ${report.officialReference}` : '',
    `Emisión: ${formattedDate}`,
  ].filter(Boolean);
  doc.text(metaHeaderParts.join('  |  '), marginX, 28.5);

  let y = 44;

  // Formal Recipient Box
  const leftColW = contentWidth * 0.54;
  const rightColX = marginX + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  const recipientLines = [
    report.recipientName,
    report.recipientRole || '',
    report.recipientInstitution || '',
    report.recipientEmail ? `Correo: ${report.recipientEmail}` : '',
  ].filter(Boolean);

  const topicWrapped = doc.splitTextToSize(report.topic, rightColW - 6);
  const scopeWrapped = doc.splitTextToSize(
    `Base consultada: ${report.searchScopeLabel} (${report.sources.length} ${
      report.sources.length === 1 ? 'fuente' : 'fuentes'
    })`,
    rightColW - 6
  );

  const boxHeight = Math.max(
    24,
    12 + Math.max(recipientLines.length * 4.5, (topicWrapped.length + scopeWrapped.length) * 4.4)
  );

  doc.setFillColor(...PARCHMENT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, y, contentWidth, boxHeight, 1.5, 1.5, 'FD');

  // Vertical bronze divider inside box
  doc.setDrawColor(...BRONZE);
  doc.setLineWidth(0.6);
  doc.line(marginX + leftColW + 2, y + 4, marginX + leftColW + 2, y + boxHeight - 4);

  // Left side: Dirigido a
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  doc.text('DIRIGIDO A', marginX + 5, y + 7);

  let ly = y + 12.2;
  recipientLines.forEach((line, idx) => {
    doc.setFont(idx === 0 ? 'times' : 'helvetica', idx === 0 ? 'bold' : 'normal');
    doc.setFontSize(idx === 0 ? 10.5 : 8.5);
    doc.setTextColor(...(idx === 0 ? NAVY : INK));
    const wrapped = doc.splitTextToSize(line, leftColW - 8);
    doc.text(wrapped[0] || line, marginX + 5, ly);
    ly += idx === 0 ? 4.8 : 4.1;
  });

  // Right side: Patrimonio / Tema
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  doc.text('PATRIMONIO / TEMA SOLICITADO', rightColX, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(topicWrapped, rightColX, y + 12.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(scopeWrapped, rightColX, y + 12.8 + topicWrapped.length * 4.4);

  y += boxHeight + 10;

  // Report Editorial Title
  doc.setFont('times', 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(...NAVY);
  const titleLines = doc.splitTextToSize(report.title, contentWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 6.8 + 2;

  doc.setDrawColor(...BRONZE);
  doc.setLineWidth(0.7);
  doc.line(marginX, y, marginX + 38, y);
  y += 8;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > maxY) {
      doc.addPage();
      y = topMarginSubsequent;
    }
  };

  // Render Narrative Blocks
  const blocks = report.narrative
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    if (block.startsWith('## ')) {
      const heading = block.replace(/^##\s+/, '').trim();
      doc.setFont('times', 'bold');
      doc.setFontSize(12.2);
      const headingLines = doc.splitTextToSize(heading, contentWidth);
      ensureSpace(headingLines.length * 5.6 + 14);
      y += 3.5;
      doc.setTextColor(...NAVY);
      doc.text(headingLines, marginX, y);
      y += headingLines.length * 5.2 + 1;
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.35);
      doc.line(marginX, y, marginX + contentWidth, y);
      y += 5;
      continue;
    }

    doc.setFont('times', 'normal');
    doc.setFontSize(10.6);
    doc.setTextColor(...INK);

    const subLines = block.split('\n');
    for (const subLine of subLines) {
      const wrapped = doc.splitTextToSize(subLine, contentWidth);
      const lineHeight = 5.1;
      for (const wl of wrapped) {
        ensureSpace(lineHeight + 1);
        doc.text(wl, marginX, y, { maxWidth: contentWidth });
        y += lineHeight;
      }
    }
    y += 3.6;
  }

  // Bibliography Section
  if (report.sources.length > 0) {
    ensureSpace(24);
    y += 6;
    doc.setDrawColor(...BRONZE);
    doc.setLineWidth(0.7);
    doc.line(marginX, y, marginX + contentWidth, y);
    y += 7;

    doc.setFont('times', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...NAVY);
    doc.text('BIBLIOGRAFÍA Y FUENTES CONSULTADAS', marginX, y);
    y += 6.5;

    for (const source of report.sources) {
      const label = `[${source.citationNumber}]`;
      const citationText = formatHeritageCitationLine(source);
      const labelWidth = 10;
      const textWidth = contentWidth - labelWidth;

      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      const wrappedCitation = doc.splitTextToSize(citationText, textWidth);
      const entryHeight = Math.max(5.5, wrappedCitation.length * 4.4) + 2.8;

      ensureSpace(entryHeight + 2);

      doc.setFont('courier', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...NAVY);
      doc.text(label, marginX, y);

      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      doc.text(wrappedCitation, marginX + labelWidth, y);

      y += entryHeight;
      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.2);
      doc.line(marginX, y - 1.5, marginX + contentWidth, y - 1.5);
    }
  }

  // Signer Note Block
  if (report.signerNote?.trim()) {
    const noteLines = doc.splitTextToSize(report.signerNote.trim(), contentWidth - 10);
    const noteH = noteLines.length * 4.4 + 10;
    ensureSpace(noteH + 6);
    y += 6;
    doc.setFillColor(...PARCHMENT);
    doc.setDrawColor(...BRONZE);
    doc.setLineWidth(0.4);
    doc.rect(marginX, y, contentWidth, noteH, 'FD');
    doc.setFont('times', 'italic');
    doc.setFontSize(9.2);
    doc.setTextColor(...MUTED);
    doc.text(noteLines, marginX + 5, y + 6.5);
    y += noteH;
  }

  // Add running headers (pages 2..N) and footers (all pages)
  const totalPages = doc.getNumberOfPages();
  const contactFooter = [institutionAddress, institutionPhone, institutionEmail]
    .filter(Boolean)
    .join(' · ');

  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...NAVY);
      doc.text(institutionName.toUpperCase(), marginX, 11);

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(
        `${report.reportCode} · ${report.topic.slice(0, 46)}`,
        pageWidth - marginX,
        11,
        { align: 'right' }
      );

      doc.setDrawColor(...BORDER);
      doc.setLineWidth(0.3);
      doc.line(marginX, 13.5, pageWidth - marginX, 13.5);
    }

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 15, pageWidth - marginX, pageHeight - 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    const footerLeft = contactFooter || institutionSubtitle;
    doc.text(footerLeft.slice(0, 95), marginX, pageHeight - 10);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 10, {
      align: 'right',
    });
  }

  const safeSlug = (report.reportCode || 'informe-patrimonial')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  const filename = `${safeSlug}.pdf`;
  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });

  return {
    filename,
    blob,
    dataBytes,
    pageCount: totalPages,
    orientation: 'portrait',
  };
}
