(async () => {
  const g = window.SkyhollowGame;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const p = g.player;
  const w = g.world;
  const canvas = document.getElementById('stage');
  const out = {};

  document.getElementById('title').hidden = true;
  document.getElementById('hud').hidden = false;
  g.running = true;
  g.paused = false;
  await sleep(250);

  // Place a block against the ceiling, well ahead of the body.
  const eye = SkyPlayer.eyeOf(p);
  const dx = 2;
  const dy = 0.35;
  const dz = 0;
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  p.yaw = yaw;
  p.pitch = pitch;
  await sleep(200);
  out.target = p.target ? [p.target.x, p.target.y, p.target.z] : null;
  const planksBefore = p.inventory[6] || 0;
  p.selected = 3;
  canvas.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }));
  await sleep(150);
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }));
  await sleep(250);
  out.placed = {
    planksBefore,
    planksAfter: p.inventory[6] || 0,
    target: p.target ? [p.target.x, p.target.y, p.target.z] : null,
    at: p.target ? [p.target.x + p.target.nx, p.target.y + p.target.ny, p.target.z + p.target.nz] : null,
  };
  if (out.placed.at) out.placed.blockThere = w.get(...out.placed.at);

  // Jump: the push is downward, away from the ceiling, and gravity brings the body back up.
  const y0 = p.pos.y;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  await sleep(160);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  out.jump = { y0: +y0.toFixed(3), yAfter: +p.pos.y.toFixed(3), vy: +p.vel.y.toFixed(2), dropped: p.pos.y < y0 };
  await sleep(1200);
  out.landed = { y: +p.pos.y.toFixed(3), grounded: p.grounded };

  // With no ceiling above, the body keeps rising.
  p.pos.x = 10;
  p.pos.z = 10;
  p.pos.y = 70;
  p.grounded = false;
  p.vel.y = 0;
  await sleep(700);
  out.rising = { y: +p.pos.y.toFixed(2), vy: +p.vel.y.toFixed(2), rising: p.vel.y > 1 };

  return out;
})()
