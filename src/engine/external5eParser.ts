import type {
  CompendiumClassFeature,
  CompendiumData,
  CompendiumFeat,
  CompendiumItem,
  CompendiumOptionalFeature,
  CompendiumSpell,
  ItemCategory,
  ItemRarity,
} from '../types/character.ts';

const SCHOOL_MAP: Record<string, string> = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment',
  V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation',
};

const DMG_MAP: Record<string, string> = {
  A: 'Acid', B: 'Bludgeoning', C: 'Cold', F: 'Fire', O: 'Force',
  L: 'Lightning', N: 'Necrotic', P: 'Piercing', I: 'Poison',
  Y: 'Psychic', R: 'Radiant', S: 'Slashing', T: 'Thunder',
};

const LEGACY_2014_SOURCES = new Set(['PHB', 'DMG', 'MM', 'XGE', 'TCE', 'ERLW', 'FTD', 'MPMM', 'SCAG', 'VGM', 'MTF', 'EEPC']);

function inferEdition(source: string): '2024' | '2014' {
  return LEGACY_2014_SOURCES.has(source) ? '2014' : '2024';
}

export function cleanRuntime5eText(input: unknown): string {
  if (input == null) return '';
  let str = String(input)
    .replace(/\{=baseName(?:\/[a-z])?\}/gi, 'weapon')
    .replace(/\{=dmgType\}/gi, 'weapon')
    .replace(/\{=[a-zA-Z0-9_/]+\}/g, 'item');

  let prev = '';
  let guard = 0;
  while (str !== prev && guard++ < 8) {
    prev = str;
    str = str.replace(/\{@([a-zA-Z0-9]+)(?:\s+([^{}]*))?\}/g, (_m, tag: string, body = '') => {
      const t = tag.toLowerCase();
      const parts = body.split('|').map((s: string) => s.trim());
      if (t === 'h') return 'Hit: ';
      if (t === 'm') return 'Miss: ';
      if (t === 'hit') return `${body.startsWith('+') || body.startsWith('-') ? '' : '+'}${parts[0]}`;
      if (t === 'dc') return `DC ${parts[0]}`;
      if (t === 'dice' || t === 'damage' || t === 'd20') return parts[1] || parts[0];
      if (t === 'scaledice' || t === 'scaledamage') return parts[2] || parts[0];
      return parts[2] || parts[0] || '';
    });
  }
  return str.trim();
}

