import React, { useState } from 'react';
import { Package, Plus, Trash2, X } from 'lucide-react';
import type {
  AbilityKey,
  ArmorSpec,
  InventoryItem,
  ItemActionProfile,
  ItemCategory,
  ItemRarity,
  RecoveryType,
} from '../types/character.ts';

interface ItemEditorModalProps {
  initialItem: InventoryItem | null;
  onSave: (item: InventoryItem) => void;
  onClose: () => void;
}

const EMPTY_ITEM = (): InventoryItem => ({
  id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  name: '',
  type: 'weapon',
  rarity: 'uncommon',
  isMagic: true,
  quantity: 1,
  weight: 1,
  valueGp: 0,
  equipped: true,
  requiresAttunement: false,
  attuned: false,
  properties: [],
  actions: [],
  description: '',
  source: 'Custom',
});

export const ItemEditorModal: React.FC<ItemEditorModalProps> = ({
  initialItem,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<InventoryItem>(() =>
    initialItem ? structuredClone(initialItem) : EMPTY_ITEM(),
  );
  const [propsText, setPropsText] = useState(() => (initialItem?.properties || []).join(', '));
  const [hasArmor, setHasArmor] = useState(() => Boolean(initialItem?.armor));
  const [hasCharges, setHasCharges] = useState(() => Boolean(initialItem?.charges && initialItem.charges.max > 0));

  const patch = (p: Partial<InventoryItem>) => setDraft((d) => ({ ...d, ...p }));

  const toggleArmor = (checked: boolean) => {
    setHasArmor(checked);
    if (checked && !draft.armor) {
      patch({ armor: { kind: 'shield', base: 2, dexCap: null, bonus: 0, stealthDisadvantage: false } });
    } else if (!checked) {
      patch({ armor: undefined });
    }
  };

  const toggleCharges = (checked: boolean) => {
    setHasCharges(checked);
    if (checked && !draft.charges) {
      patch({ charges: { value: 3, max: 3, label: 'Charges', recovery: 'lr' } });
    } else if (!checked) {
      patch({ charges: undefined });
    }
  };

  const addAction = () => {
    const newAct: ItemActionProfile = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: draft.name ? `${draft.name} Attack` : 'Primary Attack',
      activation: '1 Action',
      attackAbility: 'int',
      attackBonus: 0,
      saveAbility: '',
      damageFormula: '1d8 + @mod',
      damageType: 'Piercing',
      range: '5 ft.',
      chargeCost: 0,
      notes: '',
    };
    patch({ actions: [...draft.actions, newAct] });
  };

  const updateAction = (id: string, p: Partial<ItemActionProfile>) => {
    patch({
      actions: draft.actions.map((a) => (a.id === id ? { ...a, ...p } : a)),
    });
  };

  const removeAction = (id: string) => {
    patch({ actions: draft.actions.filter((a) => a.id !== id) });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    onSave({
      ...draft,
      name: draft.name.trim(),
      properties: propsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      armor: hasArmor ? draft.armor : undefined,
      charges: hasCharges ? draft.charges : undefined,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>
            <Package size={17} /> {initialItem ? `Edit Item — ${initialItem.name}` : 'Create Custom Item / Gadget'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid-3">
            <label className="field-label" style={{ gridColumn: 'span 2' }}>
              Item Name *
              <input
                className="input"
                required
                placeholder="e.g., Crimsonite Grapple Launcher"
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label className="field-label">
              Category
              <select
                className="select"
                value={draft.type}
                onChange={(e) => patch({ type: e.target.value as ItemCategory })}
              >
                <option value="weapon">Weapon</option>
                <option value="equipment">Equipment / Armor / Gadget</option>
                <option value="tool">Tool</option>
                <option value="container">Container</option>
                <option value="consumable">Consumable</option>
                <option value="loot">Loot / Gear</option>
              </select>
            </label>
          </div>

          <div className="form-grid-4">
            <label className="field-label">
              Rarity
              <select
                className="select"
                value={draft.rarity}
                onChange={(e) => patch({ rarity: e.target.value as ItemRarity })}
              >
                <option value="common">Common</option>
                <option value="uncommon">Uncommon</option>
                <option value="rare">Rare</option>
                <option value="very rare">Very Rare</option>
                <option value="legendary">Legendary</option>
                <option value="artifact">Artifact</option>
              </select>
            </label>
            <label className="field-label">
              Weight (lb.)
              <input
                type="number"
                step="0.1"
                min={0}
                className="input"
                value={draft.weight}
                onChange={(e) => patch({ weight: parseFloat(e.target.value) || 0 })}
              />
            </label>
            <label className="field-label">
              Quantity
              <input
                type="number"
                min={1}
                className="input"
                value={draft.quantity}
                onChange={(e) => patch({ quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
              />
            </label>
            <label className="field-label">
              Value (GP)
              <input
                type="number"
                step="0.1"
                min={0}
                className="input"
                value={draft.valueGp}
                onChange={(e) => patch({ valueGp: parseFloat(e.target.value) || 0 })}
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={draft.isMagic} onChange={(e) => patch({ isMagic: e.target.checked })} />
              Magic / Crimsonite Item
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={draft.equipped} onChange={(e) => patch({ equipped: e.target.checked })} />
              Equipped
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input
                type="checkbox"
                checked={draft.requiresAttunement}
                onChange={(e) => patch({ requiresAttunement: e.target.checked, attuned: e.target.checked ? draft.attuned : false })}
              />
              Requires Attunement
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input
                type="checkbox"
                checked={Boolean(draft.isWeightlessContainer)}
                onChange={(e) =>
                  patch({
                    isWeightlessContainer: e.target.checked,
                    type: e.target.checked ? 'container' : draft.type,
                    containerCapacityLb: e.target.checked ? draft.containerCapacityLb || 500 : undefined,
                  })
                }
              />
              Weightless Container (like Bag of Holding)
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={hasArmor} onChange={(e) => toggleArmor(e.target.checked)} />
              Grants Armor / AC Bonus
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <input type="checkbox" checked={hasCharges} onChange={(e) => toggleCharges(e.target.checked)} />
              Has Charges / Ammo Drum
            </label>
          </div>

          <label className="field-label">
            Properties / Tags (comma-separated)
            <input
              className="input"
              placeholder="e.g., Finesse, Versatile, Spellcasting Focus, Pneumatic"
              value={propsText}
              onChange={(e) => setPropsText(e.target.value)}
            />
          </label>

          {/* Optional Armor Config */}
          {hasArmor && draft.armor && (
            <div style={{ padding: 10, borderRadius: 7, background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div className="card-title" style={{ marginBottom: 8 }}>
                Armor / Shield AC Configuration
              </div>
              <div className="form-grid-4">
                <label className="field-label">
                  Kind
                  <select
                    className="select"
                    value={draft.armor.kind}
                    onChange={(e) => {
                      const kind = e.target.value as ArmorSpec['kind'];
                      patch({
                        armor: {
                          ...draft.armor!,
                          kind,
                          dexCap: kind === 'medium' ? 2 : kind === 'heavy' ? 0 : null,
                          base: kind === 'shield' ? 2 : kind === 'bonus' ? 0 : draft.armor!.base || 12,
                        },
                      });
                    }}
                  >
                    <option value="light">Light Armor</option>
                    <option value="medium">Medium Armor (DEX max 2)</option>
                    <option value="heavy">Heavy Armor (No DEX)</option>
                    <option value="shield">Shield (+2 base)</option>
                    <option value="bonus">Flat AC Bonus Item</option>
                  </select>
                </label>
                <label className="field-label">
                  Base AC
                  <input
                    type="number"
                    className="input"
                    value={draft.armor.base}
                    onChange={(e) => patch({ armor: { ...draft.armor!, base: parseInt(e.target.value, 10) || 0 } })}
                  />
                </label>
                <label className="field-label">
                  Magic AC Bonus
                  <input
                    type="number"
                    className="input"
                    value={draft.armor.bonus}
                    onChange={(e) => patch({ armor: { ...draft.armor!, bonus: parseInt(e.target.value, 10) || 0 } })}
                  />
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, alignSelf: 'end', paddingBottom: 6, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.armor.stealthDisadvantage)}
                    onChange={(e) =>
                      patch({ armor: { ...draft.armor!, stealthDisadvantage: e.target.checked } })
                    }
                  />
                  Stealth Disadv.
                </label>
              </div>
            </div>
          )}

          {/* Optional Charges Config */}
          {hasCharges && draft.charges && (
            <div style={{ padding: 10, borderRadius: 7, background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
              <div className="card-title" style={{ marginBottom: 8 }}>
                Charges / Ammo Tracker
              </div>
              <div className="form-grid-4">
                <label className="field-label">
                  Label
                  <input
                    className="input"
                    value={draft.charges.label}
                    onChange={(e) => patch({ charges: { ...draft.charges!, label: e.target.value } })}
                  />
                </label>
                <label className="field-label">
                  Current
                  <input
                    type="number"
                    min={0}
                    className="input"
                    value={draft.charges.value}
                    onChange={(e) =>
                      patch({ charges: { ...draft.charges!, value: Math.max(0, parseInt(e.target.value, 10) || 0) } })
                    }
                  />
                </label>
                <label className="field-label">
                  Maximum
                  <input
                    type="number"
                    min={1}
                    className="input"
                    value={draft.charges.max}
                    onChange={(e) =>
                      patch({ charges: { ...draft.charges!, max: Math.max(1, parseInt(e.target.value, 10) || 1) } })
                    }
                  />
                </label>
                <label className="field-label">
                  Recovery
                  <select
                    className="select"
                    value={draft.charges.recovery}
                    onChange={(e) => patch({ charges: { ...draft.charges!, recovery: e.target.value as RecoveryType } })}
                  >
                    <option value="lr">Long Rest</option>
                    <option value="sr">Short Rest</option>
                    <option value="dawn">At Dawn</option>
                    <option value="manual">Manual</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Action / Attack Modes */}
          <div style={{ padding: 10, borderRadius: 7, background: 'var(--bg-card)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="card-title">Attack / Gadget Action Modes ({draft.actions.length})</span>
              <button type="button" className="btn btn-sm btn-gold" onClick={addAction}>
                <Plus size={12} /> Add Attack / Mode
              </button>
            </div>
            {draft.actions.map((act) => (
              <div
                key={act.id}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div className="form-grid-4">
                  <label className="field-label" style={{ gridColumn: 'span 2' }}>
                    Action Name
                    <input
                      className="input"
                      value={act.name}
                      onChange={(e) => updateAction(act.id, { name: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Activation
                    <input
                      className="input"
                      value={act.activation}
                      onChange={(e) => updateAction(act.id, { activation: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Attack Ability
                    <select
                      className="select"
                      value={act.attackAbility || 'none'}
                      onChange={(e) =>
                        updateAction(act.id, { attackAbility: e.target.value as ItemActionProfile['attackAbility'] })
                      }
                    >
                      <option value="int">INT (Battle Ready)</option>
                      <option value="spell">Spell Attack</option>
                      <option value="str">STR</option>
                      <option value="dex">DEX</option>
                      <option value="none">No Attack Roll</option>
                    </select>
                  </label>
                </div>

                <div className="form-grid-4">
                  <label className="field-label">
                    Damage Formula (@mod)
                    <input
                      className="input"
                      placeholder="e.g., 1d8 + @mod"
                      value={act.damageFormula || ''}
                      onChange={(e) => updateAction(act.id, { damageFormula: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Damage Type
                    <input
                      className="input"
                      placeholder="e.g., Piercing, Fire"
                      value={act.damageType || ''}
                      onChange={(e) => updateAction(act.id, { damageType: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Save Ability (opt.)
                    <select
                      className="select"
                      value={act.saveAbility || ''}
                      onChange={(e) => updateAction(act.id, { saveAbility: e.target.value as AbilityKey | '' })}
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
                    Range
                    <input
                      className="input"
                      placeholder="5 ft. / 120 ft."
                      value={act.range || ''}
                      onChange={(e) => updateAction(act.id, { range: e.target.value })}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
                  <label className="field-label" style={{ flex: 1 }}>
                    Notes
                    <input
                      className="input"
                      value={act.notes || ''}
                      onChange={(e) => updateAction(act.id, { notes: e.target.value })}
                    />
                  </label>
                  <label className="field-label" style={{ width: 90 }}>
                    Charge Cost
                    <input
                      type="number"
                      min={0}
                      className="input"
                      value={act.chargeCost || 0}
                      onChange={(e) => updateAction(act.id, { chargeCost: parseInt(e.target.value, 10) || 0 })}
                    />
                  </label>
                  <button type="button" className="btn btn-sm btn-crimson" onClick={() => removeAction(act.id)}>
                    <Trash2 size={12} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          <label className="field-label">
            Full Description
            <textarea
              className="textarea"
              style={{ minHeight: 96 }}
              placeholder="Describe how this item or Crimsonite apparatus works..."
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
            Save Item
          </button>
        </div>
      </form>
    </div>
  );
};
