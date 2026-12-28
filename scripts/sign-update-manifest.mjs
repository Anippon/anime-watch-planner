// Firma el manifiesto de un APK ya firmado. La clave privada llega solo por el entorno.
//   APK=ruta VERSION_NAME=1.1.0 VERSION_CODE=2 PACKAGE=… APK_URL=… CERT_SHA256=… UPDATE_SIGNING_PRIVATE_KEY=PEM node scripts/sign-update-manifest.mjs salida.json
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

export function buildEnvelope(manifest, privateKeyPem) {
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("La clave de manifiesto debe ser Ed25519");
  const payload = Buffer.from(JSON.stringify(manifest));
  return JSON.stringify({ payload: payload.toString("base64"), signature: sign(null, payload, key).toString("base64") });
}
/** Clave pública en el formato que lleva la app (32 bytes en base64). */
export function publicKeyOf(privateKeyPem) {
  return createPublicKey(createPrivateKey(privateKeyPem)).export({ type: "spki", format: "der" }).subarray(-32).toString("base64");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const need = (name) => {
    const value = process.env[name];
    if (!value) throw new Error(`Falta ${name}`);
    return value;
  };
  const pem = need("UPDATE_SIGNING_PRIVATE_KEY");
  if (publicKeyOf(pem) !== need("EXPO_PUBLIC_UPDATE_PUBLIC_KEY")) throw new Error("La clave privada no corresponde a la pública incluida en la app");
  const apk = readFileSync(need("APK"));
  const output = process.argv[2] ?? "awp-update.json";
  writeFileSync(output, buildEnvelope({
    schema: 1,
    package: need("PACKAGE"),
    versionName: need("VERSION_NAME"),
    versionCode: Number(need("VERSION_CODE")),
    apk: { url: need("APK_URL"), sha256: createHash("sha256").update(apk).digest("hex"), size: apk.length },
    certSha256: need("CERT_SHA256").replaceAll(":", "").toLowerCase(),
    publishedAt: new Date().toISOString(),
  }, pem));
}
