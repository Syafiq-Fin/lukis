//! Ordered dithering for the entire composited page. Keep the original vectors
//! and images in the SVG so changing a layer never bakes in the effect.
use serde::{Deserialize, Serialize};
use std::fmt::Write;

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Colour,
    Mono,
    Duotone,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Dither {
    pub mode: Mode,
    pub cell: u8,
    pub amount: u8,
    pub ink: String,
    pub paper: String,
}

impl Dither {
    pub fn wrap(&self, art: &str, height: u32) -> Result<String, String> {
        if !(2..=16).contains(&self.cell)
            || !(1..=100).contains(&self.amount)
            || !super::color(&self.ink)
            || !super::color(&self.paper)
        {
            return Err("Check the dither colours, pixel size and strength.".into());
        }
        // Names are derived exclusively from typed and validated settings.
        let cell = self.cell;
        let period = cell * 4;
        let id = format!(
            "lkD{:?}-{height}-{cell}-{}-{}-{}",
            self.mode,
            self.amount,
            &self.ink[1..],
            &self.paper[1..]
        );
        let mut out = format!(
            r##"<g filter="url(#{id})">{art}</g><defs><g id="{id}-tile" shape-rendering="crispEdges">"##
        );
        // Midpoints of the 16 Bayer intervals. Draw the tile in document units,
        // not screen pixels, so a 2x export doubles the pixel size too.
        const BAYER: [u8; 16] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
        for (i, rank) in BAYER.iter().enumerate() {
            let v = rank * 16 + 8;
            let x = i as u8 % 4 * cell;
            let y = i as u8 / 4 * cell;
            write!(out, r##"<rect x="{x}" y="{y}" width="{cell}" height="{cell}" fill="#{v:02x}{v:02x}{v:02x}"/>"##).unwrap();
        }
        // Work in unassociated sRGB, restoring the original alpha once at
        // the end. This also keeps transparent and translucent exports clean.
        let (matrix, threshold, source) = match self.mode {
            Mode::Colour => ("1 0 0 0 0 0 1 0 0 0 0 0 1 0 0", "0.25", "0.75"),
            // A modest contrast boost (1.25 around mid-grey) keeps dense
            // ink solid on small type in the two-level print modes.
            _ => (
                "0.26575 0.894 0.09025 0 -0.125 0.26575 0.894 0.09025 0 -0.125 0.26575 0.894 0.09025 0 -0.125",
                "0.5",
                "0.5",
            ),
        };
        // A discrete N-entry lookup of ((N-1)*channel + threshold)/N
        // selects between adjacent ink levels with the required coverage.
        write!(out, r##"</g><filter id="{id}" filterUnits="userSpaceOnUse" x="0" y="0" width="1080" height="{height}" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="{matrix} 0 0 0 0 1" result="tone"/><feImage xlink:href="#{id}-tile" x="0" y="0" width="{period}" height="{period}"/><feTile/><feComposite in2="tone" operator="arithmetic" k2="{threshold}" k3="{source}"/><feComponentTransfer>"##).unwrap();
        for (i, channel) in ["R", "G", "B"].iter().enumerate() {
            let value = |hex: &str| {
                u8::from_str_radix(&hex[1 + 2 * i..3 + 2 * i], 16).unwrap() as f32 / 255.
            };
            let levels = match self.mode {
                Mode::Colour => "0 0.33333334 0.6666667 1".to_owned(),
                Mode::Mono => "0 1".to_owned(),
                Mode::Duotone => format!("{} {}", value(&self.ink), value(&self.paper)),
            };
            write!(
                out,
                r#"<feFunc{channel} type="discrete" tableValues="{levels}"/>"#
            )
            .unwrap();
        }
        out.push_str(r#"</feComponentTransfer><feComposite in2="SourceAlpha" operator="in"/>"#);
        if self.amount < 100 {
            let mix = self.amount as f32 / 100.;
            let original = (100 - self.amount) as f32 / 100.;
            write!(out, r#"<feComposite in2="SourceGraphic" operator="arithmetic" k2="{mix}" k3="{original}"/>"#).unwrap();
        }
        out.push_str("</filter></defs>");
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> crate::Scene {
        let product = &crate::load_csv(include_str!("../fixtures/products.csv")).unwrap()[0];
        let mut s = crate::make_scene(product, "en", "portrait");
        s.bg = "#808080".into();
        s.layers.clear();
        s.dither = Some(Dither {
            mode: Mode::Mono,
            cell: 6,
            amount: 100,
            ink: "#10372e".into(),
            paper: "#ffdb8f".into(),
        });
        s
    }

    #[test]
    fn roundtrip_and_validation() {
        let mut s = sample();
        let svg = crate::render(&s).unwrap();
        let project = serde_json::to_string(&s).unwrap();
        let restored = serde_json::from_str(&project).unwrap();
        assert_eq!(crate::render(&restored).unwrap(), svg);
        s.dither.as_mut().unwrap().ink = "url(#123)".into();
        assert!(crate::render(&s).is_err());
        s.dither = None;
        assert!(!serde_json::to_string(&s).unwrap().contains("dither"));
        assert!(!crate::render(&s).unwrap().contains("<filter"));
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn native_dither_at_half_tone() {
        let svg = crate::render(&sample()).unwrap();
        let tree = resvg::usvg::Tree::from_str(&svg, &resvg::usvg::Options::default()).unwrap();
        let mut bitmap = resvg::tiny_skia::Pixmap::new(1080, 1350).unwrap();
        resvg::render(
            &tree,
            resvg::tiny_skia::Transform::identity(),
            &mut bitmap.as_mut(),
        );
        for y in 0..48 {
            for x in 0..48 {
                let pixel = bitmap.pixel(x, y).unwrap();
                assert_eq!(pixel.alpha(), 255);
                assert_eq!(pixel.red(), ((x / 6 + y / 6) % 2) as u8 * 255);
            }
        }
    }
}
