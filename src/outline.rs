//! Outlined Latin text keeps native and browser layout independent of platform fonts.
use super::Layer;
use std::{
    cell::RefCell,
    collections::{HashMap, VecDeque},
    fmt::Write,
    rc::Rc,
};
use ttf_parser::{Face, OutlineBuilder, Tag};
struct Path(String);
impl OutlineBuilder for Path {
    fn move_to(&mut self, x: f32, y: f32) {
        write!(self.0, "M{x} {y}").unwrap()
    }
    fn line_to(&mut self, x: f32, y: f32) {
        write!(self.0, "L{x} {y}").unwrap()
    }
    fn quad_to(&mut self, x: f32, y: f32, u: f32, v: f32) {
        write!(self.0, "Q{x} {y} {u} {v}").unwrap()
    }
    fn curve_to(&mut self, x: f32, y: f32, u: f32, v: f32, a: f32, b: f32) {
        write!(self.0, "C{x} {y} {u} {v} {a} {b}").unwrap()
    }
    fn close(&mut self) {
        self.0.push('Z')
    }
}
// Each rendering thread (or Wasm instance) retains at most 1.5 MiB of path
// text. Only unscaled font geometry is cached. All synthetic styling and
// layout adjustments operate on copies of the metrics for the current layer.
const MAX_FACES: usize = 12;
const MAX_GLYPHS: usize = 256;
const MAX_PATH_BYTES: usize = 128 * 1024;

struct Font {
    data: &'static [u8],
    axis: u16,
    face: Box<Face<'static>>,
    glyphs: HashMap<char, Glyph>,
    path_bytes: usize,
}
thread_local! {
    static FONTS: RefCell<VecDeque<Font>> = const { RefCell::new(VecDeque::new()) };
}

impl Font {
    fn glyph(&mut self, ch: char) -> Result<Glyph, String> {
        if let Some(g) = self.glyphs.get(&ch) {
            return Ok(g.clone());
        }
        let g = glyph(&self.face, ch)?;
        if g.path.len() <= MAX_PATH_BYTES {
            if self.glyphs.len() >= MAX_GLYPHS || self.path_bytes + g.path.len() > MAX_PATH_BYTES {
                self.glyphs.clear();
                self.path_bytes = 0;
            }
            self.path_bytes += g.path.len();
            self.glyphs.insert(ch, g.clone());
        }
        Ok(g)
    }
}

// Hinted family defaults match the original café campaign. The fixed-weight
// display faces get measured synthetic slant/stroke only when requested.
fn font<'a>(layer: &Layer, fonts: &'a mut VecDeque<Font>) -> Result<&'a mut Font, String> {
    let (data, default, low, high): (&'static [u8], u16, u16, u16) =
        match (layer.font.as_str(), layer.italic) {
            ("poster", _) => (include_bytes!("../fonts/LilitaOne.ttf"), 0, 0, 0),
            ("condensed", _) => (include_bytes!("../fonts/Anton.ttf"), 0, 0, 0),
            ("serif", false) => (
                include_bytes!("../fonts/PlayfairDisplay.ttf"),
                650,
                400,
                900,
            ),
            ("serif", true) => (
                include_bytes!("../fonts/PlayfairDisplay-Italic.ttf"),
                650,
                400,
                900,
            ),
            ("mono", false) => (include_bytes!("../fonts/JetBrainsMono.ttf"), 500, 100, 800),
            ("mono", true) => (
                include_bytes!("../fonts/JetBrainsMono-Italic.ttf"),
                500,
                100,
                800,
            ),
            ("sans", false) => (include_bytes!("../fonts/DMSans.ttf"), 850, 100, 1000),
            ("sans", true) => (include_bytes!("../fonts/DMSans-Italic.ttf"), 850, 100, 1000),
            _ => return Err("Choose a bundled typeface.".into()),
        };
    let axis = if layer.weight == 0 {
        default
    } else {
        layer.weight.clamp(low, high)
    };
    // Bundled bytes have a static address. The weight axis is the only
    // additional setting that can affect their outlines.
    if let Some(i) = fonts
        .iter()
        .position(|f| std::ptr::eq(f.data, data) && f.axis == axis)
    {
        if i != 0 {
            let recent = fonts.remove(i).unwrap();
            fonts.push_front(recent);
        }
    } else {
        let mut face = Box::new(Face::parse(data, 0).map_err(|_| "Invalid bundled font.")?);
        if axis != 0 {
            face.set_variation(Tag::from_bytes(b"wght"), axis as f32);
        }
        if fonts.len() >= MAX_FACES {
            fonts.pop_back();
        }
        fonts.push_front(Font {
            data,
            axis,
            face,
            glyphs: HashMap::new(),
            path_bytes: 0,
        });
    }
    Ok(fonts.front_mut().unwrap())
}

