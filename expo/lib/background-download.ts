import { Platform } from "react-native";
import { getCache, putCache } from "./cache-db";
import { downloadInfo, type DownloadInfo } from "./local-catalog";
import { downloadOfflineCatalog, type Progress } from "./offline-download";
import { availableDeviceBytes, storePoster, savedPoster } from "./disk";
import { getNetworkMode, heavyDownloadsAllowed, networkReady } from "./network-policy";
import { episodes, profile, relatedWorks } from "./profile";
import { seasons } from "./artwork";
import { enqueueTranslation, resumeTranslationQueue, startGeminiTranslationQueue, enqueueGeminiTranslation, translationSettings } from "./translate";
import { downloadModels, mlkitAvailable } from "./mlkit";
import { getConnectivity } from "./connectivity";
import { aniQuery } from "./public-api";
import type { LiveInfo, Series, UserState } from "./types";

const STATUS_KEY = "background-download-status-v1";
const MIN_FREE_BYTES = 256 * 1024 * 1024;

export type BackgroundDownloadStatus = {
  state: "idle" | "running" | "complete" | "partial" | "blocked" | "unsupported";
  stage?: "catalog" | "images" | "details";
  /** Fichas (datos, reparto, equipo, episodios y relaciones) ya guardadas en el teléfono. */
  detailsDone?: number;
  detailsTotal?: number;
  done?: number;
  total?: number;
  catalog?: DownloadInfo;
  message?: string;
  startedAt?: number;
  finishedAt?: number;
  catalogCheckedAt?:number;
  failedImages?:number;
};

let running: Promise<BackgroundDownloadStatus> | undefined;

export async function backgroundDownloadStatus(): Promise<BackgroundDownloadStatus | undefined> {
  return getCache<BackgroundDownloadStatus>(STATUS_KEY);
}

async function saveStatus(next: BackgroundDownloadStatus): Promise<BackgroundDownloadStatus> {
  await putCache(STATUS_KEY, next);
  return next;
}

