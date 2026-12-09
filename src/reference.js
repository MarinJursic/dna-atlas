// Both source strings run forward on their own assemblies. Only the comparison
// row is read in the left reference orientation. Chromosome coordinates stay forward.
export const baseTypes = "ACGT";
const complements = Object.fromEntries(
  [..."ACGTRYSWKMBDHVN"].map((letter, i) => [letter, "TGCAYRSWMKVHDBN"[i]]),
);
export function complement(letter) {
  return complements[letter];
}
export function alignedReferences(pair, reverse) {
  return [
    pair[0],
    reverse ? [...pair[1]].reverse().map(complement).join("") : pair[1],
  ];
}
export function compareBases(a, b) {
  if (!baseTypes.includes(a) || !baseTypes.includes(b))
    return "Unresolved base";
  return a === b ? "Same base" : "Different bases";
}
