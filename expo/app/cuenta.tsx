import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";

import { authMessage } from "@/components/app/Welcome";
import { Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cacheDatabaseUsage } from "@/lib/cache-db";
import { availableDeviceBytes, persistentImageUsage } from "@/lib/disk";
import { backgroundDownloadStatus } from "@/lib/background-download";
import { useStore } from "@/lib/app-store";
import { signIn, signOut, useLovableSession } from "@/lib/lovable-auth-phone";

const ISSUER = (process.env.EXPO_PUBLIC_LOVABLE_AUTH_ISSUER ?? "").replace(/\/+$/, "");

export default function AccountScreen() {
  const session = useLovableSession();
  const { state, update, refresh, busy, syncError, pending, diskError } = useStore();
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
            background?.state==="partial" ? "parcial; se conservaron los datos anteriores" :
            background?.state==="blocked" ? "pausada para proteger el espacio libre" :
            background?.state==="unsupported" ? "requiere la compilación móvil" : "pendiente de iniciar sesión"}
        </Text>
      </View>
      <View className="gap-item">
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

