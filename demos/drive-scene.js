/* Mars for the drive on the first page: our rover, the rocks of world.js, a low sun and a lot of dust.
   drive.js decides what happens, this file only shows it. The shapes come from organisers/make_drive.py.
   x is ahead, y is left, z is up, all in metres. */
"use strict";
async function DriveScene(canvas, { rocks, calm = false }) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: false });
  if (!gl) return null;
  const picture = async (name) => { const b = await (await fetch(`drive/${name}`)).blob(); return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }).catch(() => createImageBitmap(b)); };
  const [info, models, groundPicture, roughPicture] = await Promise.all([fetch("drive/models.json").then((a) => a.json()), fetch("drive/models.bin.gz").then((a) => new Response(a.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()), picture("ground.webp"), picture("rough.webp")]);

  /* ---------------------------------------------------------------- numbers */
  const { sin, cos, min, max, abs, hypot, PI, atan2, exp, round } = Math, rad = PI / 180;
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), soft = (v) => { v = clamp(v); return v * v * (3 - 2 * v); }, mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const s = hypot(...a) || 1; return a.map((v) => v / s); };
  const dice = (h) => () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const chance = dice(2027), grid = Float32Array.from({ length: 65536 }, chance);
  function noise(x, y) {                                     // -0.5 to 0.5
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (6 * u - 15) + 10); v = v * v * v * (v * (6 * v - 15) + 10);
    const g = (a, b) => grid[((a & 255) << 8) | (b & 255)]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v) - .5;
  }
  /* Matrices with 4 columns, one after the other, as WebGL wants them. */
  const times = (a, b) => { const m = new Float32Array(16); for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) m[c + r] = a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3]; return m; };
  const shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], turnZ = (a) => [cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], turnY = (a) => [cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1], turnX = (a) => [1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1];
  const through = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[r + 4] * p[1] + m[r + 8] * p[2] + m[r + 12]);

  /* ---------------------------------------------------------------- the place */
  const SUN = unit([cos(33 * rad) * cos(8.2 * rad), sin(33 * rad) * cos(8.2 * rad), sin(8.2 * rad)]), EARTH = unit([cos(61 * rad), sin(61 * rad), Math.tan(10.4 * rad)]);
  const LONG = 40, HALF = 7, TRACKS = [-8, -8, 56, 16];       // the part of the ground that remembers our wheels
  function height(x, y) {                                    // a shallow valley: it is almost flat where the rover may drive
    const side = soft((abs(y) - 7.2) / 11), end = soft((abs(x - 20) - 30) / 25);
    return .30 * noise(x / 6.1, y / 6.1) + .10 * noise(x / 2.1 + 9, y / 2.1) + (side * (1 - .4 * end)) * (1.1 + 2.6 * noise(x / 13 + 40, y / 17) + .8 * noise(x / 4.3, y / 4.3 + 70)) + end * 1.6 * noise(x / 31, y / 31);
  }

  /* ---------------------------------------------------------------- shaders */
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2DShadow;
uniform vec3 eye, sun, rover; uniform mat4 view, sunView; uniform vec2 size; uniform float time, light;
uniform sampler2D groundMap, roughMap, trackMap; uniform sampler2DShadow shadowMap;
`, COMMON = `${HEAD}const float PI = 3.14159265;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
// The air: warm at the horizon, dark above, and bright dust around the sun
vec3 air(vec3 d) {
  float up = clamp(d.z * 1.25, 0., 1.), a = acos(clamp(dot(d, sun), -1., 1.));
  vec3 c = mix(vec3(.034, .020, .021), vec3(.46, .205, .098), pow(1. - up, 3.6));
  return c + vec3(.92, .52, .30) * exp(-pow(a / .30, 1.1)) + vec3(.16, .075, .035) * exp(-a * 1.1) * (1. - up);
}
vec3 haze(vec3 c, vec3 p) { vec3 d = p - eye; float far = length(d); d /= far; d.z = max(d.z, .015); return mix(air(normalize(d)) * .86, c, exp(-far * .0105 - max(0., far - 60.) * .012)); }
float shade(vec3 p, vec3 n, float slack) {               // n: the way the surface looks, so that its own slope makes no shadow
  vec4 s = sunView * vec4(p, 1.); vec3 q = s.xyz * .5 + .5; vec2 edge = smoothstep(vec2(.5), vec2(.46), abs(q.xy - .5)); float inside = edge.x * edge.y;
  if (inside <= 0.) return 1.;
  float turn = hash(gl_FragCoord.xy) * 6.283, sum = 0.; q.z -= slack; vec3 a_ = vec3(sunView[0][0], sunView[1][0], sunView[2][0]), b_ = vec3(sunView[0][1], sunView[1][1], sunView[2][1]), c_ = vec3(sunView[0][2], sunView[1][2], sunView[2][2]);
  vec2 lean = vec2(dot(n, a_) / dot(a_, a_), dot(n, b_) / dot(b_, b_)) * length(c_) / max(.06, dot(n, sun));
  for (int i = 0; i < 8; i++) { float a = turn + float(i) * 2.4, r = sqrt((float(i) + .5) / 8.) * 2.3; vec2 o = vec2(cos(a), sin(a) * 1.6) * r / 2048.; sum += texture(shadowMap, vec3(q.xy + o, q.z + clamp(dot(o, lean), -.004, .004))); }
  return mix(1., sum / 8., inside);
}
vec4 finish(vec3 c) {                                        // as a film would show it
  vec2 u = gl_FragCoord.xy / size; c *= 1.18 * mix(.34, 1., pow(clamp(16. * u.x * u.y * (1. - u.x) * (1. - u.y), 0., 1.), .24)); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .28); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .84); c += (hash(gl_FragCoord.xy + fract(time) * 517.) - .5) * .034; return vec4(c * light, 1.);
}
`;
  const SKY = [`${HEAD} uniform mat3 back; uniform vec2 open; uniform float lift; out vec3 way; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; way = back * vec3((p - vec2(0., lift)) * open, 1.); gl_Position = vec4(p, 1., 1.); }`,
    `${COMMON} in vec3 way; uniform vec3 star; out vec4 colour;
