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
        "bao" => BAO,
        "kopi" => KOPI,
        "toast" => TOAST,
        "breakfast" => BREAKFAST,
        "carton" => CARTON,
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

// Restaurant artwork is fixed at build time. Only validated ink and accent colours vary.
const BAO: &str = r##"
<g fill="none" stroke="none">
<g transform="scale(2.5 2.210526) translate(120 110)"><g stroke="INK" stroke-linecap="round" stroke-linejoin="round" stroke-width="6">
 <path fill="PPR" d="M-76 7Q-94 3-102-13C-109-27-103-50-97-50Q-83-54-86-32Q-71-43-68-28L-56-19M76 7Q94 3 102-13C109-27 103-50 97-50Q83-54 86-32Q71-43 68-28L56-19"/>
 <path fill="PPR" d="M-72-9Q-65-33-39-41Q-27-59-9-58C5-72 19-64 23-56Q38-63 44-43Q79-28 80 7C84 39 44 50 2 50C-49 50-92 38-72-9Z"/>
 <path fill="none" d="M-39-41q-9 10-9 16M-9-58q-9 6-11 19M22-56q-11 4-14 15M44-43q-6 1-9 7"/>
 <path fill="ACC" d="M-13 9Q2 15 18 6C13 36-6 36-13 9Z" stroke-width="5"/>
 <path fill="none" d="M-30-9v8M30-9v8" stroke-width="10"/>
 <path fill="none" stroke="ACC" d="M-51 7l11-1M42 6l11-1" stroke-width="8"/>
 <path fill="ACC" d="M-60 45C-39 57 41 57 60 45L48 60C27 69-28 69-48 60Z"/>
 <path fill="PPR" d="M-94 25Q-5 44 94 25L74 52Q1 76-74 52Z"/>
 <path fill="none" d="M-16-79Q-25-86-18-92T-17-107M13-79Q4-86 11-92T12-107" stroke-width="5"/>
 </g></g>
</g>"##;

const KOPI: &str = r##"
<g fill="none" stroke="none">
<g transform="scale(2.5 2.210526) translate(120 110)"><g stroke="INK" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="PPR">
 <path fill="#64C7C2" d="M-91 36Q-83 65-32 69Q49 75 72 54Q82 46 83 36Z"/>
 <ellipse cx="-4" cy="35" rx="87" ry="20"/>
 <ellipse cx="-5" cy="36" rx="66" ry="11" fill="INK" stroke="none"/>
 <path d="M42-28C66-54 100-46 103-22C107 8 76 28 40 20L45 6C71 13 89-6 86-19Q80-36 53-13Z"/>
 <path fill="#64C7C2" d="M-42 21V36Q-8 49 24 36V20Z"/>
 <path d="M-83-43C-81 4-60 35-10 35C41 35 61 7 64-43Z"/>
 <path fill="#64C7C2" stroke="none" d="M-78-30Q-13-5 59-30L57-18C30-5-51-5-75-18Z"/>
 <ellipse cx="-9.5" cy="-43" rx="73.5" ry="21"/>
 <ellipse cx="-9" cy="-42" rx="61" ry="13" fill="INK" stroke="none"/>
 <path d="M-56-42Q-49-46-38-46M30-38L38-40" fill="none" stroke="#FFBD32" stroke-width="4"/>
 <path d="M-37-3V5" fill="none" stroke-width="10"/>
 <path d="M10 2Q19-9 28 2" fill="none" stroke-width="6"/>
 <path d="M-21 8Q-8 13 5 6Q-7 35-21 8Z" fill="ACC" stroke-width="5"/>
 <path d="M-54 10L-47 10M29 10L36 10" stroke="ACC" stroke-width="7"/>
 <path d="M-10-46C2-72-30-76-6-105C-14-80 19-74-10-46ZM-34-52C-26-71-48-74-29-92C-36-76-12-70-34-52ZM16-51C29-69 7-75 28-92C19-72 44-72 16-51Z" stroke="none" fill="ACC"/>
