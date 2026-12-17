import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, sep, extname} from 'node:path';

const dev = process.argv.includes('--dev');
const root = resolve(process.env.PETTWIN_PREVIEW_ROOT || (dev ? '.' : 'dist'));
const port = Number(process.env.PETTWIN_PORT || (dev ? 5173 : 4173));
const base = process.env.PETTWIN_BASE || '/';
const host = process.env.PETTWIN_HOST || '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json'
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith(base)) throw new Error('outside base');
    const relative = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
    const publicFile = /^((?:index|photo)\.html|manifest\.webmanifest|(?:apple-touch-icon|icon-192|icon-512)\.png|sw\.js|(?:styles|src|assets)\/[\w/.-]+)$/;
    const file = resolve(root, relative);
    if (!file.startsWith(root + sep) || !publicFile.test(relative) ||
        relative.split('/').includes('..') || (dev && relative === 'sw.js')) throw new Error('outside root');
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'});
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, host, () => console.log('http://' + host + ':' + port + base));
