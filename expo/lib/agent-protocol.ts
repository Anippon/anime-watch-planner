// Pure protocol shared by the mobile client and dependency-free tests.
export const AGENT_ORIGIN = "https://anime-watch-planner-agent.mgs-metal-gear-solid.workers.dev";
export type AgentPair = {url:string;token:string};
export type AgentModel = {provider:string;id:string;label:string;verified:"catalogue-zero"|"owner-free-tier"};
export type AgentQuotaBudget = {provider:string;daily:number;minute:number};
export type AgentConfig = {version:1;checkedAt:string;models:AgentModel[];providers:string[];dailyLimit:number;quotaByProvider?:AgentQuotaBudget[];minuteLimit?:number;openrouterStatus:string;openrouterDiagnostic?:string;mode:"free-only";automaticWrites:false};
export type AgentWork = {title:string;adaptation:string;ids:{mal?:number;anilist?:number};evidence:{source:string;text:string}[];synopsis?:string};
export type AgentTask = "audit"|"translate"|"question";
export type AgentProposal = {status:"proposal";reply:string;uncertainty:string;evidenceIndices:number[];model:{provider:string;id:string};remaining:number;checkedAt:string;sourceStatus:string;evidenceLabels:string[]};
export type SavedProposal = {proposal:AgentProposal;task:AgentTask;sourceLabels:string[];adaptation:string;question?:string;unsynced?:boolean;receipt?:{id:string;value:unknown;signature:string}};
const object=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const string=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max;
const nonempty=(v:unknown,max:number):v is string=>string(v,max)&&v.trim().length>0;
const int=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const date=(v:unknown)=>string(v,40)&&Number.isFinite(Date.parse(v));
const provider=(v:unknown)=>typeof v==="string"&&/^[a-z][a-z0-9_-]{0,39}$/.test(v);
const modelId=(v:unknown)=>typeof v==="string"&&/^(?:@cf\/)?[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/.test(v);
export function agentURL(value:string) {
  // This is a personal app, paired to the actual deployed owner-operated Worker.
  // Never transmit its credential to a similarly named third-party worker.
  let url:URL;try{url=new URL(value.trim());}catch{throw new Error("Dirección del servidor de IA inválida.");}
  if(url.origin!==AGENT_ORIGIN||url.username||url.password||url.port||url.search||url.hash||url.pathname!=="/")throw new Error("Solo se permite el servidor privado configurado de Anime Watch Planner.");
  return AGENT_ORIGIN;
}
export function agentToken(value:string){
  const token=value.trim();
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(token))throw new Error("El código de vinculación debe tener entre 32 y 128 caracteres seguros.");
  return token;
}
export function validateAgentConfig(value:unknown):AgentConfig{
  if(!object(value)||value.version!==1||value.mode!=="free-only"||value.automaticWrites!==false||!date(value.checkedAt)||!int(value.dailyLimit,0,Number.MAX_SAFE_INTEGER)||!string(value.openrouterStatus,80)||!Array.isArray(value.providers)||value.providers.length>40||!value.providers.every(provider)||new Set(value.providers).size!==value.providers.length||!Array.isArray(value.models)||value.models.length>200)throw new Error("El servicio no utiliza el protocolo gratuito compatible.");
  const unique=new Set<string>();
  for(const m of value.models){
    if(!object(m)||!provider(m.provider)||!value.providers.includes(m.provider)||!modelId(m.id)||!nonempty(m.label,160)||!(m.verified==="catalogue-zero"||m.verified==="owner-free-tier")||(m.provider==="openrouter"&&(m.verified!=="catalogue-zero"||typeof m.id!=="string"||!m.id.endsWith(":free"))))throw new Error("Catálogo de IA inválido.");
    const key=m.provider+"/"+m.id;if(unique.has(key))throw new Error("Modelo de IA duplicado.");unique.add(key);
  }
  if(value.openrouterDiagnostic!==undefined&&!string(value.openrouterDiagnostic,80))throw new Error("Diagnóstico de IA inválido.");
  if(value.quotaByProvider!==undefined){
    const providers=value.providers as string[];
    if(!Array.isArray(value.quotaByProvider)||value.quotaByProvider.length>providers.length||!int(value.minuteLimit,0,Number.MAX_SAFE_INTEGER))throw new Error("Cuotas de IA inválidas.");
    const seen=new Set<string>();
    let sum=0;
    for(const q of value.quotaByProvider){
      if(!object(q)||typeof q.provider!=="string"||!providers.includes(q.provider)||seen.has(q.provider)||!int(q.daily,1,Number.MAX_SAFE_INTEGER)||!int(q.minute,1,Number.MAX_SAFE_INTEGER))throw new Error("Cuotas de IA inválidas.");
      if(!(value.models as AgentModel[]).some(m=>m.provider===q.provider))throw new Error("Cuota sin modelos habilitados.");
      seen.add(q.provider);sum+=q.daily;
      if(!Number.isSafeInteger(sum))throw new Error("Cuotas de IA inválidas.");
    }
    if(value.dailyLimit>sum||(value.models as AgentModel[]).some(m=>!seen.has(m.provider)))throw new Error("Cuotas de IA incoherentes.");
  }
  return value as unknown as AgentConfig;
}
export function validateAgentProposal(value:unknown):AgentProposal{
  if(!object(value)||value.status!=="proposal"||!nonempty(value.reply,6000)||!string(value.uncertainty,1000)||!object(value.model)||!provider(value.model.provider)||!modelId(value.model.id)||!int(value.remaining,0,Number.MAX_SAFE_INTEGER)||!date(value.checkedAt)||!["checked","unavailable","not-requested"].includes(String(value.sourceStatus))||!Array.isArray(value.evidenceIndices)||!value.evidenceIndices.every(i=>int(i,0,7))||new Set(value.evidenceIndices).size!==value.evidenceIndices.length||!Array.isArray(value.evidenceLabels)||value.evidenceLabels.length!==value.evidenceIndices.length||!value.evidenceLabels.every(x=>nonempty(x,100)))throw new Error("La IA devolvió una respuesta inválida.");
  return value as unknown as AgentProposal;
}
export function agentWorkKey(work:AgentWork){
  const {mal,anilist}=work.ids;
  if(!nonempty(work.adaptation,300)||(!int(mal,1,2147483647)&&!int(anilist,1,2147483647))||(mal!==undefined&&!int(mal,1,2147483647))||(anilist!==undefined&&!int(anilist,1,2147483647)))return undefined;
  return `agent:proposal:v1:${mal??0}:${anilist??0}:${encodeURIComponent(work.adaptation)}`;
}
// The probe is explicit, never scheduled, and transmits no anime or personal data.
export const AGENT_PROBE = Object.freeze({task:"translate",title:"Prueba de conexión",text:"The sky is blue.",evidence:[]});


// The synchronous lock closes the gap before React commits disabled/loading.
// Each operation owns its ticket, so a stale completion cannot unlock another.
export function createAgentActionGate(){
  let current:symbol|undefined;
  return {
    start(){if(current)return undefined;current=Symbol("agent-action");return current;},
    finish(ticket:symbol){if(current!==ticket)return false;current=undefined;return true;},
  };
}
