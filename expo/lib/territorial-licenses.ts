import type { Series, TerritorialLicenseEvidence, TerritorialLicenseExclusion, TerritoryScope } from "./types";

export const TERRITORY_SCOPES = ["CHILE", "LATAM", "SOUTH_AMERICA", "AMERICAS", "GLOBAL"] as const;
const validScopes = new Set<string>(TERRITORY_SCOPES);
const validClaims = new Set(["licensed", "not_licensed", "unknown"]);
const LATAM_LICENSE_SERVICES = ["crunchyroll", "netflix", "disney+", "prime video", "amazon prime video", "hbomax", "max"] as const;

function scope(value: unknown): TerritoryScope | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  return validScopes.has(normalized) ? (normalized as TerritoryScope) : null;
}

function countryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : null;
}

function sourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

function checkedDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (!year || month < 1 || month > 12) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1]! ? value : null;
}

function exclusions(value: unknown): TerritorialLicenseExclusion[] {
  if (!Array.isArray(value)) return [];
  const found = new Map<string, TerritorialLicenseExclusion>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as { kind?: unknown; value?: unknown };
    if (item.kind === "territory") {
      const territory = scope(item.value);
      if (territory) found.set(`territory:${territory}`, { kind: "territory", value: territory });
    } else if (item.kind === "country" && typeof item.value === "string") {
      const country = item.value.trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(country)) found.set(`country:${country}`, { kind: "country", value: country });
    }
  }
  return [...found.values()].sort((a, b) => `${a.kind}:${a.value}`.localeCompare(`${b.kind}:${b.value}`));
}

/** Normalizes source references; it does not verify the cited source or playback availability. */
export function normalizeTerritorialLicenses(value: unknown): TerritorialLicenseEvidence[] {
  if (!Array.isArray(value)) return [];
  const normalized: TerritorialLicenseEvidence[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const service = typeof item["service"] === "string" ? item["service"].trim() : "";
    if (!service || service.length > 120) continue;
    const variant = typeof item["variant"] === "string" && item["variant"].trim().length <= 160 ? item["variant"].trim() || null : null;
    const territory = scope(item["territory"]);
    const exactCountry = countryCode(item["countryCode"]);
    const evidenceUrl = sourceUrl(item["sourceUrl"]);
    const date = checkedDate(item["checkedAt"]);
    const requestedClaim = typeof item["claim"] === "string" && validClaims.has(item["claim"])
      ? (item["claim"] as TerritorialLicenseEvidence["claim"]) : "unknown";
    const claim = (territory || exactCountry) && evidenceUrl && date ? requestedClaim : "unknown";
    const record: TerritorialLicenseEvidence = { service, variant, ...(exactCountry ? { countryCode: exactCountry } : {}), territory, exclusions: exclusions(item["exclusions"]), claim, sourceUrl: evidenceUrl, checkedAt: date };
    const key = JSON.stringify(record);
    if (!seen.has(key)) { normalized.push(record); seen.add(key); }
  }
  return normalized;
}

function isNamedStreamingService(service: string): boolean {
  const normalized = service.toLowerCase().replace(/[^a-z0-9+]/g, "");
  return LATAM_LICENSE_SERVICES.some((name) => normalized === name.replace(/[^a-z0-9+]/g, ""));
}

const canonicalLatamService = (service: string): string | null => {
  const key = service.toLowerCase().replace(/[^a-z0-9+]/g, "");
  const names: Record<string, string> = {
    crunchyroll: "Crunchyroll", netflix: "Netflix", disney: "Disney+", "disney+": "Disney+", disneyplus: "Disney+",
    primevideo: "Amazon Prime Video", amazonprimevideo: "Amazon Prime Video",
    hbomax: "HBO Max", max: "HBO Max",
  };
  return names[key] ?? null;
};
const LATAM_SERVICE_ORDER = ["Crunchyroll", "Netflix", "Amazon Prime Video", "HBO Max", "Disney+"];

export function localStreamingServices(
  evidence: TerritorialLicenseEvidence[] | null | undefined,
  displayedPlatform?: string | null,
): string[] {
  const candidates = [...(evidence ?? []).filter(item => item.claim === "licensed" && includesChile(item.territory, item.exclusions ?? [], item.countryCode)).map(item => item.service), displayedPlatform ?? ""];
  const unique = [...new Set(candidates.map(canonicalLatamService).filter((name): name is string => !!name))];
  return unique.sort((a, b) => LATAM_SERVICE_ORDER.indexOf(a) - LATAM_SERVICE_ORDER.indexOf(b));
}

export type OtherTerritoryService = { service: string; countryCode: string };
export function licensedOtherTerritoryServices(
  evidence: TerritorialLicenseEvidence[] | null | undefined,
  displayedPlatform?: string | null,
): OtherTerritoryService[] {
  if (localStreamingServices(evidence, displayedPlatform).length) return [];
  const unique = new Map<string, OtherTerritoryService>();
  for (const item of evidence ?? []) {
    const code = item.countryCode?.toUpperCase();
    const service = item.service.trim();
    if (item.claim !== "licensed" || !code || code === "CL" || !/^[A-Z]{2}$/.test(code) || !service) continue;
    const key = canonicalLatamService(service) ?? service;
    if (!unique.has(key)) unique.set(key, { service: key, countryCode: code });
    if (unique.size >= 2) break;
  }
  return [...unique.values()];
}

