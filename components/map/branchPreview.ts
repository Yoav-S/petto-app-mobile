import type { BusinessPlace, BusinessPlaceDetail, PlaceLocation } from '@/services/places';
import { branchHoursStatus } from '@/services/placeHours';
import { branchPoint } from '@/utils/mapGeo';

/** Soft preview payload for one branch on the Our Locations map. */
export function branchAsPlace(place: BusinessPlaceDetail, branch: PlaceLocation): BusinessPlace {
  const point = branchPoint(branch);
  const categories = branch.categories?.length
    ? branch.categories
    : (branch.services ?? []).map((service) => service.category);
  const hours = branch.services?.length
    ? branch.services[0].opening_hours
    : branch.opening_hours;
  const status = branchHoursStatus(hours);
  return {
    id: place.id,
    name: place.name,
    category: categories[0] ?? place.category,
    categories: categories.length ? categories : place.categories ?? [place.category],
    city: branch.city || place.city,
    address: branch.address || place.address,
    image: branch.photo ?? place.image,
    distance_km: branch.distance_km,
    rating: place.rating,
    location_id: branch.id,
    latitude: point?.latitude ?? null,
    longitude: point?.longitude ?? null,
    open_now: status ? status.open : place.open_now,
    open_24_7: hours?.always_open ?? place.open_24_7,
    some_services_closed: status?.mixed ?? place.some_services_closed,
  };
}
