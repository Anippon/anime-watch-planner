import { Directory, Paths } from "expo-file-system";

/** Removes language models downloaded by the retired on-device Google translator. */
export async function cleanupLegacyGoogleTranslationModels(): Promise<boolean> {
  try {
    const parent = Paths.document.parentDirectory;
    if (!parent) return true;
    const models = new Directory(parent, "no_backup", "com.google.mlkit.translate.models");
    if (models.exists) models.delete();
    return true;
  } catch {
    return false;
  }
}
