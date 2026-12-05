export function formatConditionDuration(rounds: number): string {
  if (rounds < 10) return `${rounds} ${rounds === 1 ? 'round' : 'rounds'}`;
  const seconds = rounds * 6;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [
    hours > 0 && `${hours}h`,
    minutes > 0 && `${minutes}m`,
    seconds % 60 > 0 && `${seconds % 60}s`,
  ].filter(Boolean).join(' ');
}
