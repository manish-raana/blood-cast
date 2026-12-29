import * as THREE from 'three';
import { Stage } from './engine/stage.js';
import { FPS, FRAMES, LENGTH, S } from './timing.js';
import { DropShot } from './shots/drop.js';
import { LiveShot } from './shots/live.js';
import { StudioShot } from './shots/studio.js';
import { FocusShot, DoneShot } from './shots/words.js';
import { DemoShot } from './shots/demo.js';
import { Face } from './shots/face.js';
import { ModesShot } from './shots/modes.js';
import { WallShot } from './shots/wall.js';
import { StreamShot } from './shots/stream.js';
import { KeysShot } from './shots/keys.js';
import { QuietShot } from './shots/quiet.js';
import { OpenShot } from './shots/open.js';

class Film {
  constructor() { this.drop = new DropShot(); this.live = new LiveShot(); this.studio = new StudioShot(); this.focus = new FocusShot(); this.done = new DoneShot(); this.demo = new DemoShot(this.done); this.face = new Face(); this.modes = new ModesShot(this.face); this.wall = new WallShot(this.face); this.stream = new StreamShot(); this.keys = new KeysShot(); this.quiet = new QuietShot(); this.open = new OpenShot(); }
  /** How many pictures a frame is made of: more where things move furthest in one. */
  samples(f) {
    const busy = [[0, 4, 96], [18, 25, 200], [30, 66, 96], [98, 126, 96], [126, 140, 144], [178, 216, 96], [230, 246, 96], [290, 304, 128], [348, 356, 96], [400, 440, 80], [462, 482, 112], [600, 640, 80], [664, 700, 80], [788, 812, 96], [836, 850, 96], [888, 900, 96], [984, 1030, 112], [1050, 1090, 80]];
    for (const [a, b, n] of busy) if (f >= a && f < b) return n;
    return 64;
  }
  shutter() { return 0.55; }
  print(f) {
    // Flat things stay flat: no lens in front of them.
    const flat = (f >= 200 && f < 214) || (f >= 348 && f < 414) || f >= 1000;
    // Small text near the edge would come apart in its colours.
    const small = (f >= 126 && f < 200) || (f >= 414 && f < 600) || (f >= 850 && f < 900) || (f >= 925 && f < 1000);
    // Mono has no colour anywhere, the lens included.
    const mono = f >= 788 && f < 800;
    return { bloom: flat ? 0 : 0.10, knee: 1.0, grain: flat ? 0.012 : 0.02, vig: flat ? 0 : 0.2, fringe: flat || mono ? 0 : small ? 0.002 : 0.006 };
  }
  draw(s, stage) {
    const f = s.whole;
    if (f < 125) this.drop.draw(s, stage);
    else if (f < 214) this.live.draw(s, stage);
    else if (f < 225) { this.studio.draw(s, stage); this.live.draw(s, stage, true); }
    else if (f < 300) this.studio.draw(s, stage);
    else if (f < 350) this.focus.draw(s, stage);
    else if (f < 400) this.done.draw(s, stage);
    else if (f < 550) this.demo.draw(s, stage);
    else if (f < 700) this.wall.draw(s, stage);
    else if (f < 800) this.modes.draw(s, stage);
    else if (f < 888) this.stream.draw(s, stage);
    else if (f < 900) { this.keys.draw(s, stage); this.stream.leave(s, stage); }
    else if (f < 925) this.keys.draw(s, stage);
    else if (f < 1000) this.quiet.draw(s, stage);
    else this.open.draw(s, stage);
  }
}

const canvas = document.getElementById('film');
const scale = Number(new URLSearchParams(location.search).get('scale')) || window.devicePixelRatio || 1;
const stage = new Stage(canvas, 1920, 1080, scale);
const film = new Film();
const frame = (t, q = 1) => stage.frame(Math.min(Math.max(t, 0), LENGTH - 1 / FPS), film, q);
window.film = { stage, film, frame, FPS, FRAMES, shots: S };

// HyperFrames says which moment it wants. Renders and stills get every sample. When the film is being played
// in the Studio, frame after frame, a few samples do.
let last = -1;
window.addEventListener('hf-seek', (e) => {
  const t = e.detail.time;
  const playing = !window.__HF_RENDER_CAPTURE_MODE && t > last && t - last < 0.12;
  last = t;
  frame(t, playing ? 0.15 : 1);
});
if (window.__timelines || document.querySelector('[data-composition-id]')) frame(0, 0.2);
