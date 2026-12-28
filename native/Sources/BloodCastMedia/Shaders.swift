/// Every layer is one rectangle drawn by one shader. It is compiled when something is first shared.
let shaderSource = """
#include <metal_stdlib>
using namespace metal;

struct Layer {
    float4 box;      // where it goes: x, y, w, h in output pixels
    float4 uv;       // which part of the texture: x, y, w, h from 0 to 1
    float4 clip;     // a rounded rectangle that cuts it, in output pixels
    float4 color, color2;
    float radius, soft, alpha;
    int kind;
    int masked;      // 1 keeps only the person, 2 only what is behind them
    int face;        // 1 touches up faces and applies the look, 2 only the look
    float2 spare;
};
struct Face {
    float4 oval, eyeA, eyeB, keepA, keepB, mouth;
    float2 turn, skin;
    float light, on;
    float2 spare;
};
struct Touch {
    float skin, glow, eyes, aspect;
    int look, count;
    int2 spare;
    Face faces[3];
};
struct Point { float4 at [[position]]; float2 p; float2 uv; float2 unit; };

vertex Point corner(uint n [[vertex_id]], constant Layer &l [[buffer(0)]], constant float2 &size [[buffer(1)]]) {
    float2 u = float2(n & 1, n >> 1);
    Point o;
    o.p = l.box.xy + u * l.box.zw;
    o.uv = l.uv.xy + u * l.uv.zw;
    o.unit = u;
    o.at = float4(o.p.x / size.x * 2 - 1, 1 - o.p.y / size.y * 2, 0, 1);
    return o;
}

// Distance to the edge of a rounded rectangle; negative inside.
static float edge(float2 p, float4 box, float r) {
    float2 h = box.zw / 2;
    float2 q = abs(p - box.xy - h) - h + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// When the picture is made smaller, one sample would skip pixels and small text would crawl. Four
// spread over the area that one output pixel covers don't.
static float4 take(texture2d<float> t, float2 uv) {
    constexpr sampler s(filter::linear, address::clamp_to_edge);
    float2 dx = dfdx(uv), dy = dfdy(uv);
    float2 size = float2(t.get_width(), t.get_height());
    if (max(length(dx * size), length(dy * size)) < 1.05) return t.sample(s, uv, level(0));
    return (t.sample(s, uv + dx * 0.125 + dy * 0.375, level(0)) + t.sample(s, uv - dx * 0.125 - dy * 0.375, level(0))
          + t.sample(s, uv + dx * 0.375 - dy * 0.125, level(0)) + t.sample(s, uv - dx * 0.375 + dy * 0.125, level(0))) / 4;
}

static float bright(float3 c) { return dot(c, float3(0.2126, 0.7152, 0.0722)); }
// How far a point is from the middle of an ellipse that is tilted with the head; 1 on its edge.
static float inside(float2 p, float4 e, float2 turn) {
    float2 q = p - e.xy;
    return length(float2(q.x * turn.x + q.y * turn.y, q.y * turn.x - q.x * turn.y) / max(e.zw, 0.0001));
}

// `even` is the same picture with its small marks gone and its edges still there.
static float3 touch_up(float3 c, float2 uv, constant Touch &t, texture2d<float> even) {
    constexpr sampler s(filter::linear, address::clamp_to_edge);
    float2 p = float2(uv.x * t.aspect, uv.y);
    for (int i = 0; i < t.count; i++) {
        constant Face &f = t.faces[i];
        float region = (1 - smoothstep(0.85, 1.3, inside(p, f.oval, f.turn))) * f.on;
        if (region <= 0) continue;
        float3 e = even.sample(s, uv, level(0)).rgb;
        // Skin is what has this person's own skin colour, in light or shade. The even picture has less noise,
        // but is small: along an edge the pixel itself says which side it is on.
        float3 d = c - e, q = mix(e, c, smoothstep(0.06, 0.2, length(d) / f.light));
        float y = bright(q);
        float off = length(q.rg / max(q.r + q.g + q.b, 0.02) - f.skin);
        float skin = region * (1 - smoothstep(0.04, 0.1, off)) * smoothstep(0.3, 0.6, y / f.light);
        float a = inside(p, f.eyeA, f.turn), b = inside(p, f.eyeB, f.turn);
        float keep = 1 - smoothstep(0.75, 1.15, min(min(inside(p, f.keepA, f.turn), inside(p, f.keepB, f.turn)), inside(p, f.mouth, f.turn)));

        // Faint differences are marks and pores and mostly go. Strong ones are features and stay. What is
        // faint depends on how bright the skin is.
        float3 calm = e + d * mix(0.22, 1.0, smoothstep(0.13, 0.32, abs(bright(d)) / f.light));
        c = mix(c, calm, skin * (1 - keep) * t.skin);
        // Shade under the eyes, lifted a third of the way to the cheeks.
        float low = 1 - smoothstep(0.5, 1.2, min(inside(p, f.eyeA + float4(-f.turn.y, f.turn.x, 0, 0) * f.eyeA.w * 2.2, f.turn), inside(p, f.eyeB + float4(-f.turn.y, f.turn.x, 0, 0) * f.eyeB.w * 2.2, f.turn)));
        c *= 1 + low * skin * t.skin * clamp(f.light - y, 0.0, 0.2) * 0.35 / max(y, 0.1);

        // A soft lamp: the same share more light for every skin, and less where it is already bright.
        float lit = max(skin, region * keep * 0.8) * t.glow, l = bright(c);
        c *= mix(1.0, (1 + 0.2) / (1 + 0.2 * l * l), lit);

        float eye = (1 - smoothstep(0.75, 1.1, min(a, b))) * f.on * t.eyes;
        if (eye > 0) {
            float high = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
            float white = (1 - smoothstep(0.15, 0.4, (high - low) / max(high, 0.05))) * smoothstep(0.6, 1.0, l / f.light);
            c = mix(c, mix(float3(l), c, 0.6) * 1.1 + 0.02, eye * white);
            c += (c - e) * 0.3 * eye * (1 - white);
        }
    }
    return clamp(c, 0.0, 1.0);
}

static float3 graded(float3 c, int look) {
    float l = bright(c);
    float3 firm = mix(c, c * c * (3 - 2 * c), 0.25);
    switch (look) {
    case 1: c = mix(float3(bright(firm)), firm, 1.06) * float3(1.05, 1.0, 0.9); break;                               // warm
    case 2: c = c * float3(1.06, 0.97, 1.01) + (1 - c) * float3(0.03, 0.005, 0.02); break;                            // rosy
    case 3: c = mix(float3(l), 1 - (1 - c) * (1 - c * 0.18), 1.12) * float3(0.98, 1.0, 1.04); break;                 // fresh
    case 4: c = mix(float3(l), c, 0.8) * 0.88 + mix(float3(0.05, 0.075, 0.085), float3(0.07, 0.05, 0.02), l); break;  // film
    case 5: l = pow(l, 0.85); c = float3(mix(l, l * l * (3 - 2 * l), 0.3)); break;                                   // black and white
    default: break;
    }
    return clamp(c, 0.0, 1.0);
}

fragment float4 paint(Point i [[stage_in]], constant Layer &l [[buffer(0)]], texture2d<float> a [[texture(0)]], texture2d<float> b [[texture(1)]], texture2d<float> mask [[texture(2)]], texture2d<float> even [[texture(3)]], constant Touch &touch [[buffer(1)]]) {
    float4 c;
    float d = edge(i.p, l.clip, l.radius);
    float cover = clamp(0.5 - d, 0.0, 1.0);
    switch (l.kind) {
    case 0: {  // a colour, or a diagonal gradient with noise that hides its steps
        float t = clamp((i.unit.x + i.unit.y) / 2, 0.0, 1.0);
        c = mix(l.color, l.color2, t);
        c.rgb += (fract(sin(dot(i.p, float2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255;
        c = float4(c.rgb * c.a, c.a);
        break; }
    case 1: c = take(a, i.uv); break;          // a premultiplied picture
    case 2: case 3: {                          // a camera picture: brightness and colour apart
        float y = (take(a, i.uv).r - 16.0 / 255) * 255 / 219;
        float2 k = (take(b, i.uv).rg - 128.0 / 255) * 255 / 224;
        c = l.kind == 2 ? float4(y + 1.5748 * k.y, y - 0.1873 * k.x - 0.4681 * k.y, y + 1.8556 * k.x, 1)
                        : float4(y + 1.402 * k.y, y - 0.3441 * k.x - 0.7141 * k.y, y + 1.772 * k.x, 1);
        c = clamp(c, 0.0, 1.0);
        break; }
    case 4: {                                  // a soft shadow
        float s = 1 - smoothstep(-l.soft, l.soft, d);
        c = float4(0, 0, 0, l.color.a * s * s);
        cover = 1;
        break; }
    case 5: {                                  // a ring that thins as it spreads
        float r = length(i.unit - 0.5) * 2, w = l.soft;
        float s = smoothstep(1 - w * 2, 1 - w, r) * (1 - smoothstep(1 - w * 0.4, 1.0, r));
        c = float4(l.color.rgb, 1) * l.color.a * max(s, 0.22 * (1 - smoothstep(0.9, 1.0, r)));
        break; }
    case 6: {                                  // darkness with a hole
        float r = length(i.p - l.uv.xy);
        c = float4(0, 0, 0, l.color.a * smoothstep(l.uv.z, l.uv.z * 1.5, r));
        break; }
    case 7: {                                  // a line along the inside of the edge
        float s = clamp(d + l.soft + 0.5, 0.0, 1.0);
        c = float4(l.color.rgb, 1) * l.color.a * s;
        break; }
    case 9: {                                  // a blurred picture with the person left out of it
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        float4 q = a.sample(s, i.uv, level(0));
        c = float4(q.rgb / max(q.a, 0.004) * (1 - l.soft), 1);
        break; }
    case 10: {                                 // one direction of a blur that stops at edges
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        float3 mid = a.sample(s, i.uv, level(0)).rgb, sum = mid;
        float all = 1;
        for (int k = 1; k <= 6; k++) for (int side = -1; side <= 1; side += 2) {
            float3 q = a.sample(s, i.uv + l.color.xy * float(k * side), level(0)).rgb, d = q - mid;
            float w = exp(-float(k * k) / 14 - dot(d, d) / l.color.z);
            sum += q * w; all += w;
        }
        c = float4(sum / all, 1);
        break; }
    case 11: {                                 // out of focus as through a lens: every point becomes a disc
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        int n = int(l.color.w);
        float4 sum = 0;
        float part = 0;
        for (int k = 0; k < n; k++) {
            float r = sqrt((k + 0.5) / n), t = k * 2.399963;
            float4 q = a.sample(s, i.uv + float2(cos(t), sin(t)) * r * l.color.xy, level(0));
            // Lights are far brighter than the white they are cut off at, so they count for more. That makes
            // them discs, while a plain wall keeps its colour.
            float3 p = q.rgb / max(q.a, 0.004);
            float high = max(p.r, max(p.g, p.b)), low = min(p.r, min(p.g, p.b));
            float w = q.a * (1 + l.color.z * smoothstep(0.6, 0.95, high) * (0.2 + 0.8 * low / max(high, 0.01)));
            sum += float4(p * w, w);
            part += q.a;
        }
        c = float4(sum.rgb / max(sum.a, 0.0001), 1) * (part / n);
        break; }
    default: {                                 // a filled circle with a soft edge
        float r = length(i.unit - 0.5) * 2;
        c = float4(l.color.rgb, 1) * l.color.a * (1 - smoothstep(0.86, 1.0, r));
        break; }
    }
    if (l.face == 1) c.rgb = touch_up(c.rgb, i.uv, touch, even);
    if (l.face != 0) c.rgb = graded(c.rgb, touch.look);
    if (l.masked != 0) {
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        float m = mask.sample(s, i.uv, level(0)).r;
        // What is behind is taken from a little further out, so the person leaves no glow around them.
        cover *= l.masked == 1 ? smoothstep(0.2, 0.8, m) : 1 - smoothstep(0.02, 0.4, m);
    }
    return c * cover * l.alpha;
}
"""
