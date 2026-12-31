import { useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import * as Updates from "expo-updates";
import { markExpectedAppRestart } from "../../lib/phone-diagnostics";

let checking = false;
let lastCheckAt = 0;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

function askToInstall(notes: string, sizeBytes?: number): Promise<boolean> {
  const size = typeof sizeBytes === "number" && Number.isFinite(sizeBytes) && sizeBytes > 0
    ? `\n\nDescarga: ${(sizeBytes / 1048576).toFixed(1)} MB.`
    : "";
  return new Promise(resolve => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    Alert.alert(
      "Actualización lista",
      "Hay una nueva versión de Anime Watch Planner. Al continuar se descargará y la aplicación se reiniciará para aplicar los cambios."
        + (notes ? "\n\nCambios:\n" + notes.slice(0, 1600) : "")
        + size,
      [
        { text: "Ahora no", style: "cancel", onPress: () => finish(false) },
        { text: "Actualizar y reiniciar", onPress: () => finish(true) },
      ],
      { cancelable: true, onDismiss: () => finish(false) },
    );
  });
}

/** Checks silently, then asks before downloading and restarting for an OTA. */
export function AutomaticOtaUpdates() {
  useEffect(() => {
    if (Platform.OS !== "android" || !Updates.isEnabled) return;

    let mounted = true;
    let appWasBackgrounded = false;

    const checkAndAsk = async () => {
      if (!mounted || checking || Date.now() - lastCheckAt < CHECK_INTERVAL_MS) return;
      checking = true;
      lastCheckAt = Date.now();
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!mounted || !result.isAvailable) return;

        const metadata = result.manifest && typeof result.manifest === "object"
          ? (result.manifest as { metadata?: { awpReleaseNotes?: unknown; awpDownloadBytes?: unknown } }).metadata
          : undefined;
        const notes = typeof metadata?.awpReleaseNotes === "string" ? metadata.awpReleaseNotes : "";
        const sizeBytes = typeof metadata?.awpDownloadBytes === "number" ? metadata.awpDownloadBytes : undefined;
        const consent = await askToInstall(notes, sizeBytes);
        if (!mounted || !consent) return;

        const fetched = await Updates.fetchUpdateAsync();
        if (!mounted || !fetched.isNew) return;
        await markExpectedAppRestart();
        await Updates.reloadAsync();
      } catch (error) {
        console.warn("[AutomaticOtaUpdates] Check/download failed:", error);
        if (mounted) {
          Alert.alert(
            "No se pudo aplicar la actualización",
            "La app seguirá con la versión actual. Puedes intentarlo otra vez más tarde.",
          );
        }
      } finally {
        checking = false;
      }
    };

    const startup = setTimeout(() => void checkAndAsk(), 2500);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "background" || state === "inactive") appWasBackgrounded = true;
      else if (state === "active" && appWasBackgrounded) {
        appWasBackgrounded = false;
        void checkAndAsk();
      }
    });

    return () => {
      mounted = false;
      clearTimeout(startup);
      subscription.remove();
    };
  }, []);

  return null;
}
