(() => {
  const g = window.SkyhollowGame;
  const w = g.world;
  const p = g.player;
  const report = [];
  function test(x, z, tx, ty, tz) {
    const ground = w.lowestSolid(Math.floor(x), Math.floor(z));
    p.pos.x = x;
    p.pos.z = z;
    p.pos.y = ground - SkyConfig.player.height - 0.002;
    const e = SkyPlayer.eyeOf(p);
    const dx = tx - e.x;
    const dy = ty - e.y;
    const dz = tz - e.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    const dir = SkyPlayer.lookDirection(yaw, pitch);
    const hit = w.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, 5.6);
    report.push({
      from: [x, z],
      ground,
      pitch: +pitch.toFixed(3),
      hit: hit && [hit.x, hit.y, hit.z],
      hitName: hit ? SkyBlocks.nameOf(w.get(hit.x, hit.y, hit.z)) : null,
      dist: hit ? +Math.hypot(hit.x + 0.5 - e.x, hit.y + 0.5 - e.y, hit.z + 0.5 - e.z).toFixed(2) : null,
      ceiling: hit ? hit.y === w.lowestSolid(hit.x, hit.z) : null,
    });
  }
  test(66.5, 48.5, 70.5, 42.15, 48.5);
  test(66.5, 48.5, 71.5, 42.15, 48.5);
  test(68.5, 48.5, 71.5, 42.15, 48.5);
  test(66.5, 52.5, 70.5, 42.15, 52.5);
  test(62.5, 48.5, 67.5, 42.15, 48.5);
  test(58.5, 48.5, 63.5, 42.15, 48.5);
  test(66.5, 56.5, 70.5, 42.15, 56.5);
  test(70.5, 44.5, 71.5, 42.2, 44.5);
  return report;
})()
