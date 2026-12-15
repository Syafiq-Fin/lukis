use std::collections::BTreeMap;
use std::sync::OnceLock;
pub fn draw(name: &str, fill: &str) -> Result<String, String> {
    static ICONS: OnceLock<BTreeMap<String, String>> = OnceLock::new();
    let atlas = ICONS.get_or_init(|| {
        serde_json::from_str(include_str!("../assets/icons.json")).expect("built-in symbols")
    });
    let shape = atlas.get(name).ok_or_else(|| "Unknown icon".to_string())?;
    Ok(shape.replace("currentColor", fill))
}
