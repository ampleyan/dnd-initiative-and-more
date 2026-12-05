import type { EncounterStats } from '../src/types.ts';

interface RoundClock {
  startedAt: number;
  durations: Record<number, number>;
  complete: boolean;
}

interface StoredEncounter {
  combatTiming: string | null;
  isEncounterActive: number;
  currentRound: number;
}

export function updateEncounterTiming(
  existing: StoredEncounter,
  active: boolean,
  round: number,
  stats: EncounterStats | null,
) {
  const savedClock: RoundClock | null = existing.combatTiming ? JSON.parse(existing.combatTiming) : null;
  if (!active && !existing.isEncounterActive) return { clock: null, stats };

  const now = Date.now();
  const clock: RoundClock = savedClock ?? {
    startedAt: now,
    durations: {},
    complete: !existing.isEncounterActive,
  };
  if (savedClock && (!active || existing.currentRound !== round)) {
    const previous = existing.currentRound;
    if (Number.isInteger(previous) && previous > 0) {
      clock.durations[previous] = (clock.durations[previous] ?? 0) + Math.max(0, now - clock.startedAt);
    }
    clock.startedAt = now;
  }
  if (active) return { clock, stats };
  if (!stats) return { clock: null, stats };

  const recordedRounds = Object.keys(clock.durations).map(Number);
  const lastRecorded = Math.max(0, ...recordedRounds);
  const totalRounds = Math.max(stats.totalRounds ?? 1, existing.currentRound, lastRecorded);
  return {
    clock: null,
    stats: {
      ...stats,
      totalRounds,
      roundDurations: Array.from({ length: Math.min(lastRecorded, 10_000) }, (_, index) => clock.durations[index + 1] ?? null),
      roundTimingComplete: clock.complete,
    },
  };
}
