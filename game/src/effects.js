// Little block particles for broken and placed blocks. They fall upward too, then fade and shrink.
// Each particle is one instanced cube handed to the renderer with the rest of the creatures.

const SkyEffects = (function () {
  function create() {
    return { particles: [] };
  }

  function burst(state, x, y, z, rgb, count) {
    const n = count || 12;
    for (let i = 0; i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 2.4;
      const life = 0.5 + Math.random() * 0.6;
      state.particles.push({
        x: x + (Math.random() - 0.5) * 0.8,
        y: y + (Math.random() - 0.5) * 0.8,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(angle) * speed,
        vy: 0.8 + Math.random() * 2.6,
        vz: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 0.07 + Math.random() * 0.09,
        r: rgb[0] / 255,
        g: rgb[1] / 255,
        b: rgb[2] / 255,
      });
    }
  }

  function update(state, dt) {
    const list = state.particles;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      p.vy += 7 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vz *= 1 - 1.6 * dt;
    }
  }

  function instances(state, out) {
    for (const p of state.particles) {
      const k = Math.max(0, p.life / p.maxLife);
      const size = p.size * (0.35 + 0.9 * k);
      out.push(p.x - size * 0.5, p.y - size * 0.5, p.z - size * 0.5, size, size, size, p.r, p.g, p.b, 0.25);
    }
  }

  return { create, burst, update, instances };
})();
