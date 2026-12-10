import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const output = (name) =>
  fileURLToPath(new URL(`../outputs/${name}`, import.meta.url));
const ffmpeg = process.env.FFMPEG || "ffmpeg";
const movie = output("DNA-Atlas-preview.mp4");
const fps = 24;
const seconds = 8;
const browser = await chromium.launch(
  process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: "chrome" },
);
const transcode = (args, options = {}) =>
  execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...args], options);
const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2;

let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 540 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  await page.goto(new URL("../outputs/Linked-DNA-strands.html", import.meta.url).href);
  const stage = page.locator(".strand-stage");
  const position = page.locator("#strand-offset");
  const picker = page.locator("#strand-open");
  const representation = (name) => page.getByRole("radio", { name, exact: true });

  await picker.click();
  await page.getByRole("radio", { name: "Compare 4 species" }).check();
  for (const [slot, species] of [
    ["species", "zebrafish"],
    ["third", "chicken"],
    ["fourth", "frog"],
  ]) {
    await page.locator(`#strand-${slot}`).click();
    await page.locator(`[data-animal="${species}"]`).click();
  }
  await page.selectOption("#strand-chrom", "3");
  assert.equal(await page.locator("#strand-summary").innerText(), "87/121 positions match in all");
  await representation("Atoms").check();
  await page.locator("#strand-done").click();
  await page.mouse.move(0, 0);
  await page.addStyleTag({ content: `
    .strand-dock { opacity: 0 !important }
    .strand-info, .strand-identities, .strand-tags { visibility: hidden !important }
    .strand-alignment { display: none !important }
    .strand-stage::after { display: none !important }
  ` });
  assert.deepEqual(
    await page.locator(".strand-canvas").evaluate((canvas) => {
      const gl = canvas.getContext("webgl");
      return [gl?.drawingBufferWidth, gl?.drawingBufferHeight];
    }),
    [1920, 1080],
  );
  const firstFrame = await page.screenshot({ type: "png" });
  const target = page.locator(".strand-object").first();
  const bounds = await target.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const initialPosition = await position.inputValue();
  const rotateFrom = 12, rotateTo = 60, scrollFrom = 69, scrollTo = 126;
  const focusAt = 137;

  encoder = spawn(ffmpeg, [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "image2pipe", "-framerate", String(fps), "-i", "pipe:0",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv",
    "-c:v", "libx264", "-preset", "slow", "-pix_fmt", "yuv420p", "-crf", "22",
    "-colorspace", "bt709", "-color_primaries", "bt709",
    "-color_trc", "iec61966-2-1", "-color_range", "tv",
    "-movflags", "+faststart", "-an", movie,
  ], { stdio: ["pipe", "ignore", "inherit"] });
  const finished = once(encoder, "close");

  for (let frame = 0; frame < fps * seconds; frame++) {
    if (frame === rotateFrom || frame === scrollFrom) {
      await page.mouse.move(x, y);
      await page.mouse.down();
    }

    if (frame >= rotateFrom && frame < rotateTo) {
      const travel = ease((frame - rotateFrom + 1) / (rotateTo - rotateFrom));
      await page.mouse.move(x + 115 * travel, y);
    } else if (frame === rotateTo) {
      await page.mouse.up();
      assert.equal(await position.inputValue(), initialPosition);
      // Match cut between representations at the same camera and column.
      await picker.click();
      await representation("Spiral").check();
      await page.locator("#strand-done").click();
      await page.mouse.move(0, 0);
      assert.equal(await stage.getAttribute("data-representation"), "spiral");
      assert.equal(await position.inputValue(), initialPosition);
    } else if (frame >= scrollFrom && frame < scrollTo) {
      const travel = ease((frame - scrollFrom + 1) / (scrollTo - scrollFrom));
      await page.mouse.move(x, y + 97 * travel);
    } else if (frame === scrollTo) {
      await page.mouse.up();
      assert.ok(Number(await position.inputValue()) < Number(initialPosition));
      await page.mouse.move(0, 0);
    } else if (frame === focusAt) {
      await picker.click();
      await page.locator("#strand-picker-difference").click();
      await page.mouse.move(0, 0);
      assert.equal(await page.locator("#strand-agreement").textContent(), "Different bases");
      assert.equal(await page.locator(".strand-location:not([hidden]) .current").count(), 4);
    }

    const bytes = frame === 0 ? firstFrame : await page.screenshot({ type: "png" });
    if (!encoder.stdin.write(bytes)) await once(encoder.stdin, "drain");
  }
  encoder.stdin.end();
  assert.equal((await finished)[0], 0);

  transcode([
    "-f", "image2pipe", "-i", "pipe:0",
    "-frames:v", "1", "-vf", "scale=1120:-2:flags=lanczos", "-c:v", "libwebp", "-q:v", "89",
    output("DNA-Atlas-thumbnail.webp"),
  ], { input: firstFrame });
  transcode([
    "-i", movie, "-vf", "fps=12,scale=720:-2:flags=lanczos",
    "-c:v", "libwebp_anim", "-q:v", "65", "-loop", "0",
    output("DNA-Atlas-preview.webp"),
  ]);
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}
