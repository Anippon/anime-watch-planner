import * as WebBrowser from "expo-web-browser";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { File } from "expo-file-system";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { Alert, Linking, Platform, Pressable, ScrollView, Share, TextInput, useWindowDimensions, View } from "react-native";

import { authMessage } from "@/components/app/Welcome";
import { Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cacheDatabaseUsage } from "@/lib/cache-db";
import { availableDeviceBytes, persistentImageUsage } from "@/lib/disk";
import { backgroundDownloadStatus } from "@/lib/background-download";
import { useStore } from "@/lib/app-store";
import { signIn, signOut, useLovableSession } from "@/lib/lovable-auth-phone";
import { getNetworkMode, getWifiOnly, networkReady, setNetworkMode, setWifiOnly, subscribeNetworkMode, type NetworkMode } from "@/lib/network-policy";
import { connectivityAvailable, useConnectivity } from "@/lib/connectivity";
import { backgroundTaskAvailable, backgroundTaskStatus, type BackgroundTaskStatus } from "@/lib/background-sync";
import { providerHealth, loadProviderHealth } from "@/lib/public-api";
import { useRouter } from "expo-router";
import { diagnose, deepDiagnose, detailedIssueReport, issueReport, issueStates, lastAutoDiagnosis, recordIssues, repairIssues, sendIssueReport, type AutoDiagnosis, type DiagnosticIssue, type IssueState } from "@/lib/diagnostics";
import { reportIssues } from "@/lib/api.gen";
import { parseBackup, serializeBackup } from "@/lib/backup";
import { AgentPanel } from "@/components/app/AgentPanel";
import { TranslationPanel } from "@/components/app/TranslationPanel";
import { UpdatePanel } from "@/components/app/UpdatePanel";
import { malOfficialReady } from "@/lib/mal-source";
import { askNotificationPermission, useNotificationPermission } from "@/lib/anime-notifications";

const ISSUER = (process.env.EXPO_PUBLIC_LOVABLE_AUTH_ISSUER ?? "").replace(/\/+$/, "");

function encodeBase64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1]! : 0;
    const c = hasC ? bytes[i + 2]! : 0;
    output += alphabet[a >> 2];
    output += alphabet[((a & 3) << 4) | (b >> 4)];
    output += hasB ? alphabet[((b & 15) << 2) | (c >> 6)] : "=";
    output += hasC ? alphabet[c & 63] : "=";
  }
  return output;
}

