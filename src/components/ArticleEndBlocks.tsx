import { useState } from 'react';
import { Check, Link2, Mail, Share2 } from 'lucide-react';

export interface ArticleFooterInstitution {
  name: string;
  subtitle: string;
  city: string;
  address: string;
  hours: string;
  phone: string;
  email: string;
}

interface ArticleShareSectionProps {
  title: string;
  edition?: string;
  shareUrl: string;
  institutionName: string;
  compact?: boolean;
  variant?: 'blog' | 'press';
}

export function ArticleShareSection({
  title,
  edition,
  shareUrl,
  institutionName,
  compact = false,
  variant = 'blog',
}: ArticleShareSectionProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const isPress = variant === 'press';
  const cleanTitle =
    title.trim() ||
    (isPress ? 'Nota de Prensa y Eventos Institucionales' : 'Artículo del Blog Histórico Institucional');
  const shareText = `${cleanTitle}${edition ? ` (${edition})` : ''} — ${institutionName}`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `${shareText}\n${shareUrl}`
  )}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}&url=${encodeURIComponent(shareUrl)}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}`;
  const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrl
  )}`;
  const mailUrl = `mailto:?subject=${encodeURIComponent(
    shareText
  )}&body=${encodeURIComponent(
    isPress
      ? `Le comparto esta nota de Prensa y Eventos del ${institutionName}:\n\n${cleanTitle}\n${shareUrl}`
      : `Le comparto este artículo del Blog Histórico Institucional del ${institutionName}:\n\n${cleanTitle}\n${shareUrl}`
  )}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div
      className={`bg-white border border-[#E2E8F0] rounded ${
        compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={`inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#B48A3E] ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          <Share2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} aria-hidden="true" />
          <span>Difusión y Red Académica</span>
        </p>
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className={`inline-flex items-center gap-1 font-medium text-[#0F2C59] hover:text-[#B48A3E] cursor-pointer ${
            compact ? 'text-[11px]' : 'text-xs'
          }`}
        >
          {copiedLink ? (
            <>
              <Check className="w-3 h-3" aria-hidden="true" />
              <span>Enlace copiado</span>
            </>
          ) : (
            <>
              <Link2 className="w-3 h-3" aria-hidden="true" />
              <span>Copiar enlace</span>
            </>
          )}
        </button>
      </div>

      <p
        className={`text-[#4A5568] leading-snug ${
          compact ? 'text-[11px]' : 'text-xs leading-relaxed'
        }`}
      >
        {isPress
          ? 'Comparta esta nota de prensa o convocatoria en redes sociales o reenvíela a colegas, medios e investigadores:'
          : 'Comparta este artículo del Blog en redes sociales o reenvíelo a colegas, docentes e investigadores interesados en la historia del Zulia:'}
      </p>

      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          WhatsApp
        </a>
        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          X (Twitter)
        </a>
        <a
          href={facebookUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          Facebook
        </a>
        <a
          href={linkedInUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`font-semibold text-[#0F2C59] bg-[#F9F9F7] border border-[#CBD5E1] hover:border-[#0F2C59] rounded transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          LinkedIn
        </a>
        <a
          href={mailUrl}
          className={`inline-flex items-center gap-1.5 font-semibold text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Mail className="w-3 h-3 text-[#E6C98F]" aria-hidden="true" />
          <span>Enviar a otra persona</span>
        </a>
      </div>
    </div>
  );
}

interface ArticleInstitutionalFooterProps {
  institution: ArticleFooterInstitution;
  portalUrl: string;
  compact?: boolean;
  variant?: 'blog' | 'press';
}

export function ArticleInstitutionalFooter({
  institution,
  portalUrl,
  compact = false,
  variant = 'blog',
}: ArticleInstitutionalFooterProps) {
  return (
    <footer
      className={`bg-[#0F2C59] border-t-[3px] border-[#B48A3E] text-[#E2E8F0] ${
        compact ? 'px-5 py-4 space-y-2.5' : 'px-6 sm:px-8 py-6 space-y-3'
      }`}
    >
      <div>
        <p
          className={`font-semibold uppercase tracking-[0.16em] text-[#E6C98F] ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {institution.subtitle}
        </p>
        <p
          className={`mt-0.5 font-serif font-semibold text-white ${
            compact ? 'text-sm' : 'text-base sm:text-lg'
          }`}
        >
          {institution.name}
        </p>
        <p
          className={`mt-1 text-[#CBD5E1] leading-relaxed ${
            compact ? 'text-[11px]' : 'text-xs'
          }`}
        >
          Institución encargada de custodiar, catalogar y difundir el patrimonio documental, hemerográfico y bibliográfico del Estado Zulia.
        </p>
      </div>

      <div
        className={`space-y-0.5 leading-relaxed ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <p>
          <strong className="text-white">Sede:</strong> {institution.address} ·{' '}
          {institution.city}
        </p>
        <p>
          <strong className="text-white">Horario de atención en sala:</strong>{' '}
          {institution.hours}
        </p>
        <p>
          {institution.phone && (
            <>
              <strong className="text-white">Teléfono:</strong>{' '}
              {institution.phone} ·{' '}
            </>
          )}
          <strong className="text-white">Correo:</strong>{' '}
          <span className="text-[#E6C98F] underline">{institution.email}</span>
        </p>
      </div>

      <div
        className={`pt-2 border-t border-white/15 space-y-1.5 text-[#CBD5E1] ${
          compact ? 'text-[10px]' : 'text-xs'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            © {new Date().getFullYear()} {institution.name}
          </span>
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E6C98F] hover:text-white underline"
          >
            {variant === 'press'
              ? 'Consultar Prensa y Catálogo Digital'
              : 'Consultar Blog y Catálogo Digital'}
          </a>
        </div>
        <p className="text-[10px] text-[#CBD5E1]/75">
          Diseño y desarrollo de la plataforma:{' '}
          <a
            href="mailto:edgarmorales.asistente@gmail.com"
            className="text-[#E6C98F]/90 hover:text-white underline underline-offset-2 transition-colors"
          >
            Lcdo. Edgar Morales
          </a>
        </p>
      </div>
    </footer>
  );
}
