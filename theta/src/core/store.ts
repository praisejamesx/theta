import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  Chat,
  Block,
  Op,
  Message,
  VectorType,
  BlockId,
  UIState,
  ChatId,
  VectorId,
  BlockType,
  LockedSpan,
} from './types';
import {
  newBlock,
  newVector,
  insertOp,
  replaceOp,
  deleteOp,
  moveOp,
  setVectorOp,
  removeVectorOp,
  applyOps,
  invertOp,
  normalizeBlockType,
  newId,
  newUuid,
} from './ops';
import { saveChat, loadChat, listChats, deleteChat as deleteChatPersisted } from './persistence';
import { docHash } from './docId';
import type { ProviderConfig } from './providers';
import { loadSecrets, saveSecrets } from './vault';

/** Serialise vault writes so the last key state always wins. */
let secretsQueue: Promise<void> = Promise.resolve();
function queueSaveSecrets(keys: Record<string, string>): void {
  secretsQueue = secretsQueue.then(() => saveSecrets(keys)).catch(() => {});
}

function collectKeys(providers: Record<string, ProviderConfig>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, cfg] of Object.entries(providers)) {
    const k = (cfg?.apiKey ?? '').trim();
    if (k) out[id] = k;
  }
  return out;
}

const EMPTY_MESSAGES: Message[] = [];

function withMessages(chat: Chat): Chat {
  return chat.messages ? chat : { ...chat, messages: [] };
}

function activeChatOf(state: { chats: Chat[]; activeChatId: ChatId | null }): Chat | null {
  return state.chats.find((c) => c.id === state.activeChatId) ?? null;
}

function syncDocHash(chat: Chat | null): void {
  if (!chat?.uid) return;
  const want = docHash(chat.uid);
  try {
    if (typeof location !== 'undefined' && location.hash !== want) {
      history.replaceState(null, '', want);
    }
  } catch {
    /* ignore */
  }
}

/** A blank "untitled" document with nothing in it yet. */
function isPristineChat(c: Chat): boolean {
  return (
    c.blocks.length === 0 &&
    c.vectors.length === 0 &&
    (c.messages?.length ?? 0) === 0 &&
    (!c.title || c.title === 'untitled')
  );
}

export interface AppState {
  chats: Chat[];
  activeChatId: ChatId | null;
  ui: UIState;

  // actions
  createChat: (title?: string) => Chat;
  setActiveChat: (id: ChatId | null) => void;
  deleteChat: (id: ChatId) => void;
  restoreChat: (id: ChatId) => void;
  deleteChatForever: (id: ChatId) => void;
  emptyTrash: () => void;
  renameChat: (id: ChatId, title: string) => void;
  renameActiveChat: (title: string) => void;

  // document ops
  applyOp: (op: Op) => void;
  applyOps: (ops: Op[]) => void;
  undo: () => void;

  // blocks
  insertBlock: (text: string, type?: BlockType, at?: BlockId) => Block;
  insertBlocks: (drafts: { text: string; type?: BlockType }[], at?: BlockId | null) => Block[];
  replaceBlockWith: (
    blockId: BlockId,
    drafts: { text: string; type?: BlockType }[],
  ) => Block[];
  replaceBlock: (blockId: BlockId, text: string, blockType?: BlockType) => void;
  convertBlock: (blockId: BlockId, type: BlockType, text?: string) => void;
  deleteBlock: (blockId: BlockId) => void;
  moveBlock: (blockId: BlockId, to: BlockId) => void;

  // vectors
  attachVector: (
    type: VectorType,
    targetBlockId: BlockId,
    content: string,
    source?: { kind: 'url' | 'file'; value: string; title?: string },
    excerpt?: string,
  ) => void;
  removeVector: (vectorId: VectorId) => void;

  // cockpit / vector steering
  setSteeringWeight: (type: VectorType, weight: number) => void;
  setSteeringWeights: (weights: Partial<Record<VectorType, number>>) => void;
  lockSpan: (blockId: BlockId, start: number, end: number, text: string) => void;
  unlockSpan: (lockId: string) => void;
  setAttentionScores: (scores: Record<string, number>) => void;
  setGenerationPosition: (pos: number) => void;
  toggleCockpit: () => void;

  // selection
  selectBlock: (blockId: BlockId | null) => void;