function imageUrls(state: UserState, live: Record<number, LiveInfo>): string[] {
  const out = new Set<string>();
  const add = (value?: string | null) => {
    if (value && /^https:\/\//i.test(value)) out.add(value);
  };
  for (const series of state.series) {
    if (series.kind === "liveaction") continue;
    add(series.cover);
    for (const part of seasons(series)) add(part.anilistId ? live[part.anilistId]?.cover : null);
  }
  for (const film of state.films) {
    if (film.type !== "live") add(film.cover);
  }
  for (const item of Object.values(live)) add(item.cover);
  return [...out];
}

function progressMessage(p: Progress): Partial<BackgroundDownloadStatus> {
  return {
    stage: "catalog",
    done: p.count,
    message: p.stage === "checking" ? "Comprobando edición del catálogo…" : p.stage === "downloading" ? "Descargando catálogo…" : "Importando catálogo…",
  };
}

const activePriority = (s: Series) => (s.status === "plan" && s.days.length ? 1 : 2);
/** Deja en la cola las sinopsis ya guardadas en el teléfono (sin red): primero las obras activas del calendario. */
export async function queueLibraryTranslations(state: UserState, live: Record<number, LiveInfo>) {
  for (const s of state.series) {
    if (s.kind === "liveaction" || s.status === "descartado") continue;
    for (const part of seasons(s)) {
      const l = part.anilistId ? live[part.anilistId] : undefined;
      if (l?.synopsis) await enqueueTranslation(l.synopsis, [s.title, l.title ?? ""], activePriority(s));
    }
  }
  await resumeTranslationQueue();
}

/** Queue every identified anime adaptation in the user library for a Gemini-first synopsis translation. */
export async function queueAllLibrarySynopsesWithGemini(state:UserState,live:Record<number,LiveInfo>,onProgress?:(progress:{done:number;total:number;queued:number;missing:number;failed:number;current?:string})=>void){
  const targets:Series[]=[];
  for(const s of state.series){
    if(s.kind==="liveaction")continue;
    const parts=seasons(s);
    if(parts.length>1&&parts.some(p=>p.anilistId||p.malId)){
      for(const p of parts)if(p.anilistId||p.malId)targets.push({...s,anilistId:p.anilistId??null,malId:p.malId??null});
    }else if(s.anilistId||s.malId)targets.push(s);
  }
  const unique=[...new Map<string,Series>(targets.map(s=>[String(s.malId??0)+":"+String(s.anilistId??0),s] as const)).values()];
  let done=0,queued=0,missing=0,failed=0;
  onProgress?.({done,total:unique.length,queued,missing,failed});
  for(const s of unique){
    try{
      const m=await profile(s,1,1,undefined,"info");
      const synopsis=m.description?.trim()||(s.anilistId?live[s.anilistId]?.synopsis?.trim():undefined);
      if(synopsis&&await enqueueGeminiTranslation(synopsis,[s.title,m.title?.romaji??"",m.title?.english??""],s.status==="plan"?1:2,false))queued++;
      else if(!synopsis)missing++;
    }catch{failed++;}
    done++;onProgress?.({done,total:unique.length,queued,missing,failed,current:s.title});
  }
  if(unique.length)void startGeminiTranslationQueue().catch(()=>undefined);
  onProgress?.({done,total:unique.length,queued,missing,failed});
  return {total:unique.length,queued,missing,failed};
}

/** Obras cuya ficha completa se guarda por adelantado, con los mismos identificadores que usa la pantalla de ficha. */
export function detailTargets(state: UserState, live: Record<number, LiveInfo>): Series[] {
  const out: Series[] = [];
  for (const s of state.series) {
    if (s.kind === "liveaction" || s.status === "descartado") continue;
    const parts = seasons(s);
    if (parts.length > 1 && parts.some((p) => p.anilistId || p.malId)) {
      for (const p of parts) if (p.anilistId || p.malId) out.push({ ...s, anilistId: p.anilistId ?? null, malId: p.malId ?? null });
    } else if (s.anilistId || s.malId) out.push({ ...s, malId: s.malId ?? (s.anilistId ? live[s.anilistId]?.malId ?? null : null) });
  }
  return out;
}

// Precarga incremental: lo que ya está vigente en la caché no vuelve a consultarse.
async function preloadDetails(state: UserState, live: Record<number, LiveInfo>, report: (done: number, total: number) => Promise<void>) {
  const targets = detailTargets(state, live);
  const started = Date.now();
  let done = 0, failures = 0;
  const related = new Map<number, string[]>();
  for (const s of targets) {
    if (!heavyDownloadsAllowed() || failures >= 6 || Date.now() - started > 10 * 60000) break;
    const finished = s.kind === "finalizado";
    const priority = activePriority(s);
    const jobs: (() => Promise<unknown>)[] = [
      // Las sinopsis entran en la cola de traducción (primero las obras activas del calendario); abrir la ficha no vuelve a traducir.
      () => profile(s, 1, 1, undefined, "info").then(async (m) => { await enqueueTranslation(m.description, [s.title, m.title?.romaji ?? "", m.title?.english ?? ""], priority); const l = s.anilistId ? live[s.anilistId] : undefined; if (l?.synopsis) await enqueueTranslation(l.synopsis, [s.title, l.title ?? ""], priority); }),
      () => profile(s, 1, 1, undefined, "cast").then(async (m) => {
        // Retratos originales del reparto principal, para verlos sin conexión.
        for (const edge of (m.characters?.edges ?? []).slice(0, 6)) {
          for (const url of [edge.node.image?.large, edge.voiceActors?.[0]?.image?.large]) if (url && heavyDownloadsAllowed()) await storePoster(url).catch(() => url);
        }
      }),
      () => profile(s, 1, 1, undefined, "staff"),
    ];
    if (s.malId) jobs.push(() => episodes(s.malId!, 1, finished));
    if (s.anilistId) jobs.push(() => relatedWorks(s.anilistId!).then((list) => { for (const r of list) related.set(r.node.id, [r.node.title.romaji ?? "", r.node.title.english ?? ""]); }));
    let ok = true;
    for (const job of jobs) {
      try { await job(); failures = 0; } catch { ok = false; failures++; if (failures >= 6) break; }
    }
    if (ok) done++;
    await report(done, targets.length);
  }
  await queueRelated(related).catch(() => undefined);
  return { done, total: targets.length };
}

/** Descripciones de las obras relacionadas, pedidas en lotes de 50 y dejadas en la cola con prioridad baja. */
async function queueRelated(related: Map<number, string[]>) {
  const ids = [...related.keys()].slice(0, 300);
  for (let i = 0; i < ids.length && heavyDownloadsAllowed(); i += 50) {
    const d = await aniQuery<{ Page: { media: { id: number; description?: string | null }[] } }>("query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){id description(asHtml:false)}}}", { ids: ids.slice(i, i + 50) });
    for (const m of d.Page.media) await enqueueTranslation(m.description, related.get(m.id) ?? [], 3);
  }
}

async function run(state: UserState, live: Record<number, LiveInfo>): Promise<BackgroundDownloadStatus> {
  if (Platform.OS === "web") return saveStatus({ state: "unsupported", message: "La descarga automática requiere la compilación móvil." });
  await networkReady();
  if(getNetworkMode()==="offline")return (await backgroundDownloadStatus())??{state:"idle",message:"Sin conexión por preferencia."};
  if(!heavyDownloadsAllowed())return (await backgroundDownloadStatus())??{state:"idle",message:"En espera de Wi-Fi o de conexión."};
  const previous=await backgroundDownloadStatus();
  const free = availableDeviceBytes();
  if (free !== undefined && free < MIN_FREE_BYTES) {
    return saveStatus({ state: "blocked", message: "Se protegió el espacio libre del teléfono; hay menos de 256 MiB disponibles.", finishedAt: Date.now() });
  }

  // Modelos del traductor local: la descarga automática solo ocurre con Wi-Fi confirmado; con datos móviles queda el botón de Ajustes.
  const net = getConnectivity();
  if (mlkitAvailable && net.known && net.wifi && (await translationSettings()).auto) void downloadModels(true).catch(() => undefined);
  void resumeTranslationQueue().catch(() => undefined);

  const startedAt = Date.now();
  let current: BackgroundDownloadStatus = await saveStatus({ state: "running", stage: "catalog", startedAt, message: "Preparando descarga en segundo plano…" });
  let catalog: DownloadInfo | undefined = await downloadInfo();
  let checkedAt=previous?.catalogCheckedAt??0;
  let catalogError = "";
  let catalogCheckError = "";
  const previousCatalog = catalog;
  let lastWrite = 0;
  try {
    // La función comprueba la edición publicada y sale sin descargar si ya está vigente.
    if(!catalog||catalog.formatVersion!==3||Date.now()-checkedAt>=86400000){
    catalog = await downloadOfflineCatalog((p) => {
      current = { ...current, ...progressMessage(p) };
      if (Date.now() - lastWrite > 500 || p.stage !== "importing") {
        lastWrite = Date.now();
        void saveStatus(current);
      }
    });
    checkedAt=Date.now();
    }
  } catch (error) {
    if (previousCatalog) catalogCheckError = error instanceof Error ? error.message : "No se pudo comprobar una edición nueva.";
    else catalogError = error instanceof Error ? error.message : "No se pudo descargar el catálogo.";
  }
  if (catalog) current = { ...current, catalog, stage: "images", message: "Guardando imágenes conocidas…" };
  else current = { ...current, stage: "images", message: catalogError || "Catálogo no disponible; se conserva la información anterior." };
  await saveStatus(current);

  const urls = imageUrls(state, live);
  let done = 0,failedImages=0;
  for (let i = 0; i < urls.length; i += 3) {
    if(!heavyDownloadsAllowed())break;
    const batch=urls.slice(i,i+3);
    const results=await Promise.all(batch.map(url=>savedPoster(url)!==url?Promise.resolve(savedPoster(url)):storePoster(url).catch(()=>url)));
    done+=results.filter((r,i)=>r!==batch[i]).length;
    failedImages+=results.filter((r,i)=>r===batch[i]).length;
    current = { ...current, stage: "images", done, total: urls.length, message: `Guardando imágenes ${done}/${urls.length}…` };
    if (i+3>=urls.length || i % 9 === 0) await saveStatus(current);
  }

  current = { ...current, stage: "details", message: "Guardando fichas completas…" };
  await saveStatus(current);
  const details = await preloadDetails(state, live, async (n, total) => {
    current = { ...current, stage: "details", detailsDone: n, detailsTotal: total, message: `Guardando fichas completas ${n}/${total}…` };
    await saveStatus(current);
  }).catch(() => ({ done: 0, total: 0 }));
  current = { ...current, detailsDone: details.done, detailsTotal: details.total };

  const partial = !!catalogError||!!catalogCheckError||done!==urls.length||details.done!==details.total;
  return saveStatus({
    ...current,
    state: partial ? "partial" : "complete",
    catalog,
    done,
    total: urls.length,
    catalogCheckedAt:checkedAt,failedImages,
    message: catalogError||catalogCheckError||(partial?`Imágenes guardadas: ${done}/${urls.length} · fichas completas: ${details.done}/${details.total}. Lo pendiente se reintenta en la próxima sesión.`:"Descarga en segundo plano completada."),
    finishedAt: Date.now(),
  });
}

export function startBackgroundDownload(state: UserState, live: Record<number, LiveInfo>): Promise<BackgroundDownloadStatus> {
  if (running) return running;
  running = run(state, live).catch((error) => saveStatus({
    state: "partial",
    message: error instanceof Error ? error.message : "La descarga en segundo plano terminó con errores.",
    finishedAt: Date.now(),
  })).finally(() => { running = undefined; });
  return running;
}

