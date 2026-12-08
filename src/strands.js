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

function strandLayout(width, height) {
  return {
    centers: [width * 0.255, width * 0.745],
    radius: Math.min(width * 0.102, height * 0.128, 77),
    spacing: Math.min(18, Math.max(10, height / 30)),
    mid: height * 0.5,
  };
}

function drawStrands(canvas, record, starts, length, offset) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const dpi = Math.min(window.devicePixelRatio || 1, 2);
  if (!w || !h) return;
  if (
    canvas.width !== Math.round(w * dpi) ||
    canvas.height !== Math.round(h * dpi)
  ) {
    canvas.width = Math.round(w * dpi);
    canvas.height = Math.round(h * dpi);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { centers, radius, spacing, mid } = strandLayout(w, h);
  const reverse = record.strand === "-";
  const rotations = [offset, reverse ? length - 1 - offset : offset];
  const paint = [];
  const copper = "#9c402b";
  const points = [];
  const origins = [];
  const stroke = (a, b, color, weight) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  ctx.lineCap = "round";
  rotations.forEach((center, side) => {
    const x = centers[side];
    const radiusY = radius * 0.18;
    const project = (i, phase) => {
      const t =
        ((i - (length - 1) / 2) * Math.PI * 2) / 10.5 +
        phase +
        (side ? 0.45 : 0.78);
      const z = Math.sin(t);
      return {
        x: x + radius * Math.cos(t),
        y: mid + (i - center) * spacing + radiusY * z,
        z,
      };
    };
    const margin = Math.ceil(h / (2 * spacing)) + 3;
    const first = Math.max(0, Math.floor(center) - margin);
    const last = Math.min(length - 1, Math.ceil(center) + margin);
    const railWidth = Math.max(4, radius * 0.118);
    const humanIndex = Math.round(offset);
    const marked = side && reverse ? length - 1 - humanIndex : humanIndex;
    const left = project(marked, 0),
      right = project(marked, Math.PI);
    points.push({ x, y: (left.y + right.y) / 2 });
    origins.push({ x, y: mid + ((length - 1) / 2 - center) * spacing });
    for (let i = first; i <= last; i++) {
      const a = project(i, 0),
        b = project(i, Math.PI);
      const selectedRung = i === marked;
      paint.push({
        z: 0,
        draw() {
          const far = a.z < b.z ? a : b,
            near = far === a ? b : a;
          const gradient = ctx.createLinearGradient(
            far.x,
            far.y,
            near.x,
            near.y,
          );
          gradient.addColorStop(0, selectedRung ? "#d19e83" : "#c4c6b9");
          gradient.addColorStop(1, selectedRung ? copper : "#656f60");
          stroke(
            far,
            near,
            gradient,
            selectedRung ? railWidth * 0.88 : railWidth * 0.49,
          );
        },
      });
      // Ten short facets per base keep the backbone smooth at large sizes.
      if (i < last)
        for (const phase of [0, Math.PI]) {
          let p = project(i, phase);
          for (let j = 1; j <= 10; j++) {
            const q = project(i + j / 10, phase);
            const z = (p.z + q.z) / 2,
              t = (1 + z) / 2;
            const shade = Math.round(173 - 103 * t);
            const from = p;
            paint.push({
              z,
              draw() {
                const color =
                  "rgb(" + (shade + 8) + "," + (shade + 14) + "," + shade + ")";
                const thickness = railWidth * (0.62 + 0.5 * t);
                stroke(from, q, color, thickness);
                const dx = -thickness * 0.17;
                stroke(
                  { x: from.x + dx, y: from.y },
                  { x: q.x + dx, y: q.y },
                  "rgba(242,240,217," + (0.35 + 0.17 * t) + ")",
                  thickness * 0.28,
                );
              },
            });
            p = q;
          }
        }
      const address = starts[side] + i + 1;
      if (address % 5 === 0) {
        const y = mid + (i - center) * spacing;
        const sign = side ? 1 : -1;
        const edge = x + sign * (radius + 8);
        const large = address % 10 === 0;
        stroke(
          { x: edge, y },
          { x: edge + sign * (large ? 8 : 4), y },
          "#969b8e",
          0.8,
        );
        if (large) {
          ctx.fillStyle = "#5e665a";
          ctx.textAlign = side ? "left" : "right";
          ctx.font = (w < 430 ? 9 : 11) + "px ui-monospace, monospace";
          ctx.fillText(
            String(address).slice(-3).padStart(3, "0"),
            edge + sign * 11,
            y + 3,
          );
        }
      }
    }
  });
  // A single thread joins the two selected rungs behind the molecular drawing.
  const travel = Math.abs(origins[0].y - mid);
  if (travel > 2 && travel < h * 0.48) {
    // The midpoint stays attached to its rung on each drawing as the user drags.
    const [start, end] = origins;
    ctx.save();
    ctx.globalAlpha = Math.min(1, travel / 18, (h * 0.48 - travel) / 25) * 0.74;
    ctx.strokeStyle = "#7c8577";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.bezierCurveTo(
      start.x + (end.x - start.x) * 0.42,
      start.y,
      end.x - (end.x - start.x) * 0.42,
      end.y,
      end.x,
      end.y,
    );
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of origins) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = "#697365";
      ctx.fill();
    }
    ctx.restore();
  }
  const [a, b] = points;
  stroke(a, b, copper, 1.15);
  paint.sort((a, b) => a.z - b.z).forEach((item) => item.draw());
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#faf8f0";
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = copper;
    ctx.stroke();
  }
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, "#f8f7f2");
  fade.addColorStop(0.095, "rgba(248,247,242,0)");
  fade.addColorStop(0.905, "rgba(248,247,242,0)");
  fade.addColorStop(1, "#f8f7f2");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
}

