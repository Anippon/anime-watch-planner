// Independent owner-operated service. No Lovable token or provider key leaves this app.
import { Platform } from "react-native";
import { requireNetwork } from "./network-policy";
import { getCache, putCacheVerified, deleteCache } from "./cache-db";
const PAIR = "awp-agent-pair-v1";
export type AgentPair = {url:string;token:string};
export type AgentModel = {provider:string;id:string;label:string;verified:"catalogue-zero"|"owner-free-tier"};
export type AgentConfig = {version:1;checkedAt:string;models:AgentModel[];providers:string[];dailyLimit:number;openrouterStatus:string;mode:"free-only";automaticWrites:false};
export type AgentWork = {title:string;adaptation:string;ids:{mal?:number;anilist?:number};evidence:{source:string;text:string}[];synopsis?:string};
export type AgentTask = "audit"|"translate"|"question";
export type AgentProposal = {status:"proposal";reply:string;uncertainty:string;evidenceIndices:number[];model:{provider:string;id:string};remaining:number;checkedAt:string;sourceStatus:string;evidenceLabels:string[]};
export type SavedProposal = {proposal:AgentProposal;task:AgentTask;sourceLabels:string[];adaptation:string};
export function agentURL(value:string) {
  const url=new URL(value.trim());
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||url.pathname!=="/"||!url.hostname.endsWith(".workers.dev"))throw new Error("Introduce la URL HTTPS de tu Worker (sin ruta, parámetros ni credenciales)." );
  return url.origin;
}
async function store(){
  if(Platform.OS==="web")throw new Error("La IA privada se configura en la app instalada, no en la vista web.");
  const s=await import("expo-secure-store");
  if(!await s.isAvailableAsync())throw new Error("No está disponible el almacenamiento seguro del teléfono.");
  return s;
}
export async function readPair():Promise<AgentPair|undefined>{
  const s=await store();const raw=await s.getItemAsync(PAIR);if(!raw)return;
  const p=JSON.parse(raw) as AgentPair;return {url:agentURL(p.url),token:p.token};
}
export async function savePair(url:string,token:string){
  const pair={url:agentURL(url),token:token.trim()};
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(pair.token))throw new Error("El código de vinculación debe tener entre 32 y 128 caracteres seguros.");
  const config=await configRequest(pair); // Verify before replacing saved credentials.
  await (await store()).setItemAsync(PAIR,JSON.stringify(pair));
  await putCacheVerified(configKey(pair.url),config);
  return config;
}
export async function disconnectAgent(){const pair=await readPair();await (await store()).deleteItemAsync(PAIR);if(pair)await deleteCache(configKey(pair.url));}
const configKey=(url:string)=>`agent:config:v1:${url}`;
const ERR:Record<string,string>={UNAUTHORIZED:"Código de vinculación incorrecto o revocado.",NO_FREE_MODELS:"No hay modelos gratuitos habilitados en el servidor.",FREE_QUOTA_REACHED:"Límite gratuito alcanzado. Intenta más tarde.",MODEL_NOT_AVAILABLE:"Ese modelo ya no está disponible como gratuito. Actualiza la lista.",QUOTA_NOT_READY:"El control de consumo del servidor no está listo. No se llamará a ninguna IA.",PROVIDERS_UNAVAILABLE:"Los proveedores no respondieron correctamente. No se usará ningún modelo de pago.",IDENTITY_MISMATCH:"MAL y AniList no coinciden en esta adaptación. Revisa los identificadores antes de consultar la IA.",INVALID_INPUT:"La ficha no tiene los datos exactos necesarios para esta consulta."};
async function request<T>(pair:AgentPair,path:string,body?:unknown):Promise<T>{
  await requireNetwork();
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),70000);
  try{
    const response=await fetch(`${agentURL(pair.url)}${path}`,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${pair.token}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,redirect:"error",signal:controller.signal});
    if(response.redirected||response.url&&new URL(response.url).origin!==pair.url)throw new Error("El servidor cambió de dirección. No se acepta la respuesta.");
    const data=await response.json();
    if(!response.ok)throw new Error(ERR[data?.error]??"El servicio no está disponible.");
    return data as T;
  }finally{clearTimeout(timer);}
}
async function configRequest(pair:AgentPair){
  const value=await request<AgentConfig>(pair,"/v1/config");
  if(value.version!==1||value.mode!=="free-only"||value.automaticWrites!==false||!Array.isArray(value.models))throw new Error("El servicio no utiliza el protocolo gratuito compatible.");
  return value;
}
export async function refreshAgentConfig(){const p=await readPair();if(!p)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");const c=await configRequest(p);await putCacheVerified(configKey(p.url),c);return c;}
export async function savedAgentConfig(){const p=await readPair();return p?getCache<AgentConfig>(configKey(p.url)):undefined;}
// Do not fall back to franchise/parent IDs for a different selected adaptation.
export function agentWorkKey(work:AgentWork){const {mal,anilist}=work.ids;return mal||anilist?`agent:proposal:v1:${mal??0}:${anilist??0}:${encodeURIComponent(work.adaptation)}`:undefined;}
export async function lastProposal(work:AgentWork){const k=agentWorkKey(work);return k?getCache<SavedProposal>(k):undefined;}
export async function forgetProposal(work:AgentWork){const k=agentWorkKey(work);if(k)await deleteCache(k);}
export async function askAgent(work:AgentWork,task:AgentTask,text:string,preferred?:string){
  const pair=await readPair();if(!pair)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");
  const evidence=work.evidence.slice(0,6).map(e=>({source:e.source.slice(0,80),text:e.text.slice(0,900)}));
  const result=await request<AgentProposal>(pair,"/v1/review",{title:work.title.slice(0,250),adaptation:work.adaptation.slice(0,300),ids:work.ids,evidence,task,text:text.slice(0,5000),preferred});
  if(result.status!=="proposal"||typeof result.reply!=="string"||typeof result.uncertainty!=="string"||!Array.isArray(result.evidenceIndices)||result.evidenceIndices.some(i=>!Number.isInteger(i)||i<0||i>=8)||!Array.isArray(result.evidenceLabels)||result.evidenceLabels.length!==result.evidenceIndices.length||result.evidenceLabels.some(x=>typeof x!=="string"))throw new Error("La IA devolvió una respuesta inválida.");
  const saved:SavedProposal={proposal:result,task,sourceLabels:result.evidenceLabels,adaptation:work.adaptation};
  const k=agentWorkKey(work);const persisted=k?await putCacheVerified(k,saved):false;
  return {saved,persisted};
}
