import { boxFace, resolveContact, impactSeverity } from './contact.mjs';
import { layoutPoint, layoutState, radius, metresText, standardScale } from './scale.mjs';
import { chases, courierAt, flightHeight } from './courier.mjs';
import { runs, wayfarer } from './boarding.mjs';
import { station, clock, jetBase } from './meridian.mjs';
import { landmarks, outpostSectors, toOutpost } from './narrows.mjs';
import { nearShortcut, passes, wayCenter, descentCeiling, approachGates } from './defence.mjs';
import { holdSeconds, recovery, rescues, rescueTarget, roofHeight } from './rescue.mjs';
import { tracks } from './gates.mjs';
import { inCity } from './urban.mjs';
import { entry, colony, colonyObstacle } from './descent.mjs';
import { groundHeight, onFlatTop } from './terrain.mjs';
import { landingSites, siteObstacle, surfaceHeight, tooLow } from './landing.mjs';
export const levels = ['Easy', 'Medium', 'Hard'];
export const kestrel = { x: 8, y: 0.14, z: 81, vx: 0, vy: 0, vz: 0 };
const landingPads = landingSites.map(({ height }) => ({ ...kestrel, y: kestrel.y + height }));
// The height in metres of the surface below the drone. The ground has the height 0.
export function landingFloor(body, course) {
  if (course === 'rescue') return roofHeight(body.level, layoutPoint(body)) * body.scale;
  if (course === 'free') {
    const { x, z } = layoutPoint(body);
    return onFlatTop(x, z) ? groundHeight(body, course, body.x, body.z) : 0;
  }
  if (course !== 'pad') return 0;
  const { x, y, z } = layoutPoint(body),
    site = landingSites[(body.level ?? 1) - 1];
  return surfaceHeight(site, x - kestrel.x, y, z - kestrel.z) * (body.scale ?? 1);
}
// Start points relative to the pad, in layout units. The height is above the ground.
// A phone on its side shows about 6 degrees below the horizon above the instruments,
// so the pad must not be far below.
export const drills = [
  { dx: 0, dz: -75, height: 7 },
  { dx: -12, dz: -90, height: 24 },
  { dx: 26, dz: -105, height: 9 },
];
// A mission with a changed route has a route number for each level in `routes`.
// Raise the number of a level when old times do not compare with its new route.
// The level then starts a new score list. The game keeps the old list but does not show it.
export const missions = {
  port: {
    id: '01',
    name: 'Race to the Outpost',
    task: 'Reach the cyan diamond within {time}. Stay low between peaks.',
    brief: 'Find a route through the mountains to the outpost. Restore the uplink within {time}.',
    tip: 'The cyan diamond marks the outpost. Halfway, a narrow gap through a mountain saves time. Expect strong turbulence above the peaks.',
    finish: 'Uplink restored',
    routes: [2, 2, 2],
    height: 26,
  },
  valley: {
    id: '02',
    name: 'Fly Under the Radar',
    task: `Follow the green lights under the {grid} m radar grid.`,
    brief: 'Weave through the canyon to reach the orbital launch site.',
    routes: [2, 2, 2],
    tip: `The ground rises under a fixed {grid} m ceiling. Stay below the red grid to evade fire. Duck back under it to break lock. Each shot costs 25% hull.`,
    finish: 'Pass cleared',
    height: 10.4,
  },
  descent: {
    id: '03',
    name: 'Breach the Planet’s Defenses',
    task: `Fly through ${approachGates.length} gates to evade enemy fire. Land on Pad 07.`,
    brief: 'Drop from orbit through enemy air defenses. Follow the canyon to the medics on Pad 07.',
    tip: `Miss a gate and the batteries lock on. Clear the next gate or drop below {grid} m. Touch down inside Pad 07 with any hull remaining. Hard landings can damage the ship.`,
    finish: 'Medics reached',
    routes: [3, 2, 2],
    height: entry.y,
  },
  carrier: {
    id: '04',
    name: 'Board the Enemy Ship',
    task: 'Time the green gaps. Ram the amber hatch at {ram}+ km/h.',
    brief: 'Carry the boarding team through the escort fleet and breach the enemy ship.',
    tip: 'Pitch forward for speed. Use throttle to hold height. Cross on green. Each miss costs 25% hull. Ram at {ram}+ km/h.',
    finish: 'Hull breached',
    routes: [2, 2, 2],
    height: 0,
  },
  courier: {
    id: '05',
    name: 'Follow the Leader',
    finish: 'Leader tracked',
    routes: [2, 2, 2],
    height: flightHeight,
  },
  rescue: {
    id: '06',
    name: 'Bring Them Home',
    task: 'Bring {patients} to the clinic within {time}.',
    brief:
      'Hurt people wait around the city. Hover low, take them aboard and fly back to the clinic.',
    tip: `Stay inside the circle for ${holdSeconds} seconds, below {ceiling} m and at {speed} m/s or less. Hover or land. Each patient has a full clock, which runs until the clinic.`,
    finish: 'Brought home',
    routes: [2, 2, 2],
    height: 9,
  },
  narrows: {
    id: '07',
    name: 'Thread the Passes',
    task: 'Follow the green lights through the passes. Reach the outpost within {time}.',
    brief: 'Fly through the narrow passes to the outpost. Restore the uplink within {time}.',
    tip: 'At the radio tower, take the short slot ahead or the wide valley on the left. Expect strong turbulence above the peaks.',
    finish: 'Uplink restored',
    height: 26,
  },
  free: {
    id: '',
    name: 'Free flight',
    task: 'Fly the passes or skim the ridgelines.',
    brief:
      'Fly around the mountains in any direction. Far out are an arch, a canyon and a flat mountaintop.',
    tip: 'Fly less than 10 m from any surface and faster than 20 km/h to earn points. Closer and faster earns more.',
    routes: [2],
  },
  pad: {
    id: '',
    name: 'Landing practice',
    task: 'Fly to the amber pad and land at {limit} m/s down or less.',
    brief: 'Begin in a level hover, fly to the pad and set down on the H.',
    tip: 'Pitch forward to fly to the pad. Pitch back to brake, then level out over it. Touch down at {limit} m/s down and {drift} m/s across or less, within {tilt}° of level.',
    finish: 'Touchdown',
    routes: [1, 2, 2],
    height: drills[0].height,
  },
  circuit: {
    id: '',
    name: 'Gate circuit',
    task: 'Fly through all 12 gates and return to the start.',
    brief: 'Practice linked turns and fly a timed lap.',
  },
  longcircuit: {
    id: '',
    name: 'Long circuit',
    task: `Fly through ${tracks.longcircuit.length} gates. Dive through the flat one.`,
    brief: 'Fly a longer timed lap with a fast straight, a climb, a dive and a slalom.',
  },
  city: {
    id: '',
    name: 'City Free Flight',
    task: 'Weave between towers and fly under the bridges.',
    brief:
      'Explore the city in any direction. Skim the rooftops, dive through alleys and find the park, the building site and the road tunnel.',
    height: 9,
  },
  harbor: {
    id: '',
    name: 'Harbor Free Flight',
    task: 'Fly under the tall bridges, along the track and through the canyon.',
    brief:
      'Explore an open harbor at night. Fly under the tall bridges, along the raised train track and through the canyon in the west.',
    height: 12,
  },
};
export const campaign = Object.keys(missions).filter((k) => missions[k].id);
export const practice = Object.keys(missions).filter((k) => !missions[k].id);
// A practice flight can have a landing target and instruments without
// a campaign number or a saved completion.
export function hasObjective(course) {
  return !!missions[course]?.finish;
}
export function nextFlight(course, level) {
  if (practice.includes(course)) return { course, level };
  const index = campaign.indexOf(course) + 1;
  return {
    course: campaign[index % campaign.length],
    level: index === campaign.length ? (level % levels.length) + 1 : level,
  };
}
// Speeds use physical m/s on both presets. The pad radii are in layout
// units so the painted rim, radar and touchdown test scale together.
const landingLimits = {
  pad: [
    { limit: 8, driftLimit: 10, tiltLimit: 50, padRadius: 12.5 },
    { limit: 5, driftLimit: 7, tiltLimit: 40, padRadius: 11 },
    { limit: 1.7, driftLimit: 3, tiltLimit: 25, padRadius: 8 },
  ],
  descent: [
    { limit: 5, driftLimit: 7, tiltLimit: 40, padRadius: 16 },
    { limit: 3.2, driftLimit: 5, tiltLimit: 30, padRadius: 14 },
    { limit: 1.7, driftLimit: 3, tiltLimit: 25, padRadius: 12 },
  ],
};
// Medium and Hard have their own text, because their pads are not in the open.
const landingCopy = {
  2: {
    task: 'Land on top of the tower at {limit} m/s down or less.',
    brief: 'Fly to the raised pad and set down on the H. A landing beside the pad does not count.',
  },
  3: {
    task: 'Fly over the glass wall and land at {limit} m/s down or less.',
    brief: 'Fly over the glass wall, then descend steeply between the buildings to the small pad.',
  },
};
export const limits = (course, level = 1) => landingLimits[course][level - 1];
export function missionCopy(course, level = 1, k = standardScale) {
  const grid = metresText((course === 'valley' ? passes[level - 1].ceiling : descentCeiling) * k);
  const m = { ...missions[course], ...(course === 'pad' && landingCopy[level]) };
  if (m.tip) m.tip = m.tip.replace('{grid}', grid);
  if (course === 'courier') {
    const { slow, fast, seconds, range: units, grace } = chases[level - 1];
    const range = metresText(units * k);
    const route = [
      'wide turns, a low bridge and a low roof',
      'a bridge, a roof, a circle around a tower and a raised railway',
      'steep climbs and dives, tight alleys and sudden braking',
    ][level - 1];
    return {
      ...m,
      seconds,
      range,
      task: `Track the amber ship for ${clock(seconds)}. Stay within ${range} m.`,
      brief: `The leader flies at ${Math.round(slow * k * 3.6)} to ${Math.round(fast * k * 3.6)} km/h. Expect ${route}.`,
      tip: `Stay within ${range} m for ${clock(seconds)}. If you fall behind, catch up within ${grace} seconds and finish in range. Red engines mean that the leader brakes.`,
    };
  }
  if (course === 'valley') {
    const n = passes[level - 1].bends.length;
    return {
      ...m,
      task: `Follow the green lights through ${n} bends below the ${grid} m grid.`,
      brief: `Follow the green arrows around ${n} ${['broad', 'tight', 'sharp'][level - 1]} bends in Shadow Pass. Fly between pillars, dive under a rock roof and pick a way at the fork.`,
    };
  }
  if (course === 'rescue') {
    const { seconds, stops, ceiling, speed, anyOrder } = rescues[level - 1];
    const one = stops.length === 1;
    const task = anyOrder
      ? 'Bring {patients} to the clinic in any order. You have {time} for each.'
      : m.task;
    return {
      ...m,
      task: task
        .replace('{patients}', one ? 'the patient' : stops.length + ' patients')
        .replace('{time}', clock(seconds) + (one || anyOrder ? '' : ' each')),
      tip: m.tip.replace('{ceiling}', metresText(ceiling * k)).replace('{speed}', speed),
    };
  }
  if (toOutpost(course)) {
    const { seconds } = outpostSectors[course][level - 1],
      time = clock(seconds);
    return {
      ...m,
      seconds,
      task: m.task.replace('{time}', time),
      brief: m.brief.replace('{time}', time),
    };
  }
  if (course === 'carrier') {
    const { ram, seconds, gates } = runs[level - 1];
    const crossings = gates.filter((g) => g.patrol).length;
    if (seconds)
      return {
        ...m,
        ram,
        seconds,
        task: `Jump in ${seconds}s. Time ${crossings} gaps and ram the hatch at ${ram}+ km/h.`,
        brief: `Board the enemy ship before it jumps in ${seconds} seconds.`,
        tip: `Pitch back to brake and time each green opening. Add throttle in turns to hold height. Each missed gate costs 25% hull. Ram at ${ram}+ km/h.`,
      };
    return { ...m, ram, task: m.task.replace('{ram}', ram), tip: m.tip.replace('{ram}', ram) };
  }
  if (course !== 'pad' && course !== 'descent') return m;
  const rules = limits(course, level);
  const apply = (str) =>
    str
      .replace('{limit}', rules.limit)
      .replace('{drift}', rules.driftLimit)
      .replace('{tilt}', rules.tiltLimit);
  return { ...m, ...rules, task: apply(m.task), tip: apply(m.tip) };
}
export function destination(course, t, level = 1, trip) {
  switch (course) {
    case 'courier':
      return courierAt(t, level);
    case 'valley':
      return { ...passes[level - 1].exit, vx: 0, vy: 0, vz: 0 };
    case 'port':
    case 'narrows':
      return station;
    case 'carrier':
      return wayfarer(t, level);
    case 'descent':
      return colony;
    case 'pad':
      return landingPads[level - 1];
    case 'rescue':
      return rescueTarget(trip, level);
    default:
      return null;
  }
}
export function approach(s, course) {
  const p = destination(course, s.time, s.level, s.rescue),
    dx = p.x - s.x,
    dy = p.y - s.y,
    dz = p.z - s.z;
  const dist = Math.hypot(dx, dy, dz);
  if (course === 'rescue') return { p, dx, dy, dz, dist, ...recovery(s), ground: true };
  if (course !== 'pad' && course !== 'descent') return { p, dx, dy, dz, dist };
  const rules = limits(course, s.level),
    offset = Math.hypot(dx, dz);
  const speed = Math.max(0, -s.vy),
    drift = Math.hypot(s.vx, s.vz);
  // Below the deck of the tower, the drone is not over the pad.
  const overPad = offset <= rules.padRadius + 1e-8 && dy < 1;
  const tilted = s.up[1] < Math.cos((rules.tiltLimit * Math.PI) / 180);
  const fast = speed > rules.limit || drift > rules.driftLimit;
  // The limits define a clean touchdown. In mission 3 they only affect
  // the damage estimate, never mission eligibility.
  const clean = !fast && !tilted;
  const loss = clean ? 0 : Math.max(0, impactSeverity(speed * 3.6) - (s.bump?.peak ?? 0));
  const ready =
    overPad && (course === 'descent' ? s.defence.hull > loss : clean && !s.bump?.goAround);
  return {
    p,
    dx,
    dy,
    dz,
    dist,
    offset,
    speed,
    drift,
    ...rules,
    overPad,
    tilted,
    fast,
    ready,
    ground: true,
  };
}
// A suggested starting point for the Easy hover exercise, never applied
// to the motor. The pilot controls the entire descent.
export const practiceThrottle = (hover) => Math.round(0.91 * hover);
export function practiceCue(s, a, hover) {
  // The way to the pad needs more tilt and speed than the touchdown.
  const far = a.offset > 40;
  if (a.tilted && !far) return 'Level the ship';
  if (a.speed > a.limit) return 'Raise throttle to slow down';
  if (far) return 'Approach the amber pad';
  if (tooLow(landingSites[s.level - 1], -a.dx, s.y, -a.dz))
    return s.level === 2 ? 'Climb above the tower' : 'Climb over the walls';
  if (a.drift > a.driftLimit) return 'Brake to ' + a.driftLimit + ' m/s';
  if (!a.overPad) return 'Center the pad on radar';
  if (a.drift < 0.3 && Math.abs(s.vy) < 0.2) {
    return s.level === 1
      ? 'Ease throttle to ' + practiceThrottle(hover) + '%'
      : 'Ease throttle below ' + hover + '% to descend';
  }
  return s.vy > 0.2 ? 'Lower throttle to descend' : 'Over pad · Land at ≤ ' + a.limit + ' m/s';
}
const harborTips = {
  'Bridge strike': 'Aim below the lit edge or climb over the span.',
  'Terrain impact': 'Climb above the rim or stay in the middle of the canyon.',
  'Pillar strike': 'Line up between the supports.',
  'Cable strike': 'Fly under the deck or over the cables.',
  'Train strike': 'Climb over the train or fly beside the track.',
  'Building strike': 'Bank earlier or take a wider road.',
  'Crane strike': 'Fly under the arm of the crane or stay over the water.',
  'Ship strike': 'Climb over the ship or fly around it.',
  'Cargo strike': 'Climb over the containers.',
  'Outside flight area': 'Stay lower and closer to the harbor.',
};
const landmarkTips = {
  'Tree strike': 'Climb over the trees or fly between them.',
  'Crane strike': 'Fly under the arm of the crane or climb over it.',
  'Tunnel strike': 'Line up with the lights before you fly in.',
};
const valleyTips = {
  'Pillar strike': 'Follow the green lights around the pillars.',
  'Fallen pillar strike': 'Climb over the low end of the fallen pillar.',
  'Split rock strike': 'Turn early and fly through the middle of the crack.',
  'Roof strike': 'Lower the throttle early and dive under the rock roof.',
  'Bridge strike': 'Fly below the lit edge of the bridge.',
  'Pipe strike': 'Climb over the low pipes and fly under the high ones.',
};
export function failedFlightTip(s, type) {
  const pos = layoutState(s),
    m = missionCopy(type, s.level, s.scale);
  if (type === 'rescue' && s.crash === 'Time expired')
    return 'Time ran out. Fly faster between the stops and brake early.';
  if (type === 'rescue' && s.crash === 'Outside flight area')
    return 'Stay lower. Fly along the streets or just above the rooftops.';
  if (inCity(type)) {
    if (landmarkTips[s.crash]) return landmarkTips[s.crash];
    return s.crash === 'Bridge strike'
      ? 'Aim below the lit edge or climb over the span.'
      : s.crash === 'Pillar strike'
        ? 'Line up between the striped supports.'
        : s.crash === 'Building strike'
          ? 'Bank earlier or take a wider avenue.'
          : s.crash === 'Outside flight area'
            ? 'Stay below 350 m.'
            : 'Add throttle to level off above the street.';
  } else if (s.crash === 'Arch strike') {
    return 'Aim for the middle of the arch or climb over it.';
  } else if (type === 'harbor') {
    return harborTips[s.crash] ?? 'Add throttle to level off above the water.';
  } else if (type === 'courier') {
    return s.crash === 'Leader escaped'
      ? 'Stay within ' + m.range + ' m. Follow the amber trail around corners.'
      : s.crash === 'Leader strike'
        ? 'Pitch back to brake. Leave room for the leader to turn.'
        : s.crash === 'Ground impact'
          ? 'Add throttle as you bank to hold altitude.'
          : s.crash === 'Bridge strike'
            ? 'Dive with the leader and aim below the lit edge.'
            : s.crash === 'Railway strike' || s.crash === 'Pillar strike'
              ? 'Fly beside the railway, like the leader.'
              : 'Follow the amber trail between buildings. Leave room to bank.';
  } else if (type === 'carrier') {
    return s.crash === 'Time expired'
      ? 'The enemy ship jumped. Pitch forward earlier and cut inside the turns.'
      : s.crash === 'Ram too slow'
        ? 'Pitch forward and add throttle. Hit the hatch at ' + m.ram + ' km/h or faster.'
        : s.crash === 'Hull strike' || s.crash === 'Missed approach'
          ? 'Aim between the amber chevrons on the stern.'
          : s.crash === 'Hull destroyed'
            ? 'Avoid the escorts and fly through the green frames.'
            : s.crash === 'Escort strike'
              ? 'Pitch back to brake. Adjust throttle to hold height until the gap opens.'
              : s.crash === 'Ship strike' || s.crash === 'Wreck strike'
                ? 'Slow down before the opening. Line up with the green gate at its entrance.'
                : s.crash === 'Outside flight area'
                  ? 'Stay with the convoy. Follow the green gates.'
                  : 'Bank toward the green gate. Level out as you clear the gap.';
  } else if (type === 'narrows' && s.crash === 'Time expired') {
    return 'Time ran out. The slot at the radio tower is the shortest way.';
  } else if (landmarks.some(({ strike }) => s.crash === strike)) {
    return 'Fly around the radio tower and the wreck.';
  } else if (toOutpost(type)) {
    return s.crash === 'Time expired'
      ? 'Time ran out. Cut through a gap between the peaks.'
      : s.crash === 'Hull strike'
        ? 'Aim for the cyan beacon between the solar arrays.'
        : pos.y > jetBase
          ? 'Stay low to avoid strong turbulence above the peaks.'
          : s.crash === 'Ground impact'
            ? 'Raise throttle to hold altitude between the peaks.'
            : 'Turn earlier and leave more room beside the slopes.';
  } else if (type === 'valley' && valleyTips[s.crash]) {
    return valleyTips[s.crash];
  } else if (s.crash === 'Hull destroyed')
    return type === 'valley'
      ? `Drop below the ${metresText(s.defence.ceiling * s.scale)} m radar grid to break lock.`
      : 'A missed gate triggers fire. Clear the next gate to escape.';
  else if (s.crash === 'Missed exit') return 'Cross between the green uprights below the top bar.';
  else if (s.crash === 'Terrain impact') {
    const short = nearShortcut(pos.x, pos.z, s.level),
      side = pos.x - wayCenter(pos.z, s.level, short);
    return type !== 'valley'
      ? 'Climb above the ridge or follow the valley floor.'
      : Math.abs(side) > passes[s.level - 1].rail
        ? 'Bank ' + (side > 0 ? 'left' : 'right') + ' earlier. Pitch back slightly to slow down.'
        : 'Climb over the rises and stay below the red grid.';
  } else if (s.crash === 'Colony collision')
    return 'Stay above the rooftops and follow the amber approach lights.';
  else if (s.crash === 'Outside Pad 07')
    return 'Slow down over the amber circle before touching down.';
  else if (s.crash === 'Off pad') return 'Center the amber circle on the radar before descending.';
  else if (s.crash === 'Tower strike') return 'Stay above the tower until the pad is below you.';
  else if (s.crash === 'Glass wall strike')
    return 'Climb over the glass wall before you descend to the pad.';
  else if (s.crash === 'Building strike')
    return 'Brake over the pad, then descend between the buildings.';
  else if (s.crash === 'Outpost collision') return 'Approach between the two amber light rows.';
  else if (s.crash.includes('strike') || s.crash === 'Missed approach')
    return tracks[type]
      ? 'Line up with the center of the next gate.'
      : 'Aim for the lit opening and approach from behind.';
  else if (type === 'descent' && s.defence.hull === 0)
    return 'Hull destroyed. Slow down before touching down on Pad 07.';
  else if (
    s.crash === 'Hard landing' ||
    s.crash === 'Too much drift' ||
    s.crash === 'Excessive tilt'
  )
    return `Land level at ${m.limit} m/s down and ${m.driftLimit} m/s across or less.`;
  else if (s.crash === 'Outside flight area')
    return type === 'free'
      ? 'Stay lower and turn back when the warning shows.'
      : 'Stay lower and closer to the course.';
  else return 'Level out and raise throttle to arrest the descent.';
}
// Only a completed Kestrel landing looks down, at the landing spot.
export function cameraTilt(s, o) {
  return o.course === 'pad' && s.complete ? -90 : o.tilt;
}
// At touchdown the camera almost touches the pad and sees only one color.
// This view is level and above the landing spot. The height above the pad is in layout units.
const touchdownHeight = 24;
export function touchdownView(body) {
  const [x, , z] = body.fwd,
    length = Math.hypot(x, z);
  return {
    ...body,
    y: landingFloor(body, 'pad') + touchdownHeight * body.scale,
    right: [z / length, 0, -x / length],
    up: [0, 1, 0],
    fwd: [x / length, 0, z / length],
  };
}
export function contact(body, course) {
  const s = layoutState(body),
    r = radius(body);
  const a = approach(s, course);
  if (toOutpost(course)) {
    if (course === 'narrows')
      for (const { strike, x, y, z, boxes } of landmarks) {
        if (Math.abs(s.x - x) > 40 || Math.abs(s.z - z) > 40) continue;
        for (const [x0, x1, y0, y1, z0, z1] of boxes) {
          const face = boxFace(
            s,
            body.scale,
            0,
            x + x0 - r,
            x + x1 + r,
            y + y0,
            y + y1 + r,
            z + z0 - r,
            z + z1 + r,
          );
          if (face[3] > 0) resolveContact(body, strike, face);
        }
      }
    // Radio handoff works from any direction. A wide miss lets the pilot turn back.
    if (a.dist <= outpostSectors[course][s.level - 1].radius) body.complete = true;
    else if (Math.abs(a.dx) < 65 && Math.abs(a.dy) < 8 && -10 < a.dz && a.dz < 0) {
      const { x, y, z } = a.p;
      resolveContact(
        body,
        'Hull strike',
        boxFace(s, body.scale, 0, x - 65, x + 65, y - 8, y + 8, z, z + 10),
      );
    }
    return;
  }
  if (a.ground) {
    const { x, z } = a.p;
    const floor = landingFloor(body, course);
    const obstacle = (dx, dz, w, d, h) => {
      const face = boxFace(
        s,
        body.scale,
        r,
        x + dx - w,
        x + dx + w,
        -Infinity,
        h,
        z + dz - d,
        z + dz + d,
      );
      if (face[3] <= 0) return false;
      resolveContact(body, course === 'pad' ? 'Outpost collision' : 'Colony collision', face);
      return true;
    };
    if (course === 'descent') {
      const b = colonyObstacle(a, s.y, r);
      if (b && obstacle(b.x, b.z, b.w / 2, b.d / 2, b.h)) return;
    } else if (s.level > 1) {
      const b = !floor && siteObstacle(landingSites[s.level - 1], -a.dx, s.y, -a.dz, r);
      if (b) {
        const [x0, x1] = [x + b.x - b.w / 2, x + b.x + b.w / 2],
          [z0, z1] = [z + b.z - b.d / 2, z + b.z + b.d / 2],
          face = boxFace(s, body.scale, r, x0, x1, b.y0 || -Infinity, b.y1, z0, z1);
        resolveContact(body, b.reason, face);
        return;
      }
    } else {
      const side = s.x < x ? -1 : 1;
      if (
        obstacle(side * 18, 15, 5, 7, 6.14) ||
        obstacle(side * 28.8, 12, 5, 4.5, 4.14) ||
        (Math.abs(a.dz) <= 10.5 &&
          obstacle(
            side * (Math.abs(a.dz) < 5 ? a.padRadius + 2 : 12),
            -Math.round(a.dz / 10) * 10,
            0.33,
            0.33,
            3.34,
          ))
      )
        return;
    }
    if (body.y > floor + 0.14) return;
    const reason = !a.overPad
      ? course === 'descent'
        ? 'Outside Pad 07'
        : 'Off pad'
      : a.speed > a.limit
        ? 'Hard landing'
        : a.drift > a.driftLimit
          ? 'Too much drift'
          : a.tilted
            ? 'Excessive tilt'
            : '';
    if (course === 'descent' && a.overPad) {
      // Score the first contact, before a rebound or a previous off-pad
      // contact can demand a go-around. Preserve the actual touchdown speed.
      if (reason) resolveContact(body, reason, [0, 1, 0, 0.14 - body.y]);
      if (body.crash || body.defence.hull <= 0) return;
      body.touchdownSpeed = a.speed;
      body.y = 0.14;
      body.vx = body.vy = body.vz = 0;
      body.ground = true;
      body.bump.goAround = false;
      body.complete = true;
      return;
    }
    if (body.bump.goAround) return;
    if (a.ready) {
      body.y = floor + 0.14;
      body.complete = true;
      return;
    }
    body.bump.goAround = true;
    body.bump.surface = floor;
    body.bump.landingReason = reason;
    resolveContact(body, reason, [0, 1, 0, floor + 0.14 - body.y]);
    return;
  }
}
