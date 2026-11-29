// The glass over the world: hearts, hotbar and shard count, the clock and its day, the name of the
// block in reach, toasts; the title, pause and win screens; and the pack with its crafting bench.
// The HUD owns the DOM, the game only calls update() and the show/hide methods.

const SkyHud = (function () {
  const els = {};
  let gameRef = null;
  let hooks = {};
  let hotbarRefs = [];
  let heartRefs = [];
  let bagSignature = '';
  let toastUntil = 0;
  let flashTimeout = 0;
  let bagOpen = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function buildHotbar() {
    const hotbar = byId('hotbar');
    hotbar.innerHTML = '';
    hotbarRefs = [];
    SkyConfig.hotbar.forEach((blockId, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const key = document.createElement('span');
      key.className = 'k';
      key.textContent = String(index + 1);
      const icon = SkyBlocks.makeIcon(blockId, 36);
      const count = document.createElement('span');
      count.className = 'n';
      slot.appendChild(key);
      slot.appendChild(icon);
      slot.appendChild(count);
      slot.addEventListener('click', () => hooks.select && hooks.select(index));
      hotbar.appendChild(slot);
      hotbarRefs.push({ slot, count });
    });
  }

  function buildHearts() {
    const hearts = byId('hearts');
    hearts.innerHTML = '';
    heartRefs = [];
    for (let i = 0; i < 5; i += 1) {
      const heart = document.createElement('span');
      heart.className = 'heart';
      heart.textContent = '♥';
      hearts.appendChild(heart);
      heartRefs.push(heart);
    }
  }

  function bind() {
    byId('play').addEventListener('click', () => hooks.play && hooks.play());
    byId('resume').addEventListener('click', () => hooks.resume && hooks.resume());
    byId('again').addEventListener('click', () => hooks.again && hooks.again());
    byId('closebag').addEventListener('click', () => hooks.closeBag && hooks.closeBag());
    byId('packgrid').addEventListener('click', (event) => {
      const cell = event.target.closest('.packslot');
      if (!cell) return;
      const id = Number(cell.dataset.id);
      const index = SkyConfig.hotbar.indexOf(id);
      if (index >= 0 && hooks.select) hooks.select(index);
    });
    byId('recipes').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-recipe]');
      if (!button || button.disabled) return;
      if (hooks.craft) hooks.craft(Number(button.dataset.recipe));
    });
  }

  function init(game, callbacks) {
    gameRef = game;
    hooks = callbacks || {};
    els.hud = byId('hud');
    els.title = byId('title');
    els.pause = byId('pause');
    els.win = byId('win');
    els.bag = byId('bag');
    els.toast = byId('toast');
    els.flash = byId('flash');
    els.target = byId('target');
    els.shardcount = byId('shardcount');
    els.phase = byId('phase');
    els.daylabel = byId('daylabel');
    els.winstats = byId('winstats');
    byId('shardgoal').textContent = String(SkyConfig.goalShards);
    buildHotbar();
    buildHearts();
    bind();
  }

  function setHidden(element, hidden) {
    if (element) element.hidden = hidden;
  }

  function showTitle() {
    setHidden(els.title, false);
    setHidden(els.pause, true);
    setHidden(els.win, true);
    setHidden(els.bag, true);
    setHidden(els.hud, true);
    bagOpen = false;
  }

  function showGame() {
    setHidden(els.title, true);
    setHidden(els.pause, true);
    setHidden(els.win, true);
    setHidden(els.bag, true);
    setHidden(els.hud, false);
    bagOpen = false;
  }

  function showPause() {
    setHidden(els.pause, false);
    setHidden(els.title, true);
    setHidden(els.win, true);
    setHidden(els.bag, true);
    bagOpen = false;
    setHidden(els.hud, false);
  }

  function showWin(statsText) {
    els.winstats.textContent = statsText;
    setHidden(els.win, false);
    setHidden(els.pause, true);
    setHidden(els.title, true);
    setHidden(els.bag, true);
    bagOpen = false;
    setHidden(els.hud, false);
  }

  function toast(text, milliseconds) {
    if (!els.toast) return;
    els.toast.textContent = text;
    els.toast.hidden = false;
    toastUntil = performance.now() + (milliseconds || 3400);
  }

  function flash(gold) {
    if (!els.flash) return;
    els.flash.classList.toggle('gold', !!gold);
    els.flash.classList.add('on');
    clearTimeout(flashTimeout);
    flashTimeout = setTimeout(() => els.flash.classList.remove('on'), 260);
  }

  function phaseName(timeOfDay) {
    const sky = SkyRenderer.skyAt(timeOfDay);
    if (sky.sunY > 0.3) return 'Day';
    if (sky.sunY > 0.02) return timeOfDay < 0.5 ? 'Dawn' : 'Dusk';
    if (sky.sunY > -0.16) return timeOfDay < 0.5 ? 'First light' : 'Last light';
    return 'Night';
  }

  function update(game) {
    const player = game.player;
    if (!player) return;

    for (let i = 0; i < heartRefs.length; i += 1) {
      const value = player.health - i * 2;
      const heart = heartRefs[i];
      heart.className = value >= 2 ? 'heart' : value === 1 ? 'heart half' : 'heart empty';
      heart.textContent = value === 1 ? '♥' : '♥';
    }

    hotbarRefs.forEach((ref, index) => {
      const id = SkyConfig.hotbar[index];
      const count = player.inventory[id] || 0;
      ref.count.textContent = count > 0 ? String(count) : '';
      ref.slot.classList.toggle('on', player.selected === index);
      ref.slot.classList.toggle('empty', count <= 0);
    });

    els.shardcount.textContent = String(player.shards);
    els.phase.textContent = phaseName(game.timeOfDay);
    els.daylabel.textContent = 'Day ' + game.day;

    if (player.target && game.running) {
      const id = game.world.get(player.target.x, player.target.y, player.target.z);
      if (id) {
        let text = SkyBlocks.nameOf(id);
        if (player.mining && player.mining.x === player.target.x && player.mining.y === player.target.y && player.mining.z === player.target.z) {
          text += ' · ' + Math.round(player.mining.progress * 100) + '%';
        }
        els.target.textContent = text;
        setHidden(els.target, false);
      } else {
        setHidden(els.target, true);
      }
    } else {
      setHidden(els.target, true);
    }

    if (toastUntil && performance.now() > toastUntil) {
      els.toast.hidden = true;
      toastUntil = 0;
    }

    if (bagOpen) renderBag(game);
  }

  function renderBag(game) {
    const player = game.player;
    const signature = JSON.stringify(player.inventory) + ':' + player.selected + ':' + player.shards;
    if (signature === bagSignature) return;
    bagSignature = signature;

    const grid = byId('packgrid');
    grid.innerHTML = '';
    for (const id of SkyBlocks.order) {
      const count = player.inventory[id] || 0;
      const cell = document.createElement('div');
      cell.className = 'packslot' + (count <= 0 ? ' none' : '') + (SkyConfig.hotbar[player.selected] === id ? ' held' : '');
      cell.dataset.id = String(id);
      cell.title = SkyBlocks.nameOf(id) + (count > 0 ? ' · ' + count : ' · none');
      cell.appendChild(SkyBlocks.makeIcon(id, 42));
      const countEl = document.createElement('span');
      countEl.className = 'n';
      countEl.textContent = count > 0 ? String(count) : '';
      const nameEl = document.createElement('span');
      nameEl.className = 'nm';
      nameEl.textContent = SkyBlocks.nameOf(id);
      cell.appendChild(countEl);
      cell.appendChild(nameEl);
      grid.appendChild(cell);
    }

    const list = byId('recipes');
    list.innerHTML = '';
    SkyBlocks.recipes.forEach((recipe, index) => {
      const row = document.createElement('div');
      row.className = 'recipe';
      row.appendChild(SkyBlocks.makeIcon(recipe.out.id, 34));

      const info = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'r-name';
      name.textContent = recipe.label;
      const need = document.createElement('div');
      need.className = 'r-need';
      let affordable = true;
      need.innerHTML = recipe.need
        .map((entry) => {
          const have = player.inventory[entry.id] || 0;
          if (have < entry.count) affordable = false;
          return '<b>' + Math.min(have, entry.count) + '/' + entry.count + '</b> ' + SkyBlocks.nameOf(entry.id);
        })
        .join('  ·  ');
      info.appendChild(name);
      info.appendChild(need);

      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.recipe = String(index);
      button.textContent = 'Craft';
      button.disabled = !affordable;

      row.appendChild(info);
      row.appendChild(button);
      list.appendChild(row);
    });
  }

  function openBag() {
    bagOpen = true;
    bagSignature = '';
    setHidden(els.bag, false);
    if (gameRef && gameRef.player) renderBag(gameRef);
  }

  function closeBag() {
    bagOpen = false;
    setHidden(els.bag, true);
  }

  function isBagOpen() {
    return bagOpen;
  }

  return {
    init,
    update,
    showTitle,
    showGame,
    showPause,
    showWin,
    toast,
    flash,
    openBag,
    closeBag,
    isBagOpen,
    phaseName,
  };
})();
