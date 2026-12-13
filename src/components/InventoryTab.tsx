import React, { useState } from 'react';
import {
  Backpack,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Coins,
  Edit2,
  Package,
  Plus,
  Search,
  Sparkles,
  Star,
  Sword,
  Trash2,
} from 'lucide-react';
import type { CharacterSheet, InventoryItem, ItemCategory } from '../types/character.ts';
import type { ComputedStats } from '../engine/calculations.ts';
import { formatSigned } from '../engine/dice.ts';

interface InventoryTabProps {
  char: CharacterSheet;
  stats: ComputedStats;
  onChange: (updater: (c: CharacterSheet) => CharacterSheet) => void;
  onRollItemAction: (item: InventoryItem, actionIdx: number) => void;
  onCreateItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onOpenImporter: (tab: 'items') => void;
}

const CATEGORIES: { key: 'all' | ItemCategory; label: string }[] = [
  { key: 'all', label: 'All Gear' },
  { key: 'weapon', label: 'Weapons' },
  { key: 'equipment', label: 'Equipment & Gadgets' },
  { key: 'tool', label: 'Tools' },
  { key: 'container', label: 'Containers' },
  { key: 'consumable', label: 'Consumables' },
  { key: 'loot', label: 'Loot & Supplies' },
];

export const InventoryTab: React.FC<InventoryTabProps> = ({
  char,
  stats,
  onChange,
  onRollItemAction,
  onCreateItem,
  onEditItem,
  onOpenImporter,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | ItemCategory>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const containers = char.inventory.filter((it) => it.type === 'container' || it.isWeightlessContainer);
  const encPct = stats.carryCapacity > 0 ? Math.min(100, Math.round((stats.carriedWeight / stats.carryCapacity) * 100)) : 0;
  const encClass = stats.carriedWeight > stats.carryCapacity ? 'over' : encPct >= 80 ? 'warn' : '';

  const filtered = char.inventory.filter((it) => {
    if (catFilter !== 'all' && it.type !== catFilter) return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      return (
        it.name.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        it.properties.some((p) => p.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const toggleExpand = (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] }));

  const updateItem = (id: string, patch: Partial<InventoryItem>) => {
    onChange((c) => ({
      ...c,
      inventory: c.inventory.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const deleteItem = (id: string) => {
    onChange((c) => {
      const removed = c.inventory.find((it) => it.id === id);
      return {
        ...c,
        replicatePlans: removed?.replicatedPlanId
          ? c.replicatePlans.map((p) => (p.id === removed.replicatedPlanId ? { ...p, active: false } : p))
          : c.replicatePlans,
        inventory: c.inventory
          .filter((it) => it.id !== id)
          .map((it) => (it.containerId === id ? { ...it, containerId: undefined } : it)),
      };
    });
  };

  const setCharge = (item: InventoryItem, idx: number) => {
    if (!item.charges) return;
    const nextVal = item.charges.value === idx ? idx - 1 : idx;
    onChange((c) => ({
      ...c,
      inventory: c.inventory.map((it) =>
        it.id === item.id && it.charges ? { ...it, charges: { ...it.charges, value: nextVal } } : it,
      ),
      spells:
        item.id === 'item_leyden_cell'
          ? c.spells.map((sp) =>
              sp.id === 'sp_lightning_bolt' && sp.uses ? { ...sp, uses: { ...sp.uses, value: nextVal } } : sp,
            )
          : c.spells,
    }));
  };

  return (
    <>
      {/* Top Bar: Currency + Encumbrance + Attunement */}
      <div className="panel">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr 0.7fr',
            gap: 14,
            alignItems: 'center',
          }}
        >
          {/* Currency */}
          <div>
            <div className="card-title" style={{ marginBottom: 6 }}>
              <Coins size={13} /> Currency
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map((coin) => (
                <label
                  key={coin}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: '3px 7px',
                  }}
                >
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--gold)', textTransform: 'uppercase' }}>
                    {coin}
                  </span>
                  <input
                    type="number"
                    min={0}
                    style={{
                      width: 48,
                      background: 'transparent',
                      border: 'none',
                      textAlign: 'right',
                      fontWeight: 700,
                      fontSize: 12.5,
                    }}
                    value={char.currency[coin]}
                    onChange={(e) =>
                      onChange((c) => ({
                        ...c,
                        currency: { ...c.currency, [coin]: Math.max(0, parseInt(e.target.value, 10) || 0) },
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Smart Encumbrance */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
              <span className="card-title">
                <Backpack size={13} /> Carried Weight
              </span>
              <span>
                <strong>{stats.carriedWeight}</strong> / {stats.carryCapacity} lb.
              </span>
            </div>
            <div className="bar-track">
              <div className={`bar-fill ${encClass}`} style={{ width: `${encPct}%` }} />
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
              {containers.map((cont) => (
                <span key={cont.id} style={{ marginRight: 10 }}>
                  {cont.name}: <strong>{(stats.containerWeights[cont.id] || 0).toFixed(1)}</strong>
                  {cont.containerCapacityLb ? ` / ${cont.containerCapacityLb} lb.` : ' lb.'}
                </span>
              ))}
              {containers.length === 0 && `Push/Drag/Lift: ${stats.pushDragLift} lb.`}
            </div>
          </div>

          {/* Attunement */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
            <span className="card-title">
              <Sparkles size={13} /> Attunement
            </span>
            <div style={{ fontSize: 16, fontWeight: 800, color: stats.attunedCount > char.attunementMax ? 'var(--crimson-bright)' : 'var(--gold-bright)' }}>
              {stats.attunedCount} / {char.attunementMax}
            </div>
            <div className="pip-row">
              {Array.from({ length: char.attunementMax }, (_, i) => (
                <span key={i} className={`pip ${stats.attunedCount > i ? 'filled-gold' : ''}`} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Inventory Toolbar + List */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Package size={15} /> Inventory & Signature Apparatus ({filtered.length})
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-gold" onClick={onCreateItem}>
              <Plus size={14} /> Create Custom Item
            </button>
            <button type="button" className="btn btn-crimson" onClick={() => onOpenImporter('items')}>
              <BookOpen size={14} /> Import 5e Item
            </button>
          </div>
        </div>

        {/* Filter & Search */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 300 }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: 28, paddingTop: 5, paddingBottom: 5, fontSize: 12 }}
              placeholder="Filter items, gadgets, properties..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`btn btn-sm ${catFilter === c.key ? 'btn-gold' : ''}`}
                onClick={() => setCatFilter(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Item List */}
        <div className="entity-list">
          {filtered.map((item) => {
            const isOpen = Boolean(expanded[item.id]);
            const rarityKey = item.rarity.split(' ')[0];
            const parentCont = containers.find((c) => c.id === item.containerId);

            return (
              <div key={item.id} className={`entity-card ${item.equipped ? 'active-highlight' : ''}`}>
                <div className="entity-row">
                  <div className="entity-main" onClick={() => toggleExpand(item.id)}>
                    <div className="entity-title">
                      {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      <span>{item.name}</span>
                      {item.quantity > 1 && <span className="badge">×{item.quantity}</span>}
                      {item.isMagic && (
                        <span className={`badge rarity-${rarityKey}`} style={{ textTransform: 'capitalize' }}>
                          {item.rarity}
                        </span>
                      )}
                      {item.replicatedPlanId && <span className="badge badge-sapphire">Replicated</span>}
                      {item.armor && (
                        <span className="badge badge-emerald">
                          {item.armor.kind === 'shield'
                            ? `+${(item.armor.base || 2) + (item.armor.bonus || 0)} AC`
                            : `AC ${item.armor.base}${item.armor.bonus ? `+${item.armor.bonus}` : ''}`}
                        </span>
                      )}
                      {parentCont && <span className="badge badge-violet">In {parentCont.name}</span>}
                    </div>

                    <div className="entity-sub">
                      <span style={{ textTransform: 'capitalize' }}>{item.type}</span>
                      <span>•</span>
                      <span>{(item.weight * item.quantity).toFixed(1).replace(/\.0$/, '')} lb.</span>
                      {item.properties.slice(0, 4).map((p) => (
                        <span key={p} className="badge" style={{ fontSize: 10 }}>
                          {p}
                        </span>
                      ))}
                    </div>

                    {/* Inline Charge / Ammo Pips */}
                    {item.charges && item.charges.max > 0 && (
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span style={{ fontSize: 11, color: 'var(--amber)', fontWeight: 700 }}>
                          {item.charges.label} ({item.charges.value}/{item.charges.max}):
                        </span>
                        <div className="pip-row">
                          {Array.from({ length: Math.min(item.charges.max, 15) }, (_, i) => (
                            <button
                              key={i}
                              type="button"
                              className={`pip ${item.charges!.value > i ? 'filled-gold' : ''}`}
                              onClick={() => setCharge(item, i + 1)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick-Roll Action Buttons */}
                  <div className="entity-actions">
                    {item.actions.map((act, idx) => (
                      <button
                        key={act.id}
                        type="button"
                        className="btn btn-sm btn-crimson"
                        onClick={() => onRollItemAction(item, idx)}
                        title={act.notes || act.name}
                      >
                        <Sword size={11} />
                        {act.name}
                        {act.attackAbility && act.attackAbility !== 'none'
                          ? ` ${formatSigned(
                              (act.attackAbility === 'spell'
                                ? stats.spellAttackBonus
                                : stats.mods[act.attackAbility] + stats.pb + stats.globalAttackBonus) +
                                (act.attackBonus || 0),
                            )}`
                          : act.saveAbility
                            ? ` (${act.saveAbility.toUpperCase()} ${act.saveDcOverride || stats.spellSaveDC})`
                            : ''}
                      </button>
                    ))}

                    {/* Container Selector */}
                    {containers.length > 0 && !item.isWeightlessContainer && (
                      <select
                        className="select"
                        style={{ width: 120, padding: '2px 5px', fontSize: 11 }}
                        value={item.containerId || ''}
                        onChange={(e) => updateItem(item.id, { containerId: e.target.value || undefined })}
                        title="Store item in a container (e.g. Bag of Holding)"
                      >
                        <option value="">Carried</option>
                        {containers
                          .filter((c) => c.id !== item.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              In: {c.name.replace(' (Replicated)', '')}
                            </option>
                          ))}
                      </select>
                    )}

                    <button
                      type="button"
                      className={`btn btn-sm ${item.equipped ? 'btn-emerald' : ''}`}
                      onClick={() => updateItem(item.id, { equipped: !item.equipped })}
                      title="Toggle Equipped"
                    >
                      {item.equipped ? 'Equipped' : 'Equip'}
                    </button>

                    {item.requiresAttunement && (
                      <button
                        type="button"
                        className={`btn btn-sm ${item.attuned ? 'btn-gold' : ''}`}
                        onClick={() => updateItem(item.id, { attuned: !item.attuned })}
                        title="Toggle Attunement"
                      >
                        <Sparkles size={11} />
                        {item.attuned ? 'Attuned' : 'Attune'}
                      </button>
                    )}

                    <button
                      type="button"
                      className={`btn btn-sm btn-icon ${item.favorite ? 'btn-gold' : ''}`}
                      onClick={() => updateItem(item.id, { favorite: !item.favorite })}
                      title="Pin to Sidebar Favorites"
                    >
                      <Star size={12} />
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => onEditItem(item)}
                      title="Edit Item"
                    >
                      <Edit2 size={12} />
                    </button>

                    <button
                      type="button"
                      className="btn btn-sm btn-icon btn-crimson"
                      onClick={() => deleteItem(item.id)}
                      title="Delete Item"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="entity-desc">
                    <div>{item.description || 'No description.'}</div>
                    {item.actions.length > 0 && (
                      <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <strong style={{ color: 'var(--gold)' }}>Action Modes:</strong>
                        {item.actions.map((a) => (
                          <div key={a.id}>
                            • <strong>{a.name}</strong> ({a.activation})
                            {a.damageFormula ? ` — ${a.damageFormula} ${a.damageType || ''}` : ''}
                            {a.range ? ` • Range: ${a.range}` : ''}
                            {a.notes ? ` — ${a.notes}` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span>Qty:</span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => updateItem(item.id, { quantity: Math.max(1, item.quantity - 1) })}
                      >
                        -
                      </button>
                      <strong>{item.quantity}</strong>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => updateItem(item.id, { quantity: item.quantity + 1 })}
                      >
                        +
                      </button>
                      {item.source && (
                        <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-dim)' }}>
                          Source: {item.source}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
              No items match this filter. Click <strong>Create Custom Item</strong> or <strong>Import 5e Item</strong>!
            </div>
          )}
        </div>
      </div>
    </>
  );
};
