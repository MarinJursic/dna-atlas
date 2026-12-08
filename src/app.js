import {
  overlaps,
  midpoint,
  scale,
  domainAt,
  tickValues,
  ribbonPath,
} from "./geometry.js";

const $ = (selector) => document.querySelector(selector);
const view = $("#view");
const fmt = (value) => value.toLocaleString("en-US");
const mb = (value) => Number((value / 1e6).toFixed(2));
const coordinate = (interval) => interval.map(fmt).join("–");
const pct = (n, d) => ((100 * n) / d).toFixed(1) + "%";
const species = { human: "Human", chimp: "Chimpanzee", gorilla: "Gorilla" };
const assemblies = {
  human: "CHM13 v2.0",
  chimp: "GCA_028858775.2",
  gorilla: "GCA_029281585.2",
};
const plates = [
  { chr: 7, bounds: [38e6, 58e6], title: "Local reversal", initial: "C0037" },
  {
    chr: 8,
    bounds: [31e6, 64e6],
    title: "Opposing orientations",
    initial: "G0064",
  },
  { chr: 12, bounds: [37e6, 68e6], title: "Reversed order", initial: "C0114" },
];
const state = {
  chr: 12,
  bounds: plates[2].bounds,
  block: plates[2].initial,
  query: "C0045",
  zoom: 1,
  centers: null,
  filter: "all",
};
let atlas,
  results,
  study,
  predictions,
  transferById,
  byId,
  queryById,
  chartObserver;
const intro = (
  eyebrow,
  title,
  lead,
) => `<div class="intro"><div><div class="eyebrow">${eyebrow}</div>
  <h1>${title}</h1></div><p class="lead">${lead}</p></div>`;