float ridge(float a, float k, float seed) { float h = 0., w = 1.; for (int i = 0; i < 5; i++) { h += w * abs(vnoise(vec2(a * k, seed)) - .5); k *= 2.13; seed += 3.7; w *= .5; } return h; }
void main() {
  vec3 d = normalize(way), c = air(d); float a = acos(clamp(dot(d, sun), -1., 1.)), az = atan(d.y, d.x) + 7., el = asin(d.z);
  vec2 v = d.xy / (d.z + .16); float veil = vnoise(v * vec2(1.1, 2.6) + 3.) * .55 + vnoise(v * vec2(2.7, 7.) + time * .01) * .3 + vnoise(v * vec2(8., 21.)) * .15;
  c *= 1. + (veil - .5) * .55 * smoothstep(.02, .2, el);     // thin clouds of dust
  c += vec3(13., 9.6, 6.6) * smoothstep(.030, .020, a) + vec3(3.2, 2.0, 1.2) * exp(-a / .045);
  vec2 q = d.xy / (1. + d.z) * 210.; float s = hash(floor(q)); vec2 f = fract(q) - .5;
  c += step(.988, s) * smoothstep(.16, .0, length(f)) * smoothstep(.22, .7, d.z) * (.2 + .8 * hash(floor(q) + 9.)) * .55;
  float e = acos(clamp(dot(d, star), -1., 1.)); c += vec3(.95, .97, 1.) * (smoothstep(.0030, .0008, e) * 2.4 + exp(-e / .006) * .5);
  for (int i = 0; i < 3; i++) {                              // mountains, each row closer and darker
    float k = float(i), top = .012 + (.115 - .034 * k) * ridge(az, 1.7 + k * 1.6, 11. + 9. * k) * (1. - .22 * k), in_ = smoothstep(top + .0016, top - .0006, el);
    vec3 low = air(normalize(vec3(d.xy, .03))) * (.80 - .13 * k); c = mix(c, mix(low, air(normalize(vec3(d.xy, .02))) * .9, smoothstep(top, -.01, el) * .75), in_);
  }
  colour = finish(c);
}`];
  const GROUND = [`${HEAD} layout(location = 0) in vec3 place; layout(location = 1) in vec3 normal; out vec3 p, n; void main() { p = place; n = normal; gl_Position = view * vec4(p, 1.); }`,
    `${COMMON} in vec3 p, n; out vec4 colour;
