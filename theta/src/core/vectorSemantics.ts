import type { VectorType } from './types';

/** Four distinct vector semantics for annotating text.
 *
 * Preference: "I like this" — appreciation, no constraint on revision
 * Constraint: "Do not change" — preserve wording/claim/role
 * Epistemic:  "I believe this" — truth commitment
 * Instruction: "Investigate" — open question, explore alternatives
 */
export const VECTOR_SEMANTICS: { key: string; label: string; type: VectorType; icon: string; colour: string; hint: string }[] = [
  { key: 'preference', label: 'preference', type: 'preserve', icon: '◆', colour: '#141413', hint: 'I like this — keep the spirit' },
  { key: 'constraint', label: 'constraint', type: 'preserve', icon: '▢', colour: '#c0453d', hint: 'Do not change this wording' },
  { key: 'epistemic', label: 'epistemic', type: 'thought', icon: '○', colour: '#4f4d47', hint: 'I believe this is true' },
  { key: 'instruction', label: 'instruction', type: 'question', icon: '?', colour: '#86837a', hint: 'Investigate this claim' },
];

export function semanticsFor(key: string) {
  return VECTOR_SEMANTICS.find((s) => s.key === key) ?? VECTOR_SEMANTICS[0];
}
