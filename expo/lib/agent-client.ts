// The account path delegates identity verification to the existing Lovable
// backend through the dedicated owner-operated Worker. Provider keys never ship.
import { Platform } from "react-native";
import { requireNetwork } from "./network-policy";
import { getCache, putCacheVerified, deleteCache } from "./cache-db";
import { getAccessToken } from "./lovable-auth-phone";
import { AGENT_ORIGIN, agentURL, agentToken, agentWorkKey, validateAgentConfig, validateAgentProposal, AGENT_PROBE, type AgentPair, type AgentConfig, type AgentWork, type AgentTask, type AgentProposal, type SavedProposal } from "./agent-protocol";
export { AGENT_ORIGIN, agentURL, agentWorkKey } from "./agent-protocol";
export type { AgentPair, AgentModel, AgentConfig, AgentWork, AgentTask, AgentProposal, SavedProposal } from "./agent-protocol";
type Access = {kind:"guest";pair:AgentPair} | {kind:"account";owner:string};
const PAIR = "awp-agent-pair-v1";
const scoped=(owner:string|null,key:string)=>owner===null?key:`agent:account:v1:${encodeURIComponent(owner)}:${key}`;
const configKey=(owner:string|null)=>scoped(owner,`agent:config:v1:${AGENT_ORIGIN}`);
async function store(){
  if(Platform.OS==="web")throw new Error("La IA privada se configura en la app instalada, no en la vista web.");
  const s=await import("expo-secure-store");
  if(!await s.isAvailableAsync())throw new Error("No está disponible el almacenamiento seguro del teléfono.");
  return s;
}
async function guestPair():Promise<AgentPair|undefined>{
  const raw=await (await store()).getItemAsync(PAIR);if(!raw)return;
  const p=JSON.parse(raw) as AgentPair;return {url:agentURL(p.url),token:agentToken(p.token)};
}
export async function hasGuestPair(){return !!await guestPair();}
function account(owner:string):Access{return {kind:"account",owner};}
const ERR:Record<string,string>={UNAUTHORIZED:"Código de vinculación incorrecto o revocado.",ACCOUNT_AUTH_REQUIRED:"Tu sesión de cuenta cambió o caducó. Vuelve a entrar.",ACCOUNT_NOT_LINKED:"Vincula la IA a esta cuenta una sola vez.",ACCOUNT_NOT_CONFIGURED:"La sincronización de IA por cuenta aún no está configurada en el servidor.",ACCOUNT_UNAVAILABLE:"No se pudo verificar tu cuenta. Reintenta con conexión.",ACCOUNT_NOT_READY:"No se pudo consultar el almacenamiento privado de tu cuenta.",NO_FREE_MODELS:"No hay modelos gratuitos habilitados en el servidor.",FREE_QUOTA_REACHED:"Límite gratuito alcanzado. Intenta más tarde.",MODEL_NOT_AVAILABLE:"Ese modelo ya no está disponible como gratuito. Actualiza la lista.",QUOTA_NOT_READY:"El control de consumo del servidor no está listo. No se llamará a ninguna IA.",PROVIDERS_UNAVAILABLE:"Los proveedores no respondieron correctamente. No se usará ningún modelo de pago.",IDENTITY_MISMATCH:"MAL y AniList no coinciden en esta adaptación. Revisa los identificadores antes de consultar la IA.",INVALID_INPUT:"La ficha no tiene los datos exactos necesarios para esta consulta."};
async function request<T>(access:Access,path:string,body?:unknown,method=body===undefined?"GET":"POST"):Promise<T>{
  await requireNetwork();
  const origin=access.kind==="guest"?agentURL(access.pair.url):AGENT_ORIGIN;
  const token=access.kind==="guest"?access.pair.token:await getAccessToken();
  if(!token)throw new Error(ERR.ACCOUNT_AUTH_REQUIRED);
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),path==="/v1/review"?70000:20000);
  try{
    const headers:Record<string,string>={Authorization:`Bearer ${token}`,"Content-Type":"application/json","X-Agent-Quota-Protocol":"2"};
    // The Worker compares this ID to the independently validated token;
    // a stale callback from a changed account cannot read or write another account.
    if(access.kind==="account"){headers["X-Agent-Auth"]="account";headers["X-Agent-Account"]=access.owner;}
    const init:RequestInit & {redirect:"error"}={method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:controller.signal};
    const response=await fetch(`${origin}${path}`,init);
    if(response.redirected||response.url&&new URL(response.url).origin!==origin)throw new Error("El servidor cambió de dirección. No se acepta la respuesta.");
    const data=await response.json();
    if(!response.ok){let message=ERR[data?.error]??"El servicio no está disponible.";if(data?.error==="PROVIDERS_UNAVAILABLE"&&Array.isArray(data?.attempted)){const details=data.attempted.filter((item:unknown):item is string=>typeof item==="string"&&item.length<=220).slice(0,4);if(details.length)message+=" Detalle técnico: "+details.join(" · ");}throw new Error(message);}
    return data as T;
  }catch(e){
    if(controller.signal.aborted)throw new Error(path==="/v1/review"?"La consulta tardó demasiado. Puede haber consumido un intento; comprueba antes de reintentar.":"El servidor tardó demasiado; vuelve a intentar.");
    throw e;
  }finally{clearTimeout(timer);}
}
async function configRequest(access:Access){return validateAgentConfig(await request<AgentConfig>(access,"/v1/config"));}
export async function readPair(owner:string|null):Promise<Access|undefined>{
  if(owner!==null){
    const access=account(owner);
    try{
      const status=await request<{linked:boolean}>(access,"/v1/account");
      if(typeof status.linked!=="boolean")throw new Error("Respuesta de vinculación inválida.");
      if(status.linked)return access;
    }catch(error){
      const local=await guestPair();
      if(local)return {kind:"guest",pair:local};
      throw error;
    }
    const local=await guestPair();
    return local?{kind:"guest",pair:local}:undefined;
  }
  const pair=await guestPair();return pair?{kind:"guest",pair}:undefined;
}
export async function savePair(url:string,token:string,owner:string|null){
  const pair={url:agentURL(url),token:agentToken(token)};
  const access:Access=owner===null?{kind:"guest",pair}:account(owner);
  if(owner!==null){
    const result=await request<{linked:boolean}>(access,"/v1/account/link",{code:pair.token});
    if(result.linked!==true)throw new Error("No se confirmó la vinculación de la cuenta.");
    // Keep the already-authorized Worker code in Android's secure store too.
    // Account identity outages must not disable inference on this phone.
    await (await store()).setItemAsync(PAIR,JSON.stringify(pair));
  }else{
    const config=await configRequest(access);
    await (await store()).setItemAsync(PAIR,JSON.stringify(pair));
    await putCacheVerified(configKey(owner),config);
    return config;
  }
  // Linking is durable even if provider catalogue loading fails; never ask for the private code again.
  try{const config=await configRequest(access);await putCacheVerified(configKey(owner),config);return config;}
  catch{return undefined;}
}
export async function linkSavedGuestPair(owner:string){
  const pair=await guestPair();if(!pair)throw new Error("No hay código local guardado.");
  return savePair(pair.url,pair.token,owner);
}
export async function disconnectAgent(owner:string|null){
  if(owner!==null){
    const result=await request<{linked:boolean}>(account(owner),"/v1/account/unlink",{});
    if(result.linked!==false)throw new Error("No se confirmó la desvinculación.");
    await (await store()).deleteItemAsync(PAIR);
  }else await (await store()).deleteItemAsync(PAIR);
  await deleteCache(configKey(owner));
}
async function requireAccess(owner:string|null):Promise<Access>{
  const access=await readPair(owner);if(!access)throw new Error("Vincula primero tu servicio en Cuenta → IA integrada.");
  return access;
}
export async function refreshAgentConfig(owner:string|null){const c=await configRequest(await requireAccess(owner));await putCacheVerified(configKey(owner),c);return c;}
export async function savedAgentConfig(owner:string|null){return getCache<AgentConfig>(configKey(owner));}
export async function probeAgent(owner:string|null):Promise<AgentProposal>{
  return validateAgentProposal(await request<AgentProposal>(await requireAccess(owner),"/v1/review",AGENT_PROBE));
}
function readSaved(value:unknown):SavedProposal{
  const v=value as SavedProposal;
  if(!v||!["audit","translate","question"].includes(v.task)||typeof v.adaptation!=="string"||!Array.isArray(v.sourceLabels))throw new Error("Propuesta guardada inválida.");
  return {...v,proposal:validateAgentProposal(v.proposal)};
}
function keyForAccount(work:AgentWork){return agentWorkKey({...work,adaptation:work.adaptation.trim()});}
export async function lastProposal(work:AgentWork,owner:string|null){
  const key=owner===null?agentWorkKey(work):keyForAccount(work);if(!key)return;
  if(owner===null)return getCache<SavedProposal>(key);
  const cacheKey=scoped(owner,key);
  try{
    const r=await request<{value:unknown}>(account(owner),"/v1/account/proposal?key="+encodeURIComponent(key));
    const local = await getCache<SavedProposal>(cacheKey);
    if(r.value===null){if(local?.unsynced)return local;await deleteCache(cacheKey);return;}
    const saved=readSaved(r.value);
    if(local?.unsynced && local.proposal.checkedAt > saved.proposal.checkedAt)return local;
    await putCacheVerified(cacheKey,saved);return saved;
  }catch{return getCache<SavedProposal>(cacheKey);}
}
export async function proposalHistory(work:AgentWork,owner:string,before?:number){
  const key=keyForAccount(work);if(!key)throw new Error("Falta identificar la adaptación.");
  const result=await request<{items:{id:number;value:unknown}[];nextBefore:number|null}>(account(owner),"/v1/account/history?key="+encodeURIComponent(key)+(before===undefined?"":"&before="+before));
  if(!Array.isArray(result.items)||result.items.length>25||!(result.nextBefore===null||Number.isSafeInteger(result.nextBefore)))throw new Error("Historial inválido.");
  return {items:result.items.map(item=>({id:item.id,value:readSaved(item.value)})),nextBefore:result.nextBefore};
}
export async function retryProposalSync(work:AgentWork,owner:string,saved:SavedProposal){
  const key=keyForAccount(work);if(!key||!saved.unsynced||!saved.receipt)throw new Error("No hay una propuesta confirmable para sincronizar.");
  const result=await request<{persisted:boolean;linked?:boolean;deleted?:boolean}>(account(owner),"/v1/account/proposal?key="+encodeURIComponent(key),saved.receipt,"POST");
  if(result.deleted)throw new Error("Esta propuesta fue borrada anteriormente en tu cuenta.");
  if(!result.persisted)throw new Error(result.linked===false?"Vincula nuevamente la IA para sincronizar.":"No se pudo sincronizar la propuesta.");
  const {unsynced:_pending,receipt:_receipt,...confirmed}=saved;
  await putCacheVerified(scoped(owner,key),confirmed);
  return confirmed;
}
export async function forgetProposal(work:AgentWork,owner:string|null){
  const key=owner===null?agentWorkKey(work):keyForAccount(work);if(!key)throw new Error("Falta identificar la adaptación.");
  if(owner!==null){
    const result=await request<{deleted:boolean}>(account(owner),"/v1/account/proposal?key="+encodeURIComponent(key),undefined,"DELETE");
    if(result.deleted!==true)throw new Error("No se confirmó el borrado en tu cuenta.");
  }
  if(!await deleteCache(scoped(owner,key))&&owner===null)throw new Error("No se pudo borrar la propuesta guardada. Intenta nuevamente.");
}
// Stateless comparison request: model output is returned to the caller and is not saved as a proposal or translation.
export async function translateCandidate(title:string,text:string,preferred:string,owner:string|null):Promise<AgentProposal>{
  const access=await requireAccess(owner);
  const raw=await request<AgentProposal>(access,"/v1/review",{title:title.trim().slice(0,250)||"Prueba de traducción",adaptation:"",ids:{},evidence:[],task:"translate",text:text.slice(0,5000),preferred});
  return validateAgentProposal(raw);
}
export async function askAgent(work:AgentWork,task:AgentTask,text:string,preferred:string|undefined,owner:string|null){
  const access=await requireAccess(owner);
  const key=owner===null?agentWorkKey(work):keyForAccount(work);
  if(!key)throw new Error("La adaptación no tiene identificadores exactos válidos.");
  const evidence=work.evidence.slice(0,6).map(e=>({source:e.source.slice(0,80),text:e.text.slice(0,900)}));
  const raw=await request<AgentProposal & {persisted?:boolean;receipt?:SavedProposal["receipt"]}>(access,"/v1/review",{title:work.title.slice(0,250),adaptation:work.adaptation.slice(0,300),ids:work.ids,evidence,task,text:text.slice(0,5000),preferred});
  const {persisted: _persisted, receipt: _receipt, ...proposal}=raw;
  const result=validateAgentProposal(proposal);
  const saved:SavedProposal={proposal:result,task,sourceLabels:result.evidenceLabels,adaptation:work.adaptation,question:text.slice(0,5000),...(owner!==null&&raw.persisted!==true?{unsynced:true,receipt:raw.receipt}:{})};
  const local=await putCacheVerified(scoped(owner,key),saved);
  return {saved,persisted:owner===null?local:raw.persisted===true,local};
}

