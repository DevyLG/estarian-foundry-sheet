export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export type ProficiencyLevel = 0 | 0.5 | 1 | 2; // None, Half, Proficient, Expertise

export type RollMode = 'normal' | 'adv' | 'dis';

export type ItemCategory =
  | 'weapon'
  | 'equipment'
  | 'consumable'
  | 'tool'
  | 'container'
  | 'loot';

export type ItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'very rare'
  | 'legendary'
  | 'artifact';

export type RecoveryType = 'none' | 'sr' | 'lr' | 'dawn' | 'manual';

export interface ItemActionProfile {
  id: string;
  name: string;
  activation: string; // e.g., "1 Action", "1 Bonus Action", "1 Reaction", "On Hit"
  attackAbility?: AbilityKey | 'spell' | 'none';
  attackBonus?: number; // extra flat bonus (e.g., +1 magic weapon)
  saveAbility?: AbilityKey | '';
  saveDcOverride?: number;
  damageFormula?: string; // e.g., "1d8 + @mod" or "2d10" or "8d6"
  damageType?: string;
  range?: string;
  chargeCost?: number;
  notes?: string;
}

export interface ArmorSpec {
  kind: 'light' | 'medium' | 'heavy' | 'shield' | 'bonus';
  base: number;
  dexCap: number | null; // null = uncapped, 2 = medium, 0 = heavy
  bonus: number;
  stealthDisadvantage?: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  type: ItemCategory;
  rarity: ItemRarity;
  isMagic: boolean;
  quantity: number;
  weight: number;
  valueGp: number;
  equipped: boolean;
  requiresAttunement: boolean;
  attuned: boolean;
  attuneNote?: string;
  containerId?: string; // id of container item (e.g., Bag of Holding)
  isWeightlessContainer?: boolean; // true for Bag of Holding
  containerCapacityLb?: number;
  armor?: ArmorSpec;
  properties: string[];
  mastery?: string[];
  charges?: {
    value: number;
    max: number;
    label: string; // e.g. "Ammo Drum", "Charges", "Uses"
    recovery: RecoveryType;
  };
  actions: ItemActionProfile[];
  description: string;
  source?: string;
  favorite?: boolean;
  replicatedPlanId?: string; // linked Replicate Magic Item plan id
}

export interface FeatureItem {
  id: string;
  name: string;
  category: 'class' | 'subclass' | 'species' | 'background' | 'feat' | 'custom';
  sourceLabel: string; // e.g., "Artificer 1 (EFA)", "Battle Smith 3"
  activation?: string;
  uses?: {
    value: number;
    max: number;
    maxFormula?: 'int' | 'pb' | 'fixed';
    recovery: RecoveryType;
  };
  description: string;
  favorite?: boolean;
}

export interface SpellItem {
  id: string;
  name: string;
  gadgetName?: string; // "No Magic, All Tools" alias
  level: number; // 0 = cantrip, 1..9
  school: string;
  castingTime: string;
  range: string;
  components: string;
  material?: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  prepared: boolean;
  alwaysPrepared?: boolean;
  sourceTag: string; // "Artificer", "Battle Smith", "High Elf (1/LR)", "Galvanic Leyden Cell"
  preparationMode: 'prepared' | 'always' | 'innate' | 'item' | 'atwill';
  uses?: {
    value: number;
    max: number;
    recovery: RecoveryType;
  };
  attackType: 'msak' | 'rsak' | 'save' | 'heal' | 'util';
  saveAbility?: AbilityKey | '';
  rollFormula?: string; // e.g., "2d10", "2d8 + @mod", "2d6", "8d6"
  damageType?: string;
  description: string;
  favorite?: boolean;
  source?: string;
}

export interface ReplicatePlan {
  id: string;
  name: string;
  minLevel: number;
  rarity: ItemRarity;
  requiresAttunement: boolean;
  active: boolean;
  summary: string;
  description: string;
  linkedItemTemplate: Omit<InventoryItem, 'id' | 'replicatedPlanId'>;
}

export interface ActiveEffect {
  id: string;
  name: string;
  enabled: boolean;
  source: string;
  duration?: string;
  acBonus?: number;
  saveBonus?: number;
  attackBonus?: number;
  speedBonus?: number;
  tempHpPerTurn?: number;
  description: string;
}

export interface CompanionAction {
  id: string;
  name: string;
  kind: 'action' | 'reaction' | 'trait';
  attackFormula?: 'spell' | 'none';
  damageFormula?: string; // supports @int, @pb
  damageType?: string;
  notes?: string;
  description: string;
}

