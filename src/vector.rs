//! Import only static SVG. usvg resolves units, styles and transforms once.
//! Documents hold editable geometry, never XML or arbitrary CSS. The renderer
//! rechecks even saved JSON, including hidden layers, before drawing anything.
use crate::{color, Layer};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fmt::Write};
use usvg::roxmltree::{Document, Node, ParsingOptions};

const SOURCE_LIMIT: usize = 2 * 1024 * 1024;
const VECTOR_LIMIT: usize = 4 * 1024 * 1024;
const INVALID: &str = "Invalid SVG layer. Re-import a static SVG.";
const COMPLEX: &str = "SVG is too complex. Simplify its paths or upload a PNG.";
const UNSUPPORTED: &str =
    "Use static SVG shapes and paths. Expand effects and linked objects first.";

#[derive(Serialize, Deserialize)]
struct Drawing {
    viewport: [f32; 4],
    defs: Vec<Element>,
    parts: Vec<Element>,
}
#[derive(Serialize, Deserialize)]
struct Element {
    tag: String,
    attrs: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    children: Vec<Element>,
    // Absolute stroke bounds in the original viewport. Ungroup keeps ancestor
    // transforms and changes the viewport, avoiding any path approximations.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    bounds: Option<[f32; 4]>,
}

// Never follow resource links or silently substitute black for remote paint.
// The renderer below only admits local references to namespaced definitions.
fn check_paint(text: &str) -> Result<(), String> {
    let css = text.to_ascii_lowercase();
    if css.contains("@import")
        || css.split("url(").skip(1).any(|uri| {
            !uri.trim_start()
                .trim_start_matches(['\'', '"'])
                .starts_with('#')
        })
    {
        return Err("Remove external SVG paints and styles before importing.".into());
    }
    Ok(())
}

fn preflight(source: &str) -> Result<Document<'_>, String> {
    if source.len() > SOURCE_LIMIT {
        return Err("Choose an SVG up to 2 MB.".into());
    }
    if source.contains("<!DOCTYPE") || source.contains("<!ENTITY") {
        return Err("Remove the SVG doctype and entities before importing.".into());
    }
    let doc = Document::parse_with_options(
        source,
        ParsingOptions {
            allow_dtd: false,
            nodes_limit: 24000,
        },
    )
    .map_err(|_| "Could not read this SVG. Check the XML and try again.")?;
    if doc.root_element().tag_name().name() != "svg" {
        return Err("Choose an SVG file.".into());
    }
    let mut ids = BTreeMap::new();
    let mut uses = Vec::new();
    for n in doc.descendants().filter(Node::is_element) {
        if n.ancestors().take(34).count() > 32 {
            return Err(COMPLEX.into());
        }
        match n.tag_name().name() {
            "text" | "tspan" | "textPath" => {
                return Err("Convert SVG text to outlines before importing.".into())
            }
            "image" | "feImage" => {
                return Err("Remove embedded images or upload the artwork as a PNG.".into())
            }
            "svg" | "g" | "path" | "circle" | "ellipse" | "rect" | "polygon" | "polyline"
            | "line" | "style" | "title" | "desc" | "defs" | "metadata" | "linearGradient"
            | "radialGradient" | "stop" | "clipPath" | "symbol" | "use" => {}
            _ if n.ancestors().any(|p| p.has_tag_name("metadata")) => continue,
            _ => return Err(UNSUPPORTED.into()),
        }
        if n.has_tag_name("style") {
            check_paint(n.text().unwrap_or_default())?;
        }
        if let Some(id) = n.attribute("id") {
            if !valid_id(id) {
                return Err(
                    "Simplify SVG IDs to letters, digits, dots, underscores and dashes.".into(),
                );
            }
            ids.insert(id, n);
        }
        for a in n.attributes() {
            if a.name().to_ascii_lowercase().starts_with("on")
                || (a.name() == "href" && !a.value().starts_with('#'))
            {
                return Err("Remove SVG events and external links before importing.".into());
            }
            if matches!(
                a.name(),
                "style" | "fill" | "stroke" | "clip-path" | "filter" | "mask"
            ) {
                check_paint(a.value())?;
            }
            if a.name() == "href" && n.has_tag_name("use") {
                uses.push(&a.value()[1..])
            }
        }
    }
    // Bound expansion before resolving local references. Recursive use trees
    // can turn an otherwise small icon into millions of elements.
    let mut budget = VECTOR_LIMIT;
    let mut count = 10000usize;
    for id in uses {
        let target = ids.get(id).ok_or("SVG contains a missing reference.")?;
        budget = budget.checked_sub(target.range().len()).ok_or(COMPLEX)?;
        for child in target.descendants() {
            count = count.checked_sub(1).ok_or(COMPLEX)?;
            if child.has_tag_name("use") {
                return Err("Expand nested SVG symbols before importing.".into());
            }
        }
    }
    Ok(doc)
}

