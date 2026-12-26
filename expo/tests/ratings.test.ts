import { test, expect } from "bun:test";
import { scoreColor, writeRating, readRating, episodeRatingKey } from "../lib/ratings";
import { DEFAULT_SETTINGS, type UserState } from "../lib/types";

const base: UserState = { version: 1, series: [], films: [], watched: {}, settings: DEFAULT_SETTINGS, lastSeasonCheck: null };

test("ratings persist independently and use the expected color scale", () => {
  const next = writeRating(base, "series", "demo", 8.5, "general");
  expect(readRating(next, "series", "demo")).toBe(8.5);
  expect(scoreColor(4)).toBe("#ef4444");
  expect(scoreColor(9.5)).toBe("#15803d");
});

test("episode ratings use stable work/episode keys", () => {
  const next = writeRating(base, "episode", "fruits-basket:13", 9);
  expect(next.ratings?.[episodeRatingKey("fruits-basket", 13)]?.score).toBe(9);
});