function flatten(entries: unknown): string {
  if (!entries) return '';
  if (typeof entries === 'string') return cleanRuntime5eText(entries);
  if (!Array.isArray(entries)) return cleanRuntime5eText(entries);
  return entries
    .map((e) => {
      if (typeof e === 'string') return cleanRuntime5eText(e);
      if (e && typeof e === 'object') {
        const obj = e as Record<string, unknown>;
        if (obj.type === 'list' && Array.isArray(obj.items)) {
          return obj.items
            .map((it) =>
              typeof it === 'string'
                ? `• ${cleanRuntime5eText(it)}`
                : `• ${cleanRuntime5eText((it as Record<string, unknown>).name || '')}: ${flatten(
                    (it as Record<string, unknown>).entries || (it as Record<string, unknown>).entry,
                  )}`,
            )
            .join('\n');
        }
        const head = obj.name ? `${cleanRuntime5eText(obj.name)}. ` : '';
        return `${head}${flatten(obj.entries || obj.entry)}`.trim();
      }
      return '';
    })
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Parses an arbitrary user-dropped 5etools / Plutonium JSON file into runtime Compendium entries.
 */
export function parseExternal5eJson(
  raw: Record<string, unknown>,
): { added: Partial<CompendiumData>; counts: Record<string, number> } {
  const spells: CompendiumSpell[] = [];
  const items: CompendiumItem[] = [];
  const feats: CompendiumFeat[] = [];
  const optionalFeatures: CompendiumOptionalFeature[] = [];
  const classFeatures: CompendiumClassFeature[] = [];

  const rawSpells = Array.isArray(raw.spell) ? raw.spell : [];
  for (const s of rawSpells as Record<string, unknown>[]) {
    if (!s.name) continue;
    const desc = flatten(s.entries);
    const dmgMatch = desc.match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/);
    const timeArr = Array.isArray(s.time) ? (s.time as Record<string, unknown>[]) : [];
    const t0 = timeArr[0];
    const castingTime = t0 ? `${t0.number || 1} ${t0.unit || 'Action'}` : '1 Action';
    const durArr = Array.isArray(s.duration) ? (s.duration as Record<string, unknown>[]) : [];
    const d0 = durArr[0];
    const saves = Array.isArray(s.savingThrow) ? (s.savingThrow as string[]) : [];
    const spAtk = Array.isArray(s.spellAttack) ? (s.spellAttack as string[]) : [];

    spells.push({
      id: `ext_sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(s.name),
      source: String(s.source || 'Homebrew'),
      ed: inferEdition(String(s.source || 'Homebrew')),
      level: Number(s.level ?? 0),
      school: SCHOOL_MAP[String(s.school)] || String(s.school || 'Evocation'),
      castingTime,
      range: 'See description',
      components: 'V, S',
      material: '',
      duration: d0?.type === 'instant' ? 'Instantaneous' : 'See description',
      concentration: Boolean(d0?.concentration),
      ritual: Boolean((s.meta as Record<string, unknown> | undefined)?.ritual),
      classes: [],
      attackType: spAtk.length ? (spAtk.includes('M') ? 'msak' : 'rsak') : saves.length ? 'save' : 'util',
      saveAbility: saves[0] ? saves[0].slice(0, 3).toUpperCase() : '',
      damageFormula: dmgMatch ? dmgMatch[1] : '',
      damageType: '',
      description: desc,
    });
  }

  const rawItems = [
    ...(Array.isArray(raw.item) ? raw.item : []),
    ...(Array.isArray(raw.baseitem) ? raw.baseitem : []),
  ];
  for (const it of rawItems as Record<string, unknown>[]) {
    if (!it.name) continue;
    const rawT = String(it.type || '').split('|')[0];
    const type: ItemCategory =
      rawT === 'M' || rawT === 'R' || it.dmg1
        ? 'weapon'
        : rawT === 'P' || rawT === 'SC' || rawT === 'A'
          ? 'consumable'
          : rawT === 'AT' || rawT === 'T'
            ? 'tool'
            : rawT === 'LA' || rawT === 'MA' || rawT === 'HA' || rawT === 'S' || it.wondrous
              ? 'equipment'
              : 'loot';
    const rarity = (String(it.rarity || 'common').toLowerCase() as ItemRarity) || 'common';
    items.push({
      id: `ext_it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(it.name),
      source: String(it.source || 'Homebrew'),
      ed: inferEdition(String(it.source || 'Homebrew')),
      type,
      rarity: ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'].includes(rarity)
        ? rarity
        : 'common',
      isMagic: Boolean(it.wondrous || it.reqAttune || (it.rarity && it.rarity !== 'none')),
      weight: Number(it.weight || 0),
      valueGp: typeof it.value === 'number' ? Number((it.value / 100).toFixed(2)) : 0,
      reqAttune: Boolean(it.reqAttune),
      attuneNote: typeof it.reqAttune === 'string' ? cleanRuntime5eText(it.reqAttune) : '',
      damage: String(it.dmg1 || ''),
      versatileDamage: String(it.dmg2 || ''),
      damageType: DMG_MAP[String(it.dmgType || '')] || '',
      range: String(it.range || ''),
      bonusWeapon: it.bonusWeapon ? parseInt(String(it.bonusWeapon), 10) || 0 : 0,
      properties: [],
      mastery: [],
      charges: Number(it.charges || 0),
      description: flatten(it.entries),
    });
  }

  for (const f of (Array.isArray(raw.feat) ? raw.feat : []) as Record<string, unknown>[]) {
    if (!f.name) continue;
    feats.push({
      id: `ext_ft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(f.name),
      source: String(f.source || 'Homebrew'),
      ed: '2024',
      category: 'Imported Feat',
      description: flatten(f.entries),
    });
  }

  for (const o of (Array.isArray(raw.optionalfeature) ? raw.optionalfeature : []) as Record<string, unknown>[]) {
    if (!o.name) continue;
    optionalFeatures.push({
      id: `ext_op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(o.name),
      source: String(o.source || 'Homebrew'),
      ed: '2024',
      featureTypes: Array.isArray(o.featureType) ? (o.featureType as string[]) : ['Optional'],
      description: flatten(o.entries),
    });
  }

  for (const cf of [
    ...(Array.isArray(raw.classFeature) ? raw.classFeature : []),
    ...(Array.isArray(raw.subclassFeature) ? raw.subclassFeature : []),
  ] as Record<string, unknown>[]) {
    if (!cf.name) continue;
    classFeatures.push({
      id: `ext_cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(cf.name),
      className: String(cf.className || 'Custom'),
      subclassName: String(cf.subclassShortName || ''),
      level: Number(cf.level || 1),
      source: String(cf.source || 'Homebrew'),
      ed: '2024',
      description: flatten(cf.entries),
    });
  }

  return {
    added: { spells, items, feats, optionalFeatures, classFeatures },
    counts: {
      spells: spells.length,
      items: items.length,
      feats: feats.length,
      optionalFeatures: optionalFeatures.length,
      classFeatures: classFeatures.length,
    },
  };
}
