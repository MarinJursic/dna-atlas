import { compareColumn } from "./reference.js";

const alignmentNumber = new Intl.NumberFormat("en-US");

export function alignmentPositions(bases, start, reverse) {
  const count = [...bases].filter((base) => base !== "-").length;
  let position = start + (reverse ? count : 1);
  return Array.from(bases, (base) => {
    if (base === "-") return null;
    const current = position;
    position += reverse ? -1 : 1;
    return current;
  });
}

export function alignmentStatus(bases) {
  return bases.includes("-") ? "Alignment gap" : compareColumn(bases);
}

export function mountAlignmentStrip(panel, { example, seek, close, changeMode, share }) {
  panel.innerHTML = `
    <header class="alignment-head">
      <div><h2 id="alignment-heading">Alignment strip</h2><p id="alignment-locus"></p></div>
      <div class="alignment-actions">
        <button id="alignment-example" type="button" aria-pressed="false"${example ? "" : " hidden"}>PAX6 gaps</button>
        <button id="alignment-copy" type="button">Copy link</button>
        <button id="alignment-close" type="button" aria-label="Close alignment" title="Close alignment">×</button>
      </div>
    </header>
    <label id="alignment-manual" hidden>Copy this link <input type="url" readonly></label>
    <div class="alignment-body">
      <div id="alignment-rows" aria-hidden="true"></div>
      <div id="alignment-columns" role="listbox" aria-label="Aligned positions" aria-orientation="horizontal" tabindex="0"></div>
    </div>
    <div class="alignment-foot">
      <p id="alignment-summary" aria-live="polite"></p>
      <div class="alignment-step">
        <button id="alignment-prev" type="button" aria-label="Previous alignment column">‹</button>
        <button id="alignment-next" type="button" aria-label="Next alignment column">›</button>
      </div>
    </div>`;
  const select = (name) => panel.querySelector(name);
  const columns = select("#alignment-columns");
  const labels = select("#alignment-rows");
  const copy = select("#alignment-copy");
  const exampleButton = select("#alignment-example");
  const previous = select("#alignment-prev");
  const next = select("#alignment-next");
  const manual = select("#alignment-manual");
  let linked, exampleWindow, tiles = [], rows = [], index = -1, mode = "linked";
  const human = example?.rows.human;
  const exampleWidth = human?.bases.length ?? 0;
  let exampleIndex = human
    ? Math.max(0, alignmentPositions(human.bases, human.start, false).indexOf(31801792))
    : 0;

  function render() {
    const { label, rows: sourceRows } = mode === "gap" ? exampleWindow : linked;
    select("#alignment-locus").textContent = label;
    rows = sourceRows.map((row) => ({
      ...row,
      positions: alignmentPositions(row.bases, row.start, row.reverse),
    }));
    labels.replaceChildren(...rows.map((row) => {
      const line = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = row.name;
      name.title = row.assembly;
      line.append(name, document.createElement("small"));
      return line;
    }));
    const width = rows[0].bases.length;
    tiles = Array.from({ length: width }, (_, i) => {
      const button = document.createElement("button");
      const bases = rows.map((row) => row.bases[i]);
      button.type = "button";
      button.tabIndex = -1;
      button.id = `alignment-column-${i}`;
      button.dataset.column = i;
      button.dataset.status = alignmentStatus(bases);
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");
      button.setAttribute("aria-label", [
        `Column ${i + 1}, ${button.dataset.status}`,
        ...rows.map(({ name, positions, chrom, reverse }, side) => positions[i] === null
          ? `${name}, gap`
          : `${name}, ${bases[side]}, chromosome ${chrom}, position ${alignmentNumber.format(positions[i])}${reverse ? ", reverse strand" : ""}`),
      ].join(". "));
      for (const base of bases) {
        const cell = document.createElement("span");
        cell.dataset.base = base;
        cell.textContent = base === "-" ? "–" : base;
        button.append(cell);
      }
      return button;
    });
    columns.replaceChildren(...tiles);
    index = -1;
    if (mode === "linked") {
      showColumn(linked.index);
    } else {
      const visible = exampleWindow.columns.findIndex((column) => column >= exampleIndex);
      showColumn(visible < 0 ? tiles.length - 1 : visible);
    }
  }

  function showColumn(value) {
    const tile = tiles[value];
    if (!tile || value === index) return;
    tiles[index]?.setAttribute("aria-selected", "false");
    index = value;
    copy.textContent = "Copy link";
    manual.hidden = true;
    tile.setAttribute("aria-selected", "true");
    columns.setAttribute("aria-activedescendant", tile.id);
    previous.disabled = index === 0;
    next.disabled = index === tiles.length - 1;
    select("#alignment-summary").textContent =
      `${index + 1}/${tiles.length} · ${tile.dataset.status}`;
    rows.forEach((row, i) => {
      const position = row.positions[index];
      labels.children[i].lastElementChild.textContent = position === null
        ? "Gap"
        : `Chr ${row.chrom} · ${alignmentNumber.format(position)}${row.reverse ? " ←" : ""}`;
    });
    columns.scrollLeft += tile.getBoundingClientRect().left -
      columns.getBoundingClientRect().left + (tile.offsetWidth - columns.clientWidth) / 2;
  }

  function setMode(value) {
    mode = value;
    exampleButton.setAttribute("aria-pressed", String(mode === "gap"));
    manual.hidden = true;
    copy.textContent = "Copy link";
    changeMode(mode);
    render();
  }

  function move(value) {
    value = Math.max(0, Math.min(tiles.length - 1, value));
    if (mode === "linked") seek(value);
    else exampleIndex = exampleWindow.columns[value];
    showColumn(value);
  }

  columns.onclick = (event) => {
    const tile = event.target.closest("[data-column]");
    if (!tile) return;
    columns.focus({ preventScroll: true });
    move(Number(tile.dataset.column));
  };
  columns.onkeydown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tiles.length - 1 };
    const value = targets[event.key];
    if (value === undefined) return;
    event.preventDefault();
    move(value);
  };
  previous.onclick = () => move(index - 1);
  next.onclick = () => move(index + 1);
  exampleButton.onclick = () => setMode(mode === "gap" ? "linked" : "gap");
  panel.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };
  select("#alignment-close").onclick = close;
  copy.onclick = async () => {
    const url = share(mode, mode === "gap" ? exampleWindow.columns[index] : index);
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = "Copied";
    } catch {
      manual.hidden = false;
      const input = manual.querySelector("input");
      input.value = url;
      input.select();
    }
  };
  return {
    setWindow(value) {
      linked = value;
      const chosen = value.species.map((key) => example?.rows[key]);
      exampleWindow = null;
      if (chosen.every(Boolean)) {
        // Keep the published column numbers for shared links, even when the
        // choice of species removes columns with no bases in any displayed row.
        const columns = Array.from({ length: exampleWidth }, (_, i) => i)
          .filter((i) => chosen.some((row) => row.bases[i] !== "-"));
        exampleWindow = {
          label: `${example.name} · GRCh38 · Separate from helices`,
          columns,
          rows: chosen.map((row) => ({
            ...row,
            bases: columns.map((i) => row.bases[i]).join(""),
          })),
        };
      }
      exampleButton.hidden = !exampleWindow;
      if (panel.hidden) return;
      if (mode === "gap" && !exampleWindow) setMode("linked");
      else render();
    },
    sync(value) {
      linked.index = value;
      if (!panel.hidden && mode === "linked") showColumn(value);
    },
    open(value = "linked", column) {
      panel.hidden = false;
      if (value === "gap" && Number.isInteger(column) && column >= 0 && column < exampleWidth)
        exampleIndex = column;
      setMode(value === "gap" && exampleWindow ? value : "linked");
    },
    close() {
      panel.hidden = true;
      changeMode("");
    },
    focus() {
      columns.focus({ preventScroll: true });
    },
  };
}
