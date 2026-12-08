import type { Impact } from './streamPhysics';

export type GameStats = { impacts: number; inside: number; outside: number; dirt: number; stabilityTotal: number; qualityTotal: number };

export function newGameStats(): GameStats {
  return { impacts: 0, inside: 0, outside: 0, dirt: 0, stabilityTotal: 0, qualityTotal: 0 };
}

export function recordImpact(stats: GameStats, impact: Impact, stability: number) {
  stats.impacts += 1;
  stats.stabilityTotal += Math.max(0, Math.min(100, stability));
  if (impact.surface === 'water') {
    stats.inside += 1;
    stats.qualityTotal += impact.targetQuality;
  }
  else {
    stats.outside += 1;
    stats.dirt += impact.intensity * (impact.surface === 'floor' || impact.surface === 'base' ? 1.5 : 1);
  }
}

export function calculateResult(stats: GameStats, seconds: number, power: number) {
  const accuracy = stats.impacts ? stats.inside / stats.impacts : 0;
  const cleanliness = Math.max(0, 100 - stats.dirt * 4);
  const stability = stats.impacts ? stats.stabilityTotal / stats.impacts : 0;
  const powerFactor = Math.max(0.2, 1 - Math.abs(power - 62) / 100);
  const durationFactor = Math.max(0, Math.min(1, seconds / 5));
  const targetQuality = stats.inside ? stats.qualityTotal / stats.inside : 0;
  const score = Math.round(100 * accuracy * targetQuality * (0.7 + cleanliness / 100 * 0.3) * (0.85 + stability / 100 * 0.15) * powerFactor * durationFactor);
  const evaluation = score >= 90 ? 'PERFECT AIM' : score >= 75 ? 'NICE SHOT' : score >= 55 ? 'NOT BAD' : score >= 30 ? 'CLOSE CALL' : 'TOTAL DISASTER';
  return { score, evaluation, accuracy: Math.round(accuracy * 100), cleanliness: Math.round(cleanliness), stability: Math.round(stability), inside: stats.inside, outside: stats.outside, seconds: Math.min(5, seconds) };
}