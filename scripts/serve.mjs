import http from "node:http";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  ".mp4": "video/mp4",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".xml": "application/xml",
  ".vtt": "text/vtt",
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};
const rootAssets = new Set([
  "index.html",
  "favicon.ico",
  "favicon.png",
  "apple-touch-icon.png",
  "robots.txt",
  "sitemap.xml",
]);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const name = decodeURIComponent(url.pathname).slice(1) || "index.html";
    if (
      !(
        rootAssets.has(name) ||
        ["outputs/Sight-explainer.mp4", "outputs/Sight-captions.vtt"].includes(
          name,
        ) ||
        /^(src|data)\/[\w./-]+$/.test(name)
      ) ||
      name.includes("..")
    ) {
      res.writeHead(404).end();
      return;
    }
    const contents = await fs.readFile(path.join(root, name));
    if (name.endsWith(".mp4") && req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      const size = contents.length;
      const start =
        match &&
        (match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2])));
      const end =
        match &&
        (match[1] && match[2]
          ? Math.min(Number(match[2]), size - 1)
          : size - 1);
      if (!match || (!match[1] && !match[2]) || start > end || start >= size) {
        res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
        return;
      }
      res
        .writeHead(206, {
          "Content-Type": "video/mp4",
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Content-Length": end - start + 1,
        })
        .end(contents.subarray(start, end + 1));
      return;
    }
    res
      .writeHead(200, {
        "Content-Type": types[path.extname(name)] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      })
      .end(contents);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log("Atlas available at http://127.0.0.1:" + server.address().port),
);
