// Validate the same leaf profile required by expo-updates Android before signing or building.
import { X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function assertOtaCertificate(pem) {
  if (typeof pem !== "string" || pem.includes("PRIVATE KEY") || (pem.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length !== 1) {
    throw new Error("Expected exactly one public OTA certificate");
  }
  const cert = new X509Certificate(pem);
  const now = Date.now();
  if (Date.parse(cert.validFrom) > now || Date.parse(cert.validTo) <= now) throw new Error("OTA certificate is not currently valid");
  if (cert.ca || cert.subject !== cert.issuer || !cert.verify(cert.publicKey)) throw new Error("Expected a self-signed non-CA OTA leaf certificate");
  if (cert.publicKey.asymmetricKeyType !== "rsa" || cert.publicKey.asymmetricKeyDetails.modulusLength < 2048) throw new Error("OTA certificate requires RSA of at least 2048 bits");
  // Node's keyUsage exposes the extended usages, not keyUsage's digitalSignature bit.
  const usage = execFileSync("openssl", ["x509", "-noout", "-ext", "keyUsage,extendedKeyUsage"], {
    input: pem, encoding: "utf8", env: { ...process.env, LC_ALL: "C" },
  });
  const digital = /^X509v3 Key Usage:[^\n]*\n\s*[^\n]*\bDigital Signature\b/m.test(usage);
  if (!digital || !cert.keyUsage?.includes("1.3.6.1.5.5.7.3.3")) {
    throw new Error("Invalid OTA certificate: require X509v3 Key Usage Digital Signature and Extended Key Usage Code Signing");
  }
  return cert;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cert = assertOtaCertificate(readFileSync(process.argv[2], "utf8"));
  console.log("OK [ota-cert-profile]: digitalSignature + codeSigning", cert.fingerprint256);
}
