import * as WebBrowser from "expo-web-browser";
import Constants from "expo-constants";
import * as Updates from "expo-updates";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { Alert, Linking, Platform, Pressable, ScrollView, Share, TextInput, useWindowDimensions, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

import { authMessage } from "@/components/app/Welcome";
import { Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cacheDatabase, cacheDatabaseUsage } from "@/lib/cache-db";
import { availableDeviceBytes, persistentImageUsage } from "@/lib/disk";
import { backgroundDownloadStatus } from "@/lib/background-download";
import { useStore } from "@/lib/app-store";
import { signIn, signOut, useLovableSession } from "@/lib/lovable-auth-phone";
import { getNetworkMode, getWifiOnly, networkReady, setNetworkMode, setWifiOnly, subscribeNetworkMode, type NetworkMode } from "@/lib/network-policy";
import { connectivityAvailable, useConnectivity } from "@/lib/connectivity";
import { backgroundTaskAvailable, backgroundTaskStatus, inspectBackgroundSystem, type BackgroundTaskStatus } from "@/lib/background-sync";
import { providerHealth, loadProviderHealth } from "@/lib/public-api";
import { useRouter } from "expo-router";
import { diagnose, deepDiagnose, detailedIssueReport, issueStates, lastAutoDiagnosis, recordIssues, repairIssues, type AutoDiagnosis, type DiagnosticIssue, type IssueState } from "@/lib/diagnostics";
import { parseBackup, serializeBackup } from "@/lib/backup";
import { LAST_KEY_POINTER } from "@/lib/background-sync";
import { previousSessionStatus, probeServiceEndpoints } from "@/lib/phone-diagnostics";
import { AgentPanel } from "@/components/app/AgentPanel";
import { TranslationPanel } from "@/components/app/TranslationPanel";
import { UpdatePanel } from "@/components/app/UpdatePanel";
import { malOfficialReady } from "@/lib/mal-source";
import { askNotificationPermission, inspectAnimeNotificationPlan, useNotificationPermission } from "@/lib/anime-notifications";

type PhoneCheckResult = { id: string; title: string; status: "Correcto" | "Revisar" | "No disponible" | "Sin dato"; detail: string };

const ISSUER = (process.env.EXPO_PUBLIC_LOVABLE_AUTH_ISSUER ?? "").replace(/\/+$/, "");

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
  const [phoneChecks,setPhoneChecks]=useState<PhoneCheckResult[]>([]);
  const [serviceProbe,setServiceProbe]=useState<PhoneCheckResult[]>([]);
  const [probingServices,setProbingServices]=useState(false);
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
  const checkServices=async()=>{
    if(probingServices)return;
    setProbingServices(true);setServiceProbe([]);
    try{
      const result=await probeServiceEndpoints();
      const rows=result.map(item=>({id:item.id,title:item.title,status:item.status,detail:item.detail}));
      setServiceProbe(rows);
      setPhoneChecks(old=>[...old.filter(item=>!item.id.startsWith("service-")),...rows]);
    }catch{setServiceProbe([{id:"probe",title:"Conectividad de servicios",status:"Sin dato",detail:"No se pudo completar la prueba manual."}]);}
    finally{setProbingServices(false);}
  };
  const checkPhone=async()=>{
    if(checking||!state)return;
    const snapshot=state;
    cancelCheck.current=false;
    setChecking(true);setCheckLabel("Comprobando este teléfono…");setOutcome("");setPhoneChecks([]);
    const results:PhoneCheckResult[]=[];
    const add=(id:string,title:string,status:PhoneCheckResult["status"],detail:string)=>results.push({id,title,status,detail});
    try{
    try{
      const parsed=parseBackup(serializeBackup(snapshot));
      const seriesOk=parsed.series.length===snapshot.series.length&&parsed.series.every((item,index)=>{
        const source=snapshot.series[index];
        return !!source&&item.id===source.id&&item.status===source.status&&item.block===source.block&&item.premiere===source.premiere&&JSON.stringify(item.days)===JSON.stringify(source.days);
      });
      const filmsOk=parsed.films.length===snapshot.films.length&&parsed.films.every((item,index)=>{
        const source=snapshot.films[index];
        return !!source&&item.id===source.id&&item.watched===source.watched&&item.date===source.date&&item.releaseDate===source.releaseDate;
      });
      const valid=seriesOk&&filmsOk&&JSON.stringify(parsed.watched)===JSON.stringify(snapshot.watched)&&JSON.stringify(parsed.ratings??{})===JSON.stringify(snapshot.ratings??{})&&JSON.stringify(parsed.settings)===JSON.stringify(snapshot.settings);
      add("calendar","Calendario y respaldo",valid?"Correcto":"Revisar",valid?`Calendario válido: ${snapshot.series.length} series y ${snapshot.films.length} películas. Se comprobó serializar y volver a leer IDs, días, progreso, notas y ajustes en memoria; no se restauró ni escribió ningún dato.`:"El respaldo leído no conserva todos los identificadores, días, progreso, valoraciones o ajustes.");
    }catch(error){add("calendar","Calendario y respaldo","Revisar",error instanceof Error?error.message:"No se pudo validar el estado local.");}
    try{
      const db=await cacheDatabase();
      if(!db)add("sqlite","SQLite local","No disponible","La base SQLite no pudo abrirse; no se intentó reparar ni modificar.");
      else{
        const rows=await db.getAllAsync<Record<string,unknown>>("PRAGMA quick_check");
        const messages=rows.flatMap(row=>Object.values(row)).map(String);
        const ok=messages.length>0&&messages.every(value=>value==="ok");
        add("sqlite","Integridad de SQLite",ok?"Correcto":"Revisar",ok?"PRAGMA quick_check respondió ok. Comprobación de solo lectura.":messages.length?messages.join(" · "):"SQLite no devolvió resultado.");
      }
    }catch(error){add("sqlite","Integridad de SQLite","Sin dato",error instanceof Error?error.message:"No se pudo completar la lectura.");}
    const free=availableDeviceBytes();
    const images=persistentImageUsage();
    add("storage","Almacenamiento del teléfono",free===undefined?"Sin dato":"Correcto",free===undefined?"Android no informó el espacio libre.":`Espacio libre: ${(free/1024/1024).toFixed(1)} MiB. Lectura informativa; no se crea ni elimina ningún archivo.`);
    add("images","Caché de imágenes",images?"Correcto":"Sin dato",images?`${images.count} imágenes · ${(images.bytes/1024/1024).toFixed(2)} MiB registrados. Se midió el espacio; no se abrieron ni descargaron todas las imágenes.`:"No se pudo medir la caché persistente.");
    add("network","Red del teléfono",connectivity.known?"Correcto":"Sin dato",connectivity.known?(connectivity.online?`Conectado por ${connectivity.wifi?"Wi‑Fi":"datos móviles"}.`:"Sin conexión; la app conserva sus datos locales."):"Android todavía no informó el tipo de conexión.");
    add("wifi","Preferencia de descargas","Correcto",wifiOnly?"Las descargas pesadas están limitadas a Wi‑Fi.":"La opción de limitar descargas pesadas a Wi‑Fi está desactivada.");
    add("network-mode","Modo de conexión","Correcto",networkMode==="offline"?"Modo sin conexión activo; la app debe conservar los datos locales.":networkMode==="online"?"Modo en línea forzado; se respeta el estado real de conectividad.":"Conexión automática; la app decide según el estado real de red.");
    const system=await inspectBackgroundSystem();
    if(!system.supported)add("background","Trabajo en segundo plano","No disponible","Esta instalación no expone el módulo de tareas Android; se necesita una compilación compatible.");
    else if(system.error)add("background","Trabajo en segundo plano","Sin dato",`Android no permitió leer registro/estado: ${system.error}`);
    else if(!system.available||!system.registered)add("background","Trabajo en segundo plano","Revisar",`Disponibilidad Android: ${system.status??"sin dato"} · tarea registrada: ${system.registered?"sí":"no"}.`);
    else if(taskStatus)add("background","Trabajo en segundo plano",taskStatus.ok?"Correcto":"Revisar",`Android disponible · tarea registrada · última ejecución: ${new Date(taskStatus.at).toLocaleString("es-CL")} · ${taskStatus.message}`);
    else add("background","Trabajo en segundo plano","Sin dato",`Android disponible · tarea registrada · todavía no hay ejecución guardada. No se fuerza una ejecución.`);
    try{
      const instant=new Date();
      const localDate=`${instant.getFullYear()}-${String(instant.getMonth()+1).padStart(2,"0")}-${String(instant.getDate()).padStart(2,"0")}`;
      const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"zona no informada";
      const offset=-instant.getTimezoneOffset();
      const offsetLabel=`UTC${offset>=0?"+":""}${(offset/60).toString().padStart(2,"0")}:${String(Math.abs(offset)%60).padStart(2,"0")}`;
      const dateOk=localDate===today;
      add("device-clock","Fecha, hora y zona del teléfono",dateOk?"Correcto":"Revisar",`Teléfono: ${localDate} · ${instant.toLocaleTimeString("es-CL")} · ${zone} (${offsetLabel}) · fecha usada por la app: ${today}${dateOk?"":" · las fechas pueden quedar desplazadas si el reloj/zona están mal"}.`);
    }catch(error){add("device-clock","Fecha y zona del teléfono","Sin dato",error instanceof Error?error.message:"No se pudo leer el reloj local.");}
    try{
      const version=Constants.expoConfig?.version??"sin dato";
      const build=Constants.nativeBuildVersion??"sin dato";
      const runtime=Updates.runtimeVersion??Constants.expoConfig?.runtimeVersion??"sin dato";
      add("app-runtime","Versión, runtime y OTA","Correcto",`App ${version} · compilación nativa ${build} · runtime ${String(runtime)} · ${!Updates.isEnabled?"OTA no habilitada":Updates.isEmbeddedLaunch?"código incluido en APK":"código OTA aplicado"}${Updates.updateId?` · actualización ${Updates.updateId.slice(0,8)}`:""}.`);
    }catch(error){add("app-runtime","Versión y runtime","Sin dato",error instanceof Error?error.message:"No se pudo leer la versión activa.");}
    try{
      const key=await AsyncStorage.getItem(LAST_KEY_POINTER);
      const raw=key?await AsyncStorage.getItem(key):null;
      if(!raw)add("backup-durable","Calendario guardado en el teléfono","Sin dato","No se encontró una copia persistente enlazada. El estado que ves en pantalla no se modificó.");
      else{
        const parsed=JSON.parse(raw) as {local?:typeof snapshot;series?:typeof snapshot.series;films?:typeof snapshot.films};
        const saved=("local" in parsed&&parsed.local?parsed.local:parsed) as typeof snapshot;
        const valid=Array.isArray(saved.series)&&Array.isArray(saved.films)&&saved.series.length===snapshot.series.length&&saved.films.length===snapshot.films.length&&saved.series.every((item,index)=>item.id===snapshot.series[index]?.id)&&saved.films.every((item,index)=>item.id===snapshot.films[index]?.id);
        add("backup-durable","Calendario guardado en el teléfono",valid?"Correcto":"Revisar",valid?`SQLite independiente no aplica: se leyó el respaldo local de la app y coincide en ${saved.series.length} series y ${saved.films.length} películas. No se escribió ni restauró nada.`:"La copia persistente no coincide con la lista actual o tiene una estructura incompleta; no se reparó ni sobrescribió.");
      }
    }catch(error){add("backup-durable","Calendario guardado en el teléfono","Revisar",error instanceof Error?error.message:"No se pudo leer la copia persistente.");}
    try{
      const previous=await previousSessionStatus();
      add("session-restart","Cierre o reinicio anterior",previous.status,previous.detail);
    }catch(error){add("session-restart","Cierre o reinicio anterior","Sin dato",error instanceof Error?error.message:"No hay registro local de la sesión anterior.");}
    add("battery-optimization","Restricción de batería Android","No disponible","La instalación OTA no expone el estado de optimización de batería. Consultarlo de forma fiable requiere un puente nativo en una APK; no se alteró ningún ajuste del teléfono.");
    const syncProblem=offline||pending||syncError;
    add("sync","Estado de sincronización",syncProblem?"Revisar":"Correcto",offline?"Modo sin conexión activo; los cambios quedan en el teléfono.":pending?"Hay cambios esperando sincronización.":syncError?"La última sincronización informó un problema.":"La app no informa cambios pendientes; no se forzó una petición al servidor.");
    try{
      const notification=await inspectAnimeNotificationPlan(snapshot,today,ctxRef.current);
      if(!notification.enabled)add("phase2-notifications","Recordatorios de episodios","Correcto","Recordatorios desactivados en las preferencias; no hay avisos que programar.");
      else if(notification.permission!=="granted"&&notification.permission!=="provisional")add("phase2-notifications","Permiso de notificaciones","Revisar",`Recordatorios activados en la app, permiso Android: ${notification.permission}. La programación puede estar bloqueada por el sistema.`);
      else{
        const expected=new Set(notification.expectedIds),scheduled=new Set(notification.scheduledIds);
        const missing=[...expected].filter(id=>!scheduled.has(id)).length,extra=[...scheduled].filter(id=>!expected.has(id)).length;
        const status=missing||extra?"Revisar":"Correcto";
        add("phase2-notifications","Permiso y programación de notificaciones",status,`${notification.permission} · ${expected.size} recordatorios esperados · ${scheduled.size} identificadores programados${missing?` · ${missing} faltan`:""}${extra?` · ${extra} obsoletos`:""}. Esto comprueba el registro local; no confirma que Android haya mostrado el aviso.`);
      }
    }catch(error){add("phase2-notifications","Permiso y programación de notificaciones","Sin dato",error instanceof Error?error.message:"Android no permitió leer la programación local.");}
    setCheckLabel("Análisis profundo local…");
    const deep=await deepDiagnose(snapshot,ctxRef.current,setCheckLabel,()=>cancelCheck.current,runtime);
    const cancelled=deep.some(item=>item.id==="cancelled");
    const deepIssues=deep.filter(item=>item.severity!=="info"&&item.id!=="cancelled");
    const deepUnknown=deep.filter(item=>["sqlite-unavailable","sqlite-check-failed","catalog-unchecked"].includes(item.id));
    const phoneDiagnosticIds=["phase2-platforms","phase2-portraits","phase2-historical-art","phase3-translation-module","phase3-translation-models","phase3-translation-sample","phase3-translation-storage","phase3-translation-queue","phase3-translation-check"] as const;
    for(const id of phoneDiagnosticIds){
      const item=deep.find(candidate=>candidate.id===id);
      if(!item)continue;
      const reported=item.evidence?.replace("phone-status:","");
      const status:PhoneCheckResult["status"]=reported==="Correcto"||reported==="Revisar"||reported==="No disponible"||reported==="Sin dato"?reported:"Sin dato";
      add(id,item.title,status,item.detail);
    }
    const deepStatus=deepIssues.length?"Revisar":cancelled||deepUnknown.length?"Sin dato":"Correcto";
    const samples=deepIssues.slice(0,3).map(item=>item.title).join(" · ");
    add("deep-local","Integridad ampliada del teléfono",deepStatus,
      `Revisión local de catálogo, SQLite, traducción, cola, portadas y duplicados: ${deepIssues.length} incidencias, ${deepUnknown.length} categorías sin dato${samples?` · ${samples}`:""}${cancelled?" · análisis cancelado":""}. No se descargaron archivos ni se modificó el calendario.`);
    setPhoneChecks(results);
    setDiagnostic(deep);
    const attention=results.filter(item=>item.status==="Revisar").length;
    const unknown=results.filter(item=>item.status==="Sin dato"||item.status==="No disponible").length;
    setOutcome(`Comprobación profunda terminada: ${results.length} controles, ${attention} requieren atención y ${unknown} quedaron sin dato/no disponibles. No se modificó el calendario.`);
    }catch{setOutcome("No se pudo completar la comprobación local. No se cambió el calendario.");}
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
  const saveDiagnosticFile=async()=>{
    if(Platform.OS!=="android"||!phoneChecks.length||checking)return;
    try{
      const permission=await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if(!permission.granted){setOutcome("No se eligió una carpeta; el informe no se guardó.");return;}
      const issues=await detailedIssueReport(diagnostic);
      const report={
        schema:"anime-watch-planner-phone-diagnostic-v1",
        generatedAt:new Date().toISOString(),
        appVersion:Constants.expoConfig?.version??"?",
        platform:Platform.OS,
        osVersion:String(Platform.Version),
        readOnly:true,
        accountDataIncluded:false,
        calendarDataIncluded:false,
        phoneChecks,
        findings:issues
      };
      const filename=`anime-watch-planner-diagnostico-${new Date().toISOString().replace(/[:.]/g,"-")}.json`;
      const uri=await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri,filename,"application/json");
      await FileSystem.writeAsStringAsync(uri,JSON.stringify(report,null,2),{encoding:FileSystem.EncodingType.UTF8});
      setOutcome("Informe local guardado. Puedes adjuntar el archivo JSON en este chat; incluye solo resultados del diagnóstico e identificadores públicos de las obras, sin cuenta ni calendario.");
    }catch{setOutcome("No se pudo guardar el informe local. No se modificó ningún dato de la app.");}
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
        <Text className="text-[17px] font-bold">Diagnóstico</Text>
        <Text className="text-[13px] text-muted-foreground">Se ejecuta solo una vez al día. Revisa datos, cupos, imágenes, sincronización, fuentes e interfaz sin modificar nada.</Text>
        <Text className="text-[13px] text-muted-foreground">{auto?`Último automático: ${new Date(auto.at).toLocaleString("es-CL")} · ${auto.errors} errores, ${auto.warnings} avisos, ${auto.persistent} persistentes${auto.reportedAt?` · reportado a GitHub el ${new Date(auto.reportedAt).toLocaleDateString("es-CL")}`:""}`:"Aún no se ha ejecutado el diagnóstico automático."}</Text>
        {Platform.OS==="android"?<Button variant="tinted" disabled={!state||checking} onPress={()=>void checkPhone()}>{checking?checkLabel:"Comprobar este teléfono"}</Button>:null}
        {phoneChecks.length?<Button variant="tinted" disabled={checking} onPress={()=>void saveDiagnosticFile()}>Guardar informe local para compartir</Button>:null}
        {Platform.OS==="android"?<Button variant="ghost" disabled={probingServices||checking} onPress={()=>void checkServices()}>{probingServices?"Probando servicios…":"Probar conexión a servicios (manual)"}</Button>:null}
        {serviceProbe.map(item=><View key={item.id} className="rounded-control bg-secondary p-item"><Text className="font-semibold">{item.status} · {item.title}</Text><Text className="text-[13px] text-muted-foreground">{item.detail}</Text></View>)}
        {Platform.OS==="android"?<Text className="text-[12px] text-muted-foreground">La prueba manual consulta dos respuestas públicas pequeñas, sin enviar cuenta, calendario ni notas.</Text>:null}
        {phoneChecks.length?<Text className="text-[13px] text-muted-foreground">El archivo se guarda en una carpeta que elijas. Puedes adjuntarlo aquí para revisar los títulos y las incidencias; no incluye datos de cuenta ni modifica el calendario.</Text>:null}
        {phoneChecks.map(item=><View key={item.id} className="rounded-control bg-secondary p-item">
          <Text className="font-semibold">{item.status} · {item.title}</Text>
          <Text className="text-[13px] text-muted-foreground">{item.detail}</Text>
        </View>)}
        <Button variant="tinted" disabled={!state||checking} onPress={()=>void analyze(false)}>Diagnóstico rápido</Button>
        <Button disabled={checking||!state} onPress={()=>void analyze(true)}>{checking?checkLabel:"Análisis profundo"}</Button>
        {checking?<Button variant="ghost" onPress={()=>{cancelCheck.current=true;setCheckLabel("Cancelando…");}}>Cancelar</Button>:null}
        {outcome?<Text accessibilityLiveRegion="polite" className="rounded-control bg-secondary p-item font-semibold">{outcome}</Text>:null}
        {diagnostic.length?<Text className="font-semibold">{counts.error} errores · {counts.warning} avisos · {diagnostic.length-counts.error-counts.warning} informativos</Text>:null}
        {selectable.length?<View className="gap-inline">
          <Button variant="ghost" onPress={()=>setSelected(allSelected?[]:selectable.map(i=>i.id))}>{allSelected?"Quitar selección":`Seleccionar todas (${selectable.length})`}</Button>
          <Button disabled={checking||!repairable||offline} onPress={()=>void repair()}>{`Reparar seleccionadas (${repairable})`}</Button>
          <Button variant="ghost" disabled={!selected.length} onPress={()=>void detailedIssueReport(chosen).then(report=>Share.share({title:"Diagnóstico de Mi anime",message:JSON.stringify(report,null,2)})).catch(()=>setOutcome("No se pudo compartir el informe."))}>{`Compartir informe (${selected.length})`}</Button>
          <Text className="text-[13px] text-muted-foreground">El informe se comparte manualmente desde este teléfono. No se envía a GitHub y no incluye credenciales, sesión ni el calendario completo.</Text>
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


