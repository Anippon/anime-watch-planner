import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import * as Updates from "expo-updates";

let checking = false;
let lastCheckAt = 0;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Applies any update already downloaded by expo-updates at native ON_LOAD,
 * otherwise checks, downloads and applies a compatible signed OTA.
 */
export function AutomaticOtaUpdates() {
  const { isUpdatePending } = Updates.useUpdates();
  useEffect(() => {
    if (Platform.OS !== "android" || !Updates.isEnabled) return;

    let mounted = true;
    let appWasBackgrounded = false;

    const applyPending = async () => {
      if (!mounted || checking) return;
      checking = true;
      try {
        // ON_LOAD may already have downloaded the bundle before JS starts.
        // In that case checkForUpdateAsync can report no new update, while
        // isUpdatePending tells us the downloaded bundle still needs reload.
        if (isUpdatePending) {
          await Updates.reloadAsync();
          return;
        }

        if (Date.now() - lastCheckAt < CHECK_INTERVAL_MS) return;
        lastCheckAt = Date.now();

        const result = await Updates.checkForUpdateAsync();
        if (!mounted) return;

        if (isUpdatePending) {
          await Updates.reloadAsync();
          return;
        }
        if (!result.isAvailable) return;

        const downloaded = await Updates.fetchUpdateAsync();
        if (!mounted) return;

        if (downloaded.isNew || isUpdatePending) {
          await Updates.reloadAsync();
        }
      } catch (error) {
        // Do not interrupt startup/offline use; a later foreground event retries.
        console.warn("[AutomaticOtaUpdates] Check/apply failed:", error);
      } finally {
        checking = false;
      }
    };

    // Allow the native ON_LOAD check/download to finish before inspecting pending state.
    const startup = setTimeout(() => void applyPending(), 12_000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "background" || state === "inactive") {
        appWasBackgrounded = true;
      } else if (state === "active" && appWasBackgrounded) {
        appWasBackgrounded = false;
        void applyPending();
      }
    });

    return () => {
      mounted = false;
      clearTimeout(startup);
      subscription.remove();
    };
  }, [isUpdatePending]);

  return null;
}
