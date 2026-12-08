export type MotionSample = { beta: number; gamma: number };
export type AimState = { x: number; y: number };

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const deadZone = (n: number, threshold = 0.035) => Math.abs(n) < threshold ? 0 : n;

export function normalizeAim(
  current: MotionSample,
  neutral: MotionSample,
  previous: AimState,
  sensitivity = 1.15,
  smoothing = 0.16,
): AimState {
  const maxTilt = 22;
  const rawX = deadZone(((current.gamma - neutral.gamma) * sensitivity) / maxTilt);
  const rawY = deadZone(((current.beta - neutral.beta) * sensitivity) / maxTilt);
  const target = { x: clamp(rawX, -1, 1), y: clamp(rawY, -1, 1) };
  return {
    x: previous.x + (target.x - previous.x) * smoothing,
    y: previous.y + (target.y - previous.y) * smoothing,
  };
}
