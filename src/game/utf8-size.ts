/** One UTF-16 code unit costs one to three bytes in UTF-8, including unpaired surrogates. */
export function exceedsUtf8Bytes(text: string, limit: number): boolean {
  if (text.length > limit) return true;
  if (text.length * 3 <= limit || !/[^\u0000-\u007f]/.test(text)) return false;
  return new TextEncoder().encode(text).byteLength > limit;
}
