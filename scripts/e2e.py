#!/usr/bin/env python3
"""Streams to throwaway RTMP servers on this Mac and measures what arrived. Needs ffmpeg.

    scripts/e2e.py [CASE ...]      all cases but `protected` by default, three at a time

Nothing leaves the machine: every server listens on 127.0.0.1.
"""
import array, contextlib, json, math, os, signal, socket, struct, subprocess, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.environ.get("BLOODCAST", os.path.join(ROOT, "build", "bloodcast-dev"))
KEY = "local-test-key"
DIR = tempfile.mkdtemp(prefix="bloodcast-e2e-")
SERVERS = []


def serve(port, out, key=KEY):
    p = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-y", "-listen", "1", "-f", "flv", "-i", f"rtmp://127.0.0.1:{port}/live/{key}", "-c", "copy", out], stderr=subprocess.PIPE, text=True)
    SERVERS.append(p)
    time.sleep(0.6)
    return p


def stream(port, *args):
    p = subprocess.Popen([APP, "stream", f"rtmp://127.0.0.1:{port}/live", *args], stdin=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env={**os.environ, "BLOODCAST_TEST_CAMERA": "1"})
    p.stdin.write(KEY + "\n")
    p.stdin.close()
    p.stdin = None
    return p


def streams(ports, *args):
    """One stream to several servers. Each has its own key."""
    p = subprocess.Popen([APP, "stream", ",".join(f"rtmp://127.0.0.1:{n}/live" for n in ports), *args], stdin=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env={**os.environ, "BLOODCAST_TEST_CAMERA": "1"})
    p.stdin.write("".join(f"{KEY}-{i + 1}\n" for i in range(len(ports))))
    p.stdin.close()
    p.stdin = None
    return p


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path], capture_output=True, text=True, check=True)
    d = json.loads(r.stdout)
    v = next(s for s in d["streams"] if s["codec_type"] == "video")
    a = next(s for s in d["streams"] if s["codec_type"] == "audio")
    return d["format"], v, a


def packets(path, kind="v"):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", kind, "-show_entries", "packet=pts_time,size,flags", "-of", "csv=p=0", path], capture_output=True, text=True, check=True)
    rows = [l.split(",") for l in r.stdout.split() if l]
    return [(float(t), int(n), "K" in f) for t, n, f in (r[:3] for r in rows)]


