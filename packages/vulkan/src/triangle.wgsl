struct Point {
    @location(0) position: vec2<f32>,
    @location(1) ink: vec3<f32>,
}

struct Varying {
    @builtin(position) position: vec4<f32>,
    @location(0) ink: vec3<f32>,
}

@vertex
fn vs(p: Point) -> Varying {
    return Varying(vec4<f32>(p.position, 0.0, 1.0), p.ink);
}

@fragment
fn fs(i: Varying) -> @location(0) vec4<f32> {
    return vec4<f32>(i.ink, 1.0);
}
