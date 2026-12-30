import { getCache, putCache } from "./cache-db";
import { requireNetwork } from "./network-policy";

// Requests for public metadata only; never download audio/video here.
const clocks = new Map<string, number>();
const blocked = new Map<string, number>();
const failures = new Map<string, number>();
const lastSuccess = new Map<string, number>();
const lastAttempt = new Map<string,number>();
const lastError = new Map<string,string>();
const HEALTH_KEY="provider-health-v1";
let loading:Promise<void>|undefined;
export function providerHealth(){return [...new Set([...clocks.keys(),...lastSuccess.keys(),...lastAttempt.keys()])].map(host=>({host,lastSuccess:lastSuccess.get(host)??null,lastAttempt:lastAttempt.get(host)??null,blockedUntil:blocked.get(host)??null,failures:failures.get(host)??0,error:lastError.get(host)??null}));}
type Health = ReturnType<typeof providerHealth>[number];
export function loadProviderHealth(){
  if(!loading)loading=getCache<Health[]>(HEALTH_KEY).then(rows=>{
    if(!Array.isArray(rows))return;
    for(const row of rows){
      if(typeof row.host!=="string")continue;
      if(row.lastSuccess)lastSuccess.set(row.host,row.lastSuccess);
      if(row.lastAttempt)lastAttempt.set(row.host,row.lastAttempt);
      if(row.blockedUntil)blocked.set(row.host,row.blockedUntil);
      if(row.failures)failures.set(row.host,row.failures);
      if(row.error)lastError.set(row.host,row.error);
    }
  });
  return loading;
}
let writes=Promise.resolve();
function persistHealth(){writes=writes.then(async()=>{await putCache(HEALTH_KEY,providerHealth());}).catch(()=>undefined);}
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

const inFlight = new Map<string, Promise<unknown>>();
export function publicJson<T>(url: string, options: RequestInit = {}, ms = 10000): Promise<T> {
  if ((options.method ?? "GET").toUpperCase() !== "GET" || options.signal || options.headers || options.body) return requestJson<T>(url, options, ms);
  const key = JSON.stringify([url, options, ms]);
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;
  const job = requestJson<T>(url, options, ms).finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}
async function requestJson<T>(url: string, options: RequestInit = {}, ms = 10000): Promise<T> {
  await requireNetwork();
  await loadProviderHealth();
  const host = /^https:\/\/([^/]+)/.exec(url)?.[1] ?? "";
  const interval = host === "api.tenrai.org" ? 250 : host === "taizen.moe" ? 600 : host === "graphql.anilist.co" ? 2100 : 0;
  const now = Date.now();
  if ((blocked.get(host) ?? 0) > now) throw new Error(host + ": límite temporal de consultas");
  const start = Math.max(now, clocks.get(host) ?? 0);
  if (start - now >= ms) throw new Error(host + ": consultas ocupadas, reintenta");
  clocks.set(host, start + interval);
  const controller = new AbortController();
  let cancelled=false, sent=false;
  const abort=()=>{cancelled=true;controller.abort();};
  options.signal?.addEventListener("abort",abort,{once:true});
  if(options.signal?.aborted)abort();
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
        await requireNetwork();
        sent=true;lastAttempt.set(host,Date.now());persistHealth();
        if(options.signal?.aborted)throw new Error("Consulta cancelada");
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (response.status === 429) {
          const raw = response.headers.get("retry-after");
          const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : raw ? (Date.parse(raw)-Date.now())/1000 : 30;
          blocked.set(host, Date.now() + 1000 * Math.max(5, Number.isFinite(seconds) ? seconds : 30));
        }
        if (!response.ok) throw new Error(host + ": HTTP " + response.status);
        const data = await response.json() as T;
        if(host==="graphql.anilist.co" && data && typeof data==="object" && "errors" in data && !("data" in data && data.data))throw new Error("AniList: respuesta GraphQL sin datos");
        if (!controller.signal.aborted) { failures.delete(host); lastError.delete(host); lastSuccess.set(host,Date.now()); persistHealth(); }
        return data;
      })()
    ]);
  } catch (error) {
    if (sent && !cancelled && (controller.signal.aborted || /HTTP 5\d\d|Network request failed|Failed to fetch/i.test(String(error)))) {
      const count=(failures.get(host)??0)+1; failures.set(host,count);
      if(count>=2) blocked.set(host,Math.max(blocked.get(host)??0,Date.now()+Math.min(300000,15000*2**Math.min(count-2,5))));
    }
    if(sent&&!cancelled){lastError.set(host,controller.signal.aborted?"Tiempo de espera agotado":/HTTP (\d+)/.exec(String(error))?.[0]??"Consulta no completada");persistHealth();}
    throw error;
  } finally { if (timer) clearTimeout(timer); options.signal?.removeEventListener("abort",abort); }
}
/** Salud, pausa y recuperación para un proveedor que no pasa por `publicJson` (por ejemplo, la API oficial de MAL vía servidor). */
export async function providerCall<T>(host: string, run: () => Promise<T>, ignore: (error: unknown) => boolean = () => false): Promise<T> {
  await requireNetwork();
  await loadProviderHealth();
  if ((blocked.get(host) ?? 0) > Date.now()) throw new Error(host + ": límite temporal de consultas");
  lastAttempt.set(host, Date.now());
  try {
    const value = await run();
    failures.delete(host); lastError.delete(host); blocked.delete(host); lastSuccess.set(host, Date.now()); persistHealth();
    return value;
  } catch (error) {
    // No es una caída del proveedor (sin sesión, sin configurar): no cuenta como fallo ni como éxito.
    if (ignore(error)) throw error;
    const count = (failures.get(host) ?? 0) + 1; failures.set(host, count);
    if (count >= 2) blocked.set(host, Date.now() + Math.min(300000, 15000 * 2 ** Math.min(count - 2, 5)));
    const status = (error as { status?: unknown } | null)?.status;
    lastError.set(host, typeof status === "number" ? "HTTP " + status : "Consulta no completada"); persistHealth();
    throw error;
  }
}
/** Fuentes de respaldo: su caída no es un problema mientras la fuente principal responda. */
export const FALLBACK_HOSTS = ["api.tenrai.org", "taizen.moe"];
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

