// The city without the landmarks of City flight.
import { cityMap } from '../dist/shared/city-blocks.mjs';

const streets = cityMap();
export const { nearbyBlocks } = streets;
export const urbanContact = (body) => streets.obstacle(body)?.reason ?? '';
