fn chooses(a: i32, b: i32) -> f32 {
    var x = 0.0;
    for (var j = 0; j < 3; j += 1) {
        if (j == b || (a == 0 && j == 2)) {
            x += f32(j);
        }
    }
    if (x > 1.0) {
        return x / 2.0;
    } else {
        return x;
    }
}

struct Input {
    @builtin(vertex_index) id: u32,
    @builtin(instance_index) instance: u32,
    @location(2) origin: vec2<i32>,
    @location(0) mask: u32,
}

struct Output {
    @builtin(position) position: vec4<f32>,
    @location(1) @interpolate(flat) offset: vec2<i32>,
    @location(2) @interpolate(flat) mask: u32,
}

struct Settings {
    scale: vec3<f32>,
    entry: i32,
    bias: vec2<i32>,
    epsilon: f32,
    ramp: array<vec4<u32>, 2>,
}

@group(0) @binding(7) var<uniform> params: Settings;
@group(0) @binding(3) var original: texture_2d<f32>;
@group(0) @binding(1) var overlay: texture_2d<f32>;

@vertex
fn vs(i: Input) -> Output {
    var o: Output;
    o.position = vec4<f32>(f32(i.id & 1u) * 2.0 - 1.0, 1.0 - f32(i.id & 2u), 0.0, 1.0);
    o.offset = i.origin + params.bias;
    o.mask = i.mask | i.instance;
    return o;
}

@fragment
fn fs(i: Output) -> @location(0) vec4<f32> {
    let p = vec2<i32>(i.position.xy) + i.offset;
    let texel = textureLoad(original, p, 0);
    let over = textureLoad(overlay, p, 0);
    let k = params.ramp[1].y & ~i.mask;
    let low = -2147483648;
    let integers = vec2<i32>(low, -11) / i.offset;
    let remainder = low % i.offset.y;
    let bits = (i.mask >> (i.mask & 31u)) << 1u;
    let correct = integers.x == low && integers.y == 11 && remainder == 0 && bits == 2u;
    let a = select(0.0, chooses(params.entry, i.offset.x), correct);
    let opacity = select(vec3<f32>(a), params.scale, k > 0u);
    return vec4<f32>((texel.rgb + over.rgb) * opacity + params.epsilon, 1.0);
}
