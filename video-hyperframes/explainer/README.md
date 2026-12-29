# Nobody moved it

An explainer for BloodCast, 88 seconds long, with a voice. It shows how to go live in three steps and what happens then, and its
camera is BloodCast's own: a list of clicks goes in, and the app's rules decide where the picture goes.

The pictures are drawn in code, and the music is written in it. There is no footage, no stock, and no generated image, video or
music. The voice is the one exception: it was made with ElevenLabs.

[SCRIPT.md](SCRIPT.md) has the story, beat by beat. There are two more films: [One drop](../showreel), 20 seconds, and
[All the way in](../all-the-way-in), 60 seconds.

## Make it

You need Node 22 or newer, ffmpeg, and a computer with a graphics chip.

```bash
npm install
npm run score    # src/score and the voice into assets/mix.wav
npm run check    # HyperFrames' own check
npm run draft    # a rough film with sound, in a minute or two: renders/draft.mp4
npm run render   # renders/film.mp4, 1920 x 1080 at 60 fps
npm run verify -- renders/film.mp4
```

The check, the draft, the render and the stills build `src/` into `film.js` first, which is what `index.html` loads.

For a small file: `npm run small -- renders/film.mp4 --mb 29 --height 1080`. For subtitles: `node scripts/subs.mjs` writes `captions.srt` from
the same timing the film uses.

## Look at it

```bash
node tools/shoot.mjs --f 300,1980,3492        # stills of these frames
node tools/shoot.mjs --shot private           # twelve from one part
node tools/listen.mjs --stems                 # how loud each instrument is in each part
npm run score -- --lines                      # how far the voice is above everything else, line by line
```

## Change what it says

1. Put a new recording in `voice/take-1.mp3`. The lines are in `voice/lines.txt`, all in one take.
2. In `src/timing.js`, `SAID` says where each line is in the recording (`from` and `to`, in seconds) and which frame it is
   heard on (`f`). A line can't start before the one in front of it has ended: the build stops and tells you which.
3. `node scripts/voice.mjs` finds out when each word is said, for the captions and the webcam's bounce.
4. `npm run score`.

Without a recording, `npm run score` makes the music and the clicks, and says that the voice is missing.

## Where things are

| | |
|-|-|
| `src/timing.js` | The grid that picture, voice and music share: 36 frames to a beat, 144 to a bar |
| `src/pointer.js` | Where the pointer is on every frame, and every click. The camera, the drawing and the tune all come from it |
| `src/director.js`, `src/stream.js` | BloodCast's own director, carried over from `motion/`, and the picture it makes of those clicks |
| `src/moment.js` | Which moment the film shows when it looks back at itself |
| `src/world.js`, `src/view.js` | The desk everything lies on, and one picture of the screen: as the person sees it, or as viewers do |
| `src/ui` | The BloodCast window, the drawing program, the webcam, the desktop and the other windows |
| `src/captions.js`, `src/say.js` | The words at the foot of the picture, lit as they are spoken |
| `src/engine` | Lens and motion blur, type, flat shapes, springs and eases |
| `src/score` | `kit.js` is the instruments, `score.js` is the notes, `desk.js` is the mixing desk |
| `scripts/score.mjs` | Cuts the recording into its lines, lays each on its frame, and turns the music down under it |

A picture depends on `s.x`, the frame with a fraction, and on nothing else, because frames are rendered out of order. Every frame
is the average of many pictures taken while the shutter is open, so the blur comes from the drawing itself.

## Licences

The code and the pictures are MIT, like the rest of BloodCast.

**The recording in `voice/` is not.** It is a stock voice called Will, made with [ElevenLabs](https://elevenlabs.io), and
[their terms](https://elevenlabs.io/terms-of-use) apply to it. Make your own if you build on this film.

The film also uses:

- [three.js](https://github.com/mrdoob/three.js), MIT, bundled in `parts.js`, with its licence in `parts.js.LEGAL.txt`
- [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), SIL Open Font
  License 1.1, as letter shapes in `src/data/glyphs.json`. The licences are in `assets/fonts`
- [HyperFrames](https://github.com/heygen-com/hyperframes), Apache 2.0, which runs the render, and
  [GSAP](https://gsap.com/standard-license), which it needs for its timeline. Neither is copied here

X, YouTube and Twitch are trademarks of their owners, and appear as plain text only.
