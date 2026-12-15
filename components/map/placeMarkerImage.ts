import { Image, PixelRatio } from 'react-native';
import { decode as decodeJpeg } from 'jpeg-js';
import { deflate } from 'pako';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { DEFAULT_DELTA } from '@/utils/mapGeo';

/** Figma marker: 44 frame, 3 padding, 38 photo, radius 10, #FAFBFC, shadow 1 3 5 #0000001A. */
const FRAME = 44;
const INSET = 3;
const PHOTO = 38;
const RADIUS = 10;
const SHADOW_PAD = 10;
const CACHE_VERSION = 1;
/** Zoomed-out floor for the 44 frame, so nearby businesses stay separable. */
const MIN_FRAME = 22;
/** User location asset point size: 50 halo + shadow pad (~14 each side). */
const LOCATION_CANVAS = 78;
const LOCATION_MIN = 28;
export const PLACE_MARKER_CANVAS = FRAME + SHADOW_PAD * 2;
export const PLACE_MARKER_EMPTY = require('@/assets/images/place-marker-empty.png');

const framed = new Map<string, string>();
const sized = new Map<string, string>();
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

type RgbaImage = { width: number; height: number; data: Uint8Array };

function decodeBase64(value: string): Uint8Array {
  const clean = value.replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((clean.length * 3) / 4 - padding);
  let offset = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const a = BASE64.indexOf(clean[index]);
    const b = BASE64.indexOf(clean[index + 1]);
    const c = clean[index + 2] === '=' ? 0 : BASE64.indexOf(clean[index + 2]);
    const d = clean[index + 3] === '=' ? 0 : BASE64.indexOf(clean[index + 3]);
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (offset < bytes.length) bytes[offset++] = (triple >> 16) & 255;
    if (offset < bytes.length) bytes[offset++] = (triple >> 8) & 255;
    if (offset < bytes.length) bytes[offset++] = triple & 255;
  }
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = index + 1 < bytes.length ? bytes[index + 1] : 0;
    const c = index + 2 < bytes.length ? bytes[index + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64[(triple >> 18) & 63];
    out += BASE64[(triple >> 12) & 63];
    out += index + 1 < bytes.length ? BASE64[(triple >> 6) & 63] : '=';
    out += index + 2 < bytes.length ? BASE64[triple & 63] : '=';
  }
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  for (let index = 0; index < 4; index += 1) chunk[4 + index] = type.charCodeAt(index);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, y * stride + stride), y * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const header = new DataView(ihdr.buffer);
  header.setUint32(0, width);
  header.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [
    Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflate(raw)),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const png = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

function insideRoundRect(
  x: number,
  y: number,
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number,
): boolean {
  if (x < left || y < top || x >= left + width || y >= top + height) return false;
  const rx = Math.min(radius, width / 2);
  const ry = Math.min(radius, height / 2);
  const cx = x < left + rx ? left + rx : x > left + width - rx ? left + width - rx : x;
  const cy = y < top + ry ? top + ry : y > top + height - ry ? top + height - ry : y;
  if (cx === x || cy === y) return true;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rx * ry;
}

function blur(alpha: Float32Array, width: number, height: number, radius: number): Float32Array {
  const span = Math.max(1, Math.round(radius));
  let source = alpha;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(source.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sum = 0;
        let count = 0;
        for (let dx = -span; dx <= span; dx += 1) {
          const sx = x + dx;
          if (sx < 0 || sx >= width) continue;
          sum += source[y * width + sx];
          count += 1;
        }
        next[y * width + x] = sum / count;
      }
    }
    source = next;
    const vertical = new Float32Array(source.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let sum = 0;
        let count = 0;
        for (let dy = -span; dy <= span; dy += 1) {
          const sy = y + dy;
          if (sy < 0 || sy >= height) continue;
          sum += source[sy * width + x];
          count += 1;
        }
        vertical[y * width + x] = sum / count;
      }
    }
    source = vertical;
  }
  return source;
}

