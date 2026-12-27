import { getStorage, ref, getDownloadURL } from 'firebase/storage';
import { NativeModules, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import auth from './firebaseAuth';
import {
  MAX_IMAGE_BYTES,
  assertSafePhotoFile,
  ensureLocalPhotoUri,
  readFileSize,
} from './imageSafety';
import { requireOptionalNativeModule } from 'expo-modules-core';

const storage = getStorage(auth.app);
const UPLOAD_TIMEOUT_MS = 45000;
/** Firebase Storage rule: request.resource.size < 5MB. */
const MAX_BYTES = MAX_IMAGE_BYTES;

function storageBucket(): string {
  const bucket = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  if (!bucket) throw new Error('IMAGE_UPLOAD_FAILED');
  return bucket;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function mapStorageError(error: unknown): Error {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  const message = error instanceof Error ? error.message : String(error ?? '');

  if (
    code.includes('unauthorized') ||
    code.includes('unauthenticated') ||
    message.toLowerCase().includes('permission')
  ) {
    return new Error('IMAGE_UPLOAD_UNAUTHORIZED');
  }
  if (code.includes('canceled') || message.toLowerCase().includes('cancel')) {
    return new Error('IMAGE_UPLOAD_CANCELED');
  }
  if (
    code.includes('retry-limit') ||
    message.toLowerCase().includes('timed out') ||
    message.toLowerCase().includes('timeout')
  ) {
    return new Error('Image upload timed out.');
  }
  if (
    message.includes('Failed to read local image file') ||
    message.includes('IMAGE_READ_FAILED') ||
    message.includes('Creating blobs from')
  ) {
    return new Error('IMAGE_READ_FAILED');
  }
  if (message.includes('IMAGE_TOO_LARGE')) {
    return new Error('IMAGE_TOO_LARGE');
  }
  if (message.includes('IMAGE_INVALID')) {
    return new Error('IMAGE_INVALID');
  }
  if (error instanceof Error) return error;
  return new Error('IMAGE_UPLOAD_FAILED');
}

async function ensureFreshAuthToken(): Promise<{ uid: string; token: string }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const token = await user.getIdToken(true);
  return { uid: user.uid, token };
}

type PreparedImage = {
  /** Local file URI ready for binary upload (no Blob / ArrayBuffer). */
  fileUri: string;
  contentType: string;
  extension: string;
};

/**
 * expo-image-manipulator is a native module — only require it when the current
 * binary actually shipped ExpoImageManipulator (new dev-client). Old builds
 * must not import the package at all or route loading crashes.
 */
function hasImageManipulatorNative(): boolean {
  return Boolean(
    requireOptionalNativeModule('ExpoImageManipulator') ||
      (NativeModules as Record<string, unknown>).ExpoImageManipulator,
  );
}

async function fileSizeBytes(fileUri: string): Promise<number> {
  return readFileSize(fileUri);
}

/**
 * Re-encode every pick to a JPEG file under the 5MB Storage rule.
 * Fixes HEIC/HEIF/WebP and oversized iPhone camera shots.
 */
async function normalizeToJpegFile(localUri: string): Promise<PreparedImage> {
  // Lazy require — never evaluate the package when the native module is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { manipulateAsync, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');

  const attempts: Array<{ compress: number; width?: number }> = [
    { compress: 0.72 },
    { compress: 0.55 },
    { compress: 0.5, width: 1600 },
    { compress: 0.4, width: 1280 },
    { compress: 0.35, width: 1024 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const actions = attempt.width ? [{ resize: { width: attempt.width } }] : [];
      const result = await manipulateAsync(localUri, actions, {
        compress: attempt.compress,
        format: SaveFormat.JPEG,
      });
      if (!result.uri) throw new Error('IMAGE_READ_FAILED');
      const size = await fileSizeBytes(result.uri);
      if (size >= MAX_BYTES) continue;
      return {
        fileUri: result.uri,
        contentType: 'image/jpeg',
        extension: 'jpg',
      };
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError) throw mapStorageError(lastError);
  throw new Error('IMAGE_TOO_LARGE');
}

/** Fallback for older dev-clients that do not include ExpoImageManipulator. */
async function prepareRawFile(
  localUri: string,
  mimeHint?: string | null,
): Promise<PreparedImage> {
  const size = await fileSizeBytes(localUri);
  if (size >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');

  const hint = (mimeHint || '').toLowerCase();
  let contentType = 'image/jpeg';
  let extension = 'jpg';
  if (hint.includes('png')) {
    contentType = 'image/png';
    extension = 'png';
  } else if (hint.includes('webp')) {
    contentType = 'image/webp';
    extension = 'webp';
  } else if (hint.includes('heic') || hint.includes('heif')) {
    contentType = hint.includes('heif') ? 'image/heif' : 'image/heic';
    extension = hint.includes('heif') ? 'heif' : 'heic';
  } else if (hint.startsWith('image/')) {
    contentType = hint.split(';')[0]!.trim();
  } else if (Platform.OS === 'ios' && /\.heic$/i.test(localUri)) {
    contentType = 'image/heic';
    extension = 'heic';
  }

  return { fileUri: localUri, contentType, extension };
}

async function prepareImageFile(
  localUri: string,
  mimeHint?: string | null,
): Promise<PreparedImage> {
  if (hasImageManipulatorNative()) {
    try {
      return await normalizeToJpegFile(localUri);
    } catch (err) {
      try {
        return await prepareRawFile(localUri, mimeHint);
      } catch {
        throw mapStorageError(err);
      }
    }
  }
  return prepareRawFile(localUri, mimeHint);
}

/**
 * Upload via Firebase Storage REST + expo-file-system.
 * Avoids firebase/js `uploadBytes` / Blob — RN 0.74+ throws
 * "Creating blobs from ArrayBuffers and ArrayBufferViews is not supported".
 */
async function uploadLocalFile(
  prepared: PreparedImage,
  storagePath: string,
  token: string,
): Promise<void> {
  const bucket = storageBucket();
  const uploadUrl =
    `https://firebasestorage.googleapis.com/v0/b/${bucket}/o` +
    `?name=${encodeURIComponent(storagePath)}`;

  const result = await FileSystem.uploadAsync(uploadUrl, prepared.fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': prepared.contentType,
    },
  });

  if (result.status < 200 || result.status >= 300) {
    const body = typeof result.body === 'string' ? result.body : '';
    if (body.toLowerCase().includes('permission') || result.status === 401 || result.status === 403) {
      throw new Error('IMAGE_UPLOAD_UNAUTHORIZED');
    }
    throw new Error('IMAGE_UPLOAD_FAILED');
  }
}

/**
 * Upload a local image to Firebase Storage and return its public download URL.
 *
 * Prefer JPEG via expo-image-manipulator when the binary includes it; otherwise
 * upload the picked file as-is so older dev-clients still boot and upload.
 */
export async function uploadImage(
  localUri: string,
  subfolder = 'uploads',
  mimeHint?: string | null,
): Promise<string> {
  if (!localUri || localUri.startsWith('https://')) {
    throw new Error('IMAGE_READ_FAILED');
  }

  const run = async (): Promise<string> => {
    const { uid, token } = await ensureFreshAuthToken();
    const prepared = await prepareImageFile(localUri, mimeHint);
    const path = `users/${uid}/${subfolder}/${Date.now()}.${prepared.extension}`;
    const storageRef = ref(storage, path);

    await withTimeout(
      uploadLocalFile(prepared, path, token),
      UPLOAD_TIMEOUT_MS,
      'Image upload timed out.',
    );
    const url = await withTimeout(
      getDownloadURL(storageRef),
      UPLOAD_TIMEOUT_MS,
      'Image upload timed out while fetching the download URL.',
    );
    if (!url.startsWith('https://')) throw new Error('IMAGE_UPLOAD_FAILED');
    return url;
  };

  try {
    return await run();
  } catch (first) {
    const mapped = mapStorageError(first);
    if (mapped.message === 'IMAGE_UPLOAD_UNAUTHORIZED') {
      try {
        return await run();
      } catch (second) {
        throw mapStorageError(second);
      }
    }
    throw mapped;
  }
}

/**
 * Lost & Found photos: magic-byte check, JPEG re-encode, then upload under
 * users/{uid}/lost-found/. Raw HEIC/SVG/HTML never leave the phone.
 */
export async function uploadLostFoundImage(localUri: string): Promise<string> {
  const local = await ensureLocalPhotoUri(localUri);
  const detected = await assertSafePhotoFile(local);

  let prepared: PreparedImage;
  try {
    prepared = await normalizeToJpegFile(local);
  } catch (err) {
    // JPG / JPEG originals under 5MB can upload as-is when re-encode is unavailable.
    if (detected !== 'image/jpeg') throw mapStorageError(err);
    const size = await fileSizeBytes(local);
    if (size >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');
    prepared = { fileUri: local, contentType: 'image/jpeg', extension: 'jpg' };
  }

  const size = await fileSizeBytes(prepared.fileUri);
  if (size >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');
  await assertSafePhotoFile(prepared.fileUri);

  const run = async (): Promise<string> => {
    const { uid, token } = await ensureFreshAuthToken();
    const suffix = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 10) || 'img';
    const stamp = `${Date.now()}-${suffix}`;
    const path = `users/${uid}/lost-found/${stamp}.jpg`;
    const storageRef = ref(storage, path);
    await withTimeout(uploadLocalFile(prepared, path, token), UPLOAD_TIMEOUT_MS, 'Image upload timed out.');
    const url = await withTimeout(
      getDownloadURL(storageRef),
      UPLOAD_TIMEOUT_MS,
      'Image upload timed out while fetching the download URL.',
    );
    if (!url.startsWith('https://')) throw new Error('IMAGE_UPLOAD_FAILED');
    return url;
  };

  try {
    return await run();
  } catch (first) {
    const mapped = mapStorageError(first);
    if (mapped.message === 'IMAGE_UPLOAD_UNAUTHORIZED') {
      try {
        return await run();
      } catch (second) {
        throw mapStorageError(second);
      }
    }
    throw mapped;
  }
}

/** Thin wrapper: upload a pet photo under users/{uid}/pets/. */
export function uploadPetPhoto(localUri: string, mimeHint?: string | null): Promise<string> {
  return uploadImage(localUri, 'pets', mimeHint);
}

/** Account photo under users/{uid}/account/. */
export function uploadAccountPhoto(localUri: string, mimeHint?: string | null): Promise<string> {
  return uploadImage(localUri, 'account', mimeHint);
}

/** Thin wrapper: upload a topic-note image under users/{uid}/health/. */
export function uploadHealthNotePhoto(localUri: string, mimeHint?: string | null): Promise<string> {
  return uploadImage(localUri, 'health', mimeHint);
}
