import { isPeerMode } from "../game/match-pacing";
import type { Mode } from "../game/engine";
export interface PeerSignal {
  version: 1;
  type: "offer" | "answer";
  id: string;
  mode: Mode;
  sdp: string;
}
const PREFIX = "CR1.";
export function encodeSignal(signal: PeerSignal) {
  return (
    PREFIX +
    btoa(JSON.stringify(signal))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")
  );
}
export function decodeSignal(input: string): PeerSignal {
  let value = input.trim();
  if (value.startsWith("http://") || value.startsWith("https://"))
    value =
      new URLSearchParams(new URL(value).hash.slice(1)).get("battle") ?? "";
  if (!value.startsWith(PREFIX) || value.length > 24000)
    throw new Error("Paste the complete battle invite or reply.");
  try {
    const s = JSON.parse(
      atob(value.slice(PREFIX.length).replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (
      s.version !== 1 ||
      !["offer", "answer"].includes(s.type) ||
      !/^[a-f0-9]{24}$/.test(s.id) ||
      !isPeerMode(s.mode) ||
      typeof s.sdp !== "string" ||
      s.sdp.length > 16000 ||
      !s.sdp.startsWith("v=0\r\n") ||
      !s.sdp.includes("m=application ")
    )
      throw new Error();
    return s;
  } catch {
    throw new Error(
      "This code is incomplete or from another game version. Ask for a new one.",
    );
  }
}
export function signalLink(signal: string) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = new URLSearchParams({ battle: signal }).toString();
  return url.href;
}

const CHUNK_CHARS = 12000;
const CHUNK_BYTES = 16384;
const CHUNK_TEXT_BYTES = CHUNK_BYTES - 100;
const MAX_CHUNKS = 84;

/** Ordered chunks stay within the smaller data-channel message limit in UTF-8. */
export function peerChunks(value: unknown, id: number) {
  const json = JSON.stringify(value);
  if (json.length > 1_000_000) throw new Error("Battle update is too large");
  if (json.length * 3 + 2 <= CHUNK_TEXT_BYTES)
    return [JSON.stringify({ id, index: 0, total: 1, text: json })];
  const texts: string[] = [];
  let encoder: TextEncoder | undefined;
  for (let start = 0; start < json.length; ) {
    let end = Math.min(start + CHUNK_CHARS, json.length);
    if (end < json.length && isSurrogatePair(json, end)) end--;
    // At most three UTF-8 bytes per UTF-16 code unit, including JSON escaping.
    if ((end - start) * 3 + 2 > CHUNK_TEXT_BYTES) {
      encoder ??= new TextEncoder();
      const bytes = (stop: number) =>
        encoder!.encode(JSON.stringify(json.slice(start, stop))).length;
      if (bytes(end) > CHUNK_TEXT_BYTES) {
        let low = start + 1,
          high = end;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (bytes(middle) <= CHUNK_TEXT_BYTES) low = middle;
          else high = middle - 1;
        }
        end = low;
        if (isSurrogatePair(json, end)) end--;
      }
    }
    texts.push(json.slice(start, end));
    if (texts.length > MAX_CHUNKS)
      throw new Error("Battle update is too large for the data channel");
    start = end;
  }
  const total = texts.length;
  return texts.map((text, index) =>
    JSON.stringify({
      id,
      index,
      total,
      text,
    }),
  );
}

function isSurrogatePair(text: string, index: number) {
  const previous = text.charCodeAt(index - 1);
  const next = text.charCodeAt(index);
  return (
    previous >= 0xd800 &&
    previous <= 0xdbff &&
    next >= 0xdc00 &&
    next <= 0xdfff
  );
}

export class PeerAssembler {
  private id = -1;
  private parts: string[] = [];
  private total = 0;
  private size = 0;
  receive(raw: unknown): unknown {
    if (typeof raw !== "string" || raw.length > 80000)
      throw new Error("Invalid battle update");
    const p = JSON.parse(raw);
    if (
      !Number.isSafeInteger(p.id) ||
      !Number.isInteger(p.index) ||
      !Number.isInteger(p.total) ||
      p.total < 1 ||
      p.total > MAX_CHUNKS ||
      typeof p.text !== "string" ||
      p.text.length > CHUNK_CHARS
    )
      throw new Error("Invalid battle update");
    if (p.index === 0) {
      this.id = p.id;
      this.parts = [];
      this.total = p.total;
      this.size = 0;
    }
    if (
      p.id !== this.id ||
      p.total !== this.total ||
      p.index !== this.parts.length
    )
      throw new Error("Incomplete battle update");
    this.size += p.text.length;
    if (this.size > 1_000_000) throw new Error("Battle update is too large");
    this.parts.push(p.text);
    if (this.parts.length !== this.total) return undefined;
    const value = JSON.parse(this.parts.join(""));
    this.parts = [];
    this.id = -1;
    return value;
  }
}
