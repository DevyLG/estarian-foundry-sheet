import assert from 'node:assert/strict';
import test from 'node:test';
import { createEstarianDefault } from '../src/data/estarianDefault.ts';
import {
  applyLongRest,
  applyShortRest,
  computeCharacterStats,
  toggleReplicatePlan,
} from '../src/engine/calculations.ts';
import { doubleFormulaDice, evaluateDiceFormula, resolveFormulaTokens } from '../src/engine/dice.ts';
import { buildFoundryActorJson } from '../src/engine/foundryExport.ts';
import {
  clean5eText,
  compileCompendiumFromRawFiles,
  validateReleaseTag,
} from '../src/engine/browserCompendiumUpdater.ts';
import { validateDiscordWebhookUrl } from '../src/engine/discordBrowser.ts';

test('Estarian baseline Level 5 Battle Smith stats & AC math', () => {
  const est = createEstarianDefault();
  const s = computeCharacterStats(est);

  assert.equal(s.pb, 3);
  assert.equal(s.mods.str, -1);
  assert.equal(s.mods.dex, 2);
  assert.equal(s.mods.con, 2);
  assert.equal(s.mods.int, 4);
  assert.equal(s.mods.wis, 1);
  assert.equal(s.mods.cha, 0);

  // Saves: CON +5, INT +7
  assert.equal(s.saves.con, 5);
  assert.equal(s.saves.int, 7);

  // Skills & Passives
  assert.equal(s.skills.arcana.mod, 7);
  assert.equal(s.skills.investigation.mod, 7);
  assert.equal(s.skills.insight.mod, 4);
  assert.equal(s.skills.perception.mod, 4);
  assert.equal(s.skills.persuasion.mod, 3);
  assert.equal(s.skills.stealth.effectiveMode, 'dis'); // Scale Mail!
  assert.equal(s.passives.perception, 14);
  assert.equal(s.passives.insight, 14);
  assert.equal(s.passives.investigation, 17);

  // Spellcasting & Active Replicate Plans (Bag of Holding + Shield +1)
  assert.equal(s.spellSaveDC, 15);
  assert.equal(s.spellAttackBonus, 7);
  assert.equal(s.ac.total, 19); // Scale 14 + DEX 2 + Shield +1 (3) = 19
  assert.equal(s.activeReplicateCount, 2);
  assert.equal(s.preparedCount, 6);

  // Smart encumbrance: Bag of Holding keeps carried load well below 120 lb. STR 8 cap
  assert.equal(s.carryCapacity, 120);
  assert.ok(s.carriedWeight < 100, `Expected carried weight < 100 lb, got ${s.carriedWeight}`);
});

test('Active Effects & Replicate Magic Item toggles update AC and Inventory dynamically', () => {
  let est = createEstarianDefault();

  // Enable Shield / Crimson Cloak Hardening (+5 AC) -> AC 24
  est = {
    ...est,
    effects: est.effects.map((e) => (e.id === 'eff_shield_spell' ? { ...e, enabled: true } : e)),
  };
  assert.equal(computeCharacterStats(est).ac.total, 24);

  // Disable Shield +1 plan -> falls back to standard Shield (+2) -> AC 23 (with Shield spell) or 18 without
  est = toggleReplicatePlan(est, 'plan_shield_1');
  assert.equal(computeCharacterStats(est).activeReplicateCount, 1);
  assert.equal(computeCharacterStats(est).ac.total, 23);

  // Activate Manifold Tool -> auto-attunes (1/3)
  est = toggleReplicatePlan(est, 'plan_manifold_tool');
  const after = computeCharacterStats(est);
  assert.equal(after.activeReplicateCount, 2);
  assert.equal(after.attunedCount, 1);
});

