import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  CalendarCheck,
  CheckCircle2,
  MailX,
  RotateCcw,
  X,
} from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { ArchiveNetworkSection } from './components/ArchiveNetworkSection';
import { AuthorContactModal } from './components/AuthorContactModal';
import { BulletinModal } from './components/BulletinModal';
import { CatalogSearchSubpage } from './components/CatalogSearchSubpage';
import { CollectionsSection } from './components/CollectionsSection';
import { ConsultationSection } from './components/ConsultationSection';
import { DocumentModal, type InspectableRecord } from './components/DocumentModal';
import { FeaturedPieceSection } from './components/FeaturedPieceSection';
import { Footer } from './components/Footer';
import {
  GazetteRecordModal,
  toReservedItemFromGazette,
} from './components/GazetteRecordModal';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { HistoricalBulletinSection } from './components/HistoricalBulletinSection';
import { InstitutionalMetrics } from './components/InstitutionalMetrics';
import { PressEventsSection } from './components/PressEventsSection';
import { ReservationModal } from './components/ReservationModal';
import { GuidedTourModal } from './components/GuidedTourModal';
import { ScientificArticleRecordModal } from './components/ScientificArticleRecordModal';
import {
  ARCHIVAL_DOCUMENTS,
  BULLETIN_ENTRIES,
  DEFAULT_ARCHIVE_NETWORK,
  DEFAULT_INSTITUTIONS,
  FEATURED_PIECE,
  INSTITUTION_INFO,
  PRESS_ENTRIES,
} from './data/collections';
import type {
  ArchivalDocument,
  ArchiveNetworkMember,
  BulletinEntry,
  CollectionFund,
  ExternalGazetteRecord,
  ExternalGazetteSearchResponse,
  FundId,
  InstitutionInfo,
  PublicExternalGazetteSource,
  ReservedItem,
  ScientificArticleRecord,
} from './types/archive';
import { subscribeSyncChange } from './utils/syncChannel';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function toReservedItem(doc: ArchivalDocument): ReservedItem {
  return {
    id: doc.id,
    title: doc.title,
    referenceCode: doc.referenceCode,
    category: doc.category,
    fundName: doc.fundName,
    institution: (doc.institution || '').trim() || 'Acervo Histórico',
  };
}

type AppViewMode = 'public' | 'search' | 'admin';

export interface CommittedCatalogSearchCriteria {
  searchQuery: string;
  catalogScope: string;
  gazetteTypeFilter: string;
  gazetteYearFilter: string;
  articleTypeFilter: string;
  articlePublicationFilter: string;
  articleYearFilter: string;
  selectedInstitution: string;
  selectedCategory: string;
  selectedRecordType: string;
  selectedFundId: FundId | null;
  searchNonce: number;
}

const INITIAL_COMMITTED_CATALOG_CRITERIA: CommittedCatalogSearchCriteria = {
  searchQuery: '',
  catalogScope: 'all',
  gazetteTypeFilter: '',
  gazetteYearFilter: '',
  articleTypeFilter: '',
  articlePublicationFilter: '',
  articleYearFilter: '',
  selectedInstitution: 'Todas',
  selectedCategory: 'Todo',
  selectedRecordType: 'Todos',
  selectedFundId: null,
  searchNonce: 0,
};

function resolveViewModeFromHash(hash: string): AppViewMode {
  if (hash === '#admin') return 'admin';
  if (hash === '#catalogo' || hash === '#buscador') return 'search';
  return 'public';
}

