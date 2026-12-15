//! Original café spot illustrations. Each design uses a transparent 600 × 420 frame.
//! The closed set of shapes and hexadecimal paints keeps imported artwork inert.

/// Produce a standalone group for the renderer. All paints must be hexadecimal.
pub fn draw(kind: &str, ink: &str, accent: &str, paper: &str) -> String {
    for paint in [ink, accent, paper] {
        let Some(hex) = paint.strip_prefix('#') else {
            return String::new();
        };
        if !matches!(hex.len(), 3 | 4 | 6 | 8) || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
            return String::new();
        }
    }
    let body = match kind {
        "cold" => COLD,
        "fruit" => FRUIT,
        "bake" => BAKE,
        "pastry" => PASTRY,
        "pie" => PIE,
        "cake" => CAKE,
        "cookie" => COOKIE,
        _ => CUP,
    };
    let mut svg = format!(
        r#"<g fill="INK" stroke="INK" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">{body}</g>"#
    );
    for (name, shape) in [
        ("@STAR@", STAR),
        ("@SPARK@", SPARK),
        ("@FACE@", FACE),
        ("@FACE_WINK@", FACE_WINK),
        ("@ICE@", ICE),
        ("@STRAW@", STRAW),
        ("@DROP@", DROP),
        ("@ORANGE@", ORANGE),
        ("INK", ink),
        ("ACC", accent),
        ("PPR", paper),
    ] {
        if svg.contains(name) {
            svg = svg.replace(name, shape);
        }
    }
    svg
}

const STAR: &str = r#"
<path fill="ACC" stroke-width="5" d="M0-31Q3-3 25 0Q3 3 0 31Q-3 3-25 0Q-3-3 0-31Z"/>
"#;

const SPARK: &str = r#"
<path stroke="none" d="M0-21Q2-3 18 0Q2 3 0 21Q-2 3-18 0Q-2-3 0-21Z"/>
"#;

const FACE: &str = r#"
<g stroke="none">
  <path d="M-47-1C-47-34-22-31-22-8L-34-3-22-1C-22 30-47 31-47-1ZM20-1C20-34 45-31 45-8L33-3 45-1C45 30 20 31 20-1Z"/>
  <ellipse fill="ACC" cx="-72" cy="24" rx="21" ry="11"/>
  <ellipse fill="ACC" cx="72" cy="24" rx="21" ry="11"/>
</g>
<path fill="none" stroke-width="5.5" d="M-53-31Q-43-43-29-37M22-37Q37-43 46-31M-42 41Q-43 34-35 33M33 33Q41 33 40 41"/>
<path stroke-width="6" d="M-37 38Q0 49 36 38C25 85-25 85-37 38Z"/>
<path fill="ACC" stroke="none" d="M-22 59Q-8 44 0 55Q8 47 21 59Q1 79-22 59Z"/>
"#;

const FACE_WINK: &str = r#"
<path fill="none" stroke-width="7" d="M16 4Q20-12 48-13M16 4Q35-1 51 10"/>
<g stroke="none">
  <path d="M-47-1C-47-34-22-31-22-8L-34-3-22-1C-22 30-47 31-47-1Z"/>
  <ellipse fill="ACC" cx="-72" cy="24" rx="21" ry="11"/>
  <ellipse fill="ACC" cx="72" cy="24" rx="21" ry="11"/>
</g>
<path fill="none" stroke-width="5.5" d="M-53-31Q-43-43-29-37M22-37Q37-43 46-31M-42 41Q-43 34-35 33M33 33Q41 33 40 41"/>
<path stroke-width="6" d="M-37 38Q0 49 36 38C25 85-25 85-37 38Z"/>
<path fill="ACC" stroke="none" d="M-22 59Q-8 44 0 55Q8 47 21 59Q1 79-22 59Z"/>
"#;

const ICE: &str = r#"
<rect x="-34" y="-31" width="68" height="62" rx="10" fill="PPR" stroke-width="6"/><path d="M-20 1V-8Q-20-16-13-16H-6" stroke-width="5" fill="none"/>
"#;

