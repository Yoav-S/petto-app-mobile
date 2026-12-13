import { Platform, UIManager } from 'react-native';
import type { MapStyleElement } from 'react-native-maps';

type MapsModule = typeof import('react-native-maps');

function hasMapView(): boolean {
  try {
    return UIManager.hasViewManagerConfig('AIRMap');
  } catch {
    return false;
  }
}

/**
 * True when this binary includes react-native-maps.
 * Android still needs GOOGLE_MAPS_ANDROID_API_KEY at *native build* time
 * (empty key crashes inside MapView — that is a build config issue, not a
 * runtime message we show in the UI).
 */
export function mapsAvailable(): boolean {
  return hasMapView();
}

/** Null only when the native module is missing. Never require the package then. */
export const Maps: MapsModule | null = mapsAvailable()
  ? (require('react-native-maps') as MapsModule)
  : null;

/** Google tiles on Android follow the app theme through this style; Apple Maps uses `userInterfaceStyle`. */
export const DARK_MAP_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1d2125' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa0a6' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d2125' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c3136' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212529' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a4046' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1a22' }] },
];

export const LIGHT_MAP_STYLE: MapStyleElement[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

/** Props that keep the map in the app theme on both platforms. */
export function themedMapProps(isDark: boolean) {
  return Platform.OS === 'android'
    ? { customMapStyle: isDark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE }
    : { userInterfaceStyle: isDark ? ('dark' as const) : ('light' as const) };
}
