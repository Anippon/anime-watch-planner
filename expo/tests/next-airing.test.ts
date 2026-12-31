import { describe, expect, test } from "bun:test";
import { nextConfirmedAiring } from "../lib/work-media";
describe("next confirmed airing", () => {
  test("selects earliest future episode even when unordered", () => {
    const schedule = [{at:300,episode:3},{at:100,episode:1},{at:200,episode:2}];
    expect(nextConfirmedAiring(schedule,150000)).toEqual({at:200,episode:2});
    expect(schedule[0]?.at).toBe(300);
  });
  test("does not invent dates for missing or expired schedules", () => {
    expect(nextConfirmedAiring(undefined,150000)).toBeUndefined();
    expect(nextConfirmedAiring([{at:100,episode:1},{at:NaN,episode:2}],150000)).toBeUndefined();
  });
});
