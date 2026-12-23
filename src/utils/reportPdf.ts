import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export type ReportChartKind = 'donut' | 'hbar' | 'vbar';

export interface ReportChartDatum {
  label: string;
  value: number;
  color: string;
  hint?: string;
}

export interface ReportChartSpec {
  id: string;
  title: string;
  subtitle: string;
  kind: ReportChartKind;
  unitLabel: string;
  insight?: string;
  data: ReportChartDatum[];
}

export interface ReportSummaryTableRowMeta {
  isGroupHeader?: boolean;
  barRatio?: number;
  barColor?: string;
}

export interface ReportSummaryTable {
  id: string;
  title: string;
  subtitle?: string;
  legend?: Array<{ label: string; color: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
  barColumnIndex?: number;
  rowMeta?: ReportSummaryTableRowMeta[];
}

export interface ReportPdfInput {
  institutionName: string;
  reportTitle: string;
  reportTypeLabel: string;
  reportType: string;
  generatedAt: string;
  filtersSummary: string;
  includeKpis: boolean;
  kpis: Array<{ label: string; value: string }>;
  executiveSummary?: string;
  includeCharts: boolean;
  charts: ReportChartSpec[];
  supplementaryTables?: ReportSummaryTable[];
  includeTable: boolean;
  headers: string[];
  rows: Array<Array<string | number>>;
  signerNote: string;
}

export interface GeneratedReportPdf {
  filename: string;
  blob: Blob;
  dataBytes: Uint8Array;
  pageCount: number;
  orientation: 'portrait' | 'landscape';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 44, 89];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return [15, 44, 89];
  return [r, g, b];
}

function drawDonutChartPdf(
  doc: jsPDF,
  chart: ReportChartSpec,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const nonZero = chart.data.filter((d) => d.value > 0);
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  if (total === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin datos disponibles para este período.', x + w / 2, y + h / 2, {
      align: 'center',
    });
    return;
  }

  const outerR = Math.min(16, h * 0.36);
  const innerR = outerR * 0.56;
  const cx = x + outerR + 4;
  const cy = y + h * 0.48;

  let startAngle = -Math.PI / 2;
  for (const item of nonZero) {
    const sliceAngle = (item.value / total) * Math.PI * 2;
    const endAngle = startAngle + sliceAngle;
    const [r, g, b] = hexToRgb(item.color);
    doc.setFillColor(r, g, b);

    const steps = Math.max(4, Math.ceil((sliceAngle * 180) / Math.PI / 4));
    const stepAngle = sliceAngle / steps;
    for (let s = 0; s < steps; s += 1) {
      const a1 = startAngle + s * stepAngle - 0.004;
      const a2 = startAngle + (s + 1) * stepAngle + 0.004;
      const x1 = cx + Math.cos(a1) * outerR;
      const y1 = cy + Math.sin(a1) * outerR;
      const x2 = cx + Math.cos(a2) * outerR;
      const y2 = cy + Math.sin(a2) * outerR;
      doc.triangle(cx, cy, x1, y1, x2, y2, 'F');
    }

    startAngle = endAngle;
  }

  // Inner cutout
  doc.setFillColor(255, 255, 255);
  doc.circle(cx, cy, innerR, 'F');

  // Center total
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 44, 89);
  doc.text(String(total), cx, cy + 1, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(74, 85, 104);
  doc.text(chart.unitLabel.slice(0, 12), cx, cy + 4.3, { align: 'center' });

  // Legend on the right
  const legendX = cx + outerR + 6;
  const legendWidth = Math.max(24, x + w - legendX - 2);
  const itemsToShow = chart.data.slice(0, 6);
  const rowStep = Math.min(6.2, (h - 4) / Math.max(1, itemsToShow.length));
  let ly = y + 5;

  itemsToShow.forEach((item) => {
    const [r, g, b] = hexToRgb(item.color);
    doc.setFillColor(r, g, b);
    doc.roundedRect(legendX, ly - 2.3, 2.6, 2.6, 0.5, 0.5, 'F');

    const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
    const valStr = `${item.value} (${pct}%)`;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(26, 26, 26);
    const maxLabelChars = Math.max(10, Math.floor((legendWidth - 18) / 1.45));
    const trimmedLabel =
      item.label.length > maxLabelChars
        ? `${item.label.slice(0, maxLabelChars - 1)}…`
        : item.label;
    doc.text(trimmedLabel, legendX + 4, ly);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 44, 89);
    doc.text(valStr, x + w - 2, ly, { align: 'right' });

    ly += rowStep;
  });
}

