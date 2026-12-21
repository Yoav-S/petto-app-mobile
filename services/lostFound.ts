import { apiDelete, apiGet, apiPatch, apiPost } from './api';

export type LostFoundKind = 'lost' | 'found';
export type LostFoundPetType = 'dog' | 'cat';
export type LostFoundStatus = 'open' | 'resolved' | 'hidden';

export type LostFoundReport = {
  id: string;
  kind: LostFoundKind;
  pet_type: LostFoundPetType;
  photos: string[];
  pet_name: string;
  description: string;
  place_label: string;
  latitude: number | null;
  longitude: number | null;
  seen_at: string | null;
  contact_name: string;
  contact_phone: string;
  status: LostFoundStatus;
  created_at: string;
  is_mine: boolean;
};

export type LostFoundWrite = {
  kind: LostFoundKind;
  pet_type: LostFoundPetType;
  photos: string[];
  pet_name: string;
  description: string;
  place_label: string;
  latitude?: number | null;
  longitude?: number | null;
  seen_at: string;
  contact_name: string;
  contact_phone: string;
};

export function listLostFound(kind?: LostFoundKind | null, offset = 0) {
  const params = new URLSearchParams({ offset: String(offset), limit: '20' });
  if (kind) params.set('kind', kind);
  return apiGet<{ items: LostFoundReport[]; has_more: boolean }>(`/lost-found?${params.toString()}`);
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
