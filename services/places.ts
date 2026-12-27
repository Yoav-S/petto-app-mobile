import { apiDelete, apiGet, apiPost, apiPostOptionalAuth } from './api';
import { queryClient } from './queryClient';
import { queryKeys } from './queryKeys';

export type BusinessCategory =
  | 'veterinarian'
  | 'groomer'
  | 'pharmacy'
  | 'pet_friendly'
  | 'pet_store'
  | 'pet_sitter'
  | 'dog_walker'
  | 'animal_shelter'
  | 'dog_trainer';

/** Mutually exclusive business location models (mobile + API). */
export type LocationModel = 'physical_location' | 'service_area';

export interface ServiceAreaInfo {
  city?: string | null;
  districts?: string[];
  radius_km?: number | null;
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface BusinessPlace {
  id: string;
  name: string;
  category: BusinessCategory;
  categories?: BusinessCategory[];
  city: string;
  image: string | null;
  distance_km: number | null;
  rating?: number | null;
  open_now?: boolean;
  open_24_7?: boolean;
  some_services_closed?: boolean;
  closes_at?: string | null;
  opens_at?: string | null;
  next_open_day?: Weekday | null;
  opens_tomorrow?: boolean;
  address?: string;
  location_count?: number;
  location_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** When omitted, client infers from category (see resolveLocationModel). */
  location_model?: LocationModel | null;
  phone?: string[];
  service_area?: ServiceAreaInfo | null;
}

export interface BusinessPlacePage {
  items: BusinessPlace[];
  has_more: boolean;
}

export interface TimeSlot {
  open: string;
  close: string;
}

export interface SpecialDate {
  date: string;
  closed: boolean;
  slots: TimeSlot[];
}

export interface OpeningHours {
  provided?: boolean;
  always_open?: boolean;
  mon: TimeSlot[];
  tue: TimeSlot[];
  wed: TimeSlot[];
  thu: TimeSlot[];
  fri: TimeSlot[];
  sat: TimeSlot[];
  sun: TimeSlot[];
  special_dates?: SpecialDate[];
}

export interface PlaceReview {
  id: string;
  author_name: string;
  author_photo: string | null;
  rating: number;
  comment: string | null;
  created_at: string;
  is_mine?: boolean;
}

export interface PlaceService {
  id: string;
  category: BusinessCategory;
  opening_hours: OpeningHours;
  phone: string[];
}

export interface PlaceLocation {
  id: string;
  address: string;
  city: string;
  opening_hours: OpeningHours;
  phone: string[];
  call_phone: string[];
  shared_phone: boolean;
  location: { type: 'Point'; coordinates: [number, number] } | null;
  distance_km: number | null;
  categories?: BusinessCategory[];
  services?: PlaceService[];
  photo?: string | null;
}

export interface BusinessPlaceDetail extends BusinessPlace {
  description: string | null;
  address: string;
  phone: string[];
  website: string | null;
  instagram: string | null;
  opening_hours: OpeningHours;
  location: { type: 'Point'; coordinates: [number, number] } | null;
  reviews: PlaceReview[];
  /** Physical branches — only meaningful for physical_location. */
  locations?: PlaceLocation[];
  /** Coverage — only meaningful for service_area. */
  service_area?: ServiceAreaInfo | null;
}

const PAGE_SIZE = 15;

export type NearbyCoords = { latitude: number; longitude: number };

/** Two addresses of the same business are two cards. */
export function placeKey(place: BusinessPlace): string {
  return place.location_id ? `${place.id}:${place.location_id}` : place.id;
}

type NearbySnapshot = { items: BusinessPlace[]; hasMore: boolean };

const nearbySnapshots = new Map<string, NearbySnapshot>();
let lastNearbyCoords: NearbyCoords | null = null;

function nearbyKey(coords: NearbyCoords | null, category: BusinessCategory | null): string {
  const lat = coords ? coords.latitude.toFixed(3) : '';
  const lng = coords ? coords.longitude.toFixed(3) : '';
  return `${lat},${lng},${category ?? ''}`;
}

export function readLastNearbyCoords(): NearbyCoords | null {
  return lastNearbyCoords;
}

/** Last list for this spot and category. A category with no own page falls back to the mixed nearby list. */
export function readNearby(
  coords: NearbyCoords | null,
  category: BusinessCategory | null,
): NearbySnapshot | null {
  const exact = nearbySnapshots.get(nearbyKey(coords, category));
  if (exact) return exact;
  if (!category) return null;
  const mixed = nearbySnapshots.get(nearbyKey(coords, null));
  if (!mixed) return null;
  const items = mixed.items.filter(
    (item) => item.category === category || item.categories?.includes(category),
  );
  return items.length ? { items, hasMore: false } : null;
}

export function rememberNearbyCoords(coords: NearbyCoords): void {
  lastNearbyCoords = coords;
}

let pickedBranch: { businessId: string; locationId: string } | null = null;

/** Branch chosen on a business's map, applied by its detail screen when it is shown again. */
export function rememberPickedBranch(businessId: string, locationId: string): void {
  pickedBranch = { businessId, locationId };
}

export function takePickedBranch(businessId: string): string | null {
  if (pickedBranch?.businessId !== businessId) return null;
  const { locationId } = pickedBranch;
  pickedBranch = null;
  return locationId;
}

let nearYouOpen = false;

export function rememberNearYouOpen(open: boolean): void {
  nearYouOpen = open;
}

export function readNearYouOpen(): boolean {
  return nearYouOpen;
}

export function rememberNearby(
  coords: NearbyCoords | null,
  category: BusinessCategory | null,
  items: BusinessPlace[],
  hasMore: boolean,
): void {
  if (coords) lastNearbyCoords = coords;
  nearbySnapshots.set(nearbyKey(coords, category), { items, hasMore });
}

export function clearNearbyCache(): void {
  nearbySnapshots.clear();
  lastNearbyCoords = null;
}

export function listPlaces(options: {
  latitude?: number;
  longitude?: number;
  offset?: number;
  category?: BusinessCategory;
  /** Name, description, address or city. */
  query?: string;
  limit?: number;
}): Promise<BusinessPlacePage> {
  const limit = options.limit ?? PAGE_SIZE;
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(options.offset ?? 0),
  });
  if (options.latitude != null && options.longitude != null) {
    params.set('latitude', String(options.latitude));
    params.set('longitude', String(options.longitude));
  }
  if (options.category) params.set('category', options.category);
  const query = options.query?.trim();
  if (query) params.set('q', query);
  return apiGet<BusinessPlace[] | BusinessPlacePage>(
    `/businesses/nearby?${params.toString()}`,
  ).then((data) => {
    if (Array.isArray(data)) {
      return { items: data, has_more: data.length >= limit };
    }
    return { items: data.items ?? [], has_more: Boolean(data.has_more) };
  });
}

