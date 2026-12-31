import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useI18n } from '../../context/I18nContext';
import { countryAliases, normalizeLocation, useLocationOptions } from '../../hooks/useLocationOptions';

const copy = {
  en: {
    searchCountry: 'Search countries',
    searchCity: 'Search or select a city',
    noResults: 'No matching results',
    more: 'Show more',
    showing: 'Type to search all cities.',
    manual: "My city isn't listed – enter it manually",
    useList: 'Choose from the city list',
    enterCity: 'Enter city name',
    use: 'Use',
    loading: 'Loading cities…',
    error: 'Unable to load all location data. You can retry or enter the city manually.',
    retry: 'Retry',
    none: 'No cities are listed for this country. Please enter your city below.',
    clear: 'Clear',
    isoAliases: '',
  },
  de: {
    searchCountry: 'Land suchen',
    searchCity: 'Stadt suchen oder auswählen',
    noResults: 'Keine passenden Ergebnisse',
    more: 'Mehr anzeigen',
    showing: 'Tippen Sie, um alle Städte zu durchsuchen.',
    manual: 'Meine Stadt ist nicht aufgeführt – manuell eingeben',
    useList: 'Aus der Städteliste wählen',
    enterCity: 'Stadt eingeben',
    use: 'Verwenden',
    loading: 'Städte werden geladen…',
    error: 'Nicht alle Standortdaten konnten geladen werden. Versuchen Sie es erneut oder geben Sie die Stadt manuell ein.',
    retry: 'Erneut versuchen',
    none: 'Für dieses Land sind keine Städte aufgeführt. Bitte geben Sie Ihre Stadt unten ein.',
    clear: 'Löschen',
    isoAliases: '',
  },
  tr: {
    searchCountry: 'Ülke ara',
    searchCity: 'Şehir ara veya seç',
    noResults: 'Eşleşen sonuç yok',
    more: 'Daha fazla göster',
    showing: 'Tüm şehirlerde aramak için yazın.',
    manual: 'Şehrim listede yok – manuel gir',
    useList: 'Şehir listesinden seç',
    enterCity: 'Şehir adını girin',
    use: 'Kullan',
    loading: 'Şehirler yükleniyor…',
    error: 'Tüm konum verileri yüklenemedi. Tekrar deneyebilir veya şehri manuel girebilirsiniz.',
    retry: 'Tekrar dene',
    none: 'Bu ülke için listelenmiş şehir yok. Lütfen şehrinizi aşağıya girin.',
    clear: 'Temizle',
    isoAliases: '',
  },
};

const cityAliases: Record<string, string[]> = {
  'DE:Munich': ['München'],
  'DE:Cologne': ['Köln'],
  'DE:Nuremberg': ['Nürnberg'],
  'DE:Hanover': ['Hannover'],
  'DE:Frankfurt': ['Frankfurt am Main'],
  'IT:Rome': ['Roma'],
  'IT:Milan': ['Milano'],
  'IT:Venice': ['Venezia'],
  'IT:Florence': ['Firenze'],
  'IT:Naples': ['Napoli'],
  'AT:Vienna': ['Wien'],
  'BE:Brussels': ['Bruxelles', 'Brussel'],
  'CZ:Prague': ['Praha'],
  'PL:Warsaw': ['Warszawa'],
  'PT:Lisbon': ['Lisboa'],
  'GR:Athens': ['Athina'],
  'US:New York': ['New York City', 'NYC'],
};

interface Option {
  value: string;
  label: string;
  search: string;
  custom?: boolean;
}

interface SearchSelectProps {
  id: string;
  label: string;
  name?: string;
  value: string;
  options: Option[];
  placeholder: string;
  disabled?: boolean;
  allowCustom?: boolean;
  onChange: (value: string) => void;
}

const PAGE_SIZE = 100;

