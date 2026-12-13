import type {
  CompendiumBackground,
  CompendiumClassFeature,
  CompendiumData,
  CompendiumFeat,
  CompendiumItem,
  CompendiumOptionalFeature,
  CompendiumSpecies,
  CompendiumSpell,
  ItemCategory,
  ItemRarity,
} from '../types/character.ts';
import type { CompendiumReleaseCheck, CompendiumUpdateStatus } from './desktopBridge.ts';
import { saveCompendiumIdb } from './browserStorage.ts';

const GITHUB_LATEST_API = 'https://api.github.com/repos/5etools-mirror-3/5etools-src/releases/latest';
const RAW_BASE = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src';
const RELEASE_TAG_RE = /^[A-Za-z0-9._-]{1,40}$/;

const CORE_SOURCES = new Set([
  'XPHB', 'XDMG', 'XMM', 'EFA', 'FRHoF', 'LOR',
  'PHB', 'DMG', 'XGE', 'TCE', 'ERLW', 'FTD', 'MPMM',
  'SCC', 'AAG', 'BMT', 'SCAG', 'EGW', 'GGR', 'VRGR',
  'WBtW', 'SatO', 'DSotDQ', 'BGG', 'AI', 'IDRotF', 'TDCSR',
]);

const EDITION_2024_SOURCES = new Set(['XPHB', 'XDMG', 'XMM', 'EFA', 'FRHoF', 'LOR']);

const CORE_CLASS_FILES = [
  'class-artificer.json', 'class-barbarian.json', 'class-bard.json',
  'class-cleric.json', 'class-druid.json', 'class-fighter.json',
  'class-monk.json', 'class-paladin.json', 'class-ranger.json',
  'class-rogue.json', 'class-sorcerer.json', 'class-warlock.json',
  'class-wizard.json',
];

const SCHOOL_MAP: Record<string, string> = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment',
  V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation',
};

const DMG_TYPE_MAP: Record<string, string> = {
  A: 'Acid', B: 'Bludgeoning', C: 'Cold', F: 'Fire', O: 'Force',
  L: 'Lightning', N: 'Necrotic', P: 'Piercing', I: 'Poison',
  Y: 'Psychic', R: 'Radiant', S: 'Slashing', T: 'Thunder',
};

const PROP_MAP: Record<string, string> = {
  A: 'Ammunition', AF: 'Ammunition (Futuristic)', BF: 'Burst Fire',
  F: 'Finesse', H: 'Heavy', L: 'Light', LD: 'Loading', R: 'Reach',
  RLD: 'Reload', S: 'Special', T: 'Thrown', '2H': 'Two-Handed',
  V: 'Versatile', Vst: 'Vestige',
};

const ITEM_TYPE_MAP: Record<string, ItemCategory> = {
  M: 'weapon', R: 'weapon', A: 'consumable', AF: 'consumable',
  LA: 'equipment', MA: 'equipment', HA: 'equipment', S: 'equipment',
  P: 'consumable', SC: 'consumable', FD: 'consumable',
  AT: 'tool', T: 'tool', INS: 'tool', GS: 'tool',
  G: 'loot', SCF: 'equipment', WD: 'equipment', RD: 'equipment',
  RG: 'equipment', W: 'equipment', $: 'loot', EXP: 'consumable',
  TG: 'loot', MNT: 'loot', TAH: 'loot', VEH: 'loot', SHP: 'loot', AIR: 'loot',
};

const OPT_TYPE_MAP: Record<string, string> = {
  AI: 'Artificer Plan / Infusion',
  EI: 'Eldritch Invocation',
  MM: 'Metamagic',
  MV: 'Maneuver',
  'MV:B': 'Battle Master Maneuver',
  'FS:F': 'Fighting Style',
  'FS:P': 'Fighting Style',
  'FS:R': 'Fighting Style',
  'FS:B': 'Fighting Style',
  RN: 'Rune',
  PB: 'Pact Boon',
  AS: 'Arcane Shot',
  ED: 'Elemental Discipline',
  OTH: 'Optional Feature',
};

