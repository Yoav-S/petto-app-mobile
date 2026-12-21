import { Image, PixelRatio } from 'react-native';
import { decode as decodeJpeg } from 'jpeg-js';
import { deflate, inflate } from 'pako';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { DEFAULT_DELTA } from '@/utils/mapGeo';

/**
 * Figma explore marker:
 * white pin 46×54 with a down arrow, photo 42×42 r4 inset 2 from top/left,
 * shadow 0 1 5 #0000001A.
 */
const FRAME_W = 46;
const FRAME_H = 54;
const INSET_X = 2;
const INSET_Y = 2;
const PHOTO = 42;
const PHOTO_RADIUS = 4;
const SHADOW_PAD = 10;
const CACHE_VERSION = 3;
/** Zoomed-out floor for the 46-wide frame, so nearby businesses stay separable. */
const MIN_FRAME = 23;
/** User location asset point size: 50 halo + shadow pad (~14 each side). */
const LOCATION_CANVAS = 78;
const LOCATION_MIN = 28;
export const PLACE_MARKER_CANVAS_W = FRAME_W + SHADOW_PAD * 2;
export const PLACE_MARKER_CANVAS_H = FRAME_H + SHADOW_PAD * 2;
/** Largest canvas side — used when a single size is needed. */
export const PLACE_MARKER_CANVAS = Math.max(PLACE_MARKER_CANVAS_W, PLACE_MARKER_CANVAS_H);
/** Tip of the pin arrow, so the marker points at the business coordinate. */
export const PLACE_MARKER_ANCHOR = {
  x: 0.5,
  y: (SHADOW_PAD + FRAME_H) / PLACE_MARKER_CANVAS_H,
};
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

function readU32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(bytes: Uint8Array): RgbaImage {
  if (bytes.length < 8 || bytes[0] !== 137 || bytes[1] !== 80) {
    throw new Error('not png');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (offset + 12 <= bytes.length) {
    const length = readU32(bytes, offset);
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = readU32(data, 0);
      height = readU32(data, 4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      transparency = data;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (!width || !height || bitDepth !== 8 || interlace !== 0) {
    throw new Error('unsupported png');
  }
  const packed = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let packedOffset = 0;
  for (const part of idat) {
    packed.set(part, packedOffset);
    packedOffset += part.length;
  }
  const inflated = inflate(packed);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 3 ? 1 : colorType === 0 ? 1 : 0;
  if (!channels) throw new Error('unsupported png color');
  const stride = width * channels;
  const rgba = new Uint8Array(width * height * 4);
  let src = 0;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[src];
    src += 1;
    const row = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) {
      const raw = inflated[src + i];
      const left = i >= channels ? row[i - channels] : 0;
      const up = prev[i];
      const upLeft = i >= channels ? prev[i - channels] : 0;
      if (filter === 1) row[i] = (raw + left) & 255;
      else if (filter === 2) row[i] = (raw + up) & 255;
      else if (filter === 3) row[i] = (raw + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) row[i] = (raw + paeth(left, up, upLeft)) & 255;
      else row[i] = raw;
    }
    src += stride;
    prev = row;
    for (let x = 0; x < width; x += 1) {
      const dest = (y * width + x) * 4;
      if (colorType === 6) {
        rgba[dest] = row[x * 4];
        rgba[dest + 1] = row[x * 4 + 1];
        rgba[dest + 2] = row[x * 4 + 2];
        rgba[dest + 3] = row[x * 4 + 3];
      } else if (colorType === 2) {
        rgba[dest] = row[x * 3];
        rgba[dest + 1] = row[x * 3 + 1];
        rgba[dest + 2] = row[x * 3 + 2];
        rgba[dest + 3] = 255;
      } else if (colorType === 4) {
        rgba[dest] = row[x * 2];
        rgba[dest + 1] = row[x * 2];
        rgba[dest + 2] = row[x * 2];
        rgba[dest + 3] = row[x * 2 + 1];
      } else if (colorType === 0) {
        rgba[dest] = row[x];
        rgba[dest + 1] = row[x];
        rgba[dest + 2] = row[x];
        rgba[dest + 3] = 255;
      } else if (colorType === 3 && palette) {
        const index = row[x];
        rgba[dest] = palette[index * 3];
        rgba[dest + 1] = palette[index * 3 + 1];
        rgba[dest + 2] = palette[index * 3 + 2];
        rgba[dest + 3] = transparency && index < transparency.length ? transparency[index] : 255;
      }
    }
  }
  return { width, height, data: rgba };
}

function decodeImage(bytes: Uint8Array): RgbaImage {
  if (bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80) return decodePng(bytes);
  const jpeg = decodeJpeg(bytes, { useTArray: true, formatAsRGBA: true });
  return { width: jpeg.width, height: jpeg.height, data: jpeg.data };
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

function sample(image: RgbaImage, x: number, y: number): [number, number, number, number] {
  const sx = Math.min(image.width - 1, Math.max(0, x));
  const sy = Math.min(image.height - 1, Math.max(0, y));
  const index = (sy * image.width + sx) * 4;
  return [image.data[index], image.data[index + 1], image.data[index + 2], image.data[index + 3]];
}

function compose(chrome: RgbaImage, photo: RgbaImage | null, scale: number, fit: 'cover' | 'contain'): Uint8Array {
  const width = chrome.width;
  const height = chrome.height;
  const rgba = new Uint8Array(chrome.data);
  if (!photo) return encodePng(width, height, rgba);

  const insetX = Math.round(INSET_X * scale);
  const insetY = Math.round(INSET_Y * scale);
  const photoSide = Math.round(PHOTO * scale);
  const photoRadius = PHOTO_RADIUS * scale;
  const pad = Math.round(SHADOW_PAD * scale);
  const photoLeft = pad + insetX;
  const photoTop = pad + insetY;
  const cover =
    fit === 'contain'
      ? Math.min(photoSide / photo.width, photoSide / photo.height)
      : Math.max(photoSide / photo.width, photoSide / photo.height);
  const drawW = photo.width * cover;
  const drawH = photo.height * cover;
  const originX = photoLeft + (photoSide - drawW) / 2;
  const originY = photoTop + (photoSide - drawH) / 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!insideRoundRect(x + 0.5, y + 0.5, photoLeft, photoTop, photoSide, photoSide, photoRadius)) continue;
      const index = (y * width + x) * 4;
      rgba[index] = 0xff;
      rgba[index + 1] = 0xff;
      rgba[index + 2] = 0xff;
      rgba[index + 3] = 255;
      const px = (x + 0.5 - originX) / cover;
      const py = (y + 0.5 - originY) / cover;
      if (px < 0 || py < 0 || px >= photo.width || py >= photo.height) continue;
      const [r, g, b, a] = sample(photo, Math.round(px), Math.round(py));
      if (a < 8) continue;
      const alpha = a / 255;
      rgba[index] = Math.round(r * alpha + 255 * (1 - alpha));
      rgba[index + 1] = Math.round(g * alpha + 255 * (1 - alpha));
      rgba[index + 2] = Math.round(b * alpha + 255 * (1 - alpha));
      rgba[index + 3] = 255;
    }
  }

  return encodePng(width, height, rgba);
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

