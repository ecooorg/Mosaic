/** Unicode-safe text primitives for runtime data. These helpers do not impose a language or script allowlist. */

export function assertUnicodeText(value: unknown, field = 'text'): asserts value is string {
  if (typeof value !== 'string') {
    throw new TypeError(`${field} must be a string`);
  }
}

export function normalizeUnicodeText(value: string, field = 'text'): string {
  assertUnicodeText(value, field);
  return value.normalize('NFC');
}

/** Case-insensitive search key. The source/display value must remain unchanged. */
export function unicodeSearchKey(value: string): string {
  return normalizeUnicodeText(value).toLocaleLowerCase('und');
}

/** Optional accent-insensitive search key; never use this as a stored/display value. */
export function unicodeLooseSearchKey(value: string): string {
  return normalizeUnicodeText(value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('und');
}

/** Encode valid JavaScript text as UTF-8 without ASCII transliteration or character loss. */
export function encodeUtf8(value: string): Uint8Array {
  assertUnicodeText(value);
  return new TextEncoder().encode(value);
}

/** Decode UTF-8 strictly so malformed byte sequences fail instead of silently becoming U+FFFD. */
export function decodeUtf8(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('bytes must be a Uint8Array');
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
