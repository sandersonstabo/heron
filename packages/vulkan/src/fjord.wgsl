struct Tile {
    @location(0) bounds: vec4<f32>,
    @location(1) layer: u32,
    @builtin(vertex_index) vertex: u32,
}

struct Varying {
    @builtin(position) position: vec4<f32>,
    @location(0) @interpolate(flat) layer: u32,
    @location(1) uv: vec2<f32>,
}

struct Light {
    viewport: vec2<f32>,
    tide: f32,
    sun: vec2<f32>,
    radius: f32,
    warmth: f32,
    boat: f32,
    palette: array<vec4<f32>, 4>,
}

@group(0) @binding(0) var<uniform> light: Light;
@group(0) @binding(1) var grain: texture_2d<f32>;

@vertex
fn vs(i: Tile) -> Varying {
    let corner = vec2<f32>(f32(i.vertex & 1u), f32(i.vertex >> 1u));
    let p = i.bounds.xy + corner * i.bounds.zw;
    return Varying(vec4<f32>(p.x * 2.0 - 1.0, 1.0 - 2.0 * p.y, 0.0, 1.0), i.layer, corner);
}

fn ridge(x: f32, phase: f32) -> f32 {
    let t = x + phase;
    return 0.060 * sin(14.0 * t) + 0.034 * sin(29.0 * t)
        + 0.012 * sin(81.0 * t) + 0.005 * sin(218.0 * t) + 0.002 * sin(477.0 * t);
}

fn sky(p: vec2<f32>, noise: vec4<f32>) -> vec3<f32> {
    let distance = length((p - light.sun) * light.viewport / light.viewport.y);
    let glow = exp(-3.8 * distance);
    let h = clamp(p.y / light.tide, 0.0, 1.0);
    let blue = mix(light.palette[0].rgb, light.palette[1].rgb, smoothstep(0.0, 0.77, h));
    let twilight = mix(blue, light.palette[2].rgb, smoothstep(0.35, 0.90, h));
    let stars = select(0.0, noise.g, noise.r > 0.995) * (1.0 - smoothstep(0.1, 0.6, h));
    var disk = 1.0 - smoothstep(light.radius, light.radius + 0.002, distance);
    if (light.warmth == 0.0) {
        let phase = (p - light.sun) * light.viewport / light.viewport.y + vec2<f32>(0.028, 0.017);
        disk *= smoothstep(light.radius, light.radius + 0.002, length(phase));
    }
    let veil = 0.06 * smoothstep(0.53, 0.65, h) * sin(245.0 * p.y + 1.8 * sin(p.x * 14.0));
    return mix(twilight + glow * mix(vec3<f32>(0.0, 0.125, 0.21), vec3<f32>(0.58, 0.22, 0.0), light.warmth) + stars + veil, light.palette[3].rgb, disk);
}

fn hills(p: vec2<f32>, background: vec3<f32>) -> vec3<f32> {
    var color = background;
    let tint = mix(vec3<f32>(0.24, 0.47, 0.83), vec3<f32>(1.0), light.warmth);
    for (var n = 0; n < 4; n += 1) {
        let level = f32(n);
        let line = light.tide - 0.17 + 0.066 * level + ridge(p.x, level * 1.24) - abs(p.x - light.sun.x) * 0.18;
        let weight = smoothstep(line, line + 0.002, p.y);
        let ink = mix(vec3<f32>(0.67, 0.36, 0.48), vec3<f32>(0.065, 0.103, 0.209), level / 3.0);
        color = mix(color, (ink + (light.tide - p.y) * 0.24) * tint, weight);
    }
    return color;
}

fn boat_shadow(p: vec2<f32>, gust: f32) -> f32 {
    let depth = clamp((p.y - 0.7846) / 0.18, 0.0, 1.0);
    let dx = abs(p.x - light.boat + (gust - 0.5) * (0.016 + depth * 0.05));
    let spread = 0.042 * (1.0 - depth);
    return (1.0 - smoothstep(spread - 0.014, spread, dx)) * (1.0 - depth) * 0.8 * select(0.0, 1.0, depth > 0.0);
}

fn water(p: vec2<f32>, noise: vec4<f32>) -> vec3<f32> {
    let d = max(0.0, (p.y - light.tide) / (1.0 - light.tide));
    let axis = p.x - light.sun.x;
    let shimmer = abs(axis + (noise.g - 0.5) * (0.055 + d * 0.19));
    let ink = mix(vec3<f32>(0.27, 0.36, 0.54), light.palette[0].rgb, sqrt(d));
    let reflection = mix(vec3<f32>(0.036, 0.15, 0.37), vec3<f32>(0.76, 0.20, 0.10), light.warmth);
    let reflected = ink + reflection * exp(-shimmer * 6.0);
    let fire = (1.0 - smoothstep(0.026, 0.088, shimmer)) * smoothstep(0.03 + d, 0.65 + d, noise.r);
    let shadow = boat_shadow(p, noise.r);
    let water_color = mix(reflected + noise.b * 0.055, light.palette[3].rgb, fire);
    return mix(water_color, light.palette[0].rgb, shadow);
}

fn sail(p: vec2<f32>) -> vec4<f32> {
    let mast = 0.011 - abs(p.x - 0.54);
    let left = min(0.50 - p.x, p.x - 0.51 + p.y * 0.55);
    let right = min(p.x - 0.58, 0.54 + p.y * 0.44 - p.x);
    let canvas = max(min(left, 0.81 - p.y), min(right, 0.85 - p.y));
    let hull = min(min(p.y - 0.88, 0.98 - p.y), 0.50 - abs(p.x - 0.50) - (p.y - 0.88));
    let alpha = smoothstep(-0.006, 0.006, max(max(mast, canvas), hull));
    let edge = smoothstep(0.0, 0.006, right) * (1.0 - smoothstep(0.002, 0.021, right));
    let rim = select(0.0, edge, right > 0.0 && p.x > 0.58 + p.y * 0.2 && p.y < 0.85);
    let sails = mix(vec3<f32>(0.036, 0.073, 0.153), vec3<f32>(0.99, 0.66, 0.39), rim);
    return vec4<f32>(sails * alpha, alpha);
}

@fragment
fn fs(i: Varying) -> @location(0) vec4<f32> {
    if i.layer == 2u {
        return sail(i.uv);
    }
    let p = i.position.xy / light.viewport;
    let row = floor(i.position.y);
    let wave = sin(row * 13.42);
    let stretched = select(1.0, 10.0 + 5.0 * wave, i.layer == 1u);
    let texel = floor(vec2<f32>((i.position.x + wave * 2123.0) / stretched, row));
    let noise = textureLoad(grain, vec2<i32>(texel) & vec2<i32>(255), 0);
    if i.layer == 1u {
        return vec4<f32>(water(p, noise), 1.0);
    }
    let tone = hills(p, sky(p, noise)) + (noise.a - 0.5) * 0.036;
    return vec4<f32>(tone, 1.0);
}
