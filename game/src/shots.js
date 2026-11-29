// The scenes behind ?shot=start|play|build|fall: each one puts the real game into a state worth a
// screenshot, using the same world, blocks, lighting and HUD the player sees. Main paints the scene
// and sets window.__shotReady.

const SkyShots = (function () {
  function cameraLookingAt(px, py, pz, tx, ty, tz, fov) {
    const dx = tx - px;
    const dy = ty - py;
    const dz = tz - pz;
    return {
      x: px,
      y: py,
      z: pz,
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(dy, Math.hypot(dx, dz)),
      fov: fov || 72,
    };
  }

  function aimAt(player, tx, ty, tz) {
    const eye = SkyPlayer.eyeOf(player);
    const dx = tx - eye.x;
    const dy = ty - eye.y;
    const dz = tz - eye.z;
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = Math.max(-1.5, Math.min(1.5, Math.atan2(dy, Math.hypot(dx, dz))));
  }

  function standUnder(game, x, z) {
    const player = game.player;
    const ground = game.world.lowestSolid(Math.floor(x), Math.floor(z));
    player.pos.x = x;
    player.pos.z = z;
    player.pos.y = ground - SkyConfig.player.height - 0.002;
    player.vel.x = 0;
    player.vel.y = 0;
    player.vel.z = 0;
    player.grounded = true;
    return ground;
  }

  function refreshTarget(game) {
    const player = game.player;
    const eye = SkyPlayer.eyeOf(player);
    const dir = SkyPlayer.lookDirection(player.yaw, player.pitch);
    player.target = game.world.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, SkyConfig.player.reach);
  }

  function stage(name, game) {
    const player = game.player;
    const world = game.world;
    const ids = SkyBlocks.ids;

    if (name === 'start') {
      game.timeOfDay = 0.16;
      player.pos = { x: 48.5, y: 39.2, z: 71.5 };
      player.yaw = Math.PI + 0.25;
      player.pitch = 0.3;
      player.target = null;
      return {
        screen: 'title',
        camera: cameraLookingAt(8, 20, 86, 30, 40, 56, 80),
      };
    }

    if (name === 'play') {
      game.timeOfDay = 0.2;
      standUnder(game, 48.5, 63.5);
      player.shards = 3;
      player.health = 8;
      player.selected = 0;
      player.inventory[ids.PLANKS] = 8;
      player.inventory[ids.LANTERN] = 2;

      const snatcher = game.mobs.list.find((m) => m.kind === 'snatcher');
      if (snatcher) {
        snatcher.x = 54.5;
        snatcher.z = 65.5;
        snatcher.y = world.ceilingAbove(54.5, 65.5, 38) - 0.44;
      }

      aimAt(player, 48.5, 42.14, 67.5);
      refreshTarget(game);
      if (player.target) {
        player.mining = {
          x: player.target.x,
          y: player.target.y,
          z: player.target.z,
          progress: 0.42,
        };
      }
      return {
        screen: 'game',
        toast: 'The moss above your head is the floor. Mine it and you fall.',
      };
    }

    if (name === 'build') {
      game.timeOfDay = 0.5;
      const ground = 42;
      for (let x = 64; x <= 84; x += 1) {
        for (let z = 47; z <= 49; z += 1) {
          world.set(x, ground, z, ids.PLANKS);
        }
      }
      for (const x of [68, 74, 80]) {
        world.set(x, ground - 1, 48, ids.LANTERN);
      }
      world.set(66, ground - 1, 49, ids.CAIRN);
      world.set(84, ground - 1, 49, ids.CAIRN);
      standUnder(game, 76.5, 48.5);
      player.shards = 6;
      player.health = 6;
      player.selected = 3;
      player.target = null;
      refreshTarget(game);
      player.target = null;
      return {
        screen: 'game',
        camera: cameraLookingAt(89, 37.4, 57.5, 72, 41.6, 47.4, 80),
        toast: 'Planks and lanterns, hung out over nothing at all.',
      };
    }

    // The fall: past the islands and still rising.
    game.timeOfDay = 0.22;
    player.pos = { x: 78, y: 44, z: 62 };
    player.shards = 7;
    player.health = 4;
    player.inventory[ids.SHARD] = 7;
    player.selected = 8;
    player.target = null;
    player.grounded = false;
    return {
      screen: 'game',
      camera: cameraLookingAt(78, 47, 62, 56, 37, 38, 82),
      toast: 'The sky has you. Nothing above, and still you rise.',
      gold: true,
    };
  }

  return { stage };
})();
