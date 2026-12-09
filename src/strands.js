import { alignedReferences, compareBases, complement } from "./reference.js";
import { makeStrandScene, sceneColors, elementColors } from "./strand-scene.js";
import { strandNames, strandCatalog } from "./species.js";
const speciesArt = (key) =>
  `<img class="species-art" src="src/species/${key}.svg" alt="" draggable="false">`;
const printBp = new Intl.NumberFormat("en-US");
const bounded = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function strandPosition(starts, width, reverse, offset) {
  const i = bounded(Math.round(offset), 0, width - 1);
  // Chain intervals are zero-based, half-open. Show one-based base addresses.
  return [starts[0] + i + 1, starts[1] + (reverse ? width - 1 - i : i) + 1];
}

const strandIcon =
  '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M7 3c0 12 18 14 18 26M25 3C25 15 7 17 7 29M9 8h14M11 11h10M11 21h10M9 24h14"/></svg>';
const menuIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M8 12h12M4 17h16"/></svg>';

const differenceIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 9h14M5 15h14M15.5 5.5l-7 13"/></svg>';
const chevronIcon =
  '<svg aria-hidden="true" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 7 4 4 4-4"/></svg>';
const atlasIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M4 5h16M4 19h16M7 5c0 7 10 7 10 14M12 5c0 7-5 7-5 14M17 5c0 7 3 7 3 14"/></svg>';

