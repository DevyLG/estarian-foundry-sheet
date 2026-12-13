import type { CharacterSheet, CompendiumData, RollLogEntry } from '../types/character.ts';

export interface DesktopSettings {
  discordWebhookUrl: string;
  discordAutoSend: boolean;
  lastActorId: string;
}

export interface DesktopStatus {
  desktop: boolean;
  dataDir: string;
  version: string;
  compendiumVersion?: string;
  settings: DesktopSettings;
}

export interface CompendiumReleaseCheck {
  ok: boolean;
  installedVersion: string;
  latestVersion?: string;
  publishedAt?: string;
  releaseUrl?: string;
  assetName?: string;
  assetSizeMb?: number;
  updateAvailable?: boolean;
  error?: string;
}

export interface CompendiumUpdateStatus {
  state: 'idle' | 'downloading' | 'compiling' | 'done' | 'error';
  percent: number;
  message: string;
  version: string;
  counts?: Record<string, number>;
  error?: string;
}

export interface ActorSummary {
  id: string;
  name: string;
  subtitle: string;
  level: number;
  updatedAt?: string;
}

const isHttp = typeof window !== 'undefined' && window.location.protocol.startsWith('http');

function getSessionToken(): string {
  if (typeof document === 'undefined') return '';
  const meta = document.querySelector('meta[name="foundry-session-token"]');
  return meta?.getAttribute('content') || '';
}

function authHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = getSessionToken();
  if (token) headers['X-Foundry-Token'] = token;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

export async function checkDesktopStatus(): Promise<DesktopStatus | null> {
  if (!isHttp) return null;
  try {
    const res = await fetch('/api/status', { cache: 'no-store', headers: authHeaders() });
    if (!res.ok) return null;
    const data = (await res.json()) as DesktopStatus;
    return data.desktop ? data : null;
  } catch {
    return null;
  }
}

export async function apiListActors(): Promise<ActorSummary[]> {
  const res = await fetch('/api/actors', { cache: 'no-store', headers: authHeaders() });
  if (!res.ok) return [];
  const data = (await res.json()) as { actors: ActorSummary[] };
  return data.actors || [];
}

export async function apiLoadActor(id: string): Promise<CharacterSheet | null> {
  const res = await fetch(`/api/actors/${encodeURIComponent(id)}`, {
    cache: 'no-store',
    headers: authHeaders(),
  });
  if (!res.ok) return null;
  return (await res.json()) as CharacterSheet;
}

export async function apiSaveActor(char: CharacterSheet): Promise<boolean> {
  try {
    const res = await fetch(`/api/actors/${encodeURIComponent(char.id)}`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify(char),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Flush save safely on window unload using keepalive + auth token header. */
export function apiSaveActorKeepalive(char: CharacterSheet): void {
  try {
    void fetch(`/api/actors/${encodeURIComponent(char.id)}`, {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify(char),
      keepalive: true,
    });
  } catch {
    // ignore unload errors
  }
}

export async function apiDeleteActor(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/actors/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiLoadHomebrewFiles(): Promise<{ filename: string; content: Record<string, unknown> }[]> {
  try {
    const res = await fetch('/api/homebrew', { cache: 'no-store', headers: authHeaders() });
    if (!res.ok) return [];
    const data = (await res.json()) as { files: { filename: string; content: Record<string, unknown> }[] };
    return data.files || [];
  } catch {
    return [];
  }
}

export async function apiSaveHomebrewFile(filename: string, content: unknown): Promise<boolean> {
  try {
    const res = await fetch('/api/homebrew', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ filename, content }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiSaveSettings(
  settings: Partial<DesktopSettings>,
): Promise<{ ok: boolean; settings?: DesktopSettings; error?: string }> {
  try {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: authHeaders(true),
      body: JSON.stringify(settings),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || `HTTP ${res.status}` };
    return { ok: true, settings: data as DesktopSettings };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function apiSendDiscordRoll(entry: RollLogEntry): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/discord-roll', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify(entry),
    });
    const data = (await res.json()) as { ok: boolean; error?: string };
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

export async function apiOpenDataFolder(): Promise<void> {
  try {
    await fetch('/api/open-data-folder', { method: 'POST', headers: authHeaders() });
  } catch {
    // ignore
  }
}

export async function apiLoadCachedCompendium(): Promise<CompendiumData | null> {
  try {
    const res = await fetch('/api/compendium', { cache: 'no-store', headers: authHeaders() });
    if (!res.ok) return null;
    const data = (await res.json()) as CompendiumData;
    return data && Array.isArray(data.spells) ? data : null;
  } catch {
    return null;
  }
}

export async function apiCheckCompendiumUpdate(desktopMode: boolean): Promise<CompendiumReleaseCheck> {
  if (desktopMode) {
    try {
      const res = await fetch('/api/compendium/check', { cache: 'no-store', headers: authHeaders() });
      return (await res.json()) as CompendiumReleaseCheck;
    } catch (err) {
      return { ok: false, installedVersion: 'Bundled', error: String(err) };
    }
  }
  try {
    const res = await fetch('https://api.github.com/repos/5etools-mirror-3/5etools-src/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return { ok: false, installedVersion: 'Bundled (HTML)', error: `HTTP ${res.status}` };
    const rel = (await res.json()) as Record<string, unknown>;
    const tag = String(rel.tag_name || rel.name || '');
    return {
      ok: true,
      installedVersion: 'Bundled (HTML)',
      latestVersion: tag,
      publishedAt: String(rel.published_at || ''),
      releaseUrl: String(rel.html_url || 'https://github.com/5etools-mirror-3/5etools-src/releases'),
      updateAvailable: true,
    };
  } catch (err) {
    return { ok: false, installedVersion: 'Bundled (HTML)', error: String(err) };
  }
}

export async function apiStartCompendiumUpdate(): Promise<CompendiumUpdateStatus> {
  const res = await fetch('/api/compendium/update', {
    method: 'POST',
    headers: authHeaders(true),
    body: '{}',
  });
  return (await res.json()) as CompendiumUpdateStatus;
}

export async function apiGetCompendiumUpdateStatus(): Promise<CompendiumUpdateStatus> {
  const res = await fetch('/api/compendium/update-status', {
    cache: 'no-store',
    headers: authHeaders(),
  });
  return (await res.json()) as CompendiumUpdateStatus;
}