const STRAW: &str = r#"
<rect x="-13" y="-143" width="26" height="157" rx="5" fill="PPR" stroke-width="6"/>
<path d="M-10-130L10-116V-99L-10-113ZM-10-91L10-77V-60L-10-74ZM-10-52L10-38V-21L-10-35Z" stroke="none" fill="ACC"/>
"#;

const DROP: &str = r#"
<path fill="PPR" stroke-width="5" d="M0-17C18 3 11 13 0 13C-11 13-18 3 0-17Z"/>
"#;

const ORANGE: &str = r#"
<circle cx="0" cy="0" r="72" fill="PPR"/><circle cx="0" cy="0" r="58" fill="ACC" stroke-width="4"/>
<circle cx="0" cy="0" r="11" fill="PPR" stroke="none"/><path stroke="PPR" stroke-width="5" d="M0-55V55M-55 0H55M-39-39L39 39M-39 39L39-39"/>
<path stroke="PPR" stroke-width="4" fill="none" d="M19-40Q25-38 27-34M-17 41Q-23 39-26 35"/>
"#;

const CUP: &str = r#"
<ellipse cx="305" cy="372" rx="207" ry="25" stroke="none"/>
<path fill="ACC" d="M69 305C80 362 178 385 272 385C374 385 485 359 502 305Z"/>
<ellipse cx="286" cy="305" rx="217" ry="60" fill="PPR"/>
<path fill="none" stroke-width="5" d="M116 313C139 354 397 363 458 314M452 302L461 305"/>
<ellipse cx="291" cy="310" rx="146" ry="29" stroke="none"/>
<g transform="rotate(-4 281 262)">
 <path fill="PPR" fill-rule="evenodd" d="M393 175C478 105 547 151 525 211C512 248 461 278 383 274L388 244C445 241 478 218 482 200C490 171 453 169 406 216Z"/>
 <path stroke-width="4" fill="none" d="M433 260Q488 246 506 216M509 208L511 203"/>
 <path fill="ACC" d="M198 277V309C198 342 353 343 353 308V278Z"/>
 <path fill="PPR" d="M107 121C110 247 157 314 276 314C391 314 444 234 444 121Z"/>
 <path fill="none" stroke-width="4" d="M130 182Q137 240 182 274M192 282L199 286"/>
 <ellipse fill="PPR" cx="275" cy="121" rx="168.5" ry="45"/>
 <ellipse cx="275" cy="125" rx="145" ry="30" stroke="none"/>
 <path stroke="PPR" stroke-width="5" fill="none" d="M154 126Q161 116 194 114M201 113L205 113M394 126Q382 138 347 139"/>
 <path fill="PPR" stroke="none" d="M334 140C288 133 283 109 324 121C350 99 382 116 334 140Z"/>
 <path transform="translate(211 31) scale(0.83)" stroke="PPR" stroke-width="3" d="M20 0C-34 42 47 62 11 104C64 63-10 42 20 0Z"/>
 <path transform="translate(260 11) scale(1)" stroke="PPR" stroke-width="3" d="M20 0C-34 42 47 62 11 104C64 63-10 42 20 0Z"/>
 <path transform="translate(302 35) scale(0.72)" stroke="PPR" stroke-width="3" d="M20 0C-34 42 47 62 11 104C64 63-10 42 20 0Z"/>
 <g transform="translate(279 219)">@FACE@</g>
</g>
<g transform="translate(63 183) rotate(-10)">@STAR@</g>
<g transform="translate(466 64) rotate(10) scale(1.2)">@STAR@</g>
<g transform="translate(545 273) scale(1.2)">@SPARK@</g>
<g transform="translate(155 49) scale(.78)">@SPARK@</g>
<g transform="translate(514 98) scale(.75)">@SPARK@</g>
<path stroke-width="8" fill="none" d="M100 103L80 79M82 122L45 111M524 322L550 323M521 346L545 357"/>
"#;

