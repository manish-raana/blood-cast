# What each service gets

All streams are H.264 High, constant bitrate, with AAC-LC stereo at 48 kHz and 128 Kbps. The numbers live in
[`core/quality.blood`](../core/quality.blood).

| | 1080p30 | 720p60 | 720p30 | Keyframe |
|---|---|---|---|---|
| X | 9000 Kbps | 6000 | 4000 | 3 s |
| YouTube, Custom | 9000 | 6000 | 4000 | 2 s |
| Twitch | 6000 | 4500 | 3000 | 2 s |

## Several at once

The picture is encoded once and sent to every destination, up to four. So all of them get the lowest bitrate and the shortest time
between keyframes of the services that are ticked: with Twitch among them, 6000 Kbps and 2 seconds at 1080p30. The upload has to carry it
once for each. Whether X is happy with a keyframe every 2 seconds instead of 3 hasn't been tried.

Services have their own rules about streaming elsewhere at the same time, and some accounts have contracts that forbid it. BloodCast
can't know them.

## Where the numbers come from

- **YouTube**, first-hand: [Choose live encoder settings](https://support.google.com/youtube/answer/2853702?hl=en).
  For H.264 it recommends 14 Mbps for 1080p30 (at least 5) and 8 Mbps for 720p (at least 3), constant bitrate,
  a keyframe every 2 seconds (at most 4) and RTMPS. BloodCast stays between the minimum and the recommendation,
  so an ordinary home connection can keep up.
- **X**, second-hand: X's own help pages could not be read by our tools, so the numbers come from the BloodCast
  specification and from
  [Restream's table](https://support.restream.io/en/articles/73108-best-settings-for-streaming-software), which
  agree: 9000 Kbps recommended, 12000 at most, a keyframe every 3 seconds, and 60 frames only at 720p.
- **Twitch**, second-hand: the same Restream table (6000 Kbps at most, a keyframe every 2 seconds) and
  [Castr](https://castr.com/blog/twitch-recommended-bitrate/) for 720p.

Check the second-hand numbers against X's and Twitch's own pages before a release.

## Sending video is not always being live

- **X** receives the video first. Viewers may see nothing until you press **Go Live** in X Live Studio.
  BloodCast says so when an X stream starts. Its LIVE sign means that the video is arriving at the server.
- **YouTube** may start the broadcast by itself or wait for you, depending on your settings in YouTube Studio.
- **Twitch** is public as soon as the video arrives.

BloodCast never signs in to these services, so it can't tell which of these is the case.

## Status

X has accepted a real stream. None has been sent to a real YouTube or Twitch account yet. Everything else was tested against RTMP servers on
the same Mac. The suggested server addresses and the **Find My Key** links have not been tried with an account.
