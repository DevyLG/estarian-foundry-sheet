import React, { useState } from 'react';
import { Activity, Plus, Shield, Sparkles, Trash2 } from 'lucide-react';
import type { ActiveEffect, CharacterSheet } from '../types/character.ts';
import { DND_CONDITIONS } from '../engine/calculations.ts';

interface EffectsTabProps {
  char: CharacterSheet;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
}

export const EffectsTab: React.FC<EffectsTabProps> = ({ char, onChange }) => {
  const [newName, setNewName] = useState('');
  const [newAc, setNewAc] = useState('0');
  const [newSave, setNewSave] = useState('0');
  const [newAtk, setNewAtk] = useState('0');
  const [newSpeed, setNewSpeed] = useState('0');
  const [newDesc, setNewDesc] = useState('');

  const toggleCondition = (cond: string) => {
    onChange((c) => {
      const has = c.conditions.includes(cond);
      return {
        ...c,
        conditions: has ? c.conditions.filter((x) => x !== cond) : [...c.conditions, cond],
      };
    });
  };

  const addEffect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const eff: ActiveEffect = {
      id: `eff_${Date.now()}`,
      name: newName.trim(),
      enabled: true,
      source: 'Custom Effect',
      acBonus: parseInt(newAc, 10) || 0,
      saveBonus: parseInt(newSave, 10) || 0,
      attackBonus: parseInt(newAtk, 10) || 0,
      speedBonus: parseInt(newSpeed, 10) || 0,
      description: newDesc.trim() || 'Custom active effect.',
    };
    onChange((c) => ({ ...c, effects: [...c.effects, eff] }));
    setNewName('');
    setNewAc('0');
    setNewSave('0');
    setNewAtk('0');
    setNewSpeed('0');
    setNewDesc('');
  };

  return (
    <>
      {/* Concentration & Active Buffs */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sparkles size={15} /> Active Effects &amp; Combat Modifiers
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11.5, color: 'var(--sapphire)', fontWeight: 700 }}>
              Concentrating On:
            </span>
            <input
              className="input"
              style={{ width: 190, padding: '3px 8px', fontSize: 12 }}
              placeholder="None (e.g., Shining Smite, Web)"
              value={char.concentratingOn}
              onChange={(e) => onChange((c) => ({ ...c, concentratingOn: e.target.value }))}
            />
            {char.concentratingOn && (
              <button
                type="button"
                className="btn btn-sm btn-crimson"
                onClick={() => onChange((c) => ({ ...c, concentratingOn: '' }))}
              >
                Drop
              </button>
            )}
          </div>
        </div>

        <div className="entity-list">
          {char.effects.map((eff) => (
            <div key={eff.id} className={`entity-card ${eff.enabled ? 'active-highlight' : ''}`}>
              <div className="entity-row">
                <div className="entity-main">
                  <div className="entity-title">
                    <Shield size={14} style={{ color: eff.enabled ? 'var(--emerald)' : 'var(--text-dim)' }} />
                    <span>{eff.name}</span>
                    <span className="badge">{eff.source}</span>
                    {eff.acBonus ? <span className="badge badge-emerald">AC +{eff.acBonus}</span> : null}
                    {eff.saveBonus ? <span className="badge badge-gold">Saves +{eff.saveBonus}</span> : null}
                    {eff.attackBonus ? <span className="badge badge-crimson">Atk +{eff.attackBonus}</span> : null}
                    {eff.speedBonus ? <span className="badge badge-sapphire">Speed +{eff.speedBonus} ft.</span> : null}
                    {eff.tempHpPerTurn ? (
                      <span className="badge badge-sapphire">+{eff.tempHpPerTurn} Temp HP/turn</span>
                    ) : null}
                  </div>
                  <div className="entity-sub">{eff.description}</div>
                </div>

                <div className="entity-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${eff.enabled ? 'btn-emerald' : ''}`}
                    onClick={() =>
                      onChange((c) => ({
                        ...c,
                        effects: c.effects.map((x) => (x.id === eff.id ? { ...x, enabled: !x.enabled } : x)),
                      }))
                    }
                  >
                    {eff.enabled ? 'Active' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon btn-crimson"
                    onClick={() =>
                      onChange((c) => ({ ...c, effects: c.effects.filter((x) => x.id !== eff.id) }))
                    }
                    title="Delete Effect"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add Custom Effect Form */}
        <form
          onSubmit={addEffect}
          style={{
            marginTop: 6,
            padding: 10,
            borderRadius: 7,
            background: 'var(--bg-input)',
            border: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)' }}>
            + Create Custom Active Effect (Live-modifies AC, Saves, Attack, Speed)
          </div>
          <div className="form-grid-4">
            <label className="field-label" style={{ gridColumn: 'span 2' }}>
              Effect Name
              <input
                className="input"
                placeholder="e.g., Haste, Bless, Cover (+2 AC)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="field-label">
              AC Bonus
              <input type="number" className="input" value={newAc} onChange={(e) => setNewAc(e.target.value)} />
            </label>
            <label className="field-label">
              Save Bonus
              <input type="number" className="input" value={newSave} onChange={(e) => setNewSave(e.target.value)} />
            </label>
          </div>
          <div className="form-grid-4">
            <label className="field-label">
              Attack Bonus
              <input type="number" className="input" value={newAtk} onChange={(e) => setNewAtk(e.target.value)} />
            </label>
            <label className="field-label">
              Speed Bonus (ft.)
              <input type="number" className="input" value={newSpeed} onChange={(e) => setNewSpeed(e.target.value)} />
            </label>
            <label className="field-label" style={{ gridColumn: 'span 2' }}>
              Description
              <input
                className="input"
                placeholder="Notes or mechanical details..."
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </label>
          </div>
          <div>
            <button type="submit" className="btn btn-sm btn-gold">
              <Plus size={12} /> Add Active Effect
            </button>
          </div>
        </form>
      </div>

      {/* 2024 Conditions Grid */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Activity size={15} /> Conditions ({char.conditions.length} Active)
          </h2>
          {char.conditions.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-crimson"
              onClick={() => onChange((c) => ({ ...c, conditions: [] }))}
            >
              Clear All
            </button>
          )}
        </div>
        <div className="conditions-grid">
          {DND_CONDITIONS.map((cond) => {
            const active = char.conditions.includes(cond);
            return (
              <button
                key={cond}
                type="button"
                className={`condition-pill ${active ? 'active' : ''}`}
                onClick={() => toggleCondition(cond)}
              >
                {cond}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
