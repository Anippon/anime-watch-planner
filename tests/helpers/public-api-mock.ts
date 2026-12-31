// Un solo doble de `public-api` para todas las pruebas: bun comparte los módulos simulados entre archivos,
// así que cada archivo cambia el comportamiento en `api` en vez de registrar un doble distinto.
export const api = {
  publicJson: async (_url: string): Promise<unknown> => ({}),
  aniQuery: async (): Promise<unknown> => ({}),
  providerHealth: (): unknown[] => [],
  onProvider: (_ok: boolean) => undefined as void,
};
export function resetApi() {
  api.publicJson = async () => ({}); api.aniQuery = async () => ({}); api.providerHealth = () => []; api.onProvider = () => undefined;
}
export const publicApiMock = () => ({
  JIKAN: "https://api.jikan.moe/v4",
  TENRAI: "https://api.tenrai.org/v1",
  FALLBACK_HOSTS: ["api.jikan.moe"],
  positiveId: (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n > 0,
  loadProviderHealth: async () => undefined,
  providerHealth: () => api.providerHealth(),
  publicJson: (url: string) => api.publicJson(url),
  aniQuery: () => api.aniQuery(),
  providerCall: async <T>(_host: string, run: () => Promise<T>, ignore: (e: unknown) => boolean = () => false) => {
    try { const v = await run(); api.onProvider(true); return v; } catch (e) { if (!ignore(e)) api.onProvider(false); throw e; }
  },
});
