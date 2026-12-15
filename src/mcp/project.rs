//! Edit the browser JSON in place. Deserializing and writing a Scene alone would
//! discard browser-only layer labels, locks, guide positions and original photos.
use super::{files::Workspace, Result};
use lukis::{height, load_csv, make_scene, product_ok, render, Product, Scene};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;

const SAMPLE: &str = include_str!("../../fixtures/products.csv");
const LANGS: [&str; 2] = ["en", "ms"];
const SIZES: [&str; 3] = ["square", "portrait", "story"];

pub struct Review {
    pub doc: Value,
    pub info: Value,
    pub svg: String,
    pub overflow: Vec<String>,
}

fn open(dir: &Workspace, source: &str) -> Result<Value> {
    if source == "sample" || source.ends_with(".csv") {
        let products = if source == "sample" {
            load_csv(SAMPLE)?
        } else {
            load_csv(std::str::from_utf8(&dir.read(source)?)?)?
        };
        let name = if source == "sample" {
            "Kopi Club"
        } else {
            source.trim_end_matches(".csv")
        };
        return Ok(json!({"version":1,"name":name,"products":products,"approved":{},"scenes":{}}));
    }
    let doc: Value = serde_json::from_slice(&dir.read(source)?)?;
    if doc["version"] != 1
        || !doc["name"].is_string()
        || !doc["approved"].is_object()
        || !doc["scenes"].is_object()
        || !doc["products"]
            .as_array()
            .is_some_and(|p| (1..=1000).contains(&p.len()))
        || doc
            .get("boards")
            .is_some_and(|x| !x.as_array().is_some_and(|p| p.len() <= 1000))
    {
        return Err("Use a saved Lukis project or a products CSV.".into());
    }
    Ok(doc)
}

// Enforce the editor's page identities before accepting IDs or resolving implicit layouts.
fn pages(doc: &Value) -> Result<HashSet<String>> {
    let mut skus = HashSet::new();
    let mut keys = HashSet::new();
    for section in ["products", "boards"] {
        for raw in doc[section].as_array().into_iter().flatten() {
            if !raw.is_object() {
                return Err("Invalid project row.".into());
            }
            let row = Product::deserialize(raw)?;
            product_ok(&row)?;
            if !skus.insert(row.sku.to_ascii_lowercase()) {
                return Err("Duplicate product or board.".into());
            }
            if section == "boards" {
                let lang = raw["lang"].as_str().unwrap_or_default();
                let size = raw["size"].as_str().unwrap_or_default();
                let id = format!("{}-{lang}-{size}", row.sku);
                if raw["independent"] != true
                    || !LANGS.contains(&lang)
                    || height(size) == 0
                    || !doc["scenes"][&id].is_object()
                {
                    return Err("Invalid independent artboard.".into());
                }
                keys.insert(id);
            } else {
                if raw["independent"] == true {
                    return Err("Invalid campaign item.".into());
                }
                for lang in LANGS {
                    for size in SIZES {
                        keys.insert(format!("{}-{lang}-{size}", row.sku));
                    }
                }
            }
        }
    }
    for k in ["approved", "scenes", "guides", "layout"] {
        if let Some(raw) = doc.get(k) {
            for (id, value) in raw.as_object().ok_or("Invalid project index.")? {
                if !keys.contains(id) {
                    return Err("Unknown design in project index.".into());
                }
                if k == "guides"
                    && ["x", "y"].iter().any(|a| {
                        !value[*a]
                            .as_array()
                            .is_some_and(|v| v.len() <= 1000 && v.iter().all(Value::is_number))
                    })
                {
                    return Err("Invalid project guides.".into());
                }
                if k == "layout"
                    && ["x", "y"]
                        .iter()
                        .any(|a| !value[*a].as_f64().is_some_and(|v| v.abs() < 1e10))
                {
                    return Err("Invalid page position.".into());
                }
                if k == "scenes" {
                    let layers = value["layers"]
                        .as_array()
                        .ok_or("Invalid project layers.")?;
                    if layers.len() > 100
                        || layers.iter().any(|l| {
                            !l.is_object() || l.get("locked").is_some_and(|v| !v.is_boolean())
                        })
                    {
                        return Err("Invalid layer data.".into());
                    }
                    for layer in layers {
                        if !layer["original"].is_null()
                            && !layer["original"]
                                .as_str()
                                .and_then(|v| v.strip_prefix("data:image/png;base64,"))
                                .is_some_and(|data| {
                                    !data.is_empty()
                                        && data.bytes().all(|c| {
                                            c.is_ascii_alphanumeric()
                                                || matches!(c, b'+' | b'/' | b'=')
                                        })
                                })
                        {
                            return Err("Invalid original photo data.".into());
                        }
                    }
                    let scene = Scene::deserialize(value)?;
                    if format!("{}-{}-{}", scene.sku, scene.lang, scene.size) != *id {
                        return Err("Mismatched design ID.".into());
                    }
                    render(&scene)?;
                }
            }
        }
    }
    if let Some(ids) = doc.get("csvChanges") {
        if !ids.as_array().is_some_and(|v| {
            v.iter()
                .all(|k| k.as_str().is_some_and(|id| keys.contains(id)))
        }) {
            return Err("Invalid CSV change history.".into());
        }
    }
    Ok(keys)
}