function sample(image: RgbaImage, x: number, y: number): [number, number, number, number] {
  const sx = Math.min(image.width - 1, Math.max(0, x));
  const sy = Math.min(image.height - 1, Math.max(0, y));
  const index = (sy * image.width + sx) * 4;
  return [image.data[index], image.data[index + 1], image.data[index + 2], image.data[index + 3]];
}

function compose(photo: RgbaImage | null, scale: number, fit: 'cover' | 'contain'): Uint8Array {
  const frame = Math.round(FRAME * scale);
  const inset = Math.round(INSET * scale);
  const photoSide = Math.round(PHOTO * scale);
  const radius = RADIUS * scale;
  const pad = Math.round(SHADOW_PAD * scale);
  const size = frame + pad * 2;
  const rgba = new Uint8Array(size * size * 4);

  const shadow = new Float32Array(size * size);
  const shadowLeft = pad + Math.round(1 * scale);
  const shadowTop = pad + Math.round(3 * scale);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (insideRoundRect(x + 0.5, y + 0.5, shadowLeft, shadowTop, frame, frame, radius)) {
        shadow[y * size + x] = 0x1a / 255;
      }
    }
  }
  const soft = blur(shadow, size, size, 5 * scale);

  const frameLeft = pad;
  const frameTop = pad;
  const photoLeft = frameLeft + inset;
  const photoTop = frameTop + inset;
  const cover = photo
    ? fit === 'contain'
      ? Math.min(photoSide / photo.width, photoSide / photo.height)
      : Math.max(photoSide / photo.width, photoSide / photo.height)
    : 1;
  const drawW = photo ? photo.width * cover : photoSide;
  const drawH = photo ? photo.height * cover : photoSide;
  const originX = photoLeft + (photoSide - drawW) / 2;
  const originY = photoTop + (photoSide - drawH) / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const shadowAlpha = soft[y * size + x];
      if (shadowAlpha > 0) {
        rgba[index] = 0;
        rgba[index + 1] = 0;
        rgba[index + 2] = 0;
        rgba[index + 3] = Math.round(shadowAlpha * 255);
      }
      if (!insideRoundRect(x + 0.5, y + 0.5, frameLeft, frameTop, frame, frame, radius)) continue;
      rgba[index] = 0xfa;
      rgba[index + 1] = 0xfb;
      rgba[index + 2] = 0xfc;
      rgba[index + 3] = 255;
      if (!photo) continue;
      if (!insideRoundRect(x + 0.5, y + 0.5, photoLeft, photoTop, photoSide, photoSide, radius)) continue;
      const px = (x + 0.5 - originX) / cover;
      const py = (y + 0.5 - originY) / cover;
      if (px < 0 || py < 0 || px >= photo.width || py >= photo.height) continue;
      const [r, g, b, a] = sample(photo, Math.round(px), Math.round(py));
      if (a < 8) continue;
      rgba[index] = r;
      rgba[index + 1] = g;
      rgba[index + 2] = b;
      rgba[index + 3] = 255;
    }
  }

  return encodePng(size, size, rgba);
}

async function readBytes(uri: string): Promise<Uint8Array> {
  const encoded = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  return decodeBase64(encoded);
}

async function writePng(path: string, bytes: Uint8Array): Promise<void> {
  await FileSystem.writeAsStringAsync(path, encodeBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });
}

function cacheName(key: string, scale: number): string {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return `place-frame-v${CACHE_VERSION}-${hash.toString(16)}-${scale}.png`;
}

async function localPhoto(uri: string, directory: string): Promise<string> {
  if (/^(file|content|asset|ph):/i.test(uri)) return uri;
  const target = `${directory}${cacheName(uri, 0)}.src`;
  const existing = await FileSystem.getInfoAsync(target);
  if (existing.exists) return target;
  const downloaded = await FileSystem.downloadAsync(uri, target);
  return downloaded.uri;
}

