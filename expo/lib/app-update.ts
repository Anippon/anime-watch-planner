import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

import { requireNetwork } from "./network-policy";
import { checkForUpdate, type Installed, type UpdateCheck } from "./update-manifest";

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