void main() {
  vec3 d = p - eye; float far = length(d); d /= far; vec2 u = p.xy;
  float patch_ = vnoise(u * .21 + 5.) * .6 + vnoise(u * .63) * .4, grit = texture(roughMap, u * 1.9).x;
  vec3 c = mix(texture(groundMap, u * .37).rgb, texture(groundMap, u.yx * .113 + .3).rgb, .45); c = pow(c, vec3(2.2)) * vec3(.84, .80, .76);
  c *= mix(.62, 1.28, smoothstep(.25, .75, patch_)) * (.86 + .28 * vnoise(u * 9.));
  // Rough ground: small stones, and ripples from the wind that fade where the ground is stony
  float sandy = smoothstep(.40, .66, patch_), fade = exp(-far * .05), wave = (u.x * .8 + u.y * .6) / .19 + 2.6 * vnoise(u * 1.2) + 6. * vnoise(u * .27 + 8.);
  vec2 slope = (texture(roughMap, u * .71).xy - .5) * 1.5 * (1. - .6 * sandy) + (texture(roughMap, u * 2.3 + .4).xy - .5) * .8 * exp(-far * .22);
  slope += (texture(roughMap, u * .16).xy - .5) * .8;
  slope += vec2(.8, .6) * cos(6.283 * wave) * .075 * sandy * fade * (.4 + 1.2 * vnoise(u * .9 + 31.)); c *= 1. + .05 * sin(6.283 * wave) * sandy * fade;
  vec4 box = vec4(${TRACKS.map((v) => v.toFixed(1))}); vec2 t = (u - box.xy) / box.zw, px = vec2(1.6 / 4096., 1.6 / 1024.);
  if (t.x > .001 && t.y > .001 && t.x < .999 && t.y < .999 && far < 40.) {
    float a = texture(trackMap, t).r, k = exp(-far * .05); slope += k * 1.5 * vec2(texture(trackMap, t + vec2(px.x, 0)).r - texture(trackMap, t - vec2(px.x, 0)).r, texture(trackMap, t + vec2(0, px.y)).r - texture(trackMap, t - vec2(0, px.y)).r); c *= 1. - .42 * a;
  }
  vec3 m = normalize(n - vec3(slope, 0.) * vec3(1., 1., 0.));
  float line = smoothstep(.10, .07, abs(u.x - ${LONG}.)) * step(abs(u.y), 6.7) * smoothstep(.28, .5, vnoise(u * 7.) * .6 + vnoise(u * 23.) * .4); c = mix(c, vec3(.78, .74, .70), line);
  float lit = shade(p + n * .01, n, .00022), sunny = max(0., dot(m, sun)), toSun = pow(max(0., dot(d, sun)), 5.);
  vec3 up = air(vec3(0, 0, 1)) * 1.6 + vec3(.115, .066, .046);
  vec3 r = c * (up * (.75 + .25 * m.z) + vec3(6.4, 4.1, 2.45) * sunny * lit * (1. + .5 * toSun));
  vec2 b = mat2(cos(rover.z), -sin(rover.z), sin(rover.z), cos(rover.z)) * (u - rover.xy); r *= 1. - .62 * exp(-dot(b * b, vec2(7., 9.))) - .0;
  r += vec3(1., .62, .36) * lit * toSun * .10 * smoothstep(.0, .2, sunny);   // dust shines when the sun is behind it
  colour = finish(haze(r, p));
}`];
  const PAINT = { body: [.60, .575, .54, .5], wheel: [.44, .016, .012, .6], arm_dark: [.028, .030, .035, .45], arm_metal: [.52, .53, .55, .3], arm_blue: [.02, .085, .29, .4], gripper_orange: [.85, .20, .012, .45], gripper_dark: [.03, .03, .035, .45], cam_lens: [.006, .006, .014, .08], small: [.05, .05, .055, .5] };
  const paints = info.paints.map((n) => PAINT[n]).concat([[.42, .39, .36, .5], [.9, .22, .02, .5]]), ROCK = 20;
  const THING_V = (rest) => `${HEAD} layout(location = 0) in vec4 place; layout(location = 1) in vec4 normal; layout(location = 2) in vec2 more; layout(location = 3) in vec4 where; layout(location = 4) in vec4 form;
uniform mat4 move; uniform float scale; out vec3 p, n, o; out float open_; flat out int paint;
void main() { float c = cos(form.w), s = sin(form.w); mat3 r = mat3(c, s, 0, -s, c, 0, 0, 0, 1); o = place.xyz * scale * form.xyz; p = (move * vec4(r * o + where.xyz, 1.)).xyz; n = mat3(move) * (r * (normal.xyz / form.xyz)); o += where.w; open_ = more.x; paint = int(more.y * 255. + .5) + int(where.w > 0.) * ${ROCK}; gl_Position = ${rest}; }`;
  const THING = [THING_V("view * vec4(p, 1.)"), `${COMMON} in vec3 p, n, o; in float open_; flat in int paint; out vec4 colour; uniform vec4 paints[${paints.length}]; uniform float glow;
