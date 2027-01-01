import type { ProviderConfig } from './providers';

export type BlockId = string;
export type VectorId = string;
export type ChatId = string;
export type Version = number;

export type BlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote'
  | 'code'
  | 'bullet'
  | 'numbered'
  | 'divider'
  | 'math'
  | 'chart'
  | 'image'
  | 'embed'
  | 'table';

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
  excerpt?: string;
  source?: VectorSource;
  createdAt: number;
}

/** A user-locked span of text inside a block. Locked spans get a preserve
 * vector and the model is instructed not to revise them. */
export interface LockedSpan {
  id: string;
  blockId: BlockId;
  start: number;
  end: number;
  text: string;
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
  blockType?: BlockType;
  /** previous content of a replaced block, used to undo accurately */
  prevText?: string;
  prevType?: BlockType;
  /** ops created by one user action (e.g. a markdown paste) share a batch */
  batch?: string;
  at?: BlockId;
  to?: BlockId;
  vector?: Vector;
  vectorId?: VectorId;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  ops?: Op[]; // ops this message produced
  /** streamed reasoning / thinking text, shown separately from the reply */
  thinking?: string;
  /** how long the model spent thinking, in ms */
  thinkingMs?: number;
}

export interface Chat {
  id: ChatId;
  /** stable public document id (uuid v4), used for links like c/<uuid> */
  uid: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  version: Version;
  /** set while the document sits in the trash; cleared on restore */
  trashedAt?: number;
  blocks: Block[];
  vectors: Vector[];
  ops: Op[];
  messages?: Message[];
}

export interface UIState {
  selectedBlockId: BlockId | null;
  activeVectorType: VectorType | null;
  isGenerating: boolean;
  abortController: AbortController | null;
  settingsOpen: boolean;
  /** active provider id from the catalog in providers.ts */
  provider: string;
  /** per-provider configuration (api key, base url, model); keys live in memory + the encrypted vault only */
  providers: Record<string, ProviderConfig>;
  /** transient: plaintext keys from pre-vault storage waiting to be sealed */
  legacyKeys?: Record<string, string>;
  /** cockpit / vector-steering state */
  steeringWeights: Record<VectorType, number>;
  /** text spans the user has locked — the model must not revise them */
  lockedSpans: LockedSpan[];
  /** per-block attention / predictive strength, 0..1 */
  attentionScores: Record<string, number>;
  /** scrubber position through the document, 0..1 */
  generationPosition: number;
  /** cockpit panel visible */
  cockpitOpen: boolean;
}
