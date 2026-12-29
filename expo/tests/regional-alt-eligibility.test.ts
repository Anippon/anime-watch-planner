import { expect, test } from "bun:test";
import { hasNamedLatamStreamingLicense, normalizeTerritorialLicenses } from "../lib/territorial-licenses";

const evidence = (service: string, territory = "LATAM", exclusions: unknown[] = []) => normalizeTerritorialLicenses([{
  service, territory, exclusions, claim: "licensed",
  sourceUrl: "https://example.invalid/licensing", checkedAt: "2026-12-29",
}]);

test("Crunchyroll LATAM license hides the alternative", () => {
  expect(hasNamedLatamStreamingLicense(evidence("Crunchyroll"))).toBe(true);
});
test("HIDIVE hides the alternative only with LATAM licensing", () => {
  expect(hasNamedLatamStreamingLicense(evidence("HIDIVE"))).toBe(true);
  expect(hasNamedLatamStreamingLicense(evidence("HIDIVE", "GLOBAL", [{kind:"country",value:"CL"}]))).toBe(false);
});
test("recognizes Netflix, Disney+ and Prime Video independently of displayed platform", () => {
  for (const service of ["Netflix", "Disney+", "Prime Video", "Amazon Prime Video"]) {
    expect(hasNamedLatamStreamingLicense(evidence(service))).toBe(true);
  }
});
test("does not infer a license from unrelated services, unsupported territories or missing evidence", () => {
  expect(hasNamedLatamStreamingLicense(evidence("Netflix", "EUROPE"))).toBe(false);
  expect(hasNamedLatamStreamingLicense(normalizeTerritorialLicenses([{service:"Netflix",territory:"LATAM",claim:"licensed"}]))).toBe(false);
  expect(hasNamedLatamStreamingLicense(evidence("Bilibili"))).toBe(false);
});
test("the platform field suppresses duplicate alternatives for officially assigned services, but not HIDIVE", () => {
  expect(hasNamedLatamStreamingLicense([], "Crunchyroll")).toBe(true);
  expect(hasNamedLatamStreamingLicense([], "Prime Video")).toBe(true);
  expect(hasNamedLatamStreamingLicense([], "HIDIVE")).toBe(false);
  expect(hasNamedLatamStreamingLicense([], "Otra")).toBe(false);
});
test("a source excluding Chile does not hide the alternative", () => {
  expect(hasNamedLatamStreamingLicense(evidence("Crunchyroll", "GLOBAL", [{kind:"country",value:"CL"}]))).toBe(false);
});
