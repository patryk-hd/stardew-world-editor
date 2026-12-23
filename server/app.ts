// Serves the editor's own page: a finished, compressed build normally, or Vite's live one with `npm run dev`.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { inside, root, write } from './store.ts';

const out = path.join(root, '.cache/app');
type Handler = (req: http.IncomingMessage, res: http.ServerResponse, file: (f: string, cache: string) => void, url: URL) => void;

function sourceStamp() {
  const h = createHash('sha256'), add = (f: string) => { if (statSync(f).isDirectory()) for (const d of readdirSync(f).sort()) add(path.join(f, d)); else h.update(path.relative(root, f)).update(readFileSync(f)); };
  for (const f of ['src', 'shared', 'index.html', 'vite.config.ts', 'package-lock.json']) if (existsSync(path.join(root, f))) add(path.join(root, f));
  return h.digest('hex');
}
export async function appHandler(dev: boolean, port: number): Promise<Handler> {
  if (dev) {
    const { createServer } = await import('vite');
    const vite = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), server: { middlewareMode: true, host: '127.0.0.1', hmr: { host: 'localhost', port: port + 1 } }, appType: 'spa' });
    return (req, res) => vite.middlewares(req, res);
  }
  const stamp = sourceStamp(), mark = path.join(out, 'built.txt');
  if (!existsSync(mark) || readFileSync(mark, 'utf8') !== stamp) {
    console.log('Preparing the editor…'); const { build } = await import('vite');
    await build({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'warn', build: { outDir: out, emptyOutDir: true, target: 'es2023', chunkSizeWarningLimit: 2000 } }); write(mark, stamp);
  }
  return (_req, _res, file, url) => {
    const f = inside(out, decodeURIComponent(url.pathname).slice(1) || 'index.html');
    file(path.basename(f) === 'built.txt' ? '' : f, url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  };
}
