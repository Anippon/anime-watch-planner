import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import * as Updates from "expo-updates";

// A single in-flight check prevents duplicate requests when Android resumes the app.
let checking = false;
let lastCheckAt = 0;
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Silently checks for compatible signed OTA updates on startup and whenever
 * Android brings the app back to the foreground. Downloads and applies them
 * automatically; no notification or manual action is required.
 */
export function AutomaticOtaUpdates() {
  useEffect(() => {
    if (Platform.OS !== "android" || !Updates.isEnabled) return;

    let mounted = true;
    const checkAndApply = async () => {
      if (!mounted || checking || Date.now() - lastCheckAt < CHECK_INTERVAL_MS) return;
      checking = true;
      lastCheckAt = Date.now();
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!mounted || !result.isAvailable) return;

        const downloaded = await Updates.fetchUpdateAsync();
        if (!mounted || !downloaded.isNew) return;

        // The bundle has been downloaded and signature-verified by expo-updates.
        await Updates.reloadAsync();
      } catch {
        // Keep the current embedded/cached bundle when offline or when a check fails.
      } finally {
        checking = false;
      }
    };

    // Let expo-updates finish its native ON_LOAD check first.
    const startup = setTimeout(() => void checkAndApply(), 10_000);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void checkAndApply();
    });

    return () => {
      mounted = false;
      clearTimeout(startup);
      subscription.remove();
    };
  }, []);

  return null;
}