export function mountStrands(
  view,
  windows,
  references,
  records,
  initial,
  onSelect,
  mammals,
) {
  const options = strandCatalog(windows, references, records, mammals);
  const byID = new Map(options.map((b) => [b.id, b]));
  let editing = null;
  let record = options.find((b) => b.id === initial) || byID.get("TB0010");
  const limit = windows.width - 1;
  let offset = limit / 2,
    angle = 0.25,
    pin = null,
    hover = null,
    drag = null;
  view.innerHTML = `<section class="strand-room" aria-label="DNA strand viewer"><h1 class="sr">DNA strand atlas</h1>
   <div class="strand-stage">
    <canvas class="strand-guide" aria-hidden="true"></canvas><canvas class="strand-canvas" aria-hidden="true"></canvas>
    <div class="strand-identities" aria-hidden="true">${[0, 1].map((side) => `<div class="strand-identity" data-label="${side}"><i></i><span></span><small></small></div>`).join("")}</div>
    <p id="strand-instructions" class="sr">Drag vertically to move along the alignment. Drag sideways to rotate. Use up and down arrows for position, left and right for rotation. Press Enter to inspect.</p>
    ${["human", "ape"].map((s, i) => `<button class="strand-object" data-side="${i}" aria-label="Inspect ${s} strand" aria-controls="strand-info" aria-describedby="strand-instructions"></button>`).join("")}
    <div class="strand-tags" aria-hidden="true"><span class="strand-base-tag"></span><span class="strand-base-tag"></span></div>
    <div id="strand-info" class="strand-info" role="status" aria-atomic="true" hidden>
      <div class="strand-info-head"><span id="strand-component">Aligned position</span><span id="strand-index"></span></div>
      <strong id="strand-agreement"></strong>
      <div class="strand-location"><span id="strand-name"></span><strong id="strand-address"></strong><small id="strand-human-assembly"></small><div class="strand-letters" id="strand-human-letters"></div></div>
      <div class="strand-location"><span id="strand-partner"></span><strong id="strand-partner-address"></strong><small id="strand-ape-assembly"></small><div class="strand-letters" id="strand-ape-letters"></div></div><p id="strand-reading"></p>
    </div>
   </div>
   <div class="strand-dock"><div class="strand-dock-main"><button id="strand-open" aria-haspopup="dialog" aria-controls="strand-picker"><span class="strand-mark">${strandIcon}</span><span class="strand-dock-copy"><strong id="strand-pair"></strong><span id="strand-pair-chr"></span></span><span class="strand-menu-icon">${menuIcon}</span></button>
    <button type="button" class="difference-button" id="strand-next-difference" aria-label="Next difference" title="Next difference">${differenceIcon}</button></div>
   </div>
   <dialog id="strand-picker" aria-labelledby="strand-menu-title"><div class="strand-dialog-head"><h2 id="strand-menu-title">Compare species</h2><button class="strand-close" aria-label="Close selection">×</button></div>
    <div class="species-pair">${[0, 1].map((side) => `<button type="button" id="${side ? "strand-species" : "strand-left"}" class="species-slot" aria-expanded="false" aria-controls="species-gallery"><span class="species-slot-icon"></span><span class="species-slot-name"></span>${chevronIcon}</button>`).join('<button type="button" id="strand-swap" aria-label="Swap species">⇄</button>')}</div>
    <fieldset id="species-gallery" class="species-gallery" hidden><legend id="species-prompt" class="sr"></legend><div>${Object.entries(
      strandNames,
    )
      .map(
        ([key, name]) =>
          `<button type="button" data-animal="${key}">${speciesArt(key)}<span>${name}</span></button>`,
      )
      .join("")}</div></fieldset>
    <fieldset class="strand-display"><legend class="sr">Display</legend><div class="strand-switch"><label><input type="radio" name="representation" value="spiral" checked><span>Spiral</span></label><label><input type="radio" name="representation" value="atoms"><span>Atoms</span></label></div></fieldset>
    <div class="strand-key" id="strand-key"></div>
    <div class="strand-form"><div class="strand-selects"><label>Chromosome<select id="strand-chrom"></select></label><label>Region<select id="strand-region"></select></label></div>
    <div class="strand-differences"><span id="strand-summary" aria-live="polite"></span><svg id="difference-track" aria-hidden="true" viewBox="0 0 ${windows.width} 10" preserveAspectRatio="none"><path class="difference-track-line" d="M.5 5H${windows.width - 0.5}"/><path id="difference-marks"/><circle id="difference-cursor" r="1.5" cy="5"/></svg><button type="button" class="difference-button" id="strand-picker-difference" aria-label="Next difference" title="Next difference">${differenceIcon}</button></div>
    <details class="strand-note"><summary>Position</summary><div class="strand-direction" id="strand-orientation"></div>
    <div class="strand-readouts"><div><span id="strand-human-name"></span><output id="strand-human-bp"></output></div><div><span id="strand-ape-name"></span><output id="strand-ape-bp"></output></div></div>
    <div class="strand-controls"><label for="strand-offset">Position</label><input id="strand-offset" type="range" min="0" max="${limit}" step="1"><span id="strand-count"></span></div></details></div>
    <div class="strand-menu-foot"><a id="strand-atlas-link" aria-label="Chromosome atlas" title="Chromosome atlas" href="${onSelect ? "#matches" : "https://marinjursic.github.io/comparative-chromosome-atlas/#matches"}">${atlasIcon}</a><button type="button" id="strand-done">View strands</button></div>
   </dialog></section>`;
  const el = (s) => view.querySelector(s),
    stage = el(".strand-stage"),
    dialog = el("#strand-picker"),
    slider = el("#strand-offset"),
    gallery = el("#species-gallery"),
    speciesButtons = [...view.querySelectorAll(".species-slot")],
    animalButtons = [...gallery.querySelectorAll("[data-animal]")],
    differenceButtons = [...view.querySelectorAll(".difference-button")];
  const targets = Array.from(view.querySelectorAll(".strand-object"));
  const scene = makeStrandScene(stage, windows.width, record.bases);
  let aligned, differences;
  const letterNames = {
    A: "Adenine",
    C: "Cytosine",
    G: "Guanine",
    T: "Thymine",
  };
  function letterStrip(row, index) {
    return Array.from({ length: 7 }, (_, k) => {
      const base = row[index + k - 3];
      const tile = document.createElement("span");
      tile.textContent = base || "·";
      if (base) tile.dataset.base = base;
      if (k === 3) tile.className = "current";
      return tile;
    });
  }
  const names = () => [strandNames[record.left], strandNames[record.species]];
  const chroms = () => [record.chr, record.apeChr];
  const coordinates = (index = offset) =>
    strandPosition(record.starts, windows.width, record.strand === "-", index);
  const getInfo = () => pin ?? hover;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let pointer = null,
    animation = 0,
    lastTime = 0,
    points;
  const tags = Array.from(view.querySelectorAll(".strand-base-tag"));
  let infoKey = "";
  let lastCardX = 0,
    lastCardY = 0;
  function showInfo() {
    const probe = getInfo(),
      card = el("#strand-info");
    const cardWasHidden = card.hidden;
    if (cardWasHidden !== !probe) {
      card.hidden = !probe;
      stage.classList.toggle("inspecting", Boolean(probe));
    }
    targets.forEach((b, i) => {
      const value = String(pin?.side === i);
      if (b.getAttribute("aria-pressed") !== value)
        b.setAttribute("aria-pressed", value);
    });
    if (!probe || !points) return;
    let component =
      letterNames[probe.component] ||
      probe.component ||
      (stage.dataset.representation === "spiral"
        ? letterNames[aligned[probe.side][probe.index]]
        : null) ||
      "Base pair";
    if (probe.atom) {
      if (component === "Backbone")
        component = /^(P|OP[12])$/.test(probe.atom) ? "Phosphate" : "Sugar";
      component += " " + probe.atom.replace("'", "′");
    }
    const label = names()[probe.side] + " · " + component;
    const heading = el("#strand-component");
    if (heading.textContent !== label) heading.textContent = label;
    const key = record.id + "/" + probe.index;
    if (key !== infoKey) {
      infoKey = key;
      const values = coordinates(probe.index);
      const h = aligned[0][probe.index],
        a = aligned[1][probe.index];
      el("#strand-agreement").textContent = compareBases(h, a);
      const strips = [el("#strand-human-letters"), el("#strand-ape-letters")];
      strips.forEach((strip, side) => {
        strip.replaceChildren(...letterStrip(aligned[side], probe.index));
        strip.setAttribute(
          "aria-label",
          names()[side] + " aligned base " + aligned[side][probe.index],
        );
      });
      el("#strand-reading").textContent =
        record.strand === "-"
          ? names()[1] +
            " reference " +
            record.bases[1][limit - probe.index] +
            " reads as " +
            a +
            " on the reverse strand."
          : "Both rows read on the forward strand.";
      el("#strand-index").textContent = probe.index + 1 + " / " + windows.width;
      el("#strand-name").textContent = names()[0] + " · chr " + record.chr;
      el("#strand-partner").textContent =
        names()[1] + " · chr " + record.apeChr;
      el("#strand-address").textContent = printBp.format(values[0]) + " bp";
      el("#strand-partner-address").textContent =
        printBp.format(values[1]) + " bp";
      el("#strand-human-assembly").textContent = record.assembly;
      el("#strand-ape-assembly").textContent = record.acc;
    }
    const w = stage.clientWidth,
      h = stage.clientHeight;
    const scale = scene.dimensions().scale;
    const complementary =
      probe.half != null &&
      probe.half !== Number(probe.side === 1 && record.strand === "-");
    tags.forEach((tag, side) => {
      const reading = aligned[side][probe.index];
      const letter = complementary ? complement(reading) : reading;
      if (tag.textContent !== letter) {
        tag.textContent = letter;
        tag.style.setProperty(
          "--base-tag-color",
          sceneColors["ACGT".indexOf(letter)] || "#64748b",
        );
      }
      const px = bounded(
        points[side][0] + (side ? -1 : 1) * scale * 0.96,
        17,
        w - 17,
      );
      const py = bounded(points[side][1], 16, h - 16);
      tag.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    });
    const [x, y] = (!pin && pointer) || points[probe.side];
    const inset = 12,
      gap = 14;
    const minY = 62,
      maxY = Math.max(minY, h - card.offsetHeight - 98);
    const maxX = w - card.offsetWidth - inset;
    const outward = probe.side ? x + gap : x - gap - card.offsetWidth;
    const above = y - gap - card.offsetHeight,
      below = y + gap;
    const beside = outward >= inset && outward <= maxX;
    let px = beside ? outward : x - card.offsetWidth / 2;
    let py = beside ? y - 24 : below <= maxY ? below : above;
    if (!beside && py < minY) {
      // Short viewports may have room beside the hit only toward the center.
      px = probe.side ? x - gap - card.offsetWidth : x + gap;
      py = y - 24;
    }
    px = bounded(px, inset, Math.max(inset, maxX));
    py = bounded(py, minY, maxY);
    // Keep an inspected pair attached to its helix when switching sides or windows.
    card.classList.toggle(
      "following",
      card.dataset.side === String(probe.side) &&
        !cardWasHidden &&
        Math.abs(px - lastCardX) + Math.abs(py - lastCardY) < 80,
    );
    card.dataset.side = String(probe.side);
    card.style.transform = `translate3d(${px}px,${py}px,0)`;
    lastCardX = px;
    lastCardY = py;
  }
  function draw() {
    points = scene.render(offset, record.strand === "-", angle, getInfo());
  }
  function inspect(next) {
    if (pin) return;
    if (
      next?.index === hover?.index &&
      next?.side === hover?.side &&
      next?.feature === hover?.feature &&
      next?.component === hover?.component &&
      next?.atom === hover?.atom
    ) {
      if (next && pointer) showInfo();
      return;
    }
    hover = next;
    draw();
    showInfo();
  }
  function paint() {
    const coords = coordinates(),
      d = scene.dimensions();
    targets.forEach((button, side) => {
      button.style.left = d.centers[side] - d.scale + "px";
      button.style.width = 2 * d.scale + "px";
    });
    slider.value = Math.round(offset);
    el("#difference-cursor").setAttribute("cx", Number(slider.value) + 0.5);
    el("#strand-count").textContent =
      Math.round(offset) + 1 + " / " + windows.width;
    el("#strand-human-bp").textContent = printBp.format(coords[0]) + " bp";
    el("#strand-ape-bp").textContent = printBp.format(coords[1]) + " bp";
    slider.setAttribute(
      "aria-valuetext",
      el("#strand-count").textContent +
        ". " +
        names()[0] +
        " " +
        coords[0] +
        ". " +
        names()[1] +
        " " +
        coords[1],
    );
    draw();
    showInfo();
  }
  let turnFrame = 0,
    turnGoal = null,
    dragFrame = 0;
  function cancelTurn() {
    cancelAnimationFrame(turnFrame);
    turnGoal = null;
  }
  function turnBy(delta) {
    const goal = (turnGoal ?? angle) + delta;
    cancelTurn();
    if (motion.matches) {
      angle = goal;
      paint();
      return;
    }
    turnGoal = goal;
    const from = angle,
      start = performance.now();
    function step(time) {
      const t = bounded((time - start) / 210, 0, 1);
      angle = from + (goal - from) * (1 - (1 - t) ** 3);
      draw();
      if (getInfo()) showInfo();
      if (t < 1) turnFrame = requestAnimationFrame(step);
      else turnGoal = null;
    }
    turnFrame = requestAnimationFrame(step);
  }
  function rotateFrame(time) {
    if (lastTime && !drag && turnGoal === null) {
      angle = (angle + Math.min(time - lastTime, 50) * 0.00029) % (2 * Math.PI);
      draw();
      if (pointer && !pin) {
        const next = scene.pick(pointer[0], pointer[1]);
        if (
          next?.index !== hover?.index ||
          next?.side !== hover?.side ||
          next?.feature !== hover?.feature ||
          next?.component !== hover?.component ||
          next?.atom !== hover?.atom
        )
          inspect(next);
      }
      if (getInfo()) showInfo();
    }
    lastTime = time;
    animation = requestAnimationFrame(rotateFrame);
  }
  function syncMotion() {
    cancelAnimationFrame(animation);
    lastTime = 0;
    if (motion.matches && turnGoal !== null) {
      angle = turnGoal;
      cancelTurn();
      paint();
    }
    if (!document.hidden && !motion.matches)
      animation = requestAnimationFrame(rotateFrame);
  }
  motion.addEventListener("change", syncMotion);
  document.addEventListener("visibilitychange", syncMotion);
  function setOptions(select, items, value) {
    select.replaceChildren(...items.map(([v, t]) => new Option(t, v)));
    select.value = String(value);
  }
  function setSpeciesPicker(side, focus = false) {
    editing = side;
    const keys = [record.left, record.species];
    speciesButtons.forEach((button, i) => {
      button.querySelector(".species-slot-icon").innerHTML = speciesArt(
        keys[i],
      );
      button.querySelector(".species-slot-name").textContent = names()[i];
      button.setAttribute(
        "aria-label",
        `${i ? "Right" : "Left"} species, ${names()[i]}`,
      );
      button.setAttribute("aria-expanded", String(i === side));
    });
    gallery.hidden = side === null;
    if (side === null) return;
    el("#species-prompt").textContent =
      `Choose ${side ? "right" : "left"} species`;
    for (const button of animalButtons) {
      const current = button.dataset.animal === keys[side];
      button.disabled = button.dataset.animal === keys[1 - side];
      button.setAttribute("aria-pressed", String(current));
      button.tabIndex = current ? 0 : -1;
      if (current && focus) button.focus();
    }
  }
  function showKey(mode) {
    const atoms = mode === "atoms";
    const symbols = atoms ? ["C", "N", "O", "P"] : ["A", "C", "G", "T"];
    const pigments = atoms ? elementColors : sceneColors;
    const meanings = atoms
      ? ["Carbon", "Nitrogen", "Oxygen", "Phosphorus"]
      : ["Adenine", "Cytosine", "Guanine", "Thymine"];
    el("#strand-key").innerHTML =
      `<span>${atoms ? "Elements" : "Bases"}</span><span class="strand-bases">${symbols.map((v, i) => `<span title="${meanings[i]}" aria-label="${meanings[i]}"><i style="--pigment:${pigments[i]}"></i>${v}</span>`).join("")}</span>`;
  }
  function choose(b, update = true, position = limit / 2) {
    cancelTurn();
    pointer = null;
    record = b;
    offset = position;
    pin = null;
    hover = null;
    const pair = b.bases;
    aligned = alignedReferences(pair, b.strand === "-");
    differences = [];
    let called = 0;
    for (let i = 0; i < windows.width; i++) {
      const match = compareBases(aligned[0][i], aligned[1][i]);
      if (match !== "Unresolved base") called++;
      if (match === "Different bases") differences.push(i);
    }

    for (const button of differenceButtons)
      button.hidden = differences.length === 0;
    el("#difference-marks").setAttribute(
      "d",
      differences.map((i) => `M${i + 0.5} 1v8`).join(" "),
    );
    el("#difference-track").toggleAttribute("hidden", !differences.length);
    scene.setLetters(pair);
    const name = names()[1];
    const percent = called
      ? (((called - differences.length) * 100) / called).toFixed(1) + "%"
      : "—";
    el("#strand-summary").textContent =
      percent + " match · " + (called - differences.length) + "/" + called;
    view.querySelectorAll(".strand-identity").forEach((label, side) => {
      label.firstElementChild.innerHTML = speciesArt(side ? b.species : b.left);
      label.querySelector("span").textContent = names()[side];
      label.lastElementChild.textContent = "Chr " + chroms()[side];
    });
    const cohort = options.filter(
      (x) => x.left === b.left && x.species === b.species,
    );
    const chromosomes = [...new Set(cohort.map((x) => x.chr))].sort((a, b) =>
      a.localeCompare(b, "en", { numeric: true }),
    );
    setOptions(
      el("#strand-chrom"),
      chromosomes.map((v) => [v, "Chr " + v]),
      b.chr,
    );
    const regions = cohort.filter((x) => x.chr === b.chr);
    setOptions(
      el("#strand-region"),
      regions.map((x) => [
        x.id,
        x.locus + " · " + printBp.format(x.starts[0] + 1),
      ]),
      b.id,
    );
    setSpeciesPicker(editing);
    el("#strand-pair").textContent = names()[0] + " × " + name;
    el("#strand-open").setAttribute(
      "aria-label",
      "Select strands, " +
        names()[0] +
        " and " +
        name +
        ", chromosomes " +
        b.chr +
        " and " +
        b.apeChr,
    );
    el("#strand-pair-chr").textContent =
      percent + " match · " + windows.width + " bp";
    el("#strand-orientation").textContent =
      b.strand === "-" ? "Opposite directions" : "Same direction";
    el("#strand-human-name").textContent = names()[0] + " · chr " + b.chr;
    el("#strand-ape-name").textContent = name + " · chr " + b.apeChr;
    targets.forEach((btn, side) =>
      btn.setAttribute(
        "aria-label",
        "Inspect " + names()[side] + " chromosome " + chroms()[side],
      ),
    );
    if (update) onSelect?.(records[b.source], b.id);
    paint();
    if (update && !motion.matches) {
      stage.animate([{ opacity: 0.6 }, { opacity: 1 }], {
        duration: 200,
        easing: "ease-out",
      });
    }
  }
  function changePair(left, right) {
    const list = options.filter((x) => x.left === left && x.species === right);
    const shared = list.find((x) => x.locus === record.locus);
    if (shared)
      choose(
        shared,
        true,
        shared.leftDirection === record.leftDirection ? offset : limit - offset,
      );
    else choose(list.find((x) => x.chr === record.chr) || list[0]);
  }
  for (const [side, button] of speciesButtons.entries()) {
    button.onclick = () =>
      setSpeciesPicker(editing === side ? null : side, editing !== side);
  }
  el("#strand-swap").onclick = () => {
    setSpeciesPicker(null);
    changePair(record.species, record.left);
  };
  gallery.onclick = (event) => {
    const button = event.target.closest("[data-animal]");
    if (!button || button.disabled || editing === null) return;
    const side = editing;
    const value = button.dataset.animal;
    setSpeciesPicker(null);
    if (value !== (side ? record.species : record.left))
      changePair(side ? record.left : value, side ? value : record.species);
    speciesButtons[side].focus();
  };
  gallery.onkeydown = (event) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    const step = steps[event.key];
    const current = animalButtons.indexOf(event.target);
    if (current < 0 || (!step && event.key !== "Home" && event.key !== "End"))
      return;
    event.preventDefault();
    let next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? animalButtons.length - 1
          : (current + step + animalButtons.length) % animalButtons.length;
    const increment = event.key === "End" || step < 0 ? -1 : 1;
    while (animalButtons[next].disabled)
      next = (next + increment + animalButtons.length) % animalButtons.length;
    for (const [i, button] of animalButtons.entries())
      button.tabIndex = i === next ? 0 : -1;
    animalButtons[next].focus();
  };
  dialog.addEventListener("cancel", (event) => {
    if (editing === null) return;
    event.preventDefault();
    const button = speciesButtons[editing];
    setSpeciesPicker(null);
    button.focus();
  });
  dialog.addEventListener("close", () => {
    if (editing !== null) setSpeciesPicker(null);
  });
  el("#strand-chrom").onchange = (e) =>
    choose(
      options.find(
        (x) =>
          x.left === record.left &&
          x.species === record.species &&
          x.chr === e.target.value,
      ),
    );
  el("#strand-region").onchange = (e) => choose(byID.get(e.target.value));
  showKey("spiral");
  el(".strand-display").onchange = (event) => {
    el(".strand-blend")?.remove();
    let previous;
    if (!motion.matches) {
      // Capture immediately after drawing, while WebGL's drawing buffer is valid.
      draw();
      const mesh = el(".strand-canvas"),
        guide = el(".strand-guide");
      previous = document.createElement("canvas");
      previous.className = "strand-blend";
      previous.setAttribute("aria-hidden", "true");
      previous.width = mesh.width;
      previous.height = mesh.height;
      const snapshot = previous.getContext("2d");
      snapshot.drawImage(guide, 0, 0, previous.width, previous.height);
      if (!mesh.classList.contains("lost")) snapshot.drawImage(mesh, 0, 0);
      mesh.after(previous);
    }
    scene.setMode(event.target.value);
    showKey(event.target.value);
    if (pin) pin = { side: pin.side, index: pin.index };
    hover = null;
    infoKey = "";
    paint();
    if (previous) {
      const timing = { duration: 240, easing: "ease-in-out" };
      previous.animate([{ opacity: 1 }, { opacity: 0 }], timing).finished.then(
        () => previous.remove(),
        () => previous.remove(),
      );
      for (const layer of stage.querySelectorAll(
        ".strand-canvas,.strand-guide",
      ))
        layer.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    }
  };
  el("#strand-open").onclick = () => {
    hover = null;
    pointer = null;
    paint();
    dialog.showModal();
  };
  for (const name of [".strand-close", "#strand-done"])
    el(name).onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) {
      const b = dialog.getBoundingClientRect();
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        dialog.close();
    }
  };
  for (const button of differenceButtons)
    button.onclick = () => {
      if (!differences.length) return;
      offset =
        differences.find((i) => i > Math.round(offset)) ?? differences[0];
      pin = { side: 0, index: offset };
      pointer = hover = null;
      if (dialog.open) dialog.close();
      paint();
    };
  slider.oninput = () => {
    offset = Number(slider.value);
    pin = hover = null;
    paint();
  };
  for (const [side, b] of targets.entries()) {
    b.onfocus = () => {
      if (b.matches(":focus-visible"))
        inspect({ side, index: Math.round(offset) });
    };
    b.onblur = () => inspect(null);
    b.onclick = (e) => {
      if (e.detail !== 0) return;
      pin = pin?.side === side ? null : { side, index: Math.round(offset) };
      hover = null;
      paint();
    };
    b.onkeydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const sign = side && record.strand === "-" ? -1 : 1;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turnBy(((e.key === "ArrowLeft" ? -1 : 1) * Math.PI) / 12);
        return;
      }
      if (e.key === "ArrowUp")
        offset = bounded(Math.round(offset) + sign, 0, limit);
      else if (e.key === "ArrowDown")
        offset = bounded(Math.round(offset) - sign, 0, limit);
      else if (e.key === "Home") offset = 0;
      else if (e.key === "End") offset = limit;
      else if (e.key === "Escape") {
        pin = null;
        hover = null;
      } else return;
      e.preventDefault();
      if (e.key !== "Escape") {
        const probe = { side, index: Math.round(offset) };
        if (pin) pin = probe;
        else hover = probe;
      }
      paint();
    };
  }
  stage.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    cancelTurn();
    const rect = stage.getBoundingClientRect();
    pointer = null;
    const hit = scene.pick(
      e.clientX - rect.left,
      e.clientY - rect.top,
      e.pointerType === "touch",
    );
    const side = hit?.side ?? Number(e.clientX - rect.left > rect.width / 2);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      angle,
      offset,
      side,
      hit,
      active: false,
    };
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    if (!drag) {
      if (e.pointerType !== "touch") {
        const rect = stage.getBoundingClientRect();
        pointer = [e.clientX - rect.left, e.clientY - rect.top];
        inspect(scene.pick(...pointer));
      }
      return;
    }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.active && Math.hypot(dx, dy) < 4) return;
    if (!drag.active) {
      drag.active = true;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "rotate" : "slide";
      pin = null;
      hover = null;
      stage.classList.add("dragging");
      showInfo();
    }
    if (drag.axis === "rotate")
      angle = drag.angle + dx / Math.max(55, scene.dimensions().scale * 1.2);
    else
      offset = bounded(
        drag.offset -
          (dy * (drag.side && record.strand === "-" ? -1 : 1)) /
            scene.dimensions().spacing,
        0,
        limit,
      );
    if (!dragFrame)
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        if (drag?.axis === "rotate") draw();
        else paint();
      });
  };
  function finish(e) {
    if (!drag || drag.id !== e.pointerId) return;
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    const last = drag;
    drag = null;
    stage.classList.remove("dragging");
    if (!last.active && e.type === "pointerup") {
      pin =
        last.hit &&
        (pin?.index !== last.hit.index ||
          pin?.side !== last.hit.side ||
          pin?.feature !== last.hit.feature)
          ? last.hit
          : null;
      if (pin) targets[pin.side].focus({ preventScroll: true });
      hover = null;
    }
    offset = Math.round(offset);
    paint();
    if (stage.hasPointerCapture(e.pointerId))
      stage.releasePointerCapture(e.pointerId);
  }
  stage.onpointerleave = () => {
    pointer = null;
    inspect(null);
  };
  stage.onpointerup = finish;
  stage.onpointercancel = finish;
  stage.onlostpointercapture = finish;
  choose(record, false);
  syncMotion();
  const observe = new ResizeObserver(paint);
  observe.observe(stage);
  return () => {
    cancelTurn();
    cancelAnimationFrame(dragFrame);
    cancelAnimationFrame(animation);
    motion.removeEventListener("change", syncMotion);
    document.removeEventListener("visibilitychange", syncMotion);
    observe.disconnect();
    if (dialog.open) dialog.close();
    scene.dispose();
  };
}
