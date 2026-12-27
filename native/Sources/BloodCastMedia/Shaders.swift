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

fragment float4 paint(Point i [[stage_in]], constant Layer &l [[buffer(0)]], texture2d<float> a [[texture(0)]], texture2d<float> b [[texture(1)]]) {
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
    default: {                                 // a filled circle with a soft edge
        float r = length(i.unit - 0.5) * 2;
        c = float4(l.color.rgb, 1) * l.color.a * (1 - smoothstep(0.86, 1.0, r));
        break; }
    }
    return c * cover * l.alpha;
}
"""
