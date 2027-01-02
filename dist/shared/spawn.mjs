// The state of a flight at its start.
import { flightArea } from './bounds.mjs';
import { newContactState } from './contact.mjs';
import { basis, defaults, exponent, g, idle, rad, thrust } from './flight.mjs';
import { placeGates } from './gates.mjs';
import { courseScale } from './scale.mjs';

// A level without gates starts behind the place of this gate.
const [openStart] = placeGates([[0, 3.55, 16, 0]]);

// A level can limit the ways to start. Its first one replaces the others.
const startMode = ({ starts }, { start }) =>
  starts && !starts.includes(start) ? starts[0] : start;
// Level flight at the speed `pace` in m/s needs this pitch.
const pitchFor = (pace, { hover }) =>
  Math.atan((pace * (0.012 * pace + 0.052 + (0.13 * hover) / 100)) / g);
function startPitch(start, o, { flying, pace }) {
  if (start.pitch) return start.pitch * rad;
  if (pace) return pitchFor(pace, o);
  return flying ? o.tilt * rad : 0;
}
// Trim the longer low-level run for cruise instead of the launch speed.
// A level can give its own speed on the Standard scale.
function cruiseSpeed({ height }, start, k) {
  if (start.cruise && k < 1) return start.cruise;
  return height === undefined ? 8.5 : 12.6;
}
function startThrottle(start, o, pitch, speed) {
  const flow = Math.sin(pitch) * speed;
  // Start a drop at the same thrust even if the pilot customized the throttle curve.
  const lift = start.throttle
    ? thrust(start.throttle, defaults)
    : 1 / Math.cos(pitch) + (flow * (0.082 + 0.017 * flow)) / g;
  return ((lift - idle) / (o.power - idle)) ** (1 / exponent(o));
}
// Trim only the initial state. Acro controls and the selected camera uptilt take over from tick one.
function trim(mission, start, o) {
  const k = courseScale(o),
    mode = startMode(mission, o),
    flying = mode !== 'pad' && mode !== 'hover';
  // Match a leader on the opening straight.
  const pace = start.pace && flying && k < 1 ? start.pace * k : 0,
    pitch = startPitch(start, o, { flying, pace });
  const gentle = flying ? Math.min(7, Math.sqrt((Math.tan(pitch) * g) / 0.016)) : 0;
  return {
    k,
    mode,
    pitch,
    speed: pace || gentle,
    thr:
      mode === 'pad' ? 0 : startThrottle(start, o, pitch, pace || cruiseSpeed(mission, start, k)),
  };
}
function attitude(pitch, yaw) {
  const a = Math.sin(pitch * 0.5),
    b = Math.cos(pitch * 0.5),
    c = Math.sin(yaw * 0.5),
    d = Math.cos(yaw * 0.5);
  return [a * d, b * c, -a * c, b * d];
}
// The place before the first gate. A level can replace each value.
const gateStart = (gate, { height = gate.y }) => ({
  x: gate.x - gate.s * 16,
  y: height,
  z: gate.z - gate.c * 16,
  vy: 0,
});
/** The start of a flight on a level. `mission` is its object, and `o` has the settings. */
export function spawn(mission, o) {
  const { level = 1 } = o,
    gate = mission.track?.[0] ?? openStart,
    start = { ...gateStart(gate, mission), ...mission.start?.(level) },
    { k, mode, pitch, speed, thr } = trim(mission, start, o),
    ground = mode === 'pad';
  const s = {
    mission,
    level,
    x: start.x * k,
    y: ground ? 0.14 : start.y * k,
    z: start.z * k,
    vx: gate.s * speed,
    vy: start.vy,
    vz: start.vz ?? gate.c * speed,
    q: attitude(pitch, gate.angle),
    p: 0,
    r: 0,
    yaw: 0,
    motor: thr,
    input: { pitch: 0, roll: 0, yaw: 0, thr },
    time: 0,
    last: 0,
    next: 0,
    started: false,
    lap: 0,
    points: 0,
    touched: -Infinity,
    crash: '',
    bump: newContactState(),
    ground,
    defence: null,
    rescue: null,
    scale: k,
    area: flightArea(mission, level, k),
    ...mission.state?.(level, mode),
  };
  basis(s);
  return s;
}
