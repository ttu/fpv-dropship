import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, spawn, step, defaults } from '../dist/flight.mjs';
import { failedFlightTip, levels, missions } from '../dist/missions.mjs';

const generic = 'Level out and raise throttle to arrest the descent.';
const boundary = 'Stay lower and closer to the course.';

function tip(course, crash, changes = {}) {
  return failedFlightTip({ ...spawn({ ...defaults, course }), crash, ...changes }, course);
}

const ownBoundary = {
  free: 'Stay lower and turn back when the warning shows.',
  city: 'Stay below 350 m.',
  harbor: 'Stay lower and closer to the harbor.',
};
for (const course of ['free', 'circuit', 'longcircuit', 'pad', 'descent', 'city', 'harbor']) {
  test(`${missions[course].name}: full throttle out of the flight area shows how to stay inside`, () => {
    const o = { ...defaults, course },
      s = spawn(o);
    s.input.thr = 1;
    for (let i = 0; i < 60 / step && !s.crash; i++) advance(s, o);
    assert.equal(s.crash, 'Outside flight area');
    assert.equal(failedFlightTip(s, course), ownBoundary[course] ?? boundary);
  });
}

test('no flight asks for more throttle after it leaves the flight area', () => {
  for (const course of Object.keys(missions))
    for (const level of levels.keys())
      assert.doesNotMatch(
        tip(course, 'Outside flight area', { level: level + 1 }),
        /(raise|add) throttle/i,
        course,
      );
});

test('other failed flights keep their tips', () => {
  for (const [course, crash, expected] of [
    ['free', 'Ground impact', generic],
    ['circuit', 'Ground impact', generic],
    ['free', 'Terrain impact', 'Climb above the ridge or follow the valley floor.'],
    ['circuit', 'Gate strike', 'Line up with the center of the next gate.'],
    ['longcircuit', 'Gate strike', 'Line up with the center of the next gate.'],
    ['pad', 'Off pad', 'Center the amber circle on the radar before descending.'],
    ['pad', 'Hard landing', 'Land level at 8 m/s down and 10 m/s across or less.'],
    ['descent', 'Outside Pad 07', 'Slow down over the amber circle before touching down.'],
    ['descent', 'Hull destroyed', 'A missed gate triggers fire. Clear the next gate to escape.'],
    ['valley', 'Missed exit', 'Cross between the green uprights below the top bar.'],
    ['city', 'Bridge strike', 'Aim below the lit edge or climb over the span.'],
    ['harbor', 'Bridge strike', 'Aim below the lit edge or climb over the span.'],
    ['harbor', 'Cable strike', 'Fly under the deck or over the cables.'],
    ['harbor', 'Terrain impact', 'Climb above the rim or stay in the middle of the canyon.'],
    ['harbor', 'Ground impact', 'Add throttle to level off above the water.'],
    ['courier', 'Ground impact', 'Add throttle as you bank to hold altitude.'],
    ['courier', 'Bridge strike', 'Dive with the leader and aim below the lit edge.'],
    ['courier', 'Railway strike', 'Fly beside the railway, like the leader.'],
    ['courier', 'Pillar strike', 'Fly beside the railway, like the leader.'],
    ['carrier', 'Outside flight area', 'Stay with the convoy. Follow the green gates.'],
    ['port', 'Time expired', 'Time ran out. Cut through a gap between the peaks.'],
    ['narrows', 'Time expired', 'Time ran out. The slot at the radio tower is the shortest way.'],
  ])
    assert.equal(tip(course, crash), expected, `${course}: ${crash}`);
});
