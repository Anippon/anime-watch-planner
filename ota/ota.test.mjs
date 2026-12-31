import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createVerify, X509Certificate } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildManifest, signBody } from "../scripts/ota-publish.mjs";
import worker from "./worker.mjs";
import { assertOtaCertificate } from "../scripts/ota-certificate.mjs";

const dir = mkdtempSync(join(tmpdir(), "awp-ota-"));
// Claves de un solo uso para la prueba; nunca salen de la carpeta temporal.
const pair = (name, signing = true) => {
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=test",
    "-keyout", join(dir, name + ".key"), "-out", join(dir, name + ".crt"),
    ...(signing ? ["-addext", "basicConstraints=critical,CA:FALSE", "-addext", "keyUsage=critical,digitalSignature", "-addext", "extendedKeyUsage=codeSigning"] : [])], { stdio: "ignore" });
  return { key: readFileSync(join(dir, name + ".key"), "utf8"), cert: readFileSync(join(dir, name + ".crt"), "utf8") };
};
const a = pair("a"), b = pair("b");
const dist = join(dir, "dist");
mkdirSync(join(dist, "assets"), { recursive: true });
writeFileSync(join(dist, "index.hbc"), "bundle");
writeFileSync(join(dist, "assets", "abc"), "png");
writeFileSync(join(dist, "metadata.json"), JSON.stringify({ fileMetadata: { android: { bundle: "index.hbc", assets: [{ path: "assets/abc", ext: "png" }] } } }));
const config = { android: { package: "app.animewatchplanner.rmzg3s" }, scheme: "x" };
const make = (over = {}) => buildManifest({ dist, runtimeVersion: "abc123", baseUrl: "https://ota.example/", expoConfig: config, id: "11111111-1111-4111-8111-111111111111", ...over });

test("el manifiesto apunta a archivos de su versión y conserva la configuración de la app", () => {
  const m = make();
  assert.equal(m.launchAsset.url, "https://ota.example/files/abc123/11111111-1111-4111-8111-111111111111/index.hbc");
  assert.equal(m.assets[0].fileExtension, ".png");
  assert.equal(m.assets[0].contentType, "image/png");
  assert.equal(m.extra.expoClient.android.package, "app.animewatchplanner.rmzg3s");
  assert.throws(() => make({ baseUrl: "http://ota.example" }));
  assert.throws(() => make({ runtimeVersion: "../x" }));
  assert.throws(() => make({ expoConfig: {} }));
});

test("la firma se verifica con el certificado y se rechaza una clave ajena", () => {
  const body = JSON.stringify(make());
  const header = signBody(body, a.key, a.cert);
  const sig = /^sig="([^"]+)", keyid="main", alg="rsa-v1_5-sha256"$/.exec(header)[1];
  const pub = new X509Certificate(a.cert).publicKey;
  assert.equal(createVerify("RSA-SHA256").update(body).verify(pub, sig, "base64"), true);
  assert.equal(createVerify("RSA-SHA256").update(body + " ").verify(pub, sig, "base64"), false);
  assert.throws(() => signBody(body, b.key, a.cert), /no corresponde/);
});

test("el servidor solo entrega manifiestos firmados de la versión pedida", async () => {
  const body = JSON.stringify(make()), sig = signBody(body, a.key, a.cert);
  const files = { "/manifests/abc123.json": body, "/manifests/abc123.sig": sig, "/manifests/nosig.json": body, "/files/abc123/x": "f" };
  const env = { ASSETS: { fetch: async (r) => { const p = new URL(r.url).pathname; return p in files ? new Response(files[p]) : new Response("", { status: 404 }); } } };
  const ask = (headers, path = "/manifest", method = "GET") => worker.fetch(new Request("https://ota.example" + path, { method, headers }), env);
  const ok = await ask({ "expo-platform": "android", "expo-runtime-version": "abc123" });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("expo-signature"), sig);
  assert.equal(ok.headers.get("expo-protocol-version"), "1");
  assert.equal(await ok.text(), body);
  assert.equal((await ask({ "expo-platform": "android", "expo-runtime-version": "otra" })).status, 204);
  assert.equal((await ask({ "expo-platform": "android", "expo-runtime-version": "nosig" })).status, 204);
  assert.equal((await ask({ "expo-platform": "android", "expo-runtime-version": "abc123", "expo-current-update-id": "11111111-1111-4111-8111-111111111111" })).status, 204);
  assert.equal((await ask({ "expo-platform": "android", "expo-runtime-version": "../x" })).status, 400);
  assert.equal((await ask({ "expo-platform": "ios", "expo-runtime-version": "abc123" })).status, 400);
  assert.equal((await ask({}, "/files/abc123/x")).status, 200);
  assert.equal((await ask({}, "/manifest", "POST")).status, 405);
});


test("rechaza antes de firmar un certificado sin usos X509 de firma de código", () => {
  const legacy = pair("invalid-legacy", false);
  assert.throws(() => assertOtaCertificate(legacy.cert));
  assert.throws(() => signBody(JSON.stringify(make()), legacy.key, legacy.cert));
  const active = readFileSync(new URL("../expo/ota-codesign-cert.pem", import.meta.url), "utf8");
  assertOtaCertificate(active);
});
