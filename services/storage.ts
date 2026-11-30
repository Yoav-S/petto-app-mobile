import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
} from 'firebase/storage';
import { NativeModules, Platform } from 'react-native';
import auth from './firebaseAuth';

const storage = getStorage(auth.app);
const UPLOAD_TIMEOUT_MS = 45000;
/** Firebase Storage rule: request.resource.size < 5MB. */
const MAX_BYTES = 5 * 1024 * 1024;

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
    message.includes('IMAGE_READ_FAILED')
  ) {
    return new Error('IMAGE_READ_FAILED');
  }
  if (message.includes('IMAGE_TOO_LARGE')) {
    return new Error('IMAGE_TOO_LARGE');
  }
  if (error instanceof Error) return error;
  return new Error('IMAGE_UPLOAD_FAILED');
}

async function ensureFreshAuthUid(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  await user.getIdToken(true);
  return user.uid;
}

function base64ByteLength(base64: string): number {
  const normalized = base64.replace(/\s/g, '');
  const padding = normalized.endsWith('==') ? 2 : normalized.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((normalized.length * 3) / 4) - padding);
}

/** Decode base64 without relying on Firebase uploadString/atob quirks on iOS. */
function base64ToBytes(base64: string): Uint8Array {
  const normalized = base64.replace(/\s/g, '');
  const atobFn =
    typeof globalThis.atob === 'function'
      ? globalThis.atob.bind(globalThis)
      : null;
  if (atobFn) {
    const binary = atobFn(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  // Hermes / some RN builds expose Buffer.
  const Buf = (globalThis as { Buffer?: { from: (s: string, enc: string) => Uint8Array } }).Buffer;
  if (Buf) {
    return new Uint8Array(Buf.from(normalized, 'base64'));
  }
  throw new Error('IMAGE_UPLOAD_FAILED');
}

type PreparedImage = {
  bytes: Uint8Array;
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
    (NativeModules as Record<string, unknown>).ExpoImageManipulator,
  );
}

/**
 * Re-encode every pick to JPEG under the 5MB Storage rule.
 * Fixes HEIC/HEIF/WebP and oversized iPhone camera shots.
 */
async function normalizeToJpegBytes(localUri: string): Promise<PreparedImage> {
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
        base64: true,
      });
      if (!result.base64 || result.base64.length < 32) {
        throw new Error('IMAGE_READ_FAILED');
      }
      const size = base64ByteLength(result.base64);
      if (size <= 0) throw new Error('IMAGE_READ_FAILED');
      if (size >= MAX_BYTES) continue;
      return {
        bytes: base64ToBytes(result.base64),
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
async function readRawImageBytes(
  localUri: string,
  mimeHint?: string | null,
): Promise<PreparedImage> {
  const response = await fetch(localUri);
  if (!response.ok) throw new Error('IMAGE_READ_FAILED');
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength <= 0) throw new Error('IMAGE_READ_FAILED');
  if (bytes.byteLength >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');

  const hint = (mimeHint || response.headers.get('content-type') || '').toLowerCase();
  let contentType = 'image/jpeg';
  let extension = 'jpg';
  if (hint.includes('png')) {
    contentType = 'image/png';
    extension = 'png';
  } else if (hint.includes('webp')) {
    contentType = 'image/webp';
    extension = 'webp';
  } else if (hint.includes('heic') || hint.includes('heif')) {
    // Without manipulator we cannot re-encode HEIC; upload as-is and hope rules accept.
    contentType = hint.includes('heif') ? 'image/heif' : 'image/heic';
    extension = hint.includes('heif') ? 'heif' : 'heic';
  } else if (hint.startsWith('image/')) {
    contentType = hint.split(';')[0]!.trim();
  } else if (Platform.OS === 'ios' && /\.heic$/i.test(localUri)) {
    contentType = 'image/heic';
    extension = 'heic';
  }

  return { bytes, contentType, extension };
}

async function prepareImageBytes(
  localUri: string,
  mimeHint?: string | null,
): Promise<PreparedImage> {
  if (hasImageManipulatorNative()) {
    try {
      return await normalizeToJpegBytes(localUri);
    } catch (err) {
      // Native present but failed — try raw before giving up.
      try {
        return await readRawImageBytes(localUri, mimeHint);
      } catch {
        throw mapStorageError(err);
      }
    }
  }
  return readRawImageBytes(localUri, mimeHint);
}

/**
 * Upload a local image to Firebase Storage and return its public download URL.
 *
 * Prefer JPEG via expo-image-manipulator when the binary includes it; otherwise
 * upload the picked bytes as-is so older dev-clients still boot and upload.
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
    const uid = await ensureFreshAuthUid();
    const prepared = await prepareImageBytes(localUri, mimeHint);
    const path = `users/${uid}/${subfolder}/${Date.now()}.${prepared.extension}`;
    const storageRef = ref(storage, path);

    await withTimeout(
      uploadBytes(storageRef, prepared.bytes, { contentType: prepared.contentType }),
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
