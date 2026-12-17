/** The structured document model: validation, cleaning and file names. No Node-only imports. */
export type DocBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] };

export interface DocumentSpec { title: string; /** English file name without extension (letters, digits, dashes). */ fileName?: string; blocks: DocBlock[] }

const LIMITS = {
  title: 200, heading: 300, paragraph: 6000, item: 1500, cell: 600,
  blocks: 150, items: 60, cols: 12, rows: 200, totalChars: 120000,
};

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g;

const str = (v: unknown, max: number, clean: (s: string) => string): string =>
  clean(String(v ?? '').replace(CONTROL, '')).slice(0, max).trim();

/**
 * Turns whatever the model (or a client) sent into a safe DocumentSpec, or null if nothing usable is left.
 * Idempotent: sanitizing an already clean document returns the same document.
 */
export function sanitizeDocument(raw: unknown, clean: (s: string) => string = (s) => s, bulk = false): DocumentSpec | null {
  // bulk: whole-library export (every dialogue is a chapter); higher block and size ceilings.
  const lim = bulk ? { ...LIMITS, blocks: 5000, totalChars: 2_000_000 } : LIMITS;
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, LIMITS.title, clean).replace(/\s*\n+\s*/g, ' ');
  const src = Array.isArray(r.blocks) ? r.blocks : [];
  const blocks: DocBlock[] = [];
  let total = title.length;
  const room = (n: number) => { total += n; return total <= lim.totalChars; };

  const list = (v: unknown): string[] =>
    (Array.isArray(v) ? v : []).slice(0, LIMITS.items).map((x) => str(x, LIMITS.item, clean)).filter(Boolean);

  for (const b of src.slice(0, lim.blocks)) {
    if (!b || typeof b !== 'object') continue;
    const o = b as Record<string, unknown>;
    const type = String(o.type || '').toLowerCase();
    if (type === 'heading') {
      const text = str(o.text, LIMITS.heading, clean).replace(/\s*\n+\s*/g, ' ');
      if (text && room(text.length)) blocks.push({ type: 'heading', text });
    } else if (type === 'paragraph' || type === 'text') {
      const text = str(o.text, LIMITS.paragraph, clean);
      if (text && room(text.length)) blocks.push({ type: 'paragraph', text });
    } else if (type === 'bullets' || type === 'numbered') {
      const items = list(o.items);
      if (items.length && room(items.join('').length)) blocks.push({ type, items } as DocBlock);
    } else if (type === 'table') {
      const headers = (Array.isArray(o.headers) ? o.headers : []).slice(0, LIMITS.cols).map((h) => str(h, LIMITS.cell, clean));
      if (!headers.length || headers.every((h) => !h)) continue;
      const rows = (Array.isArray(o.rows) ? o.rows : []).slice(0, LIMITS.rows)
        .map((row) => headers.map((_, c) => str(Array.isArray(row) ? row[c] : '', LIMITS.cell, clean)))
        .filter((row) => row.some(Boolean));
      if (room(headers.join('').length + rows.flat().join('').length)) blocks.push({ type: 'table', headers, rows });
    }
  }
  if (!blocks.length) return null;
  const fileName = fileSlug(r.fileName);
  return { title: title || 'Document', ...(fileName ? { fileName } : {}), blocks };
}

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y',
  ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g',
};

/** Lower-case ASCII slug: Cyrillic is transliterated, accents are dropped, everything else becomes a dash. */
export function fileSlug(raw: unknown): string {
  const s = String(raw ?? '').toLowerCase()
    .replace(/[\u0400-\u04ff]/g, (ch) => TRANSLIT[ch] ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s.slice(0, 60).replace(/-+$/, '');
}

/** File names are always English letters, digits and dashes: the agent's suggested name, else the title transliterated. */
export function documentFileName(spec: { title?: string; fileName?: string } | string, ext: 'docx' | 'pdf'): string {
  const title = typeof spec === 'string' ? spec : spec.title;
  const given = typeof spec === 'string' ? '' : spec.fileName;
  return `${fileSlug(given) || fileSlug(title) || 'document'}.${ext}`;
}