export function mountStrands(view, windows, records, initial, onSelect) {
  let record = records[initial] || records.TB0010;
  let offset = (windows.width - 1) / 2;
  const limit = windows.width - 1;
  const candidates = Object.keys(windows.starts).map((id) => records[id]);
  const other =
    candidates.find(
      (b) =>
        b.species === record.species &&
        b.chr === record.chr &&
        b.strand !== record.strand,
    ) ||
    candidates.find(
      (b) => b.species === record.species && b.strand !== record.strand,
    );
  const examples = [record, other]
    .filter(Boolean)
    .sort((a, b) => (a.strand === b.strand ? 0 : a.strand === "-" ? -1 : 1));
  view.innerHTML = `<section class="strand-room" aria-label="Linked DNA strands">
    <div class="strand-head"><h1>Linked strands</h1>
      <p>Drag either helix up or down. The copper line follows the same aligned position in both genomes.</p>
      <div class="strand-examples"><span>Published examples</span><div role="group" aria-label="Choose a published example">${examples.map((b) => `<button data-example="${b.id}" aria-pressed="false">${b.strand === "-" ? "Opposite directions" : "Same direction"}</button>`).join("")}</div></div>
    </div>
    <div class="strand-plate"><div class="strand-labels">${["human", "ape"].map((s) => `<div><span class="strand-species" id="strand-${s}-name"></span><span class="strand-address" id="strand-${s}-bp"></span></div>`).join("")}</div>
    <canvas class="strand-canvas" aria-hidden="true"></canvas>
    <div class="strand-scrub"><label for="strand-offset">Position in window</label><input id="strand-offset" type="range" min="0" max="${limit}" step="1"><span id="strand-count"></span></div></div>
    <details class="strand-note"><summary>About these strands</summary><p id="strand-proof"></p><p><span id="strand-reference"></span> · <a href="https://cglgenomics.ucsc.edu/february-2024-t2t-apes/">UCSC alignment source</a></p></details>
    </section>`;
  const el = (s) => view.querySelector(s);
  const canvas = el(".strand-canvas"),
    slider = el("#strand-offset");
  const human = el("#strand-human-bp"),
    ape = el("#strand-ape-bp"),
    count = el("#strand-count");
  function paint() {
    const reverse = record.strand === "-";
    const coordinates = strandPosition(
      windows.starts[record.id],
      windows.width,
      reverse,
      offset,
    );
    const texts = coordinates.map((n) => printBp.format(n) + " bp");
    human.textContent = texts[0];
    ape.textContent = texts[1];
    slider.value = Math.round(offset);
    count.textContent = Math.round(offset) + 1 + " / " + windows.width;
    slider.setAttribute(
      "aria-valuetext",
      count.textContent +
        ". Human " +
        texts[0] +
        ". " +
        strandNames[record.species] +
        " " +
        texts[1] +
        ".",
    );
    drawStrands(
      canvas,
      record,
      windows.starts[record.id],
      windows.width,
      offset,
    );
  }
  function select(b, changed = true) {
    record = b;
    offset = limit / 2;
    const name = strandNames[b.species];
    el("#strand-human-name").textContent = "Human · chr " + b.chr;
    el("#strand-ape-name").textContent = name + " · chr " + b.apeChr;
    el("#strand-proof").textContent =
      "These " +
      windows.width +
      " positions lie inside one gap-free stretch of the published alignment for " +
      b.id +
      ". Addresses count from 1 on each assembly. Each rung marks one position. The dotted thread marks the middle of the window as you drag. The helix shapes are schematic. The model ranks whole regions.";
    el("#strand-reference").textContent = "Human CHM13 v2.0 · " + name + " " + b.acc;
    for (const button of view.querySelectorAll("[data-example]"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.example === b.id),
      );
    if (changed) onSelect?.(b);
    paint();
  }
  for (const button of view.querySelectorAll("[data-example]"))
    button.onclick = () => select(records[button.dataset.example]);
  slider.oninput = () => {
    offset = Number(slider.value);
    paint();
  };
  let drag;
  canvas.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    const box = canvas.getBoundingClientRect();
    const right = e.clientX - box.left > box.width / 2;
    drag = {
      id: e.pointerId,
      y: e.clientY,
      offset,
      sign: right && record.strand === "-" ? -1 : 1,
      spacing: strandLayout(box.width, box.height).spacing,
    };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("dragging");
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    offset = bounded(
      drag.offset - ((e.clientY - drag.y) * drag.sign) / drag.spacing,
      0,
      limit,
    );
    paint();
  };
  function end(e) {
    if (!drag || drag.id !== e.pointerId) return;
    drag = null;
    canvas.classList.remove("dragging");
    offset = Math.round(offset);
    paint();
    if (canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
  }
  canvas.onpointerup = end;
  canvas.onpointercancel = end;
  canvas.onlostpointercapture = end;
  select(record, false);
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  return () => observer.disconnect();
}
