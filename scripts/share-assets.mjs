import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = (file) => path.join(root, file);
const iconSizes = [16, 32, 48, 96, 180];

function asIco(images) {
  const directory = Buffer.alloc(6 + 16 * images.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(images.length, 4);
  let offset = directory.length;
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i;
    directory[entry] = directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([directory, ...images.map(({ png }) => png)]);
}

const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const [address] = await once(server.stdout, "data");
  const url = address.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch(
    process.env.BROWSER_PATH
      ? { executablePath: process.env.BROWSER_PATH }
      : { channel: "chrome" },
  );
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  await page.goto(url);
  await page.locator("#atlas-loader").waitFor({ state: "detached" });
  assert.equal(
    await page.locator(".strand-stage").getAttribute("data-representation"),
    "spiral",
  );
  await page.addStyleTag({
    content:
      ".strand-dock, .strand-identities, .strand-info, .strand-tags { visibility: hidden }",
  });
  await page.mouse.move(2, 2);
  await mkdir(output("src/share"), { recursive: true });
  await page.screenshot({
    path: output("src/share/dna-atlas.jpg"),
    quality: 90,
  });

  const icons = await page.evaluate(
    (sizes) =>
      sizes.map((size) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.scale(size / 96, size / 96);
        ctx.fillStyle = "#111c31";
        ctx.beginPath();
        ctx.roundRect(0, 0, 96, 96, size === 180 ? 0 : 20);
        ctx.fill();

        const x = (t, side) => 48 + side * 18 * Math.cos(Math.PI * t);
        const y = (t) => 19 + 58 * t;
        ctx.lineCap = "round";
        ctx.strokeStyle = "#e0ad85";
        ctx.lineWidth = 3.8;
        for (const t of [0.12, 0.27, 0.73, 0.88]) {
          ctx.beginPath();
          ctx.moveTo(x(t, -1), y(t));
          ctx.lineTo(x(t, 1), y(t));
          ctx.stroke();
        }
        ctx.strokeStyle = "#fefcf8";
        ctx.lineWidth = 5.2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x(0, side), y(0));
          for (let step = 1; step <= 48; step++) {
            const t = step / 48;
            ctx.lineTo(x(t, side), y(t));
          }
          ctx.stroke();
        }
        return canvas.toDataURL("image/png").split(",")[1];
      }),
    iconSizes,
  );
  const images = icons.map((icon, i) => ({
    size: iconSizes[i],
    png: Buffer.from(icon, "base64"),
  }));
  await Promise.all([
    writeFile(output("favicon.ico"), asIco(images.slice(0, 3))),
    writeFile(
      output("favicon.png"),
      images.find(({ size }) => size === 96).png,
    ),
    writeFile(
      output("apple-touch-icon.png"),
      images.find(({ size }) => size === 180).png,
    ),
  ]);
} finally {
  await browser?.close();
  server.kill();
}
