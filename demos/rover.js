/* The first screen moves: the arm of the rover follows your mouse or finger, a soft light goes with it, and a click
   or tap sends a wave over the ground. Without this file the same picture just stands still.
   Everything comes from organisers/draw_rover.py. The body is a small picture (how bright, how full and how far away
   each eighth of a letter is), the arm is a model of triangles. We draw the arm in front of the body 60 times per
   second, look for the letters that fit best, and let one letter melt into the next. */
"use strict";
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { cols: COLS, rows: ROWS, left: LEFT, wide: WIDE, flat: FLAT, edges: EDGES, sand: SAND } = ROVER;
  const landing = document.querySelector(".landing"), mars = document.querySelector(".mars"), canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return;
  const WHITE = [255, 255, 255], RED = [235, 70, 45], WARM = [255, 160, 110], SOIL = [235, 100, 52];
  const LAMP = 9;                                            // how far the light reaches, in lines
  const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x)), soft = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

  /* ---- The arm: joints, triangles, pixels ---- */
  const PX = 4, PY = 8, FW = WIDE * PX, FH = ROWS * PY;      // pixels per letter, and all of them
  const depth = new Float32Array(FW * FH).fill(99), light = new Float32Array(FW * FH);
  const parts = ROVER.parts.map((p) => {
    const spots = Float32Array.from(new Int16Array(bytes(p.spots).buffer), (v) => v / 1e4), n = spots.length / 3;
    return { frame: p.frame, paint: p.paint, spots, faces: new Uint16Array(bytes(p.faces).buffer), sky: Float32Array.from(bytes(p.sky), (v) => v / 255), world: new Float32Array(n * 3), screen: new Float32Array(n * 3) };
  });
  const times = (a, b) => {                                  // two moves after each other, each 3 rows of 4 numbers
    const m = new Array(12);
    for (let r = 0; r < 12; r += 4) for (let c = 0; c < 4; c++) m[r + c] = a[r] * b[c] + a[r + 1] * b[c + 4] + a[r + 2] * b[c + 8] + (c === 3 ? a[r + 3] : 0);
    return m;
  };
  function moved({ axis: [x, y, z], slide }, q) {
    if (slide) return [1, 0, 0, x * q, 0, 1, 0, y * q, 0, 0, 1, z * q];
    const c = Math.cos(q), s = Math.sin(q), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, 0, y * x * k + z * s, c + y * y * k, y * z * k - x * s, 0, z * x * k - y * s, z * y * k + x * s, c + z * z * k, 0];
  }
  const [ACROSS, UP] = ROVER.grid;
  function between(table, u, v, k) {                         // the number k of a table, also between its places
    const a = Math.min(Math.floor(u * (ACROSS - 1)), ACROSS - 2), b = Math.min(Math.floor(v * (UP - 1)), UP - 2), s = u * (ACROSS - 1) - a, t = v * (UP - 1) - b, n = a * UP + b;
    return (table[n][k] * (1 - t) + table[n + 1][k] * t) * (1 - s) + (table[n + UP][k] * (1 - t) + table[n + UP + 1][k] * t) * s;
  }
  let box = [0, 0, 0, 0];                                    // where the arm is, in pixels
  function drawArm(u, v, grip) {
    for (let y = box[1]; y < box[3]; y++) depth.fill(99, y * FW + box[0], y * FW + box[2]);
    const q = [0, 1, 2, 3].map((k) => between(ROVER.joints, u, v, k)).concat(grip, grip), at = [];
    ROVER.frames.forEach((f, n) => { const m = times(f.at, moved(f, q[n])); at.push(f.parent < 0 ? m : times(at[f.parent], m)); });
    const [cx, cy, cz] = ROVER.camera, [lx, ly] = ROVER.look, [rx, ry] = ROVER.right, [sx, sy, sz] = ROVER.sun, [ex, ey, ez] = ROVER.rim, [AIR, KEY, EDGE] = ROVER.light;
    let x0 = FW, y0 = FH, x1 = 0, y1 = 0;
    for (const { frame, paint, spots, faces, sky, world, screen } of parts) {
      const m = at[frame];
      for (let i = 0; i < spots.length; i += 3) {
        const a = spots[i], b = spots[i + 1], c = spots[i + 2];
        const x = m[0] * a + m[1] * b + m[2] * c + m[3] - cx, y = m[4] * a + m[5] * b + m[6] * c + m[7] - cy, z = m[8] * a + m[9] * b + m[10] * c + m[11] - cz;
        const far = x * lx + y * ly, big = ROVER.zoom / far;
        world[i] = x; world[i + 1] = y; world[i + 2] = z;
        screen[i] = (ROVER.col - LEFT + big * (x * rx + y * ry)) * PX; screen[i + 1] = (ROVER.horizon - .6 * big * z) * PY; screen[i + 2] = far;
      }
      for (let f = 0; f < sky.length; f++) {
        const a = faces[f * 3] * 3, b = faces[f * 3 + 1] * 3, c = faces[f * 3 + 2] * 3;
        const ax = screen[a], ay = screen[a + 1], bx = screen[b], by = screen[b + 1], dx = screen[c], dy = screen[c + 1];
        const area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
        if (Math.abs(area) < 1e-4) continue;
        const left = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - .5)), right = Math.min(FW - 1, Math.floor(Math.max(ax, bx, dx) - .5));
        const top = Math.max(0, Math.ceil(Math.min(ay, by, dy) - .5)), low = Math.min(FH - 1, Math.floor(Math.max(ay, by, dy) - .5));
        if (left > right || top > low) continue;
        // Which way the triangle looks, and how much light it gets: the same formula as in draw_rover.py.
        const ux = world[b] - world[a], uy = world[b + 1] - world[a + 1], uz = world[b + 2] - world[a + 2], vx = world[c] - world[a], vy = world[c + 1] - world[a + 1], vz = world[c + 2] - world[a + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const size = (nx * world[a] + ny * world[a + 1] + nz * world[a + 2] > 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
        nx *= size; ny *= size; nz *= size;
        const behind = Math.max(0, nx * ex + ny * ey + nz * ez);
        const bright = paint * (AIR * sky[f] * (.6 + .4 * nz) + KEY * Math.max(0, nx * sx + ny * sy + nz * sz) + EDGE * behind * Math.sqrt(behind));
        if (left < x0) x0 = left; if (right > x1) x1 = right; if (top < y0) y0 = top; if (low > y1) y1 = low;
        const s1 = (dy - ay) / area, s2 = (ay - by) / area, t1 = (ax - dx) / area, t2 = (bx - ax) / area, f0 = screen[a + 2], f1 = screen[b + 2] - f0, f2 = screen[c + 2] - f0;
        for (let y = top; y <= low; y++) {
          let w1 = (left + .5 - ax) * s1 + (y + .5 - ay) * t1, w2 = (left + .5 - ax) * s2 + (y + .5 - ay) * t2;
          for (let i = y * FW + left, stop = y * FW + right; i <= stop; i++, w1 += s1, w2 += s2) if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1) {
            const far = f0 + f1 * w1 + f2 * w2;
            if (far < depth[i]) { depth[i] = far; light[i] = bright; }
          }
        }
      }
    }
    box = [x0 & ~1, y0 & ~1, Math.min(FW, (x1 | 1) + 1), Math.min(FH, (y1 | 1) + 1)];
  }

  /* ---- Body and arm together, in eighths of a letter. EW and EH: how many there are. ---- */
  const EW = WIDE * 2, EH = ROWS * 4, all = COLS * ROWS, cells = WIDE * ROWS;
  const place = new Int32Array(EW * EH);                     // the eighths of one letter lie next to each other
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) place[y * EW + x] = ((y >> 2) * WIDE + (x >> 1)) * 8 + (y & 3) * 2 + (x & 1);
  const tone = new Float32Array(EW * EH), full = new Float32Array(EW * EH), far = new Float32Array(EW * EH), wheel = new Float32Array(cells);
  const goalInk = new Float32Array(cells * 8), goalFull = new Float32Array(cells * 8), ink = new Float32Array(cells * 8), cover = new Float32Array(cells * 8);
  const nowTone = new Float32Array(EW * EH), nowFull = new Float32Array(EW * EH), nowFar = new Float32Array(EW * EH), isArm = new Uint8Array(EW * EH);
  let last = [0, 0, EW, EH];
  function put(e) { const i = place[e]; goalInk[i] = nowTone[e] * nowFull[e]; goalFull[i] = nowFull[e]; }
  function join() {
    for (let y = last[1]; y < last[3]; y++) for (let e = y * EW + last[0]; e < y * EW + last[2]; e++) { nowTone[e] = tone[e]; nowFull[e] = full[e]; nowFar[e] = far[e]; isArm[e] = 0; put(e); }
    const [x0, y0, x1, y1] = box.map((v) => v >> 1);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const p = y * 2 * FW + x * 2, e = y * EW + x;
      let n = 0, sum = 0, away = 0;
      for (let k = 0; k < 4; k++) { const i = p + (k & 1) + (k >> 1) * FW; if (depth[i] < 99) { n++; sum += light[i]; away += depth[i]; } }
      if (!n) continue;
      const armTone = Math.pow(Math.min(1, sum / n * 1.4), .75), armFull = n / 4, armFar = away / n, front = armFar < far[e];
      const a = front ? armFull : full[e], b = front ? full[e] : armFull, sumFull = a + b * (1 - a);
      nowTone[e] = ((front ? armTone : tone[e]) * a + (front ? tone[e] : armTone) * b * (1 - a)) / sumFull;
      nowFull[e] = sumFull; nowFar[e] = front ? armFar : far[e]; isArm[e] = front ? 1 : 0;
    }
    last = [Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(EW, x1 + 1), Math.min(EH, y1 + 1)];
    for (let y = Math.max(1, last[1]); y < Math.min(EH - 1, last[3]); y++) for (let x = Math.max(1, last[0]); x < Math.min(EW - 1, last[2]); x++) {
      const e = y * EW + x;
      const d = nowFar[e] - .05, own = isArm[e];             // a dark gap where the arm is in front of something, or behind it
      if (nowFull[e] && ((nowFar[e - 1] < d && own + isArm[e - 1]) || (nowFar[e + 1] < d && own + isArm[e + 1]) || (nowFar[e - EW] < d && own + isArm[e - EW]) || (nowFar[e + EW] < d && own + isArm[e + EW]))) nowTone[e] *= .6;
      put(e);
    }
  }

  /* ---- Which letter fits best? ---- */
  const LETTERS = [...new Set(" " + FLAT + EDGES + SAND + ".+*")], number = (text) => [...text].map((c) => LETTERS.indexOf(c));
  const flat = number(FLAT), edges = number(EDGES), sand = number(SAND), flatPlace = LETTERS.map((_, n) => flat.indexOf(n)), edgePlace = LETTERS.map((_, n) => edges.indexOf(n));
  const heavy = ROVER.ink.map((k) => k.reduce((a, b) => a + b) / 8), most = Math.max(...heavy);
  const shape = ROVER.ink.map((k) => { const size = Math.hypot(...k); return k.map((v) => v / size); });
  const letter = new Uint8Array(cells), solid = new Float32Array(cells), filled = new Float32Array(cells), byEdge = new Uint8Array(cells);
  function choose(cell) {
    const i = cell * 8;
    let sum = 0, there = 0, top = 0, bottom = 1, square = 0;
    for (let k = i; k < i + 8; k++) { const v = ink[k]; sum += v; there += cover[k]; square += v * v; if (v > top) top = v; if (v < bottom) bottom = v; }
    filled[cell] = there / 8; solid[cell] = sum / Math.max(there, .5);
    if (there < (letter[cell] ? .9 : 1.12)) { letter[cell] = 0; return; }
    const was = letter[cell], edge = top - bottom > (byEdge[cell] ? .47 : .55) * Math.max(top, .35);
    byEdge[cell] = edge ? 1 : 0;
    if (!edge) {
      const level = solid[cell] * FLAT.length, old = flatPlace[was];
      if (!was || old < 0 || Math.abs(level - old - .5) > .85) letter[cell] = flat[clamp(Math.floor(level), 0, FLAT.length - 1)];
      return;
    }
    const size = Math.sqrt(square) || 1, cost = (n) => { const s = shape[n]; let fit = 0; for (let k = 0; k < 8; k++) fit += ink[i + k] * s[k]; return 1 - fit / size + .35 * (heavy[n] / most - sum / 8) ** 2; };
    let best = 0, least = Infinity;
    for (let n = 0; n < edges.length; n++) { const c = cost(n); if (c < least) { least = c; best = n; } }
    if (!was || edgePlace[was] < 0 || cost(edgePlace[was]) > least + .05) letter[cell] = edges[best];   // a letter that still fits may stay
  }
  function settle(k) {                                       // k: how much of the way to the new picture we go now
    for (let cell = 0, i = 0; cell < cells; cell++, i += 8) {
      let change = 0;
      for (let n = i; n < i + 8; n++) { const a = goalInk[n] - ink[n], b = goalFull[n] - cover[n]; change += Math.abs(a) + Math.abs(b); ink[n] += a * k; cover[n] += b * k; }
      if (change > .01) choose(cell);
    }
  }

  /* ---- What is on the screen: for each place two letters, how far one has melted into the other, and a colour. ---- */
  const upper = new Uint8Array(all * 4), paint = new Uint8Array(all * 4), melt = new Float32Array(all).fill(1), shown = new Float32Array(all * 3), back = new Float32Array(all);
  const soil = new Float32Array(all), star = new Uint8Array(all), chance = new Float32Array(all), sandy = new Int8Array(all).fill(-1);
  let seed = 7;
  for (let i = 0; i < all; i++) { seed = (seed * 16807) % 2147483647; chance[i] = seed / 2147483647; }
  for (const [r, c, text] of ROVER.stars) star[r * COLS + c] = LETTERS.indexOf(text);
  const dot = LETTERS.indexOf("."), plus = LETTERS.indexOf("+");

  /* The graphics chip puts it together. */
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }"));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `precision highp float;
    uniform sampler2D upper, paint, atlas; uniform vec2 size, start, grid; uniform float high, many;
    float ink(float n, vec2 at) { return texture2D(atlas, vec2((n * size.x + at.x) / (many * size.x), at.y / size.y)).r; }
    void main() {
      vec2 p = vec2(gl_FragCoord.x, high - gl_FragCoord.y) - start, cell = floor(p / size), at = p - cell * size;
      if (cell.x < 0. || cell.y < 0. || cell.x >= grid.x || cell.y >= grid.y) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
      vec4 a = texture2D(upper, (cell + .5) / grid), colour = texture2D(paint, (cell + .5) / grid);
      float t = mix(ink(floor(a.r * 255. + .5), at), ink(floor(a.g * 255. + .5), at), a.b);
      gl_FragColor = vec4(colour.rgb * mix(colour.a, 1., t), 1.);
    }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "p"); gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  ["upper", "paint", "atlas"].forEach((name, n) => {
    gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(uniform(name), n);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  });
  gl.uniform2f(uniform("grid"), COLS, ROWS); gl.uniform1f(uniform("many"), LETTERS.length);

  /* ---- Sizes, and where the hand may go without covering the text ---- */
  const FINE = 8, wideGrid = (ACROSS - 1) * FINE + 1, highGrid = (UP - 1) * FINE + 1, spots = [];
  for (let a = 0; a < wideGrid; a++) for (let b = 0; b < highGrid; b++) { const u = a / (wideGrid - 1), v = b / (highGrid - 1); spots.push({ u, v, c: between(ROVER.hands, u, v, 0), r: between(ROVER.hands, u, v, 1), free: true }); }
  let sharp = 1, cw = 1, ch = 1, first = 0, end = 0, above = 0, left = 0, top = 0;
  const goal = { u: ROVER.home[0], v: ROVER.home[1] };
  function measure() {
    landing.style.removeProperty("--size");
    sharp = Math.min(3, window.devicePixelRatio || 1);
    const width = landing.clientWidth;
    const phone = matchMedia("(max-width: 560px)").matches;      // there the buttons have to stay on the first screen
    ch = Math.max(4, (phone ? Math.floor : Math.round)(parseFloat(getComputedStyle(mars).fontSize) * sharp + .01)); cw = Math.max(2, Math.round(ch * .6));
    if (cw * 114 > width * sharp) cw -= 1;                   // the whole rover has to fit on a phone
    landing.style.setProperty("--size", ch / sharp + "px");
    canvas.width = Math.round(width * sharp); canvas.height = Math.min(ROWS * ch, Math.round(landing.clientHeight * sharp));
    canvas.style.width = canvas.width / sharp + "px"; canvas.style.height = canvas.height / sharp + "px";
    left = Math.round(canvas.width * parseFloat(getComputedStyle(landing).getPropertyValue("--middle")) / 100) - ROVER.col * cw; top = canvas.height - ROWS * ch;
    first = Math.max(0, Math.floor(-left / cw)); end = Math.min(COLS, Math.ceil((canvas.width - left) / cw)); above = Math.max(0, Math.floor(-top / ch));
    const edge = canvas.getBoundingClientRect(), frame = landing.getBoundingClientRect(), texts = [];
    for (const element of landing.querySelectorAll("h1, p, .button")) { const range = document.createRange(); range.selectNodeContents(element); texts.push(...(element.matches(".button") ? element : range).getClientRects()); }
    const bar = document.querySelector(".front .top"), menu = Math.max(above, bar ? ((bar.getBoundingClientRect().bottom - edge.top) * sharp - top) / ch : 0);
    const over = edge.top - frame.top;                       // the canvas may begin below the top of the first screen
    const lines = texts.map((b) => [((b.right - frame.left) * sharp - left) / cw, ((b.top - frame.top - over) * sharp - top) / ch, ((b.bottom - frame.top - over) * sharp - top) / ch]);
    for (const s of spots) s.free = s.c - 9 > first && s.r - 8 > menu && lines.every(([right, high, low]) => s.c - 16 > right || s.r + 8 < high || s.r - 8 > low);
    if (!spots.some((s) => s.free)) for (const s of spots) s.free = true;
    aim(between(ROVER.hands, goal.u, goal.v, 0), between(ROVER.hands, goal.u, goal.v, 1));
    const atlas = document.createElement("canvas"); atlas.width = LETTERS.length * cw; atlas.height = ch;
    const a = atlas.getContext("2d"); a.fillStyle = "#000"; a.fillRect(0, 0, atlas.width, ch); a.fillStyle = "#fff"; a.font = `${ch}px "JetBrains Mono", monospace`; a.textAlign = "center";
    LETTERS.forEach((text, n) => { a.save(); a.beginPath(); a.rect(n * cw, 0, cw, ch); a.clip(); a.fillText(text, (n + .5) * cw, .86 * ch); a.restore(); });
    gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(uniform("size"), cw, ch); gl.uniform2f(uniform("start"), left, top); gl.uniform1f(uniform("high"), canvas.height);
  }
  function aim(c, r) {                                       // the free place that is nearest to there
    let best = null, least = Infinity;
    for (const s of spots) if (s.free) { const d = ((s.c - c) * .6) ** 2 + (s.r - r) ** 2; if (d < least) { least = d; best = s; } }
    goal.u = best.u; goal.v = best.v;
  }

  /* ---- The pointer, in letters and lines ---- */
  const hand = { r: 50, c: 280, on: false }, lamp = { r: 50, c: 280, light: 0 };
  let waves = [], touched = -1e9, gripUntil = 0;
  function point(e) {
    const edge = canvas.getBoundingClientRect();
    hand.c = ((e.clientX - edge.left) * sharp - left) / cw; hand.r = ((e.clientY - edge.top) * sharp - top) / ch;
    if (!hand.on && lamp.light < .05) { lamp.c = hand.c; lamp.r = hand.r; }
    hand.on = true; touched = performance.now(); aim(hand.c, hand.r);
  }
  landing.addEventListener("pointermove", point);
  landing.addEventListener("pointerdown", (e) => { point(e); waves.push({ r: hand.r, c: hand.c, from: performance.now() }); waves = waves.slice(-3); gripUntil = performance.now() + 700; });
  for (const name of ["pointerleave", "pointercancel"]) landing.addEventListener(name, () => { hand.on = false; });
  landing.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") hand.on = false; });

  /* The arm hangs on soft springs: it starts slowly, glides, and slows down before it arrives. */
  const arm = { u: ROVER.home[0], v: ROVER.home[1], du: 0, dv: 0, gu: ROVER.home[0], gv: ROVER.home[1], speed: 1.2, grip: 0, dgrip: 0 };
  function move(dt, now, idle) {
    arm.speed += ((idle ? 1.3 : 4.2) - arm.speed) * Math.min(1, dt / .6);
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), w = arm.speed, follow = 1 - Math.exp(-h * w * 1.2);
      arm.gu += (goal.u - arm.gu) * follow; arm.gv += (goal.v - arm.gv) * follow;
      arm.du += (w * w * (arm.gu - arm.u) - 2 * w * arm.du) * h; arm.dv += (w * w * (arm.gv - arm.v) - 2 * w * arm.dv) * h;
      arm.u += arm.du * h; arm.v += arm.dv * h;
      arm.dgrip += (49 * ((now < gripUntil ? .045 : 0) - arm.grip) - 14 * arm.dgrip) * h; arm.grip += arm.dgrip * h;
    }
    const t = now / 1000;                                    // it never stands completely still, as if it were breathing
    return [clamp(arm.u + .010 * Math.sin(t * .61)), clamp(arm.v + .022 * Math.sin(t * .83 + 1)), arm.grip];
  }

  function draw(now, dt) {
    const t = now / 1000, melting = dt / .14, near = 1 - Math.exp(-dt / .06);
    waves = waves.filter((w) => now - w.from < 2800);
    const rings = waves.map((w) => { const age = (now - w.from) / 1000; return [w.r, w.c, 95 * (1 - Math.exp(-age * .8)), 3 + age * 3, (1 - age / 2.8) ** 2]; });
    for (let r = above; r < ROWS; r++) {
      const sway = Math.sin(r * .13 + t * .21) * 1.4, slow = r * .07 - t * .33, dy = r - lamp.r;
      for (let c = first; c < end; c++) {
        const i = r * COLS + c, w = c - LEFT, cell = w >= 0 && w < WIDE ? r * WIDE + w : -1;
        let glow = 0, push = 0, next = 0, red = 0, green = 0, blue = 0, behind = 0;
        if (lamp.light > .004) { const dx = (c - lamp.c) * .6, d = (dx * dx + dy * dy) / (LAMP * LAMP); if (d < 6) glow = lamp.light * Math.exp(-d); }
        for (const [wr, wc, radius, thick, strength] of rings) { const off = (Math.hypot((c - wc) * .6, r - wr) - radius) / thick; if (off * off < 6) push += strength * Math.exp(-off * off); }
        if (cell >= 0 && letter[cell]) {
          const v = solid[cell], k = Math.min(1.15, .3 + .7 * v + glow * .22 + push * .3), warm = Math.min(1, push * .8), wheels = soft(wheel[cell] * 2 - .5);
          next = letter[cell]; behind = .38 * Math.pow(v, 1.3) * Math.pow(filled[cell], 1.5) / (.3 + .7 * v);
          const mix = (n) => { const base = WHITE[n] + (RED[n] - WHITE[n]) * wheels; return Math.min(255, (base + (WARM[n] - base) * warm) * k); };
          red = mix(0); green = mix(1); blue = mix(2);
        } else {
          let beside = 0;                                    // the ground gets dark next to the rover
          if (cell >= 0) beside = Math.max(filled[cell], w ? filled[cell - 1] : 0, w < WIDE - 1 ? filled[cell + 1] : 0, r ? filled[cell - WIDE] : 0, r < ROWS - 1 ? filled[cell + WIDE] : 0);
          const open = 1 - soft(beside * 4);
          if (soil[i]) {
            const wind = Math.sin(c * .031 - t * .55 + sway) + Math.sin(c * .011 + slow), gust = soft((wind - .5) / 1.5);
            const v = clamp(soil[i] * (1 + .45 * gust) + .04 * gust + glow * (.16 + .55 * soil[i]) + push * (.12 + .5 * soil[i])), level = v * SAND.length * 1.1 + chance[i] - .5, old = sandy[i];
            if (old < 0 || Math.abs(level - old - .5) > .9) sandy[i] = clamp(Math.floor(level), 0, SAND.length - 1);
            next = sand[sandy[i]]; const k = (.16 + .62 * v + .16 * glow + .2 * push) * open;
            red = SOIL[0] * k; green = (SOIL[1] + 45 * glow) * k; blue = (SOIL[2] + 30 * glow) * k;
          } else {
            let k = 0;
            if (star[i]) { next = star[i]; k = 95 + 65 * Math.sin(t * (.4 + chance[i] * .9) + chance[i] * 44) + 90 * glow; }
            else if (chance[i] < .10 && glow + push > .02) { next = chance[i] < .008 ? plus : dot; k = 190 * soft(glow * 1.3 + push * .7 - chance[i] * 5); }   // stars that you only see in the light
            red = green = blue = Math.min(255, k * open);
          }
        }
        const n = i * 4, s = i * 3;
        if (next !== upper[n + 1] && (melt[i] >= .55)) { upper[n] = upper[n + 1]; upper[n + 1] = next; melt[i] = 0; }
        melt[i] = Math.min(1, melt[i] + melting); upper[n + 2] = soft(melt[i]) * 255;
        shown[s] += (red - shown[s]) * near; shown[s + 1] += (green - shown[s + 1]) * near; shown[s + 2] += (blue - shown[s + 2]) * near; back[i] += (behind - back[i]) * near;
        paint[n] = shown[s]; paint[n + 1] = shown[s + 1]; paint[n + 2] = shown[s + 2]; paint[n + 3] = back[i] * 255;
      }
    }
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, upper);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, paint);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let seen = true, before = 0, bored = 0, cost = 5, stopped = false, turn = false, quiet = false;
  function step(now, dt) {
    const idle = now - touched > 4500;
    if (idle && !hand.on && now > bored) {                   // nobody is there: the rover looks around
      bored = now + 4500 + Math.random() * 4000;
      const list = spots.filter((s) => s.free && Math.abs(s.u - goal.u) + Math.abs(s.v - goal.v) > .25); if (list.length) { const s = list[Math.floor(Math.random() * list.length)]; goal.u = s.u; goal.v = s.v; }
    }
    lamp.light += ((hand.on ? 1 : 0) - lamp.light) * (1 - Math.exp(-dt / (hand.on ? .25 : .7)));
    const glide = 1 - Math.exp(-dt / .09); lamp.c += (hand.c - lamp.c) * glide; lamp.r += (hand.r - lamp.r) * glide;
    const pose = move(dt, now, idle);
    turn = !turn;                                            // while it only breathes, or on a slow phone, every second time is enough
    const moves = Math.abs(arm.du) + Math.abs(arm.dv) + Math.abs(arm.dgrip) > .03; quiet = !moves && !waves.length && lamp.light < .02;
    if (turn || (cost < 10 && moves)) { drawArm(...pose); join(); }
    settle(1 - Math.exp(-dt / .04)); draw(now, dt);
  }
  function loop(now) {
    if (!seen || stopped) return;
    requestAnimationFrame(loop);
    if (now - before < (quiet || cost > 15 ? 30 : 12)) return;   // 60 pictures per second, or 30 if hardly anything moves or the computer is slow
    const dt = Math.min(.05, (now - before) / 1000), start = performance.now(); before = now;
    step(now, dt); cost += (performance.now() - start - cost) * .05;
  }

  async function picture(text) {                             // the numbers in a small picture
    const image = new Image(); image.src = "data:image/png;base64," + text; await image.decode();
    const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(image, 0, 0); return g.getImageData(0, 0, c.width, c.height).data;
  }
  async function begin() {
    const [body, ground] = await Promise.all([picture(ROVER.body), picture(ROVER.ground), document.fonts.load('10px "JetBrains Mono"').catch(() => 0)]);
    const share = new Float32Array(cells), sum = new Float32Array(cells);
    for (let e = 0; e < EW * EH; e++) {
      tone[e] = body[e * 4] / 255; full[e] = body[e * 4 + 1] / 255; far[e] = full[e] ? ROVER.near + body[e * 4 + 2] / 255 * 2.55 : 99;
      const cell = place[e] >> 3; share[cell] += full[e] * body[(EW * EH + e) * 4] / 255; sum[cell] += full[e];
    }
    for (let k = 0; k < cells; k++) wheel[k] = share[k] / Math.max(sum[k], .01);
    for (let i = 0; i < all; i++) soil[i] = ground[i * 4] / 255;
    measure(); landing.prepend(canvas);
    const now = performance.now(); before = now; bored = now + 2500;
    drawArm(arm.u, arm.v, 0); join(); settle(1); melt.fill(1); draw(now, 10); draw(now, 10);
    let was = `${landing.clientWidth} ${landing.clientHeight}`;
    new ResizeObserver(() => { const is = `${landing.clientWidth} ${landing.clientHeight}`; if (is !== was) { measure(); was = `${landing.clientWidth} ${landing.clientHeight}`; draw(performance.now(), .02); } }).observe(landing);
    new IntersectionObserver(([entry]) => { const on = entry.isIntersecting; if (on && !seen) { before = performance.now(); requestAnimationFrame(loop); } seen = on; }).observe(landing);
    canvas.addEventListener("webglcontextlost", () => { stopped = true; landing.classList.remove("alive"); canvas.remove(); });   // then the still picture comes back
    requestAnimationFrame(() => { landing.classList.add("alive"); requestAnimationFrame(loop); });
  }
  begin();
})();
