// البناء: esbuild يجمع التطبيق، ثم تُولَّد قائمة الملفات للعمل دون اتصال.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const WHO = process.env.OWNER || 'aishah', DIR = 'owners/' + WHO; if (!existsSync(DIR + '/owner.json')) throw new Error('لا يوجد مجلد ' + DIR);
const owner = JSON.parse(readFileSync(DIR + '/owner.json', 'utf8'));
const arg = new Set(process.argv.slice(2)), OUT = 'dist', opt = art => ({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'esm', target: ['es2022', 'safari16.4'], jsx: 'automatic', charset: 'utf8', legalComments: 'none', define: { __ARTIFACT__: String(art), __OWNER__: JSON.stringify(owner), 'process.env.NODE_ENV': '"production"' } });
export async function make() {
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); cpSync('public', OUT, { recursive: true }); if (existsSync(DIR + '/icons')) cpSync(DIR + '/icons', OUT + '/icons', { recursive: true });
  for (const f of ['index.html', 'manifest.webmanifest']) writeFileSync(join(OUT, f), readFileSync(join(OUT, f), 'utf8').replaceAll('#354B40', owner.themeColor).replaceAll('#F8F5ED', owner.background));
  await build({ ...opt(false), outfile: OUT + '/app.js', sourcemap: true }); await build({ entryPoints: ['src/styles.css'], minify: true, target: ['safari16.4'], outfile: OUT + '/app.css' });
  const files = ['/', '/app.js', '/app.css', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
  const h = createHash('sha256'); files.forEach(f => h.update(readFileSync(join(OUT, f === '/' ? 'index.html' : f)))); writeFileSync(OUT + '/sw.js', readFileSync('public/sw.js', 'utf8').replace('__HASH__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)));
  console.log(`تم بناء نسخة ${owner.first} في dist`);
}
if (!arg.has('--preview') || !existsSync(OUT)) await make();
if (arg.has('--serve') || arg.has('--preview')) {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.map': 'application/json' }, port = +process.env.PORT || 5173, H = Object.fromEntries(JSON.parse(readFileSync('vercel.json', 'utf8')).headers[1].headers.map(h => [h.key, h.value])); // ترويسات الأمان نفسها المستخدمة في النشر
  createServer((q, r) => { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''); let f = join(OUT, p); if (p === '/' || !existsSync(f)) f = join(OUT, 'index.html'); r.writeHead(200, { ...H, 'Content-Type': (T[extname(f)] ?? 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(readFileSync(f)); }).listen(port, () => console.log(`http://localhost:${port}`));
  if (arg.has('--serve')) { let t; for (const d of ['src', 'public', 'owners']) watch(d, { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => make().catch(e => console.error(e.message)), 150); }); }
}
