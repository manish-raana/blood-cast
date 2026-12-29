# One drop

A 20 second film for BloodCast. 1920 x 1080, 60 fps, 144 BPM, 12 bars, 48 beats, 1200 frames.

**The story in one sentence:** follow one drop. It falls, presses Start Streaming, and does all the camera work, until it
turns out to be the logo, which is now open source.

**The idea.** BloodCast's mark is a drop with a dot in it. The dot is the one thing that never leaves the film. It is a
pearl, a live light, a ball, a full stop, a click, a webcam, an eye, and at the end the lens in the logo. Every shot
change is that dot (or its ring) growing into the next picture. There are no cross-fades between scenes.

**The tempo.** 72 beats a minute is a resting heart. The film opens on that heartbeat and doubles to 144 when it goes
live. Privacy mode takes the sound away, as it does in the app, and only the heart is left. The score is in F minor
until the logo, which is in F major.

**The words** come from what the app does: its director zooms, pans, follows and (with Portrait) focuses. Then: done for
you. Every label in the windows is the app's own, and so are the measurements, taken from `app/view.blood`.

## Beats

One beat is 25 frames.

| Bar | Frames | Picture | Words | Sound |
|-|-|-|-|-|
| 1 | 0 to 100 | The pearl inside the drop, so close it fills the frame. Pull back: it is falling through rings of light, a bright one on each beat and faint ones between. Time slows over a red surface. | | Two heartbeats. Each ring is a note. The pitch sinks as time slows |
| 2 | 100 to 200 | It lands. A crown, ripples, and the red surface turns out to be a button in the BloodCast window. The live light comes on. Dive into the light. | Start Streaming, LIVE | The hit. Two bell notes for live |
| 3 | 200 to 225 | A word inside its own O, inside its own O | ZOOM | Three steps up |
| 3 | 225 to 250 | A white studio. The ball drags the last letter away, and the word stretches after it | PAN | Wind from left to right |
| 3 | 250 to 300 | The ball hops across six letters and the camera goes with it | FOLLOW | Six notes, rising |
| 4 | 300 to 350 | Lights in the dark, then the focus pull | FOCUS | The filter does what the lens does |
| 4 | 350 to 400 | Flat red. The camera stands still. The ball lands as the full stop | DONE FOR YOU. | Four hits, a breath |
| 5 to 6 | 400 to 550 | The full stop is a click. The app's demo, seen the way its viewers see it: in on line 9, a digit changes, across to Start, out | (the demo's own) | Clicks, keys, the groove in full |
| 6 to 7 | 550 to 700 | The webcam goes through the app's layouts, then out, and out: one stream becomes a world of them, with a heart in the middle. The cards turn over in waves | | The bass climbs a step with each layout, and opens up on the globe |
| 8 | 700 to 800 | Into one webcam. The drop is on camera, in five modes | Portrait, Bokeh, Studio, Stage, Mono | A shutter on each. In Mono the sound is mono too, and the light falls away on the way into its eye |
| 9 | 800 to 900 | Through its eye, along a vein, out in four places at once | X, YouTube, Twitch, Custom RTMP, 4 of 4 live | A pulse, then four notes |
| 10 | 900 to 1000 | The four pearls open a white studio. The ball presses the privacy keys, and the lights go out. It breathes in | ⌃ ⌥ P, Be right back. | Three keys. Silence. One heartbeat |
| 11 | 1000 to 1090 | The app's own source code bursts out and spells two words, then swirls into the shape of the drop | OPEN SOURCE | The hit, everything, a swirl around your head |
| 12 | 1090 to 1200 | The mark, the name, where to find it. Two last heartbeats send rings through the red, and the letters ride them | BloodCast, Open source. MIT license., the address | F major at last. The two live notes, on a heartbeat |

## Rules

- Everything is drawn in code: no stock, no footage, nothing from an image, video or music generator. All of it can be
  read and changed here.
- Every frame is a pure function of its time.
- No other company's logo. The services are named in plain text, as the app does.
- Nothing on screen that the app's README doesn't say.
- The picture as a whole never flashes more than three times in a second. When something bright has to go by faster
  than that, it goes by faint.
