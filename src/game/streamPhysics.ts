import type { AimState } from './aim';

export type Surface = 'water' | 'rim' | 'seat' | 'exterior' | 'base' | 'floor';
export type Point3 = { x: number; y: number; z: number };
export type Impact = { position: Point3; normal: Point3; surface: Surface; intensity: number; angle: number; speed: number; particles: number; targetQuality: number };
export type StreamConfig = {
  intensity: number;
  lateralNoise: number;
  verticalNoise: number;
  variation: number;
  dropletEmission: number;
  turbulence: number;
  stability: number;
};

export const defaultStreamConfig: StreamConfig = {
  intensity: 1, lateralNoise: 0.025, verticalNoise: 0.02, variation: 0.15,
  dropletEmission: 1, turbulence: 0.018, stability: 1,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function gradient(index: number, seed: number) {
  const value = Math.sin(index * 127.1 + seed * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

export function coherentNoise(position: number, seed = 0) {
  const cell = Math.floor(position);
  const fraction = position - cell;
  const fade = fraction * fraction * fraction * (fraction * (fraction * 6 - 15) + 10);
  const left = gradient(cell, seed) * fraction;
  const right = gradient(cell + 1, seed) * (fraction - 1);
  return (left + (right - left) * fade) * 2;
}

export function classifyImpact(x: number, z: number, intensity: number, target = 1): Impact {
  const radius = Math.hypot(x, (z + 2) / 0.72);
  let surface: Surface;
  let height: number;
  if (radius < 0.37) { surface = 'water'; height = 0.86; }
  else if (radius < 0.48) { surface = 'rim'; height = 0.92; }
  else if (radius < 0.58) { surface = 'seat'; height = 0.92; }
  else if (radius < 0.7) { surface = 'exterior'; height = 0.65; }
  else if (radius < 0.82) { surface = 'base'; height = 0.3; }
  else { surface = 'floor'; height = 0.02; }
  const strength = clamp(intensity, 0, 1);
  const side = surface === 'exterior' || surface === 'base';
  const distance = Math.max(0.001, Math.hypot(x, z + 2));
  const normal = side ? { x: x / distance, y: 0, z: (z + 2) / distance } : { x: 0, y: 1, z: 0 };
  const surfaceRadius = surface === 'base' ? 0.39 : 0.33;
  const position = side ? { x: normal.x * surfaceRadius, y: height, z: -2 + normal.z * surfaceRadius } : { x, y: height, z };
  const travelX = position.x;
  const travelY = position.y - 1.4;
  const travelZ = position.z + 0.75;
  const travelDistance = Math.max(0.001, Math.hypot(travelX, travelY, travelZ));
  const incidence = Math.abs((travelX * normal.x + travelY * normal.y + travelZ * normal.z) / travelDistance);
  const angle = Math.acos(clamp(incidence, 0, 1));
  const speed = 0.5 + strength * 1.2 + Math.min(0.5, travelDistance * 0.15);
  const particles = Math.round(clamp(1 + strength * 3 + speed + Math.sin(angle) * 2 + (surface === 'water' ? 1 : 0), 2, 8));
  const targetQuality = surface === 'water' ? clamp(1 - Math.max(0, radius - 0.37 * target) / 0.37, 0, 1) : 0;
  return { position, normal, surface, intensity: strength, angle, speed, particles, targetQuality };
}

export function sampleStream(time: number, elapsed: number, aim: AimState, power: number, config: StreamConfig, target = 1) {
  const start = clamp(elapsed / 0.6, 0, 1);
  const intensity = clamp(config.intensity * start * (0.72 + power / 360) * (1 + coherentNoise(time * 0.9, 3) * config.variation), 0, 1);
  const instability = 1 / Math.max(0.25, config.stability);
  const x = aim.x * 0.85 + coherentNoise(time * 1.1, 1) * config.lateralNoise * instability * start;
  const z = -2 - aim.y * 0.7 - (power - 62) * 0.004 + coherentNoise(time * 0.8, 2) * config.verticalNoise * instability * start;
  return { intensity, impact: classifyImpact(x, z, intensity, target) };
}