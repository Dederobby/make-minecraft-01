(() => {
  const g = window.SkyhollowGame;
  const p = g.player;
  const w = g.world;
  const fx = {};
  g.running = false;
  g.paused = true;

  const input = { forward: false, back: false, left: false, right: false, brace: false, jumpQueued: true, mine: false, place: false };
  const before = {
    grounded: p.grounded,
    vy: p.vel.y,
    y: p.pos.y,
    probe: SkyPlayer.collides(w, p.pos.x, p.pos.y + 0.05, p.pos.z),
  };
  SkyPlayer.update(p, 1 / 60, input, w, fx);
  const after = { grounded: p.grounded, vy: p.vel.y, y: p.pos.y, queued: p.jumpQueued };

  p.grounded = true;
  p.vel.y = 0;
  p.pos.y = 40.248;
  SkyPlayer.update(p, 1 / 60, { ...input, jumpQueued: true }, w, fx);
  const forced = { grounded: p.grounded, vy: p.vel.y, y: p.pos.y };

  return { before, after, forced, pushOff: SkyConfig.player.pushOff, gravity: SkyConfig.player.gravity };
})()