test('Steel Defender (The Crimson Cloak / Asterion) auto-scales with INT and Artificer level', () => {
  const est = createEstarianDefault();
  const s5 = computeCharacterStats(est);
  assert.equal(s5.companion.ac, 16); // 12 + INT 4
  assert.equal(s5.companion.hpMax, 30); // 5 + 5*5
  assert.equal(s5.companion.rendAttack, 7);
  assert.equal(s5.companion.rendDamage, '1d8 + 6');
  assert.equal(s5.companion.repairFormula, '2d8 + 4');
  assert.equal(s5.companion.passivePerception, 13); // 10 + WIS 0 + Steel Bond PB 3

  // Simulate leveling up to Level 6 with INT 20 (+5)
  const est6 = { ...est, level: 6, abilities: { ...est.abilities, int: 20 } };
  const s6 = computeCharacterStats(est6);
  assert.equal(s6.companion.ac, 17);
  assert.equal(s6.companion.hpMax, 35);
  assert.equal(s6.companion.rendAttack, 8);
  assert.equal(s6.companion.rendDamage, '1d8 + 7');
  assert.equal(s6.companion.repairFormula, '2d8 + 5');
});

test('Dice engine & Rest automation', () => {
  assert.equal(doubleFormulaDice('2d8 + 4 + 2d6'), '4d8 + 4 + 4d6');
  assert.equal(resolveFormulaTokens('1d8 + @mod', { mod: 4 }), '1d8 + 4');

  for (let i = 0; i < 30; i++) {
    const res = evaluateDiceFormula('2d8 + 4');
    assert.ok(res.total >= 6 && res.total <= 20);
    assert.equal(res.rolls.length, 2);
  }

  let est = createEstarianDefault();
  est.hp.current = 12;
  est.spellSlots[1].value = 1;
  est.companion.hpCurrent = 10;
  est.companion.repairUses = 0;

  est = applyShortRest(est, 10, 1);
  assert.equal(est.hp.current, 22);
  assert.equal(est.hitDice.spent, 1);

  est = applyLongRest(est);
  assert.equal(est.hp.current, 38);
  assert.equal(est.spellSlots[1].value, 4);
  assert.equal(est.companion.hpCurrent, 30);
  assert.equal(est.companion.repairUses, 3);
});

test('2024 Exhaustion penalties and Foundry VTT Actor JSON export', () => {
  const est = createEstarianDefault();
  est.exhaustion = 2; // -4 to d20 tests, -10 ft. speed
  const s = computeCharacterStats(est);
  assert.equal(s.exhaustionPenalty, -4);
  assert.equal(s.speed, 20);
  assert.equal(s.saves.int, 3); // 7 - 4
  assert.equal(s.skills.arcana.mod, 3); // 7 - 4
  assert.equal(s.initiative, -2); // +2 - 4

  // Foundry VTT dnd5e Actor JSON export integrity
  const fvtt = buildFoundryActorJson(createEstarianDefault());
  assert.equal(fvtt.name, 'Estarian');
  assert.equal(fvtt.type, 'character');
  const items = fvtt.items as Record<string, unknown>[];
  assert.ok(items.some((i) => i.type === 'class' && i.name === 'Artificer'));
  assert.ok(items.some((i) => i.type === 'weapon' && i.name === 'Aetherlight Staff'));
  assert.ok(items.some((i) => i.type === 'feat' && String(i.name).includes('Crimson Cloak')));
  assert.ok(items.some((i) => i.type === 'spell' && String(i.name).includes('Warding Bond')));
});

test('Security & SWE regressions: Steel Defender ignores owner Exhaustion, Long Rest expires Tinker items, Foundry export escapes HTML', () => {
  const est = createEstarianDefault();
  est.exhaustion = 3; // -6 to Estarian, 0 to Steel Defender
  const s = computeCharacterStats(est);
  assert.equal(s.spellAttackBonus, 1); // 7 - 6
  assert.equal(s.companion.rendAttack, 7); // Steel Defender unaffected!

  // Temporary Tinker's Magic item disappears after Long Rest
  est.inventory.unshift({
    id: 'tinker_12345',
    name: "Caltrops (Tinker's Magic)",
    type: 'loot',
    rarity: 'common',
    isMagic: false,
    quantity: 1,
    weight: 1,
    valueGp: 0,
    equipped: false,
    requiresAttunement: false,
    attuned: false,
    properties: ["Tinker's Magic"],
    actions: [],
    description: 'Temporary',
  });
  const rested = applyLongRest(est);
  assert.equal(rested.inventory.some((i) => i.id === 'tinker_12345'), false);

  // Foundry export escapes HTML/XSS payloads
  const xssChar = createEstarianDefault();
  xssChar.biography.notes = '<img src=x onerror=alert(1)> & <script>evil()</script>';
  xssChar.inventory[0].description = '<b>raw</b> <script>bad()</script>';
  const fvtt = buildFoundryActorJson(xssChar);
  const rawJson = JSON.stringify(fvtt);
  assert.equal(rawJson.includes('<script>'), false);
  assert.equal(rawJson.includes('<img src=x'), false);
  assert.ok(rawJson.includes('&lt;script&gt;'));
});

