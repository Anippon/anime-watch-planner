import { useEffect, useState } from "react";
import * as Updates from "expo-updates";
import { Alert, View } from "react-native";
import history from "../../ota-history.json";
import futureRoadmap from "../../future-roadmap.json";

function otaDownloadSummary(manifest: unknown): { notes: string; bytes?: number; files?: number } {
  if (!manifest || typeof manifest !== "object") return { notes: "" };
  const value = manifest as { metadata?: { awpReleaseNotes?: unknown; awpDownloadBytes?: unknown }; assets?: unknown[]; launchAsset?: unknown };
  return {
    notes: typeof value.metadata?.awpReleaseNotes === "string" ? value.metadata.awpReleaseNotes.slice(0, 2000) : "",
    bytes: typeof value.metadata?.awpDownloadBytes === "number" && Number.isFinite(value.metadata.awpDownloadBytes) ? value.metadata.awpDownloadBytes : undefined,
    files: (Array.isArray(value.assets) ? value.assets.length : 0) + (value.launchAsset ? 1 : 0),
  };
}

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { checkAppUpdate, downloadAndInstallUpdate, installedApp } from "@/lib/app-update";
import type { UpdateCheck } from "@/lib/update-manifest";

const MESSAGE = {
  current: "No hay una APK completa más reciente publicada.",
  unconfigured: "El canal de APK completa aún no está configurado.",
  unpublished: "Todavía no hay ninguna APK completa publicada.",
  offline: "No se pudo consultar el canal de APK completa.",
} as const;

