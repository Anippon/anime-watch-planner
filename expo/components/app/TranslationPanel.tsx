import { useStore } from "@/lib/app-store";
import { useCallback, useEffect, useState } from "react";
import { TextInput } from "react-native";
import { useThemeColors } from "@/lib/theme";
import { useLovableSession } from "@/lib/lovable-auth-phone";
import { hasGuestPair, refreshAgentConfig, translateCandidate, type AgentConfig, type AgentProposal } from "@/lib/agent-client";
import { ActivityIndicator, Linking, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { queueAllLibrarySynopsesWithGemini } from "@/lib/background-download";
import { MODEL_ESTIMATE_BYTES, MODEL_NAMES, deleteModel, downloadModels, mlkitAvailable, modelBytes, modelError, modelStates, subscribeModels, type ModelLang, type Models } from "@/lib/mlkit";
import { getWifiOnly, heavyDownloadsAllowed } from "@/lib/network-policy";
import {
  DAILY_CHARS, LOCAL_PROVIDER, ONLINE_PROVIDER, cancelTranslationQueue, continueTranslationQueue, pauseTranslationQueue, queueStatus, resumeTranslationQueue,
  setTranslationSettings, storageSelfTest, subscribeTranslation, translationOverview, type QueueStatus, type TranslationOverview,
} from "@/lib/translate";

const mb = (bytes: number) => (bytes / 1048576).toLocaleString("es-CL", { maximumFractionDigits: 1 }) + " MB";
const STATE: Record<Models[ModelLang], string> = { installed: "Disponible sin conexión", missing: "Sin descargar", downloading: "Descargando…", failed: "La descarga falló", unavailable: "No disponible en esta instalación" };
const Note = ({ children }: { children: string }) => <Text className="text-[13px] text-muted-foreground">{children}</Text>;
const trialInputClass = "rounded-control bg-secondary px-3 py-3 min-h-[44px]";

/** Ajustes → Idioma: traductor local, modelos, cola de la biblioteca, respaldo en línea y estado del guardado. */
export function TranslationPanel() {
  const session = useLovableSession();
  const owner = session.status === "signedIn" ? session.user.id : null;
  const colors = useThemeColors();
  const [trialTitle, setTrialTitle] = useState("");
  const [trialText, setTrialText] = useState("");
  const [agentConfig, setAgentConfig] = useState<AgentConfig>();
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [trialResults, setTrialResults] = useState<Record<string, AgentProposal>>({});
  const [trialStatus, setTrialStatus] = useState("");
  const [trialBusy, setTrialBusy] = useState<"catalog"|"compare"|null>(null);

  const toast = useToast();
  const { update, state, ctx } = useStore();
  const [info, setInfo] = useState<TranslationOverview>();
  const [queue, setQueue] = useState<QueueStatus>(queueStatus());
  const [models, setModels] = useState<Models>();
  const [bytes, setBytes] = useState<number>();
  const [check, setCheck] = useState<{ sqlite: boolean; backup: boolean }>();
  const [geminiJob,setGeminiJob]=useState<{running:boolean;done:number;total:number;message?:string}>({running:false,done:0,total:0});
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
      <Text className="text-[15px] font-bold">Traducción por lote con Gemini</Text>
      <Note>Recorre las adaptaciones de anime identificadas de tu biblioteca —calendario, banca, descartadas y finalizadas—, busca la sinopsis disponible en las fuentes de la app y la traduce con Gemini como primera opción. Cada sinopsis se guarda en el teléfono; las ya traducidas por Gemini se omiten. Cada tramo enviado cuenta como una solicitud, así que un lote grande puede continuar otro día si llega al límite gratuito.</Note>
      <Button disabled={!state||geminiJob.running} onPress={()=>void (async()=>{
        let linked=false;try{linked=await hasGuestPair();}catch{/* Secure storage unavailable. */}
        if(!linked){toast.show({message:"Vincula primero la IA en Cuenta y ajustes."});return;}
        if(!state){toast.show({message:"La biblioteca todavía está cargando."});return;}
        setGeminiJob({running:true,done:0,total:state.series.length});
        try{
          const result=await queueAllLibrarySynopsesWithGemini(state,ctx.live,(done,total)=>setGeminiJob(old=>({...old,done,total})));
          const message="Revisadas "+result.total+"; "+result.queued+" nuevas traducciones a la cola"+(result.missing?"; "+result.missing+" sin sinopsis disponible":"")+(result.failed?"; "+result.failed+" fichas no respondieron":"")+"."; 
          setGeminiJob({running:false,done:result.total,total:result.total,message});toast.show({message});
        }catch(e){const message=e instanceof Error?e.message:"No se pudo preparar el lote.";setGeminiJob(old=>({...old,running:false,message}));toast.show({message});}
      })()}>{geminiJob.running?"Preparando lote de sinopsis…":"Traducir sinopsis de mi biblioteca con Gemini"}</Button>
      {geminiJob.running||geminiJob.message?<Note>{geminiJob.running?"Buscando sinopsis: "+geminiJob.done+" de "+geminiJob.total+". La traducción continúa en la cola guardada del teléfono.":String(geminiJob.message??"")}</Note>:null}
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
      <Text className="text-[15px] font-bold">Comparar traducciones con modelos gratuitos</Text>
      <Note>Prueba el mismo texto japonés con hasta tres modelos del servicio de IA integrada. La comparación se ejecuta solo cuando la solicitas. No guarda el resultado, no modifica traducciones de la biblioteca y no cambia el traductor automático. Cada modelo consultado usa una cuota gratuita del servicio.</Note>
      <TextInput className={trialInputClass} style={{color:colors.foreground}} accessibilityLabel="Título para identificar la prueba" placeholder="Título o serie (opcional)" placeholderTextColor="#888" value={trialTitle} onChangeText={setTrialTitle} maxLength={250}/>
      <TextInput className={trialInputClass} style={{color:colors.foreground,minHeight:120,textAlignVertical:"top"}} accessibilityLabel="Texto original en japonés" placeholder="Pega aquí el texto original en japonés" placeholderTextColor="#888" value={trialText} onChangeText={setTrialText} multiline maxLength={5000}/>
      <Button disabled={session.status==="loading"||trialBusy!==null} accessibilityState={{disabled:session.status==="loading"||trialBusy!==null,busy:trialBusy==="catalog"}} onPress={()=>void (async()=>{
        setTrialBusy("catalog");setTrialStatus("");
        try{const config=await refreshAgentConfig(owner);setAgentConfig(config);setSelectedModels(old=>old.filter(key=>config.models.some(m=>m.provider+"/"+m.id===key)));setTrialStatus(config.models.length?config.models.length+" modelos gratuitos disponibles. Elige hasta tres para compararlos.":"El servidor no tiene modelos gratuitos habilitados.");}
        catch(e){setTrialStatus(e instanceof Error?e.message:"No se pudo cargar el catálogo de modelos.");}
        finally{setTrialBusy(null);}
      })()}>{trialBusy==="catalog"?"Cargando modelos…":"Cargar modelos gratuitos"}</Button>
      {agentConfig?<View className="gap-inline">
        <Note>{agentConfig.models.length+" modelos gratuitos habilitados en el servicio."}</Note>
        {agentConfig.models.map(model=>{
          const key=model.provider+"/"+model.id, active=selectedModels.includes(key);
          return <Button key={key} variant={active?"tinted":"ghost"} disabled={trialBusy!==null||(!active&&selectedModels.length>=3)} onPress={()=>{
            setSelectedModels(old=>active?old.filter(item=>item!==key):old.length<3?[...old,key]:old);
            setTrialResults(old=>{const next={...old};delete next[key];return next;});
          }}>{(active?"✓ ":"")+model.provider+" · "+model.label}</Button>;
        })}
      </View>:null}
      <Button variant="tinted" disabled={trialBusy!==null||selectedModels.length===0||!trialText.trim()||session.status==="loading"} accessibilityState={{disabled:trialBusy!==null||selectedModels.length===0||!trialText.trim()||session.status==="loading",busy:trialBusy==="compare"}} onPress={()=>void (async()=>{
        setTrialBusy("compare");setTrialStatus("");setTrialResults({});
        const results:Record<string,AgentProposal>={},errors:string[]=[];
        for(const key of selectedModels){
          const model=agentConfig?.models.find(item=>item.provider+"/"+item.id===key);
          if(!model)continue;
          try{results[key]=await translateCandidate(trialTitle,trialText,key,owner);setTrialResults({...results});}
          catch(e){errors.push(model.provider+" · "+model.label+": "+(e instanceof Error?e.message:"falló la consulta"));}
        }
        setTrialStatus(errors.length?errors.join(" · "):"Comparación terminada.");
        setTrialBusy(null);
      })()}>{trialBusy==="compare"?"Comparando modelos…":"Comparar traducciones"}</Button>
      {trialBusy==="compare"?<View className="flex-row items-center gap-inline"><ActivityIndicator color={colors.foreground}/><Note>Consultando uno por uno; puede tardar y cada consulta consume cuota.</Note></View>:null}
      {trialStatus?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-[13px] text-muted-foreground">{trialStatus}</Text>:null}
      {selectedModels.map(key=>{
        const model=agentConfig?.models.find(item=>item.provider+"/"+item.id===key), result=trialResults[key];
        if(!model||!result)return null;
        return <View key={key} className="gap-inline rounded-control bg-secondary p-item">
          <Text className="font-bold">{model.provider+" · "+model.label}</Text>
          <Text>{result.reply}</Text>
          {result.uncertainty?<Note>{"Incertidumbre indicada por el modelo: "+result.uncertainty}</Note>:null}
          <Note>{result.remaining+" intentos diarios restantes según el servidor."}</Note>
        </View>;
      })}

    </View>
  );
}

