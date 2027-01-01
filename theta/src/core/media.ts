/** Local image helpers: turn a pasted / dropped image file into a data URL,
 * downscaling very large photos so encrypted IndexedDB docs stay lean. */

export interface LoadedImage {
  src: string;
  alt: string;
  name: string;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('could not read file'));
    fr.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('could not decode image'));
    img.src = src;
  });
}

export async function fileToImage(file: File): Promise<LoadedImage> {
  const alt = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim();
  const raw = await readAsDataUrl(file);
  const isRaster = /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.type);
  if (!isRaster || raw.length < 420_000) {
    return { src: raw, alt, name: file.name };
  }
  try {
    const img = await loadImage(raw);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    if (scale >= 1 && raw.length < 1_200_000) return { src: raw, alt, name: file.name };
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { src: raw, alt, name: file.name };
    ctx.drawImage(img, 0, 0, w, h);
    let out = canvas.toDataURL('image/webp', 0.86);
    if (!out.startsWith('data:image/webp')) {
      out = canvas.toDataURL('image/jpeg', 0.86);
    }
    // Never make a small image bigger than it was.
    return { src: out.length < raw.length ? out : raw, alt, name: file.name };
  } catch {
    return { src: raw, alt, name: file.name };
  }
}

export function imageFilesFromClipboard(cd: DataTransfer | null): File[] {
  if (!cd) return [];
  const files: File[] = [];
  if (cd.files && cd.files.length) {
    for (const f of Array.from(cd.files)) {
      if (f.type.startsWith('image/')) files.push(f);
    }
  }
  if (!files.length && cd.items) {
    for (const item of Array.from(cd.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }
  return files;
}
