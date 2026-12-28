struct Input {
    @builtin(vertex_index) corner: u32,
    @builtin(instance_index) row: u32,
    @location(0) values: vec4<f32>,
}

struct End {
    last: vec4<f32>,
    arithmetic: u32,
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

fn edges(k: i32, line: i32) -> u32 {
    let group = line / 4;
    let op = line % 4;
    let low = 3 - group;
    let high = group - 1;
    if (op == 0) {
        let divisors = vec4<i32>(group - 2, group + 2, 0, -3);
        let remainders = vec4<i32>(-23, -17, 8, 25) % divisors;
        return lane(vec4<u32>(remainders), k);
    }
    if (op == 1) {
        let t = smoothstep(f32(low), f32(high), f32(k));
        return u32(t * 64.0);
    }
    if (op == 2) {
        let a = clamp(k, low, high) + 1;
        let b = clamp(u32(k + 1), u32(low + 1), u32(high + 1));
        let c = clamp(f32(k), f32(low), f32(high)) + 1.0;
        return u32(a) + (b << 8u) + (u32(c) << 16u);
    }
    let x = f32(k - 1);
    let raised = pow(x, f32(group));
    return u32(raised * 16.0) + u32(sqrt(x) * 16.0);
}

@fragment
fn fs(i: Output) -> @location(0) vec4<f32> {
    let p = vec2<i32>(i.position.xy);
    var bits = word(i.values, p.x / 2, p.y % 4);
    if (tail.arithmetic == 1u) {
        bits = edges(p.x / 2, p.y);
    }
    let pair = bits >> (u32(p.x & 1) * 16u);
    return vec4<f32>(f32(pair & 255u) / 255.0, f32((pair >> 8u) & 255u) / 255.0, 0.0, 1.0);
}
