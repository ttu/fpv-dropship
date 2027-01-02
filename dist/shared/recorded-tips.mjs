// Tips for crashes that cannot happen on the levels that use this file. The player never sees them.
// The recordings in tests/recordings/ contain them. Delete this file together with the recordings.
export const strayArch = { 'Arch strike': 'Aim for the middle of the arch or climb over it.' };
const landmarkTip = 'Fly around the radio tower and the wreck.',
  landingTip = 'Land level at undefined m/s down and undefined m/s across or less.';
export const strayLandmarks = { 'Radio tower strike': landmarkTip, 'Wreck strike': landmarkTip };
export const strayCityPlaces = {
  'Tree strike': 'Climb over the trees or fly between them.',
  'Crane strike': 'Fly under the arm of the crane or climb over it.',
  'Tunnel strike': 'Line up with the lights before you fly in.',
};
const otherStrikes = [
  ...['Bridge strike', 'Cable strike', 'Cargo strike', 'Crane strike', 'Escort strike'],
  ...['Fallen pillar strike', 'Gate strike', 'Hull strike', 'Leader strike', 'Missed approach'],
  ...['Pillar strike', 'Pipe strike', 'Railway strike', 'Roof strike', 'Ship strike'],
  ...['Split rock strike', 'Train strike', 'Tree strike', 'Tunnel strike'],
];
export const strayTips = (strikeTip = 'Aim for the lit opening and approach from behind.') => ({
  ...strayArch,
  ...strayLandmarks,
  ...Object.fromEntries(otherStrikes.map((reason) => [reason, strikeTip])),
  'Hull destroyed': 'A missed gate triggers fire. Clear the next gate to escape.',
  'Missed exit': 'Cross between the green uprights below the top bar.',
  'Colony collision': 'Stay above the rooftops and follow the amber approach lights.',
  'Outside Pad 07': 'Slow down over the amber circle before touching down.',
  'Off pad': 'Center the amber circle on the radar before descending.',
  'Tower strike': 'Stay above the tower until the pad is below you.',
  'Glass wall strike': 'Climb over the glass wall before you descend to the pad.',
  'Building strike': 'Brake over the pad, then descend between the buildings.',
  'Outpost collision': 'Approach between the two amber light rows.',
  'Hard landing': landingTip,
  'Too much drift': landingTip,
  'Excessive tilt': landingTip,
});