  // conversation
  addUserMessage: (content: string) => void;
  beginAssistantMessage: () => void;
  appendAssistantContent: (chunk: string) => void;
  appendAssistantThinking: (chunk: string) => void;
  setAssistantThinkingMs: (ms: number) => void;
  attachAssistantOps: (ops: Op[]) => void;
  addAssistantMessage: (content: string, ops?: Op[]) => void;
  setGenerating: (val: boolean) => void;
  setAbortController: (ctrl: AbortController | null) => void;

  // ui
  setActiveVectorType: (type: VectorType | null) => void;
  openSettings: () => void;
  closeSettings: () => void;
  setProvider: (provider: string) => void;
  setProviderConfig: (providerId: string, patch: Partial<ProviderConfig>) => void;
  hydrateSecrets: () => Promise<void>;

  // persistence
  save: () => Promise<void>;
  load: () => Promise<void>;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      chats: [],
      activeChatId: null,
      ui: {
        selectedBlockId: null,
        activeVectorType: null,
        isGenerating: false,
        abortController: null,
        settingsOpen: false,
        provider: 'anthropic',
        providers: {},
        legacyKeys: {},
        steeringWeights: {
          thought: 0,
          objection: 0,
          question: 0,
          alternative: 0,
          reference: 0,
          preserve: 0,
        },
        lockedSpans: [],
        attentionScores: {},
        generationPosition: 0,
        cockpitOpen: true,
      },

      createChat: (title = 'untitled') => {
        const current = get();
        // Never pile up blank "untitled" documents: clicking "Start new" while
        // an empty document exists just focuses that one.
        const pristines = current.chats.filter((c) => !c.trashedAt && isPristineChat(c));
        if (title === 'untitled' && pristines.length > 0) {
          const keep = pristines.find((c) => c.id === current.activeChatId) ?? pristines[0];
          const extras = pristines.filter((c) => c.id !== keep.id);
          if (extras.length > 0) {
            const drop = new Set(extras.map((c) => c.id));
            set((state) => ({
              chats: state.chats.filter((c) => !drop.has(c.id)),
              activeChatId: keep.id,
            }));
            for (const extra of extras) void deleteChatPersisted(extra.id);
          } else if (current.activeChatId !== keep.id) {
            set({ activeChatId: keep.id });
          }
          return keep;
        }
        const id = newId('chat');
        const uid = newUuid();
        const now = Date.now();
        const chat: Chat = {
          id,
          uid,
          title,
          createdAt: now,
          updatedAt: now,
          version: 0,
          blocks: [],
          vectors: [],
          ops: [],
          messages: [],
        };
        set((state) => ({
          chats: [withMessages(chat), ...state.chats],
          activeChatId: id,
        }));
        syncDocHash(chat);
        void get().save();
        return chat;
      },

      setActiveChat: (id) => {
        if (id) {
          const target = get().chats.find((c) => c.id === id);
          if (!target || target.trashedAt) return;
        }
        set({ activeChatId: id });
        syncDocHash(get().chats.find((c) => c.id === id) ?? null);
      },

      deleteChat: (id) => {
        const { chats, activeChatId } = get();
        const target = chats.find((c) => c.id === id);
        if (!target || target.trashedAt) return;
        // soft delete: the encrypted record moves to trash and can be restored
        const now = Date.now();
        const trashed: Chat = { ...withMessages(target), trashedAt: now, updatedAt: now };
        const nextChats = chats.map((c) => (c.id === id ? trashed : c));
        let nextActive = activeChatId;
        if (activeChatId === id) {
          const candidates = nextChats
            .filter((c) => !c.trashedAt)
            .sort((a, b) => b.updatedAt - a.updatedAt);
          nextActive =
            (candidates.find((c) => !isPristineChat(c)) ?? candidates[0])?.id ?? null;
        }
        set({ chats: nextChats, activeChatId: nextActive });
        void saveChat(trashed);
        if (!nextActive) get().createChat();
      },