const COLD: &str = r#"
<ellipse cx="297" cy="372" rx="193" ry="24" stroke="none"/>
<g transform="rotate(-5 288 248)">
 <path fill="PPR" d="M158 102L188 359C194 388 384 388 390 359L419 102Z"/>
 <path d="M170 111L203 349Q291 380 376 349L405 111Z" stroke-width="3"/>
 <ellipse cx="288" cy="104" rx="130" ry="32" fill="PPR"/>
 <ellipse cx="288" cy="109" rx="116" ry="23" stroke="none"/>
 <g transform="translate(345 117) rotate(46) scale(.80)">@STRAW@</g>
 <g transform="translate(217 99) rotate(-14) scale(.78)">@ICE@</g>
 <g transform="translate(296 92) rotate(13) scale(.92)">@ICE@</g>
 <g transform="translate(365 114) rotate(-6) scale(.75)">@ICE@</g>
 <g transform="translate(257 121) rotate(12) scale(.84)">@ICE@</g>
 <path fill="none" stroke-width="6" stroke="PPR" d="M188 131Q279 166 389 132"/>
 <path fill="ACC" d="M154 148Q290 190 422 148L401 322Q285 365 175 322Z"/>
 <path fill="PPR" stroke-width="5" d="M162 169Q296 205 414 168L395 306Q290 339 181 306Z"/>
 <g transform="translate(289 237) scale(.94)">@FACE_WINK@</g>
 <path fill="none" stroke="PPR" stroke-width="5" d="M193 335L198 337M211 340Q225 346 244 346"/>
</g>
<g transform="translate(95 227) rotate(-11)">@STAR@</g>
<g transform="translate(489 99) rotate(17) scale(1.14)">@STAR@</g>
<g transform="translate(146 68)">@SPARK@</g>
<g transform="translate(462 282)">@SPARK@</g>
<g transform="translate(518 232) rotate(46)">@DROP@</g>
<g transform="translate(474 207) rotate(27) scale(1.22)">@DROP@</g>
<g transform="translate(117 277) rotate(-22) scale(.7)">@DROP@</g>
<g transform="translate(134 357) rotate(-10) scale(1.04)">@ICE@</g>
<g transform="translate(462 356) rotate(12) scale(1.10)">@ICE@</g>
<path fill="none" d="M133 122L101 107M119 144L84 142M219 52L209 29M247 49L251 22"/>
"#;

const FRUIT: &str = r#"
<ellipse cx="302" cy="373" rx="210" ry="22" stroke="none"/>
<g transform="rotate(4 307 242)">
 <path fill="PPR" d="M184 98Q191 145 152 199C111 259 171 343 225 357V368C240 387 383 387 393 368V357C461 331 496 258 458 200Q425 145 433 98Z"/>
 <ellipse cx="308" cy="98" rx="124" ry="29" fill="PPR"/>
 <ellipse cx="308" cy="100" rx="106" ry="17" fill="ACC" stroke-width="4"/>
 <path fill="ACC" stroke-width="5" d="M172 204Q196 173 198 142Q292 166 417 142Q420 178 444 205C489 277 416 357 307 357C191 357 129 275 172 204Z"/>
 <path fill="PPR" stroke="none" d="M174 227C142 292 266 380 392 317Q369 313 347 319C210 358 193 219 174 227Z"/>
 <path stroke="PPR" fill="none" stroke-width="7" d="M190 214L205 186M209 177L210 175M433 284L439 268"/>
 <g stroke-width="3" fill="PPR"><circle cx="260" cy="178" r="6"/><circle cx="423" cy="213" r="5"/><circle cx="410" cy="197" r="3"/><circle cx="218" cy="269" r="5"/></g>
 <g transform="translate(304 104) rotate(-36) scale(.69)">@STRAW@</g>
 <g transform="translate(417 93) rotate(14) scale(.94)">@ORANGE@</g>
 <g transform="translate(311 237) scale(.95)"><path fill="none" stroke-width="7" d="M16 4Q20-12 48-13M16 4Q35-1 51 10"/>
<g stroke="none">
  <path d="M-47-1C-47-34-22-31-22-8L-34-3-22-1C-22 30-47 31-47-1Z"/>
  <ellipse fill="PPR" cx="-72" cy="24" rx="21" ry="11"/>
  <ellipse fill="PPR" cx="72" cy="24" rx="21" ry="11"/>
