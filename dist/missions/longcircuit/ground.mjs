import { lowPeaks, openGround, scatteredPeaks } from '../../shared/mountains.mjs';

// Keep the gates clear.
export const longcircuitGround = () => ({
  peaks: [...lowPeaks, ...scatteredPeaks()],
  height: (x, z, peak) =>
    openGround(peak, Math.max(Math.abs(x - 64) - 100, Math.abs(z - 45) - 145)),
});
