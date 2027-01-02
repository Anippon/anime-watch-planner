import { getCache, putCache } from "./cache-db";
import { requireNetwork } from "./network-policy";

export type AnimeFeedKind = "headlines" | "ann" | "crunchyroll" | "animecorner" | "animeanime" | "mantan" | "natalie";
export type LiveChartFeedItem = {
  id: string;
  source: "LiveChart" | "Anime News Network" | "Crunchyroll News" | "Anime Corner" | "Anime!Anime!" | "MANTANWEB" | "Comic Natalie" | "Google News";
  title: string;
  link: string;
  sourceLink: string | null;
  publishedAt: string | null;
  summary: string;
  image: string | null;
};
export type LiveChartFeedResult = {
  items: LiveChartFeedItem[];
  checkedAt: number;
  stale: boolean;
};
type CachedFeed = {
  items: LiveChartFeedItem[];
  fetchedAt: number;
  etag?: string;
  lastModified?: string;
};

const FEEDS: Record<AnimeFeedKind, { url: string; source: LiveChartFeedItem["source"] }> = {
  headlines: { url: "https://www.livechart.me/feeds/headlines", source: "LiveChart" },
  ann: { url: "https://www.animenewsnetwork.com/news/rss.xml?ann-edition=w", source: "Anime News Network" },
  crunchyroll: { url: "https://cr-news-api-service.prd.crunchyrollsvc.com/v1/en-US/rss", source: "Crunchyroll News" },
  animecorner: { url: "https://animecorner.me/feed/", source: "Anime Corner" },
  animeanime: { url: "https://animeanime.jp/rss/index.rdf", source: "Anime!Anime!" },
  mantan: { url: "https://mantan-web.jp/index.rss", source: "MANTANWEB" },
  natalie: { url: "https://natalie.mu/comic/feed/news", source: "Comic Natalie" },
};
const TTL = 4 * 60 * 60 * 1000;
const MAX_ITEMS = 40;
const MAX_XML_CHARS = 1_000_000;
const keyFor = (kind: AnimeFeedKind) => `anime-news:rss:v1:${kind}`;

function decodeEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, entity: string) => {
    const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
    if (entity[0] !== "#") return named[entity.toLowerCase()] ?? whole;
    const n = entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  });
}

function tagText(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}\\s*>`, "i").exec(block);
  if (!match) return "";
  return decodeEntities(match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

function tagAttribute(block: string, tag: string, attribute: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<${escaped}\\b[^>]*\\b${attribute}=["']([^"']+)["'][^>]*\\/?\\s*>`, "i").exec(block);
  return match ? decodeEntities(match[1]) : "";
}

function secureUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["livechart.me", "www.livechart.me", "u.livechart.me", "static.livechart.me", "animenewsnetwork.com", "www.animenewsnetwork.com", "cdn.animenewsnetwork.com", "cr-news-api-service.prd.crunchyrollsvc.com", "crunchyroll.com", "www.crunchyroll.com", "animecorner.me", "www.animecorner.me", "animeanime.jp", "www.animeanime.jp", "mantan-web.jp", "www.mantan-web.jp", "natalie.mu", "www.natalie.mu"].includes(url.hostname) ? url.toString() : null;
  } catch { return null; }
}

function httpsUrl(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : null; }
  catch { return null; }
}

function feedImageUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = ["livechart.me", "animenewsnetwork.com", "crunchyroll.com", "crunchyrollsvc.com", "animecorner.me", "ctfassets.net", "animeanime.jp", "mantan-web.jp", "natalie.mu", "mainichi.jp"];
    return url.protocol === "https:" && allowed.some(domain => host === domain || host.endsWith("." + domain)) ? url.toString() : null;
  } catch { return null; }
}

function imageFromBlock(block: string): string | null {
  const media = tagAttribute(block, "media:thumbnail", "url") || tagAttribute(block, "media:content", "url") || tagAttribute(block, "enclosure", "url");
  if (media) return feedImageUrl(media);
  const img = /<img\b[^>]*?\b(?:src|data-src)=["']([^"']+)["']/i.exec(block)?.[1];
  return img ? feedImageUrl(decodeEntities(img)) : null;
}

const ITEM_CACHE_PREFIX = "anime-news:item:v1:";
export async function cacheAnimeNewsItem(item: LiveChartFeedItem): Promise<string> {
  const key = item.source + ":" + item.id;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
  const id = hash.toString(16).padStart(8, "0");
  await putCache(ITEM_CACHE_PREFIX + id, item);
  return id;
}
export const readAnimeNewsItem = (id: string) => getCache<LiveChartFeedItem>(ITEM_CACHE_PREFIX + id);

