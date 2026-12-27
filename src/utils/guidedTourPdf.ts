import { jsPDF } from 'jspdf';
import type { GuidedTourRecord } from '../types/archive';
import type { GeneratedReportPdf } from './reportPdf';

function formatLongSpanishDate(ymd: string): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (Number.isNaN(dateObj.getTime())) return ymd;
  try {
    return new Intl.DateTimeFormat('es-VE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Caracas',
    }).format(dateObj);
  } catch {
    return ymd;
  }
}

export function generateGuidedTourPdf(params: {
  tour: GuidedTourRecord;
  institutionName: string;
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
}): GeneratedReportPdf {
  const { tour, institutionName, city, address, phone, email } = params;
  const isCertificate = tour.status === 'Realizada';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;

  // Outer institutional border frame
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.rect(10, 10, pageWidth - 20, pageHeight - 20);
  doc.setDrawColor(180, 138, 62);
  doc.setLineWidth(0.25);
  doc.rect(12, 12, pageWidth - 24, pageHeight - 24);

  // Header band
  doc.setFillColor(15, 44, 89);
  doc.rect(12, 12, pageWidth - 24, 34, 'F');
  doc.setFillColor(180, 138, 62);
  doc.rect(12, 46, pageWidth - 24, 2.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(230, 201, 143);
  doc.text(
    (institutionName || 'ACERVO HISTÓRICO DEL ESTADO ZULIA').toUpperCase(),
    pageWidth / 2,
    22,
    { align: 'center' }
  );

  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(
    isCertificate
      ? 'CONSTANCIA DE VISITA GUIADA'
      : 'COMPROBANTE DE VISITA GUIADA',
    pageWidth / 2,
    31.5,
    { align: 'center' }
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `CÓDIGO: ${tour.tourCode}  |  ESTADO: ${tour.status.toUpperCase()}`,
    pageWidth / 2,
    39.5,
    { align: 'center' }
  );

  let cursorY = 58;

  // Lead statement
  doc.setFont('times', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  const sede = tour.institution || institutionName;
  const attendeesCount =
    isCertificate && tour.actualAttendees !== undefined
      ? tour.actualAttendees
      : tour.expectedAttendees;

  const introText = isCertificate
    ? `Por medio de la presente se deja constancia de que ${tour.groupName} (${tour.visitorType}), bajo la responsabilidad de ${tour.contactName}, realizó una visita guiada educativa y patrimonial a las instalaciones de ${sede}, con una asistencia registrada de ${attendeesCount} ${attendeesCount === 1 ? 'persona' : 'personas'}.`
    : `El presente comprobante acredita el registro de la solicitud de visita guiada en ${sede} para ${tour.groupName} (${tour.visitorType}), bajo la coordinación de ${tour.contactName}.`;

  const introLines = doc.splitTextToSize(introText, contentWidth) as string[];
  doc.text(introLines, marginX, cursorY);
  cursorY += introLines.length * 5.8 + 6;

  // Details Card
  const detailRows: Array<[string, string]> = [
    ['Sede / Institución', sede],
    ['Fecha', formatLongSpanishDate(tour.date)],
    [
      'Horario',
      tour.actualStartTime || tour.actualEndTime
        ? `${tour.timeSlot} (real: ${tour.actualStartTime || '—'} a ${tour.actualEndTime || '—'})`
        : tour.timeSlot,
    ],
    ['Origen del registro', tour.originType],
    ['Tipo de visitante', tour.visitorType],
    ['Institución / Grupo', tour.groupName],
  ];

  if (tour.visitorType === 'Institución Educativa') {
    if (tour.educationLevel) {
      detailRows.push([
        'Nivel educativo',
        tour.gradeOrSemester
          ? `${tour.educationLevel} · ${tour.gradeOrSemester}`
          : tour.educationLevel,
      ]);
    }
    if (tour.studentsCount !== undefined || tour.companionsCount !== undefined) {
      detailRows.push([
        'Desglose del grupo',
        `${tour.studentsCount ?? 0} estudiantes · ${tour.companionsCount ?? 0} acompañantes/docentes`,
      ]);
    }
  } else if (tour.originCity || tour.originCountry) {
    detailRows.push([
      'Procedencia',
      [tour.originCity, tour.originCountry].filter(Boolean).join(', '),
    ]);
  }

  detailRows.push(['Responsable / Contacto', tour.contactName]);
  if (tour.contactIdNumber) detailRows.push(['Cédula / Documento', tour.contactIdNumber]);
  if (tour.contactEmail) detailRows.push(['Correo electrónico', tour.contactEmail]);
  if (tour.contactPhone) detailRows.push(['Teléfono / WhatsApp', tour.contactPhone]);
  if (tour.preferredLanguage) detailRows.push(['Idioma preferido', tour.preferredLanguage]);
  detailRows.push([
    'Asistentes esperados / reales',
    `${tour.expectedAttendees} esperados${
      tour.actualAttendees !== undefined ? `  ·  ${tour.actualAttendees} reales` : ''
    }`,
  ]);
  if (tour.assignedGuide) detailRows.push(['Guía asignado', tour.assignedGuide]);
  if (tour.interestNotes) detailRows.push(['Motivo / Interés', tour.interestNotes]);

  const rowH = 7.4;
  const cardH = detailRows.length * rowH + 8;

  doc.setFillColor(249, 249, 247);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cursorY, contentWidth, cardH, 2, 2, 'FD');
  doc.setFillColor(180, 138, 62);
  doc.rect(marginX, cursorY, 2, cardH, 'F');

  let ry = cursorY + 7;
  for (const [label, value] of detailRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(74, 85, 104);
    doc.text(`${label}:`, marginX + 6, ry);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 44, 89);
    const valLines = doc.splitTextToSize(value, contentWidth - 64) as string[];
    doc.text(valLines[0] ?? '—', marginX + 58, ry);
    ry += rowH;
  }

  cursorY += cardH + 10;

  // Recommendations or institutional note
  if (isCertificate) {
    doc.setFont('times', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(74, 85, 104);
    const closingLines = doc.splitTextToSize(
      `Se expide la presente constancia en ${city || 'Maracaibo, Estado Zulia'}, para los fines académicos, culturales o institucionales que los interesados estimen convenientes.`,
      contentWidth
    ) as string[];
    doc.text(closingLines, marginX, cursorY);
    cursorY += closingLines.length * 5.2 + 22;

    // Signature block
    const sigX = pageWidth / 2 - 42;
    doc.setDrawColor(15, 44, 89);
    doc.setLineWidth(0.4);
    doc.line(sigX, cursorY, sigX + 84, cursorY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 44, 89);
    doc.text(
      tour.assignedGuide ? `Guía: ${tour.assignedGuide}` : 'Coordinación de Visitas Guiadas',
      pageWidth / 2,
      cursorY + 5,
      { align: 'center' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(sede, pageWidth / 2, cursorY + 9.5, { align: 'center' });
  } else {
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(marginX, cursorY, contentWidth, 26, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 44, 89);
    doc.text('NORMAS Y RECOMENDACIONES DE INGRESO', marginX + 5, cursorY + 6.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(
      '• Preséntese 10 minutos antes de la hora reservada indicando su código.',
      marginX + 5,
      cursorY + 12.2
    );
    doc.text(
      '• Evite fotografía con flash frente a libros antiguos, planos y documentos.',
      marginX + 5,
      cursorY + 17.2
    );
    doc.text(
      '• Los grupos escolares deben permanecer acompañados por sus docentes.',
      marginX + 5,
      cursorY + 22.2
    );
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const footerLine = [address, phone, email].filter(Boolean).join('  ·  ');
  if (footerLine) {
    doc.text(footerLine, pageWidth / 2, pageHeight - 16, { align: 'center' });
  }

  const filename = `${isCertificate ? 'constancia' : 'comprobante'}_visita_${tour.tourCode}.pdf`;
  const arrayBuffer = doc.output('arraybuffer');
  const dataBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([dataBytes], { type: 'application/pdf' });

  return {
    filename,
    blob,
    dataBytes,
    pageCount: doc.getNumberOfPages(),
    orientation: 'portrait',
  };
}
