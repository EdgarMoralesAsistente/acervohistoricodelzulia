import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { BulletinModal } from './components/BulletinModal';
import { CollectionsSection } from './components/CollectionsSection';
import { ConsultationSection } from './components/ConsultationSection';
import { DocumentModal, type InspectableRecord } from './components/DocumentModal';
import { FeaturedPieceSection } from './components/FeaturedPieceSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { HistoricalBulletinSection } from './components/HistoricalBulletinSection';
import { InstitutionalMetrics } from './components/InstitutionalMetrics';
import { ReservationModal } from './components/ReservationModal';
import {
  ARCHIVAL_DOCUMENTS,
  BULLETIN_ENTRIES,
  FEATURED_PIECE,
  INSTITUTION_INFO,
} from './data/collections';
import type {
  ArchivalDocument,
  BulletinEntry,
  CollectionFund,
  DocumentCategory,
  FundId,
  InstitutionInfo,
  ReservedItem,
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
  };
}

export default function App() {
  const [viewMode, setViewMode] = useState<'public' | 'admin'>(() =>
    window.location.hash === '#admin' ? 'admin' : 'public'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory>('Todo');
  const [selectedFundId, setSelectedFundId] = useState<FundId | null>(null);
  const [inspectableRecord, setInspectableRecord] = useState<InspectableRecord | null>(null);
  const [selectedBulletin, setSelectedBulletin] = useState<BulletinEntry | null>(null);
  const [selectedBlogTag, setSelectedBlogTag] = useState<string | null>(null);
  const [publishedBlogPosts, setPublishedBlogPosts] =
    useState<BulletinEntry[]>(BULLETIN_ENTRIES);
  const [catalogDocuments, setCatalogDocuments] =
    useState<ArchivalDocument[]>(ARCHIVAL_DOCUMENTS);
  const [institutionInfo, setInstitutionInfo] = useState<
    InstitutionInfo & { publicReservationsEnabled?: boolean }
  >(INSTITUTION_INFO);

  const [basketItems, setBasketItems] = useState<ReservedItem[]>([]);
  const [maxBasketItems, setMaxBasketItems] = useState<number>(5);
  const [basketWarning, setBasketWarning] = useState<string>('');
  const [reservationOpen, setReservationOpen] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleHashChange = () => {
      setViewMode(window.location.hash === '#admin' ? 'admin' : 'public');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const loadPublicState = useCallback(async () => {
    try {
      const ts = Date.now();
      const [availRes, contentRes] = await Promise.all([
        fetch(`/api/availability?_t=${ts}`, { cache: 'no-store' }),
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
          catalogDocuments?: ArchivalDocument[];
          institution?: InstitutionInfo & { publicReservationsEnabled?: boolean };
        };
        if (Array.isArray(contentData.blogPosts)) {
          setPublishedBlogPosts(contentData.blogPosts);
        }
        if (Array.isArray(contentData.catalogDocuments)) {
          setCatalogDocuments(contentData.catalogDocuments);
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
    if (viewMode !== 'public') return;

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

  const filteredDocuments = useMemo(() => {
    const query = normalizeText(searchQuery.trim());

    return catalogDocuments.filter((doc) => {
      if (selectedCategory !== 'Todo' && doc.category !== selectedCategory) {
        return false;
      }
      if (selectedFundId && doc.fundId !== selectedFundId) {
        return false;
      }
      if (!query) {
        return true;
      }

      const searchable = normalizeText(
        [
          doc.title,
          doc.authorOrIssuer,
          doc.date,
          doc.referenceCode,
          doc.fundName,
          doc.category,
          doc.summary,
        ].join(' ')
      );
      return searchable.includes(query);
    });
  }, [catalogDocuments, searchQuery, selectedCategory, selectedFundId]);

  const handleOpenCatalog = () => {
    const catalogElement = document.getElementById('catalogo');
    if (catalogElement) {
      catalogElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 300);
  };

  const handleNavigateToLibrary = () => {
    const libraryElement = document.getElementById('biblioteca');
    if (libraryElement) {
      libraryElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleExploreFund = (fund: CollectionFund) => {
    setSelectedFundId(fund.id);
    setSelectedCategory('Todo');
    setSearchQuery('');
    const catalogElement = document.getElementById('catalogo');
    if (catalogElement) {
      catalogElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const addItemToBasket = (item: ReservedItem): boolean => {
    const exists = basketItems.some((existing) => existing.id === item.id);
    if (exists) {
      setBasketWarning('');
      return true;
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
    };
  };

  const handleRequestConsultationFromRecord = (record: InspectableRecord) => {
    const item = getInspectableAsReservedItem(record);
    addItemToBasket(item);
    setInspectableRecord(null);
    setReservationOpen(true);
  };

  const handleRequestConsultationFromBulletin = (referenceCode: string) => {
    const matchedDoc = catalogDocuments.find(
      (doc) => doc.referenceCode === referenceCode
    );
    if (matchedDoc) {
      addItemToBasket(toReservedItem(matchedDoc));
    } else if (FEATURED_PIECE.referenceCode === referenceCode) {
      addItemToBasket({
        id: FEATURED_PIECE.id,
        title: FEATURED_PIECE.title,
        referenceCode: FEATURED_PIECE.referenceCode,
        category: 'Gacetas Oficiales',
        fundName: FEATURED_PIECE.fundName,
      });
    }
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
    return <AdminPortal onExitAdmin={handleExitAdmin} />;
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
        onOpenCatalog={handleOpenCatalog}
        onNavigateToLibrary={handleNavigateToLibrary}
        onOpenAdmin={handleOpenAdmin}
      />

      <main id="contenido-principal" className="flex-1">
        <HeroSection
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedCategory={selectedCategory}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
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
          searchInputRef={searchInputRef}
        />

        <InstitutionalMetrics />

        <CollectionsSection
          activeFundId={selectedFundId}
          onExploreFund={handleExploreFund}
        />

        <FeaturedPieceSection
          onOpenFeaturedModal={() =>
            setInspectableRecord({ kind: 'featured', data: FEATURED_PIECE })
          }
        />

        <HistoricalBulletinSection
          entries={publishedBlogPosts}
          selectedTag={selectedBlogTag}
          onSelectTag={setSelectedBlogTag}
          onSelectEntry={(entry) => setSelectedBulletin(entry)}
        />

        <ConsultationSection
          institution={institutionInfo}
          onOpenAppointment={() => setReservationOpen(true)}
        />
      </main>

      <Footer
        institution={institutionInfo}
        onOpenCatalog={handleOpenCatalog}
        onOpenAppointment={() => setReservationOpen(true)}
        onOpenAdmin={handleOpenAdmin}
      />

      {/* Compact floating reservation shortcut when basket has items */}
      {basketItems.length > 0 && !reservationOpen && (
        <div className="fixed bottom-4 right-4 z-30">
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

      <DocumentModal
        record={inspectableRecord}
        onClose={() => setInspectableRecord(null)}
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

      <BulletinModal
        entry={selectedBulletin}
        onClose={() => setSelectedBulletin(null)}
        onSelectTag={(tag) => {
          setSelectedBlogTag(tag);
          setSelectedBulletin(null);
          document.getElementById('boletin')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onRequestConsultation={handleRequestConsultationFromBulletin}
      />

      <ReservationModal
        isOpen={reservationOpen}
        catalogDocuments={catalogDocuments}
        publicReservationsEnabled={institutionInfo.publicReservationsEnabled ?? true}
        basketItems={basketItems}
        maxItems={maxBasketItems}
        onRemoveItem={(id) => {
          setBasketItems((prev) => prev.filter((item) => item.id !== id));
          setBasketWarning('');
        }}
        onAddItem={(item) => addItemToBasket(item)}
        onClearBasket={() => setBasketItems([])}
        onReservationCreated={() => void loadPublicState()}
        onClose={() => setReservationOpen(false)}
      />
    </div>
  );
}
