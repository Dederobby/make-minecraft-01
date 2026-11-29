(async () => {
  const g = window.SkyhollowGame;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const p = g.player;
  document.getElementById('title').hidden = true;
  document.getElementById('hud').hidden = false;
  g.running = true;
  g.paused = true;
  await sleep(200);

  const out = { start: { y: p.pos.y, grounded: p.grounded, vy: p.vel.y } };
  const empty = () => {};
  const fx = { burst: empty, toast: empty, hurt: empty, flash: empty, shard: empty, sound: empty };
  SkyPlayer.update(
    p,
    1 / 60,
    { forward: false, back: false, left: false, right: false, brace: false, jumpQueued: true, mine: false, place: false },
    g.world,
    fx,
  );
  out.step = { y: +p.pos.y.toFixed(3), vy: +p.vel.y.toFixed(2), grounded: p.grounded, queued: p.jumpQueued };

  for (let i = 0; i < 40; i += 1) {
    SkyPlayer.update(
      p,
      1 / 60,
      { forward: false, back: false, left: false, right: false, brace: false, jumpQueued: false, mine: false, place: false },
      g.world,
      fx,
    );
  }
  out.after40 = { y: +p.pos.y.toFixed(3), vy: +p.vel.y.toFixed(2), grounded: p.grounded };

  // Now the real key path through the page listener.
  g.paused = false;
  await sleep(120);
  out.beforeKey = { y: +p.pos.y.toFixed(3), vy: +p.vel.y.toFixed(2), grounded: p.grounded };
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  await sleep(120);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  await sleep(160);
  out.afterKey = { y: +p.pos.y.toFixed(3), vy: +p.vel.y.toFixed(2), grounded: p.grounded };
  return out;
})()
