// The picture that goes out, for the whole film: the pointer in, the camera out.
import { direct } from './director.js';
import { CLICKS, DRAG, KEYS, pointer } from './pointer.js';
import { WEBCAM } from './places.js';
import { FRAMES, HIT, S, W, H } from './timing.js';

const press = new Set(CLICKS.map((c) => c[0]));
const key = new Set(KEYS);
export const stream = direct(0, FRAMES, (f) => {
  const [x, y] = pointer(f);
  return { x: x / W, y: y / H, press: press.has(f), down: f >= DRAG[0] && f < DRAG[1], key: key.has(f) };
}, (f) => ({
  zoom: 1.6, // the app's own setting
  padding: f >= HIT.ember && f < S.private ? 0.06 : 0,
  side: f >= HIT.side && f < S.private,
  smart: f >= S.webcam && f < HIT.ember,
  cam: WEBCAM,
}));
