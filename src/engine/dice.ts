import type { RollLogEntry, RollMode } from '../types/character.ts';

export interface DiceResult {
  total: number;
  formula: string;
  rolls: number[];
  keptRolls: number[];
  isCrit: boolean;
  isFumble: boolean;
  breakdown: string;
}

export function formatSigned(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function rollDie(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

/**
 * Doubles dice counts on a formula for Critical Hits (e.g., "1d8+4+2d6" -> "2d8+4+4d6").
 */
export function doubleFormulaDice(formula: string): string {
  return formula.replace(/(\d*)d(\d+)/gi, (_m, countStr, sidesStr) => {
    const count = countStr ? parseInt(countStr, 10) : 1;
    return `${count * 2}d${sidesStr}`;
  });
}

/**
 * Resolve shorthand tokens like @mod, @int, @str, @dex, @con, @wis, @cha, @pb.
 */
export function resolveFormulaTokens(
  formula: string,
  tokens: Record<string, number>,
): string {
  let out = formula.trim();
  for (const [key, val] of Object.entries(tokens)) {
    const re = new RegExp(`@${key}\\b`, 'gi');
    out = out.replace(re, String(val));
  }
  out = out.replace(/\+\s*-/g, '- ').replace(/-\s*-/g, '+ ').trim();
  // Simplify consecutive numeric constants (e.g., "1d8 + 2 + 4" -> "1d8 + 6")
  const parts = out.match(/[+-]?\s*[^+-]+/g);
  if (!parts) return out;
  const diceTerms: string[] = [];
  let flat = 0;
  for (const raw of parts) {
    const t = raw.replace(/\s+/g, '');
    if (/d\d+/i.test(t)) {
      diceTerms.push(t);
    } else {
      const n = parseFloat(t);
      if (!Number.isNaN(n)) flat += n;
    }
  }
  if (diceTerms.length === 0) return String(flat);
  const head = diceTerms
    .map((d, i) => (i === 0 ? d.replace(/^\+/, '') : d.startsWith('-') ? `- ${d.slice(1)}` : `+ ${d.replace(/^\+/, '')}`))
    .join(' ');
  if (flat === 0) return head;
  return `${head} ${flat > 0 ? '+' : '-'} ${Math.abs(flat)}`;
}

/**
 * Roll a standard d20 check / attack / save with Normal, Advantage, or Disadvantage.
 */
export function rollD20(modifier: number, mode: RollMode = 'normal'): DiceResult {
  const r1 = rollDie(20);
  const r2 = mode === 'normal' ? null : rollDie(20);
  const rolls = r2 === null ? [r1] : [r1, r2];
  const kept =
    r2 === null
      ? r1
      : mode === 'adv'
        ? Math.max(r1, r2)
        : Math.min(r1, r2);
  const total = kept + modifier;
  const modStr = modifier === 0 ? '' : ` ${modifier > 0 ? '+' : '-'} ${Math.abs(modifier)}`;
  const prefix = mode === 'adv' ? '2d20kh1' : mode === 'dis' ? '2d20kl1' : '1d20';
  return {
    total,
    formula: `${prefix}${modStr}`,
    rolls,
    keptRolls: [kept],
    isCrit: kept === 20,
    isFumble: kept === 1,
    breakdown: `[${rolls.join(', ')}]${r2 !== null ? ` → ${kept}` : ''}${modStr}`,
  };
}

/**
 * Evaluate arbitrary dice formulas like "2d8 + 4 + 2d6", "8d6", "4d6kh3", "1d20+7".
 */
export function evaluateDiceFormula(rawFormula: string, critDouble = false): DiceResult {
  const cleaned = (critDouble ? doubleFormulaDice(rawFormula) : rawFormula)
    .replace(/\s+/g, '')
    .replace(/−/g, '-');

  if (!cleaned) {
    return {
      total: 0,
      formula: '0',
      rolls: [],
      keptRolls: [],
      isCrit: false,
      isFumble: false,
      breakdown: '0',
    };
  }

  // Split into signed terms
  const termRegex = /([+-]?)([^+-]+)/g;
  let total = 0;
  const allRolls: number[] = [];
  const keptRolls: number[] = [];
  const parts: string[] = [];
  let isCrit = false;
  let isFumble = false;

  for (const match of cleaned.matchAll(termRegex)) {
    const sign = match[1] === '-' ? -1 : 1;
    const token = match[2];
    const diceMatch = token.match(/^(\d*)d(\d+)(?:(kh|kl)(\d+))?$/i);

    if (diceMatch) {
      const count = Math.min(Math.max(diceMatch[1] ? parseInt(diceMatch[1], 10) : 1, 1), 100);
      const sides = Math.min(Math.max(parseInt(diceMatch[2], 10), 2), 1000);
      const keepMode = diceMatch[3]?.toLowerCase();
      const keepCount = diceMatch[4] ? parseInt(diceMatch[4], 10) : count;

      const rolled = Array.from({ length: count }, () => rollDie(sides));
      allRolls.push(...rolled);

      let kept = [...rolled];
      if (keepMode === 'kh') {
        kept = [...rolled].sort((a, b) => b - a).slice(0, keepCount);
      } else if (keepMode === 'kl') {
        kept = [...rolled].sort((a, b) => a - b).slice(0, keepCount);
      }
      keptRolls.push(...kept);

      if (sides === 20 && kept.length === 1) {
        if (kept[0] === 20) isCrit = true;
        if (kept[0] === 1) isFumble = true;
      }

      const subtotal = kept.reduce((s, v) => s + v, 0) * sign;
      total += subtotal;
      const signStr = parts.length === 0 ? (sign < 0 ? '-' : '') : sign < 0 ? ' - ' : ' + ';
      parts.push(`${signStr}[${rolled.join(', ')}]`);
    } else {
      const num = parseFloat(token);
      if (!Number.isNaN(num)) {
        total += num * sign;
        const signStr = parts.length === 0 ? (sign < 0 ? '-' : '') : sign < 0 ? ' - ' : ' + ';
        parts.push(`${signStr}${Math.abs(num)}`);
      }
    }
  }

  return {
    total: Math.round(total),
    formula: cleaned,
    rolls: allRolls,
    keptRolls,
    isCrit,
    isFumble,
    breakdown: parts.join('') || '0',
  };
}

export function createLogEntry(
  partial: Omit<RollLogEntry, 'id' | 'timestamp'>,
): RollLogEntry {
  const now = new Date();
  const timestamp = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return {
    id: `roll_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp,
    ...partial,
  };
}
