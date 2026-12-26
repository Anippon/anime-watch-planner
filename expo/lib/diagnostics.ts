import Constants from "expo-constants";
import { Platform } from "react-native";

import { reportIssues, type ReportIssuesInput } from "./api.gen";
import { getCache, putCache } from "./cache-db";
import { activeExtras, pruneCatchUp } from "./catchup";
import { posterStatus, repairPoster, savedPoster } from "./disk";
import { layoutIssues } from "./layout-audit";
import { downloadInfo } from "./local-catalog";
import { providerHealth } from "./public-api";
import { addDays, dayPlan, isValidISO, type LiveCtx } from "./schedule";
import { place } from "./season";
import type { UserState } from "./types";

export type DiagnosticSeverity = "error" | "warning" | "info";
/** Qué puede hacer la app por sí sola con una incidencia. */
export type RepairKind = "image" | "refresh" | "relink" | "place" | "plan";
export interface DiagnosticIssue {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  fix?: string;
  repair?: RepairKind;
  /** Serie cuya ficha se puede abrir desde la incidencia. */
  seriesId?: string;
  /** Evidencia técnica sin datos personales (para el informe). */
  evidence?: string;
}
export interface DiagnosticRuntime {
  today?: string;
  pending?: boolean;
  syncError?: boolean;
  diskError?: boolean;
  offline?: boolean;
  window?: { width: number; height: number; fontScale?: number };
}
type ReportItem = ReportIssuesInput["issues"][number];
const CANCELLED: DiagnosticIssue = { id: "cancelled", severity: "warning", title: "Análisis cancelado", detail: "No se comprobaron las categorías restantes: su ausencia no significa que estén bien." };

/** Imágenes conocidas de la biblioteca, con la incidencia que les corresponde. */
function knownImages(state: UserState, ctx: LiveCtx): { id: string; title: string; url: string; seriesId?: string }[] {
  const out: { id: string; title: string; url: string; seriesId?: string }[] = [];
  for (const s of state.series) {
    const url = (s.anilistId ? ctx.live[s.anilistId]?.cover : undefined) ?? s.cover;
    if (url?.startsWith("https://")) out.push({ id: "image-cache:" + s.id, title: s.title, url, seriesId: s.id });
  }
  for (const f of state.films) {
    const url = (f.anilistId ? ctx.live[f.anilistId]?.cover : undefined) ?? f.cover;
    if (url?.startsWith("https://")) out.push({ id: "image-film:" + f.id, title: f.title, url });
  }
  return out;
}

