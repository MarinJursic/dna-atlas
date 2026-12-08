import { makeStrandScene } from "./strand-scene.js";
// Each rung is an aligned position in a single ungapped UCSC chain link.
const strandNames = {
  bonobo: "Bonobo",
  chimp: "Chimpanzee",
  gorilla: "Gorilla",
};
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

export function mountStrands(view, windows, records, initial, onSelect) {
  const options = Object.keys(windows.starts).map((id) => records[id]);
  let record = options.find((b) => b.id === initial) || records.TB0010;
  const limit = windows.width - 1;
  let offset = limit / 2,
    angle = 0.25,
    pin = null,
    hover = null,
    drag = null;
  view.innerHTML = `<section class="strand-room" aria-label="DNA strand viewer"><h1 class="sr">DNA strand atlas</h1>
   <div class="strand-stage">
    <canvas class="strand-guide" aria-hidden="true"></canvas><canvas class="strand-canvas" aria-hidden="true"></canvas>
    <p id="strand-instructions" class="sr">Drag vertically to move along the alignment. Drag sideways to rotate. Use up and down arrows for position, left and right for rotation. Press Enter to inspect.</p>
    ${["human", "ape"].map((s, i) => `<button class="strand-object" data-side="${i}" aria-label="Inspect ${s} strand" aria-controls="strand-info" aria-describedby="strand-instructions"></button>`).join("")}
    <div id="strand-info" class="strand-info" role="status" aria-atomic="true" hidden><span class="strand-eyebrow" id="strand-role"></span><strong id="strand-name"></strong><span id="strand-address"></span><small id="strand-accession"></small></div>
   </div>
   <div class="strand-dock"><button id="strand-open" aria-haspopup="dialog" aria-controls="strand-picker"><span class="strand-mark">${strandIcon}</span><span class="strand-dock-copy"><strong id="strand-pair"></strong><span id="strand-pair-chr"></span></span><span class="strand-menu-icon">${menuIcon}</span></button></div>
   <dialog id="strand-picker" aria-labelledby="strand-menu-title"><div class="strand-dialog-head"><h2 id="strand-menu-title">Select strands</h2><button class="strand-close" aria-label="Close selection">×</button></div>
    <div class="strand-form"><label>Compare human with<select id="strand-species"></select></label><div class="strand-selects"><label>Human chromosome<select id="strand-chrom"></select></label><label>Aligned region<select id="strand-region"></select></label></div>
    <div class="strand-direction" id="strand-orientation"></div>
    <div class="strand-readouts"><div><span id="strand-human-name"></span><output id="strand-human-bp"></output></div><div><span id="strand-ape-name"></span><output id="strand-ape-bp"></output></div></div>
    <div class="strand-controls"><label for="strand-offset">Position</label><input id="strand-offset" type="range" min="0" max="${limit}" step="1"><span id="strand-count"></span></div>
    <div class="strand-move"><span>View angle</span><button aria-label="Rotate left">↶</button><button aria-label="Rotate right">↷</button><button id="strand-reset">Reset</button></div></div>
    <div class="strand-footnote">Drag up or down to move. Drag sideways to turn. Tap a strand to identify it.</div>
    <details class="strand-note"><summary>Alignment details</summary><p id="strand-proof"></p><a href="https://cglgenomics.ucsc.edu/february-2024-t2t-apes/">Published coordinates ↗</a></details>
    <div class="strand-menu-foot"><a id="strand-atlas-link" href="${onSelect ? "#matches" : "https://marinjursic.github.io/human-ape-chromosome-atlas/#matches"}">Chromosome atlas ↗</a><button id="strand-done">View strands</button></div>
   </dialog></section>`;
  const el = (s) => view.querySelector(s),
    stage = el(".strand-stage"),
    dialog = el("#strand-picker"),
    slider = el("#strand-offset");
  const targets = Array.from(view.querySelectorAll(".strand-object"));
  const scene = makeStrandScene(stage, windows.width);
  const names = () => ["Human", strandNames[record.species]];
  const chroms = () => [record.chr, record.apeChr];
  const coordinates = () =>
    strandPosition(
      windows.starts[record.id],
      windows.width,
      record.strand === "-",
      offset,
    );
  const getInfo = () => pin ?? hover;
  function showInfo() {
    const side = getInfo(),
      card = el("#strand-info");
    card.hidden = side === null;
    targets.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(pin === i)),
    );
    if (side === null) return;
    const geometry = scene.dimensions();
    const available = stage.clientWidth;
    const cardW = Math.min(196, available - 24);
    const x = geometry.centers[side] + (side ? 1 : -1) * geometry.scale * 1.28;
    const left =
      available < 680
        ? geometry.centers[side] - cardW / 2
        : side
          ? x
          : x - cardW;
    card.style.left = bounded(left, 12, available - cardW - 12) + "px";
    card.style.top = (available < 680 ? 20 : geometry.mid - 40) + "px";
    el("#strand-role").textContent = side ? "Published partner" : "Reference";
    el("#strand-name").textContent = names()[side] + " · chr " + chroms()[side];
    el("#strand-address").textContent =
      printBp.format(coordinates()[side]) + " bp";
    el("#strand-accession").textContent = side ? record.acc : "CHM13 v2.0";
  }
  function paint() {
    const d = scene.dimensions(),
      coords = coordinates();
    const reversed = record.strand === "-";
    targets.forEach((button, side) => {
      const o = side && reversed ? limit - offset : offset;
      const top = d.mid - Math.min(11.5, o + 0.55) * d.spacing - d.scale * 0.24;
      const bottom =
        d.mid + Math.min(11.5, limit - o + 0.55) * d.spacing + d.scale * 0.24;
      const width = d.scale * 2.9;
      Object.assign(button.style, {
        left: d.centers[side] - width / 2 + "px",
        width: width + "px",
        top: top + "px",
        height: bottom - top + "px",
      });
    });
    slider.value = Math.round(offset);
    el("#strand-count").textContent =
      Math.round(offset) + 1 + " / " + windows.width;
    el("#strand-human-bp").textContent = printBp.format(coords[0]) + " bp";
    el("#strand-ape-bp").textContent = printBp.format(coords[1]) + " bp";
    slider.setAttribute(
      "aria-valuetext",
      el("#strand-count").textContent +
        ". Human " +
        coords[0] +
        ". " +
        names()[1] +
        " " +
        coords[1],
    );
    scene.render(offset, reversed, angle);
    showInfo();
  }
  function setOptions(select, items, value) {
    select.replaceChildren(...items.map(([v, t]) => new Option(t, v)));
    select.value = String(value);
  }
  const shortId = (b) => b.id.slice(-4);
  function choose(b, update = true) {
    record = b;
    offset = limit / 2;
    pin = null;
    hover = null;
    const name = names()[1];
    const cohort = options.filter((x) => x.species === b.species);
    const chromosomes = [...new Set(cohort.map((x) => x.chr))].sort(
      (a, b) => a - b,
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
        shortId(x) + " · " + printBp.format(windows.starts[x.id][0] + 1),
      ]),
      b.id,
    );
    el("#strand-species").value = b.species;
    el("#strand-pair").textContent = "Human × " + name;
    el("#strand-open").setAttribute("aria-label", "Select strands, human and " + name + ", chromosomes " + b.chr + " and " + b.apeChr);
    el("#strand-pair-chr").textContent = "Chr " + b.chr + " / Chr " + b.apeChr;
    el("#strand-orientation").textContent =
      b.strand === "-" ? "Opposite directions" : "Same direction";
    el("#strand-human-name").textContent = "Human · chr " + b.chr;
    el("#strand-ape-name").textContent = name + " · chr " + b.apeChr;
    targets.forEach((btn, side) =>
      btn.setAttribute(
        "aria-label",
        "Inspect " + names()[side] + " chromosome " + chroms()[side],
      ),
    );
    el("#strand-proof").textContent =
      b.id +
      " · Human CHM13 v2.0 and " +
      name +
      " " +
      b.acc +
      ". Each rung represents one of " +
      windows.width +
      " aligned positions in a gap-free stretch. Addresses count from 1. The helix shapes are schematic.";
    if (update) onSelect?.(b);
    paint();
  }
  setOptions(
    el("#strand-species"),
    [...new Set(options.map((b) => b.species))].map((s) => [s, strandNames[s]]),
    record.species,
  );
  el("#strand-species").onchange = (e) => {
    const list = options.filter((x) => x.species === e.target.value);
    choose(list.find((x) => x.chr === record.chr) || list[0]);
  };
  el("#strand-chrom").onchange = (e) =>
    choose(
      options.find(
        (x) => x.species === record.species && x.chr === Number(e.target.value),
      ),
    );
  el("#strand-region").onchange = (e) => choose(records[e.target.value]);
  el("#strand-open").onclick = () => {
    pin = null;
    hover = null;
    showInfo();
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
  el("#strand-reset").onclick = () => {
    offset = limit / 2;
    angle = 0.25;
    paint();
  };
  slider.oninput = () => {
    offset = Number(slider.value);
    paint();
  };
  for (const [i, b] of [...view.querySelectorAll(".strand-move button")]
    .slice(0, 2)
    .entries())
    b.onclick = () => {
      angle += ((i ? 1 : -1) * Math.PI) / 8;
      paint();
    };
  for (const [side, b] of targets.entries()) {
    b.onpointerenter = (e) => {
      if (e.pointerType === "mouse" && !drag) {
        hover = side;
        showInfo();
      }
    };
    b.onpointerleave = () => {
      hover = null;
      showInfo();
    };
    b.onfocus = (e) => {
      if (e.target.matches(":focus-visible")) {
        hover = side;
        showInfo();
      }
    };
    b.onblur = () => {
      hover = null;
      showInfo();
    };
    b.onclick = (e) => {
      if (e.detail === 0) {
        pin = pin === side ? null : side;
        hover = null;
        showInfo();
      }
    };
    b.onkeydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const sign = side && record.strand === "-" ? -1 : 1;
      if (e.key === "ArrowLeft") angle -= Math.PI / 12;
      else if (e.key === "ArrowRight") angle += Math.PI / 12;
      else if (e.key === "ArrowUp")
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
      paint();
    };
  }
  stage.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    const target = e.target.closest("[data-side]");
    const side = target
      ? Number(target.dataset.side)
      : Number(
          e.clientX - stage.getBoundingClientRect().left >
            stage.clientWidth / 2,
        );
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      angle,
      offset,
      side,
      target,
      active: false,
    };
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.active && Math.hypot(dx, dy) < 4) return;
    if (!drag.active) {
      drag.active = true;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "rotate" : "slide";
      pin = null;
      hover = null;
      stage.classList.add("dragging");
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
    paint();
  };
  function finish(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const last = drag;
    drag = null;
    stage.classList.remove("dragging");
    if (!last.active && e.type === "pointerup") {
      pin = last.target && pin !== last.side ? last.side : null;
      hover = null;
    }
    offset = Math.round(offset);
    paint();
    if (stage.hasPointerCapture(e.pointerId))
      stage.releasePointerCapture(e.pointerId);
  }
  stage.onpointerup = finish;
  stage.onpointercancel = finish;
  stage.onlostpointercapture = finish;
  choose(record, false);
  const observe = new ResizeObserver(paint);
  observe.observe(stage);
  return () => {
    observe.disconnect();
    if (dialog.open) dialog.close();
    scene.dispose();
  };
}
