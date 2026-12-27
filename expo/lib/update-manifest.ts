// Manifiesto firmado de APK publicados. Puro (sin módulos nativos) para probarlo con bun.
// La firma Ed25519 autentica el manifiesto; la del APK la exige Android al instalar sobre la app.
import { ed25519 } from "@noble/curves/ed25519.js";

export const UPDATE_REPOSITORY = "Anippon/anime-watch-planner";
export const UPDATE_MANIFEST_URL = `https://github.com/${UPDATE_REPOSITORY}/releases/latest/download/awp-update.json`;
const MAX_MANIFEST = 16_384;
declare function atob(data: string): string;

export interface UpdateManifest {
  schema: 1;
  package: string;
  versionName: string;
  versionCode: number;
  apk: { url: string; sha256: string; size: number };
  certSha256: string;
  publishedAt: string;
}
export type UpdateCheck =
  | { kind: "available"; manifest: UpdateManifest }
  | { kind: "current" }
  | { kind: "unconfigured" }
  | { kind: "unpublished" }
  | { kind: "offline" }
  | { kind: "rejected"; reason: string };
export interface Installed { package: string; versionCode: number }

const base64 = (value: string): Uint8Array<ArrayBuffer> => {
  const raw = atob(value);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};
// Sin TextDecoder: no todas las versiones de Hermes lo traen.
const utf8 = (bytes: Uint8Array) => decodeURIComponent(Array.from(bytes, (b) => "%" + b.toString(16).padStart(2, "0")).join(""));
const HEX64 = /^[0-9a-f]{64}$/;
const positive = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;

/** Lanza con un motivo legible si la firma o cualquier campo no es exactamente lo esperado. */
export function verifyManifest(envelope: string, publicKey: string, expectedPackage: string): UpdateManifest {
  if (envelope.length > MAX_MANIFEST) throw new Error("Manifiesto demasiado grande");
  let payload: Uint8Array<ArrayBuffer>, ok = false;
  try {
    const doc = JSON.parse(envelope) as { payload?: unknown; signature?: unknown };
    if (typeof doc.payload !== "string" || typeof doc.signature !== "string") throw new Error("forma");
    payload = base64(doc.payload);
    ok = ed25519.verify(base64(doc.signature), payload, base64(publicKey));
  } catch {
    throw new Error("Manifiesto ilegible");
  }
  if (!ok) throw new Error("La firma del manifiesto no es válida");
  const m = JSON.parse(utf8(payload)) as UpdateManifest;
  if (m?.schema !== 1) throw new Error("Formato de manifiesto no admitido");
  if (m.package !== expectedPackage) throw new Error("El manifiesto es de otra aplicación");
  if (!positive(m.versionCode) || typeof m.versionName !== "string" || !/^\d+\.\d+\.\d+$/.test(m.versionName)) throw new Error("Versión inválida");
  if (!m.apk || !HEX64.test(m.apk.sha256) || !HEX64.test(m.certSha256) || !positive(m.apk.size)) throw new Error("Huellas del APK inválidas");
  const prefix = `https://github.com/${UPDATE_REPOSITORY}/releases/download/`;
  if (typeof m.apk.url !== "string" || !m.apk.url.startsWith(prefix) || !/^[\w.+-]+\/[\w.+-]+\.apk$/.test(m.apk.url.slice(prefix.length)) || m.apk.url.includes("..")) {
    throw new Error("La descarga no pertenece a las publicaciones del proyecto");
  }
  return m;
}

export async function checkForUpdate(options: {
  publicKey: string | undefined;
  installed: Installed | null;
  request: (url: string) => Promise<{ status: number; text: () => Promise<string> }>;
}): Promise<UpdateCheck> {
  const { publicKey, installed, request } = options;
  if (!publicKey || !installed) return { kind: "unconfigured" };
  let body: string;
  try {
    const response = await request(UPDATE_MANIFEST_URL);
    if (response.status === 404) return { kind: "unpublished" };
    if (response.status !== 200) return { kind: "offline" };
    body = await response.text();
  } catch {
    return { kind: "offline" };
  }
  try {
    const manifest = verifyManifest(body, publicKey, installed.package);
    // Nunca se ofrece reinstalar ni bajar de versión.
    return manifest.versionCode > installed.versionCode ? { kind: "available", manifest } : { kind: "current" };
  } catch (error) {
    return { kind: "rejected", reason: error instanceof Error ? error.message : "Manifiesto inválido" };
  }
}
