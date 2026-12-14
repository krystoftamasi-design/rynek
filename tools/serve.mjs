import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { networkInterfaces } from 'node:os';
import { previewHost, previewPort, phoneAddresses } from './preview-config.mjs';
import './build.mjs';

const root = path.resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const localOnly = process.argv.includes('--local');
const assets = path.join(root, 'assets');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2'
};
const reloadPath = '/__live_reload';
const clients = new Set();
let version = randomUUID();
let reloadTimer;

function contentType(file) {
  const inSite = path.dirname(file) === root || file.startsWith(assets + path.sep);
  return inSite ? types[path.extname(file).toLowerCase()] : undefined;
}

function changed(directory, filename) {
  if (filename && !contentType(path.resolve(directory, filename))) return;
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    version = randomUUID();
    for (const client of clients) client.write(`data: ${version}\n\n`);
  }, 75);
}

function liveReloadScript(versionAtRequest) {
  return `<script>
    const rynekPreview = new EventSource(${JSON.stringify(reloadPath)});
    rynekPreview.onmessage = ({ data }) => {
      if (data === ${JSON.stringify(versionAtRequest)}) return;
      rynekPreview.close();
      location.reload();
    };
  </script>`;
}

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === reloadPath && request.method === 'GET') {
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store'
      });
      clients.add(response);
      response.on('close', () => clients.delete(response));
      response.write(`retry: 1000\ndata: ${version}\n\n`);
      return;
    }

    const file = path.resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    const type = contentType(file);
    if (!type) throw new Error('Not a site file');
    if (!(await stat(file)).isFile()) throw new Error('Not a file');
    const versionAtRequest = version;
    let body;
    if (request.method !== 'HEAD') {
      body = await readFile(file);
      if (path.extname(file).toLowerCase() === '.html') {
        body = body.toString('utf8').replace(/<\/body>/i, `${liveReloadScript(versionAtRequest)}$&`);
      }
    }
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Nenalezeno');
  }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port 4173 is already in use. Close the previous Na Rynku server window and start again.'
    : `Server could not start: ${error.code || error.message}`);
  process.exitCode = 1;
});

server.listen(previewPort, localOnly ? '127.0.0.1' : previewHost, () => {
  for (const [directory, recursive] of [[root, false], [assets, true]]) {
    const watcher = watch(directory, { recursive, persistent: false }, (_, filename) => changed(directory, filename));
    watcher.on('error', error => console.error(`Live reload watcher: ${error.message}`));
  }
  console.log('\nNA RYNKU - MOBILE PREVIEW\n');
  console.log(`Computer: http://127.0.0.1:${previewPort}/`);
  if (localOnly) return;
  let addresses = [];
  try { addresses = phoneAddresses(networkInterfaces()); } catch { /* Restricted environments may hide interfaces. */ }
  if (addresses.length) {
    console.log('\nOpen on your phone (same Wi-Fi):');
    for (const address of addresses) console.log(`  ${address}`);
  } else {
    console.log('\nPhone: http://YOUR_COMPUTER_WIFI_IPV4:4173/');
    console.log('Find the computer Wi-Fi IPv4 address in Windows network settings.');
  }
  console.log('\nKeep this window open. Stop with Ctrl+C.');
  console.log('The preview refreshes automatically when you save site files.');
  console.log('If Windows asks, allow Node.js on PRIVATE networks only.');
});
