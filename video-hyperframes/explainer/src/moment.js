// Near the end the film looks back at itself. This says which moment it shows on which frame.
import { mix, smoother, span } from './engine/ease.js';

/** [frame, moment]: back to the start, the first click again, on to the drawing, that again, and back to now. */
export const BACK = [[4606, 4606], [4642, 60], [4698, 284], [4710, 2322], [4846, 2704], [4866, 4866]];
/** The stretches in which it winds: from, to, and back (-1) or on (1). */
export const SEEKS = [[4606, 4642, -1], [4698, 4710, 1], [4846, 4866, 1]];
export function moment(x) {
  if (x <= BACK[0][0] || x >= BACK.at(-1)[0]) return x;
  let i = 0;
  while (x > BACK[i + 1][0]) i++;
  const [[a, p], [b, q]] = [BACK[i], BACK[i + 1]];
  const u = span(x, a, b);
  return mix(p, q, i % 2 ? u : smoother(u));
}
/** Every frame on which one of these moments goes by, and whether it goes by backwards: [frame, moment, back]. */
export function passes(list) {
  const out = [];
  for (let x = BACK[0][0]; x < BACK.at(-1)[0]; x += 0.25) { const [a, b] = [moment(x), moment(x + 0.25)]; for (const m of list) if ((m - a) * (m - b) <= 0 && a !== b && m !== a) out.push([x, m, b < a]); }
  return out;
}
