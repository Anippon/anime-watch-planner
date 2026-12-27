import { expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";

// @ts-expect-error script de publicación sin tipos
import { buildEnvelope, publicKeyOf } from "../../scripts/sign-update-manifest.mjs";
import { checkForUpdate, MAX_APK_SIZE_BYTES, UPDATE_MANIFEST_URL, verifyManifest } from "../lib/update-manifest";
import { verifyAndOpenApk } from "../lib/update-download-core";
// @ts-expect-error configuración CommonJS
import appConfig from "../app.config.js";

// Claves efímeras generadas en cada ejecución; no existe ninguna clave guardada.
const pem = () => generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const key = pem(), publicKey: string = publicKeyOf(key);
const PACKAGE = "app.animewatchplanner.rmzg3s";
const manifest = {
  schema: 1, package: PACKAGE, versionName: "1.1.0", versionCode: 2,
  apk: { url: "https://github.com/Anippon/anime-watch-planner/releases/download/v1.1.0/mi-anime-1.1.0.apk", sha256: "a".repeat(64), size: 1000 },
  certSha256: "b".repeat(64), publishedAt: "2026-12-27T00:00:00.000Z",
};
const envelope = (over: object = {}, signer = key): string => buildEnvelope({ ...manifest, ...over }, signer);
const answer = (body: string, status = 200) => async (url: string) => { expect(url).toBe(UPDATE_MANIFEST_URL); return { status, text: async () => body }; };
const installed = { package: PACKAGE, versionCode: 1 };
const check = (body: string, over: object = {}) => checkForUpdate({ publicKey, installed, request: answer(body), ...over });

test("ofrece solo una versión superior con firma válida", async () => {
  expect(await check(envelope())).toMatchObject({ kind: "available", manifest: { versionCode: 2 } });
  expect((await check(envelope({ versionCode: 1 }))).kind).toBe("current");
  expect((await check(envelope(), { installed: { ...installed, versionCode: 9 } })).kind).toBe("current");
});

test("rechaza firma ajena, contenido alterado, otra app y descargas externas", async () => {
  expect((await check(envelope({}, pem()))).kind).toBe("rejected");
  const doc = JSON.parse(envelope()) as { payload: string; signature: string };
  const altered = Buffer.from(JSON.stringify({ ...manifest, versionCode: 3 })).toString("base64");
  expect((await check(JSON.stringify({ ...doc, payload: altered }))).kind).toBe("rejected");
  expect((await check(JSON.stringify({ ...doc, extra: true }))).kind).toBe("rejected");
  for (const signature of ["!", Buffer.from("short").toString("base64")]) {
    expect((await check(JSON.stringify({ ...doc, signature }))).kind).toBe("rejected");
  }
  expect((await check(envelope(), { publicKey: "not-base64" })).kind).toBe("rejected");
  for (const over of [
    { package: "com.example.other" },
    { schema: 2 },
    { apk: { ...manifest.apk, url: "https://example.invalid/a.apk" } },
    { apk: { ...manifest.apk, url: "https://github.com/Anippon/anime-watch-planner/releases/download/../../x/a.apk" } },
    { apk: { ...manifest.apk, sha256: "no" } },
    { apk: { ...manifest.apk, size: 0 } },
    { apk: { ...manifest.apk, size: MAX_APK_SIZE_BYTES + 1 } },
    { certSha256: "" },
    { publishedAt: "no-es-una-fecha" },
  ]) expect(() => verifyManifest(envelope(over), publicKey, PACKAGE)).toThrow();
  expect((await check("<html>")).kind).toBe("rejected");
});

test("solo entrega el APK al instalador después de comprobar tamaño y SHA-256", async () => {
  const events: string[] = [];
  const file = {
    size: manifest.apk.size,
    digest: async (algorithm: "SHA-256") => {
      events.push(`digest:${algorithm}`);
      return manifest.apk.sha256;
    },
    delete: () => events.push("delete"),
  };
  await verifyAndOpenApk(manifest, file, async () => { events.push("open"); });
  expect(events).toEqual(["digest:SHA-256", "open"]);
});

test("no abre el instalador y borra el APK si cambia el tamaño, el hash o falla la lectura", async () => {
  for (const downloaded of [
    { size: manifest.apk.size + 1, digest: async () => manifest.apk.sha256 },
    { size: manifest.apk.size, digest: async () => "c".repeat(64) },
    { size: manifest.apk.size, digest: async () => { throw new Error("digest falló"); } },
  ]) {
    let opened = false, deleted = false;
    await expect(verifyAndOpenApk(manifest, { ...downloaded, delete: () => { deleted = true; } }, async () => { opened = true; }))
      .rejects.toThrow();
    expect(opened).toBe(false);
    expect(deleted).toBe(true);
  }
});

test("borra un APK verificado si Android no puede abrir el instalador", async () => {
  let deleted = false;
  await expect(verifyAndOpenApk(manifest, {
    size: manifest.apk.size,
    digest: async () => manifest.apk.sha256,
    delete: () => { deleted = true; },
  }, async () => { throw new Error("installer unavailable"); })).rejects.toThrow("installer unavailable");
  expect(deleted).toBe(true);
});

test("sin clave no consulta nada; sin red o sin publicación no afirma nada", async () => {
  const never = async () => { throw new Error("no debe llamarse"); };
  expect((await checkForUpdate({ publicKey: undefined, installed, request: never })).kind).toBe("unconfigured");
  expect((await checkForUpdate({ publicKey, installed: null, request: never })).kind).toBe("unconfigured");
  expect((await checkForUpdate({ publicKey, installed, request: never })).kind).toBe("offline");
  expect((await checkForUpdate({ publicKey, installed, request: answer("", 404) })).kind).toBe("unpublished");
});

test("OTA desactivada sin configuración y nunca sin firma", () => {
  const saved = { url: process.env.AWP_OTA_URL, cert: process.env.AWP_OTA_CERTIFICATE };
  delete process.env.AWP_OTA_URL; delete process.env.AWP_OTA_CERTIFICATE;
  try {
    const config = appConfig({ config: { version: "1.0.0", android: { package: PACKAGE } } });
    expect(config.updates).toEqual({ enabled: false });
    expect(config.runtimeVersion).toEqual({ policy: "fingerprint" });
    expect(config.android.versionCode).toBe(1);
    process.env.AWP_OTA_URL = "https://updates.example.invalid/manifest";
    expect(() => appConfig({ config: {} })).toThrow();
  } finally {
    if (saved.url) process.env.AWP_OTA_URL = saved.url; else delete process.env.AWP_OTA_URL;
    if (saved.cert) process.env.AWP_OTA_CERTIFICATE = saved.cert;
  }
});
