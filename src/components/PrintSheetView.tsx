import React from 'react';
import type { CharacterSheet } from '../types/character.ts';
import { ABILITIES, SKILLS, type ComputedStats } from '../engine/calculations.ts';
import { formatSigned, resolveFormulaTokens } from '../engine/dice.ts';

interface PrintSheetViewProps {
  char: CharacterSheet;
  stats: ComputedStats;
}

export const PrintSheetView: React.FC<PrintSheetViewProps> = ({ char, stats }) => {
  return (
    <div className="print-only-sheet">
      <div className="print-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>{char.name}</h1>
          <div>
            <strong>
              Level {char.level} {char.subclassName} {char.className}
            </strong>{' '}
            • {char.species} • {char.background}
            {char.playerName ? ` • Player: ${char.playerName}` : ''}
          </div>
        </div>
        <div style={{ marginTop: 6, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span><strong>AC:</strong> {stats.ac.total} ({stats.ac.parts.join(' + ')})</span>
          <span><strong>HP:</strong> {char.hp.current}/{char.hp.max} (Temp {char.hp.temp})</span>
          <span><strong>Hit Dice:</strong> {char.level - char.hitDice.spent}/{char.level}d{char.hitDice.die}</span>
          <span><strong>Speed:</strong> {stats.speed} ft.</span>
          <span><strong>Initiative:</strong> {formatSigned(stats.initiative)}</span>
          <span><strong>PB:</strong> {formatSigned(stats.pb)}</span>
          <span><strong>Spell DC / Atk:</strong> {stats.spellSaveDC} / {formatSigned(stats.spellAttackBonus)}</span>
        </div>
      </div>

      <div className="print-section">
        <h2>Ability Scores &amp; Saving Throws</h2>
        <div className="print-grid-6">
          {ABILITIES.map((ab) => (
            <div key={ab.key} style={{ border: '1px solid #ccc', borderRadius: 4, padding: 5 }}>
              <div style={{ fontWeight: 700 }}>{ab.short}</div>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{formatSigned(stats.mods[ab.key])}</div>
              <div>Score {char.abilities[ab.key]}</div>
              <div>Save {formatSigned(stats.saves[ab.key])} {char.saveProfs[ab.key] ? '(P)' : ''}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 6 }}>
          <strong>Save Modifiers:</strong> {char.saveModifiersNote} | <strong>Defenses:</strong> {char.defensesNote}
        </div>
      </div>

      <div className="print-section">
        <h2>Skills, Passives &amp; Proficiencies</h2>
        <div className="print-grid-2">
          <div>
            {SKILLS.map((sk) => {
              const st = char.skills[sk.key];
              const comp = stats.skills[sk.key];
              return (
                <div key={sk.key} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dotted #ddd' }}>
                  <span>
                    {st?.prof === 2 ? '[E] ' : st?.prof === 1 ? '[P] ' : st?.prof === 0.5 ? '[½] ' : '[ ] '}
                    {sk.name} ({sk.ability.toUpperCase()})
                    {comp.effectiveMode === 'dis' ? ' (DIS)' : comp.effectiveMode === 'adv' ? ' (ADV)' : ''}
                  </span>
                  <strong>{formatSigned(comp.mod)}</strong>
                </div>
              );
            })}
          </div>
          <div>
            <div><strong>Passives:</strong> Perception {stats.passives.perception} • Insight {stats.passives.insight} • Investigation {stats.passives.investigation}</div>
            <div style={{ marginTop: 4 }}><strong>Senses:</strong> {char.sensesNote}</div>
            <div style={{ marginTop: 4 }}><strong>Armor:</strong> {char.armorProfs.join(', ')}</div>
            <div style={{ marginTop: 4 }}><strong>Weapons:</strong> {char.weaponProfs.join(', ')}</div>
            <div style={{ marginTop: 4 }}><strong>Languages:</strong> {char.languages.join(', ')}</div>
            <div style={{ marginTop: 4 }}><strong>Tools:</strong> {char.tools.map((t) => t.name).join(', ')}</div>
          </div>
        </div>
      </div>

      <div className="print-section">
        <h2>Steel Defender — {char.companion.name}</h2>
        <div>
          <strong>AC:</strong> {stats.companion.ac} (12 + INT) • <strong>HP:</strong> {char.companion.hpCurrent}/{stats.companion.hpMax} ({stats.companion.hitDiceMax}d8 HD) • <strong>Speed:</strong> {char.companion.speed} ft. • <strong>Steel Bond:</strong> +{stats.companion.pb} to checks &amp; saves • <strong>Repair:</strong> {char.companion.repairUses}/{char.companion.repairMax} ({stats.companion.repairFormula})
        </div>
        <div style={{ marginTop: 4 }}>
          {char.companion.actions.map((a) => (
            <div key={a.id}>
              • <strong>{a.name} ({a.kind}):</strong> {a.description}
            </div>
          ))}
        </div>
      </div>

      <div className="print-section">
        <h2>Inventory, Signature Apparatus &amp; Replicate Magic Item Plans</h2>
        <div>
          <strong>Currency:</strong> {char.currency.pp} PP, {char.currency.gp} GP, {char.currency.ep} EP, {char.currency.sp} SP, {char.currency.cp} CP • <strong>Carried:</strong> {stats.carriedWeight}/{stats.carryCapacity} lb. • <strong>Attuned:</strong> {stats.attunedCount}/{char.attunementMax}
        </div>
        <div style={{ marginTop: 4 }}>
          <strong>Replicate Plans:</strong> {char.replicatePlans.map((p) => `${p.name}${p.active ? ' [ACTIVE]' : ''}`).join(' • ')}
        </div>
        <div style={{ marginTop: 6 }}>
          {char.inventory.map((it) => (
            <div key={it.id} style={{ marginBottom: 4 }}>
              • <strong>{it.name}</strong> ({it.type}, {it.weight * it.quantity} lb.{it.equipped ? ', Equipped' : ''}{it.attuned ? ', Attuned' : ''}) — {it.description}
            </div>
          ))}
        </div>
      </div>

      <div className="print-section">
        <h2>Spellbook &amp; &ldquo;No Magic, All Tools&rdquo; Gadgets</h2>
        <div>
          <strong>Slots:</strong>{' '}
          {Object.entries(char.spellSlots)
            .filter(([, s]) => s.max > 0)
            .map(([l, s]) => `Lvl ${l}: ${s.value}/${s.max}`)
            .join(' • ')}
        </div>
        <div style={{ marginTop: 5 }}>
          {char.spells.map((sp) => (
            <div key={sp.id} style={{ marginBottom: 3 }}>
              • <strong>{sp.name}</strong>
              {sp.gadgetName ? ` (${sp.gadgetName})` : ''} — Lvl {sp.level} {sp.school}, {sp.castingTime}, {sp.range}, {sp.duration}
              {sp.rollFormula
                ? ` [${resolveFormulaTokens(sp.rollFormula, { mod: stats.mods[char.spellcastingAbility], int: stats.mods.int, pb: stats.pb })} ${sp.damageType || ''}]`
                : ''}
            </div>
          ))}
        </div>
      </div>

      <div className="print-section">
        <h2>Features, Traits &amp; Notes</h2>
        {char.features.map((f) => (
          <div key={f.id} style={{ marginBottom: 4 }}>
            • <strong>{f.name}</strong> ({f.sourceLabel}): {f.description}
          </div>
        ))}
        {char.biography.notes && (
          <div style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>
            <strong>Notes:</strong> {char.biography.notes}
          </div>
        )}
      </div>
    </div>
  );
};
