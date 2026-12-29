# Architecture

**Blood decides, Swift moves media.** Every choice, such as what to share, where to zoom, when to retry and what to hide,
is made in Blood. The Swift library captures, draws, encodes, records and sends, and reports what happened.

```
core/    Blood  the rules, without a window or a Mac: stream states, retries, settings, effects, checks
motion/  Blood  the director: zoom, cursor, layout and overlay positions for every single picture
app/     Blood  the app: state, windows, settings, Keychain, commands
native/  Swift  capture, GPU drawing, encoding, recording, RTMP, menu bar item
```

## Who does what

| Part | Language | Where |
|---|---|---|
| Windows, panels, menus, preview and all controls | Blood | `app/view.blood`, `app/panels.blood`, `app/effects.blood`, `app/theme.blood` |
| App state and every reaction to an event | Blood | `app/app.blood` |
| Smart zoom, cursor smoothing, focus, webcam moves, layouts | Blood | `motion/director.blood`, `motion/layout.blood`, `motion/math.blood` |
| Which key combinations may be shown | Blood | `motion/shortcut.blood` |
| Each connection's lifecycle, reconnecting, giving up | Blood | `core/stream.blood` |
| Several destinations as one broadcast | Blood | `core/broadcast.blood` |
| Connection health and statistics shown | Blood | `core/health.blood`, `core/format.blood` |
| Destinations, settings, effects, checks | Blood | `core/destination.blood`, `core/settings.blood`, `core/effects.blood` |
| Stream keys in the Keychain | Blood | `app/store.blood`, with Blood's `ui.desktop.CredentialHost` |
| Global shortcuts, floating controls | Blood | `app/window.blood` |
| Screen, window, app and sound capture | Swift | `ScreenCapture.swift`, `Sources.swift`: ScreenCaptureKit |
| Pointer, clicks, text cursor position | Swift | `Pointer.swift`: AppKit, Accessibility |
| Key events for the shortcut overlay | Swift | `Shortcuts.swift`: a listen-only event tap |
| Webcam and microphone | Swift | `Camera.swift`, `Sound.swift`: AVFoundation, Core Audio |
| Telling the person from their background | Swift | `Cutout.swift`: Vision, on this Mac |
| Finding faces for the face filters | Swift | `Face.swift`: Vision, on this Mac |
| Drawing | Swift, Metal | `Compositor.swift`, `Shaders.swift` |
| H.264 and AAC encoding | Swift | `VideoEncoder.swift`, `Sound.swift`: VideoToolbox, Audio Toolbox |
| Recording and its data file | Swift | `Recorder.swift`: AVAssetWriter, without encoding again |
| Holding packets back for the privacy delay | Swift | `DelayLine.swift` |
| Which packets each destination gets | Swift | `Outlet.swift` |
| RTMP and RTMPS | Swift | `Publisher.swift`: HaishinKit 2.3.3 |
| Menu bar item, clicks in the title bar | Swift | `Host.swift` |

About 4,450 lines are Blood and 3,500 are Swift, without tests.

Why Swift at all: Blood 0.0.23 has no capture, no encoders, no menu bar items and no audited TLS. Keychain access did not
need it, because Blood has that. [docs/BLOOD.md](docs/BLOOD.md) lists every gap and its workaround.

## The two boundaries

**App to media library.** `native/Sources/CBloodCast/include/bloodcast_media.h` is the whole interface: 42 C functions, and
structs for settings and measurements. Blood declares them once, as the service `Native` in `app/native.blood`.

- Calls return at once. Slow work runs on native queues.
- When something changes, Swift writes to a pipe. Blood's event loop wakes, reads a snapshot and turns it into a message.
- Raw pictures never enter Blood. It passes the address of a pixel buffer straight to its Metal renderer.

**Media library to director.** `motion/` is compiled into a C static library and linked into the Swift one. Swift calls
`motion_direct` once for each picture: pointer, clicks and time go in, the position of everything comes out. It takes plain
numbers, keeps its state in a struct that Swift owns, and does nothing else, so it can't block or fail. The app uses the same
package to draw the layout icons.