</g></g>
</g>"##;

const TOAST: &str = r##"
<g fill="none" stroke="none">
<g transform="scale(2.5 2.210526) translate(120 110)"><g stroke="INK" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="PPR">
 <path d="M-51 26Q-85 21-100-12C-115-42-92-50-88-25Q-74-32-76-12L-53-4ZM51 26Q85 21 100-12C115-42 92-50 88-25Q74-32 76-12L53-4Z"/>
 <path fill="ACC" d="M-64-25Q-91-55-58-79C-33-97 33-97 58-79Q91-55 64-25V50Q64 67 48 67H-48Q-64 67-64 50Z"/>
 <path fill="PPR" d="M-51-30Q-76-51-48-69C-30-80 30-80 48-69Q76-51 51-30V44Q51 53 42 53H-42Q-51 53-51 44Z" stroke-width="4"/>
 <path fill="#FFBD32" stroke="none" d="M-44-33C-67-56-36-70-3-70Q44-70 48-52Q54-42 44-31V27Q44 46 31 46H-31Q-44 46-44 28Z"/>
 <path fill="PPR" stroke="none" d="M-27-51L3-65L29-50V-36C27-29 21-31 17-29Q12-26 12-19C9-10 0-12-1-21C-3-34-30-23-27-42Z"/>
 <path d="M-25-55L-23-42L4-32L28-45V-58" fill="#FFBD32" stroke-width="4.5"/>
 <path d="M-25-55L-1-67Q1-68 5-67L28-58L5-45Z" stroke-width="4.5"/>
 <path d="M5-45L4-33" stroke-width="4"/>
 <path d="M-24-7V2M24-7V2" fill="none" stroke-width="10"/>
 <path d="M-14 9Q1 13 14 7C9 34-8 34-14 9Z" fill="ACC" stroke-width="5"/>
 <path d="M-37 10L-29 10M29 10L37 10" stroke="ACC" stroke-width="7"/>
 <path d="M-39-39L-37-41M36-31L37-29M25 34L28 32M-28 31L-27 33" fill="none" stroke="PPR" stroke-width="5"/>
</g></g>
</g>"##;

