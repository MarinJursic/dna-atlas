import { dnaModel } from "../src/strand-model.js";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const capture = process.argv.includes("--capture");
if (capture) await fs.mkdir(path.join(root, "work"), { recursive: true });
const result = JSON.parse(
  await fs.readFile(path.join(root, "data/results.json"), "utf8"),
);
const study = JSON.parse(
  await fs.readFile(path.join(root, "data/study.json"), "utf8"),
);
const server = spawn(process.execPath, ["scripts/serve.mjs"], {
  cwd: root,
  env: { ...process.env, PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const [chunk] = await once(server.stdout, "data");
  const url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  const researchAtlas = pathToFileURL(
    path.join(root, "outputs/Comparative-Chromosome-Atlas.html"),
  ).href;
  const options = process.env.BROWSER_PATH
    ? { executablePath: process.env.BROWSER_PATH }
    : { channel: "chrome" };
  browser = await chromium.launch({ ...options, headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage(),
    errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(url);
  await page.locator("#strand-open").waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(
    await page.locator(".strand-dock button").evaluateAll((buttons) => buttons.map((button) => button.id)),
    ["strand-open", "strand-alignment-toggle"],
  );
  async function jumpToDifference() {
    await page.click("#strand-open");
    await page.click("#strand-picker-difference");
  }
  const homepage = "https://dna-atlas.vercel.app/";
  const previewAsset = "/src/share/dna-atlas.jpg";
  assert.equal(await page.title(), "DNA Atlas | Compare DNA in 3D");
  assert.equal(
    await page.locator('link[rel="canonical"]').getAttribute("href"),
    homepage,
  );
  assert.equal(
    await page.locator('meta[property="og:url"]').getAttribute("content"),
    homepage,
  );
  assert.equal(
    await page.locator('meta[property="og:image"]').getAttribute("content"),
    homepage + previewAsset.slice(1),
  );
  assert.equal(
    await page.locator('meta[name="twitter:card"]').getAttribute("content"),
    "summary_large_image",
  );
  const schema = JSON.parse(
    await page.locator('script[type="application/ld+json"]').textContent(),
  );
  assert.equal(schema["@type"], "WebSite");
  assert.equal(schema.name, "DNA Atlas");
  assert.equal(schema.url, homepage);
  for (const [asset, width, height] of [
    [previewAsset, 1200, 630],
    ["/favicon.png", 96, 96],
    ["/apple-touch-icon.png", 180, 180],
  ]) {
    const dimensions = await page.evaluate(async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, asset);
    assert.deepEqual(dimensions, [width, height], asset);
  }
  const sitemap = await ctx.request.get(`${url}/sitemap.xml`);
  assert.equal(sitemap.status(), 200);
  assert.ok((await sitemap.text()).includes(`<loc>${homepage}</loc>`));
  async function audit() {
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    );
    assert.deepEqual(violations, []);
  }
  async function screenshot(name, fullPage = false) {
    if (capture)
      await page.screenshot({
        path: path.join(root, "outputs", name + ".png"),
        fullPage,
        animations: "disabled",
      });
  }
  async function checkSight(filmOffline = false) {
    await page.locator("a.sight-entry").click();
    const film = page.locator("#sight-film");
    await film.waitFor();
    assert.equal(await page.locator("h1").innerText(), "Seeing in dim light");
    assert.equal(await page.locator(".sight-chapters button").count(), 4);
    if (filmOffline)
      assert.match(
        await film.locator("source").getAttribute("src"),
        /^data:video\/mp4;base64,/,
      );
    if (
      await film.evaluate(
        (v) =>
          v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') !== "",
      )
    ) {
      await page.waitForFunction(
        () => document.querySelector("#sight-film").readyState >= 1,
      );
      const duration = await film.evaluate((v) => v.duration);
      assert.ok(duration > 40 && duration < 45);
      await page
        .getByRole("button", { name: "Play from Bonobo match" })
        .click();
      await page.waitForFunction(
        () => document.querySelector("#sight-film").currentTime >= 25,
      );
      await film.evaluate((v) => v.pause());
    }
    await page.locator(".sight-evidence summary").click();
    assert.match(
      await page.locator(".sight-evidence").innerText(),
      /21,047 of 21,133/,
    );
    await audit();
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.locator("#sight-match").click();
    assert.equal(await page.locator("#match-query").inputValue(), "TB0003");
    assert.equal(
      await page.locator("#mode-published").getAttribute("aria-pressed"),
      "true",
    );
  }
  // Project the frontmost deposited atom in this paired motif independently of picking.
  async function rungPoint(
    view,
    side,
    index,
    angle,
    mode = "spiral",
    offset = 60,
  ) {
    const { x, y, width, height } = await view
      .locator(".strand-stage")
      .boundingBox();
    const scale = Math.min(width * 0.181, height * 0.211),
      gap = Math.min(width * 0.238, scale * 1.55);
    const lean = Math.min(0.0873, (width / height) * 0.079),
      tilt = 0.365;
    const turn = index * dnaModel.turn - angle - (side ? 0.55 : 0),
      c = Math.cos(turn),
      s = Math.sin(turn);
    const refs = JSON.parse(
      await fs.readFile(path.join(root, "data/strand-references.json")),
    );
    const motif = "ACGT".indexOf(refs.rows.TB0010[side][index]);
    const template = dnaModel.motifs[motif];
    // Aim at the center of the six-member base ring in the deposited motif.
    const ring = template.atoms.filter(
      (p, j) =>
        p[3] === 3 &&
        ["N1", "C2", "N3", "C4", "C5", "C6"].includes(template.names[j]),
    );
    const rung = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / 6);
    const points = mode === "atoms" ? template.atoms : [rung];
    const projected = points.map(([u, height, z]) => {
      const px = c * u - s * z,
        pz = s * u + c * z,
        py = height + (index - offset) * dnaModel.rise;
      const vertical = py * Math.cos(tilt) - pz * Math.sin(tilt);
      return [
        px * Math.cos(lean) - vertical * Math.sin(lean),
        px * Math.sin(lean) + vertical * Math.cos(lean),
        py * Math.sin(tilt) + pz * Math.cos(tilt),
      ];
    });
    projected.sort((a, b) => b[2] - a[2]);
    return [
      x + width / 2 + (side ? gap : -gap) + scale * projected[0][0],
      y + height / 2 + scale * projected[0][1],
    ];
  }
  // Sample the rendered molecule inside the input event, before WebGL releases
  // its drawing buffer. DOM text and the inspection card stay out of the sample.
  async function readFocusColors(view, eventName, act) {
    await view.evaluate((name) => {
      const stage = document.querySelector(".strand-stage");
      window.renderedColors = new Promise((resolve) =>
        stage.addEventListener(
          name,
          () => {
            const sample = document.createElement("canvas");
            sample.width = 480;
            sample.height = 300;
            const ctx = sample.getContext("2d");
            for (const layer of stage.querySelectorAll(
              ".strand-guide,.strand-canvas:not(.lost)",
            ))
              ctx.drawImage(layer, 0, 0, sample.width, sample.height);
            const { data } = ctx.getImageData(
              0,
              0,
              sample.width,
              sample.height,
            );
            const halves = [0, 0];
            for (let i = 0; i < data.length; i += 4) {
              const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
              if (
                data[i + 3] > 230 &&
                Math.max(r, g, b) - Math.min(r, g, b) > 12
              )
                halves[Number((i / 4) % sample.width >= sample.width / 2)]++;
            }
            resolve(halves);
          },
          { once: true },
        ),
      );
    }, eventName);
    await act();
    return view.evaluate(() => window.renderedColors);
  }
  async function checkCardPosition(view, [x, y]) {
    const box = await view.locator("#strand-info").boundingBox();
    assert.ok(box);
    const reachX = Math.max(box.x - x, x - (box.x + box.width), 0);
    const reachY = Math.max(box.y - y, y - (box.y + box.height), 0);
    assert.ok(
      Math.hypot(reachX, reachY) < 34,
      "the inspector stays beside the picked position",
    );
    const viewport = view.viewportSize();
    assert.ok(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= viewport.width &&
        box.y + box.height <= viewport.height,
    );
  }
  async function checkLoaderAndMotion() {
    const preview = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "no-preference",
    });
    try {
      const instrument = await preview.newPage();
      // Hold one real catalog so the meter can be checked between completed tasks.
      let resume;
      const gate = new Promise((resolve) => {
        resume = resolve;
      });
      await instrument.route("**/data/strand-windows.json", async (route) => {
        await gate;
        await route.continue();
      });
      await instrument.goto(url);
      await instrument.waitForFunction(
        () => document.querySelector(".load-number")?.textContent === "67",
      );
      assert.equal(
        await instrument.getByRole("progressbar").getAttribute("aria-valuenow"),
        "67",
      );
      assert.ok(await instrument.locator("main").isHidden());
      if (capture || process.argv.includes("--capture-loader")) {
        await instrument.evaluate(() => document.fonts.ready);
        await instrument.screenshot({
          path: path.join(root, "outputs/Atlas-loader.png"),
        });
      }
      resume();
      await instrument.waitForSelector("#atlas-loader.load-leaving");
      assert.equal(
        await instrument.locator("#main").getAttribute("aria-busy"),
        null,
      );
      await instrument.locator("#atlas-loader").waitFor({ state: "detached" });
      await instrument.click("#strand-open");
      const picker = instrument.locator("#strand-picker");
      assert.ok(await picker.isVisible());
      assert.equal(await picker.locator("a").count(), 0);
      await picker.evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))),
      );
      await instrument.keyboard.press("Escape");
      await picker.waitFor({ state: "hidden" });
      assert.equal(
        await instrument.evaluate(() => document.activeElement?.id),
        "strand-open",
      );
      await instrument.goto(url + "/#matches");
      assert.ok(await instrument.locator("#strand-open").isVisible());
      assert.equal(await instrument.locator("nav").count(), 0);
      assert.equal(await instrument.locator("#mode-published").count(), 0);
      assert.equal(await instrument.locator("#atlas-loader").count(), 0);
      // A broken dataset offers a working retry. Reduced motion skips the curtain lift.
      await instrument.unroute("**/data/strand-windows.json");
      await instrument.route("**/data/strand-windows.json", (route) =>
        route.abort(),
      );
      await instrument.goto(url);
      await instrument.getByRole("link", { name: "Try again" }).waitFor();
      await instrument.unroute("**/data/strand-windows.json");
      await instrument.emulateMedia({ reducedMotion: "reduce" });
      await instrument.setViewportSize({ width: 390, height: 844 });
      await instrument.getByRole("link", { name: "Try again" }).click();
      await instrument.locator("#strand-open").waitFor();
      assert.equal(await instrument.locator("#atlas-loader").count(), 0);
      await instrument.click("#strand-open");
      assert.equal(await picker.evaluate((el) => el.getAnimations().length), 0);
    } finally {
      await preview.close();
    }
  }
  await checkLoaderAndMotion();
  const wide = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  try {
    await wide.goto(url);
    await wide.locator("#strand-open").waitFor();
    assert.deepEqual(
      await wide
        .locator(".strand-canvas")
        .evaluate((c) => [c.clientWidth, c.clientHeight, c.width, c.height]),
      [1920, 1080, 3840, 2160],
    );
    await wide.setViewportSize({ width: 2560, height: 1440 });
    await wide.waitForFunction(
      () => document.querySelector(".strand-canvas").clientWidth === 2560,
    );
    assert.deepEqual(
      await wide.locator(".strand-canvas").evaluate((c) => [c.width, c.height]),
      [3840, 2160],
    );
  } finally {
    await wide.close();
  }
  async function checkRungPicking() {
    const catalog = JSON.parse(
      await fs.readFile(path.join(root, "data/strand-windows.json")),
    );
    const start = catalog.starts.TB0010;
    const refs = JSON.parse(
      await fs.readFile(path.join(root, "data/strand-references.json")),
    );
    const letters = refs.rows.TB0010;
    const cmp = { A: "T", C: "G", G: "C", T: "A" };
    const apeRow = [...letters[1]]
      .reverse()
      .map((x) => cmp[x] || x)
      .join("");

    async function readPair(view, i) {
      assert.equal(
        await view.locator("#strand-human-letters .current").innerText(),
        letters[0][i],
      );
      assert.equal(
        await view.locator("#strand-ape-letters .current").innerText(),
        apeRow[i],
      );
      assert.equal(
        await view.locator("#strand-agreement").innerText(),
        letters[0][i] === apeRow[i] ? "Same base" : "Different bases",
      );
      const [leftTag, rightTag] = await view
        .locator(".strand-base-tag:not([hidden])")
        .allTextContents();
      assert.ok(
        (leftTag === letters[0][i] && rightTag === apeRow[i]) ||
          (leftTag === cmp[letters[0][i]] && rightTag === cmp[apeRow[i]]),
        "the visible letters follow the same duplex half on both helices",
      );

      assert.equal(
        await view.locator("#strand-index").innerText(),
        i + 1 + " / 121",
      );
      assert.equal(
        await view.locator("#strand-address").innerText(),
        (start[0] + 1 + i).toLocaleString("en-US") + " bp",
      );
      assert.equal(
        await view.locator("#strand-partner-address").innerText(),
        (start[1] + 121 - i).toLocaleString("en-US") + " bp",
      );
    }
    for (const [side, i, expected] of [
      [0, 56, 56],
      [1, 65, 55],
      [0, 62, 63], // The next backbone segment stands in front of this base.
    ]) {
      await page.mouse.move(...(await rungPoint(page, side, i, 0.25)));
      await readPair(page, expected);
    }
    const inspectPoint = await rungPoint(page, 0, 56, 0.25);
    assert.equal(await page.locator("#strand-offset").inputValue(), "60");
    const leftFocus = await readFocusColors(page, "pointermove", () =>
      page.mouse.move(...inspectPoint),
    );
    await checkCardPosition(page, inspectPoint);
    assert.ok(
      leftFocus.every((n) => n > 0),
      "the picked human base and its aligned counterpart retain pigment: " +
        leftFocus,
    );
    const rightFocus = await readFocusColors(page, "pointermove", async () =>
      page.mouse.move(...(await rungPoint(page, 1, 65, 0.25))),
    );
    assert.ok(
      rightFocus.every((n) => n > 0),
      "the picked bonobo base and its aligned counterpart retain pigment: " +
        rightFocus,
    );
    const restored = await readFocusColors(page, "pointermove", () =>
      page.mouse.move(2, 2),
    );
    assert.ok(
      restored.every((n) => n > Math.max(...leftFocus, ...rightFocus) * 5),
      "both full palettes return on exit",
    );
    assert.ok(await page.locator("#strand-info").isHidden());
    assert.equal(await page.locator("#strand-spin").count(), 0);
    const setRepresentation = async (v, name) => {
      await v.click("#strand-open");
      await v.getByRole("radio", { name, exact: true }).check();
      await v.click("#strand-done");
      assert.equal(
        await v.locator(".strand-stage").getAttribute("data-representation"),
        name.toLowerCase(),
      );
    };
    assert.equal(
      await page.locator('.strand-display [value="spiral"]').isChecked(),
      true,
    );
    const hit = await rungPoint(page, 0, 56, 0.25);
    await page.mouse.click(...hit);
    await page.mouse.move(2, 2);
    await readPair(page, 56);
    const sliderBefore = await page.locator("#strand-offset").inputValue();
    const beforeSwitch = await page.locator(".strand-stage").screenshot();
    await setRepresentation(page, "Atoms");
    await readPair(page, 56);
    assert.equal(
      await page.locator("#strand-offset").inputValue(),
      sliderBefore,
    );
    assert.notDeepEqual(
      await page.locator(".strand-stage").screenshot(),
      beforeSwitch,
    );
    await page.locator(".strand-object").first().press("Escape");
    const atom = await rungPoint(page, 1, 64, 0.25, "atoms");
    const atomFocus = await readFocusColors(page, "pointerup", () =>
      page.mouse.click(...atom),
    );
    assert.ok(atomFocus[1] > 0, "the picked atom keeps its element color");
    assert.ok(
      await page.locator(".strand-base-tag:not([hidden])").evaluateAll((tags) =>
        tags.every((tag) => {
          const rect = tag.getBoundingClientRect();
          return rect.width > 0 && getComputedStyle(tag).opacity === "1";
        }),
      ),
      "both aligned letters stay marked even when a bond or atom is hidden by the helix",
    );
    await readPair(page, 56);
    assert.match(
      await page.locator("#strand-component").innerText(),
      /^Bonobo · (Sugar|Phosphate|Adenine|Cytosine|Guanine|Thymine) [CONP]/,
    );
    await setRepresentation(page, "Spiral");
    await readPair(page, 56);
    await page.mouse.move(2, 2);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const scene = page.locator(".strand-stage");
    const frame = await scene.screenshot();
    await page.waitForTimeout(200);
    assert.notDeepEqual(
      await scene.screenshot(),
      frame,
      "rotation starts without a play control",
    );
    await readPair(page, 56);
    assert.equal(await page.locator("#strand-offset").inputValue(), "60");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".strand-object").first().press("Escape");
    const still = await scene.screenshot();
    await page.waitForTimeout(100);
    assert.deepEqual(
      await scene.screenshot(),
      still,
      "reduced motion stops automatic rotation",
    );

    const touch = await browser.newContext({
      hasTouch: true,
      deviceScaleFactor: 3,
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    try {
      // Exercise software rendering on a touch device and pick near the screen edge.
      await touch.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === "webgl" ? null : get.call(this, type, ...args);
        };
      });
      const mobile = await touch.newPage();
      await mobile.goto(url);
      const point = await rungPoint(mobile, 0, 47, 0.25);
      assert.deepEqual(
        await mobile
          .locator(".strand-guide")
          .evaluate((c) => [c.width, c.height]),
        [1170, 2532],
      );
      const tapFocus = await readFocusColors(mobile, "pointerup", () =>
        mobile.touchscreen.tap(...point),
      );
      assert.ok(
        tapFocus.every((n) => n > 0),
        "software picking also keeps the linked features colored: " + tapFocus,
      );
      await readPair(mobile, 47);
      await checkCardPosition(mobile, point);
      assert.ok(await mobile.locator("#strand-info").isVisible());
      await setRepresentation(mobile, "Atoms");
      await readPair(mobile, 47);
      await mobile.touchscreen.tap(195, 10);
      assert.ok(await mobile.locator("#strand-info").isHidden());
    } finally {
      await touch.close();
    }
  }
  async function checkPublishedDifference() {
    await page.click("#strand-open");
    assert.equal(
      await page.locator("#strand-summary").innerText(),
      "99.2% match · 120/121",
    );
    assert.equal(
      await page.locator("#difference-marks").getAttribute("d"),
      "M28.5 1v8",
    );
    await page.click("#strand-picker-difference");
    assert.equal(await page.locator("#strand-index").innerText(), "29 / 121");
    assert.equal(
      await page.locator("#strand-human-letters .current").innerText(),
      "T",
    );
    assert.equal(
      await page.locator("#strand-ape-letters .current").innerText(),
      "C",
    );
    assert.equal(
      await page.locator("#strand-address").innerText(),
      "46,900,004 bp",
    );
    assert.equal(
      await page.locator("#strand-partner-address").innerText(),
      "80,937,731 bp",
    );
    await audit();
    await page.locator(".strand-object").first().press("Escape");
    await page.locator("#strand-open").press("Enter");
    await page
      .getByRole("button", { name: "Next difference", exact: true })
      .press("Enter");
    assert.equal(
      await page.locator("#strand-agreement").innerText(),
      "Different bases",
    );
    await page.reload();
    await page.locator("#strand-open").waitFor();
  }
  await checkPublishedDifference();
  await checkRungPicking();
  async function checkStrands() {
    const range = page.locator("#strand-offset"),
      human = page.locator(".strand-object").first();
    const number = async (id) =>
      Number((await page.locator(id).textContent()).replace(/[^0-9]/g, ""));
    await page.click("#strand-open");
    const pickSpecies = async (side, value) => {
      await page.click(side === "left" ? "#strand-left" : "#strand-species");
      await page.click(`[data-animal="${value}"]`);
    };
    assert.ok(await page.locator("#species-gallery").isHidden());
    await page.locator("#strand-species").press("Enter");
    assert.equal(
      await page.locator("#strand-species").getAttribute("aria-expanded"),
      "true",
    );
    assert.ok(await page.locator('[data-animal="human"]').isDisabled());
    assert.equal(
      await page.locator("#species-gallery [tabindex='0']").count(),
      1,
    );
    await page.keyboard.press("End");
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.animal),
      "frog",
    );
    await page.keyboard.press("ArrowUp");
    assert.equal(
      await page.evaluate(() => document.activeElement.dataset.animal),
      "dog",
    );
    await page.keyboard.press("Enter");
    assert.ok(await page.locator("#species-gallery").isHidden());
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "strand-species",
    );
    await pickSpecies("left", "cat");
    assert.equal(await page.locator("#strand-pair").textContent(), "Cat × Dog");
    assert.equal(
      await page.locator("#strand-pair-chr").textContent(),
      "98.3% match · 121 bp",
    );
    assert.equal(
      await page.locator("#strand-summary").innerText(),
      "98.3% match · 119/121",
    );
    await page.locator(".strand-note").evaluate((e) => (e.open = true));
    await range.press("Home");
    const catStart = await number("#strand-human-bp"),
      dogEnd = await number("#strand-ape-bp");
    await page.click("#strand-swap");
    assert.equal(await number("#strand-human-bp"), dogEnd);
    assert.equal(await number("#strand-ape-bp"), catStart);
    assert.equal(await range.inputValue(), "120");
    await page.selectOption("#strand-chrom", "34");
    assert.equal(
      await page.locator("#strand-summary").innerText(),
      "100.0% match · 121/121",
    );
    assert.ok(await page.locator("#strand-picker-difference").isHidden());
    assert.ok(await page.locator("#difference-track").isHidden());
    await page.locator("#strand-left").press("Enter");
    await page.keyboard.press("Escape");
    assert.ok(await page.locator("#species-gallery").isHidden());
    assert.ok(await page.locator("#strand-picker").isVisible());
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "strand-left",
    );
    assert.equal(
      await page
        .locator(".species-gallery img")
        .evaluateAll(
          (imgs) => imgs.filter((i) => i.complete && i.naturalWidth).length,
        ),
      9,
    );
    await pickSpecies("left", "human");
    await pickSpecies("right", "gorilla");
    assert.ok(
      (await page.locator("#strand-ape-name").textContent()).includes(
        "Gorilla",
      ),
    );
    await pickSpecies("right", "bonobo");
    await page.selectOption("#strand-chrom", "4");
    await page.selectOption("#strand-region", "TB0010");
    const h = await number("#strand-human-bp"),
      a = await number("#strand-ape-bp");
    await page.locator(".strand-note").evaluate((e) => (e.open = true));
    await range.press("ArrowRight");
    assert.equal(await number("#strand-human-bp"), h + 1);
    assert.equal(await number("#strand-ape-bp"), a - 1);
    await audit();
    await page.click("#strand-done");
    const stage = page.locator(".strand-stage"),
      box = await human.boundingBox(),
      x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    const scale = Math.min(
      (await stage.boundingBox()).width * 0.181,
      box.height * 0.211,
    );
    const twoRungs = 2 * scale * dnaModel.rise * Math.cos(0.365);
    await page.mouse.move(x, y + twoRungs, { steps: 5 });
    await page.mouse.up();
    assert.ok((await number("#strand-human-bp")) < h);
    const value = await range.inputValue();
    await page.mouse.move(2, 2);
    const before = await stage.screenshot();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y + 1, { steps: 5 });
    await page.mouse.up();
    await page.mouse.move(2, 2);
    assert.equal(await range.inputValue(), value);
    assert.notDeepEqual(
      await stage.screenshot(),
      before,
      "rotation changes the rendering",
    );
    await human.focus();
    await human.press("Enter");
    await page.mouse.move(1, 1);
    assert.match(
      await page.locator("#strand-info").innerText(),
      /Human · chr 4/,
    );
    await human.press("Escape");
    assert.equal(await page.locator("#strand-info").isVisible(), false);
    await page.click("#strand-open");
    await page.selectOption("#strand-region", "TB0006");
    const forward = await number("#strand-ape-bp");
    await page.locator(".strand-note").evaluate((e) => (e.open = true));
    await range.press("ArrowRight");
    assert.equal(await number("#strand-ape-bp"), forward + 1);
    await range.press("End");
    assert.equal(await range.inputValue(), "120");

    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#strand-picker").isVisible(), false);
    await audit();
  }
  await checkStrands();
  const speciesWindows = JSON.parse(
    await fs.readFile(path.join(root, "data/species-windows.json")),
  );
  const vertebrateWindows = JSON.parse(
    await fs.readFile(path.join(root, "data/vertebrate-windows.json")),
  );
  async function checkVertebrates() {
    const active = page.locator(".strand-object:not([hidden])");
    const range = page.locator("#strand-offset");
    const readouts = page.locator(".strand-readouts div:not([hidden]) output");
    const ids = ["human", "zebrafish", "chicken", "frog"];
    await page.click("#strand-open");
    await page.getByRole("radio", { name: "Compare 4 species" }).check();
    for (const [slot, key] of [
      ["species", "zebrafish"],
      ["third", "chicken"],
      ["fourth", "frog"],
    ]) {
      await page.click(`#strand-${slot}`);
      await page.locator(`[data-animal="${key}"]`).click();
    }
    assert.equal(await active.count(), 4);
    await page.selectOption("#strand-chrom", "3");
    assert.equal(await page.locator("#strand-region").inputValue(), "SOX2-vertebrates-human-zebrafish");
    const { rows } = vertebrateWindows.loci.find((item) => item.id === "SOX2-vertebrates");
    const position = (key, i) => rows[key].strand > 0 ? i : 120 - i;
    const addresses = (i) => ids.map((key) => `${(rows[key].start + position(key, i) + 1).toLocaleString("en-US")} bp`);
    const letters = (i) => ids.map((key) => {
      const base = rows[key].bases[position(key, i)];
      return rows[key].strand > 0 ? base : { A: "T", T: "A", C: "G", G: "C" }[base];
    });
    const same = Array.from({ length: 121 }, (_, i) => new Set(letters(i)).size === 1);
    assert.equal(same.filter(Boolean).length, 87);
    assert.equal(await page.locator("#strand-summary").innerText(), `${same.filter(Boolean).length}/121 positions match in all`);
    if ((await page.locator(".strand-note").getAttribute("open")) === null)
      await page.locator(".strand-note summary").click();
    await range.press("Home");
    assert.deepEqual(await readouts.allTextContents(), addresses(0));
    await page.click("#strand-done");
    await active.nth(1).press("ArrowDown");
    assert.deepEqual(await readouts.allTextContents(), addresses(1));
    await jumpToDifference();
    const next = same.findIndex((match, i) => i > 1 && !match);
    assert.deepEqual(await readouts.allTextContents(), addresses(next));
    assert.deepEqual(
      await page.locator(".strand-location:not([hidden]) .current").allTextContents(),
      letters(next),
    );
    await page.click("#strand-open");
    await page.getByRole("radio", { name: "Compare 2 species" }).check();
    const original = await readouts.allTextContents();
    await page.click("#strand-swap");
    assert.deepEqual(await readouts.allTextContents(), original.reverse());
    await page.click("#strand-done");
  }
  async function checkMultiSpecies(testAtoms) {
    const active = page.locator(".strand-object:not([hidden])");
    const count = (n) =>
      page.getByRole("radio", { name: `Compare ${n} species` });
    const range = page.locator("#strand-offset");
    const readouts = page.locator(".strand-readouts div:not([hidden]) output");
    await page.click("#strand-open");
    await count(2).press("ArrowRight");
    assert.ok(await count(3).isChecked());
    assert.equal(await active.count(), 3);
    assert.ok(await page.locator("#strand-fourth").isHidden());
    await count(4).check();
    assert.equal(await active.count(), 4);
    await page.click("#strand-third");
    assert.ok(await page.locator('[data-animal="bonobo"]').isDisabled());
    await page.click('[data-animal="cat"]');
    await page.click("#strand-fourth");
    await page.click('[data-animal="dog"]');
    assert.equal(
      await page.locator("#strand-region").inputValue(),
      "PAX6-human-bonobo",
    );
    assert.deepEqual(
      await page.locator("#strand-chrom option").allTextContents(),
      ["Chr 3", "Chr 11"],
    );
    const { rows } = speciesWindows.loci.find((item) => item.name === "PAX6");
    const group = [rows.human, rows.bonobo, rows.cat, rows.dog];
    const assemblyIndex = (row, column) =>
      row.strand > 0 ? column : 120 - column;
    const assemblyBases = (column) =>
      group.map((row) => {
        const base = row.bases[assemblyIndex(row, column)];
        return row.strand > 0 ? base : { A: "T", C: "G", G: "C", T: "A" }[base];
      });
    const differenceColumns = Array.from({ length: 121 }, (_, i) => i).filter(
      (i) => new Set(assemblyBases(i)).size > 1,
    );
    assert.equal(
      await page.locator("#strand-summary").innerText(),
      `${121 - differenceColumns.length}/121 positions match in all`,
    );
    assert.equal(
      await page.locator("#difference-marks").getAttribute("d"),
      differenceColumns.map((i) => `M${i + 0.5} 1v8`).join(" "),
    );
    if (testAtoms) await audit();
    if ((await page.locator(".strand-note").getAttribute("open")) === null)
      await page.locator(".strand-note summary").click();
    await range.press("Home");
    const addresses = (column) =>
      group.map(
        (row) =>
          `${(row.start + assemblyIndex(row, column) + 1).toLocaleString("en-US")} bp`,
      );
    assert.deepEqual(await readouts.allTextContents(), addresses(0));
    await page.click("#strand-done");
    const dog = active.nth(3);
    await dog.press("ArrowDown");
    assert.deepEqual(await readouts.allTextContents(), addresses(1));
    await dog.press("Escape");
    const trackBounds = await active.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { left, right, width } = node.getBoundingClientRect();
        return { left, right, width };
      }),
    );
    assert.ok(
      trackBounds.every(
        (rect, i) =>
          rect.width >= 44 && (!i || trackBounds[i - 1].right < rect.left),
      ),
    );
    const dogBox = await dog.boundingBox();
    const x = dogBox.x + dogBox.width / 2;
    const y = dogBox.y + dogBox.height / 2;
    const twoBases = dogBox.width * dnaModel.rise * Math.cos(0.365);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + twoBases, { steps: 4 });
    await page.mouse.up();
    assert.deepEqual(await readouts.allTextContents(), addresses(3));
    await jumpToDifference();
    const column = differenceColumns.find((i) => i > 3) ?? differenceColumns[0];
    assert.equal(await range.inputValue(), String(column));
    const assertProbe = async () => {
      const inspected = page.locator(".strand-location:not([hidden])");
      assert.deepEqual(
        await inspected.locator(".current").allTextContents(),
        assemblyBases(column),
      );
      assert.deepEqual(
        await inspected.locator("strong").allTextContents(),
        addresses(column),
      );
      assert.equal(
        await page.locator("#strand-agreement").innerText(),
        "Different bases",
      );
    };
    await assertProbe();
    if (testAtoms) {
      await page.click("#strand-open");
      await page.getByRole("radio", { name: "Atoms" }).check();
      await page.click("#strand-done");
      await assertProbe();
      assert.equal(
        await page.locator(".strand-stage").getAttribute("data-representation"),
        "atoms",
      );
    }
    await page.click("#strand-open");
    await count(2).check();
    assert.equal(await active.count(), 2);
    assert.equal(await range.inputValue(), String(column));
    assert.equal(
      await page.locator("#strand-ape-bp").textContent(),
      addresses(column)[1],
    );
    await page.click("#strand-done");
  }
  await checkMultiSpecies(true);
  await checkVertebrates();

  const moving = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  });
  try {
    const motionPage = await moving.newPage();
    motionPage.on("pageerror", (err) => errors.push(String(err)));
    await motionPage.goto(url);
    await motionPage.click("#strand-open");
    const centers = (nodes) => nodes.map((node) => {
      const { left, width } = node.getBoundingClientRect();
      return left + width / 2;
    });
    const tracks = motionPage.locator(".strand-object:not([hidden])");
    const compare = (n) => motionPage.getByRole("radio", { name: `Compare ${n} species` });
    const before = await tracks.evaluateAll(centers);
    async function animateCount(count) {
      await motionPage.evaluate(() => {
        window.comparisonFrames = new Promise((resolve) => {
          document.querySelector("#strand-size").addEventListener("change", () => {
            const start = performance.now();
            const frames = [];
            const stage = document.querySelector(".strand-stage");
            function sample(time) {
              const centers = Array.from(stage.querySelectorAll(".strand-object:not([hidden])"), (node) => {
                const { left, width } = node.getBoundingClientRect();
                return left + width / 2;
              });
              frames.push({ centers, opacity: getComputedStyle(stage).opacity });
              if (time - start < 600) requestAnimationFrame(sample);
              else resolve(frames);
            }
            sample(start);
          }, { once: true });
        });
      });
      await compare(count).check();
      const frames = await motionPage.evaluate(() => window.comparisonFrames);
      assert.ok(frames.every(({ opacity }) => opacity === "1"));
      return frames.map(({ centers }) => centers);
    }

    const three = await animateCount(3);
    assert.deepEqual(three[0].slice(0, 2), before);
    assert.ok(three[0][2] > 1440);
    assert.ok(three.at(-1)[2] < 1440);
    assert.ok(three.some((frame) => frame[2] < 1440 && frame[2] > three.at(-1)[2] + 8));
    const four = await animateCount(4);
    assert.deepEqual(four[0].slice(0, 3), three.at(-1));
    assert.ok(four[0][3] > 1440 && four.at(-1)[3] < 1440);
    const two = await animateCount(2);
    assert.deepEqual(two[0], four.at(-1).slice(0, 2));
    assert.ok(two.some((frame) => frame[0] > two[0][0] && frame[0] < before[0]));
    assert.deepEqual(two.at(-1), before);

    await motionPage.setViewportSize({ width: 390, height: 844 });
    await motionPage.getByRole("radio", { name: "Atoms" }).check();
    const compact = await animateCount(4);
    assert.ok(compact[0][2] > 390 && compact[0][3] > 390);
    assert.ok(compact.at(-1).every((x) => x > 0 && x < 390));
    assert.ok(compact.some((frame) => frame[2] < 390 && frame[2] > compact.at(-1)[2] + 8));
    await motionPage.locator("#strand-picker-difference").click();
    assert.ok(await motionPage.locator("#strand-alignment").isVisible());
    assert.ok(await motionPage.locator("#strand-picker").isHidden());
  } finally {
    await moving.close();
  }

  await page.goto(url);
  const strip = page.locator("#strand-alignment");
  const stripColumns = page.getByRole("listbox", { name: "Aligned positions" });
  const stripOffset = page.locator("#strand-offset");
  const speciesMenu = page.locator("#strand-picker");
  const strandStage = page.locator(".strand-stage");
  const stripSelection = () => stripColumns.locator('[aria-selected="true"]');
  const alignmentButton = page.getByRole("button", { name: "Alignment", exact: true });
  assert.equal(await alignmentButton.getAttribute("aria-expanded"), "false");
  await alignmentButton.press("Enter");
  assert.ok(await strip.isVisible());
  assert.equal(await alignmentButton.getAttribute("aria-expanded"), "true");
  assert.ok(await stripColumns.evaluate((node) => node === document.activeElement));
  await stripColumns.press("Escape");
  assert.ok(await strip.isHidden());
  assert.equal(await alignmentButton.getAttribute("aria-expanded"), "false");
  assert.ok(await alignmentButton.evaluate((node) => node === document.activeElement));
  await jumpToDifference();
  assert.ok(await strip.isVisible());
  assert.equal(await stripSelection().getAttribute("data-column"), "28");
  assert.match(await stripSelection().getAttribute("aria-label"), /46,900,004.*80,937,731.*reverse strand/);
  await audit();
  const captureStrip = capture || process.argv.includes("--capture-alignment");
  if (captureStrip)
    await page.screenshot({path: path.join(root, "outputs/Linked-strands-alignment.png")});
  await stripColumns.press("ArrowRight");
  assert.equal(await stripOffset.inputValue(), "29");
  await page.locator(".strand-object").first().press("ArrowUp");
  assert.equal(await stripSelection().getAttribute("data-column"), "30");
  await stripColumns.locator('[data-column="31"]').click();
  assert.equal(await stripOffset.inputValue(), "31");
  assert.ok(await page.locator("#strand-info").isVisible());
  await page.click("#alignment-example");
  assert.ok(await strandStage.isVisible());
  assert.ok(await page.locator("#strand-info").isHidden());
  assert.equal(await stripOffset.inputValue(), "31");
  assert.match(await strip.locator("#alignment-locus").textContent(), /Separate from helices/);
  const gapRowNames = () => page.locator("#alignment-rows strong").allTextContents();
  assert.deepEqual(await gapRowNames(), ["Human", "Bonobo"]);
  assert.equal(await stripColumns.getByRole("option").count(), 39);
  assert.match(await stripSelection().getAttribute("aria-label"), /31,801,792.*Bonobo/);
  await stripColumns.press("ArrowRight");
  assert.equal(await stripOffset.inputValue(), "31");
  const gapColumn = await stripSelection().getAttribute("data-column");
  await page.locator(".strand-object").first().press("ArrowUp");
  assert.equal(await stripOffset.inputValue(), "32");
  assert.equal(await stripSelection().getAttribute("data-column"), gapColumn);
  await page.click("#alignment-example");
  assert.ok(await strandStage.isVisible());
  assert.equal(await stripSelection().getAttribute("data-column"), "32");
  await stripColumns.locator('[data-column="31"]').click();
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], {origin: url});
  await page.click("#alignment-copy");
  await page.getByRole("button", {name: "Copied"}).waitFor();
  const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  assert.equal(link.hostname, "dna-atlas.vercel.app");
  assert.equal(link.searchParams.get("column"), "32");
  await stripColumns.press("Escape");
  assert.ok(await strip.isHidden());
  await page.goto(url + link.search);
  await stripColumns.waitFor();
  assert.equal(await stripOffset.inputValue(), "31");
  assert.equal(await stripSelection().getAttribute("data-column"), "31");
  await page.click("#strand-open");
  assert.ok(await speciesMenu.isVisible());
  assert.ok(await strip.isHidden());
  assert.equal(await alignmentButton.getAttribute("aria-expanded"), "false");
  await page.click("#strand-species");
  await page.click('[data-animal="frog"]');
  await page.click("#strand-done");
  assert.ok(await strip.isHidden());
  await alignmentButton.click();
  await page.click("#alignment-example");
  await page.click("#strand-open");
  assert.ok(await speciesMenu.isVisible());
  assert.ok(await strip.isHidden());
  await page.locator("#strand-picker-difference").click();
  assert.ok(await speciesMenu.isHidden());
  assert.ok(await strip.isVisible());
  assert.ok(await stripColumns.evaluate((node) => node === document.activeElement));
  await page.click("#alignment-example");
  assert.deepEqual(await gapRowNames(), ["Human", "Common frog"]);
  assert.match(await stripSelection().getAttribute("aria-label"), /31,801,792.*Common frog, gap/);
  assert.equal(await page.locator("#alignment-rows > div").last().innerText(), "Common frog\nGap");
  await stripColumns.press("ArrowLeft");
  assert.match(await stripSelection().getAttribute("aria-label"), /31,297,939, reverse strand/);
  await stripColumns.press("ArrowRight");
  await page.setViewportSize({width: 390, height: 844});
  assert.ok(await strip.evaluate(node => node.getBoundingClientRect().right <= innerWidth));
  assert.ok(await strandStage.isVisible());
  await audit();
  if (captureStrip)
    await page.screenshot({path: path.join(root, "outputs/Linked-strands-alignment-mobile.png")});
  await page.click("#alignment-copy");
  await page.getByRole("button", {name: "Copied"}).waitFor();
  const gapLink = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  assert.equal(gapLink.searchParams.get("species"), "human,frog");
  assert.equal(gapLink.searchParams.get("column"), "15");
  await page.goto(url + gapLink.search);
  await stripColumns.waitFor();
  assert.ok(await strandStage.isVisible());
  assert.deepEqual(await gapRowNames(), ["Human", "Common frog"]);
  assert.match(await stripSelection().getAttribute("aria-label"), /31,801,792.*Common frog, gap/);
  await page.goto(url + "?alignment=gap&species=dog,cat,chimp&column=15");
  await stripColumns.waitFor();
  assert.deepEqual(await gapRowNames(), ["Dog", "Cat", "Chimpanzee"]);
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(researchAtlas);
  await page.locator(".fiber.active").waitFor();
  await page.selectOption("#match-query", "TB0010");
  await page.click("#mode-model");
  await audit();
  await screenshot("Atlas-desktop");
  assert.equal(await page.locator(".fiber").count(), 14);
  assert.equal(
    await page.locator(".fiber.active").getAttribute("data-query"),
    "TB0010",
  );
  assert.equal(
    await page.locator("#match-outcome").innerText(),
    "Same partner",
  );
  const source = JSON.parse(
    await fs.readFile(path.join(root, "data/predictions.json"), "utf8"),
  );
  for (const g of study.groups) {
    await page.selectOption("#match-species", g.species);
    await page.selectOption("#match-chrom", String(g.chrom));
    assert.equal(await page.locator(".fiber").count(), g.n);
    assert.deepEqual(
      new Set(
        await page
          .locator("#match-query option")
          .evaluateAll((items) => items.map((o) => o.value)),
      ),
      new Set(
        source
          .filter((q) => q.chrom === g.chrom && q.species === g.species)
          .map((q) => q.id),
      ),
    );
  }
  await page.selectOption("#match-species", "bonobo");
  await page.selectOption("#match-chrom", "10");
  await page.selectOption("#match-query", "TB0033");
  assert.equal(
    await page.locator("#match-outcome").innerText(),
    "Different partners",
  );
  await page.click("#inspect-match");
  assert.match(
    await page.locator("#match-data").innerText(),
    /57,439,593–57,661,599/,
  );
  assert.match(
    await page.locator("#match-data").innerText(),
    /53,164,367–53,393,424/,
  );
  await page.keyboard.press("Escape");
  const linksBefore = await page
    .locator(".fiber.active .arc-block")
    .getAttribute("d");
  await page.click("#mode-published");
  assert.notEqual(
    await page.locator(".fiber.active .arc-block").getAttribute("d"),
    linksBefore,
  );
  assert.equal(
    await page.locator("#mode-published").getAttribute("aria-pressed"),
    "true",
  );
  await page.click("#match-focus");
  assert.equal(
    await page.locator("body").getAttribute("class"),
    "match-focused",
  );
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.inputValue("#match-query"), "TB0034");
  await page.keyboard.press("Space");
  assert.equal(
    await page.locator("#mode-model").getAttribute("aria-pressed"),
    "true",
  );
  await page.keyboard.press("Escape");
  await page.click("#match-zoom");
  assert.match(
    await page.locator(".match-camera").getAttribute("transform"),
    /scale\(1.52\)/,
  );
  await page.click("#match-zoom");
  await page.selectOption("#match-chrom", "4");
  await page.selectOption("#match-query", "TB0010");
  for (const width of [1024, 768, 535, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 390) {
      await audit();
      await screenshot("Atlas-mobile", true);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('nav a[href="#atlas"]').click();
  await page.locator('[data-chr="7"]').click();
  // Choose an exposed ribbon in the viewport. Dense bands can cover a
  // particular block at native pointer resolution on some renderers.
  const map = page.locator("#plot");
  await map.scrollIntoViewIfNeeded();
  const point = await map.evaluate((plot) => {
    const box = plot.getBoundingClientRect();
    const right = Math.min(innerWidth, box.right);
    const bottom = Math.min(innerHeight, box.bottom);
    for (let y = Math.max(0, Math.ceil(box.top)); y < bottom; y += 3) {
      for (let x = Math.max(0, Math.ceil(box.left)); x < right; x += 3) {
        const ribbon = document
          .elementFromPoint(x, y)
          ?.closest('.ribbon[aria-pressed="false"]');
        if (ribbon && plot.contains(ribbon)) {
          return { x, y, block: ribbon.dataset.block };
        }
      }
    }
    return null;
  });
  assert.ok(point, "an unselected map ribbon is reachable by pointer");
  await page.mouse.click(point.x, point.y);
  assert.equal(await page.locator("#block-select").inputValue(), point.block);
  // Small ribbons are also available through a native selector.
  await page.selectOption("#block-select", "C0045");
  assert.match(
    await page.locator("#panel").innerText(),
    /68,124,428–68,430,975/,
  );
  const oldDomain = await page.locator("#map-sub").innerText();
  await page.click("#zoom-in");
  assert.equal(await page.locator("#zoom-level").innerText(), "2×");
  assert.notEqual(await page.locator("#map-sub").innerText(), oldDomain);
  await page.click("#fit");
  assert.equal(await page.locator("#map-sub").innerText(), oldDomain);
  await page.locator('.ribbon[tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  assert.notEqual(await page.locator("#block-select").inputValue(), "C0045");
  await page.selectOption("#block-select", "C0045");
  await page.click("#compare-block");
  await page.waitForSelector("#query-select");
  assert.equal(await page.locator("#query-select").inputValue(), "C0045");
  for (const key of [
    "model1",
    "model3",
    "baseline1",
    "baseline3",
    "order1",
    "length1",
    "exact1",
    "exact3",
  ]) {
    const cell = await page.locator('[data-metric="' + key + '"]').innerText();
    assert.ok(
      cell.includes(
        ((100 * result.metric[key]) / result.metric.n).toFixed(1) + "%",
      ),
    );
    assert.ok(cell.includes(result.metric[key] + " / " + result.metric.n));
  }
  assert.match(
    await page.locator(".compare article").first().innerText(),
    /C0046/,
  );
  assert.match(
    await page.locator(".compare article").last().innerText(),
    /C0045/,
  );
  await page.selectOption("#query-filter", "reverse");
  assert.equal(
    await page.locator("#query-select option").count(),
    result.queries.filter((q) => q.strand === "-" && q.modelRank > 1).length,
  );
  await page.selectOption("#query-select", "C0045");
  await audit();
  await page.locator("#query-panel h2").click();
  await screenshot("Atlas-held-out-comparison", true);
  await page.click("#locate");
  await page.waitForSelector("#plot svg");
  assert.equal(await page.locator("#block-select").inputValue(), "C0045");
  assert.equal(await page.locator('[aria-current="page"]').innerText(), "Map");
  await page.locator('nav a[href="#transfer"]').click();
  await page.getByRole("link", { name: /Original experiment/ }).click();
  await page.selectOption("#query-filter", "all");
  await page.selectOption("#query-select", "C0034");
  await page.click("#locate");
  assert.equal(await page.locator("#block-select").inputValue(), "C0034");
  assert.match(await page.locator("#map-sub").innerText(), /30–80/);
  await page.locator('nav a[href="#transfer"]').click();
  for (const [panel, cohort] of [
    ["bonobo", "all"],
    ["bonobo", "ambiguous"],
    ["originalSpecies", "all"],
    ["originalSpecies", "ambiguous"],
  ]) {
    await page.selectOption("#study-panel", panel);
    await page.selectOption("#study-cohort", cohort);
    const current = study.panels[panel][cohort];
    for (const [method, m] of Object.entries(current.methods)) {
      const cell = page.locator('[data-study-metric="' + method + '"]');
      assert.ok(
        (await cell.textContent()).includes(m.top1 + " / " + current.n),
      );
    }
  }
  await page.selectOption("#study-panel", "bonobo");
  await page.selectOption("#study-cohort", "all");
  await page.locator("#study-query summary").click();
  await page.selectOption("#transfer-query", "TB0033");
  assert.match(await page.locator("#transfer-readout").innerText(), /TB0034/);
  assert.match(await page.locator("#transfer-readout").innerText(), /0.709/);
  await page.locator("h1").click();
  await audit();
  await screenshot("Atlas-transfer-study", true);
  await page.setViewportSize({ width: 320, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await audit();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click("#view-ribbons");
  await page.waitForSelector(".fiber.active");
  assert.equal(await page.inputValue("#match-chrom"), "10");
  assert.equal(await page.inputValue("#match-query"), "TB0033");
  await page.emulateMedia({ media: "print" });
  assert.ok(await page.locator(".match-figure").isVisible());
  assert.equal(await page.locator(".match-mode").isVisible(), false);
  await page.emulateMedia({ media: "screen" });
  await page.locator('nav a[href="#sources"]').click();
  await page
    .getByRole("heading", { name: "Assemblies", exact: true })
    .waitFor();
  await audit();
  await page.locator('nav a[href="#atlas"]').click();
  await page.locator('[data-chr="8"]').click();
  for (const width of [1440, 1024, 768, 535, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForFunction(
      () =>
        document.querySelector("#plot svg").viewBox.baseVal.width ===
        Math.round(
          document.querySelector("#plot").getBoundingClientRect().width,
        ),
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "horizontal overflow at " + width,
    );
    if (width === 390) {
      await audit();
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[data-chr="12"]').click();
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator("#plot svg").isVisible(), true);
  assert.equal(await page.locator(".tools").isVisible(), false);
  if (capture)
    await page.pdf({
      path: path.join(root, "work/print-check.pdf"),
      preferCSSPageSize: true,
      printBackground: true,
    });
  await page.emulateMedia({ media: "screen" });
  // The standalone edition must work on disk with all remote requests blocked.
  await page.locator('nav a[href="#matches"]').click();
  await checkSight();
  await ctx.setOffline(true);
  await page.goto("about:blank");
  await page.goto(researchAtlas + "#matches");
  await page.locator(".fiber.active").waitFor();
  await page.click("#mode-published");
  assert.equal(
    await page.locator("#mode-published").getAttribute("aria-pressed"),
    "true",
  );
  await page.locator('nav a[href="#atlas"]').click();
  await page.locator("#plot svg").waitFor();
  await page.click("#zoom-in");
  assert.equal(await page.locator("#zoom-level").innerText(), "2×");
  await page.click("#compare-block");
  await page.waitForSelector("#query-panel");
  assert.equal(await page.locator("#query-select").inputValue(), "C0114");
  await page.locator('nav a[href="#transfer"]').click();
  await page.locator("#study-panel").waitFor();
  assert.match(await page.locator(".study-qualifier").innerText(), /6.16/);
  await page.locator('nav a[href="#matches"]').click();
  await checkSight(true);
  await page.locator('nav a[href="#strands"]').click();
  assert.ok(await page.locator('nav a[href="#matches"]').isVisible());
  await page.click("#strand-open");
  assert.equal(await page.locator("#strand-picker a").count(), 0);
  await page.locator(".strand-note summary").click();
  assert.equal(await page.locator("#strand-region").inputValue(), "TB0003");
  await page.goto(
    pathToFileURL(path.join(root, "outputs/Linked-DNA-strands.html")).href,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('link[rel="canonical"]').count(), 0);
  assert.match(
    await page.locator('link[rel="icon"]').getAttribute("href"),
    /^data:image\/png;base64,/,
  );
  await checkStrands();
  await checkMultiSpecies(false);
  await checkVertebrates();
  await page.goto(pathToFileURL(path.join(root, "outputs/Linked-DNA-strands.html")).href + "?alignment=gap&column=15");
  await stripColumns.waitFor();
  assert.ok(await strandStage.isVisible());
  assert.equal(await stripColumns.getByRole("option").count(), 41);
  assert.deepEqual(await gapRowNames(), ["Human", "Zebrafish", "Chicken", "Common frog"]);
  assert.match(await stripSelection().getAttribute("aria-label"), /Common frog, gap/);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed desktop, compact, keyboard, accessibility, print, offline, retrieval and chart checks.",
  );
} finally {
  await browser?.close();
  server.kill();
}