fn scene(doc: &Value, p: &Product, id: &str, lang: &str, size: &str) -> Result<Value> {
    if let Some(existing) = doc["scenes"].get(id) {
        Ok(existing.clone())
    } else {
        Ok(serde_json::to_value(make_scene(p, lang, size))?)
    }
}

// Keep linked copy in sync across the three sizes in a language and price across both.
fn sync(doc: &mut Value, old: &Product, new: &Product) -> Result<Vec<String>> {
    let mut changed = Vec::new();
    if old == new {
        return Ok(changed);
    }
    for lang in LANGS {
        for size in SIZES {
            let id = format!("{}-{lang}-{size}", new.sku);
            let before = make_scene(old, lang, size);
            let after = make_scene(new, lang, size);
            if before.name == after.name && before.cta == after.cta && before.price == after.price {
                continue;
            }
            if let Some(s) = doc["scenes"].get_mut(&id) {
                for l in s["layers"].as_array_mut().ok_or("Invalid layers.")? {
                    let layer = l["id"].as_str().ok_or("Missing layer ID.")?;
                    if matches!(layer, "title" | "cta" | "price") {
                        if let Some(next) = after.layers.iter().find(|b| b.id == layer) {
                            if l["text"] != next.text && l["locked"] == true {
                                return Err(format!(
                                    "Unlock {layer} on {id} before editing linked copy."
                                )
                                .into());
                            }
                            l["text"] = json!(next.text);
                        }
                    }
                }
                s["price"] = json!(after.price);
                s["name"] = json!(after.name);
                s["cta"] = json!(after.cta);
            }
            changed.push(id);
        }
    }
    Ok(changed)
}

fn apply_art(s: &mut Value, patch: &Value, independent: bool) -> Result<()> {
    for k in ["bg", "accent"] {
        if let Some(v) = patch.get(k) {
            s[k] = v.clone()
        }
    }
    let Some(id) = patch["layer"].as_str() else {
        if ["x", "y", "fill", "text"]
            .iter()
            .any(|k| patch.get(k).is_some())
        {
            return Err("Include a layer ID from lukis_inspect with x, y, fill or text.".into());
        }
        return Ok(());
    };
    let l = s["layers"]
        .as_array_mut()
        .ok_or("Invalid layers.")?
        .iter_mut()
        .find(|item| item["id"] == id)
        .ok_or("Unknown layer. Check lukis_inspect for IDs.")?;
    if l["locked"] == true {
        return Err("Unlock this layer in Lukis before changing it.".into());
    }
    if patch.get("text").is_some() {
        if !independent && matches!(id, "title" | "price" | "cta") {
            return Err("For linked text, use title, price_myr or cta instead of text.".into());
        }
        if !matches!(l["kind"].as_str(), Some("text" | "button")) {
            return Err("Only text or button layers can accept copy.".into());
        }
    }
    for k in ["x", "y", "fill", "text"] {
        if let Some(v) = patch.get(k) {
            if v.is_number() && v.as_f64() == l[k].as_f64() {
                continue;
            }
            l[k] = v.clone()
        }
    }
    Ok(())
}

fn layer_info(s: &Value, offset: usize) -> Result<Value> {
    let rows = s["layers"].as_array().ok_or("Invalid layers.")?;
    let mut out = Vec::new();
    for l in rows.iter().skip(offset).take(16) {
        let mut item = json!({});
        for k in [
            "id", "kind", "x", "y", "w", "h", "fill", "hidden", "locked", "rotation", "px",
        ] {
            if let Some(v) = l.get(k) {
                if k != "kind" || v.as_str().is_some_and(|kind| kind.len() <= 64) {
                    item[k] = v.clone()
                }
            }
        }
        // Never echo photo data URLs, originals or arbitrary metadata into a prompt.
        if matches!(l["kind"].as_str(), Some("text" | "button")) {
            item["text"] = json!(l["text"]
                .as_str()
                .unwrap_or("")
                .chars()
                .take(96)
                .collect::<String>());
        }
        out.push(item);
    }
    Ok(json!({"layers":out,"next_layer_offset":(offset+16<rows.len()).then_some(offset+16)}))
}

