// Starts a flight from settings, as the game does.
import { defaults as flightDefaults } from '../dist/shared/flight.mjs';
import { spawn as spawnOn } from '../dist/shared/spawn.mjs';
import { missions } from '../dist/missions/index.mjs';

export const defaults = { ...flightDefaults, course: 'port' };
export const spawn = (o) => spawnOn(missions[o.course], o);
