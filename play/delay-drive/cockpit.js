/* Your cockpit. Change everything here!
 *
 * startCockpit(world, place) is called once when the drive starts. `place` is an empty part of the
 * page that belongs to you. world.js explains what `world` can do.
 */
window.startCockpit = function (world, place) {
  place.innerHTML = '<canvas width="900" height="480"></canvas><p class="info"></p>' +
    "<p>Drive with your arrow keys. Let go to stop.</p>";
  const canvas = place.querySelector("canvas"), info = place.querySelector(".info");
  const pressed = {};

  function steer() {
    world.send({
      forward: (pressed.ArrowUp ? 1 : 0) - (pressed.ArrowDown ? 1 : 0),
      turn: (pressed.ArrowLeft ? 1 : 0) - (pressed.ArrowRight ? 1 : 0),
    });
  }
  window.onkeydown = (e) => { if (e.key.startsWith("Arrow")) { pressed[e.key] = true; steer(); e.preventDefault(); } };
  window.onkeyup = (e) => { if (e.key.startsWith("Arrow")) { pressed[e.key] = false; steer(); } };
  window.onblur = () => { for (const k in pressed) pressed[k] = false; steer(); };

  function draw() {
    const picture = world.picture();
    world.drawCamera(canvas, picture);
    if (picture) {
      info.textContent = "This picture is " + (world.time() - picture.sent).toFixed(1) +
        " seconds old. You'd driven about " + picture.x.toFixed(1) + " of 40 m by then.";
    }
    if (!world.result()) requestAnimationFrame(draw);
  }
  draw();
};
