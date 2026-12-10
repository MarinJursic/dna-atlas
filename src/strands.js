import {
  compareColumn,
  complement,
  orientReference,
  referenceIndex,
} from "./reference.js";
import { makeStrandScene, sceneColors, elementColors } from "./strand-scene.js";
import { strandNames, strandCatalog } from "./species.js";
import { mountAlignmentStrip } from "./alignment-strip.js";
const speciesArt = (key) =>
  `<img class="species-art" src="src/species/${key}.svg" alt="" draggable="false">`;
const printBp = new Intl.NumberFormat("en-US");
const bounded = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const speciesKeys = Object.keys(strandNames);
const slotIds = [
  "strand-left",
  "strand-species",
  "strand-third",
  "strand-fourth",
];
const slotNames = ["First", "Second", "Third", "Fourth"];
const renderSlots = (html) => slotIds.map(html).join("");
const choice = (name, value, label, checked = false, accessibleName = "") =>
  `<label><input type="radio" name="${name}" value="${value}"${checked ? " checked" : ""}${accessibleName ? ` aria-label="${accessibleName}"` : ""}><span>${label}</span></label>`;

export function strandPosition(starts, width, reverse, offset) {
  const i = bounded(Math.round(offset), 0, width - 1);
  const directions = Array.isArray(reverse) ? reverse : [false, reverse];
  // Chain intervals are zero-based, half-open. Show one-based base addresses.
  return starts.map(
    (start, side) => start + referenceIndex(i, width, directions[side]) + 1,
  );
}

const strandIcon =
  '<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M7 3c0 12 18 14 18 26M25 3C25 15 7 17 7 29M9 8h14M11 11h10M11 21h10M9 24h14"/></svg>';
const menuIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M8 12h12M4 17h16"/></svg>';

const differenceIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M5 9h14M5 15h14M15.5 5.5l-7 13"/></svg>';
const alignmentIcon =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M3 5.5h8m3 0h3m-14 4.5h3m3 0h8M3 14.5h8m3 0h3"/></svg>';
const chevronIcon =
  '<svg aria-hidden="true" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 7 4 4 4-4"/></svg>';