const COUNT_CATEGORIES: BusinessCategory[] = [
  'veterinarian',
  'groomer',
  'pharmacy',
  'pet_friendly',
  'pet_store',
  'pet_sitter',
  'dog_walker',
  'animal_shelter',
  'dog_trainer',
];

export function emptyCategoryCounts(): Record<string, number> {
  return Object.fromEntries(COUNT_CATEGORIES.map((category) => [category, 0]));
}

async function countCategoriesFromNearby(coords?: NearbyCoords | null): Promise<Record<string, number>> {
  const counts = emptyCategoryCounts();
  const seen = Object.fromEntries(COUNT_CATEGORIES.map((category) => [category, new Set<string>()])) as Record<
    string,
    Set<string>
  >;
  let offset = 0;
  for (;;) {
    const page = await listPlaces({
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      limit: 50,
      offset,
    });
    for (const place of page.items) {
      const categories = place.categories?.length ? place.categories : [place.category];
      for (const category of categories) {
        if (seen[category]) seen[category].add(place.id);
      }
    }
    if (!page.has_more || page.items.length === 0) break;
    offset += page.items.length;
  }
  for (const category of COUNT_CATEGORIES) {
    counts[category] = seen[category].size;
  }
  return counts;
}

export function listCategoryCounts(coords?: NearbyCoords | null): Promise<Record<string, number>> {
  const params = new URLSearchParams();
  if (coords) {
    params.set('latitude', String(coords.latitude));
    params.set('longitude', String(coords.longitude));
  }
  const query = params.toString();
  return apiGet<{ counts?: Record<string, number> }>(
    `/businesses/category-counts${query ? `?${query}` : ''}`,
  )
    .then((data) => {
      const counts = { ...emptyCategoryCounts(), ...(data.counts ?? {}) };
      if (Object.values(counts).some((value) => value > 0)) return counts;
      return countCategoriesFromNearby(coords);
    })
    .catch(() => countCategoriesFromNearby(coords));
}

export function readPlaceDetail(id: string): BusinessPlaceDetail | null {
  return queryClient.getQueryData<BusinessPlaceDetail>(queryKeys.businesses.detail(id)) ?? null;
}

export function rememberPlaceDetail(detail: BusinessPlaceDetail): void {
  queryClient.setQueryData(queryKeys.businesses.detail(detail.id), detail);
  if (detail.reviews?.length) {
    const key = queryKeys.businesses.reviews(detail.id);
    const cached = queryClient.getQueryData<PlaceReview[]>(key);
    if (!cached?.length) {
      queryClient.setQueryData(key, detail.reviews);
    }
  }
}

export function getPlace(
  id: string,
  coords?: { latitude: number; longitude: number },
): Promise<BusinessPlaceDetail> {
  const params = new URLSearchParams();
  if (coords) {
    params.set('latitude', String(coords.latitude));
    params.set('longitude', String(coords.longitude));
  }
  const query = params.toString();
  return apiGet<BusinessPlaceDetail>(`/businesses/${id}${query ? `?${query}` : ''}`).then(
    (detail) => {
      rememberPlaceDetail(detail);
      return detail;
    },
  );
}

