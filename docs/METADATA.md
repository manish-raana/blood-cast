# The data file beside a recording

Turn on **Save cursor and zoom data** in the recording options, and each recording gets a `.json` file with the same name. It
is off by default. It says where things were, so that an editor could redo or change the zoom later. No editor is known to
read it yet.

It never holds typed text, keys, shortcuts, clipboard contents, stream keys, app names or window titles. While privacy
mode hides the screen, or a recording has not begun, nothing about the pointer is written.

```json
{"format":"bloodcast-recording","version":1,
 "output":{"width":1920,"height":1080,"fps":30},
 "source":{"width":3024,"height":1964,"scale":2.0},
 "events":[
  {"t":0.0,"type":"cursor","x":0.5,"y":0.5},
  {"t":2.967,"type":"click","x":0.8,"y":0.3},
  {"t":3.0,"type":"zoom","scale":1.0412,"content":[-0.0217,-0.0061,1.0412,1.0412]}
 ]}
```

`t` is in seconds from the first picture of the recording, on the same clock as the video. An event is written only when
something changed; until the next one of its type, it still holds.

| Type | Values | Meaning |
|---|---|---|
| `cursor` | `x`, `y` | Pointer, 0 to 1 across the shared screen or window. Outside that range it was elsewhere |
| `click` | `x`, `y` | The left button went down there |
| `zoom` | `scale`, `content` | Magnification, and where the whole source lies in the screen's box |
| `screen` | `box` | The screen's box in the video |
| `camera` | `box`, or `null` | The webcam's box in the video, `null` when it isn't showing |
| `layout` | `name` | `full`, `floating`, `facecam`, `side`, `presenter` or `vertical` |
| `hidden` | `on` | Privacy mode began or ended |
| `marker` | | You pressed ⌃⌥M |

A box is `[x, y, width, height]`. `content` is measured in the screen's box, all other boxes in the whole video, 0 to 1 from the
top left. A place `x` of the source is therefore seen at `box.x + (content.x + x * content.width) * box.width`.

If BloodCast is forced to quit, the file ends without its last `]}` and lacks up to two seconds.
