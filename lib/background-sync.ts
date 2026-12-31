// Trabajo en segundo plano real de Android (WorkManager): el sistema decide el momento,
// como mínimo cada 15 minutos y normalmente con menos frecuencia. No es una ejecución exacta
// ni continua: Android puede aplazarla por batería, red o si el usuario fuerza el cierre de la app.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type * as BackgroundTaskModule from "expo-background-task";
import type * as TaskManagerModule from "expo-task-manager";

import { getCache, putCache } from "./cache-db";
import { readDisk, storePoster, writePublicDisk } from "./disk";
import { heavyDownloadsAllowed, networkReady } from "./network-policy";
import { toISO } from "./schedule";
import { syncLive } from "./sync";
import type { LiveInfo, UserState } from "./types";

const native = Platform.OS !== "web" && !!requireOptionalNativeModule("ExpoBackgroundTask") && !!requireOptionalNativeModule("ExpoTaskManager");
const BackgroundTask: typeof BackgroundTaskModule | null = native ? require("expo-background-task") : null;
const TaskManager: typeof TaskManagerModule | null = native ? require("expo-task-manager") : null;

export const BACKGROUND_TASK = "mi-anime-sync";
export const LAST_KEY_POINTER = "mi-anime:last-state-key";
const LIVE_KEY = "mi-anime:live";
const STATUS_KEY = "background-task-status-v1";
export interface BackgroundTaskStatus { at: number; ok: boolean; message: string }
export const backgroundTaskAvailable = native;

/** Actualiza en silencio emisión, retrasos y portadas. Solo escribe la caché pública: nunca toca el calendario ni el progreso. */
export async function runBackgroundSync(): Promise<BackgroundTaskStatus> {
  const finish = async (ok: boolean, message: string) => { const s = { at: Date.now(), ok, message }; await putCache(STATUS_KEY, s); return s; };
  try {
    await networkReady();
    if (!heavyDownloadsAllowed()) return finish(true, "Omitido: sin conexión permitida (modo sin conexión o solo Wi-Fi).");
    const key = await AsyncStorage.getItem(LAST_KEY_POINTER);
    const raw = key ? await AsyncStorage.getItem(key) : null;
    if (!raw) return finish(true, "Omitido: aún no hay calendario guardado en el teléfono.");
    const doc = JSON.parse(raw) as { local?: UserState } | UserState;
    const state = ("local" in doc && doc.local ? doc.local : doc) as UserState;
    if (!Array.isArray(state.series)) return finish(false, "Calendario local ilegible.");
    const cached = (await readDisk<{ at: number; data: Record<number, LiveInfo> }>(LIVE_KEY)) ?? { at: 0, data: {} };
    const r = await syncLive(state, toISO(new Date()), { live: cached.data, mal: {} }, { onPatch: () => undefined });
    const partial = !!r.warnings?.length;
    // Una respuesta parcial no se marca como actualización completa: la app reintenta al abrirse.
    await writePublicDisk(LIVE_KEY, { at: partial ? cached.at : Date.now(), data: r.live });
    const fresh = Object.values(r.live).map((l) => l.cover).filter((u): u is string => !!u && !Object.values(cached.data).some((old) => old.cover === u)).slice(0, 30);
    for (const url of fresh) await storePoster(url).catch(() => undefined);
    return finish(!partial, partial ? "Actualización parcial: " + r.warnings!.join(" ") : `Datos en vivo actualizados · ${fresh.length} portadas nuevas.`);
  } catch (error) {
    return finish(false, error instanceof Error ? error.message : "No se pudo actualizar en segundo plano.");
  }
}

// Debe definirse al cargar el módulo: Android puede iniciar la app solo para ejecutar la tarea.
if (TaskManager && BackgroundTask && !TaskManager.isTaskDefined(BACKGROUND_TASK)) {
  TaskManager.defineTask(BACKGROUND_TASK, async () => {
    const status = await runBackgroundSync();
    return status.ok ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  });
}

/** Pide a Android que ejecute la actualización cada ~6 horas cuando le convenga. */
export async function registerBackgroundSync(): Promise<boolean> {
  if (!BackgroundTask || !TaskManager) return false;
  try {
    if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return false;
    if (!(await TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK))) await BackgroundTask.registerTaskAsync(BACKGROUND_TASK, { minimumInterval: 360 });
    return true;
  } catch { return false; }
}
export const backgroundTaskStatus = () => getCache<BackgroundTaskStatus>(STATUS_KEY);
export interface BackgroundSystemCheck { supported: boolean; available?: boolean; registered?: boolean; status?: string; error?: string }
/** Lee disponibilidad y registro real de Android sin ejecutar ni reprogramar la tarea. */
export async function inspectBackgroundSystem(): Promise<BackgroundSystemCheck> {
  if (!BackgroundTask || !TaskManager) return { supported: false };
  try {
    const [status, registered] = await Promise.all([
      BackgroundTask.getStatusAsync(),
      TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK),
    ]);
    return {
      supported: true,
      available: status === BackgroundTask.BackgroundTaskStatus.Available,
      registered,
      status: String(status),
    };
  } catch (error) {
    return { supported: true, error: error instanceof Error ? error.message : "No se pudo leer el estado de Android." };
  }
}

