// Local development server. It builds the generated files again for each request, so a reload shows each edit.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatedFiles } from './version.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT ?? 8080);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webp': 'image/webp',
  '.json': 'application/json',
};
const generated = Object.keys(generatedFiles());
const files = new Set(
  (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && Object.hasOwn(types, extname(entry.name)))
    .map((entry) => entry.name)
    .concat(generated),
);

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const path = req.url.split('?', 1)[0];
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!files.has(file)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const data = generated.includes(file)
      ? Buffer.from(generatedFiles()[file])
      : await readFile(join(root, file));
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Unable to read game asset');
  }
});
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' + port + ' is busy. Set PORT to another number and restart.'
      : error.message,
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log('FPV DROPSHIP running at http://127.0.0.1:' + server.address().port + '/');
});