test('Browser 5etools compiler: clean5eText, validateReleaseTag, and compileCompendiumFromRawFiles', () => {
  assert.equal(validateReleaseTag('v2.42.0'), 'v2.42.0');
  assert.throws(() => validateReleaseTag('../evil'));
  assert.throws(() => validateReleaseTag('https://evil.example/v1'));
  assert.throws(() => validateReleaseTag('v2.42 0'));

  const cleaned = clean5eText(
    'Make a {@atk ms} attack ({@hit 7}) with a {=baseName/l} dealing {@damage 2d8 + 4} {@damage fire} ({@dc 15}). {@recharge 5}',
  );
  assert.equal(cleaned.includes('{@'), false);
  assert.equal(cleaned.includes('{='), false);
  assert.ok(cleaned.includes('Melee Spell Attack:'));
  assert.ok(cleaned.includes('+7'));
  assert.ok(cleaned.includes('weapon'));
  assert.ok(cleaned.includes('DC 15'));
  assert.ok(cleaned.includes('(Recharge 5–6)'));

  const compiled = compileCompendiumFromRawFiles(
    {
      'generated/gendata-spell-source-lookup.json': {
        xphb: {
          'test bolt': {
            class: { XPHB: { Artificer: true, Wizard: true } },
          },
        },
      },
      'spells/spells-xphb.json': {
        spell: [
          {
            name: 'Test Bolt',
            source: 'XPHB',
            level: 1,
            school: 'V',
            time: [{ number: 1, unit: 'action' }],
            range: { type: 'point', distance: { type: 'feet', amount: 60 } },
            duration: [{ type: 'instant' }],
            components: { v: true, s: true },
            spellAttack: ['R'],
            damageInflict: ['force'],
            entries: ['Deals {@damage 2d6} force damage to a creature.'],
          },
        ],
      },
      'items-base.json': {
        baseitem: [
          {
            name: 'Scale Mail',
            source: 'XPHB',
            type: 'MA',
            ac: 14,
            stealth: true,
            weight: 45,
          },
        ],
      },
      'magicvariants.json': {
        magicvariant: [
          {
            name: '+1 Weapon (*)',
            inherits: {
              source: 'XDMG',
              rarity: 'uncommon',
              bonusWeapon: '+1',
              entries: ['You have a +1 bonus with this {=baseName/l}.'],
            },
          },
        ],
      },
    },
    'v2.42.0',
  );

  assert.equal(compiled.meta.version, 'v2.42.0');
  assert.equal(compiled.spells.length, 1);
  assert.deepEqual(compiled.spells[0].classes, ['Artificer', 'Wizard']);
  assert.equal(compiled.spells[0].description.includes('{@'), false);
  assert.ok(compiled.items.some((i) => i.name === 'Scale Mail' && i.armor?.base === 14));
  const plusOne = compiled.items.find((i) => i.name === '+1 Weapon');
  assert.ok(plusOne);
  assert.equal(plusOne.bonusWeapon, 1);
  assert.equal(plusOne.description.includes('{='), false);
});

test('Discord webhook URL validation accepts official Discord webhooks and rejects unsafe URLs', () => {
  const valid = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz0123456789';
  const validCanary = 'https://canary.discord.com/api/webhooks/1234567890123456789/ABCDEF_ghijk-0123456789';
  assert.equal(validateDiscordWebhookUrl(valid), valid);
  assert.equal(validateDiscordWebhookUrl(validCanary), validCanary);
  assert.equal(validateDiscordWebhookUrl(''), '');
  assert.equal(validateDiscordWebhookUrl('http://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz'), null);
  assert.equal(validateDiscordWebhookUrl('https://evil.example/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz'), null);
  assert.equal(validateDiscordWebhookUrl('https://discord.com/api/webhooks/bad/short'), null);
});
