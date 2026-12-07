import { runWithConcurrency } from "../concurrency.js";

/**
 * Size of the images the feed sends (g:image_link), read from the file header: only the first
 * bytes are downloaded (Range), no PDP is opened. Feeds the "image quality >= 1500x1500"
 * opportunity of Google's prioritization list.
 */

export interface ImageSize {
  width: number;
  height: number;
}

/** null when the image couldn't be downloaded or its format isn't recognized. */
export type ImageSizes = Map<string, ImageSize | null>;

/** Width and height from a JPEG, PNG, WebP or GIF header; null if not found in `buf`. */
export function imageDimensions(buf: Buffer): ImageSize | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 10 && buf.toString("latin1", 0, 3) === "GIF") {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  if (buf.length >= 30 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") {
    const chunk = buf.toString("latin1", 12, 16);
    if (chunk === "VP8X") {
      return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === "VP8 ") {
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === "VP8L") {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      // SOF0-SOF15 hold the frame size; C4 (DHT), C8 (JPG) and CC (DAC) don't.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
        i += marker === 0xff ? 1 : 2;
        continue;
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

const HEADER_BYTES = 65_536;

/** Reads the header first; downloads the whole file only when the size is further in (big EXIF). */
async function measure(url: string, timeoutMs: number): Promise<ImageSize | null> {
  const get = async (headers: Record<string, string>) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return Buffer.from(await res.arrayBuffer());
  };
  const head = await get({ Range: `bytes=0-${HEADER_BYTES - 1}` });
  return imageDimensions(head) ?? (head.length >= HEADER_BYTES ? imageDimensions(await get({})) : null);
}

/** Measures each distinct URL once (variants often share an image). Failures become null. */
export async function measureImages(
  urls: string[],
  { concurrency = 8, timeoutMs = 20_000, retries = 1 } = {},
): Promise<ImageSizes> {
  const distinct = [...new Set(urls.filter(Boolean))];
  const sizes: ImageSizes = new Map();
  await runWithConcurrency(
    distinct.map((url) => async () => {
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          sizes.set(url, await measure(url, timeoutMs));
          return;
        } catch {
          sizes.set(url, null);
        }
      }
    }),
    concurrency,
  );
  return sizes;
}