async function rasterPhoto(uri: string, directory: string, scale: number): Promise<RgbaImage> {
  const source = await localPhoto(uri, directory);
  const side = Math.max(1, Math.round(PHOTO * scale * 2));
  const probe = await ImageManipulator.manipulateAsync(source, [], {
    compress: 1,
    format: ImageManipulator.SaveFormat.PNG,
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
    { compress: 1, format: ImageManipulator.SaveFormat.PNG },
  );
  return decodeImage(await readBytes(resized.uri));
}

async function chromeImage(): Promise<RgbaImage> {
  const asset = Image.resolveAssetSource(PLACE_MARKER_EMPTY);
  if (!asset?.uri) throw new Error('missing marker chrome');
  const png = await ImageManipulator.manipulateAsync(asset.uri, [], {
    compress: 1,
    format: ImageManipulator.SaveFormat.PNG,
  });
  return decodeImage(await readBytes(png.uri));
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
      photo = await rasterPhoto(source, directory, scale);
      if (!uri) fit = 'contain';
    }
  } catch {
    photo = null;
  }

  const chrome = await chromeImage();
  const chromeScale = chrome.width / PLACE_MARKER_CANVAS_W;
  await writePng(target, compose(chrome, photo, chromeScale, fit));
  framed.set(`${key}:${scale}`, target);
  return target;
}

/**
 * Full size at the default map zoom. Zooming in keeps that size.
 * Zooming out shrinks toward a ~23-wide frame.
 */
export function markerZoomScale(latitudeDelta: number | null | undefined): number {
  const delta = latitudeDelta && latitudeDelta > 0 ? latitudeDelta : DEFAULT_DELTA;
  if (delta <= DEFAULT_DELTA) return 1;
  const stepped = Math.round((DEFAULT_DELTA / delta) * 20) / 20;
  return Math.max(MIN_FRAME / FRAME_W, Math.min(1, stepped));
}

async function resizeImage(
  source: string,
  width: number,
  height: number,
  name: string,
): Promise<string> {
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
    [{ resize: { width, height } }],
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
  const width = Math.max(1, Math.round(PLACE_MARKER_CANVAS_W * PixelRatio.get() * zoom));
  const height = Math.max(1, Math.round(PLACE_MARKER_CANVAS_H * PixelRatio.get() * zoom));
  return resizeImage(full, width, height, `place-zoom-v${CACHE_VERSION}-${fileHash(full)}-${width}x${height}.png`);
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
  return resizeImage(asset.uri, pixels, pixels, `user-location-zoom-v2-${pixels}.png`);
}