</g>
<path fill="none" stroke-width="5.5" d="M-53-31Q-43-43-29-37M22-37Q37-43 46-31M-42 41Q-43 34-35 33M33 33Q41 33 40 41"/>
<path stroke-width="6" d="M-37 38Q0 49 36 38C25 85-25 85-37 38Z"/>
<path fill="PPR" stroke="none" d="M-22 59Q-8 44 0 55Q8 47 21 59Q1 79-22 59Z"/></g>
</g>
<g transform="translate(141 333) rotate(-15) scale(.80)">@ORANGE@</g>
<path d="M126 273Q130 219 66 234Q83 283 126 273Z" stroke-width="4"/>
<path d="M126 272L94 249" stroke="PPR" stroke-width="4"/>
<g transform="translate(97 114) rotate(9) scale(1.14)">@STAR@</g>
<g transform="translate(518 301) rotate(-8) scale(.90)">@STAR@</g>
<g transform="translate(68 179)">@SPARK@</g>
<g transform="translate(330 43) scale(.82)">@SPARK@</g>
<g transform="translate(481 177)">@SPARK@</g>
<path fill="none" d="M149 96L131 69M166 88L166 47M498 225L526 207M507 245L549 241"/>
"#;

const BAKE: &str = r#"
<ellipse cx="305" cy="373" rx="211" ry="24" stroke="none"/>
<path fill="ACC" d="M64 314C70 364 168 387 285 387C390 387 500 364 514 314Z"/>
<ellipse cx="289" cy="314" rx="225" ry="57" fill="PPR"/>
<path fill="none" stroke-width="5" d="M114 320C147 355 404 368 469 320"/>
<ellipse cx="299" cy="321" rx="159" ry="26" stroke="none"/>
<g transform="rotate(-7 282 219)">
 <path d="M171 150C102 58 294 8 346 44C434 24 557 119 453 187L449 298Q448 330 409 330H180Z"/>
 <path fill="ACC" d="M171 150C83 78 237 21 316 43C410 25 517 119 417 179L421 296Q414 334 385 332H172Q143 326 143 289Z"/>
 <path fill="PPR" stroke-width="7" d="M173 170C95 115 173 46 277 62C393 35 488 145 397 175L399 294Q399 312 380 312H183Q160 312 160 290L161 181Z"/>
 <path d="M160 178Q174 176 184 164M388 164Q392 171 400 175M273 62Q298 64 316 75" stroke-width="6" fill="none"/>
 <path stroke-width="5" fill="ACC" d="M237 139C221 127 230 101 271 105C294 81 353 99 326 121C362 143 314 161 289 153C257 164 211 158 237 139Z"/>
 <rect x="246" y="102" width="68" height="38" rx="9" transform="rotate(-11 280 122)" fill="PPR" stroke-width="5"/>
 <g transform="translate(282 216) scale(1.02)">@FACE@</g>
 <path fill="none" stroke-width="6" d="M185 212L195 207M190 194L191 194M352 100L362 108M378 123L378 124M355 271L363 263M358 286L359 286M199 273L200 273M211 279L215 285"/>
</g>
<g transform="translate(71 196) rotate(-12) scale(1.22)">@STAR@</g>
<g transform="translate(518 90) rotate(9) scale(.85)">@STAR@</g>
<g transform="translate(198 39) scale(.76)">@SPARK@</g>
<g transform="translate(533 264)">@SPARK@</g>
<g transform="translate(101 253)">@SPARK@</g>
<path stroke-width="8" fill="none" d="M88 113L59 94M111 93L89 60M500 195L531 176M507 216L550 214"/>
"#;

