import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";

import { requireNetwork } from "./network-policy";
import { verifyAndOpenApk } from "./update-download-core";
import { checkForUpdate, MAX_APK_SIZE_BYTES, type Installed, type UpdateCheck, type UpdateManifest } from "./update-manifest";

const native = Platform.OS === "android" && !!requireOptionalNativeModule("ExpoApplication");

/** Versión realmente instalada (no la del paquete JavaScript, que puede llegar por OTA). */
export function installedApp(): Installed | null {
  if (!native) return null;
  const Application = require("expo-application") as typeof import("expo-application");
  const versionCode = Number(Application.nativeBuildVersion);
  return Application.applicationId && Number.isSafeInteger(versionCode) ? { package: Application.applicationId, versionCode } : null;
}

export async function checkAppUpdate(): Promise<UpdateCheck> {
  try { await requireNetwork(); } catch { return { kind: "offline" }; }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    return await checkForUpdate({
      publicKey: process.env.EXPO_PUBLIC_UPDATE_PUBLIC_KEY,
      installed: installedApp(),
      request: (url) => fetch(url, { signal: controller.signal, headers: { "Cache-Control": "no-cache" } }),
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Download, verify exact size and SHA-256, then hand the file to Android's installer. */
export async function downloadAndInstallUpdate(manifest: UpdateManifest): Promise<void> {
  const destination = new File(Paths.cache, "anime-watch-planner-update.apk");
  const controller = new AbortController();
  try {
    if (destination.exists) destination.delete();
    const file = await File.downloadFileAsync(manifest.apk.url, destination, {
      idempotent: true,
      signal: controller.signal,
      onProgress: ({ bytesWritten }) => {
        if (bytesWritten > manifest.apk.size || bytesWritten > MAX_APK_SIZE_BYTES) controller.abort();
      },
    });
    await verifyAndOpenApk(manifest, file, (verified) =>
      (verified as File).preview({
        mimeType: "application/vnd.android.package-archive",
        title: "Actualizar Mi anime",
      }),
    );
  } catch (error) {
    if (destination.exists) {
      try { destination.delete(); } catch { /* Best-effort cleanup after failed or cancelled download. */ }
    }
    throw error;
  }
}
