import { useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import * as Updates from "expo-updates";

let checking = false;
let lastCheckAt = 0;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

function askToDownload(): Promise<boolean> {
  return new Promise(resolve => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    Alert.alert(
      "Actualización disponible",
      "Hay una nueva actualización de Anime Watch Planner. ¿Quieres descargarla ahora?",
      [
        { text: "Más tarde", style: "cancel", onPress: () => finish(false) },
        { text: "Ver cambios y descargar", onPress: () => finish(true) },
      ],
      { cancelable: true, onDismiss: () => finish(false) },
    );
  });
}

function askToApply(): Promise<boolean> {
  return new Promise(resolve => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    Alert.alert(
      "Actualización lista",
      "La actualización se descargó y verificó. ¿Quieres reiniciar la aplicación ahora para aplicarla?",
      [
        { text: "Después", style: "cancel", onPress: () => finish(false) },
        { text: "Reiniciar ahora", onPress: () => finish(true) },
      ],
      { cancelable: true, onDismiss: () => finish(false) },
    );
  });
}

/** Checks silently on app entry, but always asks before downloading or applying an OTA. */
export function AutomaticOtaUpdates() {
  const { isUpdatePending } = Updates.useUpdates();

  useEffect(() => {
    if (Platform.OS !== "android" || !Updates.isEnabled) return;

    let mounted = true;
    let appWasBackgrounded = false;

    const checkAndAsk = async () => {
      if (!mounted || checking || Date.now() - lastCheckAt < CHECK_INTERVAL_MS) return;
      checking = true;
      lastCheckAt = Date.now();
      try {
        // A previously downloaded update must never be applied without consent.
        if (isUpdatePending) {
          const apply = await askToApply();
          if (mounted && apply) await Updates.reloadAsync();
          return;
        }

        const result = await Updates.checkForUpdateAsync();
        if (!mounted || !result.isAvailable) return;

        const notes = result.manifest && typeof result.manifest === "object"
          ? (result.manifest as { metadata?: { awpReleaseNotes?: unknown } }).metadata?.awpReleaseNotes
          : undefined;
        const detail = typeof notes === "string" && notes.trim()
          ? "\n\nCambios:\n" + notes.slice(0, 1600)
          : "";

        const download = await new Promise<boolean>(resolve => {
          Alert.alert(
            "Actualización disponible",
            "Hay una nueva actualización compatible." + detail + "\n\n¿Quieres descargarla ahora?",
            [
              { text: "Más tarde", style: "cancel", onPress: () => resolve(false) },
              { text: "Descargar", onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
          );
        });
        if (!mounted || !download) return;

        const fetched = await Updates.fetchUpdateAsync();
        if (!mounted || !(fetched.isNew || isUpdatePending)) return;

        const apply = await askToApply();
        if (mounted && apply) await Updates.reloadAsync();
      } catch (error) {
        console.warn("[AutomaticOtaUpdates] Check/download failed:", error);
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
