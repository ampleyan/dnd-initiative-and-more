import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { LogEntry } from '../types';
import { uuid } from '../lib/utils';

export interface UseCombatLogReturn {
  combatLog: LogEntry[];
  setCombatLog: React.Dispatch<React.SetStateAction<LogEntry[]>>;
  addLogEntry: (entry: Omit<LogEntry, 'id' | 'round'>) => void;
  combatLogRef: React.MutableRefObject<LogEntry[]>;
  addLogEntryRef: React.MutableRefObject<((entry: Omit<LogEntry, 'id' | 'round'>) => void) | null>;
}

/**
 * Keep the full log for summary statistics and show the latest 200 entries.
 * Exposes stable refs so functions captured in closures (e.g. animation
 * callbacks) can always access the latest addLogEntry without stale refs.
 */
export function useCombatLog(currentRound: number): UseCombatLogReturn {
  const [entries, setCombatLog] = useState<LogEntry[]>([]);
  const combatLog = useMemo(() => entries.slice(0, 200), [entries]);

  const combatLogRef = useRef<LogEntry[]>([]);
  const addLogEntryRef = useRef<((entry: Omit<LogEntry, 'id' | 'round'>) => void) | null>(null);

  const addLogEntry = useCallback((entry: Omit<LogEntry, 'id' | 'round'>) => {
    setCombatLog(prev => [
      { ...entry, id: `log-${uuid()}`, round: currentRound },
      ...prev,
    ]);
  }, [currentRound]);

  useEffect(() => { combatLogRef.current = entries; }, [entries]);
  useEffect(() => { addLogEntryRef.current = addLogEntry; }, [addLogEntry]);

  return { combatLog, setCombatLog, addLogEntry, combatLogRef, addLogEntryRef };
}
