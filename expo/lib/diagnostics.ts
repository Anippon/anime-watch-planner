import type { LiveCtx, UserState } from "./types";

export type DiagnosticSeverity = "error" | "warning" | "info";
export interface DiagnosticIssue {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  fix?: string;
}

export function diagnose(state: UserState | null, ctx: LiveCtx): DiagnosticIssue[] {
  if (!state) return [{ id: "state", severity: "error", title: "Calendario no cargado", detail: "No hay un estado local disponible.", fix: "Vuelve a abrir la app o reintenta la sincronización." }];
  const issues: DiagnosticIssue[] = [];
  const push = (issue: DiagnosticIssue) => issues.push(issue);
  if (!Object.keys(ctx.live).length) push({ id: "live-empty", severity: "warning", title: "Datos en vivo aún no cargados", detail: "El catálogo local puede abrir sin red, pero faltan emisión y portadas enriquecidas.", fix: "Pulsa «Actualizar ahora» con conexión." });
  for (const s of state.series) {
    const live = s.anilistId ? ctx.live[s.anilistId] : undefined;
    if (!s.cover && !live?.cover) push({ id: "cover:" + s.id, severity: "warning", title: "Imagen ausente", detail: s.title, fix: "Actualizar datos en vivo o consultar la ficha." });
    if (!s.anilistId && !s.malId && !s.custom && s.status !== "descartado") push({ id: "id:" + s.id, severity: "error", title: "Identificador faltante", detail: s.title, fix: "Abrir la ficha y reintentar la vinculación." });
    if (s.kind !== "liveaction" && !s.streamUrl && !s.platform) push({ id: "stream:" + s.id, severity: "warning", title: "Plataforma sin confirmar", detail: s.title, fix: "Revisar el enlace de streaming." });
    if (s.status === "plan" && !s.days.length) push({ id: "days:" + s.id, severity: "warning", title: "Serie sin días", detail: s.title, fix: "Abrir la ficha y ponerla en el calendario." });
  }
  for (const f of state.films) if (!f.cover && !(f.anilistId && ctx.live[f.anilistId]?.cover)) {
    push({ id: "film-cover:" + f.id, severity: "warning", title: "Imagen ausente", detail: f.title, fix: "Actualizar la ficha de la obra." });
  }
  if (!issues.length) issues.push({ id: "ok", severity: "info", title: "Sin problemas detectables", detail: "Los datos locales básicos, identificadores y días programados están completos." });
  return issues;
}