## One turn of the app

```
event ──> step(app, message) ──> app.todo ──> carry_out()
                 │                                │
                 └── new state ── draw()          └── Native, Keychain, settings file
```

`step` changes only the state and lists what should happen outside in `todo`. That is why the tests in
`app/app_tests.blood` can check unplugged devices, privacy mode and shutdown without a window.

## From screen to viewer

A timer at the stream's frame rate runs these steps. A still screen therefore still gives a steady stream.

1. **Capture.** ScreenCaptureKit delivers frames in detail that suits the zoom. BloodCast and protected apps are not in them.
2. **Direct.** Blood works out zoom, cursor, webcam, layout and overlay positions from the pointer and the time.
3. **Draw,** in one pass on the GPU: background, screen, spotlight, click rings, cursor, webcam, shortcut.
4. **Privacy.** Before the drawing starts, privacy mode takes the screen, webcam and shortcut out of the list and puts the
   privacy screen in. It comes last, so no effect can undo it.
5. **Preview and encode** the same finished picture. If nothing has to be drawn, the captured buffer is used without a copy.
6. **Distribute.** One encoder feeds every destination and the recording. Each destination begins with a keyframe; joining or
   leaving never restarts the encoder.

Pictures stay on the GPU from capture to encoder. The engine doesn't wait for the GPU: up to about an eighth of a second of
pictures may be in the works while another app keeps it busy. They are always sent in order. When something must
vanish, because of privacy mode, a protected app or a lost source, the unfinished ones are thrown away.

If the network can't keep up, pictures are skipped before encoding, so the delay doesn't grow. While recording, or with several
destinations, only the slow connection skips to a later keyframe. The recording and the others keep everything.

## The person in front of the webcam

When the background is blurred or replaced, each webcam picture goes to Vision first and is drawn together with its own outline, never
with an older one. The outline is quick and coarse for a small webcam picture, finer for a large one, and quick again on a Mac that
can't keep up. Without an outline the whole webcam picture is blurred, and reduced effects under load never take the blur away.

The camera modes are settings for the same parts: what is behind the person, how dark it is, the light on the face and the colour look.
`look.blood` puts them together. For Portrait, Bokeh and Studio the background is blurred in the shape of a lens: each point becomes an
even disc. A camera cuts lights off at white, so near-white points count for more, or they would fade away instead of glowing. The
person is left out of the blur, so they leave no halo. A mode hides the chosen background but doesn't forget it.

"Only my camera" keeps the screen's place in the layout, but doesn't draw it. If the webcam goes away or privacy mode hides it, viewers
get the privacy screen, not the screen that was behind it.

## Face filters

Vision says where up to three faces are, with their eyes, brows and mouth. It doesn't say whose, and nothing is kept. It looks at every
webcam picture while a face moves and at every third while it is still. The picture doesn't wait for the answer.

What counts as skin is measured on each face's own cheeks and nose, so the same rules fit light and dark skin. A small copy of the
picture is blurred up to its edges, and only faint differences from it are taken out: marks go, features stay. Light is added in
proportion. The rest of the picture is left alone, except by the colour looks. Without a face nothing changes.

## Several destinations

A `Broadcast` holds one `Stream` for each destination, up to four, and each has its own slot in the media library. They share
the picture, encoder and privacy delay, and nothing after that. The broadcast is live while any of them is, and over when all have ended or
been given up. One that failed can be tried again while the others are live.

The bitrate and keyframe interval are the lowest that any of the services takes, and stay the same until Stop.

## Smart zoom

All of it is in `motion/director.blood`, and all times are real time, not frame counts.

| Mode | What it follows |
|---|---|
| Clicks | Zooms to a click and holds. A click in view keeps the zoom, one near the edge or outside moves the view |
| Cursor | The view moves when the pointer leaves the middle zone |
| Code | The text cursor, where an app reports it to Accessibility; otherwise clicks |

