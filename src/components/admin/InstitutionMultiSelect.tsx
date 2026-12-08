import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, Lock, Search, X } from 'lucide-react';

export interface InstitutionOptionMeta {
  name: string;
  count?: number;
}

interface InstitutionMultiSelectProps {
  id?: string;
  label?: string;
  helperText?: string;
  options: Array<string | InstitutionOptionMeta>;
  selectedInstitutions: string[];
  onChange: (next: string[]) => void;
  hasGlobalAccess?: boolean;
  lockedInstitution?: string;
  allLabel?: string;
  emptyOptionsLabel?: string;
  compact?: boolean;
}

export function InstitutionMultiSelect({
  id = 'institution-multi-select',
  label = 'Institución(es)',
  helperText,
  options,
  selectedInstitutions,
  onChange,
  hasGlobalAccess = true,
  lockedInstitution,
  allLabel = 'Todas las instituciones',
  emptyOptionsLabel = 'No hay instituciones registradas.',
  compact = false,
}: InstitutionMultiSelectProps) {
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const normalizedOptions = useMemo<InstitutionOptionMeta[]>(() => {
    const map = new Map<string, number | undefined>();
    for (const opt of options) {
      if (typeof opt === 'string') {
        const clean = opt.trim();
        if (clean && !map.has(clean)) {
          map.set(clean, undefined);
        }
      } else {
        const clean = opt.name.trim();
        if (clean) {
          map.set(clean, opt.count);
        }
      }
    }
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [options]);

  const filteredChoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) =>
      opt.name.toLowerCase().includes(q)
    );
  }, [normalizedOptions, searchQuery]);

  const selectedSet = useMemo(
    () => new Set(selectedInstitutions),
    [selectedInstitutions]
  );

  useEffect(() => {
    if (!dropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  if (!hasGlobalAccess && lockedInstitution) {
    return (
      <div>
        {label && (
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor={id}
              className="block text-xs font-medium text-[#1A1A1A]"
            >
              {label}
            </label>
            <span className="text-[11px] text-[#4A5568]">
              Alcance asignado
            </span>
          </div>
        )}
        <div
          id={id}
          className={`w-full ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } bg-[#F1F5F9] border border-[#CBD5E1] rounded-md text-[#0F2C59] font-medium flex items-center justify-between gap-2`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Building2 className="w-3.5 h-3.5 text-[#B48A3E] shrink-0" aria-hidden="true" />
            <span className="truncate">{lockedInstitution}</span>
          </span>
          <Lock className="w-3.5 h-3.5 text-[#4A5568] shrink-0" aria-hidden="true" />
        </div>
      </div>
    );
  }

  const toggleInstitution = (name: string) => {
    if (selectedSet.has(name)) {
      onChange(selectedInstitutions.filter((item) => item !== name));
    } else {
      onChange([...selectedInstitutions, name]);
    }
  };

  const selectOnly = (name: string) => {
    onChange([name]);
    setDropdownOpen(false);
  };

  const selectAllIndividual = () => {
    onChange(normalizedOptions.map((o) => o.name));
  };

  const totalCount = normalizedOptions.reduce(
    (sum, item) => sum + (typeof item.count === 'number' ? item.count : 0),
    0
  );
  const hasCounts = normalizedOptions.some((o) => typeof o.count === 'number');
  const selectedCount = normalizedOptions.reduce(
    (sum, item) =>
      selectedSet.has(item.name) && typeof item.count === 'number'
        ? sum + item.count
        : sum,
    0
  );

  const buttonSummary =
    selectedInstitutions.length === 0
      ? hasCounts
        ? `${allLabel} (${totalCount} reg.)`
        : `${allLabel} (${normalizedOptions.length})`
      : selectedInstitutions.length === 1
        ? hasCounts
          ? `${selectedInstitutions[0]} (${selectedCount} reg.)`
          : selectedInstitutions[0]
        : hasCounts
          ? `${selectedInstitutions.length} instituciones (${selectedCount} reg.)`
          : `${selectedInstitutions.length} instituciones seleccionadas`;

  return (
    <div ref={containerRef}>
      {label && (
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label
            htmlFor={id}
            className="block text-xs font-medium text-[#1A1A1A]"
          >
            {label}
          </label>
          {helperText && (
            <span className="text-[11px] text-[#4A5568] truncate">
              {helperText}
            </span>
          )}
        </div>
      )}

      <div className="relative">
        <button
          id={id}
          type="button"
          aria-expanded={dropdownOpen}
          onClick={() => setDropdownOpen((open) => !open)}
          className={`w-full ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
          } bg-[#F9F9F7] border border-[#E2E8F0] hover:border-[#0F2C59] rounded-md text-[#1A1A1A] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Building2
              className="w-3.5 h-3.5 text-[#B48A3E] shrink-0"
              aria-hidden="true"
            />
            <span className="truncate">{buttonSummary}</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#4A5568] shrink-0 transition-transform ${
              dropdownOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {dropdownOpen && (
          <div className="absolute left-0 right-0 min-w-[260px] z-30 mt-1.5 bg-white border border-[#E2E8F0] rounded-md shadow-lg overflow-hidden">
            <div className="p-2.5 bg-[#F9F9F7] border-b border-[#E2E8F0] space-y-2">
              {normalizedOptions.length > 4 && (
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#4A5568] absolute left-2.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar institución..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#E2E8F0] rounded text-[#1A1A1A]"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className={`font-medium cursor-pointer ${
                    selectedInstitutions.length === 0
                      ? 'text-[#0F2C59] underline'
                      : 'text-[#4A5568] hover:text-[#0F2C59]'
                  }`}
                >
                  Todas
                </button>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={selectAllIndividual}
                    className="text-[#0F2C59] hover:underline cursor-pointer"
                  >
                    Marcar todas
                  </button>
                  {selectedInstitutions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange([])}
                      className="text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer"
                    >
                      Limpiar ({selectedInstitutions.length})
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-[#F1F5F9]">
              <button
                type="button"
                onClick={() => {
                  onChange([]);
                  setDropdownOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  selectedInstitutions.length === 0
                    ? 'bg-[#0F2C59]/10 text-[#0F2C59] font-semibold'
                    : 'text-[#1A1A1A] hover:bg-[#F9F9F7]'
                }`}
              >
                <span>{allLabel}</span>
                {hasCounts && (
                  <span className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                    {totalCount}
                  </span>
                )}
              </button>

              {filteredChoices.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-[#4A5568]">
                  {emptyOptionsLabel}
                </p>
              ) : (
                filteredChoices.map((opt) => {
                  const checked = selectedSet.has(opt.name);
                  return (
                    <div
                      key={opt.name}
                      className={`px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#F9F9F7] ${
                        checked ? 'bg-[#F8FAFC]' : ''
                      }`}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleInstitution(opt.name)}
                          className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#0F2C59] shrink-0"
                        />
                        <span
                          className={`truncate ${
                            checked
                              ? 'font-medium text-[#0F2C59]'
                              : 'text-[#1A1A1A]'
                          }`}
                          title={opt.name}
                        >
                          {opt.name}
                        </span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        {typeof opt.count === 'number' && (
                          <span className="font-mono text-[11px] text-[#4A5568] tabular-nums">
                            ({opt.count})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => selectOnly(opt.name)}
                          className="text-[11px] font-medium text-[#0F2C59] hover:underline cursor-pointer"
                        >
                          Solo esta
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-3 py-2 bg-[#F9F9F7] border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#4A5568]">
                {selectedInstitutions.length === 0
                  ? 'Mostrando todas'
                  : `${selectedInstitutions.length} seleccionada(s)`}
              </span>
              <button
                type="button"
                onClick={() => setDropdownOpen(false)}
                className="px-2.5 py-1 font-medium text-white bg-[#0F2C59] hover:bg-[#0B2246] rounded cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedInstitutions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {selectedInstitutions.map((inst) => (
            <span
              key={inst}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#F9F9F7] border border-[#CBD5E1] text-[#0F2C59] rounded max-w-full"
            >
              <span className="truncate max-w-[200px]">{inst}</span>
              <button
                type="button"
                aria-label={`Quitar ${inst}`}
                onClick={() => toggleInstitution(inst)}
                className="text-[#4A5568] hover:text-[#1A1A1A] cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] text-[#4A5568] hover:text-[#0F2C59] underline cursor-pointer ml-1"
          >
            Mostrar todas
          </button>
        </div>
      )}
    </div>
  );
}
