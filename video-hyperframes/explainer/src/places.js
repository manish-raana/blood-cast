// Where things are on the desktop: 1920 by 1080, from the top left. The pointer has to find them, and the score hears where it is.
export const DOCK = { y: 1024, size: 66, pitch: 82, icons: ['folder', 'globe', 'posters', 'cast', 'terminal', 'notes', 'music'] };
export const icon = (name) => [960 + (DOCK.icons.indexOf(name) - 3) * DOCK.pitch, DOCK.y];

/** The BloodCast window, 640 by 520 points. */
export const CAST = { x: 621, y: 416, k: 1.06 };
export const onCast = (x, y) => [CAST.x + x * CAST.k, CAST.y + y * CAST.k];
/** What is in it, in points. Sheets lie in its middle. */
export const PICKER = { x: 30, y: 66, w: 580, h: 388 };
export const FORM = { x: 120, y: 108, w: 400, h: 268 };
export const AT = {
  choose: [320, 239],
  kinds: [0, 1, 2].map((i) => [PICKER.x + 14 + 2 + 43.7 + 89.3 * i, PICKER.y + 26]),
  card: [PICKER.x + 14 + 91, PICKER.y + 46 + 6 + 62],
  add: [114, 478],
  to: [0, 1, 2, 3].map((i) => [FORM.x + 18 + 2 + 44.25 + 90.5 * i, FORM.y + 59]),
  key: [FORM.x + 118, FORM.y + 187],
  find: [FORM.x + 64, FORM.y + 236],
  // Not in the middle: this far to the right, the view that follows this click shows all of the next button.
  save: [FORM.x + 368, FORM.y + 239],
  start: [541, 489],
  record: [363, 478],
};

/** The browser with the key in it, and where its Copy button is. */
export const BROWSER = { x: 26, y: 452, w: 528, h: 414 };
export const COPY = [BROWSER.x + 408, BROWSER.y + 262];
export const TERMINAL = { x: 236, y: 436, w: 800, h: 420 };

/** Posters, a drawing app that fills the screen. The board is larger than the view, so that a click in it shows nothing else. */
export const BOARD = { x: 130, y: 118, w: 1440, h: 880 };
/** The drop: its tip, how large, and how far it is moved to the left later, to make room for a name. */
export const DROP = { x: 850, y: 300, k: 1.7, moved: -240 };
/** A place in the logo's own drawing, on the board. */
export const onDrop = (x, y) => [DROP.x + (x - 110) * DROP.k, DROP.y + (y - 10) * DROP.k];
export const ANCHORS = [onDrop(110, 10), onDrop(202.978, 178.188), onDrop(110, 315), onDrop(17.022, 178.188)];
/** Where the name starts, which is the middle of the last picture. */
export const NAME = [910, 558];
export const SWATCH = { x: 1648, y: 868, pitch: 46, r: 17, cols: 6 };
export const swatch = (i) => [SWATCH.x + (i % SWATCH.cols) * SWATCH.pitch, SWATCH.y + Math.floor(i / SWATCH.cols) * SWATCH.pitch];
export const RED = 2;
/** The webcam on the picture that goes out: x, y, w, h, 0 to 1. This is where the app puts it. */
export const WEBCAM = [1 - 0.1575 - 0.0197, 1 - 0.28 - 0.035, 0.1575, 0.28];