      restoreChat: (id) => {
        const { chats, activeChatId } = get();
        const target = chats.find((c) => c.id === id);
        if (!target?.trashedAt) return;
        const { trashedAt: _trashed, ...clean } = withMessages(target);
        const restored: Chat = { ...clean, updatedAt: Date.now() };
        let nextChats = chats.map((c) => (c.id === id ? restored : c));
        let nextActive = activeChatId;
        const active = nextChats.find((c) => c.id === activeChatId);
        if (!active || isPristineChat(active)) {
          if (active && isPristineChat(active)) {
            nextChats = nextChats.filter((c) => c.id !== active.id);
            void deleteChatPersisted(active.id);
          }
          nextActive = restored.id;
        }
        set({ chats: nextChats, activeChatId: nextActive });
        void saveChat(restored);
      },

      deleteChatForever: (id) => {
        const { chats, activeChatId } = get();
        const target = chats.find((c) => c.id === id);
        if (!target?.trashedAt) return;
        const remaining = chats.filter((c) => c.id !== id);
        let nextActive = activeChatId;
        if (activeChatId === id) {
          nextActive = remaining.find((c) => !c.trashedAt)?.id ?? null;
        }
        set({ chats: remaining, activeChatId: nextActive });
        void deleteChatPersisted(id);
        if (!nextActive) get().createChat();
      },

      emptyTrash: () => {
        const { chats } = get();
        const trashed = chats.filter((c) => !!c.trashedAt);
        if (trashed.length === 0) return;
        const remaining = chats.filter((c) => !c.trashedAt);
        let nextActive = get().activeChatId;
        if (!remaining.some((c) => c.id === nextActive)) {
          nextActive = remaining[0]?.id ?? null;
        }
        set({ chats: remaining, activeChatId: nextActive });
        for (const c of trashed) void deleteChatPersisted(c.id);
        if (!nextActive) get().createChat();
      },

      renameChat: (id, title) => {
        set((state) => ({
          chats: state.chats.map((c) =>
            c.id === id ? { ...c, title, updatedAt: Date.now() } : c,
          ),
        }));
        void get().save();
      },

      renameActiveChat: (title) => {
        const active = activeChatOf(get());
        if (active) get().renameChat(active.id, title);
      },

      applyOp: (op) => {
        get().applyOps([op]);
      },

