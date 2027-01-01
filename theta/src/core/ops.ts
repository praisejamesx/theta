import type {
  Block,
  Vector,
  Op,
  Chat,
  BlockId,
  VectorId,
  BlockType,
  VectorType,
} from './types';
import { parseEmbed, parseImage } from './markdown';

const now = () => Date.now();

export function newId(prefix: string): string {
  return `${prefix}_${now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/** RFC 4122 uuid v4 — public, stable document ids (works in browsers and webviews). */
export function newUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().toLowerCase();
    }
  } catch {
    /* fall through to manual generator */
  }
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(b);
  } else {
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function normalizeBlockType(type: string): BlockType {
  switch (type) {
    case 'paragraph':
    case 'h1':
    case 'h2':
    case 'h3':
    case 'quote':
    case 'code':
    case 'bullet':
    case 'numbered':
    case 'divider':
    case 'math':
    case 'chart':
    case 'image':
    case 'embed':
    case 'table':
      return type;
    case 'heading':
      return 'h2';
    default:
      return 'paragraph';
  }
}

export function newBlock(
  text: string,
  type: BlockType = 'paragraph',
  id?: BlockId,
): Block {
  return {
    id: id ?? newId('blk'),
    type,
    text,
    vectors: [],
    createdAt: now(),
    updatedAt: now(),
  };
}

export function newVector(
  type: VectorType,
  targetBlockId: BlockId,
  content: string,
  id?: VectorId,
  excerpt?: string,
): Vector {
  return {
    id: id ?? newId('vec'),
    type,
    targetBlockId,
    content,
    excerpt,
    createdAt: now(),
  };
}

export function insertOp(block: Block, at?: BlockId): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'insert',
    block,
    at,
  };
}

export function replaceOp(blockId: BlockId, text: string, blockType?: BlockType): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'replace',
    blockId,
    text,
    blockType,
  };
}

export function deleteOp(blockId: BlockId): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'delete',
    blockId,
  };
}

export function moveOp(blockId: BlockId, to: BlockId): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'move',
    blockId,
    to,
  };
}

export function annotateOp(blockId: BlockId, vector: Vector): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'annotate',
    blockId,
    vector,
  };
}

export function setVectorOp(vector: Vector): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'setVector',
    vector,
  };
}

export function removeVectorOp(vectorId: VectorId): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'removeVector',
    vectorId,
  };
}

export function preserveOp(blockId: BlockId): Op {
  return {
    id: newId('op'),
    timestamp: now(),
    kind: 'preserve',
    blockId,
  };
}

export function invertOp(op: Op): Op {
  switch (op.kind) {
    case 'insert':
      return deleteOp(op.block!.id);
    case 'replace':
      return {
        ...op,
        id: newId('op'),
        timestamp: now(),
        kind: 'replace',
        blockId: op.blockId,
        text: op.prevText ?? op.text,
        blockType: op.prevType ?? op.blockType,
      };
    case 'delete':
      return insertOp(op.block!);
    case 'move':
      return { ...op, id: newId('op'), timestamp: now(), kind: 'move', blockId: op.blockId, to: op.at };
    case 'annotate':
      return removeVectorOp(op.vector!.id);
    case 'setVector':
      return removeVectorOp(op.vector!.id);
    case 'removeVector':
      return setVectorOp(op.vector!);
    default:
      return op;
  }
}

export function applyOps(chat: Chat, ops: Op[]): Chat {
  let blocks = [...chat.blocks];
  let vectors = [...chat.vectors];

  for (const op of ops) {
    switch (op.kind) {
      case 'insert': {
        const b = op.block!;
        if (op.at) {
          const idx = blocks.findIndex((x) => x.id === op.at);
          const targetIdx = idx === -1 ? blocks.length : idx + 1;
          blocks.splice(targetIdx, 0, b);
        } else {
          blocks.push(b);
        }
        break;
      }
      case 'replace': {
        blocks = blocks.map((b) =>
          b.id === op.blockId
            ? {
                ...b,
                text: op.text !== undefined ? op.text : b.text,
                type: op.blockType ? op.blockType : b.type,
                updatedAt: now(),
              }
            : b,
        );
        break;
      }
      case 'delete': {
        blocks = blocks.filter((b) => b.id !== op.blockId);
        vectors = vectors.filter((v) => v.targetBlockId !== op.blockId);
        break;
      }
      case 'move': {
        const block = blocks.find((b) => b.id === op.blockId)!;
        if (!block) break;
        blocks = blocks.filter((b) => b.id !== op.blockId);
        if (op.to) {
          const idx = blocks.findIndex((b) => b.id === op.to);
          const targetIdx = idx === -1 ? blocks.length : idx;
          blocks.splice(targetIdx, 0, block);
        } else {
          blocks.push(block);
        }
        break;
      }
      case 'annotate': {
        const v = op.vector!;
        vectors.push(v);
        blocks = blocks.map((b) =>
          b.id === op.blockId
            ? { ...b, vectors: [...b.vectors, v.id] }
            : b,
        );
        break;
      }
      case 'setVector': {
        vectors = vectors.map((v) =>
          v.id === op.vector!.id ? op.vector! : v,
        );
        if (!vectors.some((v) => v.id === op.vector!.id)) {
          vectors.push(op.vector!);
        }
        blocks = blocks.map((b) =>
          b.id === op.vector!.targetBlockId && !b.vectors.includes(op.vector!.id)
            ? { ...b, vectors: [...b.vectors, op.vector!.id] }
            : b,
        );
        break;
      }
      case 'removeVector': {
        vectors = vectors.filter((v) => v.id !== op.vectorId);
        blocks = blocks.map((b) => ({
          ...b,
          vectors: b.vectors.filter((vid) => vid !== op.vectorId),
        }));
        break;
      }
    }
  }

  return {
    ...chat,
    blocks,
    vectors,
    ops: [...chat.ops, ...ops],
    version: chat.version + ops.length,
    updatedAt: now(),
  };
}

export function getBlockById(chat: Chat, id: BlockId): Block | undefined {
  return chat.blocks.find((b) => b.id === id);
}

export function getVectorsForBlock(chat: Chat, blockId: BlockId): Vector[] {
  const block = getBlockById(chat, blockId);
  if (!block) return [];
  return chat.vectors.filter((v) => block.vectors.includes(v.id));
}

export function getVectorById(chat: Chat, id: VectorId): Vector | undefined {
  return chat.vectors.find((v) => v.id === id);
}

export function blockToMarkdown(block: Block): string {
  const type = normalizeBlockType(block.type);
  const text = block.text ?? '';
  switch (type) {
    case 'h1':
      return `# ${text}`;
    case 'h2':
      return `## ${text}`;
    case 'h3':
      return `### ${text}`;
    case 'quote':
      return `> ${text}`;
    case 'code':
      return '```\n' + text + '\n```';
    case 'bullet':
      return `- ${text}`;
    case 'numbered':
      return `1. ${text}`;
    case 'divider':
      return '---';
    case 'math':
      return `$$\n${text}\n$$`;
    case 'chart':
      return '```chart\n' + text + '\n```';
    case 'image': {
      const img = parseImage(text);
      const alt = img.alt.replace(/[[\]]/g, '');
      const cap = img.caption.replace(/["\r\n]+/g, "'").trim();
      return `![${alt}](${img.src}${cap ? ` "${cap}"` : ''})`;
    }
    case 'embed': {
      const e = parseEmbed(text);
      return e.title ? `[${e.title}](${e.url})` : e.url;
    }
    case 'table':
      return text;
    default:
      return text;
  }
}

export function blocksToMarkdown(chat: Chat): string {
  const title = chat.title && chat.title !== 'untitled' ? `# ${chat.title}\n\n` : '';
  return title + chat.blocks.map(blockToMarkdown).join('\n\n');
}
