# All the way in

A 60 second film for BloodCast. 1920 x 1080, 60 fps, 120 BPM, 120 beats, 3600 frames.

**The story in one sentence:** it is one zoom that goes deeper with every click, down to the line of source code that says when
to go back out. Then the pointer rests, for exactly as long as that line asks, and it goes all the way back out.

**The idea.** BloodCast goes in where you click and back out when you're done. This film does that once, for a minute. Its
camera obeys `motion/director.blood`, the file that directs every BloodCast stream:

> It goes in when something is clicked, stays while the person works there, follows them somewhere else, and goes back out
> when they rest.

Those are also the words of the film. They turn up one by one, and near the bottom you find them in the code, where they came from.
The rest is 2.5 seconds, the app's own default (`hold: f64 = 2.5`).

**No cuts.** Every world is inside the one before it: a window, a screen, a button, the moon, a curtain, a drop of glass, one frame
of film, one line of code. The way out goes through all of them again in five seconds, and everything in them has gone on.

**The object is the pointer.** Black with a white edge, always the same size, however deep we are, as a pointer is. It is a
bird over a city, a fin in the sea, an actor in a spotlight. It rests twice. The first time, on the Mac, you see what BloodCast does
then. The second time the whole film does it.

**The outside and the inside are the same shape.** The city of the first frame is an island in the shape of the logo. The
code at the bottom is the same city again, with a character of the real source in every window. The line that lets go is where the
streamer's window is.

**The tempo.** 120, because LIVE counts seconds, and a second is two beats.

## Beats

A beat is 30 frames. The first big hit is on beat 10, when the stream starts.

| Beats | Frames | World | Picture | Words | Way in |
|-|-|-|-|-|-|
| 0 to 4 | 0 to 115 | A city at night | A pointer hangs over an island of lights and dives, down to one red window | | It taps the window |
| 4 to 7 | 115 to 210 | A room | Somebody at a desk, from behind, a red drop with headphones | | Over its shoulder into the screen |
| 7 to 30 | 210 to 900 | A Mac | Start Streaming. LIVE. A beat is made with nine clicks: on the left your screen, on the right what viewers see. The pointer rests, and the view goes back out | It goes in when you click. It stays while you work. It goes back out when you rest. | The background called Ocean |
| 30 to 42 | 900 to 1260 | The sea | The stream stands in the water. A fin comes for the webcam, which jumps aside | It moves out of your way. | It leaps, and clicks the moon |
| 42 to 54 | 1260 to 1620 | A theatre | The moon was a spotlight. It follows the pointer across a dark stage | It follows you. | The curtain opens |
| 54 to 66 | 1620 to 1980 | Glass | A beam goes into a drop of glass and comes out in four places. One breaks, the others carry on, it comes back | It goes to four places at once. It keeps going. | The dot in the drop |
| 66 to 74 | 1980 to 2220 | Film | This film so far, frame by frame, pulled along on the beat | It records. MP4 or MOV, on your Mac. | The frame that hasn't happened yet |
| 74 to 90 | 2220 to 2700 | The source | The city again, in code. Down the tower that is `director.blood`, past the words of this film | It's open source. | One line |
| 90 to 95 | 2700 to 2850 | The line | The pointer rests. A number climbs to 2.50 | `go_out` | |
| 95 to 105 | 2850 to 3150 | All of them | All the way out, a beat and a half for each world | | |
| 105 to 110 | 3150 to 3300 | The city | The light from the red window goes over every roof, and the island is the logo | | |
| 110 to 120 | 3300 to 3600 | The logo | One last click, on the address, and it goes in | BloodCast. The camera work is done for you. The address | |

## The score

- **The drums are made on screen.** Every click in the beat maker is a drum you hear from then on, on the step it was put on.
- **One tune, four notes:** A, D, E, F. Every world opens on the third beat of a bar, which is where the fourth note falls, so it always
  leads in. Once it doesn't come: the pointer rests, and everything but a clock is quiet for two and a half seconds. It comes with the
  way out.
- **The bass goes down on the way in** (D, B, B flat, A) and climbs a step for every world on the way out. Where the island turns out
  to be the logo the last note is an F sharp, and D minor is D major.
- **Under water the whole band is under water,** and in the glass a beam that breaks can be heard to break.

## Rules

- Everything is drawn in code: no stock, no footage, nothing from an image, video or music generator.
- Every frame is a pure function of its time.
- What viewers see in the preview is worked out by the app's own director, carried over from `motion/director.blood` rule by rule.
- The labels in the window, the menu and the messages are the app's own. The code is the real code of this repository.
- No other company's logo. The services are named in plain text, as the app does.
- The beat maker is made up for this film.
- The picture as a whole never flashes more than three times in a second.