/** HIDIVE por sí solo no cuenta como disponibilidad oficial en los cinco servicios LATAM del plan. */
export function isHidiveOnlyForLatam(
  services: readonly string[],
  displayedPlatform?: string | null,
  evidence?: TerritorialLicenseEvidence[] | null,
): boolean {
  const names = [...services, displayedPlatform ?? ""].map((name) => name.trim()).filter(Boolean);
  const hasHidive = names.some((name) => name.toLowerCase().replace(/[^a-z0-9]/g, "") === "hidive");
  const hasNamedService = names.some(isNamedStreamingService);
  const hasDatedLicense = (evidence ?? []).some((item) =>
    item.claim === "licensed" && isNamedStreamingService(item.service) && includesChile(item.territory, item.exclusions ?? [], item.countryCode),
  );
  return hasHidive && !hasNamedService && !hasDatedLicense;
}

function includesChile(scopeValue: TerritoryScope | null, excluded: TerritorialLicenseExclusion[], exactCountry?: string | null): boolean {
  if (exactCountry) return exactCountry === "CL" && !excluded.some(item => item.kind === "country" && item.value === "CL");
  if (!scopeValue) return false;
  const chileIsCovered = ["CHILE", "LATAM", "SOUTH_AMERICA", "AMERICAS", "GLOBAL"].includes(scopeValue);
  if (!chileIsCovered) return false;
  return !excluded.some((item) => item.kind === "country"
    ? item.value === "CL"
    : ["CHILE", "LATAM", "SOUTH_AMERICA", "AMERICAS"].includes(item.value));
}

/** Services with dated, source-backed licensing that covers Chile. */
export function licensedLatamServices(evidence: TerritorialLicenseEvidence[] | null | undefined): string[] {
  return [...new Set((evidence ?? []).filter((item) => item.claim === "licensed" && includesChile(item.territory, item.exclusions ?? [], item.countryCode))
    .map((item) => item.service.trim()).filter(Boolean))];
}

const KNOWN_TITLE_LICENSES: Readonly<Record<string, TerritorialLicenseEvidence[]>> = {
  "al-186497": [
    { service: "Netflix", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.justwatch.com/cl/serie/rompiendo-el-hielo", checkedAt: "2026-12-31" },
  ],
  "mal-60852": [
    { service: "Netflix", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.justwatch.com/cl/serie/rompiendo-el-hielo", checkedAt: "2026-12-31" },
  ],
  "al-213805": [
    { service: "Netflix", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.justwatch.com/cl/serie/rompiendo-el-hielo", checkedAt: "2026-12-31" },
  ],
  "dragon-ball-super-beerus": [
    { service: "Crunchyroll", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.crunchyroll.com/series/G8DHV7W21/dragon-ball-super", checkedAt: "2026-12-31" },
    { service: "Netflix", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.netflix.com/title/80156769", checkedAt: "2026-12-31" },
    { service: "Amazon Prime Video", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.primevideo.com/", checkedAt: "2026-12-31" },
    { service: "HBO Max", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.max.com/", checkedAt: "2026-12-31" },
    { service: "Disney+", variant: "CL", countryCode: "CL", territory: null, exclusions: [], claim: "licensed", sourceUrl: "https://www.disneyplus.com/es-cl/browse/entity/cbfdd45c-2b4c-43e9-821f-92928c4b2af1", checkedAt: "2026-12-31" },
  ],
};

/** Adds verified provider evidence to existing local records without replacing user data. */
export function applyKnownTerritorialLicenses(series: Series): Series {
  const known = KNOWN_TITLE_LICENSES[series.id] ?? (series.anilistId ? KNOWN_TITLE_LICENSES[`al-${series.anilistId}`] : undefined);
  if (!known) return series;
  const existing = series.id === "dragon-ball-super-beerus" ? [] : (series.territorialLicenseEvidence ?? []);
  const evidence=normalizeTerritorialLicenses([...existing,...known]);
  const previousPlatform=series.platform||"Otra";
  const local=localStreamingServices(evidence,previousPlatform);
  const platform=isNamedStreamingService(previousPlatform)?previousPlatform:local[0]??previousPlatform;
  return { ...series, platform, territorialLicenseEvidence:evidence };
}

/**
 * True only when there is explicit, dated source-backed evidence that one of
 * the five requested services licenses this title in a territory covering Chile.
 * Absence of evidence is not interpreted as a confirmed license.
 */
export function hasNamedLatamStreamingLicense(
  evidence: TerritorialLicenseEvidence[] | null | undefined,
  displayedPlatform?: string | null,
): boolean {
  const evidenceConfirmsLicense = (evidence ?? []).some((item) =>
    item.claim === "licensed"
    && isNamedStreamingService(item.service)
    && includesChile(item.territory, item.exclusions ?? [], item.countryCode),
  );
  if (evidenceConfirmsLicense) return true;

  // The app's selected official platform is itself a catalog availability signal.
  // HIDIVE is deliberately excluded: its title page can be visible while the title
  // is not licensed for LATAM, so it still needs explicit territorial evidence.
  const platform = (displayedPlatform ?? "").toLowerCase().replace(/[^a-z0-9+]/g, "");
  return ["crunchyroll", "netflix", "disney+", "primevideo", "amazonprimevideo", "hbomax", "max"].includes(platform);
}
