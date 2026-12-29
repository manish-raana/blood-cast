// Opens the film in a headless Chrome with the graphics card on. Used by the other tools.
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
/** `--name value` from the command line, `true` if it has no value, or `other`. */
export const arg = (name, other) => { const i = process.argv.indexOf(`--${name}`); if (i < 0) return other; const v = process.argv[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };

/** The Chrome that HyperFrames renders with, so that stills and renders agree. */
function chrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const note = 'node_modules/.film-chrome';
  if (existsSync(note)) { const p = readFileSync(note, 'utf8'); if (existsSync(p)) return p; }
  const version = readFileSync('package.json', 'utf8').match(/hyperframes@[\d.]+/)[0];
  const ask = (what) => execFileSync('npx', ['--yes', version, 'browser', what], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').pop().trim();
  let p = '';
  try { p = ask('path'); } catch { /* not there yet */ }
  if (!existsSync(p)) { console.log('Fetching the Chrome that HyperFrames uses, once.'); ask('ensure'); p = ask('path'); }
  if (!existsSync(p)) throw new Error('No Chrome found. Set CHROME to the path of one.');
  writeFileSync(note, p);
  return p;
}

const bare = (t) => t.replace(/[\s;]/g, '').replace(/['`]/g, '"');

/** Where line `row`, column `col` of film.js comes from, by its source map: [file, line]. */
function written(map, row, col) {
  let [file, line, hit] = [0, 0, null];
  map.mappings.split(';').slice(0, row).forEach((text, i) => {
    let at = 0;
    for (const part of text.split(',')) {
      const v = [];
      let [n, shift] = [0, 0];
      for (const ch of part) { const d = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(ch); n += (d & 31) << shift; shift += 5; if (d < 32) { v.push(n & 1 ? -(n >> 1) : n >> 1); [n, shift] = [0, 0]; } }
      at += v[0] ?? 0;
      if (v.length < 4) continue;
      [file, line] = [file + v[1], line + v[2]];
      if (i === row - 1 && at < col) hit = [map.sources[file], line + 1];
    }
  });
  return hit;
}

let mapped = false;
/** An error in the words of the source: what is wrong, and in which file and line. */
function plain(stack) {
  if (!mapped) return stack;
  const map = JSON.parse(readFileSync('node_modules/.film.map', 'utf8'));
  const places = [...stack.matchAll(/film\.js:(\d+):(\d+)/g)].map((m) => {
    const [file, line] = written(map, +m[1], +m[2]) ?? [''];
    return /^(src|assets)\//.test(file) ? `  ${file}:${line}   ${readFileSync(file, 'utf8').split('\n')[line - 1].trim().slice(0, 200)}` : '';
  });
  return [stack.split('\n')[0].replace(/^Error \[(\w+)\]:/, '$1:'), ...[...new Set(places)].filter(Boolean).slice(0, 6)].join('\n');
}

/** The same for a shader: what is wrong in it, the lines round the first mistake, and the line of the source that is most like it. */
function shader(text) {
  const code = text.split('\n').filter((l) => /^(> | {2})\d+: /.test(l));
  const wrong = bare((code.find((l) => l[0] === '>') ?? '').replace(/^> \d+: /, ''));
  let [best, at] = [9, ''];
  for (const f of readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js'))) readFileSync(path.join('src', f), 'utf8').split('\n').forEach((l, i) => {
    for (const piece of l.split(/`|\$\{[^}]*\}/).map(bare)) { const same = wrong.includes(piece) ? piece.length : wrong && piece.includes(wrong) ? wrong.length : 0; if (same > best) [best, at] = [same, `  src/${f}:${i + 1}`]; }
  });
  return ['A shader does not compile.', ...(text.match(/^ERROR: .*/gm) ?? [text.slice(0, 1500)]).slice(0, 6).map((l) => `  ${l.replace(/^ERROR: \d+:(\d+): /, 'line $1: ')}`), at, ...code.slice(2, 11).map((l) => l.slice(0, 180))].filter(Boolean).join('\n');
}

export async function open({ scale = 1, build = true } = {}) {
  // An unminified build, so that errors say where they are. `npm run build` puts the real one back.
  if (build) try { execFileSync('node', ['scripts/build.mjs', '--dev'], { stdio: ['ignore', 'ignore', 'inherit'] }); mapped = true; } catch { process.exit(1); }
  const srv = http.createServer((q, r) => {
    if (q.url.startsWith('/film?')) { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end('<body style="margin:0;background:#000"><canvas id="film"></canvas><script src="/parts.js"></script><script src="/film.js"></script>'); }
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !existsSync(f)) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream');
    return createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  const b = await puppeteer.launch({ executablePath: chrome(), headless: 'shell', args: [...gpu, '--enable-gpu', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const p = await b.newPage();
  let bad = 0;
  const said = new Set();
  p.on('console', (m) => {
    const t = m.text();
    if (t.startsWith('!stack ')) { bad++; console.log('[error]', plain(t.slice(7))); return; }
    if (t.startsWith('!')) { console.log('[page]', t.slice(0, 3000)); return; }
    if (!['error', 'warn'].includes(m.type())) return;
    // Everything once. After a shader that doesn't compile, the browser goes on about it for every picture.
    if (m.type() === 'error') bad++;
    if (said.has(t) || (said.has('shader') && /INVALID_OPERATION/.test(t))) return;
    said.add(t);
    if (/Shader Error/.test(t)) { said.add('shader'); console.log('[error]', shader(t)); } else console.log('[page]', t.slice(0, 3000));
  });
  p.on('pageerror', (e) => { bad++; console.log('[error]', plain(String(e.stack || e.message))); });
  // What goes wrong in a shot has been said by then, by the page itself.
  process.on('uncaughtException', async (e) => { if (!bad) console.log('[error]', e.stack); await b.close().catch(() => {}); process.exit(1); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/film?scale=${scale}`);
  const info = await p.evaluate(() => (window.film?.stage ? { FPS: window.film.FPS, FRAMES: window.film.FRAMES, W: window.film.W, H: window.film.H, shots: window.film.shots, cuts: window.film.film.cuts.map((c) => c.at), gpu: (() => { const g = window.film.stage.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; })() } : null));
  const close = async () => { await b.close(); srv.close(); };
  if (!info) { await close(); console.log('The film did not start. The error is above.'); process.exit(1); }
  await p.evaluate(() => { const f = window.film.frame; window.film.frame = (...a) => { try { return f(...a); } catch (e) { console.log('!stack ' + e.stack); throw e; } }; });
  if (/swiftshader|llvmpipe/i.test(info.gpu)) console.log(`Drawing without a graphics card (${info.gpu}). It works, and it is slow.`);
  return { page: p, info, close, errors: () => bad };
}
