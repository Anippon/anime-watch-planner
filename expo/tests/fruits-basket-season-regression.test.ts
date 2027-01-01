import { describe, expect, test } from "bun:test";
import type { Series, Theme, UserState } from "../lib/types";
import { dayPlan, FILM_LABEL, fridayType, manualPremiereWaitItems, seasonStartDate, type LiveCtx } from "../lib/schedule";
import { filterSeasonTracks } from "../lib/season-music";
import { changeSlot, manualReplacement, replacement } from "../lib/replacement";
import { SEED_MOVIES } from "../../src/data/seed";

const series = {
  id: "fruits-basket", title: "Fruits Basket", kind: "finalizado", status: "plan", premiere: "2027-01-04", days: [0,1,2,3,4],
  anilistId: null, malId: null, platform: "Crunchyroll", hype: 0, totalEpisodes: 63,
  parts: [{name:"T1",episodes:25,score:8.2},{name:"T2",episodes:25,score:8.52},{name:"Final",episodes:13,score:8.93}],
} as unknown as Series;
const tracks: Theme[] = [
  {kind:"OP 1",title:"Again",artist:"Beverly",season:"1st Season",tvUrl:null,fullUrl:null},
  {kind:"ED 1",title:"Lucky Ending",artist:"Vickeblanka",season:"1st Season",tvUrl:null,fullUrl:null},
  {kind:"OP 1",title:"Prism",artist:"AmPm feat. Miyuna",season:"2nd Season",tvUrl:null,fullUrl:null},
  {kind:"ED 1",title:"ad meliora",artist:"THE CHARM PARK",season:"2nd Season",tvUrl:null,fullUrl:null},
  {kind:"OP",title:"Pleasure",artist:"WARPs UP",season:"The Final",tvUrl:null,fullUrl:null},
  {kind:"ED",title:"Haru Urara",artist:"GENIC",season:"The Final",tvUrl:null,fullUrl:null},
  {kind:"Tema",title:"Niji to Kite",artist:"ohashiTrio",season:"-prelude-",tvUrl:null,fullUrl:null},
  {kind:"OP 1",title:"Current season fetched OP",artist:"Artist",season:null,tvUrl:null,fullUrl:null},
];
const calendarCtx: LiveCtx = { live: {}, mal: {} };
const calendarState = {
  version: 1,
  series: [series],
  films: [],
  watched: {},
  settings: { weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 0 },
  lastSeasonCheck: null,
} as UserState;

describe("Fruits Basket viewing sequence", () => {
  test("starts each season after the previous weekday episodes", () => {
    expect(seasonStartDate(series, 0)).toBe("2027-01-04");
    expect(seasonStartDate(series, 1)).toBe("2027-02-08");
    expect(seasonStartDate(series, 2)).toBe("2027-03-15");
  });
  test("schedules the Prelude film after the final season on April 2", () => {
    const movie = SEED_MOVIES.find(item => /Fruits Basket -prelude-/i.test(item.title));
    expect(movie?.date).toBe("02/04/2027");
  });
  test("shows only local songs for the selected season plus its fetched songs", () => {
    expect(filterSeasonTracks(tracks, 0).map(track => track.title)).toEqual(["Again","Lucky Ending","Current season fetched OP"]);
    expect(filterSeasonTracks(tracks, 1).map(track => track.title)).toEqual(["Prism","ad meliora","Current season fetched OP"]);
    expect(filterSeasonTracks(tracks, 2).map(track => track.title)).toEqual(["Pleasure","Haru Urara","Current season fetched OP"]);
  });
  test("does not show Fruits Basket before January 4 and places episode 5 on January 8", () => {
    expect(dayPlan(calendarState, "2026-12-31", calendarCtx).groups.flatMap(group => group.items)).toHaveLength(0);
    expect(dayPlan(calendarState, "2027-01-01", calendarCtx).groups.flatMap(group => group.items)).toHaveLength(0);
    expect(dayPlan(calendarState, "2027-01-08", calendarCtx).groups.flatMap(group => group.items).map(item => item.info.ep)).toEqual([5]);
  });
  test("shows pre-premiere notes only for manually selected replacements", () => {
    expect(manualPremiereWaitItems([series], "2026-12-31", calendarCtx)).toHaveLength(0);
    const selected = { ...series, manualReplacementWait: true };
    expect(manualPremiereWaitItems([selected], "2026-12-31", calendarCtx).map(item => item.premiere)).toEqual(["2027-01-04"]);
    expect(manualPremiereWaitItems([selected], "2027-01-04", calendarCtx)).toHaveLength(0);
  });
  test("persists the wait note only for a future manual replacement", () => {
    const out = { ...series, id: "current", kind: "simulcast", premiere: "2026-12-28", status: "plan" } as unknown as Series;
    const bank = { ...series, id: "picked", premiere: "2027-02-07", status: "banca", days: [] } as unknown as Series;
    const state = { ...calendarState, series: [out, bank] };
    const manual = manualReplacement(state, out, calendarCtx, "2026-12-31", "picked");
    const auto = replacement(state, out, calendarCtx, "2026-12-31");
    expect(manual?.waiting).toBe(true);
    expect(changeSlot(out, manual, null).apply(state).series.find(item => item.id === "picked")?.manualReplacementWait).toBe(true);
    expect(changeSlot(out, auto, null).apply(state).series.find(item => item.id === "picked")?.manualReplacementWait).toBe(false);
  });
  test("rotates Friday slots between anime movie and OVA while keeping live labels available", () => {
    expect(["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-22"].map(fridayType)).toEqual(["ova", "anime", "ova", "anime"]);
    expect(FILM_LABEL.live).toBe("Película live action");
  });
});
