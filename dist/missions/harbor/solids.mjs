import { cableBridge, canyonCrossings, doubleBridge, raisedTrack } from './bridges.mjs';
import { cargoPort, lighthouse, towers } from './buildings.mjs';

// The number of a solid is its place in the list, unless the builder gives it another one.
function build() {
  const solids = [];
  const box = (kind, [x0, x1, z0, z1, base, height], id = solids.length) =>
    solids.push({ kind, x0, x1, z0, z1, base, height, id });
  for (const add of [
    cableBridge,
    doubleBridge,
    canyonCrossings,
    raisedTrack,
    cargoPort,
    lighthouse,
    towers,
  ])
    add({ solids, box });
  return solids;
}
export const harborSolids = build();