fn element(n: Node<'_, '_>, geometry: Option<&usvg::Node>) -> Result<Element, String> {
    let tag = n.tag_name().name();
    let attrs = n
        .attributes()
        .filter(|a| {
            a.name() != "id" || matches!(tag, "linearGradient" | "radialGradient" | "clipPath")
        })
        .map(|a| (a.name().to_owned(), a.value().to_owned()))
        .collect();
    let bounds = geometry.map(|g| {
        let r = g.abs_stroke_bounding_box();
        [r.x(), r.y(), r.width(), r.height()]
    });
    let geom = match geometry {
        Some(usvg::Node::Group(g)) => Some(g.as_ref()),
        _ => None,
    };
    Ok(Element {
        tag: tag.into(),
        attrs,
        children: children(n, geom)?,
        bounds,
    })
}

fn children(n: Node<'_, '_>, group: Option<&usvg::Group>) -> Result<Vec<Element>, String> {
    let mut elements = Vec::new();
    for child in n
        .children()
        .filter(Node::is_element)
        .filter(|n| !n.has_tag_name("defs"))
    {
        let geometry = group.and_then(|g| g.children().get(elements.len()));
        elements.push(element(child, geometry)?);
    }
    if group.is_some_and(|g| g.children().len() != elements.len()) {
        return Err(UNSUPPORTED.into());
    }
    Ok(elements)
}

pub fn import(source: &str) -> Result<String, String> {
    let doc = preflight(source)?;
    let opt = usvg::Options {
        image_href_resolver: usvg::ImageHrefResolver {
            resolve_data: Box::new(|_, _, _| None),
            resolve_string: Box::new(|_, _| None),
        },
        ..Default::default()
    };
    let tree = usvg::Tree::from_xmltree(&doc, &opt).map_err(|_| UNSUPPORTED)?;
    if tree.root().children().is_empty() {
        return Err("This SVG has no visible paths or shapes.".into());
    }
    let viewport = [0., 0., tree.size().width(), tree.size().height()];
    let xml = tree.to_string(&usvg::WriteOptions {
        indent: usvg::Indent::None,
        ..Default::default()
    });
    if xml.len() > VECTOR_LIMIT {
        return Err(COMPLEX.into());
    }
    let normalized = Document::parse(&xml).map_err(|_| UNSUPPORTED)?;
    let root = normalized.root_element();
    let defs = if let Some(n) = root.children().find(|n| n.has_tag_name("defs")) {
        children(n, None)?
    } else {
        vec![]
    };
    let drawing = Drawing {
        viewport,
        defs,
        parts: children(root, Some(tree.root()))?,
    };
    drawing.write("check", 1., 1.)?;
    let data = serde_json::to_string(&drawing).map_err(|_| INVALID)?;
    if data.len() > VECTOR_LIMIT {
        return Err(COMPLEX.into());
    }
    Ok(data)
}

