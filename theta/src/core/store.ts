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
  newId,
} from './ops';
import { saveChat, loadChat, listChats, deleteChat as deleteChatPersisted } from './persistence';

export interface AppState {
  chats: Chat[];
  activeChatId: ChatId | null;
  messages: Message[]; // messages for active chat
  ui: UIState;

  // actions
  createChat: (title?: string) => Chat;
  setActiveChat: (id: ChatId | null) => void;
  deleteActiveChat: () => void;
  renameChat: (id: ChatId, title: string) => void;

  // document ops
  applyOp: (op: Op) => void;
  applyOps: (ops: Op[]) => void;
  undo: () => void;
  redo: () => void;

  // blocks
  insertBlock: (text: string, type?: BlockType, at?: BlockId) => void;
  replaceBlock: (blockId: BlockId, text: string) => void;
  deleteBlock: (blockId: BlockId) => void;
  moveBlock: (blockId: BlockId, to: BlockId) => void;

  // vectors
  attachVector: (type: VectorType, targetBlockId: BlockId, content: string, source?: any) => void;
  removeVector: (vectorId: VectorId) => void;

  // selection
  selectBlock: (blockId: BlockId | null) => void;

  // conversation
  addUserMessage: (content: string) => void;
  addAssistantMessage: (content: string, ops?: Op[]) => void;
  setGenerating: (val: boolean) => void;
  setAbortController: (ctrl: AbortController | null) => void;

  // ui
  setActiveVectorType: (type: VectorType | null) => void;
  openSettings: () => void;
  closeSettings: () => void;
  setApiKey: (key: string) => void;
  setProvider: (provider: UIState['provider']) => void;

  // persistence
  save: () => Promise<void>;
  load: () => Promise<void>;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      chats: [],
      activeChatId: null,
      messages: [],
      ui: {
        selectedBlockId: null,
        activeVectorType: null,
        isGenerating: false,
        abortController: null,
        settingsOpen: false,
        apiKey: '',
        provider: 'mock',
      },

      createChat: (title = 'New work') => {
        const id = newId('chat');
        const now = Date.now();
        const initial: Block = newBlock(
          "Start typing here, or begin a conversation on the left. I'll help you shape this into something finished.",
          'paragraph',
        );
        const chat: Chat = {
          id,
          title,
          createdAt: now,
          updatedAt: now,
          version: 1,
          blocks: [initial],
          vectors: [],
          ops: [insertOp(initial)],
        };
        set((state) => ({
          chats: [chat, ...state.chats],
          activeChatId: id,
          messages: [],
        }));
        void get().save();
        return chat;
      },

      setActiveChat: (id) => {
        set({ activeChatId: id, messages: [] });
        if (id) {
          const chat = get().chats.find((c) => c.id === id);
          if (chat) {
            // reconstruct messages from ops (simple: just show blocks as context)
            set({ messages: [] });
          }
        }
      },

