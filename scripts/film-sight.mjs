import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = (name) => path.join(root, name);
const dataUrl = async (name, type) =>
  "data:" +
  type +
  ";base64," +
  (await fs.readFile(file(name))).toString("base64");
const assets = {};
for (const [name, type] of [
  ["src/sight/eye.jpg", "image/jpeg"],
  ["src/sight/cutaway.jpg", "image/jpeg"],
  ["src/fonts/dm-sans.woff2", "font/woff2"],
  ["src/fonts/instrument-normal.woff2", "font/woff2"],
]) {
  assets[name] = await dataUrl(name, type);
}
const url = (name) => assets[name];
const read = async (name) => JSON.parse(await fs.readFile(file(name), "utf8"));
const timeline = await read("work/sight-voice/timeline.json");
const gene = await read("data/sight.json");
const group = (await read("data/transfer.json")).blocks.filter(
  (b) => b.chr === 1 && b.species === "bonobo",
);
const block = group.find((b) => b.id === gene.block);
const query = (await read("data/predictions.json")).find(
  (q) => q.id === block.id,
);
assert.equal(query.learned, block.id);
assert.equal(query.pool, group.length);
const total = timeline.at(-1).end;
const rate = 24;
const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const timestamp = (s) =>
  new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
const cues = timeline.map(
  (c) => timestamp(c.start) + " --> " + timestamp(c.end) + "\n" + c.text,
);
await fs.writeFile(
  file("outputs/Sight-captions.vtt"),
  "WEBVTT\n\n" + cues.join("\n\n") + "\n",
);
await fs.writeFile(
  file("data/sight-chapters.json"),
  JSON.stringify(
    [0, 1, 3, 4].map((i, n) => ({
      start: Math.round(timeline[i].start * 1000) / 1000,
      label: ["Dim light", "Inside the eye", "Human DNA", "Bonobo match"][n],
    })),
    null,
    2,
  ) + "\n",
);

