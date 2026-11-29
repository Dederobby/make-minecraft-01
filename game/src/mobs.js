// The hollow's creatures. Snatchers are dark cubes that cling to island undersides like the player
// does: they crawl after the player and sting on contact, and if the ceiling they hold to is mined
// away they drift up into the sky. Lumens are harmless glowing motes that float in the open air.

const SkyMobs = (function () {
  function seededRandom(seed) {
    let s = seed >>> 0;
    return function next() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function findUnderside(world, rand) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const x = 6 + rand() * 84;
      const z = 6 + rand() * 84;
      const ground = world.lowestSolid(Math.floor(x), Math.floor(z));
      if (ground < 18) continue;
      if (Math.hypot(x - 48, z - 48) < 9) continue;
      return { x, z, y: ground };
    }
    return null;
  }

  function create(world, seed) {
    const rand = seededRandom(seed ^ 0x9e3779b9);
    const list = [];

    for (let i = 0; i < 9; i += 1) {
      const spot = findUnderside(world, rand);
      if (!spot) continue;
      list.push({
        kind: 'snatcher',
        x: spot.x,
        y: spot.y - 0.42,
        z: spot.z,
        size: 0.8,
        dir: rand() * Math.PI * 2,
        phase: rand() * Math.PI * 2,
        cool: 0,
        chase: 0,
      });
    }

    for (let i = 0; i < 18; i += 1) {
      const x = 6 + rand() * 84;
      const z = 6 + rand() * 84;
      const y = 14 + rand() * 50;
      if (world.isSolid(Math.floor(x), Math.floor(y), Math.floor(z))) continue;
      list.push({
        kind: 'lumen',
        x,
        y,
        z,
        homeX: x,
        homeY: y,
        homeZ: z,
        phase: rand() * Math.PI * 2,
        speed: 0.25 + rand() * 0.5,
        size: 0.2 + rand() * 0.12,
      });
    }

    return { list, rand };
  }

  function update(mobs, world, player, dt, fx) {
    for (const mob of mobs.list) {
      if (mob.kind === 'lumen') {
        mob.phase += dt * mob.speed;
        mob.x = mob.homeX + Math.sin(mob.phase * 0.9) * 1.6;
        mob.y = mob.homeY + Math.sin(mob.phase * 1.4 + 1.2) * 1.1;
        mob.z = mob.homeZ + Math.cos(mob.phase * 0.7) * 1.6;
        continue;
      }

      // A snatcher hangs from the first ceiling above it; with none, it falls upward too.
      const ceiling = world.ceilingAbove(mob.x, mob.z, mob.y + mob.size * 0.5);
      if (ceiling >= 0 && ceiling - mob.y < 3) {
        mob.y = ceiling - mob.size * 0.55;
      } else {
        mob.y += 7 * dt;
      }

      const dx = player.pos.x - mob.x;
      const dz = player.pos.z - mob.z;
      const horizontal = Math.hypot(dx, dz);
      const sameLayer = Math.abs(player.pos.y + 0.9 - mob.y) < 2.2;
      if (horizontal < 15 && sameLayer && player.health > 0) {
        mob.dir = Math.atan2(dz, dx);
        mob.chase = Math.min(1.8, mob.chase + dt);
      } else {
        mob.chase = Math.max(0, mob.chase - dt * 0.5);
        mob.dir += (mobs.rand() - 0.5) * dt * 3;
      }
      const speed = 0.7 + mob.chase * 1.4;
      const nx = mob.x + Math.cos(mob.dir) * speed * dt;
      const nz = mob.z + Math.sin(mob.dir) * speed * dt;
      if (world.ceilingAbove(nx, nz, mob.y + mob.size * 0.5) >= 0) {
        mob.x = Math.max(1, Math.min(world.bounds.x - 2, nx));
        mob.z = Math.max(1, Math.min(world.bounds.z - 2, nz));
      } else {
        mob.dir += Math.PI * 0.7;
      }

      if (mob.cool > 0) mob.cool -= dt;
      // Touch is any overlap between the snatcher's cube and the player's body box, from any side:
      // a point radius missed a creature hanging beside the shoulder or just above the head.
      const half = mob.size / 2;
      const bodyBottom = player.pos.y - 0.12;
      const bodyTop = player.pos.y + SkyConfig.player.height + 0.12;
      const touching =
        horizontal < half + SkyConfig.player.radius + 0.12 &&
        mob.y + half > bodyBottom &&
        mob.y - half < bodyTop;
      if (touching && mob.cool <= 0) {
        SkyPlayer.hurt(player, 1, fx);
        // Standing dead centre must still throw the player off the creature.
        const away = horizontal > 0.05 ? { x: dx / horizontal, z: dz / horizontal } : { x: Math.cos(mob.dir), z: Math.sin(mob.dir) };
        player.vel.x += away.x * 3.4;
        player.vel.z += away.z * 3.4;
        mob.cool = 1.4;
        if (fx && fx.sound) fx.sound('hurt');
      }

      // Snatchers that drift out of the world are gone.
      if (mob.y > world.bounds.y + 6) mob.dead = true;
    }
    mobs.list = mobs.list.filter((mob) => !mob.dead);
  }

  function instances(mobs, out) {
    for (const mob of mobs.list) {
      if (mob.kind === 'lumen') {
        const pulse = 0.85 + Math.sin(mob.phase * 3.1) * 0.15;
        const s = mob.size * pulse;
        out.push(mob.x - s / 2, mob.y - s / 2, mob.z - s / 2, s, s, s, 1, 0.82, 0.5, 1);
        out.push(mob.x - s * 0.16, mob.y - s * 0.16, mob.z - s * 0.16, s * 0.32, s * 0.32, s * 0.32, 1, 0.95, 0.78, 1);
        continue;
      }
      const size = mob.size;
      const x = mob.x - size / 2;
      const y = mob.y - size / 2;
      const z = mob.z - size / 2;
      out.push(x, y, z, size, size, size, 0.24, 0.19, 0.34, 0.06);
      // A glowing seam around the body, so the creature reads from any side.
      const seam = [1, 0.42, 0.74, 1];
      out.push(mob.x - 0.24, mob.y - 0.06, mob.z - 0.42, 0.48, 0.09, 0.04, ...seam);
      out.push(mob.x - 0.24, mob.y - 0.06, mob.z + 0.38, 0.48, 0.09, 0.04, ...seam);
      out.push(mob.x - 0.42, mob.y - 0.06, mob.z - 0.24, 0.04, 0.09, 0.48, ...seam);
      out.push(mob.x + 0.38, mob.y - 0.06, mob.z - 0.24, 0.04, 0.09, 0.48, ...seam);
      out.push(
        mob.x - 0.13,
        mob.y - size * 0.62,
        mob.z - 0.13,
        0.26,
        0.22,
        0.26,
        1,
        0.36,
        0.72,
        1,
      );
    }
  }

  return { create, update, instances };
})();
