import { useState } from 'react';
import { api } from '../api/client';

export function MonsterTraitRepair() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const repair = async () => {
    setRunning(true);
    setResult(null);
    try {
      const { updated } = await api.monsters.repairTraits();
      setResult(updated > 0
        ? `Repaired traits for ${updated} ${updated === 1 ? 'monster' : 'monsters'}. Reload to refresh the library.`
        : 'No monster traits needed repair.');
    } catch {
      setResult('Monster traits could not be repaired. Try again.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-outline-variant/20 p-4">
      <p className="text-sm text-on-surface-variant">Fill in missing traits on existing library monsters.</p>
      <button type="button" disabled={running} onClick={repair}
        className="min-h-11 rounded-lg bg-primary/10 px-3 text-sm font-semibold text-primary hover:bg-primary/20 disabled:opacity-50">
        {running ? 'Repairing traits…' : 'Repair monster traits'}
      </button>
      {result && <p role="status" className="text-sm text-on-surface-variant">{result}</p>}
    </div>
  );
}
