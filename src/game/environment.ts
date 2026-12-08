export type BathroomConfig = {
  roomWidth: number;
  lightIntensity: number;
  fogDistance: number;
  objectOffset: number;
  eventInterval: number;
  eventStrength: number;
};

export const bathroomConfigs: readonly BathroomConfig[] = [
  { roomWidth: 1, lightIntensity: 65, fogDistance: 17, objectOffset: 0, eventInterval: 22, eventStrength: 0.002 },
  { roomWidth: 0.82, lightIntensity: 58, fogDistance: 15, objectOffset: 0.25, eventInterval: 20, eventStrength: 0.004 },
  { roomWidth: 0.92, lightIntensity: 50, fogDistance: 14, objectOffset: -0.15, eventInterval: 18, eventStrength: 0.006 },
  { roomWidth: 1, lightIntensity: 45, fogDistance: 13, objectOffset: 0.1, eventInterval: 17, eventStrength: 0.008 },
  { roomWidth: 0.78, lightIntensity: 33, fogDistance: 11, objectOffset: 0.2, eventInterval: 16, eventStrength: 0.012 },
  { roomWidth: 0.85, lightIntensity: 42, fogDistance: 12, objectOffset: -0.1, eventInterval: 14, eventStrength: 0.016 },
  { roomWidth: 0.9, lightIntensity: 48, fogDistance: 11, objectOffset: 0.1, eventInterval: 12, eventStrength: 0.02 },
];