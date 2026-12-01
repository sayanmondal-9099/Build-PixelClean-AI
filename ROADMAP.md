# Development roadmap

These are proposals for future contributions, not implemented capabilities or delivery promises.

## Quality and format coverage

- Extend regression fixtures to more real-world progressive JPEG, Photoshop resource and high-bit-depth PNG variants.
- Add independently verified all-frame comparisons before enabling animated PNG/WebP cleanup.
- Investigate selective GPS rewriting while preserving unrelated EXIF fields and orientation.
- Expand malformed-container fuzzing and large-image memory tests.

## Verification and usability

- Add Firefox and real mobile-device coverage.
- Improve metadata category reporting without displaying untrusted metadata as executable content.
- Consider locally bundled trust anchors with clear freshness/identity limitations; no silent network retrieval.
- Improve report export controls and document the privacy implications of retaining original metadata in individual reports.

## Invisible watermarks

Only consider a local detector when usable public code/model artifacts and independent validation exist. A detector must report its actual supported schemes and error rates. No removal technique is eligible if it violates the image-quality requirements. No roadmap item promises SynthID removal or avoidance of platform AI labels.
