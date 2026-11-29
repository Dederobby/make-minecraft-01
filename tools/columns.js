(() => {
  const g = window.SkyhollowGame;
  const w = g.world;
  const zs = [];
  for (let z = 58; z <= 74; z += 1) zs.push([z, w.lowestSolid(48, z)]);
  const xs = [];
  for (let x = 62; x <= 74; x += 1) xs.push([x, w.lowestSolid(x, 48)]);
  return { southEdge: zs, eastEdge: xs };
})()
