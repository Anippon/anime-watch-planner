// Requests for public metadata only; never download audio/video here.
const clocks = new Map<string, number>();
const blocked = new Map<string, number>();
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export async function publicJson<T>(url: string, options: RequestInit = {}, ms = 10000): Promise<T> {
  const host = /^https:\/\/([^/]+)/.exec(url)?.[1] ?? "";
  const interval = host === "api.tenrai.org" ? 250 : host === "taizen.moe" ? 600 : host === "graphql.anilist.co" ? 2100 : 0;
  const now = Date.now();
  if ((blocked.get(host) ?? 0) > now) throw new Error(host + ": límite temporal de consultas");
  const start = Math.max(now, clocks.get(host) ?? 0);
  if (start - now >= ms) throw new Error(host + ": consultas ocupadas, reintenta");
  clocks.set(host, start + interval);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Race includes rate-limit wait, connection and body. Abort alone is not reliable on every RN version.
    return await Promise.race([
      new Promise<T>((_, reject) => { timer = setTimeout(() => {
        controller.abort();
        reject(new Error(host + ": sin respuesta a tiempo"));
      }, ms); }),
      (async () => {
        if (start > now) await delay(start - now);
        if (controller.signal.aborted) throw new Error("Consulta cancelada");
        if ((blocked.get(host) ?? 0) > Date.now()) throw new Error(host + ": límite temporal de consultas");
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (response.status === 429) {
          const seconds = Number(response.headers.get("retry-after"));
          blocked.set(host, Date.now() + 1000 * Math.max(5, Math.min(120, seconds || 30)));
        }
        if (!response.ok) throw new Error(host + ": HTTP " + response.status);
        return await response.json() as T;
      })()
    ]);
  } finally { if (timer) clearTimeout(timer); }
}
export async function aniQuery<T>(query: string, variables: Record<string, unknown> = {}) {
  const r = await publicJson<{data?:T; errors?:{message?:string}[]}>("https://graphql.anilist.co", {
    method:"POST", headers:{"Content-Type":"application/json",Accept:"application/json"},
    body:JSON.stringify({query,variables})
  },12000);
  // GraphQL can include useful data and errors simultaneously.
  if (!r.data) throw new Error(r.errors?.[0]?.message || "AniList no devolvió datos");
  return r.data;
}
export const TENRAI = "https://api.tenrai.org/v1";
export const positiveId = (n:unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
