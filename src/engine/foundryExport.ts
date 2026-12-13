import type { CharacterSheet } from '../types/character.ts';
import { computeCharacterStats } from './calculations.ts';

const SKILL_TO_FOUNDRY: Record<string, string> = {
  acrobatics: 'acr',
  animalHandling: 'ani',
  arcana: 'arc',
  athletics: 'ath',
  deception: 'dec',
  history: 'his',
  insight: 'ins',
  intimidation: 'itm',
  investigation: 'inv',
  medicine: 'med',
  nature: 'nat',
  perception: 'prc',
  performance: 'prf',
  persuasion: 'per',
  religion: 'rel',
  sleightOfHand: 'slt',
  stealth: 'ste',
  survival: 'sur',
};

const SCHOOL_TO_FOUNDRY: Record<string, string> = {
  Abjuration: 'abj',
  Conjuration: 'con',
  Divination: 'div',
  Enchantment: 'enc',
  Evocation: 'evo',
  Illusion: 'ill',
  Necromancy: 'nec',
  Transmutation: 'trs',
};

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textToHtmlParagraphs(input: string): string {
  return `<p>${escapeHtml(input).replace(/\n/g, '</p><p>')}</p>`;
}

/**
 * Converts our standalone CharacterSheet into a Foundry VTT dnd5e v4/v5/v6 importable Actor JSON.
 * In Foundry: Create a blank Character Actor -> Right-click it -> "Import Data" -> choose this JSON.
 */
