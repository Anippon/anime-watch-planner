import { Platform } from "react-native";
import { getCache, putCache } from "./cache-db";
import { downloadInfo, type DownloadInfo } from "./local-catalog";
import { downloadOfflineCatalog, type Progress } from "./offline-download";
import { availableDeviceBytes, storePoster } from "./disk";
import { seasons } from "./artwork";
import type { LiveInfo, UserState } from "./types";

const STATUS_KEY = "background-download-status-v1";
const MIN_FREE_BYTES = 256 * 1024 * 1024;

export type BackgroundDownloadStatus = {
  state: "idle" | "running" | "complete" | "partial" | "blocked" | "unsupported";
  stage?: "catalog" | "images";
  done?: number;
  total?: number;
  catalog?: DownloadInfo;
  message?: string;
  startedAt?: number;
  finishedAt?: number;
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

async function run(state: UserState, live: Record<number, LiveInfo>): Promise<BackgroundDownloadStatus> {
  if (Platform.OS === "web") return saveStatus({ state: "unsupported", message: "La descarga automática requiere la compilación móvil." });
  const free = availableDeviceBytes();
  if (free !== undefined && free < MIN_FREE_BYTES) {
    return saveStatus({ state: "blocked", message: "Se protegió el espacio libre del teléfono; hay menos de 256 MiB disponibles.", finishedAt: Date.now() });
  }

  const startedAt = Date.now();
  let current: BackgroundDownloadStatus = await saveStatus({ state: "running", stage: "catalog", startedAt, message: "Preparando descarga en segundo plano…" });
  let catalog: DownloadInfo | undefined = await downloadInfo();
  let catalogError = "";
  let catalogCheckError = "";
  const previousCatalog = catalog;
  let lastWrite = 0;
  try {
    // La función comprueba la edición publicada y sale sin descargar si ya está vigente.
    catalog = await downloadOfflineCatalog((p) => {
      current = { ...current, ...progressMessage(p) };
      if (Date.now() - lastWrite > 500 || p.stage !== "importing") {
        lastWrite = Date.now();
        void saveStatus(current);
      }
    });
  } catch (error) {
    if (previousCatalog) catalogCheckError = error instanceof Error ? error.message : "No se pudo comprobar una edición nueva.";\n    else catalogError = error instanceof Error ? error.message : "No se pudo descargar el catálogo.";
  }
  if (catalog) current = { ...current, catalog, stage: "images", message: "Guardando imágenes conocidas…" };
  else current = { ...current, stage: "images", message: catalogError || "Catálogo no disponible; se conserva la información anterior." };
  await saveStatus(current);

  const urls = imageUrls(state, live);
  let done = 0;
  for (let i = 0; i < urls.length; i += 3) {
    await Promise.all(urls.slice(i, i + 3).map((url) => storePoster(url).catch(() => url)));
    done += Math.min(3, urls.length - i);
    current = { ...current, stage: "images", done, total: urls.length, message: `Guardando imágenes ${done}/${urls.length}…` };
    if (done === urls.length || done % 9 === 0) await saveStatus(current);
  }

  const partial = !!catalogError;
  return saveStatus({
    ...current,
    state: partial ? "partial" : "complete",
    catalog,
    done,
    total: urls.length,
    message: partial ? catalogError : catalogCheckError ? "Catálogo local disponible; no se pudo comprobar una edición nueva." : "Descarga en segundo plano completada.",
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