/** Diagnóstico rápido: solo lee datos locales, sin red ni cambios. */
export function diagnose(state: UserState | null, ctx: LiveCtx, runtime: DiagnosticRuntime = {}): DiagnosticIssue[] {
  if (!state) return [{ id: "state", severity: "error", title: "Calendario no cargado", detail: "No hay un estado local disponible.", fix: "Vuelve a abrir la app o reintenta la sincronización." }];
  const issues: DiagnosticIssue[] = [];
  const push = (issue: DiagnosticIssue) => issues.push(issue);
  if (!Object.keys(ctx.live).length) push({ id: "live-empty", severity: "warning", title: "Datos en vivo aún no cargados", detail: "El catálogo local puede abrir sin red, pero faltan emisión y portadas enriquecidas.", fix: "Actualizar datos con conexión.", repair: "refresh" });
  for (const img of knownImages(state, ctx)) {
    if (savedPoster(img.url) === img.url && Platform.OS !== "web") push({ id: img.id, severity: "warning", title: "Portada no guardada en el teléfono", detail: img.title, fix: "Guardar la imagen original.", repair: "image", seriesId: img.seriesId });
  }
  const byMal = new Map<number, string>(), byAni = new Map<number, string>();
  for (const s of state.series) {
    const live = s.anilistId ? ctx.live[s.anilistId] : undefined;
    if (!s.cover && !live?.cover) push({ id: "cover:" + s.id, severity: "warning", title: "Imagen ausente", detail: s.title, fix: "Actualizar datos en vivo.", repair: "refresh", seriesId: s.id });
    if (!s.anilistId && !s.malId && !s.custom && s.status !== "descartado") push({ id: "id:" + s.id, severity: "error", title: "Identificador faltante", detail: s.title, fix: "Reintentar la vinculación con AniList/MAL.", repair: "relink", seriesId: s.id });
    if (s.kind !== "liveaction" && !s.streamUrl && (!s.platform || s.platform === "Otra")) push({ id: "stream:" + s.id, severity: "warning", title: "Plataforma sin confirmar", detail: s.title, fix: "Revisar la plataforma en la ficha.", seriesId: s.id });
    if (s.streamUrl && !/^https:\/\//i.test(s.streamUrl)) push({ id: "stream-url:" + s.id, severity: "error", title: "Enlace de streaming no válido", detail: s.title, fix: "Corregir el enlace en la ficha.", seriesId: s.id });
    if (s.status === "plan" && !s.days.length) push({ id: "days:" + s.id, severity: "warning", title: "Serie en calendario sin días", detail: s.title, fix: "Asignar días según los cupos libres (o banca si no hay).", repair: "place", seriesId: s.id });
    if (s.premiere && !isValidISO(s.premiere)) push({ id: "date:" + s.id, severity: "error", title: "Fecha de estreno no válida", detail: s.title, fix: "Corregir la fecha en la ficha.", seriesId: s.id });
    if (s.status !== "descartado") {
      for (const [map, value, label] of [[byMal, s.malId, "MAL"], [byAni, s.anilistId, "AniList"]] as const) {
        if (value == null) continue;
        const other = map.get(value);
        if (other && other !== s.id) push({ id: `dup-id:${s.id}`, severity: "warning", title: `Dos series con el mismo identificador ${label}`, detail: s.title, fix: "Revisar si es la misma obra agregada dos veces.", seriesId: s.id });
        else map.set(value, s.id);
      }
    }
  }
  for (const f of state.films) if (!f.cover && !(f.anilistId && ctx.live[f.anilistId]?.cover)) {
    push({ id: "film-cover:" + f.id, severity: "warning", title: "Imagen ausente", detail: f.title, fix: "Actualizar datos en vivo.", repair: "refresh" });
  }
  const today = runtime.today;
  if (today) {
    const out = new Map<string, string>();
    for (let i = 0; i < 7; i++) for (const s of dayPlan(state, addDays(today, i), ctx).overflow) out.set(s.id, s.title);
    for (const [id, title] of out) push({ id: "overflow:" + id, severity: "warning", title: "Fuera por cupo esta semana", detail: title, fix: "Cambiar sus días, subir el cupo o moverla a la banca.", seriesId: id });
    if (state.catchUp && !activeExtras(state, today).length) push({ id: "catchup-stale", severity: "info", title: "Plan temporal de «Ponerme al día» ya vencido", detail: "No quedan sesiones vigentes.", fix: "Retirar el plan vencido.", repair: "plan" });
  }
  const known = new Set([...state.series.map((s) => s.id), ...state.films.map((f) => f.id)]);
  const orphans = Object.keys(state.watched).filter((id) => !known.has(id) && (state.watched[id]?.length ?? 0) > 0).length;
  if (orphans) push({ id: "orphan-progress", severity: "info", title: "Progreso de obras que ya no están en la lista", detail: `${orphans} obra${orphans === 1 ? "" : "s"}. Se conserva por si vuelves a agregarlas.` });
  if (runtime.diskError) push({ id: "disk", severity: "error", title: "No se pudo escribir en el teléfono", detail: "La copia local no se guardó.", fix: "Liberar espacio en el teléfono." });
  if (runtime.pending && runtime.syncError) push({ id: "sync", severity: "warning", title: "Cambios sin subir a tu cuenta", detail: runtime.offline ? "El teléfono está sin conexión." : "La cuenta no respondió.", fix: "Reintentar la sincronización con conexión.", repair: "refresh" });
  for (const h of providerHealth()) if ((h.blockedUntil ?? 0) > Date.now()) push({ id: "provider:" + h.host, severity: "warning", title: "Fuente externa en pausa", detail: `${h.host} · ${h.error ?? "sin respuesta"}`, fix: "Se reintenta sola al terminar la pausa.", evidence: `${h.host} · fallos consecutivos ${h.failures}` });
  if (runtime.window) for (const l of layoutIssues(runtime.window)) {
    push({ id: l.id, severity: l.kind === "toque" ? "warning" : "error", title: l.kind === "solapamiento" ? "Elementos superpuestos" : l.kind === "recorte" ? "Elemento recortado" : l.kind === "invisible" ? "Elemento sin tamaño visible" : "Botón difícil de tocar", detail: `${l.component} en ${l.route}`, fix: "Se reporta para corregirlo en una próxima versión.", evidence: `${l.component} · ${l.route} · ${l.evidence}` });
  }
  if (!issues.length) issues.push({ id: "ok", severity: "info", title: "Sin problemas detectables", detail: "Datos locales, identificadores, días, cupos e interfaz medida están en orden." });
  return issues;
}

/** Análisis profundo: integridad de SQLite, catálogo descargado, archivos de imagen y duplicados. Solo lectura. */
export async function deepDiagnose(state: UserState | null, ctx: LiveCtx, progress?: (label: string) => void, cancelled: () => boolean = () => false, runtime: DiagnosticRuntime = {}): Promise<DiagnosticIssue[]> {
  progress?.("1/5 · Calendario, cupos e interfaz");
  const issues = diagnose(state, ctx, runtime).filter((i) => i.id !== "ok");
  try {
    const { cacheDatabase } = await import("./cache-db");
    const db = await cacheDatabase();
    if (!db) issues.push({ id: "sqlite-unavailable", severity: "warning", title: "SQLite no comprobado", detail: "No se pudo abrir la base local: esta categoría quedó sin revisar." });
    else {
      progress?.("2/5 · Integridad de SQLite");
      const rows = await db.getAllAsync<Record<string, string>>("PRAGMA quick_check");
      const messages = rows.flatMap((row) => Object.values(row));
      if (!messages.length || messages.some((m) => m !== "ok")) issues.push({ id: "sqlite-integrity", severity: "error", title: "Integridad SQLite", detail: "La comprobación devolvió incidencias. Guarda un respaldo antes de intervenir." });
      else issues.push({ id: "sqlite-ok", severity: "info", title: "Integridad SQLite", detail: "Comprobación rápida correcta." });
      if (cancelled()) return [...issues, CANCELLED];
      progress?.("3/5 · Catálogo descargado y métricas");
      const info = await downloadInfo();
      if (info) {
        const row = await db.getFirstAsync<{ total: number; missing: number; invalid: number }>(`SELECT count(*) total,
          sum(CASE WHEN json_valid(payload) THEN CASE WHEN COALESCE(json_extract(payload,'$.cover'),'')='' THEN 1 ELSE 0 END ELSE 0 END) missing,
          sum(CASE WHEN json_valid(payload) THEN 0 ELSE 1 END) invalid FROM offline_catalog WHERE revision=?`, info.revision);
        if (row) {
          issues.push({ id: "catalog-count", severity: row.total === info.count ? "info" : "error", title: "Registros del catálogo", detail: `${row.total} de ${info.count} registros declarados por la edición activa.` });
          if (row.invalid) issues.push({ id: "catalog-json", severity: "error", title: "Registros ilegibles", detail: `${row.invalid} registros JSON no válidos. Conserva la edición anterior hasta importar una válida.` });
          if (row.missing) issues.push({ id: "catalog-covers", severity: "info", title: "Obras sin URL de portada", detail: `${row.missing} obras sin portada en la edición local. No equivale a archivos dañados.` });
        }
      } else issues.push({ id: "catalog-unchecked", severity: "info", title: "Catálogo histórico no descargado", detail: "No hay una edición activa para comprobar." });
      const metrics = await db.getFirstAsync<{ legacy: number; invalid: number }>(`SELECT
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_type(payload,'$.popularity') IS NULL AND json_type(payload,'$.votes') IS NOT NULL THEN 1 ELSE 0 END ELSE 0 END) legacy,
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_extract(payload,'$.score') NOT BETWEEN 0 AND 10 OR json_extract(payload,'$.votes')<0 THEN 1 ELSE 0 END ELSE 1 END) invalid FROM catalog_seen`);
      if (metrics?.legacy) issues.push({ id: "legacy-metrics", severity: "info", title: "Métricas antiguas protegidas", detail: `${metrics.legacy} registros antiguos no presentan seguidores separados. Sus cifras no se cuentan como votos.` });
      if (metrics?.invalid) issues.push({ id: "metrics-invalid", severity: "error", title: "Métricas fuera de rango", detail: `${metrics.invalid} observaciones requieren revisión.` });
    }
  } catch { issues.push({ id: "sqlite-check-failed", severity: "warning", title: "Comprobación incompleta", detail: "No fue posible verificar SQLite: esta categoría quedó sin revisar." }); }
  if (cancelled()) return [...issues, CANCELLED];
  if (state) {
    const images = knownImages(state, ctx);
    for (let index = 0; index < images.length; index++) {
      if (cancelled()) return [...issues, CANCELLED];
      const img = images[index]!;
      if (index % 10 === 0) progress?.(`4/5 · Archivos de imagen ${index + 1}/${images.length}`);
      if ((await posterStatus(img.url)) === "invalid") issues.push({ id: img.id, severity: "error", title: "Archivo de portada dañado", detail: img.title, fix: "Borrar el archivo dañado y descargar la imagen original otra vez.", repair: "image", seriesId: img.seriesId });
    }
    progress?.("5/5 · Duplicados locales");
    const ids = new Set<string>();
    for (const s of state.series) { if (ids.has(s.id)) issues.push({ id: "duplicate:" + s.id, severity: "error", title: "Identificador local duplicado", detail: s.title, seriesId: s.id }); ids.add(s.id); }
  }
  // Si una misma incidencia aparece dos veces, se queda la más grave (la última encontrada).
  const unique = [...new Map(issues.map((i) => [i.id, i])).values()];
  return unique.some((i) => i.severity !== "info") ? unique : [...unique, { id: "ok", severity: "info", title: "Sin problemas detectables", detail: "Todas las categorías comprobadas están en orden." }];
}

export interface RepairOptions {
  ids: string[];
  issues: DiagnosticIssue[];
  getState: () => UserState | null;
  ctx: LiveCtx;
  today: string;
  update: (fn: (s: UserState) => UserState) => void;
  refresh: () => Promise<void>;
  progress: (done: number, total: number, label: string) => void;
  cancelled: () => boolean;
}
/** Reparación masiva real de lo seleccionado. Nunca borra progreso, valoraciones ni series. */
export async function repairIssues(o: RepairOptions): Promise<{ attempted: number; manual: number }> {
  const chosen = o.issues.filter((i) => o.ids.includes(i.id));
  const fixable = chosen.filter((i) => i.repair);
  const state = o.getState();
  if (!state) return { attempted: 0, manual: chosen.length };
  let done = 0;
  const step = (label: string) => o.progress(++done, fixable.length, label);
  const images = new Map(knownImages(state, o.ctx).map((i) => [i.id, i.url]));
  let needsRefresh = false;
  const relink: string[] = [], toPlace: string[] = [];
  for (const issue of fixable) {
    if (o.cancelled()) break;
    if (issue.repair === "image") {
      const url = images.get(issue.id);
      if (url) await repairPoster(url).catch(() => false);
      step("Descargando imágenes originales");
    } else if (issue.repair === "relink") { if (issue.seriesId) relink.push(issue.seriesId); needsRefresh = true; step("Preparando vinculación"); }
    else if (issue.repair === "place") { if (issue.seriesId) toPlace.push(issue.seriesId); step("Asignando días"); }
    else if (issue.repair === "plan") { o.update((s) => pruneCatchUp(s, o.today)); step("Retirando plan vencido"); }
    else { needsRefresh = true; step("Preparando actualización"); }
  }
  if (relink.length) o.update((s) => ({ ...s, series: s.series.map((x) => (relink.includes(x.id) ? { ...x, noMatch: false, retryLinkAt: 0 } : x)) }));
  // Se coloca una por una para que cada serie vea el cupo que ya ocupó la anterior.
  for (const id of toPlace) o.update((s) => ({ ...s, series: s.series.map((x) => (x.id === id && x.status === "plan" && !x.days.length ? place(s, x, o.today, o.ctx) : x)) }));
  if (needsRefresh && !o.cancelled()) { o.progress(done, fixable.length, "Actualizando datos en línea…"); await o.refresh().catch(() => undefined); }
  return { attempted: done, manual: chosen.length - fixable.length };
}

// Compatibilidad con la versión anterior: reparación solo de portadas.
export async function repairKnownImages(state: UserState, ctx: LiveCtx, ids: string[], progress: (done: number, total: number) => void, cancelled: () => boolean) {
  const images = knownImages(state, ctx).filter((i) => ids.includes(i.id));
  let repaired = 0, attempted = 0;
  for (const img of images) {
    if (cancelled()) break;
    if (await repairPoster(img.url)) repaired++;
    attempted++; progress(attempted, images.length);
  }
  return { repaired, attempted, total: images.length };
}

// ---- Historial, incidencias persistentes y reporte ----
const HISTORY_KEY = "diag-history-v1", AUTO_KEY = "diag-auto-v1";
type History = Record<string, { first: string; last: string; days: number }>;
export interface AutoDiagnosis { day: string; at: number; errors: number; warnings: number; persistent: number; reportedAt?: number; reportUrl?: string | null }

/** Anota qué incidencias aparecieron hoy y devuelve las persistentes (vistas en 3 o más días distintos). */
export async function recordIssues(issues: DiagnosticIssue[], today: string): Promise<DiagnosticIssue[]> {
  const history = (await getCache<History>(HISTORY_KEY)) ?? {};
  const limit = addDays(today, -30);
  for (const id of Object.keys(history)) if ((history[id]?.last ?? "") < limit) delete history[id];
  const real = issues.filter((i) => i.severity !== "info");
  for (const i of real) {
    const h = history[i.id];
    if (!h) history[i.id] = { first: today, last: today, days: 1 };
    else if (h.last !== today) history[i.id] = { ...h, last: today, days: h.days + 1 };
  }
  await putCache(HISTORY_KEY, history);
  return real.filter((i) => (history[i.id]?.days ?? 0) >= 3);
}

/** Resumen para GitHub: solo tipo, gravedad, cantidad y evidencia técnica; nunca títulos de la biblioteca. */
export function issueReport(issues: DiagnosticIssue[]): ReportItem[] {
  const groups = new Map<string, ReportItem>();
  const rank = { info: 0, warning: 1, error: 2 } as const;
  for (const i of issues) {
    if (i.severity === "info") continue;
    const type = i.id.split(":")[0] as ReportItem["type"];
    const g = groups.get(type);
    if (!g) groups.set(type, { type, severity: i.severity, title: i.title, count: 1, evidence: i.evidence?.slice(0, 300) });
    else groups.set(type, { ...g, count: g.count + 1, severity: rank[i.severity] > rank[g.severity] ? i.severity : g.severity });
  }
  return [...groups.values()];
}
export async function sendIssueReport(issues: DiagnosticIssue[], persistent = false) {
  const list = issueReport(issues);
  if (!list.length) return null;
  return reportIssues({ issues: list, appVersion: Constants.expoConfig?.version ?? "?", platform: Platform.OS, persistent });
}

export const lastAutoDiagnosis = () => getCache<AutoDiagnosis>(AUTO_KEY);
/** Diagnóstico automático y silencioso, una vez al día. Reporta solo lo persistente, como mucho una vez por semana. */
export async function autoDiagnose(state: UserState, ctx: LiveCtx, runtime: DiagnosticRuntime & { today: string; canReport: boolean }): Promise<AutoDiagnosis | undefined> {
  const previous = await lastAutoDiagnosis();
  if (previous?.day === runtime.today) return previous;
  const issues = diagnose(state, ctx, runtime);
  const persistent = await recordIssues(issues, runtime.today);
  let result: AutoDiagnosis = { day: runtime.today, at: Date.now(), errors: issues.filter((i) => i.severity === "error").length, warnings: issues.filter((i) => i.severity === "warning").length, persistent: persistent.length, reportedAt: previous?.reportedAt, reportUrl: previous?.reportUrl };
  if (persistent.length && runtime.canReport && Date.now() - (previous?.reportedAt ?? 0) > 7 * 86400000) {
    try {
      const sent = await sendIssueReport(persistent, true);
      if (sent?.configured) result = { ...result, reportedAt: Date.now(), reportUrl: sent.url };
    } catch { /* Se reintenta otro día. */ }
  }
  await putCache(AUTO_KEY, result);
  return result;
}
