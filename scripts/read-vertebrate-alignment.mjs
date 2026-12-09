// Read the indexed UCSC bigMaf with byte ranges, never the whole alignment.
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../work/vertebrates/package.json", import.meta.url),
);
const { BigBed } = require("@gmod/bbi");
const { RemoteFile } = require("generic-filehandle2");
const [url, chrom, start, end, ...assemblies] = process.argv.slice(2);
const filehandle = new RemoteFile(url, {
  async fetch(input, options) {
    if (!new Headers(options.headers).has("range"))
      throw new Error("The alignment can only be read by byte range");
    const response = await fetch(input, options);
    if (response.status !== 206) {
      await response.body?.cancel();
      throw new Error(`The alignment host returned HTTP ${response.status} instead of a partial response`);
    }
    return response;
  },
});
const alignment = new BigBed({ filehandle });
const features = await alignment.getFeatures(chrom, Number(start), Number(end));
const blocks = features.map(({ start, end, rest }) => ({
  start,
  end,
  rows: rest
    .split(";")
    .map((line) => line.trim().split(/\s+/))
    .filter(([type, source]) =>
      type === "s" && assemblies.some((asm) => source.startsWith(asm + ".")),
    ),
}));
process.stdout.write(JSON.stringify(blocks));
