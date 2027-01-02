struct Table {
    rows: array<vec4<f32>, 3>,
    shift: i32,
}

@group(0) @binding(0) var<uniform> table: Table;

@vertex
fn unused(@builtin(vertex_index) corner: u32) -> @builtin(position) vec4<f32> {
    return vec4<f32>(f32(corner));
}

@vertex
fn vs(@builtin(vertex_index) corner: u32) -> @builtin(position) vec4<f32> {
    if (corner > 1u) {
        return vec4<f32>(f32(corner & 1u) * 2.0 - 1.0, -1.0, 0.0, 1.0);
    }
    return vec4<f32>(f32(corner) * 2.0 - 1.0, 1.0, 0.0, 1.0);
}

fn until_twelve(first: i32) -> i32 {
    var sum = 0;
    for (var j = first; j < first + 5; j += 1) {
        if sum > 12 {
            break;
        }
        sum += j;
    }
    return sum;
}

fn pairs(limit: u32) -> u32 {
    var found = 0u;
    for (var a = 0u; a < limit; a += 1u) {
        for (var b = 0u; b < limit; b += 1u) {
            if b > a {
                break;
            }
            found += 1u;
        }
    }
    return found;
}

fn assigned(x: i32) -> f32 {
    var v = vec4<f32>(0.0);
    for (var row = 0; row < 4; row += 1) {
        v[row] = f32(row * x);
    }
    v[x % 4] += 100.0;
    return dot(v, vec4<f32>(1.0, 2.0, 4.0, 8.0));
}

fn answer(x: i32, line: i32) -> u32 {
    if line == 0 {
        let k = u32(x + table.shift);
        return u32(table.rows[k >> 2u][k & 3u]);
    }
    if line == 1 {
        return u32(until_twelve(x));
    }
    if line == 2 {
        return bitcast<u32>(f32(x) * -1.5) >> 16u;
    }
    if line == 3 {
        return u32(assigned(x));
    }
    if line == 4 {
        let above = vec2<i32>(x) > vec2<i32>(2, 4);
        return select(0u, 1u, all(above)) + select(0u, 2u, any(above));
    }
    if line == 5 {
        return u32(table.rows[x - 4][2]);
    }
    return pairs(u32(x));
}

@fragment
fn fs(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
    let n = answer(i32(position.x), i32(position.y));
    return vec4<f32>(f32(n & 255u), f32((n >> 8u) & 255u), f32(n >> 16u), 255.0) / 255.0;
}
