import React, { useState } from 'react';
import { Dices, Flame, Send, Trash2, X } from 'lucide-react';
import type { RollLogEntry, RollMode } from '../types/character.ts';

interface DiceLogDrawerProps {
  entries: RollLogEntry[];
  rollMode: RollMode;
  canSendDiscord?: boolean;
  onSetRollMode: (m: RollMode) => void;
  onCustomRoll: (formula: string, label?: string) => void;
  onFollowUpDamage: (label: string, formula: string, damageType?: string, crit?: boolean) => void;
  onSendToDiscord?: (entry: RollLogEntry) => void;
  onClear: () => void;
  onClose: () => void;
}

export const DiceLogDrawer: React.FC<DiceLogDrawerProps> = ({
  entries,
  rollMode,
  canSendDiscord,
  onSetRollMode,
  onCustomRoll,
  onFollowUpDamage,
  onSendToDiscord,
  onClear,
  onClose,
}) => {
  const [formula, setFormula] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = formula.replace(/^\/r(?:oll)?\s+/i, '').trim();
    if (!clean) return;
    onCustomRoll(clean);
    setFormula('');
  };

  return (
    <aside className="dice-drawer">
      <div className="dice-drawer-header">
        <span className="card-title">
          <Dices size={14} /> Foundry Dice &amp; Roll Log
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClear} title="Clear Roll Log">
            <Trash2 size={12} />
          </button>
          <button type="button" className="btn btn-sm btn-icon" onClick={onClose} title="Close Drawer">
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Advantage / Normal / Disadvantage */}
      <div className="roll-mode-bar">
        <button
          type="button"
          className={`roll-mode-btn ${rollMode === 'adv' ? 'active-adv' : ''}`}
          onClick={() => onSetRollMode('adv')}
        >
          Advantage
        </button>
        <button
          type="button"
          className={`roll-mode-btn ${rollMode === 'normal' ? 'active-normal' : ''}`}
          onClick={() => onSetRollMode('normal')}
        >
          Normal
        </button>
        <button
          type="button"
          className={`roll-mode-btn ${rollMode === 'dis' ? 'active-dis' : ''}`}
          onClick={() => onSetRollMode('dis')}
        >
          Disadv.
        </button>
      </div>

      {/* Roll Cards */}
      <div className="dice-log-list">
        {entries.length === 0 && (
          <div style={{ textAlign: 'center', padding: '26px 12px', color: 'var(--text-dim)', fontSize: 12 }}>
            Click any Ability, Save, Skill, Weapon, Spell, or Crimson Cloak action to roll—or enter a dice formula below!
          </div>
        )}
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`roll-card ${entry.isCrit ? 'crit' : entry.isFumble ? 'fumble' : ''}`}
          >
            <div className="roll-card-top">
              <span className="roll-card-title">{entry.title}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {canSendDiscord && onSendToDiscord && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '1px 5px', fontSize: 10 }}
                    onClick={() => onSendToDiscord(entry)}
                    title="Send this roll to Discord Webhook"
                  >
                    <Send size={9} />
                  </button>
                )}
                <span className="roll-card-time">{entry.timestamp}</span>
              </div>
            </div>
            {entry.subtitle && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {entry.actor} • {entry.subtitle}
              </div>
            )}
            {entry.formula && (
              <div className="roll-result-row">
                <div>
                  <div className="roll-formula">{entry.formula}</div>
                  {entry.rolls.length > 0 && (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
                      Dice: [{entry.rolls.join(', ')}]
                      {entry.mode !== 'normal' ? ` (${entry.mode.toUpperCase()})` : ''}
                      {entry.isCrit ? ' • NAT 20!' : entry.isFumble ? ' • NAT 1!' : ''}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="roll-total">{entry.total}</div>
                  {entry.damageType && (
                    <div style={{ fontSize: 10, color: 'var(--crimson-bright)', fontWeight: 700 }}>
                      {entry.damageType}
                    </div>
                  )}
                </div>
              </div>
            )}
            {entry.notes && (
              <div style={{ fontSize: 11.2, color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
                {entry.notes}
              </div>
            )}
            {entry.followUpDamage && (
              <div style={{ display: 'flex', gap: 5, marginTop: 3 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-crimson"
                  style={{ flex: 1 }}
                  onClick={() =>
                    onFollowUpDamage(
                      entry.followUpDamage!.label,
                      entry.followUpDamage!.formula,
                      entry.followUpDamage!.damageType,
                      false,
                    )
                  }
                >
                  <Flame size={11} /> Roll {entry.followUpDamage.formula}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-gold"
                  onClick={() =>
                    onFollowUpDamage(
                      `${entry.followUpDamage!.label} (CRIT!)`,
                      entry.followUpDamage!.formula,
                      entry.followUpDamage!.damageType,
                      true,
                    )
                  }
                  title="Double dice for Critical Hit"
                >
                  Crit
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Quick Dice & Custom Formula Input */}
      <div className="dice-input-bar">
        <div className="quick-dice-row">
          {['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '1d100'].map((d) => (
            <button
              key={d}
              type="button"
              className="btn btn-sm"
              style={{ flex: '1 1 36px', padding: '3px 4px' }}
              onClick={() => onCustomRoll(d, `Quick Roll (${d})`)}
            >
              {d.slice(1)}
            </button>
          ))}
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 5 }}>
          <input
            className="input"
            style={{ padding: '5px 8px', fontSize: 12 }}
            placeholder="Formula (e.g., 2d8+4, 8d6)..."
            value={formula}
            onChange={(e) => setFormula(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-gold" title="Roll Formula">
            <Send size={13} />
          </button>
        </form>
      </div>
    </aside>
  );
};
