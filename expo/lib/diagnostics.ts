import Constants from "expo-constants";
import { Platform } from "react-native";

import { reportIssues, type ReportIssuesInput } from "./api.gen";
import { getCache, putCache } from "./cache-db";
import { activeExtras, pruneCatchUp } from "./catchup";
import { posterFailure, posterStatus, repairPoster, savedPoster } from "./disk";
import { layoutIssues } from "./layout-audit";
import { downloadInfo } from "./local-catalog";
import { FALLBACK_HOSTS, providerHealth } from "./public-api";
import { addDays, dayPlan, isValidISO, type LiveCtx } from "./schedule";
import { place } from "./season";
import { exactArtworkIds, seasons } from "./artwork";
import { inspectCachedCharacterPortraitPage } from "./profile";
import type { UserState } from "./types";
import { publicCover, repairCause, REPAIR_V, settledManual, targetFor } from "./diagnostic-metadata";
import type { RepairTrace } from "./diagnostic-repair";

export type DiagnosticSeverity = "error" | "warning" | "info";
/** Qué puede hacer la app por sí sola con una incidencia. */
export type RepairKind = "image" | "cover" | "refresh" | "relink" | "place" | "plan";
export type ReportCase = { title?: string; malId?: number; anilistId?: number; format?: string; url?: string; reason: string; at?: string; attempts?: string[]; result?: string; season?: string; screen?: string; source?: string; first?: string; last?: string; state?: string };
const TRACE_KEY = "diag-repairs-v2";
export interface DiagnosticIssue {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  fix?: string;
  repair?: RepairKind;
  /** Serie cuya ficha se puede abrir desde la incidencia. */
  seriesId?: string;
  case?: ReportCase;
  /** Evidencia técnica para el informe. */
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
type ReportItem = ReportIssuesInput["issues"][number] & { cases?: ReportCase[] };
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
  const push = (issue: DiagnosticIssue) => {
    const id = issue.id.slice(issue.id.indexOf(":")+1);
    const type = issue.id.split(":")[0];
    const film = type === "film-cover" || type === "image-film";
    const w = film ? state.films.find(x=>x.id===id) : issue.seriesId ? state.series.find(x=>x.id===issue.seriesId) : undefined;
    if (w) {
      const t=targetFor(w);
      issue.case={title:w.title.slice(0,180), malId:t.malId??undefined, anilistId:t.anilistId??undefined, format:t.format, url:publicCover((w.anilistId ? ctx.live[w.anilistId]?.cover : null) || w.cover), reason:issue.title,
        season:"kind" in w ? (w.premiere ? "estreno "+w.premiere : w.kind==="finalizado" ? "finalizada" : undefined) : w.releaseDate ? "estreno "+w.releaseDate : undefined,
        screen:film ? "Viernes de película" : "Ficha de serie y calendario",
        source:t.anilistId||t.malId ? [t.anilistId?"AniList":"",t.malId?"MyAnimeList":""].filter(Boolean).join(" + ") : "Sin fuente vinculada"};
    }
    issues.push(issue);
  };
  if (!Object.keys(ctx.live).length) push({ id: "live-empty", severity: "warning", title: "Datos en vivo aún no cargados", detail: "El catálogo local puede abrir sin red, pero faltan emisión y portadas enriquecidas.", fix: "Actualizar datos con conexión.", repair: "refresh" });
  for (const img of knownImages(state, ctx)) {
    if (savedPoster(img.url) === img.url && Platform.OS !== "web") push({ id: img.id, severity: "warning", title: "Portada no guardada en el teléfono", detail: img.title, fix: "Guardar la imagen original.", repair: "image", seriesId: img.seriesId });
  }
  const byMal = new Map<number, string>(), byAni = new Map<number, string>();
  for (const s of state.series) {
    const live = s.anilistId ? ctx.live[s.anilistId] : undefined;
    if (!s.cover && !live?.cover) push({ id: "cover:" + s.id, severity: "warning", title: "Imagen ausente", detail: s.title, fix: "Buscar una portada para esta obra.", repair: targetFor(s).supported ? "cover" : undefined, seriesId: s.id });
    if (!s.anilistId && !s.malId && !s.custom && s.kind !== "liveaction" && s.status !== "descartado") push({ id: "id:" + s.id, severity: "error", title: "Identificador faltante", detail: s.title, fix: "Reintentar la vinculación con AniList/MAL.", repair: "relink", seriesId: s.id });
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
    push({ id: "film-cover:" + f.id, severity: "warning", title: "Imagen ausente", detail: f.title, fix: "Buscar una portada para esta obra.", repair: targetFor(f).supported ? "cover" : undefined });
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
  const healthy = providerHealth();
  // Una fuente de respaldo en pausa solo es un aviso si la principal tampoco ha respondido.
  const mainOk = healthy.some((h) => !FALLBACK_HOSTS.includes(h.host) && h.lastSuccess && Date.now() - h.lastSuccess < 86400000 && (h.blockedUntil ?? 0) <= Date.now());
  for (const h of healthy) if ((h.blockedUntil ?? 0) > Date.now()) push({ id: "provider:" + h.host, severity: FALLBACK_HOSTS.includes(h.host) && mainOk ? "info" : "warning", title: FALLBACK_HOSTS.includes(h.host) && mainOk ? "Fuente de respaldo en pausa (sin efecto)" : "Fuente externa en pausa", detail: `${h.host} · ${h.error ?? "sin respuesta"}`, fix: "Se reintenta sola al terminar la pausa.", evidence: `${h.host} · fallos consecutivos ${h.failures}`, case: { reason: `${h.host}: ${h.error ?? "sin respuesta"}; fallos ${h.failures}; última respuesta ${h.lastSuccess ? new Date(h.lastSuccess).toISOString() : "no registrada"}; pausa hasta ${new Date(h.blockedUntil!).toISOString()}`, at: h.lastAttempt ? new Date(h.lastAttempt).toISOString() : undefined } });
  if (runtime.window) for (const l of layoutIssues(runtime.window)) {
    push({ id: l.id, severity: l.kind === "toque" ? "warning" : "error", title: l.kind === "solapamiento" ? "Elementos superpuestos" : l.kind === "recorte" ? "Elemento recortado" : l.kind === "invisible" ? "Elemento sin tamaño visible" : "Botón difícil de tocar", detail: `${l.component} en ${l.route}`, fix: "Se reporta para corregirlo en una próxima versión.", evidence: `${l.component} · ${l.route} · ${l.evidence}` });
  }
  if (!issues.length) issues.push({ id: "ok", severity: "info", title: "Sin problemas detectables", detail: "Datos locales, identificadores, días, cupos e interfaz medida están en orden." });
  return issues;
}

/** Análisis profundo: integridad de SQLite, catálogo descargado, archivos de imagen y duplicados. Solo lectura. */
export async function deepDiagnose(state: UserState | null, ctx: LiveCtx, progress?: (label: string) => void, cancelled: () => boolean = () => false, runtime: DiagnosticRuntime = {}): Promise<DiagnosticIssue[]> {
  progress?.("1/6 · Calendario, cupos e interfaz");
  const issues = diagnose(state, ctx, runtime).filter((i) => i.id !== "ok");
  try {
    const { cacheDatabase } = await import("./cache-db");
    const db = await cacheDatabase();
    if (!db) issues.push({ id: "sqlite-unavailable", severity: "warning", title: "SQLite no comprobado", detail: "No se pudo abrir la base local: esta categoría quedó sin revisar." });
    else {
      progress?.("2/6 · Integridad de SQLite");
      const rows = await db.getAllAsync<Record<string, string>>("PRAGMA quick_check");
      const messages = rows.flatMap((row) => Object.values(row));
      if (!messages.length || messages.some((m) => m !== "ok")) issues.push({ id: "sqlite-integrity", severity: "error", title: "Integridad SQLite", detail: "La comprobación devolvió incidencias. Guarda un respaldo antes de intervenir." });
      else issues.push({ id: "sqlite-ok", severity: "info", title: "Integridad SQLite", detail: "Comprobación rápida correcta." });
      if (cancelled()) return [...issues, CANCELLED];
      progress?.("3/6 · Catálogo descargado y métricas");
      const info = await downloadInfo();
      if (info) {
        const row = await db.getFirstAsync<{ total: number; missing: number; invalid: number }>(`SELECT count(*) total,
          sum(CASE WHEN json_valid(payload) THEN CASE WHEN COALESCE(json_extract(payload,'$.cover'),'')='' THEN 1 ELSE 0 END ELSE 0 END) missing,
          sum(CASE WHEN json_valid(payload) THEN 0 ELSE 1 END) invalid FROM offline_catalog WHERE revision=?`, info.revision);
        const platformRow = await db.getFirstAsync<{ total: number; known: number }>(`SELECT count(*) total,
          COALESCE(sum(CASE WHEN json_valid(payload) AND json_type(payload,'$.streamingSites')='array' AND json_array_length(payload,'$.streamingSites')>0 THEN 1 ELSE 0 END),0) known
          FROM offline_catalog WHERE revision=?`, info.revision);
        const platformStatus = (platformRow?.known ?? 0) > 0 ? "Correcto" : "Sin dato";
        issues.push({ id: "phase2-platforms", severity: "info", title: "Plataformas informadas del catálogo",
          evidence: "phone-status:" + platformStatus,
          detail: platformRow ? `${platformRow.known} de ${platformRow.total} obras tienen plataformas informadas por la fuente. El diagnóstico confirma datos para el filtro, no licencia ni disponibilidad en Chile.` : "No se pudo leer la cobertura de plataformas del catálogo local." });
        if (row) {
          issues.push({ id: "catalog-count", severity: row.total === info.count ? "info" : "error", title: "Registros del catálogo", detail: `${row.total} de ${info.count} registros declarados por la edición activa.` });
          if (row.invalid) issues.push({ id: "catalog-json", severity: "error", title: "Registros ilegibles", detail: `${row.invalid} registros JSON no válidos. Conserva la edición anterior hasta importar una válida.` });
          if (row.missing) issues.push({ id: "catalog-covers", severity: "info", title: "Obras sin URL de portada", detail: `${row.missing} obras sin portada en la edición local. No equivale a archivos dañados.` });
        }
      } else {
        issues.push({ id: "catalog-unchecked", severity: "info", title: "Catálogo histórico no descargado", detail: "No hay una edición activa para comprobar." });
        issues.push({ id: "phase2-platforms", severity: "info", title: "Plataformas informadas del catálogo", evidence: "phone-status:Sin dato", detail: "No hay una edición local para revisar plataformas. No se consultó ninguna fuente externa." });
      }
      const metrics = await db.getFirstAsync<{ legacy: number; invalid: number }>(`SELECT
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_type(payload,'$.popularity') IS NULL AND json_type(payload,'$.votes') IS NOT NULL THEN 1 ELSE 0 END ELSE 0 END) legacy,
        sum(CASE WHEN json_valid(payload) THEN CASE WHEN json_extract(payload,'$.score') NOT BETWEEN 0 AND 10 OR json_extract(payload,'$.votes')<0 THEN 1 ELSE 0 END ELSE 1 END) invalid FROM catalog_seen`);
      if (metrics?.legacy) issues.push({ id: "legacy-metrics", severity: "info", title: "Métricas antiguas protegidas", detail: `${metrics.legacy} registros antiguos no presentan seguidores separados. Sus cifras no se cuentan como votos.` });
      if (metrics?.invalid) issues.push({ id: "metrics-invalid", severity: "error", title: "Métricas fuera de rango", detail: `${metrics.invalid} observaciones requieren revisión.` });
    }
  } catch { issues.push({ id: "sqlite-check-failed", severity: "warning", title: "Comprobación incompleta", detail: "No fue posible verificar SQLite: esta categoría quedó sin revisar." }); }
  if (cancelled()) return [...issues, CANCELLED];
  progress?.("4/6 · Traducción local, almacenamiento y cola");
  try {
    const [translation,local]=await Promise.all([import("./translate"),import("./mlkit")]);
    const overview=await translation.translationOverview();
    const models=await local.modelStates(true);
    const moduleStatus=local.mlkitAvailable?"Correcto":"No disponible";
    issues.push({id:"phase3-translation-module",severity:"info",title:"Módulo de traducción local",
      evidence:"phone-status:"+moduleStatus,
      detail:local.mlkitAvailable?"Google ML Kit está incluido en esta instalación.":"Esta instalación no expone ML Kit; la traducción local no se puede comprobar aquí."});
    const modelsReady=local.mlkitAvailable&&models.es==="installed"&&models.ja==="installed";
    const modelStatus: "Correcto"|"Sin dato"|"No disponible"= !local.mlkitAvailable?"No disponible":modelsReady?"Correcto":"Sin dato";
    issues.push({id:"phase3-translation-models",severity:"info",title:"Modelos español y japonés",
      evidence:"phone-status:"+modelStatus,
      detail:!local.mlkitAvailable?"No hay módulo local en esta instalación.":modelsReady?"Los modelos español y japonés constan como instalados; la traducción local no iniciará descargas.":"Estado: español "+models.es+", japonés "+models.ja+". Si falta alguno, no se descargó durante el diagnóstico."});
    let sampleStatus: "Correcto"|"Revisar"|"Sin dato"|"No disponible"=modelStatus;
    let sampleDetail=!local.mlkitAvailable?"No disponible en esta instalación.":!modelsReady?"Sin prueba: falta al menos un modelo; el diagnóstico no lo descargó.":"";
    if(modelsReady){
      try{
        const english=await local.mlkitSend("Good morning.","en");
        const japanese=await local.mlkitSend("こんにちは。","ja");
        const good=english.trim().length>0&&english.trim()!=="Good morning."&&japanese.trim().length>0&&japanese.trim()!=="こんにちは。";
        sampleStatus=good?"Correcto":"Revisar";
        sampleDetail=good?"Las muestras en inglés y japonés produjeron resultado local. No se usaron datos personales, red, cuota ni guardado de traducciones.":"Una muestra quedó vacía o sin traducir; no se alteró el original ni se descargaron modelos.";
      }catch(error){sampleStatus="Revisar";sampleDetail=error instanceof Error?error.message:"Falló la prueba local sin descargas.";}
    }
    issues.push({id:"phase3-translation-sample",severity:sampleStatus==="Revisar"?"warning":"info",title:"Prueba de traducción local",
      evidence:"phone-status:"+sampleStatus,detail:sampleDetail});
    const failedStores=overview.failures.length;
    const storageStatus=overview.health.lastError||failedStores?"Revisar":overview.saved?.rows||overview.savedInBackup?"Correcto":"Sin dato";
    issues.push({id:"phase3-translation-storage",severity:storageStatus==="Revisar"?"warning":"info",title:"Traducciones guardadas",
      evidence:"phone-status:"+storageStatus,
      detail:(overview.saved?.rows??0)+" registros en SQLite · "+overview.savedInBackup+" en respaldo · "+failedStores+" fallos registrados. Esta lectura confirma presencia y estado informado; no escribe una traducción de prueba."+(overview.health.lastError?" Último error: "+overview.health.lastError+".":"")});
    const queueStatus=overview.queue.failed?"Revisar":"Correcto";
    issues.push({id:"phase3-translation-queue",severity:overview.queue.failed?"warning":"info",title:"Cola de traducción",
      evidence:"phone-status:"+queueStatus,
      detail:"Estado "+overview.queue.state+" · "+overview.queue.pending+" pendientes · "+overview.queue.done+" completadas · "+overview.queue.failed+" fallidas. Se leyó la cola; no se inició ni canceló ningún trabajo."});
  } catch(error) {
    const detail=error instanceof Error?error.message:"No se pudo leer el estado de traducción local.";
    issues.push({id:"phase3-translation-check",severity:"warning",title:"Comprobación de traducción incompleta",evidence:"phone-status:Revisar",detail});
  }
  if (cancelled()) return [...issues, CANCELLED];
  if (state) {
    const images = knownImages(state, ctx);
    for (let index = 0; index < images.length; index++) {
      if (cancelled()) return [...issues, CANCELLED];
      const img = images[index]!;
      if (index % 10 === 0) progress?.(`5/6 · Archivos de imagen ${index + 1}/${images.length}`);
      if ((await posterStatus(img.url)) === "invalid") {
        const original=issues.find(i=>i.id===img.id);
        const w=img.seriesId?state.series.find(s=>s.id===img.seriesId):state.films.find(f=>"image-film:"+f.id===img.id);
        issues.push({ id: img.id, severity: "error", title: "Archivo de portada dañado", detail: img.title, fix: "Borrar el archivo dañado y descargar la imagen original otra vez.", repair: "image", seriesId: img.seriesId, case: {...original?.case, title:img.title.slice(0,180), malId:w?.malId??undefined, anilistId:w?.anilistId??undefined, format:w?targetFor(w).format:undefined, url:publicCover(img.url), reason:"Archivo local con cabecera inválida"} });
      }
    }
    progress?.("6/6 · Retratos y arte por adaptación");
    const portraitTargets = state.series.filter(series=>series.kind!=="liveaction"&&series.status!=="descartado").flatMap(series=>{
      const parts=seasons(series);
      if(!parts.length)return [{title:series.title,anilistId:series.anilistId,malId:series.malId}];
      return parts.map((part,index)=>{
        const ids=exactArtworkIds(series,ctx.live,index);
        return {title:part.name,anilistId:ids.anilistId,malId:ids.malId};
      });
    }).slice(0,300);
    let portraitProfiles=0, completePortraitProfiles=0, portraitCount=0, missingPortraitFiles=0, invalidPortraitFiles=0, unlinkedPortraitTargets=0;
    const portraitUrls=new Set<string>();
    for(const target of portraitTargets){
      if(cancelled())return [...issues,CANCELLED];
      if(!target.anilistId&&!target.malId){unlinkedPortraitTargets++;continue;}
      let pagesComplete=true, hasProfile=false, hasPortrait=false;
      for(let page=1;page<=20;page++){
        const cached=await inspectCachedCharacterPortraitPage({title:target.title,anilistId:target.anilistId??null,malId:target.malId??null},page);
        if(!cached.cached){pagesComplete=false;break;}
        hasProfile=true;
        if(!cached.qualityChecked){pagesComplete=false;break;}
        portraitCount+=cached.imageUrls.length;
        if(cached.imageUrls.length)hasPortrait=true;
        cached.imageUrls.forEach(url=>portraitUrls.add(url));
        if(!cached.hasNextPage)break;
        if(page===20)pagesComplete=false;
      }
      if(hasProfile)portraitProfiles++;
      if(pagesComplete&&hasProfile&&hasPortrait)completePortraitProfiles++;
    }
    for(const url of portraitUrls){
      if(cancelled())return [...issues,CANCELLED];
      const status=await posterStatus(url);
      if(status==="invalid")invalidPortraitFiles++;
      else if(status==="missing")missingPortraitFiles++;
    }
    const portraitStatus=invalidPortraitFiles?"Revisar":portraitTargets.length>0&&completePortraitProfiles===portraitTargets.length&&portraitCount>0?"Correcto":"Sin dato";
    issues.push({id:"phase2-portraits",severity:invalidPortraitFiles?"warning":"info",title:"Retratos por obra y temporada",evidence:"phone-status:"+portraitStatus,
      detail:`${completePortraitProfiles} de ${portraitTargets.length} adaptaciones/temporadas tienen páginas de reparto completas en caché; ${portraitProfiles} perfiles, ${portraitCount} retratos con URL, ${unlinkedPortraitTargets} adaptaciones sin IDs exactos y ${missingPortraitFiles} archivos aún no guardados y ${invalidPortraitFiles} archivos locales dañados. Se revisaron IDs exactos, sin descargar imágenes; una página no cacheada queda como sin dato, no como fallo.`});
    issues.push({id:"phase2-historical-art",severity:"info",title:"Ilustraciones históricas por episodio",evidence:"phone-status:Sin dato",
      detail:"No hay una fuente autorizada ni un registro local integrado que permita verificar ilustración, autoría, fecha y episodio. Se marca sin dato verificable; no se descargaron ni atribuyeron imágenes."});
    progress?.("6/6 · Duplicados locales");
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
  const toPlace: string[] = [];
  const traces=(await getCache<Record<string, RepairTrace>>(TRACE_KEY))??{};
  const attemptsByWork=new Map<string, Awaited<ReturnType<typeof import("./diagnostic-repair").resolveMetadata>>>();
  for (const issue of fixable) {
    if (o.cancelled()) break;
    if (issue.repair === "image") {
      const url = images.get(issue.id);
      let ok = !!url && await repairPoster(url).catch(() => false);
      const attempts=["Archivo local y descarga original: "+(ok?"cabecera válida":url?await posterFailure(url):"sin dirección de portada")];
      // Si la portada original no se deja descargar, se busca la de otra fuente para la misma obra ya identificada.
      const film=issue.id.startsWith("image-film:");
      const w=film?state.films.find(f=>"image-film:"+f.id===issue.id):state.series.find(x=>x.id===issue.seriesId);
      if(!ok&&url&&w&&w.cover===url&&(w.malId||w.anilistId)&&!o.cancelled()){
        const {resolveMetadata}=await import("./diagnostic-repair");
        const {work,trace}=await resolveMetadata(targetFor(w),true,o.cancelled);
        attempts.push(...trace.attempts);
        if(work?.cover&&work.cover!==url){
          ok=await repairPoster(work.cover).catch(()=>false);
          attempts.push("Portada de otra fuente: "+(ok?"cabecera válida":await posterFailure(work.cover)));
          const next=work.cover;
          if(ok)o.update(s=>film?{...s,films:s.films.map(x=>x.id===w.id&&x.cover===url?{...x,cover:next}:x)}:{...s,series:s.series.map(x=>x.id===w.id&&x.cover===url?{...x,cover:next}:x)});
        } else attempts.push("Portada de otra fuente: no disponible");
      }
      traces[issue.id]={at:new Date().toISOString(),attempts,result:ok?"Cabecera de imagen verificada":"No se pudo verificar la descarga",v:REPAIR_V};
      step("Descargando imágenes originales");
    } else if (issue.repair === "cover" || issue.repair === "relink") {
      const film=issue.id.startsWith("film-cover:");
      const id=film?issue.id.slice("film-cover:".length):issue.seriesId;
      const w=film?state.films.find(x=>x.id===id):state.series.find(x=>x.id===id);
      if(w){
        const key=(film?"film:":"series:")+w.id;
        if(settledManual(traces[issue.id])){step("Pendiente de elegir ficha a mano");continue;}
        let resolved=attemptsByWork.get(key);
        if(!resolved){
          const {resolveMetadata}=await import("./diagnostic-repair");
          const requiresCover=fixable.some(i=>i.id===(film?"film-cover:":"cover:")+w.id);
          resolved=await resolveMetadata(targetFor(w),requiresCover,o.cancelled);
          attemptsByWork.set(key,resolved);
        }
        const {work,trace}=resolved;
        if(work&&!o.cancelled()){
          const patch=<T extends {id:string;title:string;malId?:number|null;anilistId?:number|null;cover:string|null}>(x:T):T=>{
            if(x.id!==w.id||x.title!==w.title||x.malId&&work.malId&&x.malId!==work.malId||x.anilistId&&work.anilistId&&x.anilistId!==work.anilistId)return x;
            return {...x,malId:x.malId??work.malId,anilistId:x.anilistId??work.anilistId,cover:x.cover??work.cover};
          };
          o.update(s=>{
            const conflict=[...s.series,...s.films].some(other=>other.id!==w.id&&(
              !w.malId&&work.malId&&other.malId===work.malId || !w.anilistId&&work.anilistId&&other.anilistId===work.anilistId));
            if(conflict){trace.result="Identificador ya vinculado a otra obra; revisión manual";return s;}
            return film?{...s,films:s.films.map(patch)}:{...s,series:s.series.map(patch)};
          });
          if(work.cover&&issue.repair==="cover"&&!trace.result.includes("otra obra")) {
            const ok=await repairPoster(work.cover).catch(()=>false);
            trace.attempts.push("Descarga de portada: "+(ok?"cabecera válida":await posterFailure(work.cover)));
          }
        }
        traces[issue.id]={...trace,attempts:[...trace.attempts]};
        if(issue.repair==="cover") traces[(film?"image-film:":"image-cache:")+w.id]=traces[issue.id]!;
      }
      step("Buscando metadatos de cada obra");
    } else if (issue.repair === "place") { if (issue.seriesId) toPlace.push(issue.seriesId); step("Asignando días"); }
    else if (issue.repair === "plan") { o.update((s) => pruneCatchUp(s, o.today)); step("Retirando plan vencido"); }
    else { needsRefresh = true; step("Preparando actualización"); }
  }
  const recent=Object.entries(traces).sort((a,b)=>b[1].at.localeCompare(a[1].at)).slice(0,500);
  await putCache(TRACE_KEY,Object.fromEntries(recent));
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

/** Estado de cada incidencia: distingue lo no comprobado, lo no disponible, lo reparable y lo que persiste tras intentarlo. */
export type IssueState = { kind: "unchecked" | "unavailable" | "manual" | "repairable" | "persistent"; label: string; attempts?: string[]; result?: string; at?: string; days?: number; cause?: string };
const UNCHECKED = ["sqlite-unavailable", "sqlite-check-failed", "catalog-unchecked", "cancelled", "live-empty"];
export function classifyIssue(i: DiagnosticIssue, trace?: RepairTrace, days = 0): IssueState {
  const extra = trace ? { attempts: trace.attempts, result: trace.result, at: trace.at, cause: repairCause(i.title, trace) } : { cause: repairCause(i.title) };
  if (UNCHECKED.includes(i.id.split(":")[0]!) || /^No comprobado/.test(trace?.result ?? "")) return { kind: "unchecked", label: "No comprobado", days, ...extra };
  if (/no disponible/i.test(trace?.result ?? "")) return { kind: "unavailable", label: "No disponible en las fuentes", days, ...extra };
  if (trace) return { kind: "persistent", label: "Persiste tras el intento de reparación", days, ...extra };
  if (days >= 3) return { kind: "persistent", label: `Persistente · ${days} días`, days };
  if (!i.repair) return { kind: "manual", label: "Revisión manual", days };
  return { kind: "repairable", label: "Reparable", days };
}
export async function issueStates(issues: DiagnosticIssue[]): Promise<Record<string, IssueState>> {
  const traces = (await getCache<Record<string, RepairTrace>>(TRACE_KEY)) ?? {};
  const history = (await getCache<Record<string, { days: number }>>("diag-history-v1")) ?? {};
  return Object.fromEntries(issues.filter((i) => i.severity !== "info").map((i) => [i.id, classifyIssue(i, traces[i.id], history[i.id]?.days ?? 0)]));
}
/** Tras elegir una ficha a mano, la incidencia deja de arrastrar el resultado del intento automático. */
export async function clearRepairTrace(ids: string[]) {
  const traces = (await getCache<Record<string, RepairTrace>>(TRACE_KEY)) ?? {};
  for (const id of ids) delete traces[id];
  await putCache(TRACE_KEY, traces);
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

/** Agrupa por tipo sin perder los casos individuales. Datos de obras autorizados por el propietario. */
export function issueReport(issues: DiagnosticIssue[]): ReportItem[] {
  const groups = new Map<string, ReportItem>();
  const rank = { info: 0, warning: 1, error: 2 } as const;
  for (const i of issues) {
    if (i.severity === "info" || i.id === "cancelled") continue;
    const type = i.id.split(":")[0] as ReportItem["type"];
    const g = groups.get(type);
    const c=i.case;
    const validId=(n?:number)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0?n:undefined;
    const entry:ReportCase = {...c,season:c?.season?.slice(0,40),screen:c?.screen?.slice(0,80),source:c?.source?.slice(0,120),title:c?.title?.slice(0,180),malId:validId(c?.malId),anilistId:validId(c?.anilistId),reason:(c?.reason??i.evidence??i.title).slice(0,400),attempts:c?.attempts?.slice(0,10).map(a=>a.slice(0,160)),result:c?.result?.slice(0,180)};
    if (!g) groups.set(type, { type, severity: i.severity, title: i.title, count: 1, evidence: i.evidence?.slice(0, 300), cases: [entry] });
    else groups.set(type, { ...g, count: g.count + 1, cases: [...(g.cases??[]),entry].slice(0,100), severity: rank[i.severity] > rank[g.severity] ? i.severity : g.severity });
  }
  return [...groups.values()];
}
export async function detailedIssueReport(issues: DiagnosticIssue[]) {
  const traces=(await getCache<Record<string,RepairTrace>>(TRACE_KEY))??{};
  const history=(await getCache<History>(HISTORY_KEY))??{};
  return issueReport(issues.map(i=>{
    const h=history[i.id];
    return {...i,case:{...i.case,reason:i.case?.reason??i.evidence??i.title,...(traces[i.id]??{}),at:traces[i.id]?.at??i.case?.at??new Date().toISOString(),
      first:h?.first,last:h?.last,state:(st=>st.cause?st.label+" · "+st.cause:st.label)(classifyIssue(i,traces[i.id],h?.days??0)).slice(0,80)}};
  }));
}
export async function sendIssueReport(issues: DiagnosticIssue[], persistent = false) {
  const list = await detailedIssueReport(issues);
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