const BREAKFAST: &str = r##"
<g fill="none" stroke="none">
<g transform="scale(1.2 1.5)"><g fill="PPR" stroke="INK" stroke-width="5.8" stroke-linecap="round" stroke-linejoin="round">
<path fill="INK" d="M40 215c-4-15 52-22 118-23l160 23 133 7c-7 22-127 49-172 46-41-4-65-25-112-25-70-1-122-10-127-28Z"/>
<path fill="#64C7C2" d="M34 181Q55 237 158 236q123 2 151-54"/>
<ellipse cx="172" cy="180" rx="138" ry="39"/>
<path fill="#64C7C2" stroke="none" d="M51 180q18-23 114-23 95-1 118 20-52-10-119-7-69 1-113 10Z"/>
<ellipse cx="171" cy="184" rx="86" ry="22" fill="INK"/>
<path d="M65 192q22 11 59 14m-9-7 10 2" fill="none" stroke-width="3.5"/>
<g transform="rotate(6 175 126)">
<path d="M113 107C35 52 16 164 115 160l2-16C48 149 58 87 110 127Z"/>
<path d="M99 117c-35-33-65 20-3 32" stroke="#64C7C2" fill="none" stroke-width="5"/>
<path d="M134 173v14c0 17 82 18 82 0v-15Z"/>
<path d="M86 88c4 78 29 99 87 99 57-1 79-23 88-99Z"/>
<path d="M91 106c29 26 137 29 165-1l-2 15c-42 25-121 25-163 1Z" fill="#64C7C2" stroke="none"/>
<path d="M99 129q16 56 66 53c-38-13-42-28-47-48Z" fill="#64C7C2" stroke="none"/>
<ellipse cx="173.5" cy="87" rx="88" ry="25.7"/>
<ellipse cx="173" cy="88" rx="75" ry="17.7" fill="INK" stroke="none"/>
<path d="M114 88q10-7 32-8m71 13 7-2" stroke="#FFBD32" fill="none" stroke-width="4.5"/>
<ellipse transform="rotate(6 152 147)" cx="152" cy="147" rx="7.6" ry="12" fill="INK" stroke="none"/>
<circle cx="155" cy="143" r="2.6" stroke="none"/>
<path d="M193 146q6-15 17-2m-46 13q11 14 23-1" fill="none"/>
<g fill="ACC" stroke="none"><ellipse cx="137" cy="157" rx="9" ry="4.6"/><ellipse cx="220" cy="154" rx="9" ry="4.6"/></g>
</g>
<g fill="ACC" stroke="none">
<path d="M171 84c18-37-46-47 15-81-31 34 27 47-15 81Z"/>
<path d="M143 74c11-22-35-34 6-56-19 24 20 35-6 56ZM197 83c20-23-19-30 20-57-12 20 16 35-20 57Z"/>
</g>
<g transform="translate(2 0)">
<g transform="translate(8 62)">
<path d="M238 133v18q0 9 11 13l46 25q13 8 31 2l112-44q13-7 11-16l-2-15Z" fill="ACC"/>
<path d="M248 155l52 28q10 5 22 0l117-45" fill="none" stroke="#FFBD32" stroke-width="5"/>
<path d="M245 144q-14-9 1-19l108-42c27-11 42-1 44 9q20-4 25 12 23-3 24 13 1 9-15 15l-106 42q-19 8-35-3Z"/>
<path d="M269 165v7m9-2v6m36 5v5m90-32v5m10-9v6" stroke-width="3.5"/>
</g>
<g transform="translate(-4 32)">
<path d="M238 133v18q0 9 11 13l46 25q13 8 31 2l112-44q13-7 11-16l-2-15Z" fill="ACC"/>
<path d="M248 155l52 28q10 5 22 0l117-45" fill="none" stroke="#FFBD32" stroke-width="5"/>
<path d="M245 144q-14-9 1-19l108-42c27-11 42-1 44 9q20-4 25 12 23-3 24 13 1 9-15 15l-106 42q-19 8-35-3Z"/>
<path d="M269 165v7m9-2v6m36 5v5m90-32v5m10-9v6" stroke-width="3.5"/>
</g>
<g transform="translate(0 0)">
<path d="M238 133v18q0 9 11 13l46 25q13 8 31 2l112-44q13-7 11-16l-2-15Z" fill="ACC"/>
<path d="M248 155l52 28q10 5 22 0l117-45" fill="none" stroke="#FFBD32" stroke-width="5"/>
<path d="M245 144q-14-9 1-19l108-42c27-11 42-1 44 9q20-4 25 12 23-3 24 13 1 9-15 15l-106 42q-19 8-35-3Z"/>
<path d="M269 165v7m9-2v6m36 5v5m90-32v5m10-9v6" stroke-width="3.5"/>
</g>
<path fill="#FFBD32" stroke="none" d="M253 137q-5-8 12-12l93-35q28-9 35 8 21-1 23 13 21 3 16 14l-111 44q-13 3-24-6Z"/>
<path d="M258 130l13-5m1 16 89-35m-78 42 98-38m-84 45 82-33m-67 39 94-38m-39 25 9-4" fill="none" stroke-width="3.5" stroke="ACC"/>
<g fill="INK" stroke="none">
<circle cx="272" cy="132" r="2.8"/><circle cx="282" cy="125" r="2.2"/><circle cx="370" cy="99" r="2.8"/><circle cx="388" cy="116" r="2.7"/><circle cx="398" cy="111" r="2"/><circle cx="321" cy="151" r="3"/>
</g>
<path d="M308 131q-15 2-11-6t32-11l27 4q34 1 28 12-3 5-13 6l-35 14q-18 5-26-3t8-12Z" stroke="none"/>
<path d="M309 111v13l29 14 37-14-1-15-28-11Z" fill="#FFBD32" stroke-width="4.5"/>
<path d="M309 111l28 12 37-14-29-12Z" stroke-width="4.5"/>
<path d="M338 124v12" stroke-width="4"/>
<path d="M335 109l10-3" stroke="#FFBD32" stroke-width="4"/>
</g>
<g fill="ACC" stroke="none">
<path d="M69 14q5 30 29 32-24 3-29 33-5-30-30-33 25-2 30-32ZM457 49q4 27 25 30-21 4-25 30-4-26-25-30 21-3 25-30ZM191 222q4 18 20 22-16 2-20 23-3-21-20-23 17-4 20-22Z"/>
</g>
<path d="M304 73l-8-23m30 17 9-32m8 35 19-14m98 105 16-9m-8 31 17 4M16 129l14 6m-19-30 16 7" fill="none" stroke-width="6.5"/>
<path d="M284 26q3 14 17 17-14 1-17 18-3-17-16-18 13-3 16-17" transform="translate(-23 -3)" fill="#64C7C2" stroke="none"/>
</g></g>
</g>"##;

