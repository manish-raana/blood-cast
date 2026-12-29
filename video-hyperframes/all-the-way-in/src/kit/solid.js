// Solid words for the white studio (engine/lit.js), and letters that react when something lands on them.
import * as THREE from 'three';
import { lin } from '../engine/stage.js';
import { solid, layout, metrics } from '../engine/type.js';
import { MARK } from '../engine/mark.js';
import { brand } from '../brand.js';
import { clamp } from '../engine/ease.js';
import { FPS } from '../timing.js';

/**
 * One mesh for every letter, standing on the floor. Capitals are `cap` tall, the word starts at `x` (or is centred).
 * Each has `.home` (its middle), `.wide` and `.ch`. Move and scale them freely: their feet stay on the ground.
 */
export function letters(lit, face, text, { cap = 1, deep = 0.46, x = null, z = 0, track = 0.02, ink = brand.ink, side = brand.main, gloss = 0.8, bevel = 0.016 } = {}) {
  const em = cap / metrics(face).cap;
  const l = layout(face, text, track);
  const x0 = x ?? (-l.width * em) / 2;
  return l.glyphs.filter((g) => g.ch !== ' ').map((g) => {
    const geo = solid(face, g.ch, { size: em, depth: deep, bevel, n: 12 });
    geo.translate((-g.w * em) / 2, 0, deep / 2);
    const m = lit.add(geo, ink, { side, gloss });
    m.home = x0 + (g.x + g.w / 2) * em;
    m.wide = g.w * em;
    m.ch = g.ch;
    m.position.set(m.home, 0, z);
    return m;
  });
}

/**
 * The logo as a solid thing in its own colours and gradients, a mesh for each part: `.part` by id and `.parts` by order. From its middle
 * to its furthest side is one unit. A part that lies on another stands out from it. `hex` or `inks` work as they do for the flat mark().
 */
export function solidMark(lit, { deep = 0.5, bevel = 0.03, step = 0.05, gloss = 0.8, hex, inks, ...o } = {}) {
  const g = new THREE.Group();
  g.part = {};
  g.parts = MARK.parts.map((p, i) => {
    const own = inks?.[p.id] ?? inks?.[i] ?? hex;
    const on = MARK.parts.slice(0, i).filter((q) => q.box.intersectsBox(p.box)).length;
    const m = lit.add(MARK.solid({ depth: deep + 2 * step * on, bevel, part: i }), own ?? p.hex, { gloss, ...(own === undefined ? p.coat : null), ...o });
    if (p.id) g.part[p.id] = m;
    g.add(m);
    return m;
  });
  lit.root.add(g);
  return g;
}

/** Skews a mesh: `k` is how far its top leans to the right for each unit of height. Call it last, after moving it. */
export function lean(m, k) { m.matrixAutoUpdate = false; m.updateMatrix(); m.matrix.elements[4] += k * m.matrix.elements[5]; }

const [from, to] = [new THREE.Color(), new THREE.Color()];
/** Takes a hit that came `frames` ago: it gives, springs back, and turns `hex`. */
export function struck(m, frames, { hex = brand.main, side = brand.deep, ink = brand.ink, was = brand.main, soft = 0.42 } = {}) {
  const t = frames / FPS;
  m.scale.y = 1 - (t > 0 ? soft * Math.exp(-t * 11) * Math.cos(t * 34) : 0);
  m.scale.x = m.scale.z = 1 + (1 - m.scale.y) * 0.32;
  const on = clamp(frames / 2.5);
  m.c.color.value.copy(from.copy(lin(ink)).lerp(to.copy(lin(hex)), on));
  m.c.side.value.copy(from.copy(lin(was)).lerp(to.copy(lin(side)), on));
}
