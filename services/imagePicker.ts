/**
 * Safe ImagePicker entry points for iOS.
 *
 * Opening PHPicker / UIImagePicker while a React Native Modal (our bottom
 * sheets) is still dismissing presents the gallery twice and often crashes.
 */
import { InteractionManager } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { waitForBottomSheetsToSettle } from '@/components/ui/BottomSheetModal';

let inFlight = false;

async function waitForModalsToSettle(): Promise<void> {
  await waitForBottomSheetsToSettle();
  await new Promise<void>((resolve) => {
    InteractionManager.runAfterInteractions(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

export type PickedImage = {
  uri: string;
  mimeType: string | null;
};

async function runExclusive<T>(fn: () => Promise<T>): Promise<T | null> {
  if (inFlight) return null;
  inFlight = true;
  try {
    await waitForModalsToSettle();
    return await fn();
  } finally {
    inFlight = false;
  }
}

const DEFAULT_LIBRARY: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Keep under Storage's 5MB rule on high-res iPhones.
  quality: 0.7,
  exif: false,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

function normalizePickedAsset(
  asset: ImagePicker.ImagePickerAsset,
): PickedImage {
  const uri = asset.uri;
  // Compatible mode should yield JPEG; still prefer the asset mime when present.
  let mimeType = asset.mimeType ?? null;
  if (!mimeType) {
    const lower = uri.toLowerCase();
    if (lower.includes('.png')) mimeType = 'image/png';
    else if (lower.includes('.webp')) mimeType = 'image/webp';
    else if (lower.includes('.heic')) mimeType = 'image/heic';
    else if (lower.includes('.heif')) mimeType = 'image/heif';
    else mimeType = 'image/jpeg';
  }
  return { uri, mimeType };
}

/**
 * Request library permission + open gallery once.
 * Returns null if busy, denied, or cancelled.
 */
export async function pickImageFromLibrary(
  options: ImagePicker.ImagePickerOptions = {},
): Promise<PickedImage | null | 'denied'> {
  return runExclusive(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return 'denied';

    const result = await ImagePicker.launchImageLibraryAsync({
      ...DEFAULT_LIBRARY,
      ...options,
      // Always force a decoder-friendly representation on iOS (avoid raw HEIC).
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled || !result.assets[0]?.uri) return null;
    return normalizePickedAsset(result.assets[0]);
  });
}

/**
 * Open the gallery and let the user choose several photos at once.
 * `limit` is the remaining Lost & Found slots (1–5).
 */
export async function pickImagesFromLibrary(
  limit: number,
): Promise<PickedImage[] | null | 'denied'> {
  const selectionLimit = Math.max(1, Math.min(5, Math.floor(limit)));
  return runExclusive(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return 'denied';

    const result = await ImagePicker.launchImageLibraryAsync({
      ...DEFAULT_LIBRARY,
      allowsMultipleSelection: selectionLimit > 1,
      selectionLimit,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled || !result.assets?.length) return null;
    return result.assets
      .filter((asset) => Boolean(asset.uri))
      .slice(0, selectionLimit)
      .map((asset) => normalizePickedAsset(asset));
  });
}

/**
 * Request camera permission + open camera once.
 * Returns null if busy, denied, or cancelled.
 */
export async function pickImageFromCamera(
  options: ImagePicker.ImagePickerOptions = {},
): Promise<PickedImage | null | 'denied'> {
  return runExclusive(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'denied';

    const result = await ImagePicker.launchCameraAsync({
      ...DEFAULT_LIBRARY,
      ...options,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled || !result.assets[0]?.uri) return null;
    return normalizePickedAsset(result.assets[0]);
  });
}
