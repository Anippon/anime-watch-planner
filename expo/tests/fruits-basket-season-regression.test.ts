import { describe, expect, test } from "bun:test";
import type { Series, Theme } from "../lib/types";
import { seasonStartDate } from "../lib/schedule";
import { filterSeasonTracks } from "../lib/season-music";
import { SEED_MOVIES } from "../../src/data/seed";

const series = {
  id: "fruits-basket", title: "Fruits Basket", kind: "finalizado", premiere: "2027-01-04", days: [0,1,2,3,4],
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
});
