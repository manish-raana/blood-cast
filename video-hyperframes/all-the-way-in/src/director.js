// The app's own director, carried over from motion/director.blood, motion/layout.blood and motion/math.blood, rule by rule and
// with the same numbers. What viewers see in this film is what the app would have shown them.
const CALM = 0.16; // how far from the edge of the view a click must be to need no movement
const INSIDE = 0.28; // where a click from outside the calm part ends up
const STEADY = 0.7; // shortest time between two moves to different places
const PAN = 0.65; // seconds to glide to another place while zoomed in
const SETTLE = 5.834;
const SHIFT = 0.55; // seconds for a layout to change
const DWELL = 0.35; // how long the cursor may rest on the webcam before the webcam moves

const rest = (at) => ({ at, speed: 0 });
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function chase(v, to, seconds, dt) {
  const w = SETTLE / seconds;
  const away = v.at - to;
  const b = v.speed + w * away;
  const e = Math.exp(-w * dt);
  v.at = to + (away + b * dt) * e;
  v.speed = (v.speed - w * b * dt) * e;
}
function ease(from, to, u, seconds) {
  if (u >= 1) return rest(to);
  const gap = to - from.at;
  const lead = from.speed * seconds;
  const push = lead * gap > 0 ? clamp(lead, -3 * Math.abs(gap), 3 * Math.abs(gap)) : lead;
  const [u2, u3] = [u * u, u * u * u];
  return { at: from.at + gap * (3 * u2 - 2 * u3) + push * (u3 - 2 * u2 + u), speed: (gap * (6 * u - 6 * u2) + push * (3 * u2 - 4 * u + 1)) / seconds };
}
const reachable = (focus, size) => (size <= 1 ? 0.5 : clamp(focus, 0.5 / size, 1 - 0.5 / size));
const place = (focus, size) => 0.5 - reachable(focus, size) * size;
const inView = (want, p, size, margin) => { const q = place(want, size) + p * size; return q >= margin && q <= 1 - margin; };
const nudge = (want, p, size, margin) => { const q = place(want, size) + p * size; return q < margin ? reachable(p + (0.5 - margin) / size, size) : q > 1 - margin ? reachable(p - (0.5 - margin) / size, size) : want; };

/**
 * Directs a stream from the pointer. `input(f)` gives { x, y, press } for a frame, 0 to 1 over the source, and `setup(f)` the
 * settings: { zoom, padding, cam: [x, y, w, h] or null }. Gives a list with a state for every frame from `from` to `to`.
 */
