import { set, get, keys, del, clear } from 'idb-keyval';
import type { Chat } from './types';

const DB_PREFIX = 'chat_';

export async function saveChat(chat: Chat): Promise<void> {
  await set(`${DB_PREFIX}${chat.id}`, chat);
}

export async function loadChat(id: string): Promise<Chat | null> {
  return (await get(`${DB_PREFIX}${id}`)) ?? null;
}

export async function listChats(): Promise<string[]> {
  const allKeys = (await keys()) as string[];
  return allKeys
    .filter((k) => k.startsWith(DB_PREFIX))
    .map((k) => k.slice(DB_PREFIX.length));
}

export async function deleteChat(id: string): Promise<void> {
  await del(`${DB_PREFIX}${id}`);
}

export async function clearAllChats(): Promise<void> {
  await clear();
}