export function mountStrands(
  view,
  windows,
  references,
  records,
  initial,
  onSelect,
  catalogs,
  initialSelection,
) {
  const options = strandCatalog(windows, references, records, ...catalogs);
  const byID = new Map(options.map((b) => [b.id, b]));
  const gap = catalogs.find((catalog) => catalog.gapExample)?.gapExample;
  const example = gap && {
    name: gap.name,
    rows: Object.fromEntries(Object.entries(gap.rows).map(([key, row]) => [
      key, { ...row, name: strandNames[key], reverse: row.strand < 0, bases: row.aligned },
    ])),
  };
  const link = document.body.dataset.edition === "research"
    ? new URLSearchParams()
    : new URLSearchParams(location.search);
  const gapLink = link.get("alignment") === "gap";
  // Links from the first PAX6 release named the four-species example implicitly.
  const linkedSpecies = link.get("species")?.split(",") ??
    (gapLink ? ["human", "zebrafish", "chicken", "frog"] : []);
  const linkedRecord = byID.get(link.get("region")) ??
    (gapLink ? byID.get(`PAX6-vertebrates-${linkedSpecies.slice(0, 2).join("-")}`) : null);
  const linkedPosition = Number(link.get("column")) - 1;
  const validSpecies = linkedRecord &&
    linkedSpecies.length >= 2 && linkedSpecies.length <= 4 &&
    new Set(linkedSpecies).size === linkedSpecies.length &&
    linkedSpecies[0] === linkedRecord.left && linkedSpecies[1] === linkedRecord.species &&
    linkedSpecies.slice(2).every((key) => byID.has(`${linkedRecord.locus}-${linkedRecord.left}-${key}`));
  const validLink = validSpecies && link.get("alignment") === "linked" &&
    Number.isInteger(linkedPosition) && linkedPosition >= 0 && linkedPosition < windows.width;
  const validGap = gapLink && validSpecies && linkedSpecies.every((key) => gap?.rows[key]);
  let editing = null;
  let record = ((validLink || validGap) && linkedRecord) || byID.get(initial) || byID.get("TB0010");
  let selected = validLink || validGap ? linkedSpecies : (initialSelection ?? [record.left, record.species]);
  const limit = windows.width - 1;
  let offset = limit / 2,
    angle = 0.25,
    pin = null,
    hover = null,
    drag = null;
  view.innerHTML = `<section class="strand-room" aria-label="DNA strand viewer"><h1 class="sr">DNA strand atlas</h1>
   <div class="strand-stage">
    <canvas class="strand-guide" aria-hidden="true"></canvas><canvas class="strand-canvas" aria-hidden="true"></canvas>
    <div class="strand-identities" aria-hidden="true">${renderSlots((_, side) => `<div class="strand-identity" data-label="${side}"><i></i><span></span><small></small></div>`)}</div>
    <p id="strand-instructions" class="sr">Drag vertically to move along the alignment. Drag sideways to rotate. Use up and down arrows for position, left and right for rotation. Press Enter to inspect.</p>
    ${renderSlots((_, side) => `<button class="strand-object" data-side="${side}" aria-controls="strand-info" aria-describedby="strand-instructions"></button>`)}
    <div class="strand-tags" aria-hidden="true">${renderSlots(() => `<span class="strand-base-tag"></span>`)}</div>
    <div id="strand-info" class="strand-info" role="status" aria-atomic="true" hidden>
      <div class="strand-info-head"><span id="strand-component">Aligned position</span><span id="strand-index"></span></div>
      <strong id="strand-agreement"></strong>
      ${renderSlots((_, side) => {
        const address = ["strand-address", "strand-partner-address"][side];
        const letters = ["strand-human-letters", "strand-ape-letters"][side];
        return `<div class="strand-location"><span></span><strong${address ? ` id="${address}"` : ""}></strong><small></small><div class="strand-letters"${letters ? ` id="${letters}"` : ""}></div></div>`;
      })}<p id="strand-reading"></p>
    </div>
   </div>
   <div class="strand-dock"><div class="strand-dock-main"><button id="strand-open" aria-haspopup="dialog" aria-controls="strand-picker"><span class="strand-mark">${strandIcon}</span><span class="strand-dock-copy"><strong id="strand-pair"></strong><span id="strand-pair-chr"></span></span><span class="strand-menu-icon">${menuIcon}</span></button>
    <button type="button" id="strand-alignment-toggle" aria-controls="strand-alignment" aria-expanded="false">${alignmentIcon}<span>Alignment</span></button>
    <button type="button" class="difference-button" id="strand-next-difference" aria-label="Next difference" aria-controls="strand-alignment" aria-expanded="false" title="Next difference">${differenceIcon}</button></div>
   </div>
   <section id="strand-alignment" class="strand-alignment" aria-labelledby="alignment-heading" aria-describedby="alignment-locus" hidden></section>
   <dialog id="strand-picker" aria-labelledby="strand-menu-title"><div class="strand-dialog-head"><h2 id="strand-menu-title">Compare species</h2><fieldset id="strand-size"><legend class="sr">Number of species</legend><div class="strand-switch">${[2, 3, 4].map((size) => choice("strand-size", size, size, size === 2, `Compare ${size} species`)).join("")}</div></fieldset><button class="strand-close" aria-label="Close selection">×</button></div>
    <div class="species-pair">${renderSlots((id, side) => `<button type="button" id="${id}" class="species-slot" aria-expanded="false" aria-controls="species-gallery"><span class="species-slot-icon"></span><span class="species-slot-name"></span>${chevronIcon}</button>${side === 0 ? '<button type="button" id="strand-swap" aria-label="Swap species">⇄</button>' : ""}`)}</div>
    <fieldset id="species-gallery" class="species-gallery" hidden><legend id="species-prompt" class="sr"></legend><div>${Object.entries(
      strandNames,
    )
      .map(
        ([key, name]) =>
          `<button type="button" data-animal="${key}">${speciesArt(key)}<span>${name}</span></button>`,
      )
      .join("")}</div></fieldset>
    <fieldset class="strand-display"><legend class="sr">Display</legend><div class="strand-switch">${choice("representation", "spiral", "Spiral", true)}${choice("representation", "atoms", "Atoms")}</div></fieldset>
    <div class="strand-key" id="strand-key"></div>
    <div class="strand-form"><div class="strand-selects"><label>Chromosome<select id="strand-chrom"></select></label><label>Region<select id="strand-region"></select></label></div>
    <div class="strand-differences"><span id="strand-summary" aria-live="polite"></span><svg id="difference-track" aria-hidden="true" viewBox="0 0 ${windows.width} 10" preserveAspectRatio="none"><path class="difference-track-line" d="M.5 5H${windows.width - 0.5}"/><path id="difference-marks"/><circle id="difference-cursor" r="1.5" cy="5"/></svg><button type="button" class="difference-button" id="strand-picker-difference" aria-label="Next difference" title="Next difference">${differenceIcon}</button></div>
    <details class="strand-note"><summary>Position</summary><div class="strand-direction" id="strand-orientation"></div>
    <div class="strand-readouts">${renderSlots((_, side) => {
      const key = ["strand-human", "strand-ape"][side];
      return `<div><span${key ? ` id="${key}-name"` : ""}></span><output${key ? ` id="${key}-bp"` : ""}></output></div>`;
    })}</div>
    <div class="strand-controls"><label for="strand-offset">Position</label><input id="strand-offset" type="range" min="0" max="${limit}" step="1"><span id="strand-count"></span></div></details></div>
    <div class="strand-menu-foot"><button type="button" id="strand-done">View strands</button></div>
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
  const identities = [...view.querySelectorAll(".strand-identity")];
  const locations = [...view.querySelectorAll(".strand-location")];
  const readouts = [...view.querySelector(".strand-readouts").children];
  const scene = makeStrandScene(stage, windows.width, record.bases);
  const room = el(".strand-room");
  const panel = el("#strand-alignment");
  const difference = el("#strand-next-difference");
  const alignmentToggle = el("#strand-alignment-toggle");
  let stripTrigger = alignmentToggle;
  const alignment = mountAlignmentStrip(panel, {
    example,
    seek(index) {
      offset = index;
      pin = { side: 0, index };
      pointer = hover = null;
      paint();
    },
    close() {
      alignment.close();
      (stripTrigger.hidden ? alignmentToggle : stripTrigger).focus({ preventScroll: true });
      paint();
    },
    changeMode(mode) {
      room.dataset.alignment = mode;
      difference.setAttribute("aria-expanded", String(mode === "linked"));
      alignmentToggle.setAttribute("aria-expanded", String(Boolean(mode)));
      if (mode === "gap" && (pin || hover)) {
        pin = hover = pointer = null;
        paint();
      }
    },
    share(mode, index) {
      const url = new URL("https://dna-atlas.vercel.app/");
      url.searchParams.set("alignment", mode === "gap" ? "gap" : "linked");
      url.searchParams.set("column", index + 1);
      url.searchParams.set("region", record.id);
      url.searchParams.set("species", selected.join(","));
      if (stage.dataset.representation === "atoms") url.searchParams.set("view", "atoms");
      return url.href;
    },
  });
  function openAlignment(trigger = alignmentToggle, mode, column) {
    if (dialog.open) dialog.close();
    stripTrigger = trigger;
    alignment.open(mode, column);
  }
  let rows, aligned, reverse, differences;
  const reflowDuration = 420;
  let reflow = null, layout = null, labelMotion = [];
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
  const nameAt = (side) => strandNames[selected[side]];
  const indexAt = (index, side) =>
    referenceIndex(index, windows.width, reverse[side]);
  const columnAt = (index) => aligned.map((row) => row[index]);
  const coordinates = (index = offset) =>
    strandPosition(
      rows.map((row) => row.start),
      windows.width,
      reverse,
      index,
    );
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
    alignment.sync(probe?.index ?? Math.round(offset));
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
    const label = nameAt(probe.side) + " · " + component;
    const heading = el("#strand-component");
    if (heading.textContent !== label) heading.textContent = label;
    const key = probe.index;
    if (key !== infoKey) {
      infoKey = key;
      const values = coordinates(probe.index);
      const bases = columnAt(probe.index);
      const agreement = compareColumn(bases);
      el("#strand-agreement").textContent =
        rows.length > 2 && agreement === "Same base"
          ? "All share a base"
          : agreement;
      rows.forEach((row, side) => {
        const [name, address, assembly, strip] = locations[side].children;
        name.textContent = `${nameAt(side)} · chr ${row.chrom}`;
        address.textContent = printBp.format(values[side]) + " bp";
        assembly.textContent =
          row.assembly + (rows.length > 2 && row.reverse ? " · Reverse" : "");
        strip.replaceChildren(...letterStrip(aligned[side], probe.index));
        strip.setAttribute(
          "aria-label",
          nameAt(side) + " aligned base " + bases[side],
        );
      });
      const rightBase = rows[1].bases[indexAt(probe.index, 1)];
      el("#strand-reading").textContent =
        rows.length > 2
          ? `Letters read in the ${nameAt(0)} reference direction.`
          : reverse[1]
            ? `${nameAt(1)} reference ${rightBase} reads as ${bases[1]} on the reverse strand.`
            : "Both rows read on the forward strand.";
      el("#strand-index").textContent = probe.index + 1 + " / " + windows.width;
    }
    const w = stage.clientWidth,
      h = stage.clientHeight;
    const scale = (layout ?? scene.dimensions()).scale;
    const complementary =
      probe.half != null && probe.half !== Number(reverse[probe.side]);
    points.forEach(([x, y], side) => {
      const tag = tags[side];
      const reading = aligned[side][probe.index];
      const letter = complementary ? complement(reading) : reading;
      if (tag.textContent !== letter) {
        tag.textContent = letter;
        tag.style.setProperty(
          "--base-tag-color",
          sceneColors["ACGT".indexOf(letter)] || "#64748b",
        );
      }
      const px = bounded(x + (x >= w / 2 ? -1 : 1) * scale * 0.96, 17, w - 17);
      const py = bounded(y, 16, h - 16);
      tag.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    });
    const [x, y] = (!pin && pointer) || points[probe.side];
    const inset = 12,
      gap = 14;
    const minY = 62,
      bottom = !panel.hidden && panel.offsetHeight
        ? h - panel.offsetTop + 8
        : 98,
      maxY = Math.max(minY, h - card.offsetHeight - bottom);
    const maxX = w - card.offsetWidth - inset;
    const onRight = x >= w / 2;
    const outward = onRight ? x + gap : x - gap - card.offsetWidth;
    const above = y - gap - card.offsetHeight,
      below = y + gap;
    const beside = outward >= inset && outward <= maxX;
    let px = beside ? outward : x - card.offsetWidth / 2;
    let py = beside ? y - 24 : below <= maxY ? below : above;
    if (!beside && py < minY) {
      // Short viewports may have room beside the hit only toward the center.
      px = onRight ? x - gap - card.offsetWidth : x + gap;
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
    points = scene.render(offset, reverse, angle, getInfo(), layout);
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
  function placeStrands(updateLabels = false) {
    const settled = scene.dimensions();
    const d = layout ?? settled;
    settled.centers.forEach((center, side) => {
      const button = targets[side];
      button.style.left = d.centers[side] - d.scale + "px";
      button.style.width = 2 * d.scale + "px";
      if (updateLabels)
        identities[side].style.setProperty("--strand-center", center + "px");
    });
  }
  function paint() {
    const coords = coordinates();
    placeStrands(true);
    coords.forEach((position, side) => {
      readouts[side].lastElementChild.textContent =
        printBp.format(position) + " bp";
    });
    slider.value = Math.round(offset);
    el("#difference-cursor").setAttribute("cx", Number(slider.value) + 0.5);
    el("#strand-count").textContent =
      Math.round(offset) + 1 + " / " + windows.width;
    slider.setAttribute(
      "aria-valuetext",
      [
        el("#strand-count").textContent,
        ...coords.map((pos, side) => `${nameAt(side)} ${pos}`),
      ].join(". "),
    );
    draw();
    showInfo();
  }
  function finishReflow() {
    if (!reflow) return;
    reflow = layout = null;
    labelMotion.forEach((animation) => animation.cancel());
    labelMotion = [];
  }
  function advanceReflow(time) {
    if (!reflow) return false;
    reflow.start ??= time;
    const t = bounded((time - reflow.start) / reflowDuration, 0, 1);
    if (t === 1) {
      finishReflow();
    } else {
      const { from, to, leaving, lastCenters, firstCenters } = reflow;
      const weight = 1 - (1 - t) ** 3;
      const blend = (a, b) => a + (b - a) * weight;
      layout = {
        ...to,
        scale: blend(from.scale, to.scale),
        spacing: blend(from.spacing, to.spacing),
        lean: blend(from.lean, to.lean),
        centers: lastCenters.map((center, i) => blend(firstCenters[i], center)),
        leaving,
      };
    }
    placeStrands();
    return true;
  }
  function startReflow(previous) {
    const { from, oldRows, labels } = previous;
    const to = scene.dimensions();
    const tiltReach = to.mid * Math.tan(Math.max(from.lean, to.lean));
    const edge = (i) =>
      stage.clientWidth + tiltReach + Math.max(from.scale, to.scale) * (2.1 + 1.7 * i);
    const leaving = oldRows.slice(selected.length);
    const lastCenters = [...to.centers, ...leaving.map((_, i) => edge(i))];
    const firstCenters = lastCenters.map((_, i) => from.centers[i] ?? edge(i - from.centers.length));
    labelMotion.forEach((animation) => animation.cancel());
    reflow = { from, to, firstCenters, lastCenters, leaving };
    // Apply the starting layout immediately. The first animation frame sets the clock.
    layout = { ...from, centers: firstCenters, leaving };
    placeStrands(true);
    labelMotion = selected.map((_, i) => {
      const delta = (labels[i] ?? firstCenters[i]) - centerOf(identities[i]);
      return identities[i].animate(
        [{ translate: `${delta}px`, opacity: labels[i] === null ? 0 : 1 }, { translate: "0px", opacity: 1 }],
        { duration: reflowDuration, easing: "cubic-bezier(.22,.85,.32,1)" },
      );
    });
  }
  function centerOf(node) {
    const { left, width } = node.getBoundingClientRect();
    return left + width / 2;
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
    const moved = advanceReflow(time);
    const rotating = lastTime && !drag && turnGoal === null;
    if (rotating)
      angle = (angle + Math.min(time - lastTime, 50) * 0.00029) % (2 * Math.PI);
    if (moved || rotating) {
      draw();
      if (rotating && pointer && !pin) {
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
    if ((motion.matches || document.hidden) && reflow) {
      finishReflow();
      paint();
    }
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
    const pair = selected.length === 2;
    const position = (i) => (pair ? (i ? "Right" : "Left") : slotNames[i]);
    speciesButtons.forEach((button, i) => {
      button.hidden = i >= selected.length;
      if (button.hidden) return;
      button.querySelector(".species-slot-icon").innerHTML = speciesArt(
        selected[i],
      );
      button.querySelector(".species-slot-name").textContent = nameAt(i);
      button.setAttribute("aria-label", `${position(i)} species, ${nameAt(i)}`);
      button.setAttribute("aria-expanded", String(i === side));
    });
    el("#strand-swap").hidden = !pair;
    gallery.hidden = side === null;
    if (side === null) return;
    el("#species-prompt").textContent =
      `Choose ${position(side).toLowerCase()} species`;
    for (const button of animalButtons) {
      const current = button.dataset.animal === selected[side];
      button.disabled = !current && selected.includes(button.dataset.animal);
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
  const available = ([left, right, ...extra]) =>
    options.filter(
      (item) =>
        item.left === left &&
        item.species === right &&
        extra.every((key) => byID.has(`${item.locus}-${left}-${key}`)),
    );
  function choose(b, position = limit / 2, keys = selected, update = true) {
    const changingCount = keys.length !== selected.length;
    let previous;
    if (changingCount && update && rows && !motion.matches && !document.hidden) {
      const from = layout ?? scene.dimensions();
      previous = {
        from,
        labels: identities.map((label) => label.hidden ? null : centerOf(label)),
        oldRows: [
          ...rows.map((row) => ({ bases: row.bases, reverse: row.reverse, offset, scale: from.scale })),
          ...(layout?.leaving ?? []),
        ],
      };
    } else {
      finishReflow();
    }
    cancelTurn();
    pointer = null;
    record = b;
    selected = keys;
    offset = position;
    pin = hover = null;
    infoKey = "";
    const multi = keys.length > 2;
    rows = [
      {
        chrom: b.chr,
        assembly: b.assembly,
        start: b.starts[0],
        bases: b.bases[0],
        reverse: false,
      },
      ...[
        b,
        ...keys.slice(2).map((key) => byID.get(`${b.locus}-${b.left}-${key}`)),
      ].map((link) => ({
        chrom: link.apeChr,
        assembly: link.acc,
        start: link.starts[1],
        bases: link.bases[1],
        reverse: link.strand === "-",
      })),
    ];
    reverse = rows.map((row) => row.reverse);
    aligned = rows.map((row) => orientReference(row.bases, row.reverse));
    scene.setLetters(rows.map((row) => row.bases));
    differences = [];
    let called = 0;
    for (let i = 0; i < windows.width; i++) {
      const match = compareColumn(columnAt(i));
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

    room.dataset.size = keys.length;
    room.classList.toggle("strand-multi", multi);
    el(`#strand-size input[value="${keys.length}"]`).checked = true;
    const percent = called
      ? (((called - differences.length) * 100) / called).toFixed(1) + "%"
      : "—";
    const matched = called - differences.length;
    el("#strand-summary").textContent = multi
      ? `${matched}/${called} positions match in all`
      : percent + " match · " + matched + "/" + called;

    slotIds.forEach((_, side) => {
      const label = identities[side],
        target = targets[side],
        row = rows[side];
      for (const node of [
        label,
        target,
        locations[side],
        tags[side],
        readouts[side],
      ])
        node.hidden = !row;
      if (!row) {
        tags[side].textContent = "";
        return;
      }
      label.firstElementChild.innerHTML = speciesArt(keys[side]);
      label.querySelector("span").textContent = nameAt(side);
      label.lastElementChild.textContent = "Chr " + row.chrom;
      readouts[side].firstElementChild.textContent =
        `${nameAt(side)} · chr ${row.chrom}`;
      target.setAttribute(
        "aria-label",
        `Inspect ${nameAt(side)} chromosome ${row.chrom}`,
      );
    });

    const cohort = available(keys);
    const chromosomes = [...new Set(cohort.map((item) => item.chr))].sort(
      (a, b) => a.localeCompare(b, "en", { numeric: true }),
    );
    setOptions(
      el("#strand-chrom"),
      chromosomes.map((chr) => [chr, "Chr " + chr]),
      b.chr,
    );
    const regions = cohort.filter((item) => item.chr === b.chr);
    setOptions(
      el("#strand-region"),
      regions.map((item) => [
        item.id,
        item.label + " · " + printBp.format(item.starts[0] + 1),
      ]),
      b.id,
    );

    setSpeciesPicker(editing);
    const displayNames = keys.map((_, side) => nameAt(side));
    el("#strand-pair").textContent = multi
      ? `${keys.length} species`
      : displayNames.join(" × ");
    el("#strand-open").setAttribute(
      "aria-label",
      multi
        ? `Select strands, ${displayNames.join(", ")}, ${b.label}`
        : `Select strands, ${displayNames.join(" and ")}, chromosomes ${b.chr} and ${b.apeChr}`,
    );
    el("#strand-pair-chr").textContent = multi
      ? `${b.label} · ${windows.width} bp`
      : percent + " match · " + windows.width + " bp";
    el("#strand-orientation").textContent = multi
      ? `${b.label} · Letters read in the ${nameAt(0)} reference direction`
      : reverse[1]
        ? "Opposite directions"
        : "Same direction";

    alignment.setWindow({
      label: `${b.label} · ${b.assembly} · Chr ${b.chr}`,
      index: Math.round(offset),
      species: keys,
      rows: rows.map((row, i) => ({ ...row, name: nameAt(i), bases: aligned[i] })),
    });
    if (update) onSelect?.(records[b.source], b.id, keys);
    if (previous) startReflow(previous);
    paint();
    if (update && !changingCount && !motion.matches) {
      stage.animate([{ opacity: 0.6 }, { opacity: 1 }], {
        duration: 200,
        easing: "ease-out",
      });
    }
  }
  function changeSpecies(keys) {
    const list = available(keys);
    const shared = list.find((item) => item.locus === record.locus);
    const next =
      shared ?? list.find((item) => item.chr === record.chr) ?? list[0];
    const position = !shared
      ? limit / 2
      : shared.leftDirection === record.leftDirection
        ? offset
        : limit - offset;
    choose(next, position, keys);
  }
  el("#strand-size").onchange = (event) => {
    const size = Number(event.target.value);
    const keys = [
      ...selected,
      ...speciesKeys.filter((key) => !selected.includes(key)),
    ].slice(0, size);
    setSpeciesPicker(null);
    changeSpecies(keys);
  };
  for (const [side, button] of speciesButtons.entries()) {
    button.onclick = () =>
      setSpeciesPicker(editing === side ? null : side, editing !== side);
  }
  el("#strand-swap").onclick = () => {
    setSpeciesPicker(null);
    changeSpecies([selected[1], selected[0]]);
  };
  gallery.onclick = (event) => {
    const button = event.target.closest("[data-animal]");
    if (!button || button.disabled || editing === null) return;
    const side = editing;
    const value = button.dataset.animal;
    setSpeciesPicker(null);
    if (value !== selected[side])
      changeSpecies(selected.map((key, i) => (i === side ? value : key)));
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
  el("#strand-chrom").onchange = (event) =>
    choose(available(selected).find((item) => item.chr === event.target.value));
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
    if (!panel.hidden) alignment.close();
    hover = null;
    pointer = null;
    paint();
    dialog.showModal();
  };
  for (const name of [".strand-close", "#strand-done"])
    el(name).onclick = () => dialog.close();
  alignmentToggle.onclick = () => {
    if (panel.hidden) {
      openAlignment();
      alignment.focus();
    } else {
      alignment.close();
    }
    paint();
  };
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
      if (panel.hidden || room.dataset.alignment === "gap") {
        openAlignment(button === difference ? difference : alignmentToggle);
        if (button !== difference) alignment.focus();
      }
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
      const sign = reverse[side] ? -1 : 1;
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
    const centerDistances = scene
      .dimensions()
      .centers.map((x) => Math.abs(e.clientX - rect.left - x));
    const side =
      hit?.side ?? centerDistances.indexOf(Math.min(...centerDistances));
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
          (dy * (reverse[drag.side] ? -1 : 1)) / scene.dimensions().spacing,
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
  choose(record, validLink ? linkedPosition : limit / 2, selected, false);
  if ((validLink || validGap) && link.get("view") === "atoms") {
    el('input[name="representation"][value="atoms"]').checked = true;
    scene.setMode("atoms");
    showKey("atoms");
  }
  if (validLink) {
    pin = { side: 0, index: linkedPosition };
    openAlignment();
    paint();
  } else if (validGap) {
    openAlignment(alignmentToggle, "gap", linkedPosition);
    paint();
  }
  syncMotion();
  const observe = new ResizeObserver(() => {
    finishReflow();
    paint();
  });
  observe.observe(stage);
  return () => {
    cancelTurn();
    cancelAnimationFrame(dragFrame);
    cancelAnimationFrame(animation);
    finishReflow();
    motion.removeEventListener("change", syncMotion);
    document.removeEventListener("visibilitychange", syncMotion);
    observe.disconnect();
    if (dialog.open) dialog.close();
    scene.dispose();
  };
}