export function listPlaceReviews(
  id: string,
  options: { limit: number; cursor?: string },
): Promise<PlaceReview[]> {
  const params = new URLSearchParams({ limit: String(options.limit) });
  if (options.cursor) params.set('cursor', options.cursor);
  return apiGet<PlaceReview[]>(`/businesses/${id}/reviews?${params.toString()}`);
}

/** Newest first. Replaces this user's previous review — one review per business. */
export function upsertOwnReview(list: PlaceReview[], review: PlaceReview): PlaceReview[] {
  const next = { ...review, is_mine: true };
  return [next, ...list.filter((item) => item.id !== next.id && !item.is_mine)];
}

/** Keep the reviews list cache in step with a review that was just saved. */
export function rememberPlaceReview(businessId: string, review: PlaceReview): void {
  const key = queryKeys.businesses.reviews(businessId);
  const cached = queryClient.getQueryData<PlaceReview[]>(key) ?? [];
  queryClient.setQueryData(key, upsertOwnReview(cached, review));
  if (
    openedReview
    && openedReview.businessId === businessId
    && (openedReview.review.id === review.id || openedReview.review.is_mine)
  ) {
    openedReview = { businessId, review: { ...review, is_mine: true } };
  }
}

let openedReview: { businessId: string; review: PlaceReview } | null = null;

/** Hold the tapped review so the full-screen view keeps the photo and menu. */
export function rememberOpenedReview(businessId: string, review: PlaceReview): void {
  openedReview = { businessId, review };
}

export function readOpenedReview(businessId: string, reviewId: string): PlaceReview | null {
  if (
    openedReview
    && openedReview.businessId === businessId
    && openedReview.review.id === reviewId
  ) {
    return openedReview.review;
  }
  const cached = queryClient.getQueryData<PlaceReview[]>(queryKeys.businesses.reviews(businessId));
  return cached?.find((item) => item.id === reviewId) ?? null;
}

export function forgetOpenedReview(businessId: string, reviewId: string): void {
  if (
    openedReview
    && openedReview.businessId === businessId
    && openedReview.review.id === reviewId
  ) {
    openedReview = null;
  }
  const key = queryKeys.businesses.reviews(businessId);
  const cached = queryClient.getQueryData<PlaceReview[]>(key);
  if (cached) {
    queryClient.setQueryData(
      key,
      cached.filter((item) => item.id !== reviewId),
    );
  }
}

export function savePlaceReview(
  id: string,
  body: { rating: number; comment?: string | null },
): Promise<PlaceReview> {
  return apiPost<PlaceReview>(`/businesses/${id}/reviews`, {
    rating: body.rating,
    comment: body.comment?.trim() || null,
  });
}

export function deletePlaceReview(id: string): Promise<void> {
  return apiDelete(`/businesses/${id}/reviews`);
}

export type ReviewReportReason =
  | 'spam'
  | 'offensive'
  | 'fake'
  | 'irrelevant'
  | 'harassment'
  | 'impersonation';

export function blockReviewAuthor(businessId: string, reviewId: string): Promise<void> {
  return apiPost<void>(`/businesses/${businessId}/reviews/${reviewId}/block-author`, {});
}

export type BlockedUser = { id: string; name: string; photo_url: string | null };

export function listBlockedUsers(): Promise<BlockedUser[]> {
  return apiGet<BlockedUser[]>('/users/me/blocks');
}

export function unblockUser(blockId: string): Promise<void> {
  return apiDelete(`/users/me/blocks/${blockId}`);
}

export function reportPlaceReview(
  businessId: string,
  reviewId: string,
  reason: ReviewReportReason,
): Promise<void> {
  return apiPost<void>(`/businesses/${businessId}/reviews/${reviewId}/report`, { reason });
}

const lastPlaceEventAt = new Map<string, number>();

export type PlaceAnalyticsAction =
  | 'impression'
  | 'view'
  | 'call'
  | 'directions'
  | 'website'
  | 'instagram';

export const PLACE_IMPRESSION_VIEWABILITY = {
  itemVisiblePercentThreshold: 50,
  minimumViewTime: 400,
};

/** Fire-and-forget listing analytics. Staff of the listing are ignored on the server. */
export function trackPlaceEvent(
  businessId: string,
  locationId: string,
  action: PlaceAnalyticsAction,
): void {
  if (!businessId || !locationId) return;
  const key = `${businessId}:${locationId}:${action}`;
  const now = Date.now();
  if (now - (lastPlaceEventAt.get(key) ?? 0) < 60_000) return;
  lastPlaceEventAt.set(key, now);
  void apiPostOptionalAuth(`/businesses/${businessId}/analytics/events`, {
    location_id: locationId,
    action,
  });
}

export function trackVisiblePlaceCards(viewableItems: ReadonlyArray<{ item?: unknown }>): void {
  for (const token of viewableItems) {
    const place = token.item as BusinessPlace | undefined;
    if (!place?.id || !place.location_id) continue;
    trackPlaceEvent(place.id, place.location_id, 'impression');
  }
}
