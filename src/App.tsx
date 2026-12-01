import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  FileImage,
  Info,
  Layers,
  LockKeyhole,
  Moon,
  Plus,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import JSZip from "jszip";
import { defaults, type Options, type Report } from "./lib/types";
import { download, runJob, safeName } from "./lib/jobs";
type Item = {
  id: string;
  file: File;
  url: string;
  outputUrl?: string;
  blob?: Blob;
  report?: Report;
  scan?: Report;
  progress: number;
  label: string;
  error?: string;
};
const size = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1048576).toFixed(2)} MB`;
function ReportView({ item }: { item: Item }) {
  const r = item.report;
  if (!r) return null;
  return (
    <div className="report">
      <div className="report-grid">
        <div>
          <span>Original</span>
          <strong>{size(r.originalSize)}</strong>
          <small>
            {r.width} × {r.height} px
          </small>
        </div>
        <div>
          <span>
            {r.status === "verified" ? "Processed" : "Retained original"}
          </span>
          <strong>{size(r.processedSize)}</strong>
          <small>
            {r.outputWidth} × {r.outputHeight} px
          </small>
        </div>
      </div>
      <dl>
        <dt>Detected metadata</dt>
        <dd>
          {[...new Set(r.entries.map((e) => e.kind))].join(", ") ||
            "None in supported containers"}
        </dd>
        <dt>Removed metadata</dt>
        <dd>
          {[...new Set(r.removed.map((e) => e.kind))].join(", ") || "None"}
        </dd>
        <dt>C2PA verification</dt>
        <dd>{r.c2pa}</dd>
        {item.scan && (
          <>
            <dt>Original C2PA</dt>
            <dd>{item.scan.c2pa}</dd>
          </>
        )}
        <dt>SynthID</dt>
        <dd>{r.synthid}</dd>
        <dt>Other invisible watermarks</dt>
        <dd>{r.otherWatermarks}</dd>
        <dt>Pixel comparison</dt>
        <dd>{r.pixels}</dd>
        <dt>Image encoding</dt>
        <dd>Original image stream preserved; no re-encoding</dd>
        <dt>Processing status</dt>
        <dd>{r.status}</dd>
      </dl>
      {r.warnings.map((w, i) => (
        <p className="report-note" key={i}>
          <Info size={15} />
          {w}
        </p>
      ))}
      {Object.keys(r.metadata).length > 0 && (
        <details>
          <summary>View interpreted EXIF fields</summary>
          <dl>
            {Object.entries(r.metadata).map(([k, v]) => (
              <div className="field" key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="report-note">
        Individual reports include original EXIF values. Review before sharing.
        ZIP summaries exclude these values.
      </p>
      <button
        className="text-button"
        onClick={() =>
          download(
            new Blob(
              [
                JSON.stringify(
                  {
                    name: item.file.name,
                    originalC2pa: item.scan?.c2pa,
                    report: r,
                  },
                  null,
                  2,
                ),
              ],
              { type: "application/json" },
            ),
            `${safeName(item.file.name)}-report.json`,
          )
        }
      >
        Download analysis report
      </button>
    </div>
  );
}
function ImageCard({ item, onRemove }: { item: Item; onRemove: () => void }) {
  const [after, setAfter] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <article className="image-card">
      <div className="preview">
        {item.report ? (
          <img
            src={after && item.outputUrl ? item.outputUrl : item.url}
            alt={`${after ? "Processed" : "Original"} ${item.file.name}`}
            loading="lazy"
          />
        ) : (
          <FileImage size={32} />
        )}
        <span className="preview-label">
          {after && item.outputUrl ? "Processed" : "Original"}
        </span>
        <button
          className="icon-button remove"
          aria-label={`Remove ${item.file.name}`}
          onClick={onRemove}
        >
          <X size={16} />
        </button>
        {item.outputUrl && (
          <div className="compare" aria-label="Before and after comparison">
            <button aria-pressed={!after} onClick={() => setAfter(false)}>
              Before
            </button>
            <button aria-pressed={after} onClick={() => setAfter(true)}>
              After
            </button>
          </div>
        )}
      </div>
      <div className="card-body">
        <h3 title={item.file.name}>{item.file.name}</h3>
        <div className="file-meta">
          <span>
            {size(item.file.size)}
            {item.report ? ` · ${item.report.format.toUpperCase()}` : ""}
          </span>
          <span
            className={
              item.error ? "error-text" : item.blob ? "success-text" : ""
            }
          >
            {item.error ? "Original retained" : item.label}
          </span>
        </div>
        <progress
          aria-label={`Progress for ${item.file.name}`}
          max="100"
          value={item.progress}
        />
        {item.error && (
          <p role="alert" className="error-text">
            {item.error}
          </p>
        )}
        {item.blob && (
          <p className="quality">
            <Check size={15} /> Pixel equality verified{" "}
            <span>{size(item.blob.size)}</span>
          </p>
        )}
        <div className="card-actions">
          <button
            disabled={!item.report}
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            Analysis <ChevronDown size={15} />
          </button>
          {item.blob && (
            <button
              aria-label={`Download ${item.file.name}`}
              onClick={() =>
                download(
                  item.blob!,
                  `${safeName(item.file.name)}.${item.report!.format === "jpeg" ? "jpg" : item.report!.format}`,
                )
              }
            >
              <ArrowDownToLine size={15} /> Download
            </button>
          )}
        </div>
        {expanded && <ReportView item={item} />}
      </div>
    </article>
  );
}
export default function App() {
  const [items, setItems] = useState<Item[]>([]),
    [options, setOptions] = useState(defaults),
    [theme, setTheme] = useState(
      () => localStorage.getItem("pixelclean-theme") || "light",
    ),
    [busy, setBusy] = useState(false),
    [zipping, setZipping] = useState(false),
    [notice, setNotice] = useState(""),
    [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    current = useRef<Item[]>([]),
    controllers = useRef(new Map<string, AbortController>()),
    queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("pixelclean-theme", theme);
  }, [theme]);
  useEffect(
    () => () => {
      for (const c of controllers.current.values()) c.abort();
      for (const i of current.current) {
        URL.revokeObjectURL(i.url);
        if (i.outputUrl) URL.revokeObjectURL(i.outputUrl);
      }
    },
    [],
  );
  const update = (fn: (old: Item[]) => Item[]) => {
    current.current = fn(current.current);
    setItems(current.current);
  };
  const patch = (id: string, value: Partial<Item>) =>
    update((old) => old.map((i) => (i.id === id ? { ...i, ...value } : i)));
  async function process(item: Item, opts?: Options) {
    if (!current.current.some((i) => i.id === item.id)) return;
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    patch(item.id, {
      error: undefined,
      progress: 0,
      label: opts ? "Queued" : "Scanning",
    });
    try {
      const result = await runJob(
        item.file,
        opts,
        (progress, label) => patch(item.id, { progress, label }),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const outputUrl = result.blob
        ? URL.createObjectURL(result.blob)
        : undefined;
      patch(item.id, {
        ...result,
        outputUrl,
        ...(!opts ? { scan: result.report } : {}),
        progress: 100,
        label:
          result.report.status === "verified"
            ? "Verified"
            : result.report.status === "retained"
              ? "Original retained"
              : "Ready",
      });
    } catch (e) {
      if (!controller.signal.aborted)
        patch(item.id, {
          error: e instanceof Error ? e.message : "Processing failed",
          progress: 0,
          label: "Failed",
        });
    } finally {
      controllers.current.delete(item.id);
    }
  }
  function add(files: FileList | File[]) {
    if (busy) return;
    setNotice("");
    const list = Array.from(files);
    const available = 10 - current.current.length;
    if (list.length > available) {
      setNotice(
        `You can add ${available} more image${available === 1 ? "" : "s"}. Select up to 10 images in total.`,
      );
      return;
    }
    const accepted: Item[] = [];
    const errors: string[] = [];
    let total = current.current.reduce((n, i) => n + i.file.size, 0);
    for (const file of list) {
      if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
        errors.push(`${file.name}: unsupported file extension.`);
        continue;
      }
      if (
        file.size > 50 * 1024 * 1024 ||
        total + file.size > 200 * 1024 * 1024
      ) {
        errors.push(
          `${file.name}: exceeds the 50 MB file or 200 MB batch limit.`,
        );
        continue;
      }
      total += file.size;
      accepted.push({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
        progress: 0,
        label: "Queued",
      });
    }
    update((old) => [...old, ...accepted]);
    if (errors.length) setNotice(errors.join(" "));
    queue.current = queue.current.then(async () => {
      for (const item of accepted) await process(item);
    });
  }
  function remove(id: string) {
    controllers.current.get(id)?.abort();
    const item = current.current.find((i) => i.id === id);
    if (item) {
      URL.revokeObjectURL(item.url);
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
    }
    update((old) => old.filter((i) => i.id !== id));
  }
  async function cleanAll() {
    setBusy(true);
    setNotice("");
    const selected = { ...options };
    await queue.current;
    for (const item of [...current.current]) {
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
      patch(item.id, { blob: undefined, outputUrl: undefined });
      await process(item, selected);
    }
    setBusy(false);
  }
  async function zipAll() {
    setZipping(true);
    try {
      const zip = new JSZip();
      const reports: unknown[] = [];
      current.current.forEach((i, index) => {
        if (i.blob && i.report) {
          zip.file(
            `${safeName(i.file.name, index)}.${i.report.format === "jpeg" ? "jpg" : i.report.format}`,
            i.blob,
          );
          reports.push({
            name: i.file.name,
            originalC2pa: i.scan?.c2pa,
            report: { ...i.report, metadata: {} },
          });
        }
      });
      zip.file("analysis-reports.json", JSON.stringify(reports, null, 2));
      download(
        await zip.generateAsync({ type: "blob", compression: "STORE" }),
        "pixelclean-images.zip",
      );
    } catch {
      setNotice("ZIP creation failed. Individual downloads remain available.");
    } finally {
      setZipping(false);
    }
  }
  const verified = items.filter((i) => i.blob).length;
  const scanned = items.filter((i) => i.report || i.error).length;
  return (
    <>
      <header id="top">
        <a href="#top" className="brand" aria-label="PixelClean AI home">
          <span className="brand-mark">
            <ScanLine size={23} />
          </span>
          PixelClean <span className="ai-label">AI</span>
        </a>
        <nav>
          <a href="#how-it-works">How it works</a>
          <a href="#limitations">What we can verify</a>
          <button
            className="icon-button"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
          </button>
        </nav>
      </header>
      <main>
        <section className="intro">
          <div>
            <div className="eyebrow">
              <span /> Your images stay on your device
            </div>
            <h1>
              Keep the image.
              <br />
              <span>Leave the metadata.</span>
            </h1>
            <p>
              Remove hidden image metadata without changing a pixel.
              <br className="desktop-break" /> Private by design. Precise about
              what’s possible.
            </p>
          </div>
          <div className="intro-note">
            <ShieldCheck size={23} />
            <div>
              <strong>Your pixels. Preserved.</strong>
              <p>
                No compression. No resizing.
                <br />
                Every processed image is verified.
              </p>
            </div>
          </div>
        </section>
        <div className="workspace">
          <section className="work-area" aria-label="Image workspace">
            <div className="section-heading">
              <h2>
                Your images <span>{items.length}/10</span>
              </h2>
              <span className="local-chip">
                <LockKeyhole size={13} /> Local processing
              </span>
            </div>
            <input
              ref={input}
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              multiple
              className="sr-only"
              aria-label="Upload images"
              onChange={(e) => {
                if (e.target.files) add(e.target.files);
                e.target.value = "";
              }}
              disabled={busy}
            />
            <button
              className={`dropzone ${drag ? "dragging" : ""} ${items.length ? "compact" : ""}`}
              disabled={busy || items.length === 10}
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                add(e.dataTransfer.files);
              }}
            >
              <span className="upload-icon">
                {items.length ? <Plus size={24} /> : <Upload size={27} />}
              </span>
              <strong>
                {items.length ? "Add more images" : "Drop your images here"}
              </strong>
              <span>
                {items.length
                  ? "or click to browse"
                  : "or click to choose files from your device"}
              </span>
              <small>JPG, PNG, WebP · Up to 10 images · 50 MB each</small>
            </button>
            {notice && (
              <div className="notice" role="alert">
                <Info size={18} />
                <span>{notice}</span>
                <button
                  className="icon-button"
                  aria-label="Dismiss message"
                  onClick={() => setNotice("")}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {items.length > 0 ? (
              <>
                <div className="batch-heading">
                  <span>
                    {scanned === items.length
                      ? `${scanned} image${scanned === 1 ? "" : "s"} scanned`
                      : "Scanning your images…"}
                    {verified > 0 ? ` · ${verified} verified` : ""}
                  </span>
                  <button
                    className="text-button"
                    onClick={() =>
                      [...current.current].forEach((i) => remove(i.id))
                    }
                  >
                    <Trash2 size={14} /> Clear all
                  </button>
                </div>
                <div className="image-grid">
                  {items.map((item) => (
                    <ImageCard
                      item={item}
                      key={item.id}
                      onRemove={() => remove(item.id)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="empty-details">
                <div>
                  <FileImage size={19} />
                  <strong>Original quality</strong>
                  <p>The image data stays intact.</p>
                </div>
                <div>
                  <LockKeyhole size={19} />
                  <strong>Truly private</strong>
                  <p>No uploads. No account.</p>
                </div>
                <div>
                  <Layers size={19} />
                  <strong>One image or ten</strong>
                  <p>Download individually or as a ZIP.</p>
                </div>
              </div>
            )}
            <div className="workspace-foot">
              <ShieldCheck size={15} />
              <span>
                Works with supported files from ChatGPT, GPT Image, Gemini,
                Claude, Claude Code, Manus and other tools. Capabilities depend
                on the file, not its source.
              </span>
            </div>
          </section>
          <aside className="settings">
            <div className="section-heading">
              <h2>Cleanup settings</h2>
              <SlidersHorizontal size={17} />
            </div>
            <div className="required-setting">
              <span className="checked">
                <Check size={13} />
              </span>
              <div>
                <strong>Content Credentials</strong>
                <p>Remove embedded C2PA manifests</p>
              </div>
              <span className="always">Always on</span>
            </div>
            <div className="divider" />
            <p className="settings-label">Also remove</p>
            {(
              [
                ["exif", "EXIF metadata", "Camera, device and capture details"],
                ["xmp", "XMP metadata", "Editing history and descriptions"],
                ["iptc", "IPTC metadata", "Author, captions and keywords"],
                [
                  "gps",
                  "GPS containers",
                  "Removes EXIF & XMP, except rotation",
                ],
                ["text", "Text & comments", "PNG text and JPEG comments"],
              ] as const
            ).map(([key, title, description]) => (
              <label className="setting" key={key}>
                <input
                  type="checkbox"
                  checked={options[key]}
                  disabled={busy}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, [key]: e.target.checked }))
                  }
                />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
              </label>
            ))}
            <p className="setting-note">
              Colour profiles and required orientation are preserved. Changes
              apply on the next cleanup.
            </p>
            <button
              className="primary"
              onClick={cleanAll}
              disabled={busy || !items.length}
            >
              <ScanLine size={18} />
              {busy ? "Processing images…" : "Remove metadata"}
            </button>
            <button
              className="secondary"
              onClick={zipAll}
              disabled={zipping || !verified || busy}
            >
              <ArrowDownToLine size={17} />
              {zipping
                ? "Preparing ZIP…"
                : `Download all${verified ? ` (${verified})` : ""}`}
            </button>
            {busy && (
              <button
                className="text-button"
                onClick={() => {
                  for (const c of controllers.current.values()) c.abort();
                  [...current.current].forEach((i) => remove(i.id));
                  setNotice(
                    "Batch cancelled. Your original files are unchanged.",
                  );
                }}
              >
                Cancel batch
              </button>
            )}
            <div className="privacy-note">
              <LockKeyhole size={14} />
              <span>
                Images are processed in your browser.
                <br />
                Nothing is sent to a server.
              </span>
            </div>
          </aside>
        </div>
        <section className="capability" id="limitations">
          <div className="capability-title">
            <Info size={20} />
            <h2>Clear results. No false promises.</h2>
          </div>
          <div className="capability-grid">
            <div>
              <span className="tag supported">Supported</span>
              <h3>Metadata removal</h3>
              <p>
                Remove supported embedded metadata. Verify decoded pixels before
                making a processed download available.
              </p>
            </div>
            <div>
              <span className="tag">Local verification</span>
              <h3>C2PA provenance</h3>
              <p>
                Inspect embedded signatures with the open-source C2PA SDK.
                Signer identity, trust lists and online revocation remain
                unverified.
              </p>
            </div>
            <div>
              <span className="tag limited">Unsupported locally</span>
              <h3>Invisible watermarks</h3>
              <p>
                SynthID and other pixel-based watermarks are retained. No
                validated pixel-preserving removal is available here.
              </p>
            </div>
          </div>
          <p className="fineprint">
            Removing metadata does not prove human authorship, erase external
            provenance, or prevent social platforms from applying AI labels.
            Unknown metadata may remain.
          </p>
        </section>
        <section id="how-it-works" className="how">
          <h2>
            A little less data.
            <br />
            The exact same image.
          </h2>
          <ol>
            <li>
              <strong>Choose your images</strong>
              <p>
                We inspect supported containers locally. Your original files are
                never overwritten.
              </p>
            </li>
            <li>
              <strong>Remove what you choose</strong>
              <p>
                Metadata is edited in place in the file structure. Image streams
                are copied without re-encoding.
              </p>
            </li>
            <li>
              <strong>Verify, then download</strong>
              <p>
                Review each report and compare before and after. Failed
                verification retains the original.
              </p>
            </li>
          </ol>
        </section>
      </main>
      <footer>
        <span className="footer-brand">PixelClean AI</span>
        <span>Free to use. No login. No uploads.</span>
        <a href="/research.html" target="_blank" rel="noreferrer">
          Technical notes & sources
        </a>
      </footer>
    </>
  );
}
