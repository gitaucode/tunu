export type LocationCountry = {
  name: string;
  iso2: string;
  region: string;
  emoji: string;
};

export type LocationState = {
  name: string;
  iso2: string;
  latitude: string | null;
  longitude: string | null;
};

export type LocationCity = {
  name: string;
  latitude: string;
  longitude: string;
};

export type DetectedLocation = {
  countryCode: string;
  principalSubdivision: string;
  principalSubdivisionCode: string;
  city: string;
  locality: string;
};

const DATA_BASE = "https://cdn.jsdelivr.net/npm/@countrystatecity/countries-browser@1.0.4/dist/data";
const cache = new Map<string, unknown>();

async function loadJson<T>(path: string): Promise<T> {
  if (cache.has(path)) return cache.get(path) as T;
  const response = await fetch(`${DATA_BASE}/${path}`, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Location data request failed: ${response.status}`);
  const data = await response.json() as T;
  cache.set(path, data);
  return data;
}

export async function loadCountries() {
  const rows = await loadJson<LocationCountry[]>("countries.json");
  return [...rows].sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadStates(countryCode: string) {
  if (!countryCode) return [];
  try {
    const rows = await loadJson<LocationState[]>(`states/${countryCode.toUpperCase()}.json`);
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function loadCities(countryCode: string, stateCode: string) {
  if (!countryCode || !stateCode) return [];
  try {
    const rows = await loadJson<LocationCity[]>(`cities/${countryCode.toUpperCase()}-${stateCode.toUpperCase()}.json`);
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function reverseGeocode(latitude: number, longitude: number) {
  const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("localityLanguage", "en");
  const response = await fetch(url.toString(), { cache: "no-store" });
  if (!response.ok) throw new Error("Reverse geocoding failed.");
  return await response.json() as DetectedLocation;
}

function numeric(value: string | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function nearestState(states: LocationState[], latitude: number, longitude: number) {
  let winner: LocationState | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const state of states) {
    const lat = numeric(state.latitude);
    const lon = numeric(state.longitude);
    if (lat === null || lon === null) continue;
    const score = (lat - latitude) ** 2 + (lon - longitude) ** 2;
    if (score < best) {
      best = score;
      winner = state;
    }
  }
  return winner;
}

export function nearestCity(cities: LocationCity[], latitude: number, longitude: number) {
  let winner: LocationCity | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const city of cities) {
    const lat = numeric(city.latitude);
    const lon = numeric(city.longitude);
    if (lat === null || lon === null) continue;
    const score = (lat - latitude) ** 2 + (lon - longitude) ** 2;
    if (score < best) {
      best = score;
      winner = city;
    }
  }
  return winner;
}

export function normalizeSubdivisionCode(value: string) {
  const trimmed = value.trim().toUpperCase();
  const separator = trimmed.lastIndexOf("-");
  return separator >= 0 ? trimmed.slice(separator + 1) : trimmed;
}
