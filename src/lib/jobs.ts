import type { Options, Result } from "./types";
export function runJob(
  file: File,
  options: Options | undefined,
  onProgress: (n: number, label: string) => void,
  signal: AbortSignal,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("../workers/image.worker.ts", import.meta.url),
      { type: "module" },
    );
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      finish();
      reject(new Error("Cancelled. Original retained."));
    };
    const timer = setTimeout(() => {
      finish();
      reject(new Error("Processing exceeded 90 seconds. Original retained."));
    }, 90_000);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) {
      abort();
      return;
    }
    worker.onmessage = (e) => {
      if (e.data.error) {
        finish();
        reject(new Error(e.data.error));
      } else if (e.data.result) {
        finish();
        resolve(e.data.result);
      } else onProgress(e.data.progress, e.data.label);
    };
    worker.onerror = () => {
      finish();
      reject(new Error("Background processing failed. Original retained."));
    };
    worker.postMessage({ file, options });
  });
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function safeName(name: string, index?: number) {
  const base =
    name
      .replace(/\.[^.]*$/, "")
      .replace(/[^\p{L}\p{N}._-]/gu, "_")
      .slice(0, 100) || "image";
  return `${index === undefined ? "" : `${index + 1}-`}${base}-clean`;
}
