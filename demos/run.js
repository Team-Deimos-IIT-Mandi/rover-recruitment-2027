/* Python right on the page. Every <div class="try" data-try="NAME"> becomes an editor with a button to run it.
   The programs are the same files as in the zip. Nothing is sent to us: it all happens in the browser of the visitor. */
"use strict";
(() => {
  const TASKS = {
    sensors: { folder: "training", file: "step_3_sensors.py", needs: ["draw.py", "thermometers.csv"], check: `
blamed = {n for n in ('front', 'middle', 'back') if n + ' looks wrong' in out}
seconds = [int(l.split()[1]) for l in out.splitlines() if 'middle looks wrong' in l]
limit = space.get('LIMIT', 0)
if not blamed:
    verdict = [False, 'Now it blames nobody at all. Is your LIMIT too big?']
elif blamed - {'middle'} and limit < 1.5:
    verdict = [False, 'It still blames honest thermometers. They are not exact, so try a bigger LIMIT.']
elif blamed - {'middle'} and '/ 3' in code:
    verdict = [False, 'Almost! Near the end it still blames honest ones, because the broken one pulls the average away. Take the middle one of the three values instead (number 2 below).']
elif blamed - {'middle'}:
    verdict = [False, 'It still blames an honest one now and then. Try another LIMIT.']
elif min(seconds) < 62:
    verdict = [False, f'It blames the middle one in second {min(seconds)}, but at that time it was still honest. Try a bigger LIMIT.']
else:
    verdict = [True, f'Right! It only blames the broken one, for the first time in second {min(seconds)}. It broke in second 62.' + (' That is faster than ours!' if min(seconds) < 69 else '')]
` },
    tanks: { folder: "training", file: "step_4_first.py", needs: ["draw.py", "tanks.csv"], check: `
real = {'T1': 31, 'T2': 44, 'T3': 25, 'T4': 38, 'T5': 47}
good = sum(abs(space['when'](space['tanks'][n]) - t) <= 2 for n, t in real.items())
early = sum(space['when'](space['tanks'][n]) < t - 2 for n, t in real.items())
if good == 5:
    verdict = [True, 'All five are right! Your program tells a splash from a leak.']
elif early:
    verdict = [False, f'{good} of 5 are right. In {early} of them your program is too early: it falls for the splash. What is different a few seconds after a real leak?']
else:
    verdict = [False, f'{good} of 5 are right. The others come too late. Is your condition too strict?']
` },
    bytes: { folder: "training", file: "step_5_picture.py", needs: [], pillow: true, check: `
mine = [list(c) for c in space['circles']]
ours = [[40, 80, 25, 2], [100, 90, 15, 2], [160, 70, 35, 2], [125, 30, 8, 3], [180, 15, 12, 6]]
size = len(space['packet'])
if mine == ours and size == 20:
    verdict = [False, 'It runs! This is still our picture, though. Change a few numbers in circles, or add a line, and run it again.']
else:
    verdict = [True, f'That is your own picture, and it takes {size} bytes.' + (' And you send the sky, too!' if size % 4 == 1 else '')]
` },
    turn: { folder: "training", file: "step_7_turn.py", needs: [], check: `
f = space['how_far']
tests = [(0, 90, 90), (90, 0, -90), (30, 50, 20), (350, 10, 20), (10, 350, -20), (170, 190, 20), (270, 45, 135), (5, 5, 0)]
wrong = [(a, b, c, f(a, b)) for a, b, c in tests if abs(f(a, b) - c) > 1e-6]
inside = [350, 10, 20] in [list(t) for t in space.get('tests', [])]
if not inside and wrong:
    verdict = [False, 'Everything looks right, but is it? Add the test [350, 10, 20], to the list and run it again.']
elif wrong:
    a, b, c, got = wrong[0]
    verdict = [False, f'You have caught it! From {a} to {b} it says {got}, but {c} is right. Now repair how_far. We try {len(tests)} cases, and {len(wrong)} are still wrong.']
else:
    verdict = [True, f'Repaired! We have tried {len(tests)} cases, and all of them are right.' + ('' if inside else ' Please keep [350, 10, 20], as a test, so that nobody breaks it again.')]
` },
    pillow: { folder: "photo", file: "pillow_basics.py", needs: [["photo_05.jpg", "photos/album_1/photo_05.jpg"]], pillow: true, check: `
verdict = [True, 'It works. Change a number in the drawing and run it again!']
` },
    codec: { folder: "photo", file: "codec_boxes.py", needs: ["easy_picture.py", ...Array.from({ length: 10 }, (_, i) => `photo_${String(i + 1).padStart(2, "0")}.jpg`)], pillow: true, pairs: true, after: `
from PIL import Image as _I
_photos = [_I.open(f'photo_{i:02d}.jpg').convert('RGB') for i in range(1, 11)]
_packet = bytes(encode(_photos, 1000))
print('The packet has', len(_packet), 'of 1000 bytes', '' if len(_packet) <= 1000 else ': TOO BIG, nothing would arrive!')
_pictures = decode(_packet)
for _i, _p in enumerate(_pictures[:10]):
    _p.convert('RGB').resize((640, 360)).save(f'got_{_i + 1:02d}.png')
`, check: `
size, many = len(space['_packet']), len(space['_pictures'])
if size > 1000:
    verdict = [False, f'{size} bytes are too many. Nothing would arrive.']
elif many != 10:
    verdict = [False, f'decode gave us {many} pictures, but there are 10 photos.']
else:
    verdict = [True, f'All ten photos in {size} bytes, so {1000 - size} are still free. Look at each pair: what would you get wrong if you only saw the right one?']
` },
  };
  const HELP = {
    SyntaxError: "Python can't read this line. Is a bracket, a quotation mark or a colon missing? Look at the line above it, too.",
    IndentationError: "The spaces at the beginning of this line don't fit. Lines that belong together start at the same place.",
    TabError: "This line mixes tabs and spaces. Delete what's in front of it and type spaces.",
    NameError: "Python doesn't know this name. Is it spelled the same everywhere, and did you set it before you used it?",
    TypeError: "Two things don't go together here, a text and a number, for example. Print them to see what they are.",
    ValueError: "The kind of thing is right, but its value isn't. A byte, for example, only goes from 0 to 255.",
    IndexError: "The list isn't that long. Remember that the first one is number 0.",
    KeyError: "The dictionary has no entry with this name. Print the dictionary to see its names.",
    AttributeError: "This thing can't do that. Is it really what you think it is? Print type(...) of it.",
    ZeroDivisionError: "You're dividing by zero. Which number is 0 here, and why?",
    ModuleNotFoundError: "This library isn't here. On this page you've got plain Python, and Pillow where the task needs it.",
    FileNotFoundError: "There's no file with this name here. On this page you only have the files of this task.",
    UnboundLocalError: "You use this name in the function before it gets a value there.",
  };
  const safe = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window */ } } };
  const make = (kind, name, text) => { const e = document.createElement(kind); if (name) e.className = name; if (text) e.textContent = text; return e; };
  let worker = null, busy = null;                            // one Python for the whole page
  const kept = {};
  const fetched = (path) => (kept[path] ??= fetch(path).then((a) => { if (!a.ok) throw new Error(`${path} isn't there`); return a.arrayBuffer(); }).catch((e) => { delete kept[path]; throw e; }));

  for (const place of document.querySelectorAll(".try[data-try]")) {
    const task = TASKS[place.dataset.try], KEY = `try-${place.dataset.try}`, base = `files/${task.folder}/`; if (!task) continue;
    const head = make("div", "head"), run = make("button", "button", "Run"), stop = make("button", "button light", "Stop"), again = make("button", "button light", "Our version again");
    const edit = make("div", "edit"), lines = make("pre"), area = make("textarea"), state = make("p", "state"), said = make("pre", "said"), verdict = make("p", "verdict"), shown = make("div", "shown");
    for (const b of [run, stop, again]) b.type = "button"; stop.hidden = true; said.hidden = true; verdict.hidden = true; lines.setAttribute("aria-hidden", "true"); state.setAttribute("role", "status"); verdict.setAttribute("role", "status");
    Object.assign(area, { spellcheck: false, wrap: "off", autocomplete: "off" }); area.setAttribute("autocapitalize", "off"); area.setAttribute("autocorrect", "off"); area.setAttribute("aria-label", `The program ${task.file}`);
    head.append(make("b", "", task.file), run, stop, again); edit.append(lines, area); place.append(head, edit, state, said, verdict, shown);
    let ours = "", bad = null, timer = null;
    const number = () => { const n = area.value.split("\n").length; lines.replaceChildren(...Array.from({ length: n }, (_, i) => { const s = make(i + 1 === bad ? "mark" : "span", "", `${i + 1}\n`); return s; })); area.rows = Math.min(n + 1, 30); };
    const open = async () => { if (ours) return; ours = new TextDecoder().decode(await fetched(base + task.file)).replace(/\r/g, ""); area.value = safe.get(KEY) ?? ours; number(); };
    new IntersectionObserver((seen, me) => { if (seen.some((s) => s.isIntersecting)) { me.disconnect(); open().catch(() => { state.textContent = "We couldn't load this program. Are you online?"; }); } }, { rootMargin: "600px" }).observe(place);
    area.addEventListener("input", () => { bad = null; number(); safe.set(KEY, area.value === ours ? null : area.value); });
    area.addEventListener("scroll", () => { lines.scrollTop = area.scrollTop; });
    let leave = false;                                       // Escape, then Tab: on to the next button
    area.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { leave = true; return; }
      const from = area.selectionStart, put = (text) => { e.preventDefault(); area.setRangeText(text, from, area.selectionEnd, "end"); area.dispatchEvent(new Event("input")); };
      if (e.key === "Tab" && !e.shiftKey && !leave) put("    ");
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run.click(); }
      else if (e.key === "Enter" && !e.isComposing) { const line = area.value.slice(area.value.lastIndexOf("\n", from - 1) + 1, from); put("\n" + line.match(/^ */)[0] + (/:\s*(#.*)?$/.test(line) ? "    " : "")); }
      if (e.key !== "Shift") leave = false;
    });
    again.onclick = () => { if (area.value !== ours) { const mine = area.value; area.value = ours; safe.set(KEY, null); bad = null; number(); state.replaceChildren("This is our version again. ", Object.assign(make("button", "link", "Bring mine back"), { type: "button", onclick: () => { area.value = mine; safe.set(KEY, mine); number(); state.textContent = ""; } })); } };
    const over = (text) => { clearTimeout(timer); busy = null; run.disabled = false; stop.hidden = true; state.textContent = text; };
    const kill = (text) => { worker?.terminate(); worker = null; over(text); };
    stop.onclick = () => kill("Stopped.");
    run.onclick = async () => {
      if (busy) busy("Stopped, because you've started another program."); busy = kill; run.disabled = true; stop.hidden = false; bad = null; number();
      said.textContent = ""; said.hidden = true; verdict.hidden = true; shown.replaceChildren(); state.textContent = "One moment.";
      try {
        await open(); const files = {};
        await Promise.all(task.needs.map(async (n) => { const [from, to] = Array.isArray(n) ? n : [n, n]; files[to] = await fetched(base + from); }));
        if (busy !== kill) return;
        worker ??= new Worker("demos/run-worker.js", { type: "module" });
        worker.onerror = () => kill("Python didn't start. Are you online? A very old browser can't do it either. You can always run it on your computer instead.");
        worker.onmessage = ({ data: { kind, value } }) => {
          if (kind === "state") { state.textContent = value; if (value.startsWith("It's")) { clearTimeout(timer); timer = setTimeout(() => kill("We stopped it after a minute. Is there a loop that never ends?"), 60000); } }
          if (kind === "out") { said.hidden = false; said.textContent = (said.textContent + value).replace(/^Now open \/work\/([\w.]+)$/gm, "$1 is ready, see below"); }
          if (kind === "failed") kill(`Python didn't start: ${value}`);
          if (kind === "done") { over("Done."); finish(value); }
        };
        worker.postMessage({ name: task.file, code: area.value, files, pillow: task.pillow, after: task.after, check: task.check });
      } catch (e) { over(`That didn't work: ${e.message}. Are you online?`); }
    };
    function finish(value) {
      if (value.error) {
        said.hidden = false; said.textContent += (said.textContent && !said.textContent.endsWith("\n") ? "\n" : "") + value.error.text; bad = value.error.line; number();
        state.textContent = ""; verdict.hidden = false; verdict.className = "verdict no"; verdict.textContent = `${bad ? `Look at line ${bad}. ` : ""}${HELP[value.error.kind] || "Read the last line of the message first. It says what went wrong."}`; return;
      }
      if (value.verdict) { verdict.hidden = false; verdict.className = `verdict ${value.verdict[0] ? "yes" : "no"}`; verdict.textContent = value.verdict[1]; }
      for (const [name, bytes] of Object.entries(value.files)) {
        if (name.endsWith(".html")) { const f = make("iframe"); f.setAttribute("sandbox", ""); f.title = "Curves"; f.srcdoc = new TextDecoder().decode(bytes); shown.append(f); continue; }
        const picture = make("img"); picture.src = URL.createObjectURL(new Blob([bytes], { type: "image/png" })); picture.onload = () => URL.revokeObjectURL(picture.src); picture.alt = "What your program has drawn";
        if (task.pairs && name.startsWith("got_")) { const pair = make("div", "pair"), sent = make("img"); sent.src = `${base}photo_${name.slice(4, 6)}.jpg`; sent.alt = "The photo"; pair.append(sent, picture); shown.append(pair); } else shown.append(picture);
      }
    }
  }
})();

