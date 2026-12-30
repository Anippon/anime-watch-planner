import { createHash, sign } from "node:crypto";
import { basename, resolve } from "node:path";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { deriveApkManifestSigningKey } from "./apk-update-key.mjs";

const [apkPath, outputPath, versionName, versionCodeText, releaseTag] = process.argv.slice(2);
if (!apkPath || !outputPath || !versionName || !versionCodeText || !releaseTag) {
  throw new Error("Usage: sign-apk-update-manifest.mjs APK OUTPUT VERSION_NAME VERSION_CODE RELEASE_TAG");
}
if (!/^\d+\.\d+\.\d+$/.test(versionName)) throw new Error("versionName must use major.minor.patch");
const versionCode = Number(versionCodeText);
if (!Number.isSafeInteger(versionCode) || versionCode <= 3) throw new Error("APK release versionCode must be greater than the installed build 3");
if (!/^[\w.+-]+$/.test(releaseTag)) throw new Error("Release tag contains unsupported characters");

const apk = resolve(apkPath);
const output = resolve(outputPath);
const size = statSync(apk).size;
if (!Number.isSafeInteger(size) || size <= 0 || size > 250 * 1024 * 1024) throw new Error("APK size is outside the supported range");
const bytes = readFileSync(apk);
const apkName = basename(apk);
const manifest = {
  schema: 1,
  package: "app.animewatchplanner.rmzg3s",
  versionName,
  versionCode,
  apk: {
    url: `https://github.com/Anippon/anime-watch-planner/releases/download/${releaseTag}/${apkName}`,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    size,
  },
  certSha256: "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c",
  publishedAt: new Date().toISOString(),
};
const payload = Buffer.from(JSON.stringify(manifest), "utf8");
const { privateKey, publicKey } = deriveApkManifestSigningKey(process.env.AWP_OTA_PRIVATE_KEY);
if (process.env.EXPO_PUBLIC_UPDATE_PUBLIC_KEY !== publicKey) {
  throw new Error("Embedded APK manifest verification key does not match the release signing key");
}
const envelope = {
  payload: payload.toString("base64"),
  signature: sign(null, payload, privateKey).toString("base64"),
};
writeFileSync(output, JSON.stringify(envelope) + "\n", { mode: 0o600 });
console.log(`Signed APK manifest for ${versionName} (build ${versionCode}); size ${size} bytes.`);
