/**
 * Local vault — encrypts API keys and documents at rest on this device.
 *
 * A random AES-256-GCM key is generated with WebCrypto as a NON-EXTRACTABLE
 * CryptoKey and kept in IndexedDB (the raw key bytes can never be read by JS
 * or copied out of the browser). Documents and the provider key map are sealed
 * as `v1.<iv>.<ciphertext>` envelopes, so localStorage / IndexedDB never hold
 * readable keys or drafts.
 */
import { createStore, get, set, del, clear } from 'idb-keyval';

const vaultStore = createStore('theta-vault', 'kv');
const MASTER_KEY_ID = 'master-key';
const SECRETS_ID = 'secrets';

const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64(bytes: Uint8Array): string {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function subtle(): SubtleCrypto | null {
  return typeof crypto !== 'undefined' && crypto.subtle ? crypto.subtle : null;
}

let keyPromise: Promise<CryptoKey | null> | null = null;

async function getKey(): Promise<CryptoKey | null> {
  const c = subtle();
  if (!c) return null;
  if (!keyPromise) {
    keyPromise = (async () => {
      try {
        const existing = await get<CryptoKey>(MASTER_KEY_ID, vaultStore);
        if (existing && existing.type === 'secret') return existing;
      } catch {
        /* missing */
      }
      const generated = await c.generateKey({ name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ]);
      const key = generated as CryptoKey;
      await set(MASTER_KEY_ID, key, vaultStore);
      return key;
    })().catch(() => null);
  }
  return keyPromise;
}

/** Encrypt a string with the device key. Returns null if WebCrypto is unavailable. */
export async function sealLocal(plain: string): Promise<string | null> {
  const c = subtle();
  const key = await getKey();
  if (!c || !key) return null;
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await c.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plain));
    return `v1.${toB64(iv)}.${toB64(new Uint8Array(ct))}`;
  } catch {
    return null;
  }
}

/** Decrypt an envelope produced by sealLocal. Returns null when it cannot be opened. */
export async function openLocal(envelope: string): Promise<string | null> {
  const c = subtle();
  const key = await getKey();
  if (!c || !key || !envelope.startsWith('v1.')) return null;
  const parts = envelope.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = fromB64(parts[1]);
    const ct = fromB64(parts[2]);
    const pt = await c.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return dec.decode(pt);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Provider API keys — encrypted map in IndexedDB                      */
/* ------------------------------------------------------------------ */
export async function loadSecrets(): Promise<Record<string, string>> {
  let env: string | undefined;
  try {
    env = await get<string>(SECRETS_ID, vaultStore);
  } catch {
    return {};
  }
  if (!env) return {};
  const plain = await openLocal(env);
  if (!plain) return {};
  try {
    const parsed = JSON.parse(plain);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export async function saveSecrets(keys: Record<string, string>): Promise<void> {
  const nonEmpty = Object.fromEntries(Object.entries(keys).filter(([, v]) => !!v));
  if (Object.keys(nonEmpty).length === 0) {
    try {
      await del(SECRETS_ID, vaultStore);
    } catch {
      /* ignore */
    }
    return;
  }
  const env = await sealLocal(JSON.stringify(nonEmpty));
  if (!env) return;
  try {
    await set(SECRETS_ID, env, vaultStore);
  } catch {
    /* ignore */
  }
}

/** Wipe the vault (key + encrypted secrets). Used by "reset local data". */
export async function clearVault(): Promise<void> {
  keyPromise = null;
  try {
    await clear(vaultStore);
  } catch {
    /* ignore */
  }
}