export default function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>(() =>
    resolveViewModeFromHash(window.location.hash)
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedInstitution, setSelectedInstitution] = useState<string>('Todas');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todo');
  const [selectedRecordType, setSelectedRecordType] = useState<string>('Todos');
  const [selectedFundId, setSelectedFundId] = useState<FundId | null>(null);
  const [inspectableRecord, setInspectableRecord] = useState<InspectableRecord | null>(null);
  const [selectedBulletin, setSelectedBulletin] = useState<BulletinEntry | null>(null);
  const [selectedBulletinVariant, setSelectedBulletinVariant] = useState<'blog' | 'press'>('blog');
  const [selectedBlogTag, setSelectedBlogTag] = useState<string | null>(null);
  const [selectedPressTag, setSelectedPressTag] = useState<string | null>(null);
  const [publishedBlogPosts, setPublishedBlogPosts] =
    useState<BulletinEntry[]>(BULLETIN_ENTRIES);
  const [publishedPressPosts, setPublishedPressPosts] =
    useState<BulletinEntry[]>(PRESS_ENTRIES);
  const [catalogDocuments, setCatalogDocuments] =
    useState<ArchivalDocument[]>(ARCHIVAL_DOCUMENTS);
  const [configuredCollections, setConfiguredCollections] = useState<string[]>([]);
  const [configuredRecordTypes, setConfiguredRecordTypes] = useState<string[]>([]);
  const [configuredInstitutions, setConfiguredInstitutions] =
    useState<string[]>(DEFAULT_INSTITUTIONS);
  const [configuredBlogThematicLines, setConfiguredBlogThematicLines] = useState<string[]>([]);
  const [configuredPressCategories, setConfiguredPressCategories] = useState<string[]>([]);
  const [configuredArchiveNetwork, setConfiguredArchiveNetwork] = useState<
    ArchiveNetworkMember[]
  >(DEFAULT_ARCHIVE_NETWORK);
  const [institutionInfo, setInstitutionInfo] = useState<
    InstitutionInfo & {
      publicReservationsEnabled?: boolean;
      guidedToursEnabled?: boolean;
      maxGuidedTourAttendeesPerSlot?: number;
    }
  >(INSTITUTION_INFO);
  const [externalGazetteSources, setExternalGazetteSources] = useState<
    PublicExternalGazetteSource[]
  >([]);
  const [catalogScope, setCatalogScope] = useState<string>('all');
  const [gazetteTypeFilter, setGazetteTypeFilter] = useState<string>('');
  const [gazetteYearFilter, setGazetteYearFilter] = useState<string>('');
  const [articleTypeFilter, setArticleTypeFilter] = useState<string>('');
  const [articlePublicationFilter, setArticlePublicationFilter] = useState<string>('');
  const [articleYearFilter, setArticleYearFilter] = useState<string>('');
  const [gazettePage, setGazettePage] = useState<number>(1);
  const [appliedCatalogCriteria, setAppliedCatalogCriteria] =
    useState<CommittedCatalogSearchCriteria>(INITIAL_COMMITTED_CATALOG_CRITERIA);
  const [gazetteSearchResult, setGazetteSearchResult] =
    useState<ExternalGazetteSearchResponse | null>(null);
  const [gazetteLoading, setGazetteLoading] = useState<boolean>(false);
  const [gazetteError, setGazetteError] = useState<string>('');
  const [selectedGazetteRecord, setSelectedGazetteRecord] =
    useState<ExternalGazetteRecord | null>(null);
  const [selectedScientificArticle, setSelectedScientificArticle] =
    useState<ScientificArticleRecord | null>(null);

  const [basketItems, setBasketItems] = useState<ReservedItem[]>([]);
  const [maxBasketItems, setMaxBasketItems] = useState<number>(5);
  const [basketWarning, setBasketWarning] = useState<string>('');
  const [reservationOpen, setReservationOpen] = useState<boolean>(false);
  const [guidedTourOpen, setGuidedTourOpen] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 420);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [unsubscribeModal, setUnsubscribeModal] = useState<{
    open: boolean;
    status: 'loading' | 'unsubscribed' | 'resubscribed' | 'error';
    email: string;
    token: string;
    message: string;
    processingAction: boolean;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isUnsubscribeLink =
      params.get('baja') === '1' || params.get('unsubscribe') === '1';
    const rawEmail = (params.get('email') || '').trim().toLowerCase();
    const rawToken = (params.get('token') || '').trim();
    if (!isUnsubscribeLink || !rawEmail || !rawToken) return;

    const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
    window.history.replaceState({}, document.title, cleanUrl);

    setUnsubscribeModal({
      open: true,
      status: 'loading',
      email: rawEmail,
      token: rawToken,
      message: 'Procesando su solicitud de baja automática...',
      processingAction: false,
    });

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/newsletter/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: rawEmail, token: rawToken }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          email?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setUnsubscribeModal({
            open: true,
            status: 'error',
            email: rawEmail,
            token: rawToken,
            message:
              data.error ||
              'No se pudo validar el enlace de baja automática. Verifique que el enlace esté completo.',
            processingAction: false,
          });
          return;
        }
        setUnsubscribeModal({
          open: true,
          status: 'unsubscribed',
          email: data.email || rawEmail,
          token: rawToken,
          message:
            'Su dirección de correo ha sido dada de baja automáticamente de nuestra lista de envíos y no recibirá nuevos correos del Blog ni campañas institucionales.',
          processingAction: false,
        });
      } catch {
        if (cancelled) return;
        setUnsubscribeModal({
          open: true,
          status: 'error',
          email: rawEmail,
          token: rawToken,
          message: 'Error de conexión al procesar la solicitud de baja.',
          processingAction: false,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleReactivateFromUnsubscribeModal = async () => {
    if (!unsubscribeModal || unsubscribeModal.processingAction) return;
    setUnsubscribeModal((prev) => (prev ? { ...prev, processingAction: true } : prev));
    try {
      const res = await fetch('/api/newsletter/resubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: unsubscribeModal.email,
          token: unsubscribeModal.token,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setUnsubscribeModal((prev) =>
          prev
            ? {
                ...prev,
                status: 'error',
                message:
                  data.error || 'No se pudo reactivar la suscripción automáticamente.',
                processingAction: false,
              }
            : prev
        );
        return;
      }
      setUnsubscribeModal((prev) =>
        prev
          ? {
              ...prev,
              status: 'resubscribed',
              message:
                'Su autorización de envíos por correo electrónico ha sido reactivada correctamente.',
              processingAction: false,
            }
          : prev
      );
    } catch {
      setUnsubscribeModal((prev) =>
        prev
          ? {
              ...prev,
              status: 'error',
              message: 'Error de conexión al reactivar la autorización.',
              processingAction: false,
            }
          : prev
      );
    }
  };

  useEffect(() => {
    const handleHashChange = () => {
      setViewMode(resolveViewModeFromHash(window.location.hash));
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const loadPublicState = useCallback(async () => {
    try {
      const ts = Date.now();
      const [availRes, contentRes] = await Promise.all([
        fetch(`/api/availability?fresh=1&_t=${ts}`, { cache: 'no-store' }),
        fetch(`/api/public/content?_t=${ts}`, { cache: 'no-store' }),
      ]);
      if (availRes.ok) {
        const availData = (await availRes.json()) as {
          config?: { maxItemsPerReservation?: number };
        };
        if (availData.config?.maxItemsPerReservation) {
          setMaxBasketItems(availData.config.maxItemsPerReservation);
        }
      }
      if (contentRes.ok) {
        const contentData = (await contentRes.json()) as {
          blogPosts?: BulletinEntry[];
          pressPosts?: BulletinEntry[];
          catalogDocuments?: ArchivalDocument[];
          inventoryCollections?: string[];
          inventoryClasses?: string[];
          inventoryInstitutions?: string[];
          blogThematicLines?: string[];
          pressCategories?: string[];
          pressAuthors?: string[];
          archiveNetwork?: ArchiveNetworkMember[];
          externalGazetteSources?: PublicExternalGazetteSource[];
          institution?: InstitutionInfo & {
            publicReservationsEnabled?: boolean;
            guidedToursEnabled?: boolean;
            maxGuidedTourAttendeesPerSlot?: number;
          };
        };
        if (Array.isArray(contentData.blogPosts)) {
          setPublishedBlogPosts(contentData.blogPosts);
        }
        if (Array.isArray(contentData.pressPosts)) {
          setPublishedPressPosts(contentData.pressPosts);
        }
        if (Array.isArray(contentData.catalogDocuments)) {
          setCatalogDocuments(contentData.catalogDocuments);
        }
        if (Array.isArray(contentData.inventoryCollections)) {
          setConfiguredCollections(contentData.inventoryCollections);
        }
        if (Array.isArray(contentData.inventoryClasses)) {
          setConfiguredRecordTypes(contentData.inventoryClasses);
        }
        if (
          Array.isArray(contentData.inventoryInstitutions) &&
          contentData.inventoryInstitutions.length > 0
        ) {
          setConfiguredInstitutions(contentData.inventoryInstitutions);
        }
        if (
          Array.isArray(contentData.blogThematicLines) &&
          contentData.blogThematicLines.length > 0
        ) {
          setConfiguredBlogThematicLines(contentData.blogThematicLines);
        }
        if (
          Array.isArray(contentData.pressCategories) &&
          contentData.pressCategories.length > 0
        ) {
          setConfiguredPressCategories(contentData.pressCategories);
        }
        if (
          Array.isArray(contentData.archiveNetwork) &&
          contentData.archiveNetwork.length > 0
        ) {
          setConfiguredArchiveNetwork(contentData.archiveNetwork);
        }
        if (Array.isArray(contentData.externalGazetteSources)) {
          const nextSources = contentData.externalGazetteSources;
          setExternalGazetteSources((prev) =>
            JSON.stringify(prev) === JSON.stringify(nextSources) ? prev : nextSources
          );
        }
        if (contentData.institution) {
          setInstitutionInfo(contentData.institution);
        }
      }
    } catch {
      // Keep current/seeded fallback data
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'admin') return;

    void loadPublicState();

    const unsubscribe = subscribeSyncChange((message) => {
      if (message.source === 'admin') {
        void loadPublicState();
      }
    });

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadPublicState();
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadPublicState();
      }
    }, 20_000);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.clearInterval(intervalId);
    };
  }, [viewMode, reservationOpen, loadPublicState]);

  const publicExternalSources = useMemo(
    () => externalGazetteSources.filter((src) => src.enabledInPublicCatalog),
    [externalGazetteSources]
  );
  const publicExternalSourcesRef = useRef<PublicExternalGazetteSource[]>(publicExternalSources);
  publicExternalSourcesRef.current = publicExternalSources;

  const publicExternalSourcesKey = useMemo(
    () =>
      publicExternalSources
        .map((src) => `${src.id}:${src.configured ? 1 : 0}:${src.schemaType}`)
        .join('|'),
    [publicExternalSources]
  );
  const lastExecutedSearchKeyRef = useRef<string>('');

  useEffect(() => {
    if (
      catalogScope !== 'all' &&
      catalogScope !== 'inventory' &&
      !publicExternalSources.some((src) => src.id === catalogScope)
    ) {
      setCatalogScope('all');
      setGazettePage(1);
    }
  }, [catalogScope, publicExternalSources]);

  useEffect(() => {
    if (
      appliedCatalogCriteria.catalogScope !== 'all' &&
      appliedCatalogCriteria.catalogScope !== 'inventory' &&
      !publicExternalSources.some(
        (src) => src.id === appliedCatalogCriteria.catalogScope
      )
    ) {
      setAppliedCatalogCriteria((prev) => ({ ...prev, catalogScope: 'all' }));
      setGazettePage(1);
    }
  }, [appliedCatalogCriteria.catalogScope, publicExternalSources]);

  useEffect(() => {
    if (
      viewMode !== 'search' ||
      appliedCatalogCriteria.catalogScope === 'inventory'
    ) {
      setGazetteLoading(false);
      return;
    }

    const activeSources = publicExternalSourcesRef.current;
    const selectedSource = activeSources.find(
      (src) => src.id === appliedCatalogCriteria.catalogScope
    );
    const isSpecificSource = Boolean(selectedSource);
    const hasQueryOrGazetteFilter =
      appliedCatalogCriteria.searchQuery.trim().length > 0 ||
      appliedCatalogCriteria.gazetteTypeFilter.trim().length > 0 ||
      appliedCatalogCriteria.gazetteYearFilter.trim().length > 0 ||
      appliedCatalogCriteria.articleTypeFilter.trim().length > 0 ||
      appliedCatalogCriteria.articlePublicationFilter.trim().length > 0 ||
      appliedCatalogCriteria.articleYearFilter.trim().length > 0;

    if (!isSpecificSource && !hasQueryOrGazetteFilter) {
      lastExecutedSearchKeyRef.current = '';
      setGazetteSearchResult(null);
      setGazetteError('');
      setGazetteLoading(false);
      return;
    }

    if (isSpecificSource && !selectedSource?.configured) {
      lastExecutedSearchKeyRef.current = '';
      setGazetteSearchResult(null);
      setGazetteError('');
      setGazetteLoading(false);
      return;
    }

    const anyConfigured = activeSources.some((src) => src.configured);
    if (!anyConfigured) {
      setGazetteSearchResult(null);
      setGazetteError('');
      setGazetteLoading(false);
      return;
    }

    const searchExecutionKey = JSON.stringify({
      criteria: appliedCatalogCriteria,
      page: gazettePage,
      sourcesKey: publicExternalSourcesKey,
    });
    if (lastExecutedSearchKeyRef.current === searchExecutionKey) {
      return;
    }

    const controller = new AbortController();
    void (async () => {
      setGazetteLoading(true);
      setGazetteError('');
      try {
        const params = new URLSearchParams();
        if (appliedCatalogCriteria.searchQuery.trim()) {
          params.set('q', appliedCatalogCriteria.searchQuery.trim());
        }
        if (isSpecificSource && selectedSource) {
          params.set('sourceId', selectedSource.id);
        }
        if (appliedCatalogCriteria.gazetteTypeFilter.trim()) {
          params.set('gazetteType', appliedCatalogCriteria.gazetteTypeFilter.trim());
        }
        if (appliedCatalogCriteria.articleTypeFilter.trim()) {
          params.set('publicationType', appliedCatalogCriteria.articleTypeFilter.trim());
        }
        if (appliedCatalogCriteria.articlePublicationFilter.trim()) {
          params.set(
            'publicationName',
            appliedCatalogCriteria.articlePublicationFilter.trim()
          );
        }
        const effectiveYear =
          selectedSource?.schemaType === 'scientific_articles'
            ? appliedCatalogCriteria.articleYearFilter.trim()
            : appliedCatalogCriteria.articleYearFilter.trim() ||
              appliedCatalogCriteria.gazetteYearFilter.trim();
        if (effectiveYear) {
          params.set('year', effectiveYear);
        }
        params.set('page', String(gazettePage));
        params.set('pageSize', '20');

        const res = await fetch(`/api/public/gazettes/search?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        const data = (await res.json()) as ExternalGazetteSearchResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            data.error || 'No se pudo consultar la base externa de Google Sheets.'
          );
        }
        lastExecutedSearchKeyRef.current = searchExecutionKey;
        setGazetteSearchResult(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        lastExecutedSearchKeyRef.current = searchExecutionKey;
        setGazetteError(
          err instanceof Error
            ? err.message
            : 'Error de conexión al consultar las bases externas.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setGazetteLoading(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [
    viewMode,
    publicExternalSourcesKey,
    appliedCatalogCriteria,
    gazettePage,
  ]);

  const availableInstitutions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of catalogDocuments) {
      const inst = (doc.institution || 'Acervo Histórico').trim() || 'Acervo Histórico';
      counts.set(inst, (counts.get(inst) ?? 0) + 1);
    }

    const ordered: string[] = [];
    const seen = new Set<string>();

    for (const configured of configuredInstitutions) {
      const clean = configured.trim();
      if (!clean) continue;
      const matchedKey = Array.from(counts.keys()).find(
        (key) => key.toLowerCase() === clean.toLowerCase()
      );
      if (matchedKey && (counts.get(matchedKey) ?? 0) > 0 && !seen.has(matchedKey)) {
        ordered.push(matchedKey);
        seen.add(matchedKey);
      }
    }

    const extras = Array.from(counts.entries())
      .filter(([inst, count]) => count > 0 && !seen.has(inst))
      .map(([inst]) => inst)
      .sort((a, b) => a.localeCompare(b, 'es'));

    return [...ordered, ...extras];
  }, [catalogDocuments, configuredInstitutions]);

  useEffect(() => {
    if (
      selectedInstitution !== 'Todas' &&
      !availableInstitutions.includes(selectedInstitution)
    ) {
      setSelectedInstitution('Todas');
    }
  }, [availableInstitutions, selectedInstitution]);

  const availableCollections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of catalogDocuments) {
      const subFondo = (
        doc.subFondo !== undefined && doc.subFondo.trim()
          ? doc.subFondo
          : doc.fundName
      ).trim();
      if (!subFondo) continue;
      counts.set(subFondo, (counts.get(subFondo) ?? 0) + 1);
    }

    const ordered: string[] = [];
    const seen = new Set<string>();

    for (const configured of configuredCollections) {
      const clean = configured.trim();
      if (!clean) continue;
      const matchedKey = Array.from(counts.keys()).find(
        (key) => key.toLowerCase() === clean.toLowerCase()
      );
      if (matchedKey && (counts.get(matchedKey) ?? 0) > 0 && !seen.has(matchedKey)) {
        ordered.push(matchedKey);
        seen.add(matchedKey);
      }
    }

    for (const [subFondo, count] of counts.entries()) {
      if (count > 0 && !seen.has(subFondo)) {
        ordered.push(subFondo);
        seen.add(subFondo);
      }
    }

    return ordered;
  }, [catalogDocuments, configuredCollections]);

  useEffect(() => {
    if (
      selectedCategory !== 'Todo' &&
      !availableCollections.includes(selectedCategory)
    ) {
      setSelectedCategory('Todo');
    }
  }, [availableCollections, selectedCategory]);

  const availableRecordTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of catalogDocuments) {
      const recordType = (doc.recordClass || '').trim();
      if (!recordType) continue;
      counts.set(recordType, (counts.get(recordType) ?? 0) + 1);
    }

    const ordered: string[] = [];
    const seen = new Set<string>();

    for (const configured of configuredRecordTypes) {
      const clean = configured.trim();
      if (!clean) continue;
      const matchedKey = Array.from(counts.keys()).find(
        (key) => key.toLowerCase() === clean.toLowerCase()
      );
      if (matchedKey && (counts.get(matchedKey) ?? 0) > 0 && !seen.has(matchedKey)) {
        ordered.push(matchedKey);
        seen.add(matchedKey);
      }
    }

    const extras = Array.from(counts.entries())
      .filter(([recordType, count]) => count > 0 && !seen.has(recordType))
      .map(([recordType]) => recordType)
      .sort((a, b) => a.localeCompare(b, 'es'));

    return [...ordered, ...extras];
  }, [catalogDocuments, configuredRecordTypes]);

  useEffect(() => {
    if (
      selectedRecordType !== 'Todos' &&
      !availableRecordTypes.includes(selectedRecordType)
    ) {
      setSelectedRecordType('Todos');
    }
  }, [availableRecordTypes, selectedRecordType]);

  const filteredDocuments = useMemo(() => {
    const query = normalizeText(appliedCatalogCriteria.searchQuery.trim());

    return catalogDocuments.filter((doc) => {
      const docInstitution =
        (doc.institution || 'Acervo Histórico').trim() || 'Acervo Histórico';
      const docSubFondo = (
        doc.subFondo !== undefined && doc.subFondo.trim()
          ? doc.subFondo
          : doc.fundName
      ).trim();
      const docBookCollection = (doc.collection || '').trim();
      const docRecordType = (doc.recordClass || '').trim();
      if (
        appliedCatalogCriteria.selectedInstitution !== 'Todas' &&
        docInstitution !== appliedCatalogCriteria.selectedInstitution
      ) {
        return false;
      }
      if (
        appliedCatalogCriteria.selectedCategory !== 'Todo' &&
        docSubFondo !== appliedCatalogCriteria.selectedCategory
      ) {
        return false;
      }
      if (
        appliedCatalogCriteria.selectedRecordType !== 'Todos' &&
        docRecordType !== appliedCatalogCriteria.selectedRecordType
      ) {
        return false;
      }
      if (
        appliedCatalogCriteria.selectedFundId &&
        doc.fundId !== appliedCatalogCriteria.selectedFundId
      ) {
        return false;
      }
      if (!query) {
        return true;
      }

      const searchable = normalizeText(
        [
          doc.title,
          doc.authors || '',
          doc.authorOrIssuer,
          doc.date,
          doc.referenceCode,
          docInstitution,
          doc.fundName,
          docSubFondo,
          docBookCollection,
          docRecordType,
          doc.category,
          doc.summary,
        ].join(' ')
      );
      return searchable.includes(query);
    });
  }, [catalogDocuments, appliedCatalogCriteria]);

  const handleOpenSearchSubpage = () => {
    window.history.replaceState(null, '', '#catalogo');
    setViewMode('search');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleNavigateToPublicSection = (sectionId: string) => {
    const cleanId = sectionId.replace(/^#/, '') || 'inicio';
    window.history.replaceState(null, '', `#${cleanId}`);
    if (viewMode !== 'public') {
      setViewMode('public');
      window.setTimeout(() => {
        if (cleanId === 'inicio') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const target = document.getElementById(cleanId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return;
    }
    if (cleanId === 'inicio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(cleanId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleExecuteCatalogSearch = () => {
    setGazettePage(1);
    setAppliedCatalogCriteria((prev) => ({
      searchQuery,
      catalogScope,
      gazetteTypeFilter,
      gazetteYearFilter,
      articleTypeFilter,
      articlePublicationFilter,
      articleYearFilter,
      selectedInstitution,
      selectedCategory,
      selectedRecordType,
      selectedFundId,
      searchNonce: prev.searchNonce + 1,
    }));
  };

  const handleResetCatalogFilters = () => {
    setSearchQuery('');
    setCatalogScope('all');
    setGazetteTypeFilter('');
    setGazetteYearFilter('');
    setArticleTypeFilter('');
    setArticlePublicationFilter('');
    setArticleYearFilter('');
    setSelectedInstitution('Todas');
    setSelectedCategory('Todo');
    setSelectedRecordType('Todos');
    setSelectedFundId(null);
    setGazettePage(1);
    setGazetteSearchResult(null);
    setGazetteError('');
    setAppliedCatalogCriteria(INITIAL_COMMITTED_CATALOG_CRITERIA);
  };

  const handleExploreFund = (fund: CollectionFund) => {
    setSelectedFundId(fund.id);
    setSelectedInstitution('Todas');
    setSelectedCategory('Todo');
    setSelectedRecordType('Todos');
    setCatalogScope('all');
    setGazetteTypeFilter('');
    setGazetteYearFilter('');
    setArticleTypeFilter('');
    setArticlePublicationFilter('');
    setArticleYearFilter('');
    setGazettePage(1);
    setSearchQuery('');
    setAppliedCatalogCriteria((prev) => ({
      ...INITIAL_COMMITTED_CATALOG_CRITERIA,
      selectedFundId: fund.id,
      searchNonce: prev.searchNonce + 1,
    }));
    handleOpenSearchSubpage();
  };

  const handleSelectInstitutionBranch = (institutionName: string) => {
    const matched = availableInstitutions.find(
      (inst) => inst.toLowerCase() === institutionName.trim().toLowerCase()
    );
    const nextInstitution = matched ?? 'Todas';
    setSelectedInstitution(nextInstitution);
    setSelectedFundId(null);
    setSelectedCategory('Todo');
    setSelectedRecordType('Todos');
    setCatalogScope('all');
    setGazetteTypeFilter('');
    setGazetteYearFilter('');
    setArticleTypeFilter('');
    setArticlePublicationFilter('');
    setArticleYearFilter('');
    setGazettePage(1);
    setSearchQuery('');
    setAppliedCatalogCriteria((prev) => ({
      ...INITIAL_COMMITTED_CATALOG_CRITERIA,
      selectedInstitution: nextInstitution,
      searchNonce: prev.searchNonce + 1,
    }));
    handleOpenSearchSubpage();
  };

  const addItemToBasket = (item: ReservedItem): boolean => {
    const exists = basketItems.some((existing) => existing.id === item.id);
    if (exists) {
      setBasketWarning('');
      return true;
    }
    if (basketItems.length > 0) {
      const currentInst = (basketItems[0].institution || 'Acervo Histórico').trim();
      const incomingInst = (item.institution || 'Acervo Histórico').trim();
      if (currentInst.toLowerCase() !== incomingInst.toLowerCase()) {
        setBasketWarning(
          `Solo puede reservar documentos de una misma institución por cada reserva. Su carpeta actual pertenece a «${currentInst}» y la pieza seleccionada corresponde a «${incomingInst}».`
        );
        return false;
      }
    }
    if (basketItems.length >= maxBasketItems) {
      setBasketWarning(
        `Ha alcanzado el límite de ${maxBasketItems} documentos o libros por turno en Sala de Lectura.`
      );
      return false;
    }
    setBasketWarning('');
    setBasketItems((prev) => [...prev, item]);
    return true;
  };

  const handleToggleBasketDoc = (doc: ArchivalDocument) => {
    const exists = basketItems.some((item) => item.id === doc.id);
    if (exists) {
      setBasketItems((prev) => prev.filter((item) => item.id !== doc.id));
      setBasketWarning('');
      return;
    }
    addItemToBasket(toReservedItem(doc));
  };

  const handleToggleGazetteBasketItem = (record: ExternalGazetteRecord) => {
    const item = toReservedItemFromGazette(record);
    const exists = basketItems.some((existing) => existing.id === item.id);
    if (exists) {
      setBasketItems((prev) => prev.filter((existing) => existing.id !== item.id));
      setBasketWarning('');
      return;
    }
    addItemToBasket(item);
  };

  const getInspectableAsReservedItem = (record: InspectableRecord): ReservedItem => {
    if (record.kind === 'document') {
      return toReservedItem(record.data);
    }
    return {
      id: record.data.id,
      title: record.data.title,
      referenceCode: record.data.referenceCode,
      category: 'Gacetas Oficiales',
      fundName: record.data.fundName,
      institution: 'Acervo Histórico',
    };
  };

  const handleRequestConsultationFromRecord = (record: InspectableRecord) => {
    const item = getInspectableAsReservedItem(record);
    const added = addItemToBasket(item);
    if (!added) return;
    setInspectableRecord(null);
    setReservationOpen(true);
  };

  const handleRequestConsultationFromBulletin = (referenceCode: string) => {
    const matchedDoc = catalogDocuments.find(
      (doc) => doc.referenceCode === referenceCode
    );
    let added = true;
    if (matchedDoc) {
      added = addItemToBasket(toReservedItem(matchedDoc));
    } else if (FEATURED_PIECE.referenceCode === referenceCode) {
      added = addItemToBasket({
        id: FEATURED_PIECE.id,
        title: FEATURED_PIECE.title,
        referenceCode: FEATURED_PIECE.referenceCode,
        category: 'Gacetas Oficiales',
        fundName: FEATURED_PIECE.fundName,
        institution: 'Acervo Histórico',
      });
    }
    if (!added) return;
    setSelectedBulletin(null);
    setReservationOpen(true);
  };

  const handleOpenAdmin = () => {
    window.history.replaceState(null, '', '#admin');
    setViewMode('admin');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleExitAdmin = () => {
    window.history.replaceState(null, '', '#inicio');
    setViewMode('public');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (viewMode === 'admin') {
    return (
      <>
        <AdminPortal onExitAdmin={handleExitAdmin} />
        <AuthorContactModal />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F7] text-[#1A1A1A]">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#0F2C59] focus:text-white focus:rounded-md focus:text-sm"
      >
        Ir al contenido principal
      </a>

      <Header
        onOpenCatalog={handleOpenSearchSubpage}
        isCatalogActive={viewMode === 'search'}
        onNavigateToSection={handleNavigateToPublicSection}
        onOpenAdmin={handleOpenAdmin}
      />

      <main id="contenido-principal" className="flex-1">
        {viewMode === 'search' ? (
          <CatalogSearchSubpage
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            catalogScope={catalogScope}
            onSelectCatalogScope={setCatalogScope}
            publicExternalSources={publicExternalSources}
            gazetteTypeFilter={gazetteTypeFilter}
            onSelectGazetteType={setGazetteTypeFilter}
            gazetteYearFilter={gazetteYearFilter}
            onSelectGazetteYear={setGazetteYearFilter}
            articleTypeFilter={articleTypeFilter}
            onSelectArticleType={setArticleTypeFilter}
            articlePublicationFilter={articlePublicationFilter}
            onSelectArticlePublication={setArticlePublicationFilter}
            articleYearFilter={articleYearFilter}
            onSelectArticleYear={setArticleYearFilter}
            appliedCriteria={appliedCatalogCriteria}
            onExecuteSearch={handleExecuteCatalogSearch}
            onResetAllFilters={handleResetCatalogFilters}
            gazettePage={gazettePage}
            onChangeGazettePage={setGazettePage}
            gazetteSearchResult={gazetteSearchResult}
            gazetteLoading={gazetteLoading}
            gazetteError={gazetteError}
            onSelectGazetteRecord={(record) => {
              if (record.schemaType === 'scientific_articles') {
                setSelectedScientificArticle(record);
              } else {
                setSelectedGazetteRecord(record);
              }
            }}
            onToggleGazetteBasketItem={handleToggleGazetteBasketItem}
            selectedInstitution={selectedInstitution}
            availableInstitutions={availableInstitutions}
            onSelectInstitution={(inst) => {
              setSelectedInstitution(inst);
              setSelectedFundId(null);
            }}
            selectedCategory={selectedCategory}
            availableCollections={availableCollections}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              setSelectedFundId(null);
            }}
            selectedRecordType={selectedRecordType}
            availableRecordTypes={availableRecordTypes}
            onSelectRecordType={(recordType) => {
              setSelectedRecordType(recordType);
              setSelectedFundId(null);
            }}
            selectedFundId={selectedFundId}
            onClearFundFilter={() => setSelectedFundId(null)}
            filteredDocuments={filteredDocuments}
            totalCount={catalogDocuments.length}
            onSelectDocument={(doc) => setInspectableRecord({ kind: 'document', data: doc })}
            basketItems={basketItems}
            maxBasketItems={maxBasketItems}
            basketWarning={basketWarning}
            onToggleBasketItem={handleToggleBasketDoc}
            onOpenReservationModal={() => setReservationOpen(true)}
            onBackToPortal={() => handleNavigateToPublicSection('inicio')}
          />
        ) : (
          <>
            <HeroSection
              totalCount={catalogDocuments.length}
              institutionCount={
                availableInstitutions.length > 0
                  ? availableInstitutions.length
                  : configuredInstitutions.length
              }
              hours={institutionInfo.hours}
              onOpenSearchSubpage={handleOpenSearchSubpage}
              onOpenReservationModal={() => setReservationOpen(true)}
              onOpenGuidedTourModal={() => setGuidedTourOpen(true)}
            />

            <InstitutionalMetrics onSelectInstitution={handleSelectInstitutionBranch} />

            <CollectionsSection
              activeFundId={selectedFundId}
              onExploreFund={handleExploreFund}
            />

            <FeaturedPieceSection
              onOpenFeaturedModal={() =>
                setInspectableRecord({ kind: 'featured', data: FEATURED_PIECE })
              }
            />

            <ArchiveNetworkSection members={configuredArchiveNetwork} />

            <HistoricalBulletinSection
              entries={publishedBlogPosts}
              thematicLines={configuredBlogThematicLines}
              selectedTag={selectedBlogTag}
              onSelectTag={setSelectedBlogTag}
              onSelectEntry={(entry) => {
                setSelectedBulletinVariant('blog');
                setSelectedBulletin(entry);
              }}
            />

            <PressEventsSection
              entries={publishedPressPosts}
              pressCategories={configuredPressCategories}
              selectedTag={selectedPressTag}
              onSelectTag={setSelectedPressTag}
              onSelectEntry={(entry) => {
                setSelectedBulletinVariant('press');
                setSelectedBulletin(entry);
              }}
            />

            <ConsultationSection
              institution={institutionInfo}
              onOpenAppointment={() => setReservationOpen(true)}
            />
          </>
        )}
      </main>

      <Footer
        institution={institutionInfo}
        onOpenCatalog={handleOpenSearchSubpage}
        onNavigateToSection={handleNavigateToPublicSection}
        onOpenAppointment={() => setReservationOpen(true)}
        onOpenAdmin={handleOpenAdmin}
      />

      {/* Compact floating reservation shortcut when basket has items */}
      {basketItems.length > 0 && !reservationOpen && (
        <div
          className={`fixed bottom-4 right-4 z-30 ${
            viewMode === 'search' ? 'hidden md:block' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setReservationOpen(true)}
            className="inline-flex items-center gap-2.5 h-11 px-4 text-xs sm:text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] border border-[#B48A3E]/60 rounded-lg shadow-lg transition-colors cursor-pointer"
          >
            <CalendarCheck className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
            <span>
              Carpeta de consulta (
              <span className="font-mono tabular-nums">
                {basketItems.length}/{maxBasketItems}
              </span>
              ) · Confirmar
            </span>
          </button>
        </div>
      )}

      {/* Mobile-only discreet back-to-top floating button */}
      {showScrollTop && !reservationOpen && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Subir al inicio de la página"
          className={`md:hidden fixed right-4 z-30 inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/95 text-[#0F2C59] border border-[#E2E8F0] shadow-md backdrop-blur-sm active:scale-95 transition-transform cursor-pointer ${
            basketItems.length > 0 ? 'bottom-20' : 'bottom-5'
          }`}
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      <DocumentModal
        record={inspectableRecord}
        onClose={() => {
          setInspectableRecord(null);
          setBasketWarning('');
        }}
        basketWarning={basketWarning}
        isInBasket={
          inspectableRecord
            ? basketItems.some(
                (item) => item.id === getInspectableAsReservedItem(inspectableRecord).id
              )
            : false
        }
        onToggleInBasket={() => {
          if (!inspectableRecord) return;
          const item = getInspectableAsReservedItem(inspectableRecord);
          const exists = basketItems.some((b) => b.id === item.id);
          if (exists) {
            setBasketItems((prev) => prev.filter((b) => b.id !== item.id));
            setBasketWarning('');
          } else {
            addItemToBasket(item);
          }
        }}
        onRequestConsultation={() => {
          if (inspectableRecord) {
            handleRequestConsultationFromRecord(inspectableRecord);
          }
        }}
      />

      <GazetteRecordModal
        record={selectedGazetteRecord}
        onClose={() => {
          setSelectedGazetteRecord(null);
          setBasketWarning('');
        }}
        basketWarning={basketWarning}
        isInBasket={
          selectedGazetteRecord
            ? basketItems.some((item) => item.id === selectedGazetteRecord.id)
            : false
        }
        onToggleInBasket={(item) => {
          const exists = basketItems.some((b) => b.id === item.id);
          if (exists) {
            setBasketItems((prev) => prev.filter((b) => b.id !== item.id));
            setBasketWarning('');
          } else {
            addItemToBasket(item);
          }
        }}
        onRequestConsultation={(item) => {
          const added = addItemToBasket(item);
          if (!added) return;
          setSelectedGazetteRecord(null);
          setReservationOpen(true);
        }}
      />

      <ScientificArticleRecordModal
        record={selectedScientificArticle}
        onClose={() => {
          setSelectedScientificArticle(null);
          setBasketWarning('');
        }}
        basketWarning={basketWarning}
        isInBasket={
          selectedScientificArticle
            ? basketItems.some((item) => item.id === selectedScientificArticle.id)
            : false
        }
        onToggleInBasket={(item) => {
          const exists = basketItems.some((b) => b.id === item.id);
          if (exists) {
            setBasketItems((prev) => prev.filter((b) => b.id !== item.id));
            setBasketWarning('');
          } else {
            addItemToBasket(item);
          }
        }}
        onRequestConsultation={(item) => {
          const added = addItemToBasket(item);
          if (!added) return;
          setSelectedScientificArticle(null);
          setReservationOpen(true);
        }}
      />

      <BulletinModal
        entry={selectedBulletin}
        institution={institutionInfo}
        variant={selectedBulletinVariant}
        basketWarning={basketWarning}
        onClose={() => {
          setSelectedBulletin(null);
          setBasketWarning('');
        }}
        onSelectTag={(tag) => {
          if (selectedBulletinVariant === 'press') {
            setSelectedPressTag(tag);
          } else {
            setSelectedBlogTag(tag);
          }
          setSelectedBulletin(null);
          document
            .getElementById(selectedBulletinVariant === 'press' ? 'prensa' : 'blog')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onRequestConsultation={handleRequestConsultationFromBulletin}
      />

      <ReservationModal
        isOpen={reservationOpen}
        catalogDocuments={catalogDocuments}
        configuredInstitutions={
          availableInstitutions.length > 0
            ? availableInstitutions
            : configuredInstitutions
        }
        publicReservationsEnabled={institutionInfo.publicReservationsEnabled ?? true}
        basketItems={basketItems}
        maxItems={maxBasketItems}
        onRemoveItem={(id) => {
          setBasketItems((prev) => prev.filter((item) => item.id !== id));
          setBasketWarning('');
        }}
        onAddItem={(item) => addItemToBasket(item)}
        onClearBasket={() => {
          setBasketItems([]);
          setBasketWarning('');
        }}
        onReservationCreated={() => void loadPublicState()}
        onClose={() => setReservationOpen(false)}
      />

      <GuidedTourModal
        isOpen={guidedTourOpen}
        configuredInstitutions={
          availableInstitutions.length > 0
            ? availableInstitutions
            : configuredInstitutions
        }
        guidedToursEnabled={institutionInfo.guidedToursEnabled ?? true}
        maxAttendeesFallback={institutionInfo.maxGuidedTourAttendeesPerSlot ?? 40}
        institutionName={institutionInfo.name}
        institutionCity={institutionInfo.city}
        institutionAddress={institutionInfo.address}
        institutionPhone={institutionInfo.phone}
        institutionEmail={institutionInfo.email}
        onClose={() => setGuidedTourOpen(false)}
      />

      {unsubscribeModal?.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-baja-titulo"
          onClick={() => setUnsubscribeModal(null)}
        >
          <div
            className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-md overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0F2C59] px-5 py-4 flex items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-2.5">
                {unsubscribeModal.status === 'error' ? (
                  <AlertCircle className="w-5 h-5 text-[#FDE68A]" aria-hidden="true" />
                ) : unsubscribeModal.status === 'resubscribed' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#86EFAC]" aria-hidden="true" />
                ) : (
                  <MailX className="w-5 h-5 text-[#E6C98F]" aria-hidden="true" />
                )}
                <h2
                  id="modal-baja-titulo"
                  className="font-serif text-lg font-semibold"
                >
                  {unsubscribeModal.status === 'loading'
                    ? 'Procesando solicitud'
                    : unsubscribeModal.status === 'resubscribed'
                      ? 'Autorización reactivada'
                      : unsubscribeModal.status === 'error'
                        ? 'Enlace no verificado'
                        : 'Baja automática confirmada'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUnsubscribeModal(null)}
                aria-label="Cerrar notificación"
                className="p-1 text-white/80 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-3.5 py-2.5">
                <p className="text-[11px] uppercase tracking-wider text-[#4A5568]">
                  Correo electrónico
                </p>
                <p className="text-sm font-medium text-[#0F2C59] break-all">
                  {unsubscribeModal.email}
                </p>
              </div>

              <p className="text-sm text-[#1A1A1A] leading-relaxed">
                {unsubscribeModal.message}
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0]">
                {unsubscribeModal.status === 'unsubscribed' && (
                  <button
                    type="button"
                    disabled={unsubscribeModal.processingAction}
                    onClick={() => void handleReactivateFromUnsubscribeModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-white border border-[#CBD5E1] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {unsubscribeModal.processingAction
                        ? 'Reactivando...'
                        : 'Reactivar autorización'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUnsubscribeModal(null)}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer"
                >
                  Volver al portal
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AuthorContactModal />
    </div>
  );
}