async function jpegPhoto(uri: string, directory: string, scale: number): Promise<RgbaImage> {
  const source = await localPhoto(uri, directory);
  const side = Math.max(1, Math.round(PHOTO * scale * 2));
  const probe = await ImageManipulator.manipulateAsync(source, [], {
    compress: 1,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const factor = Math.max(side / Math.max(1, probe.width), side / Math.max(1, probe.height));
  const resized = await ImageManipulator.manipulateAsync(
    probe.uri,
    [
      {
        resize: {
          width: Math.max(1, Math.round(probe.width * factor)),
          height: Math.max(1, Math.round(probe.height * factor)),
        },
      },
    ],
    { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG },
  );
  const jpeg = decodeJpeg(await readBytes(resized.uri), { useTArray: true, formatAsRGBA: true });
  return { width: jpeg.width, height: jpeg.height, data: jpeg.data };
}

/** Framed marker PNG for a business photo. The map uses this as a native marker image. */
export async function framedMarkerImage(uri: string | null): Promise<string> {
  const scale = PixelRatio.get();
  const key = uri ?? 'placeholder';
  const cached = framed.get(`${key}:${scale}`);
  if (cached) return cached;
  const directory = FileSystem.cacheDirectory;
  if (!directory) return uri ?? '';
  const target = `${directory}${cacheName(key, scale)}`;
  const existing = await FileSystem.getInfoAsync(target);
  if (existing.exists) {
    framed.set(`${key}:${scale}`, target);
    return target;
  }

  let photo: RgbaImage | null = null;
  let fit: 'cover' | 'contain' = 'cover';
  try {
    const source =
      uri ?? Image.resolveAssetSource(require('@/assets/images/business-photo-placeholder.png'))?.uri ?? null;
    if (source) {
      photo = await jpegPhoto(source, directory, scale);
      if (!uri) fit = 'contain';
    }
  } catch {
    photo = null;
  }

  await writePng(target, compose(photo, scale, fit));
  framed.set(`${key}:${scale}`, target);
  return target;
}

/**
 * 44 at the default map zoom. Zooming in keeps that size.
 * Zooming out shrinks toward a 22 frame.
 */
export function markerZoomScale(latitudeDelta: number | null | undefined): number {
  const delta = latitudeDelta && latitudeDelta > 0 ? latitudeDelta : DEFAULT_DELTA;
  if (delta <= DEFAULT_DELTA) return 1;
  const stepped = Math.round((DEFAULT_DELTA / delta) * 20) / 20;
  return Math.max(MIN_FRAME / FRAME, Math.min(1, stepped));
}

async function resizeSquare(source: string, pixels: number, name: string): Promise<string> {
  const cached = sized.get(name);
  if (cached) return cached;
  const directory = FileSystem.cacheDirectory;
  if (!directory) return source;
  const target = `${directory}${name}`;
  const existing = await FileSystem.getInfoAsync(target);
  if (existing.exists) {
    sized.set(name, target);
    return target;
  }
  const resized = await ImageManipulator.manipulateAsync(
    source,
    [{ resize: { width: pixels, height: pixels } }],
    { format: ImageManipulator.SaveFormat.PNG },
  );
  await FileSystem.copyAsync({ from: resized.uri, to: target });
  sized.set(name, target);
  return target;
}

function fileHash(key: string): string {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return hash.toString(16);
}

/** Framed business marker, shrunk when the map is zoomed out past the default zoom. */
export async function sizedPlaceMarkerImage(uri: string | null, zoom: number): Promise<string> {
  const full = await framedMarkerImage(uri);
  if (!full || zoom >= 0.999) return full;
  const pixels = Math.max(1, Math.round(PLACE_MARKER_CANVAS * PixelRatio.get() * zoom));
  return resizeSquare(full, pixels, `place-zoom-${fileHash(full)}-${pixels}.png`);
}

/**
 * Current-location halo and dot.
 * Full size at the default map zoom; zooms out toward LOCATION_MIN.
 */
export async function sizedUserLocationImage(zoom: number): Promise<string | null> {
  const scale = Math.max(LOCATION_MIN / LOCATION_CANVAS, Math.min(1, zoom));
  if (scale >= 0.999) return null;
  const asset = Image.resolveAssetSource(require('@/assets/images/user-location.png'));
  if (!asset?.uri) return null;
  const pixels = Math.max(1, Math.round(LOCATION_CANVAS * PixelRatio.get() * scale));
  return resizeSquare(asset.uri, pixels, `user-location-zoom-v2-${pixels}.png`);
}
