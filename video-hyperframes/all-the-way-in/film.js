(() => {
  // three:three
  var { AddEquation, AdditiveBlending, Box2, BoxGeometry, BufferAttribute, BufferGeometry, Camera, ClampToEdgeWrapping, Color, CustomBlending, CylinderGeometry, DataTexture, DataUtils, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, FloatType, GLSL3, Group, HalfFloatType, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix3, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, NoColorSpace, NoToneMapping, Object3D, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, Path, PerspectiveCamera, PlaneGeometry, RGBAFormat, RedFormat, Scene, ShaderMaterial, Shape, ShapeGeometry, ShapeUtils, Sphere, SphereGeometry, SrcAlphaFactor, TorusGeometry, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer } = window.THREE;

  // src/timing.js
  var FPS = 60;
  var W = 1920;
  var H = 1080;
  var BPM = 120;
  var BEAT = FPS * 60 / BPM;
  var BAR = BEAT * 4;
  if (!Number.isInteger(BEAT)) throw new Error(`${BPM} BPM is ${BEAT} frames a beat. Pick a tempo that gives a whole number.`);
  var S = {
    city: 0,
    room: 115,
    mac: 210,
    sea: 900,
    stage: 1260,
    glass: 1620,
    film: 1980,
    source: 2220,
    // The way out, a beat and a half for each world.
    outSource: 2850,
    outFilm: 2886,
    outGlass: 2925,
    outStage: 2970,
    outSea: 3015,
    outMac: 3060,
    outRoom: 3105,
    outCity: 3150,
    end: 3300
  };
  var HIT = {
    tap: 98,
    // on the window
    live: 300,
    // Start Streaming
    effects: 795,
    ocean: 840,
    surface: 960,
    dodge: 1080,
    leap: 1200,
    moon: 1230,
    curtain: 1590,
    tapGlass: 1650,
    split: 1680,
    // one beam becomes four
    broken: 1770,
    back: 1860,
    dot: 1950,
    record: 2010,
    future: 2190,
    quote: 2430,
    // the words of the film, in the code
    line: 2700,
    // one click, and then nothing
    out: 2850,
    // two and a half seconds later
    wave: 3180,
    // the city turns red
    address: 3540
  };
  var FRAMES = 3600;
  var LENGTH = FRAMES / FPS;

  // src/engine/ease.js
  var clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  var mix = (a, b, u) => a + (b - a) * u;
  var span = (x, a, b) => clamp((x - a) / (b - a));
  var smooth = (u) => u * u * (3 - 2 * u);
  var smoother = (u) => u * u * u * (u * (6 * u - 15) + 10);
  var step = (x, a, b) => smooth(span(x, a, b));
  var inQuad = (u) => u * u;
  var outQuad = (u) => 1 - (1 - u) ** 2;
  var inCubic = (u) => u ** 3;
  var outCubic = (u) => 1 - (1 - u) ** 3;
  var inOutCubic = (u) => u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
  var spring = (t, hz = 3, damp = 0.35) => {
    if (t <= 0) return 0;
    const w = hz * 2 * Math.PI;
    if (damp >= 1) return 1 - (1 + w * t) * Math.exp(-w * t);
    const d = w * Math.sqrt(1 - damp * damp);
    return 1 - Math.exp(-damp * w * t) * (Math.cos(d * t) + damp * w / d * Math.sin(d * t));
  };
  var track = (x, keys) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [b, vb, e] = keys[i];
      if (x < b) {
        const [a, va] = keys[i - 1];
        const u = (e || smooth)((x - a) / (b - a));
        return Array.isArray(vb) ? vb.map((v, k) => va[k] + (v - va[k]) * u) : va + (vb - va) * u;
      }
    }
    return keys[keys.length - 1][1];
  };
  var glide = (keys) => {
    const n = keys.length;
    const x = keys.map((k) => k[0]);
    const y = keys.map((k) => k[1]);
    const d = [];
    const m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (x[i + 1] - x[i - 1]) / ((2 * x[i + 1] - x[i] - x[i - 1]) / d[i - 1] + (x[i + 1] + x[i] - 2 * x[i - 1]) / d[i]);
    keys.forEach((k, i) => {
      if (k[2] !== void 0) m[i] = k[2];
    });
    return (t) => {
      if (t <= x[0]) return y[0] + m[0] * (t - x[0]);
      if (t >= x[n - 1]) return y[n - 1] + m[n - 1] * (t - x[n - 1]);
      let i = 0;
      while (t > x[i + 1]) i++;
      const h = x[i + 1] - x[i];
      const u = (t - x[i]) / h;
      const u2 = u * u;
      const u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1];
    };
  };
  var hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  var halton = (i, b) => {
    let f = 1;
    let r = 0;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  };

  // src/engine/stage.js
  var VERT = (
    /* glsl */
    `
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`
  );
  var tri = new BufferGeometry();
  tri.setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
  tri.boundingSphere = new Sphere(new Vector3(), 1e9);
  var Pass = class {
    constructor(frag, uniforms = {}, options = {}) {
      this.u = uniforms;
      this.material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT, fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 o;
${frag}`, uniforms, depthTest: false, depthWrite: false, ...options });
      this.mesh = new Mesh(tri, this.material);
      this.mesh.frustumCulled = false;
      this.scene = new Scene();
      this.scene.add(this.mesh);
      this.cam = new Camera();
    }
    draw(renderer, target2) {
      renderer.setRenderTarget(target2);
      renderer.render(this.scene, this.cam);
    }
  };
  var target = (w, h, type2, filter = LinearFilter, depth = false) => new WebGLRenderTarget(w, h, { type: type2, format: RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false, colorSpace: NoColorSpace });
  var ADD = { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor };
  var LEVELS = 6;
  var Stage = class {
    constructor(canvas, width2, height2, scale = 1) {
      this.width = width2;
      this.height = height2;
      this.scale = scale;
      this.w = Math.round(width2 * scale);
      this.h = Math.round(height2 * scale);
      const r = new WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
      r.setPixelRatio(1);
      r.setSize(this.w, this.h, false);
      r.outputColorSpace = LinearSRGBColorSpace;
      r.toneMapping = NoToneMapping;
      r.autoClear = false;
      r.info.autoReset = true;
      this.renderer = r;
      this.stills = /* @__PURE__ */ new Map();
      this.wide = 1;
      this.sample = target(this.w, this.h, HalfFloatType, NearestFilter, true);
      this.extra = target(this.w, this.h, HalfFloatType, LinearFilter, true);
      this.sum = target(this.w, this.h, FloatType, NearestFilter);
      this.glow = [];
      this.glowUp = [];
      for (let i = 0; i < LEVELS; i++) {
        const w = Math.max(2, Math.round(this.width / 2 ** (i + 1)));
        const h = Math.max(2, Math.round(this.height / 2 ** (i + 1)));
        this.glow.push(target(w, h, HalfFloatType));
        this.glowUp.push(target(w, h, HalfFloatType));
      }
      this.add = new Pass("uniform sampler2D a; uniform float k; void main() { o = min(max(texelFetch(a, ivec2(gl_FragCoord.xy), 0), 0.0), 60.0) * k; }", { a: { value: this.sample.texture }, k: { value: 1 } }, ADD);
      this.copy = new Pass("uniform sampler2D a; uniform float k; void main() { o = vec4(texture(a, vUv).rgb * k, 1.0); }", { a: { value: null }, k: { value: 1 } });
      this.down = new Pass(
        /* glsl */
        `
      uniform sampler2D a; uniform vec2 px; uniform float first; uniform float knee;
      vec3 t(vec2 d) { vec3 c = textureLod(a, vUv + d * px, 0.0).rgb; if (first > 0.5) { float m = max(c.r, max(c.g, c.b)); c *= max(m - knee, 0.0) / max(m, 1e-4); c = min(c, 12.0); } return c; }
      void main() {
        vec3 c = t(vec2(0)) * 0.125;
        c += (t(vec2(-1,-1)) + t(vec2(1,-1)) + t(vec2(-1,1)) + t(vec2(1,1))) * 0.125;
        c += (t(vec2(-2,0)) + t(vec2(2,0)) + t(vec2(0,-2)) + t(vec2(0,2))) * 0.0625;
        c += (t(vec2(-2,-2)) + t(vec2(2,-2)) + t(vec2(-2,2)) + t(vec2(2,2))) * 0.03125;
        o = vec4(c, 1.0);
      }`,
        { a: { value: null }, px: { value: new Vector2() }, first: { value: 0 }, knee: { value: 1 } }
      );
      this.up = new Pass(
        /* glsl */
        `
      uniform sampler2D a, b; uniform vec2 px; uniform float mixIn;
      vec3 t(vec2 d) { return textureLod(a, vUv + d * px, 0.0).rgb; }
      void main() {
        vec3 c = t(vec2(0)) * 4.0 + (t(vec2(-1,0)) + t(vec2(1,0)) + t(vec2(0,-1)) + t(vec2(0,1))) * 2.0 + t(vec2(-1,-1)) + t(vec2(1,-1)) + t(vec2(-1,1)) + t(vec2(1,1));
        o = vec4(c / 16.0 * mixIn + textureLod(b, vUv, 0.0).rgb, 1.0);
      }`,
        { a: { value: null }, b: { value: null }, px: { value: new Vector2() }, mixIn: { value: 1 } }
      );
      this.print = new Pass(
        /* glsl */
        `
      uniform sampler2D a, g; uniform vec2 res; uniform float frame, bloom, grain, vig, fringe, fade, scale; uniform vec3 fadeTo;
      float h(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
      vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      vec3 at(vec2 uv) { return texture(a, uv).rgb; }
      void main() {
        vec2 c = vUv - 0.5; c.x *= res.x / res.y;
        float r2 = dot(c, c);
        vec3 col = at(vUv);
        if (fringe > 0.0) { vec2 d = (vUv - 0.5) * r2 * fringe; col.r = at(vUv + d).r; col.b = at(vUv - d).b; }
        col += texture(g, vUv).rgb * bloom;
        col *= 1.0 - vig * smoothstep(0.15, 1.25, r2);
        // Light that is too bright for the screen turns white, as it does on film, instead of clipping.
        float over = max(max(col.r, max(col.g, col.b)) - 1.0, 0.0);
        col = min(col + over * 0.35, 1.0);
        col = mix(col, fadeTo, fade);
        vec3 s = enc(col);
        vec2 q = floor(gl_FragCoord.xy / scale);
        float n = h(vec3(q, frame)) + h(vec3(q + 71.3, frame)) - 1.0;
        float l = dot(s, vec3(0.3, 0.59, 0.11));
        s += n * grain * mix(1.0, 0.35, l);
        s += (h(vec3(gl_FragCoord.xy, frame + 9.0)) + h(vec3(gl_FragCoord.yx + 31.7, frame)) - 1.0) / 255.0;
        o = vec4(s, 1.0);
      }`,
        { a: { value: this.sum.texture }, g: { value: null }, res: { value: new Vector2(this.w, this.h) }, frame: { value: 0 }, bloom: { value: 0.1 }, grain: { value: 0.02 }, vig: { value: 0.2 }, fringe: { value: 0 }, fade: { value: 0 }, fadeTo: { value: new Color(0, 0, 0) }, scale: { value: scale } }
      );
      this.sum.texture.minFilter = this.sum.texture.magFilter = LinearFilter;
    }
    /** Draws the frame at `t` seconds. `quality` scales the number of pictures it is made of. */
    frame(t, film2, quality = 1) {
      const r = this.renderer;
      const whole = Math.floor(t * FPS + 1e-6);
      const n = Math.max(1, Math.round(film2.samples(whole) * quality));
      r.setRenderTarget(this.sum);
      r.setClearColor(0, 0);
      r.clear(true, false, false);
      this.add.u.k.value = 1 / n;
      const shutter = film2.shutter ? film2.shutter(whole) : 0.55;
      for (let i = 0; i < n; i++) {
        film2.draw(picture(i, n, whole, shutter), this);
        this.add.u.k.value = 1 / n;
        this.add.draw(r, this.sum);
      }
      const p = film2.print(whole);
      this.bloom(p.knee ?? 1);
      const u = this.print.u;
      u.g.value = this.glowUp[0].texture;
      u.frame.value = whole;
      u.bloom.value = p.bloom ?? 0.1;
      u.grain.value = p.grain ?? 0.018;
      u.vig.value = p.vig ?? 0.15;
      u.fringe.value = p.fringe ?? 0;
      u.fade.value = p.fade ?? 0;
      this.print.draw(r, null);
      return n;
    }
    /**
     * Frame `f` of a shot as a texture, in light, before grain and glow, so that it can be a thing in another shot: a card, a page, the
     * screen of a phone. Made of `n` pictures the first time and then kept. Ask for it before you draw anything else in `draw`.
     * There is no pointer in it, unless `hand` is true. `wide` shows that many times more of the shot's world on every side: for a
     * picture in a round hole, what is above and below the frame.
     */
    still(shot, f, n = 96, hand = false, wide = 1) {
      const all = this.stills.get(shot) ?? this.stills.set(shot, /* @__PURE__ */ new Map()).get(shot);
      const key = wide === 1 ? f : `${f}, ${wide} times as wide`;
      if (!all.has(key)) {
        const r = this.renderer;
        const was = this.bare;
        const wideWas = this.wide;
        this.bare = !hand;
        this.wide = wide;
        const sum = target(this.w, this.h, FloatType, NearestFilter);
        const to2 = new WebGLRenderTarget(this.w, this.h, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: NoColorSpace });
        to2.texture.anisotropy = 8;
        r.setRenderTarget(sum);
        r.setClearColor(0, 0);
        r.clear(true, false, false);
        for (let i = 0; i < n; i++) {
          shot.draw(picture(i, n, f, 0), this);
          this.add.u.k.value = 1 / n;
          this.add.draw(r, sum);
        }
        this.copy.u.a.value = sum.texture;
        this.copy.u.k.value = 1;
        this.copy.draw(r, to2);
        sum.dispose();
        this.bare = was;
        this.wide = wideWas;
        all.set(key, to2);
      }
      return all.get(key).texture;
    }
    /** Lets go of a still that has been copied somewhere else. */
    forget(shot, f) {
      const all = this.stills.get(shot);
      all?.get(f)?.dispose();
      all?.delete(f);
    }
    bloom(knee) {
      const r = this.renderer;
      let src = this.sum;
      for (let i = 0; i < LEVELS; i++) {
        this.down.u.a.value = src.texture;
        this.down.u.px.value.set(1 / this.glow[i].width / 2, 1 / this.glow[i].height / 2);
        this.down.u.first.value = i === 0 ? 1 : 0;
        this.down.u.knee.value = knee;
        this.down.draw(r, this.glow[i]);
        src = this.glow[i];
      }
      let last = this.glow[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) {
        this.up.u.a.value = last.texture;
        this.up.u.b.value = this.glow[i].texture;
        this.up.u.px.value.set(1 / last.width, 1 / last.height);
        this.up.u.mixIn.value = 0.9;
        this.up.draw(r, this.glowUp[i]);
        last = this.glowUp[i];
      }
    }
    /** Clears the picture being taken to a linear colour. */
    clear(color, to2 = this.sample) {
      this.renderer.setRenderTarget(to2);
      this.renderer.setClearColor(color, 1);
      this.renderer.clear(true, true, false);
    }
  };
  var picture = (i, n, whole, shutter) => ({
    i,
    n,
    whole,
    // The shutter opens on the frame, so nothing from before a cut gets in.
    x: whole + shutter * ((i + 0.5) / n),
    px: [halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5],
    lens: disk(halton(i + 1, 2), halton(i + 1, 3)),
    light: [halton(i + 1, 11), halton(i + 1, 13)],
    sky: [halton(i + 1, 17), halton(i + 1, 3)],
    seed: halton(i + 1, 2)
  });
  function disk(u, v) {
    const a = 2 * u - 1;
    const b = 2 * v - 1;
    if (a === 0 && b === 0) return [0, 0];
    const [r, th] = Math.abs(a) > Math.abs(b) ? [a, Math.PI / 4 * (b / a)] : [b, Math.PI / 2 - Math.PI / 4 * (a / b)];
    return [r * Math.cos(th), r * Math.sin(th)];
  }
  var V = Vector3;
  var Cam = class {
    constructor(o = {}) {
      this.pos = new V(0, 0, 10);
      this.look = new V(0, 0, 0);
      this.up = new V(0, 1, 0);
      this.roll = 0;
      this.fov = 35;
      this.focus = 0;
      this.lens = 0;
      this.near = 0.05;
      this.far = 400;
      this.c = new PerspectiveCamera();
      this.right = new V();
      this.top = new V();
      this.front = new V();
      Object.assign(this, o);
    }
    /** Looks at a point from `d` away: `yaw` goes round it, `el` goes up. In radians. */
    orbit(x, y, z, d, yaw = 0, el = 0) {
      this.look.set(x, y, z);
      this.pos.set(x + Math.sin(yaw) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(yaw) * Math.cos(el) * d);
      this.focus = d;
      return this;
    }
    /** Sets it up for one sample. */
    aim(s, stage) {
      const c = this.c;
      this.front.copy(this.look).sub(this.pos);
      const dist = this.front.length();
      this.front.normalize();
      this.right.crossVectors(this.front, this.up).normalize();
      this.top.crossVectors(this.right, this.front);
      if (this.roll) {
        const [a, b] = [Math.cos(this.roll), Math.sin(this.roll)];
        const r = this.right.clone();
        this.right.multiplyScalar(a).addScaledVector(this.top, b);
        this.top.multiplyScalar(a).addScaledVector(r, -b);
      }
      const f = this.focus || dist;
      const [lx, ly] = [s.lens[0] * this.lens, s.lens[1] * this.lens];
      const e = c.matrixWorld;
      e.makeBasis(this.right, this.top, this.front.clone().negate());
      const p = this.pos.clone().addScaledVector(this.right, lx).addScaledVector(this.top, ly);
      e.setPosition(p);
      c.matrixWorldInverse.copy(e).invert();
      c.matrixAutoUpdate = false;
      c.matrixWorldAutoUpdate = false;
      const y = 1 / Math.tan(this.fov * Math.PI / 360) / (stage.wide ?? 1);
      const x = y / (stage.width / stage.height);
      const { near, far: far2 } = this;
      const m = c.projectionMatrix.elements;
      m.fill(0);
      m[0] = x;
      m[5] = y;
      m[8] = -(x * lx) / f + 2 * s.px[0] * 1.15 / stage.w;
      m[9] = -(y * ly) / f + 2 * s.px[1] * 1.15 / stage.h;
      m[10] = -(far2 + near) / (far2 - near);
      m[11] = -1;
      m[14] = -2 * far2 * near / (far2 - near);
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      return c;
    }
    /** Where a point lands in the frame, in pixels from the top left. */
    spot(v, stage) {
      const d = v.clone().sub(this.pos);
      const y = 1 / Math.tan(this.fov * Math.PI / 360) / (stage.wide ?? 1);
      const z = d.dot(this.front);
      return [(d.dot(this.right) * y / z / (stage.width / stage.height) * 0.5 + 0.5) * stage.width, (0.5 - d.dot(this.top) * y / z * 0.5) * stage.height];
    }
    /** How many pixels something of size `r` is when it is at `v`. */
    size(r, v, stage) {
      return r * stage.height / 2 / (stage.wide ?? 1) / Math.tan(this.fov * Math.PI / 360) / Math.max(1e-3, v.clone().sub(this.pos).dot(this.front));
    }
  };
  var full = (fov, h = H) => h / 2 / Math.tan(fov * Math.PI / 360);
  var Page = class {
    constructor() {
      this.c = new OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -1e3, 1e3);
      this.x = 0;
      this.y = 0;
      this.zoom = 1;
      this.roll = 0;
    }
    aim(s, stage) {
      const c = this.c;
      c.position.set(this.x, this.y, 0);
      c.rotation.z = this.roll;
      c.zoom = this.zoom / (stage.wide ?? 1);
      c.updateMatrixWorld();
      c.updateProjectionMatrix();
      const e = c.projectionMatrix.elements;
      e[12] += 2 * s.px[0] * 1.1 / stage.w;
      e[13] += 2 * s.px[1] * 1.1 / stage.h;
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      return c;
    }
  };
  var num = (hex) => {
    const n = typeof hex === "string" ? parseInt(hex.replace("#", ""), 16) : hex;
    if (!(n >= 0)) throw new Error("A colour is missing here. Colours are numbers like 0x2563eb: is there a typo in the name of one?");
    return n;
  };
  var lin = (hex) => {
    const h = num(hex);
    const c = (v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return new Color().setRGB(c(h >> 16 & 255), c(h >> 8 & 255), c(h & 255), LinearSRGBColorSpace);
  };
  var over = (a, b, k) => {
    const [p, q] = [num(a), num(b)];
    const m = (s) => Math.round((q >> s & 255) + ((p >> s & 255) - (q >> s & 255)) * k);
    return m(16) << 16 | m(8) << 8 | m(0);
  };

  // src/engine/film.js
  var LOOKS = {
    // Filmed through a lens: a little glow, grain, darker corners, colours that part towards the edge.
    lens: { bloom: 0.1, knee: 1, grain: 0.02, vig: 0.2, fringe: 6e-3 },
    // The same with small text in it, which would come apart in its colours.
    text: { bloom: 0.1, knee: 1, grain: 0.02, vig: 0.2, fringe: 2e-3 },
    // Flat artwork stays flat: there is no lens in front of it.
    flat: { bloom: 0, knee: 1, grain: 0.012, vig: 0, fringe: 0 },
    // Black and white has no colour anywhere, the lens included.
    mono: { bloom: 0.1, knee: 1, grain: 0.03, vig: 0.25, fringe: 0 }
  };
  var named = (l) => typeof l === "string" ? LOOKS[l] : l;
  var turn = (from2, to2, a, b) => (f) => {
    const u = Math.min(1, Math.max(0, (f - a) / (b - a)));
    const [x, y] = [named(from2), named(to2)];
    return Object.fromEntries(Object.keys(y).map((k) => [k, x[k] + (y[k] - x[k]) * u]));
  };
  var Film = class {
    constructor(cuts, { near = () => 1 } = {}) {
      this.cuts = cuts;
      this.near = near;
      cuts.forEach((c, i) => {
        if (i && c.at <= cuts[i - 1].at) throw new Error(`Cut ${i} is at frame ${c.at}, which is not after the one before it.`);
      });
    }
    on(f) {
      let on = this.cuts[0];
      for (const c of this.cuts) if (f >= c.at) on = c;
      return on;
    }
    samples(f) {
      const n = this.on(f).pictures ?? 64;
      return typeof n === "function" ? n(f) : n;
    }
    shutter(f) {
      return this.on(f).shutter ?? 0.55;
    }
    print(f) {
      const l = this.on(f).look ?? "lens";
      return named(typeof l === "function" ? l(f) : l);
    }
    draw(s, stage) {
      stage.wide = 1 / this.near(s.x);
      this.on(s.whole).shot.draw(s, stage);
      stage.wide = 1;
    }
  };
  var landing = (list) => (x) => {
    let k = 1;
    for (const [f, a] of list) if (x > f && x < f + 90) k += a * (1 - Math.exp((f - x) / 3)) * (1 - smoother(span(x, f + 9, f + 90)));
    return k;
  };
  var busy = (list, usual = 64) => (f) => {
    for (const [a, b, n] of list) if (f >= a && f < b) return n;
    return usual;
  };
  function run(film2) {
    const scale = Number(new URLSearchParams(location.search).get("scale")) || window.devicePixelRatio || 1;
    const stage = new Stage(document.getElementById("film"), W, H, scale);
    const frame = (t, q = 1) => stage.frame(Math.min(Math.max(t, 0), LENGTH - 1 / FPS), film2, q);
    window.film = { stage, film: film2, frame, FPS, FRAMES, W, H, shots: S };
    let last = -1;
    window.addEventListener("hf-seek", (e) => {
      const t = e.detail.time;
      const playing = !window.__HF_RENDER_CAPTURE_MODE && t > last && t - last < 0.12;
      last = t;
      frame(t, playing ? 0.15 : 1);
    });
    if (document.querySelector("[data-composition-id]")) frame(0, 0.2);
  }

  // three:three/examples/jsm/libs/fflate.module.js
  var { unzlibSync } = window.THREE;

  // three:three/examples/jsm/loaders/SVGLoader.js
  var { SVGLoader } = window.THREE;

  // src/data/glyphs.json
  var glyphs_default = window.DATA["src/data/glyphs.json"];

  // src/engine/type.js
  var cache = /* @__PURE__ */ new Map();
  var named2 = (face) => {
    if (!glyphs_default[face]) throw new Error(`There is no typeface ${JSON.stringify(face)}. fonts.config.mjs has: ${Object.keys(glyphs_default).join(" ")}`);
    return glyphs_default[face];
  };
  function polygons(face, ch, n = 6) {
    const key = `${face}|${ch}|${n}`;
    if (cache.has(key)) return cache.get(key);
    const F = named2(face);
    const raw2 = F.g[ch];
    if (!raw2) throw new Error(`No glyph for ${JSON.stringify(ch)} in ${face}. Add it to extra in fonts.config.mjs, then npm run fonts.`);
    const k = 1 / F.upm;
    const loops = [];
    let cur = null;
    let [px, py] = [0, 0];
    for (const m of raw2[1].matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const v = m[2].trim() ? m[2].trim().split(/\s+/).map((s) => Number(s) * k) : [];
      if (m[1] === "M") {
        cur = [[v[0], v[1]]];
        loops.push(cur);
        [px, py] = v;
      } else if (m[1] === "L") {
        cur.push([v[0], v[1]]);
        [px, py] = v;
      } else if (m[1] === "Q") {
        const [cx, cy, x, y] = v;
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          const w = 1 - u;
          cur.push([w * w * px + 2 * w * u * cx + u * u * x, w * w * py + 2 * w * u * cy + u * u * y]);
        }
        [px, py] = [x, y];
      } else if (m[1] === "C") {
        const [ax, ay, bx, by, x, y] = v;
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          const w = 1 - u;
          cur.push([w ** 3 * px + 3 * w * w * u * ax + 3 * w * u * u * bx + u ** 3 * x, w ** 3 * py + 3 * w * w * u * ay + 3 * w * u * u * by + u ** 3 * y]);
        }
        [px, py] = [x, y];
      }
    }
    const clean = loops.map((l) => l.filter((p, i) => {
      const q = l[(i + l.length - 1) % l.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6;
    })).filter((l) => l.length > 2);
    const area = (l) => l.reduce((s, p, i) => {
      const q = l[(i + 1) % l.length];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2;
    const inside2 = (p, l) => {
      let r = false;
      for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
        if (l[i][1] > p[1] !== l[j][1] > p[1] && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r;
      }
      return r;
    };
    const all = clean.map((line2) => ({ line: line2, a: area(line2) })).sort((a, b) => Math.abs(b.a) - Math.abs(a.a));
    const out = [];
    if (all.length) {
      const sign = Math.sign(all[0].a);
      for (const l of all) if (Math.sign(l.a) === sign) out.push({ line: sign > 0 ? l.line : [...l.line].reverse(), holes: [], a: Math.abs(l.a) });
      for (const l of all) if (Math.sign(l.a) !== sign) {
        const home2 = out.filter((o) => inside2(l.line[0], o.line)).sort((a, b) => a.a - b.a)[0];
        if (home2) home2.holes.push(sign > 0 ? l.line : [...l.line].reverse());
      }
    }
    cache.set(key, out);
    return out;
  }
  var metrics = (face) => {
    const F = named2(face);
    return { cap: F.cap / F.upm, xh: F.xh / F.upm, asc: F.asc / F.upm, desc: F.desc / F.upm };
  };
  function layout(face, text2, track3 = 0) {
    const F = named2(face);
    const k = 1 / F.upm;
    const glyphs = [];
    let x = 0;
    const cs = [...text2];
    cs.forEach((ch, i) => {
      const g = F.g[ch];
      if (!g) throw new Error(`No glyph for ${JSON.stringify(ch)} in ${face}. Add it to extra in fonts.config.mjs, then npm run fonts.`);
      const w = g[0] * k;
      glyphs.push({ ch, x, w, i });
      x += w + track3 + (F.k[ch + cs[i + 1]] || 0) * k;
    });
    return { glyphs, width: x - track3 };
  }
  var flat = /* @__PURE__ */ new Map();
  function triangles(face, ch, n) {
    const key = `${face}|${ch}|${n}`;
    if (flat.has(key)) return flat.get(key);
    const pos = [];
    for (const { line: line2, holes } of polygons(face, ch, n)) {
      const v2 = (l) => l.map((p) => new Vector2(p[0], p[1]));
      const [a, b] = [v2(line2), holes.map(v2)];
      const pts = [a, ...b].flat();
      for (const t of ShapeUtils.triangulateShape(a, b)) for (const i of t) pos.push(pts[i].x, pts[i].y);
    }
    flat.set(key, pos);
    return pos;
  }
  var ENDS = { left: 0, center: 0.5, right: 1 };
  function part(align) {
    const k = ENDS[align] ?? align;
    if (!Number.isFinite(k)) throw new Error(`align is 0 (left), 0.5 (center) or 1 (right), not ${JSON.stringify(align)}`);
    return k;
  }
  function line(face, text2, { size: size2 = 1, align = 0, track: track3 = 0, n = 6, x = 0, y = 0 } = {}) {
    const l = layout(face, text2, track3);
    const dx = x - l.width * size2 * part(align);
    const pos = [];
    const g = [];
    for (const gl of l.glyphs) {
      if (gl.ch === " ") continue;
      const t = triangles(face, gl.ch, n);
      for (let i = 0; i < t.length; i += 2) {
        pos.push(dx + (gl.x + t[i]) * size2, y + t[i + 1] * size2, 0);
        g.push(gl.i, dx + (gl.x + gl.w / 2) * size2, y);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geo.setAttribute("g", new Float32BufferAttribute(g, 3));
    geo.userData = { width: l.width * size2, layout: l };
    return geo;
  }
  function solid(face, ch, { size: size2 = 1, depth = 0.3, bevel = 0.012, n = 10, seg = 3 } = {}) {
    const shapes = polygons(face, ch, n).map(({ line: line2, holes }) => {
      const s = new Shape(line2.map((p) => new Vector2(p[0] * size2, p[1] * size2)));
      s.holes = holes.map((h) => new Path(h.map((p) => new Vector2(p[0] * size2, p[1] * size2))));
      return s;
    });
    const geo = new ExtrudeGeometry(shapes, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 1, steps: 1 });
    geo.translate(0, 0, -depth + bevel);
    return smoothSides(geo);
  }
  function smoothSides(geo) {
    const p = geo.attributes.position;
    const nor = geo.attributes.normal;
    const map = /* @__PURE__ */ new Map();
    const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
    for (let i = 0; i < p.count; i++) {
      const k = key(i);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
    const out = new Float32Array(p.count * 3);
    const a = new Vector3();
    const b = new Vector3();
    const s = new Vector3();
    for (const ids of map.values()) for (const i of ids) {
      a.fromBufferAttribute(nor, i);
      s.set(0, 0, 0);
      for (const j of ids) {
        b.fromBufferAttribute(nor, j);
        if (a.dot(b) > 0.72) s.add(b);
      }
      s.normalize();
      out[i * 3] = s.x;
      out[i * 3 + 1] = s.y;
      out[i * 3 + 2] = s.z;
    }
    geo.setAttribute("normal", new BufferAttribute(out, 3));
    return geo;
  }

  // assets/mark.svg
  var mark_default = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 325">\n  <path id="body" fill="#ff3b30" d="M110.000 10.000 C132.000 53.000 180.890 122.401 202.978 178.188 A100 100 0 1 1 17.022 178.188 C39.110 122.401 88.000 53.000 110.000 10.000Z"/>\n  <circle id="dot" fill="#ffffff" cx="110" cy="215" r="37.5"/>\n</svg>\n';

  // src/engine/mark.js
  var warn = (text2) => console.warn(`assets/mark.svg: ${text2}`);
  var loader = new SVGLoader();
  var read = loader.parse(mark_default);
  var lost = [...new Set([...read.xml.querySelectorAll("text, image, foreignObject")].map((n) => `<${n.nodeName}>`))];
  if (lost.length) warn(`${lost.join(" and ")} can't be read, so it is not in the mark. Turn words into outlines and pictures into shapes.`);
  if (read.xml.querySelector("[filter]")) warn("its filter (a shadow or a blur) is left out. Let the film light it.");
  function paint(css, path2) {
    if (!/^\s*url\(/.test(css)) {
      const g2 = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
      g2.fillStyle = "#000";
      g2.fillStyle = /^\s*currentcolor/i.test(css) ? path2.userData.style.color ?? "#000" : css;
      g2.fillRect(0, 0, 1, 1);
      const [r, y, b, a] = g2.getImageData(0, 0, 1, 1).data;
      return { hex: r << 16 | y << 8 | b, a: a / 255 };
    }
    const { map } = SVGLoader.createFillMaterial(Object.create(path2, { userData: { value: { ...path2.userData, style: { ...path2.userData.style, fill: css } } } }));
    if (!map) {
      warn(`${css} is neither a colour nor a gradient, so that part is grey.`);
      return { hex: 8421504, a: 1 };
    }
    const { gradients, transform } = path2.userData;
    const g = gradients[/#([^"')\s]+)/.exec(css)[1]];
    if (g.type === "linearGradient") {
      const to2 = transform.clone();
      if (g.gradientUnits === "objectBoundingBox") {
        const back = transform.clone().invert();
        const b = new Box2().setFromPoints(path2.subPaths.flatMap((q) => q.getPoints(48)).map((v) => v.clone().applyMatrix3(back)));
        const z = b.getSize(new Vector2());
        to2.multiply(new Matrix3().set(z.x, 0, b.min.x, 0, z.y, b.min.y, 0, 0, 1));
      }
      if (g.gradientTransform) to2.multiply(g.gradientTransform);
      const [dx, dy] = [g.x2 - g.x1, g.y2 - g.y1];
      const l = dx * dx + dy * dy || 1e-9;
      if (to2.determinant()) map.matrix.set(dx / l, dy / l, -(g.x1 * dx + g.y1 * dy) / l, 0, 0, 0.5, 0, 0, 1).multiply(to2.invert());
    }
    const px = map.image.getContext("2d").getImageData(0, 0, map.image.width, map.image.height).data;
    const mean = (k) => {
      let t = 0;
      for (let i = k; i < px.length; i += 4) t += px[i];
      return Math.round(t * 4 / px.length);
    };
    return { hex: mean(0) << 16 | mean(1) << 8 | mean(2), a: 1, map };
  }
  function traced(box3, draw) {
    const size2 = box3.getSize(new Vector2());
    const k = 1400 / Math.max(size2.x, size2.y);
    const [w, h] = [Math.ceil(size2.x * k), Math.ceil(size2.y * k)];
    const sheet = () => {
      const g = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
      g.setTransform(k, 0, 0, k, -box3.min.x * k, -box3.min.y * k);
      return g;
    };
    const a = draw(sheet).getImageData(0, 0, w, h).data;
    const loops = trace((i, j) => i < 0 || j < 0 || i >= w || j >= h ? 0 : a[(j * w + i) * 4 + 3] / 255, w, h).map((l) => thin(l, 0.12).map(([x, y]) => new Vector2(x / k + box3.min.x, y / k + box3.min.y))).filter((l) => l.length > 3);
    return nest(loops);
  }
  var linesOf = (subPaths) => subPaths.map((s) => ({ pts: s.getPoints(48), closed: s.autoClose || s.curves.length && s.getPoint(0).distanceTo(s.getPoint(1)) < 1e-6 }));
  var lay = (g, lines) => {
    g.beginPath();
    for (const l of lines) {
      l.pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p.x, p.y));
      if (l.closed) g.closePath();
    }
  };
  var nib = (g, st) => Object.assign(g, { lineWidth: st.strokeWidth, lineCap: st.strokeLineCap || "butt", lineJoin: st.strokeLineJoin || "miter", miterLimit: st.strokeMiterLimit || 4 });
  var around = (lines) => new Box2().setFromPoints(lines.flatMap((l) => l.pts));
  function outlined(subPaths, st) {
    const lines = linesOf(subPaths);
    return traced(around(lines).expandByScalar(st.strokeWidth * 2), (sheet) => {
      const g = nib(sheet(), st);
      lay(g, lines);
      g.stroke();
      return g;
    });
  }
  function cut(shapes, node) {
    const lines = shapes.flatMap((s) => {
      const { shape: shape2, holes } = s.extractPoints(40);
      return [shape2, ...holes];
    }).map((pts) => ({ pts, closed: true }));
    const box3 = around(lines);
    const cuts = cutters(node).filter((c) => !c.covers(box3));
    if (!cuts.length) return shapes;
    return traced(box3.expandByScalar(box3.getSize(new Vector2()).length() * 0.01), (sheet) => {
      const g = sheet();
      lay(g, lines);
      g.fill("evenodd");
      for (const c of cuts) {
        const m = sheet();
        for (const { subPaths, userData: { style: st, node: n } } of c.paths) {
          lay(m, linesOf(subPaths));
          if (c.clip) {
            m.fill(n.getAttribute("clip-rule") || "nonzero");
            continue;
          }
          const own = (css, much) => {
            m.fillStyle = m.strokeStyle = /url\(/.test(css) ? "#fff" : css;
            m.globalAlpha = (much ?? 1) * (st.opacity ?? 1);
          };
          if (st.fill && st.fill !== "none") {
            own(st.fill, st.fillOpacity);
            m.fill(st.fillRule || "nonzero");
          }
          if (st.stroke && st.stroke !== "none") {
            own(st.stroke, st.strokeOpacity);
            nib(m, st).stroke();
          }
        }
        if (!c.clip && !c.alpha) {
          const p = m.getImageData(0, 0, m.canvas.width, m.canvas.height);
          const d = p.data;
          for (let i = 0; i < d.length; i += 4) d[i + 3] *= (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          m.putImageData(p, 0, 0);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = "destination-in";
        g.drawImage(m.canvas, 0, 0);
      }
      return g;
    });
  }
  function cutters(node) {
    const out = [];
    for (let n = node; n?.getAttribute; n = n.parentNode) for (const kind of ["clip-path", "mask"]) {
      const id = /url\(\s*["']?#([^"')]+)/.exec(n.getAttribute(kind) || n.style?.getPropertyValue(kind) || "")?.[1];
      const by = id && [...read.xml.querySelectorAll("[id]")].find((n2) => n2.id === id);
      if (!by) continue;
      if (/objectBoundingBox/.test(`${by.getAttribute("clipPathUnits")}${by.getAttribute("maskContentUnits")}`)) {
        warn(`the ${by.nodeName} #${id} is given in shares of its box, which is not read. Compare the mark with the original.`);
        continue;
      }
      const at = [by.getAttribute("transform")];
      for (let p = n; p?.getAttribute; p = p.parentNode) at.unshift(p.getAttribute("transform"));
      const { paths } = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${at.map((t) => `<g transform="${t ?? ""}">`).join("")}${by.innerHTML}${"</g>".repeat(at.length)}</svg>`);
      const clip = kind === "clip-path";
      const alpha = /alpha/.test(`${by.getAttribute("mask-type")}${by.getAttribute("style")}`);
      const covers = (box3) => {
        if (paths.length !== 1) return false;
        const { style: st } = paths[0].userData;
        if (!clip && (paint(st.fill ?? "#000", paths[0]).a * (st.fillOpacity ?? 1) * (st.opacity ?? 1) < 1 || !alpha && paint(st.fill ?? "#000", paths[0]).hex !== 16777215)) return false;
        const lines = linesOf(paths[0].subPaths);
        if (lines.length !== 1) return false;
        const b = around(lines);
        const z = b.getSize(new Vector2());
        return Math.abs(Math.abs(ShapeUtils.area(lines[0].pts)) - z.x * z.y) < z.x * z.y * 1e-3 && b.expandByScalar(z.length() * 1e-3).containsBox(box3);
      };
      out.push({ clip, alpha, paths, covers });
    }
    return out;
  }
  function trace(at, w, h) {
    const next = /* @__PURE__ */ new Map();
    const cut2 = (a, b) => (0.5 - a) / (b - a);
    for (let j = -1; j < h; j++) for (let i = -1; i < w; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const n = (a > 0.5 ? 1 : 0) | (b > 0.5 ? 2 : 0) | (c > 0.5 ? 4 : 0) | (d > 0.5 ? 8 : 0);
      if (n === 0 || n === 15) continue;
      const e = [() => [i + cut2(a, b), j], () => [i + 1, j + cut2(b, c)], () => [i + cut2(d, c), j + 1], () => [i, j + cut2(a, d)]];
      const id = [`${i},${j},h`, `${i + 1},${j},v`, `${i},${j + 1},h`, `${i},${j},v`];
      const go = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] }[n];
      for (const [p, q] of go) next.set(id[p], [id[q], e[p]()]);
    }
    const out = [];
    while (next.size) {
      const loop = [];
      let k = next.keys().next().value;
      while (next.has(k)) {
        const [to2, p] = next.get(k);
        next.delete(k);
        loop.push([p[0] + 0.5, p[1] + 0.5]);
        k = to2;
      }
      if (loop.length > 8) out.push(loop);
    }
    return out;
  }
  function thin(l, e) {
    const keep = new Uint8Array(l.length);
    const far2 = Math.floor(l.length / 2);
    const run2 = (a, b) => {
      const [p, q] = [l[a], l[b % l.length]];
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const n = Math.hypot(dx, dy) || 1;
      let [m, at] = [e, -1];
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((l[i][0] - p[0]) * dy - (l[i][1] - p[1]) * dx) / n;
        if (d > m) {
          m = d;
          at = i;
        }
      }
      if (at > 0) {
        keep[at] = 1;
        run2(a, at);
        run2(at, b);
      }
    };
    keep[0] = keep[far2] = 1;
    run2(0, far2);
    run2(far2, l.length);
    return l.filter((_, i) => keep[i]);
  }
  var inLoop = (x, y, l) => {
    let r = false;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > y !== l[j].y > y && x < (l[j].x - l[i].x) * (y - l[i].y) / (l[j].y - l[i].y) + l[i].x) r = !r;
    return r;
  };
  function nest(loops) {
    const depth = loops.map((l, i) => loops.filter((m, j) => j !== i && inLoop(l[0].x, l[0].y, m)).length);
    return loops.flatMap((l, i) => {
      if (depth[i] % 2) return [];
      const s = new Shape(l);
      s.holes = loops.filter((m, j) => depth[j] === depth[i] + 1 && inLoop(m[0].x, m[0].y, l)).map((m) => new Path(m));
      return [s];
    });
  }
  var raw = read.paths.flatMap((path2) => {
    const { style: st, node } = path2.userData;
    if (st.display === "none" || st.visibility === "hidden") return [];
    const near = node?.closest?.("[id]");
    const id = near && near !== read.xml ? near.id : "";
    const out = [];
    const add = (css, much, name, shapes) => {
      const c = paint(css, path2);
      out.push({ ...c, id: name, a: c.a * much * (st.opacity ?? 1), shapes: cut(shapes, node) });
    };
    if (st.fill && st.fill !== "none") add(st.fill, st.fillOpacity ?? 1, id, path2.toShapes());
    if (st.stroke && st.stroke !== "none" && st.strokeWidth > 0) add(st.stroke, st.strokeOpacity ?? 1, out.length && id ? `${id}-line` : id, outlined(path2.subPaths, st));
    return out;
  }).filter((p) => p.shapes.length && p.a > 4e-3);
  if (!raw.length) throw new Error("assets/mark.svg has nothing in it that can be drawn: it needs paths or shapes with a fill or a stroke.");
  raw.forEach((p, i) => {
    const n = raw.slice(0, i).filter((q) => q.was === p.id).length;
    p.was = p.id;
    if (p.id && n) p.id += `-${n + 1}`;
  });
  var FINE = 40;
  var cutUp = (s) => {
    const { shape: shape2, holes } = s.extractPoints(FINE);
    return [shape2, ...holes];
  };
  var drawn = raw.map((p) => ({ ...p, loops: p.shapes.map(cutUp) }));
  var box = new Box2().setFromPoints(drawn.flatMap((p) => p.loops.flat(2)));
  var mid = box.getCenter(new Vector2());
  var size = box.getSize(new Vector2());
  var K = 2 / Math.max(size.x, size.y);
  var parts = drawn.map((p) => {
    const shapes = p.loops.map((loops) => {
      const l = loops.map((q) => q.map((v) => new Vector2((v.x - mid.x) * K, (mid.y - v.y) * K)));
      if (ShapeUtils.area(l[0]) < 0) l[0].reverse();
      const s = new Shape(l[0]);
      s.holes = l.slice(1).map((h) => new Path(ShapeUtils.area(h) > 0 ? h.reverse() : h));
      return s;
    });
    const b = new Box2().setFromPoints(shapes.flatMap((s) => s.getPoints()));
    const m = b.getCenter(new Vector2());
    const z = b.getSize(new Vector2());
    const polys = shapes.map((q) => ({ line: q.getPoints(), holes: q.holes.map((h) => h.getPoints()) }));
    const grad = p.map && { map: p.map, at: p.map.matrix.clone().multiply(new Matrix3().set(1 / K, 0, mid.x, 0, -1 / K, mid.y, 0, 0, 1)) };
    const coat = grad && { glsl: "uniform sampler2D grad; uniform mat3 gradAt;", uniforms: { grad: { value: grad.map }, gradAt: { value: grad.at } }, paint: "return texture(grad, (gradAt * vec3(p.xy, 1.0)).xy).rgb;" };
    return { id: p.id, hex: p.hex, a: p.a, grad, coat, shapes, polys, flat: new ShapeGeometry(shapes, 1), mid: [m.x, m.y], r: Math.max(z.x, z.y) / 2, box: b };
  });
  var contains = (x, y) => parts.some((p) => p.polys.some((s) => inLoop(x, y, s.line) && !s.holes.some((h) => inLoop(x, y, h))));
  function solid2({ depth = 0.5, bevel = 0.03, part: part2, seg = 4 } = {}) {
    const g = new ExtrudeGeometry(part2 !== void 0 ? find(part2).shapes : parts.flatMap((p) => p.shapes), { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 1, steps: 1 });
    g.translate(0, 0, -depth / 2 + bevel);
    return smoothSides(g);
  }
  var find = (id) => {
    const p = parts.find((q, i) => q.id === id || i === id);
    if (!p) throw new Error(`The mark has no part ${JSON.stringify(id)}. It has: ${parts.map((q, i) => q.id || i).join(", ")}`);
    return p;
  };
  function inside(i) {
    for (let q = 0; q < 200; q++) {
      const [x, y] = [2 * hash(i * 3.1 + q * 7.7) - 1, 2 * hash(i * 5.3 + q * 3.9 + 0.7) - 1];
      if (contains(x, y)) return [x, y];
    }
    return parts[0].mid;
  }
  var SIDE = 1.4;
  var made;
  function field(n = 256) {
    if (made) return made;
    const segs = parts.flatMap((p) => p.polys.flatMap((s) => [s.line, ...s.holes].flatMap((l) => l.map((a, i) => {
      const b = l[(i + 1) % l.length];
      return [a.x, a.y, b.x - a.x, b.y - a.y];
    })))).filter((s) => s[2] || s[3]);
    const d = new Float32Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [x, y] = [(i + 0.5) / n * 2 * SIDE - SIDE, (j + 0.5) / n * 2 * SIDE - SIDE];
      let m = 1e9;
      for (const [ax, ay, ex, ey] of segs) {
        const [px, py] = [x - ax, y - ay];
        const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey)));
        const q = (px - ex * t) ** 2 + (py - ey * t) ** 2;
        if (q < m) m = q;
      }
      d[(j * n + i) * 4] = Math.sqrt(m) * (contains(x, y) ? -1 : 1);
    }
    made = new DataTexture(d, n, n, RGBAFormat, FloatType);
    made.minFilter = made.magFilter = LinearFilter;
    made.needsUpdate = true;
    return made;
  }
  var MARK_FIELD = (
    /* glsl */
    `
uniform sampler2D field;
const float SIDE = ${SIDE.toFixed(2)};
float mark2(vec2 p) { vec2 q = clamp(p, -SIDE + 0.01, SIDE - 0.01); return textureLod(field, q / (2.0 * SIDE) + 0.5, 0.0).r + length(p - q); }
float markSoft(vec2 p) {
  vec2 q = clamp(p, -SIDE + 0.03, SIDE - 0.03);
  float N = float(textureSize(field, 0).x);
  vec2 x = (q / (2.0 * SIDE) + 0.5) * N - 0.5; vec2 i = floor(x), f = x - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w2 = (4.0 - 6.0 * g * g + 3.0 * g * g * g) / 6.0, w3 = f * f * f / 6.0;
  vec2 s0 = w0 + w1, s1 = w2 + w3; vec2 a = (i - 0.5 + w1 / s0) / N, b = (i + 1.5 + w3 / s1) / N;
  float t = s0.y * (s0.x * textureLod(field, a, 0.0).r + s1.x * textureLod(field, vec2(b.x, a.y), 0.0).r) + s1.y * (s0.x * textureLod(field, vec2(a.x, b.y), 0.0).r + s1.x * textureLod(field, b, 0.0).r);
  return t + length(p - q);
}`
  );
  var MARK = {
    parts,
    part: Object.fromEntries(parts.filter((p) => p.id).map((p) => [p.id, p])),
    w: size.x * K / 2,
    // half its width and half its height
    h: size.y * K / 2,
    contains,
    solid: solid2,
    inside,
    field
  };

  // src/brand.js
  var brand = {
    name: "BloodCast",
    line: "The camera work is done for you.",
    url: "github.com/manish-raana/blood-cast",
    /** Said out loud by screen readers, and by index.html. */
    about: "BloodCast, a live streaming app for the Mac. One zoom that goes deeper with every click, down to the line of code that says when to go back out, and then all the way back out.",
    main: 16726832,
    ink: 1447447,
    paper: 16119287,
    deep: 7999250
  };

  // src/engine/flat.js
  var PRE = { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor };
  var wave = { at: { value: new Vector4() }, how: { value: new Vector4(0, 1, 1, 0) } };
  var CLIP = (
    /* glsl */
    `
uniform mat4 clipM[3]; uniform vec4 clipB[3]; // half width, half height, radius, on
uniform vec4 waveAt, waveHow;
in vec3 vW;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void clip() { for (int i = 0; i < 3; i++) if (clipB[i].w > 0.5) { vec2 c = (clipM[i] * vec4(vW, 1.0)).xy; if (box(c, clipB[i].xy, clipB[i].z) > 0.0) discard; } }
// The light catches the front of the wave.
vec3 lit(vec3 c) {
  if (waveHow.x == 0.0) return c;
  vec2 v = vW.xy - waveAt.xy; float r = length(v); float d = (r - waveAt.w) / waveHow.y;
  float slope = -exp(-d * d) * (2.0 * d * cos(d * 1.4) + 1.4 * sin(d * 1.4)) * waveHow.x / waveHow.y;
  float k = slope * dot(v / max(r, 1e-3), vec2(-0.6, 0.8)) * waveHow.z;
  return max(c * (1.0 + k) + vec3(max(k, 0.0) * 0.05), 0.0);
}`
  );
  var WAVE = (
    /* glsl */
    `
uniform vec4 waveAt, waveHow;
vec3 swell(vec3 w) {
  if (waveHow.x == 0.0) return w;
  float d = (distance(w.xy, waveAt.xy) - waveAt.w) / waveHow.y;
  w.z += waveHow.x * exp(-d * d) * cos(d * 1.4);
  return w;
}`
  );
  var boxVert = (
    /* glsl */
    `
uniform vec2 size; uniform float grow; out vec2 p; out vec3 vW;
${WAVE}
void main() { p = position.xy * (size + 2.0 * grow); vec4 w = modelMatrix * vec4(p, 0.0, 1.0); w.xyz = swell(w.xyz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
  );
  var boxFrag = (
    /* glsl */
    `
precision highp float;
uniform vec2 size; uniform float r, rim, blur, alpha, turn, hole; uniform vec4 fill, fill2, edge; uniform vec2 dir;
in vec2 p; out vec4 o;
${CLIP}
float erf(float x) { float a = abs(x); float t = 1.0 / (1.0 + 0.47047 * a); float y = 1.0 - t * (0.3480242 + t * (-0.0958798 + t * 0.7478556)) * exp(-a * a); return sign(x) * y; }
vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  clip();
  float d = box(p, size * 0.5, r);
  vec4 c = fill;
  if (dir != vec2(0.0)) { float k = clamp(dot(p / size, dir) + 0.5, 0.0, 1.0); c = vec4(dec(mix(enc(fill.rgb), enc(fill2.rgb), k)), mix(fill.a, fill2.a, k)); }
  if (blur > 0.0) c.a *= 0.5 - 0.5 * erf(d / blur * 1.1);
  else {
    if (d > 0.0) discard;
    if (hole > 0.0 && d < -hole) discard;
    // A ring that is only drawn part of the way round, from the top, clockwise.
    if (turn < 1.0) { float a = atan(p.x, p.y) / 6.2831853; if (a < 0.0) a += 1.0; float mid = min(size.x, size.y) * 0.5 - hole * 0.5; vec2 e = mid * vec2(sin(turn * 6.2831853), cos(turn * 6.2831853)); if (turn <= 0.0 || (a > turn && length(p - e) > hole * 0.5 && length(p - vec2(0.0, mid)) > hole * 0.5)) discard; }
    if (d > -rim) c = vec4(mix(c.rgb, edge.rgb, edge.a), max(c.a, edge.a));
  }
  c.a *= alpha;
  o = vec4(lit(c.rgb) * c.a, c.a);
}`
  );
  var typeVert = (
    /* glsl */
    `
out vec3 vW; ${WAVE}
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.xyz = swell(w.xyz); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
  );
  var typeFrag = (
    /* glsl */
    `
precision highp float; uniform vec4 fill; uniform float alpha; out vec4 o;
${CLIP}
void main() { clip(); float a = fill.a * alpha; o = vec4(lit(fill.rgb) * a, a); }`
  );
  var gradVert = typeVert.replace("out vec3 vW;", "out vec3 vW; out vec2 p;").replace("void main() {", "void main() { p = position.xy;");
  var gradFrag = (
    /* glsl */
    `
precision highp float; uniform vec4 fill; uniform float alpha, graded; uniform sampler2D grad; uniform mat3 gradAt; in vec2 p; out vec4 o;
${CLIP}
void main() { clip(); vec4 c = texture(grad, (gradAt * vec3(p, 1.0)).xy); c = mix(fill, vec4(c.rgb, c.a * fill.a), graded); float a = c.a * alpha; o = vec4(lit(c.rgb) * a, a); }`
  );
  var unit = new PlaneGeometry(1, 1);
  var fine = new PlaneGeometry(1, 1, 40, 32);
  var v4 = (hex, a = 1) => {
    const c = lin(hex);
    return new Vector4(c.r, c.g, c.b, a);
  };
  var order = 0;
  var shared = () => ({ clipM: { value: [0, 1, 2].map(() => new Matrix4()) }, clipB: { value: [0, 1, 2].map(() => new Vector4(0, 0, 0, 0)) }, waveAt: wave.at, waveHow: wave.how });
  function mesh(geo, vertexShader, fragmentShader, u, o) {
    const m = new Mesh(geo, new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: u, depthTest: o.depth ?? false, depthWrite: o.depth ?? false, side: DoubleSide, ...PRE }));
    m.renderOrder = order++;
    m.frustumCulled = false;
    m.u = u;
    m.fade = (a) => {
      u.alpha.value = a;
      m.visible = a > 2e-3;
      return m;
    };
    m.ink = (hex, hex2 = hex) => {
      if (u.graded) u.graded.value = 0;
      if (u.fill) {
        u.fill.value.copy(v4(hex, u.fill.value.w));
        u.fill2?.value.copy(v4(hex2, u.fill2.value.w));
      } else u.tint?.value.copy(v4(hex, u.tint.value.w));
      return m;
    };
    return m;
  }
  function box2(w, h, o = {}) {
    const u = {
      ...shared(),
      size: { value: new Vector2(w, h) },
      r: { value: o.r ?? 0 },
      rim: { value: o.rim ?? 0 },
      blur: { value: o.blur ?? 0 },
      grow: { value: (o.blur ?? 0) * 1.6 },
      alpha: { value: o.alpha ?? 1 },
      turn: { value: o.turn ?? 1 },
      hole: { value: o.hole ?? 0 },
      fill: { value: v4(o.fill ?? 16777215, o.a ?? 1) },
      fill2: { value: v4(o.fill2 ?? o.fill ?? 16777215, o.a2 ?? o.a ?? 1) },
      edge: { value: v4(o.edge ?? 16777215, o.edgeA ?? 0.08) },
      dir: { value: new Vector2(...o.dir ?? [0, 0]) }
    };
    const m = mesh(o.fine ? fine : unit, boxVert, boxFrag, u, o);
    m.size = (a, b) => {
      u.size.value.set(a, b);
      return m;
    };
    m.soft = (b) => {
      u.blur.value = b;
      u.grow.value = b * 1.6;
      return m;
    };
    return m;
  }
  var disc = (r, o = {}) => box2(r * 2, r * 2, { r, ...o });
  function type(face, text2, size2, hex, o = {}) {
    if (!(size2 > 0)) throw new Error("This goes: type(face, text, size, hex, { align, track, a, n })");
    const geo = o.geo ?? line(face, text2, { size: size2, align: o.align ?? 0, track: o.track ?? 0, n: o.n ?? 4 });
    const m = mesh(geo, typeVert, typeFrag, { ...shared(), fill: { value: v4(hex, o.a ?? 1) }, alpha: { value: o.alpha ?? 1 } }, o);
    m.width = geo.userData.width;
    return m;
  }
  var shape = (geo, hex, o = {}) => type("", "", 1, hex, { ...o, geo });
  function mark(r, { hex, inks, ...o } = {}) {
    const g = new Group();
    g.part = {};
    g.parts = MARK.parts.map((p, i) => {
      const own = inks?.[p.id] ?? inks?.[i] ?? hex;
      const m = p.grad && own === void 0 ? mesh(p.flat, gradVert, gradFrag, { ...shared(), fill: { value: v4(p.hex, o.a ?? p.a) }, alpha: { value: o.alpha ?? 1 }, graded: { value: 1 }, grad: { value: p.grad.map }, gradAt: { value: p.grad.at } }, o) : shape(p.flat, own ?? p.hex, { a: p.a, ...o });
      g.add(m);
      if (p.id) g.part[p.id] = m;
      return m;
    });
    g.fade = (a) => {
      for (const m of g.parts) m.fade(a);
      return g;
    };
    g.ink = (h) => {
      for (const m of g.parts) m.ink(h);
      return g;
    };
    g.scale.setScalar(r);
    return g;
  }
  var loader2 = new SVGLoader();
  var drawn2 = /* @__PURE__ */ new Map();
  function icon(svg, size2, hex, o = {}) {
    if (!drawn2.has(svg)) {
      const pos = [];
      for (const path2 of loader2.parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`).paths) {
        const st = path2.userData.style;
        const add = (g2) => {
          if (!g2) return;
          const q = g2.index ? g2.toNonIndexed() : g2;
          const a = q.attributes.position;
          for (let i = 0; i < a.count; i++) pos.push((a.getX(i) - 12) / 24, (12 - a.getY(i)) / 24, 0);
        };
        if (st.fill && st.fill !== "none") for (const s of path2.toShapes()) add(new ShapeGeometry(s, 12));
        if (st.stroke && st.stroke !== "none") for (const sub of path2.subPaths) add(SVGLoader.pointsToStroke(sub.getPoints(12), st, 8));
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute(pos, 3));
      drawn2.set(svg, g);
    }
    const m = shape(drawn2.get(svg), hex, o);
    m.scale.setScalar(size2);
    return m;
  }
  var PHOTO = (
    /* glsl */
    `
precision highp float; in vec2 p; out vec4 o; uniform vec2 size; uniform float r, alpha; uniform sampler2D map; uniform vec4 crop; ${CLIP}
void main() {
  clip(); float d = box(p, size * 0.5, r); if (d > 0.0) discard;
  vec4 c = texture(map, crop.xy + (p / size + 0.5) * crop.zw);
  o = vec4(lit(c.rgb), c.a) * alpha;
}`
  );
  function texture(pic) {
    if (pic.isTexture) return pic;
    if (!pic.texture) {
      const raw2 = unzlibSync(Uint8Array.from(atob(pic.px), (c) => c.charCodeAt(0)));
      const on = new Uint16Array(raw2.length);
      const lin8 = Array.from({ length: 256 }, (_, i) => {
        const v = i / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      for (let y = 0; y < pic.h; y++) for (let x = 0; x < pic.w; x++) {
        const [i, j] = [(y * pic.w + x) * 4, ((pic.h - 1 - y) * pic.w + x) * 4];
        const a = raw2[i + 3] / 255;
        for (let k = 0; k < 3; k++) on[j + k] = DataUtils.toHalfFloat(lin8[raw2[i + k]] * a);
        on[j + 3] = DataUtils.toHalfFloat(a);
      }
      const t = pic.texture = new DataTexture(on, pic.w, pic.h, RGBAFormat, HalfFloatType);
      t.generateMipmaps = true;
      t.minFilter = LinearMipmapLinearFilter;
      t.magFilter = LinearFilter;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
    return pic.texture;
  }
  function photo(pic, w, h, { r = 0, zoom = 1, at = [0.5, 0.5], ...o } = {}) {
    let [iw, ih] = [w, h];
    const crop = new Vector4();
    const m = mesh(unit, `out vec2 p; out vec3 vW; uniform vec2 size; ${WAVE} void main() { p = position.xy * size; vec4 q = modelMatrix * vec4(p, 0.0, 1.0); q.xyz = swell(q.xyz); vW = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`, PHOTO, { ...shared(), size: { value: new Vector2(w, h) }, r: { value: r }, alpha: { value: o.alpha ?? 1 }, map: { value: null }, crop: { value: crop } }, o);
    m.frame = (z, [x, y] = [0.5, 0.5]) => {
      const k = Math.max(w / iw, h / ih) * z;
      const [cw, ch] = [w / iw / k, h / ih / k];
      crop.set((1 - cw) * x, (1 - ch) * (1 - y), cw, ch);
      return m;
    };
    m.show = (p, z = zoom, a = at) => {
      const map = texture(p);
      [iw, ih] = [p.w ?? map.image.width, p.h ?? map.image.height];
      m.u.map.value = map;
      return m.frame(z, a);
    };
    return pic ? m.show(pic) : m;
  }
  var Panel = class _Panel extends Group {
    constructor(w, h) {
      super();
      this.w = w;
      this.h = h;
    }
    put(m, x, y, z = 0) {
      m.position.set(x - this.w / 2, this.h / 2 - y, z);
      this.add(m);
      return m;
    }
    at(x, y, z = 0) {
      return new Vector3(x - this.w / 2, this.h / 2 - y, z);
    }
    box(x, y, w, h, o = {}) {
      return this.put(box2(w, h, o), x + w / 2, y + h / 2, o.z ?? 0);
    }
    disc(x, y, r, o = {}) {
      return this.put(disc(r, o), x, y, o.z ?? 0);
    }
    /** `y` is the middle of the capitals, which is where most apps centre a line. */
    text(face, s, size2, x, y, hex, o = {}) {
      const m = metrics(face);
      return this.put(type(face, s, size2, hex, o), x, y + m.cap * size2 / 2, o.z ?? 0);
    }
    icon(svg, size2, x, y, hex, o = {}) {
      return this.put(icon(svg, size2, hex, o), x, y, o.z ?? 0);
    }
    photo(pic, x, y, w, h, o = {}) {
      return this.put(photo(pic, w, h, o), x + w / 2, y + h / 2, o.z ?? 0);
    }
    panel(x, y, w, h, z = 0) {
      return this.put(new _Panel(w, h), x + w / 2, y + h / 2, z);
    }
    /** Everything inside is cut to a rounded box around `node`. */
    clipTo(node, w, h, r) {
      this.clip = { node, w, h, r };
      return this;
    }
  };
  var inv = new Matrix4();
  function settle(root) {
    root.updateMatrixWorld(true);
    const walk = (n, list) => {
      if (n.clip) {
        inv.copy(n.clip.node.matrixWorld).invert();
        list = [...list.slice(-2), { m: inv.clone(), b: [n.clip.w / 2, n.clip.h / 2, n.clip.r, 1] }];
      }
      if (n.u?.clipB) for (let i = 0; i < 3; i++) {
        const c = list[i];
        if (c) {
          n.u.clipM.value[i].copy(c.m);
          n.u.clipB.value[i].set(...c.b);
        } else n.u.clipB.value[i].w = 0;
      }
      for (const k of n.children) walk(k, list);
    };
    walk(root, []);
  }

  // src/kit/window.js
  var arrow;
  var Pointer = class extends Group {
    constructor(size2 = 1) {
      super();
      if (!arrow) {
        const pts = [[0, 0], [0, 17.2], [4.1, 13.4], [6.9, 19.9], [10, 18.5], [7.2, 12.2], [12.6, 12]].map(([x, y]) => new Vector2(x, -y));
        const n = pts.length;
        const fat2 = pts.map((b, i) => {
          const d1 = b.clone().sub(pts[(i + n - 1) % n]).normalize();
          const d2 = pts[(i + 1) % n].clone().sub(b).normalize();
          const nn = new Vector2(-(d1.y + d2.y), d1.x + d2.x).normalize();
          return b.clone().addScaledVector(nn, -1.35 * Math.min(2.3, 1 / Math.max(0.35, nn.dot(new Vector2(-d1.y, d1.x)))));
        });
        arrow = [new ShapeGeometry(new Shape(pts)), new ShapeGeometry(new Shape(fat2))];
      }
      this.dark = box2(15, 21, { r: 6, blur: 6, fill: 0, a: 0.35 });
      this.dark.position.set(6, -11.5, 0);
      this.add(this.dark, shape(arrow[1], 16777215), shape(arrow[0], 723724));
      this.size = size2;
      this.scale.setScalar(size2);
    }
    /** `trips` is [[from, to, x, y, bow], ...]: it leaves on one frame and is there on another, in a slight bow. `clicks` are frames. */
    go(x, start, trips2, clicks = []) {
      let [px, py] = start;
      for (const [a, b, tx, ty, bow = 40] of trips2) {
        const u = span(x, a, b);
        const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
        px = mix(px, tx, e);
        py = mix(py, ty, e) + bow * Math.sin(Math.PI * e);
      }
      const at = clicks.reduce((m, c) => Math.abs(c - x) < Math.abs(m - x) ? c : m, -1e6);
      const press2 = x < at ? step(x, at - 4, at) : 1 - spring((x - at) / FPS, 4.5, 0.6);
      this.position.set(px, py, this.position.z);
      this.scale.setScalar(this.size * (1 - 0.16 * press2));
      return press2;
    }
  };
  var Click = class extends Group {
    constructor(r = 60, hex = 16777215) {
      super();
      this.r = r;
      this.add(this.ring = disc(1, { hole: 0.1, fill: hex }));
    }
    at(f, long = 30) {
      const u = clamp(f / long);
      const r = mix(6, this.r, outCubic(u));
      this.ring.size(r * 2, r * 2);
      this.ring.u.r.value = r;
      this.ring.u.hole.value = Math.max(0.6, 6 * (1 - u));
      this.ring.fade(f >= 0 && u < 1 ? 0.85 * (1 - u) : 0);
    }
  };
  var Digits = class extends Panel {
    constructor(face, size2, hex, form, { pitch = 1.2, wrap = [] } = {}) {
      const cap = metrics(face).cap * size2;
      const wide = type(face, "0", size2, hex).width;
      const parts2 = [...form].map((c) => ({ c, w: c === "0" ? wide : type(face, c, size2, hex).width }));
      const w = parts2.reduce((s, p) => s + p.w, 0);
      super(w, size2 * pitch);
      this.pitch = size2 * pitch;
      this.places = [];
      this.one = wide;
      this.clipTo(this, w + size2 * 0.2, cap * 1.42, 0);
      this.add(this.all = new Group());
      let x = -w / 2;
      for (const { c, w: cw } of parts2) {
        if (c === "0") {
          const digits = Array.from({ length: 10 }, (_, d) => {
            const m = type(face, String(d), size2, hex, { align: 0.5, n: 8 });
            m.position.set(x + cw / 2, -cap / 2, 0);
            this.all.add(m);
            return m;
          });
          this.places.push({ digits, base: -cap / 2, many: wrap[this.places.length] ?? 10 });
        } else {
          const m = type(face, c, size2, hex, { n: 8 });
          m.position.set(x, -cap / 2, 0);
          this.all.add(m);
        }
        x += cw;
      }
    }
    set(v) {
      this.places.forEach((p, i) => p.digits.forEach((m, d) => {
        let k = d - v[i];
        k -= Math.round(k / p.many) * p.many;
        m.position.y = p.base - k * this.pitch;
        m.fade(d < p.many ? 1 - smooth(clamp((Math.abs(k) - 0.15) / 0.6)) : 0);
      }));
    }
    /** Each place turns only while the one to its right goes from 9 to 0. Empty places in front take no room: it stays centred. */
    count(n, { zeros = false } = {}) {
      const N3 = this.places.length;
      this.set(this.places.map((_, i) => {
        const unit2 = 10 ** (N3 - 1 - i);
        const low = n / unit2;
        const whole = Math.floor(low + 1e-9);
        return i === N3 - 1 ? low % 10 : (whole + clamp((low - whole) * unit2 - (unit2 - 1))) % 10;
      }));
      if (zeros) return;
      let empty = 0;
      this.places.forEach((p, i) => {
        const gone = i < N3 - 1 ? clamp(10 ** (N3 - 1 - i) - n) : 0;
        if (gone > 0.5) p.digits.forEach((m) => m.fade(0));
        empty += gone;
      });
      this.all.position.x = -empty * this.one / 2;
    }
  };

  // src/hand.js
  var SIZE = 3.4;
  var Hand = class {
    constructor() {
      this.page = new Page();
      this.scene = new Scene();
      this.rings = [0, 1].map(() => {
        const c = new Click(120, 16777215);
        this.scene.add(c);
        return c;
      });
      this.body = new Group();
      this.body.add(this.arrow = new Pointer(SIZE));
      this.scene.add(this.body);
    }
    /**
     * Draws it with its tip at x, y, in pixels from the top left. `press` is how far down it is, `roll` how far it leans,
     * `rings` a list of [frames since the click, x, y, hex, radius].
     */
    draw(s, stage, x, y, { press: press2 = 0, roll = 0, size: size2 = 1, rings = [], show = true } = {}) {
      if (stage.bare) return;
      this.body.visible = show;
      this.body.position.set(x - W / 2, H / 2 - y, 0);
      this.body.rotation.z = roll;
      this.arrow.scale.setScalar(SIZE * size2 * (1 - 0.16 * press2));
      this.rings.forEach((c, i) => {
        const r = rings[i];
        c.visible = !!r && r[0] >= 0 && r[0] < 30;
        if (!c.visible) return;
        c.position.set(r[1] - W / 2, H / 2 - r[2], 0);
        c.ring.ink(r[3] ?? 16777215);
        c.r = r[4] ?? 120;
        c.at(r[0]);
      });
      settle(this.scene);
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.scene, this.page.aim(s, { w: stage.w, h: stage.h }));
    }
  };
  function pressed(x, clicks) {
    const at = clicks.reduce((m, c) => Math.abs(c - x) < Math.abs(m - x) ? c : m, -1e6);
    return x < at ? step(x, at - 4, at) : 1 - spring((x - at) / FPS, 4.5, 0.6);
  }
  var V2 = Vector3;
  function dive(cam, gate2, far2, u, turn2 = u) {
    const near = gate2.tall / 2 / Math.tan(cam.fov * Math.PI / 360);
    const away2 = far2.pos.clone().sub(gate2.at);
    const d0 = away2.length();
    const d = Math.exp(mix(Math.log(d0), Math.log(near), u));
    const k = clamp(turn2);
    const dir = away2.normalize().multiplyScalar(1 - k).addScaledVector(gate2.out, k).normalize();
    cam.pos.copy(gate2.at).addScaledVector(dir, d);
    const off = far2.look.clone().sub(gate2.at).multiplyScalar((1 - k) * Math.min(1, d / d0) ** 0.9);
    cam.look.copy(gate2.at).add(off);
    return cam;
  }
  var vec = (x, y, z) => new V2(x, y, z);

  // src/drop.js
  var TIP = 2.05;
  var LENS = 66 / 176;
  var A = Math.PI * 0.12;
  var K2 = 0.6;
  var SIDE2 = [[0, TIP], [0.22, 1.62], [Math.cos(A) - K2 * Math.sin(A), Math.sin(A) + K2 * Math.cos(A)], [Math.cos(A), Math.sin(A)]];
  var cubic = (u) => {
    const w = 1 - u;
    const f = (i) => w ** 3 * SIDE2[0][i] + 3 * w * w * u * SIDE2[1][i] + 3 * w * u * u * SIDE2[2][i] + u ** 3 * SIDE2[3][i];
    return [f(0), f(1)];
  };
  function width(y) {
    if (y <= -1 || y >= TIP) return 0;
    if (y < Math.sin(A)) return Math.sqrt(1 - y * y);
    let [a, b] = [0, 1];
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (cubic(m)[1] > y) a = m;
      else b = m;
    }
    return cubic((a + b) / 2)[0];
  }
  var contains2 = (x, y) => Math.abs(x) < width(y);
  function outline(n = 48) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const [x, y] = cubic(i / n);
      out.push([-x, y]);
    }
    for (let i = 0; i <= n * 2; i++) {
      const a = Math.PI - A + (Math.PI + 2 * A) * i / (n * 2);
      out.push([Math.cos(a), Math.sin(a)]);
    }
    for (let i = n - 1; i > 0; i--) out.push(cubic(i / n));
    return out;
  }
  function solidDrop(n = 96, round = 96) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (Math.PI / 2 + A) * (i / n);
      pts.push(new Vector2(Math.max(1e-4, Math.cos(a)), Math.sin(a)));
    }
    for (let i = n - 1; i >= 0; i--) {
      const [x, y] = cubic(i / n);
      pts.push(new Vector2(Math.max(1e-4, x), y));
    }
    return new LatheGeometry(pts, round);
  }
  function profile(n = 512) {
    const d = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const y = -1 + (TIP + 1) * i / (n - 1);
      const e = 2e-3;
      d[i * 4] = width(y);
      d[i * 4 + 1] = y > -0.95 ? (width(Math.min(y + e, TIP)) - width(y - e)) / (Math.min(y + e, TIP) - y + e) : 0;
    }
    const t = new DataTexture(d, n, 1, RGBAFormat, FloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }
  var DROP = (
    /* glsl */
    `
uniform sampler2D prof;
float drop(vec3 p) {
  float q = length(p.xz);
  if (p.y < 0.3681) return length(p) - 1.0;
  if (p.y > 2.05) return length(vec2(q, p.y - 2.05));
  vec2 t = textureLod(prof, vec2((p.y + 1.0) / 3.05 * 511.0 / 512.0 + 0.5 / 512.0, 0.5), 0.0).xy;
  return (q - t.x) / sqrt(1.0 + t.y * t.y);
}`
  );

  // src/worlds/city.js
  var R = 34;
  var PITCH = 1.7;
  var BLOCK = 6;
  var HOME = { at: new Vector3(7.65, 6.3, 27.86), out: new Vector3(0, 0, 1), tall: 0.42 };
  var TOWER = { z: -7, w: 3.6, d: 1.5, h: 26.6 };
  var noise2 = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [smooth(x - i), smooth(y - j)];
    const h = (a, b) => hash(a * 57 + b * 131 + 9);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  function plots(code) {
    const out = [];
    const n = Math.ceil(R * 2.1 / PITCH);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      if (i % BLOCK === 0 || j % BLOCK === 0) continue;
      const [x, z] = [i * PITCH, j * PITCH];
      if (!contains2(x * 1.035 / R, -z * 1.035 / R)) continue;
      const middle = Math.hypot(x, z) / R;
      if (middle < LENS + 0.03) continue;
      const seed = hash(i * 31 + j * 17 + 5);
      const [a, b] = [hash(i * 7 + j * 91), hash(i * 53 + j * 3)];
      const town = Math.max(0, noise2(i * 0.17 + 4, j * 0.17 + 8) - 0.42) * 2.4;
      const ring = Math.exp(-(((middle - 0.52) / 0.1) ** 2));
      let h = 0.9 + 1.9 * a + (town * 9 + ring * 5) * b ** 1.6;
      if (z > 26 && Math.abs(x - HOME.at.x) < 7) h = Math.min(h, 1.7 + a);
      const w = PITCH * (0.62 + 0.24 * hash(i + j * 77));
      const d = PITCH * (0.62 + 0.24 * hash(i * 13 + j));
      out.push([x, z, w, d, 0, h, seed]);
      if (h > 5) {
        out.push([x, z, w * 0.66, d * 0.66, h, h * 0.22, seed + 0.31]);
        if (b > 0.7) out.push([x, z, 0.06, 0.06, h * 1.22, 1.6, seed]);
      }
    }
    if (code) return [...out, [0, TOWER.z - TOWER.d / 2, TOWER.w, TOWER.d, 0, TOWER.h, 0.137]];
    const home2 = out.filter((p) => !(Math.abs(p[0] - HOME.at.x) < 1.9 && Math.abs(p[1] - (HOME.at.z - 1)) < 1.9));
    home2.push([HOME.at.x, HOME.at.z - 1.02, 2.7, 2, 0, 9.4, 0.37], [HOME.at.x, HOME.at.z - 1.1, 1.7, 1.2, 9.4, 1.1, 0.61]);
    return home2;
  }
  var AIR = (
    /* glsl */
    `
uniform vec3 eye; uniform float thick, day, red, redR, code, dim, pure; uniform vec4 home;
const vec3 NIGHT = vec3(0.00335, 0.00368, 0.00518);
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
float h1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 skyAt(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 night = mix(vec3(0.010, 0.027, 0.072), vec3(0.0014, 0.0042, 0.016), pow(y, 0.45));
  night += vec3(0.060, 0.030, 0.030) * exp(-y * 42.0);
  vec3 deep = mix(vec3(0.0085, 0.0075, 0.0160), vec3(0.0010, 0.0010, 0.0024), pow(y, 0.4)) + vec3(0.060, 0.008, 0.007) * exp(-y * 9.0);
  return mix(night, deep, code) * (1.0 - 0.9 * day);
}
// How much of the red has come this far. It leaves from the window as a ring.
float reach(vec3 w) { float soft = min(0.06 + 0.10 * redR, 0.6); return red * smoothstep(redR + soft, redR - soft, distance(w, home.xyz)); }
float edge(vec3 w) { float d = distance(w, home.xyz) - redR; float wide = min(0.10 + 0.085 * redR, 1.5); return red * exp(-d * d / (wide * wide)); }
vec3 air(vec3 c, vec3 w) {
  vec3 v = w - eye; float d = length(v);
  float g = 1.0 - exp(-d * thick);
  return mix(c, skyAt(vec3(v.x, abs(v.y) * 0.9, v.z) / d) * mix(1.0, 0.45, clamp(-v.y / d * 1.6, 0.0, 1.0)), g);
}`
  );
  var VERT2 = (
    /* glsl */
    `
in vec4 lot; in vec4 tall; uniform float flip, pure; uniform vec2 rough; uniform float sink;
out vec3 vW, vN; out vec2 vF; out vec4 vS;
void main() {
  vec3 p = position * vec3(lot.z, tall.y, lot.w) + vec3(lot.x, tall.x, lot.y);
  p.y *= 1.0 - pure;
  vN = normal; vW = p;
  bool side = abs(normal.x) > 0.5;
  vF = vec2(side ? -position.z * lot.w * sign(normal.x) : position.x * lot.z * sign(normal.z), p.y);
  vS = vec4(tall.z, side ? lot.w : lot.z, tall.x + tall.y, tall.y);
  if (flip < 0.0) { p.xz += rough * p.y; p.y = -p.y - sink; }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
  );
  var WALLS = (
    /* glsl */
    `
precision highp float; precision highp int;
in vec3 vW, vN; in vec2 vF; in vec4 vS; out vec4 o; uniform float flip; uniform sampler2D letters, text; uniform vec2 lines;
${AIR}
void main() {
  vec3 n = vN; float seed = vS.x; vec3 c = vec3(0.0);
  float r = reach(vW);
  vec3 wall = mix(vec3(0.10, 0.11, 0.14), vec3(0.17, 0.13, 0.12), step(0.5, fract(seed * 7.7))) * (0.6 + 0.6 * fract(seed * 31.0));
  if (n.y > 0.5) {
    c = wall * vec3(0.035, 0.045, 0.085);
    // Something on every roof.
    vec2 q = fract(vW.xz * 1.9 + seed * 9.0) - 0.5; c *= 0.6 + 0.8 * step(max(abs(q.x), abs(q.y)), 0.22);
    c += RED * r * (0.46 + 0.3 * h1(vec3(floor(vW.xz * 1.9), seed))) * (1.0 - 0.72 * code);
  } else if (code > 0.5) {
    // Characters for windows: the real lines of a real file, from the top down.
    vec2 cell = vec2(0.058, 0.118); float left = vF.x + vS.y * 0.5 - 0.09; float row = floor((vS.z - 0.10 - vF.y) / cell.y); float col = floor(left / cell.x);
    vec2 u = vec2(left / cell.x - col, 1.0 - fract((vS.z - 0.10 - vF.y) / cell.y));
    float a = 0.0; float kind = 0.0;
    if (col >= 0.0 && left < vS.y - 0.16 && row >= 0.0) {
      float at = mod(floor(seed * 7919.0) * 13.0 + row, lines.y);
      vec4 t = texelFetch(text, ivec2(int(col), int(at)), 0); float ch = floor(t.r * 255.0 + 0.5);
      if (ch > 0.5) { vec2 g = vec2(mod(ch, 16.0), floor(ch / 16.0)); a = textureGrad(letters, (g + vec2(u.x, 1.0 - u.y)) / vec2(16.0, 6.0) * vec2(1.0, -1.0) + vec2(0.0, 1.0), dFdx(vF) * 1.0, dFdy(vF) * 1.0).r; }
      kind = floor(t.g * 255.0 / 40.0 + 0.5);
    }
    float d = distance(vW, eye); float far = 1.0 / (1.0 + d * 0.05);
    vec3 ink = kind < 0.5 ? vec3(0.84, 0.80, 0.75) : kind < 1.5 ? vec3(0.16, 0.20, 0.34) : kind < 2.5 ? vec3(0.70, 0.52, 0.25) : kind < 3.5 ? vec3(1.0, 0.17, 0.12) : kind < 4.5 ? vec3(1.0, 0.45, 0.10) : RED * 2.4;
    c = wall * vec3(0.05) + ink * a * (0.7 + 1.5 * h1(vec3(row, floor(seed * 99.0), 3.0)) * far) * dim;
  } else {
    vec2 size = vec2(0.20 + 0.10 * fract(seed * 13.0), 0.30);
    vec2 g = vec2(vF.x / size.x + 60.0, vF.y / size.y); vec2 id = floor(g); vec2 u = fract(g);
    float k = h1(vec3(id, seed * 91.0)); float alive = 0.20 + 0.42 * fract(seed * 5.3);
    vec2 e = smoothstep(vec2(0.10, 0.16), vec2(0.13, 0.18), u) * smoothstep(vec2(0.90, 0.88), vec2(0.87, 0.86), u);
    float pane = e.x * e.y * (abs(u.x - 0.5) < 0.012 ? 0.3 : 1.0) * step(id.y * size.y + size.y, vS.z);
    vec3 warm = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.76, 0.46), h1(vec3(id.yx, seed)));
    vec3 tone = mix(warm, vec3(0.62, 0.80, 1.0), step(0.86, h1(vec3(id, seed + 4.0))));
    tone = mix(tone, RED * 1.5, r);
    float on = step(k, alive + 0.35 * r) * (0.35 + 1.5 * pow(h1(vec3(id, seed + 2.0)), 2.0));
    // A room behind the glass: walls, a ceiling with its lamp, and curtains in some.
    vec3 v = vW - eye; vec3 t = abs(n.x) > 0.5 ? vec3(-v.z * sign(n.x), v.y, abs(v.x)) : vec3(v.x * sign(n.z), v.y, abs(v.z));
    vec3 ray = vec3(t.xy / size, t.z / 0.42); vec3 at = vec3(u, 0.0);
    vec3 wallsAt = (step(0.0, ray) - at) / (ray + 1e-5); float hit = min(wallsAt.x, min(wallsAt.y, wallsAt.z)); vec3 q = at + ray * hit;
    float shade = hit == wallsAt.z ? 0.72 : hit == wallsAt.y ? (ray.y > 0.0 ? 1.25 : 0.35) : 0.52;
    shade += 1.2 * exp(-24.0 * dot(q - vec3(0.5, 0.95, 0.5), q - vec3(0.5, 0.95, 0.5)));
    float veil = step(0.55, h1(vec3(id, seed + 7.0))); shade = mix(shade, 0.8 - 0.25 * abs(sin(u.x * 40.0)), veil);
    c = wall * vec3(0.050, 0.058, 0.095) * (0.55 + 0.45 * n.z);
    c = mix(c, vec3(0.012, 0.016, 0.028), pane);
    // Nobody lives behind the red window but the one we visit. It has a frame.
    if (home.w > 0.0 && n.z > 0.5 && abs(vW.z - home.z) < 0.4) {
      vec2 q = abs(vW.xy - home.xy) - vec2(0.3733, 0.21); float m = max(q.x, q.y);
      vec2 w = abs(vW.xy + (0.5 - u) * size - home.xy) - vec2(0.3733, 0.21) - size * 0.5;
      if (max(w.x, w.y) < 0.0 || m < 0.035) { on = 0.0; pane = 0.0; c = wall * vec3(0.050, 0.058, 0.095) + (m < 0.035 ? vec3(0.028, 0.012, 0.012) : vec3(0.0)); }
    }
    c += tone * on * shade * pane * 1.15;
    // Streets light the walls from below.
    c += wall * mix(vec3(1.0, 0.52, 0.22), RED * 2.0, r) * exp(-vW.y * 1.0) * 0.62;
  }
  if (home.w > 0.0) { vec3 v = vW - home.xyz; c += (wall * 1.3 + 0.01) * RED * exp(-dot(v, v) * 7.0) * home.w * max(n.z, 0.1) * 0.55; }
  c += mix(RED, vec3(1.0, 0.8, 0.7), 0.22) * edge(vW) * 0.95;
  o = vec4(mix(air(c, vW), RED, pure), 1.0);
}`
  );
  var GROUND = (
    /* glsl */
    `
precision highp float; in vec3 vW; out vec4 o; uniform float time, size, pitch, mirror; uniform sampler2D shape; ${AIR}
float land(vec2 p) { return texture(shape, p / size / 4.4 + 0.5).r; } // more than 0.5 is on the island
float spot(vec2 p, vec2 r) { p /= r; return exp(-dot(p, p)); }
vec3 street(vec2 p, float along, float n) {
  // One avenue: lamps on both sides, and cars.
  float x = p.x; vec3 c = vec3(0.0);
  if (abs(x) > 1.1) return c;
  float z = mod(p.y, 1.7) - 0.85;
  c += vec3(1.0, 0.55, 0.22) * (spot(vec2(abs(x) - 0.62, z), vec2(0.30, 0.42)) * 0.62 + spot(vec2(abs(x) - 0.62, z), vec2(0.05, 0.05)) * 5.0);
  float side = x > 0.0 ? 1.0 : -1.0; float y = p.y * side - time * (0.034 + 0.012 * n) ; float id = floor(y / 1.15);
  float there = step(0.42, h1(vec3(id, n * 7.0, side + 3.0)));
  vec2 q = vec2(abs(x) - 0.26, (fract(y / 1.15) - 0.5) * 1.15);
  c += vec3(1.0, 0.93, 0.80) * there * (spot(q, vec2(0.075, 0.10)) * 5.5 + spot(q - vec2(0.0, 0.18), vec2(0.13, 0.34)) * 0.5);
  return c;
}
void main() {
  vec2 p = vW.xz; float s = land(p); float on = smoothstep(0.492, 0.508, s); float r = reach(vW);
  float big = pitch * 6.0; vec2 k = floor(p / big + 0.5);
  vec3 c = vec3(0.020, 0.014, 0.012) + vec3(0.16, 0.075, 0.030) * (1.0 - 0.6 * code);
  c += street(vec2(p.x - k.x * big, p.y), 0.0, k.x) + street(vec2(p.y - k.y * big, p.x), 1.0, k.y + 9.0);
  c = mix(c, RED * (0.62 + 0.8 * dot(c, vec3(0.3))), r);
  if (code > 0.5) c = vec3(0.0022, 0.0020, 0.0032);
  // The lens in the middle is all light.
  float d = length(p) / size; float lens = smoothstep(0.375, 0.371, d);
  vec3 white = vec3(0.95, 0.97, 1.0) * (0.55 + 0.35 * smoothstep(0.30, 0.0, d)); white *= 0.9 + 0.1 * smoothstep(0.02, 0.0, abs(fract(d * 16.0) - 0.5) - 0.44);
  c = mix(c, white * (1.0 - 0.992 * code), lens);
  c += edge(vW) * mix(RED, vec3(1.0, 0.8, 0.7), 0.4) * 1.6;
  // Water: what it mirrors has been drawn already, and shows through.
  vec3 v = normalize(eye - vW); float f = 0.04 + 0.96 * pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0);
  vec3 sea = mix(vec3(0.0030, 0.0055, 0.0125), skyAt(vec3(-v.x, v.y, -v.z)), f * 0.8) * (1.0 - 0.7 * code);
  float a = mix(1.0 - mirror * (0.35 + 0.55 * f), 1.0, on);
  c = mix(sea, c, on);
  float g = 1.0 - exp(-distance(eye, vW) * thick);
  c = air(c, vW);
  c = mix(c, mix(NIGHT, mix(RED, vec3(1.0), lens), on), pure);
  o = vec4(c, max(max(a, g), pure));
}`
  );
  var PLAIN = "out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
  var BULB = (
    /* glsl */
    `
in vec4 bulb; uniform float flip, lamp; uniform vec2 rough; out vec2 q; out vec3 vW; out float k;
void main() { q = position.xy; vec3 p = bulb.xyz; k = bulb.w; vW = p; if (flip < 0.0) { p.xz += rough * p.y; p.y = -p.y - 0.4; }
  vec4 c = viewMatrix * vec4(p, 1.0); c.xy += position.xy * lamp * bulb.w; gl_Position = projectionMatrix * c; }`
  );
  var GLOW = (
    /* glsl */
    `precision highp float; in vec2 q; in vec3 vW; in float k; out vec4 o; ${AIR}
void main() { float d = dot(q, q); if (d > 1.0 || pure > 0.98) discard; vec3 c = mix(vec3(1.0, 0.72, 0.42), RED * 1.2, reach(vW)) * 3.2 * (1.0 - 0.8 * code); o = vec4(air(c, vW), 1.0); }`
  );
  var SKY = (
    /* glsl */
    `precision highp float; in vec3 vW; out vec4 o; ${AIR}
void main() { vec3 d = normalize(vW - eye); vec3 c = skyAt(d);
  vec3 g = floor(d * 190.0); float s = h1(g); if (s > 0.9975 && d.y > 0.06) { vec3 e = fract(d * 190.0) - 0.5; c += vec3(0.8, 0.88, 1.0) * exp(-dot(e, e) * 26.0) * (s - 0.9975) * 260.0 * (1.0 - code); }
  o = vec4(c, 1.0); }`
  );
  function chart(n = 512) {
    const line2 = outline(64);
    const d = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [x, y] = [((i + 0.5) / n - 0.5) * 4.4, -((j + 0.5) / n - 0.5) * 4.4];
      let m = 1e9;
      for (let k = 0; k < line2.length; k++) {
        const [a, b] = [line2[k], line2[(k + 1) % line2.length]];
        const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
        const u = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)));
        m = Math.min(m, Math.hypot(x - a[0] - ex * u, y - a[1] - ey * u));
      }
      d[j * n + i] = 0.5 + (contains2(x, y) ? m : -m) * 1.2;
    }
    const t = new DataTexture(d, n, n, RedFormat, FloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  var City = class {
    constructor({ code = null } = {}) {
      const v = (value) => ({ value });
      const all = plots(!!code);
      this.u = {
        eye: v(new Vector3()),
        thick: v(44e-4),
        day: v(0),
        red: v(0),
        redR: v(0),
        code: v(code ? 1 : 0),
        dim: v(1),
        pure: v(0),
        home: v(new Vector4(HOME.at.x, HOME.at.y, HOME.at.z, 1)),
        flip: v(1),
        rough: v(new Vector2()),
        sink: v(0.4),
        lamp: v(0.075),
        time: v(0),
        size: v(R),
        pitch: v(PITCH),
        mirror: v(0.75),
        shape: v(chart()),
        letters: v(code?.letters ?? null),
        text: v(code?.text ?? null),
        lines: v(new Vector2(128, code?.lines ?? 1))
      };
      const mat = (vertexShader, fragmentShader, o = {}) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: this.u, side: DoubleSide, ...o });
      const block = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      const geo = new InstancedBufferGeometry();
      geo.setAttribute("position", block.attributes.position);
      geo.setAttribute("normal", block.attributes.normal);
      geo.setIndex(block.index);
      geo.setAttribute("lot", new InstancedBufferAttribute(new Float32Array(all.flatMap(([x, z, w, d]) => [x, z, w, d])), 4));
      geo.setAttribute("tall", new InstancedBufferAttribute(new Float32Array(all.flatMap(([, , , , y, h, s]) => [y, h, s, 0])), 4));
      geo.instanceCount = all.length;
      this.many = all.length;
      const add = (scene, g, m) => {
        const k = new Mesh(g, m);
        k.frustumCulled = false;
        scene.add(k);
        return k;
      };
      this.town = new Scene();
      add(this.town, geo, mat(VERT2, WALLS));
      const lamps = [];
      const shore = outline(150);
      for (let i = 0; i < shore.length; i++) {
        const [a, b] = [shore[i], shore[(i + 1) % shore.length]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * R;
        for (let k = 0; k < Math.max(1, Math.round(long / 0.85)); k++) {
          const u = k / Math.max(1, Math.round(long / 0.85));
          lamps.push((a[0] + (b[0] - a[0]) * u) * R * 0.992, 0.22, -(a[1] + (b[1] - a[1]) * u) * R * 0.992, 1);
        }
      }
      for (let i = 0; i < 110; i++) {
        const a = i / 110 * Math.PI * 2;
        lamps.push(Math.cos(a) * R * LENS * 1.02, 0.5, Math.sin(a) * R * LENS * 1.02, 1.3);
      }
      const dot = new InstancedBufferGeometry();
      dot.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      dot.setIndex([0, 1, 2, 0, 2, 3]);
      dot.setAttribute("bulb", new InstancedBufferAttribute(new Float32Array(lamps), 4));
      dot.instanceCount = lamps.length / 4;
      if (!code) add(this.town, dot, mat(BULB, GLOW));
      this.land = new Scene();
      this.ground = add(this.land, new PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat(PLAIN, GROUND, { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor }));
      this.ground.position.y = -0.2;
      this.sky = new Scene();
      this.dome = add(this.sky, new SphereGeometry(300, 32, 16), mat(PLAIN, SKY, { depthTest: false, depthWrite: false }));
    }
    /** `cam` has been aimed. */
    draw(s, stage, cam, { time = s.x, red = 0, redR = 0, glow = 1, thick = 44e-4, dim = 1, pure = 0, before = null } = {}) {
      const r = stage.renderer;
      const u = this.u;
      u.eye.value.copy(cam.pos);
      u.time.value = time;
      u.red.value = red;
      u.redR.value = redR;
      u.home.value.w = glow;
      u.thick.value = thick;
      u.dim.value = dim;
      u.pure.value = pure;
      this.dome.position.copy(cam.pos);
      stage.clear(new Color(0, 0, 0));
      r.setRenderTarget(stage.sample);
      r.render(this.sky, cam.c);
      if (u.code.value < 0.5) {
        u.flip.value = -1;
        u.rough.value.set(s.lens[0] * 0.1, s.lens[1] * 0.16);
        r.render(this.town, cam.c);
        u.flip.value = 1;
        r.clearDepth();
      }
      r.render(this.land, cam.c);
      before?.();
      r.render(this.town, cam.c);
    }
  };

  // src/worlds/city-in.js
  var CityIn = class {
    constructor(room2) {
      this.room = room2;
      this.city = new City();
      this.cam = new Cam({ fov: 34, near: 0.03, far: 900 });
      this.hand = new Hand();
      this.flat = new Scene();
      this.pane = photo(null, HOME.tall * (16 / 9), HOME.tall, { depth: true });
      this.pane.position.copy(HOME.at);
      this.pane.position.z += 0.022;
      this.beacon = disc(1, { fill: 16722460, depth: true });
      this.halo = disc(1, { fill: 16722460, blur: 1, depth: false });
      this.flat.add(this.pane, this.beacon, this.halo);
      const t = [0, 30, 62, 84, 98, 106];
      const way = [[-7.5, 15.4, 50], [-6.6, 15, 48], [1.6, 10.6, 42], [6.8, 6.9, 34.6], [7.5, 6.36, 31], [7.62, 6.31, 30]];
      const see = [[0.5, 7.4, 16], [1, 7.1, 16], [6, 5.6, 24], [7.6, 6.2, 26], [7.65, 6.3, 27.5], [7.65, 6.3, 27.86]];
      const three = (list) => [0, 1, 2].map((k) => glide(list.map((p, i) => [t[i], p[k]])));
      this.way = three(way);
      this.see = three(see);
    }
    aim(x) {
      const c = this.cam;
      c.pos.set(...this.way.map((f) => f(x)));
      c.look.set(...this.see.map((f) => f(x)));
      c.roll = 0.2 * Math.sin(Math.PI * span(x, 26, 92)) * (1 - span(x, 60, 98) * 0.6);
      const u = inCubic(span(x, HIT.tap - 2, S.room));
      if (u > 0) dive(c, HOME, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(Math.min(1, u * 1.6)));
      c.focus = c.pos.distanceTo(x < 60 ? vec(3, 2, 30) : HOME.at);
      c.lens = mix(0.3, 4e-3, step(x, 30, 90));
      return c;
    }
    draw(s, stage) {
      const x = s.x;
      const inside2 = stage.still(this.room, S.room);
      const c = this.aim(x);
      const at = c.aim(s, stage);
      this.city.draw(s, stage, c, { glow: 1 });
      this.pane.show(inside2);
      const px = 1 / c.size(1, HOME.at, stage);
      const far2 = 1 - step(x, 66, 96);
      for (const [m, r, a] of [[this.beacon, 6, far2], [this.halo, 26, 0.5 * far2 * (0.9 + 0.1 * Math.sin(x * 0.4))]]) {
        m.position.copy(HOME.at);
        m.position.z += 0.03;
        m.quaternion.setFromRotationMatrix(at.matrixWorld);
        m.scale.setScalar(px * r);
        m.fade(a);
      }
      settle(this.flat);
      stage.renderer.render(this.flat, at);
      const home2 = c.spot(HOME.at, stage);
      const u = inOutCubic(span(x, 24, HIT.tap - 5));
      const drift = [W * 0.47 + 26 * Math.sin(x * 0.05), H * 0.36 + 16 * Math.sin(x * 0.075 + 1)];
      const hx = mix(drift[0], home2[0], u) + 210 * Math.sin(Math.PI * u) * (1 - u);
      const hy = mix(drift[1], home2[1], u) - 120 * Math.sin(Math.PI * u);
      const roll = track(x, [[0, 0.1], [22, -0.04], [48, 0.46], [76, 0.2], [94, 0]]);
      const f = x - HIT.tap;
      const lift = spring((x - HIT.tap - 6) / FPS, 3, 0.9);
      this.hand.draw(s, stage, hx + 60 * lift, hy + 50 * lift, { roll, press: pressed(x, [HIT.tap]), rings: [[f, home2[0], home2[1], 16777215, 190]] });
    }
  };

  // src/engine/glsl.js
  var once = (name, code) => `
#ifndef ${name}
#define ${name}${code}
#endif
`;
  var RAY = once(
    "RAY",
    /* glsl */
    `
uniform mat4 invP, camW;
void ray(out vec3 ro, out vec3 rd) {
  vec4 q = invP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  ro = camW[3].xyz;
  rd = normalize((camW * vec4(q.xyz / q.w, 0.0)).xyz);
}`
  );
  var setRay = (u, c) => {
    u.invP.value.copy(c.projectionMatrixInverse);
    u.camW.value.copy(c.matrixWorld);
  };
  var SMIN = once(
    "SMIN",
    /* glsl */
    `
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * h * k / 6.0; }`
  );
  var LAMP = once(
    "LAMP",
    /* glsl */
    `
float lamp(vec3 d, vec3 l, vec3 u, vec2 half_, float soft) {
  float k = dot(d, l); if (k <= 0.0) return 0.0;
  vec3 v = cross(l, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / k);
  vec2 e = smoothstep(half_ + soft, half_ - soft, q);
  return e.x * e.y;
}`
  );
  var NOISE = once(
    "NOISE",
    /* glsl */
    `
float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }`
  );

  // src/engine/lit.js
  var depthMat = new ShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    vertexShader: `void main() { mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0); }`,
    fragmentShader: "precision highp float; out vec4 o; void main() { o = vec4(gl_FragCoord.z, 0.0, 0.0, 1.0); }"
  });
  var VERT3 = (
    /* glsl */
    `
uniform float flip; uniform vec2 rough; out vec3 vN, vW, vP, vO, vC; out vec2 vT; out mat3 vM;
void main() {
  mat4 m = modelMatrix;
  vC = vec3(1.0); vP = position; vO = normal; vT = uv;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vM = transpose(inverse(mat3(m)));
  vN = normalize(vM * normal);
  vW = w.xyz;
  // The floor's mirror image, a little out of true for every sample, so it is soft.
  if (flip < 0.0) { w.xz += rough * w.y; w.y = -w.y; }
  gl_Position = projectionMatrix * viewMatrix * w;
}`
  );
  var POOL = `float near() { vec3 d = vW - pool.xyz; if (pool.w >= 0.0) return pool.w > 0.0 ? exp(-dot(d, d) / (pool.w * pool.w)) : 1.0;
  float a = dot(d, keyL), r = length(d - a * keyL), w = -pool.w * max(0.1, 1.0 - a / 17.0); return smoothstep(w * 1.025, w * 0.965, r) * (0.80 + 0.20 * smoothstep(w * 0.98, w * 0.60, r)); }`;
  var FRAG = ({ paint: paint2, glsl = "" }) => (
    /* glsl */
    `
precision highp float;
in vec3 vN, vW, vP, vO, vC; in vec2 vT; in mat3 vM; out vec4 o;
uniform vec3 color, side; uniform float gloss, glow, flip, sided;
uniform vec3 keyL, keyC, skyC, floorC, eye, haze; uniform vec3 skyL[2]; uniform mat4 mat[3]; uniform sampler2D map[3]; uniform float texel, fogAt; uniform vec4 pool;
${POOL}
float shadow(sampler2D m, mat4 k, vec3 n, vec3 l) {
  vec4 q = k * vec4(vW + n * 0.012 + l * 0.006, 1.0);
  vec3 c = q.xyz * 0.5 + 0.5;
  if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0;
  return texture(m, c.xy).r < c.z - 0.0006 ? 0.0 : 1.0;
}
${paint2 ? NOISE : ""} ${glsl}
float shine, light; vec3 tilt; vec4 mist;
vec3 paint(vec3 c, vec3 p, vec3 n, vec2 uv) { ${paint2 ?? "return c;"} }
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(eye - vW);
  bool back = dot(n, v) < 0.0 && flip > 0.0;
  shine = gloss; light = glow; tilt = vec3(0.0); mist = vec4(0.0, 0.0, 0.0, 1.0);
  vec3 base = paint(mix(color, side, sided * smoothstep(0.9, 0.6, abs(normalize(vO).z))) * vC, vP, normalize(vO), vT);
  if (tilt != vec3(0.0)) n = normalize(vM * (normalize(vO) + tilt));
  if (back) n = -n;
  float k = clamp(dot(n, keyL), 0.0, 1.0); if (k > 0.0) k *= shadow(map[0], mat[0], n, keyL) * near();
  float s = 0.0;
  float a = max(dot(n, skyL[0]), 0.0); if (a > 0.0) s += a * shadow(map[1], mat[1], n, skyL[0]);
  float b = max(dot(n, skyL[1]), 0.0); if (b > 0.0) s += b * shadow(map[2], mat[2], n, skyL[1]);
  vec3 e = keyC * k + skyC * s + floorC * (0.5 - 0.5 * n.y) * mix(0.55, 1.0, clamp(vW.y * 0.7, 0.0, 1.0));
  vec3 c = base * e;
  // A clear coat that mirrors the white room.
  float f = 0.035 + 0.965 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 r = reflect(-v, n);
  float room = 0.28 + 0.72 * smoothstep(-0.2, 0.9, r.y);
  c = mix(c, haze * room, f * shine) + keyC * pow(clamp(dot(r, keyL), 0.0, 1.0), 90.0) * shine * 1.5 * near();
  c = mix(c, base, light);
  o = vec4(c * mist.a + mist.rgb, 1.0);
}`
  );
  var FLOOR = (
    /* glsl */
    `
precision highp float;
in vec3 vN, vW; out vec4 o;
uniform vec3 color, keyL, keyC, skyC, eye, haze; uniform vec3 skyL[2]; uniform mat4 mat[3]; uniform sampler2D map[3]; uniform float fogAt, mirror; uniform vec4 pool;
${POOL}
float shadow(sampler2D m, mat4 k) { vec4 q = k * vec4(vW, 1.0); vec3 c = q.xyz * 0.5 + 0.5; if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0; return texture(m, c.xy).r < c.z - 0.0009 ? 0.0 : 1.0; }
void main() {
  vec3 e = keyC * max(keyL.y, 0.0) * shadow(map[0], mat[0]) * near() + skyC * (max(skyL[0].y, 0.0) * shadow(map[1], mat[1]) + max(skyL[1].y, 0.0) * shadow(map[2], mat[2]));
  float d = distance(eye.xz, vW.xz);
  vec3 c = mix(color * e, haze, smoothstep(fogAt * 0.35, fogAt, d));
  float f = 0.05 + 0.95 * pow(1.0 - clamp(normalize(eye - vW).y, 0.0, 1.0), 5.0);
  o = vec4(c, 1.0 - mirror * f * (1.0 - smoothstep(fogAt * 0.35, fogAt, d)));
}`
  );
  var Lit = class {
    constructor(size2 = 1536) {
      this.ghosts = [];
      this.scene = new Scene();
      this.root = new Group();
      this.scene.add(this.root);
      this.maps = [0, 1, 2].map(() => new WebGLRenderTarget(size2, size2, { type: FloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true, generateMipmaps: false }));
      this.eyes = [0, 1, 2].map(() => new OrthographicCamera());
      this.u = {
        keyL: { value: new Vector3(0, 1, 0) },
        keyC: { value: new Color(0.5, 0.5, 0.5) },
        skyC: { value: new Color(0.46, 0.46, 0.47) },
        floorC: { value: new Color(0.4, 0.4, 0.41) },
        skyL: { value: [new Vector3(), new Vector3()] },
        mat: { value: [0, 1, 2].map(() => new Matrix4()) },
        map: { value: this.maps.map((m) => m.texture) },
        eye: { value: new Vector3() },
        haze: { value: new Color(0.93, 0.93, 0.94) },
        fogAt: { value: 46 },
        flip: { value: 1 },
        rough: { value: new Vector2() },
        mirror: { value: 0.75 },
        texel: { value: 1 / size2 },
        pool: { value: new Vector4(0, 0, 0, 0) }
      };
      this.floor = new Mesh(new PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT3, fragmentShader: FLOOR, transparent: true, uniforms: { ...this.u, flip: { value: 1 }, color: { value: new Color(0.97, 0.97, 0.975) } }, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor }));
      this.floor.renderOrder = 10;
      this.ground = new Scene();
      this.ground.add(this.floor);
      this.from = new Vector3(-0.52, 0.8, 0.55).normalize();
      this.soft = 0.16;
    }
    /**
     * Another room: `haze` is what is behind everything, `floor` the ground, `light` how bright it is (1), `mirror` how polished (0.75).
     * For a dark room with one lamp: `key` is the lamp's colour, `sky` the colour of the light from everywhere else, and
     * `pool: [x, y, z, reach]` lets the lamp light only the space round a point. A reach below zero makes it a follow spot.
     */
    mood({ haze, floor, light, mirror, key, sky, pool } = {}) {
      if (haze !== void 0) this.u.haze.value.copy(lin(haze));
      if (floor !== void 0) this.floor.material.uniforms.color.value.copy(lin(floor));
      if (light !== void 0) {
        this.u.keyC.value.setScalar(0.5 * light);
        this.u.skyC.value.setScalar(0.46 * light);
        this.u.floorC.value.setScalar(0.4 * light);
      }
      if (key !== void 0) this.u.keyC.value.copy(lin(key)).multiplyScalar(0.5 * (light ?? 1));
      if (sky !== void 0) {
        this.u.skyC.value.copy(lin(sky)).multiplyScalar(0.46 * (light ?? 1));
        this.u.floorC.value.copy(lin(sky)).multiplyScalar(0.4 * (light ?? 1));
      }
      if (pool !== void 0) this.u.pool.value.set(...pool || [0, 0, 0, 0]);
      if (mirror !== void 0) this.u.mirror.value = mirror;
      return this;
    }
    /**
     * How a thing looks. `side` is another colour for what doesn't face front or back. `gloss` is its clear coat: 0 is chalk, 0.25 (if you
     * say nothing) paper or bare wood, 0.5 satin paint, 1 lacquer or glass. `glow` makes it shine by itself. `paint` gives it a surface of its own, wood, paper, print: the body of a shader function that gets its colour
     * `c`, the place `p` and the direction `n` on the thing itself, in its own units, and `uv`, and returns a colour. In it you can
     * also set `shine` (its gloss there), `light` (its glow there) and `tilt` (which way the surface leans there: grain, weave,
     * scratches), and `mist`, what lies between it and the camera: vec4(light that is added, how much of the thing is left). `vW` is its
     * place in the room and `eye` the camera. noise() and fbm() are there. `glsl` goes in front of it and `uniforms` with it, for a
     * texture for instance.
     */
    material(hex, o = {}) {
      return new ShaderMaterial({ glslVersion: GLSL3, vertexShader: VERT3, fragmentShader: FRAG(o), side: DoubleSide, uniforms: { ...this.u, ...o.uniforms, color: { value: lin(hex) }, side: { value: lin(o.side ?? hex) }, sided: { value: o.side === void 0 ? 0 : 1 }, gloss: { value: o.gloss ?? 0.25 }, glow: { value: o.glow ?? 0 } } });
    }
    add(geo, hex, o) {
      const m = new Mesh(geo, this.material(hex, o));
      m.frustumCulled = false;
      m.c = m.material.uniforms;
      this.root.add(m);
      return m;
    }
    /** `n` copies of one shape, drawn at once: `.setMatrixAt(i, matrix)` and `.setColorAt(i, color)`, then `.moved()`. */
    many(geo, hex, n, o) {
      const m = new InstancedMesh(geo, this.material(hex, o), n);
      m.frustumCulled = false;
      m.c = m.material.uniforms;
      m.moved = () => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        return m;
      };
      this.root.add(m);
      return m;
    }
    /** Draws everything for one sample, lit around `middle` within `reach`. `back` may draw something behind it all. */
    render(s, stage, cam, middle, reach, back) {
      const r = stage.renderer;
      const U = this.u;
      this.root.updateMatrixWorld(true);
      const l = U.keyL.value.copy(this.from);
      const a = new Vector3(0, 1, 0).cross(l).normalize();
      const b = new Vector3().crossVectors(l, a);
      const [u, v] = s.light;
      const rr = Math.sqrt(u) * this.soft;
      l.addScaledVector(a, rr * Math.cos(6.2832 * v)).addScaledVector(b, rr * Math.sin(6.2832 * v)).normalize();
      const dome = (p, q, to2) => {
        const y = 0.04 + 0.96 * p;
        const k = Math.sqrt(1 - y * y);
        to2.set(k * Math.cos(6.2832 * q), y, k * Math.sin(6.2832 * q));
      };
      dome((s.i + 0.5) / s.n, s.sky[0], U.skyL.value[0]);
      dome((s.i * 0.618034 + 0.37) % 1, s.sky[1], U.skyL.value[1]);
      const ghosts = this.ghosts.filter((m) => m.visible);
      for (const m of ghosts) m.visible = false;
      this.scene.overrideMaterial = depthMat;
      [l, U.skyL.value[0], U.skyL.value[1]].forEach((d, i) => {
        const c = this.eyes[i];
        c.left = c.bottom = -reach;
        c.right = c.top = reach;
        c.near = 0;
        c.far = reach * 4;
        c.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? 1 : 0);
        c.position.copy(middle).addScaledVector(d, reach * 2);
        c.lookAt(middle);
        c.updateMatrixWorld(true);
        c.updateProjectionMatrix();
        U.mat.value[i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
        r.setRenderTarget(this.maps[i]);
        r.setClearColor(16777215, 1);
        r.clear(true, true, false);
        r.render(this.scene, c);
      });
      this.scene.overrideMaterial = null;
      for (const m of ghosts) m.visible = true;
      U.eye.value.setFromMatrixPosition(cam.matrixWorld);
      stage.clear(U.haze.value);
      back?.();
      if (U.mirror.value > 0) {
        U.flip.value = -1;
        U.rough.value.set(s.lens[0] * 0.16, s.lens[1] * 0.16);
        r.setRenderTarget(stage.sample);
        r.render(this.scene, cam);
        U.flip.value = 1;
      }
      r.setRenderTarget(stage.sample);
      r.clearDepth();
      r.render(this.ground, cam);
      r.render(this.scene, cam);
    }
    /** Draws only these things once more, lit as they are, in front of whatever has been drawn since `render`. */
    again(stage, cam, things) {
      const r = stage.renderer;
      const was = this.root.children.map((m) => m.visible);
      for (const m of this.root.children) m.visible = m.visible && things.includes(m);
      r.setRenderTarget(stage.sample);
      r.clearDepth();
      r.render(this.scene, cam);
      this.root.children.forEach((m, i) => {
        m.visible = was[i];
      });
    }
  };

  // src/kit/picture.js
  var Picture = class {
    constructor(w = W, h = H, sharp = 1) {
      this.cam = new OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, -2e3, 2e3);
      this.to = new WebGLRenderTarget(Math.round(w * sharp), Math.round(h * sharp), { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, samples: 4, colorSpace: NoColorSpace });
      this.to.texture.anisotropy = 8;
      this.scene = new Scene();
    }
    get texture() {
      return this.to.texture;
    }
    /** Draws `root`, or whatever was added to `.scene`. With `null` for `back` it is see-through where nothing is. */
    draw(stage, root = this.scene, back = 0) {
      const r = stage.renderer;
      settle(root);
      r.setRenderTarget(this.to);
      r.setClearColor(lin(back ?? 0), back === null ? 0 : 1);
      r.clear();
      r.render(root, this.cam);
      return this;
    }
  };

  // src/kit/device.js
  var rounded = (w, h, r) => {
    const [x, y, s] = [w / 2, h / 2, new Shape()];
    [[x - r, -y + r, -0.5], [x - r, y - r, 0], [-x + r, y - r, 0.5], [-x + r, -y + r, 1]].forEach(([cx, cy, a]) => s.absarc(cx, cy, r, a * Math.PI, (a + 0.5) * Math.PI, false));
    return s;
  };
  function slab(w, h, deep2, { r = 0.1, bevel = 0.02 } = {}) {
    const geo = new ExtrudeGeometry(rounded(w, h, r), { depth: deep2 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 20, steps: 1 });
    geo.translate(0, 0, -deep2 / 2 + bevel);
    return smoothSides(geo);
  }

  // src/away.js
  var LEGS = {
    source: [S.outSource, S.outFilm, 3.85, 0, 0.074],
    film: [S.outFilm, S.outGlass, 1.62, 0.074, 0.074],
    glass: [S.outGlass, S.outStage, 2.85, 0.074, 0.055],
    stage: [S.outStage, S.outSea, 1.32, 0.055, 0.05],
    sea: [S.outSea, S.outMac, 2.12, 0.05, 0.078],
    mac: [S.outMac, S.outRoom, 4.05, 0.078, 0.06],
    room: [S.outRoom, S.outCity, 1.5, 0.06, 0.06]
  };
  var away = (name, all) => {
    const [a, b, is, v0, v1] = LEGS[name];
    const far2 = all ?? is;
    const t = (b - a) / 2;
    const mid2 = far2 / t - (v0 + v1) / 2;
    if (mid2 < 0) throw new Error(`${name} would have to go back in to be ${far2} further out.`);
    return (x) => {
      const f = clamp(x - a, 0, 2 * t);
      if (f <= t) return v0 * f + (mid2 - v0) * f * f / (2 * t);
      const g = f - t;
      return (v0 + mid2) / 2 * t + mid2 * g + (v1 - mid2) * g * g / (2 * t) + Math.max(0, x - b) * v1;
    };
  };
  var leaving = (name, far2, near, whole = false) => {
    const long = Math.log(far2 / near);
    const l = away(name, whole ? long : void 0);
    return (x) => 1 - l(x) / long;
  };
  var speedAt = (name) => LEGS[name][4];

  // src/kit/words.js
  function row(face, text2, size2, hex, { x = 0, y = 0, align = 0.5, track: track3 = 0, n = 12, ...o } = {}) {
    const l = layout(face, text2, track3);
    const x0 = x - l.width * size2 * part(align);
    const all = l.glyphs.filter((g) => g.ch !== " ").map((g, k) => {
      const m = type(face, g.ch, size2, hex, { n, align: 0.5, ...o });
      m.home = [x0 + (g.x + g.w / 2) * size2, y];
      m.wide = g.w * size2;
      m.i = g.i;
      m.k = k;
      m.ch = g.ch;
      m.position.set(...m.home, 0);
      return m;
    });
    all.width = l.width * size2;
    all.x0 = x0;
    return all;
  }
  function rise(letters2, x, from2, { each = 0.45, low = 46, hz = 3.6, damp = 0.62 } = {}) {
    for (const m of letters2) {
      const u = (x - from2 - m.k * each) / FPS;
      m.position.set(m.home[0], m.home[1] - low * (1 - spring(u, hz, damp)), 0);
      m.fade(clamp(u * 20));
    }
  }
  function caret(letters2, size2, hex, { wide = 0.06, tall = 1.15, rise: up = 0.34 } = {}) {
    const m = box2(size2 * wide, size2 * tall, { fill: hex });
    m.after = (n) => {
      const l = letters2[Math.min(n, letters2.length) - 1];
      m.position.set(l ? l.home[0] + l.wide / 2 + size2 * wide : letters2.x0, letters2[0].home[1] + size2 * up, 0);
      return m;
    };
    return m.after(0);
  }

  // src/moves.js
  var CLICKS = [[390, 0, 1], [420, 1, 5], [450, 0, 11], [480, 1, 13], [495, 2, 15], [510, 2, 11], [525, 2, 7], [540, 2, 3], [570, 3, 1]];
  var HOPS = [[1290, 0, 0, 1.9], [1306, 0, 0.35, 1.9], [1335, -6.3, 2, 1.9], [1350, -5, 1, 1.9], [1365, -3.1, 1.05, 1.9], [1380, -1.2, 1.05, 1.9], [1395, 0.8, 1.05, 1.9], [1410, 2.8, 1.05, 1.9], [1425, 4.7, 1, 1.9], [1440, 6.35, 0.95, 1.9], [1456, 4.9, 0.55, 1.9], [1470, 6.7, 0.7, 1.9], [1515, 0, 3.4, 2.3], [1545, 0, 0.25, 2.3]];
  var PULLS = [2010, 2040, 2055, 2070, 2085, 2100, 2115, 2130, 2145, 2160, 2175];

  // src/worlds/strip.js
  var FOV = 26;
  var FW = 3.2;
  var FH = FW * (9 / 16);
  var STEP = FH + 0.12;
  var WIDE = FW + 0.98;
  var TILT = 0.085;
  var MOVE = 8;
  var N = PULLS.length + 3;
  var FUTURE = N - 2;
  var X = 2.18;
  var PLACE = 9.9;
  var NEXT = [W / 2 + 70, H / 2 + 60];
  var gate = (x) => PULLS.reduce((n, f) => n + inOutCubic(span(x, f - 1, f - 1 + MOVE)), 1);
  function path() {
    const rows = [];
    const d = 0.04;
    const bend = (t) => t > 1.55 ? 0.72 * Math.min(1, (t - 1.55) / 0.5) * (t < 6.4 ? 1 : -1) : t < -4.2 ? -0.6 : t < -1.2 ? 0.36 * Math.min(1, (-1.2 - t) / 0.6) : 0;
    for (const way of [1, -1]) {
      let [y, z, a] = [0, 0, 0];
      const half = [];
      for (let t = 0; t <= 9; t += d) {
        half.push([way * t, y, z, a]);
        a += way > 0 ? -bend(t) * d : bend(-t) * d;
        y += way * Math.cos(a) * d;
        z += Math.sin(a) * d;
      }
      rows.push(...way > 0 ? half : half.slice(1));
    }
    return rows.sort((p, q) => p[0] - q[0]);
  }
  function ribbon() {
    const rows = path();
    const cols = 8;
    const pos = [];
    const nor = [];
    const at = [];
    const index = [];
    rows.forEach(([t, y, z, a], j) => {
      const up = t < 0 ? -1 : 1;
      for (let i = 0; i <= cols; i++) {
        const c = (i / cols - 0.5) * WIDE;
        pos.push(c, y, z);
        nor.push(0, -Math.sin(a) * up, Math.cos(a));
        at.push(c, t);
        if (j && i) {
          const n = j * (cols + 1) + i;
          index.push(n, n - 1, n - cols - 1, n - 1, n - cols - 2, n - cols - 1);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
    g.setAttribute("at", new Float32BufferAttribute(at, 2));
    g.setIndex(index);
    return g;
  }
  var VERT4 = (
    /* glsl */
    `
in vec2 at; out vec2 q; out vec3 vN, vW; uniform float shade, wall, pull, time; uniform vec3 sun;
void main() {
  q = at;
  vec3 p = position;
  // A film that is stopped sixty times a second shivers in its loops.
  float loose = smoothstep(1.5, 3.6, abs(at.y));
  p.z += loose * pull * 0.16 * sin(at.y * 2.6 - time * 41.0); p.x += loose * 0.05 * sin(at.y * 1.1 + time * 1.7);
  vec4 w = modelMatrix * vec4(p, 1.0);
  if (shade > 0.5) w.xyz += sun * ((wall - w.z) / sun.z);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
  );
  var FRAG2 = (
    /* glsl */
    `
precision highp float; in vec2 q; in vec3 vN, vW; out vec4 o; ${LAMP}
uniform float shade, gate, open; uniform vec3 eye; uniform sampler2D roll, print, next;
const vec2 F = vec2(${(FW / 2).toFixed(4)}, ${(FH / 2).toFixed(4)}); const float STEP = ${STEP.toFixed(4)}; const float N = ${N}.0;
float round_(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main() {
  float b = q.y / STEP + gate; float k = floor(b + 0.5); vec2 p = vec2(q.x, (b - k) * STEP);
  // The holes, four to a frame.
  float pitch = STEP / 4.0; float hy = (fract(b * 4.0) - 0.5) * pitch;
  if (round_(vec2(abs(q.x) - (F.x + 0.225), hy), vec2(0.115, 0.095), 0.045) < 0.0) discard;
  if (shade > 0.5) { o = vec4(0.62, 0.20, 0.0, 1.0); return; }
  vec3 n = normalize(vN), v = normalize(eye - vW); bool back = dot(n, v) < 0.0; if (back) n = -n;
  float l = 0.42 + 0.58 * max(dot(n, normalize(vec3(-0.5, 0.65, 0.75))), 0.0);
  vec3 r = reflect(-v, n);
  float s = lamp(r, normalize(vec3(-0.35, 0.55, 0.75)), normalize(vec3(0.90, 0.0, 0.42)), vec2(0.50, 0.16), 0.08) + 0.4 * lamp(r, normalize(vec3(0.7, -0.5, 0.5)), normalize(vec3(0.58, 0.0, -0.81)), vec2(0.20, 0.5), 0.1);
  s = 0.012 + 0.55 * s; s += 0.5 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 c = vec3(0.022, 0.012, 0.009) * (0.6 + l);
  float inside = round_(p, F, 0.07);
  vec2 gx = dFdx(q), gy = dFdy(q);
  if (inside < 0.0 && k > -0.5 && k < N - 0.5) {
    vec2 u = p / (2.0 * F) + 0.5; if (back) u.x = u.x; 
    vec2 cell = vec2(mod(k, 4.0), 3.0 - floor(k / 4.0)); vec2 half_ = vec2(0.5 / 960.0, 0.5 / 540.0);
    vec3 f = textureGrad(roll, (cell + clamp(u, half_ * 2.0, 1.0 - half_ * 2.0)) / 4.0, gx / (2.0 * F) / 4.0, gy / (2.0 * F) / 4.0).rgb;
    if (k == ${FUTURE}.0) f = textureGrad(next, u, gx / (2.0 * F), gy / (2.0 * F)).rgb;
    float lit = mix(0.30 + 0.75 * l, 1.0, open); if (back) lit *= 0.35;
    c = mix(c, f * lit, smoothstep(0.0, -0.012, inside)); s *= 1.0 - open;
  } else if (!back) {
    // What it says along the edges.
    vec2 e = vec2(p.y / STEP + 0.5, (abs(q.x) - (F.x + 0.35)) / 0.14); if (q.x > 0.0) e.x = 1.0 - e.x;
    if (e.y > 0.0 && e.y < 1.0 && k > -0.5 && k < N - 0.5) { float t = textureGrad(print, vec2((e.x + (q.x < 0.0 ? 0.0 : 1.0)) * 0.5, (N - 1.0 - k + e.y) / N), vec2(gx.y, gx.x) * vec2(0.5 / STEP, 1.0 / 0.14 / N), vec2(gy.y, gy.x) * vec2(0.5 / STEP, 1.0 / 0.14 / N)).r; c = mix(c, vec3(1.0, 0.42, 0.03), t); }
  }
  c += s * (inside < 0.0 ? 0.30 : 0.55) * (back ? 0.3 : 1.0);
  o = vec4(c, 1.0);
}`
  );
  var WALL = (
    /* glsl */
    `precision highp float; in vec3 vW; out vec4 o; uniform vec3 color; uniform vec3 look;
void main() { float d = length((vW.xy - vec2(-2.4, 1.6)) / vec2(9.0, 7.0)); o = vec4(color * mix(1.06, 0.72, smoothstep(0.0, 1.3, d)), 1.0); }`
  );
  var KEPT = [null, ["city", 86], ["room", 176], ["mac", 303], ["mac", 520], ["mac", 872], ["sea", 957], ["sea", 1086], ["theatre", 1384], ["theatre", 1504], ["glass", 1741], ["strip", 2107], null, null];
  var Strip = class {
    constructor(worlds) {
      this.worlds = { ...worlds, strip: this };
      const v = (value) => ({ value });
      const g = ribbon();
      const make = (shade) => new Mesh(g, new ShaderMaterial({
        glslVersion: GLSL3,
        side: DoubleSide,
        vertexShader: VERT4,
        fragmentShader: FRAG2,
        uniforms: { shade: v(shade), wall: v(-3.2), pull: v(0), time: v(0), sun: v(vec(0.3, -0.5, -1)), gate: v(0), open: v(0), eye: v(vec(0, 0, 1)), roll: v(null), print: v(null), next: v(null) }
      }));
      this.scene = new Scene();
      this.wall = new Mesh(new PlaneGeometry(60, 40), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: "out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: WALL, uniforms: { color: v(lin(16756736)), look: v(vec(0, 0, 0)) } }));
      this.wall.position.z = -3.21;
      this.shadow = make(1);
      this.film = make(0);
      this.scene.add(this.wall, this.shadow, this.film);
      for (const m of [this.shadow, this.film]) {
        m.position.set(X, 0, 0);
        m.rotation.z = TILT;
        m.frustumCulled = false;
      }
      this.cam = new Cam({ fov: FOV, near: 0.05, far: 80 });
      this.hand = new Hand();
      this.back = leaving("film", PLACE, FH / 2 / Math.tan(FOV * Math.PI / 360));
      this.sign = new Scene();
      this.sign.scale.setScalar(2 * PLACE * Math.tan(FOV * Math.PI / 360) / H);
      this.words = [row("black", "It", 208, brand.ink, { x: 96 - W / 2, y: H / 2 - 440, track: -0.035, align: 0, n: 16 }), row("black", "records", 208, brand.ink, { x: 96 - W / 2, y: H / 2 - 648, track: -0.035, align: 0, n: 16 })];
      this.words.flat().forEach((m) => this.sign.add(m));
      this.rec = [96 + this.words[1].width + 34, 648 - 26];
      this.note = row("bold", "MP4 or MOV, on your Mac.", 46, brand.ink, { x: 106 - W / 2, y: H / 2 - 758, track: -0.012, align: 0, n: 12 });
      this.note.forEach((m) => this.sign.add(m));
      this.glow = disc(44, { fill: brand.main });
      this.dot = disc(27, { fill: brand.main });
      this.glow.renderOrder = -1;
      this.sign.add(this.glow, this.dot);
    }
    /** The film itself, developed once. */
    develop(stage) {
      this.print = new Picture(920, 36 * N, 1.5);
      for (let i = 0; i < N; i++) {
        const y = 36 * N / 2 - 36 * i - 18 - 7;
        const put = (t, x, al) => {
          const m = type("monob", t, 21, 16777215, { align: al, n: 6 });
          m.position.set(x, y, 0);
          this.print.scene.add(m);
        };
        put("BLOODCAST", -452, 0);
        put("60 FPS", -10, 1);
        put(KEPT[i] ? String(KEPT[i][1]).padStart(4, "0") : i === FUTURE ? String(S.source) : "0000", 8, 0);
        put(String(i) + "A", 452, 1);
      }
      this.print.draw(stage, this.print.scene, 0);
      this.atlas = new Picture(3840, 2160);
      for (const own of [false, true]) {
        const all = KEPT.map((k, i) => [k, i]).filter(([k]) => k && k[0] === "strip" === own);
        for (const [k, i] of all) {
          const m = photo(stage.still(this.worlds[k[0]], k[1], 48, true), 960, 540);
          m.position.set(-1440 + 960 * (i % 4), 810 - 540 * Math.floor(i / 4), 0);
          this.atlas.scene.add(m);
        }
        this.atlas.draw(stage, this.atlas.scene, 788229);
      }
      for (const k of KEPT) if (k) stage.forget(this.worlds[k[0]], k[1]);
    }
    draw(s, stage) {
      const x = s.x;
      if (!this.atlas) this.develop(stage);
      const next = this.next && x > PULLS.at(-2) - 2 ? x >= S.outFilm ? stage.still(this.after, S.outFilm) : stage.still(this.next, S.source) : null;
      const c = this.cam;
      const rec = this.rec;
      const n = gate(x);
      const last = x >= S.outFilm ? S.outFilm - 6 + Math.floor((x - S.outFilm + 6) / 30) * 30 : PULLS.findLast((f) => f <= x) ?? 0;
      const kick = Math.exp(-Math.max(0, x - last - 2) / 5);
      const out = x >= S.outFilm;
      const k = out ? clamp(this.back(x)) : span(x, HIT.future + 2, S.source);
      const u = out ? this.back(x) : k ** 2.4;
      const d = PLACE - 0.45 * step(x, S.film, HIT.future);
      const far2 = { pos: vec(0.25 * Math.sin(x * 0.012), 0.12 * Math.sin(x * 0.017), d), look: vec(0, 0, 0) };
      dive(c, { at: vec(X, 0, 0), out: vec(0, 0, 1), tall: FH }, far2, u, smooth(clamp(k * 1.7)));
      c.roll = TILT * smooth(clamp(k * 1.25));
      c.lens = 0.05 * (1 - clamp(u));
      c.focus = Math.max(0.1, c.pos.z);
      const at = c.aim(s, stage);
      for (const m of [this.shadow, this.film]) {
        const w = m.material.uniforms;
        w.gate.value = n;
        w.pull.value = kick;
        w.time.value = x / FPS;
        w.eye.value.copy(c.pos);
        w.roll.value = this.atlas.texture;
        w.print.value = this.print.texture;
        w.next.value = next ?? this.atlas.texture;
        w.open.value = out ? step(u, 0.35, 0.8) : step(x, HIT.future + 6, HIT.future + 18);
        if (out) w.pull.value = 0;
        w.sun.value.set(-0.2 + 0.16 * (s.light[0] - 0.5) * 2, -0.34 + 0.16 * (s.light[1] - 0.5) * 2, -1);
      }
      stage.clear(lin(16756736));
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.scene, at);
      const away2 = out ? 0 : smooth(span(x, HIT.future - 2, HIT.future + 12));
      if (away2 < 1) {
        this.words.forEach((all, i) => {
          rise(all, x, S.film + 6 + i * 6, { each: 0.8, low: 120, hz: 3, damp: 0.58 });
          for (const m of all) {
            m.fade(x < S.film + 6 + i * 6 + m.k * 0.8 ? 0 : 1 - away2);
            m.position.x = m.home[0] - 260 * away2;
          }
        });
        const from2 = HIT.record + 20;
        rise(this.note, x, from2, { each: 0.35, low: 30 });
        for (const m of this.note) {
          m.fade((x < from2 + m.k * 0.35 ? 0 : 1) * (1 - away2));
          m.position.x = m.home[0] - 260 * away2;
        }
        const born = spring((x - S.film - 18) / FPS, 3.2, 0.5);
        const on = x >= HIT.record ? 1 : 0;
        this.dot.position.set(rec[0] - W / 2 - 260 * away2, H / 2 - rec[1], 0);
        this.glow.position.copy(this.dot.position);
        this.dot.scale.setScalar(Math.max(1e-3, born * (1 + 0.42 * kick * on) * (1 - 0.18 * pressed(x, [HIT.record]) * (x < HIT.record + 20 ? 1 : 0))));
        this.dot.fade(1 - away2);
        this.glow.scale.setScalar(1 + 1.1 * (1 - kick));
        this.glow.fade(on * 0.42 * kick * (1 - away2));
        settle(this.sign);
        stage.renderer.render(this.sign, at);
      }
      if (out) {
        this.hand.draw(s, stage, ...REST);
        return;
      }
      const trips2 = [[S.film + 3, HIT.record - 5, rec[0] + 3, rec[1] + 3, 60], [HIT.record + 26, HIT.record + 74, 1560, 700, -40], [2150, 2182, NEXT[0] + 456, NEXT[1] - 6, 20], [HIT.future + 3, S.source - 1, ...NEXT, 0]];
      let [px, py] = [W / 2 + 7, 509];
      for (const [a, b, tx, ty, bow] of trips2) {
        const e = inOutCubic(span(x, a, b));
        px = mix(px, tx, e);
        py = mix(py, ty, e) + bow * Math.sin(Math.PI * e);
      }
      this.hand.draw(s, stage, px, py + 3 * Math.sin(x * 0.07), { press: pressed(x, [HIT.record, HIT.future]), rings: [[x - HIT.record, rec[0], rec[1], brand.main, 130], [x - HIT.future, px, py, 16777215, 130]] });
    }
  };

  // src/data/source.json
  var source_default = window.DATA["src/data/source.json"];

  // src/ui/code.js
  var text = new TextDecoder().decode(unzlibSync(Uint8Array.from(atob(source_default.z), (c) => c.charCodeAt(0)))).split("\n");
  var files = (() => {
    let at = 0;
    return source_default.files.map(([name, n]) => {
      const f = { name, at, lines: text.slice(at, at + n) };
      at += n;
      return f;
    });
  })();
  var file = (name) => files.find((f) => f.name === name).lines;
  var COLS = 128;
  function allLines() {
    const d = new Uint8Array(COLS * text.length * 4);
    text.forEach((t, j) => {
      const kind = new Uint8Array(COLS);
      for (const [from2, to2, k] of kinds(t)) kind.fill(k, Math.min(COLS, from2), Math.min(COLS, to2));
      if (!/^\s*\/\//.test(t)) for (const m of t.matchAll(/\b\w*(zoom|click|go_in|go_out|follow|camera|record|live)\w*\b/gi)) kind.fill(5, Math.min(COLS, m.index), Math.min(COLS, m.index + m[0].length));
      for (let i = 0; i < Math.min(COLS, t.length); i++) {
        const c = t.charCodeAt(i) - 32;
        if (c > 0 && c < 95) {
          d[(j * COLS + i) * 4] = c;
          d[(j * COLS + i) * 4 + 1] = kind[i] * 40;
        }
      }
    });
    const map = new DataTexture(d, COLS, text.length, RGBAFormat, UnsignedByteType);
    map.minFilter = map.magFilter = NearestFilter;
    map.needsUpdate = true;
    return { text: map, lines: text.length };
  }
  function letterSheet(stage) {
    const p = new Picture(512, 384, 2.5);
    for (let i = 1; i < 95; i++) {
      const m = type("monob", String.fromCharCode(32 + i), 50, 16777215, { align: 0.5, n: 5 });
      m.position.set(-256 + 32 * (i % 16) + 16, 192 - 64 * Math.floor(i / 16) - 46, 0);
      p.scene.add(m);
    }
    p.draw(stage, p.scene, 0);
    return p.texture;
  }
  var WORD = /(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(fn|let|mut|if|else|return|struct|const|priv|for|in|while|match|true|false|namespace|import|enum)\b|\b(\d[\w.]*)\b/g;
  var KINDS = [15525857, 9342103, 14270602, 16741734, 16757852];
  function kinds(t) {
    if (/^\s*\/\//.test(t)) return [[0, t.length, 1]];
    return [...t.matchAll(WORD)].map((m) => [m.index, m.index + m[0].length, m[1] ? 1 : m[2] ? 2 : m[3] ? 3 : 4]);
  }
  function printed(lines, em, pitch, { cols = 112, fine: fine2 = () => false, one = null } = {}) {
    const pos = [];
    const ink = [];
    const put = (t, i, j, hex) => {
      if (!t.trim()) return;
      const g2 = line("mono", t, { size: em, n: fine2(j) ? 6 : 2, x: i * em * 0.6, y: -j * pitch });
      const c = lin(hex);
      const a = g2.attributes.position.array;
      for (let k = 0; k < a.length; k += 3) {
        pos.push(a[k], a[k + 1], j);
        ink.push(c.r, c.g, c.b);
      }
    };
    lines.forEach((full2, j) => {
      const t = [...full2.slice(0, cols)].map((c) => c.charCodeAt(0) < 127 ? c : ".").join("");
      if (one !== null) {
        put(t, 0, j, one);
        return;
      }
      let at = 0;
      for (const [from2, to2, k] of kinds(t)) {
        put(t.slice(at, from2), at, j, KINDS[0]);
        put(t.slice(from2, to2), from2, j, KINDS[k]);
        at = to2;
      }
      put(t.slice(at), at, j, KINDS[0]);
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new Float32BufferAttribute(ink, 3));
    const u = { seen: { value: 1 }, only: { value: new Vector3(0, 0, 1) } };
    const m = new Mesh(g, new ShaderMaterial({
      glslVersion: GLSL3,
      side: DoubleSide,
      uniforms: u,
      vertexShader: "in vec3 color; out vec3 vC; uniform vec3 only; void main() { float keep = mix(only.z, 1.0, step(only.x - 0.5, position.z) * step(position.z, only.y + 0.5)); vC = color * keep; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "precision highp float; in vec3 vC; out vec4 o; uniform float seen; void main() { o = vec4(vC * seen, 1.0); }"
    }));
    m.frustumCulled = false;
    m.u = u;
    return m;
  }

  // src/worlds/source.js
  var FOV2 = 40;
  var HALF = Math.tan(FOV2 * Math.PI / 360);
  var EM = 0.05;
  var COL = EM * 0.6;
  var LINE = 0.079;
  var LEFT = -TOWER.w / 2 + 0.3;
  var TOP = 24.6;
  var FRONT = TOWER.z + 4e-3;
  var place = (n, c) => [LEFT + (c - 1) * COL, TOP - (n - 1) * LINE + EM * 0.26];
  var LAST = 200;
  var REST = [W / 2 + 6, H / 2 + 10];
  var BIG = 1.46 / metrics("black").cap;
  var SAY = [["It\u2019s open", 2.62], ["source.", 0.42]];
  var OPEN = 4;
  var CELL = [0.052, 0.092];
  function cloud(code) {
    const from2 = [];
    const to2 = [];
    const info = [];
    const more = [];
    let k = 0;
    let opened = null;
    const glyphs = [];
    for (const [text2, y] of SAY) {
      const l = layout("black", text2, -0.028);
      for (const g2 of l.glyphs) {
        if (g2.ch === " ") continue;
        const x0 = (g2.x - l.width / 2) * BIG;
        const shapes = polygons("black", g2.ch, 8).map((p) => [p.line, ...p.holes].map((r) => r.map(([a, b]) => [x0 + a * BIG, y + b * BIG])));
        const all = shapes.flatMap((p) => p[0]);
        const box3 = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
        const mid2 = [(box3[0] + box3[2]) / 2, (box3[1] + box3[3]) / 2];
        if (k === OPEN) opened = mid2;
        glyphs.push({ ch: g2.ch, x: x0, y, mid: mid2, k });
        const within = (x, z) => shapes.some((rings) => {
          let r = false;
          for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) r = !r;
          return r;
        });
        for (let b = box3[1] + CELL[1] / 2; b < box3[3]; b += CELL[1]) for (let a = box3[0] + CELL[0] / 2; a < box3[2]; a += CELL[0]) {
          if (!within(a, b)) continue;
          for (const deep2 of [0, 1]) {
            const n = to2.length / 3;
            const r = (i) => hash(n * 1.37 + i * 17.7);
            to2.push(a, b, -0.02 - deep2 * 0.16 + 0.05 * r(1));
            const u = clamp((k + 1.6 * (r(2) - 0.3)) / 15);
            if (r(3) < 0.66) from2.push((r(4) < 0.5 ? -1 : 1) * 1.22, 0.2 + 3.4 * r(5) ** 1.3, mix(33.5, 13, u));
            else {
              const w = (r(4) - 0.5) * 2 * 1.9;
              from2.push(12.95 * Math.sin(w), 0.2 + 4.5 * r(5), 12.95 * Math.cos(w));
            }
            const c = code[Math.floor(r(6) * code.length)] ?? 59;
            info.push(c, k, r(7), r(8));
            more.push(2250 + u * 42 + 14 * r(9), 36 + 12 * r(10), mid2[0], mid2[1]);
          }
        }
        k++;
      }
    }
    const g = new InstancedBufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, list, size2] of [["a", from2, 3], ["b", to2, 3], ["info", info, 4], ["more", more, 4]]) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), size2));
    g.instanceCount = to2.length / 3;
    return { g, opened, glyphs };
  }
  var SWARM = (
    /* glsl */
    `
in vec3 a, b; in vec4 info, more; uniform float x, open, flip, burst; out vec2 vU; out float vK; flat out float vC, vR;
void main() {
  float t = clamp((x - more.x) / more.y, 0.0, 1.0); float e = t * t * (3.0 - 2.0 * t);
  // Down the middle of the avenue, and then up into the words.
  vec3 m = vec3((info.z - 0.5) * 0.9, 1.1 + 2.2 * info.w, mix(a.z, b.z, 0.42)); vec3 n = vec3(b.x * 0.42 + (info.w - 0.5) * 2.0, b.y + 0.7 * sin(info.z * 9.0), mix(a.z, b.z, 0.80));
  vec3 p = mix(mix(mix(a, m, e), mix(m, n, e), e), mix(mix(m, n, e), mix(n, b, e), e), e);
  float turn = (1.0 - e) * (info.z - 0.5) * 9.0 * min(1.0, t * 8.0);
  // The o lets us through.
  if (abs(info.y - ${OPEN}.0) < 0.5) { vec2 d = p.xy - more.zw; p.xy = more.zw + d * (1.0 + open * (1.7 + 0.9 * info.z)); p.z += open * (info.w - 0.3) * 1.6; turn += open * (info.z - 0.5) * 5.0; }
  p.xy += (p.xy - more.zw * 0.0) * 0.0; p.z += burst * (info.z - 0.2) * 3.0; p.y += burst * (info.w - 0.4) * 1.5;
  vec2 q = position.xy * vec2(${(CELL[0] * 1.18).toFixed(4)}, ${(CELL[1] * 1.12).toFixed(4)}) * mix(1.25, 1.0, e);
  float s = sin(turn), c = cos(turn); vec3 off = vec3(q.x * c, q.y, q.x * s); if (abs(a.x) < 1.3 && t <= 0.0) off = vec3(0.0, q.y, -q.x * sign(a.x));
  p += off; if (flip < 0.0) p.y = -p.y - 0.4;
  vU = position.xy + 0.5; vC = info.x; vR = info.w; vK = e;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
  );
  var INK = (
    /* glsl */
    `
precision highp float; precision highp int; in vec2 vU; in float vK; flat in float vC, vR; out vec4 o; uniform sampler2D letters; uniform float flip, seed, bright; uniform vec3 red;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 g = vec2(mod(vC, 16.0), 5.0 - floor(vC / 16.0));
  float a = texture(letters, (g + vU) / vec2(16.0, 6.0)).r;
  if (a <= h(gl_FragCoord.xy * 0.37 + seed * 91.7)) discard;
  vec3 c = mix(vec3(1.0, 0.93, 0.86), red * 1.5, step(0.93, vR) * (1.0 - vK)) * (0.75 + 0.6 * fract(vR * 7.3)) * bright;
  o = vec4(c * (flip < 0.0 ? 0.16 : 1.0), 1.0);
}`
  );
  var Source = class {
    constructor() {
      this.cam = new Cam({ fov: FOV2, near: 0.03, far: 900 });
      this.back_ = away("source");
      this.probe = new Cam({ fov: FOV2, near: 0.02, far: 100 });
      this.hand = new Hand();
      const t = file("motion/director.blood");
      const letters2 = [...t.join("").replace(/\s/g, "")].map((c) => c.charCodeAt(0) - 32).filter((c) => c > 0 && c < 95);
      const { g, opened, glyphs } = cloud(letters2);
      this.o = vec(opened[0], opened[1], 0);
      const v = (value) => ({ value });
      this.swarm = new Mesh(g, new ShaderMaterial({ glslVersion: GLSL3, side: DoubleSide, vertexShader: SWARM, fragmentShader: INK, uniforms: { x: v(0), open: v(0), burst: v(0), flip: v(1), seed: v(0), bright: v(1), letters: v(null), red: v(lin(brand.main)) } }));
      this.swarm.frustumCulled = false;
      this.air = new Scene();
      this.air.add(this.swarm);
      this.flat = new Scene();
      this.back = glyphs.map((k) => {
        const m = type("black", k.ch, BIG, 14208966, { depth: true, n: 12 });
        m.position.set(k.x, k.y, -0.2);
        m.k = k;
        this.flat.add(m);
        return m;
      });
      this.tower = new Scene();
      const face = new Mesh(new PlaneGeometry(TOWER.w, TOWER.h), new MeshBasicMaterial({ color: new Color(3e-3, 28e-4, 36e-4) }));
      face.position.set(0, TOWER.h / 2, TOWER.z + 2e-3);
      this.code = printed(t, EM, LINE, { cols: 114, fine: (j) => j < 9 || j > 188 && j < 212 });
      this.code.position.set(LEFT, TOP, FRONT);
      const count = [];
      for (let i = 1; i <= t.length; i++) count.push(String(i).padStart(3, " "));
      this.count = printed(count, EM, LINE, { fine: (j) => j > 188 && j < 212, one: 9342103 });
      this.count.position.set(LEFT - 0.17, TOP, FRONT);
      this.tower.add(face, this.code, this.count);
      this.hot = [[3, 45, "It goes in", 2430], [3, 83, "stays", 2460], [4, 25, "follows them", 2490], [4, 58, "goes back out", 2520], [5, 32, "*not*", 2565]].map(([n, c, words, at2]) => {
        const m = type("mono", words, EM, brand.main, { depth: true, n: 8 });
        m.u.fill.value.set(...lin(brand.main).multiplyScalar(1.35).toArray(), 1);
        m.position.set(LEFT + (c - 1) * COL, TOP - (n - 1) * LINE, FRONT + 6e-4);
        m.at = at2;
        m.n = n;
        m.c = c;
        m.long = words.length;
        this.flat.add(m);
        return m;
      });
      this.name = type("monob", "motion/director.blood", EM * 1.25, 16777215, { depth: true, n: 8 });
      this.name.position.set(LEFT, TOP + 0.15, FRONT);
      this.flat.add(this.name);
      const [lx, ly] = [LEFT, TOP - (LAST - 1) * LINE];
      const cols = (a) => lx + (a - 1) * COL;
      const flat2 = (m, x, y, z = 8e-4) => {
        m.position.set(x, y, FRONT + z);
        this.flat.add(m);
        return m;
      };
      this.rail = flat2(box2(17 * COL, 34e-4, { fill: 16777215, a: 0.16, depth: true }), cols(12) + 8.5 * COL, ly - 0.0195);
      this.bar = flat2(box2(1, 52e-4, { fill: brand.main, depth: true }), 0, ly - 0.0195, 1e-3);
      this.tip = flat2(disc(62e-4, { fill: brand.main, depth: true }), 0, ly - 0.0195, 12e-4);
      this.digits = [0, 1, 2, 3].map((k) => Array.from(k === 1 ? "." : "0123456789").map((ch) => {
        const m = flat2(type("monob", ch, EM * 1, brand.main, { depth: true, n: 8 }), cols(12) + k * EM * 0.6, ly - 0.072);
        m.u.fill.value.set(...lin(brand.main).multiplyScalar(1.25).toArray(), 1);
        return m;
      }));
      this.goal = flat2(type("monob", "2.50", EM * 1, 16119287, { depth: true, n: 8 }), cols(33), ly - 0.072);
      this.out = flat2(type("mono", "go_out(mut d, c)", EM, brand.main, { depth: true, n: 8 }), cols(40), ly, 6e-4);
      const o = this.o;
      const at = (n, c, wide) => {
        const [x, y] = place(n, c);
        const d = wide * COL / (2 * HALF * (W / H));
        return [[x, y, FRONT + d], [x, y, FRONT]];
      };
      this.top = at;
      const way = [
        [2212, [-8.4, 9.4, 53], [0.5, 4.6, 20]],
        [2248, [-3.4, 5.6, 42], [0.3, 3, 18]],
        [2276, [-0.1, 2, 32], [0, 1.9, 14]],
        [2306, [0, 1.55, 21.5], [0, 2, 4]],
        [2334, [0, 1.9, 13.6], [0, 2.1, 0]],
        [2366, [o.x * 0.42, 2.25, 9.6], [o.x * 0.36, 2.2, 0]],
        [2386, [o.x * 0.86, 2.85, 6.4], [o.x * 0.86, 2.9, 0]],
        [2400, [o.x, o.y, 1.5], [o.x * 0.9, o.y + 0.3, -3]],
        [2410, [o.x * 0.7, 6.2, -2.3], [0, 11, TOWER.z]],
        [2420, [0.1, 17.5, -3.3], [0, 20, TOWER.z]]
      ];
      this.way = [0, 1, 2].map((k) => glide(way.map((p) => [p[0], p[1][k]])));
      this.see = [0, 1, 2].map((k) => glide(way.map((p) => [p[0], p[2][k]])));
      this.end = way.at(-1);
    }
    /** Where it is while it reads: [column, line, how many columns wide]. */
    read(x) {
      const go = (keys) => track(x, keys);
      const col = go([[2430, 56], [2446, 70, smooth], [2487, 70], [2516, 48, inOutCubic], [2546, 50.2, inOutCubic], [2608, 50.2, smooth], [2668, 35, inOutCubic], [2702, 35], [2850, 33.6, smooth]]);
      const wide = go([[2430, 84], [2446, 57, outCubic], [2516, 57], [2546, 116, inOutCubic], [2612, 112, smooth], [2640, 92, smooth], [2690, 58, smooth], [2702, 58], [2850, 51, (u) => u ** 1.5]]);
      const ln = go([[2430, 4], [2446, 3.7, smooth], [2546, 4.4, inOutCubic], [2612, 4.3, smooth]]);
      const fall = inOutCubic(span(x, 2612, 2662));
      const land = x > 2656 ? 1.6 * Math.exp(-(x - 2656) / 7) * Math.sin((x - 2656) * 0.33) : 0;
      return [col, mix(ln, LAST, fall) + land * fall, wide];
    }
    aim(x) {
      const c = this.cam;
      if (x > HIT.out) {
        const [col2, , wide2] = this.read(2849);
        const [a2, b2] = this.top(LAST, col2, wide2);
        const d = (a2[2] - b2[2]) * Math.exp(this.back_(x));
        const far2 = smooth(span(d, 26, 62));
        const up = smooth(span(d, 6, 40));
        c.pos.set(mix(b2[0], 0, smooth(span(d, 2, 12))) - 6.5 * far2, b2[1] + 1.4 * up + 6 * far2, b2[2] + d);
        c.look.set(mix(b2[0], 0, smooth(span(d, 2, 12))), mix(b2[1], 6.6, up), b2[2]);
        c.roll = 0.05 * Math.sin(Math.PI * span(x, HIT.out, S.outFilm));
        c.lens = 0;
        c.focus = 10;
        c.near = Math.min(0.5, d * 0.05);
        return c;
      }
      c.roll = 0;
      c.lens = 0;
      c.focus = 10;
      const u = smoother(span(x, 2404, 2432));
      const p = this.way.map((f) => f(Math.min(x, 2420)));
      const q = this.see.map((f) => f(Math.min(x, 2420)));
      const [col, ln, wide] = this.read(Math.max(2430, x));
      const [a, b] = this.top(ln, col, wide);
      c.pos.set(...p.map((k, i) => mix(k, a[i], u)));
      c.look.set(...q.map((k, i) => mix(k, b[i], u)));
      c.roll = 0.1 * Math.sin(Math.PI * span(x, 2232, 2290)) - 0.16 * Math.sin(Math.PI * span(x, 2396, 2430));
      c.near = x > 2412 ? 0.02 : 0.05;
      return c;
    }
    draw(s, stage) {
      const x = s.x;
      if (!this.city) {
        this.letters = letterSheet(stage);
        this.city = new City({ code: { letters: this.letters, ...allLines() } });
        this.city.u.home.value.set(0, 9, TOWER.z, 0);
      }
      const r = stage.renderer;
      const c = this.aim(x);
      const at = c.aim(s, stage);
      const u = this.swarm.material.uniforms;
      const out = x > HIT.out;
      const f = x - HIT.out;
      const open = out ? 0 : inOutCubic(span(x, 2378, 2402));
      u.x.value = x;
      u.open.value = open;
      u.burst.value = 0;
      u.letters.value = this.letters;
      u.seed.value = s.i + 0.5;
      u.bright.value = 1;
      const there = x > 2236 && x < 2412 || f > 6;
      const behind = x < 2400;
      this.city.draw(s, stage, c, { glow: 0, thick: 0.01, dim: out ? 1.15 : mix(1, 0.55, step(x, 2330, 2360)) * mix(1, 0.6, step(x, 2425, 2435)), red: out ? 0.55 : 0, redR: out ? 1.4 * f ** 1.12 : 0, before: () => {
        if (there) {
          u.flip.value = -1;
          r.clearDepth();
          r.render(this.air, at);
          r.clearDepth();
          r.setRenderTarget(stage.sample);
        }
      } });
      this.code.u.seen.value = behind ? mix(0.3, 1, step(x, 2384, 2400)) : 1;
      this.count.u.seen.value = 0.5 * this.code.u.seen.value;
      const only = step(x, 2676, 2700);
      const told = step(x, 2424, 2440) * (1 - step(x, 2610, 2630));
      const wait = span(x, HIT.line, HIT.out);
      if (out) this.code.u.only.value.set(LAST - 1, LAST - 1, mix(0.1, 1.25, step(f, 0, 7)));
      else this.code.u.only.value.set(...x < 2640 ? [2, 4, mix(1, 0.3, told)] : [LAST - 1, LAST - 1, mix(1, 0.24 - 0.14 * wait, only)]);
      this.count.u.only.value.set(LAST - 1, LAST - 1, out ? 1 : mix(1, 0.4, only));
      r.render(this.tower, at);
      if (there) {
        u.flip.value = 1;
        r.render(this.air, at);
      }
      for (const m of this.back) {
        const on = step(x, 2292 + m.k.k * 3, 2318 + m.k.k * 3) * 0.55;
        m.visible = there && on > 0;
        const g = m.k.k === OPEN ? 1 + open * 2.1 : 1;
        m.fade(on * (m.k.k === OPEN ? 1 - clamp(open * 3) : 1));
        m.scale.setScalar(g);
        m.position.set(m.k.mid[0] + (m.k.x - m.k.mid[0]) * g, m.k.mid[1] + (m.k.y - m.k.mid[1]) * g, -0.2);
      }
      for (const m of this.hot) {
        const e = step(x, m.at - 2, m.at + 3) * (1 - step(x, 2640, 2660));
        m.visible = e > 0;
        m.fade(e);
      }
      this.wait(x);
      settle(this.flat);
      r.render(this.flat, at);
      const [px, py] = this.point(x, stage, s);
      const still = out ? smoother(span(x, HIT.out, HIT.out + 30)) : 0;
      this.hand.draw(s, stage, mix(px, REST[0], still), mix(py, REST[1], still), { press: pressed(x, [2430, HIT.line]), rings: [[x - 2430, px, py, brand.main, 130], [x - HIT.line, px, py, brand.main, 150]] });
    }
    /** Two and a half seconds in which a number runs, and we come a little closer. */
    wait(x) {
      this.name.visible = x > 2400 && x < HIT.out + 12;
      const on = step(x, HIT.line - 1, HIT.line + 4);
      const all = [this.rail, this.bar, this.tip, this.goal, ...this.digits.flat()];
      const gone = 1 - step(x, HIT.out + 5, HIT.out + 12);
      for (const m of all) m.fade(on * gone);
      this.out.fade(x >= HIT.out - 0.5 ? gone : 0);
      if (!on || !gone) return;
      const t = clamp((x - HIT.line) / FPS, 0, 2.5);
      const u = t / 2.5;
      const long = Math.max(1e-4, 17 * COL * u);
      const tick = Math.exp(-((x - HIT.line) % 30 / 6));
      this.bar.scale.set(long, 1 + 1.3 * tick, 1);
      this.tip.position.x = LEFT + 11 * COL + long;
      this.tip.scale.setScalar(0.8 + 1.1 * tick);
      this.bar.position.x = LEFT + 11 * COL + long / 2;
      const n = Math.floor(Math.min(2.5, (Math.floor(x + 1e-4) - HIT.line) / FPS) * 100 + 1e-6);
      const show = [Math.floor(n / 100), 0, Math.floor(n / 10) % 10, n % 10];
      this.digits.forEach((row2, k) => row2.forEach((m, d) => m.fade(k === 1 || d === show[k] ? on * gone : 0)));
      this.goal.fade(on * 0.9 * gone);
    }
    /** Where the pointer is, in pixels. */
    point(x, stage, s) {
      let c = this.cam;
      if (x > HIT.out) {
        x = HIT.out;
        c = this.probe;
        const [col, ln, wide] = this.read(x);
        const [a, b] = this.top(ln, col, wide);
        c.pos.set(...a);
        c.look.set(...b);
        c.aim(s, stage);
      }
      const on = (n, col, dx = 0, dy = 0) => {
        const [a, b] = place(n, col);
        const p2 = c.spot(vec(a, b, FRONT), stage);
        return [p2[0] + dx, p2[1] + dy];
      };
      const keys = [[2220, NEXT], [2262, [W / 2 + 10, H / 2 + 20]], [2330, [W / 2 + 120, H / 2 + 150]], [2374, c.spot(this.o, stage)], [2400, [W / 2, H / 2]], [2426, on(3, 52, 0, 26)], [2452, on(3, 52, 0, 26)], [2458, on(3, 87, 0, 26)], [2484, on(3, 87, 0, 26)], [2490, on(4, 29, 0, 26)], [2512, on(4, 36, 0, 26)], [2519, on(4, 64, 0, 26)], [2550, on(4, 70, 0, 30)], [2564, on(5, 36, 0, 26)], [2612, on(5, 40, 0, 30)], [2622, [W / 2 + 150, H / 2 + 40]], [2660, [W / 2 + 230, H / 2 + 90]], [2690, on(LAST, 26.6, 0, 16)], [2850, on(LAST, 26.6, 0, 16)]];
      let p = keys[0][1];
      for (let i = 1; i < keys.length; i++) {
        const [a, b] = [keys[i - 1], keys[i]];
        if (x >= a[0]) {
          const e = smooth(span(x, a[0], b[0]));
          p = [mix(a[1][0], b[1][0], e), mix(a[1][1], b[1][1], e)];
        }
      }
      return p;
    }
  };

  // src/worlds/room.js
  var TALL = 2.1;
  var PANE = { x: 0.62, y: 2.15, z: 7.6, tall: 3.7 };
  var GLASS = { at: vec(0.62, 2.08, -1.55), out: vec(0, 0, 1), tall: TALL };
  var Room = class {
    constructor() {
      const lit = this.lit = new Lit(1536);
      lit.mood({ haze: 853255, floor: 1707278, light: 1, key: 12570879, sky: 9051940, mirror: 0.5 });
      lit.from.set(0.3, 0.5, -0.81).normalize();
      lit.soft = 0.3;
      const add = (g, hex, o, x = 0, y = 0, z = 0) => {
        const m = lit.add(g, hex, o);
        m.position.set(x, y, z);
        return m;
      };
      const wood = { gloss: 0.5, paint: "float r = 0.5 + 0.5 * sin(50.0 * fbm(vec3(p.x * 0.5, p.yz * 6.0))); shine = 0.3 + 0.4 * r; return c * mix(0.6, 1.1, r);" };
      this.wall = add(new PlaneGeometry(26, 14), 5719882, { gloss: 0, glsl: "uniform float on;", uniforms: { on: { value: 1 } }, paint: `
      float y = p.y + 2.2; float a = exp(-abs(y) * 1.05) * exp(-pow(abs(p.x - 0.6) / 5.4, 4.0)); light = clamp(a * 1.3, 0.0, 1.0);
      float brick = smoothstep(0.0, 0.05, abs(fract(p.y * 1.9 + 0.5) - 0.5)) * smoothstep(0.0, 0.03, abs(fract(p.x * 0.8 + 0.5 * floor(p.y * 1.9)) - 0.5));
      return mix(c * (0.7 + 0.3 * brick), vec3(1.0, 0.085, 0.05) * (0.95 * a) * (0.72 + 0.28 * brick) * on + c * 0.05, light);` }, 0, 5, -3.6);
      add(slab(7.6, 0.14, 2.3, { r: 0.05, bevel: 0.03 }), 6964786, wood, 0.5, 0.62, -1.15);
      for (const [x, z] of [[-3, -0.3], [4, -0.3], [-3, -2], [4, -2]]) add(new CylinderGeometry(0.05, 0.035, 0.6, 20), 1842206, { gloss: 0.6 }, x, 0.28, z);
      const wide = TALL * (16 / 9);
      this.back = add(slab(wide + 0.12, TALL + 0.12, 0.12, { r: 0.08, bevel: 0.03 }), 1513499, { gloss: 0.9 }, GLASS.at.x, GLASS.at.y, GLASS.at.z - 0.067);
      add(new CylinderGeometry(0.09, 0.11, 0.5, 24), 2500395, { gloss: 0.8 }, GLASS.at.x, 0.9, GLASS.at.z - 0.1);
      add(slab(1.1, 0.05, 0.7, { r: 0.02, bevel: 0.015 }), 2500395, { gloss: 0.8 }, GLASS.at.x, 0.72, GLASS.at.z - 0.1);
      this.shade = add(new CylinderGeometry(0.26, 0.42, 0.44, 40, 1, true), 16761466, { gloss: 0, glow: 1 }, 3.35, 1.72, -1.5);
      add(new CylinderGeometry(0.03, 0.03, 0.9, 16), 2760736, { gloss: 0.8 }, 3.35, 1.12, -1.5);
      add(new CylinderGeometry(0.24, 0.26, 0.05, 32), 2760736, { gloss: 0.8 }, 3.35, 0.72, -1.5);
      this.cones = [];
      for (const x of [-1.95, 3 - 0.38 + 0.1]) {
        if (x > 0) continue;
        add(slab(0.72, 1.12, 0.62, { r: 0.05, bevel: 0.02 }), 1776414, { gloss: 0.5 }, x, 1.27, -1.6);
        this.cones.push(add(new SphereGeometry(0.24, 32, 16, 0, 6.2832, 0, 1.1), 5592668, { gloss: 0.6 }, x, 1.12, -1.42));
        add(new SphereGeometry(0.1, 24, 12, 0, 6.2832, 0, 1.2), 5592668, { gloss: 0.7 }, x, 1.6, -1.34);
      }
      for (const m of this.cones) m.rotation.x = Math.PI / 2;
      add(slab(1.75, 0.07, 0.62, { r: 0.03, bevel: 0.02 }), 2829104, { gloss: 0.5 }, 0.5, 0.74, -0.52);
      const keys = lit.many(slab(0.098, 0.05, 0.098, { r: 0.02, bevel: 0.012 }), 14210511, 64, { gloss: 0.5 });
      const m4 = new Matrix4();
      for (let i = 0; i < 64; i++) keys.setMatrixAt(i, m4.makeTranslation(0.5 - 0.8 + i % 16 * 0.107, 0.795, -0.72 + Math.floor(i / 16) * 0.125));
      keys.moved();
      add(new CylinderGeometry(0.15, 0.13, 0.32, 40), 15986146, { gloss: 0.9 }, 2.05, 0.85, -0.62);
      const ear = add(new TorusGeometry(0.09, 0.024, 14, 28), 15986146, { gloss: 0.9 }, 2.22, 0.86, -0.62);
      ear.rotation.y = 0.3;
      this.who = new Group();
      lit.root.add(this.who);
      const part2 = (g, hex, o) => {
        const k = lit.add(g, hex, o);
        this.who.add(k);
        return k;
      };
      this.body = part2(solidDrop(), 16723748, { gloss: 1, paint: `
      vec3 nn = normalize(vN), vv = normalize(eye - vW); if (dot(nn, vv) < 0.0) nn = -nn; vec3 r = reflect(-vv, nn);
      float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 4.0); vec3 add = vec3(0.0);
      if (r.z < -0.01) { float k = (-1.50 - vW.z) / r.z; vec2 q = (vW + r * k).xy - vec2(0.62, 2.08); vec2 e = smoothstep(vec2(1.95, 1.13), vec2(1.80, 0.98), abs(q)); add += mix(vec3(0.55, 0.20, 0.30), vec3(1.25, 1.10, 0.95), smoothstep(-1.0, 0.2, q.y)) * e.x * e.y;
        float w = (-3.60 - vW.z) / r.z; vec3 h = vW + r * w; add += vec3(1.1, 0.10, 0.06) * exp(-abs(h.y - 2.8) * 1.1) * exp(-pow(abs(h.x - 0.6) / 5.4, 4.0)) * (1.0 - e.x * e.y); }
      else { float k = (8.6 - vW.z) / r.z; vec2 q = (vW + r * k).xy - vec2(-0.9, 5.4); vec2 e = smoothstep(vec2(2.1, 2.4), vec2(1.9, 2.2), abs(q)); float bar = smoothstep(0.0, 0.10, abs(q.x)) * smoothstep(0.0, 0.10, abs(q.y - 0.3)); add += vec3(0.34, 0.52, 0.95) * 2.3 * e.x * e.y * bar; }
      mist = vec4(add * f, 1.0 - 0.6 * f); shine = 0.25; return c;` });
      this.phones = new Group();
      this.who.add(this.phones);
      const on = (g, hex, o, x, y, z) => {
        const k = lit.add(g, hex, o);
        k.position.set(x, y, z);
        this.phones.add(k);
        return k;
      };
      on(new TorusGeometry(1.1, 0.055, 20, 80, Math.PI), 2302759, { gloss: 1 }, 0, 0.22, 0);
      on(new TorusGeometry(1.05, 0.085, 16, 60, Math.PI * 0.6), 3750207, { gloss: 0.2 }, 0, 0.22, 0).rotation.z = Math.PI * 0.2;
      for (const k of [-1, 1]) {
        on(new CylinderGeometry(0.4, 0.4, 0.2, 48), 2302759, { gloss: 1 }, k * 1.13, 0.16, 0).rotation.z = Math.PI / 2;
        on(new TorusGeometry(0.31, 0.095, 18, 48), 4867916, { gloss: 0.2 }, k * 1, 0.16, 0).rotation.y = Math.PI / 2;
        on(new TorusGeometry(0.27, 0.018, 12, 48), 16726832, { gloss: 1, glow: 0.7 }, k * 1.235, 0.16, 0).rotation.y = Math.PI / 2;
      }
      this.stool = add(new CylinderGeometry(0.62, 0.58, 0.18, 48), 2826274, { gloss: 0.5 });
      add(new CylinderGeometry(0.06, 0.06, 0.6, 20), 2105380, { gloss: 0.9 });
      lit.ghosts.push(this.wall, this.back, this.shade);
      lit.u.keyC.value.copy(lin(13622527)).multiplyScalar(1.9);
      lit.u.skyC.value.copy(lin(10103334)).multiplyScalar(0.62);
      lit.u.floorC.value.copy(lin(6954012)).multiplyScalar(0.4);
      const plain = { gloss: 0, paint: "float near = exp(-(vW.z + 3.6) * 0.34); float strip = exp(-abs(vW.y - 2.8) * 1.05); light = 0.55; return c * (0.34 + 0.5 * near) + vec3(1.0, 0.085, 0.05) * 0.50 * strip * near;" };
      this.box = [[-5.6, Math.PI / 2], [6.84, -Math.PI / 2]].map(([x, turn2]) => {
        const m = add(new PlaneGeometry(12, 5.2), 4862004, plain, x, 2.5, 2.2);
        m.rotation.y = turn2;
        return m;
      });
      const top = add(new PlaneGeometry(13, 12), 3810601, { gloss: 0, paint: "float near = exp(-(vW.z + 3.6) * 0.30); light = 0.6; return c * (0.25 + 0.5 * near) + vec3(1.0, 0.085, 0.05) * 0.10 * near;" }, 0.62, 5.1, 2.2);
      top.rotation.x = Math.PI / 2;
      const spines = "float at = floor(p.x * 22.0); float h1 = fract(sin(at * 127.1 + floor(vW.y * 1.1) * 31.7) * 43758.5); float gap = smoothstep(0.02, 0.10, abs(fract(p.x * 22.0) - 0.5) * -1.0 + 0.5); vec3 q = h1 < 0.33 ? vec3(0.62, 0.10, 0.08) : h1 < 0.6 ? vec3(0.62, 0.52, 0.40) : h1 < 0.8 ? vec3(0.09, 0.12, 0.20) : vec3(0.24, 0.20, 0.20); light = 0.25; return q * gap * (0.8 + 0.4 * h1);";
      const shelf = [1.05, 1.95, 2.85].map((y) => {
        const m = add(slab(2, 0.62, 0.36, { r: 0.02, bevel: 0.01 }), 16777215, { gloss: 0.2, paint: spines }, -4.35, y, -3.2);
        return m;
      });
      const boards = [0.68, 1.58, 2.48].map((y) => add(slab(2.2, 0.06, 0.46, { r: 0.01, bevel: 0.01 }), 3810328, { gloss: 0.4 }, -4.35, y, -3.2));
      this.box.push(top, ...shelf, ...boards);
      lit.ghosts.push(...this.box);
      this.flat = new Scene();
      this.pane = photo(null, wide, TALL, { r: 0.03, depth: true });
      this.pane.position.copy(GLASS.at);
      this.flat.add(this.pane);
      this.cam = new Cam({ fov: 34, near: 0.03, far: 80 });
      this.hand = new Hand();
    }
    /** Somebody nods to the beat, whatever we do. */
    sit(x, y = 0) {
      const b = (x % 30 + 30) % 30;
      const nod = Math.exp(-b / 7) * Math.sin(b * 0.32);
      const side = Math.floor(x / 60) % 2 ? 1 : -1;
      const lean = 0.05 * side * smooth(clamp((x % 60 + 60) % 60 / 14));
      this.who.position.set(-0.86, 0.62 + y, 0.98);
      this.who.scale.set(0.62 * (1 + 0.012 * nod), 0.62 * (1 - 0.03 * nod), 0.62 * (1 + 0.012 * nod));
      this.who.rotation.set(-0.05 + 0.045 * nod, 0.16, lean - 0.04);
      this.stool.position.set(-0.86, -0.02 + y, 0.98);
      for (const m of this.cones) m.position.z = -1.42 + 0.035 * Math.exp(-b / 4) * Math.cos(b * 0.8);
    }
    /** Draws it all with the camera where it is. `art` is what is on the monitor. */
    picture(s, stage, art) {
      const c = this.cam;
      const at = c.aim(s, stage);
      this.lit.render(s, stage, at, vec(0.4, 1.2, -0.6), 4.6);
      this.pane.show(art);
      settle(this.flat);
      stage.renderer.render(this.flat, at);
    }
    /** The way out: past the shoulder again, and out through the window. */
    leave(s, stage, x) {
      const art = stage.still(this.after, S.outRoom);
      this.sit(x);
      const c = this.cam;
      c.fov = 34;
      const k = Math.tan(17 * Math.PI / 180);
      const far2 = { pos: vec(PANE.x, PANE.y, PANE.z + PANE.tall / 2 / k), look: vec(PANE.x, PANE.y, GLASS.at.z) };
      this.wayOut ??= leaving("room", GLASS.at.distanceTo(far2.pos), TALL / 2 / k, true);
      const u = this.wayOut(x);
      for (const m of this.box) m.visible = true;
      dive(c, GLASS, far2, u, smooth(clamp(u * 1.25)));
      c.pos.x += 0.7 * Math.sin(Math.PI * clamp(1 - u)) ** 2;
      c.focus = c.lens = 0;
      this.picture(s, stage, art);
      this.hand.draw(s, stage, ...REST);
    }
    draw(s, stage) {
      const x = s.x;
      if (x >= S.outRoom) {
        this.leave(s, stage, x);
        return;
      }
      for (const m of this.box) m.visible = false;
      const art = stage.still(this.mac, S.mac);
      this.sit(x);
      const t = x - S.room;
      const u = track(x, [[S.room, 0], [S.room + 52, 0.2, smooth], [S.mac, 1, (k2) => k2 ** 2.3]]);
      const far2 = { pos: vec(mix(0.95, 1.15, smooth(span(t, 0, 60))), 2.35, 6.9), look: vec(0.28, 1.62, -0.6) };
      const c = this.cam;
      dive(c, GLASS, far2, u, smooth(clamp(u * 1.25)));
      c.focus = c.pos.distanceTo(GLASS.at);
      c.lens = 0.05 * (1 - step(x, S.room + 50, S.mac - 6));
      c.fov = 34 + 7 * Math.exp(-t / 7);
      this.picture(s, stage, art);
      const home2 = c.spot(GLASS.at, stage);
      const k = inOutCubic(span(t, 6, 58));
      const [ax, ay] = [W / 2 + 60, H / 2 + 50];
      this.hand.draw(s, stage, mix(ax, home2[0] + 250, k) - 330 * Math.sin(Math.PI * k) * (1 - k) * 0.4, mix(ay, home2[1] + 40, k) - 260 * Math.sin(Math.PI * k), { roll: 0.24 * Math.sin(Math.PI * k) });
    }
  };

  // src/director.js
  var CALM = 0.16;
  var INSIDE = 0.28;
  var STEADY = 0.7;
  var PAN = 0.65;
  var SETTLE = 5.834;
  var SHIFT = 0.55;
  var DWELL = 0.35;
  var rest = (at) => ({ at, speed: 0 });
  var clamp2 = (x, a, b) => Math.min(b, Math.max(a, x));
  function chase(v, to2, seconds, dt) {
    const w = SETTLE / seconds;
    const away2 = v.at - to2;
    const b = v.speed + w * away2;
    const e = Math.exp(-w * dt);
    v.at = to2 + (away2 + b * dt) * e;
    v.speed = (v.speed - w * b * dt) * e;
  }
  function ease(from2, to2, u, seconds) {
    if (u >= 1) return rest(to2);
    const gap = to2 - from2.at;
    const lead = from2.speed * seconds;
    const push = lead * gap > 0 ? clamp2(lead, -3 * Math.abs(gap), 3 * Math.abs(gap)) : lead;
    const [u2, u3] = [u * u, u * u * u];
    return { at: from2.at + gap * (3 * u2 - 2 * u3) + push * (u3 - 2 * u2 + u), speed: (gap * (6 * u - 6 * u2) + push * (3 * u2 - 4 * u + 1)) / seconds };
  }
  var reachable = (focus, size2) => size2 <= 1 ? 0.5 : clamp2(focus, 0.5 / size2, 1 - 0.5 / size2);
  var place2 = (focus, size2) => 0.5 - reachable(focus, size2) * size2;
  var inView = (want, p, size2, margin) => {
    const q = place2(want, size2) + p * size2;
    return q >= margin && q <= 1 - margin;
  };
  var nudge = (want, p, size2, margin) => {
    const q = place2(want, size2) + p * size2;
    return q < margin ? reachable(p + (0.5 - margin) / size2, size2) : q > 1 - margin ? reachable(p - (0.5 - margin) / size2, size2) : want;
  };
  function direct(from2, to2, input, setup, { fps = 60, zoomIn = 0.35, zoomOut = 0.5, hold = 2.5 } = {}) {
    const d = { fx: rest(0.5), fy: rest(0.5), wx: 0.5, wy: 0.5, left: rest(0), top: rest(0), zoom: rest(1), goal: 1, active: 0, aimed: -100, leftAt: -100, patience: 1, waiting: false, gliding: false, rings: [], frame: null, cam: null, corner: 0, dodged: -100, covered: -1 };
    const out = [];
    const glide2 = (t, goal, lasts) => {
      Object.assign(d, { fromLeft: d.left, fromTop: d.top, fromZoom: d.zoom, goal, began: t, lasts, gliding: true });
    };
    for (let f = from2; f <= to2; f++) {
      const t = f / fps;
      const dt = f === from2 ? 0 : 1 / fps;
      const i = input(f);
      const c = setup(f);
      if (f === from2) {
        d.active = t;
        d.sx = i.x;
        d.sy = i.y;
      }
      const p = c.padding ?? 0;
      const box3 = [p * (9 / 16), p, 1 - 2 * p * (9 / 16), 1 - 2 * p];
      const aspect = 16 / 9;
      const [rw, rh] = [box3[2] * aspect, box3[3]];
      const k = Math.min(rw / aspect, rh);
      const fit = [box3[0] + (box3[2] - k) / 2, box3[1] + (box3[3] - k) / 2, k, k];
      if (!d.frame) d.frame = fit.map(rest);
      else fit.forEach((v, n) => chase(d.frame[n], v, SHIFT, dt));
      if (c.cam) {
        const corner = (n) => {
          const my = 0.035;
          const mx = my / aspect;
          const [, , w, h] = c.cam;
          return [n === 1 || n === 3 ? 1 - w - mx : mx, n <= 2 ? 1 - h - my : my, w, h];
        };
        const now = d.corner ? corner(d.corner) : c.cam;
        const x = d.frame[0].at + (d.left.at + i.x * d.zoom.at) * d.frame[2].at;
        const y = d.frame[1].at + (d.top.at + i.y * d.zoom.at) * d.frame[3].at;
        const over2 = x > now[0] - 0.015 && x < now[0] + now[2] + 0.015 && y > now[1] - 0.015 && y < now[1] + now[3] + 0.015;
        if (!over2) d.covered = -1;
        else if (d.covered < 0) d.covered = t;
        if (over2 && t - d.covered >= DWELL && t - d.dodged >= 1) {
          let far2 = 0;
          for (let n = 1; n < 5; n++) {
            const b = corner(n);
            const away2 = ((b[0] + b[2] / 2 - x) * aspect) ** 2 + (b[1] + b[3] / 2 - y) ** 2;
            if (away2 > far2) {
              far2 = away2;
              d.corner = n;
            }
          }
          d.dodged = t;
          d.covered = -1;
        }
        const goal = d.corner ? corner(d.corner) : c.cam;
        if (!d.cam) d.cam = goal.map(rest);
        else goal.forEach((v, n) => chase(d.cam[n], v, SHIFT, dt));
      }
      const zoomed = d.goal > 1;
      const size2 = d.goal;
      const moved = Math.abs(i.x - d.sx) + Math.abs(i.y - d.sy) > 4e-3;
      if (moved) {
        d.sx = i.x;
        d.sy = i.y;
      }
      const pressed2 = i.press && i.x >= 0 && i.x <= 1 && i.y >= 0 && i.y <= 1;
      const here = zoomed && inView(d.wx, i.x, size2, 0) && inView(d.wy, i.y, size2, 0);
      if (pressed2 || moved && here) d.active = t;
      const aim = (x, y) => {
        if (inView(d.wx, x, size2, CALM) && inView(d.wy, y, size2, CALM)) {
          d.waiting = false;
          return;
        }
        const near = inView(d.wx, x, size2, 0) && inView(d.wy, y, size2, 0);
        const [tx, ty] = near ? [nudge(d.wx, x, size2, INSIDE), nudge(d.wy, y, size2, INSIDE)] : [reachable(x, size2), reachable(y, size2)];
        if (Math.abs(tx - d.wx) * size2 < 0.01 && Math.abs(ty - d.wy) * size2 < 0.01) {
          d.waiting = false;
          return;
        }
        if (t - d.aimed < STEADY) {
          d.nx = x;
          d.ny = y;
          d.waiting = true;
          return;
        }
        d.wx = tx;
        d.wy = ty;
        d.aimed = t;
        d.waiting = false;
      };
      if (pressed2) {
        if (zoomed) aim(i.x, i.y);
        else {
          if (!d.gliding) {
            d.fx = rest(i.x);
            d.fy = rest(i.y);
          }
          d.patience = t - d.leftAt < 4 ? Math.min(d.patience * 1.5, 2.5) : t - d.leftAt > 20 ? 1 : d.patience;
          d.wx = i.x;
          d.wy = i.y;
          d.aimed = t;
          d.active = t;
          d.waiting = false;
          glide2(t, c.zoom, zoomIn);
        }
      }
      if (d.waiting && d.goal > 1 && t - d.aimed >= STEADY) aim(d.nx, d.ny);
      if (d.goal > 1 && t - d.active >= hold * d.patience - 1e-9) {
        d.leftAt = t;
        d.waiting = false;
        glide2(t, 1, zoomOut);
      }
      const g = d.goal;
      chase(d.fx, reachable(d.wx, g), PAN, dt);
      chase(d.fy, reachable(d.wy, g), PAN, dt);
      const [x1, y1] = [place2(d.fx.at, g), place2(d.fy.at, g)];
      const u = d.gliding ? (t - d.began) / d.lasts : 1;
      if (u >= 1) {
        d.gliding = false;
        d.zoom = rest(g);
        if (g <= 1) {
          d.fx = rest(0.5);
          d.fy = rest(0.5);
        }
        d.left = { at: x1, speed: g > 1 ? -d.fx.speed * g : 0 };
        d.top = { at: y1, speed: g > 1 ? -d.fy.speed * g : 0 };
      } else {
        d.zoom = ease(d.fromZoom, g, u, d.lasts);
        d.left = ease(d.fromLeft, x1, u, d.lasts);
        d.top = ease(d.fromTop, y1, u, d.lasts);
        d.left.at = clamp2(d.left.at, Math.min(1 - d.zoom.at, 0), 0);
        d.top.at = clamp2(d.top.at, Math.min(1 - d.zoom.at, 0), 0);
      }
      if (pressed2) d.rings.push([f, i.x, i.y]);
      out.push({ zoom: d.zoom.at, left: d.left.at, top: d.top.at, frame: d.frame.map((v) => v.at), cam: d.cam?.map((v) => v.at), rings: d.rings.slice(-3), x: i.x, y: i.y });
    }
    return (x) => {
      const q = clamp2(x - from2, 0, out.length - 1.001);
      const [a, b, u] = [out[Math.floor(q)], out[Math.floor(q) + 1], q - Math.floor(q)];
      const m = (p, r) => p + (r - p) * u;
      return { zoom: m(a.zoom, b.zoom), left: m(a.left, b.left), top: m(a.top, b.top), x: m(a.x, b.x), y: m(a.y, b.y), frame: a.frame.map((v, n) => m(v, b.frame[n])), cam: a.cam?.map((v, n) => m(v, b.cam[n])), rings: a.rings };
    };
  }

  // src/ui/drums.js
  var APP = { w: 1600, h: 900 };
  var C = { page: 16183783, ink: 1841689, dim: 10721931, off: 14932939, off2: 14011320, on: 16726832, deep: 12985113 };
  var ROWS = ["Kick", "Clap", "Hat", "Bell"];
  var STEP2 = BAR / 16;
  var cell = (row2, step2) => [336 + (step2 - 1) * 76 + Math.floor((step2 - 1) / 4) * 14, 262 + row2 * 172];
  function heard(x, at, step2) {
    if (x < at) return 1e6;
    const due = (step2 - 1) * STEP2;
    const last = Math.floor((x - due) / BAR) * BAR + due;
    return Math.min(x - at, last > at + 6 ? x - last : 1e6);
  }
  var Drums = class extends Panel {
    constructor() {
      super(APP.w, APP.h);
      this.box(0, 0, APP.w, APP.h, { fill: C.page });
      this.text("bold", "Drums", 58, 60, 84, C.ink, { track: -0.02, n: 8 });
      this.disc(376, 84, 34, { fill: C.ink });
      this.box(361, 69, 10, 30, { r: 3, fill: C.page });
      this.box(380, 69, 10, 30, { r: 3, fill: C.page });
      this.text("uis", "120", 40, 434, 84, C.ink, { n: 8 });
      this.text("uim", "bpm", 26, 520, 87, C.dim, { n: 6 });
      this.dots = [];
      for (let i = 1; i <= 16; i++) this.dots.push(this.disc(cell(0, i)[0], 166, 7, { fill: C.off2 }));
      this.head = this.disc(0, 166, 13, { fill: C.ink });
      this.cells = [];
      this.pads = ROWS.map((name, r) => {
        const y = cell(r, 1)[1];
        const pad = this.panel(60, y - 62, 124, 124);
        pad.box(0, 0, 124, 124, { r: 30, fill: C.ink });
        const p = pad.panel(0, 0, 124, 124);
        if (r === 0) {
          p.disc(62, 62, 41, { fill: C.page });
          p.disc(62, 62, 29, { fill: C.ink });
          p.disc(62, 62, 14, { fill: C.on });
        }
        if (r === 1) for (const [a, b, k] of [[46, 66, -0.35], [78, 60, 0.35]]) {
          const m = p.box(a - 19, b - 33, 38, 66, { r: 19, fill: a < 60 ? C.page : C.on, rim: 4, edge: C.ink, edgeA: 1 });
          m.rotation.z = -k;
        }
        if (r === 2) {
          const a = p.box(20, 38, 84, 17, { r: 8.5, fill: C.page });
          a.rotation.z = 0.1;
          p.box(22, 64, 84, 17, { r: 8.5, fill: C.page });
          p.box(59, 22, 7, 82, { r: 3, fill: C.on });
        }
        if (r === 3) {
          p.disc(62, 60, 32, { fill: C.page });
          p.box(30, 60, 64, 24, { fill: C.page });
          p.box(22, 80, 80, 12, { r: 6, fill: C.page });
          p.disc(62, 99, 9, { fill: C.on });
        }
        this.text("uis", name, 27, 122, y + 84, C.ink, { align: 0.5, n: 6 });
        for (let i = 1; i <= 16; i++) {
          const [cx] = cell(r, i);
          const click = CLICKS.find((c) => c[1] === r && c[2] === i);
          const k = this.panel(cx - 34, y - 58, 68, 116);
          k.off = k.box(0, 0, 68, 116, { r: 17, fill: Math.floor((i - 1) / 4) % 2 ? C.off2 : C.off });
          if (click) {
            k.low = k.box(0, 5, 68, 116, { r: 17, fill: C.deep });
            k.on = k.box(0, 0, 68, 116, { r: 17, fill: C.on });
            this.cells.push({ k, at: click[0], step: i, row: r });
          }
        }
        return p;
      });
    }
    /** The state at frame `x`. In a picture that stands still no cell is lit up by the beat: it would stay that way. */
    at(x, still = false) {
      const u = (x % BAR + BAR) % BAR / STEP2;
      const i = Math.floor(u);
      const go = smooth(clamp((u - i) * 3 - 2));
      const [a, b] = [cell(0, i + 1)[0], cell(0, i < 15 ? i + 2 : 1)[0]];
      this.head.position.x = (i < 15 ? a + (b - a) * go : a) - APP.w / 2;
      const loud = [0, 0, 0, 0];
      for (const { k, at, step: step2, row: row2 } of this.cells) {
        const t = heard(x, at, step2);
        const hit = still ? 0 : Math.exp(-t / 5);
        loud[row2] = Math.max(loud[row2], hit * Math.cos(t * 0.32));
        const born = x < at ? 0 : spring((x - at) / FPS, 5, 0.42);
        k.on.visible = k.low.visible = x >= at;
        k.on.ink(over(16777215, C.on, still ? 0 : 0.85 * Math.exp(-t / 3.4)));
        k.scale.setScalar(x < at ? 1 : 0.8 + 0.2 * born + 0.13 * hit);
        k.renderOrder = 0;
      }
      this.pads.forEach((p, r) => {
        p.scale.setScalar(1 + 0.16 * loud[r]);
      });
      return this;
    }
  };

  // src/ui/icons.js
  var ICONS = {
    gear: '<path d="M10.4 3.2h3.2l.5 2.3 1.6.7 2-1.3 2.3 2.3-1.3 2 .7 1.6 2.3.5v3.2l-2.3.5-.7 1.6 1.3 2-2.3 2.3-2-1.3-1.6.7-.5 2.3h-3.2l-.5-2.3-1.6-.7-2 1.3-2.3-2.3 1.3-2-.7-1.6-2.3-.5v-3.2l2.3-.5.7-1.6-1.3-2 2.3-2.3 2 1.3 1.6-.7z" transform="translate(0.1 -0.8)"/><circle cx="12" cy="12" r="3.1"/>',
    window: '<rect x="2.6" y="4.4" width="18.8" height="15.2" rx="2.6"/><path d="M6 8h.01M8.8 8h.01M11.6 8h.01" stroke-width="1.9"/>',
    camera: '<path d="M4.4 6h9.4a2.4 2.4 0 0 1 2.4 2.4v7.2a2.4 2.4 0 0 1-2.4 2.4H4.4A2.4 2.4 0 0 1 2 15.600V8.4A2.4 2.4 0 0 1 4.4 6z" fill="#000"/><path d="M18.200 10.6 22 8v8l-3.800-2.600z" fill="#000"/>',
    mic: '<rect x="8.4" y="2.4" width="7.2" height="12.200" rx="3.6" fill="#000"/><path d="M5 11.4v.8a7 7 0 0 0 14 0v-.8M12 19.200V22M8.600 22h6.800"/>',
    sound: '<path d="M3 9.4v5.200h3.600L11.600 19V5L6.600 9.4z" fill="#000"/><path d="M15 9.200a4 4 0 0 1 0 5.600M18 6.6a7.800 7.800 0 0 1 0 10.800"/>',
    zoom: '<circle cx="10.4" cy="10.4" r="7"/><path d="M15.600 15.600 21 21" stroke-width="2.6"/><path d="M10.4 7.4v6M7.400 10.4h6"/>',
    eyeOff: '<path d="M2 12s3.700-6.4 10-6.400S22 12 22 12s-3.700 6.400-10 6.400S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4.600 3.6 19.400 20.400"/>',
    record: '<circle cx="12" cy="12" r="9.600" stroke-width="2"/><circle cx="12" cy="12" r="4.400" fill="#000"/>',
    pick: '<path d="M7.600 8.800 12 4.400l4.400 4.400M7.600 15.200 12 19.600l4.400-4.400" stroke-width="2.600"/>',
    down: '<path d="M5 9l7 7 7-7" stroke-width="2.800"/>',
    stop: '<rect x="3.600" y="3.600" width="16.800" height="16.800" rx="2.400" fill="#000" stroke="none"/>'
  };

  // src/ui/cast.js
  var C2 = { back: 1447447, surface: 2171171, raised: 2763309, ink: 16119287, dim: 10000543, red: 16726832, green: 3199320, orange: 16752394, well: 1842206 };
  var W2 = 640;
  var H2 = 520;
  var GO = { x: 476, y: 456, w: 148, h: 44 };
  var LIVE = { x: 520, y: 16.5 };
  var PREVIEW = { x: 16, y: 44, w: 608, h: 342 };
  var CastWindow = class extends Panel {
    constructor({ n = 6 } = {}) {
      super(W2, H2);
      this.shadow = this.box(6, 34, W2 - 12, H2 - 10, { r: 20, blur: 58, fill: 0, a: 0.75 });
      this.plate = this.box(0, 0, W2, H2, { r: 18, fill: C2.back, rim: 1, edgeA: 0.13, fine: true });
      this.bits = [];
      const bit = (x, y2, w, h) => {
        const p = this.panel(x, y2, w, h, 0.01);
        p.home = p.position.clone();
        this.bits.push(p);
        return p;
      };
      const key = (p, w, h, fill = C2.surface) => p.box(0, 0, w, h, { r: 8, fill, rim: 1 });
      const head = bit(0, 0, 230, 40);
      [15493726, 16039759, 6407508].forEach((c, i) => head.disc(16 + 23 * i, 16, 7, { fill: c }));
      head.put(mark(7.7), 89, 16.4);
      head.text("uis", "BloodCast", 13, 105.5, 16.6, C2.ink, { n });
      this.status = bit(500, 0, 100, 40);
      this.dot = this.status.disc(LIVE.x - 500, LIVE.y, 3.5, { fill: C2.red });
      this.liveText = this.status.text("uis", "LIVE", 12, 29.4, 16.6, C2.red, { n: 8 });
      this.clocks = this.status.panel(58, 0, 42, 40);
      this.paused = bit(430, 0, 80, 40);
      this.paused.icon(ICONS.eyeOff, 14, 13, 16.6, C2.orange);
      this.paused.text("uim", "Paused", 12, 28, 16.6, C2.orange, { n });
      const gear = bit(599, 1, 30, 32);
      gear.icon(ICONS.gear, 17, 15, 15.6, C2.dim);
      this.well = this.box(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h, { r: 12, fill: C2.well, rim: 1, fine: true });
      this.picture = this.panel(PREVIEW.x, PREVIEW.y, PREVIEW.w, PREVIEW.h, 0.02);
      this.picture.clipTo(this.well, PREVIEW.w - 2, PREVIEW.h - 2, 11);
      const y = 404;
      const source2 = bit(16, y, 196, 38);
      key(source2, 196, 38);
      source2.icon(ICONS.window, 17, 20.5, 19, C2.ink);
      source2.text("uim", "Drums", 13, 39, 19, C2.ink, { n });
      source2.icon(ICONS.pick, 11, 178, 19, C2.dim);
      const cam = bit(220, y, 68, 38);
      key(cam, 68, 38);
      cam.icon(ICONS.camera, 17, 21, 19, C2.ink);
      cam.icon(ICONS.down, 9, 53, 19, C2.dim);
      const mic = bit(296, y, 112, 38);
      key(mic, 112, 38);
      mic.icon(ICONS.mic, 16, 20, 19, C2.ink);
      this.level = [0, 1, 2, 3, 4].map((i) => [mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: 16777215, a: 0.14 }), mic.box(41 + 5.5 * i, 16 - i, 3, 6 + 2 * i, { r: 1.5, fill: i === 4 ? C2.orange : C2.green })][1]);
      mic.icon(ICONS.down, 9, 97, 19, C2.dim);
      const sound = bit(416, y, 38, 38);
      key(sound, 38, 38);
      sound.icon(ICONS.sound, 16.5, 19, 19, C2.ink);
      const fx = bit(462, y, 98, 38);
      key(fx, 98, 38);
      fx.icon(ICONS.zoom, 16, 23, 19, C2.ink);
      fx.text("uim", "Effects", 13, 41, 19, C2.ink, { n });
      const eye = bit(586, y, 38, 38);
      key(eye, 38, 38);
      this.eye = eye.icon(ICONS.eyeOff, 17, 19, 19, C2.dim);
      this.eyeOn = eye.icon(ICONS.eyeOff, 17, 19, 19, C2.orange).fade(0);
      const f = 456;
      this.idle = [];
      const dest = bit(16, f, 196, 44);
      key(dest, 196, 44);
      dest.text("uim", "X, YouTube, Twit\u2026", 13, 11, 22, C2.ink, { n });
      dest.icon(ICONS.pick, 11, 178, 22, C2.dim);
      const quality = bit(220, f, 112, 44);
      key(quality, 112, 44);
      quality.text("uim", "1080p30", 13, 11, 22, C2.ink, { n });
      quality.icon(ICONS.pick, 11, 94, 22, C2.dim);
      this.idle.push(dest, quality);
      this.live = [];
      const places = bit(16, f, 112, 44);
      key(places, 112, 44);
      places.text("uim", "4 of 4 live", 13, 11, 22, C2.ink, { n });
      places.icon(ICONS.pick, 11, 94, 22, C2.dim);
      this.live.push(places);
      [["9.0 Mbps", "Sending", C2.ink, 142, 72], ["Good", "Health", C2.green, 222, 40], ["0", "Dropped", C2.ink, 276, 48]].forEach(([a, b, c, x, w]) => {
        const p = bit(x, f, w, 44);
        p.text("uim", a, 13, 0, 15.6, c, { n });
        p.text("ui", b, 11, 0, 31, C2.dim, { n });
        this.live.push(p);
      });
      const rec = this.rec = bit(340, f, 72, 44);
      key(rec, 72, 44);
      rec.icon(ICONS.record, 18.5, 22, 22, C2.ink);
      rec.icon(ICONS.down, 9, 57, 22, C2.dim);
      this.go = bit(GO.x, GO.y, GO.w, GO.h);
      this.goFace = this.go.box(0, 0, GO.w, GO.h, { r: 8, fill: C2.red, fine: true });
      this.goText = this.go.text("uis", "Start Streaming", 13, GO.w / 2, GO.h / 2, 16777215, { align: 0.5, n: 10 });
      this.stop = bit(GO.x, GO.y, GO.w, GO.h);
      key(this.stop, GO.w, GO.h);
      this.stop.icon(ICONS.stop, 13, 55, 22, C2.red);
      this.stop.text("uis", "Stop", 13, 71, 22, C2.ink, { n });
      this.time = this.clocks.put(new Digits("uim", 12, C2.ink, "0:00", { wrap: [10, 6, 10] }), 15, 16.6);
      this.menu = this.add(effects()) && this.children[this.children.length - 1];
      this.menu.position.set(304.5 + 162 - W2 / 2, H2 / 2 - 38 - 180, 0.05);
    }
    /** Live since `t` seconds, or not yet if that is below 0. `menu` is how far the Effects menu is open. */
    set(t, { menu = 0, sea: sea2 = false, press: press2 = 0, level = 0.5 } = {}) {
      const on = t >= 0;
      this.status.visible = on;
      this.paused.visible = false;
      for (const m of this.idle) m.visible = !on;
      for (const m of this.live) m.visible = on;
      this.rec.visible = true;
      this.go.visible = !on;
      this.stop.visible = on;
      this.go.scale.setScalar(1 - 0.05 * press2);
      if (on) {
        const k = Math.floor(t);
        this.time.set([Math.floor(k / 60), Math.floor(k % 60 / 10), k % 10]);
        this.dot.fade(0.55 + 0.45 * Math.cos(t * Math.PI * 2) ** 2);
      }
      this.hear(level);
      this.menu.visible = menu > 0;
      this.menu.scale.setScalar(0.96 + 0.04 * menu);
      this.menu.pick(sea2);
    }
    /** `v` is 0 to 1, lighting the bars one by one. */
    hear(v) {
      this.level.forEach((m, i) => {
        m.visible = v >= (i + 0.5) / 5 * 0.9;
      });
    }
  };
  function effects() {
    const m = new Panel(324, 360);
    const n = 8;
    m.box(4, 12, 316, 356, { r: 14, blur: 24, fill: 0, a: 0.45 });
    m.box(0, 0, 324, 360, { r: 12, fill: C2.surface, rim: 1, edgeA: 0.16 });
    const toggle = (y, on) => {
      m.box(280, y - 9, 30, 18, { r: 9, fill: on ? C2.green : 4737100 });
      m.disc(on ? 301 : 289, y, 7, { fill: 16777215 });
    };
    const words = (t, y) => m.text("ui", t, 13, 14, y, C2.ink, { n });
    const pick = (list, on, x, y, w) => {
      const each = (w - 4 - 2 * (list.length - 1)) / list.length;
      m.box(x, y - 15, w, 30, { r: 8, fill: C2.back });
      list.forEach((t, i) => {
        const a = x + 2 + i * (each + 2);
        if (i === on) m.box(a, y - 13, each, 26, { r: 6, fill: 3815998 });
        m.text("uim", t, 12.5, a + each / 2, y, i === on ? C2.ink : C2.dim, { align: 0.5, n });
      });
    };
    const rule = (y) => m.box(14, y, 296, 1, { fill: 3684411 });
    words("Smart zoom", 22.5);
    toggle(22, true);
    pick(["Clicks", "Cursor", "Code"], 0, 15, 57, 294);
    words("Zoom", 92.5);
    m.box(129, 90.5, 130, 3, { r: 1.5, fill: 4737100 });
    m.box(129, 90.5, 36, 3, { r: 1.5, fill: C2.ink });
    m.disc(165, 92, 7, { fill: 16777215 });
    m.text("uim", "1.7\xD7", 12, 309, 92.5, C2.dim, { align: 1, n });
    rule(114);
    words("Cursor", 139);
    pick(["Native", "Smooth", "Large", "Spotlight"], 0, 57.5, 139, 256);
    words("Show clicks", 174);
    toggle(174, true);
    words("Show keyboard shortcuts", 207);
    toggle(207, false);
    rule(229);
    words("Layout", 254.5);
    const page = (x, on, parts2) => {
      if (on) m.box(x - 17, 240, 34, 28, { r: 6, fill: 3815998 });
      const w = x > 290 ? 11 : 28;
      m.box(x - w / 2, 245.5, w, 17, { r: 2.5, fill: 5592410 });
      for (const [a, b, c, d, hex] of parts2) m.box(x - w / 2 + a * w, 245.5 + b * 17, c * w, d * 17, { r: 1, fill: hex });
    };
    page(126.5, true, [[0, 0, 1, 1, C2.ink]]);
    page(160.5, false, [[0.12, 0.12, 0.76, 0.76, C2.ink]]);
    page(194.5, false, [[0.03, 0.08, 0.81, 0.83, C2.ink], [0.74, 0.62, 0.23, 0.35, C2.red]]);
    page(228.5, false, [[0.03, 0.18, 0.63, 0.63, C2.ink], [0.69, 0.18, 0.28, 0.63, C2.red]]);
    page(262.5, false, [[0, 0, 1, 1, C2.dim], [0.51, 0.47, 0.46, 0.46, C2.ink]]);
    page(297.5, false, [[0.02, 0.09, 0.96, 0.36, C2.ink], [0.02, 0.47, 0.96, 0.44, C2.red]]);
    words("Background", 291.5);
    const dots = {};
    [["none", 118.5, 2763309], ["graphite", 148.5, 3816e3], ["ember", 178.5, 14833484], ["ocean", 208.5, 4095153], ["blur", 238.5, 2763309], ["desktop", 268.5, 2763309], ["picture", 298.5, 2763309]].forEach(([k, x, hex]) => {
      const d = dots[k] = m.disc(x, 291, 10, { fill: hex, rim: 1, edge: 16777215, edgeA: 0.3 });
      d.hex = hex;
    });
    m.icon('<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>', 13, 118.5, 291, C2.ink);
    m.put(mark(5.6, { hex: C2.ink }), 238.5, 291);
    m.icon('<rect x="4" y="5" width="16" height="11" rx="2" fill="#000"/><path d="M9 20h6"/>', 12, 268.5, 291, C2.ink);
    m.icon('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M5 17l5-5 4 4 2-2 3 3"/>', 12, 298.5, 291, C2.ink);
    rule(315);
    words("More\u2026", 338.5);
    m.icon('<path d="M9 5l7 7-7 7" stroke-width="2.4"/>', 11, 302, 338, C2.dim);
    m.pick = (sea2) => {
      const [a, b] = sea2 ? [dots.none, dots.ocean] : [dots.ocean, dots.none];
      for (const [d, on] of [[a, false], [b, true]]) {
        d.u.rim.value = on ? 2 : 1;
        d.u.edge.value.w = on ? 1 : 0.3;
      }
    };
    m.pick(false);
    return m;
  }
  var OCEAN = { x: 304.5 + 208.5, y: 38 + 291, r: 10 };
  var EFFECTS = { x: 462 + 49, y: 404 + 19 };
  var Floating = class extends Panel {
    constructor() {
      super(272, 44);
      this.box(2, 8, 268, 44, { r: 12, blur: 14, fill: 0, a: 0.4 });
      this.box(0, 0, 272, 44, { r: 12, fill: C2.surface, rim: 1, edgeA: 0.16 });
      this.disc(15.5, 22, 3.5, { fill: C2.red });
      this.time = this.put(new Digits("uim", 12, C2.ink, "0:00", { wrap: [10, 6, 10] }), 40, 22);
      [[ICONS.mic, 13, C2.ink], [ICONS.camera, 15, C2.ink], ['<rect x="2.6" y="5" width="18.8" height="14" rx="2.6"/><circle cx="12" cy="10.600" r="2.200"/><path d="M8 17c.6-2.400 2-3.400 4-3.400s3.400 1 4 3.400"/>', 16, C2.dim], [ICONS.eyeOff, 15, C2.dim], [ICONS.stop, 12, C2.red]].forEach(([i, size2, c], k) => this.icon(i, size2, 272 - 6 - 16 - 36 * (4 - k), 22, c));
    }
    set(t) {
      const k = Math.max(0, Math.floor(t));
      this.time.set([Math.floor(k / 60), Math.floor(k % 60 / 10), k % 10]);
    }
  };

  // src/ui/face.js
  var FRAG3 = (
    /* glsl */
    `
${RAY}${SMIN}${DROP}${LAMP}
uniform vec4 pose;   // lean, turn, squash, how far up
uniform vec4 eye;    // where it looks, how far the lids are closed, size of the pupil
uniform vec3 keyL, keyC, rimC, amb, fillC; uniform vec2 jit;
uniform float gleam;
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
const vec3 EYE = vec3(0.0, 0.03, 0.655);
const float ER = 0.50;

vec3 local(vec3 p) {
  p.y -= pose.w - 1.0;
  float a = pose.x, b = pose.y;
  p.xy = vec2(cos(a) * p.x + sin(a) * p.y, -sin(a) * p.x + cos(a) * p.y);
  p.xz = vec2(cos(b) * p.x - sin(b) * p.z, sin(b) * p.x + cos(b) * p.z);
  float w = 1.0 / sqrt(pose.z);
  return vec3(p.x / w, p.y / pose.z - 1.0, p.z / w);
}
float seg(vec3 p, vec3 a, vec3 b) { vec3 q = p - a, v = b - a; return length(q - v * clamp(dot(q, v) / dot(v, v), 0.0, 1.0)); }
float puck(vec3 p, float r, float h, float e) { vec2 d = vec2(length(p.yz) - r + e, abs(p.x) - h + e); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }

// x: distance, y: what it is. 1 the drop, 2 its eye, 3 dark plastic, 4 cushion, 5 foam, 6 red trim.
vec2 map(vec3 p) {
  vec3 q = local(p);
  float b = drop(q);
  vec3 e = q - EYE;
  float lid = length(e) - ER - 0.022;
  float top = mix(0.80, -0.10, eye.z) * ER, low = mix(-0.93, -0.12, eye.z) * ER;
  float slant = e.y - 0.10 * e.x * (1.0 - eye.z);
  float lids = min(max(lid, top - slant), max(lid, e.y - low));
  b = smin(b, lids, 0.05);
  vec2 r = vec2(b, 1.0);
  float ball = length(e) - ER;
  if (ball < r.x) r = vec2(ball, 2.0);
  // Headphones.
  vec3 h = q - vec3(0.0, 0.20, -0.04);
  float ax = abs(h.x);
  vec2 bd = vec2(length(h.xy) - 1.19, h.z);
  float band = h.y > 0.0 ? length(max(abs(bd) - vec2(0.012, 0.085), 0.0)) - 0.034 : length(vec3(ax - 1.19, h.y, h.z)) - 0.045;
  band = min(band, max(abs(length(h.xy) - 1.135) - 0.035, max(abs(h.z) - 0.10, 0.80 - h.y)) - 0.02);
  float cup = puck(vec3(ax - 1.13, h.y + 0.05, h.z), 0.41, 0.115, 0.06);
  if (min(band, cup) < r.x) r = vec2(min(band, cup), 3.0);
  float trim = length(vec2(length(vec2(h.y + 0.05, h.z)) - 0.285, ax - 1.245)) - 0.020;
  if (trim < r.x) r = vec2(trim, 6.0);
  float pad = length(vec2(length(vec2(h.y + 0.05, h.z)) - 0.31, ax - 0.98)) - 0.105;
  if (pad < r.x) r = vec2(pad, 4.0);
  // The microphone on its arm.
  float arm = smin(seg(q, vec3(-1.20, 0.05, 0.10), vec3(-1.10, -0.52, 0.66)), seg(q, vec3(-1.10, -0.52, 0.66), vec3(-0.60, -0.70, 1.06)), 0.12) - 0.030;
  if (arm < r.x) r = vec2(arm, 3.0);
  vec3 f = q - vec3(-0.52, -0.71, 1.10); f.xy = mat2(0.96, 0.28, -0.28, 0.96) * f.xy;
  float foam = length(f / vec3(1.25, 1.0, 1.0)) - 0.135;
  if (foam < r.x) r = vec2(foam, 5.0);
  r.x *= 0.88 * min(pose.z, 1.0);
  return r;
}
vec3 normal(vec3 p) { vec2 k = vec2(1, -1); float e = 0.0015; return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }

// What it mirrors: a wide lamp, a strip on the other side, and the screen it is looking at.
vec3 room(vec3 d) {
  vec3 c = amb * (0.35 + 0.5 * smoothstep(-0.6, 0.9, d.y));
  c += keyC * 1.9 * lamp(d, normalize(vec3(-0.62, 0.58, 0.60)), normalize(vec3(0.70, 0.0, 0.72)), vec2(0.34, 0.50), 0.08);
  c += rimC * 1.6 * lamp(d, normalize(vec3(0.94, 0.22, -0.02)), normalize(vec3(0.02, 0.0, 1.0)), vec2(0.13, 0.95), 0.07);
  c += fillC * 0.9 * lamp(d, normalize(vec3(0.25, -0.28, 0.95)), normalize(vec3(0.95, 0.0, -0.25)), vec2(0.34, 0.20), 0.06);
  return c;
}
float shade_(vec3 p, vec3 n, vec3 l) {
  float t = 0.03; float r = 1.0;
  for (int i = 0; i < 22; i++) { float d = map(p + n * 0.012 + l * t).x; if (d < 0.0015) return 0.0; r = min(r, 9.0 * d / t); t += clamp(d, 0.02, 0.22); if (t > 2.8) break; }
  return clamp(r, 0.0, 1.0);
}
float open_(vec3 p, vec3 n) { float a = 0.0, k = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i) * float(i) * 0.6; a += (h - map(p + n * h).x) * k; k *= 0.62; } return clamp(1.0 - 1.9 * a, 0.0, 1.0); }

void main() {
  vec3 ro, rd; ray(ro, rd);
  // Nothing of it is outside this ball.
  vec3 oc = ro - vec3(0.0, 0.45, 0.0); float B = dot(oc, rd); float K = B * B - dot(oc, oc) + 2.2 * 2.2;
  if (K < 0.0) discard;
  float t = max(-B - sqrt(K), 0.0); float far = -B + sqrt(K); float id = 0.0; float near = 1e3;
  for (int i = 0; i < 90; i++) { vec2 m = map(ro + rd * t); if (m.x < 0.0008 * (0.3 + t * 0.2)) { id = m.y; break; } t += m.x; if (t > far) break; }
  if (id < 0.5) discard;
  vec3 p = ro + rd * t; vec3 n = normal(p); vec3 v = -rd;
  vec3 l = normalize(keyL + vec3(jit * 0.16, 0.0));
  float sh = shade_(p, n, l); float ao = open_(p, n);
  float kd = max(dot(n, l), 0.0); float wrap = pow(clamp(0.5 + 0.5 * dot(n, l), 0.0, 1.0), 2.2);
  float rim = pow(clamp(dot(n, normalize(vec3(0.86, 0.30, -0.42))), 0.0, 1.0), 1.4);
  float fill = clamp(0.55 + 0.45 * dot(n, normalize(vec3(0.30, -0.25, 0.92))), 0.0, 1.0);
  float nv = clamp(dot(n, v), 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 light = keyC * mix(kd, wrap, 0.45) * mix(0.18, 1.0, sh) + rimC * rim * 0.9 + fillC * fill * 0.36 * ao + amb * ao * (0.55 + 0.45 * n.y);
  vec3 c;
  vec3 rl = reflect(rd, n);
  if (id < 1.5) {
    // Light goes a little way in, so its shadows stay red, and it never burns out.
    vec3 e = light + (keyC * wrap * 0.16 + rimC * pow(1.0 - nv, 2.0) * 0.35) * ao;
    c = RED * (1.0 - exp(-e * 0.92));
    c += room(rl) * fres * gleam * 0.62 * mix(0.4, 1.0, ao) + keyC * pow(max(dot(rl, l), 0.0), 70.0) * 0.16 * sh;
  } else if (id < 2.5) {
    vec3 e = normalize(local(p) - EYE);
    vec3 at = normalize(vec3(eye.x, eye.y, sqrt(max(1.0 - eye.x * eye.x - eye.y * eye.y, 0.05))));
    float a = acos(clamp(dot(e, at), -1.0, 1.0));
    vec3 white = vec3(0.93, 0.92, 0.91);
    float iris = smoothstep(eye.w + 0.012, eye.w - 0.012, a);
    c = mix(white, vec3(0.006), iris);
    c = mix(c, vec3(0.055, 0.010, 0.010), smoothstep(eye.w * 0.84, eye.w * 0.80, a) * smoothstep(eye.w * 0.52, eye.w * 0.56, a) * 0.8);
    c *= (1.0 - exp(-light * 1.5)) * mix(0.55, 1.0, ao);
    c += room(rl) * (0.05 + 0.5 * fres) * gleam;
    c += vec3(1.0, 0.98, 0.96) * max(keyC.g, 0.35) * smoothstep(0.125, 0.10, length(e.xy - at.xy * 0.72 - vec2(-0.16, 0.20))) * 0.95;
  } else if (id < 3.5) c = vec3(0.020, 0.020, 0.023) * light * 1.4 + room(rl) * (fres * 0.9 + 0.012) * gleam * ao;
  else if (id < 4.5) c = vec3(0.036, 0.034, 0.037) * light + room(rl) * fres * 0.12 * ao;
  else if (id < 5.5) c = vec3(0.022) * light + room(rl) * fres * 0.05;
  else c = RED * (light * 0.8 + 0.25) + room(rl) * fres * gleam;
  o = vec4(max(c, 0.0), 1.0);
}`
  );
  var BACK = (
    /* glsl */
    `
uniform float x;
float soft(vec2 p, float r, float e) { return smoothstep(r + e, r - e, length(p)); }
void main() {
  vec2 p = (vUv - 0.5) * 2.0; vec3 c = mix(vec3(0.050, 0.012, 0.016), vec3(0.17, 0.040, 0.032), smoothstep(-1.0, 1.1, p.y + 0.3 * p.x));
  c += vec3(1.0, 0.10, 0.06) * 0.55 * exp(-pow(abs(p.y - 0.55) * 2.6, 2.0));
  c += vec3(1.0, 0.62, 0.30) * 0.75 * soft(p - vec2(0.72, 0.18), 0.17, 0.06);
  for (int i = 0; i < 7; i++) { float k = float(i); vec2 q = vec2(sin(k * 2.4) * 0.95, -0.15 + 0.75 * fract(k * 0.618)); c += mix(vec3(1.0, 0.5, 0.25), vec3(0.45, 0.6, 1.0), step(0.6, fract(k * 0.41))) * 0.16 * soft(p - q, 0.10 + 0.07 * fract(k * 0.77), 0.03); }
  o = vec4(c, 1.0);
}`
  );
  var LIGHT = { key: [1.75, 1.6, 1.5], rim: [1.25, 0.42, 0.26], fill: [0.42, 0.5, 0.66], amb: [0.17, 0.12, 0.14] };
  var HIGH = 3.9;
  var FOV3 = 26;
  var Webcam = class {
    constructor(size2 = 900) {
      const v = (n) => ({ value: n });
      const v3 = (...a) => v(new Vector3(...a));
      this.pass = new Pass(
        FRAG3,
        { invP: v(new Matrix4()), camW: v(new Matrix4()), prof: v(profile()), pose: v(new Vector4()), eye: v(new Vector4()), keyL: v3(-0.55, 0.66, 0.62), keyC: v3(...LIGHT.key), rimC: v3(...LIGHT.rim), amb: v3(...LIGHT.amb), fillC: v3(...LIGHT.fill), jit: v(new Vector2()), gleam: v(1) },
        { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }
      );
      this.back = new Pass(BACK, { x: v(0) });
      this.cam = new Cam({ fov: FOV3 });
      this.size = size2;
      this.to = new WebGLRenderTarget(size2, size2, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: NoColorSpace });
      this.to.texture.anisotropy = 8;
    }
    get texture() {
      return this.to.texture;
    }
    /** `look` is where the eye looks, `lid` how far it is closed, `wide` the size of the pupil. */
    draw(stage, { look = [0, 0], lid = 0, nod = 0, lean = 0, turn: turn2 = 0, wide = 0.47, up = 0 } = {}) {
      const c = this.cam;
      c.pos.set(0, 0.92, HIGH / 2 / Math.tan(FOV3 / 2 * (Math.PI / 180)));
      c.look.set(0, 0.92, 0);
      const square = { width: this.size, height: this.size, w: this.size, h: this.size };
      c.aim({ lens: [0, 0], px: [0, 0] }, square);
      this.back.draw(stage.renderer, this.to);
      const u = this.pass.u;
      setRay(u, c.c);
      u.pose.value.set(lean, turn2, 1 + 0.045 * nod, up);
      u.eye.value.set(look[0], look[1], lid, wide);
      this.pass.draw(stage.renderer, this.to);
      return this;
    }
  };
  function mood(x) {
    const b = (x % 30 + 30) % 30;
    const side = Math.floor(x / 60) % 2 ? 1 : -1;
    let lid = 0;
    for (const f of [96, 212, 330]) {
      const u = ((x - f) % 360 + 360) % 360;
      const d = u > 180 ? u - 360 : u;
      if (d > -4 && d < 7) lid = Math.max(lid, d < 0 ? smooth(1 + d / 4) : 1 - smooth(d / 7));
    }
    return { lid, nod: Math.exp(-b / 6) * Math.cos(b * 0.38), lean: 0.04 * side * (1 - Math.exp(-b / 5)) * Math.exp(-b / 36) };
  }

  // src/worlds/mac.js
  var FOV4 = 28;
  var PAPER = 15525595;
  var CAST = { x: 70, y: 330, k: 1.25 };
  var DRUMS = { x: 360, y: 142, w: 1480, h: 1480 * (9 / 16) };
  var onCast = (p) => [CAST.x + p.x * CAST.k, CAST.y + p.y * CAST.k];
  var onDrums = ([x, y]) => [DRUMS.x + (x + 9) / APP.w * DRUMS.w, DRUMS.y + (y + 22) / APP.h * DRUMS.h];
  var START = onCast({ x: GO.x + GO.w / 2 + 8, y: GO.y + GO.h / 2 + 4 });
  var FRONT2 = 762;
  var NEXT2 = [W / 2 + 20, H / 2 + 30];
  var SEA = onCast(OCEAN);
  var trips = (() => {
    const at = (i) => onDrums(cell(CLICKS[i][1], CLICKS[i][2]));
    return [
      [222, 288, ...START, 90],
      [322, 382, ...at(0), 60],
      [396, 416, ...at(1), 20],
      [426, 446, ...at(2), 20],
      [456, 476, ...at(3), 10],
      [484, 493, ...at(4), 0],
      [498, 508, ...at(5), -16],
      [513, 523, ...at(6), -16],
      [528, 538, ...at(7), -16],
      [546, 566, ...at(8), 20],
      [724, 755, 210, 610, -30],
      [767, 789, ...onCast(EFFECTS), 20],
      [802, 834, SEA[0] + 2, SEA[1] + 3, 30]
    ];
  })();
  function pointer(x) {
    let [px, py] = [1210, 600];
    for (const [a, b, tx, ty, bow] of trips) {
      const e = inOutCubic(span(x, a, b));
      px = mix(px, tx, e);
      py = mix(py, ty, e) + bow * Math.sin(Math.PI * e);
    }
    return [px, py];
  }
  var press = new Set(CLICKS.map((c) => c[0]));
  var ZOOM = 1.7;
  var PRESSES = [HIT.live, ...press, FRONT2, HIT.effects, HIT.ocean];
  var WEBCAM = [1 - 0.1575 - 0.0197, 0.035, 0.1575, 0.28];
  var stream = direct(210, 1e3, (f) => {
    const [x, y] = pointer(f);
    return { x: (x - DRUMS.x) / DRUMS.w, y: (y - DRUMS.y) / DRUMS.h, press: press.has(f) };
  }, (f) => ({ zoom: ZOOM, padding: f >= HIT.ocean ? 0.06 : 0, cam: WEBCAM }));
  var window_ = (p, x, y, w, h, bar, fill) => {
    const g = p.panel(x, y - bar, w, h + bar);
    g.box(8, 30, w - 16, h + bar - 6, { r: 20, blur: 50, fill: 1707032, a: 0.5 });
    g.plate = g.box(0, 0, w, h + bar, { r: 14, fill, rim: 1, edge: 16777215, edgeA: 0.35 });
    [15493726, 16039759, 6407508].forEach((c, i) => g.disc(24 + 24 * i, bar / 2, 7.5, { fill: c }));
    g.body = g.panel(0, 0, w, h + bar);
    g.body.clipTo(g.plate, w, h + bar, 13);
    return g;
  };
  var View = class extends Panel {
    constructor(webcam2) {
      super(APP.w, APP.h);
      this.plate = this.box(0, 0, APP.w, APP.h, { r: 22, fill: 0 });
      this.all = this.panel(0, 0, APP.w, APP.h);
      this.all.clipTo(this.plate, APP.w, APP.h, 22);
      this.sea = this.all.box(0, 0, APP.w, APP.h, { fill: 4095153, fill2: 1319739, dir: [0.7, -0.7] });
      this.shade = this.all.box(0, 0, APP.w, APP.h, { r: 20, blur: 50, fill: 0, a: 0.5 });
      this.win = this.all.panel(0, 0, APP.w, APP.h);
      this.edge = this.win.box(0, 0, APP.w, APP.h, { fill: 0, a: 0 });
      this.win.clipTo(this.edge, APP.w, APP.h, 0);
      this.win.add(this.app = new Drums());
      this.rings = [0, 1, 2].map(() => {
        const c = new Click(96, brand.main);
        this.app.add(c);
        return c;
      });
      this.app.add(this.hand = new Pointer(4.3));
      this.face = this.all.panel(0, 0, 252, 252);
      this.ring = this.face.disc(126, 126, 126, { fill: 16777215 });
      this.photo = this.face.photo(webcam2.texture, 7, 7, 238, 238, { r: 119 });
    }
    /** `d` is what the director says, `x` the frame. */
    set(d, x, { point = true, face = true, radius = 0.018, still = false } = {}) {
      const [fx, fy, fw, fh] = [d.frame[0] * APP.w, d.frame[1] * APP.h, d.frame[2] * APP.w, d.frame[3] * APP.h];
      const open = 1 - d.frame[2];
      this.sea.visible = this.shade.visible = open > 5e-4;
      const put = (m, a, b, w2, h2) => m.position.set(a + w2 / 2 - APP.w / 2, APP.h / 2 - b - h2 / 2, m.position.z);
      this.edge.size(fw, fh);
      put(this.edge, fx, fy, fw, fh);
      this.shade.size(fw, fh);
      put(this.shade, fx, fy + 14, fw, fh);
      this.win.clip = { node: this.edge, w: fw, h: fh, r: radius * APP.h * clamp(open / 0.12) };
      const [w, h] = [fw * d.zoom, fh * d.zoom];
      this.app.scale.setScalar(w / APP.w);
      put(this.app, fx + d.left * fw, fy + d.top * fh, w, h);
      this.app.at(x, still);
      this.hand.visible = point;
      this.hand.scale.setScalar(4.3 * (1 - 0.16 * pressed(x, PRESSES.slice(1, 10))));
      this.hand.position.set(d.x * APP.w - APP.w / 2, APP.h / 2 - d.y * APP.h, 0);
      this.rings.forEach((c, i) => {
        const r = d.rings[i];
        c.visible = !!r && x - r[0] < 30 && x >= r[0];
        if (c.visible) {
          c.position.set(r[1] * APP.w - APP.w / 2, APP.h / 2 - r[2] * APP.h, 0);
          c.at(x - r[0]);
        }
      });
      this.face.visible = face && !!d.cam;
      if (d.cam) put(this.face, d.cam[0] * APP.w, d.cam[1] * APP.h, 252, 252);
      return this;
    }
  };
  function layer(root, base) {
    if (!root.parts) {
      root.parts = [];
      root.traverse((m) => {
        if (m.isMesh) {
          let top = 0;
          for (let p = m; p && p !== root; p = p.parent) if (p.last) top = 1e6;
          root.parts.push([m, m.renderOrder + top]);
        }
      });
      root.parts.sort((a, b) => a[1] - b[1]);
    }
    if (root.base !== base) root.parts.forEach(([m], i) => {
      m.renderOrder = base + i;
    });
    root.base = base;
  }
  var LINES = [
    { words: ["It goes ", "in", " when you click."], from: 352, to: 464 },
    { words: ["It ", "stays", " while you work."], from: 468, to: 590 },
    { words: ["It goes back ", "out", " when you rest."], from: 596, to: 748 }
  ];
  var SLOT = { x: 482, y: 72, w: 880 };
  var Mac = class {
    constructor(webcam2) {
      this.webcam = webcam2;
      this.scene = new Scene();
      this.cam = new Cam({ fov: FOV4, near: 2, far: 9e3 });
      this.hand = new Hand();
      const under = () => {
        const m = box2(W - 60, H - 40, { r: 40, blur: 120, fill: 3810840, a: 0.42 });
        this.scene.add(m);
        return m;
      };
      this.shadows = [under(), under()];
      const d = this.desk = new Panel(W, H);
      this.scene.add(d);
      d.plate = d.box(0, 0, W, H, { r: 0, fill: 16762778, fill2: 14971002, dir: [0, -1], fine: true });
      d.all = d.panel(0, 0, W, H);
      d.all.disc(1330, 380, 150, { fill: 16773327 });
      [[300, 1150, 900, 420, 14245999], [1500, 1130, 1100, 400, 12603240], [760, 1230, 1200, 420, 9386590], [1700, 1290, 900, 430, 6236752], [200, 1330, 1e3, 420, 3940162]].forEach(([x, y, w, h, c]) => {
        const m = d.all.disc(x, y, 1, { fill: c });
        m.size(2, 2);
        m.scale.set(w, h, 1);
      });
      d.all.box(0, 0, W, 34, { fill: 2756640, a: 0.32 });
      d.all.text("uis", "Drums", 17, 28, 17.5, 16777215, { n: 6 });
      ["File", "Edit", "View", "Window", "Help"].forEach((t2, i) => d.all.text("uim", t2, 17, 104 + [0, 52, 106, 164, 250][i], 17.5, 16777215, { a: 0.92, n: 6 }));
      this.back = new Group();
      this.front = new Group();
      d.all.add(this.back, this.front);
      const drumWindow = () => {
        const g = window_(new Panel(W, H), DRUMS.x, DRUMS.y, DRUMS.w, DRUMS.h, 46, 15327957);
        g.parent.remove(g);
        g.text("uis", "Drums", 17, DRUMS.w / 2, 23.5, 6116940, { align: 0.5, n: 6 });
        g.app = new Drums();
        g.app.scale.setScalar(DRUMS.w / APP.w);
        g.body.put(g.app, DRUMS.w / 2, 46 + DRUMS.h / 2);
        return g;
      };
      this.drums = drumWindow();
      this.cast = new CastWindow({ n: 9 });
      this.cast.scale.setScalar(CAST.k);
      this.cast.position.set(CAST.x + 320 * CAST.k - W / 2, H / 2 - CAST.y - 260 * CAST.k, 0);
      d.all.add(this.drums, this.cast);
      this.float = new Floating();
      this.float.scale.setScalar(1.5);
      d.all.put(this.float, 1610, 66);
      this.view = new View(webcam2);
      this.scene.add(this.view);
      this.small = new Picture(APP.w, APP.h, 0.8);
      this.copy = new View(webcam2);
      this.small.scene.add(this.copy);
      this.cast.picture.photo(this.small.texture, 0, 0, PREVIEW.w, PREVIEW.h);
      this.cast.menu.last = true;
      this.hole = photo(null, 2, 2, { r: 1 });
      this.hole.scale.setScalar(OCEAN.r * CAST.k);
      d.all.put(this.hole, SEA[0], SEA[1]);
      this.over = photo(null, OCEAN.r * CAST.k * 2 * 0.8716, OCEAN.r * CAST.k * 2 * 0.4903);
      d.all.put(this.over, SEA[0], SEA[1]);
      this.rim = new Object3D();
      d.all.put(this.rim, SEA[0], SEA[1]);
      const top = SLOT.y + SLOT.w * 9 / 32 + 30;
      const left = -SLOT.x - SLOT.w / 2 + 4;
      this.labels = [type("semi", "Your screen", 38, brand.ink, { n: 10 }), type("semi", "What viewers see", 38, brand.ink, { n: 10 })];
      this.labels[0].position.set(left, top, 0);
      this.labels[1].position.set(SLOT.x - SLOT.w / 2 + 4, top, 0);
      this.live = new Group();
      this.live.add(this.dot = disc(9, { fill: brand.main }));
      const t = type("semi", "LIVE", 34, brand.main, { n: 10 });
      t.position.set(22, -12.4, 0);
      this.live.add(t);
      this.live.position.set(SLOT.x + SLOT.w / 2 - 112, top + 13, 0);
      this.scene.add(...this.labels, this.live);
      this.lines = LINES.map((l) => {
        const all = row("bold", l.words.join(""), 106, brand.ink, { y: -352, track: -0.025, n: 14 });
        const [a, b] = [l.words[0].length, l.words[0].length + l.words[1].length];
        for (const m of all) {
          m.hot = m.i >= a && m.i < b;
          if (m.hot) m.ink(brand.main);
          this.scene.add(m);
        }
        return { ...l, all };
      });
      const z = Math.log;
      this.zoom = glide([[210, 0, 12e-4], [240, 0.02], [288, z(1.5)], [304, z(1.5)], [346, 0, 0], [560, z(1.02)], [722, z(1)], [748, z(1.02)], [792, z(3)], [838, z(3.25)]]);
      this.cx = glide([[210, 0], [240, 0], [288, -316], [304, -316], [346, 0], [722, 0], [748, -20], [792, -592], [838, -612]]);
      this.cy = glide([[210, 0], [240, 0], [288, -176], [304, -176], [346, 0], [722, 0], [748, 0], [792, 10], [838, -6]]);
    }
    /** The desktop, as large as the frame or in its place on the left. `apart` is how far the two pictures are apart. */
    place(x, apart) {
      const d = this.desk;
      const k = Math.exp(mix(0, Math.log(SLOT.w / W), apart));
      d.position.set(-SLOT.x * apart, SLOT.y * apart, 0);
      d.scale.setScalar(k);
      d.plate.u.r.value = 26 * apart;
      d.all.clipTo(d.plate, W, H, 26 * apart);
    }
    /** Everything on the desktop at frame `x`. */
    set(x, stage, { menu = 0, sea: sea2 = x >= HIT.ocean, level = 0.45 } = {}) {
      const on = (x - HIT.live) / FPS;
      this.cast.set(x >= HIT.live ? on : -1, { menu, sea: sea2, press: pressed(x, [HIT.live]), level });
      this.float.set(on);
      this.float.visible = x >= HIT.live;
      this.drums.app.at(x, stage.bare);
      const cast = x < HIT.live + 14 || x >= FRONT2;
      const order2 = cast ? [this.drums, this.cast] : [this.cast, this.drums];
      order2.forEach((g, i) => layer(g, 2e5 + i * 5e3));
      layer(this.float, 21e4);
      this.hole.renderOrder = 22e4;
      this.over.renderOrder = 220001;
      this.over.visible = false;
    }
    /** The way out: from the swatch to the whole desktop, which has been live all this time. */
    leave(s, stage, x) {
      const inside2 = stage.still(this.after, S.outMac);
      const round = stage.still(this.after, S.outMac, 64, false, 2.04);
      const d = stream(999);
      if (s.i === 0) {
        this.webcam.draw(stage, { ...mood(x), look: [0.1, 0.05] });
        this.copy.set(d, x, { point: false, still: true });
        this.small.draw(stage);
      }
      const gate2 = { at: vec(SEA[0] - W / 2, H / 2 - SEA[1], 0), out: vec(0, 0, 1), tall: OCEAN.r * CAST.k * 2 * 0.4903 };
      this.wayOut ??= leaving("mac", full(FOV4), gate2.tall / 2 / Math.tan(FOV4 * Math.PI / 360), true);
      const u = this.wayOut(x);
      this.place(x, 0);
      this.set(x, stage, { menu: 1 - smooth(span(u, 0.34, 0.22)), level: 0.35 + 0.3 * Math.abs(Math.sin(x * 0.21)) });
      for (const m of [this.view, this.live, ...this.labels, ...this.shadows]) m.visible = false;
      for (const l of this.lines) for (const m of l.all) m.visible = false;
      this.hole.visible = this.over.visible = u > 0.45;
      const c = this.cam;
      c.lens = 0;
      dive(c, gate2, { pos: vec(0, 0, full(FOV4)), look: vec(0, 0, 0) }, u, smooth(clamp(u * 1.5)));
      const R2 = OCEAN.r * CAST.k * full(FOV4) / c.pos.z;
      const grip = mix(1, 0.815, smooth(span(R2, 1090, 640)));
      this.hole.show(round);
      this.hole.scale.setScalar(OCEAN.r * CAST.k * grip);
      const [cw, ch] = [grip / 0.8716 / 2.04, grip / 0.4903 / 2.04];
      this.hole.u.crop.value.set(0.5 - cw / 2, 0.5 - ch / 2, cw, ch);
      this.hole.fade(step(u, 0.52, 0.76));
      this.over.show(inside2);
      this.over.clip = { node: this.rim, w: OCEAN.r * CAST.k * 2 * grip, h: OCEAN.r * CAST.k * 2 * grip, r: OCEAN.r * CAST.k * grip };
      this.over.fade(step(R2, 520, 700));
      const at = c.aim(s, stage);
      settle(this.scene);
      stage.clear(lin(PAPER));
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.scene, at);
      this.hand.draw(s, stage, ...REST);
    }
    draw(s, stage) {
      const x = s.x;
      if (x >= S.outMac) {
        this.leave(s, stage, x);
        return;
      }
      for (const m of [this.view, this.live, ...this.labels, ...this.shadows]) m.visible = true;
      for (const l of this.lines) for (const m of l.all) m.visible = true;
      const inside2 = x > HIT.ocean - 2 ? stage.still(this.sea, S.sea) : null;
      const d = stream(x);
      const apart = smoother(span(x, 304, 346));
      if (s.i === 0) {
        const m = mood(x);
        const look = [clamp((d.x - 0.95) * 0.7, -0.45, 0.45), clamp((0.15 - d.y) * 0.6, -0.42, 0.35)];
        this.webcam.draw(stage, { ...m, look, turn: look[0] * 0.5 });
        this.copy.set(d, x, { still: stage.bare });
        this.small.draw(stage);
      }
      const menu = outCubic(span(x, HIT.effects, HIT.effects + 9)) * (1 - span(x, 1e5, 1e5 + 1));
      this.place(x, apart);
      this.set(x, stage, { menu, level: 0.35 + 0.3 * Math.abs(Math.sin(x * 0.21)) });
      const [px, py] = onCast({ x: PREVIEW.x + PREVIEW.w / 2, y: PREVIEW.y + PREVIEW.h / 2 });
      const u = x < HIT.live ? 0 : smoother(span(x, HIT.live + 2, 344));
      const k0 = PREVIEW.w * CAST.k * this.desk.scale.x / APP.w;
      const from2 = [this.desk.position.x + (px - W / 2) * this.desk.scale.x, this.desk.position.y + (H / 2 - py) * this.desk.scale.x];
      const v = this.view;
      v.visible = x >= HIT.live;
      v.scale.setScalar(Math.exp(mix(Math.log(k0), Math.log(SLOT.w / APP.w), u)) * (1 + 0.16 * Math.sin(Math.PI * u)));
      v.position.set(mix(from2[0], SLOT.x, u), mix(from2[1], SLOT.y, u) + 60 * Math.sin(Math.PI * u), 0);
      v.rotation.z = -0.05 * Math.sin(Math.PI * u);
      v.set(d, x, { still: stage.bare });
      [this.desk, v].forEach((g, i) => {
        const m = this.shadows[i];
        m.position.set(g.position.x, g.position.y - 26 * apart, 0);
        m.scale.setScalar(i ? g.scale.x * APP.w / W : g.scale.x);
        m.fade(i ? u : apart);
      });
      this.labels.forEach((m, i) => m.fade(step(x, 330 + 6 * i, 344 + 6 * i)));
      this.live.visible = x > 340;
      for (const m of this.live.children) m.fade?.(step(x, 340, 350));
      this.dot.scale.setScalar(0.9 + 0.22 * Math.exp(-((x - HIT.live) % 60) / 14));
      for (const l of this.lines) for (const m of l.all) {
        const t = (x - l.from - m.k * 0.62) / FPS;
        const gone = inQuad(span(x, l.to - 9 + m.k * 0.14, l.to + 1 + m.k * 0.14));
        const e = spring(t, 3.4, 0.62);
        const big = 1 + 0.15 * (d.zoom - 1);
        m.scale.setScalar(big * (m.hot ? 1 : 1));
        m.position.set(m.home[0] * big, -352 + (m.home[1] + 352) * big - 60 * (1 - e) - 40 * gone - 12 * (big - 1) * 10 * 0.3, 0);
        m.fade(clamp(t * 14) * (1 - gone));
      }
      const c = this.cam;
      const z = Math.exp(this.zoom(x));
      c.look.set(this.cx(x), this.cy(x), 0);
      c.pos.set(this.cx(x), this.cy(x), full(FOV4) / z);
      const q = inCubic(span(x, HIT.ocean + 6, S.sea));
      const ks = this.desk.scale.x;
      const gate2 = { at: vec(this.desk.position.x + (SEA[0] - W / 2) * ks, this.desk.position.y + (H / 2 - SEA[1]) * ks, 0), out: vec(0, 0, 1), tall: OCEAN.r * CAST.k * ks * 2 * 0.4903 };
      if (q > 0) dive(c, gate2, { pos: c.pos.clone(), look: c.look.clone() }, q, smooth(clamp(q * 1.5)));
      c.lens = 0;
      this.hole.visible = x >= HIT.ocean;
      if (inside2) {
        this.hole.show(inside2);
        const cw = 1 / 0.8716;
        const ch = 1 / 0.4903;
        this.hole.u.crop.value.set(0.5 - cw / 2, 0.5 - ch / 2, cw, ch);
        this.hole.fade(step(x, HIT.ocean + 2, HIT.ocean + 22));
      }
      const at = c.aim(s, stage);
      settle(this.scene);
      stage.clear(lin(PAPER));
      const beat = x - HIT.live;
      if (beat >= 0 && beat < 50) {
        const [a2, b2] = START;
        wave.at.value.set(this.desk.position.x + (a2 - W / 2) * ks, this.desk.position.y + (H / 2 - b2) * ks, 0, beat * 40 * ks);
        wave.how.value.set(-64 * Math.exp(-beat / 20) * ks, 150 * ks, 0.7, 0);
      }
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.scene, at);
      wave.how.value.x = 0;
      const [a, b] = pointer(x);
      const spot = c.spot(vec(this.desk.position.x + (a - W / 2) * ks, this.desk.position.y + (H / 2 - b) * ks, 0), stage);
      const hold = smooth(span(x, HIT.ocean + 8, S.sea - 10));
      const p = spot.map((v2, i) => mix(v2, NEXT2[i], hold));
      const size2 = mix(1, 0.58, apart) + 0.42 * smooth(span(x, 748, 792)) * apart;
      const rings = [HIT.live, HIT.effects, HIT.ocean].filter((f) => x >= f && x < f + 30).map((f) => {
        const [i, j] = pointer(f);
        return [x - f, ...c.spot(vec(this.desk.position.x + (i - W / 2) * ks, this.desk.position.y + (H / 2 - j) * ks, 0), stage), 16777215, f === HIT.live ? 420 : 130];
      });
      this.hand.draw(s, stage, p[0], p[1], { press: pressed(x, PRESSES), size: size2, rings });
    }
  };

  // src/worlds/water.js
  var N2 = 26;
  var DIR = Array.from({ length: N2 }, (_, i) => {
    const a = i * 1232.399963;
    return [Math.sin(a), Math.cos(a)];
  });
  var DRAG = 0.38;
  var COARSE = 11;
  var SCALE = 0.62;
  var TALL2 = 0.95;
  var MEAN = 0.44;
  function height(x, z, t) {
    let [px, pz] = [x * SCALE, z * SCALE];
    const far2 = Math.hypot(px, pz) * 0.1;
    let [f, speed2, w, sum, all] = [1, 1.5, 1, 0, 0];
    for (let i = 0; i < COARSE; i++) {
      const [dx, dz] = DIR[i];
      const a = (dx * px + dz * pz) * f + t * speed2 + far2;
      const e = Math.exp(Math.sin(a) - 1);
      const s = -e * Math.cos(a);
      px += dx * s * w * DRAG;
      pz += dz * s * w * DRAG;
      sum += e * w;
      all += w;
      w *= 0.8;
      f *= 1.18;
      speed2 *= 1.07;
    }
    return (sum / all - MEAN) * TALL2;
  }
  var WATER = (
    /* glsl */
    `
uniform float sea;       // seconds
uniform vec4 hits[4];    // where something fell in: x, z, seconds ago, how hard
const vec2 DIR[${N2}] = vec2[](${DIR.map(([a, b]) => `vec2(${a.toFixed(6)}, ${b.toFixed(6)})`).join(", ")});
float rings(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < 4; i++) if (hits[i].z > 0.0 && hits[i].z < 3.0) {
    float d = distance(p, hits[i].xy), a = hits[i].z, r = 0.25 + 2.6 * a;
    float k = (d - r) / (0.35 + 0.35 * a);
    h += hits[i].w * exp(-k * k) * cos(k * 2.6) * exp(-a * 1.5) / (1.0 + 0.4 * d);
  }
  return h;
}
float waves(vec2 at, int n) {
  vec2 p = at * ${SCALE.toFixed(3)}; float far = length(p) * 0.1;
  float f = 1.0, speed = 1.5, w = 1.0, sum = 0.0, all = 0.0;
  for (int i = 0; i < n; i++) {
    vec2 d = DIR[i]; float a = dot(d, p) * f + sea * speed + far;
    float e = exp(sin(a) - 1.0); float s = -e * cos(a);
    p += d * s * w * ${DRAG}; sum += e * w; all += w; w *= 0.8; f *= 1.18; speed *= 1.07;
  }
  return (sum / all - ${MEAN}) * ${TALL2};
}
float tall(vec2 p, int n) { return waves(p, n) + rings(p); }
vec3 lean(vec2 p, float e, int n) { float h = tall(p, n); return normalize(vec3(h - tall(p + vec2(e, 0.0), n), e, h - tall(p + vec2(0.0, e), n))); }
`
  );

  // src/worlds/sea.js
  var FOV5 = 34;
  var MOON = { at: vec(15.4, 10.4, -60), out: vec(0, 0, 1), r: 6 };
  var HOME2 = [4.15, -2.6];
  var AWAY = [-5.15, -2.6];
  var RING = 1;
  var TYPE_Z = 1.15;
  var AIR2 = (
    /* glsl */
    `
uniform vec3 eye, moonAt; uniform float moonR, red, split, flip, under, dark, first; uniform vec2 res; ${NOISE}${WATER}
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
vec3 moonHue() { return mix(vec3(1.0, 0.95, 0.86), RED * 1.25, red); }
vec3 skyAt(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.056, 0.168, 0.345), vec3(0.0055, 0.0165, 0.0480), smoothstep(0.0, 0.40, y));
  c = mix(c, vec3(0.120, 0.265, 0.450), exp(-y * 18.0) * 0.55);
  vec3 m = normalize(moonAt - eye); float a = acos(clamp(dot(d, m), -1.0, 1.0)); float r = moonR / distance(moonAt, eye);
  c += moonHue() * (0.17 * exp(-max(a - r, 0.0) * 9.0) + 0.050 * exp(-max(a - r, 0.0) * 2.2));
  // A few long clouds, lit from behind.
  vec2 q = d.xz / (0.10 + y); float s = fbm(vec3(q.x * 0.55 + sea * 0.006, q.y * 1.6, 1.7)); float bank = smoothstep(0.50, 0.78, s) * smoothstep(0.015, 0.10, y) * smoothstep(0.60, 0.22, y);
  c = mix(c, mix(vec3(0.045, 0.105, 0.200), moonHue() * 0.55, 0.75 * exp(-max(a - r, 0.0) * 3.4)), bank * 0.66);
  return c * mix(vec3(1.0), vec3(0.42, 0.22, 0.26), red * 0.8) * dark;
}
// Which side of the water the lens is on, along this line of sight.
float line(vec3 q) { return tall(q.xz, ${COARSE}) + 0.0045 * sin(q.x * 34.0 + sea * 7.0) + 0.0030 * sin(q.x * 67.0 - sea * 9.0); }
float lens(vec3 w) { vec3 q = eye + normalize(w - eye) * 0.45; return q.y - line(q); }
vec3 swatch(vec2 w) { return mix(vec3(0.0481, 0.2016, 0.4397), vec3(0.0070, 0.0168, 0.0437), clamp(0.7 * (w.x - 0.5) - 0.7 * (w.y - 0.5) + 0.5, 0.0, 1.0)); }
vec3 deep(vec3 c, float d) { return mix(vec3(0.007, 0.040, 0.100), c * mix(vec3(1.0), vec3(0.55, 0.85, 1.0), min(1.0, d * 0.10)), exp(-d * 0.15)); }
`
  );
  var SIDE3 = (
    /* glsl */
    `void side(vec3 w) { if (split > 0.5 && flip > 0.0) { float l = lens(w); if (under > 0.5 ? l > 0.0 : l <= 0.0) discard; } }`
  );
  var VERT5 = (
    /* glsl */
    `
uniform float flip; out vec3 vW, vN, vP; out vec2 vT;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); vP = position; vT = uv;
  if (flip < 0.0) w.y = -w.y;
  gl_Position = projectionMatrix * viewMatrix * w; }`
  );
  var THING = (
    /* glsl */
    `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; uniform vec4 ink; uniform float glow, gloss, murk; uniform sampler2D map; uniform float pic; ${AIR2}${SIDE3}
void main() {
  if (flip < 0.0 && vW.y < -0.02) discard;
  side(vW);
  vec3 v = normalize(eye - vW), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  vec3 l = normalize(moonAt - vW);
  vec3 base = ink.rgb;
  if (pic > 0.5) { vec2 u = vT; if (pic > 1.5 && length(u - 0.5) > 0.5) discard; base = texture(map, u).rgb; }
  vec3 e = mix(vec3(0.05, 0.14, 0.26), vec3(0.24, 0.36, 0.54), n.y * 0.5 + 0.5) + vec3(0.62, 0.66, 0.72) * max(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0) + moonHue() * max(dot(n, l), 0.0) * 1.1;
  vec3 c = mix(base * e, base, glow);
  float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  c = mix(c, skyAt(reflect(-v, n)), f * gloss) + moonHue() * pow(max(dot(reflect(-v, n), l), 0.0), 60.0) * gloss * 1.4;
  if (under > 0.5) { c = deep(c * mix(1.0, 0.75, murk), distance(vW, eye) * murk); c = mix(c, swatch(gl_FragCoord.xy / res), first * step(0.2, murk)); }
  o = vec4(c * mix(1.0, dark, 1.0 - glow * 0.6), 1.0);
}`
  );
  var DOME = (
    /* glsl */
    `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; ${AIR2}${SIDE3}
void main() { side(vW); vec3 d = normalize(vW - eye); d.y = abs(d.y); vec3 c = skyAt(d); vec3 g = floor(d * 150.0); float s = hash31(g); if (s > 0.9972 && d.y > 0.12) { vec3 e = fract(d * 150.0) - 0.5; c += vec3(0.9, 0.95, 1.0) * exp(-dot(e, e) * 30.0) * (s - 0.9972) * 300.0; } o = vec4(c, 1.0); }`
  );
  var MOONS = (
    /* glsl */
    `precision highp float; precision highp int; in vec3 vW, vN, vP; in vec2 vT; out vec4 o; uniform sampler2D next, round; uniform vec4 crop, tap; uniform float open, wide; ${AIR2}${SIDE3}
void main() {
  side(vW); vec2 p = (vT - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
  vec3 q = vec3(p, sqrt(max(1.0 - r * r, 0.0))); float m = smoothstep(0.38, 0.66, fbm(q * 2.1 + 4.0)); float k = smoothstep(0.45, 0.62, noise(q * 7.0 + 2.0));
  vec3 c = vec3(1.0, 0.955, 0.87) * (0.98 - 0.36 * m - 0.09 * k) * (0.80 + 0.20 * q.z);
  // It turns red from where it was touched.
  float on = smoothstep(tap.z + 0.06, tap.z - 0.06, distance(p, tap.xy));
  vec2 at = crop.xy + vT * crop.zw; vec3 pic = texture(next, at).rgb; vec3 more = texture(round, (at - 0.5) / max(wide, 1.0) + 0.5).rgb;
  if (wide > 0.0 && max(abs(at.x - 0.5), abs(at.y - 0.5)) > 0.498) pic = more;
  vec3 blood = mix(RED * (1.05 - 0.55 * m) * (0.55 + 0.45 * q.z), pic, open);
  o = vec4(mix(c, blood, on), 1.0); }`
  );
  var SURF = (
    /* glsl */
    `precision highp int; uniform float yaw; uniform mat4 cam; out vec3 vW; out float vD; out vec4 vQ; ${AIR2}
void main() { float r = 0.22 * pow(3200.0, position.y); float a = yaw + position.x * 1.05; vec2 p = eye.xz + r * vec2(sin(a), -cos(a));
  float y = tall(p, ${COARSE}) * exp(-r * 0.010); vW = vec3(p.x, y, p.y); vD = r; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); vQ = gl_Position; }`
  );
  var SEA2 = (
    /* glsl */
    `precision highp float; precision highp int; in vec3 vW; in float vD; in vec4 vQ; out vec4 o; uniform sampler2D mirror; uniform mat4 seen; uniform vec4 fin; uniform vec2 head; uniform vec4 feet[3]; ${AIR2}${SIDE3}
void main() {
  side(vW);
  vec3 v = normalize(eye - vW); float d = distance(eye, vW);
  vec3 n = lean(vW.xz, 0.012 + 0.0035 * d, 26); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.72 * min(1.0, sqrt(d * 0.010))));
  if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);
  float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  // What it mirrors has been drawn upside down. The leaning surface shows another bit of it.
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec4 q = seen * vec4(eye + vec3(r.x, -r.y, r.z) * 40.0, 1.0); vec2 at = vQ.xy / vQ.w * 0.5 + 0.5; vec2 to = q.xy / q.w * 0.5 + 0.5; to = mix(at, to, 0.62);
  float ok = smoothstep(0.0, 0.03, to.x) * smoothstep(1.0, 0.97, to.x) * smoothstep(0.0, 0.03, to.y) * step(0.0, q.w);
  vec3 sky = mix(skyAt(r), textureLod(mirror, clamp(to, 0.002, 0.998), 0.0).rgb, ok);
  vec3 l = normalize(moonAt - vW); vec3 hue = moonHue();
  float glint = (pow(max(dot(r, l), 0.0), 900.0) * 7.0 + pow(max(dot(r, l), 0.0), 90.0) * 0.30) * smoothstep(10.5, 19.0, d);
  float crest = clamp((vW.y + 0.20) * 1.9, 0.0, 1.3);
  vec3 body = mix(vec3(0.0035, 0.020, 0.050), vec3(0.016, 0.120, 0.215), crest * (0.45 + 0.55 * pow(max(dot(-v, normalize(vec3(l.x, 0.0, l.z))), 0.0), 2.0)));
  body *= mix(vec3(1.0), vec3(0.8, 0.3, 0.35), red * 0.7);
  vec3 c = mix(body, sky, f) + hue * glint;
  // Foam: behind the fin, round what stands in the water, and where something fell in.
  float foam = 0.0; float grain = fbm(vec3(vW.xz * 5.5, sea * 0.5));
  if (fin.w > 0.0) { vec2 p = vW.xz - fin.xy; float back = -dot(p, head), off = abs(dot(p, vec2(-head.y, head.x)));
    if (back > -0.25) { float arm = exp(-pow((off - 0.05 - 0.30 * max(back, 0.0)) / (0.035 + 0.055 * max(back, 0.0)), 2.0)) * exp(-back * 0.42); float mid = exp(-pow(off / (0.10 + 0.12 * max(back, 0.0)), 2.0)) * exp(-max(back, 0.0) * 0.9); foam += fin.w * (arm * 1.05 + mid * 0.85); } }
  for (int i = 0; i < 3; i++) if (feet[i].w > 0.0) { vec2 p = abs(vW.xz - feet[i].xy) - vec2(feet[i].z, 0.06); float k = length(max(p, 0.0)); foam += feet[i].w * exp(-k * 9.0) * 0.8; }
  for (int i = 0; i < 4; i++) if (hits[i].z > 0.0 && hits[i].z < 3.0) { float k = distance(vW.xz, hits[i].xy), a = hits[i].z; foam += min(hits[i].w * 3.2, 1.6) * exp(-a * 1.7) * (exp(-pow((k - 0.25 - 1.5 * a) / (0.22 + 0.25 * a), 2.0)) + 0.8 * smoothstep(0.5 + 1.3 * a, 0.2, k)); }
  float froth = smoothstep(1.02, 0.55, grain + 0.62 - foam * 0.62) * clamp(foam * 1.5, 0.0, 1.0);
  c = mix(c, vec3(0.62, 0.74, 0.86) * mix(vec3(1.0), vec3(0.9, 0.45, 0.45), red * 0.6), clamp(froth, 0.0, 1.0) * 0.9);
  float g = 1.0 - exp(-max(d - 14.0, 0.0) * 0.0075); vec3 flatD = normalize(vec3(-v.x, 0.012, -v.z));
  c = mix(c, skyAt(flatD), g * 0.85);
  o = vec4(c * mix(1.0, dark, 0.5), 1.0);
}`
  );
  var BELOW = (
    /* glsl */
    `${RAY}${AIR2}
uniform float seed;
float shaft(vec2 p) { float a = waves(p * vec2(1.9, 1.1) + 7.0, 6); return smoothstep(0.02, 0.17, a); }
void main() {
  vec3 ro, rd; ray(ro, rd);
  vec3 q = ro + rd * 0.45; float l = q.y - line(q); if (l > 0.0) discard;
  vec3 sun = normalize(vec3(moonAt.x * 0.9, 34.0, moonAt.z * 0.45));
  float up = rd.y * 0.5 + 0.5;
  vec3 c = mix(vec3(0.0016, 0.0085, 0.026), vec3(0.020, 0.105, 0.235), smoothstep(0.24, 0.92, up));
  if (rd.y > 0.005) {
    float t = -ro.y / rd.y; vec2 p = ro.xz + rd.xz * t; vec3 n = lean(p, 0.02 + 0.004 * t, 20); n = normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.35 + 0.4 * min(1.0, t * 0.03)));
    vec3 out_ = refract(rd, -n, 1.33); vec3 s;
    float k = max(dot(rd, n), 0.0); float fr = out_ == vec3(0.0) ? 1.0 : 0.04 + 0.96 * pow(1.0 - k, 4.0);
    vec3 sky = out_ == vec3(0.0) ? vec3(0.0) : mix(vec3(0.20, 0.50, 0.78), vec3(0.92, 0.98, 1.0), pow(max(dot(normalize(out_), sun), 0.0), 4.0));
    vec3 back = mix(vec3(0.006, 0.036, 0.090), vec3(0.055, 0.225, 0.410), smoothstep(0.90, 0.995, n.y));
    s = mix(sky, back, fr);
    c = mix(c, s, exp(-t * 0.10));
  }
  // The shafts, taken at a few depths along the line of sight.
  float light = 0.0;
  for (int i = 0; i < 10; i++) { float t = 0.4 + (float(i) + seed) * 0.95; vec3 p = ro + rd * t; if (p.y > 0.0) break; vec2 on = p.xz - sun.xz / sun.y * p.y; light += shaft(on) * exp(p.y * 0.16) * exp(-t * 0.16); }
  c += vec3(0.15, 0.50, 0.80) * light * light * 0.050 * (0.25 + 0.75 * smoothstep(-0.45, 0.6, rd.y));
  // Dust in the water.
  vec3 g = rd * 26.0; vec3 id = floor(g); float h = hash31(id); if (h > 0.985) { vec3 e = fract(g) - 0.5 - 0.25 * vec3(sin(sea + h * 60.0), cos(sea * 0.8 + h * 90.0), 0.0); c += vec3(0.35, 0.60, 0.75) * smoothstep(0.07, 0.0, length(e)) * 0.7; }
  // It begins as the swatch in the menu did.
  c = mix(c, swatch(vUv), first);
  c = mix(c, vec3(0.55, 0.82, 0.95), smoothstep(-0.010, 0.0, l) * 0.60 * (1.0 - first));
  o = vec4(c, 1.0);
}`
  );
  var swimX = glide([[940, 1.5], [956, 0.75], [976, -1.3], [996, -3.9], [1012, -4.95], [1026, -4.1], [1040, -2.45], [1070, 2.6], [1084, 4.05], [1110, 4.7], [1140, 3.4], [1168, 1.9], [1192, 2], [1204, 2.15]]);
  var swimZ = glide([[940, 4.6], [956, 4.5], [976, 4.1], [996, 3.1], [1012, 2.1], [1026, 1.5], [1040, TYPE_Z + 0.1], [1058, TYPE_Z + 0.05], [1084, -1.55], [1110, -2.2], [1140, -0.8], [1168, 0.4], [1204, 0.6]]);
  var JUMP = [HIT.dodge, HIT.dodge + 30];
  var buoy = (x) => {
    const u = span(x, ...JUMP);
    return { x: mix(HOME2[0], AWAY[0], u), z: HOME2[1], up: 10.4 * u * (1 - u), u };
  };
  var LINE2 = "It moves out of your way.";
  var GATE = { at: MOON.at, out: MOON.out, tall: MOON.r * 2 * 0.4903 };
  var HERE = { pos: vec(-0.9, 2.5, 13.4), look: vec(0.9, 2.55, -1) };
  var Sea = class {
    constructor(webcam2) {
      this.webcam = webcam2;
      const v = (value) => ({ value });
      this.u = { eye: v(new Vector3()), moonAt: v(MOON.at.clone()), moonR: v(MOON.r), red: v(0), split: v(0), flip: v(1), under: v(0), dark: v(1), first: v(0), res: v(new Vector2(1, 1)), sea: v(0), hits: v([0, 1, 2, 3].map(() => new Vector4())) };
      const mat = (vertexShader, fragmentShader, uniforms = {}, o = {}) => new ShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader, side: DoubleSide, uniforms: { ...this.u, ...uniforms }, ...o });
      const thing = (hex, { glow = 0, gloss = 0.5, map = null, pic = 0, murk = 1 } = {}) => {
        const c = lin(hex);
        return mat(VERT5, THING, { ink: v(new Vector4(c.r, c.g, c.b, 1)), glow: v(glow), gloss: v(gloss), map: v(map), pic: v(pic), murk: v(murk) });
      };
      const mesh2 = (g, m, to2) => {
        const k = new Mesh(g, m);
        k.frustumCulled = false;
        to2.add(k);
        return k;
      };
      this.far = new Scene();
      this.dome = mesh2(new SphereGeometry(420, 48, 24), mat(VERT5, DOME, {}, { depthTest: false, depthWrite: false }), this.far);
      this.dome.renderOrder = -10;
      this.things = new Scene();
      this.moon = mesh2(new PlaneGeometry(MOON.r * 2, MOON.r * 2), mat(VERT5, MOONS, { next: v(null), round: v(null), wide: v(0), crop: v(new Vector4(0.5 - 0.5737, 0.5 - 1.0198, 1.1473, 2.0396)), tap: v(new Vector4()), open: v(0) }), this.things);
      this.moon.position.copy(MOON.at);
      this.screen = new Picture(APP.w, APP.h, 0.9);
      this.screen.scene.add(this.app = new Drums());
      this.stand = new Group();
      const [w, h] = [9, 9 * (9 / 16)];
      mesh2(slab(w + 0.1, h + 0.1, 0.22, { r: 0.22, bevel: 0.04 }), thing(15986404, { gloss: 0.4 }), this.stand).position.z = -0.12;
      this.face = mesh2(new PlaneGeometry(w, h), thing(16777215, { glow: 1, gloss: 0.12, map: this.screen.texture, pic: 1, murk: 0.9 }), this.stand);
      this.stand.position.set(-2.35, 2.05, -9.5);
      this.stand.rotation.y = 0.1;
      this.things.add(this.stand);
      this.buoy = new Group();
      mesh2(new TorusGeometry(RING, 0.085, 28, 120), thing(16777215, { gloss: 0.8, glow: 0.25, murk: 0.45 }), this.buoy);
      mesh2(new CylinderGeometry(RING, RING, 0.07, 96).rotateX(Math.PI / 2), thing(14673646, { gloss: 0.4 }), this.buoy).position.z = -0.045;
      mesh2(new PlaneGeometry(RING * 2, RING * 2), thing(16777215, { glow: 0.9, gloss: 0.1, map: webcam2.texture, pic: 2, murk: 0.32 }), this.buoy).position.z = 0.02;
      this.things.add(this.buoy);
      const em = 0.5 / metrics("bold").cap;
      const l = layout("bold", LINE2, -0.012);
      this.letters = l.glyphs.filter((g) => g.ch !== " ").map((g, k) => {
        const geo = solid("bold", g.ch, { size: em, depth: 0.13, bevel: 0.012, n: 10 });
        geo.translate(-g.w * em / 2, 0, 0.065);
        const m = mesh2(geo, thing(16777215, { glow: 0.62, gloss: 0.25 }), this.things);
        m.home = (g.x + g.w / 2 - l.width / 2) * em;
        m.k = k;
        return m;
      });
      this.fin = new Group();
      this.arrow = new Hand().arrow;
      const parts2 = this.arrow.children.filter((m) => m.geometry.type === "ShapeGeometry").map((m) => m.geometry);
      mesh2(parts2[0], thing(16777215, { glow: 1, gloss: 0, murk: 0.12 }), this.fin);
      mesh2(parts2[1], thing(723724, { glow: 1, gloss: 0, murk: 0.12 }), this.fin).position.z = 0.02;
      this.things.add(this.fin);
      this.drops = [];
      const throw_ = (f, x, z, n, up, wide) => {
        for (let i = 0; i < n; i++) {
          const k = this.drops.length * 7.31;
          const a = hash(k + 1) * 6.2832;
          const r = wide * (0.25 + 0.75 * hash(k + 2));
          this.drops.push([f + hash(k + 5) * 5, x + Math.cos(a) * 0.22, z + Math.sin(a) * 0.16, Math.cos(a) * r, up * (0.25 + 0.75 * hash(k + 3)), Math.sin(a) * r * 0.7, 0.011 + 0.03 * hash(k + 4) ** 3]);
        }
      };
      throw_(HIT.dodge, HOME2[0], HOME2[1], 320, 5.4, 1.7);
      throw_(JUMP[1], AWAY[0], AWAY[1], 460, 6.2, 2.3);
      throw_(HIT.leap, swimX(HIT.leap), swimZ(HIT.leap), 380, 7.4, 1.3);
      throw_(958, 0.7, 4.5, 40, 1.6, 0.5);
      this.spray = new InstancedMesh(new IcosahedronGeometry(1, 2), thing(15135743, { glow: 0.45, gloss: 1 }), this.drops.length);
      this.spray.frustumCulled = false;
      this.things.add(this.spray);
      const fan = new PlaneGeometry(2, 1, 280, 300).translate(0, 0.5, 0);
      this.mirror = null;
      this.water = new Scene();
      this.surf = mesh2(fan, mat(SURF, SEA2, { yaw: v(0), cam: v(new Matrix4()), mirror: v(null), seen: v(new Matrix4()), fin: v(new Vector4()), head: v(new Vector2(1, 0)), feet: v([0, 1, 2].map(() => new Vector4())) }), this.water);
      this.below = new Pass(BELOW, { ...this.u, invP: v(new Matrix4()), camW: v(new Matrix4()), seed: v(0) });
      this.cam = new Cam({ fov: FOV5, near: 0.06, far: 900 });
      this.hand = new Hand();
      const way = [[900, 2.5, -5.4, 4.6], [922, 2.3, -4, 5.3], [940, 1.9, -0.95, 7.2], [950, 1.55, -0.15, 8.1], [961, 1.2, -0.02, 8.7], [972, 0.85, 0.13, 9.2], [984, 0.5, 0.75, 9.7], [1004, 0.12, 1.85, 10.2], [1100, -0.15, 2.05, 10.1], [1200, -0.25, 2.15, 9.9], [1230, -0.2, 2.2, 9.8]];
      const see = [[900, 2.75, -0.55, -1.5], [922, 2.6, -0.85, -1.2], [940, 2.05, 0.12, -0.5], [950, 1.75, 0.42, 0], [961, 1.35, 0.42, 0], [972, 0.95, 0.6, 0], [984, 0.55, 1.05, 0], [1004, 0.12, 1.5, 0], [1100, 0, 1.55, 0], [1200, 0.05, 1.75, 0], [1230, 0.3, 2, 0]];
      const three = (list) => [1, 2, 3].map((k) => glide(list.map((p) => [p[0], p[k]])));
      this.way = three(way);
      this.see = three(see);
      this.m4 = new Matrix4();
    }
    /** Puts everything where it is at frame `x`. */
    set(x, stage) {
      const t = x / FPS;
      const u = this.u;
      u.sea.value = t;
      const hit = [[HIT.dodge, ...HOME2, 0.36], [JUMP[1], ...AWAY, 0.62], [HIT.leap, swimX(HIT.leap), swimZ(HIT.leap), 0.42], [958, 0.7, 4.5, 0.05]];
      hit.forEach(([f, a, b2, k], i) => u.hits.value[i].set(a, b2, (x - f) / FPS, k));
      const b = buoy(x);
      const y = height(b.x, b.z, t);
      const wet = b.u > 0 && b.u < 1 ? 0 : 1;
      const land = Math.max(0, x - JUMP[1]) / FPS;
      const sink = b.u >= 1 ? -0.55 * Math.exp(-land * 4.2) * Math.cos(land * 9) : 0;
      this.buoy.position.set(b.x, 0.84 + (wet ? y : mix(height(HOME2[0], HOME2[1], t), y, b.u)) + b.up + sink, b.z);
      const slope = (height(b.x + 0.4, b.z, t) - height(b.x - 0.4, b.z, t)) / 0.8;
      this.buoy.rotation.set(0.06 * Math.sin(t * 1.7) - 0.05 + 0.62 * (1 - step(x, 928, 962)), 0.06 * Math.sin(t * 1.1), slope * 0.7 * wet + (b.u > 0 && b.u < 1 ? Math.PI * 2 * smooth(b.u) : 0) + (b.u >= 1 ? 0.25 * Math.exp(-land * 3) * Math.sin(land * 8) : 0));
      this.stand.position.y = 2.05 + 0.5 * height(-2.35, -9.5, t);
      this.stand.rotation.z = 0.01 * Math.sin(t * 1.3);
      const fx = swimX(x);
      const fz = swimZ(x);
      for (const m of this.letters) {
        const a = spring((x - 978 - m.k * 0.8) / FPS, 2.2, 0.42);
        const near = this.passed ??= this.letters.map((q) => {
          let f = 1014;
          while (f < 1084 && swimX(f) + 0.12 < q.home) f++;
          return f;
        });
        const since = (x - near[m.k] + 7) / FPS;
        const hop = since > 0 && since < 0.62 ? 4 * 0.62 * (since / 0.62) * (1 - since / 0.62) : 0;
        const after = since >= 0.62 ? -0.13 * Math.exp(-(since - 0.62) * 5) * Math.cos((since - 0.62) * 13) : 0;
        const gone = inCubic(span(x, 1206 + m.k * 0.35, 1226 + m.k * 0.35));
        const w = height(m.home, TYPE_Z, t);
        m.visible = x > 974;
        m.position.set(m.home, 0.13 + w * 0.7 - 1.05 * (1 - a) + hop + after - 1.1 * gone, TYPE_Z + 0.02 * Math.sin(m.k * 2.1));
        m.rotation.set(0.05 * Math.sin(t * 1.9 + m.k * 0.7), 0, (height(m.home + 0.2, TYPE_Z, t) - height(m.home - 0.2, TYPE_Z, t)) * 1 + (since > 0 && since < 0.62 ? -0.55 * Math.sin(since / 0.62 * Math.PI * 2) : 0));
      }
      const speed2 = Math.hypot(swimX(x + 1) - fx, swimZ(x + 1) - fz);
      const h = [swimX(x + 1) - fx, swimZ(x + 1) - fz].map((q) => q / (speed2 || 1));
      this.at = { x: fx, z: fz, speed: speed2, vx: swimX(x + 1) - fx };
      const up = step(x, 938, 958) * (1 - step(x, 1150, 1172));
      const s = this.surf.material.uniforms;
      s.fin.value.set(fx, fz, 0, up * clamp(speed2 * 26, 0.15, 1));
      s.head.value.set(...h);
      s.feet.value[0].set(this.buoy.position.x, HOME2[1], RING * 0.5, wet);
      s.feet.value[1].set(-2.35, -9.5, 4.5, 0.8);
      s.feet.value[2].set(0, TYPE_Z, 0, 0);
      this.up = up;
      const m4 = this.m4;
      this.drops.forEach(([f, x0, z0, vx, vy, vz, r], i) => {
        const a = (x - f) / FPS;
        const yy = vy * a - 4.9 * a * a;
        const on = a > 0 && yy > -0.2;
        const k = on ? r : 0;
        const long = 1 + 0.05 * Math.abs(vy - 9.8 * a);
        m4.makeScale(k, k * long, k).setPosition(x0 + vx * a, yy, z0 + vz * a);
        this.spray.setMatrixAt(i, m4);
      });
      this.spray.instanceMatrix.needsUpdate = true;
    }
    /** Draws it all with `cam` as it has been aimed. */
    world(s, stage, x, { first = 0 } = {}) {
      const r = stage.renderer;
      const c = this.cam;
      const at = c.c;
      const u = this.u;
      if (s.i === 0) {
        this.app.at(x, stage.bare);
        this.screen.draw(stage);
        const m = mood(x);
        const p = [this.at?.x ?? 0, this.at?.z ?? 0];
        const b = buoy(x);
        const near = clamp(1 - Math.abs(p[0] - b.x) / 5);
        this.webcam.draw(stage, { ...m, look: [clamp((p[0] - b.x) * 0.16, -0.45, 0.45), x < 965 ? -0.42 : -0.24], turn: clamp((p[0] - b.x) * 0.08, -0.25, 0.25), wide: 0.47 - 0.14 * near, lid: m.lid * (1 - near) });
      }
      this.set(x, stage);
      u.first.value = first;
      u.res.value.set(stage.w, stage.h);
      u.eye.value.setFromMatrixPosition(at.matrixWorld);
      const e = u.eye.value;
      this.dome.position.copy(e);
      this.moon.quaternion.identity();
      this.arrowAt(x, stage);
      this.mirror ??= new WebGLRenderTarget(Math.round(stage.w * 0.6), Math.round(stage.h * 0.6), { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true, generateMipmaps: false, colorSpace: NoColorSpace });
      const wave2 = height(e.x, e.z, x / FPS);
      const above = e.y > wave2 - 0.45;
      const under = e.y < wave2 + 0.45;
      u.split.value = above && under ? 1 : 0;
      stage.clear(new Color(0, 0, 0));
      if (above) {
        u.under.value = 0;
        u.flip.value = -1;
        r.setRenderTarget(this.mirror);
        r.setClearColor(0, 1);
        r.clear(true, true, false);
        r.render(this.far, at);
        r.render(this.things, at);
        u.flip.value = 1;
        r.setRenderTarget(stage.sample);
        r.render(this.far, at);
        r.render(this.things, at);
        const w = this.surf.material.uniforms;
        w.mirror.value = this.mirror.texture;
        w.seen.value.multiplyMatrices(at.projectionMatrix, at.matrixWorldInverse);
        w.yaw.value = Math.atan2(c.front.x, -c.front.z);
        r.render(this.water, at);
      }
      if (under) {
        u.under.value = 1;
        setRay(this.below.u, at);
        this.below.u.seed.value = s.seed;
        this.below.draw(r, stage.sample);
        r.clearDepth();
        this.moon.visible = false;
        r.render(this.things, at);
        this.moon.visible = true;
        u.under.value = 0;
      }
    }
    /** The pointer: it hangs in the deep in front of us, and then it is a fin. */
    arrowAt(x, stage) {
      const { x: fx, z: fz, speed: speed2, vx } = this.at;
      const c = this.cam;
      const free = step(x, 936, 956);
      const p = vec(fx, height(fx, fz, x / FPS), fz);
      if (free < 1) p.lerp(this.deepAt(x, stage), 1 - free);
      const px = 1 / c.size(1, p, stage);
      const k = SIZE * px * mix(1, 1.45, step(x, 944, 975));
      this.fin.visible = !stage.bare && x < 1175 && this.up > -0.5 && (x < 940 || this.up > 0.01);
      this.fin.scale.setScalar(k);
      this.fin.quaternion.setFromRotationMatrix(c.c.matrixWorld);
      const way = smooth(clamp(0.5 + vx * 9));
      this.fin.rotateZ(mix(-0.4 * smooth(span(x, 902, 930)), mix(-0.74, -0.06, way) - speed2 * 0.5, step(x, 940, 962)));
      const out = mix(1, mix(-6, 14.5, this.up), free);
      this.fin.position.set(p.x - 5 * k * free, p.y + out * k * free, p.z);
    }
    /** Where a pixel of the frame is, five units into the water. */
    deepAt(x, stage) {
      const c = this.cam;
      const sx = mix(NEXT2[0], W * 0.47, step(x, 900, 938)) + 12 * Math.sin(x * 0.16) * step(x, 905, 930);
      const sy = track(x, [[900, NEXT2[1]], [926, H * 0.7, smooth], [956, H * 0.52, smooth]]);
      const h = 5 * Math.tan(c.fov * Math.PI / 360);
      void stage;
      return c.c.localToWorld(vec((sx / (W / 2) - 1) * h * (W / H), (1 - sy / (H / 2)) * h, -5));
    }
    aim(x) {
      const c = this.cam;
      c.fov = FOV5;
      c.pos.set(...this.way.map((f) => f(x)));
      c.look.set(...this.see.map((f) => f(x)));
      const ride = step(x, 925, 944) * (1 - step(x, 972, 1e3));
      if (ride > 0) {
        const h = height(c.pos.x, c.pos.z - 0.45, x / FPS) * ride;
        c.pos.y += h;
        c.look.y += h;
      }
      c.roll = 0.035 * Math.sin(x * 0.021) * step(x, 900, 940);
      return c;
    }
    /** The way out: the moon lets go of us, and is red. */
    leave(s, stage, x) {
      const next = stage.still(this.after, S.outSea);
      const round = stage.still(this.after, S.outSea, 64, false, 2.04);
      const c = this.cam;
      this.back ??= leaving("sea", MOON.at.distanceTo(HERE.pos), GATE.tall / 2 / Math.tan(FOV5 * Math.PI / 360));
      const u = this.back(x);
      c.fov = FOV5;
      c.roll = 0.05 * Math.sin(Math.PI * clamp(u));
      dive(c, GATE, HERE, u, smooth(clamp(u * 1.4)));
      c.pos.y += 1.1 * Math.sin(Math.PI * clamp(1 - u)) ** 2;
      c.aim(s, stage);
      const m = this.moon.material.uniforms;
      m.tap.value.set(0, 0, 9, 0);
      m.next.value = next;
      m.round.value = round;
      m.wide.value = 2.04;
      m.open.value = step(u, 0.3, 0.72);
      this.u.red.value = 1;
      this.world(s, stage, x);
      this.hand.draw(s, stage, ...REST);
    }
    draw(s, stage) {
      const x = s.x;
      if (x >= S.outSea) {
        this.leave(s, stage, x);
        return;
      }
      const next = this.next && x > HIT.moon - 1 ? stage.still(this.next, S.stage) : null;
      const c = this.aim(x);
      const u = inCubic(span(x, HIT.moon + 3, S.stage));
      if (u > 0) dive(c, { at: MOON.at, out: MOON.out, tall: MOON.r * 2 * 0.4903 }, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(clamp(u * 1.4)));
      const at = c.aim(s, stage);
      const moon = c.spot(MOON.at, stage);
      const m = this.moon.material.uniforms;
      const f = x - HIT.moon;
      m.tap.value.set(0.05, -0.08, f < 0 ? -1 : 2.4 * outQuad(span(f, 0, 16)), 0);
      m.next.value = next ?? this.webcam.texture;
      m.open.value = next ? step(f, 6, 24) : 0;
      this.u.red.value = f < 0 ? 0 : step(f, 0, 14);
      this.world(s, stage, x, { first: 1 - step(x, 900, 926) });
      void at;
      const jump = span(x, HIT.leap - 2, HIT.moon - 1);
      if (jump > 0) {
        const from2 = c.spot(vec(swimX(HIT.leap), 0.2, swimZ(HIT.leap)), stage);
        const e = 1 - (1 - jump) ** 1.9;
        const lx = mix(from2[0], moon[0] + 12, e);
        const ly = mix(from2[1], moon[1] + 18, e) - 90 * Math.sin(Math.PI * e) * (1 - 0.4 * e);
        const press2 = f < 0 ? step(f, -4, 0) : 1 - spring(f / FPS, 4.5, 0.6);
        this.hand.draw(s, stage, lx, ly, { roll: -0.5 * (1 - smoother(jump)) * step(jump, 0, 0.1), press: press2, rings: [[f, moon[0], moon[1], 16777215, 260]] });
      }
    }
  };

  // src/kit/solid.js
  function letters(lit, face, text2, { cap = 1, deep: deep2 = 0.46, x = null, z = 0, track: track3 = 0.02, ink = brand.ink, side = brand.main, gloss = 0.8, bevel = 0.016 } = {}) {
    const em = cap / metrics(face).cap;
    const l = layout(face, text2, track3);
    const x0 = x ?? -l.width * em / 2;
    return l.glyphs.filter((g) => g.ch !== " ").map((g) => {
      const geo = solid(face, g.ch, { size: em, depth: deep2, bevel, n: 12 });
      geo.translate(-g.w * em / 2, 0, deep2 / 2);
      const m = lit.add(geo, ink, { side, gloss });
      m.home = x0 + (g.x + g.w / 2) * em;
      m.wide = g.w * em;
      m.ch = g.ch;
      m.position.set(m.home, 0, z);
      return m;
    });
  }
  var [from, to] = [new Color(), new Color()];

  // src/worlds/theatre.js
  var WALL2 = -2.4;
  var FAR = { at: vec(0, 3.1, WALL2 - 0.75), out: vec(0, 0, 1), tall: 5.6 };
  var HERE2 = { pos: vec(0, 3.6, 14.1), look: vec(0, 1.9, WALL2) };
  var NEXT3 = [W * 0.31, H * 0.66];
  var PTS = [[0, 0], [0, 17.2], [4.1, 13.4], [6.9, 19.9], [10, 18.5], [7.2, 12.2], [12.6, 12]].map(([x, y]) => new Vector2(x, -y));
  var LONG = Math.hypot(8.45, 19.2);
  var LEAN = Math.atan2(8.45, 19.2);
  var UNIT = 1.42 / LONG;
  var fat = (by) => PTS.map((b, i) => {
    const n = PTS.length;
    const d1 = b.clone().sub(PTS[(i + n - 1) % n]).normalize();
    const d2 = PTS[(i + 1) % n].clone().sub(b).normalize();
    const nn = new Vector2(-(d1.y + d2.y), d1.x + d2.x).normalize();
    return b.clone().addScaledVector(nn, -by * Math.min(2.3, 1 / Math.max(0.35, nn.dot(new Vector2(-d1.y, d1.x)))));
  });
  function body(by, deep2) {
    const g = new ExtrudeGeometry(new Shape(fat(by)), { depth: deep2, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelOffset: -0.35, bevelSegments: 4, steps: 1 });
    g.translate(-8.45, 19.2, -deep2 / 2).rotateZ(-LEAN).scale(UNIT, UNIT, UNIT);
    return g;
  }
  var WAIT = [0, 4, 9, 3, 3, 3, 3, 3, 3, 3, 5, 3, 12, 14];
  function act(x) {
    if (x <= HOPS[0][0]) return { x: 0, y: 0, z: HOPS[0][3], sy: 1, lean: 0, spin: 0 };
    let i = 0;
    while (i < HOPS.length - 1 && x >= HOPS[i + 1][0]) i++;
    const [t0, x0, , z0] = HOPS[i];
    const land = (x - t0) / FPS;
    let sy = 1 - 0.34 * Math.exp(-land * 13) * Math.cos(land * 27);
    let lean = 0;
    if (i === HOPS.length - 1) return { x: x0, y: 0, z: z0, sy, lean, spin: 0 };
    const [t1, x1, high, z1] = HOPS[i + 1];
    const go = Math.min(t1 - 6, t0 + WAIT[i + 1]);
    const u = clamp((x - go) / (t1 - go));
    const crouch = x < go ? step(x, go - 7, go) : 0;
    sy *= 1 - 0.22 * crouch;
    if (u > 0) sy = 1 + 0.17 * Math.abs(1 - 2 * u) ** 1.5 * Math.min(1, u * 9) * Math.min(1, (1 - u) * 14);
    const way = Math.sign(x1 - x0);
    const far2 = Math.min(1, Math.abs(x1 - x0) / 2);
    lean = way * far2 * (0.2 * crouch * -1 + (u > 0 ? 0.34 * Math.cos(Math.PI * u) : 0));
    const spin = Math.abs(x1 - x0) > 3 && u > 0 ? way * Math.PI * 2 * smooth(clamp((u - 0.08) / 0.84)) : 0;
    return { x: mix(x0, x1, u), y: 4 * high * u * (1 - u), z: mix(z0, z1, u), sy, lean, spin };
  }
  var PULL = Array.from({ length: 64 }, (_, k) => Math.exp(-k * 0.105) * Math.sin((k + 0.5) * 0.15));
  var ALL = PULL.reduce((a, b) => a + b, 0);
  function lampAt(x) {
    let [a, b, c] = [0, 0, 0];
    for (let k = 0; k < PULL.length; k++) {
      const p = act(x - 1 - k);
      a += PULL[k] * p.x;
      b += PULL[k] * p.y;
      c += PULL[k] * p.z;
    }
    return [a / ALL, b / ALL, c / ALL];
  }
  var BEAM = (
    /* glsl */
    `${RAY}${NOISE}
uniform vec3 lamp, aim; uniform float wide, amount, time, seed, wall;
void main() {
  vec3 ro, rd; ray(ro, rd);
  vec3 A = aim - lamp; float D = length(A); A /= D; float k = wide / D, c2 = 1.0 / (1.0 + k * k);
  vec3 co = ro - lamp; float a = dot(rd, A), b0 = dot(co, A);
  float qa = a * a - c2, qb = 2.0 * (a * b0 - dot(rd, co) * c2), qc = b0 * b0 - dot(co, co) * c2;
  float h = qb * qb - 4.0 * qa * qc; if (h <= 0.0 || qa >= 0.0) discard;
  h = sqrt(h); float t0 = (-qb + h) / (2.0 * qa), t1 = (-qb - h) / (2.0 * qa);
  t0 = max(t0, 0.0); t1 = min(t1, (wall - ro.z) / min(rd.z, -1e-4)); if (rd.y < 0.0) t1 = min(t1, -ro.y / rd.y);
  if (t1 <= t0) discard;
  float sum = 0.0;
  for (int i = 0; i < 6; i++) { float t = mix(t0, t1, (float(i) + seed) / 6.0); vec3 p = ro + rd * t; float s = b0 + a * t; if (s <= 0.0) continue; float r = length(p - lamp - A * s) / (k * s); sum += (0.16 + 3.4 * pow(fbm(p * vec3(1.0, 0.7, 1.0) + vec3(time * 0.16, -time * 0.08, time * 0.05)), 2.6)) * (1.15 - 0.75 * r * r) * min(3.0, D / s); }
  float c = 1.0 - exp(-sum / 6.0 * (t1 - t0) * 0.040);
  // Dust that is only there where the light is.
  float dust = 0.0;
  for (int i = 0; i < 7; i++) { float z = 9.5 - float(i) * 1.7; float t = (z - ro.z) / min(rd.z, -1e-4); if (t < t0 || t > t1) continue; vec3 p = ro + rd * t; vec2 q = p.xy * 2.3 + float(i) * 7.7 + vec2(time * 0.16, -time * 0.10 + 0.2 * sin(time * 0.7 + float(i))); vec2 id = floor(q); float h1 = hash31(vec3(id, float(i))); float h2 = hash31(vec3(id.yx, float(i) + 9.0)); vec2 e = fract(q) - 0.2 - 0.6 * vec2(h1, h2); dust += step(0.45, h2) * smoothstep(0.030 + 0.022 * h1, 0.0, length(e)) * (0.4 + 0.6 * sin(time * (1.0 + 2.0 * h1) + h2 * 40.0)); }
  o = vec4((vec3(1.0, 0.83, 0.63) * c + vec3(1.0, 0.88, 0.72) * max(dust, 0.0) * 0.5) * amount, 1.0);
}`
  );
  var ROWS2 = 19;
  var SEATS = 44;
  var PIT = -1.25;
  var house = () => {
    const u = { time: { value: 0 }, joy: { value: 0 }, white: { value: 0 }, spot: { value: 0 }, prof: { value: profile() } };
    const mat = (vertexShader, fragmentShader, o = {}) => new ShaderMaterial({ glslVersion: GLSL3, side: DoubleSide, vertexShader, fragmentShader: `precision highp float; uniform float time, joy, white, spot; out vec4 o; const vec3 WARM = vec3(1.0, 0.44, 0.16);
${fragmentShader}`, uniforms: u, ...o });
    const scene = new Scene();
    const add = (g, m) => {
      const k = new Mesh(g, m);
      k.frustumCulled = false;
      scene.add(k);
      return k;
    };
    const copies = (list, name, size2, extra = []) => {
      const g = new InstancedBufferGeometry();
      g.setAttribute("position", new Float32BufferAttribute([-1.2, -1.1, 0, 1.2, -1.1, 0, 1.2, 2.2, 0, -1.2, 2.2, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list.flat()), size2));
      for (const [k, l, n] of extra) g.setAttribute(k, new InstancedBufferAttribute(new Float32Array(l.flat()), n));
      g.instanceCount = list.length;
      return g;
    };
    const wall = new PlaneGeometry(90, 50).translate(0, 18, 0);
    add(wall, mat("out vec3 p; void main() { p = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, 3.4, 1.0); }", `in vec3 p;
    float hole(vec2 q) { q.y -= 3.6; vec2 d = abs(q) - vec2(10.4, 5.4) + 2.4; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 2.4; }
    void main() {
      float d = hole(p.xy); if (d < 0.0) discard;
      float near = exp(-d * 0.42);
      vec3 c = vec3(0.060, 0.008, 0.010) * (0.25 + 1.6 * near);
      float band = smoothstep(0.0, 0.03, d) * smoothstep(0.86, 0.83, d); float round = d / 0.85 * 2.0 - 1.0;
      c = mix(c, vec3(0.95, 0.52, 0.16) * (0.10 + 0.55 * sqrt(max(0.0, 1.0 - round * round)) * (0.5 + 0.5 * smoothstep(0.9, -0.6, round))) * (0.55 + 0.45 * white), band);
      float out_ = smoothstep(1.25, 1.28, d) * smoothstep(1.42, 1.39, d); c = mix(c, vec3(0.60, 0.32, 0.10) * 0.45, out_);
      // Boxes.
      float x = abs(p.x) - 13.0; if (x > 0.0) { float y = mod(p.y + 0.4, 3.3); float id = floor((p.y + 0.4) / 3.3); if (id >= 0.0 && id < 5.0) { float rail = smoothstep(0.80, 0.82, y) * smoothstep(1.62, 1.60, y); float sw = 0.5 + 0.5 * cos(x * 3.1);
        c = mix(c, vec3(0.34, 0.030, 0.034) * (0.25 + 0.5 * sw) * (0.6 + 0.5 * white), rail); c = mix(c, vec3(0.012, 0.004, 0.005), smoothstep(1.62, 1.66, y));
        c += WARM * 0.7 * smoothstep(1.56, 1.60, y) * smoothstep(1.68, 1.64, y);
        vec2 q = vec2(mod(x, 2.027) - 1.013, y - 1.22); float r = length(q); c += WARM * (smoothstep(0.13, 0.09, r) * 3.2 + 0.30 * exp(-r * 2.6)); } }
      o = vec4(c, 1.0);
    }`));
    add(new PlaneGeometry(60, 1.25).translate(0, PIT / 2, 0), mat("out vec3 p; void main() { p = position; gl_Position = projectionMatrix * viewMatrix * vec4(position.xy, 4.2, 1.0); }", "in vec3 p; void main() { float g = fract(p.x / 1.5) - 0.5; o = vec4(vec3(0.10, 0.018, 0.012) * (0.55 + 0.45 * smoothstep(0.5, 0.44, abs(g))) + WARM * 0.65 * exp(p.y * 4.5) * exp(-g * g * 16.0) + WARM * 0.4 * smoothstep(-0.05, -0.02, p.y), 1.0); }"));
    add(new PlaneGeometry(90, 60), mat("void main() { vec3 p = vec3(position.x, 0.0, 4.2 + position.y + 30.0); p.y = -1.25 + 0.16 * (p.z - 4.2); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }", "void main() { o = vec4(0.006, 0.0022, 0.0028, 1.0); }"));
    const seats = [];
    for (let j = 0; j < ROWS2; j++) for (let i = 0; i < SEATS; i++) {
      const k = i * 13.1 + j * 71.7;
      if (hash(k + 5) < 0.03) continue;
      const r2 = 0.42 * (0.88 + 0.26 * hash(k + 1));
      const z = 6 + j * 1.45;
      seats.push([(i - (SEATS - 1) / 2 + j % 2 * 0.5) * 1.04 + 0.16 * (hash(k) - 0.5), PIT + 0.16 * (z - 4.2) + 0.55, z, r2, hash(k + 2), hash(k + 3), 0, 0]);
    }
    const crowd = copies(seats.map((q) => q.slice(0, 4)), "seat", 4, [["who", seats.map((q) => q.slice(4, 6)), 2]]);
    add(crowd, mat("in vec4 seat; in vec2 who; uniform float time, joy; out vec2 q; out vec3 w; void main() { q = position.xy; float hop = joy * abs(sin(time * (8.0 + 3.0 * who.x) + who.y * 6.28)) * 0.34; float lean = joy * 0.10 * sin(time * 7.0 + who.y * 9.0); w = vec3(seat.x + (q.x + lean * q.y) * seat.w, seat.y + hop + q.y * seat.w, seat.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }", `in vec2 q; in vec3 w; uniform sampler2D prof;
    void main() {
      vec4 t = texture(prof, vec2((q.y + 1.0) / 3.05, 0.5)); float d = q.y < -1.0 || q.y > 2.05 ? 1.0 : (abs(q.x) - t.x) / sqrt(1.0 + t.y * t.y); if (d > 0.0) discard;
      float far = clamp((w.z - 6.0) / 24.0, 0.0, 1.0);
      float rim = smoothstep(-0.13, 0.0, d) * smoothstep(-0.9, 0.7, q.y);
      float to = exp(-w.x * w.x / 160.0);
      vec3 light = mix(vec3(1.0, 0.16, 0.10) * (0.30 + 0.75 * spot * to), vec3(1.0, 0.96, 0.94) * 1.35, white) * mix(1.0, 0.42, far);
      o = vec4(vec3(0.0085, 0.0030, 0.0036) * (1.0 + 2.0 * (1.0 - far)) + light * rim, 1.0);
    }`));
    const bulbs = [];
    const [hw, hh, r] = [10.4 + 0.42, 5.4 + 0.42, 2.4 + 0.42];
    const way = [];
    for (let y = -1.2; y < 3.6 + hh - r; y += 0.02) way.push([hw, y]);
    for (let a = 0; a < Math.PI / 2; a += 7e-3) way.push([hw - r + r * Math.cos(a), 3.6 + hh - r + r * Math.sin(a)]);
    for (let x = hw - r; x > 0; x -= 0.02) way.push([x, 3.6 + hh]);
    way.reverse();
    let [long, next] = [0, 0];
    for (let i = 1; i < way.length; i++) {
      long += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
      if (long >= next) {
        for (const k of next ? [1, -1] : [1]) bulbs.push([k * way[i][0], way[i][1], 3.44, 0.17]);
        next += 0.74;
      }
    }
    for (let i = 0; i < 17; i++) bulbs.push([(i - 8) * 1.5, 0.02, 4.24, 0.15]);
    add(copies(bulbs, "at", 4), mat("in vec4 at; out vec2 q; out float n; void main() { q = position.xy; n = at.x * 1.7 + at.y * 2.3; vec4 c = viewMatrix * vec4(at.xyz, 1.0); c.xy += position.xy * at.w * 2.6; gl_Position = projectionMatrix * c; }", `in vec2 q; in float n;
    void main() { float d = length(q) * 2.6; if (d > 2.6) discard; float run = 0.75 + 0.25 * sin(n - time * 9.0); o = vec4((WARM * 0.75 * exp(-d * 1.7) + vec3(1.0, 0.80, 0.55) * 2.6 * smoothstep(1.0, 0.7, d)) * run, 1.0); }`, { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }));
    return { scene, u };
  };
  var Theatre = class {
    constructor() {
      const lit = this.lit = new Lit(1536);
      lit.mood({ haze: 459268, floor: 9065010, light: 1, mirror: 0.55 });
      lit.soft = 0.018;
      const fold = (x, y) => {
        const k = 0.72 + 0.28 * (1 - y / 15);
        const q = x + 0.1 * Math.sin(y * 0.5 + x * 0.8);
        return k * (0.2 * Math.sin(q * 7.1) + 0.075 * Math.sin(q * 14.2 + 1.3) + 0.1 * Math.sin(q * 2.63 + 2) + 0.03 * Math.sin(q * 23 + y * 0.3));
      };
      const half = (way2) => {
        const g = new PlaneGeometry(15, 15, 900, 24).translate(7.5, 7.5, 0);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [p.getX(i), p.getY(i)];
          p.setXYZ(i, way2 * (15 - x), y, fold(way2 * (15 - x) + 40, y));
        }
        g.computeVertexNormals();
        return lit.add(g.translate(way2 * -15, 0, 0), 12717852, { gloss: 0, paint: `
        vec3 nn = normalize(vN), vv = normalize(eye - vW); if (dot(nn, vv) < 0.0) nn = -nn;
        float rim = pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 2.2); float nap = 0.90 + 0.16 * noise(vec3(p.x * 34.0, p.y * 2.2, 0.0));
        c *= nap * (0.62 + 1.15 * rim);
        float hem = smoothstep(0.62, 0.60, p.y) * smoothstep(0.12, 0.14, p.y); float strand = 0.60 + 0.40 * sin(p.x * 95.0);
        shine = 0.0; return mix(c, vec3(0.72, 0.36, 0.07) * strand * (0.55 + 0.6 * rim), hem);` });
      };
      this.halves = [half(-1), half(1)];
      this.halves.forEach((m, i) => m.position.set(i ? 15 : -15, 0.02, WALL2));
      this.beyond = lit.add(new PlaneGeometry(40, 22), 16777215, { gloss: 0, glow: 1, glsl: "uniform sampler2D art; uniform vec2 pic; uniform float on;", uniforms: { art: { value: null }, pic: { value: new Vector2(FAR.tall * (W / H), FAR.tall) }, on: { value: 1 } }, paint: "light = 1.0; vec2 q = p.xy / pic + 0.5; return texture(art, clamp(q, 0.004, 0.996)).rgb * on;" });
      this.beyond.position.copy(FAR.at);
      this.set = new Group();
      lit.root.add(this.set);
      const keep = (m, x = 0, y = 0, z = 0) => {
        m.position.set(x, y, z);
        this.set.add(m);
        return m;
      };
      keep(lit.add(slab(14.6, 0.4, 0.72, { r: 0.03, bevel: 0.02 }), 2822163, { gloss: 0.6 }), 0, 0.2, -1.42);
      keep(lit.add(slab(14.6, 0.035, 0.02, { r: 8e-3, bevel: 6e-3 }), 14723152, { gloss: 0.9 }), 0, 0.375, -1.05);
      this.words = letters(lit, "black", "It follows you.", { cap: 1.5, deep: 0.34, track: -0.012, ink: 16773338, side: 11736092, gloss: 0.5 });
      for (const m of this.words) {
        keep(m, m.home, 0.4, m.ch === "y" ? -1.03 : -1.4);
      }
      this.actor = new Group();
      lit.root.add(this.actor);
      this.white = lit.add(body(1.35, 3.4), 16777215, { gloss: 0.7, glow: 0.1 });
      this.black = lit.add(body(0, 4.6), 723724, { gloss: 0.3 });
      this.actor.add(this.white, this.black);
      lit.ghosts.push(this.beyond);
      this.beam = new Pass(BEAM, { invP: { value: new Matrix4() }, camW: { value: new Matrix4() }, lamp: { value: new Vector3() }, aim: { value: new Vector3() }, wide: { value: 1.7 }, amount: { value: 1 }, time: { value: 0 }, seed: { value: 0 }, wall: { value: WALL2 + 0.1 } }, { transparent: true, blending: AdditiveBlending });
      this.page = new Page();
      this.crowd = new Scene();
      const pts = outline(40).map(([x, y]) => new Vector2(x, y));
      const geo = new ShapeGeometry(new Shape(pts));
      this.heads = [];
      const seat = (x, y, r, back) => {
        const g = new Group();
        const rim = shape(geo, 16777215);
        const dark = shape(geo, back ? 1312522 : 393731);
        rim.scale.setScalar(r + 1.2);
        dark.scale.setScalar(r);
        dark.position.y = -2;
        g.add(rim, dark);
        g.home = [x, y];
        g.r = r;
        g.rim = rim;
        this.crowd.add(g);
        this.heads.push(g);
      };
      for (let i = 0; i < 13; i++) seat(-960 + 160 * i + 22 * (hash(i + 3) - 0.5), -452 + 16 * (hash(i * 3.1) - 0.5), 52 + 9 * hash(i * 1.7), true);
      for (let i = 0; i < 9; i++) seat(-930 + 233 * i + 40 * (hash(i + 31) - 0.5), -560 + 22 * (hash(i * 5.3) - 0.5), 82 + 12 * hash(i * 2.9), false);
      this.cam = new Cam({ fov: 32, near: 0.05, far: 120 });
      const at = (k, list) => glide(list.map((p) => [p[0], p[k]]));
      const way = [[1260, 0, 7.4, 17], [1290, 0, 3.8, 16.4], [1312, -0.3, 3.75, 16], [1340, -1.7, 3.6, 15.3], [1440, 1.7, 3.6, 15.1], [1472, 1.8, 3.65, 15], [1515, 0, 3.8, 14.9], [1575, 0, 3.6, 14.3], [1590, 0, 3.6, 14.1]];
      const see = [[1260, 0, 7.4], [1290, 0, 2.25], [1312, -0.2, 1.95], [1340, -0.75, 1.62], [1440, 0.75, 1.62], [1472, 0.8, 1.66], [1515, 0, 1.85], [1575, 0, 1.62], [1590, 0, 1.9]];
      this.way = [1, 2, 3].map((k) => at(k, way));
      this.see = [1, 2].map((k) => at(k, see));
      this.m = new Matrix4();
      this.back = leaving("stage", FAR.at.distanceTo(HERE2.pos), FAR.tall / 2 / Math.tan(16 * Math.PI / 180));
    }
    /** The way out: backwards over everybody's heads, while the curtain closes and the lamp finds it. */
    leave(s, stage, x) {
      const art = stage.still(this.after, S.outStage);
      this.house ??= house();
      this.hand ??= new Hand();
      const c = this.cam;
      const u = this.back(x);
      c.fov = 32;
      c.focus = c.lens = 0;
      dive(c, FAR, HERE2, u, smooth(clamp(u * 1.3)));
      c.pos.y += 3.4 * smooth(clamp(-u / 1.2));
      c.look.y += 0.9 * smooth(clamp(-u / 1.2));
      const at = c.aim(s, stage);
      const f = x - S.outStage;
      const open = 1 - inOutCubic(span(f, 3, 29));
      const ripple = f > 26 ? 0.01 * Math.exp(-(f - 26) / 8) * Math.sin((f - 26) * 0.55) : 0;
      this.halves.forEach((m, i) => {
        m.scale.x = 1 - 0.8 * open - ripple;
        m.position.x = (i ? 15 : -15) * (1 + 0.02 * open);
      });
      this.beyond.visible = open > 2e-3;
      this.beyond.material.uniforms.on.value = 1;
      this.beyond.material.uniforms.art.value = art;
      this.set.visible = this.actor.visible = false;
      const on = step(f, 27, 30);
      const lit = this.lit;
      const aim = vec(0, c.look.y + 0.1, WALL2);
      lit.from.set(0.16, 0.3, 1).normalize();
      lit.u.pool.value.set(aim.x, aim.y, aim.z, -2.55);
      lit.u.keyC.value.copy(lin(16771528)).multiplyScalar(2.9 * on);
      lit.u.skyC.value.copy(lin(8009040)).multiplyScalar(0.2).lerp(new Color(0.55, 0.56, 0.58), smooth(open) * 0.62);
      lit.u.floorC.value.copy(lin(11542572)).multiplyScalar(0.06 * on);
      lit.render(s, stage, at, vec(0, 1.8, -0.6), 7.6);
      const h = this.house;
      h.u.time.value = x / FPS;
      h.u.joy.value = step(f, 2, 14);
      h.u.white.value = smooth(open);
      h.u.spot.value = on;
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.clearDepth();
      stage.renderer.render(h.scene, at);
      if (on > 0) {
        const B = this.beam.u;
        B.aim.value.copy(aim);
        B.lamp.value.copy(aim).addScaledVector(lit.from, 48);
        B.wide.value = 2.55;
        B.amount.value = 0.3 * on;
        B.time.value = x / FPS;
        B.seed.value = s.seed;
        setRay(B, at);
        this.beam.draw(stage.renderer, stage.sample);
      }
      this.hand.draw(s, stage, ...REST);
    }
    /** A place in the room behind a pixel of the frame, `deep` in front of the camera. */
    behind(px, py, deep2) {
      const h = deep2 * Math.tan(this.cam.fov * Math.PI / 360);
      return this.cam.c.localToWorld(vec((px / (W / 2) - 1) * h * (W / H), (1 - py / (H / 2)) * h, -deep2));
    }
    /** The pointer: flat in the frame at first, then an actor, then flat again. */
    cast(x, stage) {
      const c = this.cam;
      const g = this.actor;
      g.visible = !stage.bare;
      const flat2 = (deep2, px, py, roll) => {
        const k = SIZE * 2 * deep2 * Math.tan(c.fov * Math.PI / 360) / H / UNIT;
        const a = LEAN + roll;
        const tip = this.behind(px, py, deep2);
        return { p: tip.add(vec(Math.sin(a) * LONG * UNIT * k, -Math.cos(a) * LONG * UNIT * k, 0)), k, a };
      };
      let glow = 0.1 + 0.9 * (1 - step(x, S.stage + 4, S.stage + 24));
      let flatly = glow;
      if (x < HOPS[0][0]) {
        const from2 = flat2(18.1, W / 2 + 12, H / 2 + 18, 0);
        const u = span(x, S.stage + 1, HOPS[0][0]);
        const y = from2.p.y + (0 - from2.p.y) * (1.55 * u * u - 0.55 * u);
        const k = mix(from2.k, 1, smooth(u));
        g.position.set(mix(from2.p.x, 0, u), y, mix(from2.p.z, HOPS[0][3], smooth(u)));
        g.scale.setScalar(k);
        g.rotation.set(0, 0, mix(from2.a, -Math.PI * 2, smooth(u)));
      } else {
        const a = act(x);
        const wide = 1 / Math.sqrt(a.sy);
        g.scale.set(wide, a.sy, wide);
        const look = 0.75 * Math.sin((x - 1290) * 0.21) * (1 - step(x, 1308, 1316)) * step(x, 1290, 1294);
        const bow = step(x, 1527, 1540) * (1 - step(x, 1558, 1572));
        g.rotation.set(0.78 * bow, look + a.lean * 0.9 + 0.35 * bow, 0);
        const mid2 = 0.62 * a.sy;
        const r = -a.spin - a.lean;
        g.rotation.z = r;
        g.position.set(a.x - Math.sin(-r) * mid2 * (a.spin ? 1 : 0), a.y + (a.spin ? mid2 * (1 - Math.cos(r)) : 0), a.z);
      }
      const out = step(x, HIT.curtain + 2, S.glass);
      if (out > 0) {
        const to2 = flat2(4, ...NEXT3, 0);
        const u = inOutCubic(span(x, HIT.curtain + 2, S.glass - 1));
        const eye = c.pos;
        const d0 = eye.distanceTo(g.position);
        const d1 = eye.distanceTo(to2.p);
        const d = Math.exp(mix(Math.log(d0), Math.log(d1), u));
        const dir = g.position.clone().sub(eye).normalize().lerp(to2.p.clone().sub(eye).normalize(), u).normalize();
        dir.y += 0.1 * Math.sin(Math.PI * u);
        g.position.copy(eye).addScaledVector(dir, d);
        g.scale.setScalar(Math.exp(mix(0, Math.log(to2.k), u)));
        g.rotation.set(0, 0, mix(0, to2.a, u));
        glow = mix(glow, 1, step(u, 0.5, 1));
        flatly = glow;
      }
      this.white.c.glow.value = glow;
      this.black.c.glow.value = flatly > 0.101 ? flatly : 0;
    }
    /** The lamp, and what it has switched on. `on` is how bright everything is. */
    light(x) {
      const lit = this.lit;
      const [lx, ly, lz] = lampAt(x);
      const u = smooth(span(x, S.stage, 1292));
      const fall = this.actor.position;
      const aim = vec(mix(fall.x, lx, u), x < 1290 ? mix(7.4, 0.9, inCubic(span(x, S.stage + 5, 1296))) : 0.9 + 0.75 * ly - 0, mix(WALL2, lz - 1.35, u));
      if (x >= 1290) aim.y = mix(mix(7.4, 0.9, inCubic(span(x, S.stage + 5, 1296))), 0.9 + 0.75 * ly, step(x, 1290, 1300));
      const wide = Math.exp(mix(Math.log(11.6), Math.log(2.05), outCubic(span(x, S.stage, 1290))));
      const lamp = vec(mix(0, -6.4, u), mix(7.6, 6.9, u), mix(16, 14.4, u));
      lit.from.copy(lamp).sub(aim).normalize();
      const on = 1 - step(x, 1574, 1579);
      lit.u.pool.value.set(aim.x, aim.y, aim.z, -wide);
      lit.u.keyC.value.copy(lin(16771528)).multiplyScalar(2.75 * on);
      const open = step(x, HIT.curtain, HIT.curtain + 22);
      lit.u.skyC.value.copy(lin(8009040)).multiplyScalar(0.17).lerp(new Color(0.55, 0.56, 0.58), open * 0.62);
      lit.u.floorC.value.copy(lin(11542572)).multiplyScalar(0.06 * on);
      const B = this.beam.u;
      B.lamp.value.copy(aim).addScaledVector(lit.from, 17);
      B.aim.value.copy(aim);
      B.wide.value = wide;
      B.amount.value = 0.44 * on * step(x, 1276, 1300);
      B.time.value = x / FPS;
      this.when ??= this.words.map((m) => {
        let f = 1336;
        while (f < 1450 && lampAt(f)[0] + 1.55 < m.home) f++;
        return f;
      });
      this.words.forEach((m, i) => {
        const t = (x - this.when[i]) / FPS;
        const g = t <= 0 ? 0 : clamp(t * 14);
        m.c.glow.value = g * on * 0.97;
        m.c.color.value.copy(lin(16773338)).multiplyScalar(mix(0.36, 1, g) + 1.1 * Math.exp(-Math.max(0, t) * 7) * g);
        const j = t > 0 ? 0.2 * Math.exp(-t * 7) * Math.sin(t * 26) : 0;
        m.scale.set(1 - j * 0.35, 1 + j, 1);
      });
      this.at = aim;
      return on;
    }
    people(s, stage, x, on, drop = 0, near = 1) {
      const b = this.cam.spot(this.at, stage)[0] - W / 2;
      const white = step(x, HIT.curtain, HIT.curtain + 16);
      const joy = step(x, 1528, 1534) * (1 - step(x, 1566, 1574));
      this.heads.forEach((g, i) => {
        const k = i * 7 % 5;
        const beat = ((x - k * 1.6) % 30 + 30) % 30;
        const bob = 7 * Math.exp(-beat / 6) * Math.sin(beat * 0.45);
        const up = joy * 26 * Math.abs(Math.sin((x - 1528 + k * 5) * 0.105 * 2));
        const [hx, hy] = g.home;
        const px = hx * near;
        g.position.set(px + s.lens[0] * (i > 12 ? 7 : 3), hy * near - (near - 1) * 420 - drop + bob + up + s.lens[1] * (i > 12 ? 7 : 3), 0);
        g.scale.setScalar(near);
        g.rotation.z = clamp((px - b) / 9e3, -0.1, 0.1) + 0.012 * Math.sin(x * 0.05 + i);
        const l = 0.03 + 0.42 * on * Math.exp(-(((px - b) / 380) ** 2));
        g.rim.u.fill.value.set(l + 0.75 * white, l * 0.42 + 0.72 * white, l * 0.3 + 0.7 * white, 1);
      });
      settle(this.crowd);
      stage.renderer.setRenderTarget(stage.sample);
      stage.renderer.render(this.crowd, this.page.aim(s, stage));
    }
    draw(s, stage) {
      const x = s.x;
      if (x >= S.outStage) {
        this.leave(s, stage, x);
        return;
      }
      const art = this.next && x > 1578 ? stage.still(this.next, S.glass) : null;
      const c = this.cam;
      c.fov = 32;
      c.pos.set(...this.way.map((f) => f(Math.min(x, HIT.curtain))));
      c.look.set(this.see[0](Math.min(x, HIT.curtain)), this.see[1](Math.min(x, HIT.curtain)), WALL2);
      const thud = (x - 1290) / FPS;
      if (thud > 0) c.pos.y += 0.05 * Math.exp(-thud * 9) * Math.sin(thud * 60);
      const u = inCubic(span(x, HIT.curtain + 3, S.glass));
      if (u > 0) dive(c, { ...FAR, at: FAR.at }, { pos: c.pos.clone(), look: c.look.clone() }, u, smooth(clamp(u * 1.3)));
      c.focus = 0;
      const at = c.aim(s, stage);
      this.cast(x, stage);
      const on = this.light(x);
      const open = track2(x);
      this.halves.forEach((m, i) => {
        m.scale.x = 1 - 0.8 * open;
        m.position.x = (i ? 15 : -15) * (1 + 0.02 * open);
      });
      this.beyond.visible = x > 1579;
      this.beyond.material.uniforms.on.value = step(x, 1579, HIT.curtain) ** 2;
      this.beyond.material.uniforms.art.value = art;
      this.set.position.y = -2.6 * Math.max(smooth(span(x, 1577, 1592)), 1 - outCubic(span(x, 1311, 1340)));
      this.set.visible = x > 1311 && x < 1580;
      this.lit.render(s, stage, at, vec(this.at.x * 0.55, 1.8, -0.6), 7.6);
      if (this.beam.u.amount.value > 1e-3) {
        setRay(this.beam.u, at);
        this.beam.u.seed.value = s.seed;
        this.beam.draw(stage.renderer, stage.sample);
      }
      const near = 1 + 2.2 * u;
      this.people(s, stage, x, on, 420 * (1 - step(x, S.stage + 6, 1298)) + 260 * u, near);
    }
  };
  var track2 = (x) => {
    const u = span(x, HIT.curtain, HIT.curtain + 27);
    return 1 - (1 - u) ** 2.4;
  };

  // src/worlds/glass.js
  var FOV6 = 30;
  var FAR2 = 11;
  var PX = H / (2 * FAR2 * Math.tan(FOV6 * Math.PI / 360));
  var MID = 500;
  var CY = (MID - H / 2) / PX;
  var CARD = { w: 452, h: 254 };
  var NAMES = ["X", "YouTube", "Twitch", "Custom RTMP"];
  var PLACES = [[322, 236], [1598, 236], [322, 640], [1598, 640]];
  var BROKEN = 3;
  var FRAG4 = (
    /* glsl */
    `${RAY}${NOISE}${LAMP}${DROP}
uniform float ior, fill, open, time, seed, lit; uniform vec3 to[5]; uniform vec2 reach[5]; uniform float power[5]; uniform sampler2D next, round; uniform float wide; uniform vec4 crop;
const vec3 RED = vec3(1.0, 0.0437, 0.0296);
const float PEARL = ${LENS.toFixed(4)};
const float FLOOR = -1.52;
// How much beam there is along a piece of a line of sight: its core, and the glow round it.
vec2 beams(vec3 ro, vec3 rd, float far) {
  vec2 k = vec2(0.0);
  for (int i = 0; i < 5; i++) {
    if (power[i] <= 0.0) continue;
    vec3 a = to[i] * reach[i].x, u = to[i] * reach[i].y - a; float L = length(u); if (L < 1e-3) continue; u /= L;
    vec3 w = ro - a; float B = dot(rd, u), t = clamp((B * dot(u, w) - dot(rd, w)) / max(1.0 - B * B, 1e-4), 0.0, far);
    float s = clamp(dot(w + rd * t, u), 0.0, L); t = clamp(dot(a + u * s - ro, rd), 0.0, far);
    float d = distance(ro + rd * t, a + u * s);
    // What is sent goes along it in beats.
    float at = length(to[i]) * reach[i].x + s; float go = i == 0 ? 1.0 : -1.0; float pulse = pow(0.5 + 0.5 * cos(6.2832 * (at * 0.55 + go * time * 2.0)), 8.0);
    float r = 0.024 + 0.026 * pulse;
    k += power[i] * vec2(smoothstep(r * 1.2, r * 0.8, d), (0.35 + 0.5 * pulse) * exp(-d * d / 0.010));
  }
  return min(k, 1.0);
}
vec3 laser(vec3 c, vec2 k) { return mix(c * mix(vec3(1.0), vec3(1.0, 0.52, 0.48), k.y), RED * 1.08, k.x); }
// The room: white, with black cards just out of the picture, which is how glass gets its edges.
vec3 env(vec3 d) {
  vec3 c = mix(vec3(0.80, 0.815, 0.84), vec3(1.0), smoothstep(-0.7, 0.5, d.y));
  c *= 1.0 - 0.93 * smoothstep(0.66, 0.90, abs(d.x)) * smoothstep(1.02, 0.80, abs(d.y)) - 0.55 * smoothstep(0.80, 0.98, abs(d.y));
  if (d.z > 0.0) { c *= 0.40; c += 3.0 * lamp(d, normalize(vec3(0.80, 0.10, 0.45)), normalize(vec3(-0.49, 0.0, 0.87)), vec2(0.05, 0.42), 0.02); }
  c += 8.0 * lamp(d, normalize(vec3(-0.78, 0.60, 0.06)), normalize(vec3(0.60, 0.78, 0.0)), vec2(0.15, 0.34), 0.02);
  return c;
}
vec3 normal(vec3 p) { vec2 e = vec2(0.0025, 0.0); return normalize(vec3(drop(p + e.xyy) - drop(p - e.xyy), drop(p + e.yxy) - drop(p - e.yxy), drop(p + e.yyx) - drop(p - e.yyx))); }
float full(vec3 p) { float edge = mix(2.45, -1.25, fill) + 0.05 * sin(p.x * 6.0 + time * 9.0) + 0.04 * sin(p.z * 7.0 - time * 7.0); return smoothstep(edge - 0.10, edge + 0.10, p.y); }
vec3 pearl(vec3 n, vec3 d, vec2 screen) {
  float l = 0.5 + 0.5 * dot(n, normalize(vec3(-0.5, 0.75, 0.45)));
  vec3 c = mix(vec3(0.70, 0.71, 0.74), vec3(1.0), smoothstep(0.05, 0.75, l)); c = mix(c, vec3(1.06), 0.75 * lit);
  vec3 f = textureLod(next, clamp(screen, 0.002, 0.998), 0.0).rgb;
  if (wide > 0.0 && max(abs(screen.x - 0.5), abs(screen.y - 0.5)) > 0.498) f = textureLod(round, clamp((screen - 0.5) / wide + 0.5, 0.002, 0.998), 0.0).rgb;
  return mix(c, f, open);
}
vec3 inside(vec3 p, vec3 d, mat3 cam, float flat_, vec2 uv) {
  vec3 tint = vec3(1.0), add = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float b = dot(p, d), q = b * b - dot(p, p) + PEARL * PEARL; float tp = q > 0.0 ? -b - sqrt(q) : -1.0;
    float t = 0.01; for (int i = 0; i < 56; i++) { float h = -drop(p + d * t); if (h < 0.0006) break; t += max(h * 0.96, 0.0015); if (t > 5.0) break; }
    bool hit = tp > 0.0 && tp < t; float L = hit ? tp : t;
    float red = 0.0; for (int i = 0; i < 5; i++) red += full(p + d * L * (float(i) + 0.5) / 5.0); red /= 5.0;
    tint *= exp(-vec3(0.045, 1.75, 1.95) * L * red) * exp(-vec3(0.030, 0.012, 0.018) * L * (1.0 - red));
    vec2 k2 = beams(p, d, L);
    add += tint * (vec3(1.0, 0.30, 0.24) * k2.x * 1.1 + RED * k2.y * 0.5) * mix(0.25, 1.0, red);
    tint = mix(tint, RED, k2.x * 0.85 * (1.0 - red));
    if (hit) { vec3 n = (p + d * tp) / PEARL; vec3 v = n * cam; return add * 0.6 + pearl(n, d, mix(crop.xy + v.xy * crop.zw, uv, flat_)); }
    vec3 e = p + d * t, n = normal(e); vec3 r = refract(d, -n, ior);
    if (dot(r, r) > 0.0) { float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(r, n), 0.0, 1.0), 5.0); return add + tint * (1.0 - f) * laser(env(r), beams(e + r * 0.01, r, 20.0)) + tint * f * 0.35; }
    d = reflect(d, n); p = e - n * 0.004;
  }
  return add + tint * 0.30;
}
uniform float flatK;
void main() {
  vec3 ro, rd; ray(ro, rd);
  mat3 cam = mat3(camW);
  float bend = 1.0 + (ior - 1.0) * (0.965 + 0.07 * seed);
  vec3 hue = vec3(4.0 * max(0.0, 1.0 - 2.0 * seed), 2.0 * (1.0 - abs(2.0 * seed - 1.0)), 4.0 * max(0.0, 2.0 * seed - 1.0)); hue = mix(hue, vec3(1.0), smoothstep(1.2, 1.02, ior));
  vec3 c = vec3(0.905, 0.910, 0.920);
  if (rd.y < -0.001 && ro.y > FLOOR) {
    float t = (FLOOR - ro.y) / rd.y; vec3 p = ro + rd * t; float r2 = dot(p.xz, p.xz);
    float f = smoothstep(26.0, 9.0, t);
    vec3 tone = mix(vec3(0.60, 0.62, 0.66), vec3(0.93, 0.26, 0.21), fill);
    c *= mix(vec3(1.0), tone, 0.72 * exp(-r2 / 0.75) * f);
    c += mix(vec3(0.20), vec3(0.34, 0.05, 0.03), fill) * exp(-pow((sqrt(r2) - 0.30) / 0.14, 2.0)) * f;
  }
  float d0 = drop(ro);
  if (d0 < 0.0) { o = vec4(inside(ro, rd, cam, flatK, vUv), 1.0); return; }
  // Only where it can be.
  vec3 m = ro - vec3(0.0, 0.52, 0.0); float b = dot(m, rd), q = b * b - dot(m, m) + 2.42;
  float t = -1.0;
  if (q > 0.0) { t = max(-b - sqrt(q), 0.0); float end = -b + sqrt(q); for (int i = 0; i < 72; i++) { float h = drop(ro + rd * t); if (h < 0.0006) break; t += h * 0.97; if (t > end) { t = -1.0; break; } } }
  if (t < 0.0) { o = vec4(laser(c, beams(ro, rd, 60.0)), 1.0); return; }
  vec3 p = ro + rd * t, n = normal(p);
  float f = 0.04 + 0.96 * pow(1.0 - clamp(-dot(n, rd), 0.0, 1.0), 5.0); f *= smoothstep(1.0, 1.25, ior);
  vec3 g = inside(p - n * 0.004, refract(rd, n, 1.0 / bend), cam, flatK, vUv) * hue;
  c = mix(g, env(reflect(rd, n)), f);
  o = vec4(laser(c, beams(ro, rd, t)), 1.0);
}`
  );
  var LINES2 = [["It goes to ", "four places", " at once."], ["It ", "keeps going", "."]];
  var Glass = class {
    constructor(webcam2) {
      this.webcam = webcam2;
      const v = (value) => ({ value });
      const to2 = PLACES.map(([x, y]) => vec((x - W / 2) / PX, (MID - y) / PX, 0));
      this.ends = to2.map((p) => Math.min(1, 1 - (CARD.w / 2 - 6) / PX / Math.abs(p.x)));
      this.pass = new Pass(FRAG4, { invP: v(new Matrix4()), camW: v(new Matrix4()), prof: v(profile()), ior: v(1.47), fill: v(0), open: v(0), lit: v(0), time: v(0), seed: v(0), flatK: v(0), next: v(null), round: v(null), wide: v(0), crop: v(new Vector4(0.5, 0.5, 0.5737, 1.0198)), to: v([vec(0, 4.6, 0), ...to2]), reach: v([0, 1, 2, 3, 4].map(() => new Vector2())), power: v([0, 0, 0, 0, 0]) });
      this.view = new View(webcam2);
      this.art = new Picture(APP.w, APP.h, 0.5);
      this.art.scene.add(this.view);
      this.frozen = new Picture(APP.w, APP.h, 0.5);
      this.scene = new Scene();
      this.board = new Group();
      this.board.scale.setScalar(1 / PX);
      this.board.position.set(0, (H / 2 - MID) / -PX, 0);
      this.scene.add(this.board);
      this.cards = PLACES.map(([x, y], i) => {
        const g = new Panel(CARD.w, CARD.h);
        g.home = [x - W / 2, H / 2 - y];
        g.box(10, 26, CARD.w - 20, CARD.h - 4, { r: 24, blur: 44, fill: 1712176, a: 0.3 });
        g.pic = g.photo(null, 0, 0, CARD.w, CARD.h, { r: 18 });
        g.off = g.box(0, 0, CARD.w, CARD.h, { r: 18, fill: 2105895, a: 0.9 });
        g.rim = g.box(0, 0, CARD.w, CARD.h, { r: 18, fill: 0, a: 0, rim: 1.5, edge: 0, edgeA: 0.1 });
        g.text("uis", NAMES[i], 34, 2, CARD.h + 34, brand.ink, { n: 10 });
        g.live = g.panel(CARD.w - 92, CARD.h + 17, 92, 34);
        g.live.box(0, 0, 92, 34, { r: 17, fill: brand.main });
        g.live.disc(20, 17, 5, { fill: 16777215 });
        g.live.text("uis", "LIVE", 19, 33, 17, 16777215, { n: 8 });
        if (i === BROKEN) {
          g.tries = [1, 2].map((k) => g.text("uis", `Reconnecting, try ${k} of 10`, 29, CARD.w / 2, CARD.h / 2, 16752394, { align: 0.5, n: 10 }));
        }
        this.board.add(g);
        return g;
      });
      this.lines = LINES2.map((l) => {
        const all = row("bold", l.join(""), 96, brand.ink, { y: H / 2 - 1008, track: -0.022, n: 14 });
        const [a, b] = [l[0].length, l[0].length + l[1].length];
        for (const m of all) {
          m.hot = m.i >= a && m.i < b;
          if (m.hot) m.ink(brand.main);
          this.board.add(m);
        }
        return all;
      });
      this.cam = new Cam({ fov: FOV6, near: 0.02, far: 100 });
      this.back = leaving("glass", FAR2, 0.72);
      this.hand = new Hand();
    }
    /** Which beams there are, and how far they have come. */
    state(x) {
      const u = this.pass.u;
      const R2 = u.reach.value;
      const P = u.power.value;
      const come = span(x, HIT.tapGlass - 8, HIT.tapGlass + 6);
      R2[0].set(1 - come, 1);
      P[0] = come > 0 ? 1 : 0;
      u.fill.value = smooth(span(x, HIT.tapGlass - 1, HIT.split - 1));
      for (let i = 0; i < 4; i++) {
        let far2 = this.ends[i] * outCubic(span(x, HIT.split - 1, HIT.split + 9));
        let on = 1;
        if (i === BROKEN) {
          const cut2 = track(x, [[HIT.broken, 1], [HIT.broken + 6, 0.34, outCubic], [HIT.broken + 30, 0.34], [HIT.broken + 40, 0.78, outCubic], [HIT.broken + 46, 0.3, inCubic], [HIT.broken + 62, 0.3], [HIT.broken + 73, 0.9, outCubic], [HIT.broken + 79, 0.3, inCubic], [HIT.back - 8, 0.3], [HIT.back, 1, inCubic]]);
          far2 *= cut2;
          const bad = x >= HIT.broken && x < HIT.back;
          if (bad) on = 0.45 + 0.55 * (hash(Math.floor(x / 3)) > 0.35 ? 1 : 0);
        }
        R2[i + 1].set(0, far2);
        P[i + 1] = far2 > 2e-3 ? on : 0;
      }
      u.lit.value = step(x, HIT.tapGlass + 4, HIT.split);
      u.time.value = x / FPS;
    }
    board_(s, stage, x) {
      if (s.i === 0) {
        const d = stream(996);
        this.view.set(d, x, { point: false });
        this.art.draw(stage);
        if (!this.kept) {
          this.webcam.draw(stage, { look: [0.1, -0.1], lid: 0, nod: 0, lean: 0 });
          this.view.set(d, HIT.broken, { point: false });
          this.frozen.draw(stage, this.art.scene);
          this.kept = true;
        }
      }
      this.cards.forEach((g, i) => {
        const from2 = HIT.split + 5 + [0, 2, 4, 6][i];
        const t = (x - from2) / FPS;
        const k = spring(t, 3.2, 0.52);
        const bad = i === BROKEN ? step(x, HIT.broken, HIT.broken + 5) * (1 - step(x, HIT.back, HIT.back + 5)) : 0;
        g.visible = t > 0;
        g.scale.setScalar(Math.max(1e-3, k) * (1 + (i === BROKEN && x >= HIT.back ? 0.07 * Math.exp(-(x - HIT.back) / 9) * Math.cos((x - HIT.back) * 0.35) : 0)));
        const shake = i === BROKEN && x >= HIT.broken ? 13 * Math.exp(-(x - HIT.broken) / 7) * Math.sin((x - HIT.broken) * 1.5) : 0;
        const out = clamp(k);
        g.position.set(mix(g.home[0] * 0.62, g.home[0], out) + shake, mix(g.home[1] - (H / 2 - MID), g.home[1] - (H / 2 - MID), out) * mix(0.62, 1, out) + (H / 2 - MID) + 5 * Math.sin(x * 0.045 + i * 1.7) * out, 0);
        g.rotation.z = (1 - out) * (i % 2 ? 0.25 : -0.25) + 6e-3 * Math.sin(x * 0.037 + i * 2.1);
        g.pic.show(bad > 0 ? this.frozen.texture : this.art.texture);
        g.off.fade(bad);
        g.live.scale.setScalar(Math.max(1e-3, 1 - bad));
        if (g.tries) g.tries.forEach((m, j) => {
          const [a2, b2] = [[HIT.broken + 5, HIT.broken + 48], [HIT.broken + 48, HIT.back]][j];
          m.fade(x >= a2 && x < b2 ? j ? 1 : step(x, a2, a2 + 5) : 0);
        });
      });
      const [a, b] = this.lines;
      if (x >= S.outGlass) {
        for (const m of a) m.fade(0);
        for (const m of b) {
          m.position.set(...m.home, 0);
          m.fade(1);
        }
        return;
      }
      const move = (all, from2, to2) => {
        rise(all, x, from2, { each: 0.55, low: 70, hz: 3.2, damp: 0.6 });
        for (const m of all) {
          const u = inCubic(span(x, to2 + m.k * 0.25, to2 + 10 + m.k * 0.25));
          if (u > 0) {
            m.position.y = m.home[1] - 150 * u;
            m.fade(1 - u);
          }
          if (x < from2) m.fade(0);
        }
      };
      move(a, HIT.split + 18, HIT.broken - 2);
      move(b, HIT.broken + 20, HIT.dot - 14);
    }
    draw(s, stage) {
      const x = s.x;
      const out = x >= S.outGlass;
      const next = this.next && x > HIT.dot - 1 ? out ? stage.still(this.after, S.outGlass) : stage.still(this.next, S.film) : null;
      const round = out ? stage.still(this.after, S.outGlass, 64, false, 2.04) : null;
      const u = this.pass.u;
      const c = this.cam;
      const w = out ? this.back(x) : span(x, HIT.dot + 2, S.film) ** 2.6;
      const k = Math.max(0, w) ** (1 / 2.6);
      const z = Math.exp(mix(Math.log(FAR2 - (out ? 0 : 0.35 * step(x, S.glass, HIT.dot))), Math.log(0.72), w));
      const y = CY * -1 * (1 - smooth(clamp(k * 1.5)));
      c.pos.set(0, -y, z);
      c.look.set(0, -y, 0);
      const at = c.aim(s, stage);
      this.state(x);
      setRay(u, at);
      u.seed.value = s.seed;
      u.ior.value = mix(1.47, 1.0001, smooth(span(z, 3.4, 1.25)));
      u.next.value = next ?? this.webcam.texture;
      u.round.value = round ?? this.webcam.texture;
      u.wide.value = round ? 2.04 : 0;
      u.open.value = next ? out ? step(k, 0.35, 0.75) : step(x, HIT.dot + 3, HIT.dot + 13) : 0;
      u.flatK.value = out ? smooth(span(k, 0.9, 0.995)) : smooth(span(x, S.film - 7, S.film - 1.5));
      if (s.i === 0 && x > HIT.split) this.webcam.draw(stage, { look: [0.1, -0.1], lid: 0, nod: 0, lean: 0 });
      this.board_(s, stage, x);
      this.pass.draw(stage.renderer, stage.sample);
      settle(this.scene);
      stage.renderer.setRenderTarget(stage.sample);
      if (k < 0.93) stage.renderer.render(this.scene, at);
      if (out) {
        this.hand.draw(s, stage, ...REST);
        return;
      }
      const trips2 = [[S.glass + 2, HIT.tapGlass - 3, W / 2 + 46, MID + 66], [HIT.split + 6, HIT.split + 44, 1246, 850], [HIT.broken + 10, HIT.broken + 34, 1652, 794], [HIT.back + 14, HIT.dot - 6, W / 2 + 7, MID + 9]];
      let [px, py] = NEXT3;
      for (const [a, b, tx, ty] of trips2) {
        const e = inOutCubic(span(x, a, b));
        px = mix(px, tx, e);
        py = mix(py, ty, e) - 46 * Math.sin(Math.PI * e);
      }
      const back = x > HIT.back ? 26 * Math.exp(-(x - HIT.back) / 8) * Math.sin((x - HIT.back) * 0.35) : 0;
      this.hand.draw(s, stage, px - back, py + 4 * Math.sin(x * 0.07), { press: pressed(x, [HIT.tapGlass, HIT.dot]), rings: [[x - HIT.tapGlass, W / 2 + 46, MID + 66, brand.main, 150], [x - HIT.dot, W / 2 + 7, MID + 9, brand.main, 120]] });
    }
  };

  // src/worlds/city-out.js
  var FOV7 = 34;
  var K3 = Math.tan(FOV7 * Math.PI / 360);
  var NIGHT = 723984;
  var MARK2 = { r: 72, x: -597, y: 142 };
  var URL = -262;
  var LOGO = 3300;
  var ON = 3300;
  var STILL = 3360;
  var NEAR = HOME.tall / 2 / K3;
  var OVER = 292;
  var LAST2 = R * H / (2 * K3 * MARK2.r);
  var speed = speedAt("room") * (LOGO - S.outCity) / Math.log(OVER / NEAR);
  var far = (x) => {
    const u = span(x, S.outCity, LOGO);
    const one = u * u * (3 - 2 * u) + speed * u * (1 - u) * (1 - u);
    return Math.exp(mix(Math.log(NEAR), Math.log(OVER), one) + Math.log(LAST2 / OVER) * inOutCubic(span(x, ON, STILL)));
  };
  var MID2 = (TIP - 1) / 2;
  var CityOut = class {
    constructor(room2, city2) {
      this.room = room2;
      this.city = city2;
      this.cam = new Cam({ fov: FOV7, near: 0.03, far: 4e3 });
      this.hand = new Hand();
      this.flat = new Scene();
      this.pane = photo(null, HOME.tall * (16 / 9), HOME.tall, { depth: true });
      this.pane.position.copy(HOME.at);
      this.pane.position.z += 0.022;
      this.flat.add(this.pane);
      this.page = new Page();
      this.card = new Scene();
      this.mark = new Group();
      const pts = outline(72).map(([x2, y]) => new Vector2(x2 * MARK2.r, y * MARK2.r));
      this.mark.add(shape(new ShapeGeometry(new Shape(pts)), brand.main), disc(MARK2.r * LENS, { fill: 16777215 }));
      this.mark.position.set(MARK2.x, MARK2.y, 0);
      this.card.add(this.mark);
      const x = MARK2.x + MARK2.r + 46;
      this.name = row("bold", brand.name, 250, 16777215, { align: 0, x, y: MARK2.y - MARK2.r + 6, track: -0.035, n: 20 });
      this.line = row("semi", brand.line, 58, 16119287, { align: 0, x: x + 12, y: MARK2.y - MARK2.r - 112, track: -0.012, n: 14 });
      this.url = row("mono", brand.url, 52, 16777215, { align: 0.5, x: 0, y: URL, n: 14 });
      this.caret = caret(this.url, 52, brand.main, { wide: 0.09, tall: 1.12 });
      this.card.add(...this.name, ...this.line, ...this.url, this.caret);
      this.halo = disc(1, { fill: 16722460, blur: 1, depth: false });
      this.flat.add(this.halo);
    }
    draw(s, stage) {
      const x = s.x;
      const inside2 = stage.still(this.room, S.outCity);
      const d = far(x);
      const c = this.cam;
      const click = x < HIT.address ? 0 : 0.23 * spring((x - HIT.address) / FPS, 2.6, 0.66) + 0.02 * span(x, HIT.address, FRAMES);
      const p = this.page;
      const k = inOutCubic(span(x, ON, STILL));
      p.x = mix(MARK2.x, 0, k);
      p.y = mix(MARK2.y + MID2 * MARK2.r, 0, k);
      const slow = 0.022 * span(x, STILL, HIT.address) ** 1.6;
      p.zoom = LAST2 / d * (1 + slow) * (1 + click);
      const px = R / MARK2.r;
      const l = Math.log(d);
      const up = Math.PI / 2 * smoother(span(l, Math.log(4), Math.log(230)));
      const go = smooth(span(l, Math.log(5), Math.log(200)));
      const to2 = vec(mix(HOME.at.x, 0, go) + (p.x - MARK2.x) * px, mix(HOME.at.y, 0, go), mix(HOME.at.z, -MID2 * R, go) - (p.y - MARK2.y - MID2 * MARK2.r) * px);
      c.up.set(0, Math.cos(up), -Math.sin(up));
      c.look.copy(to2);
      c.pos.copy(to2).addScaledVector(vec(0, Math.sin(up), Math.cos(up)), d);
      c.near = Math.min(1, d * 0.05);
      c.roll = 0.1 * Math.sin(Math.PI * span(x, S.outCity + 10, 3252));
      const pure = smooth(span(x, 3262, 3300));
      const at = c.aim(s, stage);
      if (pure < 1) {
        const f = x - HIT.wave;
        const wave2 = f < 0 ? 0 : 0.25 + 0.36 * d * outCubic(span(f, 0, 26)) + 98 * smooth(span(f, 8, 80));
        this.city.draw(s, stage, c, { glow: 1, thick: 44e-4 * Math.min(1, 26 / d), red: f < 0 ? 0 : 1, redR: wave2, pure });
        this.pane.show(inside2);
        this.halo.position.copy(HOME.at);
        this.halo.position.z += 0.05;
        this.halo.quaternion.setFromRotationMatrix(at.matrixWorld);
        this.halo.scale.setScalar(0.42 + 1.1 * outCubic(span(f, 0, 30)));
        this.halo.fade(f < 0 ? 0.45 * smooth(span(x, 3160, HIT.wave)) : 0.45 * (1 - span(f, 0, 30)) ** 2);
        settle(this.flat);
        stage.renderer.render(this.flat, at);
      } else stage.clear(lin(NIGHT));
      this.mark.visible = pure >= 1;
      const clicked = x >= HIT.address;
      for (const m of this.name) {
        const e = spring((x - ON - 12 - m.k * 2.1) / FPS, 1.9, 0.78);
        m.position.set(m.home[0] + 1500 * (1 - e), m.home[1], 0);
        m.fade(x > ON + 8 ? 1 : 0);
      }
      for (const m of this.line) {
        const e = outCubic(span(x, ON + 40 + m.k * 0.55, ON + 58 + m.k * 0.55));
        m.position.set(m.home[0], m.home[1] - 26 * (1 - e), 0);
        m.fade(e);
      }
      const typed = Math.floor((x - 3366) / 1);
      for (const m of this.url) {
        m.fade(m.i <= typed ? 1 : 0);
        m.ink(clicked ? brand.main : 16777215);
      }
      this.caret.after(Math.max(0, Math.min(this.url.length, typed + 1)));
      this.caret.fade(typed < 0 || clicked ? 0 : typed < this.url.length ? 1 : x % 30 < 16 ? 1 : 0);
      if (x > ON) {
        settle(this.card);
        stage.renderer.setRenderTarget(stage.sample);
        stage.renderer.render(this.card, p.aim(s, stage));
      }
      const a = smoother(span(x, 3306, 3352));
      const b = smoother(span(x, 3488, HIT.address - 9));
      const off = [W / 2 + 560, H - 150 + 5 * Math.sin((x - 3352) * 0.05)];
      const on = [W / 2 + 390, H / 2 - URL - 11];
      const q = [0, 1].map((i) => mix(mix(REST[i], off[i], a), on[i], b));
      q[1] += 90 * Math.sin(Math.PI * a) - 60 * Math.sin(Math.PI * b);
      const z = 1 + click;
      q[0] = W / 2 + (q[0] - W / 2) * z;
      if (click > 0) q[1] = H / 2 - (H / 2 - q[1] - p.y) * z;
      this.hand.draw(s, stage, q[0], q[1], { press: pressed(x, [HIT.address]), rings: [[x - HIT.address, q[0], q[1], brand.main, 170]] });
    }
  };

  // src/main.js
  var webcam = new Webcam();
  var source = new Source();
  var film = new Strip({});
  film.next = film.after = source;
  var glass = new Glass(webcam);
  glass.next = glass.after = film;
  var theatre = new Theatre();
  theatre.next = theatre.after = glass;
  var sea = new Sea(webcam);
  sea.next = sea.after = theatre;
  var mac = new Mac(webcam);
  mac.sea = mac.after = sea;
  var room = new Room();
  room.mac = room.after = mac;
  var city = new CityIn(room);
  var home = new CityOut(room, city.city);
  Object.assign(film.worlds, { city, room, mac, sea, theatre, glass });
  var night = { ...LOOKS.lens, bloom: 0.16, fringe: 3e-3 };
  var print = { ...LOOKS.flat, bloom: 0.05, grain: 0.012 };
  var deep = { ...LOOKS.text, bloom: 0.14, fringe: 15e-4 };
  var screen = { ...LOOKS.flat, grain: 0.012 };
  run(new Film([
    { at: S.city, shot: city, look: night, pictures: busy([[0, 40, 128], [70, S.room, 128]], 96) },
    { at: S.room, shot: room, look: night, pictures: 96 },
    { at: S.mac, shot: mac, look: turn(night, screen, S.mac, S.mac + 24), pictures: busy([[300, 350, 112], [755, 800, 96], [845, 900, 128]], 48) },
    { at: S.sea, shot: sea, look: turn(screen, night, S.sea, S.sea + 20), pictures: busy([[945, 975, 112], [HIT.moon + 6, S.stage, 128]], 64) },
    { at: S.stage, shot: theatre, look: night, pictures: busy([[S.stage, 1296, 112], [1318, 1340, 112], [1484, 1518, 112], [HIT.curtain, S.glass, 128]], 72) },
    { at: S.glass, shot: glass, look: turn(night, print, S.glass, S.glass + 16), pictures: busy([[HIT.dot, S.film, 128]], 64) },
    { at: S.film, shot: film, look: print, pictures: busy([[S.film, S.film + 6, 96], [HIT.record - 1, HIT.future - 6, 96], [HIT.future, S.source, 128]], 64) },
    { at: S.source, shot: source, look: deep, pictures: busy([[S.source, 2350, 128], [2384, 2434, 160], [2612, 2664, 160], [HIT.out, S.outFilm, 160]], 72) },
    { at: S.outFilm, shot: film, look: turn(deep, print, S.outFilm, S.outFilm + 10), pictures: 112 },
    { at: S.outGlass, shot: glass, look: print, pictures: 112 },
    { at: S.outStage, shot: theatre, look: turn(print, night, S.outStage, S.outStage + 12), pictures: 112 },
    { at: S.outSea, shot: sea, look: night, pictures: 112 },
    { at: S.outMac, shot: mac, look: turn(night, screen, S.outMac, S.outMac + 12), pictures: busy([[S.outMac, S.outMac + 18, 192]], 112) },
    { at: S.outRoom, shot: room, look: turn(screen, night, S.outRoom, S.outRoom + 12), pictures: 112 },
    { at: S.outCity, shot: home, look: turn(night, print, 3246, 3290), pictures: busy([[S.outCity, 3290, 112]], 64) }
  ], { near: landing([[S.room, 0.1], [S.mac, 0.05], [S.sea, 0.16], [S.stage, 0.14], [S.glass, 0.05], [S.film, 0.055], [S.source, 0.1]]) }));
})();
