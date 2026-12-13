import type { CompendiumData } from '../types/character.ts';

const DB_NAME = 'estarian_foundry_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const COMPENDIUM_KEY = 'compendium_cache';
const HOMEBREW_KEY = 'homebrew_files';

export interface StoredCompendium {
  version: string;
  updatedAt: string;
  data: CompendiumData;
}

export interface StoredHomebrewFile {
  filename: string;
  content: Record<string, unknown>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('IndexedDB write failed'));
    };
  });
}

export async function loadCompendiumIdb(): Promise<StoredCompendium | null> {
  const stored = await idbGet<StoredCompendium>(COMPENDIUM_KEY);
  if (!stored || !stored.data || !Array.isArray(stored.data.spells)) return null;
  return stored;
}

export async function saveCompendiumIdb(version: string, data: CompendiumData): Promise<void> {
  await idbSet<StoredCompendium>(COMPENDIUM_KEY, {
    version,
    updatedAt: new Date().toISOString(),
    data,
  });
}

export async function loadHomebrewIdb(): Promise<StoredHomebrewFile[]> {
  const stored = await idbGet<StoredHomebrewFile[]>(HOMEBREW_KEY);
  return Array.isArray(stored) ? stored : [];
}

export async function saveHomebrewIdb(filename: string, content: Record<string, unknown>): Promise<void> {
  const existing = await loadHomebrewIdb();
  const safeName = filename.replace(/[/\\:*?"<>|]/g, '_').slice(0, 120) || 'homebrew.json';
  const next = existing.filter((f) => f.filename !== safeName);
  next.push({ filename: safeName, content });
  await idbSet<StoredHomebrewFile[]>(HOMEBREW_KEY, next);
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
