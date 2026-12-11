import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Building2,
  MapPin,
  Search,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest, isAbortError } from '@/api/client';

export interface SearchSuggestionsPayload {
  query: string;
  unsupported_role_detected?: string | null;
  corrected_terms?: Record<string, string>;
  supported_roles?: Array<{ value: string; label: string; open_count: number }>;
  groups: {
    job_titles: Array<{ value: string; specialty?: string; count: number }>;
    specialties: Array<{ value: string; label?: string; count: number }>;
    facilities: Array<{ value: string; facility_type?: string; country_name?: string; count: number }>;
    locations: Array<{ label: string; country_iso: string; city_region?: string; count: number }>;
    skills: Array<{ value: string; count: number }>;
  };
}

interface FlatSuggestionOption {
  id: string;
  group: string;
  label: string;
  meta?: string;
  count?: number;
  kind: 'role' | 'title' | 'specialty' | 'facility' | 'location' | 'skill' | 'reset_role';
  payload: Record<string, string>;
}

export function JobSearchCombobox({
  value,
  onChange,
  onCommitSearch,
  onSelectSpecialty,
  onSelectFacility,
  onSelectLocation,
  onSelectSkill,
  onSelectRole,
  onClear,
  suggestionsEndpoint = '/jobs/search-suggestions',
  placeholder = 'Search job titles, specialisations, hospitals, or locations...',
}: {
  value: string;
  onChange: (nextValue: string) => void;
  onCommitSearch: (nextQuery: string) => void;
  onSelectSpecialty: (specialty: string) => void;
  onSelectFacility: (facility: string) => void;
  onSelectLocation: (countryIso: string, cityRegion: string) => void;
  onSelectSkill: (skill: string) => void;
  onSelectRole: (role: string) => void;
  onClear: () => void;
  suggestionsEndpoint?: string;
  placeholder?: string;
}) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [suggestions, setSuggestions] = useState<SearchSuggestionsPayload | null>(null);
  const defaultCacheRef = useRef<{ endpoint: string; data: SearchSuggestionsPayload } | null>(null);

  // Fetch initial DB suggestions cleanly on mount and update while typing
  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed && defaultCacheRef.current && defaultCacheRef.current.endpoint === suggestionsEndpoint) {
      setSuggestions(defaultCacheRef.current.data);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        const sep = suggestionsEndpoint.includes('?') ? '&' : '?';
        apiRequest<SearchSuggestionsPayload>(
          `${suggestionsEndpoint}${sep}q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        )
          .then((res) => {
            if (!trimmed) defaultCacheRef.current = { endpoint: suggestionsEndpoint, data: res };
            setSuggestions(res);
            setActiveIdx(-1);
          })
          .catch((err) => {
            if (!isAbortError(err)) {
              // Keep existing suggestions silently if transient error
            }
          });
      },
      trimmed ? 130 : 0
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, suggestionsEndpoint]);

  // Close dropdown on outside click/touch
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [open]);

  const { groups, flatOptions } = useMemo(() => {
    const builtGroups: Array<{ title: string; items: FlatSuggestionOption[] }> = [];
    const flat: FlatSuggestionOption[] = [];

    if (!suggestions) {
      return { groups: builtGroups, flatOptions: flat };
    }

    const addGroup = (title: string, items: FlatSuggestionOption[]) => {
      if (!items.length) return;
      builtGroups.push({ title, items });
      flat.push(...items);
    };

    if (suggestions.unsupported_role_detected) {
      addGroup('Current Scope', [
        {
          id: 'opt-role-rn-fallback',
          group: 'Current Scope',
          label: 'Browse Registered Nurse roles instead',
          meta: 'Doctors, Pharmacists & Allied Health coming soon',
          kind: 'reset_role',
          payload: { role: 'Registered Nurse' },
        },
      ]);
      return { groups: builtGroups, flatOptions: flat };
    }

    if (!value.trim() && suggestions.supported_roles?.length) {
      addGroup(
        'Professional Role',
        suggestions.supported_roles.map((r, i) => ({
          id: `opt-role-${i}`,
          group: 'Professional Role',
          label: r.label,
          meta: 'Validated regulatory coverage',
          count: r.open_count,
          kind: 'role',
          payload: { role: r.value },
        }))
      );
    }

    addGroup(
      'Job titles',
      suggestions.groups.job_titles.map((t, i) => ({
        id: `opt-title-${i}`,
        group: 'Job titles',
        label: t.value,
        meta: t.specialty,
        count: t.count,
        kind: 'title',
        payload: { value: t.value },
      }))
    );

    addGroup(
      'Specialisations',
      suggestions.groups.specialties.map((sp, i) => ({
        id: `opt-spec-${i}`,
        group: 'Specialisations',
        label: sp.value,
        meta: sp.label && sp.label !== sp.value ? sp.label : 'Nursing speciality',
        count: sp.count,
        kind: 'specialty',
        payload: { value: sp.value },
      }))
    );

    addGroup(
      'Hospitals and facilities',
      suggestions.groups.facilities.map((f, i) => ({
        id: `opt-fac-${i}`,
        group: 'Hospitals and facilities',
        label: f.value,
        meta: [f.facility_type, f.country_name].filter(Boolean).join(' • '),
        count: f.count,
        kind: 'facility',
        payload: { value: f.value },
      }))
    );

    addGroup(
      'Countries and locations',
      suggestions.groups.locations.map((loc, i) => ({
        id: `opt-loc-${i}`,
        group: 'Countries and locations',
        label: loc.label,
        meta: loc.city_region ? 'City / Region' : 'Destination country',
        count: loc.count,
        kind: 'location',
        payload: { countryIso: loc.country_iso, cityRegion: loc.city_region || '' },
      }))
    );

    addGroup(
      'Clinical skills',
      suggestions.groups.skills.map((sk, i) => ({
        id: `opt-skill-${i}`,
        group: 'Clinical skills',
        label: sk.value,
        meta: 'Required / desired skill',
        count: sk.count,
        kind: 'skill',
        payload: { value: sk.value },
      }))
    );

    return { groups: builtGroups, flatOptions: flat };
  }, [suggestions, value]);

  const handleSelectOption = (opt: FlatSuggestionOption) => {
    setOpen(false);
    setActiveIdx(-1);
    if (opt.kind === 'specialty') {
      onSelectSpecialty(opt.payload.value);
    } else if (opt.kind === 'location') {
      onSelectLocation(opt.payload.countryIso, opt.payload.cityRegion);
    } else if (opt.kind === 'facility') {
      onSelectFacility(opt.payload.value);
    } else if (opt.kind === 'skill') {
      onSelectSkill(opt.payload.value);
    } else if (opt.kind === 'role') {
      onSelectRole(opt.payload.role);
    } else if (opt.kind === 'reset_role') {
      onChange('');
      onCommitSearch('');
      onSelectRole('Registered Nurse');
    } else {
      onChange(opt.payload.value);
      onCommitSearch(opt.payload.value);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      if (flatOptions.length > 0) {
        setActiveIdx((prev) => (prev + 1) % flatOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      if (flatOptions.length > 0) {
        setActiveIdx((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (open && activeIdx >= 0 && flatOptions[activeIdx]) {
        e.preventDefault();
        handleSelectOption(flatOptions[activeIdx]);
      } else {
        setOpen(false);
        setActiveIdx(-1);
        onCommitSearch(value.trim());
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIdx(-1);
    }
  };

  useEffect(() => {
    if (activeIdx < 0) return;
    const opt = flatOptions[activeIdx];
    if (!opt) return;
    const el = document.getElementById(`${listboxId}-${opt.id}`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIdx, flatOptions, listboxId]);

  const iconForGroup = (title: string) => {
    if (title === 'Job titles') return <Stethoscope className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />;
    if (title === 'Specialisations') return <Sparkles className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />;
    if (title === 'Hospitals and facilities') return <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />;
    if (title === 'Countries and locations') return <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />;
    if (title === 'Professional Role') return <UserCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />;
    return <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
  };

  const activeDomId =
    open && activeIdx >= 0 && flatOptions[activeIdx]
      ? `${listboxId}-${flatOptions[activeIdx].id}`
      : undefined;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <label htmlFor={inputId} className="visually-hidden">
        Search jobs by title, specialisation, hospital, country, or clinical skill
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && (flatOptions.length > 0 || Boolean(suggestions?.unsupported_role_detected))}
          aria-controls={listboxId}
          aria-activedescendant={activeDomId}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          value={value}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIdx(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onClear();
              setActiveIdx(-1);
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Clear search query"
            className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (groups.length > 0 || suggestions?.unsupported_role_detected) && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Healthcare job search suggestions"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
        >
          {suggestions?.unsupported_role_detected && (
            <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <strong>{suggestions.unsupported_role_detected}</strong> roles are not yet available. CareBridge AI currently covers{' '}
              <strong>Registered Nurse</strong> jobs in the UK, Germany, and UAE.
            </div>
          )}

          {suggestions?.corrected_terms && Object.keys(suggestions.corrected_terms).length > 0 && (
            <div className="mb-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-[11px] font-medium text-teal-800">
              Showing suggestions for{' '}
              {Object.entries(suggestions.corrected_terms)
                .map(([typed, fixed]) => `"${fixed}" (from "${typed}")`)
                .join(', ')}
            </div>
          )}

          <div className="space-y-2">
            {groups.map((grp) => (
              <div key={grp.title}>
                <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  {iconForGroup(grp.title)}
                  <span>{grp.title}</span>
                </p>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const optionIndex = flatOptions.findIndex((o) => o.id === item.id);
                    const isSelected = optionIndex === activeIdx;
                    return (
                      <div
                        key={item.id}
                        id={`${listboxId}-${item.id}`}
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectOption(item)}
                        className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors ${
                          isSelected ? 'bg-teal-50 text-[#0a1f3d]' : 'text-slate-800 hover:bg-slate-100/80'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs sm:text-sm font-medium">{item.label}</p>
                          {item.meta && <p className="truncate text-[11px] text-slate-500">{item.meta}</p>}
                        </div>
                        {typeof item.count === 'number' && (
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                            {item.count} {item.count === 1 ? 'role' : 'roles'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
