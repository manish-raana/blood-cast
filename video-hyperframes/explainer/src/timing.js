// The grid that picture, voice and music share, in frames. `npm run build` copies the lengths and sizes into index.html.
export const FPS = 60;
export const W = 1920;
export const H = 1080;

// 100 beats a minute: slow enough to talk over. A beat is 36 frames.
export const BPM = 100;
export const BEAT = (FPS * 60) / BPM;
export const BAR = BEAT * 4;
if (!Number.isInteger(BEAT)) throw new Error(`${BPM} BPM is ${BEAT} frames a beat. Pick a tempo that gives a whole number.`);

/** The stream goes live here, and here the music starts. Everything musical counts from it. */
export const LIVE = 1980;
/** The frame of a bar and a beat, counted from 1 and from LIVE. Bars before it are 0, -1, ... */
export const on = (bar, beat = 1) => LIVE + (bar - 1) * BAR + (beat - 1) * BEAT;

/** What the film is doing, for the tools. */
export const S = {
  hook: 0, what: 300, one: 820, two: 1126, three: 1812, work: 2130, webcam: 2744, effects: 2970, private: 3270, four: 3744, record: 4080, source: 4236, camera: 4572, name: 4880, end: 5256,
};
export const FRAMES = 5256;
export const LENGTH = FRAMES / FPS;

/**
 * What is said: its name, the frame it starts on, and where it is in voice/take-1.mp3, in seconds. A bar in the words is where
 * the caption turns over. `at` pins words whose sound something on screen has to hit: [which word, seconds].
 */
