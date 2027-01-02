// Tips after a crash that several levels use. A level can replace each of them with its own text.
import { jetBase } from '../meridian.mjs';
import { layoutPoint } from '../scale.mjs';

export const generalTip = 'Level out and raise throttle to arrest the descent.',
  boundaryTip = 'Stay lower and closer to the course.',
  ridgeTip = 'Climb above the ridge or follow the valley floor.',
  gateTip = 'Line up with the center of the next gate.';
export const landingTip = ({ limit, driftLimit }) =>
  `Land level at ${limit} m/s down and ${driftLimit} m/s across or less.`;

// The city flights.
export const cityTips = {
  'Bridge strike': 'Aim below the lit edge or climb over the span.',
  'Pillar strike': 'Line up between the striped supports.',
  'Building strike': 'Bank earlier or take a wider avenue.',
};
export const streetTip = 'Add throttle to level off above the street.';

// The flights through the mountains to the outpost. Above the peaks, the wind is the problem.
const belowTheJet = (tip) => (s) =>
  layoutPoint(s).y > jetBase ? 'Stay low to avoid strong turbulence above the peaks.' : tip;
export const outpostTips = {
  'Hull strike': 'Aim for the cyan beacon between the solar arrays.',
  'Ground impact': belowTheJet('Raise throttle to hold altitude between the peaks.'),
};
export const outpostOtherTip = belowTheJet('Turn earlier and leave more room beside the slopes.');
