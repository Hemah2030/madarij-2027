// نسخة تجربة في ملف HTML واحد: node scripts/artifact.mjs
import { build } from 'esbuild'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'esm', target: 'es2022', jsx: 'automatic', charset: 'utf8', legalComments: 'none', write: false, define: { __ARTIFACT__: 'true', 'process.env.NODE_ENV': '"production"' } })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = (await build({ entryPoints: ['src/styles.css'], minify: true, write: false })).outputFiles[0].text;
const html = readFileSync('public/index.html', 'utf8').replace(',viewport-fit=cover', '').replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n?/g, '').replace(/<meta name="apple[^\n]*\n/, '')
  .replace('</title>', '</title>\n<meta name="claude:search" content="بلانر شخصي عربي لعام ٢٠٢٧: مهام وأهداف مترابطة وتقويم هجري وميلادي ومتابعة للقرآن والعلم والعادات والصحة والمال واليوميات وتقرير سنوي. واجهة هادئة بالأخضر المريمي والذهبي. Arabic 2027 life planner, goal tracker, Quran tracker, habit tracker and journal.">')
  .replace('<link rel="stylesheet" href="/app.css">', () => `<style>${css}</style>`).replace('<script type="module" src="/app.js"></script>', () => `<script type="module">${js}</script>`);
mkdirSync('artifact', { recursive: true }); writeFileSync('artifact/index.html', html); console.log('artifact/index.html', html.length);
