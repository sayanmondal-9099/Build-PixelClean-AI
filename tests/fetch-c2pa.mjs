import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const url =
  "https://raw.githubusercontent.com/contentauth/c2pa-rs/main/sdk/tests/fixtures/C.jpg";
const response = await fetch(url);
if (!response.ok)
  throw new Error(`Fixture download failed: ${response.status}`);
const data = Buffer.from(await response.arrayBuffer());
const expected =
  "a2d14755db55de67a47c04090340d8266e892367be4104a45626d7a6fa6e9ffd";
if (createHash("sha256").update(data).digest("hex") !== expected)
  throw new Error(
    "Official fixture changed; review upstream before updating the expected checksum.",
  );
await mkdir("tests/fixtures", { recursive: true });
await writeFile("tests/fixtures/c2pa-official.jpg", data);
console.log(
  "Official C2PA fixture SHA-256:",
  createHash("sha256").update(data).digest("hex"),
);