const SearchSelect: React.FC<SearchSelectProps> = ({
  id, label, name, value, options, placeholder, disabled, allowCustom, onChange,
}) => {
  const { colors } = useTheme();
  const { language } = useI18n();
  const l = copy[language] || copy.en;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [active, setActive] = useState(-1);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = id + '-list';

  const filtered = useMemo(() => {
    const q = normalizeLocation(editing ? query : '');
    if (!q) return options;
    const starts: Option[] = [];
    const contains: Option[] = [];
    for (const option of options) {
      const normalized = normalizeLocation(option.label);
      if (normalized.indexOf(q) === 0) starts.push(option);
      else if (option.search.indexOf(q) !== -1) contains.push(option);
    }
    return starts.concat(contains);
  }, [options, query, editing]);

  const customText = editing ? query.trim() : '';
  const customOption: Option | null =
    allowCustom && customText && !options.some((o) => normalizeLocation(o.value) === normalizeLocation(customText))
      ? { value: customText, label: l.use + ' "' + customText + '"', search: '', custom: true }
      : null;

  const visible = filtered.slice(0, limit);
  if (customOption) visible.push(customOption);

  useEffect(() => {
    if (!open || active < 0 || !listRef.current) return;
    const item = listRef.current.querySelector('[data-index="' + active + '"]') as HTMLElement | null;
    if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const close = () => {
    setOpen(false);
    setEditing(false);
    setQuery('');
    setActive(-1);
    setLimit(PAGE_SIZE);
  };

  const choose = (next: string) => {
    onChange(next);
    close();
  };

  // Preserve text typed directly into the city field when the user moves on.
  // Countries must always come from the country list.
  const commitAndClose = () => {
    if (editing) {
      const trimmed = query.trim();
      if (!trimmed) {
        onChange('');
      } else {
        const exact = options.find((o) => normalizeLocation(o.value) === normalizeLocation(trimmed));
        if (exact) onChange(exact.value);
        else if (allowCustom) onChange(trimmed);
      }
    }
    close();
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.75rem',
    paddingRight: '2.5rem',
    border: '1px solid ' + colors.border,
    borderRadius: '8px',
    fontSize: '1rem',
    backgroundColor: colors.inputBg,
    color: colors.text,
    boxSizing: 'border-box',
    opacity: disabled ? 0.65 : 1,
  };

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 && visible[active] ? listId + '-' + active : undefined}
        autoComplete="off"
        maxLength={allowCustom ? 200 : undefined}
        disabled={disabled}
        value={editing ? query : value}
        placeholder={placeholder}
        style={inputStyle}
        onFocus={(e) => {
          setOpen(true);
          e.currentTarget.select();
        }}
        onClick={() => setOpen(true)}
        onBlur={commitAndClose}
        onChange={(e) => {
          setQuery(e.target.value);
          setEditing(true);
          setOpen(true);
          setActive(-1);
          setLimit(PAGE_SIZE);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, visible.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && open) {
            e.preventDefault();
            if (active >= 0 && visible[active]) choose(visible[active].value);
            else if (editing && filtered.length > 0) choose(filtered[0].value);
            else if (editing && customOption) choose(customOption.value);
            else close();
          } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            close();
          }
        }}
      />
      <span
        aria-hidden="true"
        onMouseDown={(e) => {
          e.preventDefault();
          if (disabled) return;
          if (open) commitAndClose();
          else {
            inputRef.current?.focus();
            setOpen(true);
          }
        }}
        style={{
          position: 'absolute',
          right: '0.85rem',
          top: '50%',
          transform: 'translateY(-50%)',
          color: colors.textMuted,
          cursor: disabled ? 'default' : 'pointer',
          userSelect: 'none',
        }}
      >
        ▾
      </span>
      {open && !disabled && (
        <div
          style={{
            position: 'absolute',
            zIndex: 50,
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            backgroundColor: colors.inputBg,
            color: colors.text,
            border: '1px solid ' + colors.border,
            borderRadius: '8px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            overflow: 'hidden',
          }}
        >
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            style={{ listStyle: 'none', margin: 0, padding: '4px', maxHeight: '260px', overflowY: 'auto' }}
          >
            {visible.map((option, index) => (
              <li
                key={(option.custom ? 'custom:' : 'value:') + option.value}
                id={listId + '-' + index}
                data-index={index}
                data-value={option.value}
                role="option"
                aria-selected={option.value === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option.value)}
                style={{
                  padding: '0.6rem 0.75rem',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  backgroundColor:
                    index === active || option.value === value
                      ? (option.value === value ? 'rgba(124,58,237,0.22)' : 'rgba(124,58,237,0.12)')
                      : 'transparent',
                  fontWeight: option.custom ? 600 : 400,
                }}
              >
                {option.label}
              </li>
            ))}
            {visible.length === 0 && (
              <li role="presentation" style={{ padding: '0.6rem 0.75rem', color: colors.textMuted }}>
                {l.noResults}
              </li>
            )}
          </ul>
          {filtered.length > limit && (
            <div
              style={{
                borderTop: '1px solid ' + colors.border,
                padding: '0.5rem 0.75rem',
                fontSize: '0.82rem',
                color: colors.textMuted,
              }}
            >
              {allowCustom && <div>{l.showing}</div>}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
                style={{
                  background: 'none',
                  border: 0,
                  padding: '0.25rem 0',
                  color: colors.text,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                }}
              >
                {l.more} ({limit} / {filtered.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface CountryCityFieldsProps {
  country: string;
  city: string;
  onChange: (value: { country: string; city: string }) => void;
  layout?: 'stacked' | 'grid';
  cityFirst?: boolean;
}

export const CountryCityFields: React.FC<CountryCityFieldsProps> = ({
  country,
  city,
  onChange,
  layout = 'stacked',
  cityFirst = false,
}) => {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const l = copy[language] || copy.en;
  const uid = useId();
  const countryId = 'location-country-' + uid.replace(/:/g, '');
  const cityId = 'location-city-' + uid.replace(/:/g, '');
  const {
    countries, cities, selectedCountry, countryError, cityError, citiesLoading, retry,
  } = useLocationOptions(country);
  const [manualCountry, setManualCountry] = useState<string | null>(null);

  const countryOptions = useMemo<Option[]>(
    () =>
      countries.map((c) => ({
        value: c.name,
        label: c.name,
        search: normalizeLocation(
          [c.name, c.isoCode].concat(countryAliases[c.isoCode] || []).join(' '),
        ),
      })),
    [countries],
  );

  const cityOptions = useMemo<Option[]>(
    () =>
      cities.map((c) => ({
        value: c.name,
        label: c.name,
        search: normalizeLocation(
          [c.name].concat(cityAliases[c.countryCode + ':' + c.name] || []).join(' '),
        ),
      })),
    [cities],
  );

  const noCities = Boolean(country) && !citiesLoading && cities.length === 0;
  const manual = Boolean(country) && (manualCountry === country || noCities);

  const changeCountry = (next: string) => {
    if (next === country) return;
    setManualCountry(null);
    onChange({ country: next, city: '' });
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '0.5rem',
    color: colors.text,
    fontWeight: layout === 'stacked' ? 'bold' : 400,
  };
  const linkStyle: React.CSSProperties = {
    background: 'none',
    border: 0,
    padding: 0,
    marginTop: '0.4rem',
    color: colors.textMuted,
    fontSize: '0.85rem',
    textDecoration: 'underline',
    cursor: 'pointer',
    textAlign: 'left',
  };
  const countryLabel = t('countryLabel', 'Country');
  const cityLabel = t('cityLabel', 'City');

  const countryField = (
    <div style={layout === 'stacked' ? { marginBottom: '1.5rem' } : undefined}>
      <label htmlFor={countryId} style={labelStyle}>{countryLabel}</label>
      <SearchSelect
        id={countryId}
        name="country"
        label={countryLabel}
        value={country}
        options={countryOptions}
        placeholder={l.searchCountry}
        onChange={changeCountry}
      />
      {countryError && (
        <div role="alert" style={{ color: colors.accentRed, fontSize: '0.85rem', marginTop: '0.4rem' }}>
          {l.error}{' '}
          <button type="button" onClick={retry} style={linkStyle}>{l.retry}</button>
        </div>
      )}
    </div>
  );

  const cityField = (
    <div style={layout === 'stacked' ? { marginBottom: '1.5rem' } : undefined}>
      <label htmlFor={cityId} style={labelStyle}>{cityLabel}</label>
      {manual ? (
        <input
          id={cityId}
          name="city"
          type="text"
          aria-label={cityLabel}
          value={city}
          maxLength={200}
          placeholder={l.enterCity}
          onChange={(e) => onChange({ country, city: e.target.value })}
          onBlur={(e) => {
            const trimmed = e.target.value.trim();
            if (trimmed !== city) onChange({ country, city: trimmed });
          }}
          style={{
            width: '100%',
            padding: '0.75rem',
            border: '1px solid ' + colors.border,
            borderRadius: '8px',
            fontSize: '1rem',
            backgroundColor: colors.inputBg,
            color: colors.text,
            boxSizing: 'border-box',
          }}
        />
      ) : (
        <SearchSelect
          key={country}
          id={cityId}
          name="city"
          label={cityLabel}
          value={city}
          options={cityOptions}
          placeholder={country ? (citiesLoading ? l.loading : l.searchCity) : t('selectCountryFirst', 'Select country first')}
          disabled={!country}
          allowCustom
          onChange={(next) => {
            if (next !== city) onChange({ country, city: next });
          }}
        />
      )}
      {noCities && !cityError && (
        <div style={{ color: colors.textMuted, fontSize: '0.85rem', marginTop: '0.4rem' }}>{l.none}</div>
      )}
      {cityError && (
        <div role="alert" style={{ color: colors.accentRed, fontSize: '0.85rem', marginTop: '0.4rem' }}>
          {l.error}{' '}
          <button type="button" onClick={retry} style={linkStyle}>{l.retry}</button>
        </div>
      )}
      {country && !noCities && (
        <button
          type="button"
          style={linkStyle}
          onClick={() => {
            setManualCountry(manual ? null : country);
          }}
        >
          {manual ? l.useList : l.manual}
        </button>
      )}
    </div>
  );

  return (
    <div
      style={
        layout === 'grid'
          ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }
          : undefined
      }
    >
      {cityFirst ? <>{cityField}{countryField}</> : <>{countryField}{cityField}</>}
    </div>
  );
};
