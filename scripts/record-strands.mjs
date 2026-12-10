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
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 3,
    reducedMotion: "reduce",
  });
  await page.goto(pathToFileURL(file("Linked-DNA-strands.html")).href);
  const element = page.locator(".strand-canvas");
  await element.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const box = await element.boundingBox();
  const target = page.locator(".strand-object").first();
  const body = await target.boundingBox(),
    x = body.x + body.width / 2,
    y = body.y + body.height / 2;
  // At this viewport and DPR, each captured pixel comes from the WebGL buffer.
  assert.deepEqual(
    await element.evaluate((canvas) => {
      const gl = canvas.getContext("webgl");
      return [gl?.drawingBufferWidth, gl?.drawingBufferHeight];
    }),
    [3840, 2160],
  );
  await page.screenshot({ path: file("Linked-strands-desktop.png") });
  await page.click("#strand-open");
  await page.click("#strand-species");
  await page.screenshot({ path: file("Linked-strands-picker.png") });
  await page.click("#strand-species");
  await page.getByRole("radio", { name: "Atoms", exact: true }).check();
  await page.click("#strand-done");
  await page.mouse.move(0, 0);
  await page.screenshot({ path: file("Linked-strands-atoms.png") });
  await page.click("#strand-open");
  await page.getByRole("radio", { name: "Spiral", exact: true }).check();
  await page.click("#strand-picker-difference");
  await page.mouse.move(0, 0);
  assert.equal(await page.locator("#strand-index").innerText(), "29 / 121");
  assert.equal(
    await page.locator("#strand-agreement").innerText(),
    "Different bases",
  );
  await page.screenshot({ path: file("Linked-strands-inspect.png") });
  await page.reload();
  await target.waitFor();
  await page.mouse.move(0, 0);
  // Find an exposed base via the public hover interaction. Different camera
  // projections can put a backbone in front of a ring at the same address.
  let hoverPoint;
  for (const dy of [-0.17, -0.12, -0.08, 0]) {
    for (const dx of [-0.21, 0, 0.18, -0.34, 0.34]) {
      const px = x + body.width * dx,
        py = y + box.height * dy;
      await page.mouse.move(px, py);
      if (
        (await page.locator("#strand-info").isVisible()) &&
        /^Human · (Adenine|Cytosine|Guanine|Thymine)$/.test(
          await page.locator("#strand-component").innerText(),
        )
      ) {
        hoverPoint = [px, py];
        break;
      }
    }
    if (hoverPoint) break;
  }
  assert.ok(hoverPoint, "the demo must inspect a visible human base");
  await page.screenshot({ path: file("Linked-strands-focus.png") });
  await page.mouse.move(0, 0);
  // Hide only the interface during capture. Record the normal drag handlers and mesh.
  const filmStyle = await page.addStyleTag({
    content:
      ".strand-dock { opacity: 0 !important } .strand-info,.strand-identities,.strand-tags { visibility: hidden } .strand-alignment { display: none !important }",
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
      "scale=out_color_matrix=bt709:out_range=tv",
      "-c:v",
      "libx264",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "iec61966-2-1",
      "-color_range",
      "tv",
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
  const gestureFrames = Math.round(fps * 2.5);
  for (let f = 0; f < fps * seconds; f++) {
    if (f === gestureFrames) {
      await page.mouse.up();
      await page.mouse.move(x, y);
      await page.mouse.down();
    }
    if (f < 2 * gestureFrames) {
      const progress = (f % gestureFrames) / (gestureFrames - 1);
      const travel = (1 - Math.cos(2 * Math.PI * progress)) / 2;
      await page.mouse.move(
        x + (f < gestureFrames ? 135 * travel : 0),
        y + (f >= gestureFrames ? 113 * travel : 0),
      );
      if (f === gestureFrames + Math.floor(gestureFrames / 2))
        assert.ok(
          Number(await page.locator("#strand-offset").inputValue()) < 60,
        );
    } else if (f === 2 * gestureFrames) {
      await page.mouse.up();
      await page.click("#strand-open");
      await page.click("#strand-picker-difference");
      assert.equal(
        await page.locator("#strand-agreement").textContent(),
        "Different bases",
      );
    } else if (f === fps * seconds - 9) {
      await target.press("Escape");
      await page.mouse.move(0, 0);
    }
    const bytes = await page.screenshot({ type: "png" });
    if (!encoder.stdin.write(bytes)) await once(encoder.stdin, "drain");
  }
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
    "fps=15,scale=720:-2:flags=lanczos",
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
  await page.waitForFunction(
    () =>
      document.querySelector(".strand-canvas").width ===
      Math.round(390 * devicePixelRatio),
  );
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.screenshot({ path: file("Linked-strands-mobile.png") });
  await page.click("#strand-open");
  await page.getByRole("radio", { name: "Compare 4 species" }).check();
  for (const [slot, species] of [
    ["species", "zebrafish"],
    ["third", "chicken"],
    ["fourth", "frog"],
  ]) {
    await page.click(`#strand-${slot}`);
    await page.locator(`[data-animal="${species}"]`).click();
  }
  await page.selectOption("#strand-chrom", "3");
  await page.click("#strand-done");
  await page.mouse.move(0, 0);
  await page.locator("#strand-open").evaluate((button) => button.blur());
  await page.screenshot({ path: file("Linked-strands-four-mobile.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(
    () =>
      document
        .querySelectorAll(".strand-object:not([hidden])")[3]
        .getBoundingClientRect().left > 960,
  );
  await page.screenshot({ path: file("Linked-strands-four.png") });
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}
