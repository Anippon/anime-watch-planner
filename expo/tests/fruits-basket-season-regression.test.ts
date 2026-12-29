import { describe, expect, test } from "bun:test";
import { seasonStartDate, seasons } from "../lib/artwork";
import { SEED_MOVIES, SEED_SERIES } from "../../src/data/seed";
import { displayTracks } from "../lib/credits";

describe("Fruits Basket viewing sequence", () => {
  const series = structuredClone(SEED_SERIES.find(item => item.id === "fruits-basket")!);
  test("starts each season after the previous 25 weekday episodes", () => {
    expect(seasonStartDate(series, 0)).toBe("2027-01-04");
    expect(seasonStartDate(series, 1)).toBe("2027-02-08");
    expect(seasonStartDate(series, 2)).toBe("2027-03-15");
    expect(seasons(series).map(part => part.episodes)).toEqual([25, 25, 13]);
  });
  test("schedules the Prelude film after the final season on April 2", () => {
    const movie = SEED_MOVIES.find(item => /Fruits Basket -prelude-/i.test(item.title));
    expect(movie?.date).toBe("02/04/2027");
  });
  test("keeps local song credits attached to their own season", () => {
    const all = displayTracks(series, []);
    expect(all.filter(track => track.season === "1st Season").map(track => track.title)).toEqual(["Again", "Lucky Ending", "Chime", "One Step Closer"]);
    expect(all.filter(track => track.season === "2nd Season").map(track => track.title)).toEqual(["Prism", "ad meliora", "HOME", "Eden"]);
    expect(all.filter(track => track.season === "The Final").map(track => track.title)).toEqual(["Pleasure", "Haru Urara"]);
    expect(all.filter(track => track.season === "-prelude-").map(track => track.title)).toEqual(["Niji to Kite"]);
  });
});
