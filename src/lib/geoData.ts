import type { OperatingCountry } from '../types';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export const EASTERN_AFRICA_CENTER: LatLngPoint = { lat: -1.4, lng: 34.4 };
export const EASTERN_AFRICA_DEFAULT_ZOOM = 5;

export const COUNTRY_ANCHORS: Record<
  OperatingCountry,
  { lat: number; lng: number; code: string; hubs: string[]; role: string }
> = {
  Kenya: {
    lat: -1.2864,
    lng: 36.8172,
    code: 'KE',
    hubs: ['Nairobi', 'Mombasa', 'Nakuru', 'Eldoret', 'Kisumu'],
    role: 'Indian Ocean port entry, dispatch headquarters, and Northern Corridor staging',
  },
  Uganda: {
    lat: 0.3476,
    lng: 32.5825,
    code: 'UG',
    hubs: ['Kampala', 'Jinja', 'Malaba', 'Busia', 'Mbarara'],
    role: 'Central transit hub linking Mombasa and Nairobi to Great Lakes corridors',
  },
  Tanzania: {
    lat: -6.7924,
    lng: 39.2083,
    code: 'TZ',
    hubs: ['Dar es Salaam', 'Arusha', 'Namanga', 'Mwanza', 'Dodoma'],
    role: 'Southern cross-border corridor via Namanga and Taveta border posts',
  },
  Rwanda: {
    lat: -1.9441,
    lng: 30.0619,
    code: 'RW',
    hubs: ['Kigali', 'Gatuna', 'Rusumo', 'Huye'],
    role: 'Inland bonded transit corridor serving eastern Congo destinations',
  },
  'Democratic Republic of Congo': {
    lat: -1.6585,
    lng: 29.2205,
    code: 'DRC',
    hubs: ['Goma', 'Bukavu', 'Lubumbashi', 'Bunia', 'Kisangani'],
    role: 'Western heavy project cargo, industrial supply, and cross-border freight',
  },
};

export const HUB_LATLNG: Record<string, LatLngPoint> = {
  Nairobi: { lat: -1.2864, lng: 36.8172 },
  Mombasa: { lat: -4.0435, lng: 39.6682 },
  Nakuru: { lat: -0.3031, lng: 36.08 },
  Eldoret: { lat: 0.5143, lng: 35.2698 },
  Kisumu: { lat: -0.0917, lng: 34.768 },
  Malaba: { lat: 0.635, lng: 34.2747 },
  Busia: { lat: 0.4608, lng: 34.1117 },
  Namanga: { lat: -2.5432, lng: 36.7928 },
  Kampala: { lat: 0.3476, lng: 32.5825 },
  Jinja: { lat: 0.4244, lng: 33.2041 },
  Mbarara: { lat: -0.6072, lng: 30.6545 },
  'Dar es Salaam': { lat: -6.7924, lng: 39.2083 },
  Arusha: { lat: -3.3869, lng: 36.683 },
  Mwanza: { lat: -2.5164, lng: 32.9175 },
  Dodoma: { lat: -6.163, lng: 35.7516 },
  Kigali: { lat: -1.9441, lng: 30.0619 },
  Gatuna: { lat: -1.419, lng: 30.008 },
  Rusumo: { lat: -2.3833, lng: 30.7833 },
  Huye: { lat: -2.5967, lng: 29.7394 },
  Goma: { lat: -1.6585, lng: 29.2205 },
  Bukavu: { lat: -2.5083, lng: 28.8608 },
  Lubumbashi: { lat: -11.6876, lng: 27.5026 },
  Bunia: { lat: 1.5594, lng: 30.2522 },
  Kisangani: { lat: 0.5153, lng: 25.191 },
};

export function resolveLocationLatLng(city?: string, country?: string): LatLngPoint {
  if (city) {
    const trimmed = city.trim().toLowerCase();
    const matchKey = Object.keys(HUB_LATLNG).find(
      (k) => k.toLowerCase() === trimmed || trimmed.includes(k.toLowerCase())
    );
    if (matchKey) return HUB_LATLNG[matchKey];
  }
  if (country) {
    const entry = Object.entries(COUNTRY_ANCHORS).find(
      ([name]) => name.toLowerCase() === country.trim().toLowerCase()
    );
    if (entry) return { lat: entry[1].lat, lng: entry[1].lng };
  }
  return EASTERN_AFRICA_CENTER;
}
