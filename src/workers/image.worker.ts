import exifr from "exifr";
import { clean, parse } from "../lib/container";
import type { Options, Report } from "../lib/types";
import { inspectC2pa } from "../lib/c2pa";
const scope = self as unknown as {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage: (value: unknown) => void;
};
async function pixels(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width * bitmap.height > 40_000_000)
      throw new Error("Image exceeds the 40 megapixel verification limit.");
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx)
      throw new Error("Pixel verification is unavailable in this browser.");
    ctx.drawImage(bitmap, 0, 0);
    return {
      width: bitmap.width,
      height: bitmap.height,
      data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data,
    };
  } finally {
    bitmap.close();
  }
}
scope.onmessage = async (
  e: MessageEvent<{ file: File; options?: Options }>,
) => {
  const { file, options } = e.data;
  const progress = (value: number, label: string) =>
    scope.postMessage({ progress: value, label });
  try {
    if (file.size > 50 * 1024 * 1024)
      throw new Error("File exceeds the 50 MB limit.");
    progress(10, "Reading container");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const scan = parse(bytes);
    const original = new Blob([bytes], { type: scan.mime });
    const report: Report = {
      ...scan,
      originalSize: file.size,
      processedSize: file.size,
      outputWidth: scan.width,
      outputHeight: scan.height,
      removed: [],
      warnings: [],
      pixels: "Unverified — not processed",
      changedPixels: null,
      status: "scanned",
      c2pa: scan.entries.some((x) => x.kind === "C2PA")
        ? "Detected — signature unverified"
        : "Not detected — supported embedded containers only",
      synthid: "Unsupported — no validated local image detector",
      otherWatermarks: "Unsupported — no universal local detector",
      metadata: {},
      options,
    };
    progress(25, "Inspecting metadata");
    try {
      const tags = await exifr.parse(bytes, {
        tiff: true,
        xmp: false,
        iptc: false,
        icc: false,
        gps: true,
        translateValues: true,
      });
      if (tags)
        for (const [key, val] of Object.entries(tags).slice(0, 100))
          report.metadata[key] = String(val).slice(0, 500);
    } catch {
      report.warnings.push(
        "Some EXIF fields could not be interpreted. Container detection remains available.",
      );
    }
    if (!options && scan.entries.some((x) => x.kind === "C2PA")) {
      progress(40, "Verifying C2PA locally");
      try {
        report.c2pa = await inspectC2pa(original);
      } catch {
        report.c2pa =
          "Unverified — embedded C2PA detected but local validation failed";
      }
    }
    if (!options) {
      progress(100, "Scan complete");
      scope.postMessage({ result: { report } });
      return;
    }
    if (scan.animated) {
      report.status = "retained";
      report.warnings.push(
        "Animated image retained: all-frame pixel verification is not supported.",
      );
      scope.postMessage({ result: { report } });
      return;
    }
    progress(45, "Removing selected metadata");
    const candidate = clean(bytes, options);
    report.warnings.push(...candidate.warnings);
    const blob = new Blob([candidate.output], { type: scan.mime });
    progress(65, "Comparing decoded pixels");
    const before = await pixels(original),
      after = await pixels(blob);
    report.width = before.width;
    report.height = before.height;
    report.outputWidth = after.width;
    report.outputHeight = after.height;
    let changed = 0;
    if (before.width !== after.width || before.height !== after.height)
      changed = -1;
    else
      for (let i = 0; i < before.data.length; i += 4)
        if (
          before.data[i] !== after.data[i] ||
          before.data[i + 1] !== after.data[i + 1] ||
          before.data[i + 2] !== after.data[i + 2] ||
          before.data[i + 3] !== after.data[i + 3]
        )
          changed++;
    report.changedPixels = changed;
    progress(95, "Verifying output container");
    if (changed !== 0) {
      report.status = "retained";
      report.pixels = "Mismatch — processed candidate discarded";
      report.outputWidth = before.width;
      report.outputHeight = before.height;
      report.warnings.push(
        "Original retained because appearance changed. No processed download is available.",
      );
      scope.postMessage({ result: { report } });
      return;
    }
    report.status = "verified";
    report.pixels = "Equal — 0 changed RGBA pixels";
    report.processedSize = blob.size;
    report.removed = candidate.removed;
    report.warnings.push(
      "Equality compares browser-decoded 8-bit sRGB RGBA. Original encoded image data and colour-profile bytes are preserved; this is not a full HDR/16-bit colourimetric validation.",
    );
    report.c2pa = scan.entries.some((x) => x.kind === "C2PA")
      ? "Removed — supported embedded containers absent on rescan; this does not erase external provenance"
      : "Not detected — supported embedded containers only";
    progress(100, "Verified");
    scope.postMessage({ result: { report, blob } });
  } catch (error) {
    scope.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "Processing failed. Original retained.",
    });
  }
};
