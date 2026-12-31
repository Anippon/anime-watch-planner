import type { UpdateManifest } from "./update-manifest";

export interface DownloadedApk {
  readonly size: number;
  digest(algorithm: "SHA-256"): Promise<string>;
  delete(): void;
}

/**
 * Opens the installer only after the downloaded bytes match the signed manifest.
 * Failed or incomplete artifacts are removed; a verified artifact stays in cache
 * so Android can read it after this function hands it to the package installer.
 */
export async function verifyAndOpenApk(
  manifest: UpdateManifest,
  file: DownloadedApk,
  openInstaller: (file: DownloadedApk) => Promise<void>,
): Promise<void> {
  try {
    if (file.size !== manifest.apk.size) {
      throw new Error("El tamaño del APK descargado no coincide con el manifiesto firmado.");
    }
    const actualSha256 = await file.digest("SHA-256");
    if (!/^[0-9a-f]{64}$/.test(actualSha256) || actualSha256 !== manifest.apk.sha256) {
      throw new Error("El SHA-256 del APK descargado no coincide con el manifiesto firmado.");
    }
    await openInstaller(file);
  } catch (error) {
    try { file.delete(); } catch { /* Preserve the verification or installer error. */ }
    throw error;
  }
}