export function UpdatePanel({ backup }: { backup: () => Promise<void> }) {
  const [result, setResult] = useState<UpdateCheck>();
  const [busy, setBusy] = useState(false);
  const [otaBusy, setOtaBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRoadmap, setShowRoadmap] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [otaStatus, setOtaStatus] = useState<string>();
  const installed = installedApp();
  const check = async () => {
    setBusy(true);
    try { setResult(await checkAppUpdate()); } finally { setBusy(false); }
  };
  useEffect(() => { void check(); }, []);
  if (!installed) return null;

  const checkOta = async () => {
    if (!Updates.isEnabled) {
      setOtaStatus("OTA no está habilitada en esta instalación. Instala el APK con soporte OTA.");
      return;
    }
    setOtaBusy(true);
    setOtaStatus("Buscando una actualización OTA…");
    try {
      const available = await Updates.checkForUpdateAsync();
      if (!available.isAvailable) {
        setOtaStatus("No hay una actualización OTA nueva. Esta app ya tiene el código más reciente publicado.");
        return;
      }
      const summary = otaDownloadSummary(available.manifest);
      const size = summary.bytes === undefined
        ? "Peso de archivos: no informado por esta publicación."
        : `Peso de archivos: ${(summary.bytes / 1_000_000).toFixed(2)} MB (${summary.bytes.toLocaleString("es-CL")} bytes) · ${summary.files} archivos.`;
      const description = [size, summary.notes].filter(Boolean).join("\n\n");
      {
        const proceed = await new Promise<boolean>(resolve => Alert.alert("Cambios disponibles", description, [
          { text: "Después", style: "cancel", onPress: () => resolve(false) },
          { text: "Descargar", onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) }));
        if (!proceed) { setOtaStatus("Hay una actualización disponible."); return; }
      }
      const fetched = await Updates.fetchUpdateAsync();
      if (!fetched.isNew) {
        setOtaStatus("La actualización no se pudo descargar como una versión nueva.");
        return;
      }
      Alert.alert(
        "Actualización lista",
        "La actualización se descargó y verificó. Reinicia ahora para aplicarla.",
        [
          { text: "Después", style: "cancel", onPress: () => setOtaStatus("Actualización descargada; se aplicará al reiniciar la app.") },
          { text: "Reiniciar ahora", onPress: () => { void Updates.reloadAsync(); } },
        ],
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Error desconocido";
      setOtaStatus(`No se pudo consultar o descargar la OTA: ${detail}`);
    } finally {
      setOtaBusy(false);
    }
  };

  const download = (manifest: Extract<UpdateCheck, { kind: "available" }>["manifest"]) => Alert.alert(
    "Descargar y verificar APK completa",
    "Guarda antes un respaldo. Se comprobarán el tamaño y SHA-256 antes de abrir el instalador de Android. No desinstales la app actual.",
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
      <Text className="text-[17px] font-bold">Actualizaciones</Text>
      <Text className="text-[13px] text-muted-foreground">Versión instalada: compilación {installed.versionCode}</Text>

      <View className="gap-item rounded-card bg-background p-inset">
        <Text className="font-bold">OTA · código y recursos</Text>
        {Updates.isEnabled && (
          <Text className="text-[13px] text-muted-foreground">
            {Updates.isEmbeddedLaunch ? "Código activo: incluido en la APK" : "Código activo: OTA aplicada"}
            {Updates.updateId ? ` · ${Updates.updateId.slice(0, 8)}` : ""}
          </Text>
        )}
        <Text className="text-[13px] text-muted-foreground">
          {Updates.isEnabled
            ? otaStatus ?? "OTA habilitada. Las actualizaciones compatibles se descargan al abrir la app y se aplican al reiniciarla."
            : "OTA no está habilitada en esta instalación."}
        </Text>
        <Button variant="ghost" disabled={otaBusy || !Updates.isEnabled} onPress={() => void checkOta()}>
          {otaBusy ? "Buscando OTA…" : "Buscar e instalar OTA"}
        </Button>
        <Button variant="ghost" onPress={() => setShowHistory(v => !v)}>{showHistory ? "Ocultar historial" : "Ver historial de cambios"}</Button>
        {showHistory && <View className="gap-item">
          <Text className="text-[13px] text-muted-foreground">Historial de versiones publicadas incluido en el código activo.</Text>
          {history.map((release, index) => <View key={release.version} className="gap-1">
            <Text className="font-bold">{release.version}{index === 0 ? " · versión de estas notas" : ""}</Text>
            <Text className="text-[12px] text-muted-foreground">{release.date}</Text>
            {release.changes.map(change => <Text key={change} className="text-[13px]">• {change}</Text>)}
          </View>)}
        </View>}
        <Button variant="ghost" onPress={() => setShowRoadmap(v => !v)}>{showRoadmap ? "Ocultar futuras actualizaciones" : "Ver futuras actualizaciones"}</Button>
        {showRoadmap && <View className="gap-item">
          <Text className="text-[13px] text-muted-foreground">Seis niveles del roadmap. Muestran trabajo pendiente y pueden cambiar a medida que se complete cada fase.</Text>
          {futureRoadmap.map(phase => <View key={phase.phase} className="gap-1">
            <Text className="font-bold">Nivel {phase.phase} · {phase.title}</Text>
            {phase.items.map(item => <Text key={item} className="text-[13px]">• {item}</Text>)}
          </View>)}
        </View>}
      </View>

      <View className="gap-item rounded-card bg-background p-inset">
        <Text className="font-bold">APK completa · cambios nativos</Text>
        {result?.kind === "available" ? (
          <>
            <Text>Versión {result.manifest.versionName} disponible ({(result.manifest.apk.size / 1048576).toFixed(0)} MB).</Text>
            <Text selectable className="text-[11px] text-muted-foreground">SHA-256 del APK: {result.manifest.apk.sha256}</Text>
            <Button variant="tinted" onPress={() => void backup()}>Compartir / guardar respaldo</Button>
            <Button disabled={downloading} onPress={() => download(result.manifest)}>
              {downloading ? "Descargando y verificando…" : "Descargar APK completa"}
            </Button>
          </>
        ) : result ? (
          <Text accessibilityLiveRegion="polite" className="text-[13px]">
            {result.kind === "rejected" ? `Actualización rechazada: ${result.reason}.` : MESSAGE[result.kind]}
          </Text>
        ) : null}
        <Button variant="ghost" disabled={busy} onPress={() => void check()}>{busy ? "Buscando APK…" : "Buscar APK completa"}</Button>
      </View>
    </View>
  );
}
