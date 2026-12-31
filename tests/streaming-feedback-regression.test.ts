import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { blankSeries } from "../lib/season";
import { streamLinks } from "../lib/schedule";

test("Dragon Ball Super: Beerus includes all four official providers in the regional license evidence", () => {
  const series = blankSeries("Dragon Ball Super: Beerus", "simulcast");
  series.id = "dragon-ball-super-beerus";
  series.platform = "Crunchyroll";
  series.territorialLicenseEvidence = [
    { service: "Crunchyroll", variant: null, territory: "GLOBAL", exclusions: [], claim: "licensed", sourceUrl: "https://dragonball-super.com/en/index.html", checkedAt: "2026-12-29" },
    { service: "Netflix", variant: null, territory: "GLOBAL", exclusions: [], claim: "licensed", sourceUrl: "https://dragonball-super.com/en/index.html", checkedAt: "2026-12-29" },
    { service: "Disney+", variant: "LATAM", territory: "LATAM", exclusions: [], claim: "licensed", sourceUrl: "https://dragonball-super.com/en/index.html", checkedAt: "2026-12-29" },
    { service: "HBO Max", variant: "LATAM", territory: "LATAM", exclusions: [], claim: "licensed", sourceUrl: "https://dragonball-super.com/en/index.html", checkedAt: "2026-12-29" },
  ];
  const providers = streamLinks(series, undefined).map(link => link.site);
  expect(providers).toEqual(expect.arrayContaining(["Crunchyroll", "Netflix", "Disney+", "HBO Max"]));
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
