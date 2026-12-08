// Film the viewer’s real model/published transition for one fixed pair.
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = (name) => path.join(root, name);
const read = async (name) => JSON.parse(await fs.readFile(file(name), "utf8"));
const id = "TB0010";
const block = (await read("data/transfer.json")).blocks.find(
  (b) => b.id === id,
);
const query = (await read("data/predictions.json")).find((q) => q.id === id);
assert.equal(query.learned, id);
assert.equal(query.pool, 14);
assert.equal(block.strand, "-");
assert.deepEqual([block.chr, block.apeChr], [4, "3"]);
const fps = 30,
  seconds = 12;
const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const movie = file("outputs/Atlas-showcase.mp4");
const captions = file("outputs/Atlas-showcase.vtt");
await fs.writeFile(
  captions,
  `WEBVTT

00:00:00.000 --> 00:00:02.200
Start on the left, at the marked stretch
of human chromosome ${block.chr}.

00:00:02.200 --> 00:00:05.200
Follow the ribbon to the model’s pick
on bonobo chromosome ${block.apeChr}, on the right.

00:00:05.200 --> 00:00:08.300
The published map pairs the same two regions.

00:00:08.300 --> 00:00:12.000
The twist shows that their DNA runs in opposite directions.
`,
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
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
  });
  await page.goto(url + "/#matches");
  await page.locator(".fiber.active").waitFor();
  await page.selectOption("#match-species", block.species);
  await page.selectOption("#match-chrom", String(block.chr));
  await page.selectOption("#match-query", id);
  await page.click("#mode-model");
  await page.click("#match-focus");
  assert.equal(await page.locator(".match-figure text:visible").count(), 0);
  assert.equal(
    await page.locator("#match-outcome").textContent(),
    "Same partner",
  );
  await page.clock.install({ time: new Date("2025-01-01T10:00:00Z") });
  await page.clock.pauseAt(new Date("2025-01-01T10:00:01Z"));
  await page.clock.runFor(750);

  // The grey context is a copy of the plotted catalog. The film highlights one
  // correspondence, using path lengths and endpoints read from the live SVG.
  await page.evaluate(() => {
    const camera = document.querySelector(".match-camera");
    const links = camera.querySelector(".arc-links");
    const active = () => links.querySelector(".fiber.active");
    const background = links.cloneNode(true);
    background.removeAttribute("class");
    background.querySelector(".fiber.active").remove();
    background.setAttribute("opacity", ".63");
    camera.insertBefore(background, links);
    links.setAttribute("opacity", "0");
    const svgNS = "http://www.w3.org/2000/svg";
    function node(tag, parent, attrs = {}) {
      const item = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) item.setAttribute(k, v);
      parent.appendChild(item);
      return item;
    }
    const group = node("g", camera, { fill: "none" });
    const split = (d) => d.match(/M[^M]+/g);
    const rails = split(active().querySelector(".arc-block").getAttribute("d"));
    const terminal = [...active().querySelectorAll(".terminal")].map((c) => [
      c.cx.baseVal.value,
      c.cy.baseVal.value,
    ]);
    const rust = "#9c462e",
      pale = "#f8f7f2";
    const sourcePath = active().querySelector(".filaments").getAttribute("d");
    node("path", group, {
      d: sourcePath,
      stroke: rust,
      "stroke-width": 0.67,
      opacity: 0.23,
    });
    const pieces = split(sourcePath);
    const ink = node("g", group, {
      stroke: rust,
      "stroke-width": 0.93,
      "stroke-linecap": "round",
    });
    const paths = pieces.map((d) =>
      node("path", ink, { d, pathLength: 1, "stroke-dasharray": "1 1" }),
    );
    const bands = rails.map((d) =>
      node("path", group, { d, stroke: rust, "stroke-width": 7.5 }),
    );
    const dots = terminal.map(([cx, cy]) =>
      node("circle", group, {
        cx,
        cy,
        r: 3.2,
        fill: pale,
        stroke: rust,
        "stroke-width": 1.45,
      }),
    );
    const pulses = terminal.map(([cx, cy]) =>
      node("circle", group, { cx, cy, stroke: rust, "stroke-width": 1.1 }),
    );
    const trace = node("path", group, {
      stroke: "#77361f",
      "stroke-width": 1.5,
      pathLength: 1,
      "stroke-dasharray": "1 1",
    });
    const bead = node("circle", group, {
      r: 3.25,
      fill: rust,
      stroke: pale,
      "stroke-width": 1.2,
    });
    const ease = (x) => {
      const t = Math.max(0, Math.min(1, x));
      return t * t * (3 - 2 * t);
    };
    const phase = (t, a, b) => ease((t - a) / (b - a));
    function pulse(i, t, start, duration) {
      const k = (t - start) / duration,
        el = pulses[i];
      el.setAttribute("r", 4 + 10 * ease(k));
      el.setAttribute(
        "opacity",
        k >= 0 && k <= 1 ? Math.sin(Math.PI * k) * 0.78 : 0,
      );
    }
    window.paintRibbon = (t) => {
      const d = split(active().querySelector(".filaments").getAttribute("d"));
      if (d.length !== paths.length)
        throw Error("The number of selected ribbon paths changed.");
      const clear = 1 - phase(t, 10.45, 11.86);
      ink.setAttribute("opacity", clear * 0.94);
      paths.forEach((p, i) => {
        const offset = 0.19 * Math.sin((Math.PI * i) / (paths.length - 1));
        p.setAttribute("d", d[i]);
        p.setAttribute(
          "stroke-dashoffset",
          1 - phase(t, 1.05 + offset, 3.8 + offset),
        );
      });
      const arrival = phase(t, 3.25, 4.0) * clear;
      bands[1].setAttribute("opacity", 0.21 + 0.79 * arrival);
      dots[1].setAttribute("opacity", 0.26 + 0.74 * arrival);
      pulse(0, t, 0.1, 1.34);
      pulse(1, t, 3.73, 1.28);
      // Trace a single outer filament after the published strand has settled.
      const k = phase(t, 7.77, 9.78);
      const visibility = phase(t, 7.6, 7.98) * (1 - phase(t, 9.93, 10.67));
      trace.setAttribute("d", d[0]);
      trace.setAttribute("stroke-dashoffset", 1 - k);
      trace.setAttribute("opacity", visibility * 0.86);
      const point = trace.getPointAtLength(k * trace.getTotalLength());
      bead.setAttribute("cx", point.x);
      bead.setAttribute("cy", point.y);
      bead.setAttribute("opacity", visibility);
    };
  });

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
      "-map",
      "0:v:0",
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
      movie,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  const selected = page.locator(".arc-links .fiber.active");
  const anchors = () => selected.locator(".arc-block").getAttribute("d");
  const strands = () => selected.locator(".filaments").getAttribute("d");
  const fixed = await anchors(),
    before = await strands();
  const turnFrame = Math.round(5.2 * fps),
    settleFrame = Math.round(7.7 * fps);
  let browserTime = 0;
  for (let f = 0; f < seconds * fps; f++) {
    if (f === turnFrame) await page.keyboard.press("Space");
    // Spread the normal 660 ms orientation change over 2.5 seconds of film.
    const ms =
      f < turnFrame
        ? Math.round(((f + 1) * 1000) / fps)
        : f < settleFrame
          ? Math.round(
              (turnFrame * 1000) / fps +
                ((f - turnFrame + 1) * 660) / (settleFrame - turnFrame),
            )
          : Math.round(
              (turnFrame * 1000) / fps +
                660 +
                ((f - settleFrame + 1) * 1000) / fps,
            );
    await page.clock.runFor(ms - browserTime);
    browserTime = ms;
    await page.evaluate((t) => window.paintRibbon(t), f / fps);
    if (f === settleFrame + 2) {
      assert.equal(await anchors(), fixed);
      assert.notEqual(await strands(), before);
      assert.equal(
        await page.locator("#mode-published").getAttribute("aria-pressed"),
        "true",
      );
    }
    const png = await page.screenshot({
      clip: { x: 208, y: 24, width: 864, height: 672 },
    });
    if (!encoder.stdin.write(png)) await once(encoder.stdin, "drain");
  }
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
      "fps=15,scale=768:-2:flags=lanczos",
      "-c:v",
      "libwebp_anim",
      "-q:v",
      "80",
      "-loop",
      "0",
      "-an",
      file("outputs/Atlas-preview.webp"),
    ],
    { stdio: "inherit" },
  );
  console.log(
    `Captured ${seconds * fps} frames. ${query.id} retained both coordinate spans and revealed its published reverse orientation.`,
  );
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser?.close();
  server.kill();
}
