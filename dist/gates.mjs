// Each gate is x, y, z in layout units, its heading in degrees, and true for a dive gate.
// Drawing and collision use the same axes of a gate.
const circuit = [
  [0, 3.55, 16, 0],
  [1.0, 3.65, 38, 7],
  [9.2, 5.25, 61, 28],
  [26, 6.6, 78, 59],
  [51, 5, 81, 101],
  [71, 3.55, 67, 144],
  [76, 4.4, 41, 187],
  [63, 6.5, 18, 216],
  [47, 5.5, -2, 211],
  [37, 3.65, -26, 225],
  [14, 4.2, -34, 286],
  [0, 3.55, -18, 345],
];
const longcircuit = [
  // The fast straight.
  [0, 3.55, 16, 0],
  [0, 3.8, 70, 0],
  [0, 4.4, 124, 0],
  // The climb to the highest gate, and the dive.
  [14, 8, 154, 50],
  [44, 14, 168, 90],
  [74, 22.5, 160, 115],
  [112, 30.5, 128, 140],
  [136, 19, 85, 165, true],
  [143, 10.5, 49, 180],
  [134, 6.5, 23, 210],
  // The slalom.
  [111.4, 4.4, 11.3, 230],
  [97.3, 5, -10.7, 230],
  [72.9, 4.4, -20.6, 230],
  [58.8, 5, -42.7, 230],
  [39, 4.4, -56, 240],
  [16, 4, -68, 275],
  [-8, 4.5, -60, 325],
  [-17, 3.8, -25, 15],
];
// Half the width and height of the opening, the cut of its corners and the depth of the frame.
export const gateW = 3.35,
  gateH = 2.53,
  cut = 0.46,
  depth = 0.68;
const place = ([x, y, z, heading, dive = false], id) => {
  const angle = heading * (Math.PI / 180),
    s = Math.sin(angle),
    c = Math.cos(angle),
    ahead = [s, 0, c];
  return {
    x,
    y,
    z,
    s,
    c,
    angle,
    id,
    dive,
    ahead,
    // The way through the gate, and the way to the top edge of its frame.
    normal: dive ? [0, -1, 0] : ahead,
    up: dive ? ahead : [0, 1, 0],
    // The top of the legs, from the center of the gate.
    legTop: dive ? -depth : -gateH,
  };
};
// The gates of each flight with laps, by mission key.
export const tracks = { circuit: circuit.map(place), longcircuit: longcircuit.map(place) };