float spec(vec3 n, vec3 v, vec3 l, float r) { vec3 h = normalize(v + l); float a = r * r, k = max(dot(n, h), 0.), d = k * k * (a * a - 1.) + 1.; return a * a / (PI * d * d) * .25 / max(.12, dot(l, h) * dot(l, h) * (r + .5)); }
void main() {
  vec3 d = normalize(p - eye), m = normalize(n), c; float rough, dust; if (dot(m, d) > 0.) m = -m;
  if (paint >= ${ROCK}) {
    vec3 w = pow(abs(m), vec3(4.)); w /= w.x + w.y + w.z; vec2 a = texture(roughMap, o.yz * .8).xy - .5, b = texture(roughMap, o.xz * .8).xy - .5, e = texture(roughMap, o.xy * .8).xy - .5;
    m = normalize(m - .9 * (w.x * vec3(0, a) + w.y * vec3(b.x, 0, b.y) + w.z * vec3(e, 0))); float t = vnoise(o.xy * 3.1 + o.z * 2.) * .5 + vnoise(o.yz * 11. + o.x * 9.) * .3 + vnoise(o.xz * 37.) * .2;
    c = mix(vec3(.088, .046, .034), vec3(.235, .115, .075), t); rough = .8; dust = smoothstep(.45, .95, m.z + (t - .5) * .7) * .75;
  } else { vec4 k = paints[paint]; c = k.rgb; rough = k.a; float t = vnoise(p.xy * 31. + p.z * 23.) * .6 + vnoise(p.yz * 90. + p.x * 50.) * .4; dust = clamp(smoothstep(.2, 1., m.z) * .5 + (t - .42) * .5, 0., .7) * (paint == ${info.paints.indexOf("cam_lens")} ? .1 : 1.); }
  c = mix(c, vec3(.30, .135, .072), dust); rough = mix(rough, .9, dust);
  float lit = shade(p + m * .012, normalize(n) * sign(dot(n, m)), .00035), sunny = max(0., dot(m, sun)), edge = pow(1. - max(0., -dot(m, d)), 4.);
  vec3 up = air(vec3(0, 0, 1)) * 1.6 + vec3(.115, .066, .046), low = vec3(.17, .075, .038), around = mix(low, up * 1.15, m.z * .5 + .5) + air(normalize(vec3(m.xy, .12))) * .34;
  vec3 r = c * (around * open_ + vec3(6.4, 4.1, 2.45) * sunny * lit) + vec3(6.4, 4.1, 2.45) * sunny * lit * spec(m, -d, sun, rough) * .6 + air(normalize(reflect(d, m) * vec3(1, 1, .5) + vec3(0, 0, .3))) * edge * open_ * .35 * (1. - rough * .6);
  if (paint == ${info.paints.length + 1}) r += vec3(5., 1.7, .35) * glow;
  colour = finish(haze(r, p));
}`];
  const SHADOW = [THING_V("sunView * vec4(p, 1.)"), "#version 300 es\nprecision mediump float; void main() {}"];
  // Dust, light and the signal: soft round spots. Alpha 0 adds light, alpha 1 covers what is behind.
  const SPOT = [`${HEAD} layout(location = 0) in vec4 place; layout(location = 1) in vec4 tint; out vec4 c; void main() { gl_Position = view * vec4(place.xyz, 1.); gl_PointSize = clamp(place.w * size.y / gl_Position.w, 1., 900.); c = tint; }`,
    `${COMMON} in vec4 c; out vec4 colour; void main() { float r = length(gl_PointCoord - .5) * 2., k = c.a > 0. ? pow(max(0., 1. - r), 1.6) : exp(-r * r * 5.) * smoothstep(1., .7, r); colour = vec4(c.rgb * k * light, c.a * k * light); }`];
  // The sun shines into the lens
  const VEIL = [`${HEAD} void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`,
    `${COMMON} uniform vec3 at; out vec4 colour; void main() { vec2 d = (gl_FragCoord.xy / size - at.xy) * vec2(size.x / size.y, 1.); float r = length(d);
  vec3 c = vec3(1., .66, .40) * (exp(-r * 2.6) * .17 + exp(-r * 9.) * .24) + vec3(1., .55, .28) * exp(-abs(d.y) * 60.) * exp(-abs(d.x) * 1.7) * .16;
  colour = vec4(c * at.z * light, 0.); }`];
  const STAMP = ["#version 300 es\nlayout(location = 0) in vec4 place; out vec2 u; void main() { u = place.zw; gl_Position = vec4(place.xy, 0., 1.); }", "#version 300 es\nprecision highp float; in vec2 u; out vec4 c; void main() { float e = smoothstep(1., .72, abs(u.x)); c = vec4(e * (.62 + .38 * smoothstep(-.2, .35, cos(u.y * 6.283 / .062 + abs(u.x) * 2.4)))); }"];

  function program([v, f]) {
    const p = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); return p;
  }
  const programs = Object.fromEntries(Object.entries({ sky: SKY, ground: GROUND, thing: THING, shadow: SHADOW, spot: SPOT, veil: VEIL, stamp: STAMP }).map(([k, v]) => [k, program(v)]));
  for (const [name, p] of Object.entries(programs)) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(name, gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s))); return null; }
    const places = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; places[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
    programs[name] = { p, ...places }; gl.useProgram(p); ["groundMap", "roughMap", "trackMap", "shadowMap"].forEach((n, i) => gl.uniform1i(places[n] ?? null, i));
  }
  gl.useProgram(programs.thing.p); gl.uniform4fv(programs.thing.paints, paints.flat());

  /* ---------------------------------------------------------------- pictures */
  const much = gl.getExtension("EXT_texture_filter_anisotropic");
  function texture(slot, source, inner, w, h, format, type) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); const P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (source) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (much) gl.texParameterf(gl.TEXTURE_2D, much.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    else { gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, type, null); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    return t;
  }
  texture(0, groundPicture); texture(1, roughPicture);
  const trackMap = texture(2, null, gl.R8, 4096, 1024, gl.RED, gl.UNSIGNED_BYTE), shadowMap = texture(3, null, gl.DEPTH_COMPONENT24, 2048, 2048, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const frame = (point, t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, t, 0); return f; };
  const trackFrame = frame(gl.COLOR_ATTACHMENT0, trackMap), shadowFrame = frame(gl.DEPTH_ATTACHMENT, shadowMap); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  /* ---------------------------------------------------------------- shapes */
  const buffer = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; };
  function shape(points, faces, from, first, count, places) {
    const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, points); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, from); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 12, from + 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, 12, from + 6);
    if (places) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer(new Float32Array(places))); for (const [n, o] of [[3, 0], [4, 16]]) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(n, 1); } }
    gl.bindVertexArray(null); return { v, first, count, many: places ? places.length / 8 : 0 };
  }
  gl.bindVertexArray(null);
  const points = buffer(new Uint8Array(models, 0, info.faces)), faces = buffer(new Uint8Array(models, info.faces), gl.ELEMENT_ARRAY_BUFFER), part = (name, places) => { const q = info.parts[name]; return shape(points, faces, q.corner, q.face, q.count, places); };
  const rover = Object.fromEntries(["body", "arm", "LF", "RF", "LB", "RB"].map((n) => [n, part(info.steer[n] ? "wheel" : n)]));

  /* Rocks: those of world.js are exactly where the rover can hit them. All others lie outside, or are too small to matter. */
  const big = Array.from({ length: 6 }, () => []), small = Array.from({ length: 6 }, () => []);
  const lay = (list, x, y, s, tall) => { const k = Math.floor(chance() * 6); list[k].push(x, y, height(x, y) - s * tall * .10, .01 + chance() * 60, s, s, s * tall, chance() * 6.283); };
  for (const r of rocks) lay(big, r.x, r.y, r.size * 1.02, .72 + .5 * r.look);
  const free = (x, y, s) => rocks.every((r) => hypot(r.x - x, r.y - y) > r.size + s + .1);
  for (let i = 0; i < 74; i++) { const x = -14 + 74 * chance(), left = chance() < .5 ? -1 : 1, s = .35 + chance() ** 2 * 1.25; lay(big, x, left * (7.5 + s + chance() ** 1.6 * 15), s, .6 + .5 * chance()); }
  for (let i = matchMedia("(pointer: coarse)").matches ? 700 : 0; i < 1500; i++) { const x = -14 + 72 * chance(), y = (chance() * 2 - 1) * (chance() < .6 ? 7.5 : 22), s = .016 * exp(chance() ** 2.4 * (abs(y) > 7.4 ? 3.2 : 1.7)); if (free(x, y, s)) lay(small, x, y, s, .6 + .5 * chance()); }
  for (let i = 0; i < 420; i++) { const a = chance() * 6.283, d = 26 + chance() ** 1.5 * 95, x = 20 + d * 1.2 * cos(a), y = d * sin(a), s = .15 * exp(chance() ** 2 * 2.4); if (abs(y) > 9 || abs(x - 20) > 34) lay(small, x, y, s, .6 + .5 * chance()); }
  const rockShapes = big.map((p, i) => part(`rock${i}`, p)).filter((s) => s.many).concat(small.map((p, i) => part(`stone${i}`, p)).filter((s) => s.many));

  /* The finish: two poles with a lamp on top, 14 m apart */
  const boxPoints = new DataView(new ArrayBuffer(24 * 12)), boxFaces = new Uint16Array(36);
  for (let f = 0; f < 6; f++) { const a = f >> 1, s = f & 1 ? 1 : -1; for (let c = 0; c < 4; c++) { const i = f * 4 + c, p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = c & 1 ? 1 : -1; p[(a + 2) % 3] = c & 2 ? 1 : -1; p.forEach((v, k) => boxPoints.setInt16(i * 12 + k * 2, v * info.unit / 2, true)); boxPoints.setUint8(i * 12 + 6, 230); boxPoints.setInt8(i * 12 + 8 + a, s * 127); } boxFaces.set([0, 1, 2, 1, 3, 2].map((v) => v + f * 4), f * 6); }
  const withPaint = (n) => { const d = new Uint8Array(boxPoints.buffer.slice(0)); for (let i = 0; i < 24; i++) d[i * 12 + 7] = n; return buffer(d); }, boxIndex = buffer(boxFaces, gl.ELEMENT_ARRAY_BUFFER);
  const lampAt = [6.7, -6.7].map((y) => [LONG, y, height(LONG, y) + 2.5]);
  const poles = shape(withPaint(info.paints.length), boxIndex, 0, 0, 36, lampAt.flatMap(([x, y, z]) => [x, y, z - 1.3, 0, .055, .055, 2.6, .3])), lampShapes = shape(withPaint(info.paints.length + 1), boxIndex, 0, 0, 36, lampAt.flatMap(([x, y, z]) => [x, y, z + .06, 0, .15, .15, .16, .3]));

  /* The ground: fine squares where we drive, and larger and larger ones around them */
  const line = (a, b, step, more, grow) => { const v = []; for (let x = a; x < b + .001; x += step) v.push(x); let s = step; for (let i = 0; i < more; i++) { s *= grow; v.push(v.at(-1) + s); v.unshift(v[0] - s); } return v; };
  const X = line(-9, 47, .28, 26, 1.17), Y = line(-10, 10, .28, 28, 1.17), land = new Float32Array(X.length * Y.length * 6), order = new Uint32Array((X.length - 1) * (Y.length - 1) * 6);
  X.forEach((x, i) => Y.forEach((y, j) => { const e = .12, n = unit([(height(x - e, y) - height(x + e, y)) / (2 * e), (height(x, y - e) - height(x, y + e)) / (2 * e), 1]); land.set([x, y, height(x, y), ...n], (i * Y.length + j) * 6); }));
  for (let i = 0, k = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) { const a = i * Y.length + j, b = a + Y.length; order.set([a, b, a + 1, b, b + 1, a + 1], k); k += 6; }
  const landShape = gl.createVertexArray(); gl.bindVertexArray(landShape); buffer(land); buffer(order, gl.ELEMENT_ARRAY_BUFFER); for (const n of [0, 1]) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 3, gl.FLOAT, false, 24, n * 12); }

  /* Spots and stamps change with every picture */
  const SPOTS = 520, spots = new Float32Array(SPOTS * 8), spotShape = gl.createVertexArray(); gl.bindVertexArray(spotShape); const spotBuffer = buffer(spots, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (const n of [0, 1]) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 4, gl.FLOAT, false, 32, n * 16); }
  const stampShape = gl.createVertexArray(); gl.bindVertexArray(stampShape); const stampBuffer = buffer(new Float32Array(4 * 6 * 4), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null); const empty = gl.createVertexArray();
  const motes = Array.from({ length: 170 }, () => [chance() * 14, chance() * 14, chance() * 5, .004 + chance() ** 3 * .010, chance()]), puffs = [];

  /* ---------------------------------------------------------------- what remains from one picture to the next */
  let scale = 1, slow = 0, seen = 0, before = null, settled = false, fresh = true, last = null, tilt = [0, 0], drop = 0, steer = 0, head = 0, bump = 0, marks = null;
  function restart() { fresh = true; last = null; puffs.length = 0; }
  function resize() {
    const most = matchMedia("(pointer: coarse)").matches ? 1.1e6 : 2.6e6, w = canvas.clientWidth, h = canvas.clientHeight, sharp = min(window.devicePixelRatio || 1, 2, Math.sqrt(most / max(1, w * h))) * scale;
    const W = max(2, round(w * sharp)), H = max(2, round(h * sharp)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  }

  /* s: what to show. x, y, h: where the rover is; v, way, turn: how it moves; eyes: 0 from outside, 1 through its eyes;
     film: where the camera stands outside {side, far, high, aim}; signal: 0 to 1 while a command flies; light: 0 to 1. */
  function draw(s, now) {
    const dt = last ? clamp((now - last.now) / 1000, 0, .1) : 0, time = now / 1000, moving = calm ? 0 : clamp(abs(s.v) / 1.2); resize();
    const W = canvas.width, H = canvas.height, tall = W / H, c = cos(s.h), n = sin(s.h);

    /* The rover stands on its four wheels */
    const under = (x, y) => height(s.x + x * c - y * n, s.y + x * n + y * c), z = [[.25, .32], [.25, -.32], [-.35, .32], [-.35, -.32]].map(([x, y]) => under(x, y));
    const goal = [-atan2((z[0] + z[1] - z[2] - z[3]) / 2, .6), atan2((z[0] + z[2] - z[1] - z[3]) / 2, .63)], k = last ? 1 - exp(-dt * 9) : 1, rate = (s.turn || 0) * 45 * rad;
    bump = moving * (noise(s.way * 3.1, 7.7) + .6 * noise(s.way * 8.3, 3.1)); tilt = tilt.map((t, i) => mix(t, goal[i], k)); drop = mix(drop, (z[0] + z[1] + z[2] + z[3]) / 4, last ? 1 - exp(-dt * 14) : 1);
    steer = mix(steer, abs(rate) > .01 ? atan2(.3 * rate, max(.2, abs(s.v))) : 0, last ? 1 - exp(-dt * 5) : 1); head = mix(head, (calm ? 0 : .10 * noise(time * .21, 1.5) + .05 * noise(time * .8, 4.5)) + clamp(rate, -1, 1) * .28, last ? 1 - exp(-dt * 2.2) : 1);
    const base = [shift(s.x, s.y, drop - .016 + .012 * bump), turnZ(s.h), turnY(tilt[0] + bump * .022), turnX(tilt[1] + moving * noise(s.way * 4.7, 9.1) * .03)].reduce(times), at = { body: base };
    { const [ax, ay, az] = info.arm; at.arm = [base, shift(ax, ay, az), turnZ(head), turnY(bump * .02), shift(-ax, -ay, -az)].reduce(times); }
    for (const w of ["LF", "RF", "LB", "RB"]) { const p = info.steer[w], q = info.hub[w], a = w[1] === "F" ? steer : -steer; at[w] = [base, shift(p[0], p[1], p[2]), turnZ(a), shift(q[0] - p[0], q[1] - p[1], q[2] - p[2]), turnZ(w[0] === "R" ? PI : 0), turnY((w[0] === "R" ? -1 : 1) * s.way / .13)].reduce(times); }

    /* The camera: somewhere on the ground, or where the rover has its eyes. In between it flies. */
    const f = s.film, e = soft(s.eyes), ways = s.h + f.side, wide = clamp((tall - .55) / 1.1);
    let from = [s.x - f.far * cos(ways), s.y - f.far * sin(ways), 0]; from[2] = max(height(from[0], from[1]) + .22, drop + f.high);
    const aimAt = [s.x - f.aim * mix(.25, 1, wide) * sin(ways), s.y + f.aim * mix(.25, 1, wide) * cos(ways), drop + f.look];
    const inEye = through([shift(s.x, s.y, drop), turnZ(s.h), turnY(tilt[0] * .5 + bump * .012), turnX(tilt[1] * .5)].reduce(times), [-.56, .30, 1.42 + .010 * bump]), ahead = through([shift(s.x, s.y, drop), turnZ(s.h), turnY(tilt[0] * .5 + bump * .007), turnX(tilt[1] * .5)].reduce(times), [5, 0, mix(.42, .62, wide)]);
    const arc = sin(PI * e), eye = mix3(from, inEye, e); eye[2] += arc * .35; const target = mix3(aimAt, ahead, e * mix(e, 1, .35)), roll = (e * -clamp(rate) * .012);
    const open = mix(mix(58, 31, wide), mix(64, 50, wide), e) * rad, look = unit(sub(target, eye)), right = unit(cross(look, [sin(roll), 0, 1])), up = cross(right, look), ty = Math.tan(open / 2), tx = ty * tall, near = .06, far = 700, lift = mix(mix(.60, .16, wide), mix(.36, .14, wide), e);
    const see = times([1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, -lift, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0], [right[0], up[0], -look[0], 0, right[1], up[1], -look[1], 0, right[2], up[2], -look[2], 0, -dot(right, eye), -dot(up, eye), dot(look, eye), 1]);

    /* What the sun sees: 30 m across, seen flat. It moves in whole pixels, so the shadows do not flicker. */
    const sr = unit(cross(SUN, [0, 0, 1])), su = cross(sr, SUN).map((v) => -v), mid = [eye[0] + look[0] * 11, eye[1] + look[1] * 11, .6], RX = 15, RY = 4.4, RZ = 60, snap = (v, r) => round(v / (2 * r / 2048)) * (2 * r / 2048), mx = snap(dot(sr, mid), RX), my = snap(dot(su, mid), RY), mz = dot(SUN, mid);
    const sunSee = new Float32Array([sr[0] / RX, su[0] / RY, -SUN[0] / RZ, 0, sr[1] / RX, su[1] / RY, -SUN[1] / RZ, 0, sr[2] / RX, su[2] / RY, -SUN[2] / RZ, 0, -mx / RX, -my / RY, mz / RZ, 1]);

    /* The wheels leave tracks */
    const prints = ["LF", "RF", "LB", "RB"].map((w) => { const p = through(at[w], [0, 0, 0]); return [p[0], p[1]]; });
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (fresh) { gl.bindFramebuffer(gl.FRAMEBUFFER, trackFrame); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); marks = null; fresh = false; }
    if (!marks || prints.some((p, i) => hypot(p[0] - marks[i][0], p[1] - marks[i][1]) > .02)) {
      if (marks) {
        const quads = []; prints.forEach((p, i) => { const q = marks[i], d = hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / d, (p[1] - q[1]) / d], g = [-u[1] * .062, u[0] * .062], o = .012, A = [q[0] - u[0] * o, q[1] - u[1] * o], B = [p[0] + u[0] * o, p[1] + u[1] * o]; if (d > .6) return;
          const v = (P, k, w) => [((P[0] + g[0] * k - TRACKS[0]) / TRACKS[2]) * 2 - 1, ((P[1] + g[1] * k - TRACKS[1]) / TRACKS[3]) * 2 - 1, k, w], a = v(A, -1, marks.way - o), b = v(A, 1, marks.way - o), e2 = v(B, -1, marks.way + d + o), h = v(B, 1, marks.way + d + o); quads.push(...a, ...b, ...e2, ...b, ...h, ...e2); });
        gl.bindFramebuffer(gl.FRAMEBUFFER, trackFrame); gl.viewport(0, 0, 4096, 1024); gl.useProgram(programs.stamp.p); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(stampShape); gl.bindBuffer(gl.ARRAY_BUFFER, stampBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(quads)); gl.drawArrays(gl.TRIANGLES, 0, quads.length / 4); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      }
      prints.way = (marks?.way || 0) + (marks ? hypot(prints[0][0] - marks[0][0], prints[0][1] - marks[0][1]) : 0); marks = prints;
      if (moving > .1 && !calm) for (const p of prints.slice(2)) if (Math.random() < .55) puffs.push({ p: [p[0], p[1], height(p[0], p[1]) + .05], v: [-c * .25 * s.v + (Math.random() - .5) * .3, -n * .25 * s.v + (Math.random() - .5) * .3, .16 + Math.random() * .2], age: 0, life: 1.3 + Math.random() * 1.5 });
    }

    /* First the shadows, then the picture */
    const things = (P, withRover) => {
      gl.useProgram(P.p); gl.uniformMatrix4fv(P.move, false, shift(0, 0, 0)); gl.uniform1f(P.scale, 1 / info.unit);
      const paint = (q) => { gl.bindVertexArray(q.v); if (q.many) gl.drawElementsInstanced(gl.TRIANGLES, q.count, gl.UNSIGNED_SHORT, q.first, q.many); else gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_SHORT, q.first); };
      rockShapes.forEach(paint); paint(poles); paint(lampShapes); if (!withRover) return;
      for (const [name, q] of Object.entries(rover)) { gl.uniformMatrix4fv(P.move, false, at[name]); gl.bindVertexArray(q.v); gl.vertexAttrib4f(3, 0, 0, 0, 0); gl.vertexAttrib4f(4, 1, 1, 1, 0); gl.drawElements(gl.TRIANGLES, q.count, gl.UNSIGNED_SHORT, q.first); }
    };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame); gl.viewport(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(programs.shadow.p); gl.uniformMatrix4fv(programs.shadow.sunView, false, sunSee); things(programs.shadow, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const pulse = .55 + .45 * sin(time * 3.2);
    for (const P of [programs.sky, programs.ground, programs.thing, programs.spot, programs.veil]) { gl.useProgram(P.p); gl.uniform3fv(P.eye ?? null, eye); gl.uniform3fv(P.sun ?? null, SUN); gl.uniform3f(P.rover ?? null, s.x, s.y, s.h); gl.uniformMatrix4fv(P.view ?? null, false, see); gl.uniformMatrix4fv(P.sunView ?? null, false, sunSee); gl.uniform2f(P.size ?? null, W, H); gl.uniform1f(P.time ?? null, calm ? 1 : time % 1000); gl.uniform1f(P.light ?? null, s.light); }
    gl.useProgram(programs.thing.p); gl.uniform1f(programs.thing.glow, pulse); things(programs.thing, true);
    gl.useProgram(programs.ground.p); gl.bindVertexArray(landShape); gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_INT, 0);
    gl.depthFunc(gl.LEQUAL); gl.useProgram(programs.sky.p); gl.uniformMatrix3fv(programs.sky.back, false, [...right, ...up, ...look]); gl.uniform2f(programs.sky.open, tx, ty); gl.uniform1f(programs.sky.lift, lift); gl.uniform3fv(programs.sky.star, EARTH); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);

    /* Dust in the air, dust from the wheels, the lamps, and the command on its way from Earth */
    let m = 0; const spot = (p, size, r, g, b, a) => { if (m < SPOTS) spots.set([p[0], p[1], p[2], size, r, g, b, a], m++ * 8); }, wrap = (v, r) => ((v % r) + r) % r, perPixel = 1 / ty / 2;
    for (let i = puffs.length; i--;) { const q = puffs[i]; q.age += dt; if (q.age > q.life) { puffs.splice(i, 1); continue; } const a = q.age / q.life; q.v = q.v.map((v, j) => v * (1 - dt * (j === 2 ? 1.4 : 1.1))); q.p = q.p.map((v, j) => v + q.v[j] * dt); const back = max(0, dot(look, SUN)) ** 3, close = clamp((dot(sub(q.p, eye), look) - .9) / 1.6), o = .16 * clamp(a * 6) * (1 - a) * close; spot(q.p, (.22 + .75 * a) * perPixel, o * (.62 + .5 * back), o * (.33 + .3 * back), o * (.2 + .2 * back), o); }
    if (!calm) for (const [x, y, zz, size, b] of motes) { const p = [eye[0] - 7 + wrap(x + time * .22 - eye[0], 14), eye[1] - 7 + wrap(y - time * .31 - eye[1], 14), wrap(zz + .2 * sin(time * .5 + b * 9), 5) + .05], d = sub(p, eye), r = hypot(...d), o = clamp((r - .5) / 1.2) * clamp((7 - r) / 2) * (.05 + .95 * max(0, dot(d, SUN) / r) ** 6) * (.4 + .6 * sin(time * (.6 + b) + b * 40) ** 2); if (dot(d, look) > 0) spot(p, size * 1.8 * perPixel, .95 * o, .6 * o, .36 * o, 0); }
    for (const p of lampAt) spot(p, 1.5 * perPixel, .75 * pulse, .26 * pulse, .05 * pulse, 0);
    if (s.eyes < .5) for (const l of info.lamps) { const p = through(base, [l[0] + .05, l[1], l[2]]); spot(p, .10 * perPixel, .20, .24, .30, 0); }
    if (s.signal > 0 && s.signal < 1.25) { const home = [eye[0] + EARTH[0] * 300, eye[1] + EARTH[1] * 300, eye[2] + EARTH[2] * 300], goal = through(base, info.lens); for (let i = 0; i < 60; i++) { const q = s.signal - i * .0045 * (1 + i * .03); if (q < 0 || q > 1) continue; const h = 1 - (1 - q) ** 2.2, p = mix3(home, goal, h), far = hypot(...sub(p, eye)), o = (1 - i / 60) ** 2 * (i ? .30 : 1); spot(p, (i ? .012 : .034) * far * perPixel * (i ? 1 : 1.5), o, o * .62, o * .38, 0); } }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.useProgram(programs.spot.p); gl.bindVertexArray(spotShape); gl.bindBuffer(gl.ARRAY_BUFFER, spotBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spots, 0, m * 8); gl.drawArrays(gl.POINTS, 0, m);
    const project = (d) => { const w = dot(look, d); return w > 0 ? [.5 + .5 * dot(right, d) / w / tx, .5 + .5 * (dot(up, d) / w / ty + lift), w] : null; }, glare = project(SUN);
    if (glare) { gl.disable(gl.DEPTH_TEST); gl.useProgram(programs.veil.p); gl.uniform3f(programs.veil.at, glare[0], glare[1], clamp(1.35 - .9 * max(abs(glare[0] - .5), abs(glare[1] - .5)))); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.depthMask(true); gl.disable(gl.BLEND);

    /* Too slow? Then with fewer pixels. If that does not help, the screen itself is slow (a phone that saves power), and we go back. */
    if (last && now - last.now < 3000) {
      slow += now - last.now; seen++;
      if (seen > 3 && slow > 700) { const each = slow / seen; if (before && each > before.each * .86) { scale = before.scale; settled = true; } else if (each > 24 && scale > .45 && !settled) { before = { each, scale }; scale *= .75; } else before = null; if (settled) before = null; seen = 0; slow = 0; scene.each = each; }
    }
    last = { now }; const star = project(EARTH); scene.earth = star && [star[0], 1 - star[1]];
  }
  const scene = { draw, restart, height, each: 0, earth: null, get scale() { return scale; } };
  return scene;
}