/** Uses the linked private service for a single translation. No catalog data is written here. */
export async function translateWithGemini(text:string):Promise<{text:string;provider:string;model:string;remaining:number}>{
  if(typeof text!=="string"||!text.trim()||text.length>5000)throw new Error("La sinopsis debe tener entre 1 y 5000 caracteres.");
  const raw=await request<AgentProposal>(await requireAccess(null),"/v1/review",{task:"translate",title:"Sinopsis de anime",text:text.trim(),evidence:[]});
  const proposal=validateAgentProposal(raw);
  return {text:proposal.reply,provider:proposal.model.provider+" · "+proposal.model.id,model:proposal.model.id,remaining:proposal.remaining};
}


/** Ask Gemini-first IA about the user's app sections using only a compact snapshot from this phone. */
export async function askLibraryAgent(question:string,evidence:{source:string;text:string}[],owner:string|null):Promise<AgentProposal>{
  const text=question.trim();
  if(!text||text.length>5000)throw new Error("Escribe una consulta de hasta 5000 caracteres.");
  const access=await requireAccess(owner);
  const raw=await request<AgentProposal>(access,"/v1/review",{title:"Biblioteca de anime",adaptation:"",ids:{},evidence:evidence.slice(0,6).map(e=>({source:e.source.slice(0,80),text:e.text.slice(0,900)})),task:"question",text});
  return validateAgentProposal(raw);
}
