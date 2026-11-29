import {
  getStorage,
  ref,
  uploadString,
  uploadBytes,
  getDownloadURL,
  StringFormat,
} from 'firebase/storage';
import {
  cacheDirectory,
  copyAsync,
  getInfoAsync,
  readAsStringAsync,
  EncodingType,
} from 'expo-file-system/legacy';
import auth from './firebaseAuth';

const storage = getStorage(auth.app);
const UPLOAD_TIMEOUT_MS = 45000;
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

/** Prefer a real image/* type; never upload HEIC labeled as JPEG. */
function resolveImageMeta(localUri: string, mimeHint?: string | null): {
  ext: string;
  contentType: string;
} {
  const mime = (mimeHint || '').split(';')[0].trim().toLowerCase();
  if (mime.startsWith('image/')) {
    if (mime === 'image/jpg' || mime === 'image/jpeg') {
      return { ext: 'jpg', contentType: 'image/jpeg' };
    }
    if (mime === 'image/png') return { ext: 'png', contentType: 'image/png' };
    if (mime === 'image/webp') return { ext: 'webp', contentType: 'image/webp' };
    if (mime === 'image/gif') return { ext: 'gif', contentType: 'image/gif' };
    if (mime === 'image/heic' || mime === 'image/heif') {
      return { ext: mime === 'image/heif' ? 'heif' : 'heic', contentType: mime };
    }
    const subtype = mime.slice('image/'.length).replace(/[^a-z0-9]+/g, '') || 'jpg';
    return { ext: subtype === 'jpeg' ? 'jpg' : subtype, contentType: mime };
  }

  const match = localUri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  const extRaw = (match?.[1] || 'jpg').toLowerCase();
  if (extRaw === 'png') return { ext: 'png', contentType: 'image/png' };
  if (extRaw === 'webp') return { ext: 'webp', contentType: 'image/webp' };
  if (extRaw === 'gif') return { ext: 'gif', contentType: 'image/gif' };
  if (extRaw === 'heic') return { ext: 'heic', contentType: 'image/heic' };
  if (extRaw === 'heif') return { ext: 'heif', contentType: 'image/heif' };
  return { ext: 'jpg', contentType: 'image/jpeg' };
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

/**
 * Normalize picker URIs (ph://, content://, assets-library://) into a readable
 * file:// path. expo-file-system cannot read Photos framework URIs directly.
 */
async function ensureReadableFileUri(uri: string): Promise<string> {
  if (uri.startsWith('file://')) {
    const info = await getInfoAsync(uri);
    if (!info.exists || info.isDirectory) {
      throw new Error('IMAGE_READ_FAILED');
    }
    return uri;
  }

  if (!cacheDirectory) {
    throw new Error('IMAGE_READ_FAILED');
  }

  const dest = `${cacheDirectory}ragly-upload-${Date.now()}`;
  try {
    await copyAsync({ from: uri, to: dest });
  } catch {
    throw new Error('IMAGE_READ_FAILED');
  }
  const info = await getInfoAsync(dest);
  if (!info.exists || info.isDirectory) {
    throw new Error('IMAGE_READ_FAILED');
  }
  return dest;
}

/** Primary path: base64 via FileSystem — reliable on iOS RN (Blob/XHR often silently fails). */
async function readLocalImageBase64(uri: string): Promise<{ base64: string; byteLength: number }> {
  const fileUri = await ensureReadableFileUri(uri);
  const info = await getInfoAsync(fileUri, { size: true });
  if (!info.exists || info.isDirectory) {
    throw new Error('IMAGE_READ_FAILED');
  }
  if (typeof info.size === 'number') {
    if (info.size <= 0) throw new Error('IMAGE_READ_FAILED');
    if (info.size >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');
  }

  const base64 = await readAsStringAsync(fileUri, {
    encoding: EncodingType.Base64,
  });
  if (!base64 || base64.length < 32) {
    throw new Error('IMAGE_READ_FAILED');
  }

  const byteLength = Math.floor((base64.length * 3) / 4);
  if (byteLength <= 0) throw new Error('IMAGE_READ_FAILED');
  if (byteLength >= MAX_BYTES) throw new Error('IMAGE_TOO_LARGE');

  return { base64, byteLength };
}

/** Fallback for environments where FileSystem cannot read the URI. */
function uriToBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      if (xhr.status >= 400) {
        reject(new Error('IMAGE_READ_FAILED'));
        return;
      }
      resolve(xhr.response as Blob);
    };
    xhr.onerror = () => reject(new Error('IMAGE_READ_FAILED'));
    xhr.responseType = 'blob';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

async function uploadViaBase64(
  storagePath: string,
  base64: string,
  contentType: string,
): Promise<string> {
  const storageRef = ref(storage, storagePath);
  await withTimeout(
    uploadString(storageRef, base64, StringFormat.BASE64, { contentType }),
    UPLOAD_TIMEOUT_MS,
    'Image upload timed out.',
  );
  return withTimeout(
    getDownloadURL(storageRef),
    UPLOAD_TIMEOUT_MS,
    'Image upload timed out while fetching the download URL.',
  );
}

async function uploadViaBlob(
  storagePath: string,
  localUri: string,
  contentType: string,
): Promise<string> {
  let blob: Blob | null = null;
  try {
    try {
      blob = await uriToBlob(localUri);
    } catch {
      const res = await fetch(localUri);
      blob = await res.blob();
    }
    if (!blob || (typeof blob.size === 'number' && blob.size <= 0)) {
      throw new Error('IMAGE_READ_FAILED');
    }
    if (typeof blob.size === 'number' && blob.size >= MAX_BYTES) {
      throw new Error('IMAGE_TOO_LARGE');
    }
    const storageRef = ref(storage, storagePath);
    const blobType = ((blob as { type?: string }).type || '').trim();
    const uploadType = blobType.startsWith('image/') ? blobType : contentType;
    await withTimeout(
      uploadBytes(storageRef, blob, { contentType: uploadType }),
      UPLOAD_TIMEOUT_MS,
      'Image upload timed out.',
    );
    return await withTimeout(
      getDownloadURL(storageRef),
      UPLOAD_TIMEOUT_MS,
      'Image upload timed out while fetching the download URL.',
    );
  } finally {
    (blob as { close?: () => void } | null)?.close?.();
  }
}

/**
 * Upload a local image to Firebase Storage and return its public download URL.
 *
 * Path MUST live under users/{uid}/... for Storage security rules.
 */
export async function uploadImage(
  localUri: string,
  subfolder = 'uploads',
  mimeHint?: string | null,
): Promise<string> {
  if (!localUri || localUri.startsWith('https://')) {
    throw new Error('IMAGE_READ_FAILED');
  }

  const { ext, contentType } = resolveImageMeta(localUri, mimeHint);

  const run = async (): Promise<string> => {
    const uid = await ensureFreshAuthUid();
    const path = `users/${uid}/${subfolder}/${Date.now()}.${ext}`;

    try {
      const { base64 } = await readLocalImageBase64(localUri);
      const url = await uploadViaBase64(path, base64, contentType);
      if (!url.startsWith('https://')) throw new Error('IMAGE_UPLOAD_FAILED');
      return url;
    } catch (primary) {
      const mapped = mapStorageError(primary);
      // Auth / size errors should not fall through to the blob path.
      if (
        mapped.message === 'IMAGE_UPLOAD_UNAUTHORIZED' ||
        mapped.message === 'IMAGE_TOO_LARGE' ||
        mapped.message === 'Not authenticated'
      ) {
        throw mapped;
      }
      const url = await uploadViaBlob(path, localUri, contentType);
      if (!url.startsWith('https://')) throw new Error('IMAGE_UPLOAD_FAILED');
      return url;
    }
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
