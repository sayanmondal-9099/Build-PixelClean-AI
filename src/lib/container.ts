import type { Category, Entry, Options, Scan } from "./types";
export type Part = {
  start: number;
  end: number;
  dataStart: number;
  type: string;
  kind?: Category;
  detail?: string;
  group?: number;
};
export type Parsed = Scan & { parts: Part[] };
const str = (b: Uint8Array, s: number, n: number) =>
  String.fromCharCode(...b.subarray(s, s + n));
const be = (b: Uint8Array, p: number) =>
  new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(p);
const le = (b: Uint8Array, p: number) =>
  new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(p, true);
const need = (ok: boolean) => {
  if (!ok)
    throw new Error(
      "Malformed or truncated image container. Original retained.",
    );
};
export function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
export function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}
export function pngChunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(data.length + 12);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  v.setUint32(out.length - 4, crc32(out.subarray(4, -4)));
  return out;
}
export function parse(b: Uint8Array): Parsed {
  need(b.length >= 12);
  const parts: Part[] = [];
  let format: Scan["format"],
    width = 0,
    height = 0,
    animated = false;
  if (str(b, 0, 8) === "\x89PNG\r\n\x1a\n") {
    format = "png";
    let p = 8;
    let ended = false;
    while (p < b.length) {
      need(p + 12 <= b.length);
      const n = be(b, p),
        end = p + n + 12;
      need(end <= b.length);
      const type = str(b, p + 4, 4);
      need(crc32(b.subarray(p + 4, end - 4)) === be(b, end - 4));
      let kind: Category | undefined;
      if (type === "IHDR") {
        need(p === 8 && n === 13);
        width = be(b, p + 8);
        height = be(b, p + 12);
      }
      if (type === "acTL") animated = true;
      if (type === "caBX") kind = "C2PA";
      if (type === "eXIf") kind = "EXIF";
      if (type === "iCCP") kind = "ICC";
      if (["tEXt", "zTXt", "iTXt"].includes(type)) {
        const key = str(b, p + 8, Math.min(n, 80)).split("\0")[0];
        kind =
          key === "XML:com.adobe.xmp"
            ? "XMP"
            : /iptc/i.test(key)
              ? "IPTC"
              : "Text";
      }
      parts.push({ start: p, end, dataStart: p + 8, type, kind });
      p = end;
      if (type === "IEND") {
        need(n === 0);
        ended = true;
        break;
      }
    }
    need(
      ended &&
        p === b.length &&
        width > 0 &&
        height > 0 &&
        parts.some((x) => x.type === "IDAT"),
    );
  } else if (str(b, 0, 4) === "RIFF" && str(b, 8, 4) === "WEBP") {
    format = "webp";
    need(le(b, 4) + 8 === b.length);
    let p = 12;
    while (p < b.length) {
      need(p + 8 <= b.length);
      const n = le(b, p + 4),
        end = p + 8 + n + (n % 2);
      need(end <= b.length);
      const type = str(b, p, 4);
      if (type === "VP8X") {
        need(n === 10);
        width = 1 + b[p + 12] + (b[p + 13] << 8) + (b[p + 14] << 16);
        height = 1 + b[p + 15] + (b[p + 16] << 8) + (b[p + 17] << 16);
        animated = !!(b[p + 8] & 2);
      }
      if (type === "VP8 " && !width) {
        need(n >= 10 && str(b, p + 11, 3) === "\x9d\x01\x2a");
        width = (b[p + 14] | (b[p + 15] << 8)) & 0x3fff;
        height = (b[p + 16] | (b[p + 17] << 8)) & 0x3fff;
      }
      if (type === "VP8L" && !width) {
        need(n >= 5 && b[p + 8] === 0x2f);
        const bits = le(b, p + 9);
        width = 1 + (bits & 0x3fff);
        height = 1 + ((bits >>> 14) & 0x3fff);
      }
      if (type === "ANIM" || type === "ANMF") animated = true;
      const kind = (
        { EXIF: "EXIF", "XMP ": "XMP", ICCP: "ICC", C2PA: "C2PA" } as Record<
          string,
          Category
        >
      )[type];
      parts.push({ start: p, end, dataStart: p + 8, type, kind });
      p = end;
    }
    need(width > 0 && height > 0);
  } else if (b[0] === 255 && b[1] === 216) {
    format = "jpeg";
    let p = 2,
      ended = false;
    const c2paGroups = new Set<number>();
    while (p < b.length) {
      const start = p;
      need(b[p++] === 255);
      while (b[p] === 255) p++;
      const m = b[p++];
      if (m === 217) {
        parts.push({ start, end: p, dataStart: p, type: "EOI" });
        ended = true;
        break;
      }
      need(m !== 0 && m !== 216 && !(m >= 208 && m <= 215));
      need(p + 2 <= b.length);
      const n = (b[p] << 8) | b[p + 1],
        end = p + n;
      need(n >= 2 && end <= b.length);
      const d = p + 2;
      let kind: Category | undefined, group: number | undefined;
      if (m === 225) {
        if (str(b, d, 6) === "Exif\0\0") kind = "EXIF";
        else if (
          [
            "http://ns.adobe.com/xap/1.0/\0",
            "http://ns.adobe.com/xmp/extension/\0",
          ].some(
            (prefix) => str(b, d, Math.min(prefix.length, n - 2)) === prefix,
          )
        )
          kind = "XMP";
      }
      if (m === 237 && str(b, d, 14) === "Photoshop 3.0\0") {
        try {
          if (stripIptc(b.subarray(d, end)).removed) kind = "IPTC";
        } catch {
          kind = "Unknown";
        }
      }
      if (m === 226 && str(b, d, 12) === "ICC_PROFILE\0") kind = "ICC";
      if (m === 254) kind = "Text";
      if (m === 235 && str(b, d, 2) === "JP" && n >= 18) {
        group = (b[d + 2] << 8) | b[d + 3];
        if (
          n >= 43 &&
          be(b, d + 4) === 1 &&
          str(b, d + 12, 4) === "jumb" &&
          str(b, d + 20, 4) === "jumd" &&
          str(b, d + 24, 16) ===
            "c2pa\x00\x11\x00\x10\x80\x00\x00\xaa\x00\x38\x9b\x71"
        )
          c2paGroups.add(group);
      }
      if (
        [
          192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
        ].includes(m)
      ) {
        need(n >= 8);
        height = (b[d + 1] << 8) | b[d + 2];
        width = (b[d + 3] << 8) | b[d + 4];
      }
      parts.push({
        start,
        end,
        dataStart: d,
        type: m.toString(16),
        kind,
        group,
      });
      p = end;
      if (m === 218) {
        const scanStart = p;
        while (p < b.length) {
          if (b[p] !== 255) {
            p++;
            continue;
          }
          let q = p + 1;
          while (b[q] === 255) q++;
          if (b[q] === 0 || (b[q] >= 208 && b[q] <= 215)) {
            p = q + 1;
            continue;
          }
          break;
        }
        parts.push({
          start: scanStart,
          end: p,
          dataStart: scanStart,
          type: "scan",
        });
      }
    }
    need(ended && width > 0 && height > 0);
    need(p === b.length);
    for (const part of parts)
      if (part.group !== undefined && c2paGroups.has(part.group))
        part.kind = "C2PA";
  } else
    throw new Error(
      "Unsupported file signature. Choose a JPEG, PNG or WebP image.",
    );
  need(width * height <= 40_000_000);
  const entries: Entry[] = parts
    .filter((p) => p.kind)
    .map((p) => ({ kind: p.kind!, bytes: p.end - p.start, detail: p.type }));
  return {
    format,
    mime: `image/${format}`,
    width,
    height,
    animated,
    entries,
    parts,
  };
}
// Read only the root TIFF orientation. A minimal replacement preserves display rotation,
// while discarding other EXIF data (including nested GPS and thumbnails).
function orientation(data: Uint8Array) {
  let off = str(data, 0, 6) === "Exif\0\0" ? 6 : 0;
  const b = data.subarray(off);
  need(b.length >= 8);
  const little = str(b, 0, 2) === "II";
  need(little || str(b, 0, 2) === "MM");
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  need(v.getUint16(2, little) === 42);
  off = v.getUint32(4, little);
  need(off + 2 <= b.length);
  const count = v.getUint16(off, little);
  need(off + 2 + 12 * count + 4 <= b.length);
  for (let i = 0; i < count; i++) {
    const p = off + 2 + 12 * i;
    if (v.getUint16(p, little) === 274) {
      need(
        v.getUint16(p + 2, little) === 3 && v.getUint32(p + 4, little) === 1,
      );
      const o = v.getUint16(p + 8, little);
      need(o >= 1 && o <= 8);
      return o;
    }
  }
  return 1;
}
function minimalExif(o: number) {
  const b = new Uint8Array([
    73,
    73,
    42,
    0,
    8,
    0,
    0,
    0,
    1,
    0,
    18,
    1,
    3,
    0,
    1,
    0,
    0,
    0,
    o,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
  return b;
}
function jpegSegment(marker: number, payload: Uint8Array) {
  const n = payload.length + 2;
  return concat([new Uint8Array([255, marker, n >> 8, n & 255]), payload]);
}
function webpChunk(type: string, payload: Uint8Array) {
  const a = new Uint8Array(8 + payload.length + (payload.length % 2));
  a.set(new TextEncoder().encode(type));
  new DataView(a.buffer).setUint32(4, payload.length, true);
  a.set(payload, 8);
  return a;
}
function stripIptc(payload: Uint8Array) {
  let p = 14;
  const kept = [payload.subarray(0, 14)];
  let removed = false;
  while (p < payload.length) {
    const start = p;
    need(p + 7 <= payload.length && str(payload, p, 4) === "8BIM");
    const id = (payload[p + 4] << 8) | payload[p + 5];
    p += 6;
    const name = 1 + payload[p];
    p += name + (name % 2);
    need(p + 4 <= payload.length);
    const n = be(payload, p);
    p += 4 + n + (n % 2);
    need(p <= payload.length);
    if (id === 0x0404) removed = true;
    else kept.push(payload.subarray(start, p));
  }
  return { data: concat(kept), removed };
}
export function clean(b: Uint8Array, options: Options) {
  const scan = parse(b);
  const removed: Entry[] = [];
  const warnings: string[] = [];
  const out = [
    b.subarray(0, scan.format === "png" ? 8 : scan.format === "webp" ? 12 : 2),
  ];
  for (const p of scan.parts) {
    const k = p.kind;
    const remove =
      k === "C2PA" ||
      (k === "EXIF" && (options.exif || options.gps)) ||
      (k === "XMP" && (options.xmp || options.gps)) ||
      (k === "IPTC" && options.iptc) ||
      (k === "Text" && options.text);
    let replacement: Uint8Array | undefined;
    if (remove && k === "EXIF") {
      const end =
        scan.format === "png"
          ? p.end - 4
          : scan.format === "webp"
            ? p.dataStart + le(b, p.start + 4)
            : p.end;
      const o = orientation(b.subarray(p.dataStart, end));
      if (o !== 1) {
        const tiff = minimalExif(o);
        replacement =
          scan.format === "jpeg"
            ? jpegSegment(
                225,
                concat([new TextEncoder().encode("Exif\0\0"), tiff]),
              )
            : scan.format === "png"
              ? pngChunk("eXIf", tiff)
              : webpChunk("EXIF", tiff);
        warnings.push(
          "EXIF orientation retained to preserve display rotation; other EXIF fields removed.",
        );
      }
    }
    if (remove && k === "IPTC" && scan.format === "jpeg") {
      const irb = stripIptc(b.subarray(p.dataStart, p.end));
      if (!irb.removed) {
        out.push(b.subarray(p.start, p.end));
        continue;
      }
      if (irb.data.length > 14) replacement = jpegSegment(237, irb.data);
    }
    if (remove) {
      removed.push({
        kind: k!,
        bytes: p.end - p.start - (replacement?.length ?? 0),
        detail: p.type,
      });
      if (replacement) out.push(replacement);
    } else out.push(b.subarray(p.start, p.end));
  }
  const output = concat(out);
  if (scan.format === "webp") {
    new DataView(output.buffer).setUint32(4, output.length - 8, true);
    let p = 12;
    while (p < output.length) {
      if (str(output, p, 4) === "VP8X") {
        const remaining = parseWebpKinds(output);
        if (!remaining.has("EXIF")) output[p + 8] &= ~8;
        if (!remaining.has("XMP ")) output[p + 8] &= ~4;
      }
      p += 8 + le(output, p + 4) + (le(output, p + 4) % 2);
    }
  }
  if (options.gps)
    warnings.push(
      "GPS removal removes complete EXIF and XMP containers (except required orientation). Location in IPTC, text or unknown data requires their removal options; unknown encodings are not covered.",
    );
  const after = parse(output);
  if (after.entries.some((e) => e.kind === "C2PA"))
    throw new Error("C2PA container removal verification failed.");
  return { output, scan, removed, warnings };
}
function parseWebpKinds(b: Uint8Array) {
  const kinds = new Set<string>();
  for (let p = 12; p < b.length; p += 8 + le(b, p + 4) + (le(b, p + 4) % 2))
    kinds.add(str(b, p, 4));
  return kinds;
}
