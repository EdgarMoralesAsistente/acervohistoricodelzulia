import { GoogleGenAI } from '@google/genai';
import type {
  HeritageReportRecord,
  HeritageReportSource,
  SystemGeneralConfig,
} from './types.ts';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSafeHttpUrl(raw?: string): string {
  const clean = String(raw || '').trim();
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

function formatLongSpanishDate(isoOrYmd?: string): string {
  const raw = String(isoOrYmd || '').trim();
  if (!raw) return '';
  const dateObj = new Date(raw);
  if (Number.isNaN(dateObj.getTime())) return raw;
  try {
    const formatted = new Intl.DateTimeFormat('es-VE', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Caracas',
    }).format(dateObj);
    return formatted;
  } catch {
    return raw.slice(0, 10);
  }
}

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
  if (source.collection?.trim() && source.collection.trim() !== source.subFondo?.trim()) {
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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Falta configurar la clave GEMINI_API_KEY en el servidor (en Vercel: Settings > Environment Variables, luego hacer Redeploy).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface GenerateHeritageNarrativeParams {
  topic: string;
  officialReference?: string;
  recipientName?: string;
  recipientRole?: string;
  recipientInstitution?: string;
  sources: HeritageReportSource[];
  institutionName?: string;
}

export interface GenerateHeritageNarrativeResult {
  title: string;
  narrative: string;
}

function isTransientGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('504') ||
    lower.includes('500') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('temporarily') ||
    lower.includes('timeout') ||
    lower.includes('econnreset')
  );
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatGeminiErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return 'Error de autenticación con el servicio de redacción inteligente. Verifique que la variable GEMINI_API_KEY sea válida en Vercel (Settings > Environment Variables) y vuelva a desplegar.';
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return 'Se alcanzó temporalmente el límite de cuota del servicio de redacción inteligente. Intente nuevamente en unos momentos o verifique el estado de su clave GEMINI_API_KEY.';
  }
  if (isTransientGeminiError(err)) {
    return 'El servicio de redacción inteligente está experimentando alta demanda temporal en este momento. Espere unos segundos y vuelva a pulsar «Redactar informe narrativo».';
  }
  return raw || 'No fue posible generar la narración histórica en este momento.';
}

