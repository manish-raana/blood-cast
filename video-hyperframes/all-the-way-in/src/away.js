// The way out: one long zoom through every world, back to the first. It is quick through each picture frame, and takes a breath in
// the middle of every world, so that it can be seen once more.
import { S } from './timing.js';
import { clamp } from './engine/ease.js';

/** Where each world begins and ends, how far it zooms out in it, and how fast it is at both ends, in logs a frame. */
const LEGS = {
  source: [S.outSource, S.outFilm, 3.85, 0, 0.074],
  film: [S.outFilm, S.outGlass, 1.62, 0.074, 0.074],
  glass: [S.outGlass, S.outStage, 2.85, 0.074, 0.055],
  stage: [S.outStage, S.outSea, 1.32, 0.055, 0.050],
  sea: [S.outSea, S.outMac, 2.12, 0.050, 0.078],
  mac: [S.outMac, S.outRoom, 4.05, 0.078, 0.060],
  room: [S.outRoom, S.outCity, 1.50, 0.060, 0.060],
};
/** How far it has zoomed out in a world since it came out of the picture in it. The speed is the same on both sides of a cut. */
export const away = (name, all) => {
  const [a, b, is, v0, v1] = LEGS[name];
  const far = all ?? is;
  const t = (b - a) / 2;
  // The speed goes in two straight lines, over one in the middle that makes the sum right.
  const mid = far / t - (v0 + v1) / 2;
  if (mid < 0) throw new Error(`${name} would have to go back in to be ${far} further out.`);
  return (x) => {
    const f = clamp(x - a, 0, 2 * t);
    if (f <= t) return v0 * f + ((mid - v0) * f * f) / (2 * t);
    const g = f - t;
    return ((v0 + mid) / 2) * t + mid * g + ((v1 - mid) * g * g) / (2 * t) + Math.max(0, x - b) * v1;
  };
};
/**
 * The same as `u` for dive(): 1 in the picture, 0 at the place that shows this world best, and less than that beyond it. With
 * `whole` that place is where this world ends, to the pixel, as the next one has it for a picture.
 */
export const leaving = (name, far, near, whole = false) => { const long = Math.log(far / near); const l = away(name, whole ? long : undefined); return (x) => 1 - l(x) / long; };
/** How fast it is when it leaves a world for the next. */
export const speedAt = (name) => LEGS[name][4];
