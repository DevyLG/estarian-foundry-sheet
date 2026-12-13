import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Edit2,
  Flame,
  Plus,
  Search,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import type { CharacterSheet, SpellItem } from '../types/character.ts';
import type { ComputedStats } from '../engine/calculations.ts';
import { formatSigned, resolveFormulaTokens } from '../engine/dice.ts';

interface SpellsTabProps {
  char: CharacterSheet;
  stats: ComputedStats;
  editMode: boolean;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onCastSpell: (spell: SpellItem, spendSlot?: boolean) => void;
  onCreateSpell: () => void;
  onEditSpell: (spell: SpellItem) => void;
  onOpenImporter: (tab: 'spells') => void;
}

const LEVEL_NAMES = [
  'Cantrips (At-Will Gadgets)',
  '1st-Level Energy Cells',
  '2nd-Level Energy Cells',
  '3rd-Level / Item Gadgets',
  '4th-Level Energy Cells',
  '5th-Level Energy Cells',
];

export const SpellsTab: React.FC<SpellsTabProps> = ({
  char,
  stats,
  editMode,
  onChange,
  onCastSpell,
  onCreateSpell,
  onEditSpell,
  onOpenImporter,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'prepared'>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filtered = char.spells.filter((sp) => {
    if (filterMode === 'prepared' && !sp.prepared && !sp.alwaysPrepared && sp.level > 0) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        sp.name.toLowerCase().includes(q) ||
        (sp.gadgetName || '').toLowerCase().includes(q) ||
        sp.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const groupedLevels = Array.from(new Set(filtered.map((s) => s.level))).sort((a, b) => a - b);

  const updateSpell = (id: string, patch: Partial<SpellItem>) => {
    onChange((c) => ({
      ...c,
      spells: c.spells.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const setSlot = (lvl: number, idx: number) => {
    onChange((c) => {
      const cur = c.spellSlots[lvl] || { value: 0, max: 0 };
      return {
        ...c,
        spellSlots: {
          ...c.spellSlots,
          [lvl]: { ...cur, value: cur.value === idx ? idx - 1 : idx },
        },
      };
    });
  };

  return (
    <>
      {/* Spellcasting Metrics & Energy Cells (Spell Slots) */}
      <div className="panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div className="mini-stat" style={{ minWidth: 74 }}>
              <span className="mini-stat-val">{char.spellcastingAbility.toUpperCase()}</span>
              <span className="mini-stat-lbl">Ability</span>
            </div>
            <div className="mini-stat" style={{ minWidth: 74 }}>
              <span className="mini-stat-val" style={{ color: 'var(--gold-bright)' }}>
                {stats.spellSaveDC}
              </span>
              <span className="mini-stat-lbl">Gadget DC</span>
            </div>
            <div className="mini-stat" style={{ minWidth: 74 }}>
              <span className="mini-stat-val" style={{ color: 'var(--crimson-bright)' }}>
                {formatSigned(stats.spellAttackBonus)}
              </span>
              <span className="mini-stat-lbl">Gadget Atk</span>
            </div>
            <div className="mini-stat" style={{ minWidth: 88 }}>
              {editMode ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ fontWeight: 800 }}>{stats.preparedCount}/</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className="input"
                    style={{ width: 42, padding: '1px 4px', textAlign: 'center', fontWeight: 800 }}
                    value={char.preparedLimit}
                    onChange={(e) =>
                      onChange((c) => ({ ...c, preparedLimit: Math.max(1, parseInt(e.target.value, 10) || 1) }))
                    }
                  />
                </div>
              ) : (
                <span className="mini-stat-val">
                  {stats.preparedCount} / {char.preparedLimit}
                </span>
              )}
              <span className="mini-stat-lbl">Prepared</span>
            </div>
          </div>

          {/* Spell Slot Pips */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            {[1, 2, 3, 4, 5].map((lvl) => {
              const slot = char.spellSlots[lvl] || { value: 0, max: 0 };
              if (slot.max === 0 && !editMode) return null;
              return (
                <div
                  key={lvl}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border)',
                    borderRadius: 7,
                    padding: '6px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11, fontWeight: 700, color: 'var(--sapphire)' }}>
                    <span>Lvl {lvl} Cells</span>
                    <span>
                      {slot.value}/{slot.max}
                    </span>
                  </div>
                  <div className="pip-row">
                    {Array.from({ length: slot.max }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`pip ${slot.value > i ? 'filled-sapphire' : ''}`}
                        onClick={() => setSlot(lvl, i + 1)}
                      />
                    ))}
                  </div>
                  {editMode && (
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 10.5 }}>
                      <span>Max:</span>
                      <input
                        type="number"
                        min={0}
                        max={6}
                        className="input"
                        style={{ width: 42, padding: '1px 4px', textAlign: 'center' }}
                        value={slot.max}
                        onChange={(e) => {
                          const m = Math.min(6, Math.max(0, parseInt(e.target.value, 10) || 0));
                          onChange((c) => ({
                            ...c,
                            spellSlots: {
                              ...c.spellSlots,
                              [lvl]: { value: Math.min(slot.value, m), max: m },
                            },
                          }));
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Toolbar & Spells */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Zap size={15} /> Spellbook &amp; &ldquo;No Magic, All Tools&rdquo; Gadget Loadout ({filtered.length})
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-gold" onClick={onCreateSpell}>
              <Plus size={14} /> Create Custom Spell / Gadget
            </button>
            <button type="button" className="btn btn-crimson" onClick={() => onOpenImporter('spells')}>
              <BookOpen size={14} /> Import 5e Spell
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 320 }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: 28, paddingTop: 5, paddingBottom: 5, fontSize: 12 }}
              placeholder="Search spells or gadget aliases..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'all' ? 'btn-gold' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            All ({char.spells.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'prepared' ? 'btn-gold' : ''}`}
            onClick={() => setFilterMode('prepared')}
          >
            Prepared / Active Only
          </button>
        </div>

        {groupedLevels.map((lvl) => {
          const list = filtered.filter((s) => s.level === lvl);
          return (
            <div key={lvl} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
              <div
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: 'var(--gold)',
                  borderBottom: '1px solid var(--border)',
                  paddingBottom: 3,
                }}
              >
                {LEVEL_NAMES[lvl] || `Level ${lvl} Spells`}
              </div>

              <div className="entity-list">
                {list.map((sp) => {
                  const isOpen = Boolean(expanded[sp.id]);
                  const canSpendSlot = sp.level > 0 && sp.preparationMode !== 'item' && (char.spellSlots[sp.level]?.value || 0) > 0;
                  return (
                    <div key={sp.id} className={`entity-card ${sp.prepared || sp.alwaysPrepared ? 'active-highlight' : ''}`}>
                      <div className="entity-row">
                        {/* Prep dot */}
                        {sp.level > 0 && sp.preparationMode === 'prepared' ? (
                          <button
                            type="button"
                            className={`prof-dot ${sp.prepared ? 'p1' : ''}`}
                            onClick={() => updateSpell(sp.id, { prepared: !sp.prepared })}
                            title={sp.prepared ? 'Prepared (click to unprepare)' : 'Unprepared (click to prepare)'}
                          >
                            {sp.prepared ? 'P' : ''}
                          </button>
                        ) : (
                          <span
                            className="prof-dot p2"
                            title={sp.level === 0 ? 'Cantrip (At Will)' : sp.sourceTag}
                          >
                            {sp.level === 0 ? '∞' : sp.preparationMode === 'item' ? '⚡' : 'A'}
                          </span>
                        )}

                        <div
                          className="entity-main"
                          onClick={() => setExpanded((e) => ({ ...e, [sp.id]: !e[sp.id] }))}
                        >
                          <div className="entity-title">
                            {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <span>{sp.name}</span>
                            {sp.gadgetName && <span className="gadget-alias">— {sp.gadgetName}</span>}
                            {sp.concentration && <span className="badge badge-sapphire">Conc</span>}
                            {sp.ritual && <span className="badge badge-violet">Ritual</span>}
                            <span className="badge">{sp.sourceTag}</span>
                          </div>
                          <div className="entity-sub">
                            <span>{sp.castingTime}</span>
                            <span>•</span>
                            <span>{sp.range}</span>
                            <span>•</span>
                            <span>{sp.components}</span>
                            <span>•</span>
                            <span>{sp.duration}</span>
                            {sp.rollFormula && (
                              <span className="badge badge-crimson" style={{ fontSize: 10 }}>
                                {resolveFormulaTokens(sp.rollFormula, {
                                  mod: stats.mods[char.spellcastingAbility],
                                  int: stats.mods.int,
                                  pb: stats.pb,
                                })}{' '}
                                {sp.damageType}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="entity-actions">
                          {/* Innate / Item Uses Pips */}
                          {sp.uses && sp.uses.max > 0 && (
                            <div className="pip-row" title="Free / Item Charges">
                              {Array.from({ length: sp.uses.max }, (_, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  className={`pip ${sp.uses!.value > i ? 'filled-gold' : ''}`}
                                  onClick={() => {
                                    const nextUses = sp.uses!.value === i + 1 ? i : i + 1;
                                    onChange((c) => ({
                                      ...c,
                                      spells: c.spells.map((s) =>
                                        s.id === sp.id && s.uses ? { ...s, uses: { ...s.uses, value: nextUses } } : s,
                                      ),
                                      inventory:
                                        sp.id === 'sp_lightning_bolt'
                                          ? c.inventory.map((it) =>
                                              it.id === 'item_leyden_cell' && it.charges
                                                ? { ...it, charges: { ...it.charges, value: nextUses } }
                                                : it,
                                            )
                                          : c.inventory,
                                    }));
                                  }}
                                />
                              ))}
                            </div>
                          )}

                          <button
                            type="button"
                            className="btn btn-sm btn-sapphire"
                            onClick={() => onCastSpell(sp, false)}
                            title="Roll / Trigger without auto-spending slot"
                          >
                            <Flame size={11} />
                            {sp.attackType === 'msak' || sp.attackType === 'rsak'
                              ? `Roll ${formatSigned(stats.spellAttackBonus)}`
                              : sp.attackType === 'save' && sp.saveAbility
                                ? `${sp.saveAbility.toUpperCase()} DC ${stats.spellSaveDC}`
                                : sp.attackType === 'heal'
                                  ? 'Heal'
                                  : 'Use'}
                          </button>

                          {canSpendSlot && (
                            <button
                              type="button"
                              className="btn btn-sm btn-gold"
                              onClick={() => onCastSpell(sp, true)}
                              title={`Cast & expend one Level ${sp.level} Energy Cell`}
                            >
                              Cast (-1 Cell)
                            </button>
                          )}

                          <button
                            type="button"
                            className={`btn btn-sm btn-icon ${sp.favorite ? 'btn-gold' : ''}`}
                            onClick={() => updateSpell(sp.id, { favorite: !sp.favorite })}
                            title="Pin to Sidebar Favorites"
                          >
                            <Star size={12} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm btn-icon"
                            onClick={() => onEditSpell(sp)}
                            title="Edit Spell / Gadget Alias"
                          >
                            <Edit2 size={12} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-sm btn-icon btn-crimson"
                            onClick={() =>
                              onChange((c) => ({ ...c, spells: c.spells.filter((x) => x.id !== sp.id) }))
                            }
                            title="Remove Spell"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="entity-desc">
                          {sp.material && (
                            <div style={{ marginBottom: 6, color: 'var(--gold)' }}>
                              <strong>Material / Apparatus:</strong> {sp.material}
                            </div>
                          )}
                          <div>{sp.description}</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
