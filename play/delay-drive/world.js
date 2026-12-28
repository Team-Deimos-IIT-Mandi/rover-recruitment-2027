/* Drive with a delay: the ground, the rover and the slow radio. Do not change this file.
 *
 * Your cockpit.js gets a `world` with:
 *   world.send({forward: -1 to 1, turn: -1 to 1})   steer. This arrives at once. turn 1 = left
 *   world.picture()     the newest picture that has ARRIVED, or null. It is about 5 seconds old:
 *     .sent             when it was taken (seconds since the start)
 *     .heading          compass, in degrees. 0 is straight to the finish line, + is left
 *     .x .y             where the rover thought it was, in metres. It counts its wheel turns, but
 *                       the wheels slip, so this slowly gets wrong.
 *     .speed            m/s
 *     .rocks            what the camera saw: [{distance, angle, size}] in m and degrees
 *     .finish           {distance, angle} of the finish line's middle, if it was in sight
 *   world.time()        seconds since the start, right now
 *   world.drawCamera(canvas, picture)   paint that picture as the camera saw it
 *   world.rover         {speed: 1.5, turn: 45, radius: 0.5, view: 80, far: 12}
 *
 * The start is at x = 0, y = 0 with heading 0. The finish line is at x = 40, 14 m wide.
 */
