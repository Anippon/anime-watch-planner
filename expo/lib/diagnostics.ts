import type { LiveCtx } from "./schedule";
import { savedPoster, posterStatus, repairPoster } from "./disk";
import { downloadInfo } from "./local-catalog";
import type { UserState } from "./types";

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
    const cover=live?.cover??s.cover;
    if(cover?.startsWith("https://")&&savedPoster(cover)===cover)push({id:"image-cache:"+s.id,severity:"warning",title:"Portada no guardada",detail:s.title,fix:"Guardar imagen original en el teléfono."});
    if (!s.cover && !live?.cover) push({ id: "cover:" + s.id, severity: "warning", title: "Imagen ausente", detail: s.title, fix: "Actualizar datos en vivo o consultar la ficha." });
    if (!s.anilistId && !s.malId && !s.custom && s.status !== "descartado") push({ id: "id:" + s.id, severity: "error", title: "Identificador faltante", detail: s.title, fix: "Abrir la ficha y reintentar la vinculación." });
    if (s.kind !== "liveaction" && !s.streamUrl && (!s.platform||s.platform==="Otra")) push({ id: "stream:" + s.id, severity: "warning", title: "Plataforma sin confirmar", detail: s.title, fix: "Revisar el enlace de streaming." });
    if (s.status === "plan" && !s.days.length) push({ id: "days:" + s.id, severity: "warning", title: "Serie sin días", detail: s.title, fix: "Abrir la ficha y ponerla en el calendario." });
  }
  for (const f of state.films) if (!f.cover && !(f.anilistId && ctx.live[f.anilistId]?.cover)) {
    push({ id: "film-cover:" + f.id, severity: "warning", title: "Imagen ausente", detail: f.title, fix: "Actualizar la ficha de la obra." });
  }
  if (!issues.length) issues.push({ id: "ok", severity: "info", title: "Sin problemas detectables", detail: "Los datos locales básicos, identificadores y días programados están completos." });
  return issues;
}

