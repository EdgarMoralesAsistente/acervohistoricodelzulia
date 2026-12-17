import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Save, X } from 'lucide-react';
import type {
  ExternalSheetSourceConfig,
  ScientificArticleRecord,
} from '../../types/archive';

interface AdminScientificArticleEditModalProps {
  record: ScientificArticleRecord | null;
  authToken: string;
  sourceId: string;
  onClose: () => void;
  onSaved: (
    updatedRecord: ScientificArticleRecord,
    updatedSource?: ExternalSheetSourceConfig,
    message?: string
  ) => void;
}

const PUBLICATION_TYPES = [
  'Revista Arbitrada',
  'Boletín Histórico',
  'Anuario Científico',
  'Revista Universitaria',
  'Cuaderno de Investigación',
  'Memoria / Actas de Congreso',
  'Otra Publicación Seriada',
];

const LANGUAGES = [
  'Español',
  'Inglés',
  'Bilingüe (Español / Inglés)',
  'Francés',
  'Portugués',
  'Otro',
];

interface EditFormState {
  publicationType: string;
  publicationName: string;
  publisherInstitution: string;
  issn: string;
  volume: string;
  issueNumber: string;
  publicationYear: string;
  publicationDate: string;
  articleTitle: string;
  authors: string;
  authorAffiliation: string;
  subjectArea: string;
  keywords: string;
  language: string;
  pages: string;
  doiOrCode: string;
  summary: string;
  abstractText: string;
  articleText: string;
  bibliography: string;
  imageUrl: string;
  articleUrl: string;
  cataloger: string;
  registrationDate: string;
}

function toEditFormState(record: ScientificArticleRecord): EditFormState {
  return {
    publicationType: record.publicationType || 'Revista Arbitrada',
    publicationName: record.publicationName || '',
    publisherInstitution: record.publisherInstitution || '',
    issn: record.issn || '',
    volume: record.volume || '',
    issueNumber: record.issueNumber || '',
    publicationYear: record.publicationYear || '',
    publicationDate: record.publicationDate || '',
    articleTitle: record.articleTitle || '',
    authors: record.authors || '',
    authorAffiliation: record.authorAffiliation || '',
    subjectArea: record.subjectArea || '',
    keywords: record.keywords || '',
    language: record.language || 'Español',
    pages: record.pages || '',
    doiOrCode: record.doiOrCode || '',
    summary: record.summary || '',
    abstractText: record.abstractText || '',
    articleText: record.articleText || '',
    bibliography: record.bibliography || '',
    imageUrl: record.imageUrl || '',
    articleUrl: record.articleUrl || '',
    cataloger: record.cataloger || '',
    registrationDate: record.registrationDate || '',
  };
}

