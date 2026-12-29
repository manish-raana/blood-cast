# Building BloodCast

## You need

- A Mac with Apple silicon, macOS 15 or later
- Xcode with its command line tools. Only Xcode 27.3 with Swift 6.4 has been tried
- Blood **0.0.23**, from <https://blood-lang.org/>. The version is pinned in `workspace.blood`
- `ffmpeg` for the streaming tests only: `brew install ffmpeg`

HaishinKit is pinned to 2.3.3, and `native/Package.resolved` pins what it needs. The first build downloads them.

## Build

| Command | Result |
|---|---|
| `scripts/bundle.sh` | `build/BloodCast.app`, release |
| `scripts/bundle.sh --debug` | the same, unoptimized Blood code |
| `scripts/make-dmg.sh` | `build/BloodCast-0.5.0.dmg` from that app |
| `scripts/build-dev.sh` | `build/bloodcast-dev`, the plain program, for tests |
| `swift scripts/make-icon.swift` | redraws the app icon |

Without a certificate, the app gets an ad hoc signature that changes with every build. macOS then asks again for screen
recording, camera, microphone and Keychain access. To avoid that, sign with your own certificate:

```sh
SIGN_IDENTITY="Apple Development: Your Name (TEAMID)" scripts/bundle.sh
```

If two certificates have the same name, use the fingerprint that `security find-identity -v -p codesigning` shows instead.

## Test

| Command | What it does |
|---|---|
| `scripts/test.sh fast` | lint and 134 unit tests |
| `scripts/test.sh` | those, plus 35 streams and recordings on this Mac |
| `scripts/e2e.py reconnect zoom` | only the named ones |
| `scripts/e2e.py protected` | records your own display while a cyan test window opens, with and without protection. Needs screen recording permission; the recordings are deleted |

The streaming tests send a test card with a flash and a beep every second, then measure what arrived: format, frame rate,
bitrate, keyframes, sound against picture, reconnecting, the privacy screen and the webcam's shape. The effects are measured on a
colour map in which every colour stands for one place on the screen. So the tests can read from the received video how far it is zoomed
in, and where.

The `delay` tests check the privacy delay. One records at the same time: the recording isn't delayed and has the same encoded
pictures, so it tells when each received picture was made.

The `backgrounds`, `nobody` and `only-camera` tests check that the room behind a person, or the screen behind a webcam that fills the
picture, is in none of the recorded pictures when it shouldn't be.

The `filters` tests draw a face with `scripts/face.swift`, in light and dark skin and tilted. macOS finds it like a real one, so they cover
the whole way from finding the face to the recorded picture. `faceless` checks that nothing changes without one.

The `several` tests stream to two or three servers at once. One of them dies and comes back, can't be reached, or stops reading, and
the others must not lose a single picture.

The `ignored` and `key-first` tests bring their own server with X's habits: it connects, but never accepts a stream with a key it doesn't
know, or with one that it was told too late.

To try the app by hand without going live anywhere:

```sh
scripts/test-server.sh
```

It prints the server URL and key to enter, and records what arrives to `build/received.flv`.

Open the app with `open`, as above, or from Finder. Started directly from a terminal, macOS asks whether the *terminal* may use the camera,
and some terminals can't even be asked. `open --env NAME=value build/BloodCast.app` passes one of these on:

These environment variables are for testing:

- `BLOODCAST_DATA=folder` keeps settings in another folder and keys under a separate Keychain name
- `BLOODCAST_TEST_CAMERA=1` adds a red and blue test camera, so no real one is needed. With `dark` it never sends a picture,
  and with `person` it shows a drawn figure with a known outline, because macOS only recognises real people.
  With the path of a picture it shows that picture
- `BLOODCAST_STATS=1` shows measurements over the preview: capture and output rate, drawing and encoding time, dropped pictures,
  memory and bitrate. Viewers don't see them
- `BLOODCAST_TEST_POINTER=0.2,0.3` acts as if someone clicked there every six seconds, without touching the real pointer
- `BLOODCAST_TEST_SLOW=60` makes every picture take 60 ms longer, to see effects being reduced
- `BLOODCAST_TEST_GPU=90` makes the GPU answer up to 90 ms late

## Release

Not done yet. It needs a paid Apple Developer account and a **Developer ID Application** certificate.

1. Save your notarization login once. It asks for an app-specific password and keeps it in the Keychain:

   ```sh
   xcrun notarytool store-credentials bloodcast --apple-id YOU --team-id TEAMID
   ```

2. Build and sign the app and the DMG. With a certificate the hardened runtime is turned on:

   ```sh
   export SIGN_IDENTITY="Developer ID Application: Your Name (TEAMID)"
   scripts/bundle.sh
   scripts/make-dmg.sh
   ```

3. Notarize and staple:

   ```sh
   xcrun notarytool submit build/BloodCast-0.5.0.dmg --keychain-profile bloodcast --wait
   xcrun stapler staple build/BloodCast-0.5.0.dmg
   spctl --assess --type open --context context:primary-signature -v build/BloodCast-0.5.0.dmg
   ```

Test the hardened build with camera, microphone and screen before you publish it. A build signed for development, with the same
hardened runtime, passes the streaming tests; camera, microphone and screen capture weren't part of them.

A DMG without notarization is blocked by macOS on other Macs. People can allow it under System Settings, Privacy &
Security, but don't ask them to.
