// Local static server for the generated SPA (.output/public), with the SPA fallback; E2E and checks.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = new URL('.output/public/', import.meta.url).pathname;
const port = Number(process.env.PORT ?? 3001);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  for (const candidate of [path, join(path, 'index.html'), '/200.html']) {
    try {
      const body = await readFile(join(root, candidate));
      return res.writeHead(200, { 'content-type': types[extname(candidate)] ?? 'application/octet-stream' }).end(body);
    } catch {}
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`web host on http://localhost:${port}`));
