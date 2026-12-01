import { describe, it, expect, beforeAll } from "vitest";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { clean, parse, concat, pngChunk } from "../src/lib/container";
import { defaults } from "../src/lib/types";
const enc = new TextEncoder();
const b = (s: string) => enc.encode(s);
const none = { exif: false, xmp: false, gps: false, iptc: false, text: false };
let png: Uint8Array, jpeg: Uint8Array, webp: Uint8Array;
beforeAll(async () => {
  [png, jpeg, webp] = await Promise.all(
    ["png", "jpeg", "webp"].map(
      async (fmt) =>
        new Uint8Array(
          await sharp({
            create: {
              width: 9,
              height: 7,
              channels: 4,
              background: { r: 123, g: 45, b: 67, alpha: 0.5 },
            },
          })
            .toFormat(fmt as "png")
            .toBuffer(),
        ),
    ),
  );
});
function addPng(data: Uint8Array, type: string, payload: Uint8Array) {
  return concat([
    data.subarray(0, 33),
    pngChunk(type, payload),
    data.subarray(33),
  ]);
}
function jpegPart(marker: number, payload: Uint8Array) {
  const len = payload.length + 2;
  return concat([new Uint8Array([255, marker, len >> 8, len & 255]), payload]);
}
function app11(group: number, sequence: number, type = "c2pa") {
  const head = new Uint8Array(41);
  head.set(b("JP"));
  head[3] = group;
  head[7] = sequence;
  head[11] = 20;
  head.set(b("jumb"), 12);
  head[19] = 12;
  head.set(b("jumd"), 20);
  head.set(new Uint8Array([0, 17, 0, 16, 128, 0, 0, 170, 0, 56, 155, 113]), 28);
  head.set(b(type), 24);
  return jpegPart(235, head);
}
function addWebp(data: Uint8Array, type: string, payload: Uint8Array) {
  const chunk = new Uint8Array(8 + payload.length + (payload.length % 2));
  chunk.set(b(type));
  new DataView(chunk.buffer).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  const out = concat([data, chunk]);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}
