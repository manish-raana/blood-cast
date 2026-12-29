// One stream, four places. The same picture four times, until one of the four loses its connection for a while.
import * as THREE from 'three';
import { Panel, box, disc, photo, type } from './engine/flat.js';

import { over } from './engine/stage.js';
import { clamp, inOutCubic, mix, outBack, span, step } from './engine/ease.js';
import { Picture } from './kit/picture.js';
import { FULL, between } from './view.js';
import { HIT, W, H } from './timing.js';
import { brand } from './brand.js';

const SIZE = { w: 676, h: 380.25, r: 22 };
const SPOTS = [[272, 96], [972, 96], [272, 548], [972, 548]];
const NAMES = ['X', 'YouTube', 'Twitch', 'Your server'];
export const APART = [HIT.four - 12, HIT.four + 22];
export const TOGETHER = [4084, 4122];
const [INK, SOFT, ORANGE] = [0x1b1917, 0x7d766e, 0xe07a00];
const put = (m, x, y, w, h) => { m.position.set(x + w / 2 - W / 2, H / 2 - y - h / 2, 0); m.size?.(w, h); if (m.u.crop) m.u.size.value.set(w, h); };

export class Four extends THREE.Group {
  constructor() {
    super();
    this.now = new Picture(W, H, 1);
    this.stuck = new Picture(W, H, 0.6);
    // The last one is drawn first, so that the first one lies on top when they part.
    this.tiles = [3, 2, 1, 0].map((i) => {
      const g = new THREE.Group();
      g.i = i;
      g.add(g.shade = box(1, 1, { r: SIZE.r, blur: 60, fill: 0x4a3020, a: 0.34 }), g.pic = photo(this.now.texture, 1, 1));
      if (i === 3) g.add(g.old = photo(this.stuck.texture, 1, 1), g.grey = box(1, 1, { fill: 0xf1ece6, a: 0.72 }));
      for (const m of [g.pic, g.old]) m?.u.crop.value.set(0, 0, 1, 1);
      const [x, y] = SPOTS[i];
      const t = g.name = new Panel(W, H);
      t.text('semi', NAMES[i], 27, x + 4, y - 25, INK, { n: 12 });
      const live = g.live = new Panel(W, H);
      live.text('uis', 'Live', 21, x + SIZE.w - 4, y - 25, SOFT, { align: 1, n: 10 });
      g.dot = live.disc(x + SIZE.w - 58, y - 25, 6, { fill: brand.main });
      g.add(t, live);
      if (i === 3) {
        const a = g.again = new Panel(W, H);
        a.text('uis', 'Reconnecting', 21, x + SIZE.w - 4, y - 25, ORANGE, { align: 1, n: 10 });
        g.spin = new Panel(74, 74);
        g.spin.disc(37, 37, 37, { fill: 0xffffff });
        g.arc = g.spin.disc(37, 37, 21, { hole: 5.5, turn: 0.72, fill: 0xff9f0a });
        g.spin.position.set(x + SIZE.w / 2 - W / 2, H / 2 - y - SIZE.h / 2, 0);
        g.add(a, g.spin);
      }
      this.add(g);
      return g;
    });
  }
  /** Before anything else is drawn: the picture they all show. */
  prepare(x, view, stage) {
    if (!this.froze && x >= HIT.lost) { view.set(HIT.lost, FULL, stage.renderer).into(stage, this.stuck); this.froze = true; }
    view.set(x, FULL, stage.renderer).into(stage, this.now);
  }
  set(x) {
    for (const g of this.tiles) {
      const { i } = g;
      const u = inOutCubic(span(x, APART[0] + i * 2, APART[1] + i * 2)) * (1 - inOutCubic(span(x, TOGETHER[0] + (3 - i) * 2, TOGETHER[1] - i * 2)));
      const land = x > APART[1] && x < TOGETHER[0] ? 0.012 * Math.exp(-(x - APART[1] - i * 2) / 7) * Math.sin(Math.max(0, x - APART[1] - i * 2) * 0.5) : 0;
      const r = between(FULL, { x: SPOTS[i][0], y: SPOTS[i][1], w: SIZE.w, r: SIZE.r }, u);
      const w = r.w * (1 + land);
      const h = (w * 9) / 16;
      const [px, py] = [r.x - (w - r.w) / 2, r.y - (h - (r.w * 9) / 16) / 2];
      const lost = i === 3 ? step(x, HIT.lost, HIT.lost + 8) * (1 - step(x, HIT.back, HIT.back + 8)) : 0;
      for (const m of [g.pic, g.old, g.grey]) if (m) { put(m, px, py, w, h); m.u.r.value = r.r; }
      put(g.shade, px + 14, py + 26, w - 28, h - 6);
      g.shade.fade(u);
      const say = step(x, APART[1] - 6 + i * 3, APART[1] + 6 + i * 3) * (1 - step(x, TOGETHER[0] - 10, TOGETHER[0]));
      g.name.visible = say > 0.002;
      g.name.veil = say;
      g.live.visible = say * (1 - lost) > 0.002;
      g.live.veil = say * (1 - lost);
      g.dot.scale.setScalar(0.86 + 0.16 * Math.cos(((x - HIT.four) / 36) * Math.PI * 2));
      if (i === 3) {
        g.pic.visible = lost < 1;
        g.old.fade(lost > 0 ? 1 : 0);
        g.grey.fade(lost);
        // The picture is live again as soon as it is back; the grey goes a moment later.
        if (x >= HIT.back) g.old.visible = false;
        g.pic.visible = true;
        g.again.visible = say * lost > 0.002;
        g.again.veil = say * lost;
        g.spin.visible = lost > 0.002;
        g.spin.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * outBack(clamp(lost))));
        g.spin.veil = lost;
        g.arc.rotation.z = -(x - HIT.lost) * 0.16;
      }
    }
  }
}
