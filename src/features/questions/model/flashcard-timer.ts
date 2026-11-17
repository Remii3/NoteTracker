export function parseTimerSeconds(value: string): number | null {
  const seconds = Number(value);
  return value.trim() &&
    Number.isFinite(seconds) &&
    seconds > 0 &&
    seconds <= 86400
    ? seconds
    : null;
}
