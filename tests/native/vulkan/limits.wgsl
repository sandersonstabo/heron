struct Input {
    @builtin(vertex_index) corner: u32,
    @builtin(instance_index) row: u32,
    @location(0) values: vec4<f32>,
}

struct End {
    last: vec4<f32>,
}

@group(0) @binding(0) var<uniform> tail: End;

struct Output {
    @builtin(position) position: vec4<f32>,
    @location(0) @interpolate(flat) values: vec4<f32>,
}

@vertex
fn vs(i: Input) -> Output {
    let x = f32(i.corner & 1u);
    let y = f32(i.row + (i.corner >> 1u)) / 4.0;
    return Output(vec4<f32>(2.0 * x - 1.0, 1.0 - y * 2.0, 0.0, 1.0), select(i.values, tail.last, i.row == 3u));
}

fn lane(v: vec4<u32>, k: i32) -> u32 {
    if (k < 2) {
        return select(v.x, v.y, k == 1);
    }
    return select(v.z, v.w, k == 3);
}

fn word(v: vec4<f32>, k: i32, op: i32) -> u32 {
    let a = select(v.x, v.y, k == 1);
    let b = select(v.z, v.w, k == 3);
    let x = select(a, b, k >= 2);
    if (op == 0) {
        return u32(i32(x));
    }
    if (op == 1) {
        return u32(x);
    }
    if (op == 2) {
        return lane(vec4<u32>(vec4<i32>(v)), k);
    }
    return lane(vec4<u32>(v), k);
}

@fragment
fn fs(i: Output) -> @location(0) vec4<f32> {
    let p = vec2<i32>(i.position.xy);
    let bits = word(i.values, p.x / 2, p.y % 4);
    let pair = bits >> (u32(p.x & 1) * 16u);
    return vec4<f32>(f32(pair & 255u) / 255.0, f32((pair >> 8u) & 255u) / 255.0, 0.0, 1.0);
}
