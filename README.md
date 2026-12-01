# PixelClean AI

A free, browser-local image metadata cleaner with honest provenance analysis. React + TypeScript + Vite + Tailwind, isolated Web Workers, local C2PA WebAssembly and JSZip. No account, API key, backend, database, paid API, analytics or photograph uploads.

## Run locally

Requires Node.js 22.12+ (use a currently patched release) and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. Production:

```sh
npm run build
npm run preview
```

## What works

- Select/drop up to 10 JPEG, PNG or WebP images at once. Each is independently scanned and reported.
- Lossless container edits remove recognized embedded C2PA; optional EXIF, XMP, IPTC, GPS containers and text/comments.
- Source-agnostic: supported files from ChatGPT/GPT Image, Gemini, Claude, Claude Code, Manus, cameras and editing tools use the same parser. A tool name is not proof of authorship or watermark presence.
- Full-size browser-decoded pixel equality gates every processed download. No resize, recompression, canvas export or image format conversion.
- Original encoded streams, colour profiles and transparency structures are retained. Minimal EXIF orientation is retained where required.
- Local C2PA signature/content checks through `@contentauth/c2pa-web`; no remote manifests, trust list downloads or OCSP queries. Trust/identity remains unverified.
- Individual downloads, unique filenames in bulk ZIPs, JSON analysis reports, before/after toggles and light/dark themes.
- Images exist only in browser memory. Only the theme preference enters localStorage. Original files are never overwritten.

## Explicit limitations

**This is not a universal AI detector or invisible-watermark remover.** SynthID and other invisible watermark statuses are `Unsupported`, not `Not detected`. Research found no validated method satisfying exact pixel preservation. Pixel-based watermarks are retained. See [research and sources](docs/RESEARCH.md).

- Animated PNG/WebP: scan only; original retained because all-frame pixel verification is not implemented.
- GPS mode removes complete EXIF and XMP containers, except required orientation. It is not a surgical GPS-tag editor. For broader location privacy enable IPTC and text removal too; filenames/unknown encodings may still reveal information.
- Known embedded C2PA removal is not deletion of external manifests, copies, platform records, or all provenance references. XMP references can remain if XMP/GPS removal is off.
- Colour/HDR/16-bit caveat: browser equality is 8-bit sRGB RGBA, not a full colourimetric audit. Original pixel and colour-profile bytes are preserved regardless; no conversion is written to the output.
- Unknown metadata is preserved, not silently described as removed. Photoshop non-IPTC resources, unknown PNG chunks and unrelated JPEG JUMBF groups remain.
- Malformed, ambiguous or truncated files, extra bytes after container end, unsupported formats, decode failures and pixel mismatches fail closed. No processed download is offered.
- Limits: 50 MiB/file, 200 MiB/batch, 40 megapixels/image, 90 seconds/job. Ten uploads are accepted together and processed in a bounded sequential worker queue to avoid decoding ten large pairs simultaneously.
- No guarantee regarding AI labels on social media. Removal is not proof of human authorship.

## Reports and statuses

Each report records original/output size and dimensions, detected container categories, removed categories, interpreted EXIF fields, C2PA status, SynthID status, pixel comparison, options used and warnings. Original C2PA validation remains separate from removal verification in UI and exported JSON.

- **Detected:** a supported metadata container was recognized. It is not necessarily authentic.
- **Removed:** the selected supported metadata was actually removed (EXIF orientation may remain, explicitly reported).
- **Not detected:** no recognized embedded container; not a statement about unseen external provenance.
- **Unsupported:** no suitable local detector exists in this app.
- **Unverified:** verification failed, was unavailable, or has not run.
- **Verified integrity:** SDK local integrity checks passed. Trust/revocation is unverified.
- **Retained:** candidate could not meet quality requirements; original kept and processed output withheld.

## Verification

```sh
npm run fixtures
npm test
npm run lint
npm run build
npx playwright install chromium webkit
npm run fixtures:c2pa
npm run test:integration
npm audit
```

