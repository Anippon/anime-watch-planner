// Independent owner-operated service. No Lovable token or provider key leaves this app.
import { Platform } from "react-native";
import { requireNetwork } from "./network-policy";
import { getCache, putCacheVerified, deleteCache } from "./cache-db";
import { agentURL, agentToken, agentWorkKey, validateAgentConfig, validateAgentProposal, AGENT_PROBE, type AgentPair, type AgentConfig, type AgentWork, type AgentTask, type AgentProposal, type SavedProposal } from "./agent-protocol";
export { AGENT_ORIGIN, agentURL, agentWorkKey } from "./agent-protocol";
export type { AgentPair, AgentModel, AgentConfig, AgentWork, AgentTask, AgentProposal, SavedProposal } from "./agent-protocol";
const PAIR = "awp-agent-pair-v1";
async function store(){
  if(Platform.OS==="web")throw new Error("La IA privada se configura en la app instalada, no en la vista web.");
  const s=await import("expo-secure-store");
  if(!await s.isAvailableAsync())throw new Error("No está disponible el almacenamiento seguro del teléfono.");
  return s;
}
export async function readPair():Promise<AgentPair|undefined>{
  const s=await store();const raw=await s.getItemAsync(PAIR);if(!raw)return;
  const p=JSON.parse(raw) as AgentPair;return {url:agentURL(p.url),token:agentToken(p.token)};
}
export async function savePair(url:string,token:string){
  const pair={url:agentURL(url),token:agentToken(token)};
  const config=await configRequest(pair); // Verify before replacing saved credentials.
  await (await store()).setItemAsync(PAIR,JSON.stringify(pair));
  await putCacheVerified(configKey(pair.url),config);
  return config;
}
export async function disconnectAgent(){const pair=await readPair().catch(()=>undefined);await (await store()).deleteItemAsync(PAIR);if(pair)await deleteCache(configKey(pair.url));}
const configKey=(url:string)=>`agent:config:v1:${url}`;
const ERR:Record<string,string>={UNAUTHORIZED:"Código de vinculación incorrecto o revocado.",NO_FREE_MODELS:"No hay modelos gratuitos habilitados en el servidor.",FREE_QUOTA_REACHED:"Límite gratuito alcanzado. Intenta más tarde.",MODEL_NOT_AVAILABLE:"Ese modelo ya no está disponible como gratuito. Actualiza la lista.",QUOTA_NOT_READY:"El control de consumo del servidor no está listo. No se llamará a ninguna IA.",PROVIDERS_UNAVAILABLE:"Los proveedores no respondieron correctamente. No se usará ningún modelo de pago.",IDENTITY_MISMATCH:"MAL y AniList no coinciden en esta adaptación. Revisa los identificadores antes de consultar la IA.",INVALID_INPUT:"La ficha no tiene los datos exactos necesarios para esta consulta."};
async function request<T>(pair:AgentPair,path:string,body?:unknown):Promise<T>{
  await requireNetwork();
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),path==="/v1/config"?15000:70000);
  try{
    // React Native omits the Fetch redirect option from its type; use a typed extension and verify the final origin as well.
    const init:RequestInit & {redirect:"error"}={method:body?"POST":"GET",headers:{Authorization:`Bearer ${pair.token}`,"Content-Type":"application/json","X-Agent-Quota-Protocol":"2"},body:body?JSON.stringify(body):undefined,redirect:"error",signal:controller.signal};
    const response=await fetch(`${agentURL(pair.url)}${path}`,init);
    if(response.redirected||response.url&&new URL(response.url).origin!==pair.url)throw new Error("El servidor cambió de dirección. No se acepta la respuesta.");
    const data=await response.json();
    if(!response.ok)throw new Error(ERR[data?.error]??"El servicio no está disponible.");
    return data as T;
  }catch(e){
    if(controller.signal.aborted)throw new Error(path==="/v1/config"?"El catálogo tardó demasiado. Se conserva la última lista guardada; puedes reintentar.":"La consulta de IA tardó demasiado. Puede haber consumido un intento; comprueba antes de reintentar.");
    throw e;
  }finally{clearTimeout(timer);}
}
async function configRequest(pair:AgentPair){
  return validateAgentConfig(await request<AgentConfig>(pair,"/v1/config"));
}
export async function refreshAgentConfig(){const p=await readPair();if(!p)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");const c=await configRequest(p);await putCacheVerified(configKey(p.url),c);return c;}
export async function savedAgentConfig(){const p=await readPair();return p?getCache<AgentConfig>(configKey(p.url)):undefined;}
// This makes one explicit synthetic request via the real quota/inference path; fallback may use multiple model attempts.
export async function probeAgent():Promise<AgentProposal>{
  const pair=await readPair();if(!pair)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");
  return validateAgentProposal(await request<AgentProposal>(pair,"/v1/review",AGENT_PROBE));
}
export async function lastProposal(work:AgentWork){const k=agentWorkKey(work);return k?getCache<SavedProposal>(k):undefined;}
export async function forgetProposal(work:AgentWork){const k=agentWorkKey(work);if(!k||!await deleteCache(k))throw new Error("No se pudo borrar la propuesta guardada. Intenta nuevamente.");}
export async function askAgent(work:AgentWork,task:AgentTask,text:string,preferred?:string){
  const pair=await readPair();if(!pair)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");
  if(!agentWorkKey(work))throw new Error("La adaptación no tiene identificadores exactos válidos.");
  const evidence=work.evidence.slice(0,6).map(e=>({source:e.source.slice(0,80),text:e.text.slice(0,900)}));
  const result=validateAgentProposal(await request<AgentProposal>(pair,"/v1/review",{title:work.title.slice(0,250),adaptation:work.adaptation.slice(0,300),ids:work.ids,evidence,task,text:text.slice(0,5000),preferred}));
  const saved:SavedProposal={proposal:result,task,sourceLabels:result.evidenceLabels,adaptation:work.adaptation};
  const k=agentWorkKey(work);const persisted=k?await putCacheVerified(k,saved):false;
  return {saved,persisted};
}

