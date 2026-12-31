import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Cover } from "@/components/app/parts";
import { ServiceLink } from "@/components/app/ServiceLink";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useStore } from "@/lib/app-store";
import { catalogStreamingSites, findCatalogWork, workKey, type Work } from "@/lib/catalog";
import { storedPage, onlinePage, freshPage, savedRankingSnapshot, downloadRankingSnapshot, type Query } from "@/lib/local-catalog";
import { getNetworkMode, networkReady, subscribeNetworkMode } from "@/lib/network-policy";
import { liveOf, malOf } from "@/lib/schedule";
import { exactArtworkIds, seasons } from "@/lib/artwork";
import { serviceBrand, uniqueServiceSites } from "@/lib/service-brand";
import { StudioBadge } from "@/components/app/StudioBadge";
import { readRating } from "@/lib/ratings";
import type { Series } from "@/lib/types";

type Mode = "personal" | "mal" | "discover";
type Scope = "season" | "year";
type RankEntry = { series: Series; work: Work; personal: number | null; status: string; partIndex?: number };

const seasonLabels:Record<string,string>={WINTER:"Invierno",SPRING:"Primavera",SUMMER:"Verano",FALL:"Otoño"};
function seasonOf(w: Pick<Work,"season"|"startDate">) {
  if (w.season && w.season!=="UNDEFINED") return w.season.toUpperCase();
  const month = w.startDate ? Number(w.startDate.slice(5, 7)) : 0;
  if(!month)return "";
  return month <= 3 ? "WINTER" : month <= 6 ? "SPRING" : month <= 9 ? "SUMMER" : "FALL";
}
function currentSeason(){
  const month=new Date().getMonth()+1;
  return month<=3?"WINTER":month<=6?"SPRING":month<=9?"SUMMER":"FALL";
}
const statusLabel=(status:Series["status"])=>status==="plan"?"Calendario":status==="banca"?"Banca":"Descartada";

function StreamingMarks({sites,alternative=false}:{sites:string[];alternative?:boolean}){
  const known=uniqueServiceSites(sites).filter(site=>!!serviceBrand(site,"").logo).slice(0,5);
  if(!known.length&&!alternative)return null;
  return <View className="flex-row flex-wrap items-center gap-1">
    {known.map(site=><ServiceLink key={site} service={site} url="" label={site} accessibilityLabel={site} compact iconOnly disabled/>)}
    {alternative?<ServiceLink service="Manual" url="" label="Enlace alternativo" accessibilityLabel="Enlace alternativo guardado" compact iconOnly pirate disabled/>:null}
  </View>;
}