function drawHorizontalBarChartPdf(
  doc: jsPDF,
  chart: ReportChartSpec,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const maxItems = w > 160 ? 8 : 6;
  const items = chart.data.slice(0, maxItems);
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  if (items.length === 0 || items.every((i) => i.value === 0)) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin datos disponibles para este período.', x + w / 2, y + h / 2, {
      align: 'center',
    });
    return;
  }

  const rowStep = Math.min(7.4, (h - 2) / items.length);
  let cy = y + 3.5;
  const barAreaWidth = w - 4;

  items.forEach((item) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(26, 26, 26);
    const maxChars = Math.max(18, Math.floor(barAreaWidth / 1.8));
    const labelText =
      item.label.length > maxChars
        ? `${item.label.slice(0, maxChars - 1)}…`
        : item.label;
    doc.text(labelText, x + 2, cy);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 44, 89);
    const rightVal = item.hint ? `${item.value} · ${item.hint}` : String(item.value);
    doc.text(rightVal, x + w - 2, cy, { align: 'right' });

    // Background track
    const barY = cy + 1.1;
    doc.setFillColor(241, 240, 236);
    doc.roundedRect(x + 2, barY, barAreaWidth, 2.3, 0.7, 0.7, 'F');

    // Fill bar
    const fillW = item.value > 0 ? Math.max(2, (item.value / maxVal) * barAreaWidth) : 0;
    if (fillW > 0) {
      const [r, g, b] = hexToRgb(item.color);
      doc.setFillColor(r, g, b);
      doc.roundedRect(x + 2, barY, fillW, 2.3, 0.7, 0.7, 'F');
    }

    cy += rowStep;
  });
}

function drawVerticalBarChartPdf(
  doc: jsPDF,
  chart: ReportChartSpec,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const items = chart.data.slice(0, 8);
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  if (items.length === 0 || items.every((i) => i.value === 0)) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin datos disponibles para este período.', x + w / 2, y + h / 2, {
      align: 'center',
    });
    return;
  }

  const padLeft = 8;
  const padRight = 3;
  const padTop = 5;
  const padBottom = 10;
  const plotX = x + padLeft;
  const plotY = y + padTop;
  const plotW = w - padLeft - padRight;
  const plotH = Math.max(16, h - padTop - padBottom);

  // Gridlines (0%, 50%, 100%)
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  [0, 0.5, 1].forEach((ratio) => {
    const gy = plotY + plotH * (1 - ratio);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    const tick = Math.round(maxVal * ratio);
    doc.text(String(tick), plotX - 1.5, gy + 0.8, { align: 'right' });
  });

  const slotW = plotW / items.length;
  const barW = Math.min(12, slotW * 0.56);

  items.forEach((item, idx) => {
    const bx = plotX + idx * slotW + (slotW - barW) / 2;
    const barH = item.value > 0 ? Math.max(1.5, (item.value / maxVal) * plotH) : 0;
    const by = plotY + plotH - barH;

    if (barH > 0) {
      const [r, g, b] = hexToRgb(item.color);
      doc.setFillColor(r, g, b);
      doc.roundedRect(bx, by, barW, barH, 0.8, 0.8, 'F');
    }

    // Value label above bar
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 44, 89);
    doc.text(String(item.value), bx + barW / 2, Math.max(plotY - 1, by - 1.2), {
      align: 'center',
    });

    // Category label below axis
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(74, 85, 104);
    const maxChars = Math.max(6, Math.floor(slotW / 1.55));
    const xLabel =
      item.label.length > maxChars
        ? `${item.label.slice(0, maxChars - 1)}…`
        : item.label;
    doc.text(xLabel, bx + barW / 2, plotY + plotH + 4.2, { align: 'center' });
  });
}