export async function generateHeritageNarrativeWithGemini(
  params: GenerateHeritageNarrativeParams
): Promise<GenerateHeritageNarrativeResult> {
  const ai = getGeminiClient();

  const sourcesText = params.sources
    .map((s) => {
      const header = [
        `FUENTE [${s.citationNumber}]`,
        `Origen: ${
          s.sourceType === 'gaceta'
            ? 'Gaceta Oficial'
            : s.sourceType === 'articulo'
              ? 'Artículo Científico'
              : 'Inventario / Biblioteca'
        }`,
        `Título: ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ''}`,
        s.authors ? `Autor(es): ${s.authors}` : '',
        s.publicationDate ? `Fecha: ${s.publicationDate}` : '',
        s.publisher ? `Editorial / Publicación: ${s.publisher}` : '',
        s.subFondo ? `Sub-fondo: ${s.subFondo}` : '',
        s.collection ? `Colección: ${s.collection}` : '',
        s.institution ? `Institución custodio: ${s.institution}` : '',
        s.topographicSignature ? `Signatura topográfica: ${s.topographicSignature}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      const summary = s.analyticalSummary.trim()
        ? s.analyticalSummary.trim()
        : '(Esta ficha no posee Resumen Analítico registrado; utilice únicamente los datos bibliográficos anteriores sin inferir detalles no documentados.)';

      return `${header}\nResumen Analítico:\n${summary}`;
    })
    .join('\n\n----------------------------------------\n\n');

  const instName =
    (params.institutionName || '').trim() || 'Acervo Histórico del Estado Zulia';

  const systemInstruction = `Eres el Cronista e Historiador Principal del ${instName} (Maracaibo, Venezuela).
Tu misión es redactar un INFORME PATRIMONIAL NARRATIVO de alto nivel institucional dirigido a un funcionario de alto rango que requiere documentarse con rigor antes de intervenir sobre un patrimonio específico.

REGLAS INQUEBRANTABLES DE RIGOR Y ESTILO:
1. FIDELIDAD DOCUMENTAL ABSOLUTA: Basa toda afirmación histórica, fecha, nombre, evento, ubicación, personaje y característica arquitectónica o cultural EXCLUSIVAMENTE en los campos "Resumen Analítico" y metadatos bibliográficos proporcionados. NO inventes fechas, cifras, decretos ni hechos que no aparezcan en las fuentes.
2. TONO NARRATIVO Y CAUTIVADOR: Redacta como un relato histórico fluido, elocuente, respetuoso e institucional — contando una historia viva y coherente sobre el tema consultado, NO una lista seca de fichas ni un simple copiado y pegado de resúmenes. Entrelaza las fuentes con transiciones orgánicas.
3. EXTENSIÓN AMPLIA Y ESTRUCTURA CLARA: Escribe un texto largo y detallado (idealmente entre 900 y 2200 palabras, o tan extenso como permita el contenido disponible de las fuentes sin rellenar ni inventar). Divide la narración con subtítulos claros en texto plano (precedidos por "## ", por ejemplo: "## Contexto histórico y orígenes", "## Evolución documental y hechos clave", "## Significación patrimonial y consideraciones para su intervención", "## Síntesis final").
4. CITAS NUMÉRICAS OBLIGATORIAS: Cada vez que incorpores información proveniente de una fuente, incluye su número entre corchetes justo al final de la oración o cláusula, por ejemplo: [1], [2], o varias juntas así: [1][3]. Utiliza todas las fuentes suministradas cuyos datos aporten al relato. Usa únicamente números entre [1] y [${params.sources.length}].
5. NO incluyas la sección de Bibliografía al final del campo "narrative", porque el sistema la adjunta automáticamente en el formato oficial a partir de las mismas fichas numeradas.
6. Escribe en español formal venezolano, impecable ortografía y redacción.
7. Devuelve EXCLUSIVAMENTE un objeto JSON válido con las propiedades "title" (título editorial sobrio y elegante del informe) y "narrative" (el texto narrativo completo con subtítulos "## " y citas [n], separando párrafos con una línea en blanco).`;

  const recipientContext = [
    params.officialReference ? `Referencia / Oficio: ${params.officialReference}` : '',
    params.recipientName ? `Destinatario: ${params.recipientName}` : '',
    params.recipientRole ? `Cargo: ${params.recipientRole}` : '',
    params.recipientInstitution
      ? `Institución solicitante: ${params.recipientInstitution}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = `TEMA / PATRIMONIO SOLICITADO: ${params.topic}
${recipientContext ? `\nCONTEXTO DEL DESTINATARIO:\n${recipientContext}\n` : ''}
TOTAL DE FUENTES CONSULTADAS: ${params.sources.length}

A continuación se presentan las fuentes documentales seleccionadas (utilice estrictamente esta base documental y cite siempre con [n]):

${sourcesText}

Redacte el informe patrimonial narrativo extenso, riguroso y cautivador con sus citas numéricas [n] integradas en el texto.`;

  const modelCandidates: Array<{ model: string; waitBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', waitBeforeMs: 0 },
    { model: 'gemini-helium', waitBeforeMs: 700 },
    { model: 'gemini-helium', waitBeforeMs: 1800 },
  ];

  let lastError: unknown = null;

  for (let i = 0; i < modelCandidates.length; i += 1) {
    const { model, waitBeforeMs } = modelCandidates[i];
    if (waitBeforeMs > 0) {
      await sleepMs(waitBeforeMs);
    }
    try {
      const interaction = await ai.interactions.create({
        model,
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'medium',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: {
                type: 'string',
                description: 'Título formal y editorial del informe patrimonial.',
              },
              narrative: {
                type: 'string',
                description:
                  'Texto narrativo extenso en español con subtítulos "## " y citas numéricas [1], [2], sin incluir la lista bibliográfica final.',
              },
            },
            required: ['title', 'narrative'],
          },
        },
        store: false,
      });

      const rawText = (interaction.output_text || '').trim();
      if (!rawText) {
        throw new Error('La generación narrativa devolvió una respuesta vacía.');
      }

      let parsed: { title?: string; narrative?: string } | null = null;
      try {
        parsed = JSON.parse(rawText) as { title?: string; narrative?: string };
      } catch {
        const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]) as { title?: string; narrative?: string };
        }
      }

      const title = (parsed?.title || '').trim() || `Informe Patrimonial: ${params.topic}`;
      const narrative = (parsed?.narrative || '').trim();
      if (!narrative) {
        throw new Error('No se pudo extraer la narración del resultado generado.');
      }

      return {
        title: title.slice(0, 220),
        narrative: narrative.replace(/\r\n/g, '\n').trim(),
      };
    } catch (err) {
      lastError = err;
      const shouldRetry = isTransientGeminiError(err) && i < modelCandidates.length - 1;
      console.warn(
        `[heritage-reports/generate] Intento ${i + 1}/${modelCandidates.length} falló (${model}):`,
        err instanceof Error ? err.message : String(err)
      );
      if (!shouldRetry) {
        break;
      }
    }
  }

  throw new Error(formatGeminiErrorMessage(lastError));
}

