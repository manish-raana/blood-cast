# Building a Mac app in Blood 0.0.23: what we ran into

Each of these was seen in practice while building BloodCast. The workaround is the smallest one that worked.

| Limitation | What BloodCast does |
|---|---|
| No screen, camera or sound capture, no video encoding | Native library, see [ARCHITECTURE.md](../ARCHITECTURE.md) |
| `pkg/tls` and `std/crypto` are described as unaudited | RTMPS uses Apple's Network framework, through HaishinKit |
| No menu bar items | `NSStatusItem` in the native library |
| No password field | The field holds only bullets. The typed key is kept beside it (`Form` in `app/app.blood`) |
| Text fields accept no text from accessibility tools: setting a value reports success and does nothing | None. VoiceOver users can type, but dictation tools that set the value can't fill the form |
| Clicks in the title bar area never reach the app's own buttons | The native library lets them through for this one window (`Host.swift`) |
| Closing the window and Cmd+Q can't be told apart | Both quit. While live, both ask first and offer to hide the window |
| Only the left mouse button is delivered | No context menus |
| Transparent colours are blended in linear light, so white at 8% looks much brighter than in other apps | `glow()` in `app/theme.blood` computes the colour that looks right |
| `on_click` on a container hides everything inside from accessibility | Panels use `blocks_input` and a separate, labelled close button |
| Foreign functions can only be called through symbols named in the package manifest | All 41 calls are declared once, in `app/native.blood` |
| Test programs are built in a cache folder and can't find a bundled library. Tests without effects even lose the environment variable that would fix it | `scripts/test.sh` sets `DYLD_LIBRARY_PATH` and runs those tests in Blood's VM |
| A window that redraws keeps about 70 MB of extra graphics memory | Nothing is redrawn while nothing changes: about 60 MB instead of 134 MB when idle |
| A closure that captures something can't be stored in a variable, only passed on | Menus are written as functions |
| Pre-alpha: releases may break existing code | The toolchain is pinned in `workspace.blood` |

## Blood inside a Swift library

The zoom has to be worked out for each picture, on the thread that draws. Blood can do that without the app around it:

- `blood build motion --emit staticlib --emit-header …` turns a package into a C library. `@export` functions take
  structs, numbers and slices.
- `--rt-prefix motion` renames Blood's runtime. Without it, the runtime in the library and the one in the app would clash.
- The code there allocates nothing, so nothing has to be freed on the Swift side. All state is in one struct.
- `scripts/native.sh` builds it. Swift's build tool doesn't notice a changed static library, so the script touches a source file.

## macOS behaviour worth knowing

- When two programs ask ScreenCaptureKit for its list at the same moment, one can be told that permission is missing, or
  get no answer at all. `ScreenCapture.swift` waits three seconds at most and asks again.
- VideoToolbox can lock up for good when a second picture arrives while it sets up the first one's format, or right after a
  change of bitrate: its service and the app then wait for each other. `Engine.swift` lets such a picture through alone. With the
  privacy delay there is a second encoder; its first picture goes through before the other one gets any.
- Two encoders with the same settings are interchangeable in the middle of a stream, as long as each one takes over with a keyframe.
- Players built on ffmpeg, such as VLC, play the sound of MP4 files from AVAssetWriter 44 ms late. QuickTime and other
  apps by Apple have it right. Eight ways of writing the file made no useful difference.
- A picture's drawing time is mostly waiting while another app keeps the GPU busy. The engine therefore doesn't wait for it.

- An ad hoc signature can't be combined with the hardened runtime when the app brings its own library: the two
  have no common team. `scripts/bundle.sh` turns the hardened runtime on only with a real certificate.
- An ad hoc signature changes with every build, so macOS asks again for screen recording and Keychain access.
- ScreenCaptureKit reports a minimised, a hidden and a closed-but-kept window in the same way: frames are just
  "suspended". BloodCast says "hidden or closed" and carries on when the window returns.

## HaishinKit 2.3.3

- Given the stream name up front (`fcPublishName`), it waits for replies that many servers never send.
  `Publisher.swift` sends those two requests itself, without waiting.
- After the server has gone, closing waits for a reply that can't come, so `Publisher.swift` doesn't wait for it.
