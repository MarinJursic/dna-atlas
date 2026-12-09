import { createAtlasLoader } from "./loading.js";
import { mountStrands } from "./strands.js";

const loader = createAtlasLoader();
const catalogNames = [
  "strand-windows",
  "strand-references",
  "transfer",
  "species-windows",
  "vertebrate-windows",
];

async function loadViewerCatalog(name) {
  const embedded = document.getElementById(`data-${name}`);
  if (embedded) return JSON.parse(embedded.textContent);
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(`Cannot load ${name}`);
  return response.json();
}

async function startViewer() {
  let loaded = 0;
  const [windows, references, transfer, mammals, vertebrates] = await Promise.all(
    catalogNames.map(async (name) => {
      const catalog = await loadViewerCatalog(name);
      loader.progress((++loaded * 100) / (catalogNames.length + 1));
      return catalog;
    }),
  );
  const records = Object.fromEntries(
    transfer.blocks.map((block) => [block.id, block]),
  );
  mountStrands(
    document.getElementById("view"),
    windows,
    references,
    records,
    "TB0010",
    null,
    [mammals, vertebrates],
  );
  loader.finish();
}

startViewer().catch((error) => {
  loader.fail();
  console.error(error);
});