      applyOps: (ops) => {
        const { activeChatId, chats } = get();
        if (!activeChatId || ops.length === 0) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const next = applyOps(withMessages(chat), ops);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      undo: () => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const last = chat.ops[chat.ops.length - 1];
        if (!last) return;
        const toUndo = last.batch
          ? chat.ops.filter((op) => op.batch === last.batch)
          : [last];
        const inverted = [...toUndo].reverse().map((op) => invertOp(op));
        let next = applyOps(chat, inverted);
        // drop the undone ops (and their inverses) so repeated undo walks back further
        const keep = chat.ops.length - toUndo.length;
        next = { ...next, ops: chat.ops.slice(0, keep) };
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      insertBlock: (text, type = 'paragraph', at) => {
        const block = newBlock(text, type);
        get().applyOp(insertOp(block, at));
        return block;
      },

      insertBlocks: (drafts, at) => {
        if (!drafts.length) return [];
        const blocks = drafts.map((d) =>
          newBlock(d.text ?? '', normalizeBlockType(d.type ?? 'paragraph')),
        );
        const ops: Op[] = [];
        let prev: BlockId | undefined = at ?? undefined;
        for (const b of blocks) {
          ops.push(insertOp(b, prev));
          prev = b.id;
        }
        if (ops.length > 1) {
          const batch = newId('batch');
          for (const op of ops) op.batch = batch;
        }
        get().applyOps(ops);
        return blocks;
      },

      replaceBlockWith: (blockId, drafts) => {
        const chat = activeChatOf(get());
        const existing = chat?.blocks.find((b) => b.id === blockId);
        if (!existing || !drafts.length) return [];
        const first = drafts[0];
        const firstType = normalizeBlockType(first.type ?? existing.type);
        const firstOp = replaceOp(blockId, first.text ?? '', firstType);
        firstOp.prevText = existing.text;
        firstOp.prevType = existing.type;
        const rest = drafts
          .slice(1)
          .map((d) => newBlock(d.text ?? '', normalizeBlockType(d.type ?? 'paragraph')));
        const ops: Op[] = [firstOp];
        let prev: BlockId = blockId;
        for (const b of rest) {
          ops.push(insertOp(b, prev));
          prev = b.id;
        }
        if (ops.length > 1) {
          const batch = newId('batch');
          for (const op of ops) op.batch = batch;
        }
        get().applyOps(ops);
        return [{ ...existing, type: firstType, text: first.text ?? '' }, ...rest];
      },

      replaceBlock: (blockId, text, blockType) => {
        const chat = activeChatOf(get());
        const block = chat?.blocks.find((b) => b.id === blockId);
        const op = replaceOp(blockId, text, blockType);
        if (block) {
          op.prevText = block.text;
          op.prevType = block.type;
        }
        get().applyOp(op);
      },

      convertBlock: (blockId, type, text) => {
        const chat = activeChatOf(get());
        const block = chat?.blocks.find((b) => b.id === blockId);
        if (!block) return;
        const op = replaceOp(blockId, text !== undefined ? text : block.text, type);
        op.prevText = block.text;
        op.prevType = block.type;
        get().applyOp(op);
      },

      deleteBlock: (blockId) => {
        get().applyOp(deleteOp(blockId));
      },

      moveBlock: (blockId, to) => {
        get().applyOp(moveOp(blockId, to));
      },

      attachVector: (type, targetBlockId, content, source, excerpt) => {
        const vector = newVector(type, targetBlockId, content, undefined, excerpt);
        if (source) vector.source = source;
        get().applyOp(setVectorOp(vector));
      },

      removeVector: (vectorId) => {
        get().applyOp(removeVectorOp(vectorId));
      },

      // cockpit / vector steering
      setSteeringWeight: (type: VectorType, weight: number) => {
        set((state) => ({
          ui: {
            ...state.ui,
            steeringWeights: { ...state.ui.steeringWeights, [type]: Math.max(0, Math.min(1, weight)) },
          },
        }));
      },

      setSteeringWeights: (weights: Partial<Record<VectorType, number>>) => {
        set((state) => ({
          ui: {
            ...state.ui,
            steeringWeights: { ...state.ui.steeringWeights, ...weights },
          },
        }));
      },

      lockSpan: (blockId: BlockId, start: number, end: number, text: string) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const lockId = newId('lock');
        const lock: LockedSpan = { id: lockId, blockId, start, end, text, createdAt: Date.now() };
        const vector = newVector('preserve', blockId, `locked: ${text}`, undefined, text);
        const ops = [setVectorOp(vector)];
        const nextChat = applyOps(withMessages(chat), ops);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? nextChat : c)),
          ui: { ...get().ui, lockedSpans: [...get().ui.lockedSpans, lock] },
        });
        void get().save();
      },

      unlockSpan: (lockId: string) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const lock = get().ui.lockedSpans.find((l) => l.id === lockId);
        if (!lock) return;
        const preserveVector = chat.vectors.find(
          (v) => v.type === 'preserve' && v.targetBlockId === lock.blockId && v.excerpt === lock.text,
        );
        const ops: Op[] = [];
        if (preserveVector) ops.push(removeVectorOp(preserveVector.id));
        const nextChat = applyOps(withMessages(chat), ops);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? nextChat : c)),
          ui: {
            ...get().ui,
            lockedSpans: get().ui.lockedSpans.filter((l) => l.id !== lockId),
          },
        });
        void get().save();
      },

      setAttentionScores: (scores: Record<string, number>) => {
        set((state) => ({
          ui: { ...state.ui, attentionScores: { ...state.ui.attentionScores, ...scores } },
        }));
      },

      setGenerationPosition: (pos: number) => {
        set((state) => ({
          ui: { ...state.ui, generationPosition: Math.max(0, Math.min(1, pos)) },
        }));
      },

      toggleCockpit: () => {
        set((state) => ({ ui: { ...state.ui, cockpitOpen: !state.ui.cockpitOpen } }));
      },

      selectBlock: (blockId) => {
        set((state) => ({ ui: { ...state.ui, selectedBlockId: blockId } }));
      },

      addUserMessage: (content) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const msg: Message = {
          id: newId('msg'),
          role: 'user',
          content,
          createdAt: Date.now(),
        };
        set({
          chats: chats.map((c) =>
            c.id === activeChatId
              ? { ...withMessages(c), messages: [...(c.messages ?? []), msg], updatedAt: Date.now() }
              : c,
          ),
        });
        void get().save();
      },

      beginAssistantMessage: () => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const msg: Message = {
          id: newId('msg'),
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          ops: [],
        };
        set({
          chats: chats.map((c) =>
            c.id === activeChatId
              ? {
                  ...withMessages(c),
                  messages: [...(c.messages ?? []), msg],
                  updatedAt: Date.now(),
                }
              : c,
          ),
        });
      },

      appendAssistantContent: (chunk) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        set({
          chats: chats.map((c) => {
            if (c.id !== activeChatId) return c;
            const msgs = [...(c.messages ?? [])];
            let idx = -1;
            for (let i = msgs.length - 1; i >= 0; i--) {
              if (msgs[i].role === 'assistant') {
                idx = i;
                break;
              }
            }
            if (idx === -1) {
              msgs.push({
                id: newId('msg'),
                role: 'assistant',
                content: chunk,
                createdAt: Date.now(),
                ops: [],
              });
            } else {
              msgs[idx] = { ...msgs[idx], content: msgs[idx].content + chunk };
            }
            return { ...withMessages(c), messages: msgs, updatedAt: Date.now() };
          }),
        });
      },

      appendAssistantThinking: (chunk) => {
        if (!chunk) return;
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        set({
          chats: chats.map((c) => {
            if (c.id !== activeChatId) return c;
            const msgs = [...(c.messages ?? [])];
            let idx = -1;
            for (let i = msgs.length - 1; i >= 0; i--) {
              if (msgs[i].role === 'assistant') {
                idx = i;
                break;
              }
            }
            if (idx === -1) return c;
            msgs[idx] = { ...msgs[idx], thinking: (msgs[idx].thinking ?? '') + chunk };
            return { ...withMessages(c), messages: msgs };
          }),
        });
      },

      setAssistantThinkingMs: (ms) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        set({
          chats: chats.map((c) => {
            if (c.id !== activeChatId) return c;
            const msgs = [...(c.messages ?? [])];
            for (let i = msgs.length - 1; i >= 0; i--) {
              if (msgs[i].role === 'assistant') {
                if (msgs[i].thinking) {
                  msgs[i] = { ...msgs[i], thinkingMs: Math.max(0, Math.round(ms)) };
                }
                break;
              }
            }
            return { ...withMessages(c), messages: msgs };
          }),
        });
      },

      attachAssistantOps: (ops) => {
        if (!ops.length) return;
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const next = applyOps(withMessages(chat), ops);
        const msgs = [...(next.messages ?? [])];
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (msgs[i].role === 'assistant') {
            msgs[i] = { ...msgs[i], ops: [...(msgs[i].ops ?? []), ...ops] };
            break;
          }
        }
        const final = { ...next, messages: msgs };
        set({
          chats: chats.map((c) => (c.id === activeChatId ? final : c)),
        });
        void get().save();
      },

      addAssistantMessage: (content, ops = []) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId);
        if (!chat) return;
        const msg: Message = {
          id: newId('msg'),
          role: 'assistant',
          content,
          createdAt: Date.now(),
          ops,
        };
        let next = withMessages(chat);
        next = {
          ...next,
          messages: [...(next.messages ?? []), msg],
        };
        if (ops.length) next = applyOps(next, ops);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      setGenerating: (val) => {
        set((state) => ({ ui: { ...state.ui, isGenerating: val } }));
      },

      setAbortController: (ctrl) => {
        set((state) => ({ ui: { ...state.ui, abortController: ctrl } }));
      },

      setActiveVectorType: (type) => {
        set((state) => ({ ui: { ...state.ui, activeVectorType: type } }));
      },

      openSettings: () => {
        set((state) => ({ ui: { ...state.ui, settingsOpen: true } }));
      },

      closeSettings: () => {
        set((state) => ({ ui: { ...state.ui, settingsOpen: false } }));
      },

      setProvider: (provider) => {
        set((state) => ({ ui: { ...state.ui, provider } }));
      },

      setProviderConfig: (providerId, patch) => {
        let nextProviders: Record<string, ProviderConfig> = {};
        set((state) => {
          const merged: ProviderConfig = { ...state.ui.providers[providerId], ...patch };
          // a manually edited key is no longer "imported from …"
          if ('apiKey' in patch && !('keySource' in patch)) delete merged.keySource;
          nextProviders = { ...state.ui.providers, [providerId]: merged };
          return { ui: { ...state.ui, providers: nextProviders } };
        });
        if ('apiKey' in patch) {
          queueSaveSecrets(collectKeys(nextProviders));
        }
      },

      hydrateSecrets: async () => {
        let stored: Record<string, string> = {};
        try {
          stored = await loadSecrets();
        } catch {
          stored = {};
        }
        const legacy = get().ui.legacyKeys ?? {};
        const merged: Record<string, string> = { ...stored };
        let dirty = Object.keys(legacy).length > 0;
        for (const [id, k] of Object.entries(legacy)) {
          if (k && merged[id] !== k) merged[id] = k;
        }
        if (dirty) {
          queueSaveSecrets(merged);
        }
        set((s) => {
          const providers = { ...s.ui.providers };
          for (const [id, k] of Object.entries(merged)) {
            const cur = providers[id];
            if (!cur?.apiKey) providers[id] = { ...cur, apiKey: k };
          }
          return { ui: { ...s.ui, providers, legacyKeys: {} } };
        });
      },

      save: async () => {
        const chat = activeChatOf(get());
        if (chat) await saveChat(chat);
      },

      load: async () => {
        const ids = await listChats();
        const state = get();
        if (ids.length === 0) {
          if (state.chats.length === 0) {
            state.createChat();
          } else {
            for (const c of state.chats) await saveChat(withMessages(c));
          }
          return;
        }
        const loaded: Chat[] = [];
        for (const id of ids) {
          const c = await loadChat(id);
          if (c) loaded.push(withMessages(c));
        }
        if (loaded.length === 0) {
          state.createChat();
          return;
        }

        // migrate older records: give every document a stable public uuid
        for (const c of state.chats) {
          if (!c.uid) c.uid = newUuid();
        }
        const migratedLoaded: Chat[] = loaded.map((c) => ({
          ...c,
          uid: c.uid ?? newUuid(),
        }));

        const loadedMap = new Map(migratedLoaded.map((c) => [c.id, c]));
        const merged: Chat[] = [];
        const seen = new Set<string>();
        for (const c of state.chats) {
          seen.add(c.id);
          const l = loadedMap.get(c.id);
          if (l) {
            merged.push(c.updatedAt >= l.updatedAt ? c : l);
          } else if (!isPristineChat(c)) {
            merged.push(c);
          }
        }
        for (const l of migratedLoaded) {
          if (!seen.has(l.id)) merged.push(l);
        }

        // always merge uid migrations back into persisted records so upgrades stick
        const uidDirty = new Set<string>();
        for (const c of state.chats) if (!c.uid) {
          c.uid = newUuid();
          uidDirty.add(c.id);
        }
        for (const l of migratedLoaded) if (!l.uid) {
          l.uid = newUuid();
          uidDirty.add(l.id);
        }

        const all = merged.sort((a, b) => b.updatedAt - a.updatedAt);

        // collapse duplicate blank untitled documents left behind by older versions;
        // keep the active one (if it's pristine), otherwise the newest.
        const pristines = all.filter((c) => !c.trashedAt && isPristineChat(c));
        if (pristines.length > 1) {
          const keep = pristines.find((c) => c.id === state.activeChatId) ?? pristines[0];
          const drop = new Set(pristines.filter((c) => c.id !== keep.id).map((c) => c.id));
          for (const id of drop) {
            void deleteChatPersisted(id);
          }
          const remaining = all.filter((c) => !drop.has(c.id));
          const activeId = all.find((c) => c.id === state.activeChatId && !c.trashedAt)?.id
            ?? remaining[0]?.id
            ?? null;
          set({ chats: remaining, activeChatId: activeId });
          // ensure at least one active document exists
          if (!activeId || state.chats.find((c) => c.id === activeId)?.trashedAt) {
            state.createChat();
          }
          for (const id of uidDirty) {
            const c = state.chats.find((x) => x.id === id);
            if (c && !drop.has(id)) void saveChat(withMessages(c));
          }
          return;
        }

        const activeId =
          state.activeChatId &&
          all.some((c) => c.id === state.activeChatId && !c.trashedAt)
            ? state.activeChatId
            : all.find((c) => !c.trashedAt)?.id ?? null;
        set({ chats: all, activeChatId: activeId });
        if (!activeId) state.createChat();

        for (const id of uidDirty) {
          const c = all.find((x) => x.id === id);
          if (c) void saveChat(withMessages(c));
        }
      },
    }),
    {
      name: 'theta-storage',
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persisted: any) => {
        const p = persisted ?? {};
        const legacy = p.ui ?? {};
        const providers: Record<string, ProviderConfig> =
          legacy.providers && typeof legacy.providers === 'object' ? { ...legacy.providers } : {};
        const legacyKeys: Record<string, string> = {};
        for (const [id, cfg] of Object.entries(providers)) {
          if (cfg && typeof cfg === 'object' && typeof (cfg as any).apiKey === 'string') {
            const k = (cfg as any).apiKey as string;
            if (k) legacyKeys[id] = k;
            delete (cfg as any).apiKey;
          }
        }
        if (
          !legacy.providers &&
          legacy.apiKey &&
          (legacy.provider === 'openai' || legacy.provider === 'anthropic')
        ) {
          legacyKeys[legacy.provider] = legacy.apiKey;
        }
        const active =
          typeof legacy.provider === 'string' && legacy.provider !== 'mock'
            ? legacy.provider
            : 'anthropic';
        // chats are no longer mirrored to localStorage — they live encrypted in IndexedDB
        const { chats: _chats, ...rest } = p;
        return { ...rest, ui: { provider: active, providers, legacyKeys } };
      },
      partialize: (state) => {
        const providers: Record<string, ProviderConfig> = {};
        for (const [id, cfg] of Object.entries(state.ui.providers)) {
          const { apiKey: _key, ...clean } = cfg ?? {};
          providers[id] = clean;
        }
        return {
          activeChatId: state.activeChatId,
          ui: {
            provider: state.ui.provider,
            providers,
          },
        };
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState> & { ui?: Partial<UIState> };
        return {
          ...current,
          ...p,
          chats: current.chats,
          ui: { ...current.ui, ...(p.ui ?? {}) },
        };
      },
    },
  ),
);

