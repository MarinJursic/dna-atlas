// Record real clicks in the published interface, with the RPE65 example as the starting point.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = (name) => path.join(root, name);
const read = async (name) => JSON.parse(await fs.readFile(file(name), "utf8"));
const timeline = await read("work/walkthrough-voice/timeline.json");
const [question, model, published, details] = timeline;
assert.deepEqual(
  timeline.map((c) => c.scene),
  ["question", "model", "published", "details"],
);
const example = await read("data/sight.json");
const query = (await read("data/predictions.json")).find(
  (q) => q.id === example.block,
);
const record = (await read("data/transfer.json")).blocks.find(
  (r) => r.id === query.id,
);
assert.equal(query.learned, query.id);
assert.equal(query.pool, 5);
assert.equal(record.strand, "-");
const rate = 24;
const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const movie = file("outputs/Atlas-walkthrough.mp4");
const captions = file("outputs/Atlas-walkthrough.vtt");
const stamp = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23);
await fs.writeFile(
  captions,
  "WEBVTT\n\n" +
    timeline
      .map((c) => stamp(c.start) + " --> " + stamp(c.end) + "\n" + c.text)
      .join("\n\n") +
    "\n",
);
const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser, encoder;
try {
  const [chunk] = await once(server.stdout, "data");
  const url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "chrome" },
  );
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  await page.goto(url + "/#sight");
  await page.locator("#sight-match").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("#sight-film")
    .evaluate((v) =>
      v.readyState
        ? undefined
        : new Promise((resolve) =>
            v.addEventListener("loadedmetadata", resolve, { once: true }),
          ),
    );
  await page.clock.install({ time: new Date("2025-01-01T10:00:00Z") });
  await page.clock.pauseAt(new Date("2025-01-01T10:00:01Z"));
  // Screenshots omit the OS pointer. Draw it at real pointer events, outside the app.
  await page.evaluate(() => {
    const node = document.createElement("div");
    node.id = "recorded-pointer";
    node.style.cssText =
      "position:fixed;left:0;top:0;width:38px;height:40px;pointer-events:none;z-index:2147483647;transform:translate(-80px,-80px)";
    node.innerHTML =
      '<svg width="38" height="40" viewBox="0 0 38 40" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="#bc583c" stroke-width="2.5" opacity="0"/><path d="M8 8 L9 28 L14 23 L18 31 L22 29 L18 21 L25 20 Z" fill="#242922" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(node);
    document.addEventListener("pointermove", (e) => {
      node.style.transform =
        "translate(" + (e.clientX - 8) + "px," + (e.clientY - 8) + "px)";
    });
    document.addEventListener("pointerdown", () => {
      const ring = node.querySelector("circle");
      ring.setAttribute("opacity", "1");
      ring.setAttribute("r", "13");
      setTimeout(() => ring.setAttribute("opacity", "0"), 320);
    });
  });
  const point = async (selector, fx = 0.5, fy = 0.5) => {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box, selector + " is visible");
    return [box.x + fx * box.width, box.y + fy * box.height];
  };
  let pointer = await point("#sight-film", 0.6, 0.53);
  await page.mouse.move(...pointer);
  const xStart = Math.round(details.start * rate);
  const easeZoom = `min(1,max(0,(on-${xStart + rate * 2})/${rate * 1.1}))`;
  const z = `1+.68*(${easeZoom})*(${easeZoom})*(3-2*(${easeZoom}))`;
  const zoom = `zoompan=z='${z}':x='(iw-iw/zoom)*.04':y='(ih-ih/zoom)*.98':d=1:s=1280x800:fps=${rate}`;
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
      "-i",
      "pipe:0",
      "-i",
      file("work/walkthrough-voice/narration.wav"),
      "-i",
      captions,
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-map",
      "2:s",
      "-vf",
      zoom,
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "19",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-c:s",
      "mov_text",
      "-metadata:s:s:0",
      "language=eng",
      "-disposition:s:0",
      "0",
      "-movflags",
      "+faststart",
      movie,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  let frame = 0;
  async function capture() {
    const now = Math.round((1000 * frame) / rate);
    await page.clock.runFor(Math.round((1000 * (frame + 1)) / rate) - now);
    const jpeg = await page.screenshot({ type: "jpeg", quality: 86 });
    if (!encoder.stdin.write(jpeg)) await once(encoder.stdin, "drain");
    frame++;
  }
  async function hold(t) {
    while (frame < Math.round(t * rate)) await capture();
  }
  async function move(target, t) {
    const from = pointer,
      start = frame,
      end = Math.round(t * rate);
    while (frame < end) {
      const f = (frame - start + 1) / (end - start),
        e = f * f * (3 - 2 * f);
      pointer = from.map((v, i) => v + (target[i] - v) * e);
      await page.mouse.move(...pointer);
      await capture();
    }
  }
  async function click(selector) {
    const at = await point(selector);
    assert.ok(
      Math.hypot(at[0] - pointer[0], at[1] - pointer[1]) < 2,
      selector + " is under pointer",
    );
    await page.mouse.click(...at);
  }
  // Start directly on the real gene example. Follow its link into the corresponding held-out query.
  await hold(question.start + 1);
  await move(
    await point(".sight-copy p:first-of-type strong"),
    question.start + 2.2,
  );
  await hold(model.start - 1);
  await move(await point("#sight-match"), model.start + 0.18);
  await click("#sight-match");
  await page.locator(".fiber.active").waitFor();
  assert.equal(await page.inputValue("#match-query"), example.block);
  await move(await point("#mode-model"), model.start + 1.55);
  await click("#mode-model");
  assert.equal(
    await page.locator("#mode-model").getAttribute("aria-pressed"),
    "true",
  );
  await hold(model.start + 2.7);
  const midpoint = await page
    .locator(".fiber.active .fiber-hit")
    .evaluate((p) => {
      const point = p
        .getPointAtLength(p.getTotalLength() * 0.51)
        .matrixTransform(p.getScreenCTM());
      return [point.x, point.y];
    });
  await move(midpoint, model.start + 4.4);
  await hold(published.start + 1.95);
  await move(await point("#mode-published"), published.start + 3.15);
  await click("#mode-published");
  assert.equal(
    await page.locator("#mode-published").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.locator("#match-outcome").innerText(),
    "Same partner",
  );
  await hold(details.start - 0.96);
  await move(await point("#inspect-match"), details.start + 0.28);
  await click("#inspect-match");
  await page.locator("#match-sheet").waitFor();
  assert.match(await page.locator("#match-data").innerText(), /1 of 5/);
  const lines = await page.locator("#match-data dd").allInnerTexts();
  assert.equal(lines[1], lines[2]);
  assert.equal(lines[3], "Reverse");
  await move(
    await point("#match-data dd:nth-of-type(3)", 0.87, 0.56),
    details.start + 2,
  );
  await hold(details.end);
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
      movie,
      "-map",
      "0:v:0",
      "-vf",
      "fps=8,scale=800:-2:flags=lanczos",
      "-c:v",
      "libwebp_anim",
      "-q:v",
      "80",
      "-compression_level",
      "5",
      "-loop",
      "0",
      "-an",
      file("outputs/Atlas-walkthrough.webp"),
    ],
    { stdio: "inherit" },
  );
  console.log(
    `Captured ${frame} real viewer frames at ${rate} fps. Confirmed ${query.id}, both target coordinates and the reverse strand.`,
  );
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  server.kill();
}
