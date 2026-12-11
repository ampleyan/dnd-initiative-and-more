import React from 'react';
import { Combatant, Encounter, LogEntry, MonsterTemplate, Player, Sound, Spell, type CombatantUpdateOptions } from '../types';
import { EditCombatantModal } from './EditCombatantModal';
import { StatusManagerModal } from './StatusManagerModal';
import { InitiativeModal } from './InitiativeModal';
import { HpPad } from './HpPad';
import { sortWithCompanions } from '../lib/combatantUtils';
import { SaveEncounterModal } from './SaveEncounterModal';
import { EditMonsterModal } from './EditMonsterModal';

interface ModalsContainerProps {
  isEditModalOpen: boolean;
  setIsEditModalOpen: (open: boolean) => void;
  editingCombatant: Combatant | undefined;
  editingCombatantDisplayName?: string;
  handleUpdateCombatant: (updated: Combatant, options?: CombatantUpdateOptions) => void;
  handleDeleteCombatant: (id: string) => void;

  isStatusModalOpen: boolean;
  setIsStatusModalOpen: (open: boolean) => void;

  isInitiativeModalOpen: boolean;
  setIsInitiativeModalOpen: (open: boolean) => void;
  combatants: Combatant[];
  handleFinishInitiative: (updatedCombatants: Combatant[]) => void;
  players?: Player[];
  handleAddPlayerToEncounter?: (player: Player) => void;

  isQuickActionModalOpen: boolean;
  setIsQuickActionModalOpen: (open: boolean) => void;
  quickActionCombatantId?: string | null;
  quickActionMode?: 'damage' | 'heal' | 'tempHp' | null;
  triggerConCheck?: (combatantId: string, dc: number) => void;
  displayNames?: Map<string, string>;
  activeCombatantId?: string;
  addLogEntry?: (entry: Omit<LogEntry, 'id' | 'round' | 'timestamp'>) => void;

  isSaveEncounterModalOpen: boolean;
  setIsSaveEncounterModalOpen: (open: boolean) => void;
  handleSaveEncounter: (name: string, overrideCombatants?: Combatant[], backgroundImage?: string, youtubeUrl?: string, folder?: string, difficulty?: string, backgroundOpacity?: number, panelOpacity?: number, soundIds?: string[], animationLevel?: import('../types').AnimationLevel, huePreset?: string) => void;
  isSaving?: boolean;
  encounterName: string;
  currentEncounterId: string | null;
  savedEncounters: Encounter[];
  sounds?: Sound[];

  isMonsterEditModalOpen: boolean;
  setIsMonsterEditModalOpen: (open: boolean) => void;
  editingMonster: MonsterTemplate | undefined;
  handleUpdateMonster: (updated: MonsterTemplate) => void;
  spells?: Spell[];
}

export const ModalsContainer: React.FC<ModalsContainerProps> = ({
  isEditModalOpen,
  setIsEditModalOpen,
  editingCombatant,
  editingCombatantDisplayName,
  handleUpdateCombatant,
  handleDeleteCombatant,

  isStatusModalOpen,
  setIsStatusModalOpen,

  isInitiativeModalOpen,
  setIsInitiativeModalOpen,
  combatants,
  handleFinishInitiative,
  players,
  handleAddPlayerToEncounter,

  isQuickActionModalOpen,
  setIsQuickActionModalOpen,
  quickActionCombatantId,
  quickActionMode,
  triggerConCheck,
  displayNames,
  activeCombatantId,
  addLogEntry,

  isSaveEncounterModalOpen,
  setIsSaveEncounterModalOpen,
  handleSaveEncounter,
  isSaving,
  encounterName,
  currentEncounterId,
  savedEncounters,
  sounds = [],

  isMonsterEditModalOpen,
  setIsMonsterEditModalOpen,
  editingMonster,
  handleUpdateMonster,
  spells,
}) => {
  return (
    <>
      <EditCombatantModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        combatant={editingCombatant || null}
        displayName={editingCombatantDisplayName}
        onSave={handleUpdateCombatant}
        onDelete={handleDeleteCombatant}
        existingWaveIds={Array.from(new Set(combatants.filter(c => c.type === 'monster' && c.waveId).map(c => c.waveId!)))}
      />
      <StatusManagerModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        combatant={editingCombatant || null}
        onUpdate={handleUpdateCombatant}
        spells={spells}
        onBreakConcentration={(actor) => {
          if (!actor.concentrationTargets) return;
          for (const [targetId, appliedConditions] of Object.entries(actor.concentrationTargets)) {
            const target = combatants.find(c => c.id === targetId);
            if (!target || appliedConditions.length === 0) continue;
            handleUpdateCombatant({ ...target, conditions: target.conditions.filter(c => !appliedConditions.includes(c)) });
          }
        }}
      />
      <InitiativeModal
        isOpen={isInitiativeModalOpen}
        onClose={() => setIsInitiativeModalOpen(false)}
        combatants={combatants}
        onFinish={handleFinishInitiative}
        players={players}
        onAddPlayer={handleAddPlayerToEncounter}
      />
      <HpPad
        isOpen={isQuickActionModalOpen}
        onClose={() => setIsQuickActionModalOpen(false)}
        combatants={sortWithCompanions(combatants)}
        displayNames={displayNames}
        initialTargetIds={quickActionCombatantId && combatants.some(c => c.id === quickActionCombatantId) ? [quickActionCombatantId] : []}
        initialMode={quickActionMode === 'tempHp' ? 'temp' : quickActionMode ?? 'damage'}
        activeCombatantId={activeCombatantId}
        onUpdate={handleUpdateCombatant}
        onConcentrationCheck={(id, dc) => triggerConCheck?.(id, dc)}
        addLogEntry={addLogEntry}
      />
      <SaveEncounterModal
        isOpen={isSaveEncounterModalOpen}
        onClose={() => setIsSaveEncounterModalOpen(false)}
        onSave={(name, folder, bg, yt, soundIds, huePreset) => handleSaveEncounter(name, undefined, bg, yt, folder, undefined, undefined, undefined, soundIds, undefined, huePreset)}
        isSaving={isSaving}
        initialName={encounterName}
        initialFolder={savedEncounters.find(e => e.id === currentEncounterId)?.folder ?? ''}
        initialBackgroundImage={savedEncounters.find(e => e.id === currentEncounterId)?.backgroundImage ?? ''}
        initialYoutubeUrl={savedEncounters.find(e => e.id === currentEncounterId)?.youtubeUrl ?? ''}
        initialSoundIds={savedEncounters.find(e => e.id === currentEncounterId)?.soundIds ?? []}
        initialHuePreset={savedEncounters.find(e => e.id === currentEncounterId)?.huePreset}
        existingFolders={savedEncounters.map(e => e.folder ?? '').filter(Boolean)}
        sounds={sounds}
        title={currentEncounterId ? "Save Encounter" : "New Encounter"}
      />
      <EditMonsterModal
        isOpen={isMonsterEditModalOpen}
        onClose={() => setIsMonsterEditModalOpen(false)}
        monster={editingMonster || null}
        onSave={handleUpdateMonster}
        spellLibrary={spells}
      />
    </>
  );
};