function drawChartCardPdf(
  doc: jsPDF,
  chart: ReportChartSpec,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  // Card surface
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, w, h, 1.8, 1.8, 'FD');

  // Top subtle accent strip
  doc.setFillColor(249, 249, 247);
  doc.rect(x + 0.3, y + 0.3, w - 0.6, 11.5, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(x, y + 11.8, x + w, y + 11.8);

  // Title & subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 44, 89);
  const titleLines = doc.splitTextToSize(chart.title, w - 6) as string[];
  doc.text(titleLines[0] ?? '', x + 3, y + 5.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(74, 85, 104);
  const subLines = doc.splitTextToSize(chart.subtitle, w - 6) as string[];
  doc.text(subLines[0] ?? '', x + 3, y + 9.6);

  const footerHeight = chart.insight ? 8.5 : 2;
  const plotY = y + 13.5;
  const plotH = h - 13.5 - footerHeight;

  if (chart.kind === 'donut') {
    drawDonutChartPdf(doc, chart, x + 2, plotY, w - 4, plotH);
  } else if (chart.kind === 'vbar') {
    drawVerticalBarChartPdf(doc, chart, x + 2, plotY, w - 4, plotH);
  } else {
    drawHorizontalBarChartPdf(doc, chart, x + 2, plotY, w - 4, plotH);
  }

  if (chart.insight) {
    const insightY = y + h - 6.8;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(x + 3, insightY - 1.5, x + w - 3, insightY - 1.5);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(74, 85, 104);
    const insightLines = doc.splitTextToSize(chart.insight, w - 6) as string[];
    doc.text(insightLines[0] ?? '', x + 3, insightY + 2.3);
  }
}

export function generateReportPdf(input: ReportPdfInput): GeneratedReportPdf {
  const orientation: 'portrait' | 'landscape' =
    input.includeTable && input.headers.length >= 6 ? 'landscape' : 'portrait';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'letter',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  // Institutional top band
  doc.setFillColor(15, 44, 89); // #0F2C59
  doc.rect(0, 0, pageWidth, 6, 'F');
  doc.setFillColor(180, 138, 62); // #B48A3E
  doc.rect(0, 6, pageWidth, 1.2, 'F');

  let cursorY = 16;

  // Institution & official label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 138, 62);
  doc.text(
    `${input.institutionName.toUpperCase()} · REPORTE OFICIAL`,
    marginX,
    cursorY
  );

  cursorY += 6;

  // Report main title
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(26, 26, 26);
  const titleLines = doc.splitTextToSize(
    input.reportTitle || input.reportTypeLabel,
    contentWidth
  ) as string[];
  doc.text(titleLines, marginX, cursorY);
  cursorY += titleLines.length * 6.5 + 1;

  // Metadata line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(74, 85, 104);
  const formattedDate = input.generatedAt.slice(0, 16).replace('T', ' ');
  const metaText = `Tipo: ${input.reportTypeLabel}  |  Generado: ${formattedDate} UTC  |  Registros: ${input.rows.length}`;
  const metaLines = doc.splitTextToSize(metaText, contentWidth) as string[];
  doc.text(metaLines, marginX, cursorY);
  cursorY += metaLines.length * 4.2;

  if (input.filtersSummary) {
    const filterLines = doc.splitTextToSize(
      `Filtros aplicados: ${input.filtersSummary}`,
      contentWidth
    ) as string[];
    doc.text(filterLines, marginX, cursorY);
    cursorY += filterLines.length * 4.2;
  }

  // Divider line
  cursorY += 2;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 6;

  // Optional KPI Summary Grid
  if (input.includeKpis && input.kpis.length > 0) {
    const cards = input.kpis.slice(0, 4);
    const gap = 3.5;
    const cardWidth = (contentWidth - gap * (cards.length - 1)) / cards.length;
    const cardHeight = 18;

    cards.forEach((kpi, index) => {
      const x = marginX + index * (cardWidth + gap);
      doc.setFillColor(249, 249, 247);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(74, 85, 104);
      const labelLines = doc.splitTextToSize(kpi.label, cardWidth - 5) as string[];
      doc.text(labelLines[0] ?? '', x + 2.5, cursorY + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 44, 89);
      const valueLines = doc.splitTextToSize(kpi.value, cardWidth - 5) as string[];
      doc.text(valueLines[0] ?? '', x + 2.5, cursorY + 13.5);
    });

    cursorY += cardHeight + 6;
  }

  // Optional Executive Narrative Summary Box
  const cleanedSummary = (input.executiveSummary || '').replace(/\r\n/g, '\n').trim();
  if (cleanedSummary) {
    const paragraphs = cleanedSummary
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    if (paragraphs.length > 0) {
      const boxPadX = 6;
      const boxPadTop = 5.5;
      const boxPadBottom = 5;
      const textWidth = contentWidth - boxPadX * 2 - 2;
      const lineHeight = 4.3;

      doc.setFont('times', 'normal');
      doc.setFontSize(9.5);
      const splitParagraphs = paragraphs.map(
        (p) => doc.splitTextToSize(p, textWidth) as string[]
      );

      let pIdx = 0;
      let isFirstChunk = true;

      while (pIdx < splitParagraphs.length) {
        const availableH = pageHeight - 18 - cursorY;
        const headerH = isFirstChunk ? 6 : 5;
        if (availableH < headerH + boxPadTop + boxPadBottom + lineHeight * 2) {
          doc.addPage();
          cursorY = 14;
        }

        const maxBodyH = pageHeight - 18 - cursorY - headerH - boxPadTop - boxPadBottom;
        const chunkParagraphs: string[][] = [];
        let usedBodyH = 0;

        while (pIdx < splitParagraphs.length) {
          const lines = splitParagraphs[pIdx];
          const paraGap = chunkParagraphs.length > 0 ? 2.4 : 0;
          const neededH = paraGap + lines.length * lineHeight;

          if (chunkParagraphs.length > 0 && usedBodyH + neededH > maxBodyH) {
            break;
          }

          if (chunkParagraphs.length === 0 && neededH > maxBodyH) {
            const fitLines = Math.max(2, Math.floor(maxBodyH / lineHeight));
            chunkParagraphs.push(lines.slice(0, fitLines));
            usedBodyH += fitLines * lineHeight;
            splitParagraphs[pIdx] = lines.slice(fitLines);
            break;
          }

          chunkParagraphs.push(lines);
          usedBodyH += neededH;
          pIdx += 1;
        }

        const totalBoxH = boxPadTop + headerH + usedBodyH + boxPadBottom;

        // Parchment card fill + border + left bronze bar
        doc.setFillColor(249, 249, 247);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.roundedRect(marginX, cursorY, contentWidth, totalBoxH, 1.5, 1.5, 'FD');

        doc.setFillColor(180, 138, 62);
        doc.rect(marginX, cursorY, 1.8, totalBoxH, 'F');

        let textY = cursorY + boxPadTop + 2.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(180, 138, 62);
        doc.text(
          isFirstChunk ? 'RESUMEN EJECUTIVO' : 'RESUMEN EJECUTIVO (CONTINUACIÓN)',
          marginX + boxPadX + 1.5,
          textY
        );
        textY += headerH;

        doc.setFont('times', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        chunkParagraphs.forEach((lines, idx) => {
          if (idx > 0) textY += 2.4;
          doc.text(lines, marginX + boxPadX + 1.5, textY);
          textY += lines.length * lineHeight;
        });

        cursorY += totalBoxH + 5.5;
        isFirstChunk = false;
      }
    }
  }

  // Optional Analytical Charts Grid
  if (input.includeCharts && input.charts.length > 0) {
    const chartGap = 4;
    const chartCardH = 62;
    const twoColW = (contentWidth - chartGap) / 2;

    for (let i = 0; i < input.charts.length; i += 2) {
      const leftChart = input.charts[i];
      const rightChart = input.charts[i + 1];
      const rowCardH =
        !rightChart && leftChart.kind === 'hbar' && leftChart.data.length > 6
          ? 74
          : chartCardH;

      if (cursorY + rowCardH > pageHeight - 18) {
        doc.addPage();
        cursorY = 14;
      }

      if (rightChart) {
        drawChartCardPdf(doc, leftChart, marginX, cursorY, twoColW, rowCardH);
        drawChartCardPdf(
          doc,
          rightChart,
          marginX + twoColW + chartGap,
          cursorY,
          twoColW,
          rowCardH
        );
      } else {
        drawChartCardPdf(doc, leftChart, marginX, cursorY, contentWidth, rowCardH);
      }

      cursorY += rowCardH + 5.5;
    }
  }

  // Optional Supplementary Summary Tables (e.g. Integrated Municipality & Parishes Table-Chart)
  if (
    input.includeCharts &&
    input.supplementaryTables &&
    input.supplementaryTables.length > 0
  ) {
    for (const summaryTable of input.supplementaryTables) {
      if (cursorY > pageHeight - 52) {
        doc.addPage();
        cursorY = 14;
      }

      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 44, 89);
      doc.text(summaryTable.title, marginX, cursorY + 3);
      cursorY += 5.5;

      if (summaryTable.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(74, 85, 104);
        doc.text(summaryTable.subtitle, marginX, cursorY + 1.5);
        cursorY += 4.5;
      }

      if (summaryTable.legend && summaryTable.legend.length > 0) {
        let lx = marginX;
        summaryTable.legend.forEach((entry) => {
          const [r, g, b] = hexToRgb(entry.color);
          doc.setFillColor(r, g, b);
          doc.roundedRect(lx, cursorY - 1.2, 3, 2.4, 0.5, 0.5, 'F');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.2);
          doc.setTextColor(74, 85, 104);
          doc.text(entry.label, lx + 4.2, cursorY + 0.8);
          lx += doc.getTextWidth(entry.label) + 12;
        });
        cursorY += 4.5;
      }

      const summaryBody =
        summaryTable.rows.length > 0
          ? summaryTable.rows.map((row) => row.map((cell) => String(cell ?? '')))
          : [
              [
                {
                  content: 'Sin datos disponibles para el criterio seleccionado.',
                  colSpan: summaryTable.headers.length,
                  styles: {
                    halign: 'center' as const,
                    textColor: [74, 85, 104] as [number, number, number],
                  },
                },
              ],
            ];

      const barColIdx = summaryTable.barColumnIndex;
      const columnStyles: Record<string, { cellWidth?: number; halign?: 'left' | 'center' | 'right' }> = {};
      if (typeof barColIdx === 'number') {
        columnStyles[String(barColIdx)] = { cellWidth: 46 };
      }

      autoTable(doc, {
        startY: cursorY,
        head: [summaryTable.headers],
        body: summaryBody,
        theme: 'grid',
        margin: { top: 16, right: marginX, bottom: 20, left: marginX },
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.3,
          textColor: [26, 26, 26],
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
          overflow: 'linebreak',
          valign: 'middle',
        },
        headStyles: {
          fillColor: [15, 44, 89],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left',
        },
        columnStyles,
        didParseCell: (data) => {
          if (data.section !== 'body' || summaryTable.rows.length === 0) return;
          const meta = summaryTable.rowMeta?.[data.row.index];
          if (meta?.isGroupHeader) {
            data.cell.styles.fillColor = [239, 246, 255];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [15, 44, 89];
          } else {
            data.cell.styles.fillColor = [255, 255, 255];
          }
        },
        didDrawCell: (data) => {
          if (
            data.section !== 'body' ||
            summaryTable.rows.length === 0 ||
            typeof barColIdx !== 'number' ||
            data.column.index !== barColIdx
          ) {
            return;
          }
          const meta = summaryTable.rowMeta?.[data.row.index];
          if (!meta || meta.barRatio === undefined) return;

          const padX = 2.5;
          const trackW = Math.max(8, data.cell.width - padX * 2);
          const trackH = 2.6;
          const tx = data.cell.x + padX;
          const ty = data.cell.y + (data.cell.height - trackH) / 2;

          doc.setFillColor(226, 232, 240);
          doc.roundedRect(tx, ty, trackW, trackH, 0.8, 0.8, 'F');

          const clamped = Math.max(0, Math.min(1, meta.barRatio));
          if (clamped > 0) {
            const fillW = Math.max(1.8, trackW * clamped);
            const [r, g, b] = hexToRgb(meta.barColor || '#0F2C59');
            doc.setFillColor(r, g, b);
            doc.roundedRect(tx, ty, fillW, trackH, 0.8, 0.8, 'F');
          }
        },
      });

      const lastTableY = (
        doc as unknown as { lastAutoTable?: { finalY?: number } }
      ).lastAutoTable?.finalY;
      cursorY = typeof lastTableY === 'number' ? lastTableY + 7 : cursorY + 32;
    }
  }

  // Optional Detailed Records Table
  if (input.includeTable && input.headers.length > 0) {
    if (cursorY > pageHeight - 44) {
      doc.addPage();
      cursorY = 14;
    }

    const cleanHeaders = input.headers.map((h) => h.replace(/_/g, ' '));
    const tableBody =
      input.rows.length > 0
        ? input.rows.map((row) => row.map((cell) => String(cell ?? '')))
        : [
            [
              {
                content: 'Sin registros para el criterio seleccionado.',
                colSpan: cleanHeaders.length,
                styles: {
                  halign: 'center' as const,
                  textColor: [74, 85, 104] as [number, number, number],
                },
              },
            ],
          ];

    autoTable(doc, {
      startY: cursorY,
      head: [cleanHeaders],
      body: tableBody,
      theme: 'grid',
      margin: { top: 16, right: marginX, bottom: 20, left: marginX },
      styles: {
        font: 'helvetica',
        fontSize: input.headers.length >= 9 ? 7 : 8,
        cellPadding: 2.2,
        textColor: [26, 26, 26],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        overflow: 'linebreak',
        valign: 'top',
      },
      headStyles: {
        fillColor: [15, 44, 89],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: input.headers.length >= 9 ? 7 : 8,
        halign: 'left',
      },
      alternateRowStyles: {
        fillColor: [249, 249, 247],
      },
    });
  } else if (!input.includeKpis && !input.includeCharts) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(74, 85, 104);
    doc.text(
      'No se seleccionaron bloques de indicadores, gráficos ni tabla detallada para este informe.',
      marginX,
      cursorY + 4
    );
  }

  // Institutional Footer & Page Numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);

    if (page > 1) {
      doc.setFillColor(15, 44, 89);
      doc.rect(0, 0, pageWidth, 3, 'F');
      doc.setFillColor(180, 138, 62);
      doc.rect(0, 3, pageWidth, 0.7, 'F');
    }

    const footerY = pageHeight - 11;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(74, 85, 104);
    const noteText = (input.signerNote || input.institutionName).slice(0, 115);
    doc.text(noteText, marginX, footerY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 44, 89);
    doc.text(`Página ${page} de ${totalPages}`, pageWidth - marginX, footerY, {
      align: 'right',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Diseño y desarrollo de la plataforma: Lcdo. Edgar Morales (edgarmorales.asistente@gmail.com)',
      marginX,
      pageHeight - 6.2
    );
  }

  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });
  const dateSlug = new Date().toISOString().slice(0, 10);

  return {
    filename: `informe_${input.reportType}_ahez_${dateSlug}.pdf`,
    blob,
    dataBytes,
    pageCount: totalPages,
    orientation,
  };
}

export function downloadGeneratedPdf(pdf: GeneratedReportPdf): void {
  const url = URL.createObjectURL(pdf.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = pdf.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