/* Step 0: say what it prints, and we tell you if it's right. */
(() => {
  const head = document.getElementById("step-0-check-yourself"); if (!head) return;
  const all = []; for (let e = head.nextElementSibling; e && e.tagName !== "H2"; e = e.nextElementSibling) if (e.tagName === "DETAILS") all.push(e);
  const total = document.createElement("p"); total.className = "verdict"; total.setAttribute("role", "status"); total.hidden = true; let right = new Map();
  all.forEach((box, i) => {
    const wanted = box.querySelector("p code").textContent.trim(), form = document.createElement("form"), field = document.createElement("input"), go = document.createElement("button"), told = document.createElement("span");
    form.className = "guess"; field.setAttribute("aria-label", `What does number ${i + 1} print?`); field.placeholder = "It prints ..."; field.autocomplete = "off"; field.autocapitalize = "off"; field.spellcheck = false; go.textContent = "Check"; go.className = "button light"; told.setAttribute("role", "status");
    form.append(field, go, told); box.before(form);
    form.onsubmit = (e) => {
      e.preventDefault(); const said = field.value.trim().replace(/^["'`]|["'`]$/g, "").toLowerCase(); if (!said) return;
      const ok = said === wanted.toLowerCase(); told.textContent = ok ? "Right!" : "Not quite. Read it once more, line by line, or open the answer."; told.className = ok ? "good" : "";
      if (!right.has(i)) right.set(i, ok);                   // the first try counts
      if (right.size === all.length) { const n = [...right.values()].filter(Boolean).length; total.hidden = false; total.className = `verdict ${n > 2 ? "yes" : "no"}`; total.textContent = n > 2 ? `${n} of 5 at the first try. You know enough, go on with step 1!` : `${n} of 5 at the first try. Do a few lessons of the course first, and then come back. You've got time.`; }
    };
  });
  all.at(-1)?.after(total);
})();
