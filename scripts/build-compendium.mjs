import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUTONIUM_DATA = String.raw`E:\AMPDatabase\Instances\EfraDD01\foundry-vtt\data\Data\modules\plutonium\data`;
const OUT_FILE = path.resolve(__dirname, '..', 'src', 'data', 'compendium.json');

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

const SCHOOL_MAP = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment',
  V: 'Evocation', I: 'Illusion', N: 'Necromancy', T: 'Transmutation',
};

const DMG_TYPE_MAP = {
  A: 'Acid', B: 'Bludgeoning', C: 'Cold', F: 'Fire', O: 'Force',
  L: 'Lightning', N: 'Necrotic', P: 'Piercing', I: 'Poison',
  Y: 'Psychic', R: 'Radiant', S: 'Slashing', T: 'Thunder',
};

const PROP_MAP = {
  A: 'Ammunition', AF: 'Ammunition (Futuristic)', BF: 'Burst Fire',
  F: 'Finesse', H: 'Heavy', L: 'Light', LD: 'Loading', R: 'Reach',
  RLD: 'Reload', S: 'Special', T: 'Thrown', '2H': 'Two-Handed',
  V: 'Versatile', Vst: 'Vestige',
};

const ITEM_TYPE_MAP = {
  M: 'weapon', R: 'weapon', A: 'consumable', AF: 'consumable',
  LA: 'equipment', MA: 'equipment', HA: 'equipment', S: 'equipment',
  P: 'consumable', SC: 'consumable', FD: 'consumable',
  AT: 'tool', T: 'tool', INS: 'tool', GS: 'tool',
  G: 'loot', SCF: 'equipment', WD: 'equipment', RD: 'equipment',
  RG: 'equipment', W: 'equipment', $: 'loot', EXP: 'consumable',
  TG: 'loot', MNT: 'loot', TAH: 'loot', VEH: 'loot', SHP: 'loot', AIR: 'loot',
};

