import React, { useRef } from 'react';
import {
  BookOpen,
  Dices,
  Download,
  Edit3,
  Flame,
  Lock,
  Moon,
  Printer,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
  Users,
} from 'lucide-react';
import type { CharacterSheet } from '../types/character.ts';

interface SheetHeaderProps {
  char: CharacterSheet;
  editMode: boolean;
  theme: 'dark' | 'light';
  showDiceDrawer: boolean;
  onToggleEditMode: () => void;
  onToggleTheme: () => void;
  onToggleDiceDrawer: () => void;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onShortRest: () => void;
  onLongRest: () => void;
  onOpenImporter: () => void;
  onOpenActors: () => void;
  desktopConnected: boolean;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetDefault: () => void;
}

export const SheetHeader: React.FC<SheetHeaderProps> = ({
  char,
  editMode,
  theme,
  showDiceDrawer,
  onToggleEditMode,
  onToggleTheme,
  onToggleDiceDrawer,
  onChange,
  onShortRest,
  onLongRest,
  onOpenImporter,
  onOpenActors,
  desktopConnected,
  canInstallPwa,
  onInstallPwa,
  onExportJson,
  onImportJson,
  onResetDefault,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const xpPct = char.xpNext > 0 ? Math.min(100, Math.round((char.xp / char.xpNext) * 100)) : 100;

  return (
    <header className="sheet-header">
      <div className="header-identity">
        <div className="level-crest" title="Artificer Level (editable in Edit Mode)">
          <span className="lvl-label">LVL</span>
          {editMode ? (
            <input
              type="number"
              min={1}
              max={20}
              className="lvl-input"
              value={char.level}
              onChange={(e) => {
                const lvl = Math.min(20, Math.max(1, parseInt(e.target.value, 10) || 1));
                onChange((c) => ({ ...c, level: lvl }));
              }}
            />
          ) : (
            <span className="lvl-num">{char.level}</span>
          )}
        </div>

        <div className="char-name-block">
          {editMode ? (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="char-name-input"
                value={char.name}
                onChange={(e) => onChange((c) => ({ ...c, name: e.target.value }))}
                aria-label="Character Name"
              />
              <input
                className="input"
                style={{ width: 130, padding: '3px 7px', fontSize: 12 }}
                placeholder="Player Name"
                value={char.playerName}
                onChange={(e) => onChange((c) => ({ ...c, playerName: e.target.value }))}
              />
            </div>
          ) : (
            <h1>
              {char.name}
              {char.playerName ? (
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', marginLeft: 8 }}>
                  ({char.playerName})
                </span>
              ) : null}
            </h1>
          )}

          <div className="char-subtitle">
            {editMode ? (
              <>
                <input
                  className="input"
                  style={{ width: 95, padding: '2px 6px', fontSize: 11.5 }}
                  value={char.className}
                  onChange={(e) => onChange((c) => ({ ...c, className: e.target.value }))}
                />
                <input
                  className="input"
                  style={{ width: 105, padding: '2px 6px', fontSize: 11.5 }}
                  value={char.subclassName}
                  onChange={(e) => onChange((c) => ({ ...c, subclassName: e.target.value }))}
                />
                <input
                  className="input"
                  style={{ width: 85, padding: '2px 6px', fontSize: 11.5 }}
                  value={char.species}
                  onChange={(e) => onChange((c) => ({ ...c, species: e.target.value }))}
                />
                <input
                  className="input"
                  style={{ width: 85, padding: '2px 6px', fontSize: 11.5 }}
                  value={char.background}
                  onChange={(e) => onChange((c) => ({ ...c, background: e.target.value }))}
                />
              </>
            ) : (
              <>
                <span>
                  {char.subclassName} {char.className}
                </span>
                <span>•</span>
                <span>{char.species}</span>
                <span>•</span>
                <span>{char.background}</span>
                <span className="badge badge-crimson" style={{ fontSize: 10 }}>
                  No Magic, All Tools
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="header-controls">
        <button
          type="button"
          className={`mode-toggle ${editMode ? 'editing' : ''}`}
          onClick={onToggleEditMode}
          title="Switch between Play Mode (locked layout) and Edit Mode (edit stats, proficiencies, slots)"
        >
          {editMode ? <Edit3 size={14} /> : <Lock size={14} />}
          {editMode ? 'Edit Mode' : 'Play Mode'}
        </button>

        <button
          type="button"
          className={`btn btn-inspiration ${char.heroicInspiration ? 'active' : ''}`}
          onClick={() => onChange((c) => ({ ...c, heroicInspiration: !c.heroicInspiration }))}
          title="Toggle Heroic Inspiration"
        >
          <Sparkles size={14} />
          Inspiration
        </button>

        <button
          type="button"
          className="btn btn-gold"
          onClick={onShortRest}
          title="Short Rest (spend Hit Dice & reset short-rest abilities)"
        >
          <Flame size={14} />
          Short Rest
        </button>

        <button
          type="button"
          className="btn btn-gold"
          onClick={onLongRest}
          title="Long Rest (4-hr High Elf Trance: restore HP, Slots, Tinker's Magic, Steel Defender)"
        >
          <Moon size={14} />
          Long Rest
        </button>

        <div className="xp-widget" title="Experience Points">
          <div className="xp-text">
            <span>XP</span>
            {editMode ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <input
                  type="number"
                  style={{
                    width: 48,
                    background: 'transparent',
                    border: 'none',
                    textAlign: 'right',
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                  value={char.xp}
                  onChange={(e) => onChange((c) => ({ ...c, xp: parseInt(e.target.value, 10) || 0 }))}
                />
                <span>/</span>
                <input
                  type="number"
                  style={{
                    width: 52,
                    background: 'transparent',
                    border: 'none',
                    textAlign: 'left',
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                  value={char.xpNext}
                  onChange={(e) => onChange((c) => ({ ...c, xpNext: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                />
              </div>
            ) : (
              <span>
                {char.xp.toLocaleString()} / {char.xpNext.toLocaleString()}
              </span>
            )}
          </div>
          <div className="xp-bar-track">
            <div className="xp-bar-fill" style={{ width: `${xpPct}%` }} />
          </div>
        </div>

        {canInstallPwa && onInstallPwa && (
          <button
            type="button"
            className="btn btn-gold"
            onClick={onInstallPwa}
            title="Install as a standalone desktop app window (works offline!)"
          >
            <Download size={14} />
            Install App
          </button>
        )}

        <button
          type="button"
          className="btn"
          onClick={onOpenActors}
          title={
            desktopConnected
              ? 'Actors Directory, Foundry Export, Disk Saves & Discord Webhook (Desktop Connected)'
              : 'Actors Directory, Foundry VTT Actor Export & Settings'
          }
        >
          <Users size={14} />
          Actors
          {desktopConnected && (
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: 'var(--emerald)',
                display: 'inline-block',
              }}
              title="Desktop Disk Auto-Save Connected"
            />
          )}
        </button>

        <button
          type="button"
          className="btn btn-crimson"
          onClick={onOpenImporter}
          title="Plutonium-Style 5e Compendium Importer (Spells, Items, Magic Items, Feats, Plans, Class Features)"
        >
          <BookOpen size={14} />
          5e Importer
        </button>

        <button
          type="button"
          className={`btn ${showDiceDrawer ? 'btn-gold' : ''}`}
          onClick={onToggleDiceDrawer}
          title="Toggle Foundry Dice & Roll Log"
        >
          <Dices size={14} />
          Roll Log
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onExportJson}
          title="Export Character JSON (Backup / Share)"
        >
          <Download size={14} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={() => fileRef.current?.click()}
          title="Import Character JSON"
        >
          <Upload size={14} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportJson(f);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          className="btn btn-icon"
          onClick={() => window.print()}
          title="Print / Save PDF"
        >
          <Printer size={14} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Parchment Light Theme' : 'Switch to Foundry Dark Theme'}
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onResetDefault}
          title="Reset to Default Estarian Sheet"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </header>
  );
};
