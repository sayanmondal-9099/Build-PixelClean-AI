import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("tests/fixtures", { recursive: true });
const width = 97,
  height = 61;
const data = Buffer.alloc(width * height * 4);
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    let p = (y * width + x) * 4;
    data[p] = x * 2;
    data[p + 1] = y * 4;
    data[p + 2] = (x + y) % 256;
    data[p + 3] = (x + y) % 5 === 0 ? 96 : 255;
  }
for (const fmt of ["png", "jpeg", "webp"]) {
  const base = sharp(data, { raw: { width, height, channels: 4 } })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Artist: "PixelClean Test Artist", Copyright: "Test only" },
      IFD2: {
        GPSLatitudeRef: "N",
        GPSLatitude: "51/1 30/1 0/1",
        GPSLongitudeRef: "W",
        GPSLongitude: "0/1 7/1 0/1",
      },
    });
  await base
    .toFormat(fmt, fmt === "jpeg" ? { progressive: true } : {})
    .toFile(`tests/fixtures/profile-rotation.${fmt}`);
  await sharp(data, { raw: { width, height, channels: 4 } })
    .toFormat(fmt)
    .toFile(`tests/fixtures/plain.${fmt}`);
}
await writeFile("tests/fixtures/not-an-image.png", "<script>alert(1)</script>");
console.log("Generated local image fixtures.");
