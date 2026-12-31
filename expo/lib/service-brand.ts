// Brand metadata for external services; kept free of native asset imports.
// The existing source artwork is retained. Tint only the verified monochrome
// marks; the five official full-color assets must be rendered unchanged.
export type LogoAppearance = { tile: string; tint?: string; wide?: boolean; original?: boolean };
export const SERVICE_LINK_RADIUS = 14;
export const SERVICE_LOGO_APPEARANCE: Readonly<Record<string, LogoAppearance>> = {
  applemusic: { tile: "#FFFFFF", tint: "#FA2D48" },
  bilibili: { tile: "#00A1D6", tint: "#FFFFFF" },
  appletv: { tile: "#101010", tint: "#FFFFFF", wide: true },
  animethemes: { tile: "#17151D", original: true },
  crunchyroll: { tile: "#FF5B00", tint: "#FFFFFF" },
  disneyplus: { tile: "#061A2B", original: true },
  hbomax: { tile: "#101014", tint: "#FFFFFF", wide: true },
  hidive: { tile: "#111922", original: true },
  instagram: { tile: "#C13584", tint: "#FFFFFF" },
  iqiyi: { tile: "#0EBB6A", original: true },
  myanimelist: { tile: "#2E51A2", tint: "#FFFFFF", wide: true },
  netflix: { tile: "#141414", tint: "#E50914" },
  paramountplus: { tile: "#0064FF", tint: "#FFFFFF" },
  primevideo: { tile: "#0F171E", original: true, wide: true },
  spotify: { tile: "#191414", tint: "#1ED760" },
  tiktok: { tile: "#010101", tint: "#FFFFFF" },
  universalplus: { tile: "#151515", original: true },
  x: { tile: "#000000", tint: "#FFFFFF" },
  youtube: { tile: "#FFFFFF", tint: "#FF0000" },
  youtubemusic: { tile: "#FFFFFF", tint: "#FF0000" },
};

/** A dark brand-colored gradient keeps the label legible on both ends. */
export function serviceGradient(color: string): [string, string] {
  const channel = (offset: number) => Math.round(parseInt(color.slice(offset, offset + 2), 16) * 0.78).toString(16).padStart(2, "0");
  return [color, "#" + channel(1) + channel(3) + channel(5)];
}

export function logoAppearance(logo: string | undefined): LogoAppearance | undefined {
  return logo ? SERVICE_LOGO_APPEARANCE[logo] : undefined;
}

const brands = [
  { name: "Crunchyroll", match: /crunchyroll/i, color: "#F47521", bg: "#9A3D0C", logo: "crunchyroll" },
  { name: "Bilibili", match: /bilibili/i, color: "#00A1D6", bg: "#16445A", logo: "bilibili" },
  { name: "iQIYI", match: /iqiyi|iq\.com|\biq\b/i, color: "#0EBB6A", bg: "#134C39", logo: "iqiyi" },
  { name: "Netflix", match: /netflix/i, color: "#E50914", bg: "#64151C", logo: "netflix" },
  { name: "Prime Video", match: /prime video|primevideo|amazon/i, color: "#00A8E1", bg: "#12465E", logo: "primevideo" },
  { name: "Disney+", match: /disney/i, color: "#8394FF", bg: "#252E68", logo: "disneyplus" },
  { name: "HIDIVE", match: /hidive/i, color: "#00B8DF", bg: "#12465E", logo: "hidive" },
  { name: "HBO Max", match: /hbo|^max$/i, color: "#A78BFA", bg: "#352A5C", logo: "hbomax" },
  { name: "Paramount+", match: /paramount/i, color: "#77BDF2", bg: "#1C3F63", logo: "paramountplus" },
  { name: "Apple TV+", match: /tv\.apple|apple tv/i, color: "#CCCCCC", bg: "#292930", logo: "appletv" },
  { name: "Universal+", match: /universal/i, color: "#84C6D7", bg: "#1F4650", logo: "universalplus" },
  { name: "YouTube Music", match: /music\.youtube|youtube music/i, color: "#FF4545", bg: "#581C24", logo: "youtubemusic" },
  { name: "YouTube", match: /youtube|youtu\.be/i, color: "#FF4545", bg: "#581C24", logo: "youtube" },
  { name: "Spotify", match: /spotify/i, color: "#1ED760", bg: "#16462E", logo: "spotify" },
  { name: "Apple Music", match: /music\.apple|apple music/i, color: "#FA526B", bg: "#602B40", logo: "applemusic" },
  { name: "AnimeThemes", match: /animethemes/i, color: "#A99BFF", bg: "#393052", logo: "animethemes" },
  { name: "Instagram", match: /instagram/i, color: "#E1306C", bg: "#562747", logo: "instagram" },
  { name: "X", match: /^(x(?:\s*\(twitter\))?|twitter(?:\s*\(x\))?)$/i, color: "#CCCCCC", bg: "#292930", logo: "x" },
  { name: "TikTok", match: /tiktok/i, color: "#25F4EE", bg: "#16464B", logo: "tiktok" },
  { name: "MyAnimeList", match: /myanimelist/i, color: "#7399ED", bg: "#243B69", logo: "myanimelist" },
] as const;

const domains: Readonly<Record<string, readonly string[]>> = {
  crunchyroll: ["crunchyroll.com"], bilibili: ["bilibili.com","bilibili.tv"], iqiyi: ["iq.com","iqiyi.com"], netflix: ["netflix.com"],
  primevideo: ["primevideo.com", "video.amazon.com"], disneyplus: ["disneyplus.com"],
  hidive: ["hidive.com"], hbomax: ["hbomax.com", "max.com"],
  paramountplus: ["paramountplus.com"], appletv: ["tv.apple.com"],
  universalplus: ["universalplus.com"], youtubemusic: ["music.youtube.com"],
  youtube: ["youtube.com", "youtu.be"], spotify: ["spotify.com"],
  applemusic: ["music.apple.com"], animethemes: ["animethemes.moe"],
  instagram: ["instagram.com"], x: ["x.com", "twitter.com"], tiktok: ["tiktok.com"],
  myanimelist: ["myanimelist.net"],
};

const fallback = { name: "", color: "#B9A8D5", bg: "#30283B", logo: undefined };
const host = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
};

/** An explicit service name is authoritative; otherwise identify by URL host. */
export function serviceBrand(service: string | undefined, url: string) {
  const hostname = host(url);
  const match = service
    ? brands.find((brand) => brand.match.test(service.trim()))
    : brands.find((brand) => domains[brand.logo]?.some(domain => hostname === domain || hostname.endsWith("." + domain)));
  if (match) return match;
  const readable = service?.trim() || hostname.split(".")[0] || "Streaming";
  const palette = [["#8B7CC7", "#393052"], ["#4D9AA8", "#1F4650"], ["#C17A45", "#59351F"], ["#6688B8", "#293B59"], ["#A45D8C", "#512C45"]];
  const index = Array.from(readable).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % palette.length;
  const colors = palette[index] ?? palette[0]!;
  return { name: readable, color: colors[0], bg: colors[1], logo: undefined };
}

/** Collapse aliases that resolve to the same known service logo (for example, Prime Video and Amazon Prime Video). */
export function uniqueServiceSites(sites: readonly string[]): string[] {
  const seen = new Set<string>();
  return sites.filter((site) => {
    const value = site.trim();
    if (!value) return false;
    const brand = serviceBrand(value, "");
    const key = brand.logo ? "logo:" + brand.logo : "name:" + value.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
