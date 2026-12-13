import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Cog,
  Edit2,
  Hammer,
  Heart,
  Minus,
  Plus,
  Shield,
  Sparkles,
  Sword,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { AbilityKey, CharacterSheet, CompanionAction, FeatureItem } from '../types/character.ts';
import {
  ABILITIES,
  TINKERS_MAGIC_ITEMS,
  getFeatureMaxUses,
  type ComputedStats,
} from '../engine/calculations.ts';
import { formatSigned } from '../engine/dice.ts';

interface FeaturesCompanionTabProps {
  char: CharacterSheet;
  stats: ComputedStats;
  editMode: boolean;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onTogglePlan: (planId: string) => void;
  onRollCompanionAction: (act: CompanionAction) => void;
  onRollCompanionCheck: (ab: AbilityKey, isSave: boolean) => void;
  onHealCompanionMending: () => void;
  onFabricateTinkerItem: (itemName: string) => void;
  onCreateFeature: () => void;
  onEditFeature: (f: FeatureItem) => void;
  onOpenImporter: (tab: 'feats' | 'optionalFeatures' | 'classFeatures' | 'items') => void;
}

export const FeaturesCompanionTab: React.FC<FeaturesCompanionTabProps> = ({
  char,
  stats,
  editMode,
  onChange,
  onTogglePlan,
  onRollCompanionAction,
  onRollCompanionCheck,
  onHealCompanionMending,
  onFabricateTinkerItem,
  onCreateFeature,
  onEditFeature,
  onOpenImporter,
}) => {
  const [compDelta, setCompDelta] = useState('5');
  const [selectedTinkerItem, setSelectedTinkerItem] = useState('Caltrops');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const comp = char.companion;
  const cs = stats.companion;
  const compHpPct = cs.hpMax > 0 ? Math.max(0, Math.min(100, Math.round((comp.hpCurrent / cs.hpMax) * 100))) : 0;

  const tinkerFeat = char.features.find((f) => f.id === 'feat_tinkers_magic');
  const tinkerMax = tinkerFeat ? getFeatureMaxUses(tinkerFeat, stats) : Math.max(1, stats.mods.int);
  const tinkerVal = tinkerFeat?.uses?.value ?? 0;

  const damageComp = () => {
    const amt = Math.max(0, parseInt(compDelta, 10) || 0);
    if (!amt) return;
    onChange((c) => ({
      ...c,
      companion: { ...c.companion, hpCurrent: Math.max(0, c.companion.hpCurrent - amt) },
    }));
  };

  const healComp = () => {
    const amt = Math.max(0, parseInt(compDelta, 10) || 0);
    if (!amt) return;
    onChange((c) => ({
      ...c,
      companion: { ...c.companion, hpCurrent: Math.min(cs.hpMax, c.companion.hpCurrent + amt) },
    }));
  };

  const toggleExpand = (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] }));

  return (
    <>
      {/* HERO PANEL: STEEL DEFENDER — THE CRIMSON CLOAK ("ASTERION") */}
      <div className="panel panel-crimson">
        <div className="panel-header">
          <div>
            <h2 className="panel-title" style={{ color: 'var(--crimson-bright)' }}>
              <Shield size={17} /> {comp.name}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {comp.size} {comp.creatureType} • {comp.alignment} • {comp.subtitle} (Auto-scales w/ Estarian&apos;s INT &amp; Level)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="badge badge-gold">AC {cs.ac} (12 + INT)</span>
            <span className="badge badge-emerald">Speed {comp.speed} ft.</span>
            <span className="badge badge-sapphire">Steel Bond +{cs.pb}</span>
            <span className="badge">Passive Perc {cs.passivePerception}</span>
          </div>
        </div>

        {/* Companion HP + Repair + Mending Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.15fr 1fr',
            gap: 14,
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="hp-meter">
              <div
                className={`hp-meter-fill ${compHpPct <= 25 ? 'low' : compHpPct <= 55 ? 'mid' : ''}`}
                style={{ width: `${compHpPct}%` }}
              />
              <span className="hp-meter-text">
                <Heart size={13} style={{ marginRight: 5, verticalAlign: -2 }} />
                {comp.hpCurrent} / {cs.hpMax} HP ({cs.hitDiceMax}d8 HD)
              </span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn btn-sm btn-crimson" onClick={damageComp}>
                <Minus size={11} /> Dmg
              </button>
              <input
                type="number"
                min={0}
                className="hp-delta-input"
                style={{ width: 52 }}
                value={compDelta}
                onChange={(e) => setCompDelta(e.target.value)}
              />
              <button type="button" className="btn btn-sm btn-emerald" onClick={healComp}>
                <Plus size={11} /> Heal
              </button>
              <button
                type="button"
                className="btn btn-sm btn-sapphire"
                onClick={onHealCompanionMending}
                title="Cast Mending (Micro-Welder) to heal 2d6 HP"
              >
                <Wrench size={11} /> Mending (+2d6)
              </button>
            </div>

            {/* Repair 3/Day Pips */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)' }}>
                Repair ({comp.repairUses}/{comp.repairMax} per Day):
              </span>
              <div className="pip-row">
                {Array.from({ length: comp.repairMax }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`pip ${comp.repairUses > i ? 'filled-emerald' : ''}`}
                    onClick={() =>
                      onChange((c) => ({
                        ...c,
                        companion: {
                          ...c.companion,
                          repairUses: c.companion.repairUses === i + 1 ? i : i + 1,
                        },
                      }))
                    }
                  />
                ))}
              </div>
            </div>

            {/* Defender Abilities (with Steel Bond +PB) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 5 }}>
              {ABILITIES.map((ab) => (
                <button
                  key={ab.key}
                  type="button"
                  className="mini-stat clickable"
                  onClick={() => onRollCompanionCheck(ab.key, true)}
                  title={`Roll ${comp.name} ${ab.label} Check/Save (includes Steel Bond +${cs.pb} PB)`}
                >
                  <span className="mini-stat-lbl">{ab.short}</span>
                  <span className="mini-stat-val" style={{ fontSize: 13 }}>
                    {formatSigned(cs.saves[ab.key])}
                  </span>
                  <span style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>{comp.abilities[ab.key]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Companion Actions & Reactions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="card-title">Actions &amp; Reactions (Command via Bonus Action or 1 Attack)</div>
            {comp.actions.map((act) => (
              <div
                key={act.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 9px',
                  borderRadius: 6,
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 12.2 }}>
                    {act.name}{' '}
                    <span className="badge" style={{ fontSize: 9.5, textTransform: 'uppercase' }}>
                      {act.kind}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{act.notes}</div>
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${act.kind === 'reaction' ? 'btn-gold' : act.id === 'c_repair' ? 'btn-emerald' : 'btn-crimson'}`}
                  onClick={() => onRollCompanionAction(act)}
                >
                  {act.attackFormula === 'spell' ? (
                    <>
                      <Sword size={11} /> {formatSigned(cs.rendAttack)}
                    </>
                  ) : act.id === 'c_repair' ? (
                    `Roll ${cs.repairFormula}`
                  ) : (
                    'Use'
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span>
            <strong>Immunities:</strong> {comp.immunities.join(', ')} • {comp.conditionImmunities.join(', ')}
          </span>
          <span>
            <strong>Senses:</strong> {comp.senses}
          </span>
          <span>
            <strong>Languages:</strong> {comp.languages}
          </span>
        </div>

        {editMode ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="form-grid-3">
              <label className="field-label">
                Companion Name
                <input
                  className="input"
                  value={comp.name}
                  onChange={(e) => onChange((c) => ({ ...c, companion: { ...c.companion, name: e.target.value } }))}
                />
              </label>
              <label className="field-label">
                AC Override (blank = 12 + INT)
                <input
                  type="number"
                  className="input"
                  placeholder={`Auto (${12 + stats.mods.int})`}
                  value={comp.acOverride ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onChange((c) => ({
                      ...c,
                      companion: { ...c.companion, acOverride: v === '' ? null : parseInt(v, 10) || 16 },
                    }));
                  }}
                />
              </label>
              <label className="field-label">
                Max HP Override (blank = 5 + 5×Lvl)
                <input
                  type="number"
                  className="input"
                  placeholder={`Auto (${5 + 5 * char.level})`}
                  value={comp.hpMaxOverride ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onChange((c) => ({
                      ...c,
                      companion: { ...c.companion, hpMaxOverride: v === '' ? null : parseInt(v, 10) || 30 },
                    }));
                  }}
                />
              </label>
            </div>
            <label className="field-label">
              Companion Notes
              <textarea
                className="textarea"
                value={comp.notes}
                onChange={(e) => onChange((c) => ({ ...c, companion: { ...c.companion, notes: e.target.value } }))}
              />
            </label>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--bg-input)', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>
            {comp.notes}
          </div>
        )}
      </div>

      {/* REPLICATE MAGIC ITEM DECK */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Sparkles size={15} /> Replicate Magic Item Plans ({stats.activeReplicateCount} /{' '}
            {char.replicateIgnoreCap ? '∞' : char.replicateMaxActive} Active)
          </h2>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-muted)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={char.replicateIgnoreCap}
                onChange={(e) => onChange((c) => ({ ...c, replicateIgnoreCap: e.target.checked }))}
              />
              DM Override (Allow all active)
            </label>
            <button type="button" className="btn btn-sm btn-crimson" onClick={() => onOpenImporter('items')}>
              <BookOpen size={12} /> Browse 5e Magic Items
            </button>
          </div>
        </div>

        <div className="plans-grid">
          {char.replicatePlans.map((plan) => (
            <div key={plan.id} className={`plan-card ${plan.active ? 'active' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span>{plan.name}</span>
                  <span className={`badge rarity-${plan.rarity}`}>{plan.rarity}</span>
                  {plan.requiresAttunement && <span className="badge badge-gold">Attunement</span>}
                </div>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${plan.active ? 'btn-emerald' : ''}`}
                    onClick={() => onTogglePlan(plan.id)}
                  >
                    {plan.active ? 'Active' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon btn-crimson"
                    title="Remove Replicate Plan"
                    onClick={() =>
                      onChange((c) => ({
                        ...c,
                        replicatePlans: c.replicatePlans.filter((p) => p.id !== plan.id),
                        inventory: c.inventory.filter((it) => it.replicatedPlanId !== plan.id),
                      }))
                    }
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text)' }}>{plan.summary}</div>
              <div style={{ fontSize: 11.2, color: 'var(--text-muted)' }}>{plan.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* TINKER'S MAGIC QUICK FABRICATOR */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Hammer size={15} /> Tinker&apos;s Magic — Quick Fabricator ({tinkerVal}/{tinkerMax} per Long Rest)
          </h2>
          <div className="pip-row">
            {Array.from({ length: tinkerMax }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`pip ${tinkerVal > i ? 'filled-sapphire' : ''}`}
                onClick={() =>
                  onChange((c) => ({
                    ...c,
                    features: c.features.map((f) =>
                      f.id === 'feat_tinkers_magic' && f.uses
                        ? { ...f, uses: { ...f.uses, value: f.uses.value === i + 1 ? i : i + 1 } }
                        : f,
                    ),
                  }))
                }
              />
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 220 }}
            value={selectedTinkerItem}
            onChange={(e) => setSelectedTinkerItem(e.target.value)}
          >
            {TINKERS_MAGIC_ITEMS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sapphire"
            onClick={() => onFabricateTinkerItem(selectedTinkerItem)}
            disabled={tinkerVal <= 0}
          >
            <Cog size={13} /> Fabricate &amp; Add to Inventory (-1 Use)
          </button>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Magic action w/ Tinker&apos;s Tools • Lasts until next Long Rest
          </span>
        </div>
      </div>

      {/* CLASS, SUBCLASS, SPECIES & FEAT FEATURES */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Features &amp; Traits ({char.features.length})</h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-gold" onClick={onCreateFeature}>
              <Plus size={12} /> Create Custom Feature
            </button>
            <button type="button" className="btn btn-sm btn-crimson" onClick={() => onOpenImporter('feats')}>
              <BookOpen size={12} /> Import 5e Feat
            </button>
            <button type="button" className="btn btn-sm btn-crimson" onClick={() => onOpenImporter('classFeatures')}>
              <BookOpen size={12} /> Import Class Feature
            </button>
          </div>
        </div>

        <div className="entity-list">
          {char.features.map((f) => {
            const isOpen = Boolean(expanded[f.id]);
            const maxUses = getFeatureMaxUses(f, stats);
            return (
              <div key={f.id} className="entity-card">
                <div className="entity-row">
                  <div className="entity-main" onClick={() => toggleExpand(f.id)}>
                    <div className="entity-title">
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span>{f.name}</span>
                      <span className="badge badge-gold">{f.sourceLabel}</span>
                      {f.activation && <span className="badge">{f.activation}</span>}
                    </div>
                  </div>

                  <div className="entity-actions">
                    {f.uses && maxUses > 0 && (
                      <div className="pip-row" style={{ marginRight: 6 }}>
                        {Array.from({ length: Math.min(maxUses, 10) }, (_, i) => (
                          <button
                            key={i}
                            type="button"
                            className={`pip ${f.uses!.value > i ? 'filled-sapphire' : ''}`}
                            onClick={() =>
                              onChange((c) => ({
                                ...c,
                                features: c.features.map((x) =>
                                  x.id === f.id && x.uses
                                    ? { ...x, uses: { ...x.uses, value: x.uses.value === i + 1 ? i : i + 1 } }
                                    : x,
                                ),
                              }))
                            }
                          />
                        ))}
                      </div>
                    )}
                    <button type="button" className="btn btn-sm btn-icon" onClick={() => onEditFeature(f)} title="Edit Feature">
                      <Edit2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon btn-crimson"
                      onClick={() =>
                        onChange((c) => ({ ...c, features: c.features.filter((x) => x.id !== f.id) }))
                      }
                      title="Delete Feature"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                {isOpen && <div className="entity-desc">{f.description}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};
