# Contributing to PixelClean AI

Pull requests and feature proposals are welcome. Discuss large changes in an issue before implementation. Do not include private photographs, GPS coordinates, credentials or original image-analysis reports in public discussions.

## Development

Use a patched Node.js 24 release, then:

```sh
npm ci
npm run fixtures
npm run fixtures:c2pa
npm run dev
```

The C2PA fixture command downloads a public upstream sample and verifies its checksum. Never substitute a personal photo in a committed fixture.

## Before a pull request

```sh
npm run check
npx playwright install chromium webkit
npm run test:integration
npm audit --audit-level=moderate
```

Use a focused branch and a conventional commit such as `fix: preserve WebP metadata flags`. Explain the problem, resulting behavior and checks performed. Include regression coverage for changed binary parsing or privacy behavior. Describe browser limitations honestly. CI reproduces these checks with synthetic/public fixtures; generated test reports and images must not be uploaded as public artifacts.

## Non-negotiable product requirements

- Process photographs locally. Do not add telemetry, external image uploads, paid APIs, accounts or backend dependencies.
- Preserve original files, image streams, profiles and transparency. A failed pixel comparison must withhold processed output.
- Never equate absent metadata with human authorship or a missing invisible watermark.
- New detectors require published technical evidence, a suitable open-source license and independent validation. Unsupported is a valid result.
- Keep per-image errors, keyboard controls, responsive layouts and light/dark themes usable.
- Keep generated development reports in ignored local paths. `.gitignore` prevents accidental staging; it is not encryption or access control. Never force-add private files.

Public capability documentation belongs in `docs/RESEARCH.md`. Private execution evidence belongs in `private-reports/` or the ignored report paths listed in `.gitignore`.