const stageFile = file("work/sight-stage.html");
await fs.writeFile(
  stageFile,
  '<!doctype html><meta charset="utf-8"><canvas width="1280" height="720"></canvas>',
);
const browser = await chromium.launch(
  process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: "chrome" },
);
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  await page.goto(pathToFileURL(stageFile).href);
  await page.addScriptTag({ path: file("scripts/sight-art.js") });
  await page.evaluate(
    async ({ urls, data }) => {
      const images = await Promise.all(
        urls.map(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        }),
      );
      window.draw = (time, canvas = document.querySelector("canvas")) =>
        window.paintSight(canvas, time, data, images);
    },
    {
      urls: [url("src/sight/eye.jpg"), url("src/sight/cutaway.jpg")],
      data: { gene, group, block, timeline },
    },
  );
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
      file("work/sight-voice/narration.wav"),
      "-i",
      file("outputs/Sight-captions.vtt"),
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-map",
      "2:s",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "21",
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
      "-metadata",
      "title=Seeing in dim light",
      "-movflags",
      "+faststart",
      file("outputs/Sight-explainer.mp4"),
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  for (let f = 0; f < Math.ceil(total * rate); f++) {
    const jpeg = await page.evaluate((t) => {
      window.draw(t);
      return document
        .querySelector("canvas")
        .toDataURL("image/jpeg", 0.91)
        .split(",")[1];
    }, f / rate);
    if (!encoder.stdin.write(Buffer.from(jpeg, "base64")))
      await once(encoder.stdin, "drain");
  }
  encoder.stdin.end();
  const [code] = await done;
  assert.equal(code, 0);
  // A standalone explanatory plate. This chart displays the same coordinate geometry as the film.
  await page.addStyleTag({
    content: `
    @font-face{font-family:DM;src:url("${url("src/fonts/dm-sans.woff2")}")} @font-face{font-family:Instrument;src:url("${url("src/fonts/instrument-normal.woff2")}")}
    *{box-sizing:border-box}body{margin:0;background:#f8f6ef;color:#242b24;font-family:DM,Arial,sans-serif}
    article{width:1440px;height:900px;display:grid;grid-template-rows:418px 428px 54px}
    header{background:#161b17;color:#fbf6e8;position:relative;overflow:hidden}header img{position:absolute;right:0;top:0;width:66%;height:100%;object-fit:cover;object-position:55% 48%}
    header:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#181c18 15%,rgba(24,28,24,.98) 32%,rgba(24,28,24,.6) 51%,transparent 70%)}
    header div{position:relative;z-index:1;padding:39px 54px}small{font-size:19px;letter-spacing:.015em}h1{font:normal 98px/.94 Instrument,Georgia,serif;letter-spacing:-.04em;margin:39px 0 17px}
    header p{font-size:23px;line-height:1.35;max-width:510px;margin:0;color:#e3ddcf}
    main{display:grid;grid-template-columns:45% 55%}section{padding:27px 48px;position:relative}section:first-child{padding-left:54px}
    h2{font:normal 43px/1.03 Instrument,Georgia,serif;letter-spacing:-.025em;margin:0 0 9px}section p{font-size:21px;line-height:1.32;margin:0;max-width:545px}
    .anatomy{width:100%;height:230px;object-fit:cover;object-position:center 45%;display:block;margin-top:17px}
    aside{background:#1b2220;color:#f5f0e2;padding:27px 40px;position:relative}
    aside p{font-size:20px;line-height:1.35;max-width:680px;margin:6px 0}
    .chart{position:absolute;bottom:15px;left:40px;right:40px;height:269px;overflow:hidden}.chart canvas{position:absolute;width:100%;height:100%}
    .chart b{position:absolute;font-size:17px;font-weight:550;letter-spacing:.01em}.chart .human{top:26px;left:8px}.chart .bonobo{bottom:27px;left:8px}
    footer{display:flex;align-items:center;justify-content:space-between;margin:0 54px;font-size:15px;color:#565c53}footer em{font-style:normal}
  `,
  });
  await page.evaluate(
    ({ eye, cutaway, pool }) => {
      document.body.innerHTML = `<article><header><img src="${eye}" alt=""><div><small>Human–Ape Chromosome Atlas</small><h1>Seeing in<br>dim light</h1><p>Walk into a dark room and your eyes take time to adjust. Part of that story starts at the back of your eye.</p></div></header>
    <main><section><h2>How your eye resets</h2><p>A protein called RPE65 helps cells recycle a material your eyes need to sense light again.</p><img class="anatomy" src="${cutaway}" alt=""></section>
    <aside><h2>Where to look in a bonobo</h2><p>The model found the published match among ${pool} regions. The ribbon twists because the two stretches run in opposite directions.</p><div class="chart"><canvas width="1280" height="720"></canvas><b class="human">Human · RPE65 region</b><b class="bonobo">Bonobo · matching region</b></div></aside></main>
    <footer><span>Human chromosome 1 · CHM13 v2.0 &nbsp;/&nbsp; Bonobo chromosome 1 · paternal assembly</span><em>NCBI Gene 6121 · MedlinePlus Genetics · UCSC T2T-Primates</em></footer></article>`;
      return Promise.all([...document.images].map((im) => im.decode()));
    },
    {
      eye: url("src/sight/eye.jpg"),
      cutaway: url("src/sight/cutaway.jpg"),
      pool: group.length,
    },
  );
  await page.evaluate((t) => {
    window.draw(t);
    return document.fonts.ready;
  }, total - 0.1);
  await page
    .locator("article")
    .screenshot({ path: file("outputs/Sight-explained.png") });
  console.log(
    "Created illustrated plate, captions and narrated film (" +
      total.toFixed(2) +
      " s).",
  );
} finally {
  encoder?.kill();
  await browser.close();
}