#[derive(Clone)]
struct Glyph {
    w: f32,
    path: Rc<str>,
    top: f32,
    bottom: f32,
    l: f32,
    r: f32,
}
fn glyph(face: &Face, ch: char) -> Result<Glyph, String> {
    let id = face
        .glyph_index(ch)
        .ok_or_else(|| format!("Unsupported character “{ch}”. Try a different font."))?;
    let mut path = Path(String::new());
    let bb = face.outline_glyph(id, &mut path);
    let w = face.glyph_hor_advance(id).unwrap_or(0) as f32;
    Ok(Glyph {
        w,
        path: path.0.into(),
        top: bb.map_or(0., |b| b.y_max as f32),
        bottom: bb.map_or(0., |b| b.y_min as f32),
        l: bb.map_or(0., |b| b.x_min as f32),
        r: bb.map_or(w, |b| b.x_max as f32),
    })
}
/// Layout and rendering use exactly the same advances. Negative tracking
/// cannot push the pen backwards even when a long title needs shrinking.
fn advance(g: &Glyph, tracking: f32) -> f32 {
    (g.w + tracking).max(g.w * 0.18)
}

fn width(line: &[Glyph], tracking: f32) -> (f32, f32) {
    let mut pen = 0f32;
    let (mut lo, mut hi) = (0f32, 0f32);
    for g in line {
        lo = lo.min(pen + g.l);
        hi = hi.max(pen + g.r);
        pen += advance(g, tracking);
    }
    (lo, hi - lo)
}

fn wrap<'a>(paragraphs: &'a [Vec<Glyph>], limit: f32, tracking: f32) -> Option<Vec<&'a [Glyph]>> {
    let mut rows = vec![];
    for gs in paragraphs {
        if gs.is_empty() {
            rows.push(&gs[..]); // a deliberate blank line
            continue;
        }
        let mut start = 0;
        while start < gs.len() {
            let mut end = start;
            let mut last = None;
            let mut adv = 0.;
            while end < gs.len() {
                if gs[end].path.is_empty() {
                    last = Some(end)
                }
                if adv + gs[end].r > limit {
                    break;
                }
                adv += advance(&gs[end], tracking);
                end += 1;
            }
            if end < gs.len() {
                end = last?
            }
            if end <= start {
                return None;
            }
            rows.push(&gs[start..end]);
            start = end + 1;
        }
    }
    Some(rows)
}

pub fn typeset(svg: &mut String, l: &Layer, fill: &str, button: bool) -> Result<bool, String> {
    if l.text.trim().is_empty() {
        return Ok(false);
    }
    FONTS.with_borrow_mut(|fonts| layout(svg, l, fill, button, font(l, fonts)?))
}

