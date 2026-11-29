(async () => {
  const g = window.SkyhollowGame;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
  const p = g.player;
  const world = g.world;
  const canvas = document.getElementById('stage');
  const out = {};

  document.getElementById('title').hidden = true;
  document.getElementById('hud').hidden = false;
  g.running = true;
  g.paused = false;
  await sleep(250);

  out.start = { x: +p.pos.x.toFixed(3), y: +p.pos.y.toFixed(3), z: +p.pos.z.toFixed(3), grounded: p.grounded };
  out.supportStart = world.ceilingAbove(p.pos.x, p.pos.z, p.pos.y + 1.5);

  key('KeyW', true);
  await sleep(700);
  key('KeyW', false);
  await sleep(250);
  out.walked = {
    dx: +(p.pos.x - out.start.x).toFixed(3),
    dz: +(p.pos.z - out.start.z).toFixed(3),
    grounded: p.grounded,
    y: +p.pos.y.toFixed(3),
  };

  // Look straight up and mine the ceiling block the body hangs from.
  p.yaw = 0;
  p.pitch = 1.5;
  await sleep(120);
  const ceiling = world.ceilingAbove(p.pos.x, p.pos.z, p.pos.y + 1.5);
  out.ceilingBlock = { x: Math.floor(p.pos.x), y: ceiling, z: Math.floor(p.pos.z) };
  out.ceilingBefore = ceiling >= 0 ? world.get(Math.floor(p.pos.x), ceiling, Math.floor(p.pos.z)) : -1;
  const yBefore = p.pos.y;
  canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
  await sleep(700);
  window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  await sleep(500);
  out.ceilingAfter = world.get(out.ceilingBlock.x, out.ceilingBlock.y, out.ceilingBlock.z);
  out.riseAfterMine = +(p.pos.y - yBefore).toFixed(3);
  out.groundedAfterMine = p.grounded;
  out.newCeiling = world.ceilingAbove(p.pos.x, p.pos.z, p.pos.y + 1.5);

  // Snatcher contact should hurt. The body may still be rising toward the ceiling the mining opened,
  // so wait for it to settle first: contact depends on the creature hanging at the same ceiling.
  for (let i = 0; i < 20 && !p.grounded; i += 1) await sleep(100);
  await sleep(120);

  const snatcher = g.mobs.list.find((m) => m.kind === 'snatcher');
  if (snatcher) {
    const healthBefore = p.health;
    // The game re-anchors a snatcher to the ceiling above it every tick, so placing it mid-body
    // leaves it hanging just out of the body box. Put it at that anchor, where it really lives.
    const anchor = world.ceilingAbove(p.pos.x, p.pos.z, p.pos.y + 1.5);
    snatcher.x = p.pos.x;
    snatcher.z = p.pos.z;
    snatcher.y = anchor >= 0 ? anchor - snatcher.size * 0.55 : p.pos.y + 0.9;
    snatcher.cool = 0;
    p.invuln = 0;
    // Sting range is thin and the body drifts, so sample a handful of ticks instead of one.
    let ticks = 0;
    for (; ticks < 8 && p.health >= healthBefore; ticks += 1) await sleep(100);
    out.snatcher = {
      healthBefore,
      healthAfter: p.health,
      damaged: p.health < healthBefore,
      anchor,
      ticks,
    };
    p.health = 10;
  }

  // The open sky above the world is the fail state.
  const deathsBefore = p.deaths;
  p.pos.y = 95;
  await sleep(450);
  out.death = {
    deathsAdded: p.deaths - deathsBefore,
    respawnedNear: Math.abs(p.pos.y - p.respawn.y) < 0.2,
    health: p.health,
  };

  // Pack / crafting.
  key('KeyE', true);
  key('KeyE', false);
  await sleep(250);
  out.bagOpen = !document.getElementById('bag').hidden;
  const woodBefore = p.inventory[4] || 0;
  const planksBefore = p.inventory[6] || 0;
  const buttons = [...document.querySelectorAll('#recipes button[data-recipe]')];
  if (buttons[0]) buttons[0].click();
  await sleep(200);
  out.craft = { woodBefore, woodAfter: p.inventory[4] || 0, planksBefore, planksAfter: p.inventory[6] || 0 };
  key('KeyE', true);
  key('KeyE', false);
  await sleep(200);

  // Win at ten shards.
  p.shards = 10;
  await sleep(400);
  out.win = {
    won: g.won,
    screenVisible: !document.getElementById('win').hidden,
    running: g.running,
  };

  return out;
})()
