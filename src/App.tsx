import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookText,
  Package,
  Shield,
  Sliders,
  Zap,
} from 'lucide-react';
import {
  loadCompendiumIdb,
  loadHomebrewIdb,
  requestPersistentStorage,
  saveHomebrewIdb,
} from './engine/browserStorage.ts';
import { sendDiscordRollDirect, validateDiscordWebhookUrl } from './engine/discordBrowser.ts';
import { createEstarianDefault } from './data/estarianDefault.ts';
import {
  ABILITIES,
  SKILLS,
  applyLongRest,
  applyShortRest,
  computeCharacterStats,
  toggleReplicatePlan,
} from './engine/calculations.ts';
import {
  createLogEntry,
  evaluateDiceFormula,
  resolveFormulaTokens,
  rollD20,
} from './engine/dice.ts';
import {
  apiDeleteActor,
  apiListActors,
  apiLoadActor,
  apiLoadCachedCompendium,
  apiLoadHomebrewFiles,
  apiOpenDataFolder,
  apiSaveActor,
  apiSaveActorKeepalive,
  apiSaveHomebrewFile,
  apiSaveSettings,
  apiSendDiscordRoll,
  checkDesktopStatus,
  type ActorSummary,
  type DesktopSettings,
  type DesktopStatus,
} from './engine/desktopBridge.ts';
import { parseExternal5eJson } from './engine/external5eParser.ts';
import { buildFoundryActorJson } from './engine/foundryExport.ts';
import type {
  AbilityKey,
  CharacterSheet,
  CompanionAction,
  CompendiumData,
  FeatureItem,
  InventoryItem,
  ProficiencyLevel,
  ReplicatePlan,
  RollLogEntry,
  RollMode,
  SpellItem,
} from './types/character.ts';
import { SheetHeader } from './components/SheetHeader.tsx';
import { CharacterSidebar } from './components/CharacterSidebar.tsx';
import { DetailsTab } from './components/DetailsTab.tsx';
import { InventoryTab } from './components/InventoryTab.tsx';
import { FeaturesCompanionTab } from './components/FeaturesCompanionTab.tsx';
import { SpellsTab } from './components/SpellsTab.tsx';
import { EffectsTab } from './components/EffectsTab.tsx';
import { BiographyTab } from './components/BiographyTab.tsx';
import { DiceLogDrawer } from './components/DiceLogDrawer.tsx';
import { ItemEditorModal } from './components/ItemEditorModal.tsx';
import { SpellEditorModal } from './components/SpellEditorModal.tsx';
import { FeatureEditorModal } from './components/FeatureEditorModal.tsx';
import {
  CompendiumImporterModal,
  type ImporterCategory,
} from './components/CompendiumImporterModal.tsx';
import { RestModal } from './components/RestModal.tsx';
import { ActorsDirectoryModal } from './components/ActorsDirectoryModal.tsx';
import { PrintSheetView } from './components/PrintSheetView.tsx';

const STORAGE_KEY = 'estarian_foundry_sheet_v1';
const ACTORS_INDEX_KEY = 'estarian_foundry_actors_v1';
const THEME_KEY = 'estarian_foundry_theme';
const SETTINGS_KEY = 'estarian_foundry_settings_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const EMPTY_COMPENDIUM: CompendiumData = {
  meta: { builtAt: '', source: 'Loading', version: 'loading' },
  spells: [],
  items: [],
  feats: [],
  optionalFeatures: [],
  classFeatures: [],
  species: [],
  backgrounds: [],
};

function loadSavedSettings(): DesktopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
      return {
        discordWebhookUrl: typeof parsed.discordWebhookUrl === 'string' ? parsed.discordWebhookUrl : '',
        discordAutoSend: Boolean(parsed.discordAutoSend),
        lastActorId: typeof parsed.lastActorId === 'string' ? parsed.lastActorId : 'estarian-battlesmith-5',
      };
    }
  } catch {
    // ignore
  }
  return {
    discordWebhookUrl: '',
    discordAutoSend: false,
    lastActorId: 'estarian-battlesmith-5',
  };
}

function mergeHomebrewIntoCompendium(
  baseComp: CompendiumData,
  hbFiles: Array<{ filename: string; content: Record<string, unknown> }>,
): CompendiumData {
  if (hbFiles.length === 0) return baseComp;
  const merged: Partial<CompendiumData> = {
    spells: [],
    items: [],
    feats: [],
    optionalFeatures: [],
    classFeatures: [],
  };
  for (const hf of hbFiles) {
    const { added } = parseExternal5eJson(hf.content);
    merged.spells!.push(...(added.spells || []));
    merged.items!.push(...(added.items || []));
    merged.feats!.push(...(added.feats || []));
    merged.optionalFeatures!.push(...(added.optionalFeatures || []));
    merged.classFeatures!.push(...(added.classFeatures || []));
  }
  return {
    ...baseComp,
    spells: [...(merged.spells || []), ...baseComp.spells],
    items: [...(merged.items || []), ...baseComp.items],
    feats: [...(merged.feats || []), ...baseComp.feats],
    optionalFeatures: [...(merged.optionalFeatures || []), ...baseComp.optionalFeatures],
    classFeatures: [...(merged.classFeatures || []), ...baseComp.classFeatures],
  };
}

type TabKey = 'details' | 'inventory' | 'features' | 'spells' | 'effects' | 'biography';

function loadSavedCharacter(): CharacterSheet {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CharacterSheet;
      if (parsed && parsed.name && parsed.abilities && parsed.companion) {
        return parsed;
      }
    }
  } catch {
    // fallback to default
  }
  return createEstarianDefault();
}

