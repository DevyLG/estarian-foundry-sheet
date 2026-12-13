import React, { useState } from 'react';
import { Dices, Flame, Moon, X } from 'lucide-react';
import type { CharacterSheet } from '../types/character.ts';
import type { ComputedStats } from '../engine/calculations.ts';
import { formatSigned, rollDie } from '../engine/dice.ts';

interface RestModalProps {
  mode: 'short' | 'long';
  char: CharacterSheet;
  stats: ComputedStats;
  onConfirmShortRest: (healed: number, diceSpent: number, rolls: number[]) => void;
  onConfirmLongRest: () => void;
  onClose: () => void;
}

export const RestModal: React.FC<RestModalProps> = ({
  mode,
  char,
  stats,
  onConfirmShortRest,
  onConfirmLongRest,
  onClose,
}) => {
  const hdAvail = Math.max(0, char.level - char.hitDice.spent);
  const [diceToSpend, setDiceToSpend] = useState(hdAvail > 0 && char.hp.current < char.hp.max ? 1 : 0);

  const handleShortRest = () => {
    const rolls: number[] = [];
    let total = 0;
    for (let i = 0; i < diceToSpend; i++) {
      const r = rollDie(char.hitDice.die);
      rolls.push(r);
      total += Math.max(1, r + stats.mods.con);
    }
    onConfirmShortRest(total, diceToSpend, rolls);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            {mode === 'short' ? <Flame size={17} /> : <Moon size={17} />}
            {mode === 'short' ? 'Take a Short Rest (1 Hour)' : 'Take a Long Rest (4-Hour High Elf Trance)'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {mode === 'short' ? (
            <>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Current HP: <strong>{char.hp.current} / {char.hp.max}</strong> • Available Hit Dice:{' '}
                <strong>
                  {hdAvail}d{char.hitDice.die}
                </strong>{' '}
                (CON {formatSigned(stats.mods.con)} per die)
              </div>
              <label className="field-label">
                Hit Dice to Roll &amp; Spend
                <input
                  type="number"
                  min={0}
                  max={hdAvail}
                  className="input"
                  value={diceToSpend}
                  onChange={(e) => setDiceToSpend(Math.min(hdAvail, Math.max(0, parseInt(e.target.value, 10) || 0)))}
                />
              </label>
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
                Resets any Short Rest features, charges, and heals Estarian using rolled Hit Dice.
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div>Finishing a Long Rest (4-hour meditative Trance for High Elves) will automatically:</div>
              <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <li>
                  Restore Estarian to full <strong>{char.hp.max} HP</strong> and regain up to{' '}
                  <strong>{Math.max(1, Math.floor(char.level / 2))} Hit Dice</strong>
                </li>
                <li>
                  Recharge all <strong>Energy Cells (Spell Slots)</strong>, <strong>Tinker&apos;s Magic ({Math.max(1, stats.mods.int)}/LR)</strong>,{' '}
                  <strong>Aetherlight Staff Drum</strong>, <strong>Galvanic Leyden Cell</strong>, and High Elf 1/LR spells
                </li>
                <li>
                  Restore <strong>{char.companion.name}</strong> to <strong>{stats.companion.hpMax} HP</strong> &amp;{' '}
                  <strong>Repair (3/3)</strong>
                </li>
                <li>Clear Death Saves and reduce Exhaustion by 1</li>
              </ul>
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'var(--gold-dim)',
                  border: '1px solid var(--gold)',
                  fontSize: 11.8,
                  color: 'var(--gold-bright)',
                }}
              >
                <strong>Long Rest Artificer Reminders:</strong> You may swap your active 2-of-4{' '}
                <strong>Replicate Magic Item</strong> plans, change your <strong>Prepared Spells</strong>, swap{' '}
                <strong>Prestidigitation</strong> (High Elf), and use <strong>Crafter Fast Crafting</strong>!
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          {mode === 'short' ? (
            <button type="button" className="btn btn-gold" onClick={handleShortRest}>
              <Dices size={13} /> Complete Short Rest
            </button>
          ) : (
            <button type="button" className="btn btn-gold" onClick={onConfirmLongRest}>
              <Moon size={13} /> Complete Long Rest
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
