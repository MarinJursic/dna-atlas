// Both arcs use forward assembly coordinates. Only published links carry strand.
const apeNames = { bonobo: "Bonobo", chimp: "Chimpanzee", gorilla: "Gorilla" };
const icons = {
  prev: "M14 5l-7 7 7 7",
  next: "M10 5l7 7-7 7",
  focus: "M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5",
  close: "M6 6l12 12M18 6L6 18",
  zoom: "M15.5 15.5l5 5M6.5 10h7M10 6.5v7",
  reset: "M15.5 15.5l5 5M6.5 10h7",
};
function glyph(name) {
  const circle = ["zoom", "reset"].includes(name)
    ? '<circle cx="10" cy="10" r="7"/>'
    : "";
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${circle}<path d="${icons[name]}"/></svg>`;
}
const valueMb = (n) => Number((n / 1e6).toFixed(2));
const prettyInterval = (interval) =>
  interval.map((n) => n.toLocaleString("en-US")).join("–");
const point = (side, fraction, radius = 247) => {
  const degrees =
    side === "human" ? -104 - 152 * fraction : -76 + 152 * fraction;
  const a = (degrees * Math.PI) / 180;
  return [360 + radius * Math.cos(a), 300 + radius * Math.sin(a)];
};
const xy = (p) => p.map((n) => n.toFixed(2)).join(",");
const lerp = (a, b, t) => a + (b - a) * t;
function arc(side, start, end, radius) {
  return `M${xy(point(side, start, radius))} A${radius},${radius} 0 0 ${side === "human" ? 0 : 1} ${xy(point(side, end, radius))}`;
}
function curve(h, a) {
  const source = point("human", h, 239),
    target = point("ape", a, 239);
  const c1 = [lerp(source[0], 360, 0.85), lerp(source[1], 300, 0.78)];
  const c2 = [lerp(target[0], 360, 0.85), lerp(target[1], 300, 0.78)];
  return `M${xy(source)} C${xy(c1)} ${xy(c2)} ${xy(target)}`;
}
function extent(intervals) {
  const lo = Math.min(...intervals.map((i) => i[0])),
    hi = Math.max(...intervals.map((i) => i[1]));
  const step = hi - lo > 24e6 ? 5e6 : 1e6;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}
function fraction(v, range) {
  return (v - range[0]) / (range[1] - range[0]);
}
function axis(side, range, title) {
  let marks = `<path class="arc-spine" d="${arc(side, 0, 1, 253)}"/>`;
  const step = range[1] - range[0] > 45e6 ? 10e6 : 5e6;
  for (let v = Math.ceil(range[0] / 1e6) * 1e6; v <= range[1]; v += 1e6) {
    const f = fraction(v, range),
      major = v % step === 0;
    marks += `<path class="arc-tick" d="M${xy(point(side, f, 254))}L${xy(point(side, f, major ? 261 : 257))}"/>`;
    if (major) {
      const [x, y] = point(side, f, 268);
      marks += `<text class="arc-number" x="${x}" y="${y + 3}" text-anchor="${side === "human" ? "end" : "start"}">${valueMb(v)}</text>`;
    }
  }
  return `<g aria-hidden="true">${marks}<text class="arc-label" x="${side === "human" ? 208 : 512}" y="29" text-anchor="middle">${title}</text></g>`;
}

export function mountMatches(
  view,
  predictions,
  records,
  announce,
  rankIndex,
  saved,
) {
  let species = saved.species ?? "bonobo",
    chrom = saved.chrom ?? 4,
    selected = saved.selected ?? "TB0010",
    published = saved.published ?? false,
    mix = Number(published);
  let group,
    hRange,
    aRange,
    zoom = false,
    focused = false,
    frame = 0,
    motionStart = 0;
  let camera = 1,
    cameraY = 300,
    transitionFrom = 0,
    startScale = 1,
    startY = 300;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  view.innerHTML = `<section class="match-studio" aria-label="Chromosome match viewer">
    <div class="match-intro"><h1>Human<span class="species-line"><span class="times" aria-hidden="true">×</span><span class="species-choice"><span id="ape-name"></span><select id="match-species" aria-label="Compare human with">${Object.entries(
      apeNames,
    )
      .map(([v, n]) => `<option value="${v}">${n}</option>`)
      .join("")}</select><i aria-hidden="true">⌄</i></span></span></h1>
    <label class="catalog-label"><span>Human chromosome</span><select id="match-chrom" aria-label="Human chromosome"></select></label>
    <a class="sight-entry" href="#sight">How does this relate to sight? <span aria-hidden="true">→</span></a></div>
    <div class="match-art"><svg class="match-figure" viewBox="0 0 720 600" aria-label="Paired chromosome intervals in megabases. Select a ribbon to inspect its match." role="group"><g class="match-camera"><g class="arc-axes"></g><g class="arc-links"></g></g></svg></div>
    <div class="match-mode" role="group" aria-label="Correspondence shown"><button id="mode-model" aria-pressed="true">Model</button><button id="mode-published" aria-pressed="false">Published</button></div>
    <div class="match-tools"><button id="match-zoom" class="icon-key" aria-label="Zoom into match" aria-pressed="false">${glyph("zoom")}</button><button id="match-focus" class="icon-key" aria-label="Enter focus view" aria-pressed="false">${glyph("focus")}</button></div>
    <div class="match-foot"><div class="query-step"><button id="match-prev" class="icon-key" aria-label="Previous region">${glyph("prev")}</button><select id="match-query" aria-label="Human region"></select><button id="match-next" class="icon-key" aria-label="Next region">${glyph("next")}</button></div>
    <div class="match-reading"><span class="active-swatch" aria-hidden="true"></span><span id="match-outcome"></span><button id="inspect-match" aria-expanded="false" aria-controls="match-sheet">Details <b aria-hidden="true">＋</b></button></div></div>
    <section id="match-sheet" class="match-sheet" hidden aria-label="Selected match details"><div id="match-data"></div><button id="close-sheet" class="icon-key" aria-label="Close match details">${glyph("close")}</button></section>
  </section>`;
  const find = (s) => view.querySelector(s);
  const stage = find(".match-studio"),
    cameraG = find(".match-camera"),
    links = find(".arc-links");
  const button = (id, fn) => find("#" + id).addEventListener("click", fn);
  const prediction = () => group.find((q) => q.id === selected);
  function details() {
    const q = prediction(),
      h = records[q.id],
      pick = records[q.learned],
      hit = q.id === q.learned;
    const ape = apeNames[species];
    find("#match-outcome").textContent = hit
      ? "Same partner"
      : "Different partners";
    find("#match-data").innerHTML = `<h2>Region ${q.id}</h2><dl>
      <dt>Human · chr ${chrom}</dt><dd>${prettyInterval(h.h)} bp</dd>
      <dt>Model · ${ape} chr ${pick.apeChr}</dt><dd>${prettyInterval(pick.a)} bp</dd>
      <dt>Published · ${ape} chr ${h.apeChr}</dt><dd>${prettyInterval(h.a)} bp</dd>
      <dt>Published strand</dt><dd>${h.strand === "-" ? "Reverse" : "Forward"}</dd>
      <dt>Published partner’s rank</dt><dd>${q.ranks[rankIndex]} of ${q.pool}</dd></dl>
      <p>Each arc has its own scale in Mb. A twist in the published view marks a reversed interval.</p>`;
  }
  function drawLinks() {
    const layers = [];
    for (const q of group) {
      const h = records[q.id],
        target = records[q.learned],
        active = q.id === selected;
      const source = h.h.map((v) => fraction(v, hRange));
      const predicted = target.a.map((v) => fraction(v, aRange));
      const actual = h.a.map((v) => fraction(v, aRange));
      if (h.strand === "-") actual.reverse();
      const dest = predicted.map((v, i) => lerp(v, actual[i], mix));
      const width = Math.max(
        source[1] - source[0],
        Math.abs(dest[1] - dest[0]),
      );
      const count = Math.max(3, Math.min(80, Math.ceil(width * 308)));
      const threads = [];
      for (let j = 0; j < count; j++) {
        const f = j / (count - 1);
        threads.push(curve(lerp(...source, f), lerp(...dest, f)));
      }
      const center = curve(
        (source[0] + source[1]) / 2,
        (dest[0] + dest[1]) / 2,
      );
      const ends = [
        arc("human", source[0], source[1], 245),
        arc("ape", Math.min(...dest), Math.max(...dest), 245),
      ].join(" ");
      const shape = `<g class="fiber ${active ? "active" : ""}" data-query="${q.id}">
        <path class="filaments" d="${threads.join(" ")}"/>
        <path class="arc-block" d="${ends}"/><path class="fiber-hit" d="${center}" />
        <path class="end-hit" d="${ends}"/>${active ? ["human", "ape"].map((s, i) => `<circle class="terminal" cx="${point(s, i ? (dest[0] + dest[1]) / 2 : (source[0] + source[1]) / 2, 245)[0]}" cy="${point(s, i ? (dest[0] + dest[1]) / 2 : (source[0] + source[1]) / 2, 245)[1]}" r="3.3"/>`).join("") : ""}</g>`;
      if (active) layers.push(shape);
      else layers.unshift(shape);
    }
    links.innerHTML = layers.join("");
    cameraG.setAttribute(
      "transform",
      `translate(360 300) scale(${camera}) translate(-360 ${-cameraY})`,
    );
  }
  function animate() {
    cancelAnimationFrame(frame);
    transitionFrom = mix;
    startScale = camera;
    startY = cameraY;
    motionStart = performance.now();
    const q = prediction(),
      h = records[q.id],
      a = records[published ? q.id : q.learned];
    const y =
      (point("human", fraction((h.h[0] + h.h[1]) / 2, hRange))[1] +
        point("ape", fraction((a.a[0] + a.a[1]) / 2, aRange))[1]) /
      2;
    const targetY = zoom ? Math.min(365, Math.max(235, y)) : 300;
    function tick(now) {
      const t = reduced.matches
        ? 1
        : Math.min(1, Math.max(0, (now - motionStart) / 660));
      const e = t * t * (3 - 2 * t);
      mix = lerp(transitionFrom, Number(published), e);
      camera = lerp(startScale, zoom ? 1.52 : 1, e);
      cameraY = lerp(startY, targetY, e);
      drawLinks();
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(motionStart);
  }
  function setMode(value) {
    if (published === value) return;
    published = value;
    find("#mode-model").setAttribute("aria-pressed", String(!value));
    find("#mode-published").setAttribute("aria-pressed", String(value));
    animate();
    announce(
      value ? "Showing published pairings" : "Showing model predictions",
    );
  }
  function pick(id) {
    if (!group.some((q) => q.id === id)) return;
    selected = id;
    find("#match-query").value = id;
    details();
    if (zoom) animate();
    else drawLinks();
    announce("Selected " + id);
  }
  function step(direction) {
    const i = group.findIndex((q) => q.id === selected);
    pick(group[(i + direction + group.length) % group.length].id);
  }
  function setGroup() {
    find("#match-species").value = species;
    find("#ape-name").textContent = apeNames[species];
    find("h1").setAttribute("aria-label", "Human and " + apeNames[species]);
    find("#mode-model").setAttribute("aria-pressed", String(!published));
    find("#mode-published").setAttribute("aria-pressed", String(published));
    cancelAnimationFrame(frame);
    const available = predictions.filter((q) => q.species === species);
    const chroms = [...new Set(available.map((q) => q.chrom))].sort(
      (a, b) => a - b,
    );
    if (!chroms.includes(chrom)) chrom = chroms[0];
    find("#match-chrom").innerHTML = chroms
      .map((c) => `<option value="${c}">${c}</option>`)
      .join("");
    find("#match-chrom").value = chrom;
    group = available
      .filter((q) => q.chrom === chrom)
      .sort((a, b) => records[a.id].h[0] - records[b.id].h[0]);
    if (!group.some((q) => q.id === selected))
      selected = (group.find((q) => q.learned !== q.id) || group[0]).id;
    const first = records[group[0].id];
    hRange = extent(group.map((q) => records[q.id].h));
    aRange = extent(group.map((q) => records[q.id].a));
    find(".arc-axes").innerHTML =
      axis("human", hRange, `Human · chr ${chrom} · Mb`) +
      axis("ape", aRange, `${apeNames[species]} · chr ${first.apeChr} · Mb`);
    find("#match-query").innerHTML = group
      .map(
        (q, i) =>
          `<option value="${q.id}">Region ${String(i + 1).padStart(2, "0")} / ${group.length}</option>`,
      )
      .join("");
    find("#match-query").value = selected;
    mix = Number(published);
    zoom = false;
    camera = 1;
    cameraY = 300;
    zoomButton();
    details();
    drawLinks();
  }
  function zoomButton() {
    const b = find("#match-zoom");
    b.setAttribute("aria-pressed", String(zoom));
    b.setAttribute(
      "aria-label",
      zoom ? "Fit both chromosome arcs" : "Zoom into match",
    );
    b.innerHTML = glyph(zoom ? "reset" : "zoom");
  }
  function changeZoom() {
    zoom = !zoom;
    zoomButton();
    animate();
  }
  function sheet(open) {
    find("#match-sheet").hidden = !open;
    find("#inspect-match").setAttribute("aria-expanded", String(open));
    if (open) find("#close-sheet").focus();
    else find("#inspect-match").focus();
  }
  function focusView(on) {
    focused = on;
    stage.classList.toggle("is-focused", on);
    document.body.classList.toggle("match-focused", on);
    find("#match-sheet").hidden = true;
    find("#inspect-match").setAttribute("aria-expanded", "false");
    const b = find("#match-focus");
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", on ? "Exit focus view" : "Enter focus view");
    b.innerHTML = glyph(on ? "close" : "focus");
    b.focus();
    announce(
      on
        ? "Focus view. Left and right select regions. Space switches model and published. Escape exits."
        : "Match viewer",
    );
  }
  function keys(e) {
    if (!focused || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") focusView(false);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.code === "Space") setMode(!published);
    else if (e.key === "+" || e.key === "=" || e.key === "-") changeZoom();
    else return;
    e.preventDefault();
  }
  find("#match-species").onchange = (e) => {
    species = e.target.value;
    setGroup();
    announce("Showing " + apeNames[species]);
  };
  find("#match-chrom").onchange = (e) => {
    chrom = Number(e.target.value);
    setGroup();
    announce("Human chromosome " + chrom);
  };
  find("#match-query").onchange = (e) => pick(e.target.value);
  links.onclick = (e) => {
    const el = e.target.closest("[data-query]");
    if (el) pick(el.dataset.query);
  };
  button("match-prev", () => step(-1));
  button("match-next", () => step(1));
  button("mode-model", () => setMode(false));
  button("mode-published", () => setMode(true));
  button("match-zoom", changeZoom);
  button("match-focus", () => focusView(!focused));
  button("inspect-match", () => sheet(find("#match-sheet").hidden));
  button("close-sheet", () => sheet(false));
  stage.addEventListener("keydown", (e) => {
    if (!focused && e.key === "Escape" && !find("#match-sheet").hidden)
      sheet(false);
  });
  window.addEventListener("keydown", keys);
  setGroup();
  return () => {
    cancelAnimationFrame(frame);
    Object.assign(saved, { species, chrom, selected, published });
    window.removeEventListener("keydown", keys);
    document.body.classList.remove("match-focused");
  };
}
