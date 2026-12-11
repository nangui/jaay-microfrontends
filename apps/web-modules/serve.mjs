// Local static server for dist/, on its own origin like in production, with CORS for the host.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const port = Number(process.env.PORT ?? 4201);
const types = { '.js': 'text/javascript', '.json': 'application/json', '.map': 'application/json' };
createServer(async (req, res) => {
  const path = join('dist', normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-cache' };
  try {
    const body = await readFile(path);
    res.writeHead(200, { ...headers, 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, headers).end();
  }
}).listen(port, () => console.log(`modules remote on http://localhost:${port}`));
