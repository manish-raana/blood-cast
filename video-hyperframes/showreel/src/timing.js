// The grid that picture and sound share. 144 BPM at 60 fps is 25 frames a beat, 12 bars in 20 seconds.
export const FPS = 60;
export const BPM = 144;
export const BEAT = 25;
export const BAR = 100;
export const FRAMES = 1200;
export const LENGTH = FRAMES / FPS;

/** Seconds at a frame. */
export const at = (frame) => frame / FPS;

export const S = {
  drop: 0,
  hit: 100,
  live: 125,
  zoom: 200,
  pan: 225,
  follow: 250,
  focus: 300,
  done: 350,
  click: 400,
  demo: 425,
  type: 450,
  start: 500,
  wall: 550,
  modes: 700,
  stream: 800,
  places: 850,
  keys: 900,
  quiet: 925,
  open: 1000,
  gather: 1045,
  mark: 1090,
  end: 1200,
};
