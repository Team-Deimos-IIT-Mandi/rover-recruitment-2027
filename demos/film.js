/* The website as a film. Every .shot is a scene: its picture fades in from black, its clip plays once, the rover and
   Earth say their lines, and the text rolls over the darkened picture. The sound comes on with the first click, tap or key,
   on every page, and stays on: only the button in the menu turns it off. Pages without scenes just get the music.
   Without this file, or if somebody prefers less motion, all pictures and texts are simply there. */
"use strict";
(() => {
  const shots = [...document.querySelectorAll(".shot")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, tall = matchMedia("(max-aspect-ratio: 4/5)");
  const clamp = (v) => Math.min(1, Math.max(0, v)), sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const SECONDS = { mars: 6.25, antenna: 4.07, show: 2.21, delay: 3.84, drive: 1.78, dust: 5.2, catch: 1.2, valley: 4.04, why: 1.3, ball: 3.75, home: 2.25, cant: .92, win1: 1.34, win2: 1.36, win3: 1.15, win4: 1.3, win5: 2.21, still: 1.13, name: 1.79, ready: 3.33, teach: 3.65 };
  const scenes = shots.map((shot) => ({ shot, picture: shot.querySelector(".picture"), lines: [...shot.querySelectorAll(".say")], bytes: shot.querySelector(".bytes b"), clip: shot.dataset.clip, bed: shot.dataset.bed || "day", noise: shot.dataset.noise, video: null, on: false, turn: 0, said: false }));

  /* ---------------------------------------------------------------- pictures */
  async function load(s) {
    const file = `film/${s.clip}${tall.matches ? "-tall" : ""}.mp4`;
    if (!s.clip || calm || navigator.connection?.saveData || s.file === file) return;
    s.file = file;
    try {
      // The whole clip at once: then it can start again at any time, whatever the server can do.
      const answer = await fetch(file); if (!answer.ok) return;
      const blob = new Blob([await answer.arrayBuffer()], { type: "video/mp4" }); if (s.file !== file) return;
      if (s.video) { URL.revokeObjectURL(s.video.src); s.video.remove(); }
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.preload = "auto"; v.src = URL.createObjectURL(blob);
      v.addEventListener("playing", () => v.classList.add("runs"));
      s.picture.querySelector("img, picture").after(v); s.video = v; if (s.on) play(s);
    } catch { s.file = ""; }
  }
  function play(s) { if (!s.video) return; s.video.currentTime = 0; s.video.play().catch(() => {}); noise(s); }  // not allowed: the still picture stays

  /* ---------------------------------------------------------------- words */
  async function talk(s) {
    if (s.said) return; s.said = true;
    const turn = ++s.turn, words = s.lines.map((p) => p.querySelector("span")), texts = words.map((w) => w.textContent), quiet = calm;
    if (!quiet) for (const p of s.lines) p.classList.add("wait");
    await sleep(700);
    for (const [i, p] of s.lines.entries()) {
      if (turn !== s.turn || !s.on) break;
      const time = (say(p.dataset.voice) || Math.max(.9, texts[i].length / 30)) * 1000, from = performance.now();
      if (quiet) { if (sound.on) await sleep(time + 350); continue; }
      const rest = document.createElement("i"); rest.className = "rest"; p.classList.remove("wait");
      for (let k = 0; k < 1 && turn === s.turn && s.on;) {
        k = clamp((performance.now() - from) / (time * .94)); const n = Math.round(k * texts[i].length);
        rest.textContent = texts[i].slice(n); words[i].replaceChildren(texts[i].slice(0, n), rest);
        await new Promise(requestAnimationFrame);
      }
      words[i].textContent = texts[i]; await sleep(400);
    }
    if (turn === s.turn) s.lines.forEach((p, i) => { p.classList.remove("wait"); words[i].textContent = texts[i]; });
  }

  /* ---------------------------------------------------------------- sound */
  // wanted: nobody has turned it off. on: the browser really plays it.
  const sound = { wanted: true, on: false, box: null, bed: null, beds: {}, since: {}, voices: {}, out: null, now: null };
  const LOOP = { day: 32, winter: 24, evening: 40 }, first = shots[0]?.dataset.bed || "day";
  const keep = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* private window */ } };
  const kept = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
  let place = {}; try { place = JSON.parse(kept("music")) || {}; } catch { /* then from the start */ }
  const button = document.createElement("button"); button.type = "button"; button.className = "sound";
  const label = () => { button.textContent = sound.on ? "Turn sound off" : "Turn sound on"; button.setAttribute("aria-pressed", sound.on); };
  async function get(name) {
    if (!name) return null;
    if (!sound.voices[name]) sound.voices[name] = fetch(`sound/${name}.mp3`).then((a) => a.arrayBuffer()).then((b) => new Promise((ok, no) => sound.box.decodeAudioData(b, ok, no))).then((b) => (sound.voices[name].ready = b)).catch(() => { delete sound.voices[name]; return null; });   // next time again
    return sound.voices[name];
  }
  function hush() { try { sound.now?.stop(); } catch { /* it was over already */ } sound.now = null; }
  function say(name) {                                       // returns how long it takes, or 0 without sound
    if (!sound.on || !sound.voices[name]?.ready) return 0;
    hush(); const box = sound.box, t = box.currentTime, s = box.createBufferSource(), d = SECONDS[name];
    s.buffer = sound.voices[name].ready; s.connect(box.destination); s.start(); sound.now = s;
    sound.out.gain.cancelScheduledValues(t); sound.out.gain.setTargetAtTime(.38, t, .12); sound.out.gain.setTargetAtTime(1, t + d + .3, .5);
    return d;
  }
  let motors = null;
  function still() { try { motors?.stop(); } catch { /* it was over already */ } motors = null; }
  async function noise(s) {                                  // what we hear in the clip itself, at the same moment as in the picture
    still(); if (!s.noise || !sound.on) return;
    const buffer = await get(s.noise), at = s.video?.currentTime ?? 0; if (!buffer || !s.on || !sound.on || !s.video || s.video.paused || at >= buffer.duration) return;
    still(); motors = sound.box.createBufferSource(); motors.buffer = buffer; motors.connect(sound.out); motors.start(0, at);
  }
  async function bed(name) {                                 // the music: each loop has half a second more on both sides
    if (!sound.on || sound.bed === name) return; sound.bed = name;
    const buffer = await get(name); if (!buffer && sound.bed === name) sound.bed = null; if (!buffer || !sound.on || sound.bed !== name) return;
    if (!sound.beds[name]) {
      const s = sound.box.createBufferSource(), g = sound.box.createGain(); g.gain.value = 0;
      const at = place[name] || 0;                           // the last page was here
      s.buffer = buffer; s.loop = true; s.loopStart = .25; s.loopEnd = .25 + LOOP[name]; s.connect(g).connect(sound.out); s.start(0, .25 + at); sound.beds[name] = g; sound.since[name] = sound.box.currentTime - at;
    }
    for (const [n, g] of Object.entries(sound.beds)) g.gain.setTargetAtTime(n === name ? .55 : 0, sound.box.currentTime, name in place ? .25 : 1.1);
    place = {};
  }
  window.marsSound = () => (sound.on && sound.box ? sound : null);   // for the motors in drive.js
  function begin() {                                         // the browser plays: music, and whoever is on the screen may speak
    if (sound.on || !sound.wanted || sound.box.state !== "running") return;
    sound.on = true; label(); const s = scenes.find((x) => x.on);
    bed(s ? s.bed : first);
    for (const x of scenes) x.said = false;                  // now everybody may say it aloud
    if (s?.noise) play(s);                                   // once more from the start, now that we can hear it
    if (s) Promise.all(s.lines.filter((p) => p.dataset.voice).map((p) => get(p.dataset.voice))).then(() => { if (s.on && sound.on) talk(s); });
  }
  function wake() {                                          // on the first page browsers wait for a click, so we ask until it plays
    if (!sound.wanted || document.hidden || (sound.on && sound.box.state === "running")) return;
    if (!sound.box) {
      sound.box = new (window.AudioContext || window.webkitAudioContext)(); sound.out = sound.box.createGain(); sound.out.connect(sound.box.destination);
      sound.box.addEventListener("statechange", () => (sound.box.state === "running" ? begin() : wake()));   // a phone call is over, for example
    }
    sound.box.resume().then(begin, () => {});
  }
  function off() { sound.on = false; label(); hush(); still(); for (const g of Object.values(sound.beds)) g.gain.value = 0; sound.bed = null; sound.box.suspend(); }
  if (window.AudioContext || window.webkitAudioContext) {
    button.addEventListener("click", () => { sound.wanted = !(sound.on && sound.box.state === "running"); keep("sound", sound.wanted ? "on" : "off"); if (sound.wanted) wake(); else off(); });
    label(); document.querySelector(".top")?.append(button); sound.wanted = kept("sound") !== "off";
    // A finger counts only when it lifts, a mouse when it presses. We never stop listening, in case something interrupts us.
    for (const kind of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(kind, (e) => { if (!button.contains(e.target)) wake(); }, { capture: true, passive: true });
    addEventListener("blur", () => setTimeout(wake));        // a click into one of the games
    addEventListener("pageshow", wake);
    addEventListener("pagehide", () => { if (sound.on) keep("music", JSON.stringify(Object.fromEntries(Object.entries(sound.since).map(([n, t]) => [n, (sound.box.currentTime - t) % LOOP[n]])))); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); else if (sound.on) sound.box.suspend(); });
    if (sound.wanted) { wake(); if (!navigator.connection?.saveData) addEventListener("load", () => setTimeout(() => sound.box && get(first), 1200)); }   // so that it starts at once
  }

  /* ---------------------------------------------------------------- the wheel tracks at the edge: how far you have come */
  const chapters = shots.filter((s) => s.dataset.chapter); let tracks = null;
  if (chapters.length > 1) {
    tracks = document.createElement("nav"); tracks.className = "tracks"; tracks.setAttribute("aria-label", "Chapters");
    chapters.forEach((s, i) => { const a = document.createElement("a"); a.href = `#${s.id}`; a.textContent = i + 1; a.title = s.dataset.chapter; a.setAttribute("aria-label", `Chapter ${i + 1}: ${s.dataset.chapter}`); a.style.setProperty("--at", i / (chapters.length - 1)); tracks.append(a); });
    document.body.append(tracks);
  }

  /* ---------------------------------------------------------------- the scroll wheel is the projector */
  let asked = false;
  function show() {
    asked = false; const H = innerHeight; let current = null;
    for (const s of scenes) {
      const r = s.shot.getBoundingClientRect(), near = r.top < 2.2 * H && r.bottom > -1.2 * H;
      if (near) load(s);
      const on = r.top < .55 * H && r.bottom > .4 * H; if (on) current = s;
      if (on !== s.on) {
        s.on = on;
        if (on) { play(s); talk(s); bed(s.bed); if (sound.on) s.lines.forEach((p) => get(p.dataset.voice)); } else { s.video?.pause(); s.turn += 1; if (sound.now) hush(); if (s.noise) still(); }
      }
      if (!near || calm) continue;
      const light = s.shot.classList.contains("opening") ? 1 : Math.min(clamp((H - r.top) / ((tall.matches ? .5 : .8) * H)), clamp(r.bottom / ((tall.matches ? .4 : .7) * H)));
      s.picture.style.setProperty("--light", light.toFixed(3));
      s.picture.style.setProperty("--dim", (clamp(-r.top / (.8 * H)) * .6).toFixed(3));
      s.picture.style.setProperty("--push", (1 + .08 * clamp((H - r.top) / (r.height + H))).toFixed(4));
    }
    if (sound.on) { const after = scenes.findIndex((s) => s === current); if (after >= 0) for (const s of scenes.slice(after, after + 2)) s.lines.forEach((p) => get(p.dataset.voice)); }
    if (tracks) {
      const middle = H * .5, tops = chapters.map((c) => c.getBoundingClientRect().top), end = chapters.at(-1).getBoundingClientRect().bottom;
      tracks.classList.toggle("here", tops[0] < middle && end > middle);
      const at = tops.filter((t) => t <= middle).length - 1, next = at + 1 < tops.length ? tops[at + 1] : end;
      const way = at < 0 ? 0 : (at + clamp((middle - tops[at]) / (next - tops[at]))) / (chapters.length - 1);
      tracks.style.setProperty("--way", `${(clamp(way) * 100).toFixed(2)}%`);
      [...tracks.children].forEach((a, i) => { if (i === at) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
    }
  }
  const ask = () => { if (!asked) { asked = true; requestAnimationFrame(show); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); tall.addEventListener("change", ask); document.addEventListener("visibilitychange", ask); show();

  /* The photo arrives: one number runs with the clip. */
  const count = scenes.find((s) => s.bytes);
  if (count && !calm) { const all = Number(count.bytes.textContent); (function run() { if (count.on && count.video && !count.video.paused) count.bytes.textContent = Math.round(clamp((count.video.currentTime - .3) / 3) * all); requestAnimationFrame(run); })(); }
})();
