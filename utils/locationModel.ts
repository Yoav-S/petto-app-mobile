import type {
  BusinessCategory,
  BusinessPlace,
  BusinessPlaceDetail,
  LocationModel,
  PlaceLocation,
  ServiceAreaInfo,
} from '@/services/places';

export type { LocationModel };

/** Categories that default to SERVICE_AREA when the API omits location_model. */
export const SERVICE_AREA_CATEGORIES: readonly BusinessCategory[] = [
  'dog_walker',
  'pet_sitter',
  'dog_trainer',
] as const;

type PlaceLike = Pick<BusinessPlace, 'category' | 'categories' | 'location_model'>;

export function recommendedLocationModel(
  category: BusinessCategory | null | undefined,
): LocationModel {
  if (category && SERVICE_AREA_CATEGORIES.includes(category)) return 'service_area';
  return 'physical_location';
}

/**
 * Resolve the business location model.
 * Explicit API value wins; otherwise infer from category (walker/sitter/trainer → service area).
 * Missing field defaults to physical_location for backward compatibility.
 */
export function resolveLocationModel(place: PlaceLike | null | undefined): LocationModel {
  if (place?.location_model === 'physical_location' || place?.location_model === 'service_area') {
    return place.location_model;
  }
  const cats = place?.categories?.length
    ? place.categories
    : place?.category
      ? [place.category]
      : [];
  if (cats.length && cats.every((cat) => SERVICE_AREA_CATEGORIES.includes(cat))) {
    return 'service_area';
  }
  if (place?.category && SERVICE_AREA_CATEGORIES.includes(place.category)) {
    return 'service_area';
  }
  return 'physical_location';
}

export function isPhysicalLocation(place: PlaceLike | null | undefined): boolean {
  return resolveLocationModel(place) === 'physical_location';
}

export function isServiceArea(place: PlaceLike | null | undefined): boolean {
  return resolveLocationModel(place) === 'service_area';
}

/** Directions only when the selected physical branch has coordinates. */
export function canShowDirections(branch: PlaceLocation | null | undefined): boolean {
  if (!branch?.location?.coordinates) return false;
  const [longitude, latitude] = branch.location.coordinates;
  return Number.isFinite(latitude) && Number.isFinite(longitude);
}

function cleanPhones(list: string[] | null | undefined): string[] {
  return (list ?? []).map((phone) => phone.trim()).filter(Boolean);
}

/** Prefer branch phone, then branch call_phone, then business phone. */
export function dialPhones(
  place: Pick<BusinessPlaceDetail, 'phone'> | null | undefined,
  branch: PlaceLocation | null | undefined,
): string[] {
  if (branch) {
    const own = cleanPhones(branch.phone);
    if (own.length) return own;
    const call = cleanPhones(branch.call_phone);
    if (call.length) return call;
  }
  return cleanPhones(place?.phone);
}

/** Coverage copy for the Service Area section; null when nothing to show. */
export function serviceAreaLines(
  place: { city?: string | null; service_area?: ServiceAreaInfo | null } | null | undefined,
): { city?: string; districts: string[]; radiusKm?: number } | null {
  if (!place) return null;
  const area: ServiceAreaInfo | null | undefined = place.service_area;
  const city = (area?.city ?? place.city ?? '').trim();
  const districts = (area?.districts ?? [])
    .map((item) => item.trim())
    .filter(Boolean);
  const radiusKm =
    typeof area?.radius_km === 'number' && Number.isFinite(area.radius_km)
      ? area.radius_km
      : undefined;
  if (!city && !districts.length && radiusKm == null) return null;
  return { city: city || undefined, districts, radiusKm };
}
