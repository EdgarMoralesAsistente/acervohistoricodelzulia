import { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  UserRound,
  X,
} from 'lucide-react';
import type {
  BulletinEntry,
  InstitutionInfo,
  NewsletterSubscription,
} from '../types/archive';
import { ArchivalImage } from './ArchivalImage';
import {
  ArticleInstitutionalFooter,
  ArticleShareSection,
} from './ArticleEndBlocks';
import { ArticleSectionRenderer } from './ArticleSectionRenderer';
import { notifySyncChange } from '../utils/syncChannel';

const DEFAULT_FOOTER_INSTITUTION: InstitutionInfo = {
  name: 'Acervo Histórico del Estado Zulia',
  subtitle: 'Patrimonio y Memoria Documental',
  city: 'Maracaibo, Estado Zulia, Venezuela',
  address: 'Casco Histórico de Maracaibo, Av. 4 (Obispo Lazo) con Calle 95 (Venezuela)',
  hours: 'Lunes a Viernes · 8:00 a. m. a 3:30 p. m.',
  phone: '+58 (261) 722-0418',
  email: 'investigacion@acervohistoricozulia.gob.ve',
  readingRoomCapacity: '18 puestos',
};

interface BulletinModalProps {
  entry: BulletinEntry | null;
  institution?: InstitutionInfo;
  variant?: 'blog' | 'press';
  basketWarning?: string;
  onClose: () => void;
  onSelectTag: (tag: string) => void;
  onRequestConsultation: (referenceCode: string) => void;
}