- After 2.5 seconds without activity it returns. Moves ease in and out and can be redirected midway without a jolt.
- Scrolling and typing keep the framing. A drag takes the view along, so its end is visible.
- To know that someone types, the app reads a counter of key presses from macOS, never which keys they were.
- The view is clamped to the screen, so nothing empty appears at an edge.
- ⌃⌥L holds the view exactly where it is.

## The privacy delay (experimental)

Off by default. With 3, 4 or 5 seconds, `DelayLine.swift` holds the stream's compressed packets that long before they go to the
connection. Raw pictures aren't held: at 9 Mbps, five seconds of packets are about 6 MB. With the
second encoder and everything else, the process took 48 MB instead of 28 MB in a 1080p30 test. The preview isn't delayed.

Blood decides when to discard: when privacy mode turns on, and when it is told to hide more while it is on (`Privacy.hides_more`).
Always after everything is covered, so nothing uncovered can follow. Then, in `DelayLine.discard`:

1. Every held packet is thrown away. When the call returns, none of them can leave any more.
2. Pictures that were still in the encoder carry an older mark and aren't let in. The encoder's next picture is a keyframe.
3. The discarded time is filled on the same beat: the privacy card from a second encoder, beginning with a keyframe, and one packet
   of silent AAC again and again. Time stamps go on without a gap.

The fill is always the card and silence, whatever privacy mode is set to hide. The second encoder gets its first picture before the
main one starts, and nothing else is encoded meanwhile, because of the lock-up described in [docs/BLOOD.md](docs/BLOOD.md). If it
can't start, the stream doesn't start either.

| What happens to the held seconds | |
|---|---|
| Stop, or quitting | Discarded at once. Stop means that nothing more goes out |
| The last connection is lost | Discarded. The next connection begins with an empty delay, so viewers wait those seconds again |
| One of several is lost | Nothing changes for the others. When it is back, it joins what leaves the delay then |
| A recording runs | It isn't delayed, stays on this Mac, and keeps the seconds that viewers never got |
| The network is too slow | Pictures are skipped up to a later keyframe when they leave, not before encoding |

The delay can't be changed while streaming. For the first seconds of each connection nothing is sent, so a server gets that much
longer before hanging up stops counting as a refusal.

## If the Mac can't keep up

When more than a tenth of the pictures are late for three seconds in a row, blur, shadows, click rings and the highlight are
left out until the next stream or recording. Zoom, privacy mode and protected apps are never reduced.

## Privacy rules

- The stream keys are read from the Keychain at Start and held in memory only while a stream is on.
- A lost or hidden source shows the privacy screen. There is no code path that picks another source.
- **Protected apps** are left out by macOS itself: with at least one, a display is captured through a list of the apps that
  *may* be seen, so an app that opens later isn't in it until BloodCast has checked it. Until a changed list is in force, viewers
  see the privacy screen.
- **The shortcut overlay** never sees text. Only presses with ⌘ or ⌃, and Escape alone, pass the rule in
  `motion/shortcut.blood`; everything else is dropped inside the event callback. It stops while macOS reports secure input.
  Nothing is stored.
- For the **Code** mode only the position of the text cursor is requested, never the text.
- Permissions are asked only when you turn something on.

What it can't do: recall what was already sent (the privacy delay only adds a few seconds in which it isn't sent yet), recognise
secrets in a shared window, or tell a private browser window from a normal one. See [PROGRESS.md](PROGRESS.md).

## Stream states

Each destination goes through these by itself.

```
Idle ─start─> Connecting ──> Live ──connection lost──> Waiting ──> Reconnecting ──> Live
                  │                                        ▲             │
                  └── can't connect ──> Failed <── 10 tries, or turned away ──┘
```

- Pauses between tries grow up to 30 seconds. After 20 steady seconds the count starts again.
- A server that ends the stream within 6 seconds has refused it, usually because of the key. That isn't retried.
- A server that connects but doesn't answer the request to publish within 5 seconds has ignored the stream. X does this with a key it
  doesn't know, so the message points at the key.
- The key is named (`releaseStream`, `FCPublish`) before the channel is asked for (`createStream`). X ignores the stream otherwise.
- Stop works in every state. A recording goes on without the stream unless it was started with it.
