// Static server for dist/ on another origin, with CORS so the host can fetch and import.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const types = { '.js': 'text/javascript', '.json': 'application/json', '.map': 'application/json' };
createServer(async (req, res) => {
  const path = join('dist', decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'access-control-allow-origin': '*' });
    res.end(body);
  } catch { res.writeHead(404, { 'access-control-allow-origin': '*' }); res.end(); }
}).listen(4201, () => console.log('remote on http://localhost:4201'));
