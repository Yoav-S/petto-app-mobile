import { apiGet } from './api';
import { currentLocale } from '@/i18n';

export type GeoPlace = {
  label: string;
  address: string;
  city: string;
  country_code: string | null;
  latitude: number;
  longitude: number;
};

export function searchGeoPlaces(
  q: string,
  near?: { latitude: number; longitude: number } | null,
) {
  const params = new URLSearchParams({
    q,
    locale: currentLocale,
  });
  if (near) {
    params.set('latitude', String(near.latitude));
    params.set('longitude', String(near.longitude));
  }
  return apiGet<{ items: GeoPlace[] }>(`/geo/search?${params.toString()}`);
}

export function describeGeoPoint(latitude: number, longitude: number) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    locale: currentLocale,
  });
  return apiGet<{ place: GeoPlace | null }>(`/geo/point?${params.toString()}`);
}

export function geoPlaceLabel(place: GeoPlace | null | undefined): string {
  if (!place) return '';
  return place.label.trim() || [place.address, place.city].filter(Boolean).join(', ');
}
