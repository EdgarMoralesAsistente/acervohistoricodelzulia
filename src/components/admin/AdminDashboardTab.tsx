import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Cake,
  FilePlus2,
  Landmark,
  Mail,
  Megaphone,
  RefreshCw,
  ScrollText,
  Tag,
  X,
} from 'lucide-react';
import type {
  AvailabilityConfig,
  BlogArticleRecord,
  ExternalGazetteAnalyticsBucket,
  ExternalGazettesAnalyticsResponse,
  ExternalSheetSourceConfig,
  GuidedTourRecord,
  InventoryRecord,
  NewsletterSubscriberRecord,
  ReadingRoomLoan,
  ReadingRoomReservation,
  RegisteredUser,
  ReservationStatus,
  StaffAccount,
  UserProfileType,
} from '../../types/archive';
import {
  collectBirthdayContacts,
  formatBirthdayDayMonth,
} from '../../utils/birthdays';

interface AdminDashboardTabProps {
  authToken?: string;
  reservations: ReadingRoomReservation[];
  loans: ReadingRoomLoan[];
  registeredUsers: RegisteredUser[];
  staffAccounts?: StaffAccount[];
  blogPosts: BlogArticleRecord[];
  pressPosts?: BlogArticleRecord[];
  inventory?: InventoryRecord[];
  guidedTours?: GuidedTourRecord[];
  newsletterSubscribers?: NewsletterSubscriberRecord[];
  availability: AvailabilityConfig | null;
  externalGazetteSources?: ExternalSheetSourceConfig[];
  canOpenGazettes?: boolean;
  canOpenSheetsConfig?: boolean;
  onNavigateTab: (
    tab:
      | 'reservations'
      | 'loans'
      | 'inventory'
      | 'gazettes'
      | 'scientific-articles'
      | 'blog'
      | 'press'
      | 'reports'
      | 'config-users'
      | 'config-sheets'
  ) => void;
  onPrepareBirthdayEmail?: (recipientId?: string) => void;
}

function getStatusClasses(status: ReservationStatus): string {
  switch (status) {
    case 'Confirmada':
      return 'text-[#166534] bg-[#F0FDF4] border-[#BBF7D0]';
    case 'En sala':
      return 'text-[#0F2C59] bg-[#EFF6FF] border-[#BFDBFE]';
    case 'Pendiente':
      return 'text-[#92400E] bg-[#FFFBEB] border-[#FDE68A]';
    case 'Completada':
      return 'text-[#334155] bg-[#F1F5F9] border-[#CBD5E1]';
    case 'Cancelada':
      return 'text-[#991B1B] bg-[#FEF2F2] border-[#FECACA]';
  }
}

const PROFILE_ORDER: UserProfileType[] = [
  'Historiador',
  'Investigador',
  'Estudiante universitario',
  'Estudiante de secundaria',
  'Estudiante de primaria',
];

