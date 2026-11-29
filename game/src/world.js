// The voxel world of Skyhollow: a set of islands hanging in open sky, each with a rough mossy
// underside to walk on, dirt and stone above it, caves, glowshard veins and skywood trees growing
// downward. Blocks are stored in one flat byte array and drawn as per-chunk meshes with baked
// ambient occlusion; edits mark the chunks that must be rebuilt.

const SkyWorld = (function () {
  const SIZE = SkyConfig.world;
  const SX = SIZE.x;
  const SY = SIZE.y;
  const SZ = SIZE.z;
  const CS = SIZE.chunk;
  const NCX = SX / CS;
  const NCY = Math.ceil(SY / CS);
  const NCZ = SZ / CS;
  const B = SkyBlocks.ids;

  const data = new Uint8Array(SX * SY * SZ);
  const dirty = new Map();

  function inBounds(x, y, z) {
    return x >= 0 && x < SX && y >= 0 && y < SY && z >= 0 && z < SZ;
  }

  function get(x, y, z) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return 0;
    return data[(y * SZ + z) * SX + x];
  }

  function isSolid(x, y, z) {
    return get(x, y, z) !== 0;
  }

  function set(x, y, z, id) {
    if (!inBounds(x, y, z)) return;
    const index = (y * SZ + z) * SX + x;
    if (data[index] === id) return;
    data[index] = id;
    markAround(x, y, z);
  }

  function chunkKey(cx, cy, cz) {
    return cx + ',' + cy + ',' + cz;
  }

  function markChunk(cx, cy, cz) {
    if (cx < 0 || cx >= NCX || cy < 0 || cy >= NCY || cz < 0 || cz >= NCZ) return;
    dirty.set(chunkKey(cx, cy, cz), [cx, cy, cz]);
  }

  function markAround(x, y, z) {
    const cx = Math.floor(x / CS);
    const cy = Math.floor(y / CS);
    const cz = Math.floor(z / CS);
    markChunk(cx, cy, cz);
    if (x % CS === 0) markChunk(cx - 1, cy, cz);
    if (x % CS === CS - 1) markChunk(cx + 1, cy, cz);
    if (y % CS === 0) markChunk(cx, cy - 1, cz);
    if (y % CS === CS - 1) markChunk(cx, cy + 1, cz);
    if (z % CS === 0) markChunk(cx, cy, cz - 1);
    if (z % CS === CS - 1) markChunk(cx, cy, cz + 1);
  }

  function takeDirty() {
    if (dirty.size === 0) return [];
    const list = [];
    for (const entry of dirty.values()) list.push(entry);
    dirty.clear();
    return list;
  }

  // ---- generation ----------------------------------------------------------------

  function lowestSolid(x, z) {
    for (let y = 0; y < SY; y += 1) if (get(x, y, z) !== 0) return y;
    return -1;
  }

  function carveIsland(cx, cz, rx, rz, bottom, thickness, flat, seed) {
    const x0 = Math.floor(cx - rx) - 3;
    const x1 = Math.ceil(cx + rx) + 3;
    const z0 = Math.floor(cz - rz) - 3;
    const z1 = Math.ceil(cz + rz) + 3;

    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dz = (z + 0.5 - cz) / rz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 1) continue;

        const edge = 1 - d2;
        const wobble = SkyNoise.fbm2(x * 0.09, z * 0.09, seed, 3);
        let depth = Math.round(thickness * (0.46 + 0.62 * edge) * (0.55 + 0.9 * wobble));
        if (depth < 2) depth = 2;

        let bottomY = bottom + Math.round((SkyNoise.fbm2(x * 0.24, z * 0.24, seed + 3, 2) - 0.5) * 3);
        if (flat && d2 < 0.3) bottomY = bottom;

        for (let y = bottomY; y <= bottomY + depth; y += 1) {
          if (y < 0 || y >= SY) continue;
          if (y > bottomY + 1) {
            const cave = SkyNoise.fbm3(x * 0.13, y * 0.13, z * 0.13, seed + 17, 3);
            if (cave > 0.635) continue;
          }
          if (y === bottomY) set(x, y, z, B.MOSS);
          else if (y <= bottomY + 2) set(x, y, z, B.DIRT);
          else set(x, y, z, B.STONE);
        }

        // Rough pendants hanging into the sky, so the walkable underside is not a flat plate.
        if (d2 < 0.7 && SkyNoise.hash2(x, z, seed + 41) > 0.945) {
          const length = 1 + Math.floor(SkyNoise.hash2(x, z, seed + 42) * 3);
          for (let k = 1; k <= length; k += 1) {
            const y = bottomY - k;
            if (y < 1) break;
            set(x, y, z, k === length ? B.MOSS : B.DIRT);
          }
        }
      }
    }
  }

  function plantHangingTree(x, z, seed, clearCenter) {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    if (clearCenter && Math.abs(cx - 48) < 7 && Math.abs(cz - 48) < 7) return;
    const bottomY = lowestSolid(cx, cz);
    if (bottomY < 8) return;
    const height = 4 + Math.floor(SkyNoise.hash2(cx, cz, seed) * 3);
    for (let k = 1; k <= height; k += 1) {
      const y = bottomY - k;
      if (y < 2) return;
      set(cx, y, cz, B.WOOD);
    }
    const tipY = bottomY - height;
    const rx = 2 + Math.floor(SkyNoise.hash2(cx, cz, seed + 1) * 2);
    for (let ox = -rx; ox <= rx; ox += 1) {
      for (let oy = -rx; oy <= rx; oy += 1) {
        for (let oz = -rx; oz <= rx; oz += 1) {
          const d = Math.sqrt(ox * ox + oy * oy + oz * oz);
          if (d > rx + 0.4) continue;
          const bx = cx + ox;
          const by = tipY + oy;
          const bz = cz + oz;
          if (by < 1 || by >= SY) continue;
          if (get(bx, by, bz) === 0 && SkyNoise.hash3(bx, by, bz, seed + 9) > 0.18) set(bx, by, bz, B.LEAVES);
        }
      }
    }
  }

  function seedShards(cx, cz, rx, rz, seed, count) {
    let placed = 0;
    for (let attempt = 0; attempt < 70 && placed < count; attempt += 1) {
      const a = SkyNoise.hash2(attempt, placed, seed);
      const b = SkyNoise.hash2(attempt + 51, placed, seed);
      const x = Math.floor(cx + (a * 2 - 1) * rx * 0.62);
      const z = Math.floor(cz + (b * 2 - 1) * rz * 0.62);
      const bottomY = lowestSolid(x, z);
      if (bottomY < 0) continue;
      const y = bottomY + 4 + Math.floor(SkyNoise.hash2(x, z, seed + 7) * 6);
      if (get(x, y, z) !== B.STONE) continue;
      const size = 2 + Math.floor(SkyNoise.hash2(x, z, seed + 8) * 4);
      for (let i = 0; i < size; i += 1) {
        const ox = Math.floor(SkyNoise.hash3(x, i, z, seed + 11) * 3) - 1;
        const oy = Math.floor(SkyNoise.hash3(x, i, z, seed + 12) * 3) - 1;
        const oz = Math.floor(SkyNoise.hash3(x, i, z, seed + 13) * 3) - 1;
        if (get(x + ox, y + oy, z + oz) === B.STONE) set(x + ox, y + oy, z + oz, B.SHARD);
      }
      placed += 1;
    }
  }

  function generate(seed) {
    data.fill(0);
    dirty.clear();

    carveIsland(48, 48, 23, 20, 42, 14, true, seed + 101);
    seedShards(48, 48, 23, 20, seed + 31, 4);
    plantHangingTree(60, 40, seed + 61, true);
    plantHangingTree(35, 57, seed + 62, true);
    plantHangingTree(40, 39, seed + 63, true);

    const others = [
      [18, 22, 11, 9, 55, 12],
      [78, 20, 12, 10, 34, 10],
      [20, 74, 12, 10, 46, 12],
      [76, 76, 10, 8, 62, 13],
      [14, 48, 8, 7, 67, 8],
      [85, 50, 8, 7, 49, 9],
      [46, 12, 10, 8, 70, 9],
      [50, 86, 9, 7, 30, 8],
      [32, 54, 6, 5, 59, 6],
      [67, 58, 7, 6, 68, 7],
      [34, 81, 5, 5, 57, 6],
      [64, 31, 5, 4, 63, 5],
    ];

    others.forEach((spec, i) => {
      const [cx, cz, rx, rz, bottom, thickness] = spec;
      carveIsland(cx, cz, rx, rz, bottom, thickness, false, seed + 200 + i * 13);
      seedShards(cx, cz, rx, rz, seed + 300 + i * 7, 2 + (i % 2));
      plantHangingTree(cx - rx * 0.25, cz + rz * 0.2, seed + 400 + i, false);
      plantHangingTree(cx + rx * 0.3, cz - rz * 0.25, seed + 500 + i, false);
    });

    // A few far, small outcrops so the sky has depth.
    for (let i = 0; i < 6; i += 1) {
      const angle = SkyNoise.hash2(i, 3, seed) * Math.PI * 2;
      const dist = 52 + SkyNoise.hash2(i, 9, seed) * 26;
      const cx = 48 + Math.cos(angle) * dist;
      const cz = 48 + Math.sin(angle) * dist;
      const bottom = 30 + Math.floor(SkyNoise.hash2(i, 5, seed) * 40);
      carveIsland(cx, cz, 3 + SkyNoise.hash2(i, 7, seed) * 3, 3 + SkyNoise.hash2(i, 8, seed) * 3, bottom, 4, false, seed + 700 + i);
    }

    const groundY = lowestSolid(48, 48);
    return {
      x: 48.5,
      y: groundY - SkyConfig.player.height - 0.002,
      z: 48.5,
      ceiling: groundY,
    };
  }

  // ---- meshing --------------------------------------------------------------------

  const FACES = [
    { dir: [1, 0, 0], shade: 0.8, corners: [[1, 0, 1, 0, 0], [1, 0, 0, 1, 0], [1, 1, 0, 1, 1], [1, 1, 1, 0, 1]] },
    { dir: [-1, 0, 0], shade: 0.8, corners: [[0, 0, 0, 0, 0], [0, 0, 1, 1, 0], [0, 1, 1, 1, 1], [0, 1, 0, 0, 1]] },
    { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 1, 0, 1, 1], [0, 1, 0, 0, 1]] },
    { dir: [0, -1, 0], shade: 0.8, corners: [[0, 0, 0, 0, 0], [1, 0, 0, 1, 0], [1, 0, 1, 1, 1], [0, 0, 1, 0, 1]] },
    { dir: [0, 0, 1], shade: 0.72, corners: [[0, 0, 1, 0, 0], [1, 0, 1, 1, 0], [1, 1, 1, 1, 1], [0, 1, 1, 0, 1]] },
    { dir: [0, 0, -1], shade: 0.68, corners: [[1, 0, 0, 0, 0], [0, 0, 0, 1, 0], [0, 1, 0, 1, 1], [1, 1, 0, 0, 1]] },
  ];
  const AO = [1.0, 0.8, 0.64, 0.47];

  function vertexOcclusion(x, y, z, dir, corner) {
    const axis = dir[0] !== 0 ? 0 : dir[1] !== 0 ? 1 : 2;
    const t1 = axis === 0 ? 1 : 0;
    const t2 = axis === 2 ? 1 : 2;
    const sign1 = corner[t1] ? 1 : -1;
    const sign2 = corner[t2] ? 1 : -1;
    const bx = x + dir[0];
    const by = y + dir[1];
    const bz = z + dir[2];
    const o1 = [0, 0, 0];
    const o2 = [0, 0, 0];
    o1[t1] = sign1;
    o2[t2] = sign2;
    const s1 = isSolid(bx + o1[0], by + o1[1], bz + o1[2]) ? 1 : 0;
    const s2 = isSolid(bx + o2[0], by + o2[1], bz + o2[2]) ? 1 : 0;
    const c = isSolid(bx + o1[0] + o2[0], by + o1[1] + o2[1], bz + o1[2] + o2[2]) ? 1 : 0;
    return s1 && s2 ? 3 : s1 + s2 + c;
  }

  function buildChunk(cx, cy, cz) {
    const verts = [];
    const indices = [];
    let count = 0;
    const x0 = cx * CS;
    const y0 = cy * CS;
    const z0 = cz * CS;
    const x1 = Math.min(SX, x0 + CS);
    const y1 = Math.min(SY, y0 + CS);
    const z1 = Math.min(SZ, z0 + CS);

    for (let y = y0; y < y1; y += 1) {
      for (let z = z0; z < z1; z += 1) {
        for (let x = x0; x < x1; x += 1) {
          const id = get(x, y, z);
          if (id === 0) continue;
          const emissive = SkyBlocks.emissiveOf(id);
          for (let f = 0; f < 6; f += 1) {
            const face = FACES[f];
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            if (isSolid(nx, ny, nz)) continue;
            const uv = SkyBlocks.faceTile(id, f);
            const base = count;
            for (let v = 0; v < 4; v += 1) {
              const corner = face.corners[v];
              const occ = vertexOcclusion(x, y, z, face.dir, corner);
              const light = face.shade * AO[occ];
              verts.push(
                x + corner[0],
                y + corner[1],
                z + corner[2],
                uv.u0 + corner[3] * (uv.u1 - uv.u0),
                uv.v0 + corner[4] * (uv.v1 - uv.v0),
                light,
                emissive,
              );
            }
            indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            count += 4;
          }
        }
      }
    }
    if (count === 0) return null;
    return { verts: new Float32Array(verts), indices: new Uint32Array(indices) };
  }

  // ---- ray picking ----------------------------------------------------------------

  function raycast(ox, oy, oz, dx, dy, dz, maxDistance) {
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const deltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
    const deltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
    const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dz);
    let maxX = stepX === 0 ? Infinity : stepX > 0 ? (x + 1 - ox) / dx : (x - ox) / dx;
    let maxY = stepY === 0 ? Infinity : stepY > 0 ? (y + 1 - oy) / dy : (y - oy) / dy;
    let maxZ = stepZ === 0 ? Infinity : stepZ > 0 ? (z + 1 - oz) / dz : (z - oz) / dz;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < 256; i += 1) {
      if (isSolid(x, y, z)) return { x, y, z, nx, ny, nz };
      let t;
      if (maxX <= maxY && maxX <= maxZ) {
        t = maxX;
        if (t > maxDistance) break;
        x += stepX;
        maxX += deltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (maxY <= maxZ) {
        t = maxY;
        if (t > maxDistance) break;
        y += stepY;
        maxY += deltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        t = maxZ;
        if (t > maxDistance) break;
        z += stepZ;
        maxZ += deltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  function ceilingAbove(x, z, fromY) {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const start = Math.max(0, Math.floor(fromY));
    for (let y = start; y < SY; y += 1) {
      if (get(xi, y, zi) !== 0) return y;
    }
    return -1;
  }

  function forEachChunk(fn) {
    for (let cy = 0; cy < NCY; cy += 1) {
      for (let cz = 0; cz < NCZ; cz += 1) {
        for (let cx = 0; cx < NCX; cx += 1) {
          if (fn(cx, cy, cz) === false) return;
        }
      }
    }
  }

  return {
    bounds: { x: SX, y: SY, z: SZ },
    generate,
    get,
    set,
    isSolid,
    inBounds,
    takeDirty,
    buildChunk,
    raycast,
    ceilingAbove,
    lowestSolid,
    forEachChunk,
  };
})();