def flashes(path):
    """Times the lower half turns white."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-copyts", "-i", path, "-an", "-vf", "crop=iw:ih/4:0:ih*3/4,scale=16:16,format=gray", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True, check=True)
    lit = [sum(r.stdout[i:i + 256]) / 256 > 128 for i in range(0, len(r.stdout), 256)]
    times = [p[0] for p in packets(path)]
    return [times[i] for i in range(1, min(len(lit), len(times))) if lit[i] and not lit[i - 1]]


def beeps(path):
    """Times a tone starts after silence."""
    start = float(probe(path)[2]["start_time"])
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", "48000", "-f", "s16le", "-"], capture_output=True, check=True)
    s = array.array("h", r.stdout)
    out, quiet = [], 48000
    for i, x in enumerate(s):
        if abs(x) > 3000:
            if quiet > 4800: out.append(start + i / 48000)
            quiet = 0
        else: quiet += 1
    return out


class Check:
    def __init__(self, name): self.name, self.lines, self.ok = name, [], True
    def that(self, good, text):
        self.ok &= bool(good)
        self.lines.append(f"  {'ok  ' if good else 'FAIL'} {text}")


def media(c, port, quality, platform, w, h, fps, kbps, key):
    out = f"{DIR}/{c.name}.flv"
    server = serve(port, out)
    app = stream(port, "--seconds", "13", "--quality", quality, "--platform", platform)
    said = app.communicate(timeout=60)[1]
    server.wait(timeout=20)
    c.that(app.returncode == 0, f"the app finished cleanly ({said.strip().splitlines()[-1]})")
    c.that(KEY not in said, "the stream key is not in the output")
    f, v, a = probe(out)
    c.that((v["codec_name"], v["profile"], v["width"], v["height"]) == ("h264", "High", w, h), f"video is {v['codec_name']} {v['profile']} {v['width']}x{v['height']}")
    c.that((a["codec_name"], a.get("profile"), a["sample_rate"], a["channels"]) == ("aac", "LC", "48000", 2), f"audio is {a['codec_name']} {a.get('profile')} {a['sample_rate']} Hz, {a['channels']} channels")
    p = packets(out)
    span = p[-1][0] - p[0][0]
    gaps = [b[0] - a[0] for a, b in zip(p, p[1:])]
    c.that(abs((len(p) - 1) / span - fps) < 0.3 and max(gaps) < 2.5 / fps, f"{(len(p) - 1) / span:.2f} frames a second, longest gap {max(gaps) * 1000:.0f} ms")
    rate = sum(x[1] for x in p[1:]) * 8 / span / 1000
    c.that(kbps * 0.85 < rate < kbps * 1.1, f"video averages {rate:.0f} Kbps of {kbps}")
    seconds = {}
    for t, n, _ in p: seconds[int(t - p[0][0])] = seconds.get(int(t - p[0][0]), 0) + n * 8 / 1000
    full = [seconds[s] for s in sorted(seconds)][1:-1]
    c.lines.append(f"       by second: {' '.join(f'{x:.0f}' for x in full)}")
    keys = [t for t, _, k in p if k]
    steps = [b - a for a, b in zip(keys, keys[1:])]
    c.that(steps and all(abs(s - key) < 0.05 for s in steps), f"keyframes every {steps[0] if steps else 0:.2f} s")
    fl, be = flashes(out), beeps(out)
    # Stopping cuts off up to a tenth of a second of sound, so a flash right at the end has no beep.
    end = float(a["start_time"]) + float(f["duration"]) - 0.5
    off = [min((b - x for b in be), key=abs) * 1000 for x in fl if be and x < end]
    c.that(len(off) >= 8 and max(map(abs, off)) < 40, f"sound against picture over {len(off)} flashes: {min(off, default=0):+.0f} to {max(off, default=0):+.0f} ms")


def reconnect(c, port):
    first, second = f"{DIR}/{c.name}-1.flv", f"{DIR}/{c.name}-2.flv"
    server = serve(port, first)
    app = stream(port, "--seconds", "22", "--quality", "720p30")
    time.sleep(9)
    server.send_signal(signal.SIGKILL); server.wait()
    time.sleep(2.5)
    server = serve(port, second)
    said = app.communicate(timeout=60)[1]
    server.wait(timeout=20)
    lost = [l for l in said.splitlines() if "Waiting" in l]
    c.that(lost and int(lost[0].split()[0].split(":")[1]) <= 12, "the loss was noticed within 3 seconds")
    c.that("Waiting" in said and "Reconnecting" in said, "it noticed the loss and tried again")
    c.that(app.returncode == 0 and said.count("Phase.Live") == 2, "it went live again by itself")
    p = packets(second)
    c.that(len(p) > 100 and p[0][2], f"the new connection starts with a keyframe and carried {len(p)} frames")
    c.lines += ["       " + l for l in said.splitlines() if "Phase" in l]


def privacy(c, port):
    out = f"{DIR}/{c.name}.flv"
    server = serve(port, out)
    app = stream(port, "--seconds", "10", "--quality", "720p30", "--private", "4,7")
    app.communicate(timeout=60)
    server.wait(timeout=20)
    # The bars are colourful and the card is not.
    crop = subprocess.run(["ffmpeg", "-v", "error", "-i", out, "-an", "-vf", "crop=iw:ih*0.2:0:ih*0.15,format=rgb24,scale=8:8", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    n = len(crop) // 192
    hidden = [max(max(crop[i * 192 + k:i * 192 + k + 3]) - min(crop[i * 192 + k:i * 192 + k + 3]) for k in range(0, 192, 3)) < 12 for i in range(n)]
    runs, start = [], None
    for i, h in enumerate(hidden + [False]):
        if h and start is None: start = i
        if not h and start is not None: runs.append((start, i)); start = None
    c.that(len(runs) == 1 and 80 <= runs[0][1] - runs[0][0] <= 100, f"the privacy card replaced {[b - a for a, b in runs]} frames of {n} in one piece")


def refused(c, port):
    app = stream(port, "--seconds", "5")
    said = app.communicate(timeout=60)[1]
    c.that(app.returncode == 1 and "can't be reached" in said, f"no server: {said.strip().splitlines()[-1]}")


def like_x(port, key):
    """A server with X's habits: it never answers `publish` for a key it doesn't know, or one it was told only after `createStream`.
    Returns the socket to close and, for each connection, what it was asked for in order."""
    def text(s): return b"\x02" + struct.pack(">H", len(s)) + s
    def message(body, stream=0): return b"\x03\0\0\0" + len(body).to_bytes(3, "big") + b"\x14" + struct.pack("<I", stream) + body
    one = b"\x00" + struct.pack(">d", 1)
    calls = [b"connect", b"releaseStream", b"FCPublish", b"createStream", b"publish"]
    door = socket.create_server(("127.0.0.1", port))
    seen = []
    def talk(s):
        asked = []
        seen.append(asked)
        # The app hanging up is how this ends.
        with s, contextlib.suppress(ConnectionError):
            got = b""
            while len(got) < 1537: got += s.recv(4096)
            s.sendall(b"\x03" + bytes(1536) + got[1:1537])
            got = got[1537:]
            while "publish" not in asked and (d := s.recv(4096)):
                got += d
                new = sorted((got.find(text(n)), n) for n in calls if n.decode() not in asked and text(n) in got)
                for at, n in new:
                    # Wait for the number that follows the name.
                    if len(got) < at + len(n) + 12: break
                    asked.append(n.decode())
                    if n == b"connect": s.sendall(message(text(b"_result") + one + b"\x05\x05"))
                    if n == b"createStream": s.sendall(message(text(b"_result") + got[at + 15:at + 24] + b"\x05" + one))
                    if n == b"publish" and asked.index("publish") == 4 and asked.index("FCPublish") < asked.index("createStream") and text(key.encode()) in got:
                        s.sendall(message(text(b"onStatus") + b"\x00" + bytes(8) + b"\x05\x03" + b"".join(struct.pack(">H", len(k)) + k + text(v) for k, v in ((b"level", b"status"), (b"code", b"NetStream.Publish.Start"))) + b"\0\0\x09", 1))
            while s.recv(65536): pass
    def answer():
        with contextlib.suppress(OSError):
            while True: threading.Thread(target=talk, args=(door.accept()[0],), daemon=True).start()
    threading.Thread(target=answer, daemon=True).start()
    return door, seen


def ignored(c, port):
    door, seen = like_x(port, "another-key")
    app = stream(port, "--seconds", "15")
    said = app.communicate(timeout=60)[1]
    door.close()
    c.that(seen and "publish" in seen[0], f"the server was asked for {', '.join(seen[0]) if seen else 'nothing'}")
    c.that(app.returncode == 1 and "never accepted the stream" in said and "stream key" in said, f"no answer to publish: {said.strip().splitlines()[-1]}")
    c.that(KEY not in said, "the stream key is not in the output")


def key_first(c, port):
    """Several times, because the order must not depend on timing."""
    door, seen = like_x(port, KEY)
    apps = [stream(port, "--seconds", "4", "--quality", "720p30") for _ in range(4)]
    apps_said = [a.communicate(timeout=60)[1] for a in apps]
    apps = apps + [stream(port, "--seconds", "3", "--quality", "720p30") for _ in range(4)]
    apps_said += [a.communicate(timeout=60)[1] for a in apps[4:]]
    door.close()
    want = ["connect", "releaseStream", "FCPublish", "createStream", "publish"]
    c.that(len(seen) == 8 and all(s == want for s in seen), f"{sum(s == want for s in seen)} of 8 connections named the key before asking for a channel")
    c.that(all(a.returncode == 0 and "Phase.Live" in s for a, s in zip(apps, apps_said)), "a server that insists on it, like X, accepted all of them")


def camera(c, port, shape):
    """The test camera is red on its left and blue on its right; the circle is mirrored."""
    out = f"{DIR}/{c.name}.flv"
    server = serve(port, out)
    app = stream(port, "--seconds", "5", "--quality", "720p30", "--camera", shape)
    app.communicate(timeout=60)
    server.wait(timeout=20)
    w, h = 1280, 720
    rgb = subprocess.run(["ffmpeg", "-v", "error", "-ss", "3", "-i", out, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    def at(x, y):
        i = (int(y) * w + int(x)) * 3
        r, g, b = rgb[i:i + 3]
        return "red" if r > 200 and b < 60 and g < 60 else "blue" if b > 200 and r < 60 and g < 60 else "other"
    bh = 0.4 * h
    bw = bh if shape == "circle" else bh * 4 / 3
    x0, y0 = w - bw - 0.035 * h, h - bh - 0.035 * h
    left, right = at(x0 + bw * 0.25, y0 + bh / 2), at(x0 + bw * 0.75, y0 + bh / 2)
    c.that((left, right) == (("blue", "red") if shape == "circle" else ("red", "blue")), f"{shape}: left half {left}, right half {right}")
    corner = at(x0 + bw * 0.06, y0 + bh * 0.06)
    c.that((corner == "other") == (shape == "circle"), f"{shape}: near its corner it shows {'the screen' if corner == 'other' else 'the camera'}")
    c.that(at(x0 + 1, y0 + 1) == "other", "its very corner is cut off")


def shown(path, w=64, h=36):
    """Every frame, small. The test map's red and green say which place of the source is shown there."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-an", "-vf", f"scale={w}:{h}:flags=area:in_color_matrix=bt709:in_range=tv,format=rgb24", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    n = w * h * 3
    times = [x[0] for x in packets(path)]
    return [(times[i] - times[0], p[i * n:(i + 1) * n]) for i in range(min(len(times), len(p) // n))]


def view(f, w=64, h=36):
    """The magnification and the middle of what a frame shows of the test map."""
    def place(x, y): return [(f[(y * w + x) * 3 + k] - 30) / 200 for k in (0, 1)]
    (ax, ay), (bx, by) = place(16, 9), place(47, 26)
    zx, zy = (31 / w) / max(bx - ax, 1e-6), (17 / h) / max(by - ay, 1e-6)
    return (zx + zy) / 2, ax + (0.5 - 16.5 / w) / zx, ay + (0.5 - 9.5 / h) / zy


def look(c, **kw):
    path = f"{DIR}/{c.name}.look.json"
    json.dump(kw, open(path, "w"))
    return path


def script(c, *lines):
    path = f"{DIR}/{c.name}.script"
    open(path, "w").write("\n".join(lines))
    return path


def record(c, *args, seconds=8, who="1"):
    """Records without a stream."""
    out = f"{DIR}/{c.name}.mp4"
    p = subprocess.run([APP, "stream", "-", "--seconds", str(seconds), "--source", "map", "--record", out, *args], input="", capture_output=True, text=True, timeout=60, env={**os.environ, "BLOODCAST_TEST_CAMERA": who})
    c.that(p.returncode == 0, "it recorded without a stream" if p.returncode == 0 else f"recording failed: {p.stderr.strip().splitlines()[-1:]}")
    return out


def zoom(c, port):
    """A click has to be visible as a zoom in the stream and in the recording, from one encoder."""
    flv, mp4 = f"{DIR}/{c.name}.flv", f"{DIR}/{c.name}.mp4"
    server = serve(port, flv)
    app = stream(port, "--seconds", "10", "--source", "map", "--record", mp4, "--look", look(c, effects={"zoom": True}, recording={"notes": True}),
                 "--script", script(c, "0 move 0.5 0.5", "3 down 0.8 0.3", "3.1 up 0.8 0.3"))
    app.communicate(timeout=60)
    server.wait(timeout=20)
    for name, path in (("stream", flv), ("recording", mp4)):
        fs = [(t, *view(f)) for t, f in shown(path)]
        # Colours come back from the encoder a shade off, which is the same everywhere.
        ex, ey = fs[5][2] - 0.5, fs[5][3] - 0.5
        fs = [(t, z, x - ex, y - ey) for t, z, x, y in fs]
        big = [x for x in fs if x[1] > 1.55]
        c.that(big and all(z < 1.06 for t, z, _, _ in fs if t < big[0][0] - 0.6), f"{name}: the whole screen until the click")
        c.that(big and all(abs(z - 1.6) < 0.05 and abs(x - 0.6875) < 0.012 and abs(y - 0.3125) < 0.012 for _, z, x, y in big[3:-3]), f"{name}: then {sum(b[1] for b in big) / max(len(big), 1):.2f} times larger, around {big[len(big) // 2][2]:.2f}, {big[len(big) // 2][3]:.2f}")
        moving = [t for t, z, _, _ in fs if big and 1.08 < z < 1.52 and t < big[0][0]]
        c.that(moving and moving[-1] - moving[0] < 0.4 and len(moving) >= 4, f"{name}: it glided there over {len(moving)} frames")
        c.that(big and 2.2 < big[-1][0] - big[0][0] < 3.2 and fs[-1][1] < 1.04, f"{name}: stayed {big[-1][0] - big[0][0]:.1f} s and went back")
    def frames(path): return subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:v", "-c", "copy", "-bsf:v", "h264_mp4toannexb", "-f", "framemd5", "-"], capture_output=True, text=True).stdout.splitlines()
    a, b = ([l.split(",")[-1].strip() for l in frames(p) if not l.startswith("#")] for p in (flv, mp4))
    have = set(b)
    same = sum(1 for x in a if x in have)
    c.that(same >= len(a) - 5, f"{same} of {len(a)} streamed pictures are the recording's own, not encoded again")
    notes = json.load(open(f"{DIR}/{c.name}.json"))["events"]
    zooms, off = [e for e in notes if e["type"] == "zoom"], []
    for t, f in shown(mp4):
        now = [e for e in zooms if e["t"] <= t + 0.005]
        if now: off.append(abs(now[-1]["scale"] - view(f)[0]))
    c.that(off and max(off) < 0.09, f"the notes and the pictures agree on the zoom within {max(off, default=9):.2f}")
    click = [e for e in notes if e["type"] == "click"]
    c.that(len(click) == 1 and (click[0]["x"], click[0]["y"]) == (0.8, 0.3), f"the notes have the click: {click}")


def corners(c, port):
    """Fast clicks all over, into every corner: never an edge of nothing, never a jump."""
    clicks = [(0.0, 0.0), (1.0, 1.0), (0.0, 1.0), (1.0, 0.0), (0.5, 0.5), (0.52, 0.5), (0.98, 0.02)]
    lines = [l for i, (x, y) in enumerate(clicks) for l in (f"{1 + i * 0.9:.2f} down {x} {y}", f"{1.05 + i * 0.9:.2f} up {x} {y}")]
    fs = shown(record(c, "--look", look(c, effects={"zoom": True, "scale": 2.4}), "--script", script(c, *lines), seconds=9))
    empty = sum(1 for _, f in fs for i in range(0, len(f), 3) if f[i] < 18 or f[i + 1] < 18)
    c.that(len(fs) > 200 and empty == 0, f"no empty edge in any of {len(fs)} frames")
    v = [view(f) for _, f in fs]
    step = max(max(abs(a[1] - b[1]), abs(a[2] - b[2])) for a, b in zip(v, v[1:]))
    c.that(step < 0.12, f"the view never moves more than {step * 100:.0f}% of the screen between two frames")
    c.that(max(x[0] for x in v) > 2.3, "it reached the chosen zoom")


def is_card(f):
    """The privacy card is grey with one red drop in the middle, so this looks at everything around that."""
    return all(max(f[i:i + 3]) - min(f[i:i + 3]) < 14 for k in range(64 * 36) for i in [k * 3] if not (24 <= k % 64 < 40 and 10 <= k // 64 < 26))


def covered(c, port):
    """Privacy mode in the middle of a zoom, with every overlay on."""
    out = record(c, "--camera", "circle", "--look", look(c, effects={"zoom": True, "cursor": "Presentation", "ripple": True, "keys": True, "layout": "Floating", "background": "Ember"}, privacy={"text": "Back soon"}, recording={"notes": True}),
                 "--script", script(c, "0 move 0.4 0.4", "1.5 down 0.7 0.6", "1.6 up 0.7 0.6", "2 private on", "2.5 move 0.31 0.77", "2.6 down 0.31 0.77", "2.7 up 0.31 0.77", "2.8 keys C", "5 private off"), seconds=7)
    fs = shown(out)
    grey = [is_card(f) for _, f in fs]
    first = grey.index(True) if True in grey else 0
    last = len(grey) - 1 - grey[::-1].index(True) if True in grey else 0
    c.that(True in grey and all(grey[first:last + 1]) and abs(fs[last][0] - fs[first][0] - 3) < 0.15, f"for {fs[last][0] - fs[first][0]:.2f} s all {last - first + 1} frames show the card and nothing else")
    notes = json.load(open(f"{DIR}/{c.name}.json"))["events"]
    hide = [e["t"] for e in notes if e["type"] == "hidden"]
    c.that(len(hide) == 2 and not [e for e in notes if hide[0] < e["t"] < hide[1]], "the notes say nothing about that time")
    c.that(set(e["type"] for e in notes) <= {"cursor", "click", "zoom", "screen", "camera", "layout", "hidden", "marker"}, "the notes hold positions only")


def tape(c, port):
    """The connection dies while recording: the recording must not notice."""
    out = f"{DIR}/{c.name}.mp4"
    server = serve(port, f"{DIR}/{c.name}.flv")
    app = stream(port, "--seconds", "14", "--quality", "720p30", "--record", out)
    time.sleep(9)
    server.send_signal(signal.SIGKILL); server.wait()
    said = app.communicate(timeout=60)[1]
    c.that("Waiting" in said, "the stream lost its connection")
    p = packets(out)
    gaps = [b[0] - a[0] for a, b in zip(p, p[1:])]
    c.that(p[0][2] and p[-1][0] - p[0][0] > 12.5 and max(gaps) < 0.08, f"the recording has all {p[-1][0] - p[0][0]:.1f} s, longest gap {max(gaps, default=9) * 1000:.0f} ms")
    fl, be = flashes(out), beeps(out)
    # ffmpeg hears the sound of every MP4 by AVAssetWriter 2112 samples later than Apple's own players.
    off = [min((b - 0.044 - x for b in be), key=abs) * 1000 for x in fl if be and 0.5 < x < p[-1][0] - 0.5]
    c.that(len(off) >= 8 and max(map(abs, off)) < 40, f"sound against picture over {len(off)} flashes: {min(off, default=0):+.0f} to {max(off, default=0):+.0f} ms")
    sent = f"{DIR}/{c.name}.flv"
    fl, be = flashes(sent), beeps(sent)
    live = [min((b - x for b in be), key=abs) * 1000 for x in fl if be][:6]
    c.that(live and abs(live[0] - off[0]) < 5, f"in the stream it is {live[0] if live else 0:+.0f} ms, too")


def layouts(c, port):
    """Every layout, one after the other, while recording. The test camera is red and blue."""
    names = ["Floating", "Facecam", "Side", "Presenter", "Full"]
    paths = []
    for n in names:
        paths.append(f"{DIR}/{c.name}-{n}.json")
        json.dump({"camera_on": True, "effects": {"zoom": False, "layout": n, "background": "Ocean"}, "overlay": {"x": 1, "y": 1, "shape": "Circle", "scale": "Large", "mirror": False}}, open(paths[-1], "w"))
    fs = shown(record(c, "--camera", "rounded", "--look", paths[-1], "--script", script(c, *[f"{1 + i * 1.4:.1f} look {p}" for i, p in enumerate(paths)]), seconds=8))
    def camera(f): return sum(1 for i in range(0, len(f), 3) if (f[i] > 200 and f[i + 1] < 70 and f[i + 2] < 70) or (f[i + 2] > 200 and f[i] < 70 and f[i + 1] < 90)) / (64 * 36)
    seen = {}
    for t, f in fs:
        for i, n in enumerate(names):
            if 1 + i * 1.4 + 0.9 < t + 0.05 < 1 + i * 1.4 + 1.2: seen[n] = camera(f)
    c.that(len(seen) == 5 and seen["Presenter"] > 0.55 and 0.05 < seen["Facecam"] < 0.12 and seen["Side"] > 0.1 and 0.04 < seen["Floating"] < 0.12, "the webcam covers " + ", ".join(f"{n} {seen.get(n, 0) * 100:.0f}%" for n in names))
    jump = max(sum(abs(x - y) for x, y in zip(a, b)) / len(a) for (_, a), (_, b) in zip(fs, fs[1:]))
    cut = max(sum(abs(x - y) for x, y in zip(a, b)) / len(a) for (_, a), (_, b) in zip(fs, fs[24:]))
    c.that(jump < cut * 0.6, f"changing between them is gradual: a frame differs from the next by {jump:.0f} at most, a hard cut would be {cut:.0f}")


def big(path, w=640, h=360):
    """Every frame, large enough to see details."""
    return shown(path, w, h)


def rooms(c, port):
    """A green figure sits in front of red and blue stripes. The figure has to stay as it is while the
    stripes are blurred or replaced, and from then on no picture may show them sharp."""
    photo = f"{DIR}/{c.name}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0xFFFF00:s=800x600", "-frames:v", "1", photo], check=True)
    def file(n, **kw):
        path = f"{DIR}/{c.name}-{n}.json"
        json.dump({"camera_on": True, "effects": {"zoom": False, "cam_shadow": False, "cam_border": False, "room": n, **kw}, "overlay": {"x": 1, "y": 1, "shape": "Rounded", "scale": "Large", "mirror": False}}, open(path, "w"))
        return path
    names = ["Real", "Soft", "Blur", "Ocean", "Picture"]
    lines = [f"{1 + i * 1.2:.1f} look {file(n, ring='Meadow' if n == 'Blur' else 'None', room_picture=photo)}" for i, n in enumerate(names)]
    fs = big(record(c, "--camera", "rounded", "--look", file("Real"), "--script", script(c, *lines), seconds=7.5, who="person"))
    # The webcam's box in a 640 by 360 picture, as `Overlay.area` puts it.
    bh, bw = 144, 192
    x0, y0 = 640 - bw - 12.6, 360 - bh - 12.6
    def at(f, u, v): i = (int(y0 + v * bh) * 640 + int(x0 + u * bw)) * 3; return f[i:i + 3]
    def stripes(f):
        row = [at(f, u / bw, 0.2) for u in range(8, 50)]
        return max(p[0] for p in row) - min(p[0] for p in row)
    seen = {n: next(f for t, f in fs if t > 1 + i * 1.2 + 0.9) for i, n in enumerate(names)}
    green = [at(f, 0.5, v) for f in seen.values() for v in (0.4, 0.9)]
    c.that(all(p[1] > 200 and p[0] < 60 and p[2] < 60 for p in green), "the person looks the same with every background")
    s = {n: stripes(f) for n, f in seen.items()}
    c.that(s["Real"] > 200 and 30 < s["Soft"] < s["Real"] * 0.7 and s["Blur"] < 15, f"contrast of the stripes behind: {s['Real']} as it is, {s['Soft']} a little blurred, {s['Blur']} blurred")
    ocean, own = at(seen["Ocean"], 0.1, 0.2), at(seen["Picture"], 0.1, 0.2)
    c.that(ocean[2] > ocean[0] + 30 and s["Ocean"] < 10 and min(own[:2]) > 220 and own[2] < 40, f"other backgrounds: {tuple(ocean)} for Ocean, {tuple(own)} for a yellow picture")
    glow = [at(seen["Blur"], u, 0.35) for u in (0.36, 0.64)]
    c.that(all(p[1] < 60 for p in glow), f"no glow around the person: green is {max(p[1] for p in glow)} next to them")
    sharp = [t for t, f in fs if t > 2.3 and stripes(f) > s["Soft"] + 25]
    c.that(not sharp, f"{len(sharp)} pictures with the room in them after it was hidden")
    i = (int(y0 + bh / 2) * 640 + int(x0 - 2)) * 3
    ring = seen["Blur"][i:i + 3]
    c.that(ring[1] > 140 and ring[1] > ring[2] + 25, f"the coloured frame is there: {tuple(ring)}")


def nobody(c, port, limit, **back):
    """The real person finder, on a picture without a person: everything has to be blurred."""
    fs = big(record(c, "--camera", "rounded", "--look", look(c, effects={"zoom": False, **back}), seconds=7))
    def edge(f):
        y, x0 = 270, 640 - 192 - 12.6
        row = [f[(y * 640 + int(x0 + u)) * 3] for u in range(66, 126)]
        return max(abs(a - b) for a, b in zip(row, row[1:]))
    worst = max(edge(f) for t, f in fs)
    # As it is, the edge is 166. A lens leaves it steeper than the strong blur does.
    c.that(worst < limit, f"the edge between the two halves is never sharp: {worst} from one pixel to the next at most")


def modes(c, port):
    """Each camera mode with a person in front of stripes, filling the picture, and then in front of lamps."""
    def file(n, **kw):
        path = f"{DIR}/{c.name}-{n}.json"
        json.dump({"camera_on": True, "effects": {"zoom": False, **kw}, "overlay": {"mirror": False}}, open(path, "w"))
        return path
    names = ["None", "Portrait", "Bokeh", "Studio", "Stage", "Mono"]
    # The last one turns the modes off again, with a blurred background chosen before.
    lines = ["0 face on"] + [f"{1 + i:.1f} look {file(n, cam_mode=n)}" for i, n in enumerate(names)] + [f"7 look {file('Back', cam_mode='None', room='Blur')}"]
    fs = big(record(c, "--camera", "rounded", "--look", file("None"), "--script", script(c, *lines), seconds=8.5, who="person"))
    seen = {n: next(f for t, f in fs if t > 1.8 + i) for i, n in enumerate(names + ["Back"])}
    def at(f, x, y): return f[(y * 640 + x) * 3:][:3]
    def sharp(f): return max(abs(p[0] - q[0]) for x in range(30, 160) for p, q in [(at(f, x, 40), at(f, x + 1, 40))])
    def light(p): return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]
    s = {n: sharp(f) for n, f in seen.items()}
    c.that(s["None"] > 150 and s["Bokeh"] < s["Portrait"] < 60 and max(s["Studio"], s["Stage"], s["Mono"], s["Back"]) < 60, "the sharpest edge behind the person: " + ", ".join(f"{n} {v}" for n, v in s.items()))
    bare = [t for t, f in fs if t > 2.2 and sharp(f) > 70]
    c.that(not bare, f"{len(bare)} pictures with the real background once a mode is on, also between two modes and after them")
    person = [at(seen[n], 320, 330) for n in ("None", "Portrait", "Bokeh", "Studio", "Stage")]
    c.that(all(p[1] > 200 and p[0] < 60 and p[2] < 60 for p in person), "the person stays as they are")
    dark = {n: sum(light(at(seen[n], x, 40)) for x in range(30, 160)) / 130 for n in names}
    c.that(dark["Studio"] < dark["Portrait"] * 0.75 and dark["Stage"] < 25 and dark["Mono"] < 25, f"it is darker behind them: {dark['Portrait']:.0f} for Portrait, {dark['Studio']:.0f} for Studio, {dark['Stage']:.0f} for Stage")
    p = at(seen["Mono"], 320, 330)
    c.that(max(p) - min(p) < 8 and p[0] > 100, f"and without colour in Stage Mono: {tuple(p)}")


def lamps(c, port):
    """Small lamps in the dark: Bokeh turns them into even discs with a clear edge, in their own colour."""
    path = look(c, camera_on=True, overlay={"mirror": False}, effects={"zoom": False, "cam_mode": "Bokeh"})
    f = big(record(c, "--camera", "rounded", "--look", path, "--script", script(c, "0 face on"), seconds=4, who="lights"))[-3][1]
    def at(x, y): return f[(y * 640 + x) * 3:][:3]
    def ring(x, y, r): return [sum(at(x + int(r * math.cos(a)), y + int(r * math.sin(a)))) / 3 for a in (k * math.pi / 8 for k in range(16))]
    inner, middle, outer = (ring(47, 304, r) for r in (4, 12, 30))
    c.that(min(inner + middle) > max(outer) * 2 and max(inner + middle) - min(inner + middle) < 40, f"a lamp is a disc: {min(inner):.0f} in the middle, {min(middle):.0f} further out, {max(outer):.0f} around it")
    warm = at(47, 224)
    c.that(warm[0] > warm[2] + 20, f"a warm lamp stays warm: {tuple(warm)}")


FILTERS = ["None", "Warm", "Rosy", "Fresh", "Film", "Mono"]


def filters(c, tone, tilt):
    """A drawn face, which Vision takes for a real one, fills the picture. The filters have to change the
    skin and leave the rest alone, on light and on dark skin."""
    photo = f"{DIR}/{c.name}.png"
    subprocess.run(["swift", f"{ROOT}/scripts/face.swift", tone, photo, str(tilt)], check=True, capture_output=True)
    def file(n, **kw):
        path = f"{DIR}/{c.name}-{n}.json"
        json.dump({"camera_on": True, "effects": {"zoom": False, **kw}, "overlay": {"mirror": False}}, open(path, "w"))
        return path
    steps = [("off", {}), ("light", {"skin": "Light", "glow": "Light", "eyes": True}), ("strong", {"skin": "Strong", "glow": "Strong", "eyes": True}),
             ("blur", {"skin": "Strong", "look": "Mono", "room": "Blur"})] + [(n, {"look": n}) for n in FILTERS[1:]]
    lines = ["0 face on"] + [f"{1.2 + i * 0.8:.1f} look {file(n, **kw)}" for i, (n, kw) in enumerate(steps)]
    fs = big(record(c, "--camera", "rounded", "--look", file("off"), "--script", script(c, *lines), seconds=9, who=photo))
    seen = {n: next(f for t, f in fs if t > 1.2 + i * 0.8 + 0.65) for i, (n, _) in enumerate(steps)}
    turn = math.radians(tilt)
    def patch(f, x, y, r):
        """Pixels around a point of the drawing, which counts from the bottom left and tilts around its middle."""
        dx, dy = x - 640, y - 385
        px, py = 640 + dx * math.cos(turn) - dy * math.sin(turn), 385 + dx * math.sin(turn) + dy * math.cos(turn)
        u, v = int(px / 2), int((720 - py) / 2)
        return [f[((v + j) * 640 + u + i) * 3:][:3] for j in range(-r, r + 1) for i in range(-r, r + 1)]
    def light(p): return [0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2] for q in p]
    def mean(v): return sum(v) / len(v)
    def rough(f):
        """How much neighbours differ on cheeks, forehead and chin, as a share of their brightness."""
        out = []
        for x, y in ((560, 345), (720, 345), (640, 515), (640, 225)):
            v = light(patch(f, x, y, 9))
            out.append(mean([abs(a - b) for a, b in zip(v, v[1:])]) / mean(v))
        return mean(out)
    def cheek(f): return mean(light(patch(f, 640, 480, 6)))
    r = {n: rough(seen[n]) for n in ("off", "light", "strong")}
    c.that(r["strong"] < r["off"] * 0.5 and r["strong"] < r["light"] < r["off"] * 0.85, f"marks on the skin: {r['off'] * 100:.1f}% as they are, {r['light'] * 100:.1f}% light, {r['strong'] * 100:.1f}% strong")
    k = {n: cheek(seen[n]) for n in seen}
    c.that(1.02 < k["light"] / k["off"] < k["strong"] / k["off"] < 1.3, f"the skin is {(k['light'] / k['off'] - 1) * 100:.0f}% and {(k['strong'] / k['off'] - 1) * 100:.0f}% brighter")
    def tint(f): p = patch(f, 640, 480, 6); s = [sum(q[i] for q in p) for i in range(3)]; return [v / sum(s) for v in s]
    c.that(max(abs(a - b) for a, b in zip(tint(seen["off"]), tint(seen["strong"]))) < 0.02, "it keeps its colour")
    def features(f): return [mean(light(patch(f, 640, 480, 4))) - mean(light(patch(f, x, y, 1))) for x, y in ((640, 268), (628, 323), (652, 323), (580, 453), (700, 453), (580, 410), (700, 410))]
    c.that(all(b > a * 0.8 for a, b in zip(features(seen["off"]), features(seen["strong"]))), "mouth, nostrils, brows and pupils stay as dark against the skin")
    white = [mean(light(patch(seen[n], x, 410, 1))) for n in ("off", "strong") for x in (564, 684)]
    c.that(white[2] > white[0] + 4 and white[3] > white[1] + 4, f"the eyes are clearer: {white[0]:.0f} to {white[2]:.0f}")
    rest = [i for i in range(0, 640 * 360) if i % 640 < 130 or i % 640 > 510]
    other = mean([abs(seen["off"][i * 3 + 1] - seen["strong"][i * 3 + 1]) for i in rest])
    c.that(other < 1.5, f"the room stays as it is: {other:.2f} of 255 different")
    looks = [mean([mean([p[i] for p in patch(seen[n if n != 'None' else 'off'], 640, 480, 6)]) for i in range(3)]) for n in FILTERS]
    colors = {n: tint(seen[n]) for n in FILTERS[1:]}
    c.that(colors["Warm"][2] < tint(seen["off"])[2] and max(colors["Mono"]) - min(colors["Mono"]) < 0.02 and all(0.75 < v / looks[0] < 1.35 for v in looks), "the looks change the colours and leave the skin about as bright: " + ", ".join(f"{n} {v / looks[0]:.2f}" for n, v in zip(FILTERS[1:], looks[1:])))
    c.that(min(b - a for (a, _), (b, _) in zip(fs, fs[1:])) > 0 and len(fs) > (fs[-1][0] - fs[0][0]) * 30 * 0.95, "no picture is lost")


def faceless(c, port):
    """Without a face the touch-up changes nothing."""
    box = {"x": 1, "y": 1, "shape": "Rounded", "scale": "Large", "mirror": False}
    plain = look(c, camera_on=True, overlay=box, effects={"zoom": False})
    os.replace(plain, plain + ".off")
    fs = big(record(c, "--camera", "rounded", "--look", plain + ".off", "--script", script(c, f"2 look {look(c, camera_on=True, overlay=box, effects={'zoom': False, 'skin': 'Strong', 'glow': 'Strong', 'eyes': True})}"), seconds=4))
    # Only the webcam's box: its flat colours survive the encoder, the map around it doesn't quite.
    def webcam(f): return [v for y in range(212, 340) for v in f[(y * 640 + 442) * 3:(y * 640 + 621) * 3]]
    a, same, b = (webcam(next(f for t, f in fs if t > at)) for at in (0.9, 1.8, 3.3))
    def apart(p, q): return sum(abs(x - y) for x, y in zip(p, q)) / len(p)
    c.that(apart(a, b) < apart(a, same) + 0.3, f"a webcam picture without a face stays the same: {apart(a, b):.2f} of 255 different, and {apart(a, same):.2f} without the filters")


def is_map(f):
    """Some part of a frame still shows the test map: its blue is always 40, and its red or green isn't dark."""
    return sum(1 for i in range(0, len(f), 3) if 25 < f[i + 2] < 58 and f[i] > 70 and f[i + 1] > 70) > 40


def face(c, port):
    """Only the webcam, while recording. When it goes away or is hidden, the screen must not come out from behind it."""
    path = record(c, "--camera", "rounded", "--look", look(c, effects={"zoom": False}, privacy={"screen": False, "camera": True}),
                  "--script", script(c, "1 face on", "2.6 private on", "3.6 private off", "4.6 camera off", "5.6 camera on", "7 face off"), seconds=8.8)
    fs = shown(path)
    def cam(f): return sum(1 for i in range(0, len(f), 3) if max(f[i], f[i + 2]) > 200 and min(f[i], f[i + 2]) < 60 and f[i + 1] < 70) / (64 * 36)
    def when(a, b): return [f for t, f in fs if a <= t < b]
    c.that(min(cam(f) for f in when(2, 2.5)) > 0.97, f"the webcam fills {min(cam(f) for f in when(2, 2.5)) * 100:.0f}% of the picture")
    out = [t for t, f in fs if 2 < t < 6.9 and is_map(f)]
    c.that(not out, f"{len(out)} pictures of the screen while only the webcam is shown")
    cards = len([1 for f in when(2.9, 3.5) if is_card(f)]), len([1 for f in when(4.9, 5.5) if is_card(f)])
    c.that(min(cards) > 14, f"a pause screen while privacy mode hides the webcam, and while it is off: {cards[0]} and {cards[1]} pictures")
    c.that(all(is_map(f) for f in when(8.2, 8.7)) and cam(fs[-1][1]) < 0.2, "the screen comes back when it is asked for")
    small = [cam(f) for f in when(0.9, 2.1)]
    c.that(max(b - a for a, b in zip(small, small[1:])) < 0.35, "the webcam grows, without a jump")


def late(c, port):
    """The GPU answers up to 90 ms late, almost three pictures, as when another app keeps it busy."""
    os.environ["BLOODCAST_TEST_GPU"] = "90"
    try:
        path = record(c, "--look", look(c, effects={"zoom": True, "cursor": "Smooth"}, recording={"notes": True}), "--script", script(c, "1.5 down 0.8 0.3", "1.6 up 0.8 0.3", "3.4 private on", "5 private off"), seconds=7)
    finally:
        del os.environ["BLOODCAST_TEST_GPU"]
    fs = shown(path)
    t = [x for x, _ in fs]
    gaps = [b - a for a, b in zip(t, t[1:])]
    c.that(min(gaps) > 0 and len(fs) > (t[-1] - t[0]) * 30 * 0.95, f"{len(fs) / (t[-1] - t[0]):.1f} pictures a second, all in order")
    hidden = [e["t"] for e in json.load(open(path.replace(".mp4", ".json")))["events"] if e["type"] == "hidden"]
    seen = [x for x, f in fs if hidden[0] - 0.001 <= x < hidden[1] - 0.001 and not is_card(f)]
    c.that(len(hidden) == 2 and not seen, f"{len(seen)} pictures of the screen from the moment privacy mode is on")
    c.that(any(x > hidden[1] and not is_card(f) for x, f in fs), "the screen comes back afterwards")


def aside(c, port):
    """The webcam goes to another corner when the pointer works underneath it, and not right back."""
    fs = shown(record(c, "--camera", "rounded", "--look", look(c, effects={"zoom": False, "cam_smart": True}), "--script", script(c, "0 move 0.3 0.3", "3 move 0.85 0.85", "5 move 0.12 0.15"), seconds=7))
    def corner(f):
        spots = [(i // 3 % 64, i // 3 // 64) for i in range(0, len(f), 3) if max(f[i], f[i + 2]) > 235 and min(f[i], f[i + 2]) < 25 and f[i + 1] < 70]
        x, y = sum(s[0] for s in spots) / max(len(spots), 1) / 64, sum(s[1] for s in spots) / max(len(spots), 1) / 36
        return ("left" if x < 0.4 else "right" if x > 0.6 else "between") + " " + ("top" if y < 0.4 else "bottom" if y > 0.6 else "between")
    seen = [corner(f) for _, f in fs]
    order = [s for i, s in enumerate(seen) if i == 0 or s != seen[i - 1]]
    c.that(order[0] == "right bottom" and seen[-1] == "left top" and order.count("right bottom") == 1, f"it went from {order[0]} to {seen[-1]} by way of {', '.join(order[1:-1])}, and stayed")


def hashes(path):
    """When every encoded picture is shown, and its fingerprint."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:v", "-c", "copy", "-bsf:v", "h264_mp4toannexb", "-f", "framemd5", "-"], capture_output=True, text=True, check=True).stdout
    return list(zip((p[0] for p in packets(path)), (l.split(",")[-1].strip() for l in r.splitlines() if not l.startswith("#"))))


def made_at(sent, recorded):
    """[(time in the stream, time in the recording)] of the pictures that are in both. Still pictures can encode
    to the same bytes at different times, so only those count that are unique in each."""
    a, b = hashes(sent), hashes(recorded)
    def once(rows):
        n = {}
        for t, h in rows: n.setdefault(h, []).append(t)
        return {h: t[0] for h, t in n.items() if len(t) == 1}
    a, b = once(a), once(b)
    return sorted((t, b[h]) for h, t in a.items() if h in b)


def runs_of(flags):
    """[(value, first, last)] for every stretch of equal values."""
    out = []
    for i, x in enumerate(flags):
        if out and out[-1][0] == x: out[-1][2] = i
        else: out.append([x, i, i])
    return out


def end_of(server):
    """What the server complained about, other than that the stream is over, which it says of every stream."""
    return "\n".join(l for l in server.communicate(timeout=20)[1].splitlines() if "Error during demuxing: Input/output error" not in l)


def whole(c, path, complaints, hold):
    """What a player needs, whatever was discarded: no gap, no step back, both tracks together, nothing it can't decode."""
    v, a = packets(path), packets(path, "a")
    dv, da = ([y[0] - x[0] for x, y in zip(p, p[1:])] for p in (v, a))
    # A busy Mac may lose a picture now and then, as without a delay. The replaced seconds and both their ends must be perfect.
    c.that(0.03 < min(dv) and max(dv) < 2.5 / 30, f"{len(v)} pictures {min(dv) * 1000:.0f} to {max(dv) * 1000:.0f} ms apart")
    cards = [i for i, (_, f) in enumerate(shown(path)) if is_card(f)]
    if cards:
        seam = dv[max(cards[0] - 1, 0):cards[0] + hold * 30 + 1]
        c.that(len(seam) > hold * 29 and max(seam) < 0.037, f"where they were replaced, {min(seam) * 1000:.0f} to {max(seam) * 1000:.0f} ms, into it and out of it")
    c.that(0.02 < min(da) and max(da) < 0.023, f"{len(a)} packets of sound {min(da) * 1000:.0f} to {max(da) * 1000:.0f} ms apart")
    c.that(v[0][2] and abs(v[0][0] - a[0][0]) < 0.022 and abs(v[-1][0] - a[-1][0]) < 0.06, f"it starts with a keyframe, sound and picture start {abs(v[0][0] - a[0][0]) * 1000:.0f} ms and end {abs(v[-1][0] - a[-1][0]) * 1000:.0f} ms apart")
    bad = subprocess.run(["ffmpeg", "-v", "warning", "-i", path, "-f", "null", "-"], capture_output=True, text=True).stderr.strip()
    c.that(not bad and not complaints, "it decodes without a complaint" if not bad and not complaints else f"complaints: {(bad or complaints)[:300]}")


def delay(c, port):
    """Four seconds of delay, and a click that must not be seen two seconds before privacy mode. The
    recording isn't delayed and has the very same packets, so it says when each picture was made."""
    flv, mp4, hold = f"{DIR}/{c.name}.flv", f"{DIR}/{c.name}.mp4", 4
    server = serve(port, flv)
    app = stream(port, "--seconds", "16", "--quality", "720p30", "--source", "map", "--record", mp4, "--look", look(c, effects={"zoom": True, "cursor": "Smooth"}, privacy={"delay": hold}),
                 "--script", script(c, *[f"{i / 10} move {0.5 + 0.03 * (i % 7) / 7:.3f} {0.5 + 0.03 * (i % 11) / 11:.3f}" for i in range(60)], "6 down 0.8 0.3", "6.1 up 0.8 0.3", "8 private on", "10.5 private off", *[f"{i / 10} move {0.5 + 0.03 * (i % 7) / 7:.3f} {0.5 + 0.03 * (i % 11) / 11:.3f}" for i in range(106, 160)]))
    said = app.communicate(timeout=60)[1]
    complaints = end_of(server)
    c.that(app.returncode == 0, "the app finished cleanly")
    whole(c, flv, complaints, hold)
    off = [b - a for a, b in made_at(flv, mp4)]
    c.that(len(off) > 100 and max(off) - min(off) < 0.003, f"{len(off)} pictures of the screen are the recording's own, all shifted alike within {(max(off, default=9) - min(off, default=0)) * 1000:.0f} ms")
    begin = packets(mp4)[0][0]
    rec, got = [(t + begin, f) for t, f in shown(mp4)], [(t + packets(flv)[0][0] + off[0], f) for t, f in shown(flv)]
    press = next(t for t, f in rec if is_card(f))
    late = [t for t, f in got if press - hold < t < press - 0.001 and not is_card(f)]
    before = [(t, f) for t, f in got if t < press and not is_card(f)]
    c.that(before and not late, f"{len(late)} pictures from the last {hold} s before privacy mode arrived; the newest was {press - before[-1][0]:.2f} s old")
    c.that(max(view(f)[0] for t, f in rec if press - hold < t < press) > 1.55 and max(view(f)[0] for _, f in before) < 1.06, "the click in that time is in the recording, and never in the stream")
    r = runs_of([is_card(f) for _, f in got])
    c.that([x[0] for x in r] == [False, True, False] and abs(got[r[1][2]][0] - got[r[1][1]][0] - hold - 2.5) < 0.15, f"the card is there once, for {got[r[1][2]][0] - got[r[1][1]][0]:.2f} s: the {hold} s before and the 2.5 s of privacy mode")
    c.that(rec[-1][0] - got[-1][0] > hold - 0.15, f"stopping discarded the last {rec[-1][0] - got[-1][0]:.2f} s")


def delay_sound(c, port):
    """The same with a flash and a beep every second: silent while the card is there, in step before and after."""
    out, hold = f"{DIR}/{c.name}.flv", 3
    server = serve(port, out)
    app = stream(port, "--seconds", "17", "--quality", "720p30", "--look", look(c, effects={"zoom": False}, privacy={"delay": hold}), "--private", "8,10")
    app.communicate(timeout=60)
    complaints = end_of(server)
    whole(c, out, complaints, hold)
    first = packets(out)[0][0]
    fs = shown(out)
    r = runs_of([is_card(f) for _, f in fs])
    a, b = first + fs[r[1][1]][0], first + fs[r[1][2]][0]
    c.that([x[0] for x in r] == [False, True, False] and abs(b - a - hold - 2) < 0.15, f"one stretch of {b - a:.2f} s with the card: the {hold} s before and the 2 s of privacy mode")
    fl, be = flashes(out), beeps(out)
    c.that(not [x for x in be if a + 0.03 < x < b - 0.03], "no beep in it")
    end = first + fs[-1][0] - 0.2
    for name, part in (("before", [x for x in fl if x < a - 0.15]), ("after", [x for x in fl if b + 0.15 < x < end])):
        off = [min((y - x for y in be), key=abs) * 1000 for x in part if be]
        c.that(len(off) >= 3 and max(map(abs, off)) < 40, f"{name} it, sound against picture over {len(off)} flashes: {min(off, default=0):+.0f} to {max(off, default=0):+.0f} ms")


def delay_twice(c, port):
    """Privacy mode before anything was sent, and again while the cards for the time before are still going out."""
    out = f"{DIR}/{c.name}.flv"
    server = serve(port, out)
    app = stream(port, "--seconds", "14", "--quality", "720p30", "--source", "map", "--look", look(c, effects={"zoom": False}, privacy={"delay": 3}),
                 "--script", script(c, *[f"{t} private {w}" for t, w in ((1.2, "on"), (1.8, "off"), (2.4, "on"), (3, "off"), (7.5, "on"), (8, "off"), (8.5, "on"), (9, "off"))]))
    app.communicate(timeout=60)
    complaints = end_of(server)
    whole(c, out, complaints, 3)
    fs = shown(out)
    r = runs_of([is_card(f) for _, f in fs])
    spans = [round(fs[z][0] - fs[a][0], 2) for _, a, z in r]
    c.that([x[0] for x in r] == [True, False, True, False] and abs(spans[1] - 1.5) < 0.15 and abs(spans[2] - 4.5) < 0.15, f"card and screen in turn, for {spans} s: nothing from between the presses")


def delay_reconnect(c, port):
    """The connection dies. What was held is not sent later, and the next connection is as whole as the first."""
    first, second, mp4 = f"{DIR}/{c.name}-1.flv", f"{DIR}/{c.name}-2.flv", f"{DIR}/{c.name}.mp4"
    server = serve(port, first)
    app = stream(port, "--seconds", "22", "--quality", "720p30", "--record", mp4, "--look", look(c, effects={"zoom": False}, privacy={"delay": 3}))
    time.sleep(11)
    server.send_signal(signal.SIGKILL); server.wait()
    time.sleep(1)
    server = serve(port, second)
    said = app.communicate(timeout=60)[1]
    complaints = end_of(server)
    c.that(app.returncode == 0 and said.count("Phase.Live") == 2, "it went live again by itself")
    whole(c, second, complaints, 3)
    a, b = ([t for _, t in made_at(p, mp4)] for p in (first, second))
    c.that(a and b and b[0] - a[-1] > 3, f"the new connection starts {b[0] - a[-1]:.1f} s after the last picture of the old one: what was held is gone")
    c.lines += ["       " + l for l in said.splitlines() if "Phase" in l]


def steady(c, name, path, complaints="", fps=30):
    """A stream that nothing disturbed: no gap in picture or sound, and nothing a player can't decode."""
    v, a = packets(path), packets(path, "a")
    dv, da = ([y[0] - x[0] for x, y in zip(p, p[1:])] for p in (v, a))
    bad = subprocess.run(["ffmpeg", "-v", "warning", "-i", path, "-f", "null", "-"], capture_output=True, text=True).stderr.strip()
    c.that(v[0][2] and max(dv) < 2.5 / fps and max(da) < 0.023, f"{name}: {len(v)} pictures and {len(a)} packets of sound without a gap (at most {max(dv) * 1000:.0f} and {max(da) * 1000:.0f} ms)")
    c.that(not bad and not complaints, f"{name}: it decodes without a complaint" if not bad and not complaints else f"{name}: {(bad or complaints)[:300]}")


def several(c, port):
    """Three servers, one of which dies and comes back. The other two must not notice."""
    out = [f"{DIR}/{c.name}-{i}.flv" for i in (1, 2, 3)]
    ports = [port, port + 1, port + 2]
    servers = [serve(p, o, f"{KEY}-{i + 1}") for i, (p, o) in enumerate(zip(ports, out))]
    app = streams(ports, "--seconds", "20", "--quality", "720p30", "--platform", "x,youtube,twitch")
    time.sleep(8.5)
    servers[1].send_signal(signal.SIGKILL); servers[1].wait()
    time.sleep(1.5)
    again = f"{DIR}/{c.name}-2b.flv"
    servers[1] = serve(ports[1], again, f"{KEY}-2")
    said = app.communicate(timeout=60)[1]
    left = [end_of(s) for s in servers]
    c.that(app.returncode == 0 and KEY not in said, "the app finished cleanly and never printed a key")
    count = [sum(1 for l in said.splitlines() if l.startswith(f"#{i} ") and "Phase.Live" in l) for i in (1, 2, 3)]
    c.that(count == [1, 2, 1], f"they went live {count} times: only the lost one connected again")
    steady(c, "first", out[0], left[0]); steady(c, "third", out[2], left[2]); steady(c, "second, new connection", again, left[1])
    a, b, d = ({h for _, h in hashes(p)} for p in (out[0], out[2], again))
    c.that(len(a & b) >= min(len(a), len(b)) - 15 and len(d & a) >= len(d) - 3, f"one encoder for all: {len(a & b)} of {len(a)} pictures are the same in the first and third, {len(d & a)} of {len(d)} in the second")
    p = packets(out[0])
    rate = sum(x[1] for x in p[1:]) * 8 / (p[-1][0] - p[0][0]) / 1000
    c.that(3000 * 0.85 < rate < 3000 * 1.1, f"{rate:.0f} Kbps, which is what Twitch, the most limited of them, takes")
    keys = [t for t, _, k in p if k]
    c.that(max(y - x for x, y in zip(keys, keys[1:])) < 2.05, "a keyframe at least every 2 s")


def several_refused(c, port):
    """Nobody listens at the second address."""
    out = f"{DIR}/{c.name}.flv"
    server = serve(port, out, f"{KEY}-1")
    app = streams([port, port + 1], "--seconds", "8", "--quality", "720p30")
    said = app.communicate(timeout=60)[1]
    left = end_of(server)
    c.that(app.returncode == 0 and any(l.startswith("#2") and "Failed" in l for l in said.splitlines()), "the second failed at once, and the stream went on")
    steady(c, "first", out, left)


def several_slow(c, port):
    """The second server stops reading for five seconds, as on a network that is far too slow."""
    out = [f"{DIR}/{c.name}-{i}.flv" for i in (1, 2)]
    servers = [serve(port + i, o, f"{KEY}-{i + 1}") for i, o in enumerate(out)]
    app = streams([port, port + 1], "--seconds", "20", "--quality", "1080p30")
    time.sleep(6)
    servers[1].send_signal(signal.SIGSTOP)
    time.sleep(5)
    servers[1].send_signal(signal.SIGCONT)
    said = app.communicate(timeout=60)[1]
    left = [end_of(s) for s in servers]
    steady(c, "first", out[0], left[0])
    lost = {i: max(int(l.split(" dropped ")[1].split()[0]) for l in said.splitlines() if l.startswith(f"#{i} ") and " dropped " in l) for i in (1, 2)}
    c.that(lost[1] <= 3 and lost[2] > 20, f"{lost[2]} pictures were skipped for the slow one and {lost[1]} for the other")
    c.that(sum("Phase.Live" in l for l in said.splitlines()) == 2, "neither connection was given up")
    bad = subprocess.run(["ffmpeg", "-v", "warning", "-i", out[1], "-f", "null", "-"], capture_output=True, text=True).stderr.strip()
    v = packets(out[1])
    c.that(not bad and v[-1][0] - v[0][0] > 17, f"what the slow one got decodes, and goes on to the end" if not bad else f"complaints: {bad[:300]}")


def several_delay(c, port):
    """Two servers, a delay of three seconds, and privacy mode. The second connection dies while the
    cards go out and comes back. What was discarded must reach neither."""
    hold, mp4 = 3, f"{DIR}/{c.name}.mp4"
    out = [f"{DIR}/{c.name}-{i}.flv" for i in (1, 2)]
    servers = [serve(port + i, o, f"{KEY}-{i + 1}") for i, o in enumerate(out)]
    app = streams([port, port + 1], "--seconds", "22", "--quality", "720p30", "--record", mp4, "--look", look(c, effects={"zoom": False}, privacy={"delay": hold}), "--private", "9,11")
    # Later than a wrong key would show, and while the cards go out.
    time.sleep(11)
    servers[1].send_signal(signal.SIGKILL); servers[1].wait()
    again = f"{DIR}/{c.name}-2b.flv"
    servers[1] = serve(port + 1, again, f"{KEY}-2")
    said = app.communicate(timeout=60)[1]
    left = [end_of(s) for s in servers]
    c.that(app.returncode == 0 and sum(l.startswith("#2") and "Phase.Live" in l for l in said.splitlines()) == 2, "the second came back by itself")
    whole(c, out[0], left[0], hold)
    steady(c, "second, new connection", again, left[1])
    rec = shown(mp4)
    press = next(t for t, f in rec if is_card(f)) + packets(mp4)[0][0]
    for name, path in (("first", out[0]), ("second", out[1]), ("second, new connection", again)):
        made = [t for _, t in made_at(path, mp4)]
        c.that(len(made) > 60 and not [t for t in made if press - hold < t < press], f"{name}: none of its {len(made)} pictures of the screen are from the {hold} s before privacy mode")
    a = made_at(out[0], mp4)
    b = made_at(again, mp4)
    c.that(a and b and len({t for _, t in a} & {t for _, t in b}) > 60, "and both see the same pictures afterwards")


def protected(c, port):
    """Records this Mac's own display twice while a cyan test window opens. Only on request: it needs
    screen recording permission and shows that window for a few seconds. The recordings are deleted."""
    app = f"{DIR}/Target.app/Contents"
    os.makedirs(app + "/MacOS")
    subprocess.run(["swiftc", os.path.join(ROOT, "scripts", "test-target.swift"), "-o", app + "/MacOS/Target"], check=True)
    open(app + "/Info.plist", "w").write('<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>test.bloodcast.target</string><key>CFBundleExecutable</key><string>Target</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/></dict></plist>')
    runs = []
    for name, ids in (("open", []), ("safe", [{"id": "test.bloodcast.target", "name": "Target"}])):
        path = f"{DIR}/{name}.json"
        json.dump({"effects": {"zoom": False}, "protected": ids}, open(path, "w"))
        runs.append(subprocess.Popen([APP, "stream", "-", "--seconds", "8", "--source", "display", "--look", path, "--record", f"{DIR}/{name}.mp4"], stdin=subprocess.DEVNULL, stderr=subprocess.PIPE))
        time.sleep(1.7)
    subprocess.run(["open", "-g", "-n", f"{DIR}/Target.app", "--args", "4"], check=True)
    for r in runs: r.communicate(timeout=60)
    found = []
    for name in ("open", "safe"):
        fs = shown(f"{DIR}/{name}.mp4", 240, 135)
        found.append((sum(1 for _, f in fs if sum(1 for i in range(0, len(f), 3) if f[i] < 60 and f[i + 1] > 215 and f[i + 2] > 215) > 40), len(fs)))
        os.remove(f"{DIR}/{name}.mp4")
    c.that(found[0][0] > 60, f"without protection the window is in {found[0][0]} of {found[0][1]} frames")
    c.that(found[1][1] > 150 and found[1][0] == 0, f"with protection it is in {found[1][0]} of {found[1][1]}")


CASES = {
    "x-1080p30": lambda c: media(c, 19351, "1080p30", "x", 1920, 1080, 30, 9000, 3),
    "youtube-720p60": lambda c: media(c, 19352, "720p60", "youtube", 1280, 720, 60, 6000, 2),
    "twitch-720p30": lambda c: media(c, 19353, "720p30", "twitch", 1280, 720, 30, 3000, 2),
    "reconnect": lambda c: reconnect(c, 19354),
    "privacy": lambda c: privacy(c, 19355),
    "camera-circle": lambda c: camera(c, 19357, "circle"),
    "camera-rounded": lambda c: camera(c, 19358, "rounded"),
    "no-server": lambda c: refused(c, 19356),
    "ignored": lambda c: ignored(c, 19359),
    "key-first": lambda c: key_first(c, 19360),
    "zoom": lambda c: zoom(c, 19361),
    "corners": lambda c: corners(c, 0),
    "covered": lambda c: covered(c, 0),
    "recording": lambda c: tape(c, 19362),
    "layouts": lambda c: layouts(c, 0),
    "late-gpu": lambda c: late(c, 0),
    "webcam-aside": lambda c: aside(c, 0),
    "backgrounds": lambda c: rooms(c, 0),
    "nobody": lambda c: nobody(c, 0, 40, room="Blur"),
    "nobody-bokeh": lambda c: nobody(c, 0, 60, cam_mode="Bokeh"),
    "modes": lambda c: modes(c, 0),
    "lamps": lambda c: lamps(c, 0),
    "filters-light": lambda c: filters(c, "light", 0),
    "filters-dark": lambda c: filters(c, "dark", 0),
    "filters-tilted": lambda c: filters(c, "dark", 18),
    "faceless": lambda c: faceless(c, 0),
    "only-camera": lambda c: face(c, 0),
    "delay": lambda c: delay(c, 19363),
    "delay-sound": lambda c: delay_sound(c, 19364),
    "delay-twice": lambda c: delay_twice(c, 19365),
    "delay-reconnect": lambda c: delay_reconnect(c, 19366),
    "several": lambda c: several(c, 19370),
    "several-refused": lambda c: several_refused(c, 19373),
    "several-slow": lambda c: several_slow(c, 19375),
    "several-delay": lambda c: several_delay(c, 19377),
    "protected": lambda c: protected(c, 0),
}


def main():
    names = sys.argv[1:] or [n for n in CASES if n != "protected"]
    checks = [Check(n) for n in names]
    room = threading.Semaphore(3)
    def go(c):
        try:
            with room: CASES[c.name](c)
        except Exception as e: c.that(False, f"{type(e).__name__}: {e}")
    threads = [threading.Thread(target=go, args=(c,)) for c in checks]
    for t in threads: t.start()
    for t in threads: t.join()
    # One that never got its stream would keep its port, and the next run would talk to it.
    for s in SERVERS:
        if s.poll() is None: s.kill()
    for c in checks: print(("PASS " if c.ok else "FAIL ") + c.name); print("\n".join(c.lines))
    print(f"Recordings: {DIR}")
    sys.exit(0 if all(c.ok for c in checks) else 1)


main()
