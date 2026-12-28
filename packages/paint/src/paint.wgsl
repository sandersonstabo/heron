struct Canvas {
    size: vec2<f32>,
}

@group(0) @binding(0) var<uniform> canvas: Canvas;

struct Basic {
    @location(0) bounds: vec4<f32>,
    @location(1) clip: vec4<f32>,
    @location(2) shape: vec4<f32>,
    @location(3) color: vec4<f32>,
    @location(4) detail: vec4<f32>,
    @builtin(vertex_index) corner: u32,
}

struct Gradient {
    @location(0) bounds: vec4<f32>,
    @location(1) clip: vec4<f32>,
    @location(2) shape: vec4<f32>,
    @location(3) color: vec4<f32>,
    @location(4) detail: vec4<f32>,
    @location(5) end_color: vec4<f32>,
    @location(6) axis: vec4<f32>,
    @location(7) stops: vec2<f32>,
    @builtin(vertex_index) corner: u32,
}

struct Surface {
    @builtin(position) position: vec4<f32>,
    @location(0) @interpolate(flat) bounds: vec4<f32>,
    @location(1) @interpolate(flat) clip: vec4<f32>,
    @location(2) @interpolate(flat) shape: vec4<f32>,
    @location(3) @interpolate(flat) start: vec4<f32>,
    @location(4) @interpolate(flat) border: vec4<f32>,
    @location(5) @interpolate(flat) end: vec4<f32>,
    @location(6) @interpolate(flat) axis: vec4<f32>,
    @location(7) @interpolate(flat) stops: vec2<f32>,
}

fn lab(color: vec4<f32>) -> vec4<f32> {
    let angle = color.z * 0.01745329252;
    return vec4<f32>(color.x, color.y * cos(angle), color.y * sin(angle), color.a);
}

fn srgb(linear: vec3<f32>) -> vec3<f32> {
    let v = clamp(linear, vec3<f32>(0.0), vec3<f32>(1.0));
    let bright = 1.055 * pow(v, vec3<f32>(1.0 / 2.4)) - 0.055;
    return select(bright, v * 12.92, v <= vec3<f32>(0.0031308));
}

fn pigment(c: vec4<f32>) -> vec4<f32> {
    let v = vec3<f32>(
        c.x + 0.3963377774 * c.y + 0.2158037573 * c.z,
        c.x - 0.1055613458 * c.y - 0.0638541728 * c.z,
        c.x - 0.0894841775 * c.y - 1.2914855480 * c.z);
    let p = v * v * v;
    let linear = vec3<f32>(
        dot(p, vec3<f32>(4.0767416621, -3.3077115913, 0.2309699292)),
        dot(p, vec3<f32>(-1.2684380046, 2.6097574011, -0.3413193965)),
        dot(p, vec3<f32>(-0.0041960863, -0.7034186147, 1.7076147010)));
    return vec4<f32>(srgb(linear) * c.a, c.a);
}