fn number(v: &str) -> bool {
    v.parse::<f32>()
        .is_ok_and(|n| n.is_finite() && n.abs() <= 1e9)
}
fn valid_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 160
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_.:-".contains(&b))
}
fn local_reference(v: &str) -> Option<&str> {
    v.strip_prefix("url(#")?
        .strip_suffix(')')
        .filter(|id| valid_id(id))
}
fn valid_attr(name: &str, v: &str) -> bool {
    match name {
        "d" => v
            .bytes()
            .all(|b| b.is_ascii_digit() || b"MLQCZ+-.eE ".contains(&b)),
        "fill" | "stroke" => v == "none" || color(v) || local_reference(v).is_some(),
        "stop-color" => color(v),
        "clip-path" => local_reference(v).is_some(),
        "id" => valid_id(v),
        "transform" | "gradientTransform" => v
            .strip_prefix("matrix(")
            .and_then(|s| s.strip_suffix(')'))
            .is_some_and(|s| {
                s.split_ascii_whitespace().count() == 6 && s.split_ascii_whitespace().all(number)
            }),
        "gradientUnits" => v == "userSpaceOnUse",
        "spreadMethod" => matches!(v, "reflect" | "repeat"),
        "stroke-linecap" => matches!(v, "round" | "square"),
        "stroke-linejoin" => matches!(v, "round" | "bevel" | "miter-clip"),
        "fill-rule" | "clip-rule" => v == "evenodd",
        "shape-rendering" => matches!(v, "optimizeSpeed" | "crispEdges"),
        "visibility" => v == "hidden",
        "paint-order" => v == "stroke",
        "stroke-dasharray" => v.split_ascii_whitespace().all(number),
        "cx" | "cy" | "r" | "fx" | "fy" | "x1" | "y1" | "x2" | "y2" | "offset" | "opacity"
        | "fill-opacity" | "stroke-width" | "stroke-opacity" | "stroke-dashoffset"
        | "stroke-miterlimit" | "stop-opacity" => number(v),
        _ => false,
    }
}

impl Element {
    fn write(&self, out: &mut String, prefix: &str, parent: &str) -> Result<(), String> {
        let tag = self.tag.as_str();
        let allowed = match parent {
            "defs" => matches!(tag, "linearGradient" | "radialGradient" | "clipPath"),
            "linearGradient" | "radialGradient" => tag == "stop",
            "clipPath" => tag == "path",
            "g" => matches!(tag, "path" | "g"),
            _ => false,
        };
        if !allowed {
            return Err(INVALID.into());
        }
        write!(out, "<{tag}").unwrap();
        for (k, v) in &self.attrs {
            if !valid_attr(k, v) || (k == "id" && parent != "defs") {
                return Err(INVALID.into());
            }
            if k == "id" {
                write!(out, " id=\"{prefix}-{v}\"").unwrap();
            } else if let Some(local) = local_reference(v) {
                write!(out, " {k}=\"url(#{prefix}-{local})\"").unwrap();
            } else {
                write!(out, " {k}=\"{v}\"").unwrap();
            }
        }
        if self.children.is_empty() {
            out.push_str("/>")
        } else {
            out.push('>');
            for c in &self.children {
                c.write(out, prefix, tag)?
            }
            write!(out, "</{tag}>").unwrap();
        }
        Ok(())
    }
}

impl Drawing {
    fn write(&self, prefix: &str, width: f32, height: f32) -> Result<String, String> {
        let [x, y, w, h] = self.viewport;
        if self.parts.is_empty()
            || !self
                .viewport
                .iter()
                .all(|v| v.is_finite() && v.abs() <= 1e9)
            || w < 0.000001
            || h < 0.000001
        {
            return Err(INVALID.into());
        }
        let mut out = String::new();
        // Clip to the original SVG frame. The caller has validated the layer ID.
        write!(out,"<defs><clipPath id=\"{prefix}_frame\"><rect width=\"{width}\" height=\"{height}\"/></clipPath>").unwrap();
        for d in &self.defs {
            d.write(&mut out, prefix, "defs")?
        }
        write!(out,"</defs><g clip-path=\"url(#{prefix}_frame)\"><g transform=\"scale({} {}) translate({} {})\">",width/w,height/h,-x,-y).unwrap();
        for p in &self.parts {
            p.write(&mut out, prefix, "g")?
        }
        out.push_str("</g></g>");
        Ok(out)
    }
}

