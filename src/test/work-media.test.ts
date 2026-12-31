import { describe, expect, it } from "vitest";
import {
  artworkStorageKeys,
  chooseArtwork,
  formatAiringCountdown,
  mergeArtworkPreference,
  readArtworkPreference,
  stableArtworkIndex,
  verifiedArtwork,
  workMediaTitle,
  writeArtworkPreference,
  type ArtworkCandidate,
} from "@/lib/work-media";

const ids = { anilistId: 101, malId: 202 };
const artwork = (index: number, overrides: Partial<ArtworkCandidate> = {}): ArtworkCandidate => ({
  url: `https://cdn.myanimelist.net/images/anime/${index}.jpg`,
  source: "MyAnimeList",
  anilistId: null,
  malId: 202,
  ...overrides,
});

describe("work media display helpers", () => {
  it("prefers the verified romanized title and avoids duplicate English", () => {
    expect(workMediaTitle("Sousou no Frieren", "Frieren: Beyond Journey's End", "manual")).toEqual({
      primary: "Sousou no Frieren",
      secondary: "Frieren: Beyond Journey's End",
    });
    expect(workMediaTitle("  Frieren  ", "frieren", "manual")).toEqual({ primary: "Frieren", secondary: undefined });
  });

  it("uses the official English title only when no romanization exists", () => {
    expect(workMediaTitle(null, "Official English", "manual")).toEqual({ primary: "Official English", secondary: undefined });
    expect(workMediaTitle(null, null, "User title")).toEqual({ primary: "User title", secondary: undefined });
  });

  it("formats a compact Chile-facing countdown and clamps elapsed times", () => {
    const seconds = 6 * 86400 + 14 * 3600 + 46 * 60 + 26;
    expect(formatAiringCountdown(seconds, 0)).toBe("06d 14h 46m 26s");
    expect(formatAiringCountdown(100, 200_000)).toBe("00d 00h 00m 00s");
  });

  it("keeps only distinct HTTPS AniList or MAL images for the exact work, capped at ten", () => {
    const candidates = [
      artwork(1),
      artwork(1, { url: "https://cdn.myanimelist.net/images/anime/1.jpg#cover" }),
      ...Array.from({ length: 12 }, (_, i) => artwork(i + 2)),
      artwork(90, { url: "https://images.example.org/fanart.jpg" }),
      artwork(91, { url: "http://cdn.myanimelist.net/images/anime/91.jpg" }),
      artwork(92, { malId: 999 }),
      artwork(93, { anilistId: 999 }),
    ];
    const result = verifiedArtwork(ids, candidates);
    expect(result).toHaveLength(10);
    expect(new Set(result.map((item) => item.url)).size).toBe(10);
    expect(result.every((item) => item.url.startsWith("https://cdn.myanimelist.net/"))).toBe(true);
  });

  it("uses the exact favorite and otherwise rotates deterministically by day and session", () => {
    const candidates = Array.from({ length: 10 }, (_, i) => artwork(i + 1));
    const storageKey = artworkStorageKeys(ids)[0]!;
    const dayIndex = stableArtworkIndex(storageKey, "2026-12-27", "session-a", 10);
    expect(stableArtworkIndex(storageKey, "2026-12-27", "session-a", 10)).toBe(dayIndex);
    expect(chooseArtwork(ids, candidates, { favoriteUrl: null, rotateDaily: true }, "2026-12-27", "session-a"))
      .toBe(candidates[dayIndex]!.url);
    expect(chooseArtwork(ids, candidates, { favoriteUrl: candidates[4]!.url, rotateDaily: true }, "2026-12-27", "session-a"))
      .toBe(candidates[4]!.url);
    expect(chooseArtwork(ids, candidates, { favoriteUrl: null, rotateDaily: false }, "2026-12-27", "session-a"))
      .toBe(candidates[0]!.url);
  });

  it("shares local choices through the exact AniList and MAL ID aliases", async () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: async (key: string) => map.get(key) ?? null,
      setItem: async (key: string, value: string) => { map.set(key, value); },
    };
    const images = [artwork(1), artwork(2)];
    const keys = artworkStorageKeys(ids);
    expect(keys).toEqual(["anime-watch:work-art:v1:ani:101", "anime-watch:work-art:v1:mal:202"]);
    const saved = mergeArtworkPreference(ids, null, images);
    saved.favoriteUrl = images[1]!.url;
    await writeArtworkPreference(storage, ids, saved);
    const fromMalOnly = await readArtworkPreference(storage, { malId: 202 });
    expect(fromMalOnly?.favoriteUrl).toBe(images[1]!.url);
    expect(fromMalOnly?.images).toHaveLength(2);
  });
});
