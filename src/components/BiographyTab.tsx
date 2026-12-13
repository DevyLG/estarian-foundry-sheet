import React from 'react';
import { BookText, Users } from 'lucide-react';
import type { CharacterSheet } from '../types/character.ts';

interface BiographyTabProps {
  char: CharacterSheet;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
}

export const BiographyTab: React.FC<BiographyTabProps> = ({ char, onChange }) => {
  const bio = char.biography;
  const setBio = (patch: Partial<CharacterSheet['biography']>) =>
    onChange((c) => ({ ...c, biography: { ...c.biography, ...patch } }));

  return (
    <>
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <BookText size={15} /> Character Characteristics
          </h2>
        </div>

        <div className="form-grid-4">
          <label className="field-label">
            Size
            <input className="input" value={bio.size} onChange={(e) => setBio({ size: e.target.value })} />
          </label>
          <label className="field-label">
            Alignment
            <input
              className="input"
              placeholder="e.g., Neutral Good"
              value={char.alignment}
              onChange={(e) => onChange((c) => ({ ...c, alignment: e.target.value }))}
            />
          </label>
          <label className="field-label">
            Age
            <input className="input" value={bio.age} onChange={(e) => setBio({ age: e.target.value })} />
          </label>
          <label className="field-label">
            Height / Weight
            <div style={{ display: 'flex', gap: 5 }}>
              <input className="input" placeholder="Height" value={bio.height} onChange={(e) => setBio({ height: e.target.value })} />
              <input className="input" placeholder="Weight" value={bio.weight} onChange={(e) => setBio({ weight: e.target.value })} />
            </div>
          </label>
        </div>

        <div className="form-grid-3">
          <label className="field-label">
            Eyes
            <input className="input" value={bio.eyes} onChange={(e) => setBio({ eyes: e.target.value })} />
          </label>
          <label className="field-label">
            Skin
            <input className="input" value={bio.skin} onChange={(e) => setBio({ skin: e.target.value })} />
          </label>
          <label className="field-label">
            Hair
            <input className="input" value={bio.hair} onChange={(e) => setBio({ hair: e.target.value })} />
          </label>
        </div>

        <label className="field-label">
          Appearance
          <textarea
            className="textarea"
            value={bio.appearance}
            onChange={(e) => setBio({ appearance: e.target.value })}
          />
        </label>
      </div>

      <div className="two-col">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Personality &amp; Backstory</h2>
          </div>
          <label className="field-label">
            Personality Traits
            <textarea
              className="textarea"
              placeholder="Describe Estarian's quirks and inventor habits..."
              value={bio.personalityTraits}
              onChange={(e) => setBio({ personalityTraits: e.target.value })}
            />
          </label>
          <div className="form-grid-2">
            <label className="field-label">
              Ideals
              <textarea className="textarea" value={bio.ideals} onChange={(e) => setBio({ ideals: e.target.value })} />
            </label>
            <label className="field-label">
              Bonds
              <textarea className="textarea" value={bio.bonds} onChange={(e) => setBio({ bonds: e.target.value })} />
            </label>
          </div>
          <label className="field-label">
            Flaws
            <textarea className="textarea" value={bio.flaws} onChange={(e) => setBio({ flaws: e.target.value })} />
          </label>
          <label className="field-label">
            Backstory
            <textarea
              className="textarea"
              style={{ minHeight: 130 }}
              value={bio.backstory}
              onChange={(e) => setBio({ backstory: e.target.value })}
            />
          </label>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Users size={15} /> Allies, Organizations &amp; Session Notes
            </h2>
          </div>
          <label className="field-label">
            Allies &amp; Organizations
            <textarea
              className="textarea"
              style={{ minHeight: 100 }}
              value={bio.allies}
              onChange={(e) => setBio({ allies: e.target.value })}
            />
          </label>
          <label className="field-label">
            Session Notes &amp; DM Rules Checklist
            <textarea
              className="textarea"
              style={{ minHeight: 280 }}
              value={bio.notes}
              onChange={(e) => setBio({ notes: e.target.value })}
            />
          </label>
        </div>
      </div>
    </>
  );
};
