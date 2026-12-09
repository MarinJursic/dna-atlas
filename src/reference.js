// Both source strings run forward on their own assemblies. Only the comparison
// row is read in the left reference orientation. Chromosome coordinates stay forward.
export const baseTypes = "ACGT";
const complements = Object.fromEntries(
  [..."ACGTRYSWKMBDHVN"].map((letter, i) => [letter, "TGCAYRSWMKVHDBN"[i]]),
);
export function complement(letter) {
  return complements[letter];
}
export function referenceIndex(index, width, reverse) {
  return reverse ? width - 1 - index : index;
}
export function orientReference(bases, reverse) {
  return reverse ? [...bases].reverse().map(complement).join("") : bases;
}
export function alignedReferences(pair, reverse) {
  return [pair[0], orientReference(pair[1], reverse)];
}
export function compareBases(a, b) {
  return compareColumn([a, b]);
}
export function compareColumn(letters) {
  if (letters.some((base) => !base || !baseTypes.includes(base)))
    return "Unresolved base";
  return letters.every((base) => base === letters[0])
    ? "Same base"
    : "Different bases";
}
