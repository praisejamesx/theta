export type BlockId = string;
export type VectorId = string;
export type ChatId = string;
export type Version = number;

export type BlockType = 'paragraph' | 'heading';

export interface Block {
  id: BlockId;
  type: BlockType;
  text: string;
  vectors: VectorId[];
  createdAt: number;
  updatedAt: number;
}

export type VectorType =
  | 'thought'
  | 'objection'
  | 'question'
  | 'alternative'
  | 'reference'
  | 'preserve';

export interface VectorSource {
  kind: 'url' | 'file';
  value: string;
  title?: string;
}

export interface Vector {
  id: VectorId;
  type: VectorType;
  targetBlockId: BlockId;
  content: string;
  source?: VectorSource;
  createdAt: number;
}

export interface Op {
  id: string;
  timestamp: number;
  kind:
    | 'insert'
    | 'replace'
    | 'delete'
    | 'move'
    | 'annotate'
    | 'preserve'
    | 'setVector'
    | 'removeVector';
  block?: Block;
  blockId?: BlockId;
  text?: string;
  at?: BlockId;
  to?: BlockId;
  vector?: Vector;
  vectorId?: VectorId;
}

export interface Chat {
  id: ChatId;
  title: string;
  createdAt: number;
  updatedAt: number;
  version: Version;
  blocks: Block[];
  vectors: Vector[];
  ops: Op[];
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  ops?: Op[]; // ops this message produced
}

export interface UIState {
  selectedBlockId: BlockId | null;
  activeVectorType: VectorType | null;
  isGenerating: boolean;
  abortController: AbortController | null;
  settingsOpen: boolean;
  apiKey: string;
  provider: 'mock' | 'openai' | 'anthropic';
}
