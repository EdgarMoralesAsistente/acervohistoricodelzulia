import { useState, type MouseEvent } from 'react';
import { Lock, Menu, Search, X } from 'lucide-react';

interface HeaderProps {
  onOpenCatalog: () => void;
  isCatalogActive?: boolean;
  onNavigateToSection?: (sectionId: string) => void;
  onOpenAdmin: () => void;
}

const NAV_LINKS = [
  { label: 'La Institución', href: '#institucion' },
  { label: 'Colecciones', href: '#colecciones' },
  { label: 'Red de Archivos', href: '#red-de-archivos' },
  { label: 'Blog', href: '#blog' },
  { label: 'Prensa', href: '#prensa' },
  { label: 'Consulta', href: '#consulta' },
  { label: 'Contacto', href: '#contacto' },
];

export function Header({
  onOpenCatalog,
  isCatalogActive = false,
  onNavigateToSection,
  onOpenAdmin,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleBrandClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false);
    if (onNavigateToSection) {
      event.preventDefault();
      onNavigateToSection('inicio');
    }
  };

  const handleSectionNavigation = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setMobileMenuOpen(false);
    const targetId = href.replace(/^#/, '');
    if (onNavigateToSection) {
      event.preventDefault();
      onNavigateToSection(targetId);
      return;
    }
    const targetElement = document.getElementById(targetId);
    if (targetElement) {
      event.preventDefault();
      window.history.replaceState(null, '', href);
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F9F9F7]/92 backdrop-blur-md border-b border-[#E2E8F0]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2.5 sm:gap-4 xl:gap-6 h-16">
          {/* Zone 1: Single-line institutional wordmark */}
          <a
            href="#inicio"
            onClick={handleBrandClick}
            className="font-serif text-[15px] sm:text-lg font-semibold tracking-tight text-[#0F2C59] truncate min-w-0 sm:whitespace-nowrap sm:shrink-0 hover:opacity-85 transition-opacity"
          >
            Acervo Histórico del Estado Zulia
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Navegación principal"
            className="hidden xl:flex items-center gap-5 2xl:gap-6 text-sm font-medium text-[#4A5568]"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleSectionNavigation(e, item.href)}
                className="relative py-1 hover:text-[#0F2C59] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:bottom-0 after:w-0 after:h-[1.5px] after:bg-[#B48A3E] hover:after:w-full after:transition-all after:duration-200"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Primary Catalog subpage CTA + Admin console access + mobile quick search + mobile hamburger */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCatalog}
              aria-current={isCatalogActive ? 'page' : undefined}
              className={`hidden sm:inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCatalogActive
                  ? 'text-white bg-[#0B2246] ring-2 ring-[#B48A3E]/60'
                  : 'text-white bg-[#0F2C59] hover:bg-[#0B2246]'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-[#E6C98F]" aria-hidden="true" />
              <span>Catálogo Digital</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label="Ingresar a la Consola de Administración"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0F2C59] bg-white border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#B48A3E]" aria-hidden="true" />
              <span>Administración</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCatalog();
              }}
              aria-current={isCatalogActive ? 'page' : undefined}
              aria-label="Abrir Catálogo Digital"
              className={`sm:hidden inline-flex items-center justify-center w-10 h-10 rounded-md transition-colors cursor-pointer ${
                isCatalogActive
                  ? 'text-white bg-[#0B2246] ring-2 ring-[#B48A3E]/60'
                  : 'text-white bg-[#0F2C59] hover:bg-[#0B2246]'
              }`}
            >
              <Search className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
              className="xl:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-[#E2E8F0] bg-white text-[#1A1A1A] hover:border-[#0F2C59] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileMenuOpen && (
        <div
          id="mobile-navigation-drawer"
          className="xl:hidden border-t border-[#E2E8F0] bg-[#FFFFFF]"
        >
          <div className="max-w-7xl mx-auto px-4 py-4 space-y-1">
            <p className="px-2 pb-2 text-xs text-[#4A5568] border-b border-[#E2E8F0]">
              Patrimonio y Memoria Documental · Maracaibo
            </p>
            <nav aria-label="Navegación móvil" className="flex flex-col pt-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleSectionNavigation(e, item.href)}
                  className="px-2 py-3 text-sm font-medium text-[#1A1A1A] hover:text-[#0F2C59] hover:bg-[#F9F9F7] rounded-md transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCatalog();
                }}
                aria-current={isCatalogActive ? 'page' : undefined}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded-md transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#E6C98F]" aria-hidden="true" />
                <span>Catálogo Digital</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAdmin();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F2C59] bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 text-[#B48A3E]" aria-hidden="true" />
                <span>Administración</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
