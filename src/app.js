import {
  overlaps,
  midpoint,
  scale,
  domainAt,
  tickValues,
  ribbonPath,
} from "./geometry.js";

import { createAtlasLoader } from "./loading.js";
import { mountStrands } from "./strands.js";
import { mountMatches } from "./matches.js";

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
  match: {},
  strands: {},
};
let atlas,
  results,
  study,
  predictions,
  sight,
  sightChapters,
  strandWindows,
  strandReferences,
  mammalWindows,
  vertebrateWindows,
  transferById,
  byId,
  queryById,
  chartObserver;
const intro = (title, lead) => `<div class="intro"><div>
  <h1>${title}</h1></div><p class="lead">${lead}</p></div>`;
const status = (message) => {
  $("#status").textContent = message;
};
const currentPage = () =>
  ["atlas", "experiment", "transfer", "sources", "sight", "strands"].includes(
    location.hash.slice(1),
  )
    ? location.hash.slice(1)
    : "matches";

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
    <p class="strand ${reverse ? "" : "neutral"}">${reverse ? "⇄ &nbsp; Reverse strand" : "→ &nbsp; Forward strand"}</p>
    <div class="specimen"><div><p>Human · chr${r.chr}</p><div class="coordinate">${coordinate(r.h)}</div></div>
    <div class="pair"><p>${species[r.species]} · chr${r.apeChr}</p><div class="coordinate">${coordinate(r.a)}</div></div></div>
    <details class="block-extra"><summary>Block details</summary><dl class="record-stats"><dt>Human span</dt><dd>${mb(r.h[1] - r.h[0])} Mb</dd><dt>Midpoint band</dt><dd>${r.chr}${band?.[2] || " (unmapped)"}</dd>
    <dt>Chain / segment</dt><dd>${r.chain} / ${r.part}</dd></dl></details>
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
  view.innerHTML =
    intro(
      "Alignment map",
      "Select a ribbon to inspect its coordinates and direction.",
    ) +
    `<div class="windows" role="group" aria-label="Chromosome windows">${plates.map((p) => `<button class="window" data-chr="${p.chr}" aria-pressed="${p.chr === state.chr}"><span><strong><span class="long-name">Chromosome</span><span class="short-name">Chr</span> ${p.chr}</strong><small>${p.chr === state.chr && p.bounds !== state.bounds ? "Full study window" : p.title}</small></span>${ideogram(p.chr, p.chr === state.chr ? state.bounds : p.bounds)}</button>`).join("")}</div>
    <div class="workspace"><section class="map-pane" aria-label="Alignment map"><div class="map-head"><div><h2 class="sub" id="map-sub"></h2></div>
    <div class="tools" role="group" aria-label="Linked zoom"><button id="zoom-out" aria-label="Zoom out">−</button><output id="zoom-level"></output><button id="zoom-in" aria-label="Zoom in">+</button><button class="fit" id="fit">Fit</button></div></div>
    <div class="plot" id="plot"></div><div class="legend"><span><i class="swatch"></i>Forward</span><span><i class="swatch rev"></i>Reverse</span><span><i class="swatch sel"></i>Selected</span><span class="units">Axes in Mb</span></div></section>
    <aside id="panel" class="panel" aria-label="Alignment block details"></aside></div>
    <div class="under"><span>${windowRows().length} paired blocks in this window. Coordinates use 0-based, half-open intervals.</span><a href="#sources">Track sources ↗</a><span class="print-source">Source: UCSC CGL · T2T Apes, February 2024 · Yoo et al. (2025)</span></div>
`;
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
      "Retrieval <i>experiment</i>",
      "Can block geometry recover a published partner? Each human interval competes against every supplied target interval on its ape chromosome.",
    ) +
    `<div class="eval-grid"><section><div class="label">Historical holdout · v1</div><h2 class="section-title">Recovery by rank</h2>
    <p class="fine">${m.n} human-to-ape queries · chromosomes 7 and 12</p>
    <table class="table"><thead><tr><th>Method</th><th>Top 1</th><th>Top 3</th></tr></thead><tbody>${methods.map(([key, name]) => `<tr class="${key === "model" ? "model" : ""}"><td>${name}</td>${[1, 3].map((k) => `<td data-metric="${key}${k}">${pct(m[key + k], m.n)}<small>${m[key + k]} / ${m.n}</small></td>`).join("")}</tr>`).join("")}</tbody></table>
    <details class="summary-wrap"><summary>Results by chromosome pair</summary><table class="table"><thead><tr><th>Human / ape</th><th>Support</th><th>Ranker 1 / 3</th><th>Baseline 1 / 3</th></tr></thead><tbody>${results.groups.map((g) => `<tr><td>Chr ${g.chrom} · ${species[g.species]}</td><td>${g.n}</td><td>${g.model1} / ${g.model3}</td><td>${g.baseline1} / ${g.baseline3}</td></tr>`).join("")}</tbody></table></details></section>
    <section id="query-panel"></section></div>
    <p class="endnote">The original model trained on chromosomes 3, 6, 8 and 11. Each query ranks 18–37 published intervals. <a href="#transfer">See the follow-up study ↗</a></p>`;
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
    <details class="readout"><summary>First three candidates</summary><table class="table"><thead><tr><th>Rank</th><th>Trained ranker</th><th>Exact length</th></tr></thead><tbody>${q.modelTop.map((id, i) => `<tr><td>${i + 1}</td><td>${id}</td><td>${q.exactTop[i]}</td></tr>`).join("")}</tbody></table><p>Relative-position top interval · ${coordinate(base.a)} bp</p></details>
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
  view.innerHTML = `<article class="study-paper"><h1>Study notes</h1>
    <p class="study-finding">The model found <strong>${study.panels.bonobo.all.methods.fullJoint.top1} of ${study.panels.bonobo.all.n}</strong> bonobo partners on its first try. Matching by length alone found ${study.panels.bonobo.all.methods.exactJoint.top1}.</p>
    <p class="study-qualifier">Across eight held-out chromosomes the average gain was ${(100 * primary.delta).toFixed(2)} percentage points. Three chromosomes improved and five tied (paired sign-flip p = ${primary.p.toFixed(2)}).</p>
    <h2>Results</h2>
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
    <table class="table">${heading}<tbody>${rows(methods.slice(0, 2))}</tbody></table>
    <details class="summary-wrap"><summary>Other methods and feature tests</summary><table class="table">${heading}<tbody>${rows(methods.slice(2))}</tbody></table></details>
    <details class="summary-wrap study-query" id="study-query"><summary>Inspect an individual prediction</summary><div>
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
    <div id="transfer-readout"></div></details>
    <p class="endnote"><a href="#experiment">Original experiment ↗</a> &nbsp;·&nbsp; <a href="#sources">Data sources ↗</a></p></article>`;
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
    <p class="fine">Published rank ${q.ranks[study.methods.indexOf("fullJoint")]} of ${q.pool} · excess cost ${q.goldRegret.toFixed(3)} · exact-length joint choice ${q.exact}</p><button class="soft-action" id="view-ribbons">See these ribbons ↗</button>`;
    $("#view-ribbons").onclick = () => {
      state.match = {
        species: q.species,
        chrom: q.chrom,
        selected: q.id,
        published: false,
      };
      location.hash = "matches";
    };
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

function sightMedia(path) {
  return document.getElementById("sight-media-" + path)?.textContent || path;
}
function drawSight() {
  const block = transferById[sight.block];
  const query = predictions.find((q) => q.id === block.id);
  const number = (v) => v.toLocaleString("en-US");
  view.innerHTML = `<article class="sight-story">
    <div class="sight-head"><a href="#matches">← Region matches</a><h1>Seeing in dim light</h1>
    <p>What does a chromosome map have to do with finding your way in the dark?</p></div>
    <div class="sight-body"><div class="sight-screen">
      <video id="sight-film" controls playsinline preload="metadata" aria-label="Seeing in dim light, narrated film" poster="${sightMedia("src/sight/eye.jpg")}">
        <source src="${sightMedia("outputs/Sight-explainer.mp4")}" type="video/mp4">
        <track kind="captions" srclang="en" label="English captions" src="${sightMedia("outputs/Sight-captions.vtt")}">
      </video>
      <div class="sight-chapters" aria-label="Play a chapter">${sightChapters
        .map(
          (ch) =>
            `<button type="button" data-time="${ch.start}" aria-label="Play from ${ch.label}">${ch.label}</button>`,
        )
        .join("")}</div>
    </div><div class="sight-copy">
      <h2>From the eye to the map</h2>
      <p>Step into a dark room and your eyes take time to adjust. A protein called <strong>RPE65</strong> helps cells at the back of your eye recycle a material you need to sense light again.</p>
      <p>The gene for that protein sits on human chromosome 1. To study the same stretch in a bonobo, a researcher first needs to know where to look.</p>
      <p>Here the model picked the published match from <strong>${query.pool} regions</strong>. The alignment shows that the stretch runs in the opposite direction. Measuring how well either species sees takes a separate experiment.</p>
      <a id="sight-match" href="#matches">Explore this chromosome match <span aria-hidden="true">→</span></a>
    </div></div>
    <details class="sight-evidence"><summary>See the coordinates and sources</summary>
      <p>Human RPE65 spans ${coordinate(sight.human)} on chromosome 1 of CHM13 v2.0. Within the published block, ${number(sight.alignedBases)} of ${number(sight.human[1] - sight.human[0])} human bases align in ${sight.linkCount} pieces. Together they span ${coordinate(sight.bonoboEnvelope)} on bonobo chromosome 1 (${block.acc}). This is a projection of the human gene’s location. The model was scored on the larger block, ${block.id}.</p>
      <p>Coordinates count from zero and exclude the end. Eye imagery is illustrative.</p>
      <p><a href="https://medlineplus.gov/genetics/gene/rpe65/">RPE65 and sight · MedlinePlus</a> · <a href="https://www.ncbi.nlm.nih.gov/gene/6121">Human gene annotation · NCBI</a> · <a href="https://cglgenomics.ucsc.edu/february-2024-t2t-apes/">Published alignment · UCSC</a></p>
    </details></article>`;
  const film = $("#sight-film");
  const chapters = [...view.querySelectorAll(".sight-chapters button")];
  const showChapter = () => {
    const next = chapters.findIndex(
      (b) => Number(b.dataset.time) > film.currentTime + 0.02,
    );
    const current = next === -1 ? chapters.length - 1 : Math.max(0, next - 1);
    chapters.forEach((b, i) =>
      i === current
        ? b.setAttribute("aria-current", "step")
        : b.removeAttribute("aria-current"),
    );
  };
  for (const button of chapters) {
    button.onclick = () => {
      const seek = () => {
        film.currentTime = Number(button.dataset.time);
        film
          .play()
          .catch(() => status("Use the film’s play control to continue."));
      };
      if (film.readyState >= 1) seek();
      else film.addEventListener("loadedmetadata", seek, { once: true });
    };
  }
  film.addEventListener("timeupdate", showChapter);
  showChapter();
  $("#sight-match").onclick = () => {
    state.match = {
      species: block.species,
      chrom: block.chr,
      selected: block.id,
      published: true,
    };
  };
}

function drawSources() {
  view.innerHTML = `<article class="study-paper sources-paper"><h1>Sources</h1>
    <h2>Genome alignments</h2><p>The chromosome coordinates come from the T2T-Primates project. Chimpanzee and gorilla use the 8-way Progressive Cactus alignment. Bonobo uses the 10-way Minigraph-Cactus alignment. Both use the human CHM13 v2.0 reference.</p>
    <p><a href="https://cglgenomics.ucsc.edu/february-2024-t2t-apes/">UCSC alignment downloads ↗</a> &nbsp;·&nbsp; <a href="https://doi.org/10.1038/s41586-025-08816-3">Yoo et al., Nature (2025) ↗</a></p>
    <h2>Assemblies</h2><table class="table"><thead><tr><th>Species</th><th>Assembly</th></tr></thead><tbody><tr><td>Human</td><td>CHM13 v2.0 · hs1</td></tr><tr><td>Bonobo</td><td>GCA_028858825.2</td></tr><tr><td>Chimpanzee</td><td>${assemblies.chimp}</td></tr><tr><td>Gorilla</td><td>${assemblies.gorilla}</td></tr></tbody></table>
    <h2>Reference letters</h2><p>The strand viewer reads 121 positions in each assembly at the published match. Reverse-strand partners are reverse-complemented for comparison. The ranking experiment uses only interval geometry.</p>
    <p><a href="https://genome.ucsc.edu/goldenpath/help/api.html">UCSC sequence API ↗</a> &nbsp;·&nbsp; <a href="https://www.rcsb.org/structure/1BNA">Molecular shape · PDB 1BNA ↗</a> &nbsp;·&nbsp; <a href="https://github.com/MarinJursic/dna-atlas/blob/main/docs/SPECIES.md">Six-species windows and art credits ↗</a></p>
    <h2>Reading the coordinates</h2><p>Each axis uses megabases. Details give the exact start and end in base pairs, with the end excluded. In the published view, a twisted ribbon marks a reverse-strand interval. The model predicts which interval matches. Strand comes from the source alignment.</p>
    <p>Each span covers at least 100 kb on both assemblies. A gap of 10 kb or more splits a span. The linear map also uses human cytoband labels. <a href="https://genome.ucsc.edu/cgi-bin/hgTrackUi?db=hs1&amp;g=cytoBand">UCSC cytobands ↗</a></p>
    <p class="endnote">T2T-Primates data are released under CC0. <a href="https://github.com/marbl/Primates#data-reuse-and-license">Reuse terms ↗</a></p></article>`;
}
let unmountMatches;
function render() {
  unmountMatches?.();
  unmountMatches = undefined;
  chartObserver?.disconnect();
  const page = currentPage();
  document.body.dataset.page = page;
  document.querySelectorAll("nav a").forEach((link) => {
    if (link.hash === "#" + page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.title =
    {
      matches: "Region matches",
      sight: "Seeing in dim light",
      strands: "Linked DNA strands",
      atlas: "Atlas",
      experiment: "Retrieval experiment",
      sources: "Data and methods",
      transfer: "Transfer benchmark",
    }[page] + " · DNA Atlas";
  if (page === "matches")
    unmountMatches = mountMatches(
      view,
      predictions,
      transferById,
      status,
      study.methods.indexOf("fullJoint"),
      state.match,
    );
  if (page === "strands") {
    const saved =
      state.strands.lastStudy === state.match.selected ? state.strands : {};
    unmountMatches = mountStrands(
      view,
      strandWindows,
      strandReferences,
      transferById,
      saved.id || state.match.selected || "TB0010",
      (block, id, selection) => {
        if (block)
          Object.assign(state.match, {
            selected: block.id,
            species: block.species,
            chrom: block.chr,
            published: true,
          });
        state.strands = { id, selection, lastStudy: state.match.selected };
      },
      [mammalWindows, vertebrateWindows],
      saved.selection,
    );
  }
  if (page === "atlas") drawAtlas();
  if (page === "experiment") drawExperiment();
  if (page === "transfer") drawTransfer();
  if (page === "sources") drawSources();
  if (page === "sight") drawSight();
}
const loader = createAtlasLoader();
async function loadData(name) {
  const embedded = document.getElementById("data-" + name);
  if (embedded) return JSON.parse(embedded.textContent);
  const response = await fetch("data/" + name + ".json");
  if (!response.ok) throw new Error("Cannot load " + name);
  return response.json();
}
async function start() {
  let transfer,
    loaded = 0;
  [
    atlas,
    results,
    study,
    predictions,
    transfer,
    sight,
    sightChapters,
    strandWindows,
    strandReferences,
    mammalWindows,
    vertebrateWindows,
  ] = await Promise.all(
    [
      "atlas",
      "results",
      "study",
      "predictions",
      "transfer",
      "sight",
      "sight-chapters",
      "strand-windows",
      "strand-references",
      "species-windows",
      "vertebrate-windows",
    ].map(async (name, _, catalogs) => {
      const catalog = await loadData(name);
      // One milestone per parsed catalog, followed by the first rendered view.
      loader.progress((++loaded * 100) / (catalogs.length + 1));
      return catalog;
    }),
  );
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
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      view.animate([{ opacity: 0.35 }, { opacity: 1 }], {
        duration: 220,
        easing: "ease-out",
      });
    $("#main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  render();
  loader.finish();
}
start().catch((e) => {
  loader.fail();
  console.error(e);
});
