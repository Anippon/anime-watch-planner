import { appendFileSync } from "node:fs";
import { createHash, createPrivateKey, createPublicKey } from "node:crypto";

const DOMAIN = Buffer.from("Anime Watch Planner APK manifest signing v1\0", "utf8");
const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

export function deriveApkManifestSigningKey(pem) {
  if (typeof pem !== "string" || !pem.includes("PRIVATE KEY")) {
    throw new Error("AWP_OTA_PRIVATE_KEY must be configured to derive the APK manifest signing key");
  }
  const seed = createHash("sha256").update(DOMAIN).update(pem, "utf8").digest();
  const privateKey = createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
    format: "der",
    type: "pkcs8",
  });
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  const publicKey = Buffer.from(spki).subarray(-32).toString("base64");
  return { privateKey, publicKey };
}

if (process.argv[1] && new URL(import.meta.url).pathname === new URL("file://" + process.argv[1]).pathname) {
  const { publicKey } = deriveApkManifestSigningKey(process.env.AWP_OTA_PRIVATE_KEY);
  if (process.argv.includes("--github-env")) {
    const destination = process.env.GITHUB_ENV;
    if (!destination) throw new Error("GITHUB_ENV is unavailable");
    appendFileSync(destination, `EXPO_PUBLIC_UPDATE_PUBLIC_KEY=${publicKey}\n`, { mode: 0o600 });
    console.log("APK manifest public verification key configured for this workflow.");
  } else {
    throw new Error("Use --github-env so the public key is not copied into logs.");
  }
}
