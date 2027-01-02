import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect,useState } from "react";
import { ActivityIndicator,KeyboardAvoidingView,Linking,Modal,Platform,Pressable,ScrollView,TextInput,View } from "react-native";
import { useStore } from "@/lib/app-store";
import { useLovableSession } from "@/lib/lovable-auth-phone";
import { askLibraryAgent,readPair,type AgentProposal } from "@/lib/agent-client";
import { queueAllLibrarySynopsesWithGemini } from "@/lib/background-download";
import { translationOverview,queueStatus as readQueueStatus,subscribeTranslation,type TranslationOverview } from "@/lib/translate";
import type { QueueStatus } from "@/lib/translate-queue";
import { profile } from "@/lib/profile";
import { aniQuery,publicJson } from "@/lib/public-api";
import { loadAnimeFeed,searchAnimeNews,type AnimeFeedKind } from "@/lib/livechart-feed";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";

type Message={role:"user"|"assistant";text:string;meta?:string;at?:number;sources?:{label:string;url:string}[]};
type MemoryNote={id:string;text:string;at:number};
type BatchProgress={phase:"preparing"|"queued"|"running"|"waiting"|"finished";done:number;total:number;queued:number;missing:number;failed:number;current?:string;startedAt:number;updatedAt:number};
const WELCOME:Message={role:"assistant",text:"Puedo consultar calendario, banca, descartadas, colección y progreso; también consultar AniList, las APIs de fichas AniList/MAL/Kitsu, Wikipedia y feeds de noticias de anime, con enlaces a las fuentes. Escribe «traduce todas las sinopsis» para iniciar el lote con Gemini y guardarlo en el teléfono."};
const historyStorageKey=(owner:string|null)=>"anime-assistant-history-v1:"+(owner===null?"phone":encodeURIComponent(owner));
const batchStorageKey=(owner:string|null)=>historyStorageKey(owner)+":gemini-synopsis-batch-v1";
const memoryStorageKey=(owner:string|null)=>historyStorageKey(owner)+":memory-v1";
function recentConversation(messages:Message[]){return messages.filter(m=>m.text&&m.text!==WELCOME.text).slice(-8).map(m=>(m.role==="user"?"Usuario: ":"Asistente: ")+m.text.slice(0,160)).join("\n").slice(-850);}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function lineSeries(s:any){return [s.title,s.kind==="liveaction"?"live action":s.category,s.status==="plan"?"calendario":s.status==="banca"?"banca":"descartada",s.totalEpisodes? s.totalEpisodes+" episodios":null,s.premiere?"estreno "+s.premiere:null,s.studio? "estudio "+s.studio:null, s.delays?.length?"semanas marcadas con retraso "+s.delays.join(", "):null,s.platform? "plataformas "+s.platform:null,s.days?.length?"días "+s.days.join(","):null].filter(Boolean).join(" · ");}
function buildEvidence(state:any,query:string,history:Message[]){
  const series=Array.isArray(state?.series)?state.series:[];
  const films=Array.isArray(state?.films)?state.films:[];
  const sections=[
    {source:"Calendario",items:series.filter((s:any)=>s.status==="plan").map(lineSeries)},
    {source:"Banca",items:series.filter((s:any)=>s.status==="banca").map(lineSeries)},
    {source:"Descartadas",items:series.filter((s:any)=>s.status==="descartado").map(lineSeries)},
    {source:"Colección",items:films.map((f:any)=>[f.title,f.type,f.watched?"vista":"pendiente",f.releaseDate?"estreno "+f.releaseDate:null,f.studio? "estudio "+f.studio:null,f.platform? "plataformas "+f.platform:null].filter(Boolean).join(" · "))},
    {source:"Progreso y ajustes",items:[`Series: ${series.length}; películas y obras: ${films.length}; episodios marcados: ${Object.values(state?.watched??{}).reduce((n:any,v:any)=>n+(Array.isArray(v)?v.length:0),0)}; cupo semanal: ${state?.settings?.weekdayTotal??"sin dato"}; cupo fin de semana por bloque: ${state?.settings?.weekendPerBlock??"sin dato"}.`]},
  ];
  const terms=norm(query).split(/[^a-z0-9]+/).filter(w=>w.length>2);
  const rank=(s:string)=>terms.reduce((n,w)=>n+(norm(s).includes(w)?3:0),0);
  const preferred=sections.map((section,index)=>({section,index,score:terms.reduce((n,w)=>n+(norm(section.source).includes(w)?4:0),0)})).sort((a,b)=>b.score-a.score);
  const ordered=[...preferred.filter(x=>x.score>0),...preferred.filter(x=>x.score===0)];
  const chosen=ordered.slice(0,2).map(({section})=>{
    const entries=section.items.map((text:string)=>({text,score:rank(text)})).sort((a:any,b:any)=>b.score-a.score);
    let body=entries.map((x:any)=>x.text).join("\n");
    if(body.length>870)body=body.slice(0,867)+"…";
    return {source:section.source,text:body||"Sin elementos cargados en esta sección."};
  });
  const recent=recentConversation(history);
  return recent?[...chosen,{source:"Historial reciente de esta conversación",text:recent}]:chosen;
}

