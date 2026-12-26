import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Alert, ScrollView, Share, TextInput, View } from "react-native";

import { authMessage } from "@/components/app/Welcome";
import { Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cacheDatabaseUsage } from "@/lib/cache-db";
import { availableDeviceBytes, persistentImageUsage } from "@/lib/disk";
import { backgroundDownloadStatus } from "@/lib/background-download";
import { useStore } from "@/lib/app-store";
import { signIn, signOut, useLovableSession } from "@/lib/lovable-auth-phone";
import { getNetworkMode, networkReady, setNetworkMode, subscribeNetworkMode, type NetworkMode } from "@/lib/network-policy";
import { providerHealth, loadProviderHealth } from "@/lib/public-api";
import { useRouter } from "expo-router";
import { diagnose, deepDiagnose, repairKnownImages } from "@/lib/diagnostics";
import { parseBackup, serializeBackup } from "@/lib/backup";
import { askNotificationPermission, useNotificationPermission } from "@/lib/anime-notifications";

const ISSUER = (process.env.EXPO_PUBLIC_LOVABLE_AUTH_ISSUER ?? "").replace(/\/+$/, "");

export default function AccountScreen() {
  const router=useRouter();
  const session = useLovableSession();
  const { state, ctx, update, refresh, busy, syncError, pending, diskError } = useStore();
  const notifications = useNotificationPermission();
  const [health,setHealth]=useState(providerHealth);
  const [networkMode,setMode]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>setMode(getNetworkMode()));void loadProviderHealth().then(()=>setHealth(providerHealth()));return subscribeNetworkMode(()=>setMode(getNetworkMode()));},[]);
  const setPolicy=(mode:NetworkMode)=>void setNetworkMode(mode).catch(()=>Alert.alert("Conectividad","No se pudo guardar la preferencia."));
  useEffect(()=>{const timer=setInterval(()=>setHealth(providerHealth()),3000);return()=>clearInterval(timer);},[]);
  const [diagnostic, setDiagnostic] = useState<ReturnType<typeof diagnose>>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [checking,setChecking]=useState(false);
  const [checkLabel,setCheckLabel]=useState("");
  const cancelCheck=useRef(false);
  const selectable=diagnostic.filter(i=>i.severity!=="info");
  const allSelected=selectable.length>0&&selectable.every(i=>selected.includes(i.id));
  const repairable=selected.filter(i=>i.startsWith("image-cache:")).length;
  const repair=async()=>{
    if(!state||checking)return;
    cancelCheck.current=false;setChecking(true);
    try{
      const result=await repairKnownImages(state,ctx,selected,(done,total)=>setCheckLabel(`Verificando portadas ${done}/${total}`),()=>cancelCheck.current);
      setDiagnostic(await deepDiagnose(state,ctx));setSelected([]);
      Alert.alert("Reparación de portadas",`Verificadas: ${result.repaired}/${result.attempted}. Pendientes: ${result.total-result.repaired}.`);
    }catch{Alert.alert("Diagnóstico","No se pudo completar la reparación.");}finally{setChecking(false);}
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
            background?.state==="complete" ? "completada" :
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

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Respaldo local</Text>
        <Text className="text-[13px] text-muted-foreground">Incluye calendario, progreso, banca, colección, valoraciones y preferencias. No incluye credenciales.</Text>
        <Button variant="tinted" disabled={!state} onPress={() => void exportBackup()}>Compartir / guardar respaldo</Button>
        <TextInput value={backupText} onChangeText={setBackupText} multiline placeholder="Pega aquí un respaldo JSON para restaurarlo" className="min-h-[100px] rounded-control bg-secondary p-item text-foreground" />
        <Button variant="ghost" disabled={!backupText.trim()} onPress={()=>Alert.alert("Restaurar respaldo","Esto reemplazará tus datos actuales. Guarda primero un respaldo si quieres conservarlos.",[{text:"Cancelar",style:"cancel"},{text:"Restaurar",style:"destructive",onPress:importBackup}])}>Restaurar respaldo pegado</Button>
      </View>

      <View className="gap-item rounded-card bg-card p-inset">
        <Text className="text-[17px] font-bold">Diagnóstico</Text>
        <Text className="text-[13px] text-muted-foreground">Revisa portadas, identificadores, plataformas y días sin modificar datos.</Text>
        <Button variant="tinted" disabled={!state||checking} onPress={() => {setSelected([]);setDiagnostic(diagnose(state, ctx));}}>Ejecutar diagnóstico</Button>
        <Button variant="tinted" disabled={checking||!state} onPress={()=>{cancelCheck.current=false;setCheckLabel("Preparando…");setChecking(true);setSelected([]);void deepDiagnose(state,ctx,setCheckLabel,()=>cancelCheck.current).then(setDiagnostic).catch(()=>Alert.alert("Diagnóstico","No se pudo completar la comprobación.")).finally(()=>setChecking(false));}}>{checking?checkLabel:"Análisis local ampliado"}</Button>
        {checking?<Button variant="ghost" onPress={()=>{cancelCheck.current=true;setCheckLabel("Cancelando…");}}>Cancelar análisis o reparación</Button>:null}
        {diagnostic.some(i=>i.severity!=="info")?<View className="gap-inline"><Button variant="ghost" onPress={()=>setSelected(allSelected?[]:selectable.map(i=>i.id))}>{allSelected?"Quitar selección":"Seleccionar todos"}</Button><Button variant="tinted" disabled={!selected.length} onPress={()=>void Share.share({title:"Diagnóstico local",message:JSON.stringify(diagnostic.filter(i=>selected.includes(i.id)).map(i=>({type:i.id.split(":")[0],severity:i.severity,title:i.title})),null,2)}).catch(()=>Alert.alert("Diagnóstico","No se pudo compartir el informe."))}>{`Compartir informe (${selected.length})`}</Button></View>:null}
        {repairable>0?<Button variant="tinted" disabled={checking||networkMode==="offline"} onPress={()=>void repair()}>{`Guardar portadas seleccionadas (${repairable})`}</Button>:null}
        {diagnostic.map(item => <View key={item.id} className="rounded-control bg-secondary p-item">
          <Text className="font-bold">{item.severity === "error" ? "Error" : item.severity === "warning" ? "Aviso" : "Información"} · {item.title}</Text>
          <Text>{item.detail}</Text>
          {item.severity!=="info"?<Button variant="ghost" onPress={()=>setSelected(old=>old.includes(item.id)?old.filter(id=>id!==item.id):[...old,item.id])}>{selected.includes(item.id)?"Seleccionado ✓":"Seleccionar"}</Button>:null}
          {state?.series.some(s=>s.id===item.id.split(":").slice(1).join(":"))?<Button variant="tinted" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:item.id.split(":").slice(1).join(":")}})}>Abrir ficha</Button>:null}
          {item.fix ? <Text className="text-muted-foreground">{item.fix}</Text> : null}
        </View>)}
      </View>

      <View className="gap-item">
        <Text className="text-[17px] font-bold">Conectividad</Text>
        <Text className="text-muted-foreground">Automático: datos locales primero. Sin conexión: pausa las consultas y sincronización controladas por la app. En línea: permite consultar el catálogo remoto. Los enlaces externos y el inicio de sesión son independientes.</Text>
        <View className="flex-row flex-wrap gap-inline">{([["automatic","Automático"],["offline","Sin conexión"],["online","En línea"]] as const).map(([value,label])=><Button key={value} variant={networkMode===value?"tinted":"ghost"} onPress={()=>setPolicy(value)}>{label}</Button>)}</View>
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


