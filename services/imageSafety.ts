import * as FileSystem from 'expo-file-system/legacy';

/** Firebase Storage rule: request.resource.size < 5MB. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Reject huge originals before decode. Phone photos stay under this. */
export const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;

const ALLOWED_INPUT = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function decodeBase64Prefix(value: string, maxBytes: number): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = value.replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length && bytes.length < maxBytes; i += 4) {
    const a = alphabet.indexOf(clean[i] ?? 'A');
    const b = alphabet.indexOf(clean[i + 1] ?? 'A');
    const c = !clean[i + 2] || clean[i + 2] === '=' ? -1 : alphabet.indexOf(clean[i + 2]);
    const d = !clean[i + 3] || clean[i + 3] === '=' ? -1 : alphabet.indexOf(clean[i + 3]);
    if (a < 0 || b < 0) break;
    bytes.push((a << 2) | (b >> 4));
    if (c >= 0) bytes.push(((b & 15) << 4) | (c >> 2));
    if (d >= 0 && c >= 0) bytes.push(((c & 3) << 6) | d);
  }
  return Uint8Array.from(bytes.slice(0, maxBytes));
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/** Identify a photo from its bytes. Declared MIME types are not trusted. */
export function detectImageType(bytes: Uint8Array): string | null {
  // JPEG / JPG both start with SOI FF D8. The next marker is usually FF.
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (
    bytes.length >= 12 &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!).toLowerCase();
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) {
      return brand === 'mif1' || brand === 'msf1' ? 'image/heif' : 'image/heic';
    }
  }
  return null;
}

function looksLikeMarkupOrBinary(bytes: Uint8Array): boolean {
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) return true; // MZ
  if (startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46])) return true; // ELF
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return true; // PDF
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return true; // ZIP
  const head = String.fromCharCode(...Array.from(bytes.slice(0, 64))).trim().toLowerCase();
  return head.startsWith('<svg') || head.startsWith('<?xml') || head.startsWith('<html') || head.startsWith('<!doctype');
}

export async function readFileSize(fileUri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists) throw new Error('IMAGE_READ_FAILED');
  const size = typeof info.size === 'number' ? info.size : 0;
  if (size <= 0) throw new Error('IMAGE_READ_FAILED');
  return size;
}

/** Copy gallery content:// / ph:// picks into a readable cache file. */
export async function ensureLocalPhotoUri(fileUri: string): Promise<string> {
  if (!fileUri) throw new Error('IMAGE_READ_FAILED');
  if (fileUri.startsWith('file://') || fileUri.startsWith('/')) return fileUri;
  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new Error('IMAGE_READ_FAILED');
  const dest = `${cache}lost-found-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.img`;
  await FileSystem.copyAsync({ from: fileUri, to: dest });
  return dest;
}

async function readHeaderBytes(fileUri: string): Promise<Uint8Array> {
  try {
    const header = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 64,
    });
    const bytes = decodeBase64Prefix(header, 64);
    if (bytes.length >= 3) return bytes;
  } catch {
    // Some gallery URIs reject ranged reads. Fall through to a full read.
  }
  const full = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return decodeBase64Prefix(full, 64);
}

/**
 * Confirm the picked file is a real photo, not an oversized or disguised file.
 * Returns the detected type from magic bytes. JPG and JPEG are the same type.
 */
export async function assertSafePhotoFile(fileUri: string): Promise<string> {
  if (!fileUri || fileUri.startsWith('https://')) {
    throw new Error('IMAGE_INVALID');
  }
  const size = await readFileSize(fileUri);
  if (size > MAX_ORIGINAL_BYTES) throw new Error('IMAGE_TOO_LARGE');

  const bytes = await readHeaderBytes(fileUri);
  if (looksLikeMarkupOrBinary(bytes)) throw new Error('IMAGE_INVALID');
  const detected = detectImageType(bytes);
  if (!detected || !ALLOWED_INPUT.has(detected)) throw new Error('IMAGE_INVALID');
  return detected === 'image/jpg' ? 'image/jpeg' : detected;
}
