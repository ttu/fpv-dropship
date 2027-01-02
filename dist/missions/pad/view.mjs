import { landingFloor } from '../../shared/landing.mjs';

// At touchdown the camera almost touches the pad and sees only one color.
// This view is level and above the landing spot. The height above the pad is in layout units.
const touchdownHeight = 24;
export function landedView(body) {
  const [x, , z] = body.fwd,
    length = Math.hypot(x, z);
  return {
    ...body,
    y: landingFloor(body) + touchdownHeight * body.scale,
    right: [z / length, 0, -x / length],
    up: [0, 1, 0],
    fwd: [x / length, 0, z / length],
  };
}