const INITIAL_NEWSLETTER: NewsletterSubscription = {
  fullName: '',
  email: '',
  interestArea: 'Blog completo (artículos, noticias y eventos)',
  acceptedTerms: false,
};

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function BulletinModal({
  entry,
  institution,
  variant = 'blog',
  basketWarning,
  onClose,
  onSelectTag,
  onRequestConsultation,
}: BulletinModalProps) {
  const [copiedCitation, setCopiedCitation] = useState(false);
  const [subscription, setSubscription] =
    useState<NewsletterSubscription>(INITIAL_NEWSLETTER);
  const [newsletterError, setNewsletterError] = useState('');
  const [submittingNewsletter, setSubmittingNewsletter] = useState(false);
  const [newsletterReceipt, setNewsletterReceipt] = useState<{
    folio: string;
    email: string;
    interestArea: string;
  } | null>(null);

  useEffect(() => {
    setCopiedCitation(false);
    setNewsletterError('');
  }, [entry?.id]);

  useEffect(() => {
    if (!entry) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  const isPress = variant === 'press';
  const activeInstitution = institution ?? DEFAULT_FOOTER_INSTITUTION;
  const sectionHash = isPress ? '#prensa' : '#blog';
  const articleShareUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/${sectionHash}`
      : `https://acervohistoricozulia.gob.ve/${sectionHash}`;
  const firstProseSectionIndex = entry.sections.findIndex((sec) => {
    const bt = sec.blockType || 'section';
    return (bt === 'section' || bt === 'paragraph') && sec.paragraphs.some((p) => p.trim());
  });

  const formattedCitation = isPress
    ? `${entry.author.name} (${entry.date}). «${entry.title}». Prensa y Eventos del Acervo Histórico del Estado Zulia, ${entry.edition}, ref. ${entry.doiOrFolio}.`
    : `${entry.author.name} (${entry.date}). «${entry.title}». Blog del Acervo Histórico del Estado Zulia, ${entry.edition}, ref. ${entry.doiOrFolio}.`;

  const handleCopyCitation = async () => {
    try {
      await navigator.clipboard.writeText(formattedCitation);
      setCopiedCitation(true);
      window.setTimeout(() => setCopiedCitation(false), 2400);
    } catch {
      setCopiedCitation(false);
    }
  };

  const handleSubscribeNewsletter = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = subscription.fullName.trim();
    const cleanEmail = subscription.email.trim();

    if (!cleanName) {
      setNewsletterError('Ingrese su nombre y apellido.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setNewsletterError('Ingrese un correo electrónico válido.');
      return;
    }
    if (!subscription.acceptedTerms) {
      setNewsletterError('Autorice el envío del blog por correo electrónico.');
      return;
    }

    setNewsletterError('');
    setSubmittingNewsletter(true);

    try {
      const response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          interestArea: subscription.interestArea,
          acceptedTerms: subscription.acceptedTerms,
          source: isPress ? 'Nota Prensa y Eventos' : 'Artículo Blog',
        }),
      });
      const data = (await response.json()) as {
        folio?: string;
        subscriber?: { folio?: string; email?: string; interestArea?: string };
        error?: string;
      };

      if (!response.ok || (!data.folio && !data.subscriber?.folio)) {
        setNewsletterError(
          data.error || 'No fue posible registrar la suscripción en este momento.'
        );
        return;
      }

      setNewsletterReceipt({
        folio: data.folio || data.subscriber?.folio || `BLG-${new Date().getFullYear()}`,
        email: data.subscriber?.email || cleanEmail,
        interestArea: data.subscriber?.interestArea || subscription.interestArea,
      });
      notifySyncChange('public');
    } catch {
      setNewsletterError('Error de conexión al registrar su suscripción.');
    } finally {
      setSubmittingNewsletter(false);
    }
  };

  const handleResetNewsletter = () => {
    setNewsletterReceipt(null);
    setSubscription(INITIAL_NEWSLETTER);
    setNewsletterError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A1A1A]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-blog-titulo"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Scholarly Reader Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-6 sm:px-8 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#4A5568] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-[#B48A3E]">{entry.type}</span>
              <span aria-hidden="true">·</span>
              <span>{entry.edition}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{entry.date}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#0F2C59]">
                {entry.doiOrFolio}
              </span>
            </p>
            <h2
              id="modal-blog-titulo"
              className="mt-1.5 font-serif text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-[#1A1A1A] leading-snug text-balance"
            >
              {entry.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isPress ? 'Cerrar lectura de la noticia' : 'Cerrar lectura del artículo'}
            className="p-2 text-[#4A5568] hover:text-[#1A1A1A] hover:bg-[#F9F9F7] rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {basketWarning && (
          <div
            role="alert"
            className="mx-6 sm:mx-8 mt-4 px-4 py-2.5 text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-md"
          >
            {basketWarning}
          </div>
        )}

        {/* Asymmetric 2-Column Editorial Layout */}
        <div className="p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left 8 cols: Primary Reading Canvas */}
          <article className="lg:col-span-8 space-y-7 max-w-prose">
            <p className="text-base sm:text-lg font-medium text-[#0F2C59] leading-relaxed">
              {entry.subtitle}
            </p>

            {/* Featured Figure */}
            <figure>
              <ArchivalImage
                src={entry.featuredImage}
                alt={entry.featuredImageAlt}
                fallbackLabel={entry.title}
                aspectClassName="aspect-[16/10]"
                className="rounded-md border border-[#E2E8F0]"
                priority
              />
              <figcaption className="mt-2.5 text-xs font-serif italic text-[#4A5568] leading-relaxed">
                {entry.featuredImageCaption}
              </figcaption>
            </figure>

            {/* Scientific Abstract */}
            <section
              aria-label="Resumen científico del artículo"
              className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-5"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                Resumen
              </p>
              <p className="mt-2 text-sm text-[#1A1A1A]/90 leading-relaxed">
                {entry.summary}
              </p>
            </section>

            {/* Numbered Sections & Rich Editorial Blocks */}
            <div className="space-y-6">
              {entry.sections.map((section, sectionIdx) => (
                <ArticleSectionRenderer
                  key={`${entry.id}-sec-${sectionIdx}`}
                  section={section}
                  sectionIndex={sectionIdx}
                  isFirstProse={sectionIdx === firstProseSectionIndex}
                />
              ))}
            </div>

            {/* Editorial Pull Quote (top/bottom hairline rules, no left thick bar) */}
            {entry.pullQuote && (
              <blockquote className="py-6 border-y border-[#E2E8F0] space-y-2">
                <p className="font-serif italic text-lg sm:text-xl text-[#1A1A1A] leading-relaxed">
                  «{entry.pullQuote.text}»
                </p>
                <footer className="text-xs text-[#4A5568]">
                  — {entry.pullQuote.attribution}
                </footer>
              </blockquote>
            )}

            {/* Archival & Bibliographic Sources */}
            <section
              aria-labelledby="fuentes-articulo-heading"
              className="pt-4 border-t border-[#E2E8F0] space-y-4"
            >
              <div className="flex items-center gap-2">
                <BookOpenCheck
                  className="w-4 h-4 text-[#B48A3E]"
                  aria-hidden="true"
                />
                <h3
                  id="fuentes-articulo-heading"
                  className="font-serif text-lg font-semibold text-[#1A1A1A]"
                >
                  Fuentes documentales y bibliografía citada
                </h3>
              </div>

              <ol className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F9F9F7]">
                {entry.sources.map((source, idx) => (
                  <li key={source.id} className="p-4 space-y-1.5 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#0F2C59]">
                        <span className="font-mono tabular-nums mr-1.5 text-[#B48A3E]">
                          [{idx + 1}]
                        </span>
                        {source.sourceType}
                      </span>
                      {source.archiveCode && (
                        <span className="font-mono tabular-nums text-xs text-[#4A5568]">
                          Signatura: {source.archiveCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[#1A1A1A]/90 leading-relaxed">
                      {source.citation}
                    </p>
                    {source.archiveCode && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => onRequestConsultation(source.archiveCode!)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 cursor-pointer"
                        >
                          <CalendarCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Solicitar consulta en sala ({source.archiveCode})</span>
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </section>

            {/* Default Share Section ("Difusión y Red Académica") */}
            <ArticleShareSection
              title={entry.title}
              edition={entry.edition}
              shareUrl={articleShareUrl}
              institutionName={activeInstitution.name}
              variant={variant}
            />
          </article>

          {/* Right 4 cols: Margin Rail (Author, Metadata, Tags, Newsletter & Actions) */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Author Card */}
            <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                {isPress ? 'Vocería / Redacción' : 'Autoría'}
              </p>
              <div className="flex items-start gap-2.5 pt-1">
                <UserRound
                  className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[#1A1A1A]">
                    {entry.author.name}
                  </p>
                  <p className="text-xs text-[#4A5568] mt-0.5">{entry.author.role}</p>
                  <p className="text-xs text-[#4A5568] mt-0.5">
                    {entry.author.affiliation}
                  </p>
                </div>
              </div>
            </div>

            {/* Technical Metadata Grid */}
            <div className="border border-[#E2E8F0] rounded-md p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                Ficha Editorial
              </p>
              <dl className="divide-y divide-[#E2E8F0] text-xs">
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#4A5568]">Edición</dt>
                  <dd className="font-medium text-[#1A1A1A] text-right">
                    {entry.edition}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#4A5568]">Publicación</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A] text-right">
                    {entry.date}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#4A5568]">Extensión</dt>
                  <dd className="text-[#1A1A1A] text-right">
                    {entry.readingTimeOrSchedule}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#4A5568]">Referencia</dt>
                  <dd className="font-mono tabular-nums text-[#0F2C59] font-medium text-right">
                    {entry.doiOrFolio}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-[#4A5568]">Aparato crítico</dt>
                  <dd className="font-mono tabular-nums text-[#1A1A1A] text-right">
                    {entry.sources.length} fuentes citadas
                  </dd>
                </div>
              </dl>
            </div>

            {/* Tags */}
            <div className="border border-[#E2E8F0] rounded-md p-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                Etiquetas temáticas
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-[#4A5568]">
                {entry.tags.map((tag, index) => (
                  <span key={tag} className="inline-flex items-center gap-2">
                    {index > 0 && (
                      <span aria-hidden="true" className="text-[#CBD5E1]">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectTag(tag)}
                      className="text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      #{tag}
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Citation & Consultation Actions */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  void handleCopyCitation();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
              >
                {copiedCitation ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0F2C59]" aria-hidden="true" />
                    <span>Cita bibliográfica copiada</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>Copiar cita bibliográfica</span>
                  </>
                )}
              </button>

              {entry.relatedReferenceCode && (
                <button
                  type="button"
                  onClick={() => onRequestConsultation(entry.relatedReferenceCode!)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
                >
                  <CalendarCheck
                    className="w-3.5 h-3.5 text-[#B48A3E]"
                    aria-hidden="true"
                  />
                  <span>Solicitar fuente principal ({entry.relatedReferenceCode})</span>
                </button>
              )}
            </div>

            {/* Newsletter Subscription Card */}
            <div className="bg-[#F9F9F7] border border-[#E2E8F0] rounded-md p-5 space-y-3.5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B48A3E]">
                  Newsletter del Blog
                </p>
                <h3 className="mt-1 font-serif text-base font-semibold text-[#1A1A1A]">
                  Reciba nuevas entregas por correo
                </h3>
                <p className="mt-1 text-xs text-[#4A5568] leading-relaxed">
                  Suscríbase gratis para recibir artículos históricos, reseñas documentales y convocatorias.
                </p>
              </div>

              {newsletterReceipt ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-white border border-[#E2E8F0] rounded-md p-4 space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-[#0F2C59] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#1A1A1A]">
                        Suscripción registrada
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4A5568]">
                        Folio{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#0F2C59]">
                          {newsletterReceipt.folio}
                        </span>{' '}
                        · {newsletterReceipt.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetNewsletter}
                    className="w-full px-3 py-1.5 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
                  >
                    Registrar otro correo
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubscribeNewsletter}
                  noValidate
                  className="space-y-3"
                >
                  {newsletterError && (
                    <div
                      role="alert"
                      className="px-3 py-2 text-[11px] text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded-md"
                    >
                      {newsletterError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="modal-newsletter-nombre"
                      className="block text-[11px] font-medium text-[#1A1A1A] mb-1"
                    >
                      Nombre y apellido *
                    </label>
                    <input
                      id="modal-newsletter-nombre"
                      type="text"
                      required
                      value={subscription.fullName}
                      onChange={(e) =>
                        setSubscription((prev) => ({
                          ...prev,
                          fullName: e.target.value,
                        }))
                      }
                      placeholder="Ej. Rafael Ángel Bracho"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="modal-newsletter-email"
                      className="block text-[11px] font-medium text-[#1A1A1A] mb-1"
                    >
                      Correo electrónico *
                    </label>
                    <input
                      id="modal-newsletter-email"
                      type="email"
                      required
                      value={subscription.email}
                      onChange={(e) =>
                        setSubscription((prev) => ({
                          ...prev,
                          email: e.target.value,
                        }))
                      }
                      placeholder="nombre@correo.com"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] placeholder:text-[#64748B] focus:border-[#0F2C59]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="modal-newsletter-interes"
                      className="block text-[11px] font-medium text-[#1A1A1A] mb-1"
                    >
                      Contenido de interés
                    </label>
                    <select
                      id="modal-newsletter-interes"
                      value={subscription.interestArea}
                      onChange={(e) =>
                        setSubscription((prev) => ({
                          ...prev,
                          interestArea: e.target
                            .value as NewsletterSubscription['interestArea'],
                        }))
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-md text-[#1A1A1A] focus:border-[#0F2C59]"
                    >
                      <option value="Blog completo (artículos, noticias y eventos)">
                        Blog completo (artículos, fuentes y coloquios)
                      </option>
                      <option value="Artículos de investigación histórica">
                        Artículos de investigación histórica
                      </option>
                      <option value="Noticias y nuevas catalogaciones">
                        Noticias y nuevas catalogaciones
                      </option>
                      <option value="Agenda de eventos y coloquios">
                        Agenda de eventos y coloquios
                      </option>
                    </select>
                  </div>

                  <label className="flex items-start gap-2 text-[11px] text-[#4A5568] leading-snug cursor-pointer">
                    <input
                      type="checkbox"
                      checked={subscription.acceptedTerms}
                      onChange={(e) =>
                        setSubscription((prev) => ({
                          ...prev,
                          acceptedTerms: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59] focus:ring-[#0F2C59] cursor-pointer shrink-0"
                    />
                    <span>
                      Autorizo recibir las entregas gratuitas del Blog en mi correo.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submittingNewsletter}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
                    <span>
                      {submittingNewsletter ? 'Registrando...' : 'Suscribirse al Newsletter'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </aside>
        </div>

        {/* Default Institutional Footer ("Pie de Página") */}
        <ArticleInstitutionalFooter
          institution={activeInstitution}
          portalUrl={articleShareUrl}
          variant={variant}
        />
      </div>
    </div>
  );
}