export interface GenerateReportExecutiveSummaryParams {
  reportTitle: string;
  periodLabel: string;
  institutionsLabel: string;
  kpis: Array<{ label: string; value: string }>;
  moduleRows: Array<{ label: string; total?: string; period?: string; indicator?: string; note?: string }>;
  highlights?: string[];
  institutionName?: string;
}

export async function generateReportExecutiveSummaryWithGemini(
  params: GenerateReportExecutiveSummaryParams
): Promise<string> {
  const ai = getGeminiClient();

  const instName =
    (params.institutionName || '').trim() || 'Acervo Histórico del Estado Zulia';

  const kpiBlock =
    params.kpis.length > 0
      ? params.kpis.map((k) => `- ${k.label}: ${k.value}`).join('\n')
      : '(Sin KPIs suministrados)';

  const rowsBlock =
    params.moduleRows.length > 0
      ? params.moduleRows
          .slice(0, 40)
          .map((row) =>
            [
              `- ${row.label}`,
              row.total ? `Total: ${row.total}` : '',
              row.period ? `Período: ${row.period}` : '',
              row.indicator ? `Indicador: ${row.indicator}` : '',
              row.note ? `Nota: ${row.note}` : '',
            ]
              .filter(Boolean)
              .join(' | ')
          )
          .join('\n')
      : '(Sin filas de resumen suministradas)';

  const highlightsBlock =
    params.highlights && params.highlights.length > 0
      ? params.highlights.slice(0, 12).map((h) => `- ${h}`).join('\n')
      : '';

  const systemInstruction = `Eres el Director de Planificación y Gestión Documental del ${instName} (Maracaibo, Venezuela).
Tu misión es redactar un RESUMEN EJECUTIVO formal, claro, sobrio y convincente para presentar ante autoridades y directivos institucionales.

REGLAS ESTRICTAS:
1. FIDELIDAD NUMÉRICA ABSOLUTA: Usa ÚNICAMENTE los indicadores, totales y hallazgos que aparecen en los datos suministrados. PROHIBIDO inventar cifras, porcentajes, tendencias, nombres propios o fechas que no figuren en los datos.
2. Si un módulo o base externa no reporta actividad en el período o aparece como no conectado/no disponible, menciónalo con transparencia y rigor institucional sin especular.
3. Redacta entre 3 y 5 párrafos bien estructurados en español formal venezolano (sin títulos en Markdown, sin viñetas, sin emojis y sin bloques de código; separa cada párrafo con una línea en blanco).
4. Estructura sugerida:
   - Párrafo 1: Contexto del informe, alcance institucional y período evaluado con la magnitud global más relevante.
   - Párrafo 2: Desempeño operativo y de atención (reservaciones, préstamos, informes patrimoniales o el foco principal del informe).
   - Párrafo 3: Alcance patrimonial, colecciones y bases digitales/externas (inventario, gacetas, artículos, si están presentes).
   - Párrafo 4: Proyección editorial, comunicación o conclusiones gerenciales y recomendaciones prácticas basadas estrictamente en los datos.
5. Devuelve EXCLUSIVAMENTE un objeto JSON válido con la propiedad "summary" conteniendo los párrafos en texto plano.`;

  const userPrompt = `INFORME: ${params.reportTitle}
PERÍODO: ${params.periodLabel}
ALCANCE INSTITUCIONAL: ${params.institutionsLabel}

INDICADORES PRINCIPALES (KPIs):
${kpiBlock}

DESGLOSE POR MÓDULO / TABLA RESUMEN:
${rowsBlock}
${highlightsBlock ? `\nHALLAZGOS ADICIONALES:\n${highlightsBlock}\n` : ''}
Redacte el resumen ejecutivo institucional (3 a 5 párrafos en prosa formal) sustentado exclusivamente en las cifras anteriores.`;

  const modelCandidates: Array<{ model: string; waitBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', waitBeforeMs: 0 },
    { model: 'gemini-helium', waitBeforeMs: 700 },
    { model: 'gemini-helium', waitBeforeMs: 1800 },
  ];

  let lastError: unknown = null;

  for (let i = 0; i < modelCandidates.length; i += 1) {
    const { model, waitBeforeMs } = modelCandidates[i];
    if (waitBeforeMs > 0) {
      await sleepMs(waitBeforeMs);
    }
    try {
      const interaction = await ai.interactions.create({
        model,
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description:
                  'Resumen ejecutivo institucional de 3 a 5 párrafos en prosa formal española, sustentado solo en las cifras suministradas.',
              },
            },
            required: ['summary'],
          },
        },
        store: false,
      });

      const rawText = (interaction.output_text || '').trim();
      if (!rawText) {
        throw new Error('La redacción del resumen ejecutivo devolvió una respuesta vacía.');
      }

      let parsed: { summary?: string } | null = null;
      try {
        parsed = JSON.parse(rawText) as { summary?: string };
      } catch {
        const jsonMatch = /\{[\s\S]*\}/.exec(rawText);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]) as { summary?: string };
        }
      }

      const summary = (parsed?.summary || '').replace(/\r\n/g, '\n').trim();
      if (!summary) {
        throw new Error('No se pudo extraer el texto del resumen ejecutivo generado.');
      }

      return summary;
    } catch (err) {
      lastError = err;
      const shouldRetry = isTransientGeminiError(err) && i < modelCandidates.length - 1;
      console.warn(
        `[reports/executive-summary] Intento ${i + 1}/${modelCandidates.length} falló (${model}):`,
        err instanceof Error ? err.message : String(err)
      );
      if (!shouldRetry) {
        break;
      }
    }
  }

  throw new Error(
    formatGeminiErrorMessage(lastError).replace(
      '«Redactar informe narrativo»',
      '«Redactar resumen ejecutivo»'
    )
  );
}