export default function BestScreen() {
  const router = useRouter();
  const { state, ctx } = useStore();
  const [mode, setMode] = useState<Mode>("mal");
  const [scope,setScope]=useState<Scope>("season");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [season, setSeason] = useState(currentSeason());
  const [rows, setRows] = useState<Work[]>([]);
  const [streamingByMal,setStreamingByMal]=useState<Record<number,string[]>>({});
  const [busy, setBusy] = useState(false);
  const [downloading,setDownloading]=useState(false);
  const [downloadProgress,setDownloadProgress]=useState("");
  const [savedAt,setSavedAt]=useState(0);
  const [error, setError] = useState("");
  const [policy,setPolicy]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>setPolicy(getNetworkMode()));return subscribeNetworkMode(()=>{setPolicy(getNetworkMode());setPage(1);});},[]);
  const [retry,setRetry]=useState(0);
  const force=useRef(false);
  const [page,setPage]=useState(1),[more,setMore]=useState(false);
  const [origin,setOrigin]=useState("");
  const provider=useRef<Query["provider"]>(undefined);
  const selectedSeason=scope==="year"?"all":season;

  useEffect(() => {
    let active = true;
    if (mode === "personal") {
      setRows([]);setBusy(false);setError("");setSavedAt(0);
      return;
    }
    if(year && !/^\d{4}$/.test(year)){setBusy(false);return;}
    setBusy(true);setError("");
    if(page===1){setMore(false);provider.current=undefined;}
    const forced=force.current;force.current=false;
    (async () => {
      try {
        let keepExisting=page>1;
        const q:Query={q:"",page,format:"ALL",status:"all",year,season:selectedSeason,order:"score",minScore:"",online:policy!=="offline",provider:page>1?provider.current:"MyAnimeList"};
        if(page===1){
          const snapshot=await savedRankingSnapshot(q);
          if(!active)return;
          if(snapshot?.rows.length){
            keepExisting=true;
            setRows(snapshot.rows);setSavedAt(snapshot.at);setOrigin(`Copia del teléfono · ${snapshot.rows.length} títulos`);
            setMore(snapshot.more);
            if(policy==="offline"||(!forced&&Date.now()-snapshot.at<86400000))return;
          }else {keepExisting=false;setRows([]);setSavedAt(0);}
        }
        const saved=await storedPage(q);
        if(!active)return;
        const apply=(p:Awaited<ReturnType<typeof onlinePage>>)=>{
          if(!active)return;
          setRows(old=>[...new Map([...(keepExisting?old:[]),...p.rows].map(w=>[workKey(w),w])).values()]);
          setOrigin(p.origin==="online"||p.provider?p.provider??"MyAnimeList":"Catálogo local · cobertura parcial");
          setMore((policy==="offline"||!!p.provider)&&p.more);provider.current=p.provider;
        };
        if(saved?.rows.length){apply(saved);if(saved.provider&&!forced&&freshPage(saved,q))return;}
        if(policy==="offline")return;
        apply(await onlinePage(q));
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "No se pudo cargar el ranking.");
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => { active = false; };
  }, [mode, scope, year, selectedSeason, retry, page, policy]);

    const downloadSelected=async()=>{
    if(policy==="offline"||downloading)return;
    const q:Query={q:"",page:1,format:"ALL",status:"all",year,season:selectedSeason,order:"score",minScore:"",online:true,provider:"MyAnimeList"};
    setDownloading(true);setError("");setDownloadProgress("Preparando descarga…");
    try{
      const snapshot=await downloadRankingSnapshot(q,scope==="year"?40:20,(done,total)=>setDownloadProgress(`Descargando página ${done} de ${total}…`));
      setRows(snapshot.rows);setSavedAt(snapshot.at);setMore(false);
      setOrigin(`Guardado en este teléfono · ${snapshot.rows.length} títulos · ${snapshot.pages} páginas`);
      setError(snapshot.error??(snapshot.complete?"":"La copia quedó parcial; puedes reintentar la descarga."));
    }catch(e){setError(e instanceof Error?e.message:"No se pudo guardar el ranking.");}
    finally{setDownloading(false);setDownloadProgress("");}
  };

  const filtered = useMemo(() => rows
    .filter(w => !year || String(w.year ?? w.startDate?.slice(0, 4) ?? "") === year)
    .filter(w => selectedSeason === "all" || seasonOf(w) === selectedSeason)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.votes ?? 0) - (a.votes ?? 0)), [rows, year, selectedSeason]);
  const libraryRows = useMemo<RankEntry[]>(()=>{
    if(!state)return [];
    return state.series.filter(series=>series.kind!=="liveaction").flatMap(series=>{
      const parts=seasons(series);
      const targets=parts.length>1?parts.map((part,index)=>({part,index})): [{part:null,index:0}];
      return targets.flatMap(({part,index})=>{
        const exact=part?exactArtworkIds(series,ctx.live,index):{anilistId:series.anilistId,malId:series.malId};
        const exactLive=exact.anilistId?ctx.live[exact.anilistId]:undefined;
        const live=exactLive??liveOf(series,ctx);
        const date=live?.startDate??series.premiere;
        if(year&&date?.slice(0,4)!==year)return [];
        if(scope==="season"&&seasonOf({season:undefined,startDate:date})!==season)return [];
        const anilistId=exact.anilistId??series.anilistId;
        const malId=exact.malId??live?.malId??series.malId??null;
        const match=rows.find(work=>(malId!=null&&work.malId===malId)||(anilistId!=null&&work.anilistId===anilistId));
        const mal=malId!=null?ctx.mal[malId]:undefined;
        const sites=[...(match?.streamingSites??[]),...(live?.links.map(link=>link.site)??[]),series.platform].filter((site):site is string=>!!site);
        const work:Work={
          title:part?.name??series.title,romaji:live?.titleRomaji??match?.romaji,english:live?.titleEnglish??match?.english,
          malId,anilistId,cover:live?.cover??series.cover??match?.cover??null,
          format:live?.format??match?.format??"TV",episodes:live?.episodes??(part?.episodes??series.totalEpisodes??null),
          status:live?.status??match?.status??"UNKNOWN",startDate:date,season:match?.season??seasonOf({season:undefined,startDate:date}),
          year:date?Number(date.slice(0,4)):undefined,streamingSites:[...new Set(sites)],
          score:mal?.score??match?.score??null,votes:mal?.votes??match?.votes??null,popularity:mal?.members??match?.popularity??null,
          source:"Mi biblioteca",
        };
        const personal=parts.length>1?readRating(state,"season",`${series.id}:${index}`):readRating(state,"series",series.id);
        return [{series,work,personal,status:statusLabel(series.status),partIndex:parts.length>1?index:undefined}];
      });
    });
  },[state,ctx,rows,year,scope,season]);
  const personalRows=[...libraryRows].sort((a,b)=>(b.personal??-1)-(a.personal??-1)||a.series.title.localeCompare(b.series.title));
  const discovered = useMemo(()=>filtered.filter(w => !state || !findCatalogWork(state, w)),[filtered,state]);
  const list:RankEntry[]|Work[]=mode==="personal"?personalRows:mode==="mal"?filtered:discovered;
  const serviceWorks=useMemo(()=>mode==="personal"?personalRows.map(entry=>entry.work):mode==="mal"?filtered:discovered,[mode,personalRows,filtered,discovered]);
  useEffect(()=>{
    if(mode==="personal"||mode==="mal"||mode==="discover"){
      const ids=serviceWorks.map(work=>work.malId).filter((id):id is number=>typeof id==="number"&&id>0);
      let active=true;
      setStreamingByMal({});
      if(!ids.length)return;
      void catalogStreamingSites(ids).then(result=>{if(active)setStreamingByMal(result);}).catch(()=>{});
      return()=>{active=false;};
    }
  },[mode,serviceWorks]);
  const heading=scope==="year"?`Lo mejor del año · ${year||"elige un año"}`:`Lo mejor de la temporada · ${seasonLabels[season]??season} ${year}`;

  return <View className="flex-1 bg-background">
    <FlatList
      data={list}
      keyExtractor={(item:any)=>mode==="personal"?item.series.id:workKey(item as Work)}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 24 }}
      ListHeaderComponent={<View className="gap-stack pb-item">
        <Text className="text-[22px] font-extrabold">{heading}</Text>
        <Text className="text-muted-foreground">{mode==="discover"?"Explora otros títulos sin agregarlos automáticamente.":`Incluye tus series de calendario, banca y descartadas; las notas faltantes quedan al final.`}</Text>
        <View className="flex-row flex-wrap gap-stack">
          {([["mal", "Nota MAL"], ["personal", "Mi ranking"], ["discover", "Por descubrir"]] as const).map(([value, label]) =>
            <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }} onPress={() => {setPage(1);setMode(value);}} className={mode === value ? "rounded-control bg-primary px-3 py-2" : "rounded-control bg-secondary px-3 py-2"}><Text className={mode === value ? "text-primary-foreground font-bold" : "font-semibold"}>{label}</Text></Pressable>)}
        </View>
        <View className="flex-row gap-stack">
          {([["season","Temporada"],["year","Año"]] as const).map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:scope===value}} onPress={()=>{setPage(1);setScope(value);}} className={scope===value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}><Text className={scope===value?"text-primary-foreground font-bold":"font-semibold"}>{label}</Text></Pressable>)}
        </View>
        <View className="flex-row gap-stack">
          <TextInput value={year} onChangeText={v=>{setPage(1);setYear(v);}} placeholder="Año (ej. 2017)" keyboardType="number-pad" maxLength={4} accessibilityLabel="Año del ranking" className="flex-1 rounded-control bg-card p-item text-foreground" />
          {scope==="season"?<View className="flex-row flex-wrap gap-inline">
            {[["WINTER","Inv"],["SPRING","Prim"],["SUMMER","Ver"],["FALL","Oto"]].map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:season===value}} onPress={()=>{setPage(1);setSeason(value);}} className={season===value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}><Text className={season===value?"text-primary-foreground":""}>{label}</Text></Pressable>)}
          </View>:null}
        </View>
        {mode==="mal"?<Button variant="ghost" disabled={policy==="offline"||busy} onPress={()=>{force.current=true;setPage(1);setRetry(n=>n+1);}}>Actualizar notas MAL</Button>:null}
        {mode!=="personal"?<Button variant="tinted" disabled={policy==="offline"||busy||downloading} onPress={downloadSelected}>{downloading?(downloadProgress||"Descargando…"):"Descargar ranking al teléfono"}</Button>:null}
        {savedAt>0&&mode!=="personal"?<Text className="text-muted-foreground">Copia local guardada · {new Date(savedAt).toLocaleString("es-CL")}</Text>:null}
        {mode!=="personal"&&origin?<Text className="text-muted-foreground">{origin}{mode==="mal"?" · ordenado por nota MAL y cantidad de votos":""}</Text>:null}
        {busy ? <View className="flex-row gap-stack"><ActivityIndicator /><Text>Cargando ranking…</Text></View> : null}
        {error ? <View className="gap-stack"><Text className="text-destructive">{error}</Text><Button variant="tinted" disabled={policy==="offline"} onPress={() => {force.current=true;setPage(1);setRetry(n=>n+1);}}>Reintentar</Button></View> : null}
        {!busy&&!list.length&&!error?<Text className="text-muted-foreground">{mode==="discover"?"No hay coincidencias sin agregar en este filtro.":"No hay series guardadas con fecha de esta temporada/año."}</Text>:null}
      </View>}
      ListFooterComponent={mode!=="personal"&&more&&!busy&&!error?<Button variant="tinted" onPress={()=>setPage(n=>n+1)}>Cargar más</Button>:undefined}
      renderItem={({ item }: { item: any }) => {
        if(mode==="mal"){
          const w=item as Work;
          const existing=state?findCatalogWork(state,w):undefined;
          const live=w.anilistId?ctx.live[w.anilistId]:undefined;
          const savedStatus=existing&&"status" in existing?statusLabel(existing.status):existing?"Colección":"Catálogo";
          return <Pressable className="flex-row gap-item rounded-card bg-card p-item" onPress={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(w),title:w.title}})}>
            <Cover src={w.cover} title={w.title} className="h-[92px] w-[62px]"/>
            <View className="flex-1 justify-center gap-inline">
              <Text className="font-bold">{w.romaji??w.title} ›</Text>
              <Text className="text-primary font-bold">{w.score!=null?"Nota MAL: "+w.score+"/10":"Sin nota MAL"}{w.votes?" · "+w.votes.toLocaleString("es-CL")+" votos":""}</Text>
              <Text className="text-[12px] text-muted-foreground">{savedStatus}</Text>
              <StreamingMarks sites={[...(w.streamingSites??[]),...(w.malId?streamingByMal[w.malId]??[]:[])]}/>
              <StudioBadge malId={w.malId??live?.malId??existing?.malId} name={w.studios?.[0]??live?.studio??existing?.studio}/>
              <Text className="text-muted-foreground">{[w.format,w.startDate?.slice(0,4)??w.year,seasonLabels[seasonOf(w)]??seasonOf(w)].filter(Boolean).join(" · ")}</Text>
            </View>
          </Pressable>;
        }
        if(mode==="discover"){
          const w=item as Work;
          return <Pressable className="flex-row gap-item rounded-card bg-card p-item" onPress={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(w),title:w.title}})}>
            <Cover src={w.cover} title={w.title} className="h-[92px] w-[62px]"/>
            <View className="flex-1 justify-center gap-inline"><Text className="font-bold">{w.romaji??w.title} ›</Text><Text className="text-primary font-bold">{w.score!=null?"★ "+w.score+"/10 · MAL":"Sin nota MAL"}{w.votes?" · "+w.votes.toLocaleString("es-CL")+" votos":""}</Text><StreamingMarks sites={w.streamingSites??[]}/><StudioBadge malId={w.malId??(w.anilistId?ctx.live[w.anilistId]?.malId:null)} name={w.studios?.[0]??(w.anilistId?ctx.live[w.anilistId]?.studio:null)}/><Text className="text-muted-foreground">{[w.format,w.startDate?.slice(0,4),seasonLabels[seasonOf(w)]??seasonOf(w)].filter(Boolean).join(" · ")}</Text></View>
          </Pressable>;
        }
        const entry=item as RankEntry,w=entry.work,s=entry.series;
        const scoreLabel=entry.personal!=null?`Mi nota: ${entry.personal}/10`:"Sin nota personal";
        const sites=uniqueServiceSites([...(w.streamingSites??[]),s.platform]);
        return <Pressable className="flex-row gap-item rounded-card bg-card p-item" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:s.id,...(entry.partIndex!==undefined?{part:String(entry.partIndex)}:{})}})}>
          <Cover src={w.cover} title={s.title} className="h-[92px] w-[62px]"/>
          <View className="flex-1 justify-center gap-inline">
            <Text className="font-bold">{w.romaji??s.title} ›</Text>
            <Text className="text-primary font-bold">{scoreLabel}</Text>
            <Text className="text-[12px] text-muted-foreground">{entry.status}</Text>
            <StreamingMarks sites={[...sites,...(w.malId?streamingByMal[w.malId]??[]:[])]} alternative={!!(s.regionalAltUrl??s.hidiveAltUrl)}/>
            <StudioBadge malId={w.malId??(w.anilistId?ctx.live[w.anilistId]?.malId:null)??s.malId} name={w.studios?.[0]??(w.anilistId?ctx.live[w.anilistId]?.studio:null)??s.studio}/>
            <Text className="text-muted-foreground">{[w.format,w.startDate?.slice(0,4),seasonLabels[seasonOf(w)]??seasonOf(w)].filter(Boolean).join(" · ")}</Text>
          </View>
        </Pressable>;
      }}
    />
  </View>;
}
