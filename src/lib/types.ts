export type Category =
  "C2PA" | "EXIF" | "XMP" | "IPTC" | "Text" | "ICC" | "Unknown";
export type Options = {
  exif: boolean;
  xmp: boolean;
  iptc: boolean;
  gps: boolean;
  text: boolean;
};
export const defaults: Options = {
  exif: true,
  xmp: true,
  iptc: true,
  gps: true,
  text: true,
};
export type Entry = { kind: Category; bytes: number; detail: string };
export type Scan = {
  format: "jpeg" | "png" | "webp";
  mime: string;
  width: number;
  height: number;
  animated: boolean;
  entries: Entry[];
};
export type Report = Scan & {
  originalSize: number;
  processedSize: number;
  outputWidth: number;
  outputHeight: number;
  removed: Entry[];
  warnings: string[];
  pixels: string;
  changedPixels: number | null;
  status: "scanned" | "verified" | "retained";
  c2pa: string;
  synthid: string;
  otherWatermarks: string;
  metadata: Record<string, string>;
  options?: Options;
};
export type Result = { report: Report; blob?: Blob };
