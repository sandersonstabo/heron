use aqua_core::{Oklch, geometry::Rect};
use aqua_gpu_ref::{
    raster::{Layer, draw_quad, to_rgba8},
    shadow::draw_shadow,
};
use aqua_graph::{Gradient, GradientStop, Linear2, QuadInstance, ShadowCast, ShadowInstance};
use std::io::{self, Read, Write};

fn rect(v: &[f32]) -> Rect {
    Rect {
        x: v[0],
        y: v[1],
        w: v[2],
        h: v[3],
    }
}

fn color(v: &[f32]) -> Oklch {
    Oklch::oklch(v[0], v[1], v[2], v[3])
}

fn main() {
    let mut bytes = vec![];
    io::stdin().read_to_end(&mut bytes).unwrap();
    let v = bytes
        .chunks_exact(4)
        .map(|b| f32::from_le_bytes(b.try_into().unwrap()))
        .collect::<Vec<_>>();
    let count = v[4].to_bits() as usize;
    let (width, height) = (v[5] as usize, v[6] as usize);
    let stride = (v.len() - 9) / count;
    assert!(matches!(stride, 20 | 30));
    assert_eq!(v.len(), 9 + count * stride);
    let mut layer = Layer::filled(width, height, v[0..4].try_into().unwrap());
    for row in v[9..].chunks_exact(stride) {
        let bounds = rect(&row[0..4]);
        let clip = Some(rect(&row[4..8]));
        let radius = row[8];
        let opacity = row[10];
        let fill = color(&row[12..16]);
        match row[11] as i32 {
            kind @ (0 | 1) => {
                let gradient = (kind == 1).then(|| Gradient {
                    start: [row[24], row[25]],
                    end: [row[26], row[27]],
                    stops: [
                        GradientStop {
                            offset: row[28],
                            color: fill,
                        },
                        GradientStop {
                            offset: row[29],
                            color: color(&row[20..24]),
                        },
                    ],
                });
                draw_quad(
                    &mut layer,
                    &QuadInstance {
                        bounds,
                        radius,
                        border_width: row[9],
                        fill,
                        border_color: color(&row[16..20]),
                        clip,
                        gradient,
                        opacity,
                        linear: Linear2::IDENTITY,
                    },
                );
            }
            kind @ (2 | 3) => draw_shadow(
                &mut layer,
                &ShadowInstance {
                    bounds,
                    radius,
                    offset: [row[16], row[17]],
                    sigma: row[18],
                    spread: row[19],
                    color: fill,
                    clip,
                    opacity,
                    cast: if kind == 2 {
                        ShadowCast::Whole
                    } else {
                        ShadowCast::Outside
                    },
                },
            ),
            bad => panic!("unexpected primitive {bad}"),
        }
    }
    io::stdout().write_all(&to_rgba8(&layer)).unwrap();
}
