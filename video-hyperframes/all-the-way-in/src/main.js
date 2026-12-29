import { Film, LOOKS, busy, landing, run, turn } from './engine/film.js';
import { HIT, S } from './timing.js';
import { CityIn } from './worlds/city-in.js';
import { Room } from './worlds/room.js';
import { Mac } from './worlds/mac.js';
import { Sea } from './worlds/sea.js';
import { Theatre } from './worlds/theatre.js';
import { Glass } from './worlds/glass.js';
import { Strip } from './worlds/strip.js';
import { Source } from './worlds/source.js';
import { CityOut } from './worlds/city-out.js';
import { Webcam } from './ui/face.js';

const webcam = new Webcam();
const source = new Source();
const film = new Strip({});
film.next = film.after = source;
const glass = new Glass(webcam);
glass.next = glass.after = film;
const theatre = new Theatre();
theatre.next = theatre.after = glass;
const sea = new Sea(webcam);
sea.next = sea.after = theatre;
const mac = new Mac(webcam);
mac.sea = mac.after = sea;
const room = new Room();
room.mac = room.after = mac;
const city = new CityIn(room);
const home = new CityOut(room, city.city);
Object.assign(film.worlds, { city, room, mac, sea, theatre, glass });
const night = { ...LOOKS.lens, bloom: 0.16, fringe: 0.003 };
const print = { ...LOOKS.flat, bloom: 0.05, grain: 0.012 };
const deep = { ...LOOKS.text, bloom: 0.14, fringe: 0.0015 };
const screen = { ...LOOKS.flat, grain: 0.012 };
run(new Film([
  { at: S.city, shot: city, look: night, pictures: busy([[0, 40, 128], [70, S.room, 128]], 96) },
  { at: S.room, shot: room, look: night, pictures: 96 },
  { at: S.mac, shot: mac, look: turn(night, screen, S.mac, S.mac + 24), pictures: busy([[300, 350, 112], [755, 800, 96], [845, 900, 128]], 48) },
  { at: S.sea, shot: sea, look: turn(screen, night, S.sea, S.sea + 20), pictures: busy([[945, 975, 112], [HIT.moon + 6, S.stage, 128]], 64) },
  { at: S.stage, shot: theatre, look: night, pictures: busy([[S.stage, 1296, 112], [1318, 1340, 112], [1484, 1518, 112], [HIT.curtain, S.glass, 128]], 72) },
  { at: S.glass, shot: glass, look: turn(night, print, S.glass, S.glass + 16), pictures: busy([[HIT.dot, S.film, 128]], 64) },
  { at: S.film, shot: film, look: print, pictures: busy([[S.film, S.film + 6, 96], [HIT.record - 1, HIT.future - 6, 96], [HIT.future, S.source, 128]], 64) },
  { at: S.source, shot: source, look: deep, pictures: busy([[S.source, 2350, 128], [2384, 2434, 160], [2612, 2664, 160], [HIT.out, S.outFilm, 160]], 72) },
  { at: S.outFilm, shot: film, look: turn(deep, print, S.outFilm, S.outFilm + 10), pictures: 112 },
  { at: S.outGlass, shot: glass, look: print, pictures: 112 },
  { at: S.outStage, shot: theatre, look: turn(print, night, S.outStage, S.outStage + 12), pictures: 112 },
  { at: S.outSea, shot: sea, look: night, pictures: 112 },
  { at: S.outMac, shot: mac, look: turn(night, screen, S.outMac, S.outMac + 12), pictures: busy([[S.outMac, S.outMac + 18, 192]], 112) },
  { at: S.outRoom, shot: room, look: turn(screen, night, S.outRoom, S.outRoom + 12), pictures: 112 },
  { at: S.outCity, shot: home, look: turn(night, print, 3246, 3290), pictures: busy([[S.outCity, 3290, 112]], 64) },
], { near: landing([[S.room, 0.10], [S.mac, 0.05], [S.sea, 0.16], [S.stage, 0.14], [S.glass, 0.05], [S.film, 0.055], [S.source, 0.10]]) }));
