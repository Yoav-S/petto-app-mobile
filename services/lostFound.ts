import { apiDelete, apiGet, apiPatch, apiPost } from './api';

export type LostFoundKind = 'lost' | 'found';
export type LostFoundPetType = 'dog' | 'cat';
export type LostFoundStatus = 'open' | 'resolved' | 'hidden';
export type LostFoundCollar = 'yes' | 'no' | 'unknown';
export type LostFoundSort = 'nearest' | 'newest';
export type LostFoundPosted = 'today' | 'week' | 'month' | 'any';

export type LostFoundReport = {
  id: string;
  kind: LostFoundKind;
  pet_type: LostFoundPetType;
  photos: string[];
  pet_name: string;
  title: string;
  description: string;
  place_label: string;
  latitude: number | null;
  longitude: number | null;
  seen_at: string | null;
  collar: LostFoundCollar | null;
  contact_name: string;
  contact_phone: string;
  status: LostFoundStatus;
  created_at: string;
  is_mine: boolean;
  distance_km: number | null;
};

export type LostFoundWrite = {
  kind: LostFoundKind;
  pet_type: LostFoundPetType;
  photos: string[];
  pet_name: string;
  title: string;
  description: string;
  place_label: string;
  latitude?: number | null;
  longitude?: number | null;
  seen_at: string;
  collar: LostFoundCollar;
  contact_name: string;
  contact_phone: string;
};

export type LostFoundListQuery = {
  kind?: LostFoundKind | null;
  petType?: LostFoundPetType | null;
  lat?: number | null;
  lng?: number | null;
  radiusKm?: number | null;
  since?: string | null;
  sort?: LostFoundSort;
  offset?: number;
  limit?: number;
};

export function listLostFound(query: LostFoundListQuery = {}) {
  const params = new URLSearchParams({
    offset: String(query.offset ?? 0),
    limit: String(query.limit ?? 20),
  });
  if (query.kind) params.set('kind', query.kind);
  if (query.petType) params.set('pet_type', query.petType);
  if (query.lat != null && query.lng != null) {
    params.set('lat', String(query.lat));
    params.set('lng', String(query.lng));
  }
  if (query.radiusKm != null && query.radiusKm > 0) params.set('radius_km', String(query.radiusKm));
  if (query.since) params.set('since', query.since);
  if (query.sort) params.set('sort', query.sort);
  return apiGet<{ items: LostFoundReport[]; has_more: boolean; total: number }>(
    `/lost-found?${params.toString()}`,
  );
}

export function getLostFound(id: string) {
  return apiGet<LostFoundReport>(`/lost-found/${id}`);
}

export function createLostFound(body: LostFoundWrite) {
  return apiPost<LostFoundReport>('/lost-found', body);
}

export function setLostFoundStatus(id: string, status: 'open' | 'resolved') {
  return apiPatch<LostFoundReport>(`/lost-found/${id}/status`, { status });
}

export function deleteLostFound(id: string) {
  return apiDelete(`/lost-found/${id}`);
}

export function postedSince(posted: LostFoundPosted, now = new Date()): string | null {
  if (posted === 'any') return null;
  const start = new Date(now);
  if (posted === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (posted === 'week') {
    start.setDate(start.getDate() - 7);
  } else {
    start.setMonth(start.getMonth() - 1);
  }
  return start.toISOString();
}