const PASTRY: &str = r#"
<ellipse cx="302" cy="369" rx="200" ry="22" stroke="none"/>
<g transform="rotate(-5 299 222)">
 <path d="M74 212Q49 303 234 344Q225 290 167 201Z" fill="ACC"/>
 <path d="M117 139C44 174 64 280 124 291C172 301 167 258 208 222Z" fill="PPR"/>
 <path d="M209 95C139 73 66 184 125 249Q160 282 224 231Z" fill="ACC"/>
 <path d="M526 212Q551 303 366 344Q375 290 433 201Z" fill="ACC"/>
 <path d="M483 139C556 174 536 280 476 291C428 301 433 258 392 222Z" fill="PPR"/>
 <path d="M391 95C461 73 534 184 475 249Q440 282 376 231Z" fill="ACC"/>
 <path d="M190 226C155 182 145 57 239 51Q301 42 352 51C449 61 445 170 407 226Q383 271 327 249Q293 241 258 252Q217 265 190 226Z" fill="PPR"/>
 <path d="M210 104Q226 81 252 80M265 78L270 78M364 85Q380 93 387 111M138 221Q120 187 143 158M468 203Q474 172 448 141M95 213Q94 236 109 249M503 216Q505 243 484 262M169 301L179 307M432 301L414 314" fill="none" stroke-width="6"/>
 <g transform="translate(298 154) scale(1.09)">@FACE_WINK@</g>
</g>
<g transform="translate(70 116) rotate(-8)">@STAR@</g>
<g transform="translate(528 86) rotate(9) scale(1.02)">@STAR@</g>
<g transform="translate(297 306)">@SPARK@</g>
<g transform="translate(81 333) scale(.88)">@SPARK@</g>
<g transform="translate(523 309)">@SPARK@</g>
<path d="M141 99L119 67M171 73L158 39M437 59L453 30M460 72L482 53"/>
"#;

const PIE: &str = r#"
<ellipse stroke="none" cx="304" cy="363" rx="222" ry="25"/>
<g transform="rotate(-7 301 237)">
 <path d="M73 302Q43 293 77 258Q50 243 90 215Q66 195 111 176Q91 152 139 141Q125 114 174 113Q165 83 213 92Q210 61 256 79Q259 48 300 75Q309 45 344 79Q359 52 387 92Q407 68 426 113Q450 93 461 141Q488 127 489 176Q519 167 510 215Q541 212 523 258Q554 261 527 302Q306 398 73 302Z" fill="ACC"/>
 <path d="M77 258Q81 278 98 289M90 215Q90 236 105 250M111 176Q107 196 119 213M139 141Q131 161 139 179M174 113Q162 131 166 150M213 92Q198 107 199 127M256 79Q238 91 235 111M300 75Q281 83 273 102M344 79Q324 83 313 100M387 92Q366 92 352 107M426 113Q406 109 389 121M461 141Q441 133 423 141M489 176Q471 164 452 168M510 215Q495 200 475 201M523 258Q511 240 491 237M527 302Q519 283 500 275" fill="none" stroke-width="5"/>
 <path d="M108 298C122 60 465 38 492 299Q284 351 108 298Z" fill="PPR"/>
 <path d="M129 302Q291 330 472 296Q285 348 129 302Z" stroke-width="3"/>
 <path d="M173 250L179 237M192 199L194 197M220 175Q231 159 251 157M329 146L338 149M370 170L370 171M409 201L417 213M429 251L430 251M173 285L177 287M244 286L247 290M360 288L365 282M409 278L410 278" stroke-width="6" fill="none"/>
 <g transform="translate(301 219) scale(1.02)">@FACE@</g>
</g>
<g transform="translate(100 117) rotate(-8)">@STAR@</g>
<g transform="translate(534 123) rotate(9) scale(1.08)">@STAR@</g>
<g transform="translate(169 65)">@SPARK@</g>
<g transform="translate(443 41) scale(.85)">@SPARK@</g>
<g transform="translate(35 268) scale(1.1)">@SPARK@</g>
<path d="M67 216L34 209M80 196L54 176M547 202L566 178M556 220L579 209"/>
"#;

