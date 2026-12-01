import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import sharp from "sharp";
import { clean, parse } from "../../src/lib/container";
import { defaults } from "../../src/lib/types";
const fixtures = "tests/fixtures/";
test("ten-image batch: real workers, exact pixels, downloads, ZIP, reports and no external requests", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      !r.url().startsWith("http://127.0.0.1:4173/")
    )
      external.push(r.url());
  });
  await page.goto("/");
  const files = await Promise.all(
    Array.from({ length: 10 }, async (_, i) => {
      const ext = ["png", "jpeg", "webp"][i % 3];
      return {
        name: `photo-${i}.${ext}`,
        mimeType: `image/${ext}`,
        buffer: await readFile(`${fixtures}profile-rotation.${ext}`),
      };
    }),
  );
  await page.getByLabel("Upload images").setInputFiles(files);
  await expect(
    page.getByText("10 images scanned", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove metadata", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download all (10)", exact: true }),
  ).toBeEnabled({ timeout: 60000 });
  await expect(
    page.getByText("Pixel equality verified", { exact: false }),
  ).toHaveCount(10);
  const cards = page.locator("article");
  await cards.first().getByRole("button", { name: "Analysis" }).click();
  await expect(
    cards.first().getByText("Equal — 0 changed RGBA pixels"),
  ).toBeVisible();
  await expect(
    cards.first().getByText("Unsupported — no validated local image detector"),
  ).toBeVisible();
  await cards
    .first()
    .getByRole("button", { name: "After", exact: true })
    .click();
  await expect(
    cards.first().getByAltText("Processed photo-0.png"),
  ).toBeVisible();
  const one = page.waitForEvent("download");
  await cards
    .first()
    .getByRole("button", { name: "Download photo-0.png", exact: true })
    .click();
  const single = await one;
  const oneBytes = await readFile((await single.path())!);
  expect(
    oneBytes.equals(
      Buffer.from(clean(new Uint8Array(files[0].buffer), defaults).output),
    ),
  ).toBe(true);
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download all (10)" }).click();
  const archive = await dl;
  const zip = await JSZip.loadAsync(await readFile((await archive.path())!));
  expect(Object.keys(zip.files)).toHaveLength(11);
  const report = JSON.parse(
    await zip.file("analysis-reports.json")!.async("string"),
  );
  expect(report).toHaveLength(10);
  expect(
    report.every(
      (r: { report: { metadata: object } }) =>
        Object.keys(r.report.metadata).length === 0,
    ),
  ).toBe(true);
  expect(
    report.every(
      (r: { report: { changedPixels: number } }) =>
        r.report.changedPixels === 0,
    ),
  ).toBe(true);
  for (let i = 0; i < 10; i++) {
    const ext = ["png", "jpg", "webp"][i % 3];
    const out = await zip
      .file(`${i + 1}-photo-${i}-clean.${ext}`)!
      .async("uint8array");
    const original = await sharp(files[i].buffer).rotate().raw().toBuffer();
    const decoded = await sharp(out).rotate().raw().toBuffer();
    expect(decoded.equals(original)).toBe(true);
  }
  expect(external).toEqual([]);
});
test("batch limits, invalid file signature and clear action", async ({
  page,
}) => {
  await page.goto("/");
  const buffer = await readFile(fixtures + "plain.png");
  await page
    .getByLabel("Upload images")
    .setInputFiles(
      Array.from({ length: 11 }, (_, i) => ({
        name: `${i}.png`,
        mimeType: "image/png",
        buffer,
      })),
    );
  await expect(page.getByRole("alert")).toContainText("up to 10");
  await expect(page.locator("article")).toHaveCount(0);
  await page
    .getByLabel("Upload images")
    .setInputFiles(fixtures + "not-an-image.png");
  await expect(
    page.getByText("Unsupported file signature.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove metadata", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download all", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.locator("article")).toHaveCount(0);
});
test("official signed C2PA fixture is locally inspected and metadata removed", async ({
  page,
}) => {
  await page.goto("/");
  const requests: string[] = [];
  page.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      !r.url().startsWith("http://127.0.0.1:4173/")
    )
      requests.push(r.url());
  });
  await page
    .getByLabel("Upload images")
    .setInputFiles(fixtures + "c2pa-official.jpg");
  await expect(page.getByText("1 image scanned", { exact: true })).toBeVisible({
    timeout: 60000,
  });
  await page.getByRole("button", { name: "Analysis", exact: true }).click();
  const card = page.locator("article");
  await expect(card.locator(".report")).toContainText("C2PA");
  await expect(card.locator(".report")).not.toContainText(
    "local validation failed",
  );
  await expect(card.locator(".report")).toContainText(
    /Verified integrity|Invalid — local/,
  );
  await page
    .getByRole("button", { name: "Remove metadata", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download all (1)", exact: true }),
  ).toBeEnabled({ timeout: 60000 });
  await expect(card.locator(".report")).toContainText(
    "Removed — supported embedded containers absent",
  );
  const pending = page.waitForEvent("download");
  await card
    .getByRole("button", { name: "Download c2pa-official.jpg", exact: true })
    .click();
  const output = await readFile((await (await pending).path())!);
  expect(parse(output).entries.some((e) => e.kind === "C2PA")).toBe(false);
  expect(requests).toEqual([]);
});
test("mobile layout and persistent dark theme", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: `test-results/mobile-${test.info().project.name}.png`,
    fullPage: true,
    animations: "disabled",
  });
});
test("security headers block external requests and metadata renders as text", async ({
  page,
}) => {
  const response = await page.goto("/");
  expect(response!.headers()["content-security-policy"]).toContain(
    "connect-src 'self'",
  );
  expect(response!.headers()["x-content-type-options"]).toBe("nosniff");
  const blocked = await page.evaluate(async () => {
    try {
      await fetch("https://example.com/should-not-leave-browser");
      return false;
    } catch {
      return true;
    }
  });
  expect(blocked).toBe(true);
  const { pngChunk, concat } = await import("../../src/lib/container");
  const data = new Uint8Array(await readFile(fixtures + "plain.png"));
  const text = new TextEncoder().encode(
    "Comment\0<script>window.pwned=true</script>",
  );
  const buffer = Buffer.from(
    concat([data.subarray(0, 33), pngChunk("tEXt", text), data.subarray(33)]),
  );
  await page
    .getByLabel("Upload images")
    .setInputFiles({ name: "hostile.png", mimeType: "image/png", buffer });
  await expect(
    page.getByText("1 image scanned", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove metadata", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Download all (1)" }),
  ).toBeEnabled();
  expect(await page.evaluate(() => Object.hasOwn(window, "pwned"))).toBe(false);
});
test("unsupported animation retains original without claiming removal", async ({
  page,
}) => {
  const { pngChunk, concat } = await import("../../src/lib/container");
  const source = new Uint8Array(await readFile(fixtures + "plain.png"));
  const actl = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]);
  const fctl = new Uint8Array(26);
  const v = new DataView(fctl.buffer);
  v.setUint32(4, 97);
  v.setUint32(8, 61);
  fctl[21] = 1;
  fctl[23] = 10;
  const buffer = Buffer.from(
    concat([
      source.subarray(0, 33),
      pngChunk("acTL", actl),
      pngChunk("fcTL", fctl),
      source.subarray(33),
    ]),
  );
  await page.goto("/");
  await page
    .getByLabel("Upload images")
    .setInputFiles({ name: "animation.png", mimeType: "image/png", buffer });
  await expect(
    page.getByText("1 image scanned", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove metadata", exact: true })
    .click();
  await expect(
    page.getByText("Original retained", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Analysis", exact: true }).click();
  await expect(page.locator(".report")).toContainText(
    "all-frame pixel verification is not supported",
  );
  await expect(
    page.getByRole("button", { name: "Download all", exact: true }),
  ).toBeDisabled();
});