`fixtures` generates deterministic local colour/alpha/orientation examples using Sharp (test-only). `fixtures:c2pa` downloads one official C2PA repository test image, only during development. It is not part of production and never uploads photographs. The fixture source URL and expected checksum are recorded in the script; changed downloads are rejected. Browser tests use the actual production bundle, Wasm and workers, not mocked detectors.

Unit tests exercise format parsing, byte preservation, metadata options, multipart JUMBF, Photoshop resource isolation, RIFF lengths, corrupt inputs and batch independence. Browser integration tests cover 10-image uploads, independent downloaded pixel comparison using Sharp, ZIP contents/reports, invalid files, local C2PA validation/removal, mobile layout and theme persistence. Production headers are also applied by Vite preview so browser tests run with the deployment CSP.

Generated validation, dependency-audit and UI-review reports are private local artifacts excluded from Git. Reproduce checks using the commands above; CI uses synthetic/public fixtures and does not upload report artifacts.

## Deploy on free Cloudflare Pages

This is deployment-ready; no Cloudflare account or deployment has been created on your behalf.

### Git integration

1. Push this repository to GitHub/GitLab.
2. In Cloudflare, open Workers & Pages and create a **Pages** project using the repository.
3. Framework: Vite (React). Build command: `npm run build`. Output directory: `dist`. Root: repository root.
4. Use a patched Node 22.12+ build environment. No secrets/environment credentials are needed by the application.
5. Deploy. The `public/_headers` file is copied into `dist` for CSP and privacy headers.

### Direct upload

```sh
npm ci
npm run build
npx wrangler pages deploy dist --project-name pixelclean-ai
```

Wrangler may prompt for Cloudflare login/project creation. Deploy the **whole** `dist` directory including the approximately 9.2 MB Wasm file. Do not use a CDN copy of the SDK. Use the free Pages tier, no Functions, KV, D1 or other paid bindings. Review [Cloudflare's Pages documentation](https://developers.cloudflare.com/pages/framework-guides/react/) for current setup.

After deployment, verify response security headers and upload your own disposable test image. The host serves app assets and can log ordinary page requests; it does not receive image contents. For fully disconnected use, run the built site from a local HTTP server; the app does not install a service worker or promise offline reload caching.

## Project layout

- `src/lib/container.ts`: bounds-checked JPEG/PNG/WebP scanner and precision metadata edits.
- `src/lib/c2pa.ts`: local SDK integrity validation and explicit offline settings.
- `src/workers/image.worker.ts`: scanning, EXIF interpretation, cleanup and pixel equality.
- `src/lib/jobs.ts`: isolated workers, timeout, cancellation and downloads.
- `src/App.tsx`: accessible upload queue, controls, comparison, reports and ZIP.
- `public/_headers`: Cloudflare security headers; also loaded by preview.
- `docs/RESEARCH.md`: feasibility decisions, primary sources and limitations.
- `tests/`: generated fixtures, parser/quality unit tests and real-browser integration.

## Security

Files are untrusted. Magic bytes, structure, lengths and PNG CRCs are checked; sizes are bounded, EXIF field output is capped, metadata is rendered as text, workers are terminated on completion/cancel/timeout, and object URLs are revoked. No image-derived network request is required. CSP denies external scripts, connections, frames and forms. Metadata parsing and native browser decoders still have a nonzero attack surface: keep dependencies and browsers patched. Do not expose the development server publicly.

Individually downloaded reports intentionally contain filenames and interpreted original EXIF values. The UI warns before that download. Review them before sharing. Bulk ZIP reports exclude interpreted EXIF values; filenames and category-level analysis remain.

## Open development

Source is available under the [MIT license](LICENSE). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), the [development roadmap](ROADMAP.md) and [security policy](SECURITY.md). Keep contributions browser-local, preserve encoded image quality and label unsupported operations honestly. The npm `private` flag prevents accidental package publication; it does not restrict the source license.

## Report privacy

Development reports, test screenshots/traces, image fixtures, local design-session files and environment secrets are excluded from version control. Do not attach real photographs or personal metadata to public issues. Individual in-app JSON reports can contain original EXIF values and filenames; they are generated locally and only downloaded on request. ZIP summaries exclude interpreted original EXIF values. No report is automatically uploaded to GitHub or a server.
