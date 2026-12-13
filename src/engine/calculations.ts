import type {
  AbilityKey,
  CharacterSheet,
  CompendiumClassFeature,
  CompendiumFeat,
  CompendiumItem,
  CompendiumOptionalFeature,
  CompendiumSpell,
  FeatureItem,
  InventoryItem,
  RollMode,
  SkillDef,
  SpellItem,
} from '../types/character.ts';

export const ABILITIES: { key: AbilityKey; label: string; short: string }[] = [
  { key: 'str', label: 'Strength', short: 'STR' },
  { key: 'dex', label: 'Dexterity', short: 'DEX' },
  { key: 'con', label: 'Constitution', short: 'CON' },
  { key: 'int', label: 'Intelligence', short: 'INT' },
  { key: 'wis', label: 'Wisdom', short: 'WIS' },
  { key: 'cha', label: 'Charisma', short: 'CHA' },
];

export const SKILLS: SkillDef[] = [
  { key: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { key: 'animalHandling', name: 'Animal Handling', ability: 'wis' },
  { key: 'arcana', name: 'Arcana', ability: 'int' },
  { key: 'athletics', name: 'Athletics', ability: 'str' },
  { key: 'deception', name: 'Deception', ability: 'cha' },
  { key: 'history', name: 'History', ability: 'int' },
  { key: 'insight', name: 'Insight', ability: 'wis' },
  { key: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { key: 'investigation', name: 'Investigation', ability: 'int' },
  { key: 'medicine', name: 'Medicine', ability: 'wis' },
  { key: 'nature', name: 'Nature', ability: 'int' },
  { key: 'perception', name: 'Perception', ability: 'wis' },
  { key: 'performance', name: 'Performance', ability: 'cha' },
  { key: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { key: 'religion', name: 'Religion', ability: 'int' },
  { key: 'sleightOfHand', name: 'Sleight of Hand', ability: 'dex' },
  { key: 'stealth', name: 'Stealth', ability: 'dex' },
  { key: 'survival', name: 'Survival', ability: 'wis' },
];

export const ARTISAN_TOOLS_LIST = [
  "Alchemist's Supplies",
  "Brewer's Supplies",
  "Calligrapher's Supplies",
  "Carpenter's Tools",
  "Cartographer's Tools",
  "Cobbler's Tools",
  "Cook's Utensils",
  "Glassblower's Tools",
  "Jeweler's Tools",
  "Leatherworker's Tools",
  "Mason's Tools",
  "Painter's Supplies",
  "Potter's Tools",
  "Smith's Tools",
  "Tinker's Tools",
  "Weaver's Tools",
  "Woodcarver's Tools",
];

export const TINKERS_MAGIC_ITEMS = [
  'Ball Bearings', 'Basket', 'Bedroll', 'Bell', 'Blanket', 'Block and Tackle',
  'Bottle, Glass', 'Bucket', 'Caltrops', 'Candle', 'Crowbar', 'Flask',
  'Grappling Hook', 'Hunting Trap', 'Jug', 'Lamp', 'Manacles', 'Net',
  'Oil', 'Paper', 'Parchment', 'Pole', 'Pouch', 'Rope', 'Sack',
  'Shovel', 'Spikes, Iron', 'String', 'Tinderbox', 'Torch', 'Vial',
];

export const DND_CONDITIONS = [
  'Blinded', 'Charmed', 'Deafened', 'Frightened', 'Grappled',
  'Incapacitated', 'Invisible', 'Paralyzed', 'Petrified', 'Poisoned',
  'Prone', 'Restrained', 'Stunned', 'Unconscious',
];

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(level: number): number {
  return Math.floor((Math.max(1, level) - 1) / 4) + 2;
}

export interface AcBreakdown {
  total: number;
  parts: string[];
  stealthDisadvantage: boolean;
}

export function computeArmorClass(char: CharacterSheet): AcBreakdown {
  const dexMod = abilityMod(char.abilities.dex);
  const equippedArmor = char.inventory.filter(
    (it) => it.equipped && it.armor && ['light', 'medium', 'heavy'].includes(it.armor.kind),
  );
  const equippedShields = char.inventory.filter(
    (it) => it.equipped && it.armor && it.armor.kind === 'shield',
  );
  const bonusArmorItems = char.inventory.filter(
    (it) => it.equipped && it.armor && it.armor.kind === 'bonus',
  );

  const stealthDisadvantage = equippedArmor.some((it) => Boolean(it.armor?.stealthDisadvantage));
  const parts: string[] = [];

  if (char.acOverride !== null && !Number.isNaN(char.acOverride)) {
    return {
      total: char.acOverride,
      parts: [`Manual Override (${char.acOverride})`],
      stealthDisadvantage,
    };
  }

  let baseAc = 10 + dexMod;
  if (equippedArmor.length > 0) {
    // Pick best armor if multiple are somehow marked equipped
    let best = -99;
    let bestLabel = '';
    for (const a of equippedArmor) {
      const spec = a.armor!;
      const appliedDex = spec.dexCap === null ? dexMod : Math.min(dexMod, spec.dexCap);
      const val = spec.base + appliedDex + (spec.bonus || 0);
      if (val > best) {
        best = val;
        const dexTxt =
          spec.dexCap === 0
            ? ''
            : ` + DEX ${appliedDex >= 0 ? `+${appliedDex}` : appliedDex}${spec.dexCap !== null ? ` (max ${spec.dexCap})` : ''}`;
        const bonusTxt = spec.bonus ? ` +${spec.bonus}` : '';
        bestLabel = `${a.name} (${spec.base}${dexTxt}${bonusTxt})`;
      }
    }
    baseAc = best;
    parts.push(bestLabel);
  } else {
    parts.push(`Unarmored (10 + DEX ${dexMod >= 0 ? `+${dexMod}` : dexMod})`);
  }

  if (equippedShields.length > 0) {
    // Only one shield applies — choose highest total AC contribution
    const bestShield = equippedShields.reduce((acc, cur) => {
      const accVal = (acc.armor!.base || 2) + (acc.armor!.bonus || 0);
      const curVal = (cur.armor!.base || 2) + (cur.armor!.bonus || 0);
      return curVal > accVal ? cur : acc;
    });
    const shieldVal = (bestShield.armor!.base || 2) + (bestShield.armor!.bonus || 0);
    baseAc += shieldVal;
    parts.push(`${bestShield.name} (+${shieldVal})`);
  }

  for (const b of bonusArmorItems) {
    const val = b.armor!.bonus || 0;
    if (val !== 0) {
      baseAc += val;
      parts.push(`${b.name} (${val >= 0 ? `+${val}` : val})`);
    }
  }

  for (const eff of char.effects) {
    if (eff.enabled && eff.acBonus) {
      baseAc += eff.acBonus;
      parts.push(`${eff.name} (${eff.acBonus >= 0 ? `+${eff.acBonus}` : eff.acBonus})`);
    }
  }

  return { total: baseAc, parts, stealthDisadvantage };
}

export interface ComputedStats {
  pb: number;
  mods: Record<AbilityKey, number>;
  saves: Record<AbilityKey, number>;
  skills: Record<string, { mod: number; effectiveMode: RollMode }>;
  passives: { perception: number; insight: number; investigation: number };
  initiative: number;
  speed: number;
  ac: AcBreakdown;
  spellSaveDC: number;
  spellAttackBonus: number;
  globalAttackBonus: number;
  exhaustionPenalty: number;
  attunedCount: number;
  carriedWeight: number;
  carryCapacity: number;
  pushDragLift: number;
  containerWeights: Record<string, number>;
  preparedCount: number;
  activeReplicateCount: number;
  companion: {
    ac: number;
    hpMax: number;
    hitDiceMax: number;
    pb: number;
    mods: Record<AbilityKey, number>;
    saves: Record<AbilityKey, number>;
    rendAttack: number;
    rendDamage: string;
    repairFormula: string;
    passivePerception: number;
  };
}

export function computeCharacterStats(char: CharacterSheet): ComputedStats {
  const pb = proficiencyBonus(char.level);
  const mods: Record<AbilityKey, number> = {
    str: abilityMod(char.abilities.str),
    dex: abilityMod(char.abilities.dex),
    con: abilityMod(char.abilities.con),
    int: abilityMod(char.abilities.int),
    wis: abilityMod(char.abilities.wis),
    cha: abilityMod(char.abilities.cha),
  };

  const effectSaveBonus = char.effects.reduce(
    (sum, e) => sum + (e.enabled && e.saveBonus ? e.saveBonus : 0),
    0,
  );
  const globalAttackBonus = char.effects.reduce(
    (sum, e) => sum + (e.enabled && e.attackBonus ? e.attackBonus : 0),
    0,
  );
  const effectSpeedBonus = char.effects.reduce(
    (sum, e) => sum + (e.enabled && e.speedBonus ? e.speedBonus : 0),
    0,
  );
  // 2024 PHB Exhaustion: -2 per level to all d20 Tests, -5 ft. per level to Speed
  const exhaustionPenalty = -(char.exhaustion || 0) * 2;
  const exhaustionSpeedPenalty = (char.exhaustion || 0) * 5;

  const saves: Record<AbilityKey, number> = {
    str: mods.str + (char.saveProfs.str ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
    dex: mods.dex + (char.saveProfs.dex ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
    con: mods.con + (char.saveProfs.con ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
    int: mods.int + (char.saveProfs.int ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
    wis: mods.wis + (char.saveProfs.wis ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
    cha: mods.cha + (char.saveProfs.cha ? pb : 0) + char.saveBonus + effectSaveBonus + exhaustionPenalty,
  };

  const ac = computeArmorClass(char);

  const skills: Record<string, { mod: number; effectiveMode: RollMode }> = {};
  for (const s of SKILLS) {
    const st = char.skills[s.key] || { prof: 0, bonus: 0, mode: 'normal' as RollMode };
    const profAdd = Math.floor(pb * st.prof);
    const mod = mods[s.ability] + profAdd + (st.bonus || 0) + exhaustionPenalty;
    let effectiveMode: RollMode = st.mode || 'normal';
    if (s.key === 'stealth' && ac.stealthDisadvantage) {
      effectiveMode = effectiveMode === 'adv' ? 'normal' : 'dis';
    }
    skills[s.key] = { mod, effectiveMode };
  }

  const passives = {
    perception: 10 + (skills.perception?.mod ?? mods.wis),
    insight: 10 + (skills.insight?.mod ?? mods.wis),
    investigation: 10 + (skills.investigation?.mod ?? mods.int),
  };

  const spellMod = mods[char.spellcastingAbility] ?? mods.int;
  const spellSaveDC = 8 + pb + spellMod;
  const spellAttackBonus = pb + spellMod + globalAttackBonus + exhaustionPenalty;

  const attunedCount = char.inventory.filter((it) => it.attuned).length;

  // Smart encumbrance: items inside weightless containers (Bag of Holding) don't add to carried weight
  const weightlessIds = new Set(
    char.inventory.filter((it) => it.isWeightlessContainer).map((it) => it.id),
  );
  const containerWeights: Record<string, number> = {};
  let carriedWeight = 0;

  for (const it of char.inventory) {
    const itemTotal = (it.weight || 0) * (it.quantity || 1);
    if (it.containerId) {
      containerWeights[it.containerId] = (containerWeights[it.containerId] || 0) + itemTotal;
    }
    if (!it.containerId || !weightlessIds.has(it.containerId)) {
      carriedWeight += itemTotal;
    }
  }
  carriedWeight = Number(carriedWeight.toFixed(1));
  const carryCapacity = char.abilities.str * 15;
  const pushDragLift = char.abilities.str * 30;

  const preparedCount = char.spells.filter(
    (sp) => sp.level > 0 && sp.preparationMode === 'prepared' && sp.prepared,
  ).length;

  const activeReplicateCount = char.replicatePlans.filter((p) => p.active).length;

  // 2025 Eberron: Forge of the Artificer Steel Defender live scaling
  const compMods: Record<AbilityKey, number> = {
    str: abilityMod(char.companion.abilities.str),
    dex: abilityMod(char.companion.abilities.dex),
    con: abilityMod(char.companion.abilities.con),
    int: abilityMod(char.companion.abilities.int),
    wis: abilityMod(char.companion.abilities.wis),
    cha: abilityMod(char.companion.abilities.cha),
  };
  // Steel Bond: adds Estarian's PB to ANY ability check or saving throw
  const compSaves: Record<AbilityKey, number> = {
    str: compMods.str + pb,
    dex: compMods.dex + pb,
    con: compMods.con + pb,
    int: compMods.int + pb,
    wis: compMods.wis + pb,
    cha: compMods.cha + pb,
  };
  const compAc = char.companion.acOverride ?? 12 + mods.int;
  const compHpMax = char.companion.hpMaxOverride ?? 5 + 5 * char.level;
  const rendBonus = 2 + mods.int;

  return {
    pb,
    mods,
    saves,
    skills,
    passives,
    initiative: mods.dex + (char.initiativeBonus || 0) + exhaustionPenalty,
    speed: Math.max(0, char.speed + effectSpeedBonus - exhaustionSpeedPenalty),
    ac,
    spellSaveDC,
    spellAttackBonus,
    globalAttackBonus,
    exhaustionPenalty,
    attunedCount,
    carriedWeight,
    carryCapacity,
    pushDragLift,
    containerWeights,
    preparedCount,
    activeReplicateCount,
    companion: {
      ac: compAc,
      hpMax: compHpMax,
      hitDiceMax: char.level,
      pb,
      mods: compMods,
      saves: compSaves,
      // Steel Defender uses Estarian's spell attack mod WITHOUT Estarian's own Exhaustion penalty
      rendAttack: pb + spellMod + globalAttackBonus,
      rendDamage: `1d8 ${rendBonus >= 0 ? '+' : '-'} ${Math.abs(rendBonus)}`,
      repairFormula: `2d8 ${mods.int >= 0 ? '+' : '-'} ${Math.abs(mods.int)}`,
      passivePerception: 10 + compMods.wis + pb,
    },
  };
}

export function getFeatureMaxUses(f: FeatureItem, stats: ComputedStats): number {
  if (!f.uses) return 0;
  if (f.uses.maxFormula === 'int') return Math.max(1, stats.mods.int);
  if (f.uses.maxFormula === 'pb') return stats.pb;
  return f.uses.max;
}

export function applyShortRest(char: CharacterSheet, healAmount = 0, hitDiceUsed = 0): CharacterSheet {
  const newHp = Math.min(char.hp.max, char.hp.current + healAmount);
  const newSpent = Math.min(char.level, char.hitDice.spent + hitDiceUsed);
  return {
    ...char,
    hp: { ...char.hp, current: newHp },
    hitDice: { ...char.hitDice, spent: newSpent },
    features: char.features.map((f) =>
      f.uses && f.uses.recovery === 'sr' ? { ...f, uses: { ...f.uses, value: f.uses.max } } : f,
    ),
    inventory: char.inventory.map((it) =>
      it.charges && it.charges.recovery === 'sr'
        ? { ...it, charges: { ...it.charges, value: it.charges.max } }
        : it,
    ),
    spells: char.spells.map((sp) =>
      sp.uses && sp.uses.recovery === 'sr' ? { ...sp, uses: { ...sp.uses, value: sp.uses.max } } : sp,
    ),
  };
}

export function applyLongRest(char: CharacterSheet): CharacterSheet {
  const stats = computeCharacterStats(char);
  const restoredSlots: CharacterSheet['spellSlots'] = {};
  for (const [lvlStr, slot] of Object.entries(char.spellSlots)) {
    restoredSlots[Number(lvlStr)] = { value: slot.max, max: slot.max };
  }
  const hdRegain = Math.max(1, Math.floor(char.level / 2));

  return {
    ...char,
    hp: { ...char.hp, current: char.hp.max, temp: 0 },
    hitDice: { ...char.hitDice, spent: Math.max(0, char.hitDice.spent - hdRegain) },
    deathSaves: { successes: 0, failures: 0 },
    exhaustion: Math.max(0, char.exhaustion - 1),
    spellSlots: restoredSlots,
    features: char.features.map((f) =>
      f.uses && (f.uses.recovery === 'lr' || f.uses.recovery === 'sr' || f.uses.recovery === 'dawn')
        ? { ...f, uses: { ...f.uses, value: getFeatureMaxUses(f, stats) } }
        : f,
    ),
    inventory: char.inventory
      // Expire temporary Tinker's Magic fabricated mundane items on Long Rest (RAW)
      .filter((it) => !it.id.startsWith('tinker_'))
      .map((it) =>
        it.charges && (it.charges.recovery === 'lr' || it.charges.recovery === 'sr' || it.charges.recovery === 'dawn')
          ? { ...it, charges: { ...it.charges, value: it.charges.max } }
          : it,
      ),
    spells: char.spells.map((sp) =>
      sp.uses && (sp.uses.recovery === 'lr' || sp.uses.recovery === 'sr' || sp.uses.recovery === 'dawn')
        ? { ...sp, uses: { ...sp.uses, value: sp.uses.max } }
        : sp,
    ),
    companion: {
      ...char.companion,
      hpCurrent: stats.companion.hpMax,
      hpTemp: 0,
      hitDiceSpent: 0,
      repairUses: char.companion.repairMax,
    },
  };
}

/**
 * Syncs an active Replicate Magic Item plan into Inventory (creating or removing its linked item).
 */
export function toggleReplicatePlan(char: CharacterSheet, planId: string): CharacterSheet {
  const target = char.replicatePlans.find((p) => p.id === planId);
  if (!target) return char;

  const nextActive = !target.active;
  const activeCount = char.replicatePlans.filter((p) => p.active).length;

  if (nextActive && !char.replicateIgnoreCap && activeCount >= char.replicateMaxActive) {
    return char; // Caller displays helpful message
  }

  const nextPlans = char.replicatePlans.map((p) =>
    p.id === planId ? { ...p, active: nextActive } : p,
  );

  let nextInv = [...char.inventory];
  if (nextActive) {
    const alreadyExists = nextInv.some((it) => it.replicatedPlanId === planId);
    if (!alreadyExists) {
      const tpl = target.linkedItemTemplate;
      const newId = `rep_${planId}`;
      const attunedCount = nextInv.filter((it) => it.attuned).length;
      const autoAttune = tpl.requiresAttunement && attunedCount < char.attunementMax;
      nextInv.push({
        ...tpl,
        id: newId,
        replicatedPlanId: planId,
        attuned: autoAttune,
      });
      // If activating Shield +1, unequip mundane shield so AC stays clean
      if (tpl.armor?.kind === 'shield') {
        nextInv = nextInv.map((it) =>
          it.id !== newId && it.armor?.kind === 'shield' ? { ...it, equipped: false } : it,
        );
      }
    }
  } else {
    const removedItem = nextInv.find((it) => it.replicatedPlanId === planId);
    nextInv = nextInv.filter((it) => it.replicatedPlanId !== planId);
    // If removing Bag of Holding, unpack any items stored inside it
    if (removedItem) {
      nextInv = nextInv.map((it) =>
        it.containerId === removedItem.id ? { ...it, containerId: undefined } : it,
      );
      // If deactivating Shield +1, re-equip mundane shield if Estarian carries one
      if (removedItem.armor?.kind === 'shield') {
        const mundaneShield = nextInv.find((it) => it.armor?.kind === 'shield');
        if (mundaneShield) {
          nextInv = nextInv.map((it) =>
            it.id === mundaneShield.id ? { ...it, equipped: true } : it,
          );
        }
      }
    }
  }

  return {
    ...char,
    replicatePlans: nextPlans,
    inventory: nextInv,
  };
}

/**
 * Converters from Compendium entries to interactive Character Sheet items.
 */
export function compendiumSpellToSheet(sp: CompendiumSpell): SpellItem {
  const saveAb = (sp.saveAbility || '').toLowerCase() as AbilityKey | '';
  return {
    id: `spell_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: sp.name,
    gadgetName: '',
    level: sp.level,
    school: sp.school,
    castingTime: sp.castingTime,
    range: sp.range,
    components: sp.components,
    material: sp.material,
    duration: sp.duration,
    concentration: sp.concentration,
    ritual: sp.ritual,
    prepared: sp.level === 0,
    sourceTag: sp.classes.includes('Artificer') ? 'Artificer' : `Imported (${sp.source})`,
    preparationMode: sp.level === 0 ? 'atwill' : 'prepared',
    attackType: sp.attackType === 'util' && /regain|restore|hit point/i.test(sp.description) ? 'heal' : sp.attackType,
    saveAbility: ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(saveAb) ? (saveAb as AbilityKey) : '',
    rollFormula: sp.damageFormula || '',
    damageType: sp.damageType || '',
    description: sp.description,
    source: sp.source,
  };
}

export function compendiumItemToSheet(it: CompendiumItem): InventoryItem {
  const actions = [];
  if (it.damage) {
    const isFinesse = it.properties.includes('Finesse');
    const isRanged = it.properties.includes('Ammunition') || Boolean(it.range);
    const atkAbility: AbilityKey = it.isMagic ? 'int' : isFinesse || isRanged ? 'dex' : 'str';
    actions.push({
      id: `act_${Date.now()}_1`,
      name: it.versatileDamage ? `${it.name} (1H)` : it.name,
      activation: '1 Action',
      attackAbility: atkAbility,
      attackBonus: it.bonusWeapon || 0,
      damageFormula: `${it.damage} + @mod${it.bonusWeapon ? ` + ${it.bonusWeapon}` : ''}`,
      damageType: it.damageType || 'Bludgeoning',
      range: it.range || '5 ft.',
    });
    if (it.versatileDamage) {
      actions.push({
        id: `act_${Date.now()}_2`,
        name: `${it.name} (2H Versatile)`,
        activation: '1 Action',
        attackAbility: atkAbility,
        attackBonus: it.bonusWeapon || 0,
        damageFormula: `${it.versatileDamage} + @mod${it.bonusWeapon ? ` + ${it.bonusWeapon}` : ''}`,
        damageType: it.damageType || 'Bludgeoning',
        range: it.range || '5 ft.',
      });
    }
  }
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: it.name,
    type: it.type,
    rarity: it.rarity,
    isMagic: it.isMagic,
    quantity: 1,
    weight: it.weight || 0,
    valueGp: it.valueGp || 0,
    equipped: false,
    requiresAttunement: it.reqAttune,
    attuned: false,
    attuneNote: it.attuneNote || '',
    isWeightlessContainer: /bag of holding|handy haversack|portable hole/i.test(it.name),
    containerCapacityLb: /bag of holding/i.test(it.name) ? 500 : undefined,
    armor: it.armor,
    properties: it.properties || [],
    mastery: it.mastery || [],
    charges: it.charges > 0 ? { value: it.charges, max: it.charges, label: 'Charges', recovery: 'dawn' } : undefined,
    actions,
    description: it.description,
    source: it.source,
  };
}

export function compendiumFeatToSheet(f: CompendiumFeat): FeatureItem {
  return {
    id: `feat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: f.name,
    category: 'feat',
    sourceLabel: `${f.category} (${f.source})`,
    description: f.description,
  };
}

export function compendiumOptToSheet(o: CompendiumOptionalFeature): FeatureItem {
  return {
    id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: o.name,
    category: 'class',
    sourceLabel: `${o.featureTypes.join(', ') || 'Optional Feature'} (${o.source})`,
    description: o.description,
  };
}

export function compendiumClassFeatureToSheet(cf: CompendiumClassFeature): FeatureItem {
  return {
    id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cf.name,
    category: cf.subclassName ? 'subclass' : 'class',
    sourceLabel: `${cf.subclassName || cf.className} ${cf.level} (${cf.source})`,
    description: cf.description,
  };
}
