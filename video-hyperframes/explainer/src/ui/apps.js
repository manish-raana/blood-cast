// The icons of the apps on this desktop, and a plain Mac window. Only BloodCast is real; the rest belong to nobody.
import { Panel, mark } from '../engine/flat.js';
import { ICONS } from './icons.js';

export const NAMES = { folder: 'Files', globe: 'Browser', posters: 'Posters', cast: 'BloodCast', terminal: 'Terminal', notes: 'Notes', music: 'Music' };

/** An app's icon, `s` wide. */
export function appIcon(name, s) {
  const p = new Panel(s, s);
  const u = s / 66;
  const plate = (a, b, edge = 0xffffff, edgeA = 0.25) => p.box(0, 0, s, s, { r: 15 * u, fill: a, fill2: b, dir: [0, -1], rim: 1 * u, edge, edgeA });
  p.box(3 * u, 7 * u, 60 * u, 60 * u, { r: 15 * u, blur: 12 * u, fill: 0x2a1a10, a: 0.30 });
  if (name === 'folder') {
    plate(0x62bdf8, 0x2a86e8);
    p.icon('<path d="M3 7.200a1.800 1.800 0 0 1 1.800-1.800h4.400l2 2.200h8a1.800 1.800 0 0 1 1.800 1.800v8a1.800 1.800 0 0 1-1.800 1.800H4.800A1.800 1.800 0 0 1 3 17.400z" fill="#000" stroke="none"/>', 44 * u, s / 2, s / 2, 0xffffff);
  } else if (name === 'globe') {
    plate(0xffffff, 0xe6ecf5, 0x000000, 0.08);
    p.icon('<circle cx="12" cy="12" r="8.600"/><path d="M3.400 12h17.200M12 3.400c2.600 2.400 3.800 5.400 3.800 8.600s-1.200 6.200-3.800 8.600c-2.600-2.400-3.800-5.400-3.800-8.600S9.400 5.800 12 3.400z"/>', 46 * u, s / 2, s / 2, 0x2f7de1);
  } else if (name === 'posters') {
    plate(0xffc53d, 0xff8a1f);
    p.icon('<path d="M12 3.600l4.800 8.800-2.600 5.200H9.800l-2.600-5.200z" fill="#000" stroke="none"/><path d="M8.600 20.600h6.800" stroke-width="2.200"/>', 44 * u, s / 2, s / 2, 0xffffff);
    p.disc(s / 2, s / 2 + 2.5 * u, 3.1 * u, { fill: 0xff9a2b });
    p.box(s / 2 - 0.7 * u, s / 2 - 14 * u, 1.4 * u, 15 * u, { fill: 0xff9a2b });
  } else if (name === 'cast') {
    plate(0x1c1c1e, 0x1c1c1e, 0xffffff, 0.16);
    p.put(mark(19.4 * u), s / 2, s / 2 + 0.4 * u);
  } else if (name === 'terminal') {
    plate(0x3a3a3e, 0x17171a, 0xffffff, 0.2);
    p.icon('<path d="M6 8l4 4-4 4M12.400 16h5.600" stroke-width="2.200"/>', 42 * u, s / 2, s / 2, 0xffffff);
  } else if (name === 'notes') {
    plate(0xffffff, 0xf3efe6, 0x000000, 0.08);
    p.box(1 * u, 1 * u, 64 * u, 17 * u, { r: 14 * u, fill: 0xffd43a });
    p.box(1 * u, 10 * u, 64 * u, 8 * u, { fill: 0xffd43a });
    [28, 38, 48].forEach((y, i) => p.box(13 * u, y * u, (i === 2 ? 26 : 40) * u, 2.6 * u, { r: 1.3 * u, fill: 0xc9c2b4 }));
  } else if (name === 'music') {
    plate(0xb78cff, 0x6d4be0);
    p.icon('<path d="M9.200 17.600V6.400l9-2v11.200" stroke-width="2"/><circle cx="7" cy="17.600" r="2.400" fill="#000"/><circle cx="16" cy="15.600" r="2.400" fill="#000"/>', 42 * u, s / 2 - 1 * u, s / 2, 0xffffff);
  }
  return p;
}

/** A window, with its corner at x, y. What goes in is put in `.body`. */
export function macWindow(parent, x, y, w, h, { bar = 38, fill = 0xffffff, barFill = 0xf1eee9, line = 0xdcd7cf, title = '', ink = 0x4a4642, r = 13, edgeA = 0.5 } = {}) {
  const g = parent.panel(x, y, w, h);
  g.home = g.position.clone();
  g.box(8, 26, w - 16, h - 6, { r: 22, blur: 52, fill: 0x2a1a12, a: 0.42 });
  g.box(0, 4, w, h, { r, blur: 9, fill: 0x2a1a12, a: 0.25 });
  g.plate = g.box(0, 0, w, h, { r, fill, rim: 1, edge: 0xffffff, edgeA });
  g.body = g.panel(0, 0, w, h);
  g.body.clipTo(g.plate, w, h, r - 0.5);
  g.body.box(0, 0, w, bar, { fill: barFill });
  if (line) g.body.box(0, bar - 1, w, 1, { fill: line });
  [0xec6a5e, 0xf4bf4f, 0x61c554].forEach((c, i) => g.body.disc(20 + 21 * i, bar / 2, 6.3, { fill: c }));
  if (title) g.body.text('uis', title, 14, w / 2, bar / 2, ink, { align: 0.5, n: 7 });
  return g;
}
/** A window that springs out of `from` (its icon) by `u`, 0 to 1 and a little more. */
export function spring_(g, u, from) {
  g.visible = u > 0.004;
  const k = 0.06 + 0.94 * u;
  g.scale.setScalar(k);
  g.position.set(from[0] + (g.home.x - from[0]) * u, from[1] + (g.home.y - from[1]) * u, 0);
  g.veil = Math.min(1, u * 3.2);
}
export { ICONS };
