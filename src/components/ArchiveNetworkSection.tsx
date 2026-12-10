import { useEffect, useMemo, useState } from 'react';
import { Building2, ExternalLink } from 'lucide-react';
import { DEFAULT_ARCHIVE_NETWORK } from '../data/collections';
import type { ArchiveNetworkMember } from '../types/archive';

interface ArchiveNetworkSectionProps {
  members?: ArchiveNetworkMember[];
}

function MarqueeLogoImage({
  logoUrl,
  siglas,
  name,
  isSelected,
}: {
  logoUrl: string;
  siglas: string;
  name: string;
  isSelected: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (!logoUrl.trim() || failed) {
    return (
      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-md border border-[#E2E8F0] bg-white flex flex-col items-center justify-center text-[#4A5568] group-hover:text-[#0F2C59] transition-colors shrink-0">
        <Building2 className="w-6 h-6" aria-hidden="true" />
        <span className="mt-1 font-mono text-[10px] font-semibold tracking-wider">
          {siglas}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-md border bg-white p-2 flex items-center justify-center shrink-0 transition-colors ${
        isSelected
          ? 'border-[#0F2C59]'
          : 'border-[#E2E8F0] group-hover:border-[#0F2C59]/40'
      }`}
    >
      <img
        src={logoUrl}
        alt={`Emblema de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-contain transition-all duration-300 ${
          isSelected
            ? 'grayscale contrast-125 opacity-100'
            : 'grayscale opacity-75 group-hover:opacity-100 group-hover:contrast-115'
        }`}
      />
    </div>
  );
}

function DirectoryLogoThumb({
  logoUrl,
  siglas,
  name,
}: {
  logoUrl: string;
  siglas: string;
  name: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  if (!logoUrl.trim() || failed) {
    return (
      <div className="w-14 h-14 rounded-md border border-[#E2E8F0] bg-[#F9F9F7] flex flex-col items-center justify-center text-[#0F2C59] shrink-0">
        <Building2 className="w-5 h-5 text-[#B48A3E]" aria-hidden="true" />
        <span className="font-mono text-[9px] font-semibold tracking-wider mt-0.5">
          {siglas}
        </span>
      </div>
    );
  }

  return (
    <div className="w-14 h-14 rounded-md border border-[#E2E8F0] bg-white p-1.5 flex items-center justify-center shrink-0">
      <img
        src={logoUrl}
        alt={`Emblema institucional de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain grayscale opacity-85 group-hover:opacity-100 transition-opacity"
      />
    </div>
  );
}

export function ArchiveNetworkSection({ members }: ArchiveNetworkSectionProps) {
  const activeMembers = useMemo(
    () =>
      members && members.length > 0 ? members : DEFAULT_ARCHIVE_NETWORK,
    [members]
  );
  const [selectedId, setSelectedId] = useState<string>(
    () => activeMembers[0]?.id ?? ''
  );

  useEffect(() => {
    if (!activeMembers.some((m) => m.id === selectedId)) {
      setSelectedId(activeMembers[0]?.id ?? '');
    }
  }, [activeMembers, selectedId]);

  const halfTrackMembers = useMemo(() => {
    const repeats = Math.max(2, Math.ceil(10 / Math.max(1, activeMembers.length)));
    const items: Array<{ member: ArchiveNetworkMember; copyIndex: number }> = [];
    for (let r = 0; r < repeats; r += 1) {
      for (const member of activeMembers) {
        items.push({ member, copyIndex: r });
      }
    }
    return items;
  }, [activeMembers]);

  const handleSelectMember = (memberId: string) => {
    setSelectedId(memberId);
    const cardEl = document.getElementById(`red-archivo-${memberId}`);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <section
      id="red-de-archivos"
      aria-labelledby="red-archivos-heading"
      className="bg-white border-y border-[#E2E8F0] scroll-mt-20 py-16 lg:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#E2E8F0]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#B48A3E]">
              Cooperación Institucional y Repositorios Aliados
            </p>
            <h2
              id="red-archivos-heading"
              className="mt-2 font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1A1A1A]"
            >
              Red de Archivos
            </h2>
          </div>
          <div className="max-w-md space-y-1.5">
            <p className="text-sm text-[#4A5568] leading-relaxed">
              Articulación interinstitucional de archivos históricos, museos y repositorios académicos dedicados a la preservación documental y el intercambio investigativo.
            </p>
            <p className="text-xs font-mono tabular-nums text-[#0F2C59]">
              {activeMembers.length}{' '}
              {activeMembers.length === 1
                ? 'archivo integrante'
                : 'archivos integrantes'}
            </p>
          </div>
        </div>
      </div>

      {/* Continuous Left-to-Right Grayscale Logo Ribbon Band */}
      <div
        className="mt-8 relative overflow-hidden bg-[#F9F9F7] border-y border-[#E2E8F0] py-7 archive-marquee-viewport"
        aria-label="Cinta institucional de logotipos de la Red de Archivos"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-[#F9F9F7] to-transparent z-10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-[#F9F9F7] to-transparent z-10"
          aria-hidden="true"
        />

        <div className="archive-marquee-track">
          {[0, 1].map((halfIdx) => (
            <div
              key={`half-${halfIdx}`}
              className="flex items-center gap-6 sm:gap-10 pr-6 sm:pr-10 shrink-0"
              aria-hidden={halfIdx === 1}
            >
              {halfTrackMembers.map(({ member, copyIndex }) => {
                const isSelected = selectedId === member.id;
                return (
                  <button
                    key={`${halfIdx}-${copyIndex}-${member.id}`}
                    type="button"
                    tabIndex={halfIdx === 1 ? -1 : undefined}
                    onClick={() => handleSelectMember(member.id)}
                    aria-pressed={halfIdx === 0 ? isSelected : undefined}
                    className="group flex items-center gap-3.5 px-4 py-2.5 rounded-lg border border-transparent hover:border-[#E2E8F0] hover:bg-white/80 transition-colors cursor-pointer shrink-0 text-left"
                  >
                    <MarqueeLogoImage
                      logoUrl={member.logoUrl}
                      siglas={member.siglas}
                      name={member.name}
                      isSelected={isSelected}
                    />
                    <div className="min-w-0 max-w-[190px]">
                      <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#4A5568] group-hover:text-[#0F2C59]">
                        {member.siglas}
                      </p>
                      <p className="mt-0.5 text-xs sm:text-sm font-medium text-[#1A1A1A] leading-snug line-clamp-2">
                        {member.name}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Institutional Profiles of Network Members */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {activeMembers.map((member) => {
            const isSelected = selectedId === member.id;
            return (
              <article
                key={member.id}
                id={`red-archivo-${member.id}`}
                onClick={() => setSelectedId(member.id)}
                className={`group rounded-lg border p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#F9F9F7] border-[#0F2C59]'
                    : 'bg-white border-[#E2E8F0] hover:border-[#0F2C59]/50'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-3.5">
                    <DirectoryLogoThumb
                      logoUrl={member.logoUrl}
                      siglas={member.siglas}
                      name={member.name}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#4A5568]">
                        <span className="font-mono font-semibold text-[#0F2C59]">
                          {member.siglas}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{member.city}</span>
                      </div>
                      <h3 className="mt-1 font-serif text-lg sm:text-xl font-semibold text-[#1A1A1A] leading-snug">
                        {member.name}
                      </h3>
                    </div>
                  </div>

                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#B48A3E]">
                    {member.custodialScope}
                  </p>

                  <p className="text-sm text-[#4A5568] leading-relaxed">
                    {member.description}
                  </p>
                </div>

                {member.websiteUrl && (
                  <div className="pt-3 border-t border-[#E2E8F0]">
                    <a
                      href={member.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2C59] hover:text-[#B48A3E] underline underline-offset-4 transition-colors"
                    >
                      <span>Portal institucional</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
