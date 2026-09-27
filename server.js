import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameServer } from './server/index.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes('--dev');
const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer between 0 and 65535');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
};
let vite;
let game;
const dist = path.join(root, 'dist');
if (!dev && !fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('生产资源尚未构建。先运行 npm run build，再运行 npm run prod。');
  process.exitCode = 1;
} else {
  const webHandler = (req, res) => {
    if (dev) return vite.middlewares(req, res, () => { res.writeHead(404); res.end('Not found'); });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { res.writeHead(400); res.end(); return; }
    if (pathname.includes('\0') || pathname.includes('\\')) { res.writeHead(400); res.end(); return; }
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.resolve(dist, relative);
    const fromRoot = path.relative(dist, file);
    if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) { res.writeHead(403); res.end(); return; }
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
    });
  };
  game = createGameServer({ port, host, webHandler });
  if (dev) {
    const { createServer } = await import('vite');
    vite = await createServer({
      root, appType: 'spa', server: { middlewareMode: true, hmr: false },
    });
  }
  try {
    const address = await game.listen();
    console.log(`[pelican] ${dev ? '开发' : '生产'}服务已启动 http://localhost:${address.port} · 最多 10 名骑手`);
  } catch (error) {
    console.error('[pelican] 无法启动服务:', error.message);
    await game.close(); await vite?.close(); process.exitCode = 1;
  }
  let stopping = false;
  async function stop() {
    if (stopping) return; stopping = true;
    await game.close(); await vite?.close();
  }
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
}
