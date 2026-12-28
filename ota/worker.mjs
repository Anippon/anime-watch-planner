// Servidor mínimo del protocolo expo-updates v1 sobre Workers Free con archivos estáticos (sin KV, R2 ni secretos).
// No firma nada: entrega el manifiesto y la firma que generó scripts/ota-publish.mjs. Sin desplegar ni probar en real.
const RUNTIME = /^[A-Za-z0-9._-]{1,64}$/;
const HEADERS = { "expo-protocol-version": "1", "expo-sfv-version": "0", "cache-control": "private, max-age=0" };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET") return new Response("Método no permitido", { status: 405 });
    if (url.pathname.startsWith("/files/")) return env.ASSETS.fetch(request);
    if (url.pathname !== "/" && url.pathname !== "/manifest") return new Response("No encontrado", { status: 404 });

    const runtime = request.headers.get("expo-runtime-version") ?? "";
    if (request.headers.get("expo-platform") !== "android" || !RUNTIME.test(runtime)) {
      return new Response("Petición de actualización no válida", { status: 400 });
    }
    const read = (ext) => env.ASSETS.fetch(new Request(`${url.origin}/manifests/${runtime}.${ext}`));
    const [manifest, signature] = await Promise.all([read("json"), read("sig")]);
    // Sin actualización para este código nativo, o sin firma: no se ofrece nada; nunca un manifiesto sin firmar.
    if (!manifest.ok || !signature.ok) return new Response(null, { status: 204, headers: HEADERS });
    const body = await manifest.text();
    if (JSON.parse(body).id === request.headers.get("expo-current-update-id")) return new Response(null, { status: 204, headers: HEADERS });
    return new Response(body, {
      headers: { ...HEADERS, "content-type": "application/json", "expo-signature": (await signature.text()).trim() },
    });
  },
};