fn layout(
    svg: &mut String,
    l: &Layer,
    fill: &str,
    button: bool,
    f: &mut Font,
) -> Result<bool, String> {
    let units = f.face.units_per_em() as f32;
    let fixed = matches!(l.font.as_str(), "poster" | "condensed");
    let slant = if fixed && l.italic { 0.18f32 } else { 0. };
    let stroke = if fixed && l.weight > 600 {
        units * (l.weight - 600) as f32 * 0.00009
    } else {
        0.
    };
    let mut paragraphs = vec![];
    for paragraph in l.text.split('\n') {
        let line = paragraph.split_whitespace().collect::<Vec<_>>().join(" ");
        let mut glyphs = Vec::new();
        for ch in line.chars() {
            let mut g = f.glyph(ch)?;
            if !g.path.is_empty() {
                g.l += slant * g.bottom - stroke / 2.;
                g.r += slant * g.top + stroke / 2.;
                g.top += stroke / 2.;
                g.bottom -= stroke / 2.;
            }
            glyphs.push(g)
        }
        paragraphs.push(glyphs);
    }
    let max_width = l.w * if button { 0.82 } else { 0.995 };
    let max_height = l.h * if button { 0.74 } else { 0.995 };
    let top = paragraphs
        .iter()
        .flatten()
        .map(|g| g.top)
        .fold(0f32, f32::max);
    let mut bottom = paragraphs
        .iter()
        .flatten()
        .map(|g| g.bottom)
        .fold(0f32, f32::min);
    let underline_y = (bottom - units * 0.04).min(-units * 0.1);
    let thickness = units * 0.045;
    if l.underline {
        bottom = underline_y - thickness
    }
    let pitch = if l.leading > 0. {
        units * l.leading
    } else {
        (units * 0.96).max(top - bottom + units * 0.045)
    };
    let try_fit = |px: f32| {
        let scale = px / units;
        let tracking = l.tracking / scale;
        let rows = wrap(&paragraphs, max_width / scale, tracking)?;
        if rows.len() > if button || l.id == "price" { 1 } else { 32 } {
            return None;
        }
        let height = (rows.len() - 1) as f32 * pitch + top - bottom;
        if height * scale > max_height
            || rows
                .iter()
                .any(|r| width(r, tracking).1 * scale > max_width)
        {
            return None;
        }
        Some((rows, height))
    };
    let mut lo = 0.01;
    let mut hi = l.px.max(1.);
    for _ in 0..14 {
        let mid = (lo + hi) / 2.;
        if try_fit(mid).is_some() {
            lo = mid
        } else {
            hi = mid
        }
    }
    let Some((rows, height)) = try_fit(lo) else {
        return Ok(false);
    };
    let scale = lo / units;
    let tracking = l.tracking / scale;
    let mut y = (l.h - height * scale) / 2. + top * scale;
    for row in rows {
        let (left, advance_width) = width(row, tracking);
        let gap = l.w - advance_width * scale;
        let x = match l.align.as_str() {
            "left" => 0.,
            "right" => gap,
            _ => gap / 2.,
        } - left * scale;
        write!(
            svg,
            r#"<g fill="{fill}" transform="translate({x} {y}) scale({scale} -{scale})">"#
        )
        .unwrap();
        if l.underline && advance_width > 0. {
            write!(
                svg,
                r#"<rect x="{left}" y="{bottom}" width="{advance_width}" height="{thickness}"/>"#
            )
            .unwrap()
        }
        let styled = slant != 0. || stroke != 0.;
        if styled {
            write!(svg,r#"<g transform="matrix(1 0 {slant} 1 0 0)" stroke="{fill}" stroke-width="{stroke}" stroke-linejoin="round">"#).unwrap()
        }
        let mut pen = 0.;
        for g in row {
            if !g.path.is_empty() {
                write!(
                    svg,
                    r#"<path transform="translate({pen} 0)" d="{}"/>"#,
                    g.path
                )
                .unwrap()
            }
            pen += advance(g, tracking);
        }
        if styled {
            svg.push_str("</g>")
        }
        svg.push_str("</g>");
        y += pitch * scale;
    }
    Ok(lo >= l.px.min(26.) - 0.05)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(name: &str) -> Layer {
        crate::layer(
            "title",
            "text",
            "Kopi café 12.90",
            [0., 0., 900., 180.],
            "#000000",
            name,
            "center",
            90.,
        )
    }

    #[test]
    fn paths_are_shared_only_for_the_same_face_and_axis() {
        let mut fonts = VecDeque::new();
        let mut l = sample("sans");
        let first = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        l.weight = 850; // default
        l.px = 30.;
        let again = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert!(Rc::ptr_eq(&first.path, &again.path));
        l.weight = 200;
        let light = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert_ne!(first.path, light.path);
        l.italic = true;
        let italic = font(&l, &mut fonts).unwrap().glyph('K').unwrap();
        assert_ne!(italic.path, light.path);
    }

    #[test]
    fn synthetic_styles_do_not_change_cached_metrics() {
        let mut l = sample("poster");
        let mut first = String::new();
        let mut second = String::new();
        let mut styled = String::new();
        typeset(&mut first, &l, "#000000", false).unwrap();
        l.italic = true;
        l.weight = 900;
        typeset(&mut styled, &l, "#000000", false).unwrap();
        assert_ne!(styled, first);
        l.italic = false;
        l.weight = 0;
        typeset(&mut second, &l, "#000000", false).unwrap();
        assert_eq!(first, second);
    }

    #[test]
    fn outlines_stay_bounded_and_survive_eviction() {
        let mut fonts = VecDeque::new();
        let mut l = sample("sans");
        let face = font(&l, &mut fonts).unwrap();
        let original = face.glyph('A').unwrap();
        assert!(face.glyph('\u{10ffff}').is_err());
        for c in ' '..='\u{02ff}' {
            let _ = face.glyph(c);
            assert!(face.glyphs.len() <= MAX_GLYPHS && face.path_bytes <= MAX_PATH_BYTES);
        }
        for w in 100..125 {
            l.weight = w;
            font(&l, &mut fonts).unwrap();
            assert!(fonts.len() <= MAX_FACES);
        }
        l.weight = 0;
        let refreshed = font(&l, &mut fonts).unwrap().glyph('A').unwrap();
        assert_eq!(original.path, refreshed.path);
        assert!(!Rc::ptr_eq(&original.path, &refreshed.path));
    }
}
