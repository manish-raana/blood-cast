// The grid that picture and sound share. Lengths and sizes live here and nowhere else: `npm run build` copies them
// into index.html.
export const FPS = 60;
export const W = 1920;
export const H = 1080;

// 120 beats a minute, because LIVE counts seconds and a second is two beats. A beat is 30 frames.
export const BPM = 120;
export const BEAT = (FPS * 60) / BPM;
export const BAR = BEAT * 4;
if (!Number.isInteger(BEAT)) throw new Error(`${BPM} BPM is ${BEAT} frames a beat. Pick a tempo that gives a whole number.`);

export const PICKUP = 0;
/** The frame of a bar and a beat, both counted from 1. */
export const on = (bar, beat = 1) => PICKUP + (bar - 1) * BAR + (beat - 1) * BEAT;

/** When each world starts. The last frame of one is a picture inside the one before it. */
export const S = {
  city: 0,
  room: 115,
  mac: 210,
  sea: 900,
  stage: 1260,
  glass: 1620,
  film: 1980,
  source: 2220,
  // The way out, a beat and a half for each world.
  outSource: 2850,
  outFilm: 2886,
  outGlass: 2925,
  outStage: 2970,
  outSea: 3015,
  outMac: 3060,
  outRoom: 3105,
  outCity: 3150,
  end: 3300,
};
/** The moments picture and sound have to agree on. */
export const HIT = {
  tap: 98, // on the window
  live: 300, // Start Streaming
  effects: 795,
  ocean: 840,
  surface: 960,
  dodge: 1080,
  leap: 1200,
  moon: 1230,
  curtain: 1590,
  tapGlass: 1650, split: 1680, // one beam becomes four
  broken: 1770,
  back: 1860, dot: 1950, record: 2010, future: 2190,
  quote: 2430, // the words of the film, in the code
  line: 2700, // one click, and then nothing
  out: 2850, // two and a half seconds later
  wave: 3180, // the city turns red
  address: 3540,
};
export const FRAMES = 3600;
export const LENGTH = FRAMES / FPS;
