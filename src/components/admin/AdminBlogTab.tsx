import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  BlogArticleRecord,
  BlogPublishStatus,
  BlogSectionRecord,
  BlogSourceRecord,
  BulletinCategoryType,
} from '../../types/archive';

interface AdminBlogTabProps {
  blogPosts: BlogArticleRecord[];
  onCreatePost: (payload: Partial<BlogArticleRecord>) => Promise<void>;
  onUpdatePost: (id: string, payload: Partial<BlogArticleRecord>) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
}

const BLOG_CATEGORIES: BulletinCategoryType[] = [
  'Paleografía y Diplomática',
  'Cartografía y Economía',
  'Hemerografía',
  'Conservación Científica',
  'Historia Urbana',
];

const IMAGE_PRESETS = [
  {
    label: 'Actas manuscritas en cuna (1835)',
    url: '/src/assets/images/blog_actas_diputacion_1796151145677.jpg',
  },
  {
    label: 'Carta hidrográfica del Lago',
    url: '/src/assets/images/blog_cartografia_lago_1796151147410.jpg',
  },
  {
    label: 'Imprenta y tipos móviles',
    url: '/src/assets/images/blog_prensa_fonografo_1796151146981.jpg',
  },
  {
    label: 'Laboratorio de conservación',
    url: '/src/assets/images/blog_conservacion_papel_1796151146266.jpg',
  },
  {
    label: 'Gaceta Oficial del Estado Zulia',
    url: '/src/assets/images/featured_gaceta_zulia_1796148181577.jpg',
  },
];

function getBlogStatusClasses(status: BlogPublishStatus): string {
  switch (status) {
    case 'Publicado':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'En revisión':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Borrador':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
  }
}

interface EditorDraft {
  id?: string;
  title: string;
  subtitle: string;
  type: BulletinCategoryType;
  status: BlogPublishStatus;
  edition: string;
  date: string;
  doiOrFolio: string;
  readingTimeOrSchedule: string;
  authorName: string;
  authorRole: string;
  authorAffiliation: string;
  tagsText: string;
  featuredImage: string;
  featuredImageAlt: string;
  featuredImageCaption: string;
  summary: string;
  pullQuoteText: string;
  pullQuoteAttribution: string;
  relatedReferenceCode: string;
  isFeatured: boolean;
  sections: BlogSectionRecord[];
  sources: BlogSourceRecord[];
}

function createEmptyDraft(): EditorDraft {
  return {
    title: '',
    subtitle: '',
    type: 'Historia Urbana',
    status: 'Borrador',
    edition: 'Vol. VII · N.º 43',
    date: new Date().toLocaleDateString('es-VE', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    doiOrFolio: `AHEZ-BOL-${new Date().getFullYear()}-043-01`,
    readingTimeOrSchedule: '6 min de lectura',
    authorName: '',
    authorRole: 'Investigador Institucional',
    authorAffiliation: 'Acervo Histórico del Estado Zulia',
    tagsText: 'Maracaibo, Zulia, Archivo Histórico',
    featuredImage: IMAGE_PRESETS[0].url,
    featuredImageAlt: '',
    featuredImageCaption: '',
    summary: '',
    pullQuoteText: '',
    pullQuoteAttribution: '',
    relatedReferenceCode: '',
    isFeatured: false,
    sections: [
      {
        heading: '01. Introducción y contexto documental',
        paragraphs: [''],
      },
    ],
    sources: [
      {
        id: `src-${Date.now()}`,
        sourceType: 'Fuente primaria',
        citation: '',
        archiveCode: '',
      },
    ],
  };
}

function postToDraft(post: BlogArticleRecord): EditorDraft {
  return {
    id: post.id,
    title: post.title,
    subtitle: post.subtitle,
    type: post.type,
    status: post.status,
    edition: post.edition,
    date: post.date,
    doiOrFolio: post.doiOrFolio,
    readingTimeOrSchedule: post.readingTimeOrSchedule,
    authorName: post.author.name,
    authorRole: post.author.role,
    authorAffiliation: post.author.affiliation,
    tagsText: post.tags.join(', '),
    featuredImage: post.featuredImage,
    featuredImageAlt: post.featuredImageAlt,
    featuredImageCaption: post.featuredImageCaption,
    summary: post.summary,
    pullQuoteText: post.pullQuote?.text ?? '',
    pullQuoteAttribution: post.pullQuote?.attribution ?? '',
    relatedReferenceCode: post.relatedReferenceCode ?? '',
    isFeatured: post.isFeatured,
    sections:
      post.sections.length > 0
        ? post.sections.map((s) => ({ heading: s.heading, paragraphs: [...s.paragraphs] }))
        : [{ heading: '01. Desarrollo', paragraphs: [post.summary] }],
    sources: post.sources.map((s) => ({ ...s })),
  };
}

export function AdminBlogTab({
  blogPosts,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
}: AdminBlogTabProps) {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | BlogPublishStatus>('Todos');
  const [editingDraft, setEditingDraft] = useState<EditorDraft | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const filteredPosts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return blogPosts.filter((p) => {
      if (statusFilter !== 'Todos' && p.status !== statusFilter) return false;
      if (!q) return true;
      return [p.title, p.author.name, p.type, p.doiOrFolio, p.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [blogPosts, searchTerm, statusFilter]);

  const handleSaveDraft = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingDraft) return;
    setSaving(true);
    try {
      const payload: Partial<BlogArticleRecord> = {
        title: editingDraft.title,
        subtitle: editingDraft.subtitle,
        type: editingDraft.type,
        status: editingDraft.status,
        edition: editingDraft.edition,
        date: editingDraft.date,
        doiOrFolio: editingDraft.doiOrFolio,
        readingTimeOrSchedule: editingDraft.readingTimeOrSchedule,
        author: {
          name: editingDraft.authorName || 'Equipo Editorial AHEZ',
          role: editingDraft.authorRole,
          affiliation: editingDraft.authorAffiliation,
        },
        tags: editingDraft.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        featuredImage: editingDraft.featuredImage,
        featuredImageAlt: editingDraft.featuredImageAlt,
        featuredImageCaption: editingDraft.featuredImageCaption,
        summary: editingDraft.summary,
        pullQuote: editingDraft.pullQuoteText.trim()
          ? {
              text: editingDraft.pullQuoteText.trim(),
              attribution:
                editingDraft.pullQuoteAttribution.trim() || editingDraft.authorName,
            }
          : undefined,
        relatedReferenceCode: editingDraft.relatedReferenceCode.trim() || undefined,
        isFeatured: editingDraft.isFeatured,
        sections: editingDraft.sections
          .map((s) => ({
            heading: s.heading.trim(),
            paragraphs: s.paragraphs.map((p) => p.trim()).filter(Boolean),
          }))
          .filter((s) => s.heading && s.paragraphs.length > 0),
        sources: editingDraft.sources.filter((s) => s.citation.trim().length > 0),
      };

      if (editingDraft.id) {
        await onUpdatePost(editingDraft.id, payload);
      } else {
        await onCreatePost(payload);
      }
      setEditingDraft(null);
    } finally {
      setSaving(false);
    }
  };

  if (editingDraft) {
    return (
      <form
        onSubmit={handleSaveDraft}
        className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B48A3E]">
              Editor Científico del Boletín
            </p>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[#1A1A1A]">
              {editingDraft.id
                ? 'Editar artículo institucional'
                : 'Redactar nuevo artículo del Boletín'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditingDraft(null)}
              className="px-4 py-2 text-xs font-medium text-[#4A5568] bg-[#F9F9F7] border border-[#E2E8F0] rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar artículo'}
            </button>
          </div>
        </div>

        {/* Core Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Título del artículo *
            </label>
            <input
              type="text"
              required
              value={editingDraft.title}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, title: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Línea temática *
            </label>
            <select
              value={editingDraft.type}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  type: e.target.value as BulletinCategoryType,
                })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              {BLOG_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Estado editorial
            </label>
            <select
              value={editingDraft.status}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  status: e.target.value as BlogPublishStatus,
                })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              <option value="Publicado">Publicado</option>
              <option value="En revisión">En revisión</option>
              <option value="Borrador">Borrador</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Subtítulo o bajada editorial
            </label>
            <input
              type="text"
              value={editingDraft.subtitle}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, subtitle: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Edición
            </label>
            <input
              type="text"
              value={editingDraft.edition}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, edition: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Folio / Referencia AHEZ
            </label>
            <input
              type="text"
              value={editingDraft.doiOrFolio}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, doiOrFolio: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>

        {/* Author + Tags + Featured Image */}
        <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Autor principal *
            </label>
            <input
              type="text"
              required
              value={editingDraft.authorName}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorName: e.target.value })
              }
              placeholder="Ej. Dra. Mariela Quintero Vílchez"
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Cargo / Especialidad
            </label>
            <input
              type="text"
              value={editingDraft.authorRole}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorRole: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Afiliación institucional
            </label>
            <input
              type="text"
              value={editingDraft.authorAffiliation}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, authorAffiliation: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Etiquetas (separadas por coma)
            </label>
            <input
              type="text"
              value={editingDraft.tagsText}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, tagsText: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Signatura principal vinculada
            </label>
            <input
              type="text"
              value={editingDraft.relatedReferenceCode}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  relatedReferenceCode: e.target.value,
                })
              }
              placeholder="Ej. AHEZ-GOZ-1898-0514"
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Imagen destacada del archivo
            </label>
            <select
              value={editingDraft.featuredImage}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, featuredImage: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            >
              {IMAGE_PRESETS.map((img) => (
                <option key={img.url} value={img.url}>
                  {img.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Pie de figura (Fig.)
            </label>
            <input
              type="text"
              value={editingDraft.featuredImageCaption}
              onChange={(e) =>
                setEditingDraft({
                  ...editingDraft,
                  featuredImageCaption: e.target.value,
                })
              }
              placeholder="Fig. — Descripción archivística de la imagen destacada"
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>
        </div>

        {/* Summary & Featured Toggle */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#1A1A1A] mb-1">
              Resumen científico (Abstract) *
            </label>
            <textarea
              rows={3}
              required
              value={editingDraft.summary}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, summary: e.target.value })
              }
              className="w-full px-3.5 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#1A1A1A] cursor-pointer">
            <input
              type="checkbox"
              checked={editingDraft.isFeatured}
              onChange={(e) =>
                setEditingDraft({ ...editingDraft, isFeatured: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
            />
            <span>Marcar como artículo destacado en la portada del Boletín</span>
          </label>
        </div>

        {/* Sections */}
        <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
              Cuerpo del artículo (Secciones numeradas)
            </h3>
            <button
              type="button"
              onClick={() =>
                setEditingDraft({
                  ...editingDraft,
                  sections: [
                    ...editingDraft.sections,
                    {
                      heading: `0${editingDraft.sections.length + 1}. Nueva sección`,
                      paragraphs: [''],
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Añadir sección</span>
            </button>
          </div>

          <div className="space-y-3">
            {editingDraft.sections.map((sec, idx) => (
              <div
                key={idx}
                className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <input
                    type="text"
                    value={sec.heading}
                    onChange={(e) => {
                      const next = [...editingDraft.sections];
                      next[idx] = { ...sec, heading: e.target.value };
                      setEditingDraft({ ...editingDraft, sections: next });
                    }}
                    placeholder="Título de sección (ej. 01. Análisis diplomático)"
                    className="flex-1 px-3 py-1.5 text-sm font-medium bg-white border border-[#E2E8F0] rounded"
                  />
                  {editingDraft.sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDraft({
                          ...editingDraft,
                          sections: editingDraft.sections.filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <textarea
                  rows={4}
                  value={sec.paragraphs.join('\n\n')}
                  onChange={(e) => {
                    const next = [...editingDraft.sections];
                    next[idx] = {
                      ...sec,
                      paragraphs: e.target.value.split(/\n{2,}/),
                    };
                    setEditingDraft({ ...editingDraft, sections: next });
                  }}
                  placeholder="Redacte los párrafos de esta sección (separe párrafos con una línea en blanco)..."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-[#E2E8F0] rounded"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Sources */}
        <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
              Fuentes documentales y bibliografía citada
            </h3>
            <button
              type="button"
              onClick={() =>
                setEditingDraft({
                  ...editingDraft,
                  sources: [
                    ...editingDraft.sources,
                    {
                      id: `src-${Date.now()}`,
                      sourceType: 'Fuente primaria',
                      citation: '',
                      archiveCode: '',
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2C59] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Añadir fuente</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {editingDraft.sources.map((src, idx) => (
              <div
                key={src.id}
                className="p-3 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
              >
                <select
                  value={src.sourceType}
                  onChange={(e) => {
                    const next = [...editingDraft.sources];
                    next[idx] = {
                      ...src,
                      sourceType: e.target.value as BlogSourceRecord['sourceType'],
                    };
                    setEditingDraft({ ...editingDraft, sources: next });
                  }}
                  className="md:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                >
                  <option value="Fuente primaria">Fuente primaria</option>
                  <option value="Hemerografía">Hemerografía</option>
                  <option value="Bibliografía">Bibliografía</option>
                </select>
                <input
                  type="text"
                  value={src.citation}
                  onChange={(e) => {
                    const next = [...editingDraft.sources];
                    next[idx] = { ...src, citation: e.target.value };
                    setEditingDraft({ ...editingDraft, sources: next });
                  }}
                  placeholder="Cita archivística o bibliográfica completa..."
                  className="md:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded"
                />
                <input
                  type="text"
                  value={src.archiveCode ?? ''}
                  onChange={(e) => {
                    const next = [...editingDraft.sources];
                    next[idx] = { ...src, archiveCode: e.target.value };
                    setEditingDraft({ ...editingDraft, sources: next });
                  }}
                  placeholder="Signatura AHEZ"
                  className="md:col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E2E8F0] rounded"
                />
                <button
                  type="button"
                  onClick={() =>
                    setEditingDraft({
                      ...editingDraft,
                      sources: editingDraft.sources.filter((_, i) => i !== idx),
                    })
                  }
                  className="md:col-span-1 p-1.5 text-[#991B1B] justify-self-end cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-4 h-4 text-[#4A5568] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar artículo del Boletín, autor o etiqueta..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['Todos', 'Publicado', 'En revisión', 'Borrador'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#0F2C59] text-white'
                    : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditingDraft(createEmptyDraft())}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
          <span>Nuevo artículo del Boletín</span>
        </button>
      </div>

      {/* Articles Management Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                <th className="py-3 px-5">Artículo</th>
                <th className="py-3 px-4">Autor y Línea</th>
                <th className="py-3 px-3 text-right">Fuentes</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
              {filteredPosts.map((post) => (
                <tr key={post.id} className="hover:bg-[#F9F9F7]">
                  <td className="py-3 px-5 max-w-md">
                    <div className="flex items-start gap-3">
                      <img
                        src={post.featuredImage}
                        alt={post.featuredImageAlt}
                        className="w-14 h-10 object-cover rounded border border-[#E2E8F0] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-[11px] text-[#0F2C59]">
                          {post.doiOrFolio} · {post.edition}
                          {post.isFeatured ? ' · Destacado' : ''}
                        </p>
                        <p className="font-medium text-[#1A1A1A] line-clamp-1">
                          {post.title}
                        </p>
                        <p className="text-[11px] text-[#4A5568] truncate">
                          {post.tags.map((t) => `#${t}`).join(' · ')}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    <p className="font-medium text-[#1A1A1A]">{post.author.name}</p>
                    <p className="text-xs text-[#4A5568]">{post.type}</p>
                  </td>

                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {post.sources.length}
                  </td>

                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-block px-2.5 py-0.5 text-xs font-medium border rounded ${getBlogStatusClasses(
                        post.status
                      )}`}
                    >
                      {post.status}
                    </span>
                  </td>

                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        title={post.isFeatured ? 'Artículo destacado' : 'Destacar en portada'}
                        onClick={() =>
                          void onUpdatePost(post.id, { isFeatured: !post.isFeatured })
                        }
                        className={`p-1.5 rounded border cursor-pointer ${
                          post.isFeatured
                            ? 'text-[#B48A3E] border-[#B48A3E] bg-[#FFFBEB]'
                            : 'text-[#4A5568] border-[#E2E8F0] hover:border-[#0F2C59]'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        title={
                          post.status === 'Publicado'
                            ? 'Mover a borrador'
                            : 'Publicar en el Boletín'
                        }
                        onClick={() =>
                          void onUpdatePost(post.id, {
                            status: post.status === 'Publicado' ? 'Borrador' : 'Publicado',
                          })
                        }
                        className="p-1.5 rounded border border-[#E2E8F0] text-[#0F2C59] hover:border-[#0F2C59] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        title="Editar artículo"
                        onClick={() => setEditingDraft(postToDraft(post))}
                        className="p-1.5 rounded border border-[#E2E8F0] text-[#1A1A1A] hover:border-[#0F2C59] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        title="Eliminar artículo"
                        onClick={() => void onDeletePost(post.id)}
                        className="p-1.5 rounded border border-[#E2E8F0] text-[#991B1B] hover:border-[#991B1B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