const EXTERNAL_SKIP=/\b(calendario|banca|descartad|coleccion|progreso|episodios vistos|mi lista|mis series|cupo|marque|marqué|cuantas series|cuántas series)\b/i;
const NEWS_QUERY=/\b(noticias|noticia|anuncio|anuncios|reciente|recientes|actualidad|estreno|confirmaron|confirmado|temporada nueva|retras\w*|demor\w*|pospon\w*|paus\w*|suspens\w*|no hay episodio|sin episodio|cancelad\w*|delay|delayed|hiatus|rescheduled|schedule)\b/i;
function lookupTerm(question:string){
  let value=question.trim().replace(/[¿?¡!.,;:]/g," ");
  value=value.replace(/^(?:oye[, ]*)?(?:que se sabe de|qué se sabe de|quien es|quién es|busca(?:me)?(?: informacion| información)?(?: sobre| de)?|consulta(?:me)?(?: informacion| información)?(?: sobre| de)?|dime(?: algo)?(?: sobre| de)?|que puedes decirme de|qué puedes decirme de|hablame de|háblame de|informacion sobre|información sobre|sobre)\s+/i,"");
  return value.replace(/\s+/g," ").trim().slice(0,100);
}
function matchingSeries(series:any[],question:string,live:Record<number,any>={}){
  const q=norm(question);
  const qCompact=q.replace(/[^a-z0-9]/g,"");
  const qWords=new Set(q.split(/[^a-z0-9]+/).filter(Boolean));
  let best:{series:any;score:number}|undefined;
  for(const item of series){
    const info=item.anilistId?live[item.anilistId]:undefined;
    const titles=[item.title,...(item.parts??[]).map((part:any)=>part.name),...(info?.aliases??[]),info?.titleEnglish,info?.titleRomaji,info?.title].filter((x:any):x is string=>typeof x==="string"&&!!x.trim());
    let score=0;
    for(const title of titles){
      const normalized=norm(title);
      const compact=normalized.replace(/[^a-z0-9]/g,"");
      if(compact.length>=5&&(qCompact.includes(compact)||compact.includes(qCompact)))score=Math.max(score,12);
      const words=normalized.split(/[^a-z0-9]+/).filter((word:string)=>word.length>=4);
      const hits=words.filter((word:string)=>qWords.has(word));
      if(hits.length)score=Math.max(score,hits.length*3);
      const shortWords=normalized.split(/[^a-z0-9]+/).filter((word:string)=>word.length>=2);
      for(let n=2;n<=Math.min(4,shortWords.length);n++){
        const acronym=shortWords.slice(0,n).map((word:string)=>word[0]).join("");
        if(acronym.length>=2&&qWords.has(acronym)&&hits.length)score=Math.max(score,8+hits.length);
      }
    }
    if(score>=(qWords.size>2?4:6)&&(!best||score>best.score))best={series:item,score};
  }
  return best?.series;
}
function cleanText(value:string|undefined,max=520){return (value??"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,max);}
async function externalEvidence(state:any,ctx:any,question:string):Promise<{source:string;text:string}[]>{
  if(EXTERNAL_SKIP.test(question))return [];
  const series=Array.isArray(state?.series)?state.series:[];
  const matched=matchingSeries(series,question,ctx?.live??{});
  const term=matched?.title??lookupTerm(question);
  if(term.length<2)return [];
  const tasks:Array<Promise<{source:string;text:string}|null>>=[];
  const live=matched?.anilistId?ctx?.live?.[matched.anilistId]:undefined;
  if(matched){
    const next=(live?.schedule??[]).filter((item:any)=>Number.isFinite(item.at)&&item.at>Date.now()/1000).sort((a:any,b:any)=>a.at-b.at).slice(0,3);
    const calendarLines=[
      "Serie de la biblioteca: "+matched.title,
      matched.delays?.length?"Semanas registradas manualmente como retrasadas: "+matched.delays.join(", "):"",
      next.length?"Próximas emisiones guardadas en la app/API: "+next.map((item:any)=>"episodio "+item.episode+" · "+new Date(item.at*1000).toLocaleString("es-CL",{dateStyle:"medium",timeStyle:"short"})).join(" · "):"",
      live?.status?"Estado AniList: "+live.status:"",
      "El dato local confirma solo estado/fecha; no contiene por sí mismo la causa editorial del retraso."
    ].filter(Boolean).join("\n");
    tasks.push(Promise.resolve({source:"Calendario y horario de AniList",text:calendarLines}));
    tasks.push(profile(matched,1,1,undefined,"info").then(m=>({source:"Ficha y APIs: "+(m.provider??"AniList, MAL/Tenrai y Kitsu"),text:[
      "Título: "+(m.title?.romaji??matched.title)+" · "+(m.title?.english??"")+" · "+(m.title?.native??""),
      m.format?[m.format,m.seasonYear,m.episodes?m.episodes+" episodios":""].filter(Boolean).join(" · "):"",
      m.description?"Sinopsis: "+cleanText(m.description,420):"",
      m.id?"AniList: https://anilist.co/anime/"+m.id:"",
      m.idMal?"MyAnimeList: https://myanimelist.net/anime/"+m.idMal:""
    ].filter(Boolean).join("\n")})).catch(()=>null));
  }
  tasks.push((async()=>{
    const query="query($search:String!){Character(search:$search){id name{full native alternative} description(asHtml:false) siteUrl favourites media(perPage:4,sort:[POPULARITY_DESC],type:ANIME){nodes{id idMal title{romaji english native} siteUrl}}} Page(perPage:3){media(search:$search,type:ANIME,isAdult:false){id idMal title{romaji english native} description(asHtml:false) format seasonYear episodes siteUrl studios(isMain:true){nodes{name}}}}}";
    const data=await aniQuery<{Character:{id:number;name:{full:string;native?:string;alternative?:string[]};description?:string;siteUrl?:string;favourites?:number;media?:{nodes:Array<{title:{romaji?:string;english?:string;native?:string};siteUrl?:string}>}}|null;Page?:{media?:Array<{id:number;idMal?:number;title:{romaji?:string;english?:string;native?:string};description?:string;format?:string;seasonYear?:number;episodes?:number;siteUrl?:string;studios?:{nodes:Array<{name:string}>}}>} }>(query,{search:term});
    const sections:string[]=[];const person=data.Character;const q=norm(term);
    const name=person?.name?.full??"";
    if(person&&name&&(norm(name).includes(q)||q.includes(norm(name)))){
      const works=person.media?.nodes?.slice(0,4).map(x=>x.title?.romaji??x.title?.english??x.title?.native).filter(Boolean).join(" · ");
      sections.push(["Personaje: "+name+(person.name.native?" · japonés: "+person.name.native:""),person.description?"Descripción: "+cleanText(person.description):"",works?"Anime relacionado: "+works:"",person.siteUrl??"https://anilist.co/character/"+person.id].filter(Boolean).join("\n"));
    }
    const titles=(data.Page?.media??[]).slice(0,3).map(m=>["Anime: "+(m.title.romaji??m.title.english??m.title.native??"Sin título"),[m.format,m.seasonYear,m.episodes?m.episodes+" episodios":""].filter(Boolean).join(" · "),m.description?"Sinopsis: "+cleanText(m.description,300):"",m.studios?.nodes?.length?"Estudios: "+m.studios.nodes.map(x=>x.name).join(", "):"",m.siteUrl??"https://anilist.co/anime/"+m.id,m.idMal?"MAL: https://myanimelist.net/anime/"+m.idMal:""].filter(Boolean).join("\n"));
    if(titles.length)sections.push(titles.join("\n\n"));
    return sections.length?{source:"AniList · API de personajes y catálogo",text:sections.join("\n\n").slice(0,850)}:null;
  })().catch(()=>null));
  if(NEWS_QUERY.test(question)){
    const kinds:AnimeFeedKind[]=["headlines","ann","crunchyroll","animecorner"];
    tasks.push((async()=>{
      const settled=await Promise.allSettled(kinds.map(k=>loadAnimeFeed(k,true)));
      const items=settled.flatMap(result=>result.status==="fulfilled"?result.value.items:[]);
      const words=[...new Set(norm(term).split(/[^a-z0-9]+/).filter(word=>word.length>=4))];
      const ranked=items.map(item=>({item,score:words.reduce((score,word)=>score+(norm(item.title).includes(word)?5:0)+(norm(item.summary).includes(word)?1:0),0)})).filter(value=>value.score>0).sort((a,b)=>b.score-a.score);
      const picked=ranked.slice(0,3).map(({item})=>item.source+": "+item.title+(item.publishedAt?" · "+item.publishedAt.slice(0,10):"")+(item.summary?" · "+cleanText(item.summary,210):"")+"\n"+item.link);
      return picked.length?{source:"Feeds de anime: LiveChart, ANN, Crunchyroll y Anime Corner",text:picked.join("\n\n").slice(0,850)}:null;
    })().catch(()=>null));
    if(/retras\w*|demor\w*|pospon\w*|paus\w*|suspens\w*|no hay episodio|sin episodio|cancelad\w*|delay|delayed|hiatus|rescheduled|schedule/i.test(question)){
      const japaneseAlias=(live?.aliases??[]).find((value:string)=>/[\u3040-\u30ff\u3400-\u9fff]/.test(value));
      const japaneseQuery=[japaneseAlias??term,"放送休止","次回"].join(" ");
      const englishQuery=[term,"anime episode delay hiatus schedule"].join(" ");
      tasks.push((async()=>{
        const results=await Promise.allSettled([searchAnimeNews(japaneseQuery,"ja"),searchAnimeNews(englishQuery,"en")]);
        const items=results.flatMap(result=>result.status==="fulfilled"?result.value:[]);
        const words=[...new Set(norm(term).split(/[^a-z0-9]+/).filter(word=>word.length>=4))];
        const ranked=items.map(item=>({item,score:words.reduce((score,word)=>score+(norm(item.title).includes(word)?5:0)+(norm(item.summary).includes(word)?1:0),0)})).filter(value=>value.score>0).sort((a,b)=>b.score-a.score);
        const picked=ranked.slice(0,4).map(({item})=>"Google News · "+item.title+(item.publishedAt?" · "+item.publishedAt.slice(0,10):"")+(item.summary?" · "+cleanText(item.summary,230):"")+"\n"+item.link);
        return picked.length?{source:"Búsqueda web de noticias · Google News Japón e inglés",text:picked.join("\n\n").slice(0,900)}:null;
      })().catch(()=>null));
    }
  }
  if(!NEWS_QUERY.test(question)){
    const japaneseAlias=(live?.aliases??[]).find((value:string)=>/[\\u3040-\\u30ff\\u3400-\\u9fff]/.test(value));
    const japaneseQuery=[japaneseAlias??term,"アニメ"].join(" ");
    const englishQuery=[term,"anime"].join(" ");
    tasks.push((async()=>{
      const results=await Promise.allSettled([searchAnimeNews(japaneseQuery,"ja"),searchAnimeNews(englishQuery,"en")]);
      const rows=results.flatMap((result,index)=>result.status==="fulfilled"?result.value.slice(0,3).map(item=>({locale:index===0?"Google News · Japón":"Google News · inglés",item})):[]);
      const picked=rows.slice(0,5).map(({locale,item})=>locale+": "+item.title+(item.publishedAt?" · "+item.publishedAt.slice(0,10):"")+(item.summary?" · "+cleanText(item.summary,220):"")+"\\n"+item.link);
      return picked.length?{source:"Búsqueda web de anime · Google News",text:picked.join("\\n\\n").slice(0,1500)}:null;
    })().catch(()=>null));
  }
  const results=await Promise.allSettled(tasks);
  const evidence=results.flatMap(result=>result.status==="fulfilled"&&result.value?[result.value]:[]);
  // Schedule and directly relevant news evidence must not be displaced by general catalog/Wikipedia results.
  const priority=evidence.filter(item=>/Calendario y horario|Feeds de anime|Búsqueda web de noticias/.test(item.source));
  const general=evidence.filter(item=>!priority.includes(item));
  return [...priority,...general].slice(0,5);
}
function renderAnswer(value:string){
  const chunks=value.split(/(https:\/\/[^\s<>"']+)/g);
  return chunks.map((part,index)=>part.startsWith("https://")?<Text key={index} className="text-primary underline" onPress={()=>void Linking.openURL(part.replace(/[),.;!?]+$/,""))}>{part}</Text>:part);
}
function parseMemoryCommand(value:string){const remember=/^(?:recuerda(?: que)?|anota(?: que)?|guarda(?: como preferencia)?(?: que)?)\s+(.+)$/i.exec(value.trim());return remember?.[1]?.trim()||null;}
function isBulkSynopsisCommand(value:string){const q=norm(value);return q.includes("sinopsis")&&(q.includes("todas")||q.includes("biblioteca")||q.includes("mi lista")||q.includes("todo"))&&(q.includes("traduc")||q.includes("pasar al espanol"));}
export default function AssistantScreen(){
  const {state,ctx}=useStore();const session=useLovableSession();const owner=session.status==="signedIn"?session.user.id:null;const colors=useThemeColors();
  const [input,setInput]=useState("");const [messages,setMessages]=useState<Message[]>([WELCOME]);const [translationOpen,setTranslationOpen]=useState(false);const [sourceMessage,setSourceMessage]=useState<Message|null>(null);const [busy,setBusy]=useState(false);const [historyReady,setHistoryReady]=useState(false);const [batch,setBatch]=useState<BatchProgress|null>(null);const [translationInfo,setTranslationInfo]=useState<TranslationOverview|null>(null);const [queue,setQueue]=useState<QueueStatus|null>(null);const [memoryNotes,setMemoryNotes]=useState<MemoryNote[]>([]);const storageKey=historyStorageKey(owner);const batchKey=batchStorageKey(owner);const memoryKey=memoryStorageKey(owner);
  useEffect(()=>{let active=true;setHistoryReady(false);setMessages([WELCOME]);void Promise.all([AsyncStorage.getItem(storageKey).catch(()=>null),AsyncStorage.getItem(batchKey).catch(()=>null),AsyncStorage.getItem(memoryKey).catch(()=>null)]).then(([historyRaw,batchRaw,memoryRaw])=>{if(!active)return;let saved:unknown;try{saved=historyRaw?JSON.parse(historyRaw):undefined;}catch{saved=undefined;}if(Array.isArray(saved)){const valid=saved.filter((m):m is Message=>!!m&&typeof m==="object"&&((m as Message).role==="user"||(m as Message).role==="assistant")&&typeof (m as Message).text==="string").slice(-100);setMessages(valid.length?valid:[WELCOME]);}if(batchRaw){try{const value=JSON.parse(batchRaw) as BatchProgress;if(value&&typeof value==="object")setBatch(value);}catch{/* damaged progress is ignored; translation rows remain intact */}}if(memoryRaw){try{const value=JSON.parse(memoryRaw) as MemoryNote[];if(Array.isArray(value))setMemoryNotes(value.filter(note=>note&&typeof note.text==="string").slice(-100));}catch{/* damaged memory is ignored */}}}).catch(()=>undefined).finally(()=>{if(active)setHistoryReady(true);});return()=>{active=false;};},[storageKey,batchKey,memoryKey]);
  useEffect(()=>{if(!historyReady)return;void AsyncStorage.setItem(storageKey,JSON.stringify(messages.slice(-100))).catch(()=>undefined);},[historyReady,messages,storageKey]);
  useEffect(()=>{if(!historyReady||!batch)return;void AsyncStorage.setItem(batchKey,JSON.stringify(batch)).catch(()=>undefined);},[historyReady,batch,batchKey]);
  useEffect(()=>{if(!historyReady)return;void AsyncStorage.setItem(memoryKey,JSON.stringify(memoryNotes.slice(-100))).catch(()=>undefined);},[historyReady,memoryNotes,memoryKey]);
  useEffect(()=>{let active=true;const syncQueue=(status:QueueStatus)=>{setQueue(status);setBatch(old=>{if(!old||old.phase==="preparing")return old;const phase=status.state==="waiting"?"waiting":status.state==="running"?"running":status.pending===0?"finished":old.phase;return phase===old.phase?old:{...old,phase,updatedAt:Date.now()};});};const refresh=()=>{void translationOverview().then(info=>{if(active)setTranslationInfo(info);}).catch(()=>undefined);syncQueue(readQueueStatus());};refresh();const unsubscribe=subscribeTranslation(()=>syncQueue(readQueueStatus()));const timer=setInterval(refresh,3000);return()=>{active=false;unsubscribe();clearInterval(timer);};},[]);
  const send=async()=>{const question=input.trim();if(!question||busy||!state)return;setInput("");setMessages(old=>[...old,{role:"user",text:question,at:Date.now()}]);setBusy(true);
    try{
      const memoryText=parseMemoryCommand(question);if(memoryText){const note:MemoryNote={id:Date.now().toString(36),text:memoryText.slice(0,800),at:Date.now()};setMemoryNotes(old=>[...old,note].slice(-100));setMessages(old=>[...old,{role:"assistant",text:"Lo guardaré como una regla de memoria de esta app y lo usaré como contexto en futuras consultas. No entrena el modelo.",at:Date.now()}]);return;}
      let linked=false;try{linked=!!await readPair(owner);}catch{/* Secure storage unavailable. */}
      if(isBulkSynopsisCommand(question)){
        if(!linked){setMessages(old=>[...old,{role:"assistant",text:"Primero vincula la IA en Ajustes → Cuenta y ajustes. Después podré iniciar la traducción por lote.",at:Date.now()}]);return;}
        const startedAt=Date.now();setBatch({phase:"preparing",done:0,total:0,queued:0,missing:0,failed:0,startedAt,updatedAt:startedAt});
        const result=await queueAllLibrarySynopsesWithGemini(state,ctx.live,progress=>setBatch(old=>({...old,phase:"preparing",...progress,startedAt:old?.startedAt??startedAt,updatedAt:Date.now()})));
        const phase=result.queued?"queued":"finished";setBatch(old=>({...old,phase,done:result.total,total:result.total,queued:result.queued,missing:result.missing,failed:result.failed,startedAt:old?.startedAt??startedAt,updatedAt:Date.now()}));
        setMessages(old=>[...old,{role:"assistant",text:`Revisión lista: ${result.total} adaptaciones identificadas; ${result.queued} sinopsis nuevas quedaron en cola de Gemini${result.missing?`; ${result.missing} no tenían sinopsis disponible`:""}${result.failed?`; ${result.failed} fichas no respondieron`:""}. El panel de progreso muestra ahora las pendientes, completadas y el último consumo confirmado.`,at:Date.now()}]);
        return;
      }
      if(!linked){setMessages(old=>[...old,{role:"assistant",text:"Vincula primero la IA en Ajustes → Cuenta y ajustes para hacer consultas.",at:Date.now()}]);return;}
      const localEvidence=buildEvidence(state,question,messages);
      const liveEvidence=await externalEvidence(state,ctx,question);
      const memoryEvidence=memoryNotes.length?[{source:"Memoria del proyecto y correcciones guardadas",text:memoryNotes.slice(-12).map(note=>"• "+note.text).join("\n").slice(0,880)}]:[];
      const evidence=[...localEvidence.slice(0,1),...memoryEvidence,...liveEvidence,...localEvidence.filter(item=>item.source==="Historial reciente de esta conversación")].slice(0,6);
      const answer:AgentProposal=await askLibraryAgent(question,evidence,owner);
      const cited=answer.evidenceIndices.flatMap(index=>{const item=evidence[index];if(!item)return[];return (item.text.match(/https:\/\/[^\s<>"\u0027)]+/g)||[]).map((raw:string)=>{const url=raw.replace(/[.,;!?]+$/,"");const lead=item.text.slice(0,item.text.indexOf(raw)).trim().split("\n").pop()??"";const label=lead.replace(/^Google News\s*[·:]\s*/,"").replace(/^[^:]+:\s*/,"").split(" · ")[0].trim().slice(0,120)||item.source;return {label,url};});}).filter((source,index,all)=>all.findIndex(item=>item.url===source.url||norm(item.label)===norm(source.label))===index).slice(0,3);setMessages(old=>[...old,{role:"assistant",text:answer.reply.replace(/\s*\[\d+\]/g,""),meta:`${answer.model.provider} · ${answer.model.id} · ${answer.remaining} intentos restantes${answer.evidenceLabels.length?" · datos consultados: "+answer.evidenceLabels.join(", "):" · sin fuentes coincidentes"}`,sources:cited,at:Date.now()}]);
    }catch(e){setMessages(old=>[...old,{role:"assistant",text:e instanceof Error?e.message:"No se pudo completar la consulta.",at:Date.now()}]);}
    finally{setBusy(false);}
  };
  const canSend=historyReady&&!!input.trim()&&!busy&&!!state;
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="android"?"height":"padding"} keyboardVerticalOffset={0}><View className="flex-1 bg-background px-inset py-item gap-item">
    <Text className="text-[14px] text-muted-foreground">Consulta en español calendario, banca y colección; para preguntas informativas consulta también AniList, las APIs de fichas de AniList/MAL/Kitsu, Wikipedia y los feeds de noticias disponibles. Las respuestas pueden contener errores. El historial se guarda en este teléfono; los intercambios recientes se envían como contexto, pero no entrenan a Gemini.</Text>
    <ScrollView className="flex-1" contentContainerStyle={{gap:12,paddingBottom:12}} keyboardShouldPersistTaps="handled">
      {messages.map((m,i)=><View key={i} style={{backgroundColor:m.role==="assistant"?"#263022":colors.secondary}} className={`max-w-[94%] rounded-card p-inset gap-inline ${m.role==="user"?"self-end":"self-start"}`}>
        <Text className="text-[12px] text-muted-foreground">{m.role==="assistant"?"Asistente":"Tú"}</Text><Text>{m.role==="assistant"?renderAnswer(m.text):m.text}</Text>{m.meta?<Text className="text-[12px] text-muted-foreground">{m.meta}</Text>:null}{m.sources?.length?<Pressable accessibilityRole="button" onPress={()=>setSourceMessage(m)} className="self-start"><Text className="text-[12px] text-primary underline">Fuentes consultadas · Ver más ({m.sources.length})</Text></Pressable>:null}{m.at?<Text className="text-[12px] text-muted-foreground">{new Date(m.at).toLocaleDateString("es-CL")!==new Date().toLocaleDateString("es-CL")?new Date(m.at).toLocaleString("es-CL",{dateStyle:"medium",timeStyle:"short"}):new Date(m.at).toLocaleTimeString("es-CL",{hour:"2-digit",minute:"2-digit"})}</Text>:null}
      </View>)}
      {!historyReady?<View className="self-start flex-row items-center gap-inline rounded-card bg-card p-item"><ActivityIndicator color={colors.primary}/><Text className="text-[13px] text-muted-foreground">Cargando historial…</Text></View>:null}
      {memoryNotes.length?<View className="w-full rounded-card bg-card p-item gap-inline"><Text variant="subtitle">Memoria del asistente · {memoryNotes.length}</Text><Text className="text-[13px] text-muted-foreground">Di «recuerda que…» para guardar una preferencia o corrección. Se guarda en este teléfono y se envía como contexto en tus consultas.</Text><Text className="text-[12px] text-muted-foreground">{memoryNotes.slice(-3).map(note=>note.text).join(" · ")}</Text><Button variant="ghost" disabled={busy} onPress={()=>setMemoryNotes([])}>Borrar memoria del teléfono</Button></View>:null}
      {busy?<View className="self-start flex-row items-center gap-inline rounded-card bg-card p-item"><ActivityIndicator color={colors.primary}/><Text className="text-[13px] text-muted-foreground">{batch?.phase==="preparing"?"Revisando sinopsis y guardando el avance…":"Consultando las fuentes de la app…"} </Text></View>:null}
    </ScrollView>
    {batch||translationInfo?<Pressable accessibilityRole="button" accessibilityLabel="Traducción de sinopsis, ver más" onPress={()=>setTranslationOpen(true)} className="w-full flex-row items-center justify-between rounded-control bg-card px-4 py-3"><Text variant="subtitle">Traducción de sinopsis · Ver más</Text><Text className="text-primary">{queue?.pending??translationInfo?.geminiPending??0} pendientes</Text></Pressable>:null}
    <Modal visible={translationOpen} transparent animationType="slide" onRequestClose={()=>setTranslationOpen(false)}><View style={{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(0,0,0,0.6)"}}><View className="rounded-card bg-card p-inset gap-item" style={{maxHeight:"78%"}}><Text variant="title">Traducción de sinopsis</Text><ScrollView contentContainerStyle={{gap:12}}>{batch?<Text className="text-[14px] text-muted-foreground">{batch.phase==="preparing"?"Revisando fichas":batch.phase==="queued"?"Preparando cola":batch.phase==="running"?"Traduciendo con Gemini":batch.phase==="waiting"?"En espera":"Lote revisado"} · {batch.done}/{batch.total} fichas · {batch.queued} en cola · {batch.missing} sin sinopsis · {batch.failed} errores</Text>:null}{batch?.current?<Text className="text-[14px] text-muted-foreground">Ficha revisada ahora: {batch.current}</Text>:null}{queue?<Text className="text-[14px] text-muted-foreground">{queue.state==="running"?(queue.currentProvider==="gemini"?"Gemini está trabajando":"El traductor automático está trabajando"):queue.state==="waiting"?"Traducción en espera":queue.state==="paused"?"Cola pausada":queue.pending?"Pendiente de reanudar":"Cola vacía"} · {queue.pending} pendientes · {queue.done} completadas en esta sesión · {queue.failed} fallidas{queue.current?" · Ahora: "+queue.current:""}{queue.lastCompleted?" · Última completada: "+queue.lastCompleted:""}{queue.message?" · "+queue.message:""}</Text>:null}{translationInfo?<Text className="text-[14px] text-muted-foreground">Guardadas con Gemini en este teléfono: {translationInfo.geminiSaved} · pendientes Gemini: {translationInfo.geminiPending} · solicitudes confirmadas hoy: {translationInfo.geminiUsage.confirmedCalls}{translationInfo.geminiUsage.lastRemaining!==undefined?" · último saldo informado: "+translationInfo.geminiUsage.lastRemaining+" restantes":""}</Text>:null}{translationInfo?.geminiRecent?.length?<Text className="text-[14px] text-muted-foreground">Últimas traducciones: {translationInfo.geminiRecent.slice(0,8).map(x=>x.names[0]||"ficha sin nombre").join(" · ")}</Text>:null}</ScrollView><Button onPress={()=>setTranslationOpen(false)}>Cerrar</Button></View></View></Modal>
    <Modal visible={!!sourceMessage} transparent animationType="slide" onRequestClose={()=>setSourceMessage(null)}><View style={{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(0,0,0,0.6)"}}><View className="rounded-card bg-card p-inset gap-item" style={{maxHeight:"72%"}}><Text variant="title">Fuentes consultadas</Text><ScrollView contentContainerStyle={{gap:12}}>{sourceMessage?.sources?.map((source,index)=><Pressable key={source.url+index} onPress={()=>void Linking.openURL(source.url)} className="rounded-control bg-secondary p-item"><Text>{source.label}</Text><Text className="text-[13px] text-primary underline">Abrir fuente</Text></Pressable>)}</ScrollView><Button onPress={()=>setSourceMessage(null)}>Cerrar</Button></View></View></Modal>
    <TextInput className="min-h-[52px] max-h-[120px] rounded-control bg-secondary px-3 py-3" style={{color:colors.foreground,backgroundColor:colors.card,fontSize:16}} accessibilityLabel="Consulta o instrucción para la IA" placeholder="Pregunta o escribe una instrucción…" placeholderTextColor="#888" value={input} onChangeText={setInput} multiline maxLength={5000} editable={!busy} onSubmitEditing={()=>void send()}/>
    <Button disabled={!canSend} onPress={()=>void send()}>Enviar</Button>
    {historyReady&&messages.length>1?<Button variant="ghost" disabled={busy} onPress={()=>setMessages([WELCOME])}>Borrar historial de este teléfono</Button>:null}
    <Text className="text-[12px] text-muted-foreground">El panel muestra lo que la app guardó y dejó pendiente. “Solicitudes confirmadas” cuenta respuestas Gemini registradas por este teléfono; el saldo restante lo informa el servidor.</Text>
  </View></KeyboardAvoidingView>;
}
