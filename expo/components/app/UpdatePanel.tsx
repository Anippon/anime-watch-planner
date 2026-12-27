import { useEffect, useState } from "react";
import { Alert, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { checkAppUpdate, downloadAndInstallUpdate, installedApp } from "@/lib/app-update";
import type { UpdateCheck } from "@/lib/update-manifest";

const MESSAGE = {
  current: "Tienes la última versión publicada.",
  unconfigured: "Las actualizaciones de la app no están configuradas en esta instalación.",
  unpublished: "Todavía no hay ninguna versión publicada.",
  offline: "No se pudo consultar. La app sigue funcionando con los datos guardados.",
} as const;

export function UpdatePanel({ backup }: { backup: () => Promise<void> }) {
  const [result, setResult] = useState<UpdateCheck>();
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const installed = installedApp();
  const check = async () => {
    setBusy(true);
    try { setResult(await checkAppUpdate()); } finally { setBusy(false); }
  };
  useEffect(() => { void check(); }, []);
  if (!installed) return null;
  const download = (manifest: Extract<UpdateCheck, { kind: "available" }>["manifest"]) => Alert.alert(
    "Descargar y verificar actualización",
    "Guarda antes un respaldo. La app descargará el APK y comprobará su tamaño y SHA-256 antes de abrir el instalador de Android. No desinstales la app actual.",
    [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Descargar",
        onPress: () => void (async () => {
          setDownloading(true);
          try {
            await downloadAndInstallUpdate(manifest);
          } catch (error) {
            Alert.alert(
              "Actualización detenida",
              error instanceof Error ? error.message : "No se pudo descargar, verificar o abrir el APK. No se inició la instalación.",
            );
          } finally {
            setDownloading(false);
          }
        })(),
      },
    ],
  );
  return (
    <View className="gap-item rounded-card bg-card p-inset">
      <Text className="text-[17px] font-bold">Actualización de la app</Text>
      <Text className="text-[13px] text-muted-foreground">Versión instalada: compilación {installed.versionCode}</Text>
      {result?.kind === "available" ? (
        <>
          <Text>Versión {result.manifest.versionName} disponible ({(result.manifest.apk.size / 1048576).toFixed(0)} MB).</Text>
          <Text selectable className="text-[11px] text-muted-foreground">SHA-256 del APK: {result.manifest.apk.sha256}</Text>
          <Button variant="tinted" onPress={() => void backup()}>Compartir / guardar respaldo</Button>
          <Button disabled={downloading} onPress={() => download(result.manifest)}>
            {downloading ? "Descargando y verificando…" : "Descargar actualización"}
          </Button>
        </>
      ) : result ? (
        <Text accessibilityLiveRegion="polite" className="text-[13px]">
          {result.kind === "rejected" ? `Actualización rechazada: ${result.reason}.` : MESSAGE[result.kind]}
        </Text>
      ) : null}
      <Button variant="ghost" disabled={busy} onPress={() => void check()}>{busy ? "Buscando…" : "Buscar actualización"}</Button>
    </View>
  );
}