fn surface(i: Gradient) -> Surface {
    let gradient = i.shape.w == 1.0;
    let shadow = i.shape.w >= 2.0;
    let axis = select(i.axis, i.detail, shadow);
    let reach = select(0.0, 3.0 * axis.z + max(axis.w, 0.0), shadow);
    let origin = i.bounds.xy + select(vec2<f32>(0.0), axis.xy, shadow);
    let lo = floor(max(origin - reach, i.clip.xy) - 1.0);
    let hi = ceil(min(origin + i.bounds.zw + reach, i.clip.xy + i.clip.zw) + 1.0);
    let corner = vec2<f32>(f32(i.corner & 1u), f32(i.corner >> 1u));
    let p = mix(lo, max(hi, lo), corner) / canvas.size;
    let position = vec4<f32>(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
    let a = lab(i.color);
    let start = select(pigment(a), a, gradient);
    return Surface(position, i.bounds, i.clip, i.shape, start, pigment(lab(select(i.detail, vec4<f32>(0.0), shadow))), lab(i.end_color), axis, i.stops);
}

@vertex
fn vs(i: Basic) -> Surface {
    let zero = vec4<f32>(0.0);
    return surface(Gradient(i.bounds, i.clip, i.shape, i.color, i.detail, zero, zero, vec2<f32>(0.0), i.corner));
}

@vertex
fn varied(i: Gradient) -> Surface {
    return surface(i);
}

fn box_offset(pixel: vec2<f32>, rect: vec4<f32>) -> vec2<f32> {
    let half_size = 0.5 * rect.zw;
    return abs(pixel - (rect.xy + half_size)) - half_size;
}

fn distance_to_edge(offset: vec2<f32>, radius: f32) -> f32 {
    if (radius == 0.0) {
        return max(offset.x, offset.y);
    }
    let corner = offset + radius;
    return min(max(corner.x, corner.y), 0.0) + length(max(corner, vec2<f32>(0.0))) - radius;
}

fn coverage(distance: f32) -> f32 {
    return clamp(0.5 - distance, 0.0, 1.0);
}

fn gradient(i: Surface, pixel: vec2<f32>) -> vec4<f32> {
    let axis = i.axis.zw - i.axis.xy;
    let d = dot(axis, axis);
    let u = dot(pixel - i.axis.xy, axis) / select(1.0, d, d > 0.0);
    let span = i.stops.y - i.stops.x;
    var t = select(0.0, 1.0, u >= i.stops.y);
    if (span > 0.0) {
        t = clamp((u - i.stops.x) / span, 0.0, 1.0);
    }
    return pigment(i.start + (i.end - i.start) * t);
}

fn border_mix(q: vec2<f32>, radius: f32, width: f32, outer: f32) -> f32 {
    if (width == 0.0) {
        return 0.0;
    }
    let straight = max(q.x, q.y) + width;
    if (min(q.x, q.y) + radius <= 0.0) {
        return coverage(-straight);
    }
    if (straight > 0.0) {
        return 1.0;
    }
    return coverage(-(outer + width));
}

fn panel(i: Surface, p: vec2<f32>) -> vec4<f32> {
    let q = box_offset(p, i.bounds);
    let edge = distance_to_edge(q, i.shape.x);
    var fill = i.start;
    if (i.shape.w == 1.0) {
        fill = gradient(i, p);
    }
    let stroke = i.border + fill * (1.0 - i.border.a);
    return (fill + (stroke - fill) * border_mix(q, i.shape.x, i.shape.y, edge)) * coverage(edge);
}

fn integral(x: f32, half_width: f32) -> f32 {
    let a = vec2<f32>(x + half_width, x - half_width) * 0.70710678119;
    let t = 1.0 / (1.0 + 0.3275911 * abs(a));
    let polynomial = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    let erf = (1.0 - polynomial * exp(-a * a)) * select(vec2<f32>(1.0), vec2<f32>(-1.0), a < vec2<f32>(0.0));
    return 0.5 * (erf.x - erf.y);
}

fn slice_at(p: vec2<f32>, straight: vec2<f32>, radius: f32, y: f32) -> f32 {
    let dy = y - straight.y;
    let width = straight.x + sqrt(max(0.0, radius * radius - dy * dy));
    let v = y - p.y;
    return integral(p.x, width) * exp(-0.5 * v * v);
}

fn cap(p: vec2<f32>, straight: vec2<f32>, radius: f32) -> f32 {
    let low = max(straight.y, p.y - 5.5);
    let high = min(straight.y + radius, p.y + 5.5);
    if (low >= high) {
        return 0.0;
    }
    let spacing = (high - low) / 8.0;
    var total = 0.0;
    for (var k = 0; k < 8; k += 1) {
        let y = low + (f32(k) + 0.5) * spacing;
        let shift = 0.28867513459 * spacing;
        total += slice_at(p, straight, radius, y - shift) + slice_at(p, straight, radius, y + shift);
    }
    return total * (0.1994711402 * spacing);
}

fn gaussian(d: vec2<f32>, size: vec2<f32>, r: f32) -> f32 {
    let q = d - size;
    if (r == 0.0 || min(q.x, q.y) < -r - 5.5) {
        return integral(d.x, size.x) * integral(d.y, size.y);
    }
    if (distance_to_edge(q, r) < -5.5) {
        return 1.0;
    }
    let swap = q.y > q.x;
    let p = select(d, d.yx, swap);
    let half_size = select(size, size.yx, swap);
    let straight = half_size - r;
    let middle = integral(p.x, half_size.x) * integral(p.y, straight.y);
    return clamp(middle + cap(p, straight, r) + cap(vec2<f32>(p.x, -p.y), straight, r), 0.0, 1.0);
}

fn shadow(i: Surface, p: vec2<f32>) -> vec4<f32> {
    let sigma = i.axis.z;
    let spread = i.axis.w;
    let size = max(i.bounds.zw * 0.5 + spread, vec2<f32>(0.0));
    let center = i.bounds.xy + i.bounds.zw * 0.5 + i.axis.xy;
    let d = abs(p - center);
    let r = clamp(i.shape.x + spread, 0.0, min(size.x, size.y));
    var a = 0.0;
    if (sigma < 0.05) {
        a = coverage(distance_to_edge(d - size, r));
    } else {
        a = gaussian(d / sigma, size / sigma, r / sigma);
    }
    if (i.shape.w == 3.0) {
        a *= 1.0 - coverage(distance_to_edge(box_offset(p, i.bounds), i.shape.x));
    }
    return i.start * a;
}

@fragment
fn fs(i: Surface) -> @location(0) vec4<f32> {
    let p = i.position.xy;
    let clip = box_offset(p, i.clip);
    let opacity = coverage(max(clip.x, clip.y)) * i.shape.z;
    if (i.shape.w >= 2.0) {
        return shadow(i, p) * opacity;
    }
    return panel(i, p) * opacity;
}
