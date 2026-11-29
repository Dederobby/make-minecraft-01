// Every tuning number of Skyhollow in one place: the world's size, the player's body and the way
// gravity pulls up, how long a day lasts, and the pack the player starts with. Blocks live in
// blocks.js, the world in world.js.

const SkyConfig = {
  world: { x: 96, y: 80, z: 96, chunk: 16 },

  player: {
    radius: 0.32,
    height: 1.75,
    eye: 1.45,
    reach: 5.6,
    walkSpeed: 4.7,
    braceSpeed: 1.7,
    accelGround: 16,
    accelAir: 4.5,
    gravity: 24,
    terminal: 27,
    pushOff: 10.5,
    placeDelay: 0.16,
  },

  daySeconds: 240,
  startTimeOfDay: 0.13,
  fogNear: 46,
  fogFar: 128,

  goalShards: 10,

  // Hotbar order; the pack shows these in the same order.
  hotbar: [1, 3, 2, 6, 4, 5, 8, 9, 7],
  startInventory: { 1: 24, 2: 8, 3: 10, 4: 4, 5: 0, 6: 12, 7: 0, 8: 1, 9: 1 },
};
