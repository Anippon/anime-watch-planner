// Completa app.json sin credenciales en el repositorio. Ver docs/actualizaciones.md.
const fs = require("node:fs");
const path = require("node:path");
const { X509Certificate } = require("node:crypto");

module.exports = ({ config }) => {
  const env = process.env;
  const code = Number(env.AWP_VERSION_CODE || config.android?.versionCode || 1);
  if (!Number.isSafeInteger(code) || code < 1) throw new Error("AWP_VERSION_CODE debe ser un entero positivo");

  // OTA solo con servidor HTTPS y certificado de firma; a medias es un error, no un modo sin firma.
  const url = env.AWP_OTA_URL || "https://awp-ota.mgs-metal-gear-solid.workers.dev";
  const certificate = env.AWP_OTA_CERTIFICATE || path.join(__dirname, "ota-codesign-cert.pem");
  if (url || certificate) {
    if (!url?.startsWith("https://") || !certificate || !fs.existsSync(certificate)) {
      throw new Error("La actualización OTA requiere AWP_OTA_URL (https) y AWP_OTA_CERTIFICATE (archivo existente)");
    }
    const pem = fs.readFileSync(certificate, "utf8");
    if (pem.includes("PRIVATE KEY") || !pem.includes("-----BEGIN CERTIFICATE-----")) {
      throw new Error("AWP_OTA_CERTIFICATE debe ser el certificado público (PEM), nunca la clave privada");
    }
    const cert = new X509Certificate(pem);
    if (cert.ca || !cert.keyUsage?.includes("1.3.6.1.5.5.7.3.3") || !cert.verify(cert.publicKey)) {
      throw new Error("AWP_OTA_CERTIFICATE debe ser un certificado válido de firma de código Expo (Extended Key Usage: Code Signing)");
    }
  }
  // Expo resolves codeSigningCertificate relative to the project root. Convert runner temp paths first.
  const certificatePath = path.isAbsolute(certificate) ? path.relative(__dirname, certificate) : certificate;
  return {
    ...config,
    version: env.AWP_VERSION_NAME || config.version,
    android: { ...config.android, versionCode: code },
    // Una actualización JavaScript solo llega a un APK con el mismo código nativo.
    runtimeVersion: { policy: "fingerprint" },
    updates: url
      ? {
          enabled: true,
          url,
          checkAutomatically: "ON_LOAD",
          fallbackToCacheTimeout: 0,
          codeSigningCertificate: certificatePath,
          codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },
        }
      : { enabled: false },
  };
};