function loadLocalActorsMap(): Record<string, CharacterSheet> {
  try {
    const raw = localStorage.getItem(ACTORS_INDEX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, CharacterSheet>;
      if (parsed && Object.keys(parsed).length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const def = loadSavedCharacter();
  return { [def.id]: def };
}

function summarizeLocalActors(map: Record<string, CharacterSheet>): ActorSummary[] {
  return Object.values(map).map((c) => ({
    id: c.id,
    name: c.name,
    subtitle: `${c.subclassName} ${c.className} • ${c.species}`,
    level: c.level,
  }));
}

export const App: React.FC = () => {
  const [char, setChar] = useState<CharacterSheet>(loadSavedCharacter);
  const [compendium, setCompendium] = useState<CompendiumData>(EMPTY_COMPENDIUM);
  const [compendiumLoading, setCompendiumLoading] = useState(true);
  const [storagePersisted, setStoragePersisted] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('details');
  const [editMode, setEditMode] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark',
  );
  const [showDiceDrawer, setShowDiceDrawer] = useState(true);
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [rollLog, setRollLog] = useState<RollLogEntry[]>([]);
  const [toast, setToast] = useState<string>('');

  // Desktop Foundry Backend state
  const [desktopStatus, setDesktopStatus] = useState<DesktopStatus | null>(null);
  const [compendiumVersion, setCompendiumVersion] = useState<string>('Loading...');
  const [settings, setSettings] = useState<DesktopSettings>(loadSavedSettings);
  const [actors, setActors] = useState<ActorSummary[]>(() => summarizeLocalActors(loadLocalActorsMap()));
  const desktopLoadedRef = useRef(false);
  const latestCharRef = useRef(char);
  latestCharRef.current = char;
  const dirtyDiskRef = useRef(false);

  const fetchBundledCompendium = async (): Promise<CompendiumData> => {
    try {
      const res = await fetch('/compendium-default.json');
      if (res.ok) {
        const data = (await res.json()) as CompendiumData;
        if (data && Array.isArray(data.spells)) return data;
      }
    } catch {
      // ignore fetch error
    }
    return EMPTY_COMPENDIUM;
  };

  const loadDesktopCompendiumAndHomebrew = async (versionLabel?: string) => {
    const cached = await apiLoadCachedCompendium();
    const baseComp: CompendiumData = cached || (await fetchBundledCompendium());
    const hbFiles = await apiLoadHomebrewFiles();
    setCompendium(mergeHomebrewIntoCompendium(baseComp, hbFiles));
    if (versionLabel) {
      setCompendiumVersion(versionLabel);
    }
    setCompendiumLoading(false);
  };

  const applyBrowserCompendium = async (data: CompendiumData, versionLabel: string) => {
    const hbFiles = await loadHomebrewIdb();
    setCompendium(mergeHomebrewIntoCompendium(data, hbFiles));
    setCompendiumVersion(versionLabel);
    setCompendiumLoading(false);
    notify(`5e Compendium updated & saved offline (${versionLabel})!`);
  };

  // Modals
  const [editingItem, setEditingItem] = useState<InventoryItem | null | undefined>(undefined);
  const [editingSpell, setEditingSpell] = useState<SpellItem | null | undefined>(undefined);
  const [editingFeature, setEditingFeature] = useState<FeatureItem | null | undefined>(undefined);
  const [importerCat, setImporterCat] = useState<ImporterCategory | null>(null);
  const [restMode, setRestMode] = useState<'short' | 'long' | null>(null);
  const [showActorsModal, setShowActorsModal] = useState(false);

  const stats = useMemo(() => computeCharacterStats(char), [char]);

  // Detect Foundry Desktop Python backend OR initialize PWA offline IndexedDB storage
  useEffect(() => {
    let alive = true;
    (async () => {
      const status = await checkDesktopStatus();
      if (!alive) return;
      if (status) {
        setDesktopStatus(status);
        setSettings(status.settings);
        if (status.compendiumVersion) {
          setCompendiumVersion(status.compendiumVersion);
        }

        // Load actors from data/actors/ (seed Estarian on first desktop launch)
        let list = await apiListActors();
        if (list.length === 0) {
          const seed = loadSavedCharacter();
          await apiSaveActor(seed);
          list = await apiListActors();
        }
        if (!alive) return;
        setActors(list);

        const targetId =
          list.find((a) => a.id === status.settings.lastActorId)?.id || list[0]?.id;
        if (targetId) {
          const loaded = await apiLoadActor(targetId);
          if (alive && loaded) {
            setChar(loaded);
          }
        }
        desktopLoadedRef.current = true;

        // Load updated 5etools compendium cache (if downloaded) + auto-load data/homebrew/*.json
        await loadDesktopCompendiumAndHomebrew(status.compendiumVersion);
        return;
      }

      // PWA / Web App mode: request persistent storage, load IndexedDB cache or bundled default compendium
      const persisted = await requestPersistentStorage();
      if (alive) setStoragePersisted(persisted);

      const storedComp = await loadCompendiumIdb();
      const baseComp = storedComp ? storedComp.data : await fetchBundledCompendium();
      const ver = storedComp ? storedComp.version : baseComp.meta?.version || 'Bundled (5etools)';
      const hbFiles = await loadHomebrewIdb();
      if (!alive) return;
      setCompendium(mergeHomebrewIntoCompendium(baseComp, hbFiles));
      setCompendiumVersion(storedComp ? ver : 'Bundled (5etools)');
      setCompendiumLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Capture browser PWA install prompt (Opera, Edge, Chrome)
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPromptEvent(null);
      notify('App installed! Launch it anytime from your desktop or Start menu.');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Auto-save to localStorage AND debounced disk save when connected to Desktop backend
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(char));
      const map = loadLocalActorsMap();
      map[char.id] = char;
      localStorage.setItem(ACTORS_INDEX_KEY, JSON.stringify(map));
      if (!desktopStatus) {
        setActors(summarizeLocalActors(map));
      }
    } catch {
      // ignore storage quota errors
    }

    if (desktopStatus && desktopLoadedRef.current) {
      dirtyDiskRef.current = true;
      const timer = window.setTimeout(async () => {
        await apiSaveActor(char);
        dirtyDiskRef.current = false;
        const list = await apiListActors();
        setActors(list);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [char, desktopStatus]);

  // Flush any pending debounced disk write immediately if window closes within 350ms
  useEffect(() => {
    if (!desktopStatus) return;
    const onBeforeUnload = () => {
      if (dirtyDiskRef.current && desktopLoadedRef.current) {
        apiSaveActorKeepalive(latestCharRef.current);
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [desktopStatus]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 3400);
  };

  const pushLog = (entry: Omit<RollLogEntry, 'id' | 'timestamp'>) => {
    const created = createLogEntry(entry);
    setRollLog((prev) => [created, ...prev].slice(0, 80));
    if (!showDiceDrawer) setShowDiceDrawer(true);
    if (settings.discordWebhookUrl && settings.discordAutoSend) {
      if (desktopStatus) {
        void apiSendDiscordRoll(created);
      } else {
        void sendDiscordRollDirect(settings.discordWebhookUrl, created);
      }
    }
  };

  const effectiveMode = (override?: RollMode): RollMode => {
    if (rollMode !== 'normal') return rollMode;
    return override || 'normal';
  };

  const exhaustNote = stats.exhaustionPenalty < 0 ? `Exhaustion ${stats.exhaustionPenalty}` : '';

  const tokenMap = (modOverride?: number) => ({
    mod: modOverride ?? stats.mods[char.spellcastingAbility],
    str: stats.mods.str,
    dex: stats.mods.dex,
    con: stats.mods.con,
    int: stats.mods.int,
    wis: stats.mods.wis,
    cha: stats.mods.cha,
    pb: stats.pb,
  });

  // === ROLL HANDLERS ===
  const handleRollAbility = (ab: AbilityKey) => {
    const label = ABILITIES.find((a) => a.key === ab)?.label || ab.toUpperCase();
    const mode = effectiveMode();
    const res = rollD20(stats.mods[ab] + stats.exhaustionPenalty, mode);
    pushLog({
      actor: char.name,
      title: `${label} Check`,
      subtitle: exhaustNote || undefined,
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleRollSave = (ab: AbilityKey) => {
    const label = ABILITIES.find((a) => a.key === ab)?.label || ab.toUpperCase();
    const mode = effectiveMode();
    const res = rollD20(stats.saves[ab], mode);
    pushLog({
      actor: char.name,
      title: `${label} Saving Throw`,
      subtitle: exhaustNote || undefined,
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleRollSkill = (skillKey: string, skillMode?: RollMode) => {
    const def = SKILLS.find((s) => s.key === skillKey);
    const comp = stats.skills[skillKey];
    if (!def || !comp) return;
    const mode = effectiveMode(skillMode);
    const res = rollD20(comp.mod, mode);
    const parts = [
      mode === 'dis' && skillKey === 'stealth' ? 'Scale Mail Stealth Disadvantage' : 'Skill Check',
      exhaustNote,
    ].filter(Boolean);
    pushLog({
      actor: char.name,
      title: `${def.name} (${def.ability.toUpperCase()})`,
      subtitle: parts.join(' • '),
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleRollTool = (toolName: string, ability: AbilityKey, prof: ProficiencyLevel) => {
    const mod = stats.mods[ability] + Math.floor(stats.pb * prof) + stats.exhaustionPenalty;
    const mode = effectiveMode();
    const res = rollD20(mod, mode);
    pushLog({
      actor: char.name,
      title: `${toolName} Check`,
      subtitle: [`${ability.toUpperCase()} Tool Check`, exhaustNote].filter(Boolean).join(' • '),
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleRollInitiative = () => {
    const mode = effectiveMode();
    const res = rollD20(stats.initiative, mode);
    pushLog({
      actor: char.name,
      title: 'Initiative',
      subtitle: exhaustNote || undefined,
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleRollItemAction = (item: InventoryItem, actionIdx: number) => {
    const act = item.actions[actionIdx];
    if (!act) return;

    // Spend charges if configured (and sync Leyden Cell <-> Lightning Bolt!)
    if (act.chargeCost && act.chargeCost > 0 && item.charges) {
      if (item.charges.value < act.chargeCost) {
        notify(`Not enough ${item.charges.label} left on ${item.name}!`);
        return;
      }
      const nextChargeVal = Math.max(0, item.charges.value - act.chargeCost);
      setChar((c) => ({
        ...c,
        inventory: c.inventory.map((x) =>
          x.id === item.id && x.charges
            ? { ...x, charges: { ...x.charges, value: nextChargeVal } }
            : x,
        ),
        spells:
          item.id === 'item_leyden_cell'
            ? c.spells.map((s) =>
                s.id === 'sp_lightning_bolt' && s.uses
                  ? { ...s, uses: { ...s.uses, value: nextChargeVal } }
                  : s,
              )
            : c.spells,
      }));
    }

    const atkAb = act.attackAbility;
    const modForDmg =
      atkAb && atkAb !== 'none' && atkAb !== 'spell'
        ? stats.mods[atkAb]
        : stats.mods[char.spellcastingAbility];
    const resolvedDmg = act.damageFormula ? resolveFormulaTokens(act.damageFormula, tokenMap(modForDmg)) : '';

    if (atkAb && atkAb !== 'none') {
      const atkBonus =
        (atkAb === 'spell'
          ? stats.spellAttackBonus
          : stats.mods[atkAb] + stats.pb + stats.globalAttackBonus + stats.exhaustionPenalty) +
        (act.attackBonus || 0);
      const mode = effectiveMode();
      const res = rollD20(atkBonus, mode);
      pushLog({
        actor: char.name,
        title: `${act.name}`,
        subtitle: [`${item.name} • ${act.activation}`, exhaustNote].filter(Boolean).join(' • '),
        formula: res.formula,
        mode,
        total: res.total,
        rolls: res.rolls,
        keptRolls: res.keptRolls,
        isCrit: res.isCrit,
        isFumble: res.isFumble,
        notes: act.notes,
        followUpDamage: resolvedDmg
          ? { label: `${act.name} Damage`, formula: resolvedDmg, damageType: act.damageType }
          : undefined,
      });
    } else if (resolvedDmg) {
      const res = evaluateDiceFormula(resolvedDmg);
      pushLog({
        actor: char.name,
        title: `${act.name}`,
        subtitle: act.saveAbility
          ? `${item.name} • ${act.saveAbility.toUpperCase()} Save DC ${act.saveDcOverride || stats.spellSaveDC}`
          : item.name,
        formula: res.formula,
        mode: 'normal',
        total: res.total,
        rolls: res.rolls,
        damageType: act.damageType,
        notes: act.notes,
      });
    } else {
      pushLog({
        actor: char.name,
        title: `${act.name}`,
        subtitle: `${item.name} • ${act.activation}`,
        formula: '',
        mode: 'normal',
        total: 0,
        rolls: [],
        notes: act.notes || item.description,
      });
    }
  };

  const handleCastSpell = (sp: SpellItem, spendSlot = false) => {
    if (spendSlot && sp.level > 0 && sp.preparationMode !== 'item') {
      const curSlot = char.spellSlots[sp.level];
      if (!curSlot || curSlot.value <= 0) {
        notify(`No Level ${sp.level} Energy Cells remaining!`);
        return;
      }
      setChar((c) => ({
        ...c,
        spellSlots: {
          ...c.spellSlots,
          [sp.level]: { ...c.spellSlots[sp.level], value: c.spellSlots[sp.level].value - 1 },
        },
        concentratingOn: sp.concentration ? sp.name : c.concentratingOn,
      }));
    } else if ((sp.preparationMode === 'item' || sp.preparationMode === 'innate') && sp.uses) {
      if (sp.uses.value <= 0) {
        notify(
          sp.preparationMode === 'innate'
            ? `0 free 1/LR uses left for ${sp.name} — use "Cast (-1 Cell)" to cast with a spell slot!`
            : `No charges remaining for ${sp.name}!`,
        );
        return;
      }
      const nextUses = Math.max(0, sp.uses.value - 1);
      setChar((c) => ({
        ...c,
        spells: c.spells.map((x) =>
          x.id === sp.id && x.uses ? { ...x, uses: { ...x.uses, value: nextUses } } : x,
        ),
        inventory:
          sp.id === 'sp_lightning_bolt'
            ? c.inventory.map((it) =>
                it.id === 'item_leyden_cell' && it.charges
                  ? { ...it, charges: { ...it.charges, value: nextUses } }
                  : it,
              )
            : c.inventory,
        concentratingOn: sp.concentration ? sp.name : c.concentratingOn,
      }));
    } else if (sp.concentration) {
      setChar((c) => ({ ...c, concentratingOn: sp.name }));
    }

    const title = sp.gadgetName ? `${sp.name} (${sp.gadgetName})` : sp.name;
    const resolvedRoll = sp.rollFormula ? resolveFormulaTokens(sp.rollFormula, tokenMap()) : '';

    if (sp.attackType === 'msak' || sp.attackType === 'rsak') {
      const mode = effectiveMode();
      const res = rollD20(stats.spellAttackBonus, mode);
      pushLog({
        actor: char.name,
        title,
        subtitle: [`Spell Attack • ${sp.range}`, exhaustNote].filter(Boolean).join(' • '),
        formula: res.formula,
        mode,
        total: res.total,
        rolls: res.rolls,
        keptRolls: res.keptRolls,
        isCrit: res.isCrit,
        isFumble: res.isFumble,
        followUpDamage: resolvedRoll
          ? { label: `${sp.name} Damage`, formula: resolvedRoll, damageType: sp.damageType }
          : undefined,
      });
    } else if (resolvedRoll) {
      const res = evaluateDiceFormula(resolvedRoll);
      pushLog({
        actor: char.name,
        title,
        subtitle:
          sp.attackType === 'save' && sp.saveAbility
            ? `${sp.saveAbility.toUpperCase()} Save DC ${stats.spellSaveDC} • ${sp.range}`
            : sp.attackType === 'heal'
              ? `Healing • ${sp.range}`
              : sp.castingTime,
        formula: res.formula,
        mode: 'normal',
        total: res.total,
        rolls: res.rolls,
        damageType: sp.damageType,
      });
    } else {
      pushLog({
        actor: char.name,
        title,
        subtitle:
          sp.attackType === 'save' && sp.saveAbility
            ? `${sp.saveAbility.toUpperCase()} Save DC ${stats.spellSaveDC} • ${sp.range}`
            : `${sp.castingTime} • ${sp.range}`,
        formula: '',
        mode: 'normal',
        total: 0,
        rolls: [],
        notes: sp.description,
      });
    }
  };

  const handleRollCompanionAction = (act: CompanionAction) => {
    const resolved = act.damageFormula ? resolveFormulaTokens(act.damageFormula, tokenMap(stats.mods.int)) : '';

    if (act.id === 'c_repair') {
      if (char.companion.repairUses <= 0) {
        notify(`${char.companion.name} has 0 Repair uses remaining until Long Rest!`);
        return;
      }
      const res = evaluateDiceFormula(resolved || stats.companion.repairFormula);
      setChar((c) => ({
        ...c,
        companion: {
          ...c.companion,
          repairUses: Math.max(0, c.companion.repairUses - 1),
          hpCurrent: Math.min(stats.companion.hpMax, c.companion.hpCurrent + res.total),
        },
      }));
      pushLog({
        actor: char.companion.name,
        title: 'Repair (Self / Construct)',
        subtitle: `Restored +${res.total} HP`,
        formula: res.formula,
        mode: 'normal',
        total: res.total,
        rolls: res.rolls,
        damageType: 'Construct HP',
      });
      return;
    }

    if (act.attackFormula === 'spell') {
      const mode = effectiveMode();
      const res = rollD20(stats.companion.rendAttack, mode);
      pushLog({
        actor: char.companion.name,
        title: act.name,
        subtitle: 'Steel Defender Melee Attack (5 ft.)',
        formula: res.formula,
        mode,
        total: res.total,
        rolls: res.rolls,
        keptRolls: res.keptRolls,
        isCrit: res.isCrit,
        isFumble: res.isFumble,
        notes: act.notes,
        followUpDamage: resolved
          ? { label: `${act.name} Damage`, formula: resolved, damageType: act.damageType }
          : undefined,
      });
    } else {
      pushLog({
        actor: char.companion.name,
        title: act.name,
        subtitle: act.kind.toUpperCase(),
        formula: '',
        mode: 'normal',
        total: 0,
        rolls: [],
        notes: act.description,
      });
    }
  };

  const handleRollCompanionCheck = (ab: AbilityKey) => {
    const label = ABILITIES.find((a) => a.key === ab)?.label || ab.toUpperCase();
    const mode = effectiveMode();
    const res = rollD20(stats.companion.saves[ab], mode);
    pushLog({
      actor: char.companion.name,
      title: `${label} Check / Save (Steel Bond +${stats.companion.pb})`,
      formula: res.formula,
      mode,
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleHealCompanionMending = () => {
    const res = evaluateDiceFormula('2d6');
    setChar((c) => ({
      ...c,
      companion: {
        ...c.companion,
        hpCurrent: Math.min(stats.companion.hpMax, c.companion.hpCurrent + res.total),
      },
    }));
    pushLog({
      actor: char.name,
      title: `Mending → ${char.companion.name}`,
      subtitle: 'Micro-Welder (1 min) heals Construct',
      formula: res.formula,
      mode: 'normal',
      total: res.total,
      rolls: res.rolls,
      damageType: 'Construct HP',
    });
  };

  const handleFabricateTinkerItem = (itemName: string) => {
    const feat = char.features.find((f) => f.id === 'feat_tinkers_magic');
    if (!feat?.uses || feat.uses.value <= 0) {
      notify("No Tinker's Magic uses remaining until Long Rest!");
      return;
    }
    const fabricated: InventoryItem = {
      id: `tinker_${Date.now()}`,
      name: `${itemName} (Tinker's Magic)`,
      type: 'loot',
      rarity: 'common',
      isMagic: false,
      quantity: 1,
      weight: 1,
      valueGp: 0,
      equipped: false,
      requiresAttunement: false,
      attuned: false,
      properties: ["Tinker's Magic", 'Lasts until Long Rest'],
      actions: [],
      description: `Fabricated via Tinker's Magic (Magic action w/ Tinker's Tools). Vanishes when Estarian finishes his next Long Rest.`,
      source: 'EFA',
    };
    setChar((c) => ({
      ...c,
      features: c.features.map((f) =>
        f.id === 'feat_tinkers_magic' && f.uses
          ? { ...f, uses: { ...f.uses, value: Math.max(0, f.uses.value - 1) } }
          : f,
      ),
      inventory: [fabricated, ...c.inventory],
    }));
    pushLog({
      actor: char.name,
      title: `Tinker's Magic: ${itemName}`,
      subtitle: 'Fabricated mundane item (lasts until Long Rest)',
      formula: '',
      mode: 'normal',
      total: 0,
      rolls: [],
      notes: `Added "${fabricated.name}" to Inventory.`,
    });
    notify(`Fabricated ${itemName} and added to Inventory!`);
  };

  const handleTogglePlan = (planId: string) => {
    const plan = char.replicatePlans.find((p) => p.id === planId);
    if (!plan) return;
    if (!plan.active && !char.replicateIgnoreCap && stats.activeReplicateCount >= char.replicateMaxActive) {
      notify(
        `Already at ${char.replicateMaxActive}/${char.replicateMaxActive} active plans! Deactivate one first (or enable DM Override).`,
      );
      return;
    }
    setChar((c) => toggleReplicatePlan(c, planId));
    notify(plan.active ? `Deactivated ${plan.name}` : `Activated ${plan.name} (added to Inventory!)`);
  };

  const handleCustomRoll = (formula: string, label?: string) => {
    const res = evaluateDiceFormula(formula);
    pushLog({
      actor: char.name,
      title: label || `Custom Roll`,
      formula: res.formula,
      mode: 'normal',
      total: res.total,
      rolls: res.rolls,
      keptRolls: res.keptRolls,
      isCrit: res.isCrit,
      isFumble: res.isFumble,
    });
  };

  const handleFollowUpDamage = (label: string, formula: string, damageType?: string, crit = false) => {
    const res = evaluateDiceFormula(formula, crit);
    pushLog({
      actor: char.name,
      title: label,
      formula: res.formula,
      mode: 'normal',
      total: res.total,
      rolls: res.rolls,
      damageType,
    });
  };

  // === ACTORS DIRECTORY & EXPORTS ===
  const downloadJson = (data: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    downloadJson(char, `${char.name.replace(/\s+/g, '_')}_Level${char.level}_Sheet.json`);
    notify('Exported Character Sheet JSON!');
  };

  const handleExportFoundryJson = () => {
    const foundryActor = buildFoundryActorJson(char);
    downloadJson(foundryActor, `fvtt-Actor-${char.name.replace(/\s+/g, '_')}.json`);
    notify('Exported Foundry VTT dnd5e Actor JSON (Import Data in Foundry)!');
  };

  const handleImportJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Record<string, unknown>;
        const looksLikeFoundryExport = Boolean(parsed?.type === 'character' && parsed?.system && Array.isArray(parsed?.items));
        if (looksLikeFoundryExport) {
          notify('That is a Foundry VTT export (import it inside Foundry VTT, or use a native Sheet Backup JSON here).');
          return;
        }
        const sheet = parsed as unknown as CharacterSheet;
        const valid =
          sheet &&
          typeof sheet.name === 'string' &&
          sheet.abilities &&
          typeof sheet.abilities.int === 'number' &&
          sheet.hp &&
          typeof sheet.hp.max === 'number' &&
          sheet.companion &&
          Array.isArray(sheet.inventory) &&
          Array.isArray(sheet.spells) &&
          Array.isArray(sheet.features);
        if (valid) {
          if (!sheet.id) sheet.id = `actor_${Date.now()}`;
          if (desktopStatus && dirtyDiskRef.current) {
            await apiSaveActor(char);
            dirtyDiskRef.current = false;
          }
          setChar(sheet);
          if (desktopStatus) {
            await apiSaveActor(sheet);
            setActors(await apiListActors());
          }
          notify(`Loaded character "${sheet.name}"!`);
        } else {
          notify('Invalid character sheet JSON file (missing required sheet fields).');
        }
      } catch {
        notify('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleSelectActor = async (id: string) => {
    if (desktopStatus) {
      if (dirtyDiskRef.current) {
        await apiSaveActor(char);
        dirtyDiskRef.current = false;
      }
      const loaded = await apiLoadActor(id);
      if (loaded) {
        setChar(loaded);
        await apiSaveSettings({ lastActorId: id });
        setShowActorsModal(false);
        notify(`Switched to "${loaded.name}"!`);
      }
    } else {
      const map = loadLocalActorsMap();
      if (map[id]) {
        setChar(map[id]);
        setShowActorsModal(false);
        notify(`Switched to "${map[id].name}"!`);
      }
    }
  };

  const handleCreateNewActor = async (name: string) => {
    if (desktopStatus && dirtyDiskRef.current) {
      await apiSaveActor(char);
      dirtyDiskRef.current = false;
    }
    const base = createEstarianDefault();
    const fresh: CharacterSheet = {
      ...base,
      id: `actor_${Date.now()}`,
      name,
      level: 1,
      xp: 0,
      xpNext: 300,
      inventory: [],
      features: [],
      spells: [],
      replicatePlans: [],
      effects: [],
      biography: {
        ...base.biography,
        appearance: '',
        backstory: '',
        allies: '',
        notes: '',
      },
    };
    setChar(fresh);
    if (desktopStatus) {
      await apiSaveActor(fresh);
      await apiSaveSettings({ lastActorId: fresh.id });
      setActors(await apiListActors());
    }
    setShowActorsModal(false);
    notify(`Created new actor "${name}"!`);
  };

  const handleDuplicateCurrent = async () => {
    if (desktopStatus && dirtyDiskRef.current) {
      await apiSaveActor(char);
      dirtyDiskRef.current = false;
    }
    const copy: CharacterSheet = {
      ...structuredClone(char),
      id: `actor_${Date.now()}`,
      name: `${char.name} (Copy)`,
    };
    setChar(copy);
    if (desktopStatus) {
      await apiSaveActor(copy);
      await apiSaveSettings({ lastActorId: copy.id });
      setActors(await apiListActors());
    }
    notify(`Duplicated as "${copy.name}"!`);
  };

  const handleDeleteActor = async (id: string) => {
    if (actors.length <= 1) return;
    if (!window.confirm('Delete this character sheet?')) return;
    if (desktopStatus) {
      await apiDeleteActor(id);
      const nextList = await apiListActors();
      setActors(nextList);
      if (char.id === id && nextList[0]) {
        const nextChar = await apiLoadActor(nextList[0].id);
        if (nextChar) setChar(nextChar);
      }
    } else {
      const map = loadLocalActorsMap();
      delete map[id];
      localStorage.setItem(ACTORS_INDEX_KEY, JSON.stringify(map));
      const nextList = summarizeLocalActors(map);
      setActors(nextList);
      if (char.id === id && nextList[0]) {
        setChar(map[nextList[0].id]);
      }
    }
    notify('Deleted actor.');
  };

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPromptEvent(null);
      }
    } catch {
      // ignore
    }
  };

  const handleSaveAllToFolder = async () => {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: () => Promise<{
          getFileHandle: (name: string, opts: { create: boolean }) => Promise<{
            createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
          }>;
        }>;
      }
    ).showDirectoryPicker;
    if (!picker) {
      notify('Your browser does not support folder picking — use Backup Sheet JSON instead.');
      return;
    }
    try {
      const dir = await picker();
      const map = loadLocalActorsMap();
      const entries = Object.values(map);
      for (const actor of entries) {
        const safe = actor.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50) || actor.id;
        const fh = await dir.getFileHandle(`${safe}.json`, { create: true });
        const writable = await fh.createWritable();
        await writable.write(JSON.stringify(actor, null, 2));
        await writable.close();
      }
      notify(`Saved ${entries.length} character sheet(s) to folder!`);
    } catch {
      // user cancelled or permission denied
    }
  };

  const handleSaveDesktopSettings = async (patch: Partial<DesktopSettings>) => {
    const merged = { ...settings, ...patch };
    if (merged.discordWebhookUrl && validateDiscordWebhookUrl(merged.discordWebhookUrl) === null) {
      notify('Invalid Discord Webhook URL. Expected https://discord.com/api/webhooks/<id>/<token>');
      return;
    }
    if (desktopStatus) {
      const res = await apiSaveSettings(merged);
      if (!res.ok) {
        notify(`Settings error: ${res.error || 'Could not save settings'}`);
        return;
      }
      if (res.settings) setSettings(res.settings);
    } else {
      setSettings(merged);
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
    }
    notify('Saved settings!');
  };

  const handleSendToDiscord = async (entry: RollLogEntry) => {
    if (!settings.discordWebhookUrl) {
      notify('Configure a Discord Webhook URL in Actors → App Data & Discord Webhook first!');
      return;
    }
    const res = desktopStatus
      ? await apiSendDiscordRoll(entry)
      : await sendDiscordRollDirect(settings.discordWebhookUrl, entry);
    notify(res.ok ? 'Sent roll to Discord!' : `Discord error: ${res.error || 'Failed'}`);
  };

  const handleResetDefault = () => {
    if (
      window.confirm(
        'Reset Estarian back to the default Level 5 Battle Smith sheet? (Export JSON first if you want a backup.)',
      )
    ) {
      setChar(createEstarianDefault());
      notify('Reset Estarian to default loadout.');
    }
  };

  return (
    <>
      <div className="app-shell">
        <SheetHeader
          char={char}
          editMode={editMode}
          theme={theme}
          showDiceDrawer={showDiceDrawer}
          desktopConnected={Boolean(desktopStatus)}
          canInstallPwa={Boolean(installPromptEvent)}
          onInstallPwa={() => void handleInstallPwa()}
          onToggleEditMode={() => setEditMode((v) => !v)}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onToggleDiceDrawer={() => setShowDiceDrawer((v) => !v)}
          onChange={setChar}
          onShortRest={() => setRestMode('short')}
          onLongRest={() => setRestMode('long')}
          onOpenImporter={() => setImporterCat('spells')}
          onOpenActors={() => setShowActorsModal(true)}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onResetDefault={handleResetDefault}
        />

        <div className="workspace-body">
          <CharacterSidebar
            char={char}
            stats={stats}
            editMode={editMode}
            onChange={setChar}
            onRollInitiative={handleRollInitiative}
            onRollItemAction={handleRollItemAction}
            onCastSpell={(sp) => handleCastSpell(sp, false)}
            onRollDefenderRend={() => handleRollCompanionAction(char.companion.actions[0])}
            onUseTinkersMagic={() => setActiveTab('features')}
          />

          <main className="sheet-main">
            <nav className="tab-nav">
              <button
                type="button"
                className={`tab-btn ${activeTab === 'details' ? 'active' : ''}`}
                onClick={() => setActiveTab('details')}
              >
                <Sliders size={14} /> Details
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
                onClick={() => setActiveTab('inventory')}
              >
                <Package size={14} /> Inventory
                <span className="tab-badge">{char.inventory.length}</span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'features' ? 'active' : ''}`}
                onClick={() => setActiveTab('features')}
              >
                <Shield size={14} /> Features &amp; Crimson Cloak
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'spells' ? 'active' : ''}`}
                onClick={() => setActiveTab('spells')}
              >
                <Zap size={14} /> Spellbook / Gadgets
                <span className="tab-badge">{char.spells.length}</span>
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'effects' ? 'active' : ''}`}
                onClick={() => setActiveTab('effects')}
              >
                <Activity size={14} /> Effects
                {char.effects.filter((e) => e.enabled).length + char.conditions.length > 0 && (
                  <span className="tab-badge">
                    {char.effects.filter((e) => e.enabled).length + char.conditions.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                className={`tab-btn ${activeTab === 'biography' ? 'active' : ''}`}
                onClick={() => setActiveTab('biography')}
              >
                <BookText size={14} /> Biography &amp; Notes
              </button>
            </nav>

            <div className="tab-content">
              {activeTab === 'details' && (
                <DetailsTab
                  char={char}
                  stats={stats}
                  editMode={editMode}
                  onChange={setChar}
                  onRollAbility={handleRollAbility}
                  onRollSave={handleRollSave}
                  onRollSkill={handleRollSkill}
                  onRollTool={handleRollTool}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryTab
                  char={char}
                  stats={stats}
                  onChange={setChar}
                  onRollItemAction={handleRollItemAction}
                  onCreateItem={() => setEditingItem(null)}
                  onEditItem={(it) => setEditingItem(it)}
                  onOpenImporter={(t) => setImporterCat(t)}
                />
              )}

              {activeTab === 'features' && (
                <FeaturesCompanionTab
                  char={char}
                  stats={stats}
                  editMode={editMode}
                  onChange={setChar}
                  onTogglePlan={handleTogglePlan}
                  onRollCompanionAction={handleRollCompanionAction}
                  onRollCompanionCheck={(ab) => handleRollCompanionCheck(ab)}
                  onHealCompanionMending={handleHealCompanionMending}
                  onFabricateTinkerItem={handleFabricateTinkerItem}
                  onCreateFeature={() => setEditingFeature(null)}
                  onEditFeature={(f) => setEditingFeature(f)}
                  onOpenImporter={(t) => setImporterCat(t)}
                />
              )}

              {activeTab === 'spells' && (
                <SpellsTab
                  char={char}
                  stats={stats}
                  editMode={editMode}
                  onChange={setChar}
                  onCastSpell={handleCastSpell}
                  onCreateSpell={() => setEditingSpell(null)}
                  onEditSpell={(sp) => setEditingSpell(sp)}
                  onOpenImporter={(t) => setImporterCat(t)}
                />
              )}

              {activeTab === 'effects' && <EffectsTab char={char} onChange={setChar} />}

              {activeTab === 'biography' && <BiographyTab char={char} onChange={setChar} />}
            </div>
          </main>

          {showDiceDrawer && (
            <DiceLogDrawer
              entries={rollLog}
              rollMode={rollMode}
              canSendDiscord={Boolean(settings.discordWebhookUrl)}
              onSetRollMode={setRollMode}
              onCustomRoll={handleCustomRoll}
              onFollowUpDamage={handleFollowUpDamage}
              onSendToDiscord={handleSendToDiscord}
              onClear={() => setRollLog([])}
              onClose={() => setShowDiceDrawer(false)}
            />
          )}
        </div>

        {/* MODALS */}
        {editingItem !== undefined && (
          <ItemEditorModal
            initialItem={editingItem}
            onClose={() => setEditingItem(undefined)}
            onSave={(saved) => {
              setChar((c) => {
                const exists = c.inventory.some((x) => x.id === saved.id);
                return {
                  ...c,
                  inventory: exists
                    ? c.inventory.map((x) => (x.id === saved.id ? saved : x))
                    : [saved, ...c.inventory],
                };
              });
              setEditingItem(undefined);
              notify(`Saved "${saved.name}"!`);
            }}
          />
        )}

        {editingSpell !== undefined && (
          <SpellEditorModal
            initialSpell={editingSpell}
            onClose={() => setEditingSpell(undefined)}
            onSave={(saved) => {
              setChar((c) => {
                const exists = c.spells.some((x) => x.id === saved.id);
                return {
                  ...c,
                  spells: exists
                    ? c.spells.map((x) => (x.id === saved.id ? saved : x))
                    : [...c.spells, saved],
                };
              });
              setEditingSpell(undefined);
              notify(`Saved spell "${saved.name}"!`);
            }}
          />
        )}

        {editingFeature !== undefined && (
          <FeatureEditorModal
            initialFeature={editingFeature}
            onClose={() => setEditingFeature(undefined)}
            onSave={(saved) => {
              setChar((c) => {
                const exists = c.features.some((x) => x.id === saved.id);
                return {
                  ...c,
                  features: exists
                    ? c.features.map((x) => (x.id === saved.id ? saved : x))
                    : [...c.features, saved],
                };
              });
              setEditingFeature(undefined);
              notify(`Saved feature "${saved.name}"!`);
            }}
          />
        )}

        {importerCat !== null && (
          <CompendiumImporterModal
            compendium={compendium}
            compendiumVersion={compendiumVersion}
            compendiumLoading={compendiumLoading}
            desktopConnected={Boolean(desktopStatus)}
            initialCategory={importerCat}
            onClose={() => setImporterCat(null)}
            onReloadDesktopCompendium={async (ver) => {
              await loadDesktopCompendiumAndHomebrew(ver);
              notify(`5e Compendium hot-reloaded to ${ver}!`);
            }}
            onApplyBrowserCompendium={applyBrowserCompendium}
            onImportSpell={(sp) => {
              setChar((c) => ({ ...c, spells: [...c.spells, sp] }));
              notify(`Imported spell "${sp.name}" to Spellbook!`);
            }}
            onImportItem={(it) => {
              setChar((c) => ({ ...c, inventory: [it, ...c.inventory] }));
              notify(`Imported "${it.name}" to Inventory!`);
            }}
            onImportAsPlan={(plan) => {
              setChar((c) => ({ ...c, replicatePlans: [...c.replicatePlans, plan] }));
              notify(`Added "${plan.name}" to Replicate Magic Item Plans!`);
            }}
            onImportFeature={(f) => {
              setChar((c) => ({ ...c, features: [...c.features, f] }));
              notify(`Imported "${f.name}" to Features!`);
            }}
            onMergeExternalCompendium={(added, msg, rawFile) => {
              setCompendium((cur) => ({
                ...cur,
                spells: [...(added.spells || []), ...cur.spells],
                items: [...(added.items || []), ...cur.items],
                feats: [...(added.feats || []), ...cur.feats],
                optionalFeatures: [...(added.optionalFeatures || []), ...cur.optionalFeatures],
                classFeatures: [...(added.classFeatures || []), ...cur.classFeatures],
              }));
              if (desktopStatus && rawFile) {
                void apiSaveHomebrewFile(rawFile.filename, rawFile.content);
                notify(`${msg} (Saved to data/homebrew!)`);
              } else if (rawFile) {
                void saveHomebrewIdb(rawFile.filename, rawFile.content).catch(() => {});
                notify(`${msg} (Saved offline in browser!)`);
              } else {
                notify(msg);
              }
            }}
          />
        )}

        {restMode !== null && (
          <RestModal
            mode={restMode}
            char={char}
            stats={stats}
            onClose={() => setRestMode(null)}
            onConfirmShortRest={(healed, diceSpent, rolls) => {
              setChar((c) => applyShortRest(c, healed, diceSpent));
              setRestMode(null);
              pushLog({
                actor: char.name,
                title: 'Short Rest Complete',
                subtitle: diceSpent > 0 ? `Spent ${diceSpent}d${char.hitDice.die} Hit Dice` : 'No Hit Dice spent',
                formula: diceSpent > 0 ? `${diceSpent}d${char.hitDice.die} + ${diceSpent * stats.mods.con}` : '',
                mode: 'normal',
                total: healed,
                rolls,
                damageType: healed > 0 ? 'HP Restored' : undefined,
              });
              notify(healed > 0 ? `Short Rest complete (+${healed} HP)!` : 'Short Rest complete!');
            }}
            onConfirmLongRest={() => {
              setChar((c) => applyLongRest(c));
              setRestMode(null);
              pushLog({
                actor: char.name,
                title: 'Long Rest Complete (4-hr Trance)',
                subtitle: 'Full HP, Energy Cells, Tinker’s Magic & Crimson Cloak restored',
                formula: '',
                mode: 'normal',
                total: 0,
                rolls: [],
                notes: 'Reminder: You can swap Prepared Spells, Prestidigitation, and active Replicate Magic Item plans.',
              });
              notify('Long Rest complete — Estarian & The Crimson Cloak fully restored!');
            }}
          />
        )}

        {showActorsModal && (
          <ActorsDirectoryModal
            currentChar={char}
            actors={actors}
            desktopStatus={desktopStatus}
            settings={settings}
            storagePersisted={storagePersisted}
            canInstallPwa={Boolean(installPromptEvent)}
            canSaveToFolder={typeof window !== 'undefined' && 'showDirectoryPicker' in window}
            onInstallPwa={() => void handleInstallPwa()}
            onSaveAllToFolder={() => void handleSaveAllToFolder()}
            onSelectActor={handleSelectActor}
            onCreateNewActor={handleCreateNewActor}
            onDuplicateCurrent={handleDuplicateCurrent}
            onDeleteActor={handleDeleteActor}
            onExportFoundryJson={handleExportFoundryJson}
            onExportNativeJson={handleExportJson}
            onSaveSettings={handleSaveDesktopSettings}
            onTestDiscord={() =>
              handleSendToDiscord(
                createLogEntry({
                  actor: char.name,
                  title: 'Foundry Sheet Webhook Test',
                  subtitle: 'Connected to Discord!',
                  formula: '1d20 + 7',
                  mode: 'normal',
                  total: 27,
                  rolls: [20],
                  isCrit: true,
                }),
              )
            }
            onOpenDataFolder={() => void apiOpenDataFolder()}
            onClose={() => setShowActorsModal(false)}
          />
        )}

        {toast && <div className="toast-banner">{toast}</div>}
      </div>

      {/* Full-Sheet Print Layout (Visible only in @media print) */}
      <PrintSheetView char={char} stats={stats} />
    </>
  );
};
