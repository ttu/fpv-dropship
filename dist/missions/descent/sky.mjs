// The orbital sky and cloud layers follow the same layout as the gates.
export const entry = { z: -680, y: 332 };
// Heights are layout units above the surface. The two soft boundaries let lights
// return gradually as the pilot drops below the cloud layer.
export const weather = { base: 55, top: 111 };
export function flightPhase(y) {
  if (y >= 260) return 'ORBIT';
  if (y > 155) return 'ENTRY';
  if (y > weather.top) return 'SKY';
  return y > weather.base ? 'CLOUD' : 'FINAL';
}
