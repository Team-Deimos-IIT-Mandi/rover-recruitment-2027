/* The drive on the first page. It uses the real world.js of the challenge, and drive-scene.js films it.
   Your command leaves at once, but every picture is five seconds old. While you wait for the first one, the camera flies
   from the plain into the eyes of the rover. Without WebGL the simple picture of the challenge is shown instead. */
"use strict";
(() => {
  const DELAY = 5, LONG = 40, get = (id) => document.getElementById(id), radio = get("radio"), said = get("said"), stage = get("drive"), meter = get("meter"), star = get("star");
  const buttons = [...document.querySelectorAll(".drive .button")], g = radio.getContext("2d"), welcome = said.innerHTML;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let view = get("view"), scene = null, on = true, simple = typeof DriveScene !== "function";   // simple: the picture of the challenge
  let world, clock, sent, presses, shown, talked, waiting, way, eyes, film, busy, ended, light;

  function start() {
    world = new MarsWorld("welcome", { test: true }); world.advance(DELAY + 0.3);          // a first picture is there at once
    const { x, y, h } = world.secret(), now = world.time();
    clock = performance.now() - now * 1000; clearTimeout(waiting); sent = []; presses = 0; shown = -1; talked = ""; way = [{ t: 0, x, y, h, way: 0 }, { t: now, x, y, h, way: 0 }];
    eyes = 0; busy = 0; ended = null; light = 0; film = { side: .80, far: 4.5, high: .5, look: .62, aim: 1.0 }; said.innerHTML = welcome; scene?.restart();
  }
  function say(text) { if (text !== talked) { talked = text; said.textContent = text; } }

  /* ---------------------------------------------------------------- your commands */
  function release(button) {                             // a short click counts as one second
    const open = sent[sent.length - 1], rest = open && open.to === null ? 1 - (world.time() - open.from) : 0;
    clearTimeout(waiting); waiting = setTimeout(() => send(button, false), Math.max(0, rest * 1000));
  }
  function send(button, on) {
    clearTimeout(waiting); if (ended) on = false;
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(on && b === button)));
    const open = sent[sent.length - 1];
    if (open && open.to === null) open.to = world.time();
    if (on) { sent.push({ from: world.time(), to: null, name: button.textContent }); presses += 1; beep(); }
    world.send(on ? { forward: Number(button.dataset.forward || 0.4), turn: Number(button.dataset.turn || 0) } : {});
  }
  for (const b of buttons) {
    b.addEventListener("pointerdown", (e) => { b.setPointerCapture(e.pointerId); send(b, true); });
    for (const kind of ["pointerup", "pointercancel"]) b.addEventListener(kind, () => release(b));
    b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); send(b, true); } });
    b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") release(b); });
    b.addEventListener("blur", () => { if (b.getAttribute("aria-pressed") === "true") release(b); });
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  // The arrow keys drive too, but only while you look at the rover. Everywhere else they move the page.
  const key = (e) => { const n = ["ArrowLeft", "ArrowUp", "ArrowRight"].indexOf(e.key); return n < 0 || e.ctrlKey || e.altKey || e.metaKey || !on || !driving() ? null : buttons[n]; };
  const driving = () => { const r = stage.getBoundingClientRect(); return Math.abs(r.top) < innerHeight * .3; };
  let held = null;
  if (typeof addEventListener === "function") {
    addEventListener("keydown", (e) => { const b = key(e); if (!b) return; e.preventDefault(); if (!e.repeat) { held = b; send(b, true); } });
    addEventListener("keyup", (e) => { const n = ["ArrowLeft", "ArrowUp", "ArrowRight"].indexOf(e.key); if (held && buttons[n] === held) { release(held); held = null; } });
    addEventListener("blur", () => { if (held) { release(held); held = null; } });
  }

  /* ---------------------------------------------------------------- sound, if somebody has turned it on: film.js knows */
  let motor = null;
  function beep(high = 0) {
    const s = window.marsSound?.(); if (!s) return;
    [[0, 1320], [.09, 1760]].forEach(([wait, f]) => { const t = s.box.currentTime + wait, o = s.box.createOscillator(), v = s.box.createGain(); o.frequency.value = f + high; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.045, t + .008); v.gain.exponentialRampToValueAtTime(.0005, t + .075); o.connect(v).connect(s.box.destination); o.start(t); o.stop(t + .09); });
  }
  function hum(speed) {                                  // four motors, and sand under the wheels
    const s = window.marsSound?.(); if (!s) return; const box = s.box;
    if (!motor) {
      const low = box.createBiquadFilter(), sand = box.createBufferSource(), band = box.createBiquadFilter(), grit = box.createGain(), all = box.createGain(), noise = box.createBuffer(1, box.sampleRate * 2, box.sampleRate), d = noise.getChannelData(0);
      for (let i = 0, soft = 0; i < d.length; i++) { soft += (Math.random() * 2 - 1 - soft) * .35; d[i] = soft * (.6 + .4 * Math.sin(i / box.sampleRate * Math.PI * 2 * 5)); }
      const tones = [["sawtooth", 1], ["sawtooth", 1.013], ["triangle", 2.02]].map(([type, k]) => { const o = box.createOscillator(); o.type = type; o.connect(low); o.start(); return [o, k]; });
      low.type = "lowpass"; low.frequency.value = 420; sand.buffer = noise; sand.loop = true; band.type = "bandpass"; band.frequency.value = 1100; band.Q.value = .5; grit.gain.value = 1.6; all.gain.value = 0;
      low.connect(all); sand.connect(band).connect(grit).connect(all); all.connect(box.destination); sand.start(); motor = { all, tones, low };
    }
    const t = box.currentTime, k = clamp(speed / 1.5); motor.all.gain.setTargetAtTime(.075 * k, t, .12); motor.low.frequency.setTargetAtTime(260 + 420 * k, t, .2); for (const [o, f] of motor.tones) o.frequency.setTargetAtTime((44 + 46 * k) * f, t, .18);
  }

  /* ---------------------------------------------------------------- the way of every command: from your finger to the picture */
  function drawRadio(now) {
    const w = radio.clientWidth, h = radio.clientHeight, sharp = window.devicePixelRatio || 1;
    if (radio.width !== Math.round(w * sharp)) { radio.width = Math.round(w * sharp); radio.height = Math.round(h * sharp); }
    const x = (t) => 14 + Math.min(1, (now - t) / DELAY) * (w - 28), y = 12;
    g.setTransform(sharp, 0, 0, sharp, 0, 0); g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,.42)"; g.fillRect(14, y - .5, w - 28, 1);
    g.fillStyle = "#ff8a5c";
    for (const s of sent) {                              // a command is as long as you press, and looks like the track of a wheel
      const right = x(s.from), left = s.to === null ? 14 : x(s.to); if (left > w - 15) continue;
      for (let p = right; p > left - 1; p -= 8) { const a = Math.max(14, p - 5); g.fillRect(a, y - 7, Math.max(1, p - a), 5); g.fillRect(a, y + 2, Math.max(1, p - a), 5); }
    }
    g.fillStyle = "#fff"; g.beginPath(); g.arc(7, y, 5, 0, 7); g.fill(); g.fillStyle = "#ff8a5c"; g.beginPath(); g.arc(w - 7, y, 5, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = "14px 'JetBrains Mono', monospace"; g.textBaseline = "top"; g.textAlign = "left"; g.fillText("you press", 0, 25); g.textAlign = "right"; g.fillText("you see it", w, 25);
  }

  /* ---------------------------------------------------------------- the film */
  function pose(t) {                                     // where the rover was at that time
    let i = way.length - 1; while (i > 1 && way[i - 1].t > t) i--;
    const a = way[Math.max(0, i - 1)], b = way[i], d = b.t - a.t || 1, k = clamp((t - a.t) / d), mix = (n) => a[n] + (b[n] - a[n]) * k, v = (b.way - a.way) / d;
    return { x: mix("x"), y: mix("y"), h: mix("h"), way: mix("way"), v: t > b.t ? 0 : v, turn: t > b.t ? 0 : clamp((b.h - a.h) / d / (45 * Math.PI / 180), -1, 1) };
  }
  function remember() {
    const { x, y, h } = world.secret(), l = way[way.length - 1], t = world.time(); if (t <= l.t) return;
    way.push({ t, x, y, h, way: l.way + (x - l.x) * Math.cos(h) + (y - l.y) * Math.sin(h) }); if (way.length > 4000) way.splice(1, 1000);
  }
  function shot(p, far) {                                // a place for the camera with nothing in its way, looking towards the sun
    const rocks = world.secret().rocks; let best = null;
    for (const [i, deg] of [46, 58, 30, 16, 72, 4, -14, 88].entries()) for (const [j, high] of [.5, 1.0, 1.7].entries()) {
      const a = deg * Math.PI / 180, cx = p.x - far * Math.cos(a), cy = p.y - far * Math.sin(a); let bad = i * .3 + j * .5;
      for (const r of rocks) for (let k = 0; k < 1; k += .1) { const d = Math.hypot(cx + (p.x - cx) * k - r.x, cy + (p.y - cy) * k - r.y) - r.size, up = high + (.5 - high) * k; if (d < .5 * (1 - k) + .25 && (r.size * 1.1 > up - .15 || d < .1 && k < .2)) bad += 1.5; }
      if (!best || bad < best.bad) best = { bad, side: a - p.h, far, high, look: .55, aim: .6 };
    }
    return best;
  }
  function direct(t, dt) {                               // outside, or through the eyes of the rover?
    const flying = sent.filter((s) => t - s.from < DELAY), seen = sent.some((s) => t - s.from >= DELAY && (s.to === null || t - s.to < DELAY));
    if (seen || flying.length || held) busy = t;
    if (ended || (sent.length && !flying.length && !seen && t - busy > 9)) {
      if (eyes === 1) film = { ...shot(pose(t - DELAY), ended ? 5.6 : 4.4) };
      eyes = calm ? 0 : Math.max(0, eyes - dt / 4.5);
    } else if (flying.length && eyes < 1) {
      const left = DELAY - (t - flying[0].from); if (seen) eyes = Math.min(1, eyes + dt / 1.5); else if (calm) eyes = left < .1 ? 1 : eyes; else if (left < DELAY - 1.2) eyes = Math.min(1, eyes + dt * (1 - eyes) / Math.max(.02, left - .15));
    } else if (seen) eyes = calm ? 1 : Math.min(1, eyes + dt / 1.5);
  }

  const number = (v, unit) => { if (!meter) return; const [b, s] = meter.children; if (b.textContent !== v) b.textContent = v; if (s.textContent !== unit) s.textContent = unit; };
  let before = 0;
  function loop(time) {
    requestAnimationFrame(loop); if (!on) { before = 0; hum(0); return; }
    const dt = before ? Math.min(.1, (time - before) / 1000) : 0; before = time;
    // By the clock, not by the number of pictures: screens show 60, 144 or more pictures per second.
    const late = (time - clock) / 1000 - world.time();
    if (!ended && late > 0.5) clock += (late - 0.5) * 1000;          // the page was hidden: no jump
    if (!ended) { world.advance(Math.min(0.5, late)); remember(); }
    const t = ended ? (time - clock) / 1000 : world.time(), smooth = Math.max(way[1].t, (time - clock) / 1000), result = world.result(), first = sent.find((s) => t - s.from < DELAY);
    if (result && !ended) { ended = { at: t, there: result.there, touched: result.touched }; for (const b of buttons) b.setAttribute("aria-pressed", "false"); if (sent.length && sent[sent.length - 1].to === null) sent[sent.length - 1].to = t; const p = pose(t); if (result.there) for (let i = 1; i < 40; i++) { const k = i / 20, go = 1.3 * (1 - Math.exp(-k * 1.5)); way.push({ t: t + k, x: p.x + go * Math.cos(p.h), y: p.y + go * Math.sin(p.h), h: p.h, way: p.way + go }); } }
    const after = ended ? t - ended.at - (simple ? 0 : DELAY) : -1;   // the last picture is five seconds late too
    if (after > (simple ? 6 : 11)) { start(); return; }
    light = after > 9.6 ? Math.max(0, light - dt / 1.2) : Math.min(1, light + dt / (calm ? .01 : 1.8));

    const p = pose(smooth - DELAY);
    if (scene) {
      direct(ended && after < 0 ? Math.min(t, ended.at + DELAY - .01) : t, dt);
      const last = sent[sent.length - 1], drift = calm ? 0 : Math.sin(time / 9000) * .07;
      scene.draw({ ...p, eyes, light, film: { ...film, side: film.side + drift, high: film.high + (calm ? 0 : .06 * Math.sin(time / 7000)) }, signal: last ? (smooth - last.from) / 1.7 : 0 }, time);
      const at = eyes < .05 && light > .6 && !ended ? scene.earth : null; star.classList.toggle("here", !!at && at[0] > .02 && at[0] < .9 && at[1] > .04 && at[1] < .6);
      if (at) star.style.transform = `translate(${(at[0] * view.clientWidth).toFixed(1)}px, ${(at[1] * view.clientHeight).toFixed(1)}px)`;
      if (scene.each > 150) plain();             // this computer cannot film: the simple picture is better
    } else if (simple) {
      const picture = world.picture();
      if (picture && picture.sent !== shown) {
        const height = Math.round(view.width * view.clientHeight / Math.max(1, view.clientWidth));
        if (Math.abs(view.height - height) > 2) view.height = height;
        world.drawCamera(view, picture); shown = picture.sent;
      }
    }
    hum(p.v); drawRadio(t);
    stage.classList.toggle("going", eyes > .02 || !!first || !!ended || simple && presses > 0);
    if (first && presses === 1) number(Math.max(0, DELAY - (smooth - first.from)).toFixed(1), "seconds until you see it"); else number(String(Math.max(0, Math.round(LONG - p.x))), "metres to the lights");

    if (after >= 0 || ended && !ended.there) say(ended.there ? `You made it${ended.touched ? `, and you only touched ${ended.touched === 1 ? "one rock" : `${ended.touched} rocks`}` : " without touching a single rock"}! Now imagine a cockpit that makes this easy. That’s chapter two of your story.` : "Time’s up. We’ll put the rover back at the start for you.");
    else if (ended && ended.there) say("You can let go, you’re already there! The pictures just haven’t caught up yet.");
    else if (first && presses === 1) say("Got it! Your command is on its way to Mars. In " + Math.ceil(DELAY - (t - first.from)) + " seconds you’ll see what it did.");
    else if (sent.some((s) => t - s.from >= DELAY && (s.to === null || t - s.to < DELAY))) say("There it goes! If you let go now, you’ll still see it driving for another five seconds.");
    else if (sent.length && !first) say("Did you hit a rock, or did you stop to be safe? Either way, you’ve just met the problem of chapter two.");
    else if (presses > 1) say("Remember, every picture you see is five seconds old. So where is the rover right now?");
  }

  /* ---------------------------------------------------------------- the big picture comes as soon as the page is there */
  function plain() { const c = view.cloneNode(); view.replaceWith(c); view = c; scene = null; simple = true; shown = -1; star.classList.remove("here"); view.classList.add("runs"); }
  let asked = false;
  async function film3d() {
    if (asked) return; asked = true;
    try { scene = await DriveScene(view, { rocks: world.secret().rocks, calm }); } catch (e) { console.warn("The simple picture has to do:", e.message); }
    if (!scene) return plain();
    light = 0; view.classList.add("runs"); view.addEventListener("webglcontextlost", (e) => { e.preventDefault(); plain(); });
  }
  start(); requestAnimationFrame(loop);
  if (!simple) {
    if (typeof IntersectionObserver === "function") {
      new IntersectionObserver((all) => { on = all[all.length - 1].isIntersecting; }).observe(stage);
      new IntersectionObserver((all, me) => { if (all.some((a) => a.isIntersecting)) { me.disconnect(); film3d(); } }, { rootMargin: "50%" }).observe(stage);
      if (!navigator.connection?.saveData) addEventListener("load", () => setTimeout(film3d, 900));
    } else film3d();
  } else view.classList?.add("runs");
})();