export function direct(from, to, input, setup, { fps = 60, zoomIn = 0.35, zoomOut = 0.5, hold = 2.5 } = {}) {
  const d = { fx: rest(0.5), fy: rest(0.5), wx: 0.5, wy: 0.5, left: rest(0), top: rest(0), zoom: rest(1), goal: 1, active: 0, aimed: -100, leftAt: -100, patience: 1, waiting: false, gliding: false, rings: [], frame: null, cam: null, corner: 0, dodged: -100, covered: -1 };
  const out = [];
  const glide = (t, goal, lasts) => { Object.assign(d, { fromLeft: d.left, fromTop: d.top, fromZoom: d.zoom, goal, began: t, lasts, gliding: true }); };
  for (let f = from; f <= to; f++) {
    const t = f / fps;
    const dt = f === from ? 0 : 1 / fps;
    const i = input(f);
    const c = setup(f);
    if (f === from) { d.active = t; d.sx = i.x; d.sy = i.y; }
    // Where the screen and the webcam go on the picture.
    const p = c.padding ?? 0;
    const box = [p * (9 / 16), p, 1 - 2 * p * (9 / 16), 1 - 2 * p];
    // The largest box of the source's shape in there.
    const aspect = 16 / 9;
    const [rw, rh] = [box[2] * aspect, box[3]];
    const k = Math.min(rw / aspect, rh);
    const fit = [box[0] + (box[2] - k) / 2, box[1] + (box[3] - k) / 2, k, k];
    if (!d.frame) d.frame = fit.map(rest); else fit.forEach((v, n) => chase(d.frame[n], v, SHIFT, dt));
    if (c.cam) {
      const corner = (n) => { const my = 0.035; const mx = my / aspect; const [, , w, h] = c.cam; return [n === 1 || n === 3 ? 1 - w - mx : mx, n <= 2 ? 1 - h - my : my, w, h]; };
      const now = d.corner ? corner(d.corner) : c.cam;
      const x = d.frame[0].at + (d.left.at + i.x * d.zoom.at) * d.frame[2].at;
      const y = d.frame[1].at + (d.top.at + i.y * d.zoom.at) * d.frame[3].at;
      const over = x > now[0] - 0.015 && x < now[0] + now[2] + 0.015 && y > now[1] - 0.015 && y < now[1] + now[3] + 0.015;
      if (!over) d.covered = -1; else if (d.covered < 0) d.covered = t;
      if (over && t - d.covered >= DWELL && t - d.dodged >= 1) {
        let far = 0;
        for (let n = 1; n < 5; n++) { const b = corner(n); const away = ((b[0] + b[2] / 2 - x) * aspect) ** 2 + (b[1] + b[3] / 2 - y) ** 2; if (away > far) { far = away; d.corner = n; } }
        d.dodged = t; d.covered = -1;
      }
      const goal = d.corner ? corner(d.corner) : c.cam;
      if (!d.cam) d.cam = goal.map(rest); else goal.forEach((v, n) => chase(d.cam[n], v, SHIFT, dt));
    }
    // Decides where to look.
    const zoomed = d.goal > 1;
    const size = d.goal;
    const moved = Math.abs(i.x - d.sx) + Math.abs(i.y - d.sy) > 0.004;
    if (moved) { d.sx = i.x; d.sy = i.y; }
    const pressed = i.press && i.x >= 0 && i.x <= 1 && i.y >= 0 && i.y <= 1;
    const here = zoomed && inView(d.wx, i.x, size, 0) && inView(d.wy, i.y, size, 0);
    if (pressed || (moved && here)) d.active = t;
    const aim = (x, y) => {
      if (inView(d.wx, x, size, CALM) && inView(d.wy, y, size, CALM)) { d.waiting = false; return; }
      const near = inView(d.wx, x, size, 0) && inView(d.wy, y, size, 0);
      const [tx, ty] = near ? [nudge(d.wx, x, size, INSIDE), nudge(d.wy, y, size, INSIDE)] : [reachable(x, size), reachable(y, size)];
      if (Math.abs(tx - d.wx) * size < 0.01 && Math.abs(ty - d.wy) * size < 0.01) { d.waiting = false; return; }
      if (t - d.aimed < STEADY) { d.nx = x; d.ny = y; d.waiting = true; return; }
      d.wx = tx; d.wy = ty; d.aimed = t; d.waiting = false;
    };
    if (pressed) {
      if (zoomed) aim(i.x, i.y);
      else {
        if (!d.gliding) { d.fx = rest(i.x); d.fy = rest(i.y); }
        d.patience = t - d.leftAt < 4 ? Math.min(d.patience * 1.5, 2.5) : t - d.leftAt > 20 ? 1 : d.patience;
        d.wx = i.x; d.wy = i.y; d.aimed = t; d.active = t; d.waiting = false;
        glide(t, c.zoom, zoomIn);
      }
    }
    if (d.waiting && d.goal > 1 && t - d.aimed >= STEADY) aim(d.nx, d.ny);
    if (d.goal > 1 && t - d.active >= hold * d.patience - 1e-9) { d.leftAt = t; d.waiting = false; glide(t, 1, zoomOut); }
    // Moves the view one frame along.
    const g = d.goal;
    chase(d.fx, reachable(d.wx, g), PAN, dt);
    chase(d.fy, reachable(d.wy, g), PAN, dt);
    const [x1, y1] = [place(d.fx.at, g), place(d.fy.at, g)];
    const u = d.gliding ? (t - d.began) / d.lasts : 1;
    if (u >= 1) {
      d.gliding = false;
      d.zoom = rest(g);
      if (g <= 1) { d.fx = rest(0.5); d.fy = rest(0.5); }
      d.left = { at: x1, speed: g > 1 ? -d.fx.speed * g : 0 };
      d.top = { at: y1, speed: g > 1 ? -d.fy.speed * g : 0 };
    } else {
      d.zoom = ease(d.fromZoom, g, u, d.lasts);
      d.left = ease(d.fromLeft, x1, u, d.lasts);
      d.top = ease(d.fromTop, y1, u, d.lasts);
      d.left.at = clamp(d.left.at, Math.min(1 - d.zoom.at, 0), 0);
      d.top.at = clamp(d.top.at, Math.min(1 - d.zoom.at, 0), 0);
    }
    if (pressed) d.rings.push([f, i.x, i.y]);
    out.push({ zoom: d.zoom.at, left: d.left.at, top: d.top.at, frame: d.frame.map((v) => v.at), cam: d.cam?.map((v) => v.at), rings: d.rings.slice(-3), x: i.x, y: i.y });
  }
  /** The state at a frame with a fraction. */
  return (x) => {
    const q = clamp(x - from, 0, out.length - 1.001);
    const [a, b, u] = [out[Math.floor(q)], out[Math.floor(q) + 1], q - Math.floor(q)];
    const m = (p, r) => p + (r - p) * u;
    return { zoom: m(a.zoom, b.zoom), left: m(a.left, b.left), top: m(a.top, b.top), x: m(a.x, b.x), y: m(a.y, b.y), frame: a.frame.map((v, n) => m(v, b.frame[n])), cam: a.cam?.map((v, n) => m(v, b.cam[n])), rings: a.rings };
  };
}