export const SAID = [
  { id: 'watch', f: 6, from: 0.02, to: 1.47, text: 'Watch what happens when I click.', at: [[5, 1.02]] },
  { id: 'there', f: 112, from: 1.93, to: 2.31, text: 'There.' },
  { id: 'moved', f: 148, from: 2.58, to: 3.43, text: 'Your view moved.' },
  { id: 'didnt', f: 214, from: 3.67, to: 4.64, text: 'My screen didn’t.', at: [[2, 4.03]] },
  { id: 'this', f: 312, from: 5.11, to: 6.58, text: 'This is BloodCast,', at: [[2, 5.54]] },
  { id: 'small', f: 410, from: 6.68, to: 9.2, text: 'a small Mac app | for live streaming your screen.' },
  { id: 'does', f: 584, from: 9.45, to: 10.94, text: 'It does the camera work for you.' },
  { id: 'steps', f: 702, from: 11.27, to: 13.09, text: 'Going live takes three steps.' },
  { id: 'one', f: 828, from: 13.43, to: 13.87, text: 'One.' },
  { id: 'share', f: 872, from: 14.13, to: 15.2, text: 'Choose what to share:' },
  { id: 'screen', f: 950, from: 15.43, to: 16.1, text: 'a screen,' },
  { id: 'window', f: 1000, from: 16.13, to: 16.8, text: 'a window,' },
  { id: 'app', f: 1050, from: 16.82, to: 17.41, text: 'or an app.', at: [[2, 17.05]] },
  { id: 'two', f: 1130, from: 17.81, to: 18.22, text: 'Two.' },
  { id: 'add', f: 1166, from: 18.5, to: 19.6, text: 'Add where it goes:' },
  { id: 'places', f: 1246, from: 19.84, to: 23.19, text: 'X, YouTube, Twitch, | or any RTMP server.', at: [[1, 20.4], [2, 21.09], [3, 21.6], [5, 22.04]] },
  { id: 'find', f: 1466, from: 23.45, to: 25.61, text: 'Find My Key opens the right page.' },
  { id: 'paste', f: 1650, from: 25.82, to: 28.34, text: 'Paste the key, | and it’s kept in your Mac’s Keychain.' },
  { id: 'three', f: 1822, from: 28.68, to: 29.12, text: 'Three.' },
  { id: 'press', f: 1862, from: 29.4, to: 30.7, text: 'Press Start Streaming.' },
  { id: 'forget', f: 2052, from: 31.01, to: 33.31, text: 'Now forget about the camera, | and just work.', at: [[4, 31.88], [5, 32.36]] },
  { id: 'in', f: 2336, from: 33.56, to: 34.83, text: 'Click, and it goes in.' },
  { id: 'stays', f: 2422, from: 35.05, to: 36.91, text: 'Keep going, and it stays with you.' },
  { id: 'rest', f: 2544, from: 37.15, to: 38.71, text: 'Rest for two and a half seconds...' },
  { id: 'out', f: 2653, from: 38.98, to: 40.07, text: 'and it goes back out.', at: [[2, 39.29]] },
  { id: 'aside', f: 2790, from: 40.36, to: 42.86, text: 'Your webcam can move aside | when you work underneath it.', at: [[3, 41.05]] },
  { id: 'back', f: 3016, from: 43.11, to: 44.49, text: 'Effects has backgrounds,', at: [[2, 43.85]] },
  { id: 'layout', f: 3130, from: 44.52, to: 45.13, text: 'layouts,' },
  { id: 'cursor', f: 3184, from: 45.15, to: 46.26, text: 'and a bigger cursor.', at: [[2, 45.5]] },
  { id: 'comes', f: 3304, from: 46.5, to: 47.88, text: 'And if something private comes up,' },
  { id: 'keys', f: 3413, from: 48.06, to: 49.76, text: 'press Control, Option, P.', at: [[1, 48.32], [2, 48.91], [3, 49.4]] },
  { id: 'saw', f: 3546, from: 50.02, to: 51.03, text: 'They saw that.' },
  { id: 'heard', f: 3636, from: 51.25, to: 52.55, text: 'And heard nothing.' },
  { id: 'four', f: 3762, from: 52.88, to: 54.99, text: 'It can stream to four places at once.', at: [[4, 53.72]] },
  { id: 'drops', f: 3912, from: 55.18, to: 57.93, text: 'If one drops, | the others carry on while it reconnects.', at: [[2, 55.6]] },
  { id: 'not', f: 4116, from: 58.2, to: 59.08, text: 'Not going live?' },
  { id: 'just', f: 4194, from: 59.27, to: 59.96, text: 'Just record.', at: [[1, 59.49]] },
  { id: 'open', f: 4284, from: 60.23, to: 61.95, text: 'BloodCast is open source.' },
  { id: 'early', f: 4406, from: 62.14, to: 64.63, text: 'It’s early, so for now, | you build it yourself.' },
  { id: 'oh', f: 4596, from: 64.86, to: 66.5, text: 'Oh, and the camera in this video?' },
  { id: 'nobody', f: 4716, from: 66.74, to: 67.64, text: 'Nobody moved it.' },
  { id: 'clicks', f: 4786, from: 67.82, to: 69.1, text: 'It just followed my clicks.', at: [[4, 68.83]] },
  { id: 'name', f: 4920, from: 69.42, to: 70.27, text: 'BloodCast.' },
  { id: 'line', f: 4992, from: 70.49, to: 72.32, text: 'The camera work is done for you.' },
];
SAID.forEach((l, i) => { l.end = l.f + (l.to - l.from) * FPS; const n = SAID[i + 1]; if (n && l.end > n.f) throw new Error(`"${l.id}" is still being said when "${n.id}" starts.`); });
/** What is clicked in the BloodCast window, and when. */
export const UI = { dock: 72, choose: 864, windows: 1006, apps: 1063, displays: 1094, card: 1122, add: 1156, youtube: 1281, twitch: 1322, custom: 1378, again: 1445, find: 1508, copy: 1562, key: 1636, paste: 1652, save: 1702 };
/** The moments picture, pointer and sound have to agree on. */
export const HIT = {
  open: 330, // the window springs out of the Dock
  browser: 1514,
  start: 1944, // the click on Start Streaming, a beat before LIVE
  swipe: [2136, 2180], // to the other desktop,
  home: [4128, 4166], // back again,
  again: [4680, 4720], // and there once more, while nobody looks
  ember: 3060, side: 3132, large: 3204, // three effects on three words
  ping: 3336, control: 3430, option: 3464, hide: 3492, photo: 3510, show: 3744,
  four: 3816, lost: 3937, back: 4068,
  tape: 4212,
  lens: 5112, // the webcam lands in the logo,
  blink: 5184, // and it was an eye
};
/** The frame a second of the take is heard on, in a line. */
export const heard = (id, t) => { const l = SAID.find((l) => l.id === id); return l.f + (t - l.from) * FPS; };
