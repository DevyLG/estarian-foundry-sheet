import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CloudDownload,
  Download,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  checkBrowserCompendiumUpdate,
  runBrowserCompendiumUpdate,
} from '../engine/browserCompendiumUpdater.ts';
import {
  apiCheckCompendiumUpdate,
  apiGetCompendiumUpdateStatus,
  apiStartCompendiumUpdate,
  type CompendiumReleaseCheck,
  type CompendiumUpdateStatus,
} from '../engine/desktopBridge.ts';
import type {
  CompendiumBackground,
  CompendiumClassFeature,
  CompendiumData,
  CompendiumFeat,
  CompendiumItem,
  CompendiumOptionalFeature,
  CompendiumSpecies,
  CompendiumSpell,
  FeatureItem,
  InventoryItem,
  ReplicatePlan,
  SpellItem,
} from '../types/character.ts';
import {
  compendiumClassFeatureToSheet,
  compendiumFeatToSheet,
  compendiumItemToSheet,
  compendiumOptToSheet,
  compendiumSpellToSheet,
} from '../engine/calculations.ts';
import { parseExternal5eJson } from '../engine/external5eParser.ts';

export type ImporterCategory =
  | 'spells'
  | 'items'
  | 'feats'
  | 'optionalFeatures'
  | 'classFeatures'
  | 'species'
  | 'backgrounds';

interface CompendiumImporterModalProps {
  compendium: CompendiumData;
  compendiumVersion: string;
  compendiumLoading?: boolean;
  desktopConnected: boolean;
  initialCategory?: ImporterCategory;
  onImportSpell: (sp: SpellItem) => void;
  onImportItem: (it: InventoryItem) => void;
  onImportAsPlan: (plan: ReplicatePlan) => void;
  onImportFeature: (f: FeatureItem) => void;
  onMergeExternalCompendium: (added: Partial<CompendiumData>, msg: string, rawFile?: { filename: string; content: Record<string, unknown> }) => void;
  onReloadDesktopCompendium: (version: string) => Promise<void>;
  onApplyBrowserCompendium: (data: CompendiumData, version: string) => Promise<void>;
  onClose: () => void;
}

type AnyEntry =
  | CompendiumSpell
  | CompendiumItem
  | CompendiumFeat
  | CompendiumOptionalFeature
  | CompendiumClassFeature
  | CompendiumSpecies
  | CompendiumBackground;

