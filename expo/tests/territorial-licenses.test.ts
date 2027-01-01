import { expect, test } from "bun:test";

import { parseBackup, serializeBackup } from "../lib/backup";
import { reconcile } from "../lib/offline";
import { applyKnownTerritorialLicenses, licensedLatamServices, normalizeTerritorialLicenses } from "../lib/territorial-licenses";
import type { Series, UserState } from "../lib/types";

// Synthetic-only fixture. The reserved .invalid host is not a real licensing source.
const synthetic = normalizeTerritorialLicenses([{
  service: "Example Stream",
  variant: "synthetic subtitled variant",
  territory: "global",
  exclusions: [{ kind: "country", value: "zz" }],
  claim: "licensed",
  sourceUrl: "https://example.invalid/synthetic-evidence",
  checkedAt: "2025-01-12",
}]);
const series = (title: string, territorialLicenseEvidence = synthetic) =>
  ({ id: "synthetic-series", title, territorialLicenseEvidence } as unknown as Series);
const state = (rows: Series[]): UserState => ({
  version: 1,
  series: rows,
  films: [],
  watched: {},
  settings: { weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 1 },
  lastSeasonCheck: null,
});

test("la reconciliación offline conserva licencias locales y campos remotos ajenos", () => {
  const base = state([series("Base", [])]);
  const local = state([series("Base", synthetic)]);
  const remote = state([series("Título remoto", [])]);
  const merged = reconcile(base, local, remote);
  expect(merged.series[0]?.title).toBe("Título remoto");
  expect(merged.series[0]?.territorialLicenseEvidence).toEqual(synthetic);
});

test("el respaldo exportado e importado conserva variantes y exclusiones sintéticas", () => {
  const original = state([series("Synthetic title", synthetic)]);
  const restored = parseBackup(serializeBackup(original));
  expect(restored.series[0]?.territorialLicenseEvidence).toEqual(synthetic);
});

test("importar un respaldo sin referencia source-backed reduce el claim a desconocido", () => {
  const raw = state([{
    id: "synthetic-series",
    title: "Synthetic title",
    territorialLicenseEvidence: [{
      service: "Example Stream",
      variant: "synthetic variant",
      territory: "CHILE",
      exclusions: [],
      claim: "licensed",
      sourceUrl: null,
      checkedAt: null,
    }],
  } as unknown as Series]);
  const document = {
    app: "anime-watch-planner",
    version: 1,
    exportedAt: "2025-01-12T00:00:00.000Z",
    state: raw,
  };
  const restored = parseBackup(JSON.stringify(document));
  expect(restored.series[0]?.territorialLicenseEvidence?.[0]?.claim).toBe("unknown");
});


test("Beerus conserva sus cinco servicios confirmados en Chile", () => {
  const beerus = applyKnownTerritorialLicenses({
    ...series("Dragon Ball Super: Beerus", []),
    id: "dragon-ball-super-beerus",
  });
  expect(licensedLatamServices(beerus.territorialLicenseEvidence)).toEqual(["Crunchyroll", "Netflix", "Amazon Prime Video", "HBO Max", "Disney+"]);
});
