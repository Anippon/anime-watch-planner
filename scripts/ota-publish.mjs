// Prepara una actualización OTA firmada para el servidor de ota/worker.mjs. La clave privada llega solo por el entorno.
//   cd expo && bunx expo export --platform android && bunx expo config --json --type public > /tmp/expo-config.json
//   AWP_OTA_URL=https://… AWP_OTA_RUNTIME=<huella del resumen del APK> AWP_OTA_CERTIFICATE=cert.pem \
//   AWP_OTA_PRIVATE_KEY="$(cat clave.pem)" node scripts/ota-publish.mjs expo/dist /tmp/expo-config.json ota/public
import { createHash, createPrivateKey, createPublicKey, createSign, randomUUID } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assertOtaCertificate } from "./ota-certificate.mjs";

const TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
  ttf: "font/ttf", otf: "font/otf", json: "application/json", mp3: "audio/mpeg", mp4: "video/mp4", db: "application/octet-stream" };
export const RUNTIME = /^[A-Za-z0-9._-]{1,64}$/;

/** Manifiesto del protocolo expo-updates v1 a partir de la salida de `expo export`. */
export function buildManifest({ dist, runtimeVersion, baseUrl, expoConfig, id = randomUUID(), createdAt = new Date().toISOString() }) {
  if (!RUNTIME.test(runtimeVersion ?? "")) throw new Error("AWP_OTA_RUNTIME no es una versión de ejecución válida");
  if (!/^https:\/\/[^\s?#]+$/.test(baseUrl ?? "")) throw new Error("AWP_OTA_URL debe ser https, sin consulta");
  if (!expoConfig?.android?.package) throw new Error("Falta la configuración pública de Expo (android.package)");
  const meta = JSON.parse(readFileSync(join(dist, "metadata.json"), "utf8")).fileMetadata?.android;
  if (!meta?.bundle) throw new Error("La exportación no contiene el paquete de Android");
  const root = baseUrl.replace(/\/+$/, "");
  let downloadBytes = 0;
  const entry = (path, ext, contentType) => {
    const file = readFileSync(join(dist, path));
    downloadBytes += file.byteLength;
    return {
      hash: createHash("sha256").update(file).digest("base64url"),
      key: createHash("md5").update(file).digest("hex"),
      ...(ext ? { fileExtension: "." + ext } : {}),
      contentType,
      url: `${root}/files/${runtimeVersion}/${id}/${path}`,
    };
  };
  return {
    id, createdAt, runtimeVersion,
    launchAsset: entry(meta.bundle, null, "application/javascript"),
    assets: (meta.assets ?? []).map((a) => entry(a.path, a.ext, TYPES[a.ext] ?? "application/octet-stream")),
    metadata: { awpDownloadBytes: downloadBytes },
    extra: { expoClient: expoConfig },
  };
}

/** Firma RSA-SHA256 del cuerpo exacto; rechaza una clave que no sea la del certificado incluido en el APK. */
export function signBody(body, privateKeyPem, certificatePem) {
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "rsa") throw new Error("La clave de firma OTA debe ser RSA");
  const spki = (k) => k.export({ type: "spki", format: "der" });
  if (!spki(createPublicKey(key)).equals(spki(assertOtaCertificate(certificatePem).publicKey))) {
    throw new Error("La clave privada no corresponde al certificado incluido en la app");
  }
  const sig = createSign("RSA-SHA256").update(body).sign(key, "base64");
  return `sig="${sig}", keyid="main", alg="rsa-v1_5-sha256"`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const need = (name) => {
    const value = process.env[name];
    if (!value) throw new Error(`Falta ${name}`);
    return value;
  };
  const [dist, configFile, out] = process.argv.slice(2);
  if (!dist || !configFile || !out) throw new Error("Uso: ota-publish.mjs <dist> <expo-config.json> <salida>");
  const runtimeVersion = need("AWP_OTA_RUNTIME");
  const manifest = buildManifest({ dist, runtimeVersion, baseUrl: need("AWP_OTA_URL"), expoConfig: JSON.parse(readFileSync(configFile, "utf8")) });
  const sourceCommit = process.env.AWP_OTA_SOURCE_COMMIT;
  if (sourceCommit !== undefined) {
    if (!/^[a-f0-9]{40}$/.test(sourceCommit)) throw new Error("Invalid OTA source commit");
    manifest.metadata.awpSourceCommit = sourceCommit;
  }
  const history = JSON.parse(readFileSync(new URL("../expo/ota-history.json", import.meta.url), "utf8"));
  const latest = history[0];
  if (latest && Array.isArray(latest.changes)) {
    const bytes = manifest.metadata.awpDownloadBytes;
    const sizeNote = `Peso de archivos OTA: ${(bytes / 1_000_000).toFixed(2)} MB (${bytes.toLocaleString("es-CL")} bytes).`;
    manifest.metadata.awpReleaseNotes = [latest.version, sizeNote, ...latest.changes.map(change => "• " + change)].join("\n");
  }
  const body = JSON.stringify(manifest);
  const signature = signBody(body, need("AWP_OTA_PRIVATE_KEY"), readFileSync(need("AWP_OTA_CERTIFICATE"), "utf8"));
  mkdirSync(join(out, "manifests"), { recursive: true });
  // El servidor entrega estos dos archivos tal cual: el cuerpo firmado no se vuelve a serializar.
  writeFileSync(join(out, "manifests", runtimeVersion + ".json"), body);
  writeFileSync(join(out, "manifests", runtimeVersion + ".sig"), signature);
  cpSync(dist, join(out, "files", runtimeVersion, manifest.id), { recursive: true });
  console.log(`Actualización ${manifest.id} lista para la versión de ejecución ${runtimeVersion}`);
}