export function parseAnimeNewsRss(xml: string, source: LiveChartFeedItem["source"]): LiveChartFeedItem[] {
  if (xml.length > MAX_XML_CHARS) throw new Error("El feed de noticias supera el tamaño esperado.");
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)].map(match => match[2]);
  const items: LiveChartFeedItem[] = [];
  for (const block of blocks.slice(0, MAX_ITEMS)) {
    const title = tagText(block, "title");
    const rawLink = tagText(block, "link") || tagAttribute(block, "link", "href");
    const guid = tagText(block, "guid") || tagText(block, "id");
    // Headlines put the LiveChart story in <guid> and the original X/YouTube
    // announcement in <link>. Keep both while opening the LiveChart story first.
    const canonical = secureUrl(guid) || secureUrl(rawLink);
    const link = canonical || httpsUrl(rawLink);
    if (!title || !link) continue;
    const sourceLink = rawLink && rawLink !== canonical ? httpsUrl(rawLink) : null;
    const publishedRaw = tagText(block, "pubDate") || tagText(block, "published") || tagText(block, "updated") || tagText(block, "dc:date");
    const published = publishedRaw ? new Date(publishedRaw) : null;
    const image = imageFromBlock(block);
    const summary = tagText(block, "description") || tagText(block, "summary") || tagText(block, "content");
    const id = guid || link;
    items.push({ title, link, sourceLink, id, source, publishedAt: published && Number.isFinite(published.getTime()) ? published.toISOString() : null, summary: summary.slice(0, 900), image });
  }
  return items;
}

/** Search a Japanese or English Google News RSS query for timely story leads. */
export async function searchAnimeNews(query: string, locale: "ja" | "en" = "ja"): Promise<LiveChartFeedItem[]> {
  const params = locale === "ja" ? "hl=ja&gl=JP&ceid=JP:ja" : "hl=en-US&gl=US&ceid=US:en";
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&" + params;
  await requireNetwork();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { headers: { Accept: "application/rss+xml,application/xml,text/xml" }, signal: controller.signal });
    if (!response.ok) throw new Error("Google News respondió " + response.status + ".");
    return parseAnimeNewsRss((await response.text()).slice(0, MAX_XML_CHARS), "Google News").slice(0, 8);
  } finally {
    clearTimeout(timer);
  }
}

export async function loadAnimeFeed(kind: AnimeFeedKind, force = false): Promise<LiveChartFeedResult> {
  const cacheKey = keyFor(kind);
  const cached = await getCache<CachedFeed>(cacheKey);
  const validCache = cached && Array.isArray(cached.items) && Number.isFinite(cached.fetchedAt) ? cached : undefined;
  if (validCache && !force && Date.now() - validCache.fetchedAt < TTL) return { items: validCache.items, checkedAt: validCache.fetchedAt, stale: false };
  try {
    await requireNetwork();
    const headers: Record<string, string> = { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" };
    if (validCache?.etag) headers["If-None-Match"] = validCache.etag;
    if (validCache?.lastModified) headers["If-Modified-Since"] = validCache.lastModified;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response: Response;
    try { response = await fetch(FEEDS[kind].url, { headers, signal: controller.signal }); }
    finally { clearTimeout(timeout); }
    const checkedAt = Date.now();
    if (response.status === 304 && validCache) {
      const renewed = { ...validCache, fetchedAt: checkedAt };
      await putCache(cacheKey, renewed);
      return { items: renewed.items, checkedAt, stale: false };
    }
    if (!response.ok) throw new Error(`${FEEDS[kind].source} respondió ${response.status}.`);
    const xml = await response.text();
    const items = parseAnimeNewsRss(xml, FEEDS[kind].source);
    if (!items.length) throw new Error(`${FEEDS[kind].source} no entregó elementos reconocibles en el feed.`);
    const next: CachedFeed = { items, fetchedAt: checkedAt, etag: response.headers.get("etag") ?? undefined, lastModified: response.headers.get("last-modified") ?? undefined };
    await putCache(cacheKey, next);
    return { items, checkedAt, stale: false };
  } catch (error) {
    if (validCache) return { items: validCache.items, checkedAt: validCache.fetchedAt, stale: true };
    throw error;
  }
}
