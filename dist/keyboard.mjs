import { clamp } from './shared/numbers.mjs';
const gentleTime = 0.15, // s
  gentleSpeed = 0.245, // of the full throttle range per second
  acceleration = 9, // of the full throttle range per second, each second after the gentle start
  fastSpeed = 2, // of the full throttle range per second
  centerToFull = 0.15, // s
  limitWithoutShift = 0.36; // A key is on or off, so small corrections need a limit.
const stickKeys = {
  roll: ['ArrowRight', 'ArrowLeft'],
  pitch: ['ArrowUp', 'ArrowDown'],
  yaw: ['KeyD', 'KeyA'],
};

const withShift = (held) => held.has('ShiftLeft') || held.has('ShiftRight');

// The gentle start lets a short tap hold a hover.
function moveThrottle(input, held, dt) {
  const up = held.has('KeyW');
  if (up === held.has('KeyS')) {
    // W and S cancel each other. The gentle start begins again when one stays.
    if (up) held.set('KeyW', 0).set('KeyS', 0);
    return;
  }
  const key = up ? 'KeyW' : 'KeyS',
    time = held.get(key) + dt;
  held.set(key, time);
  const speed = withShift(held)
    ? fastSpeed
    : Math.min(fastSpeed, gentleSpeed + acceleration * Math.max(0, time - gentleTime));
  input.thr = clamp(input.thr + (up ? speed : -speed) * dt);
}

// Moves one stick axis for one simulation step.
// `held` maps each pressed key to its hold time in seconds. Add a new press with the time 0.
export function moveStick(input, axis, held, dt) {
  if (axis === 'thr') {
    moveThrottle(input, held, dt);
    return;
  }
  const [positive, negative] = stickKeys[axis],
    direction = Number(held.has(positive)) - Number(held.has(negative));
  if (!direction) {
    input[axis] = 0;
    return;
  }
  const target = direction * (withShift(held) ? 1 : limitWithoutShift),
    most = dt / centerToFull;
  input[axis] += clamp(target - input[axis], -most, most);
}
