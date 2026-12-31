import { useStore } from "@/lib/app-store";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { MODEL_ESTIMATE_BYTES, MODEL_NAMES, deleteModel, downloadModels, mlkitAvailable, modelBytes, modelError, modelStates, subscribeModels, type ModelLang, type Models } from "@/lib/mlkit";
import { getWifiOnly, heavyDownloadsAllowed } from "@/lib/network-policy";
import {
  DAILY_CHARS, LOCAL_PROVIDER, ONLINE_PROVIDER, cancelTranslationQueue, continueTranslationQueue, pauseTranslationQueue, queueStatus, resumeTranslationQueue,
  setTranslationSettings, storageSelfTest, subscribeTranslation, translationOverview, type QueueStatus, type TranslationOverview,
} from "@/lib/translate";

const mb = (bytes: number) => (bytes / 1048576).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " MB";
const STATE: Record<Models[ModelLang], string> = { installed: "Disponible sin conexión", missing: "Sin descargar", downloading: "Descargando…", failed: "La descarga falló", unavailable: "No disponible en esta instalación" };
const Note = ({ children }: { children: string }) => <Text className="text-[13px] text-muted-foreground">{children}</Text>;

/** Ajustes → Idioma: traductor local, modelos, cola de la biblioteca, respaldo en línea y estado del guardado. */
export function TranslationPanel() {
  const toast = useToast();
  const { update } = useStore();
  const [info, setInfo] = useState<TranslationOverview>();
  const [queue, setQueue] = useState<QueueStatus>(queueStatus());
  const [models, setModels] = useState<Models>();
  const [bytes, setBytes] = useState<number>();
  const [check, setCheck] = useState<{ sqlite: boolean; backup: boolean }>();
  const refresh = useCallback(async () => {
    const [o, m] = await Promise.all([translationOverview(), modelStates(true)]);
    setInfo(o); setQueue(o.queue); setModels(m); setBytes(modelBytes());
  }, []);
  useEffect(() => {
    void refresh();
    let state = queueStatus().state;
    const a = subscribeTranslation(() => { const q = queueStatus(); setQueue(q); if (q.state !== state) { state = q.state; void refresh(); } });
    const b = subscribeModels(() => void refresh());
    return () => { a(); b(); };
  }, [refresh]);

  const s = info?.settings;
  const remember = (next: Parameters<typeof setTranslationSettings>[0]) => update(state => ({
    ...state, personalPreferences: { ...state.personalPreferences, translation: { ...state.personalPreferences?.translation, ...next } },
  }));
  const set = (next: Parameters<typeof setTranslationSettings>[0]) => {
    remember(next);
    void setTranslationSettings(next).then(() => { if (next.auto) void resumeTranslationQueue(); return refresh(); });
  };
  const missing = models ? (["es", "ja"] as const).filter((l) => models[l] === "missing" || models[l] === "failed") : [];
  const downloading = !!models && (models.es === "downloading" || models.ja === "downloading");
  const ready = models ? (["es", "ja"] as const).filter((l) => models[l] === "installed").length : 0;
  const download = () => {
    if (!heavyDownloadsAllowed()) { toast.show({ message: getWifiOnly() ? "Tienes «solo Wi-Fi» activado: los modelos se descargarán al conectarte a Wi-Fi." : "Sin conexión: los modelos se descargarán cuando vuelva." }); return; }
    void downloadModels(getWifiOnly()).then((m) => { const bad = (["es", "ja"] as const).filter((l) => m[l] !== "installed"); toast.show({ message: bad.length ? "No se pudo descargar: " + bad.map((l) => MODEL_NAMES[l]).join(" y ") + ". Puedes reintentar." : "Modelos listos: ya se puede traducir sin conexión." }); });
  };
  const queueText = queue.state === "running" ? "Traduciendo la biblioteca…" : queue.state === "paused" ? "En pausa" : queue.state === "waiting" ? "En espera" : queue.pending ? "Pendiente de empezar" : "Al día";

  return (
    <View className="gap-item rounded-card bg-card p-inset">
      <Text className="text-[17px] font-bold">Idioma</Text>
      <Note>Las sinopsis, descripciones y biografías se muestran en español. Lo que la fuente no trae en español se traduce una sola vez y queda guardado para siempre en este teléfono; solo se vuelve a traducir si el texto original cambia o si tú lo pides. Los nombres propios y los títulos en rōmaji no se traducen.</Note>
      <Button variant={s?.auto ? "tinted" : "ghost"} disabled={!s} onPress={() => set({ auto: !s?.auto })}>{s?.auto === false ? "Traducción automática: desactivada" : "Traducción automática: activada"}</Button>

      <Text className="text-[15px] font-bold">Traductor en el teléfono ({LOCAL_PROVIDER})</Text>
      {mlkitAvailable ? <>
        <Note>Traduce sin conexión, sin cuenta y sin límite diario. Necesita descargar una vez los modelos de español y japonés (el inglés ya viene incluido). El japonés se traduce en dos pasos locales: japonés→inglés→español.</Note>
        {models ? (Object.keys(MODEL_NAMES) as ModelLang[]).map((l) => (
          <View key={l} className="flex-row items-center gap-inline">
            <Text className="flex-1 text-[15px]">{MODEL_NAMES[l]}{l === "en" ? " · incluido" : ""}</Text>
            {models[l] === "downloading" ? <ActivityIndicator /> : null}
            <Text className="text-[13px] text-muted-foreground">{STATE[models[l]]}</Text>
          </View>
        )) : <View className="min-h-[44px] rounded-control bg-muted" />}
        {downloading ? <Note>{`Descarga en curso: ${ready} de 2 modelos listos. Google no informa el porcentaje de cada modelo; puedes seguir usando la app.`}</Note> : null}
        {models && (["es", "ja"] as const).some((l) => models[l] === "failed") ? <Note>{"Último error de descarga: " + ((["es", "ja"] as const).map((l) => modelError(l)).find(Boolean) ?? "desconocido")}</Note> : null}
        <Note>{bytes !== undefined && bytes > 0 ? `Espacio ocupado por los modelos: ${mb(bytes)} (medido en este teléfono).` : `Espacio ocupado por los modelos: unos ${mb(ready * MODEL_ESTIMATE_BYTES)} (${ready} descargados × ~30 MB según Google; no se pudo medir aquí).`}</Note>
        {missing.length && !downloading ? <Button onPress={download}>{"Descargar " + missing.map((l) => MODEL_NAMES[l].toLowerCase()).join(" y ")}</Button> : null}
        {models && !downloading ? (["es", "ja"] as const).filter((l) => models[l] === "installed").map((l) => (
          <Button key={l} variant="ghost" onPress={() => void deleteModel(l).then((ok) => toast.show({ message: ok ? `Modelo de ${MODEL_NAMES[l].toLowerCase()} borrado. Las traducciones guardadas se conservan.` : "No se pudo borrar el modelo." }))}>{`Borrar modelo de ${MODEL_NAMES[l].toLowerCase()}`}</Button>
        )) : null}
      </> : <Note>Esta instalación todavía no incluye el traductor local: llega con el APK nuevo. Hasta entonces se usa el respaldo en línea, si está activado, y lo ya traducido sigue disponible.</Note>}

      <Text className="text-[15px] font-bold">Biblioteca</Text>
      <Note>{`${info?.saved ? info.saved.rows.toLocaleString("es-CL") + " traducciones guardadas (" + mb(info.saved.bytes) + ")" : "Traducciones guardadas: sin base de datos local en esta vista"}${info?.savedInBackup ? ` · ${info.savedInBackup} en el almacenamiento de respaldo` : ""}.`}</Note>
      <Note>{`${queueText} · ${queue.pending.toLocaleString("es-CL")} pendientes · ${queue.done.toLocaleString("es-CL")} traducidas en esta sesión${queue.failed ? ` · ${queue.failed} descartadas tras 3 intentos` : ""}.`}</Note>
      {queue.message && queue.state !== "running" ? <Note>{queue.message}</Note> : null}
      <View className="flex-row flex-wrap gap-inline">
        {queue.state === "running" ? <Button variant="tinted" onPress={() => { remember({queuePaused:true}); void pauseTranslationQueue().then(refresh); }}>Pausar</Button>
          : queue.pending ? <Button variant="tinted" onPress={() => { remember({queuePaused:false}); void continueTranslationQueue().then(refresh); }}>{queue.state === "paused" ? "Reanudar" : "Traducir ahora"}</Button> : null}
        {queue.pending ? <Button variant="ghost" onPress={() => void cancelTranslationQueue().then(refresh)}>Cancelar pendientes</Button> : null}
      </View>

      <Text className="text-[15px] font-bold">Respaldo en línea ({ONLINE_PROVIDER})</Text>
      <Note>{`Opcional y gratuito. Solo se usa cuando el traductor del teléfono no puede (sin modelos o APK anterior). Hoy: ${(info?.quota.used ?? 0).toLocaleString("es-CL")} de ${DAILY_CHARS.toLocaleString("es-CL")} caracteres. Este límite no afecta al traductor del teléfono ni a lo ya guardado.`}</Note>
      <Button variant={s?.fallback ? "tinted" : "ghost"} disabled={!s} onPress={() => set({ fallback: !s?.fallback })}>{s?.fallback === false ? "Respaldo en línea: desactivado" : "Respaldo en línea: activado"}</Button>

      <Text className="text-[15px] font-bold">Guardado</Text>
      <Note>{(info?.failures.length ? `Errores de guardado registrados: ${info.failures.length}. Último: ${new Date(info.failures[0]!.at).toLocaleString("es-CL")} (${info.failures[0]!.where === "ambos" ? "no se guardó en ningún almacenamiento" : "falló la base de datos; se guardó en el respaldo"}).` : "Sin errores de guardado registrados.") + (info?.health.lastError ? ` Detalle: ${info.health.lastError}.` : "")}</Note>
      {check ? <Text accessibilityRole="alert" className="text-[13px] text-muted-foreground">{`Base de datos local: ${check.sqlite ? "escribe y relee bien" : "no disponible o con fallo"} · almacenamiento de respaldo: ${check.backup ? "escribe y relee bien" : "con fallo"}.`}</Text> : null}
      <Button variant="ghost" onPress={() => void storageSelfTest().then((r) => { setCheck(r); return refresh(); })}>Comprobar almacenamiento</Button>

      <Note>Las traducciones hechas en el teléfono son traducciones automáticas de Google (ML Kit) y pueden contener errores; el texto original siempre queda disponible.</Note>
      <Button variant="ghost" onPress={() => void Linking.openURL("https://translate.google.com")}>Acerca de Google Translate</Button>
    </View>
  );
}

