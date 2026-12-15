import { Platform } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import type { MapStyleElement } from 'react-native-maps';

/** Always loaded. The map screen renders this view directly. */
export const Maps = {
  default: MapView,
  Marker,
  PROVIDER_GOOGLE,
};

export function mapsAvailable(): boolean {
  return true;
}

export function mapProvider() {
  return Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined;
}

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
