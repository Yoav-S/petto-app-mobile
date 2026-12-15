import { Linking, PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { LatLng } from '@/utils/mapGeo';

type LocationModule = typeof import('expo-location');

function locationModule(): LocationModule | null {
  try {
    requireOptionalNativeModule('ExpoLocation');
    return require('expo-location') as LocationModule;
  } catch {
    return null;
  }
}

function permissionGranted(permission: {
  granted?: boolean;
  status?: string;
  android?: { accuracy?: string };
}): boolean {
  if (permission.granted || permission.status === 'granted') return true;
  const accuracy = permission.android?.accuracy;
  return accuracy === 'fine' || accuracy === 'coarse';
}

async function androidLocationGranted(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    const coarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
    return fine || coarse;
  } catch {
    return false;
  }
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

/** Follow the user while a map is open. Never opens a permission dialog. */
export async function watchUserLocation(onChange: (coords: LatLng) => void): Promise<() => void> {
  const current = await peekLocation();
  if (current.access !== 'granted') return () => {};
  if (current.coords) onChange(current.coords);
  const location = locationModule();
  if (!location) return () => {};
  try {
    const subscription = await location.watchPositionAsync(
      { accuracy: location.Accuracy.Balanced, distanceInterval: 4 },
      (position) => {
        onChange({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
    );
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}

/** Current access and position. Never opens a permission dialog. */
export async function peekLocation(): Promise<{ access: LocationAccess; coords: LatLng | null }> {
  const location = locationModule();
  const androidGranted = await androidLocationGranted();
  if (!location) {
    return { access: androidGranted ? 'granted' : 'denied', coords: null };
  }
  try {
    const permission = await location.getForegroundPermissionsAsync();
    if (!permissionGranted(permission) && !androidGranted) {
      return { access: 'denied', coords: null };
    }
    // Permission can stay granted while the user turns Location Services off.
    try {
      if (!(await location.hasServicesEnabledAsync())) {
        return { access: 'denied', coords: null };
      }
    } catch {
      // If the services check fails, still try for a fix below.
    }
    return { access: 'granted', coords: await readPosition(location) };
  } catch {
    return { access: androidGranted ? 'granted' : 'denied', coords: null };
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
