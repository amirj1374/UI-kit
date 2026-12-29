import { build } from 'vite';
import { createServer } from 'node:http';

// Bundle the installed peers and the actual library output in memory only.
const { output } = await build({
  configFile: false,
  publicDir: false,
  build: { write: false, rollupOptions: { input: 'scripts/table-page.js' } }
});
const assets = new Map(output.map((f) => ['/' + f.fileName, f.code ?? f.source]));
const tags = output
  .map((f) =>
    f.isEntry
      ? '<script type="module" src="/' + f.fileName + '"></script>'
      : f.fileName.endsWith('.css')
        ? '<link rel="stylesheet" href="/' + f.fileName + '">'
        : ''
  )
  .join('');
assets.set(
  '/',
  '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>Table benchmark</title><div id="app"></div><button id="run">اجرای آزمون</button><pre dir="ltr" id="results"></pre>' +
    tags +
    '</html>'
);
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/rows') {
    const page = Number(url.searchParams.get('page'));
    const size = Number(url.searchParams.get('size'));
    const sort = url.searchParams.get('sort');
    const totalElements = 63;
    if (!Number.isInteger(page) || page < 0 || ![10, 25, 50, 100].includes(size)) {
      res.writeHead(400).end();
      return;
    }
    const rows = Array.from({ length: totalElements }, (_, id) => ({ id, c0: totalElements - id, c1: 'Row ' + id }));
    if (sort === 'c0,asc') rows.reverse();
    const content = rows.slice(page * size, (page + 1) * size);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ content, page: { number: page, size, totalElements, totalPages: Math.ceil(totalElements / size) } }));
    return;
  }
  if (!assets.has(req.url)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  res.setHeader(
    'content-type',
    req.url === '/'
      ? 'text/html'
      : req.url.endsWith('.js')
        ? 'text/javascript'
        : req.url.endsWith('.css')
          ? 'text/css'
          : 'application/octet-stream'
  );
  res.end(assets.get(req.url));
});
server.listen(0, '127.0.0.1', () => console.log('Open http://127.0.0.1:' + server.address().port + ' (Ctrl+C to stop)'));
