//! A closed vocabulary keeps imported documents free of executable SVG.
use std::fmt::Write;
pub fn draw(name: &str) -> Result<String, String> {
    let path=match name {
   "burst"=>"M50 0L56.83 15.67L69.13 3.81L69.44 20.9L85.36 14.64L79.1 30.56L96.19 30.87L84.33 43.17L100 50L84.33 56.83L96.19 69.13L79.1 69.44L85.36 85.36L69.44 79.1L69.13 96.19L56.83 84.33L50 100L43.17 84.33L30.87 96.19L30.56 79.1L14.64 85.36L20.9 69.44L3.81 69.13L15.67 56.83L0 50L15.67 43.17L3.81 30.87L20.9 30.56L14.64 14.64L30.56 20.9L30.87 3.81L43.17 15.67Z",
   "spark"=>"M50 0C54 35 65 46 100 50C65 54 54 65 50 100C46 65 35 54 0 50C35 46 46 35 50 0Z",
   "flower"=>"M33 18C34 -6 66 -6 67 18C87 5 105 29 86 44C110 54 98 82 77 76C82 99 53 109 46 86C33 107 8 90 19 69C-5 69 -6 38 17 36C5 17 23 6 33 18Z",
   "arch"=>"M0 100V50A50 50 0 0 1 100 50V100Z",
   "wave"=>"M0 42C20 -10 30 -10 50 42S80 94 100 42V58C80 110 70 110 50 58S20 6 0 58Z",
   "grid"=>{
     let mut s=String::new();
     for i in 0..=6{
       let pos=i as f32*98./6.;
       write!(s,r#"<rect x="{pos}" width="2" height="100"/><rect y="{pos}" width="100" height="2"/>"#).unwrap();
     }
     return Ok(s)
   }
   _=>return Err("Unknown decorative shape.".into()),
 };
    Ok(format!(r#"<path d="{path}"/>"#))
}