export function buildFoundryActorJson(char: CharacterSheet): Record<string, unknown> {
  const stats = computeCharacterStats(char);

  const abilities: Record<string, unknown> = {};
  for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
    abilities[key] = {
      value: char.abilities[key],
      proficient: char.saveProfs[key] ? 1 : 0,
    };
  }

  const skills: Record<string, unknown> = {};
  for (const [k, fKey] of Object.entries(SKILL_TO_FOUNDRY)) {
    const st = char.skills[k];
    skills[fKey] = {
      value: st?.prof ?? 0,
      ability: undefined,
    };
  }

  const spellsSlots: Record<string, unknown> = {};
  for (let lvl = 1; lvl <= 9; lvl++) {
    const sl = char.spellSlots[lvl] || { value: 0, max: 0 };
    spellsSlots[`spell${lvl}`] = {
      value: sl.value,
      override: sl.max > 0 ? sl.max : null,
    };
  }

  const foundryItems: Record<string, unknown>[] = [];

  // Class item so Foundry sets level & hit dice cleanly
  foundryItems.push({
    name: char.className,
    type: 'class',
    system: {
      identifier: char.className.toLowerCase(),
      levels: char.level,
      hitDice: `d${char.hitDice.die}`,
      hitDiceUsed: char.hitDice.spent,
      spellcasting: {
        progression: char.className.toLowerCase() === 'artificer' ? 'artificer' : 'full',
        ability: char.spellcastingAbility,
      },
    },
  });

  if (char.subclassName) {
    foundryItems.push({
      name: char.subclassName,
      type: 'subclass',
      system: {
        classIdentifier: char.className.toLowerCase(),
      },
    });
  }

  // Inventory items
  for (const it of char.inventory) {
    const fType =
      it.type === 'weapon'
        ? 'weapon'
        : it.type === 'consumable'
          ? 'consumable'
          : it.type === 'tool'
            ? 'tool'
            : it.type === 'container'
              ? 'container'
              : it.type === 'equipment'
                ? 'equipment'
                : 'loot';

    const actionText = it.actions.length
      ? `<p><strong>Action Modes:</strong></p><ul>${it.actions
          .map(
            (a) =>
              `<li><strong>${escapeHtml(a.name)}</strong> (${escapeHtml(a.activation)}): ${escapeHtml(a.damageFormula || '')} ${escapeHtml(a.damageType || '')} ${escapeHtml(a.notes || '')}</li>`,
          )
          .join('')}</ul>`
      : '';

    foundryItems.push({
      name: it.name,
      type: fType,
      system: {
        description: { value: `${textToHtmlParagraphs(it.description)}${actionText}` },
        quantity: it.quantity,
        weight: { value: it.weight, units: 'lb' },
        price: { value: it.valueGp, denomination: 'gp' },
        rarity: it.rarity === 'very rare' ? 'veryRare' : it.rarity,
        equipped: it.equipped,
        attunement: it.requiresAttunement ? (it.attuned ? 'required' : 'required') : '',
        attuned: it.attuned,
        armor: it.armor
          ? {
              value: it.armor.base,
              dex: it.armor.dexCap,
              magicalBonus: it.armor.bonus || null,
            }
          : undefined,
        uses: it.charges
          ? {
              spent: Math.max(0, it.charges.max - it.charges.value),
              max: String(it.charges.max),
            }
          : undefined,
      },
    });
  }

  // Features + Steel Defender Companion feature
  foundryItems.push({
    name: `Steel Defender — ${char.companion.name}`,
    type: 'feat',
    system: {
      description: {
        value: `<p><strong>AC:</strong> ${stats.companion.ac} (12 + INT) | <strong>HP:</strong> ${stats.companion.hpMax} (${stats.companion.hitDiceMax}d8 HD) | <strong>Speed:</strong> ${char.companion.speed} ft. | <strong>Steel Bond:</strong> +${stats.companion.pb} PB to checks &amp; saves</p>${textToHtmlParagraphs(char.companion.notes)}<ul>${char.companion.actions
          .map((a) => `<li><strong>${escapeHtml(a.name)} (${escapeHtml(a.kind)}):</strong> ${escapeHtml(a.description)}</li>`)
          .join('')}</ul>`,
      },
      type: { value: 'class', subtype: '' },
    },
  });

  for (const f of char.features) {
    foundryItems.push({
      name: f.name,
      type: 'feat',
      system: {
        description: { value: textToHtmlParagraphs(f.description) },
        requirements: f.sourceLabel,
        type: {
          value: f.category === 'species' ? 'race' : f.category === 'background' ? 'background' : 'class',
          subtype: '',
        },
        uses: f.uses
          ? {
              spent: Math.max(0, f.uses.max - f.uses.value),
              max: String(f.uses.max),
            }
          : undefined,
      },
    });
  }

  // Spells
  for (const sp of char.spells) {
    foundryItems.push({
      name: sp.gadgetName ? `${sp.name} (${sp.gadgetName})` : sp.name,
      type: 'spell',
      system: {
        description: { value: textToHtmlParagraphs(sp.description) },
        level: sp.level,
        school: SCHOOL_TO_FOUNDRY[sp.school] || 'evo',
        preparation: {
          mode:
            sp.preparationMode === 'always'
              ? 'always'
              : sp.preparationMode === 'innate'
                ? 'innate'
                : sp.preparationMode === 'atwill'
                  ? 'atwill'
                  : 'prepared',
          prepared: sp.prepared || Boolean(sp.alwaysPrepared),
        },
        properties: [
          ...(sp.components.includes('V') ? ['vocal'] : []),
          ...(sp.components.includes('S') ? ['somatic'] : []),
          ...(sp.components.includes('M') ? ['material'] : []),
          ...(sp.concentration ? ['concentration'] : []),
          ...(sp.ritual ? ['ritual'] : []),
        ],
        materials: { value: sp.material || '' },
      },
    });
  }

  return {
    name: char.name,
    type: 'character',
    img: char.portraitDataUrl || 'icons/svg/mystery-man.svg',
    system: {
      abilities,
      attributes: {
        ac: { calc: 'default', flat: char.acOverride },
        hp: { value: char.hp.current, max: char.hp.max, temp: char.hp.temp },
        movement: { walk: char.speed, units: 'ft' },
        spellcasting: char.spellcastingAbility,
        exhaustion: char.exhaustion,
        inspiration: char.heroicInspiration,
        attunement: { max: char.attunementMax },
        death: { success: char.deathSaves.successes, failure: char.deathSaves.failures },
      },
      details: {
        alignment: char.alignment,
        race: char.species,
        background: char.background,
        xp: { value: char.xp },
        appearance: char.biography.appearance,
        trait: char.biography.personalityTraits,
        ideal: char.biography.ideals,
        bond: char.biography.bonds,
        flaw: char.biography.flaws,
        biography: {
          value: `${textToHtmlParagraphs(char.biography.backstory)}<hr/><p><strong>Notes:</strong></p>${textToHtmlParagraphs(char.biography.notes)}`,
        },
      },
      traits: {
        size: 'med',
        languages: { custom: char.languages.join('; ') },
        weaponProf: { custom: char.weaponProfs.join('; ') },
        armorProf: { custom: char.armorProfs.join('; ') },
      },
      currency: char.currency,
      skills,
      spells: spellsSlots,
    },
    items: foundryItems,
    flags: {
      estarianFoundrySheet: {
        exportedAt: new Date().toISOString(),
        source: 'Estarian Foundry Desktop Sheet',
      },
    },
  };
}
