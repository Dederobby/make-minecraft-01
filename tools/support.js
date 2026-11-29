(() => {
  const g = window.SkyhollowGame;
  const p = g.player;
  const w = g.world;
  const err = (fn) => {
    try {
      return fn();
    } catch (e) {
      return String(e);
    }
  };
  return {
    pos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
    height: SkyConfig.player.height,
    vy: p.vel.y,
    grounded: p.grounded,
    collidesAtProbe: err(() => SkyPlayer.collides(w, p.pos.x, p.pos.y + 0.05, p.pos.z)),
    collidesAtHead: err(() => SkyPlayer.collides(w, p.pos.x, p.pos.y + 0.001, p.pos.z)),
    blocks: [
      [48, 40, 48],
      [48, 41, 48],
      [48, 42, 48],
      [48, 43, 48],
      [48, 44, 48],
    ].map((v) => [v, w.get(v[0], v[1], v[2])]),
    lowest: w.lowestSolid(48, 48),
    jumpQueued: p.jumpQueued,
    paused: g.paused,
    running: g.running,
  };
})()
