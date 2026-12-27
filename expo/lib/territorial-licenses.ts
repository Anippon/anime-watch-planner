import type { TerritorialLicenseEvidence, TerritorialLicenseExclusion, TerritoryScope } from "./types";

export const TERRITORY_SCOPES = ["CHILE", "LATAM", "SOUTH_AMERICA", "AMERICAS", "GLOBAL"] as const;
const validScopes = new Set<string>(TERRITORY_SCOPES);
const validClaims = new Set(["licensed", "not_licensed", "unknown"]);

function scope(value: unknown): TerritoryScope | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  return validScopes.has(normalized) ? (normalized as TerritoryScope) : null;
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

/**
 * Normalizes stored evidence references only. A cited URL and date do not mean
 * the source content was checked by the app, and this model says nothing about
 * real streaming availability.
 */
export function normalizeTerritorialLicenses(value: unknown): TerritorialLicenseEvidence[] {
  if (!Array.isArray(value)) return [];
  const normalized: TerritorialLicenseEvidence[] = [];
  const seen = new Set<string>();

  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const service = typeof item["service"] === "string" ? item["service"].trim() : "";
    if (!service || service.length > 120) continue;

    const variant = typeof item["variant"] === "string" && item["variant"].trim().length <= 160
      ? item["variant"].trim() || null
      : null;
    const territory = scope(item["territory"]);
    const evidenceUrl = sourceUrl(item["sourceUrl"]);
    const date = checkedDate(item["checkedAt"]);
    const requestedClaim = typeof item["claim"] === "string" && validClaims.has(item["claim"])
      ? (item["claim"] as TerritorialLicenseEvidence["claim"])
      : "unknown";
    // A claim without a scoped, dated HTTPS reference remains unknown.
    const claim = territory && evidenceUrl && date ? requestedClaim : "unknown";
    const record: TerritorialLicenseEvidence = {
      service,
      variant,
      territory,
      exclusions: exclusions(item["exclusions"]),
      claim,
      sourceUrl: evidenceUrl,
      checkedAt: date,
    };
    const key = JSON.stringify(record);
    if (!seen.has(key)) {
      normalized.push(record);
      seen.add(key);
    }
  }
  return normalized;
}