export function AdminScientificArticleEditModal({
  record,
  authToken,
  sourceId,
  onClose,
  onSaved,
}: AdminScientificArticleEditModalProps) {
  const [form, setForm] = useState<EditFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (record) {
      setForm(toEditFormState(record));
      setError(null);
      setSaving(false);
    } else {
      setForm(null);
    }
  }, [record]);

  useEffect(() => {
    if (!record) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [record, saving, onClose]);

  if (!record || !form) return null;

  const updateField = <K extends keyof EditFormState>(key: K, value: EditFormState[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || saving) return;
    setError(null);

    if (!form.publicationName.trim()) {
      setError('Indique el «Nombre de la Publicación» antes de guardar.');
      return;
    }
    if (!form.articleTitle.trim()) {
      setError('Indique el «Título del Artículo» antes de guardar.');
      return;
    }
    if (!form.authors.trim()) {
      setError('Indique al menos un «Autor(es)» antes de guardar.');
      return;
    }

    const rowPayload = {
      publicationType: form.publicationType.trim() || 'Revista Arbitrada',
      publicationName: form.publicationName.trim(),
      publisherInstitution: form.publisherInstitution.trim(),
      issn: form.issn.trim(),
      volume: form.volume.trim(),
      issueNumber: form.issueNumber.trim(),
      publicationYear: form.publicationYear.trim(),
      publicationDate: form.publicationDate.trim(),
      articleTitle: form.articleTitle.trim(),
      authors: form.authors.trim(),
      authorAffiliation: form.authorAffiliation.trim(),
      subjectArea: form.subjectArea.trim(),
      keywords: form.keywords.trim(),
      summary: form.summary.trim(),
      abstractText: form.abstractText.trim(),
      articleText: form.articleText.trim(),
      pages: form.pages.trim(),
      doiOrCode: form.doiOrCode.trim(),
      bibliography: form.bibliography.trim(),
      language: form.language.trim() || 'Español',
      imageUrl: form.imageUrl.trim(),
      articleUrl: form.articleUrl.trim(),
      cataloger: form.cataloger.trim(),
      registrationDate: form.registrationDate.trim(),
    };

    setSaving(true);
    try {
      const res = await fetch('/api/admin/external-sheets/row', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sourceId,
          rowNumber: record.rowNumber,
          expectedTitle: record.articleTitle,
          row: rowPayload,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        updatedSource?: ExternalSheetSourceConfig;
      };

      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            data.message ||
            'No se pudieron guardar los cambios en Google Sheets.'
        );
        return;
      }

      onSaved(
        {
          ...record,
          ...rowPayload,
        },
        data.updatedSource,
        data.message
      );
    } catch {
      setError('Error de red al intentar actualizar el artículo en Google Sheets.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1A1A]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-scientific-article-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F9F9F7] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
              Editar Registro en Google Sheets ·{' '}
              <span className="font-mono tabular-nums text-[#0F2C59]">
                Fila {record.rowNumber}
              </span>
            </p>
            <h3
              id="edit-scientific-article-title"
              className="mt-0.5 font-serif text-lg sm:text-xl font-semibold text-[#1A1A1A] truncate"
            >
              {record.articleTitle || 'Editar Artículo Científico'}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Cerrar editor de artículo"
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-white rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-xs sm:text-sm text-[#991B1B] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Publicación Seriada */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F2C59]">
              Datos de la Publicación Seriada
            </h4>
            <div className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Tipo de Publicación <span className="text-[#991B1B]">*</span>
                </label>
                <select
                  value={form.publicationType}
                  onChange={(e) => updateField('publicationType', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                >
                  {PUBLICATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  {!PUBLICATION_TYPES.includes(form.publicationType) && form.publicationType && (
                    <option value={form.publicationType}>{form.publicationType}</option>
                  )}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Nombre de la Publicación <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  type="text"
                  value={form.publicationName}
                  onChange={(e) => updateField('publicationName', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  ISSN
                </label>
                <input
                  type="text"
                  value={form.issn}
                  onChange={(e) => updateField('issn', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Institución Editora / Editorial
                </label>
                <input
                  type="text"
                  value={form.publisherInstitution}
                  onChange={(e) => updateField('publisherInstitution', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Volumen
                </label>
                <input
                  type="text"
                  value={form.volume}
                  onChange={(e) => updateField('volume', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Número / Edición
                </label>
                <input
                  type="text"
                  value={form.issueNumber}
                  onChange={(e) => updateField('issueNumber', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Año
                </label>
                <input
                  type="text"
                  value={form.publicationYear}
                  onChange={(e) => updateField('publicationYear', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Fecha de Publicación
                </label>
                <input
                  type="text"
                  value={form.publicationDate}
                  onChange={(e) => updateField('publicationDate', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Catalogador
                </label>
                <input
                  type="text"
                  value={form.cataloger}
                  onChange={(e) => updateField('cataloger', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Fecha de Registro
                </label>
                <input
                  type="text"
                  value={form.registrationDate}
                  onChange={(e) => updateField('registrationDate', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:border-[#0F2C59]"
                />
              </div>
            </div>
          </section>

          {/* Datos del Artículo */}
          <section className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F2C59]">
              Contenido y Metadatos del Artículo
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Título del Artículo <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  type="text"
                  value={form.articleTitle}
                  onChange={(e) => updateField('articleTitle', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Idioma
                </label>
                <select
                  value={form.language}
                  onChange={(e) => updateField('language', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                  {!LANGUAGES.includes(form.language) && form.language && (
                    <option value={form.language}>{form.language}</option>
                  )}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Autor(es) <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  type="text"
                  value={form.authors}
                  onChange={(e) => updateField('authors', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Filiación / Institución del Autor
                </label>
                <input
                  type="text"
                  value={form.authorAffiliation}
                  onChange={(e) => updateField('authorAffiliation', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Área Temática / Disciplina
                </label>
                <input
                  type="text"
                  value={form.subjectArea}
                  onChange={(e) => updateField('subjectArea', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Páginas
                </label>
                <input
                  type="text"
                  value={form.pages}
                  onChange={(e) => updateField('pages', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  DOI / Código de Referencia
                </label>
                <input
                  type="text"
                  value={form.doiOrCode}
                  onChange={(e) => updateField('doiOrCode', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Palabras Clave
                </label>
                <input
                  type="text"
                  value={form.keywords}
                  onChange={(e) => updateField('keywords', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Resumen (Español)
                </label>
                <textarea
                  rows={3}
                  value={form.summary}
                  onChange={(e) => updateField('summary', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Abstract (Inglés / Idioma alterno)
                </label>
                <textarea
                  rows={3}
                  value={form.abstractText}
                  onChange={(e) => updateField('abstractText', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Artículo (Transcripción del texto — consultado en el Catálogo Público)
                </label>
                <textarea
                  rows={6}
                  value={form.articleText}
                  onChange={(e) => updateField('articleText', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  Bibliografía / Referencias Citadas
                </label>
                <textarea
                  rows={2}
                  value={form.bibliography}
                  onChange={(e) => updateField('bibliography', e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  URL de la Imagen
                </label>
                <input
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => updateField('imageUrl', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#4A5568] mb-1">
                  URL del Artículo Completo / PDF
                </label>
                <input
                  type="url"
                  value={form.articleUrl}
                  onChange={(e) => updateField('articleUrl', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:outline-none focus:bg-white focus:border-[#0F2C59]"
                />
              </div>
            </div>
          </section>

          <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] hover:text-[#0F2C59] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
              )}
              <span>{saving ? 'Guardando cambios...' : 'Guardar cambios en Google Sheets'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