export default function AccountScreen() {
  const router=useRouter();
  const session = useLovableSession();
  const { state, currentState, ctx, today, mode, update, refresh, busy, syncError, pending, diskError, offline } = useStore();
  const win = useWindowDimensions();
  const colors = useThemeColors();
  const connectivity = useConnectivity();
  const notifications = useNotificationPermission();
  const [health,setHealth]=useState(providerHealth);
  const [networkMode,setMode]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>setMode(getNetworkMode()));void loadProviderHealth().then(()=>setHealth(providerHealth()));return subscribeNetworkMode(()=>setMode(getNetworkMode()));},[]);
  const setPolicy=(mode:NetworkMode)=>void setNetworkMode(mode).catch(()=>Alert.alert("Conectividad","No se pudo guardar la preferencia."));
  useEffect(()=>{const timer=setInterval(()=>setHealth(providerHealth()),3000);return()=>clearInterval(timer);},[]);
  const [wifiOnly,setWifi]=useState(getWifiOnly);
  const [taskStatus,setTaskStatus]=useState<BackgroundTaskStatus>();
  const [auto,setAuto]=useState<AutoDiagnosis>();
  useEffect(()=>{void networkReady().then(()=>setWifi(getWifiOnly()));void backgroundTaskStatus().then(setTaskStatus);void lastAutoDiagnosis().then(setAuto);},[]);
  const [diagnostic, setDiagnostic] = useState<DiagnosticIssue[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [checking,setChecking]=useState(false);
  const [checkLabel,setCheckLabel]=useState("");
  const [outcome,setOutcome]=useState("");
  const [showAll,setShowAll]=useState(false);
  const [states,setStates]=useState<Record<string,IssueState>>({});
  // El estado de cada incidencia (no comprobada, reparable, persistente…) se recalcula con cada análisis o reparación.
  useEffect(()=>{let on=true;void issueStates(diagnostic).then(s=>{if(on)setStates(s);});return()=>{on=false;};},[diagnostic]);
  const cancelCheck=useRef(false);
  const ctxRef=useRef(ctx);ctxRef.current=ctx;
  const runtime={today,pending,syncError,diskError,offline,window:{width:win.width,height:win.height,fontScale:win.fontScale}};
  const selectable=diagnostic.filter(i=>i.severity!=="info");
  const allSelected=selectable.length>0&&selectable.every(i=>selected.includes(i.id));
  const chosen=diagnostic.filter(i=>selected.includes(i.id));
  const repairable=chosen.filter(i=>i.repair).length;
  const reportable=issueReport(chosen).length;
  const counts={error:diagnostic.filter(i=>i.severity==="error").length,warning:diagnostic.filter(i=>i.severity==="warning").length};
  const analyze=async(deep:boolean)=>{
    if(checking)return;
    cancelCheck.current=false;setSelected([]);setOutcome("");
    if(!deep){const found=diagnose(state,ctx,runtime);setDiagnostic(found);void recordIssues(found,today);return;}
    setCheckLabel("Preparando…");setChecking(true);
    try{const found=await deepDiagnose(state,ctx,setCheckLabel,()=>cancelCheck.current,runtime);setDiagnostic(found);void recordIssues(found,today);}
    catch{setOutcome("No se pudo completar el análisis profundo.");}
    finally{setChecking(false);}
  };
  const repair=async()=>{
    if(!state||checking||!repairable)return;
    const ids=[...selected];
    cancelCheck.current=false;setChecking(true);setOutcome("");setCheckLabel("Reparando…");
    try{
      const result=await repairIssues({ids,issues:diagnostic,getState:currentState,ctx,today,update,refresh:()=>refresh(),progress:(done,total,label)=>setCheckLabel(`${label} ${done}/${total}`),cancelled:()=>cancelCheck.current});
      // Verificación posterior: se vuelve a analizar y se cuenta lo que de verdad dejó de aparecer.
      setCheckLabel("Verificando el resultado…");
      const after=await deepDiagnose(currentState(),ctxRef.current,undefined,()=>false,runtime);
      const replacement=(id:string)=>id.startsWith("cover:")?"image-cache:"+id.slice(6):id.startsWith("film-cover:")?"image-film:"+id.slice(11):id;
      const unresolved=ids.filter(id=>after.some(i=>i.id===id||i.id===replacement(id)));
      const still=after.filter(i=>unresolved.some(id=>i.id===id||i.id===replacement(id)));
      setDiagnostic(after);setSelected(still.map(i=>i.id));
      setOutcome(`Reparación ${cancelCheck.current?"cancelada":"terminada"}: ${ids.length-unresolved.length} de ${ids.length} incidencias resueltas y verificadas.${still.length?` ${still.length} siguen presentes${result.manual?` (${result.manual} requieren revisión manual)`:""} y quedaron seleccionadas.`:""}`);
    }catch{setOutcome("No se pudo completar la reparación. No se perdió ningún dato.");}finally{setChecking(false);}
  };
  const sendReport=async()=>{
    if(checking||!reportable)return;
    setChecking(true);setCheckLabel("Enviando a GitHub…");setOutcome("");
    try{
      const sent=await sendIssueReport(chosen);
      setOutcome(!sent?"No hay incidencias reportables en la selección.":!sent.configured?"El envío a GitHub aún no está activado: falta guardar el token del repositorio en los secretos del proyecto. Mientras tanto puedes compartir el informe.":`Reporte enviado a GitHub: ${sent.created} nuevas, ${sent.updated} actualizadas.${!sent.created&&!sent.updated?" Las incidencias ya están registradas; se limita la repetición diaria.":""}`);
    }catch{setOutcome("No se pudo enviar el reporte. Reintenta con conexión o comparte el informe.");}finally{setChecking(false);}
  };
  const [feedbackTitle, setFeedbackTitle] = useState("");
  const [feedbackDescription, setFeedbackDescription] = useState("");
  const [feedbackImages, setFeedbackImages] = useState<{ name: string; contentType: "image/png" | "image/jpeg" | "image/webp"; base64: string; size: number }[]>([]);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackOutcome, setFeedbackOutcome] = useState("");
  const [feedbackIssueUrl, setFeedbackIssueUrl] = useState<string | null>(null);
  const pickFeedbackImages = async () => {
    try {
      const picked = await File.pickFileAsync({ multipleFiles: true, mimeTypes: ["image/png", "image/jpeg", "image/webp"] });
      if (picked.canceled) return;
      const next: typeof feedbackImages = [];
      for (const file of picked.result.slice(0, 2)) {
        const contentType = file.type === "image/png" ? "image/png" : file.type === "image/webp" ? "image/webp" : file.type === "image/jpeg" || file.type === "image/jpg" ? "image/jpeg" : null;
        if (!contentType) { Alert.alert("Captura no compatible", "Selecciona una imagen PNG, JPG o WebP."); continue; }
        if (file.size > 1_200_000) { Alert.alert("Imagen demasiado grande", `${file.name} supera 1,2 MB. Recórtala o selecciona una captura más ligera.`); continue; }
        const bytes = new Uint8Array(await file.arrayBuffer());
        next.push({ name: file.name.slice(0, 120), contentType, base64: encodeBase64(bytes), size: file.size });
      }
      setFeedbackImages(next);
    } catch (e) { Alert.alert("Adjuntar capturas", e instanceof Error ? e.message : "No se pudo abrir el selector de archivos."); }
  };
  const submitFeedback = async () => {
    if (feedbackBusy) return;
    if (mode !== "account") { setFeedbackOutcome("Inicia sesión para enviar el informe privado a GitHub."); return; }
    if (feedbackTitle.trim().length < 4 || feedbackDescription.trim().length < 8) {
      setFeedbackOutcome("Escribe un título y describe el problema con un poco más de detalle."); return;
    }
    setFeedbackBusy(true); setFeedbackOutcome(""); setFeedbackIssueUrl(null);
    try {
      const result = await reportIssues({
        issues: [],
        appVersion: Constants.nativeAppVersion ?? Constants.expoConfig?.version ?? "desconocida",
        platform: `Android ${String(Platform.Version)}`,
        feedback: {
          title: feedbackTitle.trim(), description: feedbackDescription.trim(),
          screen: "Cuenta y ajustes · Reportar un problema",
          runtimeVersion: String(Updates.runtimeVersion ?? "No disponible"),
          updateId: Updates.updateId ?? "No disponible",
          device: `Android ${String(Platform.Version)}`,
          images: feedbackImages.map(({ name, contentType, base64 }) => ({ name, contentType, base64 })),
        },
      });
      if (!result.configured) setFeedbackOutcome("Falta configurar en el servidor el token y un repositorio privado de GitHub para recibir informes.");
      else {
        setFeedbackOutcome("Reporte enviado correctamente a GitHub."); setFeedbackIssueUrl(result.url);
        setFeedbackTitle(""); setFeedbackDescription(""); setFeedbackImages([]);
      }
    } catch (e) { const message = e instanceof Error ? e.message : ""; setFeedbackOutcome(/403/.test(message) ? "El repositorio de informes configurado es público o no está autorizado. El reporte no se envió; configura un repositorio privado de GitHub." : message || "No se pudo enviar el reporte. Reintenta con conexión."); }
    finally { setFeedbackBusy(false); }
  };
  const [backupText, setBackupText] = useState("");
  const [imageUsage,setImageUsage]=useState<ReturnType<typeof persistentImageUsage>>();
  const [dbUsage,setDbUsage]=useState<number>();
  const [freeBytes,setFreeBytes]=useState<number>();
  const [background,setBackground]=useState<Awaited<ReturnType<typeof backgroundDownloadStatus>>>();
  const measureStorage=()=>{setFreeBytes(availableDeviceBytes());setImageUsage(persistentImageUsage());void cacheDatabaseUsage().then(setDbUsage);};
  useEffect(()=>{measureStorage();},[]);
  useEffect(()=>{
    let active=true;
    const read=()=>void backgroundDownloadStatus().then(value=>{if(active)setBackground(value);});
    read();
    const timer=setInterval(read,1500);
    return()=>{active=false;clearInterval(timer);};
  },[]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [accountURL, setAccountURL] = useState<string | null>(null);
  useEffect(() => {
    if (!ISSUER) return;
    fetch(`${ISSUER}/.well-known/openid-configuration`)
      .then((r) => r.json())
      .then((d: { account_endpoint?: unknown }) => setAccountURL(typeof d.account_endpoint === "string" ? d.account_endpoint : null))
      .catch(() => setAccountURL(null));
  }, []);
  const run = (action: () => Promise<unknown>) => {
    setWorking(true);
    setError(null);
    action().then(() => setWorking(false), (e: unknown) => {
      setError(e);
      setWorking(false);
    });
  };
  const st = state?.settings;
  const set = (patch: Partial<NonNullable<typeof st>>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const notification = state?.notificationSettings;
  const setNotification = (patch: Partial<NonNullable<typeof notification>>) => update((s) => ({ ...s, notificationSettings: { enabled: false, beforeMinutes: 30, afterMinutes: 15, dailyHour: 20, dailyMinute: 0, quietStart: 23, quietEnd: 7, ...(s.notificationSettings ?? {}), ...patch } }));
  const exportBackup = async () => {
    if (!state) return;
    try { await Share.share({ message: serializeBackup(state), title: "Respaldo de Mi anime" }); }
    catch { Alert.alert("Respaldo", "No se pudo abrir la opción para compartir."); }
  };
  const importBackup = () => {
    try {
      const next = parseBackup(backupText);
      update(() => next);
      setBackupText("");
      Alert.alert("Respaldo restaurado", "Se cargó el calendario y las valoraciones locales.");
    } catch (e) { Alert.alert("Respaldo inválido", e instanceof Error ? e.message : "Revisa el texto pegado."); }
  };

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 32 }}>
      <View className="gap-item rounded-card bg-card p-inset">
        {session.status === "signedIn" ? (
          <>
            <Text className="text-[17px] font-bold">{session.user.name ?? session.user.email ?? "Sesión iniciada"}</Text>
            <Text className="text-[15px] text-muted-foreground">{diskError ? "No se pudo escribir la copia local. Comprueba el espacio del teléfono." : pending ? "Cambios en el teléfono pendientes de subir. Abre la app con conexión antes de cerrar sesión." : syncError ? "Estás usando la copia del teléfono. Reintentaremos la sincronización." : "Tu avance se guarda en este teléfono y se sincroniza con tu cuenta."}</Text>
            {accountURL ? (
              <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(accountURL)}>
                Administrar cuenta
              </Button>
            ) : null}
            <Button variant="ghost" disabled={working} onPress={() => run(signOut)}>
              Cerrar sesión
            </Button>
          </>
        ) : (
          <>
            <Text className="text-[17px] font-bold">Sin cuenta</Text>
            <Text className="text-[15px] text-muted-foreground">Lo que marques queda solo en este teléfono. Inicia sesión para usar el calendario que tienes en la web.</Text>
            <Button disabled={working} onPress={() => run(signIn)}>
              {working ? "Abriendo…" : "Iniciar sesión"}
            </Button>
          </>
        )}
        {error ?? (session.status !== "loading" ? session.error : null) ? <Text accessibilityRole="alert" className="text-[15px] text-destructive">{authMessage(error ?? (session.status !== "loading" ? session.error : null))}</Text> : null}
      </View>

      {st ? (
        <View className="gap-item">
          <Text className="text-[17px] font-bold">Cupo por día</Text>
          <Stepper label="Series de lunes a viernes" detail="Contando la finalizada" value={st.weekdayTotal} min={1} max={10} onChange={(n) => set({ weekdayTotal: n, finishedPerDay: Math.min(st.finishedPerDay, n) })} />
          <Stepper label="Finalizadas por día" value={st.finishedPerDay} min={0} max={st.weekdayTotal} onChange={(n) => set({ finishedPerDay: n })} />
          <Stepper label="Por bloque, sábado y domingo" detail="Mañana, tarde y noche" value={st.weekendPerBlock} min={1} max={8} onChange={(n) => set({ weekendPerBlock: n })} />
          <Stepper label="Live action por día" value={st.liveActionPerDay} min={0} max={3} onChange={(n) => set({ liveActionPerDay: n })} />
          <Text className="text-[13px] text-muted-foreground">Si hay más series que cupo, se quedan las de más seguidores en MyAnimeList.</Text>
        </View>
      ) : null}

      <View className="gap-item">
        <Text className="text-[17px] font-bold">Almacenamiento local</Text>
        <Text>{imageUsage?`${imageUsage.count.toLocaleString("es-CL")} imágenes · ${(imageUsage.bytes/1048576).toLocaleString("es-CL",{maximumFractionDigits:2})} MiB`:"Medición no disponible"}</Text>
        <Text className="text-[13px] text-muted-foreground">Imágenes persistentes y tamaño lógico de SQLite. No incluye archivos temporales ni auxiliares de SQLite.</Text>
        <Text>SQLite: {dbUsage===undefined?"Medición no disponible":`${(dbUsage/1048576).toLocaleString("es-CL",{maximumFractionDigits:2})} MiB`}</Text>
        <Text>Espacio libre del teléfono: {freeBytes===undefined?"Medición no disponible":`${(freeBytes/1073741824).toLocaleString("es-CL",{maximumFractionDigits:2})} GiB`}</Text>
        <Button variant="tinted" onPress={measureStorage}>Actualizar medición</Button>
        <Text className="text-[13px] text-muted-foreground">
          Descarga en segundo plano: {background?.state==="running" ? (background.message ?? "Preparando…") + (background.total ? ` · ${background.done ?? 0}/${background.total}` : "") :
            background?.state==="complete" ? `completada${background.detailsTotal?` · fichas completas ${background.detailsDone??0}/${background.detailsTotal}`:""}` :
            background?.state==="partial" ? (background.message??"parcial; se conservaron los datos anteriores") :
            background?.state==="blocked" ? "pausada para proteger el espacio libre" :
            background?.state==="unsupported" ? "requiere la compilación móvil" : "pendiente de iniciar sesión"}
        </Text>
      </View>
      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Recordatorios de episodios</Text>
        <Text className="text-[13px] text-muted-foreground">Avisos locales antes, al momento y después del episodio. Se calculan en este teléfono y respetan la hora silenciosa.</Text>
        {!notifications.allowed ? <Button variant="tinted" onPress={() => void (notifications.state === "denied" ? notifications.openSettings() : askNotificationPermission())}>{notifications.state === "denied" ? "Abrir permisos de notificaciones" : "Activar notificaciones"}</Button> : null}
        {notification ? <Stepper label="Minutos antes" value={notification.beforeMinutes} min={0} max={180} onChange={(n) => setNotification({ beforeMinutes: n })} /> : null}
        {notification ? <Stepper label="Minutos después" value={notification.afterMinutes} min={0} max={180} onChange={(n) => setNotification({ afterMinutes: n })} /> : null}
        {notification ? <Stepper label="Hora predeterminada de visionado" detail="Para episodios sin hora oficial" value={notification.dailyHour} min={0} max={23} onChange={(n) => setNotification({ dailyHour: n })} /> : null}
        {notification ? <Stepper label="Inicio de hora silenciosa" value={notification.quietStart ?? 23} min={0} max={23} onChange={(n) => setNotification({ quietStart: n })} /> : null}
        {notification ? <Stepper label="Fin de hora silenciosa" value={notification.quietEnd ?? 7} min={0} max={23} onChange={(n) => setNotification({ quietEnd: n })} /> : null}
        {notification ? <Button variant={notification.enabled ? "tinted" : "ghost"} onPress={() => setNotification({ enabled: !notification.enabled })}>{notification.enabled ? "Recordatorios activados" : "Activar recordatorios"}</Button> : null}
      </View>

      <UpdatePanel backup={exportBackup} />
      <TranslationPanel />
      <AgentPanel />

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Fuentes</Text>
        <Text className="text-[13px] text-muted-foreground">MyAnimeList: {malOfficialReady()?"API oficial (notas, votantes y seguidores originales)":"fuente de respaldo; la API oficial se usa con sesión iniciada y la credencial configurada"}.</Text>
      </View>

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Respaldo local</Text>
        <Text className="text-[13px] text-muted-foreground">Incluye calendario, progreso, banca, colección, valoraciones y preferencias. No incluye credenciales.</Text>
        <Button variant="tinted" disabled={!state} onPress={() => void exportBackup()}>Compartir / guardar respaldo</Button>
        <TextInput value={backupText} onChangeText={setBackupText} multiline placeholder="Pega aquí un respaldo JSON para restaurarlo" className="min-h-[100px] rounded-control bg-secondary p-item text-foreground" />
        <Button variant="ghost" disabled={!backupText.trim()} onPress={()=>Alert.alert("Restaurar respaldo","Esto reemplazará tus datos actuales. Guarda primero un respaldo si quieres conservarlos.",[{text:"Cancelar",style:"cancel"},{text:"Restaurar",style:"destructive",onPress:importBackup}])}>Restaurar respaldo pegado</Button>
      </View>

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Reportar un problema</Text>
        <Text className="text-[13px] text-muted-foreground">Describe el error y adjunta hasta dos capturas. El informe se convierte en un issue privado de GitHub con versión, pantalla y runtime OTA para que los agentes puedan investigarlo.</Text>
        <TextInput value={feedbackTitle} onChangeText={setFeedbackTitle} maxLength={120} placeholder="Título breve del problema" placeholderTextColor="#888" className="rounded-control bg-secondary px-3 py-3 text-foreground" />
        <TextInput value={feedbackDescription} onChangeText={setFeedbackDescription} multiline textAlignVertical="top" maxLength={4000} placeholder="Explica qué hiciste, qué esperabas y qué ocurrió…" placeholderTextColor="#888" className="min-h-[120px] rounded-control bg-secondary p-item text-foreground" />
        <Button variant="tinted" disabled={feedbackBusy || feedbackImages.length >= 2} onPress={() => void pickFeedbackImages()}>{feedbackImages.length ? `Añadir capturas (${feedbackImages.length}/2)` : "Adjuntar capturas"}</Button>
        {feedbackImages.map((image, index) => <View key={image.name + index} className="flex-row items-center justify-between gap-2 rounded-control bg-secondary p-item">
          <Text className="flex-1 text-[13px]">{image.name} · {(image.size / 1024).toFixed(0)} KB</Text>
          <Button variant="ghost" onPress={() => setFeedbackImages(items => items.filter((_, i) => i !== index))}>Quitar</Button>
        </View>)}
        <Button disabled={feedbackBusy || mode !== "account"} onPress={() => void submitFeedback()}>{feedbackBusy ? "Enviando informe…" : "Enviar informe a GitHub"}</Button>
        {mode !== "account" ? <Text className="text-[12px] text-muted-foreground">Debes iniciar sesión para enviar informes privados.</Text> : null}
        {feedbackOutcome ? <Text accessibilityLiveRegion="polite" className="text-[13px] text-muted-foreground">{feedbackOutcome}</Text> : null}
        {feedbackIssueUrl ? <Button variant="ghost" onPress={() => void Linking.openURL(feedbackIssueUrl!)}>Abrir informe en GitHub</Button> : null}
      </View>

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Diagnóstico</Text>
        <Text className="text-[13px] text-muted-foreground">Se ejecuta solo una vez al día. Revisa datos, cupos, imágenes, sincronización, fuentes e interfaz sin modificar nada.</Text>
        <Text className="text-[13px] text-muted-foreground">{auto?`Último automático: ${new Date(auto.at).toLocaleString("es-CL")} · ${auto.errors} errores, ${auto.warnings} avisos, ${auto.persistent} persistentes${auto.reportedAt?` · reportado a GitHub el ${new Date(auto.reportedAt).toLocaleDateString("es-CL")}`:""}`:"Aún no se ha ejecutado el diagnóstico automático."}</Text>
        <Button variant="tinted" disabled={!state||checking} onPress={()=>void analyze(false)}>Diagnóstico rápido</Button>
        <Button disabled={checking||!state} onPress={()=>void analyze(true)}>{checking?checkLabel:"Análisis profundo"}</Button>
        {checking?<Button variant="ghost" onPress={()=>{cancelCheck.current=true;setCheckLabel("Cancelando…");}}>Cancelar</Button>:null}
        {outcome?<Text accessibilityLiveRegion="polite" className="rounded-control bg-secondary p-item font-semibold">{outcome}</Text>:null}
        {diagnostic.length?<Text className="font-semibold">{counts.error} errores · {counts.warning} avisos · {diagnostic.length-counts.error-counts.warning} informativos</Text>:null}
        {selectable.length?<View className="gap-inline">
          <Button variant="ghost" onPress={()=>setSelected(allSelected?[]:selectable.map(i=>i.id))}>{allSelected?"Quitar selección":`Seleccionar todas (${selectable.length})`}</Button>
          <Button disabled={checking||!repairable||offline} onPress={()=>void repair()}>{`Reparar seleccionadas (${repairable})`}</Button>
          <Button variant="tinted" disabled={checking||!reportable||offline||mode!=="account"} onPress={()=>void sendReport()}>{`Enviar a GitHub (${reportable} tipo${reportable===1?"":"s"})`}</Button>
          <Button variant="ghost" disabled={!selected.length} onPress={()=>void detailedIssueReport(chosen).then(report=>Share.share({title:"Diagnóstico de Mi anime",message:JSON.stringify(report,null,2)})).catch(()=>setOutcome("No se pudo compartir el informe."))}>{`Compartir informe (${selected.length})`}</Button>
          <Text className="text-[13px] text-muted-foreground">El informe incluye las obras afectadas, IDs públicos, causas e intentos de reparación en el repositorio privado. Nunca incluye credenciales ni datos de sesión.</Text>
        </View>:null}
        {(showAll?diagnostic:diagnostic.slice(0,40)).map(item=>{
          const checked=selected.includes(item.id),pick=item.severity!=="info";
          return <View key={item.id} className="gap-inline rounded-control bg-secondary p-item">
            <Pressable accessibilityRole="checkbox" accessibilityState={{checked,disabled:!pick}} disabled={!pick} onPress={()=>setSelected(old=>checked?old.filter(id=>id!==item.id):[...old,item.id])} className="min-h-[44px] flex-row items-center gap-stack active:opacity-70">
              {pick?<View className={checked?"h-[24px] w-[24px] items-center justify-center rounded-md bg-primary":"h-[24px] w-[24px] rounded-md border-2 border-border"}>{checked?<SymbolView {...symbolProps("checkmark")} size={16} tintColor={colors.primaryForeground} />:null}</View>:null}
              <View className="flex-1">
                <Text className="font-bold">{item.severity==="error"?"Error":item.severity==="warning"?"Aviso":"Información"} · {item.title}</Text>
                <Text>{item.detail}</Text>
              </View>
            </Pressable>
            {states[item.id]?<Text className="text-[13px] font-semibold">{states[item.id]!.label}{states[item.id]!.result?` · ${states[item.id]!.result}`:""}</Text>:null}
            {states[item.id]?.cause?<Text className="text-[13px] text-muted-foreground">Causa: {states[item.id]!.cause}</Text>:null}
            {states[item.id]?.attempts?.length?<Text className="text-[12px] text-muted-foreground">Intentos ({states[item.id]!.at?new Date(states[item.id]!.at!).toLocaleString("es-CL"):"sin fecha"}): {states[item.id]!.attempts!.join(" → ")}</Text>:null}
            {item.fix?<Text className="text-[13px] text-muted-foreground">{item.repair?"Reparación automática: ":"Revisión manual: "}{item.fix}</Text>:null}
            {/^(cover|id|film-cover):/.test(item.id)&&item.repair?<Button variant="tinted" disabled={offline} onPress={()=>router.push({pathname:"/vincular",params:{id:item.id.slice(item.id.indexOf(":")+1),film:item.id.startsWith("film-cover:")?"1":"0"}})}>Elegir la ficha a mano</Button>:null}
            {item.seriesId&&state?.series.some(x=>x.id===item.seriesId)?<Button variant="tinted" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:item.seriesId!}})}>Abrir ficha</Button>:null}
          </View>;
        })}
        {diagnostic.length>40?<Button variant="ghost" onPress={()=>setShowAll(v=>!v)}>{showAll?"Mostrar menos":`Mostrar las ${diagnostic.length-40} restantes`}</Button>:null}
      </View>

      <View className="gap-item">
        <Text className="text-[17px] font-bold">Conectividad</Text>
        <Text className="text-muted-foreground">Automático: datos locales primero. Sin conexión: pausa las consultas y sincronización controladas por la app. En línea: permite consultar el catálogo remoto. Los enlaces externos y el inicio de sesión son independientes.</Text>
        <Text className="font-semibold">{!connectivityAvailable?"Estado de red: se sabrá con la nueva versión instalada":!connectivity.known?"Estado de red: comprobando…":connectivity.online?`Conectado · ${connectivity.wifi?"Wi-Fi":"datos móviles"}`:"Sin conexión · usando datos guardados"}</Text>
        <View className="flex-row flex-wrap gap-inline">{([["automatic","Automático"],["offline","Sin conexión"],["online","En línea"]] as const).map(([value,label])=><Button key={value} variant={networkMode===value?"tinted":"ghost"} onPress={()=>setPolicy(value)}>{label}</Button>)}</View>
        <Button variant={wifiOnly?"tinted":"ghost"} onPress={()=>{const next=!wifiOnly;setWifi(next);void setWifiOnly(next).catch(()=>setWifi(!next));}}>{wifiOnly?"Descargas pesadas solo con Wi-Fi: activado":"Descargas pesadas solo con Wi-Fi: desactivado"}</Button>
        <Text className="text-[13px] text-muted-foreground">Actualización con la app cerrada: {!backgroundTaskAvailable?"disponible al instalar la nueva versión":taskStatus?`última ejecución ${new Date(taskStatus.at).toLocaleString("es-CL")} · ${taskStatus.message}`:"programada; Android decide el momento (aprox. cada 6 horas, según batería y red)"}</Text>
        <Text className="text-[17px] font-bold">Estado de fuentes externas</Text>
        {health.length===0?<Text className="text-muted-foreground">Sin consultas registradas.</Text>:health.map(h=><View key={h.host} className="rounded-control bg-card p-item"><Text className="font-bold">{h.host}</Text><Text>Última consulta exitosa: {h.lastSuccess?new Date(h.lastSuccess).toLocaleString("es-CL"):"Sin registro"}</Text><Text>Último intento: {h.lastAttempt?new Date(h.lastAttempt).toLocaleString("es-CL"):"Sin registro"}</Text>{h.error?<Text>{h.error}</Text>:null}<Text>{h.blockedUntil&&h.blockedUntil>Date.now()?`Pausa hasta ${new Date(h.blockedUntil).toLocaleTimeString("es-CL")}`:`Fallos consecutivos: ${h.failures}`}</Text></View>)}
        <Text className="text-[17px] font-bold">Datos en vivo</Text>
        <Text className="text-[15px] text-muted-foreground">Emisión, retrasos, portadas y estrenos de temporada se actualizan solos al abrir la app. Temporada revisada: {state?.lastSeasonCheck ?? "ninguna"}.</Text>
        <Button variant="tinted" disabled={busy || !state} onPress={() => void refresh()}>
          {busy ? "Actualizando…" : "Actualizar ahora"}
        </Button>
        <Text className="text-[13px] text-muted-foreground">Las fichas consultadas se guardan en el teléfono. Puedes descargar el catálogo histórico desde Catálogo.</Text>
      </View>
    </ScrollView>
  );
}