// convenience selectors
export const useActiveChat = () =>
  useStore((state) => state.chats.find((c) => c.id === state.activeChatId) ?? null);
export const useMessages = () =>
  useStore((state) => state.chats.find((c) => c.id === state.activeChatId)?.messages ?? EMPTY_MESSAGES);
export const useUI = () => useStore((state) => state.ui);
export const useChats = () => useStore((state) => state.chats);
export const useStoreActions = () =>
  useStore((state) => ({
    createChat: state.createChat,
    setActiveChat: state.setActiveChat,
    deleteChat: state.deleteChat,
    restoreChat: state.restoreChat,
    deleteChatForever: state.deleteChatForever,
    emptyTrash: state.emptyTrash,
    renameChat: state.renameChat,
    renameActiveChat: state.renameActiveChat,
    applyOp: state.applyOp,
    applyOps: state.applyOps,
    undo: state.undo,
    insertBlock: state.insertBlock,
    insertBlocks: state.insertBlocks,
    replaceBlockWith: state.replaceBlockWith,
    replaceBlock: state.replaceBlock,
    convertBlock: state.convertBlock,
    deleteBlock: state.deleteBlock,
    moveBlock: state.moveBlock,
    attachVector: state.attachVector,
    removeVector: state.removeVector,
    selectBlock: state.selectBlock,
    setSteeringWeight: state.setSteeringWeight,
    setSteeringWeights: state.setSteeringWeights,
    lockSpan: state.lockSpan,
    unlockSpan: state.unlockSpan,
    setAttentionScores: state.setAttentionScores,
    setGenerationPosition: state.setGenerationPosition,
    toggleCockpit: state.toggleCockpit,
    addUserMessage: state.addUserMessage,
    beginAssistantMessage: state.beginAssistantMessage,
    appendAssistantContent: state.appendAssistantContent,
    appendAssistantThinking: state.appendAssistantThinking,
    setAssistantThinkingMs: state.setAssistantThinkingMs,
    attachAssistantOps: state.attachAssistantOps,
    addAssistantMessage: state.addAssistantMessage,
    setGenerating: state.setGenerating,
    setAbortController: state.setAbortController,
    setActiveVectorType: state.setActiveVectorType,
    openSettings: state.openSettings,
    closeSettings: state.closeSettings,
    setProvider: state.setProvider,
    setProviderConfig: state.setProviderConfig,
    hydrateSecrets: state.hydrateSecrets,
    save: state.save,
    load: state.load,
  }));
