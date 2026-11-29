// Boot and the one loop: build the world in small batches behind the loading screen, read input,
// advance the player, the creatures and their particles, rebuild the chunks an edit touched and
// draw. Also the screens between: title, paused, pack and win, and the ?shot= scenes.

(function () {
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') || '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 24601;

  const canvas = document.getElementById('stage');
  const loading = document.getElementById('loading');

  let renderer;
  try {
    renderer = SkyRenderer.create(canvas);
  } catch (error) {
    loading.textContent = error.message;
    loading.style.color = '#ff9db0';
    return;
  }

  const game = {
    seed,
    world: SkyWorld,
    renderer,
    player: null,
    mobs: null,
    effects: SkyEffects.create(),
    timeOfDay: SkyConfig.startTimeOfDay,
    day: 1,
    running: false,
    paused: false,
    won: false,
    shotMode: !!shotName,
    shotCamera: null,
  };

  const input = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jumpQueued: false,
    brace: false,
    mine: false,
    place: false,
  };

  const fx = {
    burst(x, y, z, rgb, count) {
      SkyEffects.burst(game.effects, x, y, z, rgb, count);
    },
    toast(text) {
      SkyHud.toast(text);
    },
    hurt() {
      SkyHud.flash(false);
    },
    flash() {
      SkyHud.flash(false);
    },
    shard() {
      SkyAudio.play('shard');
      SkyHud.flash(true);
    },
    sound(name) {
      SkyAudio.play(name);
    },
  };

  function buildChunks(after) {
    const coords = [];
    SkyWorld.forEachChunk((cx, cy, cz) => {
      coords.push([cx, cy, cz]);
    });
    let index = 0;
    function step() {
      const end = Math.min(coords.length, index + 18);
      for (; index < end; index += 1) {
        const [cx, cy, cz] = coords[index];
        game.renderer.setChunk(cx, cy, cz, SkyWorld.buildChunk(cx, cy, cz));
      }
      if (index < coords.length) requestAnimationFrame(step);
      else if (after) after();
    }
    requestAnimationFrame(step);
  }

  function buildWorld(worldSeed, after) {
    const spawn = SkyWorld.generate(worldSeed);
    game.seed = worldSeed;
    game.player = SkyPlayer.create(spawn);
    game.mobs = SkyMobs.create(SkyWorld, worldSeed);
    game.effects = SkyEffects.create();
    game.timeOfDay = SkyConfig.startTimeOfDay;
    game.day = 1;
    game.won = false;
    game.running = false;
    game.paused = false;
    game.shotCamera = null;
    game.renderer.clearChunks();
    buildChunks(after);
  }

  function requestLock() {
    if (!canvas.requestPointerLock) return;
    try {
      const result = canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (error) {
      /* the game still plays with the keyboard if capture is refused */
    }
  }

  function startGame() {
    SkyAudio.ensure();
    game.running = true;
    game.paused = false;
    input.mine = false;
    input.place = false;
    SkyHud.showGame();
    requestLock();
  }

  function resumeGame() {
    game.paused = false;
    SkyHud.showGame();
    requestLock();
  }

  function restart() {
    loading.hidden = false;
    loading.style.color = '';
    loading.textContent = 'carving a new hollow…';
    SkyHud.showGame();
    buildWorld((game.seed + 7919) | 0, () => {
      loading.hidden = true;
      startGame();
    });
  }

  function toggleBag() {
    if (SkyHud.isBagOpen()) {
      SkyHud.closeBag();
      if (game.running && !game.won) requestLock();
    } else {
      SkyHud.openBag();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }
  }

  function craft(recipeIndex) {
    const recipe = SkyBlocks.recipes[recipeIndex];
    if (!recipe) return;
    const player = game.player;
    for (const need of recipe.need) {
      if ((player.inventory[need.id] || 0) < need.count) return;
    }
    for (const need of recipe.need) {
      player.inventory[need.id] = (player.inventory[need.id] || 0) - need.count;
    }
    player.inventory[recipe.out.id] = (player.inventory[recipe.out.id] || 0) + recipe.out.count;
    SkyHud.toast('Crafted ' + recipe.out.count + ' ' + SkyBlocks.nameOf(recipe.out.id) + '.');
    SkyAudio.play('craft');
    SkyHud.update(game);
  }

  function win() {
    game.won = true;
    game.running = false;
    SkyAudio.play('win');
    SkyHud.flash(true);
    const days = game.day === 1 ? 'a day' : game.day + ' days';
    const falls = game.player.deaths;
    SkyHud.showWin(
      'You carried ' + SkyConfig.goalShards + ' glowshards out of the hollow in ' + days +
        ', with ' +
        (falls === 0 ? 'no falls into the sky.' : falls === 1 ? 'one fall into the sky.' : falls + ' falls into the sky.'),
    );
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function cameraFor() {
    if (game.shotCamera) return game.shotCamera;
    const player = game.player;
    return {
      x: player.pos.x,
      y: player.pos.y + SkyConfig.player.eye + player.bob,
      z: player.pos.z,
      yaw: player.yaw,
      pitch: player.pitch,
      fov: 72,
    };
  }

  function draw() {
    const instances = [];
    if (game.mobs) SkyMobs.instances(game.mobs, instances);
    SkyEffects.instances(game.effects, instances);

    let highlight = null;
    const player = game.player;
    if (player && player.target) {
      let color = [0.9, 0.98, 1, 0.4];
      if (player.mining && player.mining.progress > 0) {
        const p = Math.min(1, player.mining.progress);
        color = [1, 0.82 - p * 0.45, 0.4 - p * 0.25, 0.75];
      }
      highlight = { x: player.target.x, y: player.target.y, z: player.target.z, color };
    }

    game.renderer.render({
      camera: cameraFor(),
      timeOfDay: game.timeOfDay,
      instances,
      highlight,
    });
  }

  function update(dt) {
    game.timeOfDay += dt / SkyConfig.daySeconds;
    if (game.timeOfDay >= 1) {
      game.timeOfDay -= 1;
      game.day += 1;
    }

    SkyPlayer.update(game.player, dt, input, game.world, fx);
    SkyMobs.update(game.mobs, game.world, game.player, dt, fx);
    SkyEffects.update(game.effects, dt);

    const dirty = game.world.takeDirty();
    for (const [cx, cy, cz] of dirty) {
      game.renderer.setChunk(cx, cy, cz, game.world.buildChunk(cx, cy, cz));
    }

    if (!game.won && game.player.shards >= SkyConfig.goalShards) win();

    SkyHud.update(game);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (game.running && !game.paused && !game.won && !SkyHud.isBagOpen()) update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---- input ----------------------------------------------------------------------

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyE' && game.running && !game.won && !game.shotMode) {
      event.preventDefault();
      toggleBag();
      return;
    }
    if (game.shotMode) return;
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.back = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = true;
        break;
      case 'Space':
        input.jumpQueued = true;
        event.preventDefault();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        input.brace = true;
        break;
      default:
        if (/^Digit[1-9]$/.test(event.code) && game.player) {
          game.player.selected = Number(event.code.slice(5)) - 1;
        }
    }
  });

  window.addEventListener('keyup', (event) => {
    switch (event.code) {
      case 'KeyW':
      case 'ArrowUp':
        input.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        input.back = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        input.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        input.brace = false;
        break;
      default:
        break;
    }
  });

  document.addEventListener('mousemove', (event) => {
    if (document.pointerLockElement !== canvas || !game.player || !game.running || game.paused) return;
    game.player.yaw -= event.movementX * 0.0022;
    game.player.pitch -= event.movementY * 0.0022;
    game.player.pitch = Math.max(-1.52, Math.min(1.52, game.player.pitch));
  });

  canvas.addEventListener('mousedown', (event) => {
    if (!game.running || game.paused || game.won || SkyHud.isBagOpen()) return;
    SkyAudio.ensure();
    if (event.button === 0) input.mine = true;
    if (event.button === 2) input.place = true;
    if (document.pointerLockElement !== canvas) requestLock();
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mine = false;
    if (event.button === 2) input.place = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (game.running && !game.won && !SkyHud.isBagOpen()) {
        game.paused = false;
        SkyHud.showGame();
      }
      return;
    }
    if (game.running && !game.won && !game.shotMode && !SkyHud.isBagOpen()) {
      game.paused = true;
      input.mine = false;
      input.place = false;
      SkyHud.showPause();
    }
  });

  window.addEventListener('blur', () => {
    input.forward = false;
    input.back = false;
    input.left = false;
    input.right = false;
    input.brace = false;
    input.mine = false;
    input.place = false;
  });

  // ---- the ?shot= scenes -----------------------------------------------------------

  function runShot(name) {
    const scene = SkyShots.stage(name, game);
    game.shotCamera = scene.camera || null;
    if (scene.screen === 'title') {
      SkyHud.showTitle();
    } else if (scene.screen === 'bag') {
      SkyHud.showGame();
      game.running = true;
      SkyHud.openBag();
    } else {
      SkyHud.showGame();
      game.running = true;
    }
    if (scene.toast) SkyHud.toast(scene.toast, 60000);
    if (scene.gold) SkyHud.flash(true);
    SkyHud.update(game);
    const dirty = game.world.takeDirty();
    for (const [cx, cy, cz] of dirty) game.renderer.setChunk(cx, cy, cz, game.world.buildChunk(cx, cy, cz));
    draw();
    requestAnimationFrame(() => {
      draw();
      requestAnimationFrame(() => {
        window.__shotReady = true;
        window.__shotName = name;
      });
    });
  }

  SkyHud.init(game, {
    play: startGame,
    resume: resumeGame,
    again: restart,
    select(index) {
      if (game.player) game.player.selected = index;
      SkyHud.update(game);
    },
    craft,
    closeBag() {
      SkyHud.closeBag();
      if (game.running && !game.won) requestLock();
    },
  });

  window.SkyhollowGame = game;

  buildWorld(seed, () => {
    loading.hidden = true;
    if (shotName) {
      runShot(shotName);
    } else {
      SkyHud.showTitle();
      requestAnimationFrame(frame);
    }
  });
})();
