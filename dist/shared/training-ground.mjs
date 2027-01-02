import { lowPeaks, openGround, scatteredPeaks } from './mountains.mjs';

// Keep the gates, the landing pad and the way to it clear.
const height = (x, z, peak) =>
  openGround(
    peak,
    Math.min(
      Math.max(Math.abs(x - 37) - 53, Math.abs(z - 24) - 72),
      Math.max(Math.abs(x) - 76, Math.abs(z - 96) - 9),
      Math.max(Math.abs(x - 4) - 28, Math.abs(z - 319) - 245),
    ),
  );
/** The ground of Gate circuit and Landing practice. */
export const trainingGround = () => ({ peaks: [...lowPeaks, ...scatteredPeaks()], height });
