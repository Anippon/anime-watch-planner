import { z } from "zod/v4";

/** Tipos de incidencia que la app puede reportar. La lista es cerrada: limita cuántos issues distintos pueden existir. */
export const ISSUE_TYPES = [
  "image-cache", "image-film", "cover", "film-cover", "id", "stream", "stream-url", "days", "live-empty", "overflow", "dup-id", "duplicate", "date",
  "sqlite-integrity", "sqlite-unavailable", "sqlite-check-failed", "catalog-count", "catalog-json", "catalog-covers", "metrics-invalid",
  "provider", "layout", "sync", "disk", "catchup-stale", "orphan-progress",
] as const;

const IssueCase = z.object({
  title: z.string().max(180).optional(), malId: z.number().int().positive().optional(), anilistId: z.number().int().positive().optional(),
  format: z.string().max(24).optional(), url: z.string().max(350).optional(), reason: z.string().max(400),
  at: z.string().max(40).optional(),
  // Añadidos después: temporada, pantalla, fuente consultada, primera/última detección y estado de resolución. Opcionales para los APK anteriores.
  season: z.string().max(40).optional(), screen: z.string().max(80).optional(), source: z.string().max(120).optional(),
  first: z.string().max(20).optional(), last: z.string().max(20).optional(), state: z.string().max(80).optional(), attempts: z.array(z.string().max(160)).max(10).optional(), result: z.string().max(180).optional(),
});

export const IssueReport = z.object({
  issues: z
    .array(z.object({ type: z.enum(ISSUE_TYPES), severity: z.enum(["error", "warning", "info"]), title: z.string().trim().min(1).max(120), count: z.number().int().min(1).max(100000), evidence: z.string().max(300).optional(), cases: z.array(IssueCase).max(100).optional() }))
    .min(1)
    .max(ISSUE_TYPES.length),
  appVersion: z.string().max(24),
  platform: z.string().max(16),
  persistent: z.boolean().optional(),
});
export const IssueReportResult = z.object({ configured: z.boolean(), created: z.number().int(), updated: z.number().int(), url: z.string().nullable() });
