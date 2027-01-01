import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { blankSeries } from "../lib/season";
import { streamLinks } from "../lib/schedule";

test("Dragon Ball Super: Beerus shows its five Chile services in preference order", () => {
  const series = blankSeries("Dragon Ball Super: Beerus", "simulcast");
  series.id = "dragon-ball-super-beerus";
  series.platform = "Crunchyroll";
  series.territorialLicenseEvidence = [
    { service: "Crunchyroll", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.crunchyroll.com/series/G8DHV7W21/dragon-ball-super", checkedAt: "2026-12-31" },
    { service: "Netflix", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.netflix.com/title/80156769", checkedAt: "2026-12-31" },
    { service: "Amazon Prime Video", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.primevideo.com/", checkedAt: "2026-12-31" },
    { service: "HBO Max", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.max.com/", checkedAt: "2026-12-31" },
    { service: "Disney+", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.disneyplus.com/es-cl/browse/entity/cbfdd45c-2b4c-43e9-821f-92928c4b2af1", checkedAt: "2026-12-31" },
  ];
  const providers = streamLinks(series, undefined).map(link => link.site);
  expect(providers).toEqual(["Crunchyroll", "Netflix", "Amazon Prime Video", "HBO Max", "Disney+"]);
});

test("the Android service button keeps the known logo-only and alternative mark rules", () => {
  const source = readFileSync(new URL("../components/app/ServiceLink.tsx", import.meta.url), "utf8");
  expect(source).toContain('"hbomax"');
  expect(source).toContain('"hidive"');
  expect(source).toContain('"spotify"');
  expect(source).toContain("showLabel");
  expect(source).toContain("<OnePieceMark");
  expect(source).toContain("accessibilityState={{ disabled }}");
});
