import React, { useRef, useState } from 'react';
import {
  Camera,
  Heart,
  Minus,
  Plus,
  Shield,
  Skull,
  Star,
  Zap,
} from 'lucide-react';
import type { CharacterSheet, InventoryItem, SpellItem } from '../types/character.ts';
import type { ComputedStats } from '../engine/calculations.ts';
import { formatSigned } from '../engine/dice.ts';

interface CharacterSidebarProps {
  char: CharacterSheet;
  stats: ComputedStats;
  editMode: boolean;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onRollInitiative: () => void;
  onRollItemAction: (item: InventoryItem, actionIndex: number) => void;
  onCastSpell: (spell: SpellItem) => void;
  onRollDefenderRend: () => void;
  onUseTinkersMagic: () => void;
}

export const CharacterSidebar: React.FC<CharacterSidebarProps> = ({
  char,
  stats,
  editMode,
  onChange,
  onRollInitiative,
  onRollItemAction,
  onCastSpell,
  onRollDefenderRend,
  onUseTinkersMagic,
}) => {
  const [hpDelta, setHpDelta] = useState('5');
  const [showAcDetail, setShowAcDetail] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);

  const hpPct = char.hp.max > 0 ? Math.max(0, Math.min(100, Math.round((char.hp.current / char.hp.max) * 100))) : 0;
  const hpBarClass = hpPct <= 25 ? 'low' : hpPct <= 55 ? 'mid' : '';
  const hdRemaining = Math.max(0, char.level - char.hitDice.spent);

  const applyDamage = () => {
    const amt = Math.max(0, parseInt(hpDelta, 10) || 0);
    if (!amt) return;
    onChange((c) => {
      let rem = amt;
      let temp = c.hp.temp;
      if (temp > 0) {
        const absorbed = Math.min(temp, rem);
        temp -= absorbed;
        rem -= absorbed;
      }
      const cur = Math.max(0, c.hp.current - rem);
      return { ...c, hp: { ...c.hp, current: cur, temp } };
    });
  };

  const applyHeal = () => {
    const amt = Math.max(0, parseInt(hpDelta, 10) || 0);
    if (!amt) return;
    onChange((c) => ({
      ...c,
      hp: { ...c.hp, current: Math.min(c.hp.max, c.hp.current + amt) },
    }));
  };

  const handlePortraitUpload = (file: File) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      window.alert('Please choose a PNG, JPG, WEBP, or GIF image for the portrait.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      window.alert('Portrait image must be under 2 MB so character saves stay fast.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        onChange((c) => ({ ...c, portraitDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const favoriteItems = char.inventory.filter((it) => it.favorite && it.actions.length > 0);
  const favoriteSpells = char.spells.filter((sp) => sp.favorite);

  return (
    <aside className="char-sidebar">
      {/* Portrait + AC Shield + Exhaustion */}
      <div className="portrait-card">
        <button
          type="button"
          className="btn btn-sm btn-icon portrait-upload-btn"
          onClick={() => imgRef.current?.click()}
          title="Upload Character Portrait"
        >
          <Camera size={13} />
        </button>
        <input
          ref={imgRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handlePortraitUpload(f);
            e.target.value = '';
          }}
        />

        <div className="portrait-img-wrap">
          {char.portraitDataUrl ? (
            <img src={char.portraitDataUrl} alt={char.name} />
          ) : (
            <svg viewBox="0 0 120 120" width="96" height="96" aria-label="Artificer Crest">
              <defs>
                <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#f0d28f" />
                  <stop offset="100%" stopColor="#a77d34" />
                </linearGradient>
                <linearGradient id="crestCrim" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#e25767" />
                  <stop offset="100%" stopColor="#7a1c28" />
                </linearGradient>
              </defs>
              {/* Outer Gear */}
              <circle cx="60" cy="60" r="46" fill="none" stroke="url(#crestGold)" strokeWidth="3" strokeDasharray="8 5" />
              <circle cx="60" cy="60" r="36" fill="rgba(207,70,85,0.14)" stroke="url(#crestGold)" strokeWidth="2" />
              {/* Six Crimsonite spider-cloak legs silhouette */}
              <path d="M24 72 L38 56 L48 64 M96 72 L82 56 L72 64 M20 56 L36 48 L48 56 M100 56 L84 48 L72 56" stroke="url(#crestCrim)" strokeWidth="3" strokeLinecap="round" fill="none" />
              {/* Aetherlight Spear Crest */}
              <path d="M60 18 L68 38 L60 44 L52 38 Z" fill="url(#crestCrim)" stroke="url(#crestGold)" strokeWidth="1.5" />
              <line x1="60" y1="42" x2="60" y2="96" stroke="url(#crestGold)" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="60" cy="60" r="9" fill="#17151b" stroke="url(#crestGold)" strokeWidth="2.2" />
              <circle cx="60" cy="60" r="4" fill="url(#crestCrim)" />
            </svg>
          )}
        </div>

        <div className="ac-exhaustion-row">
          <div
            className="ac-shield"
            onClick={() => setShowAcDetail((v) => !v)}
            title="Click to inspect Armor Class breakdown"
          >
            <svg viewBox="0 0 68 74">
              <path
                d="M34 3 L63 14 L60 44 C58 58 46 67 34 71 C22 67 10 58 8 44 L5 14 Z"
                fill="var(--bg-input)"
                stroke="var(--gold)"
                strokeWidth="2.5"
              />
            </svg>
            <span className="ac-shield-val">{stats.ac.total}</span>
            <span className="ac-shield-lbl">AC</span>
          </div>

          <div className="exhaustion-block">
            <span className="exhaustion-label">Exhaustion ({char.exhaustion}/6)</span>
            <div className="pip-row">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`pip ${char.exhaustion >= n ? 'filled-crimson' : ''}`}
                  onClick={() =>
                    onChange((c) => ({ ...c, exhaustion: c.exhaustion === n ? n - 1 : n }))
                  }
                  title={`Exhaustion Level ${n} (-${n * 2} to d20 tests, -${n * 5} ft. speed)`}
                />
              ))}
            </div>
            {char.concentratingOn ? (
              <span className="badge badge-sapphire" style={{ marginTop: 4 }}>
                Conc: {char.concentratingOn}
              </span>
            ) : null}
          </div>
        </div>

        {(showAcDetail || editMode) && (
          <div className="ac-breakdown-box">
            <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 3 }}>
              AC Calculation
            </div>
            {stats.ac.parts.map((p, idx) => (
              <div key={idx}>• {p}</div>
            ))}
            {stats.ac.stealthDisadvantage && (
              <div style={{ color: 'var(--crimson-bright)', marginTop: 3 }}>
                ! Armor imposes Stealth Disadvantage
              </div>
            )}
            {editMode && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                <span>Override:</span>
                <input
                  type="number"
                  className="input"
                  style={{ width: 64, padding: '2px 6px' }}
                  placeholder="Auto"
                  value={char.acOverride ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    onChange((c) => ({ ...c, acOverride: v === '' ? null : parseInt(v, 10) || 10 }));
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hit Points & Hit Dice */}
      <div className="sidebar-card">
        <div className="card-title-row">
          <span className="card-title">
            <Heart size={13} /> Hit Points
          </span>
          <span style={{ fontSize: 11, color: 'var(--sapphire)', fontWeight: 700 }}>
            Temp: {char.hp.temp}
          </span>
        </div>

        <div className="hp-meter">
          <div className={`hp-meter-fill ${hpBarClass}`} style={{ width: `${hpPct}%` }} />
          <span className="hp-meter-text">
            {char.hp.current} / {char.hp.max}
            {char.hp.temp > 0 ? ` (+${char.hp.temp})` : ''}
          </span>
        </div>

        <div className="hp-controls">
          <button type="button" className="btn btn-sm btn-crimson" onClick={applyDamage} title="Apply Damage">
            <Minus size={12} /> Dmg
          </button>
          <input
            type="number"
            min={0}
            className="hp-delta-input"
            value={hpDelta}
            onChange={(e) => setHpDelta(e.target.value)}
            aria-label="HP Change Amount"
          />
          <button type="button" className="btn btn-sm btn-emerald" onClick={applyHeal} title="Apply Healing">
            <Plus size={12} /> Heal
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11.5 }}>
          <span style={{ color: 'var(--text-muted)' }}>Temp HP:</span>
          <input
            type="number"
            min={0}
            className="input"
            style={{ width: 56, padding: '2px 6px', textAlign: 'center' }}
            value={char.hp.temp}
            onChange={(e) =>
              onChange((c) => ({ ...c, hp: { ...c.hp, temp: Math.max(0, parseInt(e.target.value, 10) || 0) } }))
            }
          />
          {editMode && (
            <>
              <span style={{ color: 'var(--text-muted)' }}>Max:</span>
              <input
                type="number"
                min={1}
                className="input"
                style={{ width: 56, padding: '2px 6px', textAlign: 'center' }}
                value={char.hp.max}
                onChange={(e) =>
                  onChange((c) => ({ ...c, hp: { ...c.hp, max: Math.max(1, parseInt(e.target.value, 10) || 1) } }))
                }
              />
            </>
          )}
        </div>

        {/* Hit Dice & Death Saves */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 6,
            borderTop: '1px solid var(--border)',
            fontSize: 11.5,
          }}
        >
          <div>
            <span style={{ color: 'var(--text-muted)' }}>Hit Dice: </span>
            <strong>
              {hdRemaining}/{char.level}d{char.hitDice.die}
            </strong>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onChange((c) => ({
                  ...c,
                  hitDice: { ...c.hitDice, spent: Math.min(c.level, c.hitDice.spent + 1) },
                }))
              }
              title="Spend 1 Hit Die"
            >
              -1
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onChange((c) => ({
                  ...c,
                  hitDice: { ...c.hitDice, spent: Math.max(0, c.hitDice.spent - 1) },
                }))
              }
              title="Regain 1 Hit Die"
            >
              +1
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 11,
            color: 'var(--text-muted)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Skull size={12} /> Death Saves
          </span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="pip-row" title="Successes">
              {[1, 2, 3].map((n) => (
                <button
                  key={`s${n}`}
                  type="button"
                  className={`pip ${char.deathSaves.successes >= n ? 'filled-emerald' : ''}`}
                  onClick={() =>
                    onChange((c) => ({
                      ...c,
                      deathSaves: {
                        ...c.deathSaves,
                        successes: c.deathSaves.successes === n ? n - 1 : n,
                      },
                    }))
                  }
                />
              ))}
            </div>
            <div className="pip-row" title="Failures">
              {[1, 2, 3].map((n) => (
                <button
                  key={`f${n}`}
                  type="button"
                  className={`pip ${char.deathSaves.failures >= n ? 'filled-crimson' : ''}`}
                  onClick={() =>
                    onChange((c) => ({
                      ...c,
                      deathSaves: {
                        ...c.deathSaves,
                        failures: c.deathSaves.failures === n ? n - 1 : n,
                      },
                    }))
                  }
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Combat Quick Stats */}
      <div className="mini-stats-grid">
        <button type="button" className="mini-stat clickable" onClick={onRollInitiative} title="Roll Initiative">
          <span className="mini-stat-val">{formatSigned(stats.initiative)}</span>
          <span className="mini-stat-lbl">Init</span>
        </button>
        <div className="mini-stat">
          {editMode ? (
            <input
              type="number"
              className="input"
              style={{ width: 48, padding: '1px 3px', textAlign: 'center', fontWeight: 800 }}
              value={char.speed}
              onChange={(e) => onChange((c) => ({ ...c, speed: parseInt(e.target.value, 10) || 30 }))}
            />
          ) : (
            <span className="mini-stat-val">{stats.speed} ft.</span>
          )}
          <span className="mini-stat-lbl">Speed</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-val">{formatSigned(stats.pb)}</span>
          <span className="mini-stat-lbl">Prof</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-val">{stats.spellSaveDC}</span>
          <span className="mini-stat-lbl">Save DC</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-val">{formatSigned(stats.spellAttackBonus)}</span>
          <span className="mini-stat-lbl">Spell Atk</span>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-val" style={{ color: 'var(--crimson-bright)' }}>
            {char.companion.hpCurrent}/{stats.companion.hpMax}
          </span>
          <span className="mini-stat-lbl">Cloak HP</span>
        </div>
      </div>

      {/* Favorites / Pinned Actions Tray */}
      <div className="sidebar-card">
        <div className="card-title-row">
          <span className="card-title">
            <Star size={13} /> Favorites & Quick Actions
          </span>
        </div>
        <div className="favorites-list">
          {favoriteItems.map((it) =>
            it.actions.map((act, idx) => (
              <button
                key={`${it.id}_${act.id}`}
                type="button"
                className="fav-item"
                onClick={() => onRollItemAction(it, idx)}
                title={`${it.name} — ${act.name}`}
              >
                <span className="fav-name">
                  {act.name}
                </span>
                <span className="fav-meta">
                  {act.attackAbility && act.attackAbility !== 'none'
                    ? formatSigned(
                        (act.attackAbility === 'spell'
                          ? stats.spellAttackBonus
                          : stats.mods[act.attackAbility] + stats.pb + stats.globalAttackBonus) +
                          (act.attackBonus || 0),
                      )
                    : act.saveAbility
                      ? `${act.saveAbility.toUpperCase()} ${act.saveDcOverride || stats.spellSaveDC}`
                      : act.activation}
                </span>
              </button>
            )),
          )}

          <button
            type="button"
            className="fav-item"
            style={{ borderColor: 'rgba(207, 70, 85, 0.45)' }}
            onClick={onRollDefenderRend}
            title="Command The Crimson Cloak (Steel Defender) — Force-Empowered Rend"
          >
            <span className="fav-name" style={{ color: 'var(--crimson-bright)' }}>
              <Shield size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
              Crimson Cloak: Rend
            </span>
            <span className="fav-meta">{formatSigned(stats.companion.rendAttack)}</span>
          </button>

          {favoriteSpells.map((sp) => (
            <button
              key={sp.id}
              type="button"
              className="fav-item"
              onClick={() => onCastSpell(sp)}
              title={sp.gadgetName ? `${sp.name} (${sp.gadgetName})` : sp.name}
            >
              <span className="fav-name">
                <Zap size={11} style={{ marginRight: 4, verticalAlign: -1, color: 'var(--sapphire)' }} />
                {sp.gadgetName ? sp.name : sp.name}
              </span>
              <span className="fav-meta">
                {sp.level === 0 ? 'Cantrip' : `Lvl ${sp.level}`}
              </span>
            </button>
          ))}

          <button type="button" className="fav-item" onClick={onUseTinkersMagic}>
            <span className="fav-name">Tinker&apos;s Magic</span>
            <span className="fav-meta">
              {char.features.find((f) => f.id === 'feat_tinkers_magic')?.uses?.value ?? 0}/
              {Math.max(1, stats.mods.int)}
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
};
