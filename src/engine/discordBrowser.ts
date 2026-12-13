import type { RollLogEntry } from '../types/character.ts';

export const DISCORD_WEBHOOK_RE =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{17,22}\/[A-Za-z0-9._-]{20,128}$/;

export function validateDiscordWebhookUrl(url: string): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (!DISCORD_WEBHOOK_RE.test(trimmed)) return null;
  return trimmed;
}

export async function sendDiscordRollDirect(
  webhookUrl: string,
  entry: RollLogEntry,
): Promise<{ ok: boolean; error?: string }> {
  const valid = validateDiscordWebhookUrl(webhookUrl);
  if (!valid) {
    return {
      ok: false,
      error: 'Invalid Discord Webhook URL. Expected https://discord.com/api/webhooks/<id>/<token>',
    };
  }

  const color = entry.isCrit ? 0x3ec48a : entry.isFumble ? 0xcf4655 : 0xcfa34f;
  const fields: Array<{ name: string; value: string; inline: boolean }> = [];

  if (entry.formula) {
    fields.push({ name: 'Formula', value: `\`${entry.formula.slice(0, 120)}\``, inline: true });
    fields.push({ name: 'Total', value: `**${entry.total}**`, inline: true });
  }
  if (entry.rolls && entry.rolls.length > 0) {
    fields.push({
      name: 'Dice',
      value: `[${entry.rolls.slice(0, 30).join(', ')}]${entry.mode && entry.mode !== 'normal' ? ` (${entry.mode.toUpperCase()})` : ''}`,
      inline: true,
    });
  }
  if (entry.damageType) {
    fields.push({ name: 'Type', value: entry.damageType.slice(0, 40), inline: true });
  }

  const payload = {
    username: (entry.actor || 'Estarian').slice(0, 80),
    embeds: [
      {
        title: `${entry.title || 'Roll'}${entry.isCrit ? ' — NAT 20!' : entry.isFumble ? ' — NAT 1!' : ''}`.slice(
          0,
          250,
        ),
        description: [entry.subtitle, entry.notes].filter(Boolean).join('\n').slice(0, 1500),
        color,
        fields,
        footer: { text: 'Estarian Foundry 5e Sheet (Web App)' },
      },
    ],
  };

  try {
    const res = await fetch(valid, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `Discord HTTP ${res.status}${txt ? `: ${txt.slice(0, 160)}` : ''}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
