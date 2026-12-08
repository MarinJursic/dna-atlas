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
  const x = box.x + box.width * 0.255,
    y = box.y + box.height / 2;
  const radius = Math.min(box.width * 0.102, box.height * 0.128, 77);
  const left = Math.floor(x - radius - 6),
    right = Math.ceil(box.x + box.width * 0.745 + radius + 6);
  const clip = {
    x: left,
    y: Math.ceil(box.y),
    width: right - left,
    height: Math.floor(box.height) - 1,
  };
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
  const checkpoints = [
    [0, 0],
    [0.5, 0],
    [2.25, 85],
    [3, 85],
    [4.8, -65],
    [5.3, -65],
    [6.67, 0],
    [7, 0],
  ];
  for (let f = 0; f < fps * seconds; f++) {
    const t = f / fps,
      end = checkpoints.findIndex(([time]) => time > t);
    const [t0, d0] = checkpoints[end - 1],
      [t1, d1] = checkpoints[end];
    const p = (t - t0) / (t1 - t0),
      dy = d0 + (d1 - d0) * p * p * (3 - 2 * p);
    await page.mouse.move(x, y + dy);
    if (f === Math.floor(2.6 * fps)) {
      assert.ok(Number(await page.locator("#strand-offset").inputValue()) < 60);
      await page.screenshot({ path: file("Linked-strands-desktop.png") });
    }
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
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#strand-offset").press("ArrowLeft");
  await page.screenshot({ path: file("Linked-strands-mobile.png") });
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}
