// The places of Free flight far from the start, in layout units: a rock arch, a mountain with a
// flat top and a canyon.
export const arch = { x: -480, z: -336 };
export const flatTop = { x: 624, z: -384, height: 46 };
// The foot is half the width of the canyon floor. The south end is wide and the north end is narrow.
export const freeCanyon = {
  x: 320,
  z0: 512,
  z1: 736,
  center: (z) => 320 + 30 * Math.sin((z - 512) / 38),
  foot: (z) => 28 - (z - 512) / 11.2,
  wallRun: 5,
};
