<p align="center">
  <img src="docs/images/banner.png" alt="BloodCast. Go live from your Mac. The camera work is done for you." width="100%">
</p>

BloodCast is a small, native Mac app for livestreaming your screen. When you click, viewers glide in on what you're doing, and back
out when you're done. It happens live, while you stream. Your own screen stays as it is.

Choose what to share, press **Start Streaming**, and it goes to X, YouTube, Twitch or any RTMP server,
or to several of them at once. Or just record it to your Mac.

**macOS 15 or later · Apple silicon · MIT license · written in [Blood](https://blood-lang.org/) and Swift**

![A code editor and a tea timer. The view zooms in on a line of code as it is clicked, then on the Start button.](docs/images/zoom.gif)

*Recorded with BloodCast. The window is a demo and its two clicks are scripted. The zoom, cursor and background are the app's own.*

> [!NOTE]
> **This is an early version, 0.5.0.** It has been tested with servers on the same Mac and has streamed to X, but not
> yet to a real YouTube or Twitch account. [PROGRESS.md](PROGRESS.md) lists what has been checked and what hasn't.

## What it does

**Directs the picture.** Smart zoom follows your clicks, your cursor, or the line you're typing. Press ⌃⌥L to hold the view still.

**Makes it look good.** Choose a background, a smooth or larger cursor, click rings or a spotlight. Six layouts go from full screen to
vertical video, and you can switch between most of them while live.

**Brings you in.** Your webcam can be a circle or a rounded frame, anywhere you drag it. It can move aside when you work underneath it.
Blur what is behind you or replace it with a colour or your own picture, and add a coloured frame. Switch to **only your camera** and
back while live with ⌃⌥C.

**Has camera modes.** Portrait softens what is behind you as a camera lens would, and Bokeh turns lights there into round discs. Studio
darkens the background and lights your face. Stage puts you in front of black, in colour or in black and white.

**Flatters your face.** Face filters even out the skin, add some light and clear up the eyes, as lightly or strongly as you like. Five
colour looks go from warm to black and white. They go by your own skin colour and never change the shape of your face.

**Shows your shortcuts.** Presses like ⌘C can appear on screen. The overlay leaves out everything you simply type.

**Records too.** Save an MP4 or MOV while you stream, or without streaming at all.

**Goes to several places at once.** Tick up to four destinations and start them all with one button. If one connection drops, the
others carry on while it reconnects.

**Keeps going.** It reconnects by itself, and shows real numbers: time, bitrate, health and dropped frames.

<p align="center">
  <img src="docs/images/effects.png" alt="The BloodCast window with the Effects menu open: smart zoom, cursor, clicks, shortcuts, layout and background" width="640">
</p>

## Made for sharing a screen safely

<img src="docs/images/privacy.png" alt="Privacy mode while live: the preview shows only the words Be right back" width="380" align="right" hspace="16">

- **Privacy mode.** Press ⌃⌥P in any app, and viewers see only your message. By default the sound goes quiet too.
- **Protected apps.** Pick apps that never appear when you share a display.
- **No surprises.** If the window you share closes, viewers see your message, never the rest of your screen.
- **Privacy delay.** Experimental and off by default. It sends the stream 3 to 5 seconds late, so privacy mode can also discard what
  hasn't gone out yet.
- **Your room stays yours.** You are told apart from your background on this Mac, by macOS itself. While that isn't possible, all of your
  camera picture is blurred. To hide a room, use the strong blur, Stage or a replaced background. Portrait, Bokeh and Studio are for
  looks, and large things behind you can still be made out.
- **Your key stays yours.** Stream keys are kept in the macOS Keychain, never in a settings file or a log.

No account, no cloud, no tracking. BloodCast connects only to the servers you enter.

It can't spot passwords or other secrets for you, and nothing can call back what viewers have already received.

<br clear="right">

## Install

There is no ready-made download yet, so you build it yourself. You need Xcode and Blood 0.0.23;
[BUILD.md](BUILD.md) has the details. In the project folder, run:

```sh
scripts/bundle.sh
```

```sh
open build/BloodCast.app
```

## Go live

1. **Choose a screen,** a window or an app. macOS asks for screen recording permission the first time, and may want you to reopen
   BloodCast.
2. **Add a destination.** Pick the service, press **Find My Key**, and paste the server URL and stream key.
3. Press **Start Streaming.**

**Streaming to several places?** Add each one, then tick them in the destination list. Everyone gets the same picture, at the bitrate
the most limited service takes. Each destination needs its own share of your upload: X, YouTube and Twitch together at 1080p30 need
about 18 Mbps. Check that the services allow streaming elsewhere at the same time. Some accounts and contracts don't.

**On X there is one more step.** LIVE in BloodCast means that X is receiving your video. Your followers may not see it until you press
**Go Live** in X Live Studio.

Use an `rtmps://` address when the service offers one. Plain `rtmp://` sends your key and video unencrypted.

**Want to try it without going live?** Install `ffmpeg` and run `scripts/test-server.sh`. It gives you a server URL and key that never
leave your Mac.

## Light on your Mac

Measured on an M5 Pro, sharing a display at 1080p30 with zoom, background, drawn cursor and a test webcam on. CPU is the share of one core.

| | CPU | Memory |
|---|---|---|
| Open, nothing shared | 0.3% | 59 MB |
| Preview | 7% | 243 MB |
| Streaming, with preview | 11% | 259 MB |

More destinations cost upload speed, not work for your Mac: the picture is encoded once. Without a window, three took the same CPU
and memory as one.

The app is 4.6 MB. An M1 MacBook Air hasn't been measured yet.

<details>
<summary>What each effect costs</summary>

<br>

Each part on its own, without a window, drawing a test picture at 30 frames a second:

| | Drawing a picture | CPU | Memory |
|---|---|---|---|
| Nothing to draw | 0 ms | 4.5% | 71 MB |
| Zoom | 1.2 ms | 5.2% | 146 MB |
| Drawn cursor with highlight | 1.1 ms | 6.0% | 147 MB |
| Webcam | 1.2 ms | 5.7% | 149 MB |
| Blurred background | 1.8 ms | 6.2% | 202 MB |
| Everything | 2.2 ms | 6.5% | 205 MB |
| Everything, 720p60 | 1.5 ms | 9.7% | 203 MB |

Blurring or replacing the background behind you comes on top. In a separate measurement, a webcam in the corner went from 7.7% to 11.1%
of a core, and one that fills the picture from 12% to 35%, because it needs a finer outline. The Neural Engine's work isn't in these numbers.

The camera modes cost about as much as the strong blur. Portrait and Bokeh take 3 to 4 ms longer to draw when the webcam fills the picture.

Face filters add another 6 to 9% of a core while you sit still, and up to about 25% while you move. The colour looks cost nothing that
could be measured.

Encoding a picture takes 3 to 5 ms, in a macOS process that these numbers don't include. When another app keeps the GPU very busy,
everything takes longer and pictures can be lost.

</details>

## How it's built

**Blood decides, Swift moves media.** What to share, where to zoom, when to reconnect and what to hide is all decided in
[Blood](https://blood-lang.org/), and so is the whole interface. A Swift library does what Blood can't do yet: capture, drawing on the
GPU, encoding, recording and sending.

| Folder | Language | What's inside |
|---|---|---|
| `app/` | Blood | the window, settings and commands |
| `core/` | Blood | the rules: stream states, retries, checks |
| `motion/` | Blood | the director, which places everything in every single picture |
| `native/` | Swift | the media engine |

- [ARCHITECTURE.md](ARCHITECTURE.md): how the parts fit together, and why
- [docs/BLOOD.md](docs/BLOOD.md): what we learned from building a Mac app in Blood
- [docs/PLATFORMS.md](docs/PLATFORMS.md): what each service gets
- [docs/METADATA.md](docs/METADATA.md): the cursor and zoom data that can be saved with a recording

## Contributing

Bug reports and pull requests are welcome. Before you send a change, run the tests:

```sh
scripts/test.sh
```

They need `ffmpeg`, stream only to your own Mac, and measure what arrives. `scripts/test.sh fast` skips the streams.

The most useful help right now is trying what we couldn't: a real stream on X, YouTube or Twitch, different webcams and microphones,
the keyboard shortcuts, several displays, and older Macs. Please never put a stream key in an issue or a screenshot.

## License

BloodCast is under the [MIT License](LICENSE). Notices for the software it includes are in [THIRD_PARTY.md](THIRD_PARTY.md).
