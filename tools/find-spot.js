(() => {
  const g = window.SkyhollowGame;
  const w = g.world;
  const p = g.player;
  const eye = SkyPlayer.eyeOf(p);
  const results = [];
  for (let x = 44; x <= 70; x += 1) {
    for (let z = 44; z <= 56; z += 1) {
      const ground = w.lowestSolid(x, z);
      if (ground < 30) continue;
      p.pos.x = x + 0.5;
      p.pos.z = z + 0.5;
      p.pos.y = ground - SkyConfig.player.height - 0.002;
      const e = SkyPlayer.eyeOf(p);
      const tx = x + 4.5;
      const tz = z + 0.5;
      const ty = w.lowestSolid(x + 4, z) + 0.2;
      const dx = tx - e.x;
      const dy = ty - e.y;
      const dz = tz - e.z;
      const yaw = Math.atan2(-dx, -dz);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const dir = SkyPlayer.lookDirection(yaw, pitch);
      const hit = w.raycast(e.x, e.y, e.z, dir.x, dir.y, dir.z, 5.6);
      if (!hit) continue;
      const dist = Math.hypot(hit.x + 0.5 - e.x, hit.y + 0.5 - e.y, hit.z + 0.5 - e.z);
      const isCeiling = hit.y === w.lowestSolid(hit.x, hit.z);
      if (isCeiling && dist > 3.4 && hit.y >= 41) {
        results.push({ x: x + 0.5, z: z + 0.5, ground, hit: [hit.x, hit.y, hit.z], dist: +dist.toFixed(2), pitch: +pitch.toFixed(2), yaw: +yaw.toFixed(2) });
      }
    }
  }
  return results.slice(0, 24);
})()
