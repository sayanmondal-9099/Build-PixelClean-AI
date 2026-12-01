# Feasibility and implementation notes

Research date: 1 December 2026. These are capability boundaries, not an AI-authorship detector.

## Metadata versus image watermarks

C2PA stores provenance in structured containers; removing that data does not remove pixel-based watermarks. Container-level edits can preserve the compressed image stream. JPEG uses APP11/JUMBF, PNG uses caBX, and WebP uses C2PA RIFF chunks. PixelClean recognizes those locations, including JPEG multipart instance groups. It retains unrelated APP11 groups.

Sources: [C2PA specification](https://spec.c2pa.org/specifications/specifications/2.1/specs/_attachments/C2PA_Specification.pdf), [RIFF embedding](https://spec.c2pa.org/specifications/specifications/1.3/specs/C2PA_Specification.html), [WebP container specification](https://developers.google.com/speed/webp/docs/riff_container).

## C2PA validation

The maintained [Content Authenticity Initiative c2pa-web SDK](https://github.com/contentauth/c2pa-js/tree/main/packages/c2pa-web) runs its Wasm reader locally. PixelClean bundles the binary with the site and disables remote manifests, OCSP fetching and online trust resolution. An SDK valid state means local integrity checks passed, **not** that the signer is trusted. An invalid state is reported explicitly. SDK errors are unverified, never “no credentials.” Removal is separately checked by rescanning the processed container.

Original validation is retained in the downloaded report. External manifest references can remain if XMP removal is disabled. External copies, sidecars, server records, unknown metadata locations and platform labels are outside this tool's scope. The SDK is only invoked when a supported embedded C2PA container is found. This avoids fetching external provenance and does not test for all possible detached manifest references.

## SynthID and other invisible watermarks

[Google's official SynthID documentation](https://deepmind.google/models/synthid/) describes image watermarking and an external detection service. It does not provide a validated browser-local image detector with public weights/keys that satisfies this application's constraints. The public [SynthID Text repository](https://github.com/google-deepmind/synthid-text) is for text, not image detection. PixelClean does not send images to a detector or infer SynthID from EXIF, software names or statistical noise. Its status is **Unsupported**, never “not detected.”

Reviewed open-source removal research:

- [WatermarkAttacker](https://github.com/XuandongZhao/WatermarkAttacker), NeurIPS 2024: generative regeneration and compression attacks. The algorithms change pixels and require model/runtime resources beyond simple metadata processing.
- [WAVES](https://wavesbench.github.io/), ICML 2024: independent evaluation across geometric, photometric, compression, diffusion and adversarial attacks. The benchmark explicitly measures the quality-versus-detection tradeoff, not exact preservation.

Neither provides a universally reliable removal method that leaves every pixel unchanged, nor independent validation against every proprietary scheme. Accordingly, **no invisible watermark removal algorithm is enabled**. The application's original-image preservation requirement takes precedence. Removing a signal encoded in pixel values while preserving those values is incompatible with this requirement. Visual similarity scores alone would not satisfy it.

## Metadata implementation

[exifr](https://github.com/MikeKovarik/exifr) supplies bounded EXIF interpretation. The removal code is a small, auditable container parser because a reader library does not provide precision lossless rewriting of all three formats. It does not decode/re-encode image streams.

- JPEG: EXIF APP1, Adobe XMP/extended XMP APP1, Photoshop APP13 IPTC resource 0x0404, COM, recognized C2PA APP11 groups. Other Photoshop resources, ICC APP2, JFIF, Adobe colour transform markers, quantization tables and progressive scan bytes remain intact.
- PNG: eXIf, Adobe XMP iTXt/text keyword, raw IPTC profile text, other text chunks and caBX. IDAT, PLTE, tRNS, iCCP, gAMA, cHRM, sRGB and unknown chunks remain unchanged. PNG CRCs are checked before edits.
- WebP: EXIF, XMP and C2PA chunks. VP8X EXIF/XMP bits and the RIFF length are corrected. ICC, alpha, VP8 and VP8L payloads remain intact.
- GPS is a deliberately conservative container-removal option: complete EXIF and XMP are removed, except a minimal EXIF orientation field when necessary. GPS is not a surgical tag-only option. Location data in IPTC, plain text, filenames or unknown formats is not guaranteed erased.

Animated PNG and WebP files are analyzed but returned unchanged because full animation pixel verification is not implemented. Malformed files, trailing data, ambiguous structures and unsupported signatures fail closed. A maximum of 40 megapixels, 50 MiB per file, 200 MiB per batch and 10 queued images bounds resource use. Jobs run sequentially in isolated background workers; ten uploads do not allocate ten full decoded image pairs at once.

## Verification scope

Every downloadable processed image passes a full browser-decoded sRGB 8-bit RGBA comparison at original displayed dimensions. The files themselves are never written through canvas. Hidden RGB in fully transparent pixels, HDR and 16-bit precision cannot be fully audited by this canvas comparison; preservation relies additionally on retaining the original encoded pixel and colour-profile bytes. There is no PSNR/SSIM substitute or invented “100% quality” score. A mismatch, unavailable decoder, error or timeout withholds processed output and retains the source.

## Deployment

The application is a static Vite build suitable for [Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/react/). No API, backend, login, database, analytics, remote font or paid service is required. CSP permits only same-origin application assets and blob image/worker URLs. End users still contact the static host to load the application; photographs are processed locally and are not sent with those requests.
