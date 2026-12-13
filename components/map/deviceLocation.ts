import { Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { LatLng } from '@/utils/mapGeo';

type LocationModule = typeof import('expo-location');

function locationModule(): LocationModule | null {
  if (!requireOptionalNativeModule('ExpoLocation')) return null;
  return require('expo-location') as LocationModule;
}

export type LocationAccess = 'granted' | 'denied';

async function readPosition(location: LocationModule): Promise<LatLng | null> {
  const last = await location.getLastKnownPositionAsync();
  if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
  try {
    const position = await location.getCurrentPositionAsync({ accuracy: location.Accuracy.Balanced });
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch {
    return null;
  }
}

/** Current access and position. Never opens a permission dialog. */
export async function peekLocation(): Promise<{ access: LocationAccess; coords: LatLng | null }> {
  const location = locationModule();
  if (!location) return { access: 'denied', coords: null };
  try {
    const permission = await location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted' || !(await location.hasServicesEnabledAsync())) {
      return { access: 'denied', coords: null };
    }
    return { access: 'granted', coords: await readPosition(location) };
  } catch {
    return { access: 'denied', coords: null };
  }
}

/** Asks for access after an explicit tap (Near me, recenter, Turn on). Opens Settings when the OS will not ask again. */
export async function requestLocation(): Promise<{ access: LocationAccess; coords: LatLng | null }> {
  const location = locationModule();
  if (!location) return { access: 'denied', coords: null };
  try {
    if (Platform.OS === 'android' && !(await location.hasServicesEnabledAsync())) {
      try {
        await location.enableNetworkProviderAsync();
      } catch {
        return { access: 'denied', coords: null };
      }
    }
    let permission = await location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await location.requestForegroundPermissionsAsync();
    }
    if (permission.status !== 'granted') {
      if (!permission.canAskAgain) await Linking.openSettings();
      return { access: 'denied', coords: null };
    }
    if (!(await location.hasServicesEnabledAsync())) {
      if (Platform.OS === 'ios') await Linking.openSettings();
      return { access: 'denied', coords: null };
    }
    return { access: 'granted', coords: await readPosition(location) };
  } catch {
    return { access: 'denied', coords: null };
  }
}
