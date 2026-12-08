// Capture the real focus view, advancing the browser clock once per output frame.
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = (name) => path.join(root, "outputs", name);
const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const rate = 24;
const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser, encoder;
try {
  const [chunk] = await once(server.stdout, "data");
  const url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const options = process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: "chrome" };
  browser = await chromium.launch({ ...options, headless: true });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  await page.goto(url);
  await page.locator(".fiber.active").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.install({ time: new Date("2025-01-01T10:00:00Z") });
  await page.clock.pauseAt(new Date("2025-01-01T10:00:01Z"));
  const focus = async () => {
    await page.click("#match-focus");
    assert.equal(await page.locator("body.match-focused").count(), 1);
    assert.equal(await page.locator(".match-figure text:visible").count(), 0);
    assert.equal(
      await page.locator(".match-studio :is(h1,select,p):visible").count(),
      0,
    );
  };
  await focus();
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
      String(rate),
      "-vcodec",
      "png",
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      file("Atlas-showcase.mp4"),
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  let time = 0;
  async function frames(n) {
    for (let i = 0; i < n; i++) {
      const dt =
        Math.round(((time + 1) * 1000) / rate) -
        Math.round((time * 1000) / rate);
      await page.clock.runFor(dt);
      time++;
      const png = await page.screenshot({
        clip: { x: 160, y: 24, width: 960, height: 672 },
      });
      if (!encoder.stdin.write(png)) await once(encoder.stdin, "drain");
    }
  }
  // Start with a correctly paired reverse interval. The published strand reveals the twist.
  await frames(24);
  await page.keyboard.press("Space");
  await frames(40);
  await page.keyboard.press("=");
  await frames(36);
  await page.keyboard.press("ArrowRight");
  await frames(30);
  await page.keyboard.press("-");
  await frames(30);
  // Cut directly to an observed error. The model swapped these two chr10 partners.
  await page.keyboard.press("Escape");
  await page.selectOption("#match-chrom", "10");
  await page.selectOption("#match-query", "TB0033");
  await page.click("#mode-model");
  await page.clock.runFor(750);
  await focus();
  assert.equal(
    await page.locator("#match-outcome").textContent(),
    "Different partners",
  );
  await frames(22);
  await page.keyboard.press("Space");
  await frames(35);
  await page.keyboard.press("ArrowRight");
  await frames(26);
  await page.keyboard.press("Space");
  await frames(38);
  // Return to the opening region so the README preview can loop cleanly.
  await page.keyboard.press("Escape");
  await page.selectOption("#match-chrom", "4");
  await page.selectOption("#match-query", "TB0010");
  await focus();
  await frames(7);
  encoder.stdin.end();
  const [code] = await done;
  assert.equal(code, 0);
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      file("Atlas-showcase.mp4"),
      "-vf",
      "fps=12,scale=640:-2:flags=lanczos",
      "-c:v",
      "libwebp_anim",
      "-q:v",
      "75",
      "-loop",
      "0",
      "-an",
      file("Atlas-preview.webp"),
    ],
    { stdio: "inherit" },
  );
  console.log(
    `Captured ${time} frames at ${rate} fps (${time / rate} seconds), with a silent MP4 and an animated README preview.`,
  );
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  server.kill();
}