const CARTON: &str = r##"
<g fill="none" stroke="none">
<g transform="scale(1.68 1.176) translate(-81 -340)">
 <path d="M112 460L170 406L405 423L350 475Z" fill="PPR"/><path d="M112 460L170 406L405 423L350 475Z" fill="ACC" opacity=".24"/>
 <path d="M170 407L366 414L350 471L112 460Z" fill="PPR"/>
 <path fill="INK" opacity=".13" d="M148 424L243 444L316 418L250 452Z"/>
 <path fill="PPR" d="M112 462L116 439Q150 410 185 430L223 449L252 451L292 431Q315 415 350 440V472Z"/>
 <path fill="PPR" d="M179 412L184 399Q195 382 211 387L340 394Q357 392 367 418Z"/><path fill="ACC" opacity=".24" d="M179 412L184 399Q195 382 211 387L340 394Q357 392 367 418Z"/>
 <path fill="ACC" d="M235 402L307 406L306 411L235 407Z"/>
 <path d="M343 473L365 419L405 423L409 440L379 466Z" fill="PPR"/><path d="M343 473L365 419L405 423L409 440L379 466Z" fill="ACC" opacity=".24"/>
 <path fill="PPR" d="M346 465L409 439L390 613L339 649Z"/><path fill="ACC" opacity=".24" d="M346 465L409 439L390 613L339 649Z"/>
 <path fill="INK" fill-opacity=".15" d="M350 472L405 451L352 590Z"/>
 <path fill="INK" d="M404 474L393 599L343 537Z" opacity=".15"/>
 <path d="M379 542L387 484Q397 418 327 409C226 389 156 416 148 443" fill="none" stroke="#49372d" stroke-width="4"/>
 <path d="M378 542L386 484Q396 418 326 409C226 389 156 416 148 443" fill="none" stroke="#ffe1bf" stroke-width="1.7"/>
 <circle cx="378" cy="542" r="6" fill="INK"/>
 <path d="M112 460L350 472L339 649L138 637Z" fill="PPR"/>
 <path d="M112 460L123 461L146 637L138 637Z" fill="#D99560" opacity=".19"/>
 <path d="M350 472L339 649L328 648L344 472Z" fill="INK" opacity=".06"/>
 <path d="M112 462L350 474" stroke="INK" stroke-width="2" opacity=".16"/>
 <circle cx="147" cy="443" r="3" fill="#49372d"/>
</g>
</g>"##;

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
            "cup", "cold", "fruit", "bake", "pastry", "pie", "cake", "cookie", "bao", "kopi",
            "toast", "breakfast", "carton",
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
