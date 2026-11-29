// The blocks of the hollow: their names, colours, hardness and the little 16-pixel textures
// painted procedurally into one atlas (there are no image files). Also the crafting recipes and
// the isometric icons the pack and hotbar draw.

const SkyBlocks = (function () {
  const ids = { AIR: 0, STONE: 1, MOSS: 2, DIRT: 3, WOOD: 4, LEAVES: 5, PLANKS: 6, SHARD: 7, LANTERN: 8, CAIRN: 9 };

  const TILE = 16;
  const COLUMNS = 4;
  const ROWS = 4;
  const ATLAS = TILE * COLUMNS;

  const tiles = {
    stone: 0,
    dirt: 1,
    moss: 2,
    woodSide: 3,
    woodTop: 4,
    leaves: 5,
    planks: 6,
    shard: 7,
    lantern: 8,
    cairn: 9,
  };

  const defs = {};
  defs[ids.STONE] = { name: 'Stone', rgb: [123, 129, 140], hardness: 0.55, tiles: { all: 'stone' } };
  defs[ids.MOSS] = { name: 'Moss', rgb: [74, 126, 96], hardness: 0.4, tiles: { all: 'moss' } };
  defs[ids.DIRT] = { name: 'Dirt', rgb: [112, 84, 60], hardness: 0.34, tiles: { all: 'dirt' } };
  defs[ids.WOOD] = { name: 'Skywood', rgb: [124, 94, 62], hardness: 0.6, tiles: { side: 'woodSide', top: 'woodTop', bottom: 'woodTop' } };
  defs[ids.LEAVES] = { name: 'Fronds', rgb: [58, 112, 70], hardness: 0.18, tiles: { all: 'leaves' } };
  defs[ids.PLANKS] = { name: 'Planks', rgb: [174, 134, 86], hardness: 0.42, tiles: { all: 'planks' } };
  defs[ids.SHARD] = { name: 'Glowshard', rgb: [116, 238, 216], hardness: 0.95, tiles: { all: 'shard' }, emissive: 0.55 };
  defs[ids.LANTERN] = { name: 'Lantern', rgb: [255, 186, 96], hardness: 0.5, tiles: { all: 'lantern' }, emissive: 0.6 };
  defs[ids.CAIRN] = { name: 'Cairn', rgb: [158, 240, 216], hardness: 1.0, tiles: { all: 'cairn' }, emissive: 0.45 };

  const order = [ids.STONE, ids.MOSS, ids.DIRT, ids.WOOD, ids.LEAVES, ids.PLANKS, ids.SHARD, ids.LANTERN, ids.CAIRN];

  const recipes = [
    { out: { id: ids.PLANKS, count: 4 }, need: [{ id: ids.WOOD, count: 1 }], label: 'Split a log into four planks' },
    { out: { id: ids.LANTERN, count: 1 }, need: [{ id: ids.PLANKS, count: 2 }, { id: ids.SHARD, count: 1 }], label: 'Hang a shard in a plank frame' },
    { out: { id: ids.CAIRN, count: 1 }, need: [{ id: ids.STONE, count: 3 }, { id: ids.SHARD, count: 1 }], label: 'Raise a waymark to return to' },
  ];

  function seededRandom(seed) {
    let s = seed >>> 0;
    return function next() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp255(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  function paintTile(name, rand) {
    const data = new Uint8ClampedArray(TILE * TILE * 4);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 255;
        const n = rand();
        switch (name) {
          case 'stone': {
            const v = 108 + n * 26;
            const crack = (x * 5 + y * 3) % 23 === 0 && n > 0.5 ? 22 : 0;
            r = v - crack;
            g = v + 3 - crack;
            b = v + 9 - crack;
            break;
          }
          case 'dirt': {
            const v = 96 + n * 34;
            r = v;
            g = v * 0.72;
            b = v * 0.5;
            if (n > 0.93) { r *= 0.7; g *= 0.7; b *= 0.7; }
            break;
          }
          case 'moss': {
            const patch = (Math.imul((x >> 1) + 3, 374761393) ^ Math.imul((y >> 1) + 7, 668265263)) >>> 28;
            const v = 74 + patch * 1.1 + n * 19;
            r = v * 0.5;
            g = v * 1.0;
            b = v * 0.7;
            if (patch >= 14 && n > 0.62) { r = 78; g = 158; b = 136; }
            if (n > 0.993) { r = 132; g = 232; b = 200; }
            if (n < 0.025) { r *= 0.72; g *= 0.74; b *= 0.74; }
            break;
          }
          case 'woodSide': {
            const stripe = x % 7 === 0 ? 0.72 : x % 5 === 0 ? 1.12 : 1;
            const v = (88 + n * 34) * stripe;
            r = v;
            g = v * 0.76;
            b = v * 0.52;
            break;
          }
          case 'woodTop': {
            const dx = x - 7.5;
            const dy = y - 7.5;
            const ring = Math.sin(Math.sqrt(dx * dx + dy * dy) * 2.4) * 0.5 + 0.5;
            const v = 104 + ring * 44 + n * 14;
            r = v;
            g = v * 0.78;
            b = v * 0.55;
            break;
          }
          case 'leaves': {
            const v = 38 + n * 44;
            r = v * 0.55;
            g = v * 1.28;
            b = v * 0.72;
            if (n > 0.9) { r *= 0.5; g *= 0.6; b *= 0.5; }
            if (n < 0.08) { r = 22; g = 34; b = 26; }
            break;
          }
          case 'planks': {
            const seam = y % 5 === 0 ? 0.68 : x === 7 || x === 15 ? 0.84 : 1;
            const v = (160 + n * 32) * seam;
            r = v;
            g = v * 0.8;
            b = v * 0.55;
            break;
          }
          case 'shard': {
            if (n > 0.78) {
              const bright = n > 0.93;
              r = bright ? 212 : 74;
              g = bright ? 255 : 224;
              b = bright ? 248 : 208;
            } else {
              const v = 58 + n * 18;
              r = v * 0.9;
              g = v * 1.02;
              b = v * 1.22;
            }
            break;
          }
          case 'lantern': {
            const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || y === 7;
            if (frame) {
              r = 62;
              g = 58;
              b = 54;
            } else {
              const dx = (x - 7.5) / 7;
              const dy = (y - 7.5) / 7;
              const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)) * 1.2 + n * 0.1;
              r = 188 + glow * 42;
              g = 116 + glow * 76;
              b = 48 + glow * 44;
            }
            break;
          }
          case 'cairn': {
            const v = 88 + n * 28;
            r = v;
            g = v * 1.01;
            b = v * 1.1;
            const rune =
              (x === 7 || x === 8) && y >= 3 && y <= 12
                ? true
                : (y === 5 || y === 10) && x >= 4 && x <= 11
                  ? true
                  : x === 5 && y === 4;
            if (rune) { r = 126; g = 250; b = 224; }
            break;
          }
          default:
            r = 255; g = 0; b = 255;
        }
        const i = (y * TILE + x) * 4;
        data[i] = clamp255(r);
        data[i + 1] = clamp255(g);
        data[i + 2] = clamp255(b);
        data[i + 3] = a;
      }
    }
    return data;
  }

  function makeAtlas() {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS;
    canvas.height = ATLAS;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    let seed = 9173;
    for (const name of Object.keys(tiles)) {
      const index = tiles[name];
      const col = index % COLUMNS;
      const row = Math.floor(index / COLUMNS);
      const data = paintTile(name, seededRandom(seed));
      seed += 977;
      ctx.putImageData(new ImageData(data, TILE, TILE), col * TILE, row * TILE);
    }
    return canvas;
  }

  // Where a tile sits in the atlas, in texture coordinates with v growing upward.
  const tileUVs = {};
  for (const name of Object.keys(tiles)) {
    const index = tiles[name];
    const col = index % COLUMNS;
    const row = Math.floor(index / COLUMNS);
    tileUVs[name] = {
      u0: col / COLUMNS,
      u1: (col + 1) / COLUMNS,
      v0: 1 - (row + 1) / ROWS,
      v1: 1 - row / ROWS,
    };
  }

  function faceTile(blockId, face) {
    const def = defs[blockId];
    if (!def) return tileUVs.stone;
    let name;
    if (face === 2) name = def.tiles.top || def.tiles.all;
    else if (face === 3) name = def.tiles.bottom || def.tiles.all;
    else name = def.tiles.side || def.tiles.all;
    return tileUVs[name] || tileUVs.stone;
  }

  function nameOf(blockId) {
    return defs[blockId] ? defs[blockId].name : 'Air';
  }

  function colorOf(blockId) {
    const def = defs[blockId];
    return def ? def.rgb : [255, 255, 255];
  }

  function hardnessOf(blockId) {
    const def = defs[blockId];
    return def ? def.hardness : 1;
  }

  function emissiveOf(blockId) {
    const def = defs[blockId];
    return def && def.emissive ? def.emissive : 0;
  }

  // Isometric block icon drawn from the block's own colour: a lit top, two shaded sides, and a
  // warm halo for the blocks that glow. Icons are cached by block and size.
  const iconCache = {};
  function makeIcon(blockId, size) {
    const key = blockId + ':' + size;
    if (iconCache[key]) return iconCache[key];
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const s = size;
    const rgb = colorOf(blockId);
    const shade = (m) => `rgb(${clamp255(rgb[0] * m)},${clamp255(rgb[1] * m)},${clamp255(rgb[2] * m)})`;

    const top = [s * 0.5, s * 0.06];
    const right = [s * 0.9, s * 0.3];
    const mid = [s * 0.5, s * 0.55];
    const left = [s * 0.1, s * 0.3];
    const bLeft = [s * 0.1, s * 0.62];
    const bMid = [s * 0.5, s * 0.88];
    const bRight = [s * 0.9, s * 0.62];

    if (emissiveOf(blockId) > 0) {
      const glow = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.1, s * 0.5, s * 0.5, s * 0.6);
      glow.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.5)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);
    }

    const poly = (points, fill) => {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    poly([top, right, mid, left], shade(1.24));
    poly([left, mid, bMid, bLeft], shade(0.75));
    poly([mid, right, bRight, bMid], shade(0.98));
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.stroke();

    if (blockId === ids.SHARD || blockId === ids.LANTERN) {
      ctx.fillStyle = 'rgba(255,248,220,0.9)';
      ctx.fillRect(s * 0.46, s * 0.38, s * 0.09, s * 0.09);
    }

    iconCache[key] = canvas;
    return canvas;
  }

  return {
    ids,
    defs,
    order,
    recipes,
    makeAtlas,
    faceTile,
    nameOf,
    colorOf,
    hardnessOf,
    emissiveOf,
    makeIcon,
  };
})();
