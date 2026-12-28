// Brand metadata for external services; kept free of native asset imports.
const brands = [
  { name: "Crunchyroll", match: /crunchyroll/i, color: "#F47521", bg: "#653016", logo: "crunchyroll" },
  { name: "Netflix", match: /netflix/i, color: "#E50914", bg: "#64151C", logo: "netflix" },
  { name: "Prime Video", match: /prime video|primevideo|amazon/i, color: "#00A8E1", bg: "#12465E", logo: "primevideo" },
  { name: "Disney+", match: /disney/i, color: "#8394FF", bg: "#252E68", logo: "disneyplus" },
  { name: "HIDIVE", match: /hidive/i, color: "#00B8DF", bg: "#12465E", logo: "hidive" },
  { name: "HBO Max", match: /hbo|(^|\.)max\.com/i, color: "#A78BFA", bg: "#352A5C", logo: "hbomax" },
  { name: "Paramount+", match: /paramount/i, color: "#77BDF2", bg: "#1C3F63", logo: "paramountplus" },
  { name: "Apple TV+", match: /tv\.apple|apple tv/i, color: "#CCCCCC", bg: "#292930", logo: "appletv" },
  { name: "Universal+", match: /universal/i, color: "#84C6D7", bg: "#1F4650", logo: "universalplus" },
  { name: "YouTube Music", match: /music\.youtube|youtube music/i, color: "#FF4545", bg: "#581C24", logo: "youtubemusic" },
  { name: "YouTube", match: /youtube|youtu\.be/i, color: "#FF4545", bg: "#581C24", logo: "youtube" },
  { name: "Spotify", match: /spotify/i, color: "#1ED760", bg: "#16462E", logo: "spotify" },
  { name: "Apple Music", match: /music\.apple|apple music/i, color: "#FA526B", bg: "#602B40", logo: "applemusic" },
  { name: "AnimeThemes", match: /animethemes/i, color: "#A99BFF", bg: "#393052", logo: "animethemes" },
  { name: "Instagram", match: /instagram/i, color: "#E1306C", bg: "#562747", logo: "instagram" },
  { name: "X", match: /(^|\.)twitter\.com$|^(www\.)?x\.com$/i, color: "#CCCCCC", bg: "#292930", logo: "x" },
  { name: "TikTok", match: /tiktok/i, color: "#25F4EE", bg: "#16464B", logo: "tiktok" },
  { name: "MyAnimeList", match: /myanimelist/i, color: "#7399ED", bg: "#243B69", logo: "myanimelist" },
] as const;

const fallback = { name: "", color: "#B9A8D5", bg: "#30283B", logo: undefined };
const host = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};

/** An explicit service name is authoritative; otherwise identify by URL host. */
export function serviceBrand(service: string | undefined, url: string) {
  const match = service
    ? brands.find((brand) => brand.match.test(service))
    : brands.find((brand) => brand.match.test(host(url)));
  return match ?? fallback;
}