      deleteActiveChat: () => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        set({
          chats: chats.filter((c) => c.id !== activeChatId),
          activeChatId: chats.find((c) => c.id !== activeChatId)?.id ?? null,
          messages: [],
        });
        void deleteChatPersisted(activeChatId);
        void get().save();
      },

      renameChat: (id, title) => {
        set({
          chats: get().chats.map((c) =>
            c.id === id ? { ...c, title, updatedAt: Date.now() } : c,
          ),
        });
        void get().save();
      },

      applyOp: (op) => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId)!;
        const next = applyOps(chat, [op]);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      applyOps: (ops) => {
        const { activeChatId, chats } = get();
        if (!activeChatId || ops.length === 0) return;
        const chat = chats.find((c) => c.id === activeChatId)!;
        const next = applyOps(chat, ops);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      undo: () => {
        const { activeChatId, chats } = get();
        if (!activeChatId) return;
        const chat = chats.find((c) => c.id === activeChatId)!;
        const lastOps = chat.ops.slice(-1);
        if (lastOps.length === 0) return;
        const inverted = lastOps.map((op) => invertOp(op));
        const next = applyOps(chat, inverted);
        set({
          chats: chats.map((c) => (c.id === activeChatId ? next : c)),
        });
        void get().save();
      },

      redo: () => {
        // Simple redo: not implemented separately; ops are append-only.
        // Users can re-apply via conversation.
      },

      insertBlock: (text, type = 'paragraph', at) => {
        const op = insertOp(newBlock(text, type), at);
        get().applyOp(op);
      },

      replaceBlock: (blockId, text) => {
        get().applyOp(replaceOp(blockId, text));
      },

      deleteBlock: (blockId) => {
        get().applyOp(deleteOp(blockId));
      },

      moveBlock: (blockId, to) => {
        get().applyOp(moveOp(blockId, to));
      },

      attachVector: (type, targetBlockId, content, source) => {
        const vector = newVector(type, targetBlockId, content);
        if (source) vector.source = source;
        get().applyOp(setVectorOp(vector));
        // mark as active selection context
      },

      removeVector: (vectorId) => {
        get().applyOp(removeVectorOp(vectorId));
      },

      selectBlock: (blockId) => {
        set({ ui: { ...get().ui, selectedBlockId: blockId } });
      },

      addUserMessage: (content) => {
        const msg: Message = {
          id: newId('msg'),
          role: 'user',
          content,
          createdAt: Date.now(),
        };
        set((state) => ({ messages: [...state.messages, msg] }));
      },

      addAssistantMessage: (content, ops = []) => {
        const msg: Message = {
          id: newId('msg'),
          role: 'assistant',
          content,
          createdAt: Date.now(),
          ops,
        };
        set((state) => ({ messages: [...state.messages, msg] }));
        if (ops.length) {
          get().applyOps(ops);
        }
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

      setApiKey: (key) => {
        set((state) => ({ ui: { ...state.ui, apiKey: key } }));
      },

      setProvider: (provider) => {
        set((state) => ({ ui: { ...state.ui, provider } }));
      },

      save: async () => {
        const { activeChatId, chats } = get();
        if (activeChatId) {
          const chat = chats.find((c) => c.id === activeChatId);
          if (chat) await saveChat(chat);
        }
      },

      load: async () => {
        const ids = await listChats();
        if (ids.length === 0) {
          get().createChat();
          return;
        }
        const chat = await loadChat(ids[0]);
        if (chat) {
          set({ chats: [chat], activeChatId: chat.id, messages: [] });
        } else {
          get().createChat();
        }
      },
    }),
    {
      name: 'theta-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        chats: state.chats,
        activeChatId: state.activeChatId,
        ui: {
          apiKey: state.ui.apiKey,
          provider: state.ui.provider,
          settingsOpen: state.ui.settingsOpen,
        },
      }),
    },
  ),
);

// convenience selectors
export const useActiveChat = () =>
  useStore((state) => {
    const chat = state.chats.find((c) => c.id === state.activeChatId);
    return chat ?? null;
  });
export const useMessages = () => useStore((state) => state.messages);
export const useUI = () => useStore((state) => state.ui);
export const useChats = () => useStore((state) => state.chats);
export const useStoreActions = () =>
  useStore((state) => ({
    createChat: state.createChat,
    setActiveChat: state.setActiveChat,
    deleteActiveChat: state.deleteActiveChat,
    renameChat: state.renameChat,
    applyOp: state.applyOp,
    applyOps: state.applyOps,
    undo: state.undo,
    insertBlock: state.insertBlock,
    replaceBlock: state.replaceBlock,
    deleteBlock: state.deleteBlock,
    moveBlock: state.moveBlock,
    attachVector: state.attachVector,
    removeVector: state.removeVector,
    selectBlock: state.selectBlock,
    addUserMessage: state.addUserMessage,
    addAssistantMessage: state.addAssistantMessage,
    setGenerating: state.setGenerating,
    setAbortController: state.setAbortController,
    setActiveVectorType: state.setActiveVectorType,
    openSettings: state.openSettings,
    closeSettings: state.closeSettings,
    setApiKey: state.setApiKey,
    setProvider: state.setProvider,
    save: state.save,
    load: state.load,
  }));
