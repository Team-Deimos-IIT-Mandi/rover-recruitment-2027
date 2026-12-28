/* Long pages on a phone: the bar with the headings shows where you are. */
"use strict";
(() => {
  const bar = document.querySelector(".jump"); if (!bar) return;
  const links = [...bar.children], heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let at = -2, asked = false;
  function show() {
    asked = false; if (!bar.clientHeight) return;            // wide windows do not have it
    const n = heads.filter((h) => h.getBoundingClientRect().top < bar.clientHeight + innerHeight * .2).length - 1;
    if (n === at) return; at = n;
    links.forEach((a, i) => { if (i === n) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    const a = links[Math.max(0, n)]; bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" });
  }
  const ask = () => { if (!asked) { asked = true; requestAnimationFrame(show); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); show();
})();