pub(super) fn render(layer: &Layer) -> Result<String, String> {
    if layer.text.len() > VECTOR_LIMIT {
        return Err(COMPLEX.into());
    }
    let drawing: Drawing = serde_json::from_str(&layer.text).map_err(|_| INVALID)?;
    drawing.write(&format!("lukis-{}", layer.id), layer.w, layer.h)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{load_csv, make_scene, render as render_scene, Scene};
    fn sample() -> Scene {
        let product = &load_csv(include_str!("../fixtures/products.csv")).unwrap()[0];
        make_scene(product, "en", "square")
    }
    fn vector(text: String) -> Layer {
        crate::layer(
            "symbol1",
            "vector",
            &text,
            [50., 100., 80., 80.],
            "#000000",
            "poster",
            "center",
            30.,
        )
    }
    const ICON: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
      <defs>
        <linearGradient id="paint0"><stop stop-color="#ffe599"/><stop offset="1" stop-color="red"/></linearGradient>
        <clipPath id="clip"><circle cx="16" cy="16" r="15"/></clipPath>
      </defs>
      <g clip-path="url(#clip)" transform="translate(2 4)">
        <rect x="1" y="1" width="16" height="16" fill="url(#paint0)"/>
        <path d="M4 7Q5 12 11 9" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round"/>
      </g>
    </svg>"##;
    #[test]
    fn retains_static_paths_transforms_strokes_and_local_paints() {
        let text = import(ICON).unwrap();
        let data: Drawing = serde_json::from_str(&text).unwrap();
        assert_eq!(data.viewport, [0., 0., 32., 32.]);
        assert!(!text.contains('<'));
        assert_eq!(data.parts[0].children.len(), 2);
        assert_eq!(data.parts[0].children[0].bounds, Some([3., 5., 16., 16.]));
        let out = render(&vector(text)).unwrap();
        assert!(out.contains("stroke-linecap=\"round\""));
        assert!(out.contains("transform=\"matrix(1 0 0 1 2 4)\""));
        assert!(out.contains("url(#lukis-symbol1-paint0)"));
        assert!(out.contains("id=\"lukis-symbol1-clip\""));
        assert!(!out.contains("href="));
        import(&format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"80\" height=\"80\">{out}</svg>"
        ))
        .unwrap();
    }
    #[test]
    fn rejects_untrusted_or_unsupported_input() {
        for body in [
            "<script>bad()</script>",
            "<image href='x.png'/>",
            "<foreignObject/>",
            "<rect width='1' height='2' fill='url(https://example.org)'/>",
            "<style>@import 'https://example.org';</style>",
            "<path onload='run()' d='M0 1H5V6Z'/>",
            "<text>Unoutlined</text>",
            "<use href='other.svg#icon'/>",
            "<use id='a' href='#a'/>",
            "<filter/>",
            "<animate/>",
        ] {
            let xml=format!("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><circle cx='5' cy='5' r='5'/>{body}</svg>");
            assert!(import(&xml).is_err(), "{body}");
        }
        assert!(import("<!DOCTYPE svg><svg/>").is_err());
        assert!(import(&" ".repeat(SOURCE_LIMIT + 1)).is_err());
    }
    #[test]
    fn rejects_forged_layers_even_if_invisible() {
        let mut scene = sample();
        let text = import(ICON).unwrap();
        for (attr, value) in [
            ("onload", "any()"),
            ("fill", "url(https://example.org)"),
            ("d", "M0 0\" onload=\""),
            ("style", "display:none"),
            ("transform", "matrix(0 0 1 x 1 0)"),
        ] {
            let mut data: Drawing = serde_json::from_str(&text).unwrap();
            data.parts[0].attrs.insert(attr.into(), value.into());
            let mut layer = vector(serde_json::to_string(&data).unwrap());
            layer.hidden = true;
            scene.layers = vec![layer];
            assert!(render_scene(&scene).is_err(), "{attr}");
        }
        let mut data: Drawing = serde_json::from_str(&text).unwrap();
        data.parts[0].tag = "script".into();
        assert!(render(&vector(serde_json::to_string(&data).unwrap())).is_err());
    }
    #[test]
    fn imports_lukis_outlined_posters() {
        let text = import(&render_scene(&sample()).unwrap()).unwrap();
        let out = render(&vector(text)).unwrap();
        assert!(out.matches("<path ").count() > 20);
    }
}
