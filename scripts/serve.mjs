import http from "node:http";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const name = decodeURIComponent(url.pathname).slice(1) || "index.html";
    if (
      !(name === "index.html" || /^(src|data)\/[\w./-]+$/.test(name)) ||
      name.includes("..")
    ) {
      res.writeHead(404).end();
      return;
    }
    const contents = await fs.readFile(path.join(root, name));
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
