# One drop

A 20 second film for BloodCast, drawn and scored in code. There is no footage in it, no stock, and nothing from an
image, video or music generator: every shape is geometry or a shader, every sound is a few lines of maths, and all of
it is here to change.

[SCRIPT.md](SCRIPT.md) has the story, beat by beat.

## Make it

You need Node 22 or newer, ffmpeg, and a computer with a graphics chip.

```bash
npm install
npm run build    # src/ into film.js, which index.html loads
npm run score    # src/score into assets/mix.wav
npm run check
npm run render   # renders/one-drop.mp4, 1920 x 1080 at 60 fps
npm run dev      # scrub through it in the browser
```

For a 4K file: `npm run render -- --resolution landscape-4k --output renders/one-drop-4k.mp4`.

## Where things are

| | |
|-|-|
| `src/timing.js` | The grid that picture and sound share: 25 frames to a beat, 100 to a bar |
| `src/main.js` | Which shot is on at which frame, and how each frame is finished |
| `src/shots` | One file a shot |
| `src/ui` | The BloodCast window, the tea timer from the README's demo, and the other windows on the globe |
| `src/engine` | Lens and motion blur, type, flat shapes, the lit white studio, springs and eases |
| `src/score` | `kit.js` is the instruments, `score.js` is the notes and the mixing desk |
| `src/data` | Letter shapes, and a stretch of the app's own source for the ending |

A shot is a class with `draw(s, stage)`. `s.x` is the frame, with a fraction. Every frame is made of 64 to 200 pictures
taken while the shutter is open, each from a slightly different place on the lens, so blur and focus come from the
drawing itself. A shot must depend on `s.x` and nothing else, because frames are rendered out of order.

After changing the app's source, `node scripts/bake-source.mjs` makes `src/data/source.txt` again. After changing the
letters, `scripts/bake-fonts.py` makes `src/data/glyphs.json` again. It needs a few Python packages, listed at the top of
the script.

## Licences

MIT, like the rest of BloodCast. The film also uses:

- [three.js](https://github.com/mrdoob/three.js), MIT, bundled in `film.js`, with its licence in `film.js.LEGAL.txt`
- [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font
  License 1.1, as letter shapes in `src/data/glyphs.json`. The licences are in `assets/fonts`
- [HyperFrames](https://github.com/heygen-com/hyperframes), Apache 2.0, which runs the render, and
  [GSAP](https://gsap.com/standard-license), which it needs for its timeline. Neither is copied here

X, YouTube and Twitch are trademarks of their owners, and appear as plain text only.
