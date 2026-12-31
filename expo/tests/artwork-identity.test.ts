import { describe, expect, test } from "bun:test";
import { poster, seasonMedia } from "../lib/artwork";
import type { LiveInfo, Series } from "../lib/types";

const part = (name: string, anilistId?: number, malId?: number) => ({
  name, episodes: 12, score: null, ...(anilistId ? { anilistId } : {}), ...(malId ? { malId } : {}),
});
function series(parts: ReturnType<typeof part>[]): Series {
  return {
    id: "sample-series", title: "Sample", kind: "simulcast", anilistId: 100, malId: 200,
    cover: "https://example.test/root.jpg", parts,
  } as unknown as Series;
}
function row(anilistId: number, malId: number | null, cover: string): LiveInfo {
  return { anilistId, malId, cover } as LiveInfo;
}

describe("season artwork identity", () => {
  test("does not reuse the root season poster for a later season without an exact ID", () => {
    const work = series([part("Season 1", 100, 200), part("Season 2")]);
    const live = { 100: row(100, 200, "https://example.test/season-1.jpg") };
    expect(seasonMedia(work, live, 1)).toBeUndefined();
    expect(poster(work, live, 13)).toBeNull();
  });

  test("uses a later season only when its AniList and MAL IDs do not conflict", () => {
    const work = series([part("Season 1", 100, 200), part("Season 2", 101, 201)]);
    const exact = row(101, 201, "https://example.test/season-2.jpg");
    expect(seasonMedia(work, { 100: row(100, 200, "https://example.test/season-1.jpg"), 101: exact }, 1)).toBe(exact);
    expect(poster(work, { 100: row(100, 200, "https://example.test/season-1.jpg"), 101: exact }, 13)).toBe(exact.cover);
    const conflict = row(101, 999, "https://example.test/wrong-adaptation.jpg");
    expect(seasonMedia(work, { 101: conflict }, 1)).toBeUndefined();
    expect(poster(work, { 101: conflict }, 13)).toBeNull();
  });

  test("keeps the root cover for a first season whose IDs match", () => {
    const work = series([part("Season 1", 100, 200)]);
    expect(poster(work, {}, 1)).toBe(work.cover);
  });
});