// Read-only integrity check; never delete or rewrite user data.
export async function deepDiagnose(state:UserState|null,ctx:LiveCtx,progress?:(label:string)=>void,cancelled:()=>boolean=()=>false):Promise<DiagnosticIssue[]> {
  progress?.("Calendario e imágenes conocidas");
  const issues=diagnose(state,ctx).filter(i=>i.id!=="ok");
  try {
    const {cacheDatabase}=await import("./cache-db");
    const db=await cacheDatabase();
    if(!db) issues.push({id:"sqlite-unavailable",severity:"warning",title:"SQLite no comprobado",detail:"No se pudo abrir la base local."});
    else {
      progress?.("Integridad de SQLite");
      const rows=await db.getAllAsync<Record<string,string>>("PRAGMA quick_check");
      const messages=rows.flatMap(row=>Object.values(row));
      if(!messages.length||messages.some(m=>m!=="ok")) issues.push({id:"sqlite-integrity",severity:"error",title:"Integridad SQLite",detail:"La comprobación devolvió incidencias. Conserva un respaldo antes de intervenir."});
      else issues.push({id:"sqlite-ok",severity:"info",title:"Integridad SQLite",detail:"Comprobación rápida correcta."});
      if(cancelled())return [...issues,{id:"cancelled",severity:"warning",title:"Análisis cancelado",detail:"No se comprobaron las categorías restantes."}];
      progress?.("Catálogo descargado y métricas");
      const info=await downloadInfo();
      if(info){
        const row=await db.getFirstAsync<{total:number;missing:number;invalid:number}>(`SELECT count(*) total,
          sum(CASE WHEN json_valid(payload) THEN CASE WHEN COALESCE(json_extract(payload,'$.cover'),'')='' THEN 1 ELSE 0 END ELSE 0 END) missing,
          sum(CASE WHEN json_valid(payload) THEN 0 ELSE 1 END) invalid FROM offline_catalog WHERE revision=?`,info.revision);
        if(row){
          issues.push({id:"catalog-count",severity:row.total===info.count?"info":"error",title:"Registros del catálogo",detail:`${row.total} de ${info.count} registros declarados por la edición activa.`});
          if(row.invalid)issues.push({id:"catalog-json",severity:"error",title:"Registros ilegibles",detail:`${row.invalid} registros JSON no válidos. Conserva la edición anterior hasta importar una válida.`});
          if(row.missing)issues.push({id:"catalog-covers",severity:"warning",title:"Obras sin URL de portada",detail:`${row.missing} obras sin portada en la edición local. No equivale a archivos dañados.`});
        }
      }else issues.push({id:"catalog-unchecked",severity:"warning",title:"Catálogo no descargado",detail:"No hay una edición activa para comprobar."});
      const metrics=await db.getFirstAsync<{legacy:number;invalid:number}>(`SELECT
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_type(payload,'$.popularity') IS NULL AND json_type(payload,'$.votes') IS NOT NULL THEN 1 ELSE 0 END ELSE 0 END) legacy,
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_extract(payload,'$.score') NOT BETWEEN 0 AND 10 OR json_extract(payload,'$.votes')<0 THEN 1 ELSE 0 END ELSE 1 END) invalid FROM catalog_seen`);
      if(metrics?.legacy)issues.push({id:"legacy-metrics",severity:"info",title:"Métricas antiguas protegidas",detail:`${metrics.legacy} registros antiguos no presentan seguidores separados. Sus cifras no se cuentan como votos.`});
      if(metrics?.invalid)issues.push({id:"metrics-invalid",severity:"error",title:"Métricas fuera de rango",detail:`${metrics.invalid} observaciones requieren revisión.`});
    }
  } catch {issues.push({id:"sqlite-check-failed",severity:"warning",title:"Comprobación incompleta",detail:"No fue posible verificar SQLite."});}
  if(cancelled())return [...issues,{id:"cancelled",severity:"warning",title:"Análisis cancelado",detail:"No se comprobaron las categorías restantes."}];
  progress?.("Comprobación de archivos de portadas conocidas");
  if(state){
    for(let index=0;index<state.series.length;index++){
      if(cancelled())return [...issues,{id:"cancelled",severity:"warning",title:"Análisis cancelado",detail:"No se comprobaron las categorías restantes."}];
      const s=state.series[index];
      const url=(s.anilistId?ctx.live[s.anilistId]?.cover:undefined)??s.cover;
      if(url&&(await posterStatus(url))==="invalid")issues.push({id:"image-cache:"+s.id,severity:"error",title:"Archivo de portada inválido",detail:s.title,fix:"Volver a descargar la portada conocida."});
      if(index%20===0)progress?.(`Comprobando portadas ${index+1}/${state.series.length}`);
    }
  }
  progress?.("Duplicados locales");
  if(state){
    const ids=new Set<string>();
    for(const s of state.series){if(ids.has(s.id))issues.push({id:"duplicate:"+s.id,severity:"error",title:"Identificador local duplicado",detail:s.title});ids.add(s.id);}
  }
  return [...new Map(issues.map(i=>[i.id,i])).values()];
}


// A limited, non-destructive repair: only known cover URLs explicitly selected.
export async function repairKnownImages(state:UserState,ctx:LiveCtx,ids:string[],progress:(done:number,total:number)=>void,cancelled:()=>boolean){
  const selected=ids.filter(id=>id.startsWith("image-cache:"));
  let repaired=0,attempted=0;
  for(const id of selected){
    if(cancelled())break;
    const s=state.series.find(x=>x.id===id.slice("image-cache:".length));
    const url=s&&(s.anilistId?ctx.live[s.anilistId]?.cover:undefined)||s?.cover;
    if(url?.startsWith("https://")){
      if(await repairPoster(url))repaired++;
    }
    attempted++;progress(attempted,selected.length);
  }
  return {repaired,attempted,total:selected.length};
}
