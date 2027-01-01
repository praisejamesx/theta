/** Public document addressing: c/<uuid>. */

export function docRef(uid?: string): string {
  return uid ? `c/${uid}` : 'c/—';
}

/** Short display form, e.g. c/b823a62c (full id in the tooltip / copied link). */
export function shortUid(uid?: string): string {
  const clean = (uid ?? '').replace(/-/g, '');
  return clean ? clean.slice(0, 8) : '—';
}

export function docHash(uid: string): string {
  return `#/c/${uid}`;
}

export function parseDocHash(hash: string): string | null {
  const m = /^#\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(
    hash,
  );
  return m ? m[1].toLowerCase() : null;
}