(function (place) {
  "use strict";
  const LONG = 40, HALF = 7, ROVER = { speed: 1.5, turn: 45, radius: 0.5, view: 80, far: 12 };
  const STEP = 1 / 30, LIMIT = 420, PENALTY = 60;
  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
  const cut = (v) => Math.max(-1, Math.min(1, Number(v) || 0));

  function dice(code) {                                  // the same code gives the same course
    let h = 2166136261;
    for (const c of String(code)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => {
      h = (h + 0x6D2B79F5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canPass(rocks) {                              // is there a way with 35 cm to spare?
    const cell = 0.25, nx = LONG / cell + 1, ny = 2 * HALF / cell + 1, seen = new Uint8Array(nx * ny);
    const free = (i, j) => {
      const x = i * cell, y = j * cell - HALF;
      return Math.abs(y) < HALF - ROVER.radius && rocks.every((r) => Math.hypot(r.x - x, r.y - y) > r.size + ROVER.radius + 0.35);
    };
    const line = [[0, HALF / cell]]; seen[line[0][1]] = 1;
    while (line.length) {
      const [i, j] = line.pop();
      if (i === nx - 1) return true;
      for (const [a, b] of [[i + 1, j], [i, j + 1], [i, j - 1], [i - 1, j]])
        if (a >= 0 && b >= 0 && a < nx && b < ny && !seen[a * ny + b] && free(a, b)) { seen[a * ny + b] = 1; line.push([a, b]); }
    }
    return false;
  }

  function makeCourse(chance) {
    for (;;) {
      const rocks = [];
      for (let k = 0; k < 400 && rocks.length < 28; k++) {
        const r = { x: 4 + chance() * (LONG - 6), y: (chance() * 2 - 1) * (HALF - 0.3), size: 0.35 + chance() * 0.6, look: chance() };
        if (rocks.every((o) => Math.hypot(o.x - r.x, o.y - r.y) > o.size + r.size + 0.5)) rocks.push(r);
      }
      const straight = rocks.filter((r) => Math.abs(r.y) < r.size + ROVER.radius).length;
      if (straight >= 3 && canPass(rocks)) return rocks;
    }
  }

  function MarsWorld(code, options) {
    options = options || {};
    const chance = dice(code), rocks = makeCourse(chance);
    const delay = options.delay || (() => 5);
    let t = 0, x = 0, y = 0, h = 0, v = 0, slip = 0, bias = 0, order = { forward: 0, turn: 0 };
    let ox = 0, oy = 0, nextPicture = 0, arrived = null, finished = null;
    const onTheWay = [], touched = new Set();

    function takePicture() {
      const seen = (px, py) => {
        const distance = Math.hypot(px - x, py - y), angle = deg(Math.atan2(py - y, px - x)) - deg(h);
        return { distance, angle: Math.round((((angle + 540) % 360) - 180) * 10) / 10 };
      };
      const inView = (s, extra) => Math.abs(s.angle) < ROVER.view / 2 + (extra || 0) && s.distance < ROVER.far;
      const picture = {
        sent: t, x: ox, y: oy, heading: Math.round((deg(h) + (chance() - 0.5) * 2) * 10) / 10, speed: v,
        rocks: rocks.map((r) => Object.assign(seen(r.x, r.y), { size: r.size, look: r.look })).filter((s) => inView(s, deg(Math.atan2(s.size, s.distance)))),
        finish: null,
      };
      const line = seen(LONG, Math.max(-HALF, Math.min(HALF, y)));
      if (LONG - x < ROVER.far) picture.finish = { distance: seen(LONG, 0).distance, angle: seen(LONG, 0).angle, ahead: line };
      onTheWay.push({ due: t + delay(t), picture });
    }

    function step() {
      if (finished) return;
      if (t >= nextPicture) { takePicture(); nextPicture += 0.2; }       // five pictures per second
      const goal = order.forward * ROVER.speed;
      v += Math.max(-2 * STEP, Math.min(2 * STEP, goal - v));
      slip += (chance() - 0.5) * 0.05 - slip * 0.004;                    // the ground changes
      bias += (chance() - 0.5) * 0.4 - bias * 0.01;
      const rate = rad(order.turn * ROVER.turn), real = v * (0.93 + Math.max(-0.12, Math.min(0.12, slip)));
      h += (rate + rad(bias) * Math.abs(v)) * STEP;                      // and pulls to one side
      ox += v * Math.cos(h) * STEP; oy += v * Math.sin(h) * STEP;
      let nx = x + real * Math.cos(h) * STEP, ny = y + real * Math.sin(h) * STEP;
      rocks.forEach((r, i) => {
        const d = Math.hypot(nx - r.x, ny - r.y), least = r.size + ROVER.radius;
        if (d < least) {                                                 // touched: slide around it
          touched.add(i); nx = r.x + (nx - r.x) / d * least; ny = r.y + (ny - r.y) / d * least; v *= 0.9;
        }
      });
      x = Math.max(-2, nx); y = Math.max(ROVER.radius - HALF, Math.min(HALF - ROVER.radius, ny));
      t += STEP;
      while (onTheWay.length && onTheWay.some((p) => p.due <= t)) {
        const i = onTheWay.findIndex((p) => p.due <= t), p = onTheWay.splice(i, 1)[0].picture;
        if (!arrived || p.sent > arrived.sent) arrived = p;              // late old pictures are useless
      }
      if (x >= LONG || t >= LIMIT) {
        const there = x >= LONG;
        finished = { there, seconds: Math.round(t * 10) / 10, touched: touched.size, points: Math.round((t + PENALTY * touched.size) * 10) / 10, code: String(code) };
      }
    }

    this.rover = Object.freeze(Object.assign({}, ROVER));
    this.send = (o) => { order = { forward: cut(o && o.forward), turn: cut(o && o.turn) }; };
    this.picture = () => arrived && JSON.parse(JSON.stringify(arrived));
    this.time = () => t;
    this.result = () => finished && Object.assign({}, finished);
    this.advance = (seconds) => { for (let n = Math.round(seconds / STEP); n > 0; n--) step(); };
    this.drawCamera = drawCamera;
    if (options.test) this.secret = () => ({ x, y, h, rocks, touched });  // only for the organisers' tests
  }

  function drawCamera(canvas, picture) {
    const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height, eye = 1.1, sky = H * 0.38;
    const f = W / 2 / Math.tan(rad(ROVER.view / 2)), dark = g.createLinearGradient(0, sky, 0, H);
    dark.addColorStop(0, "#6b3a26"); dark.addColorStop(1, "#a4583a");
    g.fillStyle = "#d9b79c"; g.fillRect(0, 0, W, sky); g.fillStyle = dark; g.fillRect(0, sky, W, H - sky);
    if (!picture) { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; g.font = "20px monospace"; g.textAlign = "center"; g.fillText("waiting for the first picture", W / 2, H / 2); return; }
    const at = (o) => { const ahead = o.distance * Math.cos(rad(o.angle)), left = o.distance * Math.sin(rad(o.angle)); return ahead < 0.3 ? null : { x: W / 2 - left / ahead * f, y: sky + eye / ahead * f, zoom: f / ahead }; };
    g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 1;
    for (let m = 1; m < 13; m++) { const yy = sky + eye / m * f; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
    const line = picture.finish && at(picture.finish.ahead);
    if (line) { g.fillStyle = "#fff"; g.fillRect(0, line.y - 3, W, 6); g.font = "bold 18px monospace"; g.textAlign = "center"; g.fillText("FINISH", line.x, line.y - 12); }
    [...picture.rocks].sort((a, b) => b.distance - a.distance).forEach((r) => {
      const p = at(r); if (!p) return;
      const w = r.size * p.zoom, tall = w * (0.9 + 0.5 * r.look);
      g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(p.x + w * 0.2, p.y, w * 1.15, w * 0.22, 0, 0, 7); g.fill();
      g.fillStyle = r.look > 0.5 ? "#4a3a34" : "#5c4840"; g.beginPath();
      [[-1, 0], [-0.8, -0.62], [-0.25, -1], [0.45, -0.88], [0.95, -0.4], [1, 0]].forEach(([a, b], i) => g[i ? "lineTo" : "moveTo"](p.x + a * w, p.y + b * tall));
      g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.moveTo(p.x - 0.8 * w, p.y - 0.62 * tall); g.lineTo(p.x - 0.25 * w, p.y - tall); g.lineTo(p.x, p.y - 0.4 * tall); g.closePath(); g.fill();
    });
  }

  place.MarsWorld = MarsWorld;
})(typeof module === "undefined" ? window : module.exports);
