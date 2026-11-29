// The player in an upside-down world. Gravity pulls up: the body hangs beneath the block above its
// head, walks on that ceiling, and falls up when the block is mined away. Space pushes the body
// away from the ceiling (a downward hop); if there is nothing above where the body rises, the sky
// takes it. Mining, building, shards and the respawn cairn live here too.

const SkyPlayer = (function () {
  const P = SkyConfig.player;

  function lookDirection(yaw, pitch) {
    const cp = Math.cos(pitch);
    return {
      x: -Math.sin(yaw) * cp,
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * cp,
    };
  }

  function eyeOf(state) {
    return { x: state.pos.x, y: state.pos.y + P.eye, z: state.pos.z };
  }

  function create(spawn) {
    const inventory = {};
    for (const id of Object.keys(SkyConfig.startInventory)) inventory[id] = SkyConfig.startInventory[id];
    return {
      pos: { x: spawn.x, y: spawn.y, z: spawn.z },
      vel: { x: 0, y: 0, z: 0 },
      yaw: Math.PI - 0.55,
      pitch: -0.12,
      grounded: true,
      health: 10,
      maxHealth: 10,
      invuln: 0,
      respawn: { x: spawn.x, y: spawn.y, z: spawn.z },
      inventory,
      selected: 0,
      shards: 0,
      deaths: 0,
      target: null,
      mining: null,
      placeTimer: 0,
      bob: 0,
      walked: 0,
    };
  }

  function collides(world, x, y, z) {
    const r = P.radius;
    const h = P.height;
    const e = 0.0005;
    const x0 = Math.floor(x - r + e);
    const x1 = Math.floor(x + r - e);
    const y0 = Math.floor(y + e);
    const y1 = Math.floor(y + h - e);
    const z0 = Math.floor(z - r + e);
    const z1 = Math.floor(z + r - e);
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        for (let bx = x0; bx <= x1; bx += 1) {
          if (world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  function sweep(world, state, axis, amount) {
    if (amount === 0) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.18));
    const step = amount / steps;
    for (let i = 0; i < steps; i += 1) {
      const old = state.pos[axis];
      state.pos[axis] += step;
      if (collides(world, state.pos.x, state.pos.y, state.pos.z)) {
        state.pos[axis] = old;
        return true;
      }
    }
    return false;
  }

  function addItem(state, id, count) {
    state.inventory[id] = Math.max(0, (state.inventory[id] || 0) + count);
  }

  function countOf(state, id) {
    return state.inventory[id] || 0;
  }

  function hurt(state, amount, fx) {
    if (state.invuln > 0 || state.health <= 0) return;
    state.health = Math.max(0, state.health - amount);
    state.invuln = 1.35;
    if (fx && fx.hurt) fx.hurt();
    if (state.health <= 0) {
      state.health = state.maxHealth;
      state.deaths += 1;
      state.pos.x = state.respawn.x;
      state.pos.y = state.respawn.y;
      state.pos.z = state.respawn.z;
      state.vel.x = 0;
      state.vel.y = 0;
      state.vel.z = 0;
      state.invuln = 2.4;
      if (fx && fx.toast) fx.toast('You black out. The hollow puts you back under your cairn.');
      if (fx && fx.flash) fx.flash();
    }
  }

  function breakBlock(state, world, hit, fx) {
    const id = world.get(hit.x, hit.y, hit.z);
    if (id === 0) return;
    world.set(hit.x, hit.y, hit.z, 0);
    addItem(state, id, 1);
    if (id === SkyBlocks.ids.SHARD) {
      state.shards += 1;
      if (fx && fx.shard) fx.shard();
      if (fx && fx.toast && state.shards === SkyConfig.goalShards) fx.toast('The tenth shard hums in your pack.');
    }
    if (fx && fx.burst) fx.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, SkyBlocks.colorOf(id), 14);
    if (fx && fx.sound) fx.sound('break');
  }

  function overlapsBlock(state, bx, by, bz) {
    const r = P.radius + 0.02;
    return (
      bx + 1 > state.pos.x - r &&
      bx < state.pos.x + r &&
      by + 1 > state.pos.y + 0.01 &&
      by < state.pos.y + P.height - 0.01 &&
      bz + 1 > state.pos.z - r &&
      bz < state.pos.z + r
    );
  }

  function placeBlock(state, world, hit, fx) {
    const id = SkyConfig.hotbar[state.selected];
    if (!id || countOf(state, id) <= 0) {
      if (fx && fx.toast) fx.toast('None of those left. Mine some, or craft more.');
      return false;
    }
    const bx = hit.x + hit.nx;
    const by = hit.y + hit.ny;
    const bz = hit.z + hit.nz;
    if (!world.inBounds(bx, by, bz) || world.isSolid(bx, by, bz)) return false;
    if (overlapsBlock(state, bx, by, bz)) return false;
    world.set(bx, by, bz, id);
    addItem(state, id, -1);
    if (id === SkyBlocks.ids.CAIRN) {
      state.respawn = { x: state.pos.x, y: state.pos.y, z: state.pos.z };
      if (fx && fx.toast) fx.toast('Cairn raised. Fall into the sky and you wake under it.');
    }
    if (fx && fx.burst) fx.burst(bx + 0.5, by + 0.5, bz + 0.5, SkyBlocks.colorOf(id), 6);
    if (fx && fx.sound) fx.sound('place');
    return true;
  }

  function update(state, dt, input, world, fx) {
    const stepDt = Math.min(dt, 0.05);
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - stepDt);
    if (state.placeTimer > 0) state.placeTimer = Math.max(0, state.placeTimer - stepDt);

    // Support is above the head. Lose it and the body starts to rise.
    if (state.grounded && !collides(world, state.pos.x, state.pos.y + 0.05, state.pos.z)) {
      state.grounded = false;
    }

    let mx = 0;
    let mz = 0;
    if (input.forward) mz -= 1;
    if (input.back) mz += 1;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx /= len;
      mz /= len;
    }
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    const worldX = mx * cos - mz * sin;
    const worldZ = -mx * sin - mz * cos;

    const speed = input.brace ? P.braceSpeed : P.walkSpeed;
    const targetX = worldX * speed;
    const targetZ = worldZ * speed;
    const responsiveness = state.grounded ? (input.brace ? 9 : P.accelGround) : P.accelAir;
    const blend = 1 - Math.exp(-responsiveness * stepDt);
    state.vel.x += (targetX - state.vel.x) * blend;
    state.vel.z += (targetZ - state.vel.z) * blend;

    if (input.jumpQueued) {
      input.jumpQueued = false;
      if (state.grounded) {
        state.vel.y = -P.pushOff;
        state.grounded = false;
        if (fx && fx.sound) fx.sound('push');
      }
    }

    if (!state.grounded) {
      state.vel.y = Math.min(P.terminal, state.vel.y + P.gravity * stepDt);
    } else {
      state.vel.y = 0;
    }

    const fallSpeed = state.vel.y;
    sweep(world, state, 'x', state.vel.x * stepDt);
    sweep(world, state, 'z', state.vel.z * stepDt);

    const hitCeiling = sweep(world, state, 'y', state.vel.y * stepDt);
    if (hitCeiling) {
      if (state.vel.y > 0) {
        state.grounded = true;
        if (fallSpeed > 19) hurt(state, Math.min(4, Math.floor((fallSpeed - 19) / 3) + 1), fx);
      }
      state.vel.y = 0;
      for (let i = 0; i < 40 && !collides(world, state.pos.x, state.pos.y + 0.008, state.pos.z); i += 1) {
        state.pos.y += 0.008;
      }
    }

    // A light sway while walking, so the hanging walk has some weight.
    const moving = Math.hypot(state.vel.x, state.vel.z);
    if (moving > 0.4 && state.grounded) {
      state.walked += stepDt * moving;
      state.bob = Math.sin(state.walked * 3.4) * 0.035;
    } else {
      state.bob *= 1 - Math.min(1, stepDt * 8);
    }

    // Reach: what the crosshair is on.
    const eye = eyeOf(state);
    const dir = lookDirection(state.yaw, state.pitch);
    const hit = world.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, P.reach);
    state.target = hit;

    if (hit && input.mine) {
      const id = world.get(hit.x, hit.y, hit.z);
      if (!state.mining || state.mining.x !== hit.x || state.mining.y !== hit.y || state.mining.z !== hit.z) {
        state.mining = { x: hit.x, y: hit.y, z: hit.z, progress: 0 };
      }
      state.mining.progress += stepDt / Math.max(0.12, SkyBlocks.hardnessOf(id));
      if (state.mining.progress >= 1) {
        breakBlock(state, world, hit, fx);
        state.mining = null;
      }
    } else {
      state.mining = null;
    }

    if (hit && input.place && state.placeTimer <= 0) {
      if (placeBlock(state, world, hit, fx)) state.placeTimer = P.placeDelay;
    }

    // The open sky above the world is the way to fail.
    if (state.pos.y > world.bounds.y + 8) {
      state.pos.x = state.respawn.x;
      state.pos.y = state.respawn.y;
      state.pos.z = state.respawn.z;
      state.vel.x = 0;
      state.vel.y = 0;
      state.vel.z = 0;
      state.grounded = true;
      state.deaths += 1;
      state.invuln = 2;
      if (fx && fx.toast) fx.toast('The sky takes you. You wake under your cairn, a little wiser.');
      if (fx && fx.flash) fx.flash();
    }
  }

  return { create, update, hurt, eyeOf, lookDirection, collides };
})();
