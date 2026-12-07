import type { FeedItem } from "./types.js";

/**
 * Minimal parser for the Merchant Center RSS feed SFCC exports: flat <item>s whose g: tags hold
 * either CDATA or plain text. No nested elements inside a g: tag (shipping groups aren't used
 * by this feed), so a regex is enough and avoids an XML dependency.
 */

const ITEM_RE = /<item\b[^>]*>([\s\S]*?)<\/item>/g;
const TAG_RE = /<g:([\w-]+)\s*(?:\/>|>([\s\S]*?)<\/g:\1\s*>)/g;
const CDATA_RE = /^<!\[CDATA\[([\s\S]*?)\]\]>$/;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, name: string) => {
    if (name[0] === "#") {
      const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[name.toLowerCase()] ?? match;
  });
}

function tagValue(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  const cdata = CDATA_RE.exec(value);
  return (cdata ? cdata[1] : decodeEntities(value)).trim();
}

export function parseFeedItems(xml: string): FeedItem[] {
  return [...xml.matchAll(ITEM_RE)].map((item) => {
    const fields: Record<string, string[]> = {};
    for (const tag of item[1].matchAll(TAG_RE)) {
      (fields[tag[1]] ??= []).push(tagValue(tag[2]));
    }
    return { fields };
  });
}

/** <link> of the <channel> (the store's home), used to check each item's link. */
export function parseChannelLink(xml: string): string | undefined {
  const channel = /<channel\b[^>]*>([\s\S]*?)<item\b/.exec(xml)?.[1] ?? "";
  const link = /<link>([\s\S]*?)<\/link>/.exec(channel)?.[1];
  return link ? tagValue(link) || undefined : undefined;
}
