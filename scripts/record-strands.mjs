// Record a real drag on the reversed example. The clip contains only the two helices.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = (name) => path.join(root, "outputs", name);
const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const browser = await chromium.launch(
  process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: "chrome" },
);
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 840 },
    deviceScaleFactor: 1.5,
    reducedMotion: "reduce",
  });
  await page.goto(
    pathToFileURL(file("Comparative-Chromosome-Atlas.html")).href + "#strands",
  );
  const element = page.locator(".strand-canvas");
  await element.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const box = await element.boundingBox();
  const target = page.locator(".strand-object").first();
  const body = await target.boundingBox(),
    x = body.x + body.width / 2,
    y = body.y + body.height / 2;
  const scale = Math.min(box.width * 0.135, box.height * 0.089, 110);
  const clip = {
    x: Math.floor(box.width / 2 - 4.35 * scale),
    y: 0,
    width: Math.ceil(8.7 * scale),
    height: box.height,
  };
  await page.screenshot({ path: file("Linked-strands-desktop.png") });
  await page.mouse.move(x, y - 3 * scale * 0.34);
  assert.ok(await page.locator("#strand-info").isVisible());
  assert.doesNotMatch(await page.locator("#strand-index").innerText(), /^61 /);
  await page.screenshot({ path: file("Linked-strands-inspect.png") });
  await page.mouse.move(0, 0);
  // Hide only the interface during capture. Record the normal drag handlers and mesh.
  const filmStyle = await page.addStyleTag({
    content: ".strand-dock,.strand-info { visibility: hidden }",
  });
  const fps = 24,
    seconds = 7;
  encoder = spawn(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-vf",
      "scale=900:-2:flags=lanczos",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "18",
      "-movflags",
      "+faststart",
      "-an",
      file("Linked-strands.mp4"),
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  await page.mouse.move(x, y);
  await page.mouse.down();
  const half = (fps * seconds) / 2;
  for (let f = 0; f < fps * seconds; f++) {
    if (f === half) {
      await page.mouse.up();
      await page.mouse.move(x, y);
      await page.mouse.down();
    }
    const progress = (f % half) / (half - 1);
    const travel = (1 - Math.cos(2 * Math.PI * progress)) / 2;
    await page.mouse.move(
      x + (f < half ? 135 * travel : 0),
      y + (f >= half ? 113 * travel : 0),
    );
    if (f === half + Math.floor(half / 2))
      assert.ok(Number(await page.locator("#strand-offset").inputValue()) < 60);
    const bytes = await page.screenshot({ clip });
    if (!encoder.stdin.write(bytes)) await once(encoder.stdin, "drain");
  }
  await page.mouse.up();
  encoder.stdin.end();
  assert.equal((await done)[0], 0);
  execFileSync(ffmpeg, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    file("Linked-strands.mp4"),
    "-vf",
    "fps=15,scale=520:-2:flags=lanczos",
    "-c:v",
    "libwebp_anim",
    "-q:v",
    "75",
    "-loop",
    "0",
    file("Linked-strands.webp"),
  ]);
  await filmStyle.evaluate((node) => node.remove());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.mouse.move(0, 0);
  await page.locator("#strand-open").evaluate((b) => b.blur());
  await page.screenshot({ path: file("Linked-strands-mobile.png") });
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}
