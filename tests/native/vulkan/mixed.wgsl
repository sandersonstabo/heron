enable dual_source_blending;

@group(0) @binding(2) var source: texture_2d<f32>;
@group(0) @binding(5) var smooth_edges: sampler;

struct Corner {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
}

struct Mixed {
    @location(0) @blend_src(0) color: vec4<f32>,
    @location(0) @blend_src(1) weight: vec4<f32>,
}

@vertex
fn vs(@builtin(vertex_index) corner: u32) -> Corner {
    let uv = vec2<f32>(f32(corner & 1u), f32(corner >> 1u));
    return Corner(vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}

@fragment
fn filtered(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    return textureSampleLevel(source, smooth_edges, uv, 0.0);
}

@fragment
fn weighted(i: Corner) -> Mixed {
    return Mixed(vec4<f32>(0.2, 0.0, 0.0, 1.0), vec4<f32>(1.0, 0.2, 0.0, 1.0));
}
