# Nobody moved it

An explainer for BloodCast. 1920 x 1080, 60 fps, 100 BPM, 5256 frames, 1 minute 28 seconds.

**The story in one sentence:** somebody streams themselves drawing the last picture of this film, and the camera follows every
click by itself.

**The idea.** An explainer has to show what a product does. This one is made with it: the film's own camera is BloodCast's.
Nobody animated a zoom. There is a list of clicks, and the app's own rules turn them into a camera. Near the end the film says so,
winds back to its first frame, and shows the clicks and the camera under each other.

**The object is the webcam.** A drop with one eye and headphones presents the film. It sits in the corner, jumps out of the
way, gets a place of its own in a layout, and disappears behind "Be right back." In the last shot it leaves its corner, lands in the
drawing, and becomes the white dot of the logo. Then the dot blinks.

**The voice teaches, the picture proves.** Each sentence lands on the thing it is about. Where the picture already says it
in large letters, there is no caption.

**The tempo.** 100, slow enough to talk over. A beat is 36 frames. The drums start on the frame the stream goes live. While the
stream is hidden, viewers hear nothing, so everything in the film stops too, except the voice.

## Beats

| Time | Frames | What is said | What is seen | What is heard |
|-|-|-|-|-|
| 0:00 | 0 to 300 | Watch what happens when I click. There. Your view moved. My screen didn't. | One click on the Dock, and the view goes in. Then both pictures side by side, with a red frame on the part that goes out | Electric piano and double bass. A sound for every click, in the whole film |
| 0:05 | 300 to 820 | This is BloodCast, a small Mac app for live streaming your screen. It does the camera work for you. Going live takes three steps. | The window springs out of the Dock. The view goes back out as the voice says what it does | Three dots for three steps are the first three notes of the tune |
| 0:14 | 820 to 1126 | One. Choose what to share: a screen, a window, or an app. | The tabs are clicked on the words | Finger snaps |
| 0:19 | 1126 to 1812 | Two. Add where it goes: X, YouTube, Twitch, or any RTMP server. Find My Key opens the right page. Paste the key, and it's kept in your Mac's Keychain. | Four tabs on four words. A page with a key on it, copied and pasted. A padlock that shuts | Twenty dots of a key run into the lock |
| 0:30 | 1812 to 2130 | Three. Press Start Streaming. | Connecting, and then LIVE | The drums come in, on that frame |
| 0:36 | 2130 to 2744 | Now forget about the camera, and just work. Click, and it goes in. Keep going, and it stays with you. Rest for two and a half seconds, and it goes back out. | A drop is drawn with five clicks of a pen. A ring counts to 2.5 seconds | The pen plays the tune, a note for every point. The rest is a rest in the music, with a ticking clock |
| 0:46 | 2744 to 2970 | Your webcam can move aside when you work underneath it. | It does, and the drop is filled with red | The red goes in like something wet |
| 0:50 | 2970 to 3270 | Effects has backgrounds, layouts, and a bigger cursor. | Three effects on three words, and a magnifying glass for the third | Three notes |
| 0:55 | 3270 to 3744 | And if something private comes up, press Control, Option, P. They saw that. And heard nothing. | A message from Ana: is Sam watching? Three keys. Then it says why, on my screen only. Viewers see Be right back | Nothing but the voice, for four seconds |
| 1:02 | 3744 to 4080 | It can stream to four places at once. If one drops, the others carry on while it reconnects. | The picture comes apart into four. One goes pale, and comes back | Four players. One drops out, and comes back |
| 1:08 | 4080 to 4236 | Not going live? Just record. | Back to the first desktop, and one click | Piano and snaps again |
| 1:11 | 4236 to 4572 | BloodCast is open source. It's early, so for now, you build it yourself. | Three commands in a terminal, and four facts | A note for every fact |
| 1:16 | 4572 to 4880 | Oh, and the camera in this video? Nobody moved it. It just followed my clicks. | The film winds back to its first click. Under it, every click as a dot and the camera as a line | Every click of the film, backwards. Then the first click and the tune again |
| 1:21 | 4880 to 5256 | BloodCast. The camera work is done for you. | The name is typed beside the drop. The webcam flies in and becomes the dot, which blinks | Four chords, the last one as the webcam lands. The blink is a drop |

## What is true in it

Every line comes from BloodCast's README or its source.

- The rest is 2.5 seconds, the app's default: `hold: f32 = 2.5` in `core/effects.blood`.
- The camera obeys `motion/director.blood`, with the same numbers. `src/director.js` is that file, carried over.
- 0.5.0 is an early version. That is why the film says so, and why it says you build it yourself.
- The film was drawn, not recorded. "It just followed my clicks" is still literally how its camera works.
- Ana, Sam and the party are made up. The page with the key is a plain page with an address, not a copy of anybody's site.
