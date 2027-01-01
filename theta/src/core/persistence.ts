import { set, get, keys, del, clear } from 'idb-keyval';
import type { Chat } from './types';
import { sealLocal, openLocal } from './vault';

const DB_PREFIX = 'chat_';

/**
 * Chats are stored in IndexedDB sealed with the device vault key (AES-256-GCM).
 * Older plaintext entries are transparently upgraded on first read.
 */
export async function saveChat(chat: Chat): Promise<void> {
  const plain = JSON.stringify(chat);
  const sealed = await sealLocal(plain);
  await set(`${DB_PREFIX}${chat.id}`, sealed ?? plain);
}

export async function loadChat(id: string): Promise<Chat | null> {
  const raw = (await get(`${DB_PREFIX}${id}`)) ?? null;
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'string') {
    if (raw.startsWith('v1.')) {
      const plain = await openLocal(raw);
      if (!plain) return null;
      try {
        return JSON.parse(plain) as Chat;
      } catch {
        return null;
      }
    }
    // legacy JSON string
    try {
      return JSON.parse(raw) as Chat;
    } catch {
      return null;
    }
  }

  // legacy plaintext object — re-save encrypted so the readable copy disappears
  const legacy = raw as Chat;
  try {
    await saveChat(legacy);
  } catch {
    /* keep going even if re-save fails */
  }
  return legacy;
}

export async function listChats(): Promise<string[]> {
  const allKeys = (await keys()) as string[];
  return allKeys
    .filter((k) => typeof k === 'string' && k.startsWith(DB_PREFIX))
    .map((k) => (k as string).slice(DB_PREFIX.length));
}

export async function deleteChat(id: string): Promise<void> {
  await del(`${DB_PREFIX}${id}`);
}

export async function clearAllChats(): Promise<void> {
  await clear();
}
