struct Canvas {
    size: vec2<f32>,
}

@group(0) @binding(0) var<uniform> canvas: Canvas;
@group(0) @binding(1) var page: texture_2d<f32>;

struct Print {
    @location(0) bounds: vec4<f32>,
    @location(1) source: vec2<f32>,
    @location(2) clip: vec4<f32>,
    @location(3) tint: vec4<f32>,
    @builtin(vertex_index) corner: u32,
}

struct Ink {
    @builtin(position) position: vec4<f32>,
    @location(0) @interpolate(flat) offset: vec2<f32>,
    @location(1) @interpolate(flat) clip: vec4<f32>,
    @location(2) @interpolate(flat) color: vec4<f32>,
}

@vertex
fn vs(i: Print) -> Ink {
    let corner = vec2<f32>(f32(i.corner & 1u), f32(i.corner >> 1u));
    let p = (i.bounds.xy + i.bounds.zw * corner) / canvas.size;
    let position = vec4<f32>(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
    return Ink(position, i.source - i.bounds.xy, i.clip, i.tint);
}

@fragment
fn fs(i: Ink) -> @location(0) vec4<f32> {
    let p = i.position.xy;
    let texel = vec2<i32>(p + i.offset);
    let alpha = textureLoad(page, texel, 0).r;
    let lo = max(p - vec2<f32>(0.5), i.clip.xy);
    let hi = min(p + vec2<f32>(0.5), i.clip.zw);
    let span = max(hi - lo, vec2<f32>(0.0));
    return i.color * (alpha * span.x * span.y);
}