const TAG_RE = /\{@([a-zA-Z0-9]+)(?:\s+([^{}]*))?\}/g;
const DICE_RE = /\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/;

export function validateReleaseTag(tag: string): string {
  const clean = (tag || '').trim();
  if (!RELEASE_TAG_RE.test(clean) || clean.includes('..')) {
    throw new Error(`Invalid release tag: ${clean}`);
  }
  return clean;
}

export function clean5eText(val: unknown): string {
  if (val == null) return '';
  let s = String(val)
    .replace(/\{=baseName(?:\/[a-z])?\}/gi, 'weapon')
    .replace(/\{=dmgType\}/gi, 'weapon')
    .replace(/\{=[a-zA-Z0-9_/]+\}/g, 'item');

  const repl = (_match: string, tag: string, body = ''): string => {
    const t = tag.toLowerCase();
    const parts = body.split('|').map((p) => p.trim());
    if (t === 'h') return 'Hit: ';
    if (t === 'm') return 'Miss: ';
    if (t === 'acttrigger') return 'Trigger: ';
    if (t === 'actresponse') return 'Response: ';
    if (t === 'atk' || t === 'atkr') {
      const codes = body.replace(/\s+/g, '').split(',');
      const lbls = codes.map((c) => {
        if (c === 'mw' || c === 'm') return 'Melee Attack';
        if (c === 'rw' || c === 'r') return 'Ranged Attack';
        if (c === 'ms') return 'Melee Spell Attack';
        if (c === 'rs') return 'Ranged Spell Attack';
        return c.toUpperCase();
      });
      return `${lbls.join(' or ')}: `;
    }
    if (t === 'hit') {
      const p0 = parts[0] || '';
      return `${p0.startsWith('+') || p0.startsWith('-') ? '' : '+'}${p0}`;
    }
    if (t === 'hityourspellattack') return parts[0] || 'your spell attack modifier';
    if (t === 'dc') return `DC ${parts[0] || ''}`;
    if (t === 'dcyourspellsave') return 'your Spell Save DC';
    if (t === 'recharge') return parts[0] ? `(Recharge ${parts[0]}–6)` : '(Recharge 6)';
    if (t === 'chance') return `${parts[0] || ''}%`;
    if (t === 'dice' || t === 'damage' || t === 'd20') return parts[1] || parts[0] || '';
    if (t === 'scaledice' || t === 'scaledamage') return parts[2] || parts[0] || '';
    if (t === 'filter' || t === 'i' || t === 'b' || t === 'u' || t === 's' || t === 'note' || t === 'footnote' || t === 'highlight') {
      return parts[0] || '';
    }
    if (parts.length > 2 && parts[2]) return parts[2];
    return parts[0] || '';
  };

  for (let i = 0; i < 8; i++) {
    const nxt = s.replace(TAG_RE, repl);
    if (nxt === s) break;
    s = nxt;
  }
  return s.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function flattenEntries(entries: unknown): string {
  if (!entries) return '';
  if (typeof entries === 'string') return clean5eText(entries);
  const arr = Array.isArray(entries) ? entries : [entries];
  const out: string[] = [];

  for (const e of arr) {
    if (typeof e === 'string') {
      const cleaned = clean5eText(e);
      if (cleaned) out.push(cleaned);
    } else if (e && typeof e === 'object') {
      const obj = e as Record<string, unknown>;
      if (obj.type === 'list' && Array.isArray(obj.items)) {
        for (const it of obj.items) {
          if (typeof it === 'string') {
            out.push(`• ${clean5eText(it)}`);
          } else if (it && typeof it === 'object') {
            const itObj = it as Record<string, unknown>;
            const head = itObj.name ? `${clean5eText(itObj.name)}: ` : '';
            const body = itObj.entry ? clean5eText(itObj.entry) : flattenEntries(itObj.entries);
            out.push(`• ${head}${body}`);
          }
        }
      } else if (obj.type === 'table' && Array.isArray(obj.rows)) {
        const cap = obj.caption ? `${clean5eText(obj.caption)}:\n` : '';
        const hdrs = Array.isArray(obj.colLabels)
          ? obj.colLabels.map((c) => clean5eText(c)).join(' | ')
          : '';
        const rows = obj.rows.map((r) => {
          const cells = Array.isArray(r)
            ? r
            : r && typeof r === 'object' && Array.isArray((r as Record<string, unknown>).row)
              ? ((r as Record<string, unknown>).row as unknown[])
              : [];
          return cells
            .map((c) =>
              clean5eText(c && typeof c === 'object' ? (c as Record<string, unknown>).entry : c),
            )
            .join(' | ');
        });
        out.push(`${cap}${hdrs ? `${hdrs}\n` : ''}${rows.join('\n')}`);
      } else if (obj.type === 'quote') {
        const body = flattenEntries(obj.entries);
        const by = obj.by ? ` — ${clean5eText(obj.by)}` : '';
        out.push(`"${body}"${by}`);
      } else {
        const head = obj.name ? `${clean5eText(obj.name)}. ` : '';
        const body = obj.entries ? flattenEntries(obj.entries) : clean5eText(obj.entry ?? '');
        const txt = `${head}${body}`.trim();
        if (txt) out.push(txt);
      }
    }
  }
  return out.filter(Boolean).join('\n\n');
}

function slugId(prefix: string, ...parts: unknown[]): string {
  const raw = parts.map((p) => String(p ?? '')).join('_');
  return `${prefix}_${raw.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`;
}

export function compileCompendiumFromRawFiles(
  files: Record<string, unknown>,
  tagName: string,
): CompendiumData {
  const lookup = (files['generated/gendata-spell-source-lookup.json'] as Record<string, Record<string, Record<string, unknown>>>) || {};

  // Spells
  const spells: CompendiumSpell[] = [];
  const uMap: Record<string, string> = {
    action: 'Action',
    bonus: 'Bonus Action',
    reaction: 'Reaction',
    minute: 'Minute',
    hour: 'Hour',
    special: 'Special',
  };

  for (const [rel, raw] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    if (!rel.startsWith('spells/spells-') || !rel.endsWith('.json')) continue;
    const d = raw as { spell?: Record<string, unknown>[] };
    for (const sp of d.spell || []) {
      const src = String(sp.source || '');
      if (!CORE_SOURCES.has(src)) continue;

      const tArr = Array.isArray(sp.time) ? (sp.time as Record<string, unknown>[]) : [];
      const t0 = tArr[0] || {};
      const rawUnit = String(t0.unit || 'action');
      const unit = uMap[rawUnit] || rawUnit;
      const num = Number(t0.number ?? 1);
      const castingTime =
        unit === 'Special' ? 'Special' : `${num} ${unit}${num > 1 && !unit.endsWith('s') ? 's' : ''}`;

      const rng = (sp.range || {}) as Record<string, unknown>;
      const dist = (rng.distance || {}) as Record<string, unknown>;
      let rangeTxt = 'Self';
      if (rng.type === 'special') {
        rangeTxt = 'Special';
      } else if (rng.type === 'point') {
        const dt = String(dist.type || 'self');
        if (dt === 'self' || dt === 'touch' || dt === 'sight' || dt === 'unlimited') {
          rangeTxt = dt.charAt(0).toUpperCase() + dt.slice(1);
        } else {
          rangeTxt = `${dist.amount ?? ''} ${dt === 'feet' ? 'ft.' : dt.charAt(0).toUpperCase() + dt.slice(1)}`.trim();
        }
      } else {
        const shapeRaw = String(rng.type || 'Self');
        const shape = shapeRaw.charAt(0).toUpperCase() + shapeRaw.slice(1);
        const dt = String(dist.type || 'feet');
        rangeTxt = `Self (${dist.amount ?? ''} ${dt === 'feet' ? 'ft.' : dt} ${shape})`.replace(/\s+/g, ' ');
      }

      const dArr = Array.isArray(sp.duration) ? (sp.duration as Record<string, unknown>[]) : [];
      const d0 = dArr[0] || {};
      const conc = Boolean(d0.concentration);
      const dt = String(d0.type || 'instant');
      let durTxt = 'Special';
      if (dt === 'instant') {
        durTxt = 'Instantaneous';
      } else if (dt === 'permanent') {
        durTxt = 'Until dispelled';
      } else if (dt === 'timed' && d0.duration && typeof d0.duration === 'object') {
        const durObj = d0.duration as Record<string, unknown>;
        const dn = Number(durObj.amount ?? 1);
        const du = String(durObj.type || 'minute');
        durTxt = `${conc ? 'Conc., up to ' : ''}${dn} ${du}${dn > 1 ? 's' : ''}`;
      }

      const comp = (sp.components || {}) as Record<string, unknown>;
      const cParts = [comp.v ? 'V' : '', comp.s ? 'S' : '', comp.m ? 'M' : ''].filter(Boolean);
      const mVal = comp.m;
      const mat = clean5eText(
        typeof mVal === 'string'
          ? mVal
          : mVal && typeof mVal === 'object'
            ? (mVal as Record<string, unknown>).text || ''
            : '',
      );

      const body = flattenEntries(sp.entries);
      const higher = sp.entriesHigherLevel ? `\n\n${flattenEntries(sp.entriesHigherLevel)}` : '';
      const fullDesc = `${body}${higher}`.trim();
      const saves = Array.isArray(sp.savingThrow)
        ? (sp.savingThrow as unknown[]).map((x) => String(x).slice(0, 3).toUpperCase())
        : [];
      const spAtk = Array.isArray(sp.spellAttack) ? (sp.spellAttack as string[]) : [];
      const dmgTypes = Array.isArray(sp.damageInflict) ? (sp.damageInflict as string[]) : [];
      const diceM = DICE_RE.exec(body);

      const classes = new Set<string>();
      const spName = String(sp.name || '');
      const luEntry = lookup[src.toLowerCase()]?.[spName.toLowerCase()] as Record<string, unknown> | undefined;
      const clsMap = luEntry?.class as Record<string, Record<string, unknown>> | undefined;
      if (clsMap && typeof clsMap === 'object') {
        for (const [clsSrc, clsObj] of Object.entries(clsMap)) {
          if (CORE_SOURCES.has(clsSrc) && clsObj && typeof clsObj === 'object') {
            for (const cName of Object.keys(clsObj)) classes.add(cName);
          }
        }
      }

      const schoolCode = String(sp.school || '');
      const meta = (sp.meta || {}) as Record<string, unknown>;
      spells.push({
        id: slugId('sp', spName, src),
        name: spName,
        source: src,
        ed: EDITION_2024_SOURCES.has(src) ? '2024' : '2014',
        level: Number(sp.level ?? 0),
        school: SCHOOL_MAP[schoolCode] || schoolCode || 'Evocation',
        castingTime,
        range: rangeTxt,
        components: cParts.join(', '),
        material: mat,
        duration: durTxt,
        concentration: conc,
        ritual: Boolean(meta.ritual),
        classes: Array.from(classes).sort(),
        attackType: spAtk.length ? (spAtk.includes('M') ? 'msak' : 'rsak') : saves.length ? 'save' : 'util',
        saveAbility: saves[0] || '',
        damageFormula: diceM ? diceM[1].replace(/\s+/g, '') : '',
        damageType: dmgTypes[0] ? dmgTypes[0].charAt(0).toUpperCase() + dmgTypes[0].slice(1) : '',
        description: fullDesc,
      });
    }
  }
  spells.sort(
    (a, b) => a.level - b.level || a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1),
  );

  // Items
  const itemsRaw = ((files['items.json'] as { item?: Record<string, unknown>[] } | undefined)?.item) || [];
  const baseRaw = ((files['items-base.json'] as { baseitem?: Record<string, unknown>[] } | undefined)?.baseitem) || [];
  const mvRaw = ((files['magicvariants.json'] as { magicvariant?: Record<string, unknown>[] } | undefined)?.magicvariant) || [];

  const convertItem = (it: Record<string, unknown>, isMv: boolean): CompendiumItem | null => {
    const inh = isMv ? ((it.inherits as Record<string, unknown>) || {}) : {};
    const src = String((isMv ? inh.source : it.source) || it.source || '');
    if (!CORE_SOURCES.has(src)) return null;
    const rawName = String(it.name || '');
    const merged: Record<string, unknown> = isMv
      ? { ...inh, name: rawName.replace(/\s*\(\*\)\s*$/, ''), source: src }
      : it;
    const name = String(merged.name || '');
    const rawT = String(merged.type || '').split('|')[0];

    let itype: ItemCategory;
    if (merged.containerCapacity || /bag of holding|backpack|pouch|chest|sack|quiver|haversack|portable hole/i.test(name)) {
      itype = 'container';
    } else if (rawT in ITEM_TYPE_MAP) {
      itype = ITEM_TYPE_MAP[rawT];
    } else if (merged.weapon || merged.dmg1) {
      itype = 'weapon';
    } else if (merged.armor || merged.ac || merged.wondrous) {
      itype = 'equipment';
    } else {
      itype = 'loot';
    }

    const props = (Array.isArray(merged.property) ? merged.property : [])
      .filter((p): p is string => typeof p === 'string')
      .map((p) => {
        const code = p.split('|')[0];
        return PROP_MAP[code] || code;
      });
    const mastery = (Array.isArray(merged.mastery) ? merged.mastery : [])
      .filter((m): m is string => typeof m === 'string')
      .map((m) => m.split('|')[0]);
    const dmgType = DMG_TYPE_MAP[String(merged.dmgType || '')] || '';
    const desc = flattenEntries(merged.entries || it.entries);

    let armor: CompendiumItem['armor'] | undefined;
    if (rawT === 'LA' || rawT === 'MA' || rawT === 'HA' || rawT === 'S' || merged.ac || merged.bonusAc) {
      const bStr = String(merged.bonusAc ?? '').replace(/[^-\d]/g, '');
      const bonusAc = bStr ? parseInt(bStr, 10) : 0;
      const isSh = rawT === 'S' || /shield/i.test(name);
      armor = {
        kind: isSh ? 'shield' : rawT === 'LA' ? 'light' : rawT === 'MA' ? 'medium' : rawT === 'HA' ? 'heavy' : 'bonus',
        base: Number(merged.ac ?? (isSh ? 2 : 0)),
        dexCap: rawT === 'MA' ? 2 : rawT === 'HA' ? 0 : null,
        bonus: bonusAc,
        stealthDisadvantage: Boolean(merged.stealth),
      };
    }

    const bwStr = String(merged.bonusWeapon ?? '').replace(/[^-\d]/g, '');
    const bonusWpn = bwStr ? parseInt(bwStr, 10) : 0;
    const reqAttune = Boolean(merged.reqAttune);
    const attuneNote = typeof merged.reqAttune === 'string' ? clean5eText(merged.reqAttune) : '';
    const rawRarity = String(merged.rarity || 'none').toLowerCase();
    const rarityNormalized =
      rawRarity === 'none' || rawRarity === 'unknown' || rawRarity === 'unknown (magic)'
        ? 'common'
        : rawRarity;
    const validRarities: ItemRarity[] = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];
    const rarity: ItemRarity = validRarities.includes(rarityNormalized as ItemRarity)
      ? (rarityNormalized as ItemRarity)
      : 'common';

    const out: CompendiumItem = {
      id: slugId('it', name, src),
      name,
      source: src,
      ed: EDITION_2024_SOURCES.has(src) ? '2024' : '2014',
      type: itype,
      rarity,
      isMagic: Boolean(
        merged.wondrous ||
          (rawRarity !== 'none' && rawRarity !== 'unknown') ||
          isMv ||
          bonusWpn ||
          merged.bonusAc ||
          reqAttune,
      ),
      weight: typeof merged.weight === 'number' ? merged.weight : 0,
      valueGp: typeof merged.value === 'number' ? Math.round((merged.value / 100) * 100) / 100 : 0,
      reqAttune,
      attuneNote,
      damage: String(merged.dmg1 || ''),
      versatileDamage: String(merged.dmg2 || ''),
      damageType: dmgType,
      range: String(merged.range || ''),
      bonusWeapon: bonusWpn,
      properties: props,
      mastery,
      charges: typeof merged.charges === 'number' ? merged.charges : 0,
      description:
        desc ||
        (itype === 'weapon' && merged.dmg1
          ? `${merged.dmg1} ${dmgType} weapon. ${props.join(', ')}`.trim()
          : ''),
    };
    if (armor) out.armor = armor;
    return out;
  };

  const items: CompendiumItem[] = [];
  const seenItems = new Set<string>();
  for (const [srcList, isMv] of [
    [baseRaw, false],
    [itemsRaw, false],
    [mvRaw, true],
  ] as [Record<string, unknown>[], boolean][]) {
    for (const rawIt of srcList) {
      const obj = convertItem(rawIt, isMv);
      if (!obj) continue;
      const k = `${obj.name.toLowerCase()}|${obj.source}`;
      if (seenItems.has(k)) continue;
      seenItems.add(k);
      items.push(obj);
    }
  }
  items.sort(
    (a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1),
  );

  // Feats
  const catMap: Record<string, string> = {
    O: 'Origin',
    G: 'General',
    FS: 'Fighting Style',
    'FS:P': 'Fighting Style',
    'FS:R': 'Fighting Style',
    EB: 'Epic Boon',
  };
  const featsRaw = ((files['feats.json'] as { feat?: Record<string, unknown>[] } | undefined)?.feat) || [];
  const feats: CompendiumFeat[] = featsRaw
    .filter((f) => CORE_SOURCES.has(String(f.source || '')))
    .map((f) => {
      const src = String(f.source || '');
      return {
        id: slugId('ft', f.name, src),
        name: String(f.name || ''),
        source: src,
        ed: (EDITION_2024_SOURCES.has(src) ? '2024' : '2014') as '2024' | '2014',
        category: catMap[String(f.category || '')] || 'Feat',
        description: flattenEntries(f.entries),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1));

  // Optional features
  const optRaw =
    ((files['optionalfeatures.json'] as { optionalfeature?: Record<string, unknown>[] } | undefined)?.optionalfeature) ||
    [];
  const optionalFeatures: CompendiumOptionalFeature[] = optRaw
    .filter((o) => CORE_SOURCES.has(String(o.source || '')))
    .map((o) => {
      const src = String(o.source || '');
      return {
        id: slugId('op', o.name, src),
        name: String(o.name || ''),
        source: src,
        ed: (EDITION_2024_SOURCES.has(src) ? '2024' : '2014') as '2024' | '2014',
        featureTypes: (Array.isArray(o.featureType) ? (o.featureType as string[]) : []).map(
          (c) => OPT_TYPE_MAP[c] || c,
        ),
        description: flattenEntries(o.entries),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1));

  // Class & subclass features
  const classFeatures: CompendiumClassFeature[] = [];
  const seenCf = new Set<string>();
  for (const fname of CORE_CLASS_FILES) {
    const cd = files[`class/${fname}`] as
      | { classFeature?: Record<string, unknown>[]; subclassFeature?: Record<string, unknown>[] }
      | undefined;
    if (!cd) continue;
    for (const cf of cd.classFeature || []) {
      const src = String(cf.source || '');
      if (!CORE_SOURCES.has(src)) continue;
      const cid = slugId('cf', cf.className, cf.level ?? 1, cf.name, src);
      const desc = flattenEntries(cf.entries);
      if (!desc || seenCf.has(cid)) continue;
      seenCf.add(cid);
      classFeatures.push({
        id: cid,
        name: String(cf.name || ''),
        className: String(cf.className || ''),
        subclassName: '',
        level: Number(cf.level ?? 1),
        source: src,
        ed: EDITION_2024_SOURCES.has(src) ? '2024' : '2014',
        description: desc,
      });
    }
    for (const scf of cd.subclassFeature || []) {
      const src = String(scf.source || '');
      if (!CORE_SOURCES.has(src)) continue;
      const cid = slugId('scf', scf.className, scf.subclassShortName, scf.level ?? 3, scf.name, src);
      const desc = flattenEntries(scf.entries);
      if (!desc || seenCf.has(cid)) continue;
      seenCf.add(cid);
      classFeatures.push({
        id: cid,
        name: String(scf.name || ''),
        className: String(scf.className || ''),
        subclassName: String(scf.subclassShortName || ''),
        level: Number(scf.level ?? 3),
        source: src,
        ed: EDITION_2024_SOURCES.has(src) ? '2024' : '2014',
        description: desc,
      });
    }
  }
  classFeatures.sort(
    (a, b) => a.className.localeCompare(b.className) || a.level - b.level || a.name.localeCompare(b.name),
  );

  // Species
  const racesRaw = ((files['races.json'] as { race?: Record<string, unknown>[] } | undefined)?.race) || [];
  const species: CompendiumSpecies[] = racesRaw
    .filter((r) => CORE_SOURCES.has(String(r.source || '')))
    .map((r) => {
      const src = String(r.source || '');
      const spd =
        typeof r.speed === 'number'
          ? r.speed
          : r.speed && typeof r.speed === 'object'
            ? Number((r.speed as Record<string, unknown>).walk ?? 30)
            : 30;
      return {
        id: slugId('sp_race', r.name, src),
        name: String(r.name || ''),
        source: src,
        ed: (EDITION_2024_SOURCES.has(src) ? '2024' : '2014') as '2024' | '2014',
        size: Array.isArray(r.size) ? r.size.join('/') : 'M',
        speed: spd,
        darkvision: Number(r.darkvision ?? 0),
        description: flattenEntries(r.entries),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1));

  // Backgrounds
  const bgsRaw = ((files['backgrounds.json'] as { background?: Record<string, unknown>[] } | undefined)?.background) || [];
  const backgrounds: CompendiumBackground[] = bgsRaw
    .filter((b) => CORE_SOURCES.has(String(b.source || '')))
    .map((b) => {
      const src = String(b.source || '');
      return {
        id: slugId('bg', b.name, src),
        name: String(b.name || ''),
        source: src,
        ed: (EDITION_2024_SOURCES.has(src) ? '2024' : '2014') as '2024' | '2014',
        description: flattenEntries(b.entries),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1) - (b.ed === '2024' ? -1 : 1));

  return {
    meta: {
      builtAt: new Date().toISOString(),
      source: `5etools-src ${tagName}`,
      version: tagName,
    },
    spells,
    items,
    feats,
    optionalFeatures,
    classFeatures,
    species,
    backgrounds,
  };
}

export async function checkBrowserCompendiumUpdate(
  installedVersion: string,
): Promise<CompendiumReleaseCheck> {
  try {
    const res = await fetch(GITHUB_LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (res.status === 403 || res.status === 429) {
      return {
        ok: false,
        installedVersion,
        error: 'GitHub API rate limit reached. Try again in a few minutes.',
      };
    }
    if (!res.ok) {
      return { ok: false, installedVersion, error: `GitHub returned HTTP ${res.status}` };
    }
    const rel = (await res.json()) as Record<string, unknown>;
    const rawTag = String(rel.tag_name || rel.name || '');
    const tag = validateReleaseTag(rawTag);
    return {
      ok: true,
      installedVersion,
      latestVersion: tag,
      publishedAt: String(rel.published_at || ''),
      releaseUrl: String(rel.html_url || 'https://github.com/5etools-mirror-3/5etools-src/releases'),
      updateAvailable: Boolean(tag && installedVersion !== tag),
    };
  } catch (err) {
    return {
      ok: false,
      installedVersion,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function fetchJsonFromTag(tag: string, relPath: string): Promise<unknown> {
  const url = `${RAW_BASE}/${encodeURIComponent(tag)}/data/${relPath}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${relPath} (HTTP ${res.status})`);
  }
  return await res.json();
}

export async function runBrowserCompendiumUpdate(
  tagInput: string,
  onProgress: (st: CompendiumUpdateStatus) => void,
): Promise<{ compendium: CompendiumData; version: string; counts: Record<string, number> }> {
  const tag = validateReleaseTag(tagInput);
  onProgress({
    state: 'downloading',
    percent: 2,
    message: `Reading 5etools ${tag} file index...`,
    version: tag,
  });

  const spellIndex = (await fetchJsonFromTag(tag, 'spells/index.json')) as Record<string, string>;
  const spellFiles = Object.entries(spellIndex)
    .filter(([src]) => CORE_SOURCES.has(src))
    .map(([, fname]) => `spells/${fname}`)
    .filter((p) => !p.includes('..'));

  const allPaths = Array.from(
    new Set([
      ...spellFiles,
      'generated/gendata-spell-source-lookup.json',
      'items.json',
      'items-base.json',
      'magicvariants.json',
      'feats.json',
      'optionalfeatures.json',
      'races.json',
      'backgrounds.json',
      ...CORE_CLASS_FILES.map((f) => `class/${f}`),
    ]),
  );

  const files: Record<string, unknown> = {};
  let completed = 0;
  let nextIdx = 0;
  const concurrency = 6;

  const worker = async () => {
    while (nextIdx < allPaths.length) {
      const idx = nextIdx++;
      const rel = allPaths[idx];
      files[rel] = await fetchJsonFromTag(tag, rel);
      completed++;
      const pct = Math.min(78, 5 + Math.round((completed / allPaths.length) * 73));
      onProgress({
        state: 'downloading',
        percent: pct,
        message: `Downloading 5etools ${tag} (${completed}/${allPaths.length} files)...`,
        version: tag,
      });
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, allPaths.length) }, () => worker()));

  onProgress({
    state: 'compiling',
    percent: 84,
    message: `Compiling 5etools ${tag} compendium...`,
    version: tag,
  });

  const compendium = compileCompendiumFromRawFiles(files, tag);

  onProgress({
    state: 'compiling',
    percent: 95,
    message: 'Saving compendium offline in browser storage...',
    version: tag,
  });

  await saveCompendiumIdb(tag, compendium);

  const counts = {
    spells: compendium.spells.length,
    items: compendium.items.length,
    feats: compendium.feats.length,
    optionalFeatures: compendium.optionalFeatures.length,
    classFeatures: compendium.classFeatures.length,
    species: compendium.species.length,
    backgrounds: compendium.backgrounds.length,
  };
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  onProgress({
    state: 'done',
    percent: 100,
    message: `Updated to 5etools ${tag} (${total.toLocaleString()} entries saved offline!)`,
    version: tag,
    counts,
  });

  return { compendium, version: tag, counts };
}
