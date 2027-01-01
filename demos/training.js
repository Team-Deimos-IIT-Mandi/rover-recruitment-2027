/* The training: tick off the steps that you've done. Your browser remembers them, nobody else sees them. */
"use strict";
(() => {
  const links = [...document.querySelectorAll(".map a")], told = document.getElementById("progress"), KEY = "training-done";
  let done = [];
  try { done = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { /* private window: it works, but forgets */ }
  function show() {
    links.forEach((a, i) => a.parentElement.classList.toggle("done", done.includes(i)));
    const next = links.findIndex((a, i) => !done.includes(i));
    told.textContent = !done.length ? "Tick off each step below when you’re done. Only your browser remembers it." :
      next < 0 ? "All eight steps done. You’re ready for Mars!" : done.length + " of 8 steps done. Next: step " + next + ".";
  }
  links.forEach((a, i) => {
    const head = document.getElementById(a.hash.slice(1)); if (!head) return;
    let last = head; while (last.nextElementSibling && last.nextElementSibling.tagName !== "H2") last = last.nextElementSibling;
    const label = document.createElement("label"), box = document.createElement("input");
    label.className = "tick"; box.type = "checkbox"; box.checked = done.includes(i);
    label.append(box, " I’ve done step " + i);
    box.onchange = () => {
      done = done.filter((n) => n !== i); if (box.checked) done.push(i);
      try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { /* see above */ }
      show();
    };
    last.after(label);
  });
  show();
})();

/* The videos: a click plays them right here. Nothing comes from YouTube before that. */
(() => {
  const ELSEWHERE = ["Uxff04u9K_8"];                         // can only be played on YouTube itself
  for (const a of document.querySelectorAll('.sheet a[href^="https://youtu.be/"]')) {
    const link = new URL(a.href), id = link.pathname.slice(1);
    a.classList.add("video"); a.target = "_blank"; a.rel = "noopener";
    if (ELSEWHERE.includes(id) || !location.protocol.startsWith("http")) continue;
    a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;      // these still open a new tab
      e.preventDefault();
      const block = a.closest("p, li"), open = block.querySelector("iframe");
      if (open) { open.remove(); return; }                    // the second click closes it
      const film = document.createElement("iframe");
      film.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&start=" + (link.searchParams.get("t") || 0);
      film.title = a.textContent; film.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
      film.allowFullscreen = true; film.referrerPolicy = "strict-origin-when-cross-origin";
      block.append(film);
    };
  }
})();
