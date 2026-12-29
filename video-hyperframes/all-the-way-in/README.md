# All the way in

A 60 second film for BloodCast, drawn and scored in code. It is one zoom that goes deeper with every click, down to the line of
BloodCast's source that says when to go back out. There is no footage in it, no stock, and nothing from an image, video or music
generator: every shape is geometry or a shader, every sound is a few lines of maths, and all of it is here to change.

[SCRIPT.md](SCRIPT.md) has the story, beat by beat. The first film, 20 seconds long, is in [../showreel](../showreel).

## Make it

You need Node 22 or newer, ffmpeg, and a computer with a graphics chip.

```bash
npm install
npm run score    # src/score into assets/mix.wav
npm run check    # HyperFrames' own check
npm run draft    # a rough film with sound, in a minute or so: renders/draft.mp4
npm run render   # renders/film.mp4, 1920 x 1080 at 60 fps
npm run verify -- renders/film.mp4
```

The check, the draft, the render and the stills build `src/` into `film.js` first, which is what `index.html` loads.

For a 4K file: `npm run render -- --resolution landscape-4k --workers 4 --output renders/film-4k.mp4`. For a small one:
`npm run small -- renders/film.mp4 --mb 27`.

## Look at it

```bash
node tools/shoot.mjs --f 300,1088,2850        # stills of these frames
node tools/shoot.mjs --shot sea               # twelve from one world
node tools/shoot.mjs --cuts                   # the frames around every change of world
node tools/listen.mjs --stems                 # how loud each instrument is in each world
```

## Where things are

| | |
|-|-|
| `src/timing.js` | The grid that picture and sound share: 30 frames to a beat, 120 to a bar |
| `src/moves.js` | Moves that are heard as well as seen: the clicks that make the beat, the hops on the stage, the pulls of the film |
| `src/main.js` | Which world is on at which frame, and how each frame is finished |
| `src/worlds` | One file for each world. The city, the glass and the others are drawn once and used on the way in and on the way out |
| `src/director.js` | BloodCast's own director, carried over from `motion/director.blood`, for what viewers see |
| `src/drop.js`, `src/away.js` | One zoom through many worlds: how the camera dives into a picture, and how it comes out of it at the same speed |
| `src/ui` | The BloodCast window, the beat maker, the webcam, and the page of code |
| `src/engine` | Lens and motion blur, type, flat shapes, the lit studio, springs and eases |
| `src/score` | `kit.js` is the instruments, `score.js` is the notes, `desk.js` is the mixing desk |
| `src/data` | Letter shapes, and every line of the app's source for the city of code |

A world is a class with `draw(s, stage)`. `s.x` is the frame, with a fraction. Every frame is made of 48 to 192 pictures taken while the
shutter is open, each from a slightly different place on the lens, so blur and focus come from the drawing itself. A world must depend
on `s.x` and nothing else, because frames are rendered out of order.

After changing the app's source, `node scripts/source.mjs` makes `src/data/source.json` again. After changing the letters,
`npm run fonts` makes `src/data/glyphs.json` again.

## Licences

MIT, like the rest of BloodCast. The film also uses:

- [three.js](https://github.com/mrdoob/three.js), MIT, bundled in `parts.js`, with its licence in `parts.js.LEGAL.txt`
- [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font
  License 1.1, as letter shapes in `src/data/glyphs.json`. The licences are in `assets/fonts`
- [HyperFrames](https://github.com/heygen-com/hyperframes), Apache 2.0, which runs the render, and
  [GSAP](https://gsap.com/standard-license), which it needs for its timeline. Neither is copied here

X, YouTube and Twitch are trademarks of their owners, and appear as plain text only.
