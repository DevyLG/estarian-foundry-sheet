import React, { useState } from 'react';
import { X, Zap } from 'lucide-react';
import type { AbilityKey, RecoveryType, SpellItem } from '../types/character.ts';

interface SpellEditorModalProps {
  initialSpell: SpellItem | null;
  onSave: (spell: SpellItem) => void;
  onClose: () => void;
}

const EMPTY_SPELL = (): SpellItem => ({
  id: `sp_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  name: '',
  gadgetName: '',
  level: 1,
  school: 'Evocation',
  castingTime: '1 Action',
  range: '60 ft.',
  components: 'V, S',
  material: '',
  duration: 'Instantaneous',
  concentration: false,
  ritual: false,
  prepared: true,
  sourceTag: 'Artificer',
  preparationMode: 'prepared',
  attackType: 'util',
  saveAbility: '',
  rollFormula: '',
  damageType: '',
  description: '',
});

export const SpellEditorModal: React.FC<SpellEditorModalProps> = ({
  initialSpell,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<SpellItem>(() =>
    initialSpell ? structuredClone(initialSpell) : EMPTY_SPELL(),
  );
  const [hasUses, setHasUses] = useState(() => Boolean(initialSpell?.uses && initialSpell.uses.max > 0));

  const patch = (p: Partial<SpellItem>) => setDraft((d) => ({ ...d, ...p }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    onSave({
      ...draft,
      name: draft.name.trim(),
      uses: hasUses ? draft.uses : undefined,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>
            <Zap size={17} /> {initialSpell ? `Edit Spell — ${initialSpell.name}` : 'Create Custom Spell / Gadget'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid-2">
            <label className="field-label">
              Official Spell Name *
              <input
                className="input"
                required
                placeholder="e.g., Cure Wounds"
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label className="field-label">
              &ldquo;No Magic, All Tools&rdquo; Gadget Alias
              <input
                className="input"
                placeholder="e.g., Cauterizing Suture Gel"
                value={draft.gadgetName || ''}
                onChange={(e) => patch({ gadgetName: e.target.value })}
              />
            </label>
          </div>

          <div className="form-grid-4">
            <label className="field-label">
              Level (0 = Cantrip)
              <input
                type="number"
                min={0}
                max={9}
                className="input"
                value={draft.level}
                onChange={(e) => patch({ level: Math.min(9, Math.max(0, parseInt(e.target.value, 10) || 0)) })}
              />
            </label>
            <label className="field-label">
              School
              <select className="select" value={draft.school} onChange={(e) => patch({ school: e.target.value })}>
                {['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'].map(
                  (sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="field-label">
              Prep Mode
              <select
                className="select"
                value={draft.preparationMode}
                onChange={(e) =>
                  patch({
                    preparationMode: e.target.value as SpellItem['preparationMode'],
                    alwaysPrepared: e.target.value === 'always' || e.target.value === 'innate' || e.target.value === 'item',
                  })
                }
              >
                <option value="prepared">Prepared (Artificer)</option>
                <option value="always">Always Prepared (Subclass)</option>
                <option value="atwill">Cantrip / At Will</option>
                <option value="innate">Innate (Lineage 1/LR)</option>
                <option value="item">Item / Gadget Charges</option>
              </select>
            </label>
            <label className="field-label">
              Source Tag
              <input
                className="input"
                value={draft.sourceTag}
                onChange={(e) => patch({ sourceTag: e.target.value })}
              />
            </label>
          </div>

          <div className="form-grid-4">
            <label className="field-label">
              Casting Time
              <input className="input" value={draft.castingTime} onChange={(e) => patch({ castingTime: e.target.value })} />
            </label>
            <label className="field-label">
              Range
              <input className="input" value={draft.range} onChange={(e) => patch({ range: e.target.value })} />
            </label>
            <label className="field-label">
              Components
              <input className="input" value={draft.components} onChange={(e) => patch({ components: e.target.value })} />
            </label>
            <label className="field-label">
              Duration
              <input className="input" value={draft.duration} onChange={(e) => patch({ duration: e.target.value })} />
            </label>
          </div>

          <div className="form-grid-4">
            <label className="field-label">
              Roll Type
              <select
                className="select"
                value={draft.attackType}
                onChange={(e) => patch({ attackType: e.target.value as SpellItem['attackType'] })}
              >
                <option value="util">Utility / Effect</option>
                <option value="rsak">Ranged Spell Attack</option>
                <option value="msak">Melee Spell Attack</option>
                <option value="save">Saving Throw</option>
                <option value="heal">Healing Roll</option>
              </select>
            </label>
            <label className="field-label">
              Save Ability
              <select
                className="select"
                value={draft.saveAbility || ''}
                onChange={(e) => patch({ saveAbility: e.target.value as AbilityKey | '' })}
              >
                <option value="">None</option>
                <option value="str">STR</option>
                <option value="dex">DEX</option>
                <option value="con">CON</option>
                <option value="int">INT</option>
                <option value="wis">WIS</option>
                <option value="cha">CHA</option>
              </select>
            </label>
            <label className="field-label">
              Dice Formula (@mod)
              <input
                className="input"
                placeholder="e.g., 2d8 + @mod"
                value={draft.rollFormula || ''}
                onChange={(e) => patch({ rollFormula: e.target.value })}
              />
            </label>
            <label className="field-label">
              Damage / Heal Type
              <input
                className="input"
                placeholder="e.g., Fire, Healing"
                value={draft.damageType || ''}
                onChange={(e) => patch({ damageType: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={draft.concentration} onChange={(e) => patch({ concentration: e.target.checked })} />
              Concentration
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={draft.ritual} onChange={(e) => patch({ ritual: e.target.checked })} />
              Ritual
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input
                type="checkbox"
                checked={hasUses}
                onChange={(e) => {
                  setHasUses(e.target.checked);
                  if (e.target.checked && !draft.uses) {
                    patch({ uses: { value: 1, max: 1, recovery: 'lr' } });
                  }
                }}
              />
              Limited Free / Item Uses
            </label>
          </div>

          {hasUses && draft.uses && (
            <div className="form-grid-3">
              <label className="field-label">
                Current Uses
                <input
                  type="number"
                  min={0}
                  className="input"
                  value={draft.uses.value}
                  onChange={(e) => patch({ uses: { ...draft.uses!, value: parseInt(e.target.value, 10) || 0 } })}
                />
              </label>
              <label className="field-label">
                Max Uses
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={draft.uses.max}
                  onChange={(e) => patch({ uses: { ...draft.uses!, max: Math.max(1, parseInt(e.target.value, 10) || 1) } })}
                />
              </label>
              <label className="field-label">
                Recovery
                <select
                  className="select"
                  value={draft.uses.recovery}
                  onChange={(e) => patch({ uses: { ...draft.uses!, recovery: e.target.value as RecoveryType } })}
                >
                  <option value="lr">Long Rest</option>
                  <option value="sr">Short Rest</option>
                  <option value="dawn">At Dawn</option>
                  <option value="manual">Manual</option>
                </select>
              </label>
            </div>
          )}

          <label className="field-label">
            Material / Physical Mechanism
            <input
              className="input"
              placeholder="e.g., Pressurized bio-foam + thermal seal from The Gauntlet"
              value={draft.material || ''}
              onChange={(e) => patch({ material: e.target.value })}
            />
          </label>

          <label className="field-label">
            Description
            <textarea
              className="textarea"
              style={{ minHeight: 96 }}
              value={draft.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold">
            Save Spell / Gadget
          </button>
        </div>
      </form>
    </div>
  );
};
