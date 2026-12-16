import { Mail, MapPin, Clock } from 'lucide-react';
import { INSTITUTION_INFO } from '../data/collections';
import type { InstitutionInfo } from '../types/archive';

interface FooterProps {
  institution?: InstitutionInfo & { publicReservationsEnabled?: boolean };
  onOpenCatalog: () => void;
  onNavigateToSection?: (sectionId: string) => void;
  onOpenAppointment: () => void;
  onOpenAdmin: () => void;
}

export function Footer({
  institution = INSTITUTION_INFO,
  onOpenCatalog,
  onNavigateToSection,
  onOpenAppointment,
  onOpenAdmin,
}: FooterProps) {
  const handleAnchorClick = (sectionId: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigateToSection) return;
    e.preventDefault();
    onNavigateToSection(sectionId);
  };

  return (
    <footer id="contacto" className="bg-[#0F2C59] text-[#F9F9F7]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12 pb-12 border-b border-white/15">
          {/* Block 1: Institutional Identity */}
          <div className="md:col-span-5 space-y-4">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#E6C98F]">
              {institution.subtitle}
            </p>
            <h2 className="font-serif text-2xl font-semibold text-white">
              {institution.name}
            </h2>
            <p className="text-sm text-[#D7E0EE] leading-relaxed max-w-md">
              Institución encargada de custodiar, catalogar y facilitar el acceso ciudadano e investigativo a los fondos documentales, gacetas oficiales, prensa histórica y bibliografía sobre el Zulia.
            </p>
          </div>

          {/* Block 2: Navigation */}
          <div className="md:col-span-3 space-y-4">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
              Navegación
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E2E8F0]">
              <li>
                <a
                  href="#institucion"
                  onClick={handleAnchorClick('institucion')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  La Institución
                </a>
              </li>
              <li>
                <a
                  href="#colecciones"
                  onClick={handleAnchorClick('colecciones')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  Fondos y Colecciones
                </a>
              </li>
              <li>
                <a
                  href="#red-de-archivos"
                  onClick={handleAnchorClick('red-de-archivos')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  Red de Archivos
                </a>
              </li>
              <li>
                <a
                  href="#blog"
                  onClick={handleAnchorClick('blog')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  Blog
                </a>
              </li>
              <li>
                <a
                  href="#prensa"
                  onClick={handleAnchorClick('prensa')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  Prensa
                </a>
              </li>
              <li>
                <a
                  href="#consulta"
                  onClick={handleAnchorClick('consulta')}
                  className="hover:text-white hover:underline transition-colors"
                >
                  Consulta y Normativa
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCatalog}
                  className="hover:text-white hover:underline transition-colors text-left cursor-pointer"
                >
                  Buscador del Catálogo
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="text-[#E6C98F] hover:text-white hover:underline transition-colors text-left cursor-pointer"
                >
                  Acceso Administrativo
                </button>
              </li>
            </ul>
          </div>

          {/* Block 3: Contact & Location */}
          <div className="md:col-span-4 space-y-4">
            <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#E6C98F]">
              Sede y Atención al Investigador
            </h3>
            <ul className="space-y-3 text-sm text-[#E2E8F0]">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#E6C98F] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {institution.address}. {institution.city}.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#E6C98F] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{institution.hours}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#E6C98F] shrink-0 mt-0.5" aria-hidden="true" />
                <a
                  href={`mailto:${institution.email}`}
                  className="hover:text-white underline underline-offset-4 break-all"
                >
                  {institution.email}
                </a>
              </li>
            </ul>
            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenAppointment}
                className="inline-flex items-center px-4 py-2 text-xs font-medium text-[#0F2C59] bg-[#F9F9F7] hover:bg-white rounded-md transition-colors cursor-pointer"
              >
                Solicitar turno de consulta
              </button>
            </div>
          </div>
        </div>

        <div className="pt-6 space-y-2 text-xs text-[#CBD5E1]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p>
              © {new Date().getFullYear()} {institution.name} · {institution.city}.
            </p>
            <p>Acceso público a la memoria documental y patrimonio bibliográfico regional.</p>
          </div>
          <p className="text-[11px] text-[#CBD5E1]/75 sm:text-right">
            Diseño y desarrollo de la plataforma:{' '}
            <a
              href="mailto:edgarmorales.asistente@gmail.com"
              className="text-[#E6C98F]/90 hover:text-white underline underline-offset-2 transition-colors"
            >
              Lcdo. Edgar Morales
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
