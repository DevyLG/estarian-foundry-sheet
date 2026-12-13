import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { FeatureItem, RecoveryType } from '../types/character.ts';

interface FeatureEditorModalProps {
  initialFeature: FeatureItem | null;
  onSave: (f: FeatureItem) => void;
  onClose: () => void;
}

export const FeatureEditorModal: React.FC<FeatureEditorModalProps> = ({
  initialFeature,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<FeatureItem>(() =>
    initialFeature
      ? structuredClone(initialFeature)
      : {
          id: `feat_custom_${Date.now()}`,
          name: '',
          category: 'custom',
          sourceLabel: 'Custom Feature',
          activation: '',
          description: '',
        },
  );
  const [hasUses, setHasUses] = useState(() => Boolean(initialFeature?.uses));

  const patch = (p: Partial<FeatureItem>) => setDraft((d) => ({ ...d, ...p }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    onSave({
      ...draft,
      name: draft.name.trim(),
      uses: hasUses ? draft.uses : undefined,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>
            <Sparkles size={17} /> {initialFeature ? `Edit Feature — ${initialFeature.name}` : 'Create Custom Feature'}
          </h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          <div className="form-grid-2">
            <label className="field-label">
              Feature Name *
              <input
                className="input"
                required
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label className="field-label">
              Source Label
              <input
                className="input"
                placeholder="e.g., Battle Smith 5 (EFA)"
                value={draft.sourceLabel}
                onChange={(e) => patch({ sourceLabel: e.target.value })}
              />
            </label>
          </div>

          <div className="form-grid-2">
            <label className="field-label">
              Category
              <select
                className="select"
                value={draft.category}
                onChange={(e) => patch({ category: e.target.value as FeatureItem['category'] })}
              >
                <option value="class">Class Feature</option>
                <option value="subclass">Subclass Feature</option>
                <option value="species">Species Trait</option>
                <option value="background">Background</option>
                <option value="feat">Feat</option>
                <option value="custom">Custom / Homebrew</option>
              </select>
            </label>
            <label className="field-label">
              Activation (optional)
              <input
                className="input"
                placeholder="e.g., 1 Bonus Action, 1 Reaction, Passive"
                value={draft.activation || ''}
                onChange={(e) => patch({ activation: e.target.value })}
              />
            </label>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={hasUses}
              onChange={(e) => {
                setHasUses(e.target.checked);
                if (e.target.checked && !draft.uses) {
                  patch({ uses: { value: 1, max: 1, maxFormula: 'fixed', recovery: 'lr' } });
                }
              }}
            />
            Has Limited Uses
          </label>

          {hasUses && draft.uses && (
            <div className="form-grid-4">
              <label className="field-label">
                Max Formula
                <select
                  className="select"
                  value={draft.uses.maxFormula || 'fixed'}
                  onChange={(e) =>
                    patch({ uses: { ...draft.uses!, maxFormula: e.target.value as 'int' | 'pb' | 'fixed' } })
                  }
                >
                  <option value="fixed">Fixed Number</option>
                  <option value="int">INT Modifier</option>
                  <option value="pb">Proficiency Bonus</option>
                </select>
              </label>
              <label className="field-label">
                Current
                <input
                  type="number"
                  min={0}
                  className="input"
                  value={draft.uses.value}
                  onChange={(e) => patch({ uses: { ...draft.uses!, value: parseInt(e.target.value, 10) || 0 } })}
                />
              </label>
              <label className="field-label">
                Max
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={draft.uses.max}
                  onChange={(e) => patch({ uses: { ...draft.uses!, max: Math.max(1, parseInt(e.target.value, 10) || 1) } })}
                />
              </label>
              <label className="field-label">
                Recovery
                <select
                  className="select"
                  value={draft.uses.recovery}
                  onChange={(e) => patch({ uses: { ...draft.uses!, recovery: e.target.value as RecoveryType } })}
                >
                  <option value="lr">Long Rest</option>
                  <option value="sr">Short Rest</option>
                  <option value="dawn">At Dawn</option>
                  <option value="manual">Manual</option>
                </select>
              </label>
            </div>
          )}

          <label className="field-label">
            Description
            <textarea
              className="textarea"
              style={{ minHeight: 120 }}
              value={draft.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-gold">
            Save Feature
          </button>
        </div>
      </form>
    </div>
  );
};
