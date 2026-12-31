import { test, expect } from "bun:test";
import { scoreColor, writeRating, readRating, episodeRatingKey, removeRating, normalizeScore } from "../lib/ratings";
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


test("clearing a rating removes only the selected work, song, or episode", () => {
  let state = writeRating(base, "series", "demo", 8);
  state = writeRating(state, "song", "demo:op1", 7);
  state = writeRating(state, "episode", "demo:3", 9);
  state = writeRating(state, "episode", "demo:4", 8);

  const withoutSeries = removeRating(state, "series", "demo");
  const withoutSong = removeRating(withoutSeries, "song", "demo:op1");
  const withoutEpisode = removeRating(withoutSong, "episode", "demo:3");

  expect(withoutEpisode.ratings?.["series:demo:general"]).toBeUndefined();
  expect(withoutEpisode.ratings?.["song:demo:op1:general"]).toBeUndefined();
  expect(withoutEpisode.ratings?.[episodeRatingKey("demo", 3)]).toBeUndefined();
  expect(withoutEpisode.ratings?.[episodeRatingKey("demo", 4)]?.score).toBe(8);
});


test("rating scores preserve two decimal places", () => {
  const next = writeRating(base, "series", "decimal", 6.67);
  expect(readRating(next, "series", "decimal")).toBe(6.67);
  expect(normalizeScore(6.674)).toBe(6.67);
  expect(normalizeScore(10.01)).toBeNull();
});