export function AdminDashboardTab({
  authToken = '',
  reservations,
  loans,
  registeredUsers,
  staffAccounts = [],
  blogPosts,
  pressPosts = [],
  inventory = [],
  guidedTours = [],
  newsletterSubscribers = [],
  availability,
  externalGazetteSources = [],
  canOpenGazettes = true,
  canOpenSheetsConfig = true,
  onNavigateTab,
  onPrepareBirthdayEmail,
}: AdminDashboardTabProps) {
  const [selectedCloudTagKey, setSelectedCloudTagKey] = useState<string | null>(null);
  const [gazettesAnalytics, setGazettesAnalytics] =
    useState<ExternalGazettesAnalyticsResponse | null>(null);
  const [loadingGazettes, setLoadingGazettes] = useState<boolean>(false);
  const [gazettesError, setGazettesError] = useState<string>('');

  const loadGazettesAnalytics = useCallback(
    async (forceRefresh = false) => {
      if (!authToken) return;
      setLoadingGazettes(true);
      setGazettesError('');
      try {
        const query = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(`/api/admin/external-sheets/analytics${query}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = (await res.json()) as ExternalGazettesAnalyticsResponse & {
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(
            data.error || 'No se pudieron consultar las métricas de Gacetas Oficiales.'
          );
        }
        setGazettesAnalytics(data);
      } catch (err) {
        setGazettesError(
          err instanceof Error
            ? err.message
            : 'No se pudieron consultar las métricas de Gacetas Oficiales.'
        );
      } finally {
        setLoadingGazettes(false);
      }
    },
    [authToken]
  );

  useEffect(() => {
    void loadGazettesAnalytics(false);
  }, [loadGazettesAnalytics]);

  const gazettesSummary = useMemo(() => {
    const sourcesList = (gazettesAnalytics?.sources ?? []).filter(
      (s) => s.schemaType !== 'scientific_articles'
    );
    const decreesSource =
      sourcesList.find((s) => s.schemaType === 'decrees') ?? null;
    const naturalizationsSource =
      sourcesList.find((s) => s.schemaType === 'naturalizations') ?? null;

    const gazetteExternalConfigs = externalGazetteSources.filter(
      (s) => s.schemaType !== 'scientific_articles'
    );
    const fallbackConfigured = gazetteExternalConfigs.filter((s) =>
      Boolean(s.sourceUrl?.trim())
    );
    const fallbackDecreesRows = gazetteExternalConfigs
      .filter((s) => s.schemaType === 'decrees')
      .reduce((sum, s) => sum + (s.lastRowCount || 0), 0);
    const fallbackNatRows = gazetteExternalConfigs
      .filter((s) => s.schemaType === 'naturalizations')
      .reduce((sum, s) => sum + (s.lastRowCount || 0), 0);

    const configuredSourcesCount =
      gazettesAnalytics?.configuredSourcesCount ?? fallbackConfigured.length;
    const publicEnabledCount =
      gazettesAnalytics?.publicEnabledCount ??
      fallbackConfigured.filter((s) => s.enabledInPublicCatalog).length;
    const totalRecords =
      gazettesAnalytics?.totalRecords ??
      gazetteExternalConfigs.reduce((sum, s) => sum + (s.lastRowCount || 0), 0);
    const decreesTotal =
      gazettesAnalytics?.decreesTotal ?? fallbackDecreesRows;
    const naturalizationsTotal =
      gazettesAnalytics?.naturalizationsTotal ?? fallbackNatRows;
    const ordinaryTotal = gazettesAnalytics?.ordinaryTotal ?? 0;
    const extraordinaryTotal = gazettesAnalytics?.extraordinaryTotal ?? 0;
    const uniqueGazettesTotal = gazettesAnalytics?.uniqueGazettesTotal ?? 0;
    const withImageTotal = gazettesAnalytics?.withImageTotal ?? 0;

    const fullCoverageRows = sourcesList
      .filter((s) => s.statsGranularity === 'full')
      .reduce((sum, s) => sum + s.totalRows, 0);
    const withImagePct =
      fullCoverageRows > 0
        ? Math.round((withImageTotal / fullCoverageRows) * 100)
        : 0;

    const minYears = sourcesList
      .map((s) => s.yearMin)
      .filter(Boolean)
      .sort();
    const maxYears = sourcesList
      .map((s) => s.yearMax)
      .filter(Boolean)
      .sort();
    const yearRange =
      minYears.length > 0 && maxYears.length > 0
        ? minYears[0] === maxYears[maxYears.length - 1]
          ? minYears[0]
          : `${minYears[0]}–${maxYears[maxYears.length - 1]}`
        : '';

    const hasCountOnlyLargeSources = sourcesList.some(
      (s) => s.configured && s.statsGranularity === 'count_only'
    );
    const hasAnyFullStats = sourcesList.some((s) => s.statsGranularity === 'full');

    return {
      sourcesList,
      decreesSource,
      naturalizationsSource,
      configuredSourcesCount,
      publicEnabledCount,
      totalRecords,
      decreesTotal,
      naturalizationsTotal,
      ordinaryTotal,
      extraordinaryTotal,
      uniqueGazettesTotal,
      withImageTotal,
      withImagePct,
      fullCoverageRows,
      yearRange,
      hasCountOnlyLargeSources,
      hasAnyFullStats,
    };
  }, [gazettesAnalytics, externalGazetteSources]);

  const scientificSummary = useMemo(() => {
    const sourcesList = (gazettesAnalytics?.sources ?? []).filter(
      (s) => s.schemaType === 'scientific_articles'
    );
    const configuredConfigs = externalGazetteSources.filter(
      (s) => s.schemaType === 'scientific_articles' && Boolean(s.sourceUrl?.trim())
    );
    const configuredCount =
      gazettesAnalytics?.scientificConfiguredCount ?? configuredConfigs.length;
    const publicEnabledCount =
      gazettesAnalytics?.scientificPublicEnabledCount ??
      configuredConfigs.filter((s) => s.enabledInPublicCatalog).length;
    const articlesTotal =
      gazettesAnalytics?.scientificArticlesTotal ??
      configuredConfigs.reduce((sum, s) => sum + (s.lastRowCount || 0), 0);
    const uniquePublicationsTotal =
      gazettesAnalytics?.scientificUniquePublicationsTotal ?? 0;
    const uniqueAuthorsTotal =
      gazettesAnalytics?.scientificUniqueAuthorsTotal ?? 0;
    const withImageTotal = gazettesAnalytics?.scientificWithImageTotal ?? 0;
    const withPdfTotal = gazettesAnalytics?.scientificWithPdfTotal ?? 0;

    const fullCoverageRows = sourcesList
      .filter((s) => s.statsGranularity === 'full')
      .reduce((sum, s) => sum + s.totalRows, 0);
    const withImagePct =
      fullCoverageRows > 0
        ? Math.round((withImageTotal / fullCoverageRows) * 100)
        : 0;
    const withPdfPct =
      fullCoverageRows > 0
        ? Math.round((withPdfTotal / fullCoverageRows) * 100)
        : 0;

    const mergeBuckets = (
      getter: (src: (typeof sourcesList)[number]) => ExternalGazetteAnalyticsBucket[] | undefined
    ): ExternalGazetteAnalyticsBucket[] => {
      const map = new Map<string, number>();
      for (const s of sourcesList) {
        if (s.statsGranularity !== 'full') continue;
        for (const b of getter(s) ?? []) {
          map.set(b.label, (map.get(b.label) ?? 0) + b.count);
        }
      }
      return Array.from(map.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'))
        .slice(0, 6);
    };

    const minYears = sourcesList.map((s) => s.yearMin).filter(Boolean).sort();
    const maxYears = sourcesList.map((s) => s.yearMax).filter(Boolean).sort();
    const yearRange =
      minYears.length > 0 && maxYears.length > 0
        ? minYears[0] === maxYears[maxYears.length - 1]
          ? minYears[0]
          : `${minYears[0]}–${maxYears[maxYears.length - 1]}`
        : '';

    return {
      sourcesList,
      configuredCount,
      publicEnabledCount,
      articlesTotal,
      uniquePublicationsTotal,
      uniqueAuthorsTotal,
      withImageTotal,
      withPdfTotal,
      withImagePct,
      withPdfPct,
      fullCoverageRows,
      yearRange,
      hasAnyFullStats: sourcesList.some((s) => s.statsGranularity === 'full'),
      publicationTypeBreakdown: mergeBuckets((s) => s.publicationTypeBreakdown),
      topPublications: mergeBuckets((s) => s.topPublications),
      topSubjects: mergeBuckets((s) => s.topSubjects),
      topYears: mergeBuckets((s) => s.topYears),
      topAuthors: mergeBuckets((s) => s.topEntities),
    };
  }, [gazettesAnalytics, externalGazetteSources]);
  const birthdayContacts = useMemo(
    () => collectBirthdayContacts(registeredUsers, staffAccounts),
    [registeredUsers, staffAccounts]
  );
  const todayBirthdayContacts = useMemo(
    () => birthdayContacts.filter((c) => c.isToday),
    [birthdayContacts]
  );
  const upcomingBirthdayContacts = useMemo(
    () => birthdayContacts.filter((c) => !c.isToday && c.daysUntil <= 30),
    [birthdayContacts]
  );
  const analytics = useMemo(() => {
    const totalRes = reservations.length;
    const pendingRes = reservations.filter((r) => r.status === 'Pendiente').length;
    const confirmedOrInRoom = reservations.filter(
      (r) => r.status === 'Confirmada' || r.status === 'En sala'
    ).length;
    const completedRes = reservations.filter((r) => r.status === 'Completada').length;
    const cancelledRes = reservations.filter((r) => r.status === 'Cancelada').length;

    const nonCancelled = totalRes - cancelledRes;
    const fulfillmentRate =
      nonCancelled > 0 ? Math.round((completedRes / nonCancelled) * 100) : 0;

    const totalRequestedItems = reservations
      .filter((r) => r.status !== 'Cancelada')
      .reduce((sum, r) => sum + r.items.length, 0);
    const avgItems =
      nonCancelled > 0 ? (totalRequestedItems / nonCancelled).toFixed(1) : '0.0';

    const activeLoans = loans.filter(
      (l) => l.status === 'Activo en sala' || l.status === 'Devolución parcial'
    );
    const pendingDeliveryLoans = loans.filter((l) => l.status === 'Por entregar').length;
    const returnedLoans = loans.filter((l) => l.status === 'Devuelto').length;
    const itemsCurrentlyOut = activeLoans.reduce(
      (sum, l) =>
        sum +
        l.items.filter(
          (i) => i.itemStatus === 'Entregado en sala' || i.itemStatus === 'Con observación'
        ).length,
      0
    );

    const dailySlotCapacity =
      availability?.timeSlots
        .filter((s) => s.enabled)
        .reduce((sum, s) => sum + s.capacity, 0) || 12;
    const weeklyCapacity =
      dailySlotCapacity * (availability?.enabledWeekdays.length || 5);
    const occupancyPct =
      weeklyCapacity > 0
        ? Math.min(100, Math.round(((pendingRes + confirmedOrInRoom) / weeklyCapacity) * 100))
        : 0;

    const fundCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    const itemCounts = new Map<
      string,
      {
        referenceCode: string;
        title: string;
        fundName: string;
        institution: string;
        category: string;
        count: number;
      }
    >();

    for (const res of reservations) {
      if (res.status === 'Cancelada') continue;
      for (const item of res.items) {
        fundCounts.set(item.fundName, (fundCounts.get(item.fundName) ?? 0) + 1);
        categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
        const existing = itemCounts.get(item.referenceCode);
        if (existing) {
          existing.count += 1;
        } else {
          itemCounts.set(item.referenceCode, {
            referenceCode: item.referenceCode,
            title: item.title,
            fundName: item.fundName,
            institution: item.institution || 'Acervo Histórico',
            category: item.category,
            count: 1,
          });
        }
      }
    }

    const fundBreakdown = Array.from(fundCounts.entries())
      .map(([fundName, count]) => ({ fundName, count }))
      .sort((a, b) => b.count - a.count);

    const categoryBreakdown = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const topItems = Array.from(itemCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const profileBreakdown = PROFILE_ORDER.map((profile) => ({
      profile,
      count: registeredUsers.filter((u) => u.profile === profile).length,
    }));

    const statusCounts: Array<{ status: ReservationStatus; count: number }> = [
      'Pendiente',
      'Confirmada',
      'En sala',
      'Completada',
      'Cancelada',
    ].map((status) => ({
      status: status as ReservationStatus,
      count: reservations.filter((r) => r.status === status).length,
    }));

    const publishedBlogCount = blogPosts.filter((b) => b.status === 'Publicado').length;
    const publishedPressCount = pressPosts.filter((p) => p.status === 'Publicado').length;
    const inReviewPressCount = pressPosts.filter((p) => p.status === 'En revisión').length;
    const draftPressCount = pressPosts.filter((p) => p.status === 'Borrador').length;
    const featuredPressCount = pressPosts.filter(
      (p) => p.status === 'Publicado' && p.isFeatured
    ).length;
    const totalCitedSources = blogPosts.reduce((sum, b) => sum + b.sources.length, 0);
    const totalPressSources = pressPosts.reduce((sum, p) => sum + p.sources.length, 0);
    const pressPublicationRate =
      pressPosts.length > 0
        ? Math.round((publishedPressCount / pressPosts.length) * 100)
        : 0;

    const pressCategoryMap = new Map<
      string,
      { category: string; total: number; published: number }
    >();
    const pressAuthorMap = new Map<
      string,
      { author: string; total: number; published: number }
    >();
    for (const p of pressPosts) {
      const cat = (p.type || '').trim() || 'General';
      const prevCat = pressCategoryMap.get(cat) ?? {
        category: cat,
        total: 0,
        published: 0,
      };
      prevCat.total += 1;
      if (p.status === 'Publicado') prevCat.published += 1;
      pressCategoryMap.set(cat, prevCat);

      const auth = (p.author?.name || '').trim() || 'Prensa AHEZ';
      const prevAuth = pressAuthorMap.get(auth) ?? {
        author: auth,
        total: 0,
        published: 0,
      };
      prevAuth.total += 1;
      if (p.status === 'Publicado') prevAuth.published += 1;
      pressAuthorMap.set(auth, prevAuth);
    }

    const pressCategoryBreakdown = Array.from(pressCategoryMap.values()).sort(
      (a, b) => b.total - a.total || a.category.localeCompare(b.category, 'es')
    );
    const pressAuthorBreakdown = Array.from(pressAuthorMap.values()).sort(
      (a, b) => b.total - a.total || a.author.localeCompare(b.author, 'es')
    );
    const latestPublishedPress = pressPosts
      .filter((p) => p.status === 'Publicado')
      .slice(0, 3);

    const totalSubscribersCount = newsletterSubscribers.length;
    const activeSubscribersCount = newsletterSubscribers.filter(
      (s) => s.status === 'Activo'
    ).length;

    const institutionMap = new Map<
      string,
      { institution: string; recordsCount: number; copiesCount: number }
    >();
    let totalInventoryCopies = 0;
    for (const invItem of inventory) {
      const instName = (invItem.institution || '').trim() || 'Acervo Histórico';
      const copies = Math.max(1, Number(invItem.copiesCount) || 1);
      totalInventoryCopies += copies;
      const prev = institutionMap.get(instName);
      if (prev) {
        prev.recordsCount += 1;
        prev.copiesCount += copies;
      } else {
        institutionMap.set(instName, {
          institution: instName,
          recordsCount: 1,
          copiesCount: copies,
        });
      }
    }
    const institutionBreakdown = Array.from(institutionMap.values()).sort(
      (a, b) =>
        b.recordsCount - a.recordsCount ||
        a.institution.localeCompare(b.institution, 'es')
    );

    return {
      totalRes,
      pendingRes,
      confirmedOrInRoom,
      completedRes,
      fulfillmentRate,
      totalRequestedItems,
      avgItems,
      activeLoansCount: activeLoans.length,
      pendingDeliveryLoans,
      returnedLoans,
      itemsCurrentlyOut,
      occupancyPct,
      fundBreakdown,
      categoryBreakdown,
      topItems,
      profileBreakdown,
      statusCounts,
      publishedBlogCount,
      publishedPressCount,
      inReviewPressCount,
      draftPressCount,
      featuredPressCount,
      totalPressSources,
      pressPublicationRate,
      pressCategoryBreakdown,
      pressAuthorBreakdown,
      latestPublishedPress,
      totalCitedSources,
      totalSubscribersCount,
      activeSubscribersCount,
      institutionBreakdown,
      totalInventoryCopies,
    };
  }, [reservations, loans, registeredUsers, blogPosts, pressPosts, newsletterSubscribers, availability, inventory]);

  const tagCloud = useMemo(() => {
    const bucket = new Map<
      string,
      {
        key: string;
        label: string;
        count: number;
        records: Array<{
          id: string;
          registroId: string;
          title: string;
          recordClass: string;
          institution: string;
        }>;
      }
    >();
    let taggedRecordsCount = 0;

    for (const item of inventory) {
      const seenInItem = new Set<string>();
      const rawTags = Array.isArray(item.contentTags) ? item.contentTags : [];
      let itemHasValidTag = false;

      for (const rawTag of rawTags) {
        const clean = rawTag.trim();
        if (!clean) continue;
        const key = clean.toLocaleLowerCase('es-VE');
        if (seenInItem.has(key)) continue;
        seenInItem.add(key);
        itemHasValidTag = true;

        const existing = bucket.get(key);
        if (existing) {
          existing.count += 1;
          existing.records.push({
            id: item.id,
            registroId: item.registroId,
            title: item.title,
            recordClass: item.recordClass,
            institution: item.institution || 'Acervo Histórico',
          });
          if (
            existing.label === existing.label.toLocaleLowerCase('es-VE') &&
            clean !== clean.toLocaleLowerCase('es-VE')
          ) {
            existing.label = clean;
          }
        } else {
          bucket.set(key, {
            key,
            label: clean,
            count: 1,
            records: [
              {
                id: item.id,
                registroId: item.registroId,
                title: item.title,
                recordClass: item.recordClass,
                institution: item.institution || 'Acervo Histórico',
              },
            ],
          });
        }
      }

      if (itemHasValidTag) {
        taggedRecordsCount += 1;
      }
    }

    const sorted = Array.from(bucket.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'es');
    });

    const visible = sorted.slice(0, 48);
    const maxCount = visible[0]?.count ?? 1;
    const minCount = visible[visible.length - 1]?.count ?? 1;
    const span = Math.max(1, maxCount - minCount);

    const colorPalette = [
      'text-[#0F2C59]',
      'text-[#1A1A1A]',
      'text-[#B48A3E]',
      'text-[#1E3A8A]',
      'text-[#334155]',
    ];

    const styled = visible.map((entry, rank) => {
      const ratio = maxCount === minCount ? 0.55 : (entry.count - minCount) / span;
      const sizeClass =
        ratio >= 0.85
          ? 'text-2xl sm:text-[28px]'
          : ratio >= 0.65
            ? 'text-xl sm:text-2xl'
            : ratio >= 0.45
              ? 'text-lg sm:text-xl'
              : ratio >= 0.25
                ? 'text-base'
                : 'text-xs sm:text-sm';
      const weightClass =
        ratio >= 0.72
          ? 'font-bold'
          : ratio >= 0.42
            ? 'font-semibold'
            : ratio >= 0.2
              ? 'font-medium'
              : 'font-normal';
      const isSerif = ratio >= 0.55;
      const colorClass = colorPalette[rank % colorPalette.length];

      return {
        ...entry,
        sizeClass,
        weightClass,
        isSerif,
        colorClass,
      };
    });

    // Arrange highest-frequency tags near the center so the word cloud reads naturally
    const leftSide: typeof styled = [];
    const rightSide: typeof styled = [];
    styled.forEach((item, idx) => {
      if (idx === 0) return;
      if (idx % 2 === 1) {
        leftSide.unshift(item);
      } else {
        rightSide.push(item);
      }
    });
    const arranged = styled.length > 0 ? [...leftSide, styled[0], ...rightSide] : [];

    return {
      items: arranged,
      totalUniqueTags: sorted.length,
      taggedRecordsCount,
      byKey: bucket,
    };
  }, [inventory]);

  const activeCloudTag = selectedCloudTagKey
    ? tagCloud.byKey.get(selectedCloudTagKey) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#4A5568]">Reservaciones en Sala</p>
            <button
              type="button"
              onClick={() => onNavigateTab('reservations')}
              className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Ver CRM</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F2C59] tabular-nums">
            {analytics.totalRes}
          </p>
          <p className="mt-1.5 text-xs text-[#4A5568] tabular-nums">
            {analytics.pendingRes} pendientes · {analytics.confirmedOrInRoom} activas ·{' '}
            {analytics.fulfillmentRate}% cumplimiento
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#4A5568]">Préstamos y Circulación</p>
            <button
              type="button"
              onClick={() => onNavigateTab('loans')}
              className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Gestionar</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#B48A3E] tabular-nums">
            {analytics.activeLoansCount}
          </p>
          <p className="mt-1.5 text-xs text-[#4A5568] tabular-nums">
            {analytics.itemsCurrentlyOut} piezas en mesa · {analytics.pendingDeliveryLoans} por entregar ·{' '}
            {analytics.returnedLoans} devueltos
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <p className="text-xs font-medium text-[#4A5568]">Piezas Movilizadas</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#1A1A1A] tabular-nums">
            {analytics.totalRequestedItems}
          </p>
          <p className="mt-1.5 text-xs text-[#4A5568] tabular-nums">
            Promedio {analytics.avgItems} ítems/turno (límite{' '}
            {availability?.maxItemsPerReservation ?? 5})
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <p className="text-xs font-medium text-[#4A5568]">Ocupación Semanal de Sala</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#0F2C59] tabular-nums">
            {analytics.occupancyPct}%
          </p>
          <p className="mt-1.5 text-xs text-[#4A5568] tabular-nums">
            {registeredUsers.length} usuarios registrados · {analytics.publishedBlogCount} Blog ·{' '}
            {analytics.publishedPressCount} Prensa
          </p>
        </div>
      </div>

      {/* Guided Tours Compact Summary Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-[#F9F9F7] border border-[#E2E8F0] flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5 text-[#B48A3E]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-serif text-base font-semibold text-[#1A1A1A]">
              Visitas Guiadas Institucionales y Turísticas
            </h2>
            <p className="text-xs text-[#4A5568] tabular-nums">
              {guidedTours.length} {guidedTours.length === 1 ? 'visita registrada' : 'visitas registradas'} ·{' '}
              {guidedTours.filter((t) => t.status === 'Pendiente' || t.status === 'Confirmada').length} próximas/pendientes ·{' '}
              {guidedTours.filter((t) => t.status === 'Realizada').length} realizadas ·{' '}
              {guidedTours
                .filter((t) => t.status === 'Realizada')
                .reduce(
                  (sum, t) => sum + (Number(t.actualAttendees ?? t.expectedAttendees) || 0),
                  0
                )
                .toLocaleString('es-VE')}{' '}
              personas atendidas
              {guidedTours.filter((t) => t.originType === 'Sin cita previa').length > 0
                ? ` · ${guidedTours.filter((t) => t.originType === 'Sin cita previa').length} sin cita previa`
                : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('reservations')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <span>Gestionar en CRM</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Institutional Inventory Distribution */}
      {analytics.institutionBreakdown.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Distribución Institucional del Acervo
              </h2>
              <p className="text-xs text-[#4A5568]">
                Registros y ejemplares catalogados por institución adscrita al catálogo del Zulia ({inventory.length} fichas · {analytics.totalInventoryCopies} ejemplares).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Gestionar inventario</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {analytics.institutionBreakdown.map((entry) => {
              const pct =
                inventory.length > 0
                  ? Math.round((entry.recordsCount / inventory.length) * 100)
                  : 0;
              return (
                <div
                  key={entry.institution}
                  className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#0F2C59] leading-snug">
                      {entry.institution}
                    </p>
                    <span className="font-mono text-xs font-semibold text-[#1A1A1A] tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#E2E8F0] rounded overflow-hidden">
                    <div
                      className="h-full bg-[#B48A3E] rounded"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <p className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                    {entry.recordsCount} {entry.recordsCount === 1 ? 'registro' : 'registros'} ·{' '}
                    {entry.copiesCount} {entry.copiesCount === 1 ? 'ejemplar' : 'ejemplares'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Gacetas Oficiales (Decretos y Nacionalización) Metrics */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Gacetas Oficiales · Decretos y Nacionalización
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4A5568]">
              Métricas consolidadas en tiempo real de las hojas externas conectadas y consultables en el Catálogo Digital.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadGazettesAnalytics(true)}
              disabled={loadingGazettes}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingGazettes ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{loadingGazettes ? 'Consultando...' : 'Actualizar métricas'}</span>
            </button>
            {canOpenGazettes && (
              <button
                type="button"
                onClick={() => onNavigateTab('gazettes')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>Cargar registros</span>
              </button>
            )}
          </div>
        </div>

        {gazettesError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
          >
            {gazettesError}
          </div>
        )}

        {gazettesSummary.configuredSourcesCount === 0 && !loadingGazettes ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#4A5568]">
              Aún no hay bases externas de Gacetas Oficiales conectadas. Vincule las hojas de Decretos y Nacionalización para visualizar sus métricas.
            </p>
            {canOpenSheetsConfig && (
              <button
                type="button"
                onClick={() => onNavigateTab('config-sheets')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Configurar Google Sheets</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Total en Gacetas Oficiales</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
                  {gazettesSummary.totalRecords.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {gazettesSummary.configuredSourcesCount} base(s) conectadas ·{' '}
                  {gazettesSummary.publicEnabledCount} en Catálogo Público
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Gacetas · Decretos</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
                  {gazettesSummary.decreesTotal.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {gazettesSummary.decreesSource?.statsGranularity === 'full'
                    ? `${gazettesSummary.decreesSource.uniqueGazettesCount.toLocaleString(
                        'es-VE'
                      )} gacetas · ${gazettesSummary.decreesSource.ordinaryCount.toLocaleString(
                        'es-VE'
                      )} ord. / ${gazettesSummary.decreesSource.extraordinaryCount.toLocaleString(
                        'es-VE'
                      )} ext.`
                    : gazettesSummary.decreesSource?.sheetName
                      ? `Pestaña: ${gazettesSummary.decreesSource.sheetName}`
                      : 'Base de decretos'}
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Gacetas · Nacionalización</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#B48A3E] tabular-nums">
                  {gazettesSummary.naturalizationsTotal.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {gazettesSummary.naturalizationsSource?.statsGranularity === 'full'
                    ? `${gazettesSummary.naturalizationsSource.uniqueGazettesCount.toLocaleString(
                        'es-VE'
                      )} gacetas · ${gazettesSummary.naturalizationsSource.ordinaryCount.toLocaleString(
                        'es-VE'
                      )} ord. / ${gazettesSummary.naturalizationsSource.extraordinaryCount.toLocaleString(
                        'es-VE'
                      )} ext.`
                    : gazettesSummary.naturalizationsSource?.sheetName
                      ? `Pestaña: ${gazettesSummary.naturalizationsSource.sheetName}`
                      : 'Base de personas naturalizadas'}
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Cobertura Digital y Período</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
                  {gazettesSummary.fullCoverageRows > 0
                    ? `${gazettesSummary.withImagePct}%`
                    : gazettesSummary.uniqueGazettesTotal > 0
                      ? gazettesSummary.uniqueGazettesTotal.toLocaleString('es-VE')
                      : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {gazettesSummary.fullCoverageRows > 0
                    ? `${gazettesSummary.withImageTotal.toLocaleString(
                        'es-VE'
                      )} con imagen${
                        gazettesSummary.yearRange
                          ? ` · Años ${gazettesSummary.yearRange}`
                          : ''
                      }`
                    : 'Actualice el script para detalle digital'}
                </p>
              </div>
            </div>

            {gazettesSummary.hasAnyFullStats && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-[#E2E8F0]">
                {/* Left Column: Type Breakdown & Top Years */}
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                      Distribución Ordinaria vs. Extraordinaria
                    </p>
                    <div className="mt-2.5 space-y-2.5">
                      {gazettesSummary.sourcesList
                        .filter((s) => s.statsGranularity === 'full' && s.totalRows > 0)
                        .map((src) => {
                          const ordPct =
                            src.totalRows > 0
                              ? Math.round((src.ordinaryCount / src.totalRows) * 100)
                              : 0;
                          const extPct =
                            src.totalRows > 0
                              ? Math.round((src.extraordinaryCount / src.totalRows) * 100)
                              : 0;
                          const imgPct =
                            src.totalRows > 0
                              ? Math.round((src.withImageCount / src.totalRows) * 100)
                              : 0;
                          return (
                            <div
                              key={src.sourceId}
                              className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-[#0F2C59]">
                                  {src.sourceName}
                                </span>
                                <span className="font-mono tabular-nums text-[#4A5568]">
                                  {src.uniqueGazettesCount.toLocaleString('es-VE')} gacetas ·{' '}
                                  {imgPct}% con imagen
                                  {src.yearMin && src.yearMax
                                    ? ` · ${
                                        src.yearMin === src.yearMax
                                          ? src.yearMin
                                          : `${src.yearMin}–${src.yearMax}`
                                      }`
                                    : ''}
                                </span>
                              </div>
                              <div className="h-2.5 w-full bg-[#E2E8F0] rounded overflow-hidden flex">
                                {ordPct > 0 && (
                                  <div
                                    className="h-full bg-[#0F2C59]"
                                    style={{ width: `${ordPct}%` }}
                                    title={`Ordinarias: ${src.ordinaryCount.toLocaleString('es-VE')}`}
                                  />
                                )}
                                {extPct > 0 && (
                                  <div
                                    className="h-full bg-[#B48A3E]"
                                    style={{ width: `${extPct}%` }}
                                    title={`Extraordinarias: ${src.extraordinaryCount.toLocaleString('es-VE')}`}
                                  />
                                )}
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#4A5568]">
                                <span>
                                  Ordinarias: {src.ordinaryCount.toLocaleString('es-VE')} ({ordPct}%)
                                </span>
                                <span>
                                  Extraordinarias:{' '}
                                  {src.extraordinaryCount.toLocaleString('es-VE')} ({extPct}%)
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Top Years across detailed sources */}
                  {gazettesSummary.sourcesList.some(
                    (s) => s.statsGranularity === 'full' && s.topYears.length > 0
                  ) && (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568] mb-2.5">
                        Años con Mayor Volumen Documental
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {gazettesSummary.sourcesList
                          .filter(
                            (s) => s.statsGranularity === 'full' && s.topYears.length > 0
                          )
                          .map((src) => (
                            <div
                              key={`${src.sourceId}-years`}
                              className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3 space-y-1.5"
                            >
                              <p className="text-[11px] font-semibold text-[#0F2C59] truncate">
                                {src.sourceName}
                              </p>
                              <ul className="divide-y divide-[#E2E8F0] text-xs">
                                {src.topYears.slice(0, 4).map((yr) => (
                                  <li
                                    key={yr.label}
                                    className="py-1 flex items-center justify-between gap-2"
                                  >
                                    <span className="text-[#1A1A1A] font-medium">
                                      {yr.label}
                                    </span>
                                    <span className="font-mono tabular-nums text-[#0F2C59]">
                                      {yr.count.toLocaleString('es-VE')}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Top Entes (Decretos) & Transcriptors (Nacionalización) */}
                <div className="space-y-4">
                  {gazettesSummary.decreesSource?.statsGranularity === 'full' &&
                    gazettesSummary.decreesSource.topEntities.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                          Principales Entes Emisores (Decretos)
                        </p>
                        <div className="mt-2.5 space-y-2">
                          {gazettesSummary.decreesSource.topEntities.map((ent) => {
                            const maxCount =
                              gazettesSummary.decreesSource?.topEntities[0]?.count || 1;
                            const barPct = Math.round((ent.count / maxCount) * 100);
                            return (
                              <div key={ent.label} className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-medium text-[#1A1A1A] truncate">
                                    {ent.label}
                                  </span>
                                  <span className="font-mono tabular-nums text-[#0F2C59] shrink-0">
                                    {ent.count.toLocaleString('es-VE')}
                                  </span>
                                </div>
                                <div className="h-2 w-full bg-[#F1F0EC] rounded overflow-hidden">
                                  <div
                                    className="h-full bg-[#0F2C59] rounded"
                                    style={{ width: `${Math.max(5, barPct)}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {gazettesSummary.naturalizationsSource?.statsGranularity === 'full' &&
                    gazettesSummary.naturalizationsSource.topEntities.length > 0 && (
                      <div className="pt-2 border-t border-[#E2E8F0]">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                          Transcripción · Gacetas de Nacionalización
                        </p>
                        <ul className="mt-2 divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7] text-xs">
                          {gazettesSummary.naturalizationsSource.topEntities.map((tr) => (
                            <li
                              key={tr.label}
                              className="px-3.5 py-2 flex items-center justify-between gap-2"
                            >
                              <span className="font-medium text-[#1A1A1A] truncate">
                                {tr.label}
                              </span>
                              <span className="font-mono tabular-nums text-[#B48A3E] font-semibold shrink-0">
                                {tr.count.toLocaleString('es-VE')} reg.
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              </div>
            )}

            {gazettesSummary.hasCountOnlyLargeSources && (
              <p className="text-[11px] text-[#4A5568] pt-2 border-t border-[#E2E8F0]">
                Nota: Para consultar también el desglose por tipo, años e imágenes en bases masivas (+12.000 filas conectadas por Apps Script), copie el conector actualizado en{' '}
                {canOpenSheetsConfig ? (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('config-sheets')}
                    className="text-[#0F2C59] hover:text-[#B48A3E] underline cursor-pointer font-medium"
                  >
                    Configuración General → Google Sheets
                  </button>
                ) : (
                  <span className="font-medium text-[#1A1A1A]">
                    Configuración General → Google Sheets
                  </span>
                )}{' '}
                y publique una «Nueva versión».
              </p>
            )}
          </>
        )}
      </div>

      {/* Artículos Científicos (Publicaciones Seriadas Arbitradas) Metrics */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Artículos Científicos · Publicaciones Seriadas Arbitradas
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4A5568]">
              Métricas de producción hemerográfica, revistas y boletines arbitrados conectados al Catálogo Público.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadGazettesAnalytics(true)}
              disabled={loadingGazettes}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingGazettes ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{loadingGazettes ? 'Consultando...' : 'Actualizar métricas'}</span>
            </button>
            {canOpenGazettes && (
              <button
                type="button"
                onClick={() => onNavigateTab('scientific-articles')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>Cargar artículos</span>
              </button>
            )}
          </div>
        </div>

        {scientificSummary.configuredCount === 0 && !loadingGazettes ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#4A5568]">
              Aún no hay una hoja de Google Sheets conectada para <strong>Artículos Científicos</strong>. Vincule su enlace en Configuración General → Google Sheets para visualizar sus métricas e índices.
            </p>
            {canOpenSheetsConfig && (
              <button
                type="button"
                onClick={() => onNavigateTab('config-sheets')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Configurar Google Sheets</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Total de Artículos Científicos</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
                  {scientificSummary.articlesTotal.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {scientificSummary.configuredCount} base(s) conectadas ·{' '}
                  {scientificSummary.publicEnabledCount} en Catálogo Público
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Publicaciones Seriadas Únicas</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#1A1A1A] tabular-nums">
                  {scientificSummary.uniquePublicationsTotal.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568]">
                  Revistas arbitradas, boletines y anuarios
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Autores Indexados y Período</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#B48A3E] tabular-nums">
                  {scientificSummary.uniqueAuthorsTotal.toLocaleString('es-VE')}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {scientificSummary.yearRange
                    ? `Publicaciones entre ${scientificSummary.yearRange}`
                    : 'Investigadores registrados'}
                </p>
              </div>

              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4">
                <p className="text-xs text-[#4A5568]">Cobertura Digital (PDF / Imagen)</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
                  {scientificSummary.fullCoverageRows > 0
                    ? `${scientificSummary.withPdfPct}%`
                    : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#4A5568] tabular-nums">
                  {scientificSummary.fullCoverageRows > 0
                    ? `${scientificSummary.withPdfTotal.toLocaleString(
                        'es-VE'
                      )} con PDF · ${scientificSummary.withImageTotal.toLocaleString(
                        'es-VE'
                      )} con imagen (${scientificSummary.withImagePct}%)`
                    : 'Pendiente de lectura detallada'}
                </p>
              </div>
            </div>

            {scientificSummary.hasAnyFullStats && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-[#E2E8F0]">
                {/* Left Column: Publication Type & Years */}
                <div className="space-y-4">
                  {scientificSummary.publicationTypeBreakdown.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                        Distribución por Tipo de Publicación
                      </p>
                      <div className="mt-2.5 space-y-2">
                        {scientificSummary.publicationTypeBreakdown.map((item) => {
                          const maxVal =
                            scientificSummary.publicationTypeBreakdown[0]?.count || 1;
                          const pct = Math.round((item.count / maxVal) * 100);
                          return (
                            <div key={item.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-[#1A1A1A] truncate">
                                  {item.label}
                                </span>
                                <span className="font-mono tabular-nums text-[#0F2C59] shrink-0">
                                  {item.count.toLocaleString('es-VE')}
                                </span>
                              </div>
                              <div className="h-2 w-full bg-[#F1F0EC] rounded overflow-hidden">
                                <div
                                  className="h-full bg-[#0F2C59] rounded"
                                  style={{ width: `${Math.max(5, pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {scientificSummary.topYears.length > 0 && (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568] mb-2">
                        Años con Mayor Producción Científica
                      </p>
                      <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7] text-xs">
                        {scientificSummary.topYears.map((yr) => (
                          <li
                            key={yr.label}
                            className="px-3.5 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-[#1A1A1A]">{yr.label}</span>
                            <span className="font-mono tabular-nums text-[#0F2C59] font-semibold">
                              {yr.count.toLocaleString('es-VE')} art.
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Right Column: Top Journals & Subjects */}
                <div className="space-y-4">
                  {scientificSummary.topPublications.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                        Principales Revistas y Boletines
                      </p>
                      <div className="mt-2.5 space-y-2">
                        {scientificSummary.topPublications.map((pub) => {
                          const maxVal =
                            scientificSummary.topPublications[0]?.count || 1;
                          const pct = Math.round((pub.count / maxVal) * 100);
                          return (
                            <div key={pub.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-[#1A1A1A] truncate">
                                  {pub.label}
                                </span>
                                <span className="font-mono tabular-nums text-[#B48A3E] font-semibold shrink-0">
                                  {pub.count.toLocaleString('es-VE')}
                                </span>
                              </div>
                              <div className="h-2 w-full bg-[#F1F0EC] rounded overflow-hidden">
                                <div
                                  className="h-full bg-[#B48A3E] rounded"
                                  style={{ width: `${Math.max(5, pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {scientificSummary.topSubjects.length > 0 && (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568] mb-2">
                        Áreas Temáticas y Disciplinas
                      </p>
                      <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7] text-xs">
                        {scientificSummary.topSubjects.map((subj) => (
                          <li
                            key={subj.label}
                            className="px-3.5 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-[#1A1A1A] truncate">
                              {subj.label}
                            </span>
                            <span className="font-mono tabular-nums text-[#0F2C59] font-semibold shrink-0">
                              {subj.count.toLocaleString('es-VE')} art.
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Row 2: Fund Demand & Researcher Profiles + Status Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-6">
          <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
            Demanda por Fondo Documental y Categoría
          </h2>
          <p className="mt-1 text-xs text-[#4A5568]">
            Indicador de consulta por fondos archivísticos y tipología de soporte.
          </p>

          <div className="mt-5 space-y-4">
            {analytics.fundBreakdown.length === 0 ? (
              <p className="text-sm text-[#4A5568]">
                Aún no existen solicitudes activas registradas.
              </p>
            ) : (
              analytics.fundBreakdown.map((item) => {
                const maxVal = analytics.fundBreakdown[0]?.count || 1;
                const widthPct = Math.round((item.count / maxVal) * 100);
                return (
                  <div key={item.fundName} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-medium text-[#1A1A1A]">{item.fundName}</span>
                      <span className="font-mono tabular-nums text-[#0F2C59] font-medium">
                        {item.count} solicitudes
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#F1F0EC] rounded overflow-hidden">
                      <div
                        className="h-full bg-[#0F2C59] rounded transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {analytics.categoryBreakdown.length > 0 && (
            <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568] mb-3">
                Distribución por tipología documental
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {analytics.categoryBreakdown.map((cat) => (
                  <div
                    key={cat.category}
                    className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3"
                  >
                    <p className="text-xs text-[#4A5568] truncate">{cat.category}</p>
                    <p className="mt-1 font-mono text-lg font-semibold text-[#1A1A1A] tabular-nums">
                      {cat.count}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
            <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
              Estado de Turnos en Sala
            </h2>
            <ul className="mt-4 divide-y divide-[#E2E8F0]">
              {analytics.statusCounts.map((row) => (
                <li
                  key={row.status}
                  className="py-2.5 flex items-center justify-between text-sm"
                >
                  <span
                    className={`px-2.5 py-0.5 text-xs font-medium border rounded ${getStatusClasses(
                      row.status
                    )}`}
                  >
                    {row.status}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[#1A1A1A]">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Perfiles de Investigadores
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('config-users')}
                title="Abrir Usuarios y Permisos dentro de Configuración General"
                className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] cursor-pointer"
              >
                Directorio
              </button>
            </div>
            <ul className="mt-3 divide-y divide-[#E2E8F0] text-xs sm:text-sm">
              {analytics.profileBreakdown.map((item) => (
                <li
                  key={item.profile}
                  className="py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-[#4A5568]">{item.profile}</span>
                  <span className="font-mono tabular-nums font-semibold text-[#1A1A1A]">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Row 3: Top Requested Items & Blog Editorial Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
              Piezas Documentales y Obras de Mayor Circulación
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] cursor-pointer whitespace-nowrap shrink-0"
            >
              Generar informe
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F9F9F7] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#4A5568]">
                  <th className="py-2.5 px-6">Signatura</th>
                  <th className="py-2.5 px-4">Título</th>
                  <th className="py-2.5 px-4">Fondo</th>
                  <th className="py-2.5 px-6 text-right">Solicitudes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs sm:text-sm">
                {analytics.topItems.map((doc) => (
                  <tr key={doc.referenceCode} className="hover:bg-[#F9F9F7]">
                    <td className="py-2.5 px-6 font-mono text-xs text-[#0F2C59] whitespace-nowrap">
                      {doc.referenceCode}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-[#1A1A1A]">
                      {doc.title}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#4A5568]">
                      <span className="block">{doc.fundName}</span>
                      <span className="text-[11px] text-[#0F2C59] font-medium">
                        {doc.institution}
                      </span>
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums font-semibold text-[#1A1A1A]">
                      {doc.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
              Divulgación Científica (Blog)
            </h2>
            <p className="mt-1 text-xs text-[#4A5568]">
              Producción editorial vinculada a signaturas del catálogo.
            </p>
            <dl className="mt-4 divide-y divide-[#E2E8F0] text-xs sm:text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4A5568]">Artículos totales</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#1A1A1A]">
                  {blogPosts.length}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4A5568]">Publicados</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                  {analytics.publishedBlogCount}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4A5568]">Fuentes citadas</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#1A1A1A]">
                  {analytics.totalCitedSources}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4A5568]">Prensa y Eventos (publicadas)</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                  {analytics.publishedPressCount}
                  {pressPosts.length > analytics.publishedPressCount && (
                    <span className="text-xs font-normal text-[#64748B]">
                      {' '}
                      / {pressPosts.length}
                    </span>
                  )}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-[#4A5568]">Cantidad de Suscriptores</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#B48A3E]">
                  {analytics.activeSubscribersCount}
                  {analytics.totalSubscribersCount > analytics.activeSubscribersCount && (
                    <span className="text-xs font-normal text-[#64748B]">
                      {' '}
                      / {analytics.totalSubscribersCount}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('blog')}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
            >
              Administrar Blog
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('press')}
              className="w-full px-3 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
            >
              Prensa y Eventos
            </button>
          </div>
        </div>
      </div>

      {/* Prensa y Eventos Coverage & Production Metrics */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Cobertura y Producción · Prensa y Eventos
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4A5568]">
              Seguimiento de notas de prensa, convocatorias y agenda de eventos públicos gestionados por el equipo de periodistas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap"
            >
              Ver reportes
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('press')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer whitespace-nowrap"
            >
              <span>Gestionar Prensa</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5">
            <p className="text-xs text-[#4A5568]">Notas y eventos totales</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0F2C59] tabular-nums">
              {pressPosts.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#4A5568] tabular-nums">
              {analytics.pressPublicationRate}% tasa de publicación
            </p>
          </div>

          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5">
            <p className="text-xs text-[#4A5568]">Publicados en portal</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#166534] tabular-nums">
              {analytics.publishedPressCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#4A5568] tabular-nums">
              {analytics.featuredPressCount} destacado(s) en portada
            </p>
          </div>

          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5">
            <p className="text-xs text-[#4A5568]">En revisión / Borrador</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#92400E] tabular-nums">
              {analytics.inReviewPressCount + analytics.draftPressCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#4A5568] tabular-nums">
              {analytics.inReviewPressCount} en revisión · {analytics.draftPressCount} borrador(es)
            </p>
          </div>

          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5">
            <p className="text-xs text-[#4A5568]">Vocerías activas</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#B48A3E] tabular-nums">
              {analytics.pressAuthorBreakdown.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#4A5568] tabular-nums">
              {analytics.totalPressSources} referencias y fuentes citadas
            </p>
          </div>
        </div>

        {pressPosts.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 border-t border-[#E2E8F0]">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Distribución por Categoría de Prensa / Evento
              </p>
              <div className="space-y-2.5">
                {analytics.pressCategoryBreakdown.map((cat) => {
                  const maxVal = analytics.pressCategoryBreakdown[0]?.total || 1;
                  const widthPct = Math.round((cat.total / maxVal) * 100);
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#1A1A1A]">{cat.category}</span>
                        <span className="font-mono tabular-nums text-[#0F2C59]">
                          {cat.total} ({cat.published} pub.)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#F1F0EC] rounded overflow-hidden">
                        <div
                          className="h-full bg-[#0F2C59] rounded transition-all duration-300"
                          style={{ width: `${Math.max(6, widthPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5568]">
                Producción por Vocería / Redacción
              </p>
              <ul className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7] text-xs">
                {analytics.pressAuthorBreakdown.slice(0, 5).map((entry) => (
                  <li
                    key={entry.author}
                    className="px-3.5 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-[#1A1A1A] truncate">
                      {entry.author}
                    </span>
                    <span className="font-mono tabular-nums text-[#0F2C59] shrink-0">
                      {entry.total} {entry.total === 1 ? 'nota' : 'notas'} · {entry.published} pub.
                    </span>
                  </li>
                ))}
              </ul>

              {analytics.latestPublishedPress[0] && (
                <p className="text-[11px] text-[#4A5568] leading-relaxed">
                  Última publicación activa:{' '}
                  <strong className="text-[#1A1A1A]">
                    {analytics.latestPublishedPress[0].title}
                  </strong>{' '}
                  ({analytics.latestPublishedPress[0].type} ·{' '}
                  {analytics.latestPublishedPress[0].date}).
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Birthday Alerts & Reminders Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cake className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Cumpleaños de Usuarios y Personal Institucional
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4A5568]">
              Alertas del día y próximos 30 días para enviar felicitaciones personalizadas desde Email Marketing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('config-users')}
              className="px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md cursor-pointer whitespace-nowrap"
            >
              Gestionar fechas
            </button>
            {onPrepareBirthdayEmail && (
              <button
                type="button"
                onClick={() => onPrepareBirthdayEmail()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
                <span>
                  {todayBirthdayContacts.length > 0
                    ? `Felicitar hoy (${todayBirthdayContacts.length})`
                    : 'Plantilla de cumpleaños'}
                </span>
              </button>
            )}
          </div>
        </div>

        {birthdayContacts.length === 0 ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 text-xs text-[#4A5568]">
            No hay fechas de cumpleaños registradas todavía. Puede asignarlas en{' '}
            <span className="font-medium text-[#1A1A1A]">
              Configuración General → Usuarios y Permisos
            </span>
            .
          </div>
        ) : todayBirthdayContacts.length === 0 && upcomingBirthdayContacts.length === 0 ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 text-xs text-[#4A5568]">
            Sin cumpleaños hoy ni en los próximos 30 días ({birthdayContacts.length} perfil(es) con fecha registrada).
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayBirthdayContacts.map((c) => (
              <div
                key={c.id}
                className="bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3.5 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E] bg-white border border-[#FDE68A] rounded">
                    Hoy · {formatBirthdayDayMonth(c.birthDate)}
                  </span>
                  <p className="mt-1 text-xs sm:text-sm font-semibold text-[#1A1A1A] truncate">
                    {c.fullName}
                  </p>
                  <p className="text-[11px] text-[#4A5568] truncate">
                    {c.kind} · {c.email}
                  </p>
                </div>
                {onPrepareBirthdayEmail && (
                  <button
                    type="button"
                    onClick={() => onPrepareBirthdayEmail(c.id)}
                    className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded shrink-0 cursor-pointer"
                  >
                    Felicitar
                  </button>
                )}
              </div>
            ))}
            {upcomingBirthdayContacts.slice(0, 6).map((c) => (
              <div
                key={c.id}
                className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-3.5 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] rounded">
                    En {c.daysUntil} día(s) · {formatBirthdayDayMonth(c.birthDate)}
                  </span>
                  <p className="mt-1 text-xs sm:text-sm font-medium text-[#1A1A1A] truncate">
                    {c.fullName}
                  </p>
                  <p className="text-[11px] text-[#4A5568] truncate">
                    {c.kind} · {c.subtitle}
                  </p>
                </div>
                {onPrepareBirthdayEmail && (
                  <button
                    type="button"
                    onClick={() => onPrepareBirthdayEmail(c.id)}
                    className="px-2.5 py-1 text-[11px] font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded shrink-0 cursor-pointer"
                  >
                    Preparar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Row 4: Content Tags Word Cloud from Inventory Records */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
              <h2 className="font-serif text-lg font-semibold text-[#1A1A1A]">
                Nube de Palabras · Etiquetas de Contenido
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4A5568]">
              Descriptores temáticos ingresados en los registros del Inventario (tamaño proporcional a la frecuencia de aparición).
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="font-mono tabular-nums text-xs text-[#4A5568]">
              {tagCloud.totalUniqueTags} etiquetas · {tagCloud.taggedRecordsCount} registros
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
            >
              <span>Ver inventario</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {tagCloud.items.length === 0 ? (
          <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-6 text-center text-xs sm:text-sm text-[#4A5568]">
            Aún no hay etiquetas de contenido registradas en el Inventario. Agregue descriptores en el campo{' '}
            <span className="font-medium text-[#1A1A1A]">Etiquetas de contenido</span> al crear o editar un registro para visualizar la nube de palabras.
          </div>
        ) : (
          <div className="space-y-4">
            <div
              aria-label="Nube de palabras de etiquetas de contenido"
              className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md px-5 py-7 flex flex-wrap items-baseline justify-center gap-x-5 gap-y-3"
            >
              {tagCloud.items.map((item) => {
                const isSelected = selectedCloudTagKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setSelectedCloudTagKey((prev) =>
                        prev === item.key ? null : item.key
                      )
                    }
                    title={`${item.label} · ${item.count} ${
                      item.count === 1 ? 'registro' : 'registros'
                    }`}
                    className={`leading-tight transition-colors cursor-pointer px-1.5 py-0.5 rounded ${item.sizeClass} ${item.weightClass} ${
                      item.isSerif ? 'font-serif' : 'font-sans'
                    } ${
                      isSelected
                        ? 'bg-[#0F2C59] text-white underline underline-offset-4 decoration-[#E6C98F]'
                        : `${item.colorClass} hover:text-[#0F2C59] hover:underline underline-offset-4`
                    }`}
                  >
                    {item.label}
                    <sup
                      className={`ml-1 text-[10px] font-mono tabular-nums ${
                        isSelected ? 'text-[#E6C98F]' : 'text-[#64748B]'
                      }`}
                    >
                      {item.count}
                    </sup>
                  </button>
                );
              })}
            </div>

            {activeCloudTag && (
              <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0F2C59]">
                    Registros con la etiqueta «{activeCloudTag.label}» ({activeCloudTag.count})
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCloudTagKey(null)}
                    aria-label="Cerrar detalle de etiqueta"
                    className="text-xs text-[#4A5568] hover:text-[#1A1A1A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cerrar</span>
                  </button>
                </div>
                <ul className="divide-y divide-[#E2E8F0] bg-white border border-[#E2E8F0] rounded text-xs">
                  {activeCloudTag.records.slice(0, 8).map((rec) => (
                    <li
                      key={rec.id}
                      className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-medium text-[#1A1A1A]">
                        <span className="font-mono text-[#0F2C59] mr-2">
                          {rec.registroId}
                        </span>
                        {rec.title}
                      </span>
                      <span className="text-[11px] text-[#4A5568]">
                        {rec.institution} · {rec.recordClass}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
