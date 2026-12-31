import { useEffect, useMemo, useState } from 'react';

export interface CountryOption {
  name: string;
  isoCode: string;
}

export interface CityOption {
  name: string;
  countryCode: string;
  stateCode?: string;
}

type MainCitiesMap = Record<string, string[]>;

export const normalizeLocation = (value: string): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();

export const countryAliases: Record<string, string[]> = {
  TR: ['Türkiye', 'Turkiye', 'Türkei'],
  DE: ['Deutschland', 'Almanya'],
  GB: ['UK', 'Great Britain', 'England', 'United Kingdom of Great Britain and Northern Ireland'],
  AE: ['UAE', 'Emirates'],
  US: ['USA', 'United States of America', 'America'],
  CZ: ['Czechia'],
  NL: ['Holland'],
  KR: ['Korea, Republic of', 'South Korea'],
  VN: ['Viet Nam'],
  RU: ['Russian Federation'],
  HK: ['Hong Kong'],
  MO: ['Macao', 'Macau'],
  VA: ['Vatican', 'Holy See'],
  PS: ['Palestine'],
  FR: ['France', 'Frankreich'],
  AT: ['Österreich'],
  CH: ['Schweiz', 'Suisse'],
  SA: ['KSA', 'Saudi'],
};

async function loadJSON<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Unable to load location data');
  return (await response.json()) as T;
}

let countriesPromise: Promise<CountryOption[]> | null = null;
let mainPromise: Promise<MainCitiesMap> | null = null;
const cityPromises = new Map<string, Promise<CityOption[]>>();

function getCountries() {
  if (!countriesPromise) {
    countriesPromise = loadJSON<CountryOption[]>('/location-data/countries.json')
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Invalid country data');
        return data;
      })
      .catch((error) => {
        countriesPromise = null;
        throw error;
      });
  }
  return countriesPromise;
}

function getMainCities() {
  if (!mainPromise) {
    mainPromise = loadJSON<MainCitiesMap>('/location-data/main-cities.json')
      .then((data) => (data && typeof data === 'object' ? data : {}))
      .catch(() => {
        mainPromise = null;
        return {} as MainCitiesMap;
      });
  }
  return mainPromise;
}

function getCities(isoCode: string): Promise<CityOption[]> {
  const cached = cityPromises.get(isoCode);
  if (cached) return cached;

  const promise = (async () => {
    const [main, fullResult] = await Promise.all([
      getMainCities(),
      loadJSON<CityOption[]>(`/location-data/cities/${encodeURIComponent(isoCode)}.json`)
        .then((data) => {
          if (!Array.isArray(data)) throw new Error('Invalid city data');
          return { data, failed: false };
        })
        .catch(() => ({ data: [] as CityOption[], failed: true })),
    ]);

    const result: CityOption[] = [];
    const seen = new Set<string>();
    const add = (city: CityOption) => {
      if (!city || typeof city.name !== 'string' || city.countryCode !== isoCode) return;
      const name = city.name.trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return;
      seen.add(key);
      result.push({ ...city, name });
    };

    (main[isoCode] || []).forEach((name) => add({ name, countryCode: isoCode }));
    fullResult.data.forEach(add);

    if (fullResult.failed) {
      cityPromises.delete(isoCode);
      if (result.length === 0) throw new Error('Unable to load cities');
    }
    return result;
  })();

  cityPromises.set(isoCode, promise);
  return promise;
}

export const useLocationOptions = (countryName: string, includeCities = true) => {
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [countryError, setCountryError] = useState(false);
  const [cityState, setCityState] = useState<{
    isoCode: string;
    cities: CityOption[];
    error: boolean;
  }>({ isoCode: '', cities: [], error: false });
  const [attempt, setAttempt] = useState(0);

  const selectedCountry = useMemo(() => {
    const value = normalizeLocation(countryName || '');
    if (!value) return undefined;
    return (
      countries.find((country) => normalizeLocation(country.name) === value) ||
      countries.find((country) => country.isoCode.toLowerCase() === value) ||
      countries.find((country) =>
        (countryAliases[country.isoCode] || []).some((alias) => normalizeLocation(alias) === value),
      )
    );
  }, [countries, countryName]);

  useEffect(() => {
    let active = true;
    setCountryError(false);
    getCountries()
      .then((data) => {
        if (active) setCountries(data);
      })
      .catch(() => {
        if (active) setCountryError(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const isoCode = selectedCountry?.isoCode || '';

  useEffect(() => {
    let active = true;
    if (!isoCode || !includeCities) return;
    getCities(isoCode)
      .then((cities) => {
        if (active) setCityState({ isoCode, cities, error: false });
      })
      .catch(() => {
        if (active) setCityState({ isoCode, cities: [], error: true });
      });
    return () => {
      active = false;
    };
  }, [isoCode, includeCities, attempt]);

  const current = cityState.isoCode === isoCode && Boolean(isoCode);
  return {
    countries,
    cities: current ? cityState.cities : [],
    selectedCountry,
    countryError,
    cityError: current && cityState.error,
    citiesLoading: Boolean(isoCode && includeCities && !current),
    retry: () => setAttempt((value) => value + 1),
  };
};
