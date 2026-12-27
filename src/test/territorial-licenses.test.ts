import { describe, expect, it } from "vitest";

import { applySync } from "@/lib/sync";
import { initialState, normalizeState } from "@/lib/initial";
import { normalizeTerritorialLicenses } from "@/lib/territorial-licenses";

// Explicitly synthetic fixtures use the reserved .invalid domain and assert no real license.
const syntheticSource = "https://example.invalid/synthetic-license-evidence#fixture";
const rawEvidence = {
  service: "  Example Stream  ",
  variant: "  synthetic dub  ",
  territory: "south-america",
  exclusions: [
    { kind: "country", value: "cl" },
    { kind: "territory", value: "LATAM" },
    { kind: "country", value: "CL" },
    { kind: "territory", value: "not-a-territory" },
  ],
  claim: "licensed",
  sourceUrl: syntheticSource,
  checkedAt: "2024-02-29",
};

describe("evidencia territorial de licencias", () => {
  it("normaliza variante, alcance, exclusiones, URL y fecha sin inferir disponibilidad", () => {
    const [evidence] = normalizeTerritorialLicenses([rawEvidence]);
    expect(evidence).toEqual({
      service: "Example Stream",
      variant: "synthetic dub",
      territory: "SOUTH_AMERICA",
      exclusions: [
        { kind: "country", value: "CL" },
        { kind: "territory", value: "LATAM" },
      ],
      claim: "licensed",
      sourceUrl: "https://example.invalid/synthetic-license-evidence",
      checkedAt: "2024-02-29",
    });
    expect(evidence).not.toHaveProperty("availability");
  });

  it.each([
    { sourceUrl: null, checkedAt: "2024-02-29", territory: "CHILE" },
    { sourceUrl: "http://example.invalid/source", checkedAt: "2024-02-29", territory: "CHILE" },
    { sourceUrl: syntheticSource, checkedAt: "2024-02-30", territory: "CHILE" },
    { sourceUrl: syntheticSource, checkedAt: "2024-02-29", territory: "unknown-region" },
  ])("mantiene unknown cuando falta una referencia territorial válida: %j", (fields) => {
    const [evidence] = normalizeTerritorialLicenses([{ ...rawEvidence, ...fields }]);
    expect(evidence?.claim).toBe("unknown");
  });

  it("descarta registros sin servicio y deduplica evidencia idéntica después de normalizar", () => {
    const records = normalizeTerritorialLicenses([
      null,
      { ...rawEvidence, service: " " },
      rawEvidence,
      { ...rawEvidence, service: "Example Stream", territory: "SOUTH_AMERICA" },
      { ...rawEvidence, variant: "synthetic sub" },
    ]);
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.variant)).toEqual(["synthetic dub", "synthetic sub"]);
  });

  it("normaliza evidencia en el estado persistido y la conserva al sincronizar parches ajenos", () => {
    const fresh = initialState();
    const first = fresh.series[0]!;
    const normalized = normalizeState({
      ...fresh,
      series: [{ ...first, territorialLicenseEvidence: [rawEvidence] }],
    });
    expect(normalized.series[0]?.territorialLicenseEvidence?.[0]?.claim).toBe("licensed");
    expect(normalizeState({ ...fresh, series: [{ ...first }] }).series[0]?.territorialLicenseEvidence).toBeUndefined();

    const result = applySync(normalized, {
      patches: { [first.id]: { title: "Synthetic updated title" } },
      added: [],
      season: null,
    });
    expect(result.series[0]?.title).toBe("Synthetic updated title");
    expect(result.series[0]?.territorialLicenseEvidence).toEqual(normalized.series[0]?.territorialLicenseEvidence);
  });
});