const CAKE: &str = r#"
<ellipse stroke="none" cx="304" cy="377" rx="219" ry="19"/>
<g transform="rotate(-5 297 220)">
 <path d="M117 178L376 68Q446 83 470 138L471 327Q339 362 116 362Z" fill="PPR"/>
 <path d="M116 299Q339 299 471 266V301Q353 331 116 331Z" fill="ACC"/>
 <path d="M116 331Q341 331 471 301V327Q333 360 116 362Z"/>
 <path d="M105 169L384 61Q464 75 478 132V205C478 235 440 235 440 206C440 184 414 183 414 206C414 257 377 256 377 213Q376 182 350 188Q301 202 214 201C177 203 210 248 175 247C143 247 171 207 143 207Q99 221 105 169Z" fill="ACC"/>
 <path fill="PPR" d="M105 169L384 61Q464 75 478 132Q341 170 105 169Z"/>
 <path d="M279 129Q261 115 287 104Q282 89 301 89L346 88Q385 104 358 120Q332 139 279 129Z" fill="PPR" stroke-width="6"/>
 <circle cx="320" cy="74" r="35" fill="ACC"/>
 <path d="M323 65Q335 16 383 23" fill="none"/>
 <path stroke="PPR" stroke-width="6" d="M300 71Q301 62 307 59" fill="none"/>
 <g transform="translate(290 235) scale(.72)">@FACE_WINK@</g>
 <path d="M143 270L143 271M159 284L164 279M421 257L424 252M182 145L194 143M390 116L395 108M412 122L413 122M233 138L235 133" stroke-width="6"/>
</g>
<g transform="translate(66 221) rotate(-8)">@STAR@</g>
<g transform="translate(502 76) rotate(9) scale(1.08)">@STAR@</g>
<g transform="translate(190 70)">@SPARK@</g>
<g transform="translate(529 303)">@SPARK@</g>
<path fill="none" d="M110 147L73 128M127 128L111 92M513 203L540 193M515 222L552 228"/>
"#;

const COOKIE: &str = r#"
<ellipse stroke="none" cx="306" cy="378" rx="204" ry="21"/>
<g transform="rotate(-9 300 199)">
 <circle cx="310" cy="213" r="166" fill="ACC"/>
 <path d="M137 193C130 122 192 21 294 26C390 19 457 103 457 181C469 267 404 346 309 357C213 365 128 299 137 193Z" fill="PPR"/>
 <path stroke-width="5" d="M217 108Q217 85 235 84L249 99Q245 120 217 108ZM305 72Q309 43 331 55Q343 68 328 82Q310 86 305 72ZM367 111L378 91Q412 92 395 119Q385 129 367 111ZM166 170L177 151Q200 151 201 173Q185 185 166 170ZM406 179Q407 162 424 160Q445 181 420 192ZM222 305L236 280Q264 274 258 306Q245 321 222 305ZM310 318Q308 296 332 292L346 306Q342 322 310 318ZM378 261Q392 235 407 260L396 281Q368 285 378 261Z"/>
 <path fill="none" stroke-width="6" d="M182 245L191 254M212 266L212 267M283 299L286 294M336 100L334 103M266 68L270 64M281 96L281 97M197 137L199 134M418 217L418 218"/>
 <g transform="translate(296 184) scale(1.13)">@FACE@</g>
</g>
<g transform="translate(72 190) rotate(-8)">@STAR@</g>
<g transform="translate(510 93) rotate(9) scale(1.06)">@STAR@</g>
<g transform="translate(165 57)">@SPARK@</g>
<g transform="translate(490 318) scale(1.18)">@SPARK@</g>
<path fill="none" d="M113 121L79 111M124 103L101 76M494 213L526 198M494 233L544 239"/>
"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_cafe_illustrations_are_self_contained() {
        for kind in [
            "cup", "cold", "fruit", "bake", "pastry", "pie", "cake", "cookie",
        ] {
            let group = draw(kind, "#211", "#ff5733", "#fff8dd");
            assert!(group.starts_with("<g ") && group.ends_with("</g>"));
            assert!(group.contains("#ff5733") && group.contains("#fff8dd"));
            for marker in ["@", "INK", "ACC", "PPR", "href=", "url(", "id="] {
                assert!(!group.contains(marker), "{kind} contains {marker}");
            }
        }
        assert!(draw("cup", "#fff", "url(external)", "#fff").is_empty());
    }
}
