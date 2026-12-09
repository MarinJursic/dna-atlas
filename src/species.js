export const strandNames = {
  human: "Human",
  chimp: "Chimpanzee",
  bonobo: "Bonobo",
  gorilla: "Gorilla",
  cat: "Cat",
  dog: "Dog",
  zebrafish: "Zebrafish",
  chicken: "Chicken",
  frog: "Common frog",
};

// Both base strings stay assembly-forward. Flipping the pair changes which
// species supplies the 5′→3′ comparison direction, even on a negative link.
export function strandCatalog(windows, references, records, ...catalogs) {
  const panel = [];
  function add(id, locus, left, right, source, label = locus) {
    panel.push({
      id,
      locus,
      label,
      source,
      left: left.key,
      species: right.key,
      chr: String(left.chrom),
      apeChr: String(right.chrom),
      assembly: left.assembly,
      acc: right.assembly,
      leftDirection: left.strand,
      starts: [left.start, right.start],
      bases: [left.bases, right.bases],
      strand: left.strand === right.strand ? "+" : "-",
    });
  }
  for (const [id, starts] of Object.entries(windows.starts)) {
    const b = records[id];
    const [h, a] = references.rows[id];
    const human = {
      key: "human",
      chrom: b.chr,
      assembly: "CHM13 v2.0",
      start: starts[0],
      bases: h,
      strand: "+",
    };
    const ape = {
      key: b.species,
      chrom: b.apeChr,
      assembly: references.genomes[b.species] + " · " + b.acc,
      start: starts[1],
      bases: a,
      strand: b.strand,
    };
    add(id, id, human, ape, id);
    add(id + "-rev", id, ape, human, id);
  }
  for (const { name, id = name, rows } of catalogs.flatMap((catalog) => catalog.loci)) {
    for (const left of Object.keys(rows)) {
      for (const right of Object.keys(rows)) {
        if (left === right) continue;
        add(
          [id, left, right].join("-"),
          id,
          { key: left, ...rows[left] },
          { key: right, ...rows[right] },
          null,
          name,
        );
      }
    }
  }
  return panel;
}
