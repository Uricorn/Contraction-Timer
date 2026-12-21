/** Plain-text summary for sharing, and JSON backup helpers. */
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  formatDuration,
  sortByStart,
  windowStats,
  HOUR,
  type Contraction,
  type Data,
} from "./logic";

type Translate = (key: string, params?: Record<string, string | number>) => string;

export function summaryText(
  data: Data,
  now: number,
  t: Translate,
  locale: string,
  hour12?: boolean,
): string {
  const time = (ms: number) =>
    new Date(ms).toLocaleString(locale, { dateStyle: "short", timeStyle: "short", hour12 });
  const rows = sortByStart(data.contractions);
  const lines = [t("Contraction summary")];
  if (rows.length === 0) return `${lines[0]}\n${t("No contractions recorded yet")}`;
  const s = windowStats(data.contractions, now, HOUR, data.breaks);
  if (s.avgInterval !== null && s.avgDuration !== null) {
    lines.push(
      t("{count} contractions in the last hour, about {gap} apart, about {len} long.", {
        count: s.count,
        gap: formatDuration(s.avgInterval),
        len: formatDuration(s.avgDuration),
      }),
    );
  }
  if (data.watersBroke !== null) {
    lines.push(t("Waters broke at {time}", { time: time(data.watersBroke) }));
  }
  lines.push("");
  for (const c of rows.slice(-30)) {
    const parts = [time(c.start), c.end === null ? "…" : formatDuration(c.end - c.start)];
    if (c.note) parts.push(c.note);
    lines.push(parts.join(" · "));
  }
  return lines.join("\n");
}

/** Save a text file: share sheet inside the Android app (WebView ignores downloads), download elsewhere. */
export async function saveFile(name: string, type: string, content: string): Promise<void> {
  const file = new File([content], name, { type });
  if (Capacitor.isNativePlatform()) {
    try {
      const written = await Filesystem.writeFile({
        path: name,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: name, url: written.uri, dialogTitle: name });
    } catch (e) {
      // User dismissing the sheet is fine; any other failure must not be silent.
      const msg = String((e as { message?: string })?.message ?? e);
      if (!/cancel/i.test(msg)) alert(`Could not save ${name}: ${msg}`);
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function downloadJson(data: Data & { extras?: Record<string, unknown> }): Promise<void> {
  return saveFile("contractions-backup.json", "application/json", JSON.stringify(data, null, 2));
}

/*
 * A short code two phones trade over a message. It holds only contractions, never
 * anything about the device or the parent, and it is not encrypted: whoever reads
 * the message can read the log, so it belongs in a private message.
 */

export const CODE_HEAD = "CT1:";

/** Past this a link gets cut by some chat and mail apps, so the code is sent instead. */
export const LINK_LIMIT = 2000;

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const standard = text.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(standard + "=".repeat((4 - (standard.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/**
 * Pack finished contractions since `since` into one line of text, with a prefix the
 * paste box looks for. A contraction still running belongs to the phone holding it.
 */
export function encodeCode(data: Data, since = 0): string {
  const rows: (string | number)[][] = [];
  for (const c of sortByStart(data.contractions)) {
    if (c.end === null || c.start < since) continue;
    const row: (string | number)[] = [c.id, c.start, c.end];
    if (c.note) row.push(c.note);
    rows.push(row);
  }
  return CODE_HEAD + toBase64Url(new TextEncoder().encode(JSON.stringify(rows)));
}

/** Read a pasted code. Returns null when it is not one, or is damaged. */
export function decodeCode(raw: string): Contraction[] | null {
  const text = raw.replace(/\s+/g, "");
  const at = text.indexOf(CODE_HEAD);
  if (at < 0) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(text.slice(at + CODE_HEAD.length))));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const list: Contraction[] = [];
  for (const row of parsed) {
    if (!Array.isArray(row)) continue;
    const [id, start, end, note] = row as unknown[];
    if (!isId(id) || !num(start) || !num(end) || end < start) continue;
    const c: Contraction = { id, start, end };
    if (typeof note === "string" && note) c.note = note.slice(0, 200);
    list.push(c);
  }
  return list;
}

/**
 * A link that opens the app with the code after the #, so the code stays in the
 * message and never reaches a server. Null when it is longer than a chat app keeps.
 */
export function shareLink(code: string, base: string): string | null {
  const link = `${base.split("#")[0]}#import=${code}`;
  return link.length <= LINK_LIMIT ? link : null;
}

/** The code a link carries, or null when the link has none. */
export function codeFromHash(hash: string): string | null {
  const code = new URLSearchParams(hash.replace(/^#/, "")).get("import");
  return code ? code : null;
}

/** Add what the code carries and keep everything else; a contraction already here by id is skipped. */
export function mergeContractions(
  current: Contraction[],
  incoming: Contraction[],
): { list: Contraction[]; added: number } {
  const list = [...current];
  const seen = new Set(list.map((c) => c.id));
  let added = 0;
  for (const c of incoming) {
    if (seen.has(c.id)) continue;
    list.push(c);
    seen.add(c.id);
    added += 1;
  }
  return { list, added };
}