pub fn review(dir: &Workspace, params: &Value, inspect: bool) -> Result<Review> {
    let source = params["source"].as_str().unwrap_or("sample");
    let mut doc = open(dir, source)?;
    let valid = pages(&doc)?;
    let default = format!(
        "{}-en-portrait",
        doc["products"][0]["sku"].as_str().ok_or("Missing SKU.")?
    );
    let focus = doc["focus"]
        .as_str()
        .filter(|id| valid.contains(*id))
        .unwrap_or(&default);
    let selected = params["design"].as_str().unwrap_or(focus).to_string();
    if !valid.contains(&selected) {
        return Err(
            "Unknown design ID. Use lukis_inspect without design to find available codes.".into(),
        );
    }
    let (prefix, size) = selected.rsplit_once('-').ok_or("Missing size.")?;
    let (sku, lang) = prefix.rsplit_once('-').ok_or("Missing language.")?;
    let index = doc["products"]
        .as_array()
        .unwrap()
        .iter()
        .position(|p| p["sku"] == sku);
    let independent = index.is_none();
    let mut old = if let Some(i) = index {
        doc["products"][i].clone()
    } else {
        doc["boards"]
            .as_array()
            .and_then(|boards| boards.iter().find(|p| p["sku"] == sku))
            .ok_or("Missing board.")?
            .clone()
    };
    let previous = Product::deserialize(&old)?;
    let patch = &params["changes"];
    for (field, k) in [
        ("title", format!("name_{lang}")),
        ("cta", format!("cta_{lang}")),
        ("price_myr", "price_myr".to_string()),
    ] {
        if let Some(v) = patch.get(field) {
            if independent {
                return Err("This is an independent board. Use layer and text for copy.".into());
            }
            old[&k] = v.clone();
        }
    }
    let product = Product::deserialize(&old)?;
    product_ok(&product)?;
    let mut changed = sync(&mut doc, &previous, &product)?;
    if let Some(i) = index {
        doc["products"][i] = old;
    }
    let mut s = scene(&doc, &product, &selected, lang, size)?;
    let before = s.clone();
    apply_art(&mut s, patch, independent)?;
    if s != before {
        if !changed.contains(&selected) {
            changed.push(selected.clone())
        }
        doc["scenes"][&selected] = s.clone();
    }
    let mut overflow = Vec::new();
    let svg = render(&Scene::deserialize(&s)?)?;
    if svg.contains(r#"data-overflow="true""#) {
        overflow.push(selected.clone())
    }
    let mut cleared = Vec::new();
    for id in &changed {
        if doc["approved"]
            .as_object_mut()
            .unwrap()
            .remove(id)
            .is_some()
        {
            cleared.push(id.clone());
        }
        if id == &selected {
            continue;
        }
        let (rest, z) = id.rsplit_once('-').unwrap();
        let (_, l) = rest.rsplit_once('-').unwrap();
        let v = scene(&doc, &product, id, l, z)?;
        if render(&Scene::deserialize(&v)?)?.contains(r#"data-overflow="true""#) {
            overflow.push(id.clone());
        }
    }
    doc["focus"] = json!(selected);
    doc["mcpSource"] = json!(source);
    doc["mcpChanges"] = json!(changed);
    let mut info = json!({"source":source, "design":selected,"independent":independent,
        "products":doc["products"].as_array().unwrap().len(),"designs":valid.len(),
        "width":1080,"height":height(size),"bg":s["bg"],"accent":s["accent"],
        "changed":changed,"unchanged":valid.len()-changed.len(),"approvals_cleared":cleared,"text_overflow":overflow});
    if !independent {
        info["linked"] = json!({"title":s["name"],"price_myr":s["price"],"cta":s["cta"]});
        info["previous_price_myr"] = json!(previous.price_myr);
    }
    if inspect {
        let offset = params["layer_offset"].as_u64().unwrap_or(0) as usize;
        let detail = layer_info(&s, offset)?;
        info["layers"] = detail["layers"].clone();
        info["next_layer_offset"] = detail["next_layer_offset"].clone();
        let start = params["product_offset"].as_u64().unwrap_or(0) as usize;
        let products = doc["products"].as_array().unwrap();
        info["product_codes"] = json!(products
            .iter()
            .skip(start)
            .take(30)
            .map(|p| &p["sku"])
            .collect::<Vec<_>>());
        info["next_product_offset"] = json!((start + 30 < products.len()).then_some(start + 30));
        info["board_ids"] = json!(doc["boards"]
            .as_array()
            .into_iter()
            .flatten()
            .skip(start)
            .take(30)
            .map(|p| format!(
                "{}-{}-{}",
                p["sku"].as_str().unwrap(),
                p["lang"].as_str().unwrap(),
                p["size"].as_str().unwrap()
            ))
            .collect::<Vec<_>>());
        info["boards"] = json!(doc["boards"].as_array().map_or(0, |v| v.len()));
    }
    Ok(Review {
        doc,
        info,
        svg,
        overflow,
    })
}
