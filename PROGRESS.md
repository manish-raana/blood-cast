# Progress

Version 0.5.0. Last updated 28 December 2026.

**New in 0.5:** camera modes: Portrait, Bokeh, Studio, Stage and Stage Mono.

**New in 0.4:** the background behind the person blurred or replaced, coloured frames, only the webcam, and face filters.

**New in 0.3:** one stream to as many as four destinations at once.

**Goal of 0.2:** Screen Studio-style effects, applied live, on this Mac, without scenes, timelines or editing afterwards.

| Priority | What | State |
|---|---|---|
| P0 | Streaming, webcam, reconnecting | Done against local servers |
| P1 | Smart zoom: clicks, cursor, code, hold the view | Done. Following the text cursor is not checked in real editors |
| P2 | Drawn cursor, click rings, spotlight, shortcut overlay, webcam styling, backgrounds, six layouts | Done |
| P3 | Privacy shortcut and message, protected apps, safe handling of a lost source | Done |
| P4 | Recording with or without a stream, cursor and zoom data, markers | Done. No separate tracks |
| P5 | Webcam moves out of the way | Done |
| P5 | Face filters: smoother skin, light, clearer eyes, five colour looks | Done with drawn faces. Not judged on a real one |
| P5 | Camera modes: Portrait, Bokeh, Studio, Stage, Stage Mono | Done with a made-up person. Not judged on a real one |
| P5 | Webcam background, frames, only the webcam | Done with a made-up person. Not judged on a real face |
| P5 | Privacy delay of 3 to 5 seconds | Built, **experimental**, off by default. Tested with local servers only |
| P5 | Several destinations at once | Done against local servers |
| P5 | Recognising secrets on screen | **Not built** |

Not planned: timeline or editor, scenes, accounts, cloud, analytics, subscriptions.

## Checked

Automatically, on the current code:

- **134 unit tests:** zoom and layout maths, coordinates at the edges, shortcut rules, stream states, several destinations, settings, lost devices,
  privacy and its delay, protected apps, recording rules
- **35 streams and recordings on this Mac,** measured from the received video:
  - 30.00 and 60.00 frames a second, constant bitrate, keyframes, sound within 40 ms of the picture
  - A click zooms to 1.6 times in the stream and in the recording. Both hold the same encoded pictures
  - The view never shows an empty edge, and never jumps between two pictures
  - Privacy mode during a zoom, with every overlay on: only the privacy screen, and nothing in the data file
  - The same with a GPU that answers up to 90 ms late: full frame rate, and no picture of the screen after privacy mode is on
  - The connection dies while recording: the recording is complete
  - Privacy delay of 4 seconds: when privacy mode came on, the newest picture that had been sent was 4.03 seconds old. A click two
    seconds before is in the recording and never in the stream
  - The discarded seconds are the privacy card and silence. Pictures stay 33 to 34 ms apart and packets of sound 21 to 22 ms,
    into it, through it and out of it. Sound against picture is the same before and after, within 1 ms
  - Privacy mode before anything was sent, twice in a row, and while the discarded seconds are still being replaced
  - The connection dies with the delay on: nothing of what was held is sent later
  - Three servers at once, and one dies: the other two get all 597 pictures without a gap, the very same ones, and the third comes back
    by itself
  - Two servers, and one can't be reached, or reads nothing for five seconds: the other loses nothing
  - Two servers with the delay on, and one comes back during privacy mode: neither gets a picture from the 3 seconds before it
  - A drawn person in front of stripes: the person stays the same, the stripes lose their contrast (254 as they are, 135 with the light
    blur, 1 with the strong one), and no picture shows them sharp once they are hidden
  - Vision itself, on a webcam picture without a person: all of it is blurred from the first picture on
  - Camera modes with the drawn person: the person stays the same, and no picture shows the real background, not between two modes and not
    after them. In Bokeh a small lamp becomes an even disc in its own colour. Without a person, all of the picture is out of focus
  - Only the webcam: no picture of the screen, not even when the webcam is turned off or privacy mode hides it
  - Face filters on a drawn face, in light and dark skin and with a tilted head: the marks lose half or more of their contrast, the skin
    keeps its colour and gets 8 to 16% brighter at most, mouth, nostrils, brows and pupils stay, and the room behind doesn't change.
    Without a face nothing changes
- **The release build:** the same 33 also pass with the program inside `build/BloodCast.app`
- **Protected apps, on the real display:** the test window is in 92 of 240 pictures without protection, and in none of 239 with it

Once, with scripts that aren't in the project, for the privacy delay:

- 30 starts, six at a time, most of them while recording, with privacy mode at awkward moments: none locked up
- A connection of 2 Mbps for a stream of 3 Mbps: pictures are skipped, and what arrives still decodes
- 1080p30 with a recording: 48 MB instead of 28 MB, and 13.8% instead of 13.3% of a core
- With the discard taken out of the program, the `delay` and `delay-sound` tests fail, as they should

By hand in the app, streaming to this Mac:

- Zoom over the real display in preview and stream. The webcam isn't magnified
- All layouts, backgrounds, cursor styles and menus; vertical video; recording started while live and going on after the stream
- A closed window is replaced by the privacy screen, never by the whole display
- Privacy delay of 4 seconds, chosen in Settings: viewers got the privacy screen for 6.4 seconds, the 4 that were discarded and the
  2.4 of privacy mode
- From 0.1: destinations, Keychain, reconnecting, menu bar item, floating controls, the Mac's own sound, refusal of an untrusted
  RTMPS certificate

Five minutes of streaming and recording at once, with every effect and random clicks: all 8,998 pictures are in the recording, none
was dropped, the longest gap is 33 ms, and memory stayed between 205 and 209 MB. The Mac was fairly quiet.

An earlier run, while Chrome kept the GPU 70–100% busy for the first half, lost 824 of 8,981 pictures, all in that half. It led to
the second fix below. That much load hasn't been repeated since; the test with a late GPU stands in for it.

## Found and fixed while testing

- **Settings that did nothing without saying so.** The camera, the microphone and the shortcut overlay looked switched on while macOS
  was still blocking them. They now stay off until they really work, say what is missing and lead to the right place in System Settings.
  The same went for Code mode without Accessibility, blurring the background without a camera, a cancelled picture, the last switch of
  privacy mode, and global shortcuts that another app has
- **Messages were hidden behind the open menu** that caused them. Now they are in front
- A camera that starts but sends no picture within eight seconds is turned off, with a reason
- **Windows and apps on other desktops were missing from the list,** full screen ones included. Now every window with a title and
  every open app is there. Ten of ten captures of such windows had their picture from the first frame
- **The app could freeze** when a stream started during a recording. macOS's encoder service and the app waited for each other.
  Before the fix a group of six sessions locked up entirely, afterwards 42 of 42 ran.
- A busy GPU held up the whole engine. It no longer waits for the GPU.
- **X never accepted a stream.** It ignores one whose key it is told only after the request for a channel, and the key came second.
  Now it comes first. A server that takes the connection but not the stream also gets its own message, which leads to the stream key

## Not checked yet

- **YouTube and Twitch.** Nothing was sent to either, because that could have been public. X has accepted a real stream over RTMPS, but
  what arrived there wasn't measured. X with a keyframe every 2 seconds, which it gets together with other services, wasn't tried
- **Whether the face filters look good on a real face,** with a beard, glasses, strong make-up or poor light
- **How the camera modes look on a real person** in a real room
- **How clean the outline is around a real person,** with hair, glasses, headphones or poor light. macOS doesn't take a drawing for a
  person, so the tests bring their own outline
- **A real webcam on a stream.** One was turned on and shown in the preview, nothing more. A real microphone, and unplugging either
- **Going live to several destinations from the window.** The list, the choice and the upload hint were clicked through; the streams
  themselves were started from the command line
- **Any shortcut pressed on a real keyboard:** privacy, hold, marker, and the shortcut overlay with its Input Monitoring permission.
  Only made-up events were used
- Code mode in VS Code, Xcode or a terminal
- Several displays, unplugging one, changing the resolution
- An M1 MacBook Air, macOS 15 and 26, streams longer than five minutes
- Whether real services accept that a connection stays empty for the first 3 to 5 seconds
- A notarized build. One signed for development passes the same streaming tests

## Known limits

- A shared window keeps showing while you are on another desktop. A shared app doesn't: macOS only draws it on the desktop in front,
  so viewers see black until you switch to it. The app says so when you pick one
- The list can include a window that is hidden or minimised, with an empty picture
- Portrait, Bokeh and Studio are for looks. Large things in the room can still be made out; Strong blur, Stage or a replaced background hide it
- What was sent can't be called back. Privacy mode stops the next picture, not the ones before it. With the privacy delay on it also
  stops the seconds that are still held, but nothing older
- With the delay on, a recording still has the seconds that privacy mode kept from viewers
- Several destinations get the same picture at the same bitrate, the lowest that any of them takes
- With the delay on, stopping cuts off the last 3 to 5 seconds for viewers, and after a lost connection they wait that much longer
- The app says LIVE as soon as it is connected. With the delay on, viewers get the first picture 3 to 5 seconds later
- The delay discards only for privacy mode. Protecting an app or a lost source hides the next pictures, not those already held
- BloodCast can't tell a private browser window from a normal one. Protect the whole browser, or share a single window
- Protected apps apply to shared displays. Sharing a protected app itself is refused
- Reduced effects come back with the next stream or recording, not earlier
- VLC and other players built on ffmpeg play the sound of recordings 44 ms late. QuickTime is right
- For a second or two after a webcam background is chosen, all of the webcam picture is blurred while macOS loads its model
- ⌃⌥C works while a stream or recording is on, like the shortcuts for holding the view and markers
- Closing the window and Cmd+Q do the same: both quit, and ask first while live or recording
- Dictation tools can't fill in the text fields
