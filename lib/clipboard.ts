// Copiar al portapapeles. El módulo nativo llega con el APK nuevo; con uno anterior se ofrece compartir el texto.
import { requireOptionalNativeModule } from "expo";
import { Platform, Share } from "react-native";
import type * as ClipboardModule from "expo-clipboard";

const Clipboard: typeof ClipboardModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoClipboard") ? require("expo-clipboard") : null;
/** `true` si quedó copiado; `false` si se abrió el menú de compartir en su lugar. */
export async function copyText(text: string): Promise<boolean> {
  if (Clipboard) { try { await Clipboard.setStringAsync(text); return true; } catch { /* se ofrece compartir */ } }
  await Share.share({ message: text }).catch(() => undefined);
  return false;
}
