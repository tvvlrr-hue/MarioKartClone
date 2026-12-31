import { logger } from '../debug/Logger';

export interface SaveEnvelope<T> {
  magic: 'GMSV';
  schema: number;
  savedAt: number;
  hash: string;
  payload: T;
}

export const PROFILE_KEYS = [
  'shellshock_settings_v1',
  'shellshock_leaderboards_v1',
  'shellshock_ghosts_v1',
  'shellshock_career_v1',
] as const;

/** Deterministic FNV-1a 32-bit digest encoded as 8 lowercase hex chars. */
export function fnv1a32(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function isEnvelope(obj: unknown): obj is SaveEnvelope<unknown> {
  if (!obj || typeof obj !== 'object') return false;
  const o = obj as Record<string, unknown>;
  return (
    o.magic === 'GMSV' &&
    typeof o.schema === 'number' &&
    typeof o.savedAt === 'number' &&
    typeof o.hash === 'string' &&
    'payload' in o
  );
}

function verifyEnvelope<T>(raw: string, expectedMaxSchema: number): { ok: true; data: T } | { ok: false; reason: string; legacy?: T } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  if (!isEnvelope(parsed)) {
    // Legacy plain JSON save — migrate smoothly on next save
    return { ok: false, reason: 'legacy_plain', legacy: parsed as T };
  }
  if (parsed.schema > expectedMaxSchema) {
    return { ok: false, reason: 'newer_schema' };
  }
  const digest = fnv1a32(`${parsed.schema}|${parsed.savedAt}|${JSON.stringify(parsed.payload)}`);
  if (digest !== parsed.hash) {
    return { ok: false, reason: 'hash_mismatch' };
  }
  return { ok: true, data: parsed.payload as T };
}

/**
 * Crash-safe checksummed localStorage write:
 * 1. Backs up current primary JSON to `${key}__bak` if present and valid.
 * 2. Writes new `GMSV` envelope with FNV-1a integrity digest.
 */
export function saveVerifiedJson<T>(key: string, schema: number, payload: T): boolean {
  try {
    const prev = localStorage.getItem(key);
    if (prev) {
      const check = verifyEnvelope(prev, schema + 10);
      if (check.ok || check.reason === 'legacy_plain') {
        localStorage.setItem(`${key}__bak`, prev);
      }
    }
    const savedAt = Date.now();
    const serializedPayload = JSON.stringify(payload);
    const hash = fnv1a32(`${schema}|${savedAt}|${serializedPayload}`);
    const envelope: SaveEnvelope<T> = {
      magic: 'GMSV',
      schema,
      savedAt,
      hash,
      payload,
    };
    localStorage.setItem(key, JSON.stringify(envelope));
    return true;
  } catch (err) {
    logger.warn('STORAGE', `SafeStorage write failed for ${key}`, err);
    return false;
  }
}

/**
 * Loads and verifies a `GMSV` envelope from localStorage.
 * - Seamlessly accepts legacy plain JSON saves (auto-upgrades on next write).
 * - If primary is corrupted/hash-mismatched, automatically recovers from `${key}__bak`.
 */
export function loadVerifiedJson<T>(
  key: string,
  expectedMaxSchema: number
): { data: T | null; recoveredFromBackup: boolean } {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const res = verifyEnvelope<T>(raw, expectedMaxSchema);
      if (res.ok) return { data: res.data, recoveredFromBackup: false };
      if (res.reason === 'legacy_plain' && res.legacy !== undefined) {
        return { data: res.legacy, recoveredFromBackup: false };
      }
      if (res.reason === 'newer_schema') {
        logger.warn('STORAGE', `Save ${key} was written by a newer schema; skipping overwrite.`);
        return { data: null, recoveredFromBackup: false };
      }
      logger.warn('STORAGE', `Save ${key} failed integrity check (${res.reason}); attempting backup recovery.`);
    }

    const bak = localStorage.getItem(`${key}__bak`);
    if (bak) {
      const bRes = verifyEnvelope<T>(bak, expectedMaxSchema);
      if (bRes.ok) {
        localStorage.setItem(key, bak);
        logger.info('STORAGE', `Recovered ${key} cleanly from backup copy.`);
        return { data: bRes.data, recoveredFromBackup: true };
      }
      if (bRes.reason === 'legacy_plain' && bRes.legacy !== undefined) {
        return { data: bRes.legacy, recoveredFromBackup: true };
      }
    }
  } catch (err) {
    logger.warn('STORAGE', `SafeStorage read failed for ${key}`, err);
  }
  return { data: null, recoveredFromBackup: false };
}

export function exportAllProfileData(): string {
  const entries: Record<string, string | null> = {};
  for (const key of PROFILE_KEYS) {
    try {
      entries[key] = localStorage.getItem(key);
    } catch {
      entries[key] = null;
    }
  }
  const body = JSON.stringify(entries);
  return JSON.stringify(
    {
      magic: 'SHELLSHOCK_BACKUP',
      version: '3.1.0',
      exportedAt: new Date().toISOString(),
      hash: fnv1a32(body),
      entries,
    },
    null,
    2
  );
}

export function importAllProfileData(rawJson: string): { ok: boolean; error?: string; restoredCount?: number } {
  try {
    const parsed = JSON.parse(rawJson) as {
      magic?: string;
      hash?: string;
      entries?: Record<string, string | null>;
    };
    if (!parsed || parsed.magic !== 'SHELLSHOCK_BACKUP' || !parsed.entries || typeof parsed.entries !== 'object') {
      return { ok: false, error: 'Invalid backup file format.' };
    }
    const body = JSON.stringify(parsed.entries);
    if (parsed.hash && fnv1a32(body) !== parsed.hash) {
      return { ok: false, error: 'Backup checksum mismatch (file appears corrupted).' };
    }
    let restoredCount = 0;
    for (const key of PROFILE_KEYS) {
      const val = parsed.entries[key];
      if (typeof val === 'string') {
        const prev = localStorage.getItem(key);
        if (prev) localStorage.setItem(`${key}__bak`, prev);
        localStorage.setItem(key, val);
        restoredCount++;
      }
    }
    return { ok: true, restoredCount };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Could not parse backup JSON.' };
  }
}