const OPT_TYPE_MAP = {
  AI: 'Artificer Plan / Infusion',
  EI: 'Eldritch Invocation',
  MM: 'Metamagic',
  MV: 'Maneuver',
  'MV:B': 'Battle Master Maneuver',
  'MV:C2-UA': 'Cavalier Maneuver',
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

/**
 * Clean 5etools inline markup tags ({@tag ...}) recursively into plain readable text.
 */
export function clean5eText(input) {
  if (input == null) return '';
  let str = String(input);

  // Replace magicvariant template variables like {=baseName/l} or {=dmgType} first
  str = str
    .replace(/\{=baseName(?:\/[a-z])?\}/gi, 'weapon')
    .replace(/\{=dmgType\}/gi, 'weapon')
    .replace(/\{=[a-zA-Z0-9_/]+\}/g, 'item');

  // Repeat to resolve nested tags from innermost outward
  let prev;
  let guard = 0;
  do {
    prev = str;
    guard++;
    str = str.replace(/\{@([a-zA-Z0-9]+)(?:\s+([^{}]*))?\}/g, (_match, tag, body = '') => {
      const t = tag.toLowerCase();
      const parts = body.split('|').map((s) => s.trim());

      if (t === 'h') return 'Hit: ';
      if (t === 'm') return 'Miss: ';
      if (t === 'acttrigger') return 'Trigger: ';
      if (t === 'actresponse') return 'Response: ';
      if (t === 'atk' || t === 'atkr') {
        const codes = body.replace(/\s+/g, '').split(',');
        const labels = codes.map((c) => {
          if (c === 'mw' || c === 'm') return 'Melee Attack';
          if (c === 'rw' || c === 'r') return 'Ranged Attack';
          if (c === 'ms') return 'Melee Spell Attack';
          if (c === 'rs') return 'Ranged Spell Attack';
          return c.toUpperCase();
        });
        return `${labels.join(' or ')}: `;
      }
      if (t === 'hit') return `${body.startsWith('+') || body.startsWith('-') ? '' : '+'}${parts[0]}`;
      if (t === 'hityourspellattack') return parts[0] || 'your spell attack modifier';
      if (t === 'dc') return `DC ${parts[0]}`;
      if (t === 'dcyourspellsave') return 'your Spell Save DC';
      if (t === 'recharge') return parts[0] ? `(Recharge ${parts[0]}–6)` : '(Recharge 6)';
      if (t === 'chance') return `${parts[0]}%`;
      if (t === 'dice' || t === 'damage' || t === 'd20') return parts[1] || parts[0];
      if (t === 'scaledice' || t === 'scaledamage') return parts[2] || parts[0];
      if (t === 'filter') return parts[0];
      if (t === 'quickref' || t === 'variantrule' || t === 'book' || t === 'adventure') {
        return parts[2] || parts[0];
      }
      if (t === 'classfeature' || t === 'subclassfeature') {
        return parts[parts.length - 1] && parts.length >= 5 && !/^\d+$/.test(parts[parts.length - 1])
          ? parts[0]
          : parts[0];
      }
      if (t === 'spell' || t === 'item' || t === 'creature' || t === 'condition' || t === 'action' || t === 'skill' || t === 'sense' || t === 'feat' || t === 'optfeature' || t === 'background' || t === 'race' || t === 'class' || t === 'deity' || t === 'hazard' || t === 'status' || t === 'table' || t === 'object' || t === 'vehicle') {
        return parts[2] || parts[0];
      }
      if (t === 'i' || t === 'b' || t === 'u' || t === 's' || t === 'note' || t === 'footnote' || t === 'highlight') {
        return parts[0];
      }
      if (t === 'coinflip') return parts[0] || 'coin flip';
      if (t === 'area') return `area ${parts[0]}`;
      return parts[2] || parts[0] || '';
    });
  } while (str !== prev && guard < 8);

  return str.replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function flattenEntries(entries, depth = 0) {
  if (!entries) return '';
  if (typeof entries === 'string') return clean5eText(entries);
  if (!Array.isArray(entries)) {
    if (typeof entries === 'object') return flattenEntries([entries], depth);
    return clean5eText(entries);
  }
  const out = [];
  for (const e of entries) {
    if (typeof e === 'string') {
      out.push(clean5eText(e));
    } else if (e && typeof e === 'object') {
      if (e.type === 'list' && Array.isArray(e.items)) {
        for (const it of e.items) {
          if (typeof it === 'string') {
            out.push(`• ${clean5eText(it)}`);
          } else if (it && typeof it === 'object') {
            const head = it.name ? `${clean5eText(it.name)}: ` : '';
            const body = it.entry ? clean5eText(it.entry) : flattenEntries(it.entries, depth + 1);
            out.push(`• ${head}${body}`);
          }
        }
      } else if (e.type === 'table' && Array.isArray(e.rows)) {
        const cap = e.caption ? `${clean5eText(e.caption)}:\n` : '';
        const headers = Array.isArray(e.colLabels) ? e.colLabels.map(clean5eText).join(' | ') : '';
        const rows = e.rows.map((r) => {
          const cells = Array.isArray(r) ? r : r.row || [];
          return cells.map((c) => (typeof c === 'object' && c?.entry ? clean5eText(c.entry) : clean5eText(typeof c === 'object' ? JSON.stringify(c) : c))).join(' | ');
        });
        out.push(`${cap}${headers ? headers + '\n' : ''}${rows.join('\n')}`);
      } else if (e.type === 'entries' || e.type === 'inset' || e.type === 'insetReadaloud' || e.type === 'section' || e.type === 'options') {
        const heading = e.name ? `${clean5eText(e.name)}. ` : '';
        const body = flattenEntries(e.entries, depth + 1);
        if (heading || body) out.push(`${heading}${body}`.trim());
      } else if (e.type === 'quote') {
        const body = flattenEntries(e.entries, depth + 1);
        const by = e.by ? ` — ${clean5eText(e.by)}` : '';
        out.push(`"${body}"${by}`);
      } else if (e.entries) {
        const heading = e.name ? `${clean5eText(e.name)}. ` : '';
        out.push(`${heading}${flattenEntries(e.entries, depth + 1)}`.trim());
      } else if (e.entry) {
        const heading = e.name ? `${clean5eText(e.name)}. ` : '';
        out.push(`${heading}${clean5eText(e.entry)}`.trim());
      }
    }
  }
  return out.filter(Boolean).join('\n\n');
}

function formatTime(timeArr) {
  if (!Array.isArray(timeArr) || !timeArr.length) return '1 Action';
  const t = timeArr[0];
  const unitMap = {
    action: 'Action', bonus: 'Bonus Action', reaction: 'Reaction',
    minute: 'Minute', hour: 'Hour', special: 'Special',
  };
  const u = unitMap[t.unit] || t.unit || 'Action';
  const plural = t.number > 1 && !u.endsWith('s') && u !== 'Special' ? 's' : '';
  return u === 'Special' ? 'Special' : `${t.number || 1} ${u}${plural}`;
}

function formatRange(range) {
  if (!range) return 'Self';
  if (range.type === 'special') return 'Special';
  const dist = range.distance || {};
  const amt = dist.amount ? `${dist.amount} ` : '';
  const unit = dist.type ? dist.type.charAt(0).toUpperCase() + dist.type.slice(1) : '';
  if (range.type === 'point') {
    if (dist.type === 'self') return 'Self';
    if (dist.type === 'touch') return 'Touch';
    if (dist.type === 'sight') return 'Sight';
    if (dist.type === 'unlimited') return 'Unlimited';
    return `${amt}${dist.type === 'feet' ? 'ft.' : unit}`.trim();
  }
  // Self with AoE (sphere, cone, line, cube, emanation, etc.)
  const shape = range.type.charAt(0).toUpperCase() + range.type.slice(1);
  return `Self (${amt}${dist.type === 'feet' ? 'ft.' : unit} ${shape})`.replace(/\s+/g, ' ').trim();
}

function formatDuration(durArr) {
  if (!Array.isArray(durArr) || !durArr.length) return { text: 'Instantaneous', concentration: false };
  const d = durArr[0];
  const conc = Boolean(d.concentration);
  if (d.type === 'instant') return { text: 'Instantaneous', concentration: false };
  if (d.type === 'permanent') return { text: 'Until dispelled', concentration: false };
  if (d.type === 'special') return { text: 'Special', concentration: conc };
  if (d.type === 'timed' && d.duration) {
    const n = d.duration.amount || 1;
    const u = d.duration.type || 'minute';
    const pl = n > 1 ? 's' : '';
    return { text: `${conc ? 'Conc., up to ' : ''}${n} ${u}${pl}`, concentration: conc };
  }
  return { text: 'Special', concentration: conc };
}

function formatComponents(comp) {
  if (!comp) return { short: '', material: '' };
  const parts = [];
  if (comp.v) parts.push('V');
  if (comp.s) parts.push('S');
  let material = '';
  if (comp.m) {
    parts.push('M');
    material = typeof comp.m === 'string' ? comp.m : comp.m.text || '';
  }
  return { short: parts.join(', '), material: clean5eText(material) };
}

function extractFirstDice(text) {
  const m = text.match(/\b(\d+d\d+(?:\s*[+-]\s*\d+)?)\b/);
  return m ? m[1].replace(/\s+/g, '') : '';
}

function parseSpellClasses(sp, lookup) {
  const classes = new Set();
  const srcKey = (sp.source || '').toLowerCase();
  const nameKey = (sp.name || '').toLowerCase();
  const entry = lookup?.[srcKey]?.[nameKey];
  if (entry?.class) {
    for (const [clsSrc, clsObj] of Object.entries(entry.class)) {
      if (!CORE_SOURCES.has(clsSrc)) continue;
      for (const clsName of Object.keys(clsObj)) {
        classes.add(clsName);
      }
    }
  }
  return Array.from(classes).sort();
}

function readJson(relPath) {
  const full = path.join(PLUTONIUM_DATA, relPath);
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function buildSpells() {
  const lookup = readJson(path.join('generated', 'gendata-spell-source-lookup.json')) || {};
  const spellDir = path.join(PLUTONIUM_DATA, 'spells');
  const files = fs.readdirSync(spellDir).filter((f) => f.startsWith('spells-') && f.endsWith('.json'));
  const spells = [];

  for (const file of files) {
    const data = readJson(path.join('spells', file));
    for (const sp of data?.spell || []) {
      if (!CORE_SOURCES.has(sp.source)) continue;
      const dur = formatDuration(sp.duration);
      const comp = formatComponents(sp.components);
      const body = flattenEntries(sp.entries);
      const higher = sp.entriesHigherLevel ? `\n\n${flattenEntries(sp.entriesHigherLevel)}` : '';
      const fullDesc = `${body}${higher}`.trim();
      const saves = Array.isArray(sp.savingThrow) ? sp.savingThrow.map((s) => s.slice(0, 3).toUpperCase()) : [];
      const isAttack = Array.isArray(sp.spellAttack) && sp.spellAttack.length > 0;
      const dmgTypes = Array.isArray(sp.damageInflict) ? sp.damageInflict : [];
      const rollFormula = extractFirstDice(body);
      const classes = parseSpellClasses(sp, lookup);

      spells.push({
        id: `sp_${sp.name}_${sp.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: sp.name,
        source: sp.source,
        ed: EDITION_2024_SOURCES.has(sp.source) ? '2024' : '2014',
        level: sp.level ?? 0,
        school: SCHOOL_MAP[sp.school] || sp.school || 'Evocation',
        castingTime: formatTime(sp.time),
        range: formatRange(sp.range),
        components: comp.short,
        material: comp.material,
        duration: dur.text,
        concentration: dur.concentration,
        ritual: Boolean(sp.meta?.ritual),
        classes,
        attackType: isAttack ? (sp.spellAttack.includes('M') ? 'msak' : 'rsak') : saves.length ? 'save' : 'util',
        saveAbility: saves[0] || '',
        damageFormula: rollFormula,
        damageType: dmgTypes[0] ? dmgTypes[0].charAt(0).toUpperCase() + dmgTypes[0].slice(1) : '',
        description: fullDesc,
      });
    }
  }
  spells.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
  return spells;
}

function normalizeItemType(rawType, item) {
  const code = typeof rawType === 'string' ? rawType.split('|')[0] : '';
  if (item.containerCapacity || /bag of holding|backpack|pouch|chest|sack|quiver|haversack|portable hole/i.test(item.name || '')) {
    return 'container';
  }
  if (ITEM_TYPE_MAP[code]) return ITEM_TYPE_MAP[code];
  if (item.weapon || item.dmg1) return 'weapon';
  if (item.armor || item.ac) return 'equipment';
  if (item.wondrous) return 'equipment';
  return 'loot';
}

function buildItemObject(it, isMagicVariant = false) {
  const src = it.source || it.inherits?.source || 'PHB';
  const inh = isMagicVariant ? (it.inherits || {}) : {};
  const merged = isMagicVariant ? { ...inh, name: it.name.replace(/\s*\(\*\)\s*$/, ''), source: src } : it;

  const rawType = typeof merged.type === 'string' ? merged.type.split('|')[0] : '';
  const type = normalizeItemType(rawType, merged);
  const props = (merged.property || []).map((p) => {
    const code = typeof p === 'string' ? p.split('|')[0] : '';
    return PROP_MAP[code] || code;
  }).filter(Boolean);
  const mastery = (merged.mastery || []).map((m) => (typeof m === 'string' ? m.split('|')[0] : '')).filter(Boolean);
  const dmgType = DMG_TYPE_MAP[merged.dmgType] || '';
  const desc = flattenEntries(merged.entries || it.entries || []);

  // Armor / Shield metadata
  let armor = undefined;
  if (rawType === 'LA' || rawType === 'MA' || rawType === 'HA' || rawType === 'S' || merged.ac || merged.bonusAc) {
    const bonusNum = merged.bonusAc ? parseInt(String(merged.bonusAc).replace(/[^-\d]/g, ''), 10) || 0 : 0;
    const isShield = rawType === 'S' || /shield/i.test(merged.name || '');
    armor = {
      kind: isShield ? 'shield' : rawType === 'LA' ? 'light' : rawType === 'MA' ? 'medium' : rawType === 'HA' ? 'heavy' : 'bonus',
      base: merged.ac || (isShield ? 2 : 0),
      dexCap: rawType === 'MA' ? 2 : rawType === 'HA' ? 0 : null,
      bonus: bonusNum,
      stealthDisadvantage: Boolean(merged.stealth),
    };
  }

  const bonusWeapon = merged.bonusWeapon ? parseInt(String(merged.bonusWeapon).replace(/[^-\d]/g, ''), 10) || 0 : 0;
  const reqAttune = Boolean(merged.reqAttune);
  const attuneNote = typeof merged.reqAttune === 'string' ? clean5eText(merged.reqAttune) : '';
  const rarity = (merged.rarity || 'none').toLowerCase();
  const weight = typeof merged.weight === 'number' ? merged.weight : 0;
  const valueGp = typeof merged.value === 'number' ? Number((merged.value / 100).toFixed(2)) : 0;

  return {
    id: `it_${merged.name}_${src}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    name: merged.name,
    source: src,
    ed: EDITION_2024_SOURCES.has(src) ? '2024' : '2014',
    type,
    rarity: rarity === 'none' || rarity === 'unknown' ? 'common' : rarity,
    isMagic: Boolean(merged.wondrous || (rarity && rarity !== 'none' && rarity !== 'unknown') || isMagicVariant || bonusWeapon || merged.bonusAc || reqAttune),
    weight,
    valueGp,
    reqAttune,
    attuneNote,
    armor,
    damage: merged.dmg1 || '',
    versatileDamage: merged.dmg2 || '',
    damageType: dmgType,
    range: merged.range || '',
    bonusWeapon,
    properties: props,
    mastery,
    charges: typeof merged.charges === 'number' ? merged.charges : 0,
    description: desc || (type === 'weapon' && merged.dmg1 ? `${merged.dmg1} ${dmgType} weapon. ${props.join(', ')}` : ''),
  };
}

function buildItems() {
  const itemsRaw = readJson('items.json')?.item || [];
  const baseRaw = readJson('items-base.json')?.baseitem || [];
  const mvRaw = readJson('magicvariants.json')?.magicvariant || [];
  const seen = new Set();
  const out = [];

  for (const it of [...baseRaw, ...itemsRaw]) {
    if (!CORE_SOURCES.has(it.source)) continue;
    const obj = buildItemObject(it, false);
    const key = `${obj.name.toLowerCase()}|${obj.source}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(obj);
  }
  for (const mv of mvRaw) {
    const src = mv.inherits?.source || mv.source;
    if (!CORE_SOURCES.has(src)) continue;
    const obj = buildItemObject(mv, true);
    const key = `${obj.name.toLowerCase()}|${obj.source}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(obj);
  }

  out.sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
  return out;
}

function buildFeats() {
  const feats = readJson('feats.json')?.feat || [];
  const catMap = { O: 'Origin', G: 'General', FS: 'Fighting Style', 'FS:P': 'Fighting Style', 'FS:R': 'Fighting Style', EB: 'Epic Boon' };
  return feats
    .filter((f) => CORE_SOURCES.has(f.source))
    .map((f) => ({
      id: `ft_${f.name}_${f.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: f.name,
      source: f.source,
      ed: EDITION_2024_SOURCES.has(f.source) ? '2024' : '2014',
      category: catMap[f.category] || 'Feat',
      description: flattenEntries(f.entries),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
}

function buildOptionalFeatures() {
  const opts = readJson('optionalfeatures.json')?.optionalfeature || [];
  return opts
    .filter((o) => CORE_SOURCES.has(o.source))
    .map((o) => {
      const fts = (o.featureType || []).map((c) => OPT_TYPE_MAP[c] || c);
      return {
        id: `op_${o.name}_${o.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: o.name,
        source: o.source,
        ed: EDITION_2024_SOURCES.has(o.source) ? '2024' : '2014',
        featureTypes: fts,
        description: flattenEntries(o.entries),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
}

function buildClassFeatures() {
  const features = [];
  for (const file of CORE_CLASS_FILES) {
    const data = readJson(path.join('class', file));
    if (!data) continue;
    for (const cf of data.classFeature || []) {
      if (!CORE_SOURCES.has(cf.source)) continue;
      features.push({
        id: `cf_${cf.className}_${cf.level}_${cf.name}_${cf.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: cf.name,
        className: cf.className,
        subclassName: '',
        level: cf.level ?? 1,
        source: cf.source,
        ed: EDITION_2024_SOURCES.has(cf.source) ? '2024' : '2014',
        description: flattenEntries(cf.entries),
      });
    }
    for (const scf of data.subclassFeature || []) {
      if (!CORE_SOURCES.has(scf.source)) continue;
      if (!scf.entries || !scf.entries.length) continue;
      features.push({
        id: `scf_${scf.className}_${scf.subclassShortName}_${scf.level}_${scf.name}_${scf.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: scf.name,
        className: scf.className,
        subclassName: scf.subclassShortName || '',
        level: scf.level ?? 3,
        source: scf.source,
        ed: EDITION_2024_SOURCES.has(scf.source) ? '2024' : '2014',
        description: flattenEntries(scf.entries),
      });
    }
  }
  // Deduplicate by id
  const seen = new Set();
  return features
    .filter((f) => {
      if (!f.description || seen.has(f.id)) return false;
      seen.add(f.id);
      return true;
    })
    .sort((a, b) => a.className.localeCompare(b.className) || a.level - b.level || a.name.localeCompare(b.name));
}

function buildSpecies() {
  const races = readJson('races.json')?.race || [];
  return races
    .filter((r) => CORE_SOURCES.has(r.source))
    .map((r) => ({
      id: `sp_race_${r.name}_${r.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: r.name,
      source: r.source,
      ed: EDITION_2024_SOURCES.has(r.source) ? '2024' : '2014',
      size: Array.isArray(r.size) ? r.size.join('/') : 'M',
      speed: typeof r.speed === 'number' ? r.speed : r.speed?.walk || 30,
      darkvision: r.darkvision || 0,
      description: flattenEntries(r.entries),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
}

function buildBackgrounds() {
  const bgs = readJson('backgrounds.json')?.background || [];
  return bgs
    .filter((b) => CORE_SOURCES.has(b.source))
    .map((b) => ({
      id: `bg_${b.name}_${b.source}`.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: b.name,
      source: b.source,
      ed: EDITION_2024_SOURCES.has(b.source) ? '2024' : '2014',
      description: flattenEntries(b.entries),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || (a.ed === '2024' ? -1 : 1));
}

function main() {
  console.log('Compiling 5e Compendium from:', PLUTONIUM_DATA);
  const compendium = {
    meta: {
      builtAt: new Date().toISOString(),
      source: 'Plutonium 5etools local dataset',
    },
    spells: buildSpells(),
    items: buildItems(),
    feats: buildFeats(),
    optionalFeatures: buildOptionalFeatures(),
    classFeatures: buildClassFeatures(),
    species: buildSpecies(),
    backgrounds: buildBackgrounds(),
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const jsonText = JSON.stringify(compendium);
  fs.writeFileSync(OUT_FILE, jsonText, 'utf8');

  // Verify zero raw {@...} tags leaked
  const rawTagMatches = jsonText.match(/\{@[a-zA-Z]+/g) || [];
  console.log('Compendium stats:');
  console.log(`  Spells:           ${compendium.spells.length}`);
  console.log(`  Items:            ${compendium.items.length}`);
  console.log(`  Feats:            ${compendium.feats.length}`);
  console.log(`  OptionalFeatures: ${compendium.optionalFeatures.length}`);
  console.log(`  ClassFeatures:    ${compendium.classFeatures.length}`);
  console.log(`  Species:          ${compendium.species.length}`);
  console.log(`  Backgrounds:      ${compendium.backgrounds.length}`);
  console.log(`  Output size:      ${(Buffer.byteLength(jsonText, 'utf8') / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  Leaked {@ tags:   ${rawTagMatches.length}`);
  if (rawTagMatches.length > 0) {
    console.warn('  Sample leaked tags:', rawTagMatches.slice(0, 10));
  }
}

main();
