import { build } from 'esbuild';
import fs from 'node:fs';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';

const test = process.argv.includes('--test');
const extensions = ['png', 'jpg', 'webp', 'webm', 'mp4', 'wav', 'ogg', 'mp3', 'woff2', 'ttf', 'bin', 'glb'];
const ASSET_EXT = new Set(extensions.map((e) => '.' + e));

const css = (await readFile('src/ui.css', 'utf8')) + '\n' + (await readFile('src/mobile.css', 'utf8'));
const notices = (await Promise.all(['licenses/Barlow.txt', 'licenses/PressStart2P.txt', 'licenses/three.txt', 'src/audio/CREDITS.md', 'src/rival/CREDITS.md'].map((p) => readFile(p, 'utf8')))).join('\n');
const toolbar = await readFile('src/remix-toolbar.html', 'utf8');

const template = (await readFile('src/layout.html', 'utf8'))
  .replace('<title>凌空 2.5 · AEROSTRIKE | 第一人称羽毛球</title>', '<title>AeroStrike 2.5 — AI Remix (EN + WebXR VR + Cyber Court)</title>')
  .replace('</head>', () => '<link rel="preload" href="./src/art/cover.jpg" as="image"><script type="text/plain" id="notices">' + notices + '</script></head>')
  .replace('/*CSS*/', () => css);

const loader = Object.fromEntries(extensions.map((x) => ['.' + x, test ? 'dataurl' : 'file']));
const bundle = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  write: false,
  minify: true,
  target: 'es2021',
  legalComments: 'inline',
  define: { __TEST__: String(test) },
  outdir: '.',
  outbase: '.',
  entryNames: '[name]',
  assetNames: '[dir]/[name]',
  loader,
});

const code = bundle.outputFiles.find((f) => f.path.endsWith('.js')).text;
const html = template
  .replace('/*JS*/', () => code.replace(/<\/script/gi, '<\\/script'))
  .replace('</body>', () => toolbar + '\n</body>');

if (test) {
  await mkdir('.cache', { recursive: true });
  await writeFile('.cache/test.html', html, 'utf8');
  console.log((Buffer.byteLength(html) / 1e6).toFixed(2) + ' MB, .cache/test.html');
} else {
  await mkdir('dist', { recursive: true });
  await mkdir('dist/classic', {recursive:true});
  await writeFile('dist/classic/index.html',html.replace('<head>', '<head><base href="/">'), 'utf8');
  await build({entryPoints:['tour/main.js'],bundle:true,format:'iife',target:'es2021',minify:true,loader,define:{__TEST__:'false'},outdir:'dist',assetNames:'[dir]/[name]',outbase:'.',entryNames:'game'});
  await copyFile('tour/index.html','dist/index.html');
  await copyFile('tour/style.css','dist/style.css');
  await copyFile('tour/start.woff2','dist/start.woff2');
  fs.cpSync('assets','dist/assets',{recursive:true});
  const { writeCourtLevels } = await import('./tools/court-lod.mjs');
  await writeCourtLevels('dist/assets/court');
  fs.cpSync('node_modules/three/examples/jsm/libs/basis','dist/basis',{recursive:true});
  await writeFile('dist/_headers','/*\n  Permissions-Policy: xr-spatial-tracking=(self)\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n');
  await writeFile('dist/credits.txt','JEPA Badminton is a remix of AeroStrike v2 by yangwei251003 (MIT). https://github.com/yangwei251003/aerostrike-v2\n\n'+notices+'\nGame cast, AI character sheets final releases (Unlicense). Voice clips from JEPA Table Tennis and local Drama 3.\n\n'+fs.readFileSync('CREDITS.txt','utf8'));
  await copyFile('LICENSE', 'dist/LICENSE.txt');
  await copyFile('licenses/Apache-2.0.txt','dist/basis/LICENSE.txt');
  await copyFile('licenses/meshoptimizer.md','dist/meshoptimizer.txt');
  const copyAssets = (srcDir, dstDir) => {
    for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const s = path.join(srcDir, ent.name);
      const d = path.join(dstDir, ent.name);
      if (ent.isDirectory()) copyAssets(s, d);
      else if (ASSET_EXT.has(path.extname(ent.name).toLowerCase())) {
        fs.mkdirSync(dstDir, { recursive: true });
        fs.copyFileSync(s, d);
      }
    }
  };
  copyAssets('src', 'dist/src');
  await writeFile('play.html', html, 'utf8');
  console.log((Buffer.byteLength(html) / 1e6).toFixed(2) + ' MB classic bundle. Built dist/index.html, dist/classic/ and play.html');
}
