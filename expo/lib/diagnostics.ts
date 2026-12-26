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

// Read-only integrity check; never delete or rewrite user data.
export async function deepDiagnose(state:UserState|null,ctx:LiveCtx):Promise<DiagnosticIssue[]> {
  const issues=diagnose(state,ctx).filter(i=>i.id!=="ok");
  try {
    const {cacheDatabase}=await import("./cache-db");
    const db=await cacheDatabase();
    if(!db) issues.push({id:"sqlite-unavailable",severity:"warning",title:"SQLite no comprobado",detail:"No se pudo abrir la base local."});
    else {
      const rows=await db.getAllAsync<Record<string,string>>("PRAGMA quick_check");
      const messages=rows.flatMap(row=>Object.values(row));
      if(!messages.length||messages.some(m=>m!=="ok")) issues.push({id:"sqlite-integrity",severity:"error",title:"Integridad SQLite",detail:"La comprobación devolvió incidencias. Conserva un respaldo antes de intervenir."});
      else issues.push({id:"sqlite-ok",severity:"info",title:"Integridad SQLite",detail:"Comprobación rápida correcta."});
    }
  } catch {issues.push({id:"sqlite-check-failed",severity:"warning",title:"Comprobación incompleta",detail:"No fue posible verificar SQLite."});}
  if(state){
    const ids=new Set<string>();
    for(const s of state.series){if(ids.has(s.id))issues.push({id:"duplicate:"+s.id,severity:"error",title:"Identificador local duplicado",detail:s.title});ids.add(s.id);}
  }
  return [...new Map(issues.map(i=>[i.id,i])).values()];
}
