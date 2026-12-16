//! Lightweight layout pass shared by the native core and the offline editor.
//! Only frame geometry crosses the boundary. Photos and binding data stay put.
use crate::height;
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Debug, Clone)]
pub struct Item {
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    #[serde(default)]
    pub rotation: f64,
    /// Members of an Auto Layout or component move as a single rigid frame.
    #[serde(default)]
    pub cluster: u16,
}

#[derive(Serialize, Debug, Clone, Copy)]
pub struct Placement {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub scale: f64,
}

#[derive(Deserialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Method {
    Adapt,
    Fit,
}

impl Item {
    fn bounds(&self) -> [f64; 4] {
        let (sin, cos) = self.rotation.to_radians().sin_cos();
        let w = self.w * cos.abs() + self.h * sin.abs();
        let h = self.w * sin.abs() + self.h * cos.abs();
        let x = self.x + (self.w - w) / 2.;
        let y = self.y + (self.h - h) / 2.;
        [x, y, x + w, y + h]
    }
}

/// All supported formats are 1080 px wide. In Adapt, vertical centres keep
/// their relative locations. A circle, picture or component never stretches.
/// Fit applies a single centred transform, including the margins between items.
pub fn plan(
    from: &str,
    to: &str,
    method: Method,
    items: &[Item],
) -> Result<Vec<Placement>, String> {
    let old = f64::from(height(from));
    let new = f64::from(height(to));
    if old == 0. || new == 0. || items.len() > 100 {
        return Err("Choose a supported format with at most 100 layers.".into());
    }
    for item in items {
        if ![item.x, item.y, item.w, item.h]
            .iter()
            .all(|v| v.is_finite() && v.abs() <= 8192.)
            || item.w < 1.
            || item.h < 1.
            || !item.rotation.is_finite()
            || item.rotation.abs() > 36000.
        {
            return Err("Check the position and size of the selected artwork.".into());
        }
    }
    let ratio = new / old;
    let uniform = ratio.min(1.);
    Ok(items
        .iter()
        .map(|l| {
            let mut out = Placement {
                x: l.x,
                y: l.y,
                w: l.w,
                h: l.h,
                scale: 1.,
            };
            if from == to {
                return out;
            }
            if method == Method::Fit {
                out.scale = uniform;
                out.x = 540. + (l.x - 540.) * uniform;
                out.y = new / 2. + (l.y - old / 2.) * uniform;
                out.w = (l.w * uniform).max(1.);
                out.h = (l.h * uniform).max(1.);
                return out;
            }
            let mut rect = l.bounds();
            if l.cluster != 0 {
                for other in items.iter().filter(|a| a.cluster == l.cluster) {
                    let [x, y, r, b] = other.bounds();
                    rect = [
                        rect[0].min(x),
                        rect[1].min(y),
                        rect[2].max(r),
                        rect[3].max(b),
                    ];
                }
            }
            let [left, top, right, bottom] = rect;
            let cx = (left + right) / 2.;
            let cy = (top + bottom) / 2.;
            if l.cluster == 0 && l.rotation == 0. {
                match l.kind.as_str() {
                    "text" | "button" | "rect" => {
                        // Keep full-width rules, backgrounds and text columns.
                        out.y = l.y * ratio;
                        out.h = (l.h * ratio).max(1.);
                        out.scale = ratio.min(1.22);
                        return out;
                    }
                    "checks" => {
                        out.h = (l.h * uniform).max(1.);
                        out.y = if (bottom - old).abs() < 1. {
                            new - out.h
                        } else {
                            cy * ratio - out.h / 2.
                        };
                        return out;
                    }
                    _ => {}
                }
            }
            // Allow illustrations to grow into extra height if the horizontal
            // edges have room. Keep intentional bleed on artwork outside the page.
            let room = (2. * cx.min(1080. - cx) / (right - left)).max(1.);
            let scale = if l.cluster == 0 {
                ratio.min(room).min(1.3)
            } else {
                uniform
            };
            out.scale = scale;
            out.x = cx + (l.x - cx) * scale;
            out.y = cy * ratio + (l.y - cy) * scale;
            out.w = (l.w * scale).max(1.);
            out.h = (l.h * scale).max(1.);
            out
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(kind: &str, x: f64, y: f64, w: f64, h: f64) -> Item {
        Item {
            kind: kind.into(),
            x,
            y,
            w,
            h,
            rotation: 0.,
            cluster: 0,
        }
    }
    #[test]
    fn art_stays_round_and_footer_stays_flush() {
        let layers = [
            item("ellipse", 10., 350., 300., 300.),
            item("checks", 0., 1026., 1080., 54.),
        ];
        let p = plan("square", "story", Method::Adapt, &layers).unwrap();
        assert_eq!(p[0].w, p[0].h);
        assert!(p[0].x >= 0.);
        assert_eq!(p[1].y + p[1].h, 1920.);
        assert_eq!(p[1].w, 1080.);
    }
    #[test]
    fn groups_keep_spacing_and_aspect_ratio() {
        let mut group = [
            item("rect", 180., 200., 400., 200.),
            item("image", 180., 440., 200., 200.),
        ];
        for l in &mut group {
            l.cluster = 1;
        }
        let p = plan("story", "square", Method::Adapt, &group).unwrap();
        assert_eq!(p[0].x, p[1].x);
        assert_eq!(p[1].y - p[0].y - p[0].h, 40. * p[0].scale);
        assert_eq!(p[0].w, 2. * p[0].h);
    }
    #[test]
    fn fit_remains_centred_and_rejects_invalid_inputs() {
        let layers = [item("text", 0., 0., 1080., 1920.)];
        let p = plan("story", "square", Method::Fit, &layers).unwrap()[0];
        assert_eq!(p.x + p.w / 2., 540.);
        assert_eq!(p.h, 1080.);
        assert!(plan("unknown", "portrait", Method::Fit, &layers).is_err());
        assert!(plan(
            "square",
            "portrait",
            Method::Fit,
            &vec![layers[0].clone(); 101]
        )
        .is_err());
        assert!(plan(
            "square",
            "portrait",
            Method::Adapt,
            &[item("rect", 0., 0., 0., 20.)]
        )
        .is_err());
    }
}