async function equalPixels(a: Uint8Array, c: Uint8Array) {
  const x = await sharp(a).rotate().raw().toBuffer({ resolveWithObject: true }),
    y = await sharp(c).rotate().raw().toBuffer({ resolveWithObject: true });
  expect(y.info).toEqual(x.info);
  expect(y.data.equals(x.data)).toBe(true);
}
describe("Container metadata cleanup", () => {
  it.each(["png", "jpeg", "webp"])(
    "leaves metadata-free %s byte-identical",
    (fmt) => {
      const a = { png, jpeg, webp }[fmt]!;
      expect(clean(a, defaults).output).toEqual(a);
    },
  );
  it("removes PNG C2PA, EXIF, XMP, IPTC and text while copying IDAT and transparency", async () => {
    let a = addPng(png, "caBX", b("fixture manifest"));
    a = addPng(a, "iTXt", b("XML:com.adobe.xmp\0\0\0\0\0<xmp/>"));
    a = addPng(a, "tEXt", b("Author\0Alice"));
    a = addPng(a, "tEXt", b("Raw profile type iptc\0data"));
    const result = clean(a, defaults);
    expect(result.removed.map((x) => x.kind).sort()).toEqual([
      "C2PA",
      "IPTC",
      "Text",
      "XMP",
    ]);
    expect(result.output).toEqual(png);
    await equalPixels(a, result.output);
  });
  it("honours optional metadata retention but always removes C2PA", () => {
    let a = addPng(png, "caBX", b("manifest"));
    a = addPng(a, "tEXt", b("Author\0Alice"));
    const c = clean(a, none);
    expect(parse(c.output).entries.map((x) => x.kind)).toEqual(["Text"]);
  });
  it("removes multipart JPEG C2PA groups while preserving unrelated JUMBF", async () => {
    const other = app11(2, 1, "test");
    const a = concat([
      jpeg.subarray(0, 2),
      app11(1, 1),
      app11(1, 2, "part"),
      other,
      jpeg.subarray(2),
    ]);
    const result = clean(a, defaults);
    expect(result.removed.filter((e) => e.kind === "C2PA")).toHaveLength(2);
    expect(result.output).toEqual(
      concat([jpeg.subarray(0, 2), other, jpeg.subarray(2)]),
    );
    await equalPixels(a, result.output);
  });
  it("preserves Photoshop resources other than IPTC", () => {
    const resource = (id: number, s: string) => {
      const data = b(s);
      const out = new Uint8Array(12 + data.length + (data.length % 2));
      out.set(b("8BIM"));
      out[4] = id >> 8;
      out[5] = id & 255;
      new DataView(out.buffer).setUint32(8, data.length);
      out.set(data, 12);
      return out;
    };
    const keep = resource(0x040f, "ICC!");
    const a = concat([
      jpeg.subarray(0, 2),
      jpegPart(
        237,
        concat([b("Photoshop 3.0\0"), resource(0x0404, "IPTC"), keep]),
      ),
      jpeg.subarray(2),
    ]);
    const c = clean(a, defaults);
    expect(c.output).toEqual(
      concat([
        jpeg.subarray(0, 2),
        jpegPart(237, concat([b("Photoshop 3.0\0"), keep])),
        jpeg.subarray(2),
      ]),
    );
  });
  it("removes WebP C2PA and XMP and fixes RIFF sizes", async () => {
    const a = addWebp(
      addWebp(webp, "C2PA", b("manifest")),
      "XMP ",
      b("<xmp/>"),
    );
    const c = clean(a, defaults);
    expect(c.output).toEqual(webp);
    await equalPixels(a, c.output);
  });
  it.each(["png", "jpeg", "webp"])(
    "preserves rotation and ICC bytes in %s",
    async (fmt) => {
      const a = new Uint8Array(
        await readFile(`tests/fixtures/profile-rotation.${fmt}`),
      );
      const c = clean(a, defaults);
      const original = parse(a),
        output = parse(c.output);
      const icc = (bytes: Uint8Array, s: ReturnType<typeof parse>) =>
        s.parts
          .filter((p) => p.kind === "ICC")
          .map((p) => bytes.slice(p.start, p.end));
      expect(icc(c.output, output)).toEqual(icc(a, original));
      expect(c.warnings.join(" ")).toContain("orientation retained");
      await equalPixels(a, c.output);
      const meta = await sharp(c.output).metadata();
      expect(meta.orientation).toBe(6);
    },
  );
  it("GPS option strips EXIF and XMP even when their independent toggles are off", () => {
    const a = addPng(png, "iTXt", b("XML:com.adobe.xmp\0\0\0\0\0GPS"));
    expect(clean(a, { ...none, gps: true }).output).toEqual(png);
  });
  it("rejects corrupt PNG CRCs, truncated chunks, oversized dimensions and trailing data", () => {
    const corrupt = png.slice();
    corrupt[29] ^= 1;
    expect(() => parse(corrupt)).toThrow();
    expect(() => parse(png.subarray(0, -2))).toThrow();
    expect(() => parse(concat([png, b("secret")]))).toThrow();
    const large = png.slice();
    new DataView(large.buffer).setUint32(16, 100000);
    expect(() => parse(large)).toThrow();
  });
  it("rejects spoofed formats and malformed JPEG/WebP lengths", () => {
    expect(() => parse(b("<script>not image</script>"))).toThrow();
    expect(() => parse(jpeg.subarray(0, -1))).toThrow();
    const c = webp.slice();
    c[4] = 0;
    expect(() => parse(c)).toThrow();
  });
  it("handles a batch of ten independently without cross-file state", async () => {
    const files = Array.from({ length: 10 }, (_, i) =>
      addPng(png, "tEXt", b(`Author\0Person${i}`)),
    );
    const results = await Promise.all(
      files.map(async (f) => clean(f, defaults)),
    );
    expect(results).toHaveLength(10);
    results.forEach((r) => expect(r.output).toEqual(png));
  });
});