export interface HeritageReportEmailPayload {
  subject: string;
  textBody: string;
  htmlBody: string;
}

function renderNarrativeParagraphToHtml(paragraph: string): string {
  const escaped = escapeHtml(paragraph);
  return escaped.replace(
    /\[(\d{1,3})\]/g,
    '<sup style="color:#0F2C59;font-weight:700;font-family:\'Courier New\',monospace;font-size:10px;padding:0 1px;">[$1]</sup>'
  );
}

export function buildHeritageReportEmail(params: {
  report: HeritageReportRecord;
  systemConfig: SystemGeneralConfig;
  subject?: string;
  introNote?: string;
  portalOrigin: string;
}): HeritageReportEmailPayload {
  const { report, systemConfig, portalOrigin } = params;
  const institutionName =
    (systemConfig.institutionName || '').trim() ||
    'Acervo Histórico del Estado Zulia';
  const institutionEmail = (systemConfig.email || '').trim();
  const institutionPhone = (systemConfig.phone || '').trim();
  const institutionAddress = (systemConfig.address || '').trim();
  const safePortalUrl = getSafeHttpUrl(portalOrigin);
  const formattedDate = formatLongSpanishDate(report.updatedAt || report.createdAt);

  const subject =
    (params.subject || '').trim() ||
    `Informe Patrimonial [${report.reportCode}]: ${report.title}`;

  const introNote = (params.introNote || '').trim();

  // Build plain-text version
  const textHeaderLines = [
    institutionName.toUpperCase(),
    'INFORME PATRIMONIAL DE DOCUMENTACIÓN HISTÓRICA',
    '='.repeat(60),
    `Código de Informe: ${report.reportCode}`,
    report.officialReference ? `N.º de Oficio / Referencia: ${report.officialReference}` : '',
    `Fecha de emisión: ${formattedDate}`,
    `Tema / Patrimonio: ${report.topic}`,
    `Base consultada: ${report.searchScopeLabel}`,
    '',
    'DIRIGIDO A:',
    `  ${report.recipientName}`,
    report.recipientRole ? `  ${report.recipientRole}` : '',
    report.recipientInstitution ? `  ${report.recipientInstitution}` : '',
    '',
    introNote ? `${introNote}\n` : '',
    report.title.toUpperCase(),
    '-'.repeat(60),
    '',
    report.narrative.replace(/^##\s+/gm, '\n').trim(),
    '',
    'BIBLIOGRAFÍA CONSULTADA',
    '-'.repeat(60),
    ...report.sources.map((s) => `[${s.citationNumber}] ${formatHeritageCitationLine(s)}`),
    '',
    report.signerNote ? report.signerNote : '',
    '—',
    institutionName,
    [institutionAddress, institutionPhone, institutionEmail].filter(Boolean).join(' · '),
    safePortalUrl ? `Portal institucional: ${safePortalUrl}` : '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  // Build HTML narrative blocks
  const narrativeBlocks = report.narrative
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const narrativeHtml = narrativeBlocks
    .map((block) => {
      if (block.startsWith('## ')) {
        const headingText = block.replace(/^##\s+/, '').trim();
        return `<h3 style="margin:24px 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.35;color:#0F2C59;border-bottom:1px solid #E2E8F0;padding-bottom:5px;">${escapeHtml(
          headingText
        )}</h3>`;
      }
      const linesHtml = block
        .split('\n')
        .map((line) => renderNarrativeParagraphToHtml(line))
        .join('<br/>');
      return `<p style="margin:0 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;line-height:1.72;color:#1F2937;text-align:justify;">${linesHtml}</p>`;
    })
    .join('');

  const bibliographyHtml = report.sources
    .map(
      (s) => `
      <tr>
        <td valign="top" style="padding:7px 10px 7px 0;font-family:'Courier New',monospace;font-size:12px;font-weight:700;color:#0F2C59;white-space:nowrap;">[${s.citationNumber}]</td>
        <td valign="top" style="padding:7px 0;font-family:Georgia,'Times New Roman',serif;font-size:13px;line-height:1.55;color:#334155;border-bottom:1px solid #E2E8F0;">${escapeHtml(
          formatHeritageCitationLine(s)
        )}</td>
      </tr>`
    )
    .join('');

  const htmlBody = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;color:#1A1A1A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:700px;background-color:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden;">
          <!-- Institutional Header -->
          <tr>
            <td style="background-color:#0F2C59;padding:26px 32px;border-bottom:4px solid #B48A3E;">
              <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:0.16em;text-transform:uppercase;color:#E6C98F;font-weight:700;">
                ${escapeHtml(institutionName)}
              </p>
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.3;color:#FFFFFF;font-weight:600;">
                Informe Patrimonial de Documentación Histórica
              </h1>
              <p style="margin:8px 0 0 0;font-family:'Courier New',monospace;font-size:12px;color:#CBD5E1;">
                Código: ${escapeHtml(report.reportCode)}${
                  report.officialReference
                    ? ` &nbsp;|&nbsp; Oficio: ${escapeHtml(report.officialReference)}`
                    : ''
                } &nbsp;|&nbsp; ${escapeHtml(formattedDate)}
              </p>
            </td>
          </tr>

          <!-- Formal Recipient Block -->
          <tr>
            <td style="padding:22px 32px 18px 32px;background-color:#F9F9F7;border-bottom:1px solid #E2E8F0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td valign="top" style="width:55%;padding-right:16px;">
                    <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#64748B;font-weight:700;">
                      Dirigido a
                    </p>
                    <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:700;color:#0F2C59;">
                      ${escapeHtml(report.recipientName)}
                    </p>
                    ${
                      report.recipientRole
                        ? `<p style="margin:2px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#334155;">${escapeHtml(
                            report.recipientRole
                          )}</p>`
                        : ''
                    }
                    ${
                      report.recipientInstitution
                        ? `<p style="margin:2px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#475569;">${escapeHtml(
                            report.recipientInstitution
                          )}</p>`
                        : ''
                    }
                  </td>
                  <td valign="top" style="width:45%;border-left:2px solid #B48A3E;padding-left:16px;">
                    <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:0.12em;text-transform:uppercase;color:#64748B;font-weight:700;">
                      Patrimonio / Tema
                    </p>
                    <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;color:#1E293B;">
                      ${escapeHtml(report.topic)}
                    </p>
                    <p style="margin:5px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#475569;">
                      Alcance: ${escapeHtml(report.searchScopeLabel)} (${report.sources.length} ${
                        report.sources.length === 1 ? 'fuente' : 'fuentes'
                      })
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Report Body -->
          <tr>
            <td style="padding:28px 32px 24px 32px;">
              ${
                introNote
                  ? `<div style="margin:0 0 20px 0;padding:12px 16px;background-color:#EFF6FF;border-left:3px solid #0F2C59;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#1E3A8A;">${escapeHtml(
                      introNote
                    ).replace(/\n/g, '<br/>')}</div>`
                  : ''
              }
              <h2 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:21px;line-height:1.3;color:#0F2C59;text-align:left;">
                ${escapeHtml(report.title)}
              </h2>
              ${narrativeHtml}
            </td>
          </tr>

          <!-- Bibliography Section -->
          <tr>
            <td style="padding:22px 32px 26px 32px;background-color:#F9F9F7;border-top:2px solid #B48A3E;">
              <h3 style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;color:#0F2C59;text-transform:uppercase;letter-spacing:0.06em;">
                Bibliografía y Fuentes Consultadas
              </h3>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${bibliographyHtml}
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px;background-color:#0F2C59;color:#E2E8F0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;">
              ${
                report.signerNote
                  ? `<p style="margin:0 0 8px 0;color:#E6C98F;font-style:italic;">${escapeHtml(
                      report.signerNote
                    )}</p>`
                  : ''
              }
              <p style="margin:0;color:#FFFFFF;font-weight:600;">${escapeHtml(institutionName)}</p>
              ${
                institutionAddress || institutionPhone || institutionEmail
                  ? `<p style="margin:2px 0 0 0;color:#CBD5E1;">${escapeHtml(
                      [institutionAddress, institutionPhone, institutionEmail]
                        .filter(Boolean)
                        .join(' · ')
                    )}</p>`
                  : ''
              }
              ${
                safePortalUrl
                  ? `<p style="margin:6px 0 0 0;"><a href="${escapeHtml(
                      safePortalUrl
                    )}" style="color:#E6C98F;text-decoration:underline;">Visitar portal institucional</a></p>`
                  : ''
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject,
    textBody: textHeaderLines,
    htmlBody,
  };
}
