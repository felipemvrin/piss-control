import AsyncStorage from '@react-native-async-storage/async-storage';

export const levels = [
  { id: 'home', name: 'Baño de casa', threshold: 0, difficulty: 'Fácil', sensitivity: 1.15, smoothing: 0.16, target: 1, sway: 0, wall: '#B8B9B0', floor: '#737D7A', light: '#FFF1D8' },
  { id: 'office', name: 'Baño de oficina', threshold: 150, difficulty: 'Normal', sensitivity: 1.2, smoothing: 0.15, target: 0.94, sway: 0.004, wall: '#C4CCC7', floor: '#677273', light: '#F3F8FF' },
  { id: 'restaurant', name: 'Baño de restaurante', threshold: 360, difficulty: 'Intermedio', sensitivity: 1.25, smoothing: 0.14, target: 0.87, sway: 0.008, wall: '#A8A598', floor: '#675D57', light: '#FFDDB4' },
  { id: 'hotel', name: 'Baño de hotel', threshold: 630, difficulty: 'Difícil', sensitivity: 1.3, smoothing: 0.13, target: 0.8, sway: 0.012, wall: '#D5D5CA', floor: '#7D8581', light: '#FFF0D2' },
  { id: 'plane', name: 'Baño de avión', threshold: 960, difficulty: 'Experto', sensitivity: 1.35, smoothing: 0.12, target: 0.74, sway: 0.02, wall: '#C3CFD1', floor: '#657377', light: '#E8F7FF' },
  { id: 'train', name: 'Baño de tren', threshold: 1350, difficulty: 'Extremo', sensitivity: 1.4, smoothing: 0.11, target: 0.68, sway: 0.026, wall: '#B9C1BA', floor: '#52665E', light: '#F4F5DB' },
  { id: 'surreal', name: 'Baño surrealista', threshold: 1800, difficulty: 'Caótico', sensitivity: 1.45, smoothing: 0.1, target: 0.62, sway: 0.032, wall: '#B2C4A8', floor: '#746A80', light: '#E6FFD2' },
] as const;

export type Progress = { total: number; record: number };
const key = 'piss-control-progress-v1';

export function levelForScore(total: number) {
  let index = 0;
  for (let candidate = 1; candidate < levels.length; candidate++) {
    if (total >= levels[candidate].threshold) index = candidate;
  }
  return index;
}

export async function loadProgress(): Promise<Progress> {
  const stored = await AsyncStorage.getItem(key);
  if (!stored) return { total: 0, record: 0 };
  let value: unknown;
  try {
    value = JSON.parse(stored);
  } catch {
    return { total: 0, record: 0 };
  }
  if (!value || typeof value !== 'object') return { total: 0, record: 0 };
  const { total, record } = value as Partial<Progress>;
  if (
    typeof total !== 'number' ||
    typeof record !== 'number' ||
    !Number.isFinite(total) ||
    !Number.isFinite(record) ||
    total < 0 ||
    record < 0
  ) {
    return { total: 0, record: 0 };
  }
  return { total, record };
}

export function saveProgress(progress: Progress) {
  return AsyncStorage.setItem(key, JSON.stringify(progress));
}