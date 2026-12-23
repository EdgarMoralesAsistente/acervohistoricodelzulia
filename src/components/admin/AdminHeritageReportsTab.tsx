import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FilePlus2,
  FileText,
  History,
  Loader2,
  Mail,
  MessageCircle,
  PencilLine,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  HeritageReportRecord,
  HeritageReportSource,
  HeritageReportStatus,
  InventoryRecord,
  PublicExternalGazetteSource,
  SystemGeneralConfig,
} from '../../types/archive';
import {
  buildHeritageWhatsAppUrl,
  formatHeritageCitationLine,
  generateHeritageReportPdf,
} from '../../utils/heritageReportPdf';
import {
  downloadGeneratedPdf,
  type GeneratedReportPdf,
} from '../../utils/reportPdf';
import { HeritageReportEmailModal } from './HeritageReportEmailModal';
import { ReportPdfPreviewModal } from './ReportPdfPreviewModal';

interface AdminHeritageReportsTabProps {
  authToken: string;
  inventory: InventoryRecord[];
  systemConfig: SystemGeneralConfig;
  heritageReports: HeritageReportRecord[];
  canCreateEdit: boolean;
  canApproveManage: boolean;
  canExportDelete: boolean;
  onGenerateNarrative: (payload: {
    topic: string;
    officialReference?: string;
    recipientName?: string;
    recipientRole?: string;
    recipientInstitution?: string;
    sources: HeritageReportSource[];
  }) => Promise<{ ok: boolean; title?: string; narrative?: string; error?: string }>;
  onSaveReport: (
    payload: {
      id?: string;
      status: HeritageReportStatus;
      officialReference?: string;
      recipientName: string;
      recipientRole?: string;
      recipientInstitution?: string;
      recipientEmail?: string;
      recipientPhone?: string;
      topic: string;
      searchScopeLabel: string;
      title: string;
      narrative: string;
      sources: HeritageReportSource[];
      signerNote?: string;
    }
  ) => Promise<{ ok: boolean; report?: HeritageReportRecord; message?: string; error?: string }>;
  onDeleteReport: (id: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onSendReportEmail: (
    id: string,
    payload: { recipientEmail: string; subject: string; introNote: string }
  ) => Promise<{ ok: boolean; report?: HeritageReportRecord; message: string }>;
}

type ModuleView = 'search' | 'editor' | 'history';
type EditorPane = 'write' | 'preview' | 'sources';

const DEFAULT_SUBFONDO = 'Biblioteca de Temas Zulianos';

function normalizeStr(raw?: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function mapInventoryToSource(
  rec: InventoryRecord,
  citationNumber: number
): HeritageReportSource {
  return {
    citationNumber,
    sourceId: rec.id,
    sourceType: 'inventario',
    title: rec.title,
    ...(rec.subtitle ? { subtitle: rec.subtitle } : {}),
    ...(rec.authors ? { authors: rec.authors } : {}),
    ...(rec.publicationDate ? { publicationDate: rec.publicationDate } : {}),
    ...(rec.publisher ? { publisher: rec.publisher } : {}),
    ...(rec.edition ? { edition: rec.edition } : {}),
    ...(rec.collection ? { collection: rec.collection } : {}),
    ...(rec.subFondo ? { subFondo: rec.subFondo } : {}),
    ...(rec.institution ? { institution: rec.institution } : {}),
    ...(rec.topographicSignature
      ? { topographicSignature: rec.topographicSignature }
      : {}),
    analyticalSummary: (rec.analyticalSummary || '').trim(),
  };
}

function getExternalRecordTitle(rec: ExternalGazetteRecord): string {
  if (rec.schemaType === 'scientific_articles') return rec.articleTitle || 'Artículo científico';
  if (rec.schemaType === 'decrees') {
    const label = rec.decreeNumber ? `Decreto N.º ${rec.decreeNumber}` : `Gaceta N.º ${rec.gazetteNumber}`;
    return `${label} (${rec.fechaYear || 's/f'})`;
  }
  if (rec.schemaType === 'naturalizations') {
    return `Naturalización: ${rec.personName || rec.expediente || rec.id}`;
  }
  return rec.title || 'Registro externo';
}

function getExternalRecordSummary(rec: ExternalGazetteRecord): string {
  if (rec.schemaType === 'scientific_articles') {
    return (rec.summary || rec.abstractText || '').trim();
  }
  if (rec.schemaType === 'decrees') {
    return (rec.sumario || '').trim();
  }
  if (rec.schemaType === 'naturalizations') {
    return `Expediente ${rec.expediente || 's/n'} de ${rec.personName || ''} (C.I. ${rec.cedula || 's/d'}), publicado en Gaceta ${rec.gazetteType || ''} N.º ${rec.gazetteNumber || ''} (${rec.gazetteDate || rec.gazetteYear || 's/f'}).`.trim();
  }
  return rec.fields
    .slice(0, 6)
    .map((f) => `${f.key}: ${f.value}`)
    .join('. ')
    .trim();
}

function mapExternalToSource(
  rec: ExternalGazetteRecord,
  citationNumber: number
): HeritageReportSource {
  if (rec.schemaType === 'scientific_articles') {
    return {
      citationNumber,
      sourceId: rec.id,
      sourceType: 'articulo',
      title: rec.articleTitle || 'Artículo científico',
      ...(rec.authors ? { authors: rec.authors } : {}),
      ...(rec.publicationDate || rec.publicationYear
        ? { publicationDate: rec.publicationDate || rec.publicationYear }
        : {}),
      ...(rec.publicationName || rec.publisherInstitution
        ? { publisher: rec.publicationName || rec.publisherInstitution }
        : {}),
      collection: rec.sourceName,
      subFondo: rec.subjectArea || 'Artículos Científicos',
      institution: rec.publisherInstitution || rec.sourceName,
      ...(rec.doiOrCode ? { topographicSignature: rec.doiOrCode } : {}),
      ...(rec.articleUrl ? { externalUrl: rec.articleUrl } : {}),
      analyticalSummary: (rec.summary || rec.abstractText || '').trim(),
    };
  }
  if (rec.schemaType === 'decrees') {
    return {
      citationNumber,
      sourceId: rec.id,
      sourceType: 'gaceta',
      title: getExternalRecordTitle(rec),
      ...(rec.ente ? { authors: rec.ente } : {}),
      publicationDate: [rec.dia, rec.mes, rec.fechaYear].filter(Boolean).join('/') || rec.fechaYear,
      publisher: `Gaceta ${rec.gazetteType || ''} N.º ${rec.gazetteNumber || ''}`.trim(),
      collection: rec.sourceName,
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      institution: rec.ente || rec.sourceName,
      ...(rec.decreeNumber ? { topographicSignature: `Decreto ${rec.decreeNumber}` } : {}),
      analyticalSummary: (rec.sumario || '').trim(),
    };
  }
  if (rec.schemaType === 'naturalizations') {
    return {
      citationNumber,
      sourceId: rec.id,
      sourceType: 'gaceta',
      title: getExternalRecordTitle(rec),
      publicationDate: rec.gazetteDate || rec.gazetteYear,
      publisher: `Gaceta ${rec.gazetteType || ''} N.º ${rec.gazetteNumber || ''}`.trim(),
      collection: rec.sourceName,
      subFondo: 'Hemeroteca y Gacetas Oficiales',
      ...(rec.expediente ? { topographicSignature: `Exp. ${rec.expediente}` } : {}),
      analyticalSummary: getExternalRecordSummary(rec),
    };
  }
  return {
    citationNumber,
    sourceId: rec.id,
    sourceType: 'gaceta',
    title: rec.title || 'Registro externo',
    ...(rec.subtitle ? { subtitle: rec.subtitle } : {}),
    ...(rec.date ? { publicationDate: rec.date } : {}),
    collection: rec.sourceName,
    subFondo: rec.sourceName,
    ...(rec.referenceCode ? { topographicSignature: rec.referenceCode } : {}),
    analyticalSummary: getExternalRecordSummary(rec),
  };
}

function getStatusClasses(status: HeritageReportStatus): string {
  switch (status) {
    case 'Enviado':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'Emitido':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Borrador':
    default:
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
  }
}

function renderNarrativeLineWithSuperscripts(text: string) {
  const parts = text.split(/(\[\d{1,3}\])/g);
  return parts.map((part, idx) => {
    if (/^\[\d{1,3}\]$/.test(part)) {
      return (
        <sup
          key={idx}
          className="ml-0.5 font-mono text-[10px] font-bold text-[#0F2C59] bg-[#EFF6FF] border border-[#BFDBFE] rounded px-1"
        >
          {part}
        </sup>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AdminHeritageReportsTab({
  authToken,
  inventory,
  systemConfig,
  heritageReports,
  canCreateEdit,
  canApproveManage,
  canExportDelete,
  onGenerateNarrative,
  onSaveReport,
  onDeleteReport,
  onSendReportEmail,
}: AdminHeritageReportsTabProps) {
  const [moduleView, setModuleView] = useState<ModuleView>('search');
  const [editorPane, setEditorPane] = useState<EditorPane>('write');

  // External configured sources from systemConfig
  const externalSources: PublicExternalGazetteSource[] = useMemo(() => {
    return (systemConfig.externalGazetteSources ?? [])
      .filter((s) => Boolean(s.sourceUrl?.trim()))
      .map((s) => ({
        id: s.id,
        name: s.name,
        schemaType: s.schemaType,
        sheetName: s.sheetName,
        institution: s.institution,
        enabledInPublicCatalog: s.enabledInPublicCatalog,
        configured: Boolean(s.sourceUrl?.trim()),
        description: s.description,
        lastRowCount: s.lastRowCount,
        lastStatus: s.lastStatus,
      }));
  }, [systemConfig.externalGazetteSources]);

  // Search state (defaults to Biblioteca de Temas Zulianos)
  const [searchQuery, setSearchQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  // 'btz' | 'inventory' | 'all' | external sourceId
  const [catalogScope, setCatalogScope] = useState<string>('btz');
  const [appliedScope, setAppliedScope] = useState<string>('btz');
  const [selectedInstitution, setSelectedInstitution] = useState<string>('Todas');
  const [selectedSubFondo, setSelectedSubFondo] = useState<string>(DEFAULT_SUBFONDO);
  const [selectedRecordType, setSelectedRecordType] = useState<string>('Todos');
  const [onlyWithSummary, setOnlyWithSummary] = useState<boolean>(false);

  // External facet filters
  const [gazetteTypeFilter, setGazetteTypeFilter] = useState<string>('');
  const [gazetteYearFilter, setGazetteYearFilter] = useState<string>('');
  const [articleTypeFilter, setArticleTypeFilter] = useState<string>('');
  const [articleYearFilter, setArticleYearFilter] = useState<string>('');
  const [externalPage, setExternalPage] = useState<number>(1);
  const [externalLoading, setExternalLoading] = useState<boolean>(false);
  const [externalError, setExternalError] = useState<string>('');
  const [externalResult, setExternalResult] =
    useState<ExternalGazetteSearchResponse | null>(null);

  // Animated progress bar (matching CatalogSearchSubpage)
  const [searchProgress, setSearchProgress] = useState<number>(0);
  const [showProgressBar, setShowProgressBar] = useState<boolean>(false);
  const [animatedDots, setAnimatedDots] = useState<string>('...');
  const wasLoadingRef = useRef<boolean>(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState<boolean>(false);

  // Pagination for inventory results
  const [invPage, setInvPage] = useState<number>(1);
  const INV_PAGE_SIZE = 18;

  // Selected sources for the dossier (map sourceId -> HeritageReportSource without final number)
  const [selectedSources, setSelectedSources] = useState<HeritageReportSource[]>([]);

  // Active report draft state
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [reportCode, setReportCode] = useState<string>('');
  const [reportStatus, setReportStatus] = useState<HeritageReportStatus>('Borrador');
  const [officialReference, setOfficialReference] = useState<string>('');
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientRole, setRecipientRole] = useState<string>('');
  const [recipientInstitution, setRecipientInstitution] = useState<string>('');
  const [recipientEmail, setRecipientEmail] = useState<string>('');
  const [recipientPhone, setRecipientPhone] = useState<string>('');
  const [topic, setTopic] = useState<string>('');
  const [reportTitle, setReportTitle] = useState<string>('');
  const [narrative, setNarrative] = useState<string>('');
  const [signerNote, setSignerNote] = useState<string>(
    'Emitido por la Dirección del Acervo Histórico del Estado Zulia · Maracaibo, Estado Zulia.'
  );

  // Async action states
  const [generating, setGenerating] = useState<boolean>(false);
  const [generationStage, setGenerationStage] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  // Modals
  const [previewPdf, setPreviewPdf] = useState<GeneratedReportPdf | null>(null);
  const [previewPdfTitle, setPreviewPdfTitle] = useState<string>('');
  const [emailModalReport, setEmailModalReport] = useState<HeritageReportRecord | null>(
    null
  );

  // History view state
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<
    'Todos' | HeritageReportStatus
  >('Todos');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Progress bar effect identical to CatalogSearchSubpage
  useEffect(() => {
    if (externalLoading) {
      wasLoadingRef.current = true;
      setShowProgressBar(true);
      setSearchProgress((prev) => (prev > 8 && prev < 95 ? prev : 8));

      const progressTimer = window.setInterval(() => {
        setSearchProgress((prev) => {
          if (prev >= 94) return 94;
          if (prev < 35) return Math.min(94, prev + 8);
          if (prev < 65) return Math.min(94, prev + 4.5);
          if (prev < 82) return Math.min(94, prev + 2.2);
          return Math.min(94, prev + 0.8);
        });
      }, 120);

      const dotsTimer = window.setInterval(() => {
        setAnimatedDots((prev) => (prev === '.' ? '..' : prev === '..' ? '...' : '.'));
      }, 340);

      return () => {
        window.clearInterval(progressTimer);
        window.clearInterval(dotsTimer);
      };
    }

    if (wasLoadingRef.current) {
      wasLoadingRef.current = false;
      setSearchProgress(100);
      const hideTimer = window.setTimeout(() => {
        setShowProgressBar(false);
        setSearchProgress(0);
      }, 360);
      return () => window.clearTimeout(hideTimer);
    }

    setShowProgressBar(false);
    setSearchProgress(0);
    return undefined;
  }, [externalLoading]);

  // Animated stage label during Gemini synthesis
  useEffect(() => {
    if (!generating) {
      setGenerationStage('');
      return undefined;
    }
    const stages = [
      'Analizando fichas y Resúmenes Analíticos seleccionados…',
      'Estructurando el relato histórico con rigor documental…',
      'Integrando citas numéricas [1], [2] y coherencia narrativa…',
      'Revisando redacción institucional y subtítulos editoriales…',
    ];
    let idx = 0;
    setGenerationStage(stages[0]);
    const timer = window.setInterval(() => {
      idx = (idx + 1) % stages.length;
      setGenerationStage(stages[idx]);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [generating]);

  const availableInstitutions = useMemo(() => {
    const set = new Set<string>();
    for (const r of inventory) {
      if (r.institution?.trim()) set.add(r.institution.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [inventory]);

  const availableSubFondos = useMemo(() => {
    const set = new Set<string>([DEFAULT_SUBFONDO]);
    for (const r of inventory) {
      if (r.subFondo?.trim()) set.add(r.subFondo.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [inventory]);

  const availableRecordTypes = useMemo(() => {
    const set = new Set<string>();
    for (const r of inventory) {
      if (r.recordClass?.trim()) set.add(r.recordClass.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [inventory]);

  const scopeLabel = useMemo(() => {
    if (appliedScope === 'btz') return DEFAULT_SUBFONDO;
    if (appliedScope === 'inventory') return 'Todo el Inventario Institucional';
    if (appliedScope === 'all') return 'Todos los acervos (Inventario + Bases externas)';
    const ext = externalSources.find((s) => s.id === appliedScope);
    return ext ? ext.name : DEFAULT_SUBFONDO;
  }, [appliedScope, externalSources]);

  const includesInventory =
    catalogScope === 'btz' || catalogScope === 'inventory' || catalogScope === 'all';
  const appliedIncludesInventory =
    appliedScope === 'btz' || appliedScope === 'inventory' || appliedScope === 'all';
  const includesExternal =
    (catalogScope === 'all' ||
      externalSources.some((s) => s.id === catalogScope)) &&
    externalSources.length > 0;
  const selectedExternalSource = externalSources.find((s) => s.id === catalogScope);
  const showGazetteFilters =
    includesExternal &&
    (selectedExternalSource
      ? selectedExternalSource.schemaType !== 'scientific_articles'
      : externalSources.some((s) => s.schemaType !== 'scientific_articles'));
  const showScientificFilters =
    includesExternal &&
    (selectedExternalSource
      ? selectedExternalSource.schemaType === 'scientific_articles'
      : externalSources.some((s) => s.schemaType === 'scientific_articles'));

  const filteredInventory = useMemo(() => {
    const qNorm = normalizeStr(appliedQuery);
    const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
    const targetSubFondo =
      appliedScope === 'btz' ? DEFAULT_SUBFONDO : selectedSubFondo;

    return inventory
      .filter((rec) => {
        if (selectedInstitution !== 'Todas' && rec.institution !== selectedInstitution) {
          return false;
        }
        if (targetSubFondo !== 'Todo') {
          const matchSub = normalizeStr(rec.subFondo) === normalizeStr(targetSubFondo);
          const matchCol = normalizeStr(rec.collection).includes(
            normalizeStr(targetSubFondo)
          );
          if (!matchSub && !matchCol) return false;
        }
        if (selectedRecordType !== 'Todos' && rec.recordClass !== selectedRecordType) {
          return false;
        }
        if (onlyWithSummary && !(rec.analyticalSummary || '').trim()) {
          return false;
        }
        if (tokens.length > 0) {
          const haystack = normalizeStr(
            [
              rec.title,
              rec.subtitle,
              rec.authors,
              rec.analyticalSummary,
              rec.collection,
              rec.subFondo,
              rec.publisher,
              rec.publicationDate,
              rec.topographicSignature,
              (rec.contentTags || []).join(' '),
            ].join(' ')
          );
          return tokens.every((tok) => haystack.includes(tok));
        }
        return true;
      })
      .sort((a, b) => {
        const aHas = (a.analyticalSummary || '').trim().length > 0 ? 1 : 0;
        const bHas = (b.analyticalSummary || '').trim().length > 0 ? 1 : 0;
        if (bHas !== aHas) return bHas - aHas;
        return a.title.localeCompare(b.title, 'es');
      });
  }, [
    inventory,
    appliedQuery,
    appliedScope,
    selectedInstitution,
    selectedSubFondo,
    selectedRecordType,
    onlyWithSummary,
  ]);

  const totalInvPages = Math.max(1, Math.ceil(filteredInventory.length / INV_PAGE_SIZE));
  const paginatedInventory = useMemo(() => {
    const start = (invPage - 1) * INV_PAGE_SIZE;
    return filteredInventory.slice(start, start + INV_PAGE_SIZE);
  }, [filteredInventory, invPage]);

  const fetchExternalSearch = async (targetScope: string, qText: string, pageNum: number) => {
    if (!authToken) return;
    const isExtScope =
      targetScope === 'all' || externalSources.some((s) => s.id === targetScope);
    if (!isExtScope || externalSources.length === 0) {
      setExternalResult(null);
      setExternalError('');
      return;
    }

    setExternalLoading(true);
    setExternalError('');
    try {
      const params = new URLSearchParams();
      params.set('q', qText.trim());
      params.set('page', String(pageNum));
      params.set('pageSize', '20');
      params.set('adminFullSearch', '1');
      if (targetScope !== 'all') {
        params.set('sourceId', targetScope);
      }
      if (gazetteTypeFilter) params.set('gazetteType', gazetteTypeFilter);
      if (gazetteYearFilter) params.set('year', gazetteYearFilter);
      if (articleTypeFilter) params.set('publicationType', articleTypeFilter);
      if (articleYearFilter && !gazetteYearFilter) params.set('year', articleYearFilter);

      const res = await fetch(`/api/admin/external-sheets/search?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setExternalError(
          errData.error || 'No se pudieron consultar las bases externas en este momento.'
        );
        return;
      }
      const data = (await res.json()) as ExternalGazetteSearchResponse;
      setExternalResult(data);
    } catch {
      setExternalError('Error de conexión al consultar las bases externas.');
    } finally {
      setExternalLoading(false);
    }
  };

  const handleScopeClick = (nextScope: string) => {
    setCatalogScope(nextScope);
    if (nextScope === 'btz') {
      setSelectedSubFondo(DEFAULT_SUBFONDO);
    } else if (nextScope === 'inventory' || nextScope === 'all') {
      setSelectedSubFondo('Todo');
    }
  };

  const handleExecuteSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAppliedQuery(searchQuery);
    setAppliedScope(catalogScope);
    setInvPage(1);
    setExternalPage(1);
    if (!topic.trim() && searchQuery.trim()) {
      setTopic(searchQuery.trim());
    }
    if (catalogScope === 'all' || externalSources.some((s) => s.id === catalogScope)) {
      void fetchExternalSearch(catalogScope, searchQuery, 1);
    } else {
      // Smooth quick visual feedback for local search
      setShowProgressBar(true);
      setSearchProgress(45);
      window.setTimeout(() => {
        setSearchProgress(100);
        window.setTimeout(() => {
          setShowProgressBar(false);
          setSearchProgress(0);
        }, 260);
      }, 140);
      setExternalResult(null);
      setExternalError('');
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setAppliedQuery('');
    setCatalogScope('btz');
    setAppliedScope('btz');
    setSelectedInstitution('Todas');
    setSelectedSubFondo(DEFAULT_SUBFONDO);
    setSelectedRecordType('Todos');
    setOnlyWithSummary(false);
    setGazetteTypeFilter('');
    setGazetteYearFilter('');
    setArticleTypeFilter('');
    setArticleYearFilter('');
    setExternalResult(null);
    setExternalError('');
    setInvPage(1);
    setExternalPage(1);
  };

  const selectedSourceIds = useMemo(
    () => new Set(selectedSources.map((s) => s.sourceId)),
    [selectedSources]
  );

  const reindexSources = (list: HeritageReportSource[]): HeritageReportSource[] =>
    list.map((s, idx) => ({ ...s, citationNumber: idx + 1 }));

  const toggleInventorySource = (rec: InventoryRecord) => {
    setSelectedSources((prev) => {
      if (prev.some((s) => s.sourceId === rec.id)) {
        return reindexSources(prev.filter((s) => s.sourceId !== rec.id));
      }
      return reindexSources([...prev, mapInventoryToSource(rec, prev.length + 1)]);
    });
  };

  const toggleExternalSource = (rec: ExternalGazetteRecord) => {
    setSelectedSources((prev) => {
      if (prev.some((s) => s.sourceId === rec.id)) {
        return reindexSources(prev.filter((s) => s.sourceId !== rec.id));
      }
      return reindexSources([...prev, mapExternalToSource(rec, prev.length + 1)]);
    });
  };

  const selectVisibleWithSummary = () => {
    setSelectedSources((prev) => {
      const existingIds = new Set(prev.map((s) => s.sourceId));
      const additions: HeritageReportSource[] = [];
      for (const rec of paginatedInventory) {
        if ((rec.analyticalSummary || '').trim() && !existingIds.has(rec.id)) {
          existingIds.add(rec.id);
          additions.push(mapInventoryToSource(rec, 0));
        }
      }
      if (externalResult?.records) {
        for (const ext of externalResult.records) {
          if (getExternalRecordSummary(ext) && !existingIds.has(ext.id)) {
            existingIds.add(ext.id);
            additions.push(mapExternalToSource(ext, 0));
          }
        }
      }
      return reindexSources([...prev, ...additions].slice(0, 40));
    });
  };

  const selectedWithSummaryCount = useMemo(
    () => selectedSources.filter((s) => s.analyticalSummary.trim().length > 0).length,
    [selectedSources]
  );

  const buildCurrentDraftRecord = (
    override?: Partial<HeritageReportRecord>
  ): HeritageReportRecord => {
    const nowIso = new Date().toISOString();
    return {
      id: editingReportId || 'preview-draft',
      reportCode:
        reportCode ||
        `INF-PAT-${new Date().getFullYear()}-${String(heritageReports.length + 1).padStart(
          3,
          '0'
        )}`,
      status: reportStatus,
      ...(officialReference.trim()
        ? { officialReference: officialReference.trim() }
        : {}),
      recipientName: recipientName.trim() || 'Autoridad / Funcionario Solicitante',
      ...(recipientRole.trim() ? { recipientRole: recipientRole.trim() } : {}),
      ...(recipientInstitution.trim()
        ? { recipientInstitution: recipientInstitution.trim() }
        : {}),
      ...(recipientEmail.trim() ? { recipientEmail: recipientEmail.trim() } : {}),
      ...(recipientPhone.trim() ? { recipientPhone: recipientPhone.trim() } : {}),
      topic: topic.trim() || appliedQuery.trim() || 'Patrimonio zuliano',
      searchScopeLabel: scopeLabel,
      title:
        reportTitle.trim() ||
        `Informe Patrimonial: ${topic.trim() || appliedQuery.trim() || 'Consulta documental'}`,
      narrative: narrative.trim(),
      sources: reindexSources(selectedSources),
      ...(signerNote.trim() ? { signerNote: signerNote.trim() } : {}),
      createdBy: 'Personal autorizado',
      createdAt: nowIso,
      updatedAt: nowIso,
      ...override,
    };
  };

  const handleGenerateClick = async () => {
    setActionFeedback(null);
    const effectiveTopic = (topic || appliedQuery || searchQuery).trim();
    if (!effectiveTopic) {
      setActionFeedback({
        type: 'error',
        text: 'Indique el tema o patrimonio sobre el cual desea redactar el informe.',
      });
      return;
    }
    if (selectedSources.length === 0) {
      setActionFeedback({
        type: 'error',
        text: 'Seleccione al menos una fuente documental en el Buscador antes de redactar el informe.',
      });
      return;
    }

    if (!topic.trim()) setTopic(effectiveTopic);
    setGenerating(true);
    try {
      const result = await onGenerateNarrative({
        topic: effectiveTopic,
        officialReference: officialReference.trim() || undefined,
        recipientName: recipientName.trim() || undefined,
        recipientRole: recipientRole.trim() || undefined,
        recipientInstitution: recipientInstitution.trim() || undefined,
        sources: reindexSources(selectedSources),
      });
      if (!result.ok || !result.narrative) {
        setActionFeedback({
          type: 'error',
          text:
            result.error || 'No se pudo generar la narración histórica. Intente nuevamente.',
        });
        return;
      }
      setReportTitle(result.title || `Informe Patrimonial: ${effectiveTopic}`);
      setNarrative(result.narrative);
      setEditorPane('write');
      setActionFeedback({
        type: 'ok',
        text: 'Narración histórica generada exitosamente con citas numéricas. Puede editarla antes de guardar, descargar PDF o enviar.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraft = async (
    targetStatus: HeritageReportStatus = reportStatus
  ): Promise<HeritageReportRecord | null> => {
    setActionFeedback(null);
    const effectiveTopic = (topic || appliedQuery || searchQuery).trim();
    if (!effectiveTopic || !reportTitle.trim() || !narrative.trim()) {
      setActionFeedback({
        type: 'error',
        text: 'Complete el tema, el título y la narración antes de guardar el informe.',
      });
      return null;
    }

    setSaving(true);
    try {
      const res = await onSaveReport({
        ...(editingReportId ? { id: editingReportId } : {}),
        status: targetStatus,
        officialReference: officialReference.trim() || undefined,
        recipientName: recipientName.trim() || 'Autoridad / Funcionario Solicitante',
        recipientRole: recipientRole.trim() || undefined,
        recipientInstitution: recipientInstitution.trim() || undefined,
        recipientEmail: recipientEmail.trim() || undefined,
        recipientPhone: recipientPhone.trim() || undefined,
        topic: effectiveTopic,
        searchScopeLabel: scopeLabel,
        title: reportTitle.trim(),
        narrative: narrative.trim(),
        sources: reindexSources(selectedSources),
        signerNote: signerNote.trim() || undefined,
      });
      if (!res.ok || !res.report) {
        setActionFeedback({
          type: 'error',
          text: res.error || 'No se pudo guardar el informe en el historial.',
        });
        return null;
      }
      setEditingReportId(res.report.id);
      setReportCode(res.report.reportCode);
      setReportStatus(res.report.status);
      setActionFeedback({
        type: 'ok',
        text:
          res.message ||
          `Informe ${res.report.reportCode} guardado y respaldado correctamente.`,
      });
      return res.report;
    } finally {
      setSaving(false);
    }
  };

  const openPdfPreview = (record: HeritageReportRecord) => {
    if (!record.narrative.trim()) {
      setActionFeedback({
        type: 'error',
        text: 'Redacte o genere primero la narración del informe para previsualizar el PDF.',
      });
      return;
    }
    const generated = generateHeritageReportPdf({
      report: record,
      institutionName:
        systemConfig.institutionName || 'Acervo Histórico del Estado Zulia',
      institutionSubtitle: systemConfig.subtitle,
      institutionAddress: systemConfig.address,
      institutionEmail: systemConfig.email,
      institutionPhone: systemConfig.phone,
    });
    setPreviewPdf(generated);
    setPreviewPdfTitle(record.title);
  };

  const handleDownloadPdfDirect = (record: HeritageReportRecord) => {
    if (!record.narrative.trim()) {
      setActionFeedback({
        type: 'error',
        text: 'Redacte o genere primero la narración del informe antes de descargar el PDF.',
      });
      return;
    }
    const generated = generateHeritageReportPdf({
      report: record,
      institutionName:
        systemConfig.institutionName || 'Acervo Histórico del Estado Zulia',
      institutionSubtitle: systemConfig.subtitle,
      institutionAddress: systemConfig.address,
      institutionEmail: systemConfig.email,
      institutionPhone: systemConfig.phone,
    });
    downloadGeneratedPdf(generated);
  };

  const handlePrepareEmailSend = async () => {
    setActionFeedback(null);
    if (!narrative.trim() || !reportTitle.trim()) {
      setActionFeedback({
        type: 'error',
        text: 'Redacte o genere primero el informe antes de enviarlo por correo.',
      });
      return;
    }
    // Ensure saved so history & Google Sheets track the dispatch
    const saved = await handleSaveDraft(
      reportStatus === 'Enviado' ? 'Enviado' : 'Emitido'
    );
    if (saved) {
      setEmailModalReport(saved);
    }
  };

  const handleNewBlankReport = () => {
    setEditingReportId(null);
    setReportCode('');
    setReportStatus('Borrador');
    setOfficialReference('');
    setRecipientName('');
    setRecipientRole('');
    setRecipientInstitution('');
    setRecipientEmail('');
    setRecipientPhone('');
    setTopic(searchQuery.trim());
    setReportTitle('');
    setNarrative('');
    setSelectedSources([]);
    setActionFeedback(null);
    setModuleView('search');
  };

  const handleLoadReportIntoEditor = (rep: HeritageReportRecord) => {
    setEditingReportId(rep.id);
    setReportCode(rep.reportCode);
    setReportStatus(rep.status);
    setOfficialReference(rep.officialReference || '');
    setRecipientName(rep.recipientName || '');
    setRecipientRole(rep.recipientRole || '');
    setRecipientInstitution(rep.recipientInstitution || '');
    setRecipientEmail(rep.recipientEmail || '');
    setRecipientPhone(rep.recipientPhone || '');
    setTopic(rep.topic || '');
    setReportTitle(rep.title || '');
    setNarrative(rep.narrative || '');
    setSignerNote(
      rep.signerNote ||
        'Emitido por la Dirección del Acervo Histórico del Estado Zulia · Maracaibo, Estado Zulia.'
    );
    setSelectedSources(reindexSources(rep.sources || []));
    setActionFeedback(null);
    setEditorPane('preview');
    setModuleView('editor');
  };

  const filteredHistory = useMemo(() => {
    const qNorm = normalizeStr(historySearch);
    return heritageReports.filter((r) => {
      if (historyStatusFilter !== 'Todos' && r.status !== historyStatusFilter) {
        return false;
      }
      if (!qNorm) return true;
      return normalizeStr(
        [
          r.reportCode,
          r.officialReference,
          r.title,
          r.topic,
          r.recipientName,
          r.recipientInstitution,
        ].join(' ')
      ).includes(qNorm);
    });
  }, [heritageReports, historySearch, historyStatusFilter]);

  const activeFacetCount =
    (catalogScope !== 'btz' ? 1 : 0) +
    (selectedInstitution !== 'Todas' ? 1 : 0) +
    (selectedSubFondo !== DEFAULT_SUBFONDO && catalogScope !== 'btz' ? 1 : 0) +
    (selectedRecordType !== 'Todos' ? 1 : 0) +
    (onlyWithSummary ? 1 : 0) +
    (gazetteTypeFilter ? 1 : 0) +
    (gazetteYearFilter ? 1 : 0) +
    (articleTypeFilter ? 1 : 0) +
    (articleYearFilter ? 1 : 0);

  const draftPreviewRecord = buildCurrentDraftRecord();
  const narrativeWordCount = useMemo(
    () =>
      narrative
        .replace(/^##\s+/gm, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length,
    [narrative]
  );

  return (
    <div className="space-y-6">
      {/* Top workspace navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-1.5 inline-flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setModuleView('search')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
              moduleView === 'search'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>1. Buscador Documental</span>
          </button>

          <button
            type="button"
            onClick={() => setModuleView('editor')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
              moduleView === 'editor'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <PencilLine className="w-4 h-4" aria-hidden="true" />
            <span>2. Redactor y Salida PDF</span>
            {selectedSources.length > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-mono rounded-full ${
                  moduleView === 'editor'
                    ? 'bg-[#B48A3E] text-white'
                    : 'bg-[#EFF6FF] text-[#0F2C59]'
                }`}
              >
                {selectedSources.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setModuleView('history')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors cursor-pointer ${
              moduleView === 'history'
                ? 'bg-[#0F2C59] text-white'
                : 'text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7]'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>3. Historial</span>
            <span
              className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-mono rounded-full ${
                moduleView === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F1F5F9] text-[#4A5568]'
              }`}
            >
              {heritageReports.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewBlankReport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
          <span>Nuevo informe</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {actionFeedback && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 text-xs sm:text-sm rounded-lg border ${
            actionFeedback.type === 'ok'
              ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
              : 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]'
          }`}
        >
          <div className="flex items-start gap-2">
            {actionFeedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{actionFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Cerrar aviso"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 1: BUSCADOR DOCUMENTAL (Identical UX to Catalogo Digital)    */}
      {/* ================================================================= */}
      {moduleView === 'search' && (
        <div className="space-y-5">
          {/* Search & Filters Card */}
          <form
            onSubmit={handleExecuteSearch}
            className="bg-white border border-[#E2E8F0] rounded-lg p-5 sm:p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                  Búsqueda para Informe Patrimonial
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                  Inicia por defecto en la{' '}
                  <strong className="text-[#0F2C59]">Biblioteca de Temas Zulianos</strong>.
                  Puede ampliar la consulta a otros fondos o bases externas y seleccionar las
                  fichas que alimentarán la narración histórica.
                </p>
              </div>
              {activeFacetCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Limpiar filtros ({activeFacetCount})</span>
                </button>
              )}
            </div>

            {/* Search Input Bar matching CatalogSearchSubpage */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Escriba nombre del patrimonio, monumento, personaje, título o tema..."
                  className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm bg-[#F9F9F7] border border-[#CBD5E1] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Borrar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#1A1A1A] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                aria-label="Ejecutar búsqueda"
                title="Buscar"
                className="inline-flex items-center justify-center w-11 h-11 bg-[#0F2C59] hover:bg-[#0B2246] text-white rounded-md transition-colors shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setShowFiltersMobile((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center w-11 h-11 bg-[#F9F9F7] border border-[#CBD5E1] text-[#0F2C59] rounded-md shrink-0 cursor-pointer"
                aria-label="Mostrar u ocultar filtros"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Animated Progress Bar (CatalogSearchSubpage behavior) */}
            {showProgressBar && (
              <div className="mt-4" role="status" aria-live="polite">
                <div className="flex items-center justify-between text-xs text-[#4A5568] mb-1.5">
                  <span className="font-medium text-[#0F2C59]">
                    Consultando bases documentales{animatedDots}
                  </span>
                  <span className="font-mono tabular-nums">{Math.round(searchProgress)}%</span>
                </div>
                <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#0F2C59] via-[#1E4B8F] to-[#B48A3E] transition-all duration-150"
                    style={{ width: `${searchProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Scope Selector */}
            <div
              className={`${
                showFiltersMobile ? 'block' : 'hidden lg:block'
              } mt-5 pt-4 border-t border-[#E2E8F0] space-y-4`}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5568] mb-2">
                  Alcance de búsqueda / Base de datos
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleScopeClick('btz')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      catalogScope === 'btz'
                        ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40'
                    }`}
                  >
                    Biblioteca de Temas Zulianos (Por defecto)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScopeClick('inventory')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      catalogScope === 'inventory'
                        ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                        : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40'
                    }`}
                  >
                    Todo el Inventario
                  </button>
                  {externalSources.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleScopeClick('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        catalogScope === 'all'
                          ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                          : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40'
                      }`}
                    >
                      Todos los acervos (+ externas)
                    </button>
                  )}
                  {externalSources.map((src) => {
                    const isActive = catalogScope === src.id;
                    const IconComp =
                      src.schemaType === 'scientific_articles' ? BookOpen : ScrollText;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => handleScopeClick(src.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#0F2C59] text-white border border-[#0F2C59]'
                            : 'bg-[#F9F9F7] text-[#4A5568] border border-[#E2E8F0] hover:border-[#0F2C59]/40'
                        }`}
                      >
                        <IconComp
                          className={`w-3.5 h-3.5 ${
                            isActive ? 'text-[#E6C98F]' : 'text-[#B48A3E]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{src.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Facet Filters */}
              {includesInventory && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#E2E8F0]/70">
                  <div>
                    <label
                      htmlFor="hrep-filter-inst"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                    >
                      Institución
                    </label>
                    <select
                      id="hrep-filter-inst"
                      value={selectedInstitution}
                      onChange={(e) => {
                        setSelectedInstitution(e.target.value);
                        setInvPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                    >
                      <option value="Todas">Todas</option>
                      {availableInstitutions.map((inst) => (
                        <option key={inst} value={inst}>
                          {inst}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="hrep-filter-subfondo"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                    >
                      Sub-fondo
                    </label>
                    <select
                      id="hrep-filter-subfondo"
                      value={catalogScope === 'btz' ? DEFAULT_SUBFONDO : selectedSubFondo}
                      disabled={catalogScope === 'btz'}
                      onChange={(e) => {
                        setSelectedSubFondo(e.target.value);
                        setInvPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] disabled:opacity-70"
                    >
                      <option value="Todo">Todo</option>
                      {availableSubFondos.map((sf) => (
                        <option key={sf} value={sf}>
                          {sf}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="hrep-filter-type"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                    >
                      Tipo de registro
                    </label>
                    <select
                      id="hrep-filter-type"
                      value={selectedRecordType}
                      onChange={(e) => {
                        setSelectedRecordType(e.target.value);
                        setInvPage(1);
                      }}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A]"
                    >
                      <option value="Todos">Todos</option>
                      {availableRecordTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <label className="w-full flex items-center gap-2 px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyWithSummary}
                        onChange={(e) => {
                          setOnlyWithSummary(e.target.checked);
                          setInvPage(1);
                        }}
                        className="h-4 w-4 rounded border-[#CBD5E1] text-[#0F2C59]"
                      />
                      <span>Solo con Resumen Analítico</span>
                    </label>
                  </div>
                </div>
              )}

              {(showGazetteFilters || showScientificFilters) && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#E2E8F0]/70">
                  {showGazetteFilters && (
                    <>
                      <div>
                        <label
                          htmlFor="hrep-filter-gaz-type"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                        >
                          Tipo de Gaceta
                        </label>
                        <select
                          id="hrep-filter-gaz-type"
                          value={gazetteTypeFilter}
                          onChange={(e) => setGazetteTypeFilter(e.target.value)}
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        >
                          <option value="">Todas</option>
                          <option value="Ordinaria">Ordinaria</option>
                          <option value="Extraordinaria">Extraordinaria</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="hrep-filter-gaz-year"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                        >
                          Año (Gacetas)
                        </label>
                        <input
                          id="hrep-filter-gaz-year"
                          type="text"
                          value={gazetteYearFilter}
                          onChange={(e) => setGazetteYearFilter(e.target.value)}
                          placeholder="Ej. 1936"
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        />
                      </div>
                    </>
                  )}
                  {showScientificFilters && (
                    <>
                      <div>
                        <label
                          htmlFor="hrep-filter-art-type"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                        >
                          Tipo publicación científica
                        </label>
                        <input
                          id="hrep-filter-art-type"
                          type="text"
                          value={articleTypeFilter}
                          onChange={(e) => setArticleTypeFilter(e.target.value)}
                          placeholder="Revista, Boletín..."
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="hrep-filter-art-year"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-[#4A5568] mb-1"
                        >
                          Año (Artículos)
                        </label>
                        <input
                          id="hrep-filter-art-year"
                          type="text"
                          value={articleYearFilter}
                          onChange={(e) => setArticleYearFilter(e.target.value)}
                          placeholder="Ej. 2019"
                          className="w-full px-3 py-2 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </form>

          {/* Selection Action Bar */}
          <div className="bg-[#0F2C59] text-white border border-[#0F2C59] rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-medium">
                <span className="font-mono text-[#E6C98F] font-bold">
                  {selectedSources.length}
                </span>{' '}
                {selectedSources.length === 1
                  ? 'fuente seleccionada'
                  : 'fuentes seleccionadas'}{' '}
                <span className="text-white/75 text-xs">
                  ({selectedWithSummaryCount} con Resumen Analítico)
                </span>
              </p>
              <p className="text-[11px] text-white/75">
                Alcance activo: {scopeLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectVisibleWithSummary}
                className="px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 border border-white/25 rounded-md cursor-pointer"
              >
                Añadir visibles con resumen
              </button>
              {selectedSources.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSources([])}
                  className="px-3 py-1.5 text-xs font-medium text-white/80 hover:text-white cursor-pointer"
                >
                  Limpiar selección
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!topic.trim() && appliedQuery.trim()) setTopic(appliedQuery.trim());
                  setModuleView('editor');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#0F2C59] bg-[#E6C98F] hover:bg-[#DFBE78] rounded-md transition-colors cursor-pointer"
              >
                <span>Preparar informe</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Inventory Results */}
          {appliedIncludesInventory && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Registros del Inventario ({filteredInventory.length})
                </h3>
                <p className="text-xs text-[#4A5568]">
                  Página <span className="font-mono">{invPage}</span> de{' '}
                  <span className="font-mono">{totalInvPages}</span>
                </p>
              </div>

              {paginatedInventory.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center text-sm text-[#4A5568]">
                  No se encontraron registros con los filtros actuales. Pruebe otra palabra
                  clave o amplíe el alcance a «Todo el Inventario».
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {paginatedInventory.map((rec) => {
                    const isSelected = selectedSourceIds.has(rec.id);
                    const hasSummary = Boolean((rec.analyticalSummary || '').trim());
                    return (
                      <div
                        key={rec.id}
                        onClick={() => toggleInventorySource(rec)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleInventorySource(rec);
                          }
                        }}
                        className={`text-left bg-white border rounded-lg p-4 flex flex-col gap-2.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#0F2C59] ring-2 ring-[#0F2C59]/15 bg-[#F8FAFC]'
                            : 'border-[#E2E8F0] hover:border-[#0F2C59]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border ${
                              hasSummary
                                ? 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]'
                                : 'text-[#64748B] bg-[#F1F5F9] border-[#CBD5E1]'
                            }`}
                          >
                            {hasSummary ? 'Con Resumen Analítico' : 'Sin Resumen Analítico'}
                          </span>
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                                : 'bg-white border-[#CBD5E1]'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          </span>
                        </div>

                        <div>
                          <h4 className="font-serif text-sm font-semibold text-[#0F2C59] leading-snug line-clamp-2">
                            {rec.title}
                          </h4>
                          <p className="mt-1 text-xs text-[#4A5568] line-clamp-1">
                            {rec.authors || 'Autor no especificado'}
                            {rec.publicationDate ? ` · ${rec.publicationDate}` : ''}
                          </p>
                        </div>

                        <p className="text-xs text-[#334155] leading-relaxed line-clamp-4 flex-1">
                          {hasSummary
                            ? rec.analyticalSummary
                            : 'Esta ficha no tiene Resumen Analítico cargado. Puede incluirse solo como referencia bibliográfica básica.'}
                        </p>

                        <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                          <span className="truncate max-w-[65%]">{rec.subFondo || rec.collection}</span>
                          {rec.topographicSignature && (
                            <span className="font-mono text-[#0F2C59]">
                              {rec.topographicSignature}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {totalInvPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={invPage <= 1}
                    onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Anterior</span>
                  </button>
                  <span className="text-xs font-mono text-[#4A5568]">
                    {invPage} / {totalInvPages}
                  </span>
                  <button
                    type="button"
                    disabled={invPage >= totalInvPages}
                    onClick={() => setInvPage((p) => Math.min(totalInvPages, p + 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* External Sources Results */}
          {externalError && (
            <div className="px-4 py-3 text-xs sm:text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
              {externalError}
            </div>
          )}

          {externalResult && (
            <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Bases Externas ({externalResult.totalMatched})
                </h3>
                <p className="text-xs text-[#4A5568]">
                  Página <span className="font-mono">{externalPage}</span>
                </p>
              </div>
              {externalResult.records.length === 0 ? (
                <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 text-center text-sm text-[#4A5568]">
                  Sin coincidencias en las bases externas para esta búsqueda.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {externalResult.records.map((ext) => {
                    const isSelected = selectedSourceIds.has(ext.id);
                    const extSummary = getExternalRecordSummary(ext);
                    return (
                      <div
                        key={ext.id}
                        onClick={() => toggleExternalSource(ext)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleExternalSource(ext);
                          }
                        }}
                        className={`text-left bg-white border rounded-lg p-4 flex flex-col gap-2 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#0F2C59] ring-2 ring-[#0F2C59]/15 bg-[#F8FAFC]'
                            : 'border-[#E2E8F0] hover:border-[#0F2C59]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]">
                            {ext.sourceName}
                          </span>
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#0F2C59] border-[#0F2C59] text-white'
                                : 'bg-white border-[#CBD5E1]'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          </span>
                        </div>
                        <h4 className="font-serif text-sm font-semibold text-[#0F2C59] leading-snug line-clamp-2">
                          {getExternalRecordTitle(ext)}
                        </h4>
                        <p className="text-xs text-[#334155] leading-relaxed line-clamp-4 flex-1">
                          {extSummary || 'Sin resumen registrado.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {(externalPage > 1 || externalResult.hasMore) && (
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={externalPage <= 1 || externalLoading}
                    onClick={() => {
                      const next = Math.max(1, externalPage - 1);
                      setExternalPage(next);
                      void fetchExternalSearch(appliedScope, appliedQuery, next);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={!externalResult.hasMore || externalLoading}
                    onClick={() => {
                      const next = externalPage + 1;
                      setExternalPage(next);
                      void fetchExternalSearch(appliedScope, appliedQuery, next);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E8F0] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <span>Siguiente</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: REDACTOR, ENCABEZADO OFICIAL, VISTA PREVIA Y SALIDA PDF   */}
      {/* ================================================================= */}
      {moduleView === 'editor' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Formal Recipient Header & Actions */}
          <div className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  Encabezado Oficial
                </p>
                <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                  Datos del Oficio y Solicitante
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 text-[11px] font-medium border rounded ${getStatusClasses(
                  reportStatus
                )}`}
              >
                {reportStatus}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="hrep-topic"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Patrimonio o tema solicitado *
                </label>
                <input
                  id="hrep-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Ej. Teatro Baralt, Basílica de Chiquinquirá..."
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="hrep-code"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    Código interno
                  </label>
                  <input
                    id="hrep-code"
                    type="text"
                    value={draftPreviewRecord.reportCode}
                    readOnly
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F1F5F9] border border-[#E2E8F0] rounded-md text-[#4A5568]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hrep-ref"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    N.º de Oficio (opcional)
                  </label>
                  <input
                    id="hrep-ref"
                    type="text"
                    value={officialReference}
                    onChange={(e) => setOfficialReference(e.target.value)}
                    placeholder="OF-2026-042"
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="hrep-rec-name"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Nombre del funcionario destinatario
                </label>
                <input
                  id="hrep-rec-name"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Ej. Arq. Rafael Mendoza"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label
                  htmlFor="hrep-rec-role"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Cargo
                </label>
                <input
                  id="hrep-rec-role"
                  type="text"
                  value={recipientRole}
                  onChange={(e) => setRecipientRole(e.target.value)}
                  placeholder="Ej. Secretario de Patrimonio e Infraestructura"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div>
                <label
                  htmlFor="hrep-rec-inst"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Institución / Despacho
                </label>
                <input
                  id="hrep-rec-inst"
                  type="text"
                  value={recipientInstitution}
                  onChange={(e) => setRecipientInstitution(e.target.value)}
                  placeholder="Ej. Gobernación del Estado Zulia"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="hrep-rec-email"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    Email destino
                  </label>
                  <input
                    id="hrep-rec-email"
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="correo@ente.gob.ve"
                    className="w-full px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="hrep-rec-phone"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    WhatsApp destino
                  </label>
                  <input
                    id="hrep-rec-phone"
                    type="text"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="0414-0000000"
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="hrep-signer"
                  className="block text-xs font-medium text-[#1A1A1A] mb-1"
                >
                  Nota de firma / pie institucional
                </label>
                <textarea
                  id="hrep-signer"
                  rows={2}
                  value={signerNote}
                  onChange={(e) => setSignerNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F9F9F7] border border-[#E2E8F0] rounded-md focus:bg-white focus:border-[#0F2C59] resize-y"
                />
              </div>
            </div>

            {canCreateEdit && (
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <button
                  type="button"
                  disabled={generating || selectedSources.length === 0}
                  onClick={() => void handleGenerateClick()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#E6C98F]" aria-hidden="true" />
                      <span>Redactando historia...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                      <span>
                        {narrative.trim()
                          ? 'Regenerar narración'
                          : 'Redactar informe narrativo'}
                      </span>
                    </>
                  )}
                </button>
                {generating && generationStage && (
                  <p className="text-[11px] text-[#0F2C59] text-center font-medium">
                    {generationStage}
                  </p>
                )}
                {selectedSources.length === 0 && (
                  <p className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded p-2">
                    Aún no ha seleccionado fuentes. Vaya a{' '}
                    <button
                      type="button"
                      onClick={() => setModuleView('search')}
                      className="underline font-semibold cursor-pointer"
                    >
                      1. Buscador Documental
                    </button>{' '}
                    y marque los registros a citar.
                  </p>
                )}
                <button
                  type="button"
                  disabled={saving || !narrative.trim()}
                  onClick={() => void handleSaveDraft('Borrador')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#0F2C59]/30 hover:border-[#0F2C59] rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{saving ? 'Guardando...' : 'Guardar en historial'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Panel: Narrative Editor / Official Preview / Cited Sources + Output Controls */}
          <div className="xl:col-span-8 space-y-4">
            {/* Output toolbar */}
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-0.5">
                <button
                  type="button"
                  onClick={() => setEditorPane('write')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    editorPane === 'write'
                      ? 'bg-white text-[#0F2C59] shadow-sm'
                      : 'text-[#4A5568] hover:text-[#1A1A1A]'
                  }`}
                >
                  Editar narración
                </button>
                <button
                  type="button"
                  onClick={() => setEditorPane('preview')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    editorPane === 'preview'
                      ? 'bg-white text-[#0F2C59] shadow-sm'
                      : 'text-[#4A5568] hover:text-[#1A1A1A]'
                  }`}
                >
                  Vista previa oficial
                </button>
                <button
                  type="button"
                  onClick={() => setEditorPane('sources')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    editorPane === 'sources'
                      ? 'bg-white text-[#0F2C59] shadow-sm'
                      : 'text-[#4A5568] hover:text-[#1A1A1A]'
                  }`}
                >
                  Fuentes [{selectedSources.length}]
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!narrative.trim()}
                  onClick={() => openPdfPreview(draftPreviewRecord)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md disabled:opacity-40 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vista previa PDF</span>
                </button>
                {canExportDelete && (
                  <button
                    type="button"
                    disabled={!narrative.trim()}
                    onClick={() => handleDownloadPdfDirect(draftPreviewRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                    <span>PDF</span>
                  </button>
                )}
                {canApproveManage && (
                  <>
                    <button
                      type="button"
                      disabled={!narrative.trim() || saving}
                      onClick={() => void handlePrepareEmailSend()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white hover:bg-[#0F2C59] hover:text-white border border-[#0F2C59]/40 rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Email</span>
                    </button>
                    <a
                      href={buildHeritageWhatsAppUrl(
                        draftPreviewRecord,
                        systemConfig.institutionName
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#166534] hover:text-white border border-[#BBF7D0] rounded-md transition-colors ${
                        !narrative.trim() ? 'pointer-events-none opacity-40' : ''
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Editor Pane: WRITE */}
            {editorPane === 'write' && (
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
                <div>
                  <label
                    htmlFor="hrep-title-input"
                    className="block text-xs font-medium text-[#1A1A1A] mb-1"
                  >
                    Título editorial del informe
                  </label>
                  <input
                    id="hrep-title-input"
                    type="text"
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder="Se completará automáticamente al generar o puede escribirlo aquí..."
                    className="w-full px-3.5 py-2.5 font-serif text-base font-semibold bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#0F2C59] focus:bg-white focus:border-[#0F2C59]"
                  />
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="hrep-narrative-textarea"
                      className="block text-xs font-medium text-[#1A1A1A]"
                    >
                      Cuerpo narrativo (use <code className="font-mono">## </code> para
                      subtítulos y conserve las citas{' '}
                      <code className="font-mono">[1]</code>,{' '}
                      <code className="font-mono">[2]</code>)
                    </label>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {narrativeWordCount} palabras
                    </span>
                  </div>
                  <textarea
                    id="hrep-narrative-textarea"
                    rows={18}
                    value={narrative}
                    onChange={(e) => setNarrative(e.target.value)}
                    placeholder="Pulse «Redactar informe narrativo» en el panel izquierdo para elaborar el relato histórico completo a partir del Resumen Analítico de las fuentes seleccionadas..."
                    className="w-full px-4 py-3 font-serif text-sm sm:text-[15px] leading-relaxed bg-[#F9F9F7] border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:bg-white focus:border-[#0F2C59] resize-y"
                  />
                </div>
              </div>
            )}

            {/* Editor Pane: OFFICIAL PREVIEW */}
            {editorPane === 'preview' && (
              <div className="bg-white border border-[#CBD5E1] rounded-lg overflow-hidden shadow-sm">
                <div className="bg-[#0F2C59] px-7 py-6 text-white border-b-4 border-[#B48A3E]">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
                    {systemConfig.institutionName || 'Acervo Histórico del Estado Zulia'}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold">
                    Informe Patrimonial de Documentación Histórica
                  </h2>
                  <p className="mt-2 font-mono text-xs text-white/80">
                    Código: {draftPreviewRecord.reportCode}
                    {draftPreviewRecord.officialReference
                      ? ` | Oficio: ${draftPreviewRecord.officialReference}`
                      : ''}{' '}
                    | {new Date().toLocaleDateString('es-VE')}
                  </p>
                </div>

                <div className="px-7 py-5 bg-[#F9F9F7] border-b border-[#E2E8F0] grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                      Dirigido a
                    </p>
                    <p className="mt-1 font-serif text-base font-bold text-[#0F2C59]">
                      {draftPreviewRecord.recipientName}
                    </p>
                    {draftPreviewRecord.recipientRole && (
                      <p className="text-xs text-[#334155]">
                        {draftPreviewRecord.recipientRole}
                      </p>
                    )}
                    {draftPreviewRecord.recipientInstitution && (
                      <p className="text-xs text-[#4A5568]">
                        {draftPreviewRecord.recipientInstitution}
                      </p>
                    )}
                  </div>
                  <div className="md:border-l-2 md:border-[#B48A3E] md:pl-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
                      Patrimonio / Tema Solicitado
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#1A1A1A]">
                      {draftPreviewRecord.topic}
                    </p>
                    <p className="mt-1 text-xs text-[#4A5568]">
                      Base: {draftPreviewRecord.searchScopeLabel} (
                      {draftPreviewRecord.sources.length} fuentes)
                    </p>
                  </div>
                </div>

                <div className="px-7 py-6 space-y-4">
                  <h3 className="font-serif text-2xl font-bold text-[#0F2C59] leading-tight">
                    {draftPreviewRecord.title}
                  </h3>
                  <div className="w-16 h-0.5 bg-[#B48A3E]" />

                  {!narrative.trim() ? (
                    <p className="text-sm text-[#64748B] italic py-8 text-center">
                      No hay narración redactada todavía. Genere o escriba el contenido en
                      la pestaña «Editar narración».
                    </p>
                  ) : (
                    narrative
                      .replace(/\r\n/g, '\n')
                      .split(/\n{2,}/)
                      .map((b) => b.trim())
                      .filter(Boolean)
                      .map((block, idx) => {
                        if (block.startsWith('## ')) {
                          return (
                            <h4
                              key={idx}
                              className="pt-3 pb-1 font-serif text-lg font-semibold text-[#0F2C59] border-b border-[#E2E8F0]"
                            >
                              {block.replace(/^##\s+/, '')}
                            </h4>
                          );
                        }
                        return (
                          <p
                            key={idx}
                            className="font-serif text-[15px] leading-[1.78] text-[#1F2937] text-justify whitespace-pre-line"
                          >
                            {renderNarrativeLineWithSuperscripts(block)}
                          </p>
                        );
                      })
                  )}
                </div>

                {selectedSources.length > 0 && (
                  <div className="px-7 py-5 bg-[#F9F9F7] border-t-2 border-[#B48A3E] space-y-3">
                    <h4 className="font-serif text-base font-semibold text-[#0F2C59] uppercase tracking-wider">
                      Bibliografía y Fuentes Consultadas
                    </h4>
                    <ol className="space-y-2">
                      {reindexSources(selectedSources).map((s) => (
                        <li
                          key={s.sourceId}
                          className="flex items-start gap-2.5 text-xs sm:text-[13px] font-serif text-[#334155] pb-2 border-b border-[#E2E8F0] last:border-b-0"
                        >
                          <span className="font-mono font-bold text-[#0F2C59] shrink-0">
                            [{s.citationNumber}]
                          </span>
                          <span>{formatHeritageCitationLine(s)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {signerNote.trim() && (
                  <div className="px-7 py-3.5 bg-[#0F2C59] text-[#E6C98F] text-xs italic">
                    {signerNote}
                  </div>
                )}
              </div>
            )}

            {/* Editor Pane: SOURCES */}
            {editorPane === 'sources' && (
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                  <h3 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                    Fuentes seleccionadas ({selectedSources.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModuleView('search')}
                    className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline cursor-pointer"
                  >
                    + Agregar más fuentes
                  </button>
                </div>

                {selectedSources.length === 0 ? (
                  <p className="text-sm text-[#4A5568] py-6 text-center">
                    No hay fuentes seleccionadas aún.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {reindexSources(selectedSources).map((s) => (
                      <div
                        key={s.sourceId}
                        className="p-3.5 bg-[#F9F9F7] border border-[#E2E8F0] rounded-md flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-white bg-[#0F2C59] px-2 py-0.5 rounded">
                              [{s.citationNumber}]
                            </span>
                            <span className="font-serif text-sm font-semibold text-[#0F2C59]">
                              {s.title}
                            </span>
                          </div>
                          <p className="text-xs text-[#4A5568]">
                            {formatHeritageCitationLine(s)}
                          </p>
                          {s.analyticalSummary ? (
                            <p className="text-xs text-[#334155] leading-relaxed pt-1 border-t border-[#E2E8F0]">
                              {s.analyticalSummary}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[#92400E] italic">
                              Sin Resumen Analítico cargado.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSources((prev) =>
                              reindexSources(
                                prev.filter((item) => item.sourceId !== s.sourceId)
                              )
                            )
                          }
                          aria-label={`Quitar fuente ${s.citationNumber}`}
                          className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: HISTORIAL DE INFORMES (Respaldado en Google Sheets)       */}
      {/* ================================================================= */}
      {moduleView === 'history' && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#1A1A1A]">
                Historial de Informes Patrimoniales
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4A5568]">
                Todos los informes emitidos y borradores quedan respaldados en la hoja{' '}
                <code className="font-mono text-[#0F2C59]">Informes_Patrimonio</code> de
                Google Sheets.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar por código, tema o funcionario..."
                className="px-3 py-1.5 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              />
              <select
                value={historyStatusFilter}
                onChange={(e) =>
                  setHistoryStatusFilter(e.target.value as 'Todos' | HeritageReportStatus)
                }
                className="px-3 py-1.5 text-xs sm:text-sm bg-[#F9F9F7] border border-[#E2E8F0] rounded-md"
              >
                <option value="Todos">Todos</option>
                <option value="Borrador">Borrador</option>
                <option value="Emitido">Emitido</option>
                <option value="Enviado">Enviado</option>
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-sm text-[#4A5568]">
              <FileText className="w-8 h-8 mx-auto text-[#CBD5E1]" aria-hidden="true" />
              <p>Aún no hay informes patrimoniales guardados con estos criterios.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 bg-[#F9F9F7] border border-[#E2E8F0] rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0F2C59]">
                        {rep.reportCode}
                      </span>
                      {rep.officialReference && (
                        <span className="font-mono text-[11px] text-[#4A5568]">
                          · Oficio {rep.officialReference}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium border rounded ${getStatusClasses(
                          rep.status
                        )}`}
                      >
                        {rep.status}
                      </span>
                    </div>
                    <h3 className="font-serif text-base font-semibold text-[#1A1A1A] leading-snug">
                      {rep.title}
                    </h3>
                    <p className="text-xs text-[#4A5568]">
                      Dirigido a <strong>{rep.recipientName}</strong>
                      {rep.recipientInstitution ? ` · ${rep.recipientInstitution}` : ''} ·{' '}
                      {rep.sources.length} fuentes ({rep.searchScopeLabel})
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        Actualizado:{' '}
                        {new Date(rep.updatedAt || rep.createdAt).toLocaleString('es-VE')}
                        {rep.lastSentAt
                          ? ` · Último envío: ${rep.lastSentTo || rep.lastSentChannel}`
                          : ''}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadReportIntoEditor(rep)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
                    >
                      <PencilLine className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Abrir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openPdfPreview(rep)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>PDF</span>
                    </button>
                    {canApproveManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEmailModalReport(rep)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer"
                        >
                          <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Email</span>
                        </button>
                        <a
                          href={buildHeritageWhatsAppUrl(
                            rep,
                            systemConfig.institutionName
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#166534] hover:text-white rounded-md transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      </>
                    )}
                    {canExportDelete &&
                      (confirmDeleteId === rep.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === rep.id}
                            onClick={async () => {
                              setDeletingId(rep.id);
                              try {
                                const res = await onDeleteReport(rep.id);
                                if (!res.ok) {
                                  setActionFeedback({
                                    type: 'error',
                                    text: res.error || 'No se pudo eliminar el informe.',
                                  });
                                } else if (editingReportId === rep.id) {
                                  setEditingReportId(null);
                                  setReportCode('');
                                }
                              } finally {
                                setDeletingId(null);
                                setConfirmDeleteId(null);
                              }
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-[#991B1B] rounded cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] text-[#4A5568] bg-white border border-[#E2E8F0] rounded cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rep.id)}
                          aria-label={`Eliminar informe ${rep.reportCode}`}
                          className="p-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PDF Preview Modal (Reused from Reportes) */}
      <ReportPdfPreviewModal
        pdf={previewPdf}
        reportTitle={previewPdfTitle}
        onClose={() => setPreviewPdf(null)}
      />

      {/* Email Dispatch Modal (Full report in body, no attachment) */}
      <HeritageReportEmailModal
        isOpen={Boolean(emailModalReport)}
        report={emailModalReport}
        onClose={() => setEmailModalReport(null)}
        onConfirmSend={async (payload) => {
          if (!emailModalReport) {
            return { ok: false, message: 'No hay un informe seleccionado.' };
          }
          const res = await onSendReportEmail(emailModalReport.id, payload);
          if (res.ok && res.report) {
            setEditingReportId(res.report.id);
            setReportStatus(res.report.status);
            setRecipientEmail(res.report.recipientEmail || payload.recipientEmail);
            setActionFeedback({ type: 'ok', text: res.message });
          }
          return { ok: res.ok, message: res.message };
        }}
      />
    </div>
  );
}