export const CompendiumImporterModal: React.FC<CompendiumImporterModalProps> = ({
  compendium,
  compendiumVersion,
  compendiumLoading = false,
  desktopConnected,
  initialCategory = 'spells',
  onImportSpell,
  onImportItem,
  onImportAsPlan,
  onImportFeature,
  onMergeExternalCompendium,
  onReloadDesktopCompendium,
  onApplyBrowserCompendium,
  onClose,
}) => {
  const [cat, setCat] = useState<ImporterCategory>(initialCategory);
  const [query, setQuery] = useState('');
  const [edFilter, setEdFilter] = useState<'all' | '2024' | '2014'>('2024');
  const [spellClass, setSpellClass] = useState<string>('Artificer');
  const [spellLevel, setSpellLevel] = useState<string>('all');
  const [itemTypeFilter, setItemTypeFilter] = useState<string>('all');
  const [magicOnly, setMagicOnly] = useState(false);
  const [classFilter, setClassFilter] = useState<string>('Artificer');
  const [selectedId, setSelectedId] = useState<string>('');
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<CompendiumReleaseCheck | null>(null);
  const [updateJob, setUpdateJob] = useState<CompendiumUpdateStatus | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const reloadRef = useRef(onReloadDesktopCompendium);
  reloadRef.current = onReloadDesktopCompendium;

  // Poll download/compile progress while a desktop 5etools GitHub release update is running
  useEffect(() => {
    if (!desktopConnected) return;
    if (!updateJob || (updateJob.state !== 'downloading' && updateJob.state !== 'compiling')) return;
    const id = window.setInterval(async () => {
      try {
        const st = await apiGetCompendiumUpdateStatus();
        setUpdateJob(st);
        if (st.state === 'done') {
          window.clearInterval(id);
          await reloadRef.current(st.version);
          setReleaseInfo((prev) =>
            prev ? { ...prev, installedVersion: st.version, updateAvailable: false } : prev,
          );
        } else if (st.state === 'error') {
          window.clearInterval(id);
        }
      } catch {
        window.clearInterval(id);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [desktopConnected, updateJob?.state]);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    const info = desktopConnected
      ? await apiCheckCompendiumUpdate(true)
      : await checkBrowserCompendiumUpdate(compendiumVersion);
    setReleaseInfo(info);
    setCheckingUpdate(false);
  };

  const handleDownloadUpdate = async () => {
    if (desktopConnected) {
      const st = await apiStartCompendiumUpdate();
      setUpdateJob(st);
      return;
    }
    const targetTag = releaseInfo?.latestVersion;
    if (!targetTag) return;
    try {
      const result = await runBrowserCompendiumUpdate(targetTag, (st) => setUpdateJob(st));
      await onApplyBrowserCompendium(result.compendium, result.version);
      setReleaseInfo((prev) =>
        prev ? { ...prev, installedVersion: result.version, updateAvailable: false } : prev,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setUpdateJob({
        state: 'error',
        percent: 0,
        message: `Update failed: ${msg}`,
        version: targetTag,
        error: msg,
      });
    }
  };

  const filteredList: AnyEntry[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchesQ = (name: string, desc: string, extra = '') =>
      !q || name.toLowerCase().includes(q) || extra.toLowerCase().includes(q) || desc.toLowerCase().includes(q);

    if (cat === 'spells') {
      return compendium.spells.filter((s) => {
        if (edFilter !== 'all' && s.ed !== edFilter) return false;
        if (spellClass !== 'all' && !s.classes.includes(spellClass)) return false;
        if (spellLevel !== 'all' && String(s.level) !== spellLevel) return false;
        return matchesQ(s.name, s.description, `${s.school} ${s.source}`);
      });
    }
    if (cat === 'items') {
      return compendium.items.filter((i) => {
        if (edFilter !== 'all' && i.ed !== edFilter) return false;
        if (itemTypeFilter !== 'all' && i.type !== itemTypeFilter) return false;
        if (magicOnly && !i.isMagic) return false;
        return matchesQ(i.name, i.description, `${i.rarity} ${i.source} ${i.properties.join(' ')}`);
      });
    }
    if (cat === 'feats') {
      return compendium.feats.filter(
        (f) => (edFilter === 'all' || f.ed === edFilter) && matchesQ(f.name, f.description, `${f.category} ${f.source}`),
      );
    }
    if (cat === 'optionalFeatures') {
      return compendium.optionalFeatures.filter(
        (o) =>
          (edFilter === 'all' || o.ed === edFilter) &&
          matchesQ(o.name, o.description, `${o.featureTypes.join(' ')} ${o.source}`),
      );
    }
    if (cat === 'classFeatures') {
      return compendium.classFeatures.filter((cf) => {
        if (edFilter !== 'all' && cf.ed !== edFilter) return false;
        if (classFilter !== 'all' && cf.className !== classFilter) return false;
        return matchesQ(cf.name, cf.description, `${cf.className} ${cf.subclassName} ${cf.source}`);
      });
    }
    if (cat === 'species') {
      return compendium.species.filter(
        (r) => (edFilter === 'all' || r.ed === edFilter) && matchesQ(r.name, r.description, r.source),
      );
    }
    return compendium.backgrounds.filter(
      (b) => (edFilter === 'all' || b.ed === edFilter) && matchesQ(b.name, b.description, b.source),
    );
  }, [cat, compendium, query, edFilter, spellClass, spellLevel, itemTypeFilter, magicOnly, classFilter]);

  const visibleList = filteredList.slice(0, 250);
  const selected = visibleList.find((x) => x.id === selectedId) || visibleList[0] || null;

  const handleImportSelected = () => {
    if (!selected) return;
    if (cat === 'spells') {
      onImportSpell(compendiumSpellToSheet(selected as CompendiumSpell));
    } else if (cat === 'items') {
      onImportItem(compendiumItemToSheet(selected as CompendiumItem));
    } else if (cat === 'feats') {
      onImportFeature(compendiumFeatToSheet(selected as CompendiumFeat));
    } else if (cat === 'optionalFeatures') {
      onImportFeature(compendiumOptToSheet(selected as CompendiumOptionalFeature));
    } else if (cat === 'classFeatures') {
      onImportFeature(compendiumClassFeatureToSheet(selected as CompendiumClassFeature));
    } else if (cat === 'species') {
      const sp = selected as CompendiumSpecies;
      onImportFeature({
        id: `race_${Date.now()}`,
        name: `${sp.name} Traits`,
        category: 'species',
        sourceLabel: `Species (${sp.source})`,
        description: sp.description,
      });
    } else {
      const bg = selected as CompendiumBackground;
      onImportFeature({
        id: `bg_${Date.now()}`,
        name: `${bg.name} (Background)`,
        category: 'background',
        sourceLabel: `Background (${bg.source})`,
        description: bg.description,
      });
    }
  };

  const handleImportAsReplicatePlan = () => {
    if (!selected || cat !== 'items') return;
    const it = selected as CompendiumItem;
    const converted = compendiumItemToSheet(it);
    const { id: _ignoreId, ...template } = converted;
    const plan: ReplicatePlan = {
      id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: it.name,
      minLevel: 2,
      rarity: it.rarity,
      requiresAttunement: it.reqAttune,
      active: false,
      summary: `${it.rarity} ${it.type}${it.reqAttune ? ' (Requires Attunement)' : ''} — Imported from ${it.source}.`,
      description: it.description,
      linkedItemTemplate: {
        ...template,
        name: `${it.name} (Replicated)`,
        equipped: true,
      },
    };
    onImportAsPlan(plan);
  };

  const handleUpload5eJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const { added, counts } = parseExternal5eJson(parsed);
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        if (total === 0) {
          setUploadStatus('No 5etools spell/item/feat/feature arrays found in that JSON file.');
          return;
        }
        const summary = Object.entries(counts)
          .filter(([, n]) => n > 0)
          .map(([k, n]) => `${n} ${k}`)
          .join(', ');
        setUploadStatus(`Loaded ${summary} from ${file.name}!`);
        onMergeExternalCompendium(added, `Loaded ${summary} into 5e Importer!`, {
          filename: file.name,
          content: parsed,
        });
      } catch {
        setUploadStatus('Could not parse JSON file. Make sure it is valid 5etools / Plutonium JSON.');
      }
    };
    reader.readAsText(file);
  };

  const tabs: { key: ImporterCategory; label: string; count: number }[] = [
    { key: 'spells', label: 'Spells', count: compendium.spells.length },
    { key: 'items', label: 'Items & Gear', count: compendium.items.length },
    { key: 'feats', label: 'Feats', count: compendium.feats.length },
    { key: 'optionalFeatures', label: 'Plans / Optional', count: compendium.optionalFeatures.length },
    { key: 'classFeatures', label: 'Class Features', count: compendium.classFeatures.length },
    { key: 'species', label: 'Species', count: compendium.species.length },
    { key: 'backgrounds', label: 'Backgrounds', count: compendium.backgrounds.length },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box modal-xl" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2>
              <BookOpen size={18} /> Plutonium-Style 5e Compendium Importer
            </h2>
            <span className="badge badge-gold">Data: {compendiumVersion}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-sapphire"
              onClick={handleCheckUpdates}
              disabled={checkingUpdate || updateJob?.state === 'downloading' || updateJob?.state === 'compiling'}
              title="Check https://github.com/5etools-mirror-3/5etools-src/releases for newer 5e content"
            >
              <RefreshCw size={12} /> {checkingUpdate ? 'Checking GitHub...' : 'Check 5etools Updates'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-gold"
              onClick={() => fileRef.current?.click()}
              title="Load any extra 5etools / Plutonium JSON file (homebrew or additional books)"
            >
              <Upload size={12} /> Load 5etools JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload5eJson(f);
                e.target.value = '';
              }}
            />
            <button type="button" className="btn btn-icon" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ overflow: 'hidden' }}>
          {/* 5etools GitHub Release Update Banner */}
          {(releaseInfo || updateJob) && (
            <div
              style={{
                padding: '8px 11px',
                borderRadius: 7,
                background: 'var(--bg-card)',
                border: '1px solid var(--sapphire)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                fontSize: 12,
              }}
            >
              {releaseInfo && !releaseInfo.ok && (
                <div style={{ color: 'var(--crimson-bright)' }}>
                  Could not reach GitHub releases: {releaseInfo.error}
                </div>
              )}
              {releaseInfo?.ok && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong>Latest 5etools Release:</strong>{' '}
                    <span className="badge badge-gold">{releaseInfo.latestVersion}</span>
                    {releaseInfo.publishedAt && (
                      <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>
                        (Published {releaseInfo.publishedAt.slice(0, 10)})
                      </span>
                    )}
                    {!releaseInfo.updateAvailable && (
                      <span className="badge badge-emerald" style={{ marginLeft: 8 }}>
                        Up to Date!
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-emerald"
                    onClick={handleDownloadUpdate}
                    disabled={updateJob?.state === 'downloading' || updateJob?.state === 'compiling'}
                  >
                    <CloudDownload size={13} />{' '}
                    {releaseInfo.updateAvailable
                      ? `Download & Install ${releaseInfo.latestVersion}${releaseInfo.assetSizeMb ? ` (${releaseInfo.assetSizeMb} MB)` : ''}`
                      : `Re-download ${releaseInfo.latestVersion}`}
                  </button>
                </div>
              )}
              {updateJob && updateJob.state !== 'idle' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color:
                        updateJob.state === 'error'
                          ? 'var(--crimson-bright)'
                          : updateJob.state === 'done'
                            ? 'var(--emerald)'
                            : 'var(--gold-bright)',
                    }}
                  >
                    {updateJob.message}
                  </div>
                  {(updateJob.state === 'downloading' || updateJob.state === 'compiling') && (
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${updateJob.percent}%`, background: 'var(--sapphire)' }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`btn btn-sm ${cat === t.key ? 'btn-gold' : ''}`}
                onClick={() => {
                  setCat(t.key);
                  setSelectedId('');
                }}
              >
                {t.label} <span style={{ opacity: 0.7 }}>({t.count})</span>
              </button>
            ))}
          </div>

          {/* Filters Row */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search
                size={13}
                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 28, paddingTop: 5, paddingBottom: 5, fontSize: 12 }}
                placeholder={`Search ${cat}... (e.g., Shield, Web, War Caster, Bag of Holding)`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </div>

            <select
              className="select"
              style={{ width: 150, padding: '5px 8px', fontSize: 12 }}
              value={edFilter}
              onChange={(e) => setEdFilter(e.target.value as 'all' | '2024' | '2014')}
            >
              <option value="2024">2024 Rules (XPHB/EFA)</option>
              <option value="all">All Editions (2024+2014)</option>
              <option value="2014">2014 Classic Only</option>
            </select>

            {cat === 'spells' && (
              <>
                <select
                  className="select"
                  style={{ width: 130, padding: '5px 8px', fontSize: 12 }}
                  value={spellClass}
                  onChange={(e) => setSpellClass(e.target.value)}
                >
                  <option value="Artificer">Artificer Spells</option>
                  <option value="all">All Classes</option>
                  <option value="Wizard">Wizard</option>
                  <option value="Cleric">Cleric</option>
                  <option value="Druid">Druid</option>
                  <option value="Paladin">Paladin</option>
                  <option value="Ranger">Ranger</option>
                  <option value="Bard">Bard</option>
                  <option value="Sorcerer">Sorcerer</option>
                  <option value="Warlock">Warlock</option>
                </select>
                <select
                  className="select"
                  style={{ width: 115, padding: '5px 8px', fontSize: 12 }}
                  value={spellLevel}
                  onChange={(e) => setSpellLevel(e.target.value)}
                >
                  <option value="all">All Levels</option>
                  <option value="0">Cantrips</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                    <option key={l} value={String(l)}>
                      Level {l}
                    </option>
                  ))}
                </select>
              </>
            )}

            {cat === 'items' && (
              <>
                <select
                  className="select"
                  style={{ width: 135, padding: '5px 8px', fontSize: 12 }}
                  value={itemTypeFilter}
                  onChange={(e) => setItemTypeFilter(e.target.value)}
                >
                  <option value="all">All Item Types</option>
                  <option value="weapon">Weapons</option>
                  <option value="equipment">Armor / Wondrous</option>
                  <option value="consumable">Potions / Scrolls</option>
                  <option value="tool">Tools</option>
                  <option value="container">Containers</option>
                  <option value="loot">Adventuring Gear</option>
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                  <input type="checkbox" checked={magicOnly} onChange={(e) => setMagicOnly(e.target.checked)} />
                  Magic Only
                </label>
              </>
            )}

            {cat === 'classFeatures' && (
              <select
                className="select"
                style={{ width: 140, padding: '5px 8px', fontSize: 12 }}
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
              >
                <option value="Artificer">Artificer</option>
                <option value="all">All Classes</option>
                {['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard'].map(
                  (cn) => (
                    <option key={cn} value={cn}>
                      {cn}
                    </option>
                  ),
                )}
              </select>
            )}
          </div>

          {uploadStatus && (
            <div style={{ fontSize: 11.5, color: 'var(--emerald)', fontWeight: 700 }}>{uploadStatus}</div>
          )}

          {/* Split Results + Preview */}
          <div className="importer-split">
            <div className="importer-list">
              <div
                style={{
                  padding: '5px 10px',
                  fontSize: 11,
                  color: 'var(--text-dim)',
                  borderBottom: '1px solid var(--border)',
                  background: 'var(--bg-card-alt)',
                }}
              >
                Showing {visibleList.length} of {filteredList.length} matching entries
              </div>
              {compendiumLoading && compendium.spells.length === 0 && (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--gold-bright)', fontSize: 12.5 }}>
                  Loading 5e compendium data...
                </div>
              )}
              {visibleList.map((entry) => {
                const isSel = selected?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`importer-row ${isSel ? 'selected' : ''}`}
                    onClick={() => setSelectedId(entry.id)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5 }}>{entry.name}</div>
                      <div style={{ fontSize: 10.8, color: 'var(--text-muted)' }}>
                        {cat === 'spells' &&
                          `${(entry as CompendiumSpell).level === 0 ? 'Cantrip' : `Level ${(entry as CompendiumSpell).level}`} ${(entry as CompendiumSpell).school}`}
                        {cat === 'items' &&
                          `${(entry as CompendiumItem).type} • ${(entry as CompendiumItem).rarity}${(entry as CompendiumItem).reqAttune ? ' • Attune' : ''}`}
                        {cat === 'feats' && (entry as CompendiumFeat).category}
                        {cat === 'optionalFeatures' && (entry as CompendiumOptionalFeature).featureTypes.join(', ')}
                        {cat === 'classFeatures' &&
                          `${(entry as CompendiumClassFeature).className}${(entry as CompendiumClassFeature).subclassName ? ` (${(entry as CompendiumClassFeature).subclassName})` : ''} Lvl ${(entry as CompendiumClassFeature).level}`}
                        {cat === 'species' && `Speed ${(entry as CompendiumSpecies).speed} ft.`}
                        {cat === 'backgrounds' && 'Background'}
                      </div>
                    </div>
                    <span className={`badge ${entry.ed === '2024' ? 'badge-gold' : ''}`}>{entry.source}</span>
                  </button>
                );
              })}
              {visibleList.length === 0 && (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                  No matches. Try switching Edition to &ldquo;All Editions&rdquo; or clearing filters!
                </div>
              )}
            </div>

            {/* Right Preview Panel */}
            <div className="importer-preview">
              {selected ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <h3 style={{ margin: 0, fontFamily: 'Georgia, serif', fontSize: 17, color: 'var(--gold-bright)' }}>
                        {selected.name}
                      </h3>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                        <span className={`badge ${selected.ed === '2024' ? 'badge-gold' : ''}`}>
                          {selected.source} ({selected.ed})
                        </span>
                        {cat === 'spells' && (
                          <>
                            <span className="badge badge-sapphire">
                              {(selected as CompendiumSpell).level === 0
                                ? 'Cantrip'
                                : `Level ${(selected as CompendiumSpell).level}`}{' '}
                              {(selected as CompendiumSpell).school}
                            </span>
                            {(selected as CompendiumSpell).concentration && (
                              <span className="badge badge-crimson">Concentration</span>
                            )}
                            {(selected as CompendiumSpell).ritual && (
                              <span className="badge badge-violet">Ritual</span>
                            )}
                          </>
                        )}
                        {cat === 'items' && (
                          <>
                            <span className={`badge rarity-${(selected as CompendiumItem).rarity.split(' ')[0]}`}>
                              {(selected as CompendiumItem).rarity}
                            </span>
                            {(selected as CompendiumItem).reqAttune && (
                              <span className="badge badge-gold">Requires Attunement</span>
                            )}
                            {(selected as CompendiumItem).weight > 0 && (
                              <span className="badge">{(selected as CompendiumItem).weight} lb.</span>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <button type="button" className="btn btn-gold" onClick={handleImportSelected}>
                        <Download size={13} /> Import to Estarian
                      </button>
                      {cat === 'items' && (selected as CompendiumItem).isMagic && (
                        <button
                          type="button"
                          className="btn btn-sm btn-sapphire"
                          onClick={handleImportAsReplicatePlan}
                          title="Add to Estarian's Replicate Magic Item Known Plans"
                        >
                          <Sparkles size={11} /> Add as Replicate Plan
                        </button>
                      )}
                    </div>
                  </div>

                  {cat === 'spells' && (
                    <div
                      style={{
                        fontSize: 11.5,
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        padding: '8px 10px',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: 4,
                      }}
                    >
                      <div>
                        <strong>Casting Time:</strong> {(selected as CompendiumSpell).castingTime}
                      </div>
                      <div>
                        <strong>Range:</strong> {(selected as CompendiumSpell).range}
                      </div>
                      <div>
                        <strong>Components:</strong> {(selected as CompendiumSpell).components}
                      </div>
                      <div>
                        <strong>Duration:</strong> {(selected as CompendiumSpell).duration}
                      </div>
                      {(selected as CompendiumSpell).classes.length > 0 && (
                        <div style={{ gridColumn: 'span 2', color: 'var(--text-muted)' }}>
                          <strong>Classes:</strong> {(selected as CompendiumSpell).classes.join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  {cat === 'items' && ((selected as CompendiumItem).damage || (selected as CompendiumItem).armor) && (
                    <div
                      style={{
                        fontSize: 11.5,
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border)',
                        borderRadius: 6,
                        padding: '8px 10px',
                      }}
                    >
                      {(selected as CompendiumItem).damage && (
                        <div>
                          <strong>Damage:</strong> {(selected as CompendiumItem).damage}{' '}
                          {(selected as CompendiumItem).damageType}
                          {(selected as CompendiumItem).versatileDamage
                            ? ` (Versatile ${(selected as CompendiumItem).versatileDamage})`
                            : ''}
                          {(selected as CompendiumItem).bonusWeapon
                            ? ` • +${(selected as CompendiumItem).bonusWeapon} magic bonus`
                            : ''}
                        </div>
                      )}
                      {(selected as CompendiumItem).armor && (
                        <div>
                          <strong>Armor:</strong> AC {(selected as CompendiumItem).armor!.base}
                          {(selected as CompendiumItem).armor!.bonus
                            ? ` + ${(selected as CompendiumItem).armor!.bonus}`
                            : ''}{' '}
                          ({(selected as CompendiumItem).armor!.kind})
                        </div>
                      )}
                      {(selected as CompendiumItem).properties.length > 0 && (
                        <div>
                          <strong>Properties:</strong> {(selected as CompendiumItem).properties.join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ fontSize: 12.5, color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                    {selected.description || 'No description provided.'}
                  </div>
                </>
              ) : (
                <div style={{ color: 'var(--text-muted)', padding: 20, textAlign: 'center' }}>
                  Select any entry on the left to preview &amp; import.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