export interface CompanionSheet {
  name: string;
  subtitle: string;
  creatureType: string;
  size: string;
  alignment: string;
  speed: number;
  hpCurrent: number;
  hpTemp: number;
  hitDiceSpent: number;
  acOverride?: number | null;
  hpMaxOverride?: number | null;
  abilities: Record<AbilityKey, number>;
  immunities: string[];
  conditionImmunities: string[];
  senses: string;
  languages: string;
  repairUses: number;
  repairMax: number;
  notes: string;
  actions: CompanionAction[];
}

export interface SkillDef {
  key: string;
  name: string;
  ability: AbilityKey;
}

export interface SkillState {
  prof: ProficiencyLevel;
  bonus: number;
  mode: RollMode;
}

export interface ToolProficiency {
  id: string;
  name: string;
  ability: AbilityKey;
  prof: ProficiencyLevel;
  source: string;
  placeholder?: boolean;
}

export interface CharacterSheet {
  id: string;
  version: number;
  name: string;
  playerName: string;
  className: string;
  subclassName: string;
  level: number;
  species: string;
  background: string;
  alignment: string;
  xp: number;
  xpNext: number;
  heroicInspiration: boolean;
  exhaustion: number; // 0..6
  portraitDataUrl?: string;
  speed: number;
  initiativeBonus: number;
  acOverride: number | null;
  hp: {
    current: number;
    max: number;
    temp: number;
  };
  hitDice: {
    die: number; // e.g., 8 for d8
    spent: number;
  };
  deathSaves: {
    successes: number;
    failures: number;
  };
  abilities: Record<AbilityKey, number>;
  saveProfs: Record<AbilityKey, boolean>;
  saveBonus: number;
  saveModifiersNote: string;
  defensesNote: string;
  sensesNote: string;
  skills: Record<string, SkillState>;
  armorProfs: string[];
  weaponProfs: string[];
  languages: string[];
  tools: ToolProficiency[];
  manifoldActiveTool: string;
  spellcastingAbility: AbilityKey;
  spellSlots: Record<number, { value: number; max: number }>;
  preparedLimit: number;
  currency: {
    pp: number;
    gp: number;
    ep: number;
    sp: number;
    cp: number;
  };
  attunementMax: number;
  replicateMaxActive: number;
  replicateIgnoreCap: boolean;
  inventory: InventoryItem[];
  features: FeatureItem[];
  spells: SpellItem[];
  replicatePlans: ReplicatePlan[];
  effects: ActiveEffect[];
  conditions: string[];
  concentratingOn: string;
  companion: CompanionSheet;
  biography: {
    size: string;
    age: string;
    height: string;
    weight: string;
    eyes: string;
    skin: string;
    hair: string;
    appearance: string;
    personalityTraits: string;
    ideals: string;
    bonds: string;
    flaws: string;
    allies: string;
    backstory: string;
    notes: string;
  };
}

export interface RollLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  title: string;
  subtitle?: string;
  formula: string;
  mode: RollMode;
  total: number;
  rolls: number[];
  keptRolls?: number[];
  isCrit?: boolean;
  isFumble?: boolean;
  damageType?: string;
  notes?: string;
  followUpDamage?: {
    label: string;
    formula: string;
    damageType?: string;
  };
}

export interface CompendiumSpell {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  material: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  attackType: 'msak' | 'rsak' | 'save' | 'util';
  saveAbility: string;
  damageFormula: string;
  damageType: string;
  description: string;
}

export interface CompendiumItem {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  type: ItemCategory;
  rarity: ItemRarity;
  isMagic: boolean;
  weight: number;
  valueGp: number;
  reqAttune: boolean;
  attuneNote: string;
  armor?: ArmorSpec;
  damage: string;
  versatileDamage: string;
  damageType: string;
  range: string;
  bonusWeapon: number;
  properties: string[];
  mastery: string[];
  charges: number;
  description: string;
}

export interface CompendiumFeat {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  category: string;
  description: string;
}

export interface CompendiumOptionalFeature {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  featureTypes: string[];
  description: string;
}

export interface CompendiumClassFeature {
  id: string;
  name: string;
  className: string;
  subclassName: string;
  level: number;
  source: string;
  ed: '2024' | '2014';
  description: string;
}

export interface CompendiumSpecies {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  size: string;
  speed: number;
  darkvision: number;
  description: string;
}

export interface CompendiumBackground {
  id: string;
  name: string;
  source: string;
  ed: '2024' | '2014';
  description: string;
}

export interface CompendiumData {
  meta: { builtAt: string; source: string; version?: string };
  spells: CompendiumSpell[];
  items: CompendiumItem[];
  feats: CompendiumFeat[];
  optionalFeatures: CompendiumOptionalFeature[];
  classFeatures: CompendiumClassFeature[];
  species: CompendiumSpecies[];
  backgrounds: CompendiumBackground[];
}
