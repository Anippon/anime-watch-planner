import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect,useState } from "react";
import { ActivityIndicator,KeyboardAvoidingView,Linking,Platform,ScrollView,TextInput,View } from "react-native";
import { useStore } from "@/lib/app-store";
import { useLovableSession } from "@/lib/lovable-auth-phone";
import { askLibraryAgent,readPair,type AgentProposal } from "@/lib/agent-client";
import { queueAllLibrarySynopsesWithGemini } from "@/lib/background-download";
import { profile } from "@/lib/profile";
import { aniQuery,publicJson } from "@/lib/public-api";
import { loadAnimeFeed,type AnimeFeedKind } from "@/lib/livechart-feed";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useThemeColors } from "@/lib/theme";

type Message={role:"user"|"assistant";text:string;meta?:string};
const WELCOME:Message={role:"assistant",text:"Puedo consultar calendario, banca, descartadas, colección y progreso; también consultar AniList, las APIs de fichas AniList/MAL/Kitsu, Wikipedia y feeds de noticias de anime, con enlaces a las fuentes. Escribe «traduce todas las sinopsis» para iniciar el lote con Gemini y guardarlo en el teléfono."};
const historyStorageKey=(owner:string|null)=>"anime-assistant-history-v1:"+(owner===null?"phone":encodeURIComponent(owner));
function recentConversation(messages:Message[]){return messages.filter(m=>m.text&&m.text!==WELCOME.text).slice(-8).map(m=>(m.role==="user"?"Usuario: ":"Asistente: ")+m.text.slice(0,160)).join("\n").slice(-850);}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function lineSeries(s:any){return [s.title,s.kind==="liveaction"?"live action":s.category,s.status==="plan"?"calendario":s.status==="banca"?"banca":"descartada",s.totalEpisodes? s.totalEpisodes+" episodios":null,s.premiere?"estreno "+s.premiere:null,s.studio? "estudio "+s.studio:null,s.platform? "plataformas "+s.platform:null,s.days?.length?"días "+s.days.join(","):null].filter(Boolean).join(" · ");}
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
const NEWS_QUERY=/\b(noticias|noticia|anuncio|anuncios|reciente|recientes|actualidad|estreno|confirmaron|confirmado|temporada nueva)\b/i;
function lookupTerm(question:string){
  let value=question.trim().replace(/[¿?¡!.,;:]/g," ");
  value=value.replace(/^(?:oye[, ]*)?(?:que se sabe de|qué se sabe de|quien es|quién es|busca(?:me)?(?: informacion| información)?(?: sobre| de)?|consulta(?:me)?(?: informacion| información)?(?: sobre| de)?|dime(?: algo)?(?: sobre| de)?|que puedes decirme de|qué puedes decirme de|hablame de|háblame de|informacion sobre|información sobre|sobre)\s+/i,"");
  return value.replace(/\s+/g," ").trim().slice(0,100);
}
function matchingSeries(series:any[],question:string){
  const q=norm(question).replace(/[^a-z0-9]/g,"");
  return series.find(s=>{const title=norm(String(s?.title??"")).replace(/[^a-z0-9]/g,"");return title.length>=5&&q.includes(title);});
}
function cleanText(value:string|undefined,max=520){return (value??"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,max);}
async function externalEvidence(state:any,question:string):Promise<{source:string;text:string}[]>{
  if(EXTERNAL_SKIP.test(question))return [];
  const term=lookupTerm(question);if(term.length<2)return [];
  const tasks:Array<Promise<{source:string;text:string}|null>>=[];
  const matched=matchingSeries(Array.isArray(state?.series)?state.series:[],question);
  if(matched)tasks.push(profile(matched,1,1,undefined,"info").then(m=>({source:"Ficha y APIs: "+(m.provider??"AniList, MAL/Tenrai y Kitsu"),text:[
    "Título: "+(m.title?.romaji??matched.title)+" · "+(m.title?.english??"")+" · "+(m.title?.native??""),
    m.format?[m.format,m.seasonYear,m.episodes?m.episodes+" episodios":""].filter(Boolean).join(" · "):"",
    m.description?"Sinopsis: "+cleanText(m.description,620):"",
    m.studios?.nodes?.length?"Estudios: "+m.studios.nodes.map(x=>x.name).join(", "):"",
    m.id?"AniList: https://anilist.co/anime/"+m.id:"",
    m.idMal?"MyAnimeList: https://myanimelist.net/anime/"+m.idMal:""
  ].filter(Boolean).join("\n")})).catch(()=>null));
  tasks.push((async()=>{
    const query="query($search:String!){Character(search:$search){id name{full native alternative} description(asHtml:false) siteUrl favourites media(perPage:4,sort:[POPULARITY_DESC],type:ANIME){nodes{id idMal title{romaji english native} siteUrl}}} Page(perPage:3){media(search:$search,type:ANIME,isAdult:false){id idMal title{romaji english native} description(asHtml:false) format seasonYear episodes siteUrl studios(isMain:true){nodes{name}}}}}";
    const data=await aniQuery<{Character:{id:number;name:{full:string;native?:string;alternative?:string[]};description?:string;siteUrl?:string;favourites?:number;media?:{nodes:Array<{title:{romaji?:string;english?:string;native?:string};siteUrl?:string}>}}|null;Page?:{media?:Array<{id:number;idMal?:number;title:{romaji?:string;english?:string;native?:string};description?:string;format?:string;seasonYear?:number;episodes?:number;siteUrl?:string;studios?:{nodes:Array<{name:string}>}}>} }>(query,{search:term});
    const sections:string[]=[];const person=data.Character;const q=norm(term);
    const name=person?.name?.full??"";
    if(person&&name&&(norm(name).includes(q)||q.includes(norm(name)))){
      const works=person.media?.nodes?.slice(0,4).map(x=>x.title?.romaji??x.title?.english??x.title?.native).filter(Boolean).join(" · ");
      sections.push(["Personaje: "+name+(person.name.native?" · japonés: "+person.name.native:""),person.description?"Descripción: "+cleanText(person.description):"",works?"Anime relacionado: "+works:"",person.siteUrl??"https://anilist.co/character/"+person.id].filter(Boolean).join("\n"));
    }
    const titles=(data.Page?.media??[]).slice(0,3).map(m=>["Anime: "+(m.title.romaji??m.title.english??m.title.native??"Sin título"),[m.format,m.seasonYear,m.episodes?m.episodes+" episodios":""].filter(Boolean).join(" · "),m.description?"Sinopsis: "+cleanText(m.description,360):"",m.studios?.nodes?.length?"Estudios: "+m.studios.nodes.map(x=>x.name).join(", "):"",m.siteUrl??"https://anilist.co/anime/"+m.id,m.idMal?"MAL: https://myanimelist.net/anime/"+m.idMal:""].filter(Boolean).join("\n"));
    if(titles.length)sections.push(titles.join("\n\n"));
    return sections.length?{source:"AniList · API de personajes y catálogo",text:sections.join("\n\n").slice(0,850)}:null;
  })().catch(()=>null));
  tasks.push((async()=>{
    const url="https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent(term+" anime")+"&gsrnamespace=0&gsrlimit=3&prop=extracts%7Cinfo&exintro=1&explaintext=1&inprop=url&format=json&origin=*";
    const data=await publicJson<{query?:{pages?:Record<string,{title:string;extract?:string;fullurl?:string}>}}>(url,{},9000);
    const pages=Object.values(data.query?.pages??{}).filter(p=>p.title&&p.extract).slice(0,3);
    if(!pages.length)return null;
    return {source:"Internet · Wikipedia",text:pages.map(p=>p.title+": "+cleanText(p.extract,330)+"\n"+(p.fullurl??"https://en.wikipedia.org/wiki/"+encodeURIComponent(p.title.replace(/ /g,"_")))).join("\n\n").slice(0,850)};
  })().catch(()=>null));
  if(NEWS_QUERY.test(question)){
    const kinds:AnimeFeedKind[]=["headlines","ann","crunchyroll","animecorner"];
    tasks.push((async()=>{
      const settled=await Promise.allSettled(kinds.map(k=>loadAnimeFeed(k)));
      const items=settled.flatMap(r=>r.status==="fulfilled"?r.value.items:[]).slice(0,12);
      const ranked=items.map(item=>({item,score:[item.title,item.summary].reduce((n,s)=>n+(norm(s).includes(norm(term))?2:0),0)})).sort((a,b)=>b.score-a.score);
      const picked=ranked.slice(0,3).map(({item})=>item.source+": "+item.title+(item.publishedAt?" · "+item.publishedAt.slice(0,10):"")+(item.summary?" · "+cleanText(item.summary,230):"")+"\n"+item.link);
      return picked.length?{source:"Feeds de anime: LiveChart, ANN, Crunchyroll y Anime Corner",text:picked.join("\n\n").slice(0,850)}:null;
    })().catch(()=>null));
  }
  const results=await Promise.allSettled(tasks);
  return results.flatMap(r=>r.status==="fulfilled"&&r.value?[r.value]:[]).slice(0,3);
}
function renderAnswer(value:string){
  const chunks=value.split(/(https:\/\/[^\s<>"']+)/g);
  return chunks.map((part,index)=>part.startsWith("https://")?<Text key={index} className="text-primary underline" onPress={()=>void Linking.openURL(part.replace(/[),.;!?]+$/,""))}>{part}</Text>:part);
}
function isBulkSynopsisCommand(value:string){const q=norm(value);return q.includes("sinopsis")&&(q.includes("todas")||q.includes("biblioteca")||q.includes("mi lista")||q.includes("todo"))&&(q.includes("traduc")||q.includes("pasar al espanol"));}
export default function AssistantScreen(){
  const {state,ctx}=useStore();const session=useLovableSession();const owner=session.status==="signedIn"?session.user.id:null;const colors=useThemeColors();
  const [input,setInput]=useState("");const [messages,setMessages]=useState<Message[]>([WELCOME]);const [busy,setBusy]=useState(false);const [historyReady,setHistoryReady]=useState(false);const storageKey=historyStorageKey(owner);
  useEffect(()=>{let active=true;setHistoryReady(false);setMessages([WELCOME]);void AsyncStorage.getItem(storageKey).then(raw=>{if(!active)return;let saved:unknown;try{saved=raw?JSON.parse(raw):undefined;}catch{saved=undefined;}if(Array.isArray(saved)){const valid=saved.filter((m):m is Message=>!!m&&typeof m==="object"&&((m as Message).role==="user"||(m as Message).role==="assistant")&&typeof (m as Message).text==="string").slice(-100);setMessages(valid.length?valid:[WELCOME]);}}).catch(()=>{if(active)setMessages([WELCOME]);}).finally(()=>{if(active)setHistoryReady(true);});return()=>{active=false;};},[storageKey]);
  useEffect(()=>{if(!historyReady)return;void AsyncStorage.setItem(storageKey,JSON.stringify(messages.slice(-100))).catch(()=>undefined);},[historyReady,messages,storageKey]);
  const send=async()=>{const question=input.trim();if(!question||busy||!state)return;setInput("");setMessages(old=>[...old,{role:"user",text:question}]);setBusy(true);
    try{
      let linked=false;try{linked=!!await readPair(owner);}catch{/* Secure storage unavailable. */}
      if(isBulkSynopsisCommand(question)){
        if(!linked){setMessages(old=>[...old,{role:"assistant",text:"Primero vincula la IA en Ajustes → Cuenta y ajustes. Después podré iniciar la traducción por lote."}]);return;}
        const result=await queueAllLibrarySynopsesWithGemini(state,ctx.live);
        setMessages(old=>[...old,{role:"assistant",text:`Listo: revisé ${result.total} adaptaciones identificadas. Agregué ${result.queued} sinopsis nuevas a la cola de Gemini${result.missing?`; ${result.missing} no tenían sinopsis disponible`:""}${result.failed?`; ${result.failed} fichas no respondieron`:""}. La cola queda guardada en este teléfono y continúa según la cuota disponible.`}]);
        return;
      }
      if(!linked){setMessages(old=>[...old,{role:"assistant",text:"Vincula primero la IA en Ajustes → Cuenta y ajustes para hacer consultas."}]);return;}
      const localEvidence=buildEvidence(state,question,messages);
      const liveEvidence=await externalEvidence(state,question);
      const evidence=[...localEvidence.slice(0,2),...liveEvidence,...localEvidence.filter(item=>item.source==="Historial reciente de esta conversación")].slice(0,6);
      const answer:AgentProposal=await askLibraryAgent(question,evidence,owner);
      setMessages(old=>[...old,{role:"assistant",text:answer.reply,meta:`${answer.model.provider} · ${answer.model.id} · ${answer.remaining} intentos restantes${answer.evidenceLabels.length?" · datos consultados: "+answer.evidenceLabels.join(", "):""}`}]);
    }catch(e){setMessages(old=>[...old,{role:"assistant",text:e instanceof Error?e.message:"No se pudo completar la consulta."}]);}
    finally{setBusy(false);}
  };
  const canSend=historyReady&&!!input.trim()&&!busy&&!!state;
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="android"?"height":"padding"} keyboardVerticalOffset={0}><View className="flex-1 bg-background px-inset py-item gap-item">
    <Text className="text-[14px] text-muted-foreground">Consulta en español calendario, banca y colección; para preguntas informativas consulta también AniList, las APIs de fichas de AniList/MAL/Kitsu, Wikipedia y los feeds de noticias disponibles. Las respuestas pueden contener errores. El historial se guarda en este teléfono; los intercambios recientes se envían como contexto, pero no entrenan a Gemini.</Text>
    <ScrollView className="flex-1" contentContainerStyle={{gap:12,paddingBottom:12}} keyboardShouldPersistTaps="handled">
      {messages.map((m,i)=><View key={i} className={`max-w-[94%] rounded-card p-inset gap-inline ${m.role==="user"?"self-end bg-secondary":"self-start bg-card"}`}>
        <Text>{m.role==="assistant"?renderAnswer(m.text):m.text}</Text>{m.meta?<Text className="text-[12px] text-muted-foreground">{m.meta}</Text>:null}
      </View>)}
      {!historyReady?<View className="self-start flex-row items-center gap-inline rounded-card bg-card p-item"><ActivityIndicator color={colors.primary}/><Text className="text-[13px] text-muted-foreground">Cargando historial…</Text></View>:null}
      {busy?<View className="self-start flex-row items-center gap-inline rounded-card bg-card p-item"><ActivityIndicator color={colors.primary}/><Text className="text-[13px] text-muted-foreground">Revisando la biblioteca…</Text></View>:null}
    </ScrollView>
    <TextInput className="min-h-[52px] max-h-[120px] rounded-control bg-secondary px-3 py-3" style={{color:colors.foreground,backgroundColor:colors.card,fontSize:16}} accessibilityLabel="Consulta o instrucción para la IA" placeholder="Pregunta o escribe una instrucción…" placeholderTextColor="#888" value={input} onChangeText={setInput} multiline maxLength={5000} editable={!busy} onSubmitEditing={()=>void send()}/>
    <Button disabled={!canSend} onPress={()=>void send()}>Enviar</Button>
    {historyReady&&messages.length>1?<Button variant="ghost" disabled={busy} onPress={()=>setMessages([WELCOME])}>Borrar historial de este teléfono</Button>:null}
    <Text className="text-[12px] text-muted-foreground">La traducción masiva consume una solicitud por tramo de texto; Gemini puede detenerse al llegar al límite diario y la cola queda guardada.</Text>
  </View></KeyboardAvoidingView>;
}
