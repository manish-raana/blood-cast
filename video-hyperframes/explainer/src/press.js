import { FPS } from './timing.js';
import { spring, step } from './engine/ease.js';
/** How far down a pointer or a button is that is clicked on these frames. */
export function pressed(x, clicks) {
  let at = -1e6;
  for (const c of clicks) if (Math.abs(c - x) < Math.abs(at - x)) at = c;
  return x < at ? step(x, at - 4, at) : 1 - spring((x - at) / FPS, 4.5, 0.6);
}