const status = (message) => {
  $("#status").textContent = message;
};
const currentPage = () =>
  ["experiment", "transfer", "sources"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "atlas";

function ideogram(chr, window) {
  const bands = atlas.bands[chr];
  const end = bands[bands.length - 1][1];
  const stains = {
    gneg: "#efeee5",
    gpos25: "#c7c9bc",
    gpos50: "#a5a797",
    gpos75: "#838776",
    gpos100: "#626856",
    acen: "#b5b4a1",
    stalk: "#ddded1",
    gvar: "#c4c6b8",
  };
  const rects = bands
    .map(
      ([a, b, , stain]) =>
        `<rect x="${(a / end) * 96 + 2}" y="7" width="${((b - a) / end) * 96}" height="7" fill="${stains[stain] || "#c3c4b8"}"/>`,
    )
    .join("");
  return `<svg viewBox="0 0 100 22" aria-hidden="true"><defs><clipPath id="ideo-${chr}"><rect x="2" y="7" width="96" height="7" rx="3.5"/></clipPath></defs><g clip-path="url(#ideo-${chr})">${rects}</g><rect x="2" y="7" width="96" height="7" rx="3.5" fill="none" stroke="#828775" stroke-width=".7"/><path d="M${2 + (window[0] / end) * 96} 17v2h${((window[1] - window[0]) / end) * 96}v-2" stroke="var(--rust)" stroke-width="1.5" fill="none"/></svg>`;
}

function windowRows() {
  return atlas.blocks.filter(
    (r) =>
      r.chr === state.chr &&
      r.h[0] >= state.bounds[0] &&
      r.h[1] <= state.bounds[1],
  );
}
function baseDomains(rows) {
  const domains = { human: state.bounds };
  for (const key of ["chimp", "gorilla"]) {
    const group = rows.filter((r) => r.species === key);
    const lo = Math.min(...group.map((r) => r.a[0]));
    const hi = Math.max(...group.map((r) => r.a[1]));
    const pad = (hi - lo) * 0.025;
    domains[key] = [Math.max(0, lo - pad), Math.min(group[0].aSize, hi + pad)];
  }
  return domains;
}
function centerOn(record) {
  const rows = windowRows();
  const center = midpoint(record.h);
  state.centers = { human: center };
  for (const key of ["chimp", "gorilla"]) {
    const nearest =
      key === record.species
        ? record
        : rows
            .filter((r) => r.species === key)
            .sort(
              (a, b) =>
                Math.abs(midpoint(a.h) - center) -
                Math.abs(midpoint(b.h) - center),
            )[0];
    const fraction = Math.max(
      0,
      Math.min(1, (center - nearest.h[0]) / (nearest.h[1] - nearest.h[0])),
    );
    state.centers[key] =
      nearest.a[0] +
      (nearest.strand === "-" ? 1 - fraction : fraction) *
        (nearest.a[1] - nearest.a[0]);
  }
}
function domainsNow(rows) {
  const base = baseDomains(rows);
  return Object.fromEntries(
    Object.entries(base).map(([k, interval]) => [
      k,
      domainAt(interval, state.zoom, state.centers?.[k] ?? midpoint(interval)),
    ]),
  );
}
function switchPlate(chr) {
  const p = plates.find((p) => p.chr === chr);
  Object.assign(state, {
    chr,
    bounds: p.bounds,
    block: p.initial,
    zoom: 1,
    centers: null,
  });
  drawAtlas();
  $(`[data-chr="${chr}"]`).focus({ preventScroll: true });
  status("Showing chromosome " + chr);
}
function pickBlock(id, recenter = false) {
  state.block = id;
  if (recenter && state.zoom > 1) centerOn(byId[id]);
  drawPlot();
  renderDetail();
  status(
    `Block ${id}, ${byId[id].strand === "-" ? "reverse" : "forward"} strand`,
  );
}
function drawPlot() {
  const plot = $("#plot");
  if (!plot) return;
  const rows = windowRows(),
    domains = domainsNow(rows);
  const W = Math.max(260, Math.round(plot.getBoundingClientRect().width));
  const compact = W < 590;
  const H = compact ? 269 : 318;
  const left = compact ? 83 : 126,
    right = W - (compact ? 12 : 23);
  const lanes = { chimp: 41, human: H / 2, gorilla: H - 40 };
  const X = (key, v) => scale(v, domains[key], [left, right]);
  const glyphs = [],
    endpoints = [];
  function trackEnd(key, span, r, color) {
    const a = X(key, span[0]),
      b = X(key, span[1]),
      y = lanes[key];
    const rail =
      key === "human" ? (r.species === "chimp" ? y - 6 : y + 1) : y - 4;
    endpoints.push(
      `<rect x="${a}" y="${rail}" width="${b - a}" height="${key === "human" ? 5 : 8}" fill="${color}" stroke="var(--white)" stroke-width=".7"/>`,
    );
  }
  const visible = rows.filter(
    (r) => overlaps(r.h, domains.human) || overlaps(r.a, domains[r.species]),
  );
  visible.sort(
    (a, b) =>
      Number(a.id === state.block) - Number(b.id === state.block) ||
      b.h[1] - b.h[0] - (a.h[1] - a.h[0]),
  );
  for (const r of visible) {
    const from = r.h.map((v) => X("human", v)),
      to = r.a.map((v) => X(r.species, v));
    const top = r.species === "chimp",
      y1 = lanes.human + (top ? -6 : 6),
      y2 = lanes[r.species] + (top ? 4 : -4);
    const selected = r.id === state.block,
      reverse = r.strand === "-";
    const color = selected ? "#a6482d" : reverse ? "#be8669" : "#afb29e";
    const ink = selected ? "#87321e" : reverse ? "#a56e55" : "#959b86";
    const dest = reverse ? [...to].reverse() : to;
    const threads = [];
    // Uniform interior contours show the direction of a span. Only its boundaries are observations.
    for (let i = 1; i <= 9; i++) {
      const t = i / 10,
        a = from[0] + t * (from[1] - from[0]),
        b = dest[0] + t * (dest[1] - dest[0]),
        mid = (y1 + y2) / 2;
      threads.push(
        `<path d="M${a} ${y1} C${a} ${mid} ${b} ${mid} ${b} ${y2}" stroke="${ink}" opacity="${selected ? 0.5 : 0.43}" stroke-width=".65" fill="none" pointer-events="none"/>`,
      );
    }
    const label = `${r.id}, human chromosome ${r.chr} to ${species[r.species]}, ${reverse ? "reverse" : "forward"} strand`;
    glyphs.push(
      `<g class="ribbon" data-block="${r.id}" role="button" tabindex="${selected ? 0 : -1}" aria-keyshortcuts="ArrowLeft ArrowRight Enter Space" aria-label="${label}" aria-pressed="${selected}"><title>${label}</title><path d="${ribbonPath(from, to, y1, y2, r.strand)}" fill="${color}" fill-opacity="${selected ? 0.73 : reverse ? 0.48 : 0.35}" stroke="${ink}" stroke-width="${selected ? 1.4 : 0.75}"/>${threads.join("")}</g>`,
    );
    trackEnd("human", r.h, r, color);
    trackEnd(r.species, r.a, r, color);
  }
  let labels = "",
    rails = "";
  for (const key of ["chimp", "human", "gorilla"]) {
    const row = rows.find((r) => r.species === key);
    const y = lanes[key],
      chr = key === "human" ? state.chr : row.apeChr;
    const dir = key === "gorilla" ? 1 : -1;
    const ticks = tickValues(domains[key], compact ? 3 : 6);
    rails += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="#777e69" stroke-width="1"/>`;
    labels += `<text class="species" x="${compact ? 10 : 21}" y="${y - 1}">${species[key]}</text><text class="axis-id" x="${compact ? 10 : 21}" y="${y + 15}">Chr ${chr}${key === "human" ? " · hs1" : ""}</text>`;
    for (const value of ticks) {
      const x = X(key, value);
      labels += `<line x1="${x}" y1="${y + dir * 6}" x2="${x}" y2="${y + dir * 11}" stroke="#828778"/><text class="tick" x="${x}" y="${y + (dir > 0 ? 24 : -14)}" text-anchor="middle">${mb(value)}</text>`;
    }
  }
  plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Three linked chromosome tracks, units in megabases"><defs><clipPath id="trackclip"><rect x="${left}" y="0" width="${right - left}" height="${H}"/></clipPath></defs><g clip-path="url(#trackclip)">${glyphs.join("")}${rails}<g pointer-events="none">${endpoints.join("")}</g></g><g pointer-events="none">${labels}</g></svg>`;
  plot
    .querySelectorAll("[data-block]")
    .forEach((node) =>
      node.addEventListener("click", () => pickBlock(node.dataset.block)),
    );
  const readingOrder = visible
    .slice()
    .sort((a, b) => a.h[0] - b.h[0] || a.id.localeCompare(b.id));
  plot.querySelectorAll("[data-block]").forEach((node) => {
    node.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight", " ", "Enter"].includes(e.key)) return;
      e.preventDefault();
      const at = readingOrder.findIndex((r) => r.id === node.dataset.block);
      const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const next =
        readingOrder[(at + delta + readingOrder.length) % readingOrder.length];
      pickBlock(next.id);
      plot
        .querySelector('[data-block="' + next.id + '"]')
        .focus({ preventScroll: true });
    };
  });
  $("#zoom-level").textContent = state.zoom + "×";
  $("#zoom-in").disabled = state.zoom >= 8;
  $("#zoom-out").disabled = state.zoom <= 1;
  $("#fit").disabled = state.zoom === 1;
  $("#map-sub").textContent =
    `Human chr${state.chr} · ${mb(domains.human[0])}–${mb(domains.human[1])} Mb`;
}
function renderDetail() {
  const r = byId[state.block],
    reverse = r.strand === "-",
    rows = windowRows();
  const band = atlas.bands[r.chr].find(
    ([a, b]) => a <= midpoint(r.h) && b > midpoint(r.h),
  );
  $("#panel").innerHTML =
    `<div class="panel-top"><label class="label" for="block-select">Selected block</label>
    <select class="block-select" id="block-select" aria-label="Select alignment block">${rows.map((v) => `<option value="${v.id}" ${v.id === r.id ? "selected" : ""}>${v.id}</option>`).join("")}</select></div>
    <h2>Block ${r.id}</h2><p class="strand ${reverse ? "" : "neutral"}">${reverse ? "⇄ &nbsp; Reverse strand" : "→ &nbsp; Forward strand"}</p>
    <div class="specimen"><div><p>Human · chr${r.chr}</p><div class="coordinate">${coordinate(r.h)}</div></div>
    <div class="pair"><p>${species[r.species]} · chr${r.apeChr}</p><div class="coordinate">${coordinate(r.a)}</div></div></div>
    <dl class="record-stats"><dt>Human span</dt><dd>${mb(r.h[1] - r.h[0])} Mb</dd><dt>Midpoint band</dt><dd>${r.chr}${band?.[2] || " (unmapped)"}</dd>
    <dt>Chain / segment</dt><dd>${r.chain} / ${r.part}</dd></dl>
    ${queryById[r.id] ? '<button class="record-action" id="compare-block">Compare held-out match <span>↗</span></button>' : '<button class="record-action" id="see-training">View experiment split <span>↗</span></button>'}`;
  $("#block-select").onchange = (e) => {
    pickBlock(e.target.value, true);
    $("#block-select").focus({ preventScroll: true });
  };
  if ($("#compare-block"))
    $("#compare-block").onclick = () => {
      state.query = r.id;
      state.filter = "all";
      location.hash = "experiment";
    };
  if ($("#see-training"))
    $("#see-training").onclick = () => {
      location.hash = "experiment";
    };
}
function drawAtlas() {
  chartObserver?.disconnect();
  const m = study.panels.bonobo.all;
  view.innerHTML =
    intro(
      "Human & great ape genomes",
      "Chromosome <i>atlas</i>",
      "Trace corresponding regions across three genomes. Select a ribbon to see where a block lands and which way it runs.",
    ) +
    `<div class="windows" role="group" aria-label="Chromosome windows">${plates.map((p) => `<button class="window" data-chr="${p.chr}" aria-pressed="${p.chr === state.chr}"><span><strong><span class="long-name">Chromosome</span><span class="short-name">Chr</span> ${p.chr}</strong><small>${p.chr === state.chr && p.bounds !== state.bounds ? "Full study window" : p.title}</small></span>${ideogram(p.chr, p.chr === state.chr ? state.bounds : p.bounds)}</button>`).join("")}</div>
    <div class="workspace"><section class="map-pane" aria-label="Alignment map"><div class="map-head"><div><h2>Alignment map</h2><p class="sub" id="map-sub"></p></div>
    <div class="tools" role="group" aria-label="Linked zoom"><button id="zoom-out" aria-label="Zoom out">−</button><output id="zoom-level"></output><button id="zoom-in" aria-label="Zoom in">+</button><button class="fit" id="fit">Fit</button></div></div>
    <div class="plot" id="plot"></div><div class="legend"><span><i class="swatch"></i>Forward</span><span><i class="swatch rev"></i>Reverse</span><span><i class="swatch sel"></i>Selected</span><span class="units">Axes in Mb</span></div></section>
    <aside id="panel" class="panel" aria-label="Alignment block details"></aside></div>
    <div class="under"><span>${windowRows().length} paired blocks in this window. Coordinates use 0-based, half-open intervals.</span><a href="#sources">Track sources ↗</a><span class="print-source">Source: UCSC CGL · T2T Apes, February 2024 · Yoo et al. (2025)</span></div>
    <div class="strip"><div><h2>Bonobo transfer</h2><p><a href="#transfer">Inspect the benchmark ↗</a></p></div>
    <div class="stat"><b>${pct(m.methods.fullJoint.top1, m.n)}</b><small>Learned joint top 1<br>${m.methods.fullJoint.top1} of ${m.n} queries</small></div>
    <div class="stat"><b>${pct(m.methods.exactJoint.top1, m.n)}</b><small>Exact-length joint top 1<br>${m.methods.exactJoint.top1} of ${m.n} queries</small></div></div>`;
  view
    .querySelectorAll("[data-chr]")
    .forEach((b) => (b.onclick = () => switchPlate(Number(b.dataset.chr))));
  function zoom(value) {
    state.zoom = value;
    centerOn(byId[state.block]);
    drawPlot();
    status("Linked zoom " + value + " times");
  }
  $("#zoom-in").onclick = () => zoom(Math.min(8, state.zoom * 2));
  $("#zoom-out").onclick = () => zoom(Math.max(1, state.zoom / 2));
  $("#fit").onclick = () => zoom(1);
  renderDetail();
  drawPlot();
  chartObserver = new ResizeObserver(() => drawPlot());
  chartObserver.observe($(".map-pane"));
}
function comparisonScale(a, b) {
  const values = [...a, ...b],
    lo = Math.min(...values),
    hi = Math.max(...values);
  const pad = Math.max(10000, (hi - lo) * 0.08),
    bounds = [lo - pad, hi + pad];
  function band(span, y, ink) {
    const start = scale(span[0], bounds, [110, 565]),
      end = scale(span[1], bounds, [110, 565]);
    return `<path d="M110 ${y}H565" stroke="#cccdbf"/><rect x="${start}" y="${y - 4}" width="${end - start}" height="8" fill="${ink}"/>`;
  }
  return `<svg class="compare-map" viewBox="0 0 590 83" role="img" aria-label="Model and published target intervals on a shared megabase scale">
    <text x="4" y="23">Model top 1</text><text x="4" y="46">Published</text>
    ${band(a, 20, "#a6482d")}${band(b, 43, "#5e6753")}
    ${tickValues(bounds, 4)
      .map(
        (n) =>
          `<text x="${scale(n, bounds, [110, 565])}" y="69" text-anchor="middle">${mb(n)}</text>`,
      )
      .join("")}<text x="4" y="69">Mb</text></svg>`;
}
function drawExperiment() {
  const m = results.metric;
  const methods = [
    ["model", "Trained ranker"],
    ["exact", "Exact length"],
    ["baseline", "Relative position"],
    ["length", "Length band only"],
    ["order", "Order only"],
  ];
  view.innerHTML =
    intro(
      "Coordinate-based retrieval",
      "Retrieval <i>experiment</i>",
      "Can block geometry recover a published partner? Each human interval competes against every supplied target interval on its ape chromosome.",
    ) +
    `<div class="eval-grid"><section><div class="label">Historical holdout · v1</div><h2 class="section-title">Recovery by rank</h2>
    <p class="fine">${m.n} human-to-ape queries · chromosomes 7 and 12</p>
    <table class="table"><thead><tr><th>Method</th><th>Top 1</th><th>Top 3</th></tr></thead><tbody>${methods.map(([key, name]) => `<tr class="${key === "model" ? "model" : ""}"><td>${name}</td>${[1, 3].map((k) => `<td data-metric="${key}${k}">${pct(m[key + k], m.n)}<small>${m[key + k]} / ${m.n}</small></td>`).join("")}</tr>`).join("")}</tbody></table>
    <details class="summary-wrap" open><summary>Results by chromosome pair</summary><table class="table"><thead><tr><th>Human / ape</th><th>Support</th><th>Ranker 1 / 3</th><th>Baseline 1 / 3</th></tr></thead><tbody>${results.groups.map((g) => `<tr><td>Chr ${g.chrom} · ${species[g.species]}</td><td>${g.n}</td><td>${g.model1} / ${g.model3}</td><td>${g.baseline1} / ${g.baseline3}</td></tr>`).join("")}</tbody></table></details></section>
    <section id="query-panel"></section></div>
    <div class="method-row"><article><h3>Candidate set</h3><p>Each query ranks the full catalog for its human–ape chromosome pair. Held-out catalogs contain 18–37 real intervals, including neighbors and intervals of similar length.</p></article>
    <article><h3>Training set</h3><p>Chromosomes 3, 6, 8 and 11 supply ${results.training} queries for a linear ranker. Its six features describe midpoint, order, coarse length and neighboring lengths on each axis.</p></article>
    <article><h3>Scope of the result</h3><p>Both interval catalogs come from the supplied atlas. Nearby queries share structure, and two held-out human chromosomes give limited evidence about performance elsewhere.</p></article></div>`;
  showQuery();
}
function showQuery() {
  const filtered = results.queries.filter(
    (q) =>
      state.filter === "all" ||
      (q.modelRank > 1 && (state.filter !== "reverse" || q.strand === "-")),
  );
  if (!filtered.some((q) => q.id === state.query)) state.query = filtered[0].id;
  const q = queryById[state.query],
    ref = byId[q.id],
    pred = byId[q.modelTop[0]],
    base = byId[q.baselineTop[0]];
  const pane = $("#query-panel");
  const card = (title, r) =>
    `<article><div class="label">${title}</div><h3>${r.id}</h3><div>${species[r.species]} · chr${r.apeChr}</div><div class="coordinate">${coordinate(r.a)}</div></article>`;
  pane.innerHTML = `<div class="label">Held-out query</div><h2 class="section-title">Candidate comparison</h2>
    <div class="query-controls"><select aria-label="Filter held-out queries" id="query-filter">
    ${[
      ["all", "All queries"],
      ["miss", "Top-1 misses"],
      ["reverse", "Reverse-strand misses"],
    ]
      .map(
        ([v, n]) =>
          `<option value="${v}" ${v === state.filter ? "selected" : ""}>${n}</option>`,
      )
      .join("")}</select>
    <select aria-label="Held-out query" id="query-select">${filtered.map((item) => `<option value="${item.id}" ${item.id === q.id ? "selected" : ""}>${item.id} · chr${item.chrom} · ${species[item.species]}</option>`).join("")}</select></div>
    <p class="fine">Human chr${ref.chr} · <span class="coordinate">${coordinate(ref.h)}</span> bp</p>
    <div class="compare">${card("Model top 1", pred)}${card("Published partner", ref)}</div>
    ${comparisonScale(pred.a, ref.a)}
    <p class="query-note"><strong>${q.modelRank === 1 ? "Recovered at rank 1." : "Published partner at rank " + q.modelRank + "."}</strong> Exact length ranked it ${q.exactRank}. The position baseline ranked it ${q.baselineRank} of ${q.pool}. The published chain runs ${ref.strand === "-" ? "in reverse" : "forward"}.</p>
    <details class="readout"><summary>Inspect the first three candidates</summary><table class="table"><thead><tr><th>Rank</th><th>Trained ranker</th><th>Exact length</th></tr></thead><tbody>${q.modelTop.map((id, i) => `<tr><td>${i + 1}</td><td>${id}</td><td>${q.exactTop[i]}</td></tr>`).join("")}</tbody></table><p>Relative-position top interval · ${coordinate(base.a)} bp</p></details>
    <button class="soft-action query-link" id="locate">Locate published block <span>↗</span></button>`;
  const note = {
    C0045:
      "C0046 overlaps the human query and has a similar span. Its chimpanzee midpoint lies about 6 Mb from the published partner.",
    C0122:
      "The model chose a forward-strand candidate. The published chimpanzee interval lies on the reversed run, over 45 Mb away by midpoint.",
    G0110:
      "The model chose a forward-strand candidate in gorilla. Its midpoint lies over 43 Mb from the published reversed partner.",
  }[q.id];
  if (note) pane.querySelector(".query-note").append(" " + note);
  $("#query-select").onchange = (e) => {
    state.query = e.target.value;
    showQuery();
    $("#query-select").focus();
    status("Showing query " + state.query);
  };
  $("#query-filter").onchange = (e) => {
    state.filter = e.target.value;
    showQuery();
    $("#query-filter").focus();
    status(
      $("#query-select").options.length +
        " queries. Selected query " +
        state.query,
    );
  };
  $("#locate").onclick = () => {
    const p = plates.find((p) => p.chr === ref.chr),
      fits = ref.h[0] >= p.bounds[0] && ref.h[1] <= p.bounds[1];
    Object.assign(state, {
      chr: ref.chr,
      bounds: fits ? p.bounds : [30e6, 80e6],
      block: ref.id,
      zoom: 1,
      centers: null,
    });
    location.hash = "atlas";
  };
}
const methodNames = {
  fullJoint: "Learned geometry · joint",
  exactJoint: "Exact length · joint",
  fullLocal: "Learned geometry · local",
  exact: "Exact length · local",
  legacy: "Historical ranker · local",
  position: "Relative position · local",
  noContextJoint: "Omit neighborhood · joint",
  noLengthJoint: "Omit lengths · joint",
  noContextLocal: "Omit neighborhood · local",
  noLengthLocal: "Omit lengths · local",
};

function drawTransfer() {
  const panel = state.transferPanel || "bonobo";
  const cohort = state.transferCohort || "all";
  const summary = study.panels[panel][cohort];
  const primary = study.primary;
  const scoped = predictions.filter(
    (q) =>
      (panel === "bonobo") === (q.species === "bonobo") &&
      (cohort === "all" || q.ambiguous),
  );
  const methods = Object.keys(methodNames);
  const rows = (keys) =>
    keys
      .map((k) => {
        const m = summary.methods[k];
        return `<tr class="${k === "fullJoint" ? "model" : ""}"><td>${methodNames[k]}</td>
      <td data-study-metric="${k}">${pct(m.top1, summary.n)}<small>${m.top1} / ${summary.n}</small></td>
      <td>${m.top3} / ${summary.n}</td><td>${m.mrr.toFixed(3)}</td></tr>`;
      })
      .join("");
  const heading =
    '<thead><tr><th>Method</th><th>Top 1</th><th>Top 3</th><th><abbr title="Mean reciprocal rank">MRR</abbr></th></tr></thead>';
  const choices = (items, selected) =>
    items
      .map(
        ([v, n]) =>
          `<option value="${v}" ${v === selected ? "selected" : ""}>${n}</option>`,
      )
      .join("");
  const delta = (value) => (value > 0 ? "+" : "") + (100 * value).toFixed(1);
  view.innerHTML =
    intro(
      "Frozen transfer benchmark",
      "Matching <i>across chromosomes</i>",
      "Can neighboring intervals help recover a published partner when exact span length already gives a strong answer?",
    ) +
    `<div class="study-grid"><section class="study-panel"><div class="label">Primary endpoint · bonobo</div>
    <h2 class="effect">${delta(primary.delta)} <small>percentage points</small></h2>
    <p>Mean change in top-one recovery across eight human chromosomes when learned geometry replaces exact length in a one-to-one assignment.</p>
    <div class="effect-chart" aria-label="Change in recovery by human chromosome">${primary.effects
      .map(
        (e) =>
          `<div class="effect-row"><span>Chr ${e.chrom}</span><div class="effect-track"><i style="width:${(100 * Math.abs(e.delta)) / 0.25}%"></i></div><b>${delta(e.delta)}</b></div>`,
      )
      .join("")}</div>
    <p class="fine">Exact paired sign-flip p = ${primary.p.toFixed(2)}. ${primary.wins} queries gained a correct match and ${primary.losses} lost one. Five chromosomes tied. Evidence for an advantage across chromosomes is limited.</p></section>
    <section class="study-panel"><div class="label">Transfer results</div><h2 class="section-title">Recovery by method</h2>
    <div class="study-controls"><label>Alignment panel<select id="study-panel">${choices(
      [
        ["bonobo", "Bonobo · 10-way"],
        ["originalSpecies", "Chimpanzee + gorilla · 8-way"],
      ],
      panel,
    )}</select></label>
    <label>Queries<select id="study-cohort">${choices(
      [
        ["all", "All queries"],
        ["ambiguous", "Similar-length candidates"],
      ],
      cohort,
    )}</select></label></div>
    <p class="fine">${summary.n} queries · ${cohort === "all" ? "complete eligible catalogs" : "at least two candidates within 5% of the human span length"}</p>
    <table class="table">${heading}<tbody>${rows(methods.slice(0, 6))}</tbody></table>
    <details class="summary-wrap"><summary>Feature ablations</summary><table class="table">${heading}<tbody>${rows(methods.slice(6))}</tbody></table></details></section></div>
    <section class="study-inspect"><div><div class="label">Query inspection</div><h2 class="section-title">Read an assignment</h2>
    <p>A joint match assigns each target once. The excess cost measures how much the best whole-catalog assignment changes when the published edge is required.</p>
    <label>Human query<select id="transfer-query">${choices(
      scoped.map((q) => [
        q.id,
        `${q.id} · chr${q.chrom} · ${q.learned === q.id ? "recovered" : "miss"}`,
      ]),
      scoped.some((q) => q.id === state.transferQuery)
        ? state.transferQuery
        : (scoped.find((q) => q.learned !== q.id) || scoped[0]).id,
    )}</select></label></div>
    <div id="transfer-readout"></div></section>
    <div class="method-row"><article><h3>Grouped training</h3><p>${study.training} pairs on four human chromosomes. Each regularization choice was evaluated on one training chromosome at a time. Transfer labels entered only the evaluation.</p></article>
    <article><h3>Two alignment products</h3><p>Chimpanzee and gorilla use 8-way Progressive Cactus. Bonobo uses 10-way Minigraph-Cactus and a different species. Both products share the consortium and human reference.</p></article>
    <article><h3>Catalog assumption</h3><p>Every query has exactly one published partner in the supplied target catalog. Missing partners, repeated endpoints and discovery from raw genomes fall outside this benchmark.</p></article></div>`;
  function readQuery() {
    const q = scoped.find((x) => x.id === $("#transfer-query").value);
    const gold = transferById[q.id],
      pick = transferById[q.learned];
    $("#transfer-readout").innerHTML =
      `<div class="label">Human chr${q.chrom} · ${coordinate(gold.h)} bp</div>
    <div class="compare">${[
      [pick, "Learned joint"],
      [gold, "Published partner"],
    ]
      .map(
        ([r, n]) =>
          `<article><div class="label">${n}</div><h3>${r.id}</h3><div>${r.species === "bonobo" ? "Bonobo" : species[r.species]} · chr${r.apeChr} · ${r.strand === "-" ? "reverse" : "forward"}</div><div class="coordinate">${coordinate(r.a)} bp</div></article>`,
      )
      .join("")}</div>
    <p class="fine">Published rank ${q.ranks[study.methods.indexOf("fullJoint")]} of ${q.pool} · excess cost ${q.goldRegret.toFixed(3)} · exact-length joint choice ${q.exact}</p>`;
  }
  for (const [id, key] of [
    ["study-panel", "transferPanel"],
    ["study-cohort", "transferCohort"],
  ]) {
    $("#" + id).onchange = (e) => {
      state[key] = e.target.value;
      drawTransfer();
      $("#" + id).focus();
      status(
        "Showing " +
          $("#study-panel").selectedOptions[0].text +
          ", " +
          $("#study-cohort").selectedOptions[0].text,
      );
    };
  }
  $("#transfer-query").onchange = (e) => {
    state.transferQuery = e.target.value;
    readQuery();
    status("Inspecting " + state.transferQuery);
  };
  readQuery();
}

function drawSources() {
  view.innerHTML =
    intro(
      "Data & methods",
      "Atlas <i>sources</i>",
      "Every ribbon joins two spans derived from a published UCSC chain. Coordinates and chromosome names belong to the assembly named on each track.",
    ) +
    `<div class="source-grid"><article><div class="label">Alignment release</div><h2>T2T ape genomes</h2>
    <p>The February 2024 UCSC CGL release supplies the 8-way primary-assembly Cactus alignment (2023v2). This atlas reads the two hs1 chain exports for chimpanzee and gorilla.</p>
    <p><a href="https://cglgenomics.ucsc.edu/february-2024-t2t-apes/">Alignment downloads ↗</a> · <a href="https://www.nature.com/articles/s41586-025-08816-3">Yoo et al., Nature (2025) ↗</a></p></article>
    <article><div class="label">Track identity</div><h2>Three assemblies</h2><table class="table"><thead><tr><th>Species</th><th>Assembly / accession</th></tr></thead><tbody>
    <tr><td>Human</td><td>CHM13 v2.0 · hs1</td></tr><tr><td>Chimpanzee</td><td>${assemblies.chimp}</td></tr><tr><td>Gorilla</td><td>${assemblies.gorilla}</td></tr></tbody></table>
    <p>Assembly reports map GenBank accessions to each ape’s own chromosome numbers.</p></article>
    <article><div class="label">Reading the map</div><h2>Intervals and strand</h2><p>The inspector gives base pairs as [start, end). Each axis increases left to right in megabases. A ribbon twists when its published chain runs in reverse. Interior lines illustrate orientation. Zoom centers all tracks on the selected region.</p>
    <p>Mapped human cytobands label each midpoint and supply the window ideograms. <a href="https://genome.ucsc.edu/cgi-bin/hgTrackUi?db=hs1&amp;g=cytoBand">UCSC band track ↗</a></p></article>
    <article><div class="label">Panel construction</div><h2>From links to spans</h2><p>Within each chain, a gap of at least 10 kb on either genome starts a new span. Both spans must cover at least 100 kb. We keep same-homolog pairs wholly inside the human 30–80 Mb window on six chromosomes and remove identical ambiguous endpoints.</p>
    <p>The ${atlas.blocks.length} retained pairs include internal gaps. Overlap and blank space reflect this selection. Reverse orientation alone does not establish an evolutionary event.</p></article>
    <article><div class="label">Retrieval protocol</div><h2>Ranking geometry</h2><p>A listwise linear model learns six distance weights on four whole chromosomes. Candidate features use independent per-axis catalogs. Length uses half-octave bins. The experiment reports micro-averaged top-1 and top-3 recovery on two held-out chromosomes. IDs, strand and alignment scores stay outside the feature matrix.</p>
    <p>The follow-up transfer benchmark fits continuous distances and evaluates joint assignment on eight new human chromosomes, including bonobo GCA_028858825.2 from the 10-way Minigraph-Cactus graph.</p><p><a href="#transfer">Inspect the transfer benchmark ↗</a></p></article>
    <article><div class="label">Attribution</div><h2>Data and type</h2><p>T2T-Primates releases its project data under CC0. UCSC supplies the NCBI-derived cytobands and the assembly reports. Instrument Serif and DM Sans are distributed under the SIL Open Font License. All figures are drawn from this panel.</p>
    <p><a href="https://github.com/marbl/Primates#data-reuse-and-license">T2T reuse terms ↗</a> · <a href="https://static.ensembl.org/info/genome/compara/index.html">Comparative genomics background ↗</a></p></article></div>`;
}
function render() {
  chartObserver?.disconnect();
  const page = currentPage();
  document.querySelectorAll("nav a").forEach((link) => {
    if (link.hash === "#" + page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.title =
    {
      atlas: "Atlas",
      experiment: "Retrieval experiment",
      sources: "Data and methods",
      transfer: "Transfer benchmark",
    }[page] + " · Comparative Chromosome Atlas";
  if (page === "atlas") drawAtlas();
  if (page === "experiment") drawExperiment();
  if (page === "transfer") drawTransfer();
  if (page === "sources") drawSources();
}
async function loadData(name) {
  const embedded = document.getElementById("data-" + name);
  if (embedded) return JSON.parse(embedded.textContent);
  const response = await fetch("data/" + name + ".json");
  if (!response.ok) throw new Error("Cannot load " + name);
  return response.json();
}
async function start() {
  let transfer;
  [atlas, results, study, predictions, transfer] = await Promise.all([
    loadData("atlas"),
    loadData("results"),
    loadData("study"),
    loadData("predictions"),
    loadData("transfer"),
  ]);
  transferById = Object.fromEntries(transfer.blocks.map((r) => [r.id, r]));
  byId = Object.fromEntries(atlas.blocks.map((r) => [r.id, r]));
  queryById = Object.fromEntries(results.queries.map((q) => [q.id, q]));
  $(".skip").onclick = (event) => {
    event.preventDefault();
    $("#main").focus();
  };
  $("#print").onclick = () => window.print();
  window.addEventListener("hashchange", () => {
    render();
    $("#main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  render();
}
start().catch((e) => {
  view.textContent =
    "The atlas data could not be loaded. Open the standalone atlas or start the local server.";
  console.error(e);
});
