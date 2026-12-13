import React from 'react';
import {
  Dices,
  Eye,
  Plus,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { AbilityKey, CharacterSheet, ProficiencyLevel, RollMode } from '../types/character.ts';
import {
  ABILITIES,
  ARTISAN_TOOLS_LIST,
  SKILLS,
  type ComputedStats,
} from '../engine/calculations.ts';
import { formatSigned } from '../engine/dice.ts';

interface DetailsTabProps {
  char: CharacterSheet;
  stats: ComputedStats;
  editMode: boolean;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onRollAbility: (ab: AbilityKey) => void;
  onRollSave: (ab: AbilityKey) => void;
  onRollSkill: (skillKey: string, modeOverride?: RollMode) => void;
  onRollTool: (toolName: string, ability: AbilityKey, prof: ProficiencyLevel) => void;
}

const NEXT_PROF: Record<ProficiencyLevel, ProficiencyLevel> = {
  0: 1,
  1: 2,
  2: 0.5,
  0.5: 0,
};

export const DetailsTab: React.FC<DetailsTabProps> = ({
  char,
  stats,
  editMode,
  onChange,
  onRollAbility,
  onRollSave,
  onRollSkill,
  onRollTool,
}) => {
  const manifoldActive = char.replicatePlans.some((p) => p.id === 'plan_manifold_tool' && p.active);

  const cycleSkillProf = (key: string) => {
    onChange((c) => {
      const cur = c.skills[key] || { prof: 0 as ProficiencyLevel, bonus: 0, mode: 'normal' as RollMode };
      return {
        ...c,
        skills: {
          ...c.skills,
          [key]: { ...cur, prof: NEXT_PROF[cur.prof] },
        },
      };
    });
  };

  return (
    <>
      {/* 6 Ability Scores & Saving Throws */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Dices size={15} /> Ability Scores & Saving Throws
          </h2>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Click modifier to roll Ability Check • Click Save pill to roll Saving Throw
          </span>
        </div>

        <div className="abilities-grid">
          {ABILITIES.map((ab) => {
            const score = char.abilities[ab.key];
            const mod = stats.mods[ab.key];
            const save = stats.saves[ab.key];
            const prof = char.saveProfs[ab.key];
            return (
              <div key={ab.key} className="ability-card">
                <span className="ability-name">{ab.label.toUpperCase()}</span>
                <button
                  type="button"
                  className="ability-mod-btn"
                  onClick={() => onRollAbility(ab.key)}
                  title={`Roll ${ab.label} Check`}
                >
                  {formatSigned(mod)}
                </button>
                {editMode ? (
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="ability-score-input"
                    value={score}
                    onChange={(e) => {
                      const val = Math.min(30, Math.max(1, parseInt(e.target.value, 10) || 10));
                      onChange((c) => ({
                        ...c,
                        abilities: { ...c.abilities, [ab.key]: val },
                      }));
                    }}
                  />
                ) : (
                  <span className="ability-score">Score {score}</span>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {editMode && (
                    <input
                      type="checkbox"
                      checked={prof}
                      onChange={(e) =>
                        onChange((c) => ({
                          ...c,
                          saveProfs: { ...c.saveProfs, [ab.key]: e.target.checked },
                        }))
                      }
                      title={`Toggle ${ab.label} Saving Throw Proficiency`}
                    />
                  )}
                  <button
                    type="button"
                    className={`save-chip ${prof ? 'proficient' : ''}`}
                    onClick={() => onRollSave(ab.key)}
                    title={`Roll ${ab.label} Saving Throw`}
                  >
                    Save {formatSigned(save)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 12,
            paddingTop: 4,
          }}
        >
          <span className="badge badge-gold">
            <ShieldAlert size={12} /> {char.saveModifiersNote}
          </span>
          <span className="badge badge-emerald">{char.defensesNote}</span>
        </div>
      </div>

      {/* Skills + Passives / Proficiencies / Tools */}
      <div className="two-col">
        {/* Skills */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Skills</h2>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {editMode ? 'Click dot to cycle None → Prof → Exp → Half' : 'Click any skill to roll'}
            </span>
          </div>

          <div className="skills-grid">
            {SKILLS.map((sk) => {
              const st = char.skills[sk.key] || { prof: 0 as ProficiencyLevel, bonus: 0, mode: 'normal' as RollMode };
              const comp = stats.skills[sk.key];
              const profClass = st.prof === 2 ? 'p2' : st.prof === 1 ? 'p1' : st.prof === 0.5 ? 'p05' : '';
              const profGlyph = st.prof === 2 ? 'E' : st.prof === 1 ? 'P' : st.prof === 0.5 ? '½' : '';
              return (
                <div key={sk.key} className="skill-row">
                  <button
                    type="button"
                    className={`prof-dot ${profClass}`}
                    onClick={() => (editMode ? cycleSkillProf(sk.key) : onRollSkill(sk.key))}
                    title={
                      editMode
                        ? 'Click to change proficiency level'
                        : st.prof === 2
                          ? 'Expertise'
                          : st.prof === 1
                            ? 'Proficient'
                            : 'Not Proficient'
                    }
                  >
                    {profGlyph}
                  </button>
                  <button
                    type="button"
                    className="skill-name-btn"
                    onClick={() => onRollSkill(sk.key, comp.effectiveMode)}
                  >
                    <span>{sk.name}</span>
                    <span className="skill-ab">{sk.ability.toUpperCase()}</span>
                    {comp.effectiveMode === 'dis' && (
                      <span className="badge badge-crimson" style={{ fontSize: 9, padding: '0 4px' }}>
                        DIS
                      </span>
                    )}
                    {comp.effectiveMode === 'adv' && (
                      <span className="badge badge-emerald" style={{ fontSize: 9, padding: '0 4px' }}>
                        ADV
                      </span>
                    )}
                  </button>
                  <span className="skill-mod">{formatSigned(comp.mod)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Passives, Senses, Tools & Proficiencies */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Passives & Senses */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Eye size={15} /> Senses & Passives
              </h2>
            </div>
            <div className="mini-stats-grid">
              <div className="mini-stat">
                <span className="mini-stat-val">{stats.passives.perception}</span>
                <span className="mini-stat-lbl">Passive Perc</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-val">{stats.passives.insight}</span>
                <span className="mini-stat-lbl">Passive Insight</span>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-val">{stats.passives.investigation}</span>
                <span className="mini-stat-lbl">Passive Invest</span>
              </div>
            </div>
            {editMode ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="field-label">
                  Senses
                  <input
                    className="input"
                    value={char.sensesNote}
                    onChange={(e) => onChange((c) => ({ ...c, sensesNote: e.target.value }))}
                  />
                </label>
                <label className="field-label">
                  Armor Proficiencies (comma-separated)
                  <input
                    className="input"
                    value={char.armorProfs.join(', ')}
                    onChange={(e) =>
                      onChange((c) => ({
                        ...c,
                        armorProfs: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      }))
                    }
                  />
                </label>
                <label className="field-label">
                  Weapon Proficiencies (comma-separated)
                  <input
                    className="input"
                    value={char.weaponProfs.join(', ')}
                    onChange={(e) =>
                      onChange((c) => ({
                        ...c,
                        weaponProfs: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      }))
                    }
                  />
                </label>
                <label className="field-label">
                  Languages (comma-separated)
                  <input
                    className="input"
                    value={char.languages.join(', ')}
                    onChange={(e) =>
                      onChange((c) => ({
                        ...c,
                        languages: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                      }))
                    }
                  />
                </label>
                <label className="field-label">
                  Saving Throw Modifiers Note
                  <input
                    className="input"
                    value={char.saveModifiersNote}
                    onChange={(e) => onChange((c) => ({ ...c, saveModifiersNote: e.target.value }))}
                  />
                </label>
                <label className="field-label">
                  Defenses / Immunities Note
                  <input
                    className="input"
                    value={char.defensesNote}
                    onChange={(e) => onChange((c) => ({ ...c, defensesNote: e.target.value }))}
                  />
                </label>
              </div>
            ) : (
              <>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong>Senses:</strong> {char.sensesNote}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong>Armor:</strong> {char.armorProfs.join(', ')}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong>Weapons:</strong> {char.weaponProfs.join(', ')}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  <strong>Languages:</strong> {char.languages.join(', ')}
                </div>
              </>
            )}
          </div>

          {/* Tools & Manifold Tool */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Wrench size={15} /> Tool Proficiencies ({char.tools.length})
              </h2>
              <button
                type="button"
                className="btn btn-sm btn-gold"
                onClick={() =>
                  onChange((c) => ({
                    ...c,
                    tools: [
                      ...c.tools,
                      {
                        id: `tool_${Date.now()}`,
                        name: "Alchemist's Supplies",
                        ability: 'int',
                        prof: 1,
                        source: 'Custom',
                      },
                    ],
                  }))
                }
              >
                <Plus size={12} /> Add Tool
              </button>
            </div>

            {manifoldActive && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--gold-dim)',
                  border: '1px solid var(--gold)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold-bright)' }}>
                  Manifold Tool Active:
                </span>
                <select
                  className="select"
                  style={{ flex: 1, minWidth: 150, padding: '3px 7px', fontSize: 12 }}
                  value={char.manifoldActiveTool}
                  onChange={(e) => onChange((c) => ({ ...c, manifoldActiveTool: e.target.value }))}
                >
                  {ARTISAN_TOOLS_LIST.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm btn-gold"
                  onClick={() => onRollTool(`Manifold (${char.manifoldActiveTool})`, 'int', 1)}
                >
                  Roll {formatSigned(stats.mods.int + stats.pb)}
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {char.tools.map((t) => {
                const mod = stats.mods[t.ability] + Math.floor(stats.pb * t.prof);
                return (
                  <div key={t.id} className="skill-row">
                    <span className={`prof-dot ${t.prof >= 2 ? 'p2' : t.prof >= 1 ? 'p1' : ''}`}>
                      {t.prof >= 2 ? 'E' : t.prof >= 1 ? 'P' : ''}
                    </span>
                    {editMode ? (
                      <>
                        <input
                          className="input"
                          style={{ flex: 1, padding: '2px 6px', fontSize: 12 }}
                          value={t.name}
                          onChange={(e) =>
                            onChange((c) => ({
                              ...c,
                              tools: c.tools.map((x) =>
                                x.id === t.id ? { ...x, name: e.target.value, placeholder: false } : x,
                              ),
                            }))
                          }
                        />
                        <select
                          className="select"
                          style={{ width: 64, padding: '2px 4px', fontSize: 11 }}
                          value={t.ability}
                          onChange={(e) =>
                            onChange((c) => ({
                              ...c,
                              tools: c.tools.map((x) =>
                                x.id === t.id ? { ...x, ability: e.target.value as AbilityKey } : x,
                              ),
                            }))
                          }
                        >
                          {ABILITIES.map((a) => (
                            <option key={a.key} value={a.key}>
                              {a.short}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-sm btn-crimson"
                          onClick={() =>
                            onChange((c) => ({ ...c, tools: c.tools.filter((x) => x.id !== t.id) }))
                          }
                        >
                          <Trash2 size={11} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="skill-name-btn"
                        onClick={() => onRollTool(t.name, t.ability, t.prof)}
                      >
                        <span style={{ color: t.placeholder ? 'var(--amber)' : 'var(--text)' }}>
                          {t.name}
                        </span>
                        <span className="skill-ab">{t.ability.toUpperCase()}</span>
                      </button>
                    )}
                    <span className="skill-mod">{formatSigned(mod)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
