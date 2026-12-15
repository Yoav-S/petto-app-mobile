import type { BusinessPlaceDetail, PlaceLocation } from '@/services/places';

export type LatLng = { latitude: number; longitude: number };

export function branchPoint(branch: PlaceLocation): LatLng | null {
  const pair = branch.location?.coordinates;
  if (!pair) return null;
  const [longitude, latitude] = pair;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

/** Branches of a business, or the business itself as its only branch. */
export function branchList(place: BusinessPlaceDetail | null): PlaceLocation[] {
  if (!place) return [];
  if (place.locations?.length) return place.locations;
  return [{
    id: place.id,
    address: place.address,
    city: place.city,
    opening_hours: place.opening_hours,
    phone: [],
    call_phone: place.phone,
    shared_phone: true,
    location: place.location,
    distance_km: place.distance_km,
  }];
}
export type MapRegion = LatLng & { latitudeDelta: number; longitudeDelta: number };

/** City-level zoom used when there is nothing better to frame. */
export const DEFAULT_DELTA = 0.08;

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const arc =
    Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(arc));
}

export function regionAround(center: LatLng, delta = DEFAULT_DELTA): MapRegion {
  return { ...center, latitudeDelta: delta, longitudeDelta: delta };
}

/** Smallest region that shows every point, with some room around the edges. */
export function regionForPoints(points: LatLng[], fallback?: LatLng): MapRegion | null {
  if (!points.length) return fallback ? regionAround(fallback) : null;
  if (points.length === 1) return regionAround(points[0], 0.015);
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const point of points) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    minLng = Math.min(minLng, point.longitude);
    maxLng = Math.max(maxLng, point.longitude);
  }
  const latSpan = Math.max(0.008, (maxLat - minLat) * 1.7);
  const lngSpan = Math.max(0.008, (maxLng - minLng) * 1.7);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: latSpan,
    longitudeDelta: lngSpan,
  };
}

/** True once the map center has moved far enough that the loaded results no longer describe it. */
export function movedAway(region: MapRegion, from: LatLng): boolean {
  const dLat = Math.abs(region.latitude - from.latitude);
  const dLng = Math.abs(region.longitude - from.longitude);
  return dLat > region.latitudeDelta * 0.35 || dLng > region.longitudeDelta * 0.35;
}

export type Cluster<T> = { key: string; center: LatLng; items: T[] };

/**
 * Grid clustering in screen space: points closer than `cellPx` on screen share
 * a cluster. Cheap enough to rerun on every region change for a few hundred points.
 */
export function clusterPoints<T>(
  items: T[],
  pointOf: (item: T) => LatLng,
  region: MapRegion,
  viewportWidth: number,
  cellPx = 56,
): Cluster<T>[] {
  const width = Math.max(1, viewportWidth);
  const cellLng = (region.longitudeDelta / width) * cellPx;
  const cellLat = cellLng * Math.cos((region.latitude * Math.PI) / 180) || cellLng;
  const cells = new Map<string, T[]>();
  for (const item of items) {
    const point = pointOf(item);
    const key = `${Math.floor(point.latitude / cellLat)}:${Math.floor(point.longitude / cellLng)}`;
    const bucket = cells.get(key);
    if (bucket) bucket.push(item);
    else cells.set(key, [item]);
  }
  return [...cells.entries()].map(([key, bucket]) => {
    let lat = 0;
    let lng = 0;
    for (const item of bucket) {
      const point = pointOf(item);
      lat += point.latitude;
      lng += point.longitude;
    }
    return {
      key,
      center: { latitude: lat / bucket.length, longitude: lng / bucket.length },
      items: bucket,
    };
  });
}
