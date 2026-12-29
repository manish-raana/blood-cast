import { Film, LOOKS, run } from './engine/film.js';
import { World } from './world.js';

run(new Film([{ at: 0, shot: new World(), look: { ...LOOKS.flat, grain: 0.010 }, pictures: 56 }]));
