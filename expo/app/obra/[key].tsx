import { AgentWorkPanel } from "@/components/app/AgentPanel";
import { useEffect,useMemo,useState } from "react";
import { Linking,Modal,Pressable,ScrollView,TextInput,View } from "react-native";
import { TranslatedText } from "@/components/app/TranslatedText";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { ArtworkGallery } from "@/components/app/ArtworkGallery";
import { WorkTitle } from "@/components/app/WorkTitle";
import { ServiceLink } from "@/components/app/ServiceLink";
import { StudioBadge } from "@/components/app/StudioBadge";
import { useWorkArtwork } from "@/components/app/useWorkArtwork";
import { RatingPanel } from "@/components/app/RatingPanel";
import { useLocalSearchParams,useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { catalogWork, cachedAiringWork, catalogRelations, crossIds, fromWorkKey, workKey, editorialSynopsis, relationLabel, findCatalogWork, addCatalogWork, type Work, type WorkRelation } from "@/lib/catalog";
import { savedWork,rememberWorks } from "@/lib/local-catalog";
import { officialAnime } from "@/lib/mal-source";
import { blankSeries, place } from "@/lib/season";
import { useToast } from "@/components/ui/Toast";
import { addDays, DAY_NAMES, openUrl, weekday } from "@/lib/schedule";
import { uniqueServiceSites, serviceBrand } from "@/lib/service-brand";
import { useStore } from "@/lib/app-store";
import { Cover } from "@/components/app/parts";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";
import { AnimeProfile } from "@/components/app/AnimeProfile";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { savedTracks } from "@/lib/sources";
import { copyText } from "@/lib/clipboard";
import { applyKnownTerritorialLicenses, isHidiveOnlyForLatam, localStreamingServices } from "@/lib/territorial-licenses";
import type { Series } from "@/lib/types";

function validCalendarDate(value:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [year,month,day]=value.split("-").map(Number);
  const date=new Date(Date.UTC(year!,month!-1,day!));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month!-1&&date.getUTCDate()===day;
}
function finishedWatchEnd(series:Series):string|null{
  if(!series.premiere||!series.totalEpisodes||!series.days.length)return null;
  let date=series.premiere,episodes=0;
  while(episodes<series.totalEpisodes&&episodes<3000){
    if(series.days.includes(weekday(date)))episodes++;
    if(episodes<series.totalEpisodes)date=addDays(date,1);
  }
  return episodes===series.totalEpisodes?date:null;
}
function nextWeekday(date:string){
  let next=addDays(date,1);
  while(weekday(next)>4)next=addDays(next,1);
  return next;
}

export default function WorkScreen(){
  const params=useLocalSearchParams<{key:string;title?:string;relation?:string;from?:string}>(),router=useRouter(),insets=useSafeAreaInsets();
  const ids=useMemo(()=>fromWorkKey(params.key??""),[params.key]),{state,update,ctx,today,loadTracks,rate}=useStore();
  const toast=useToast();
  const [work,setWork]=useState<Work>(),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
  const [relations,setRelations]=useState<WorkRelation[]>([]),[relState,setRelState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [musicBusy,setMusicBusy]=useState(false),[musicError,setMusicError]=useState(false);
  const [lastAiringCheck,setLastAiringCheck]=useState<number>();
  const [startDateDraft,setStartDateDraft]=useState(today),[dateDialog,setDateDialog]=useState(false),[adding,setAdding]=useState(false);
  // Imágenes de la ficha oficial de MyAnimeList (portadas y key visuals de esa misma obra y temporada).
  const [pictures,setPictures]=useState<{id:number;urls:string[]}|null>(null);
  const malForPictures=work?.malId;
  useEffect(()=>{let on=true;setPictures(null);if(malForPictures)void officialAnime(malForPictures).then(o=>{if(on)setPictures({id:malForPictures,urls:o?.pictures??[]});}).catch(()=>{if(on)setPictures({id:malForPictures,urls:[]});});return()=>{on=false;};},[malForPictures]);
  const [previewUrl,setPreviewUrl]=useState<string|null>(null);
  const artworkIds={anilistId:work?.anilistId??null,malId:work?.malId??null};
  const currentPictures=pictures&&pictures.id===malForPictures?pictures.urls:[];
  const artworkCandidates=[work?.cover,...currentPictures].map(url=>artworkCandidate(url,artworkIds)).filter((image):image is ArtworkCandidate=>!!image);
  const artwork=useWorkArtwork(artworkIds,artworkCandidates);
  const picture=previewUrl&&artwork.images.some(image=>image.url===previewUrl)?previewUrl:artwork.selectedUrl;
  useEffect(()=>setPreviewUrl(null),[params.key]);
  useEffect(()=>{
    let active=true;
    setWork(undefined);setError("");setRelations([]);setRelState("idle");setLastAiringCheck(undefined);
    if(!ids){setError("Identificador inválido.");return;}
    // Paint locally known work immediately; external sources enrich it independently.
    void (async()=>{
      const cached=await savedWork(params.key??"");
      if(!active)return;
      if(cached)setWork(cached);
      return catalogWork(cached??ids,attempt>0);
    })().then(w=>{
      if(!w)return;
      if(!active)return;
      setWork(prev=>({...w,anilistId:w.anilistId??prev?.anilistId??null,cover:w.cover??prev?.cover??null,synopsis:w.synopsis??prev?.synopsis,year:w.year??prev?.year}));
      void rememberWorks([w]);
      // IDs are never inferred from titles. AniList gives the timestamp for the exact MAL ID.
      void crossIds(w).then(x=>{
        if(active)setWork(prev=>prev?{...prev,malId:prev.malId??x.myanimelist??null,anilistId:prev.anilistId??x.anilist??null}:prev);
      }).catch(()=>{});
      if(w.status!=="FINISHED")void cachedAiringWork(w,attempt>0).then(a=>{
        if(active){setWork(prev=>prev?{...prev,anilistId:a.anilistId,malId:prev.malId??a.malId,nextAiring:a.nextAiring,streamingSites:prev.streamingSites?.length?prev.streamingSites:(a.streamingSites??[])}:prev);setLastAiringCheck(Date.now());}
      }).catch(()=>{});
    }).catch(()=>{if(active)setError("No se pudo actualizar la ficha. Los datos guardados siguen disponibles.");});
    return()=>{active=false;};
  },[ids,attempt]);
  const rel=async()=>{
    if(!work||relState==="loading")return;
    setRelState("loading");
    try{setRelations(await catalogRelations(work));setRelState("ready");}catch{setRelState("error");}
  };
  const music=async()=>{
    if(!work||musicBusy)return;
    setMusicBusy(true);setMusicError(false);
    try{await loadTracks(work.malId,work.anilistId);}catch{setMusicError(true);}finally{setMusicBusy(false);}
  };
  const series=useMemo(()=>work?{...blankSeries(work.title,work.status==="FINISHED"?"finalizado":"simulcast"),id:workKey(work),anilistId:work.anilistId,malId:work.malId,cover:work.cover,totalEpisodes:work.episodes}:undefined,[work]);
  const musicInfo=work?ctx.mal[work.malId??-(work.anilistId??0)]:undefined;
  const songs=savedTracks(musicInfo);
  const liveWork=work?.anilistId?ctx.live[work.anilistId]:undefined;
  const existing=state&&work?findCatalogWork(state,work):undefined;
  const previewLicenses=series?applyKnownTerritorialLicenses(series):undefined;
  const existingLocalSites=existing && "territorialLicenseEvidence" in existing?localStreamingServices(existing.territorialLicenseEvidence,existing.platform):localStreamingServices(previewLicenses?.territorialLicenseEvidence,previewLicenses?.platform);
  const rawStreamingSites=work?[...new Set([...(work.streamingSites??[]),...(liveWork?.links??[]).map(link=>link.site)])]:[];
  const workForAdd=work?{...work,streamingSites:existingLocalSites.length?existingLocalSites:(isHidiveOnlyForLatam(rawStreamingSites)?["HIDIVE"]:[])}:undefined;
  const streamingSites=existingLocalSites;
  const smallStreamingSites=streamingSites.filter(site=>!!serviceBrand(site,"").logo);
  if(!work||!series)return <View className="flex-1 justify-center gap-stack bg-background p-margin">
    <Text className="font-bold">{params.title??"Ficha de anime"}</Text>
    <Text>{error||"Consultando ficha…"}</Text>
    {error?<Button onPress={()=>setAttempt(n=>n+1)}>Reintentar</Button>:null}
  </View>;
  const isFilm=["MOVIE","OVA","ONA","SPECIAL","TV_SPECIAL"].includes(work.format??"");
  const hidiveOnly=!isFilm&&isHidiveOnlyForLatam(rawStreamingSites);
  // Agrega la obra y le busca días según los cupos; si no hay cupo libre queda en la banca. Siempre se puede deshacer.
  const addToCalendar=async(startAt=today)=>{
    if(!state||!workForAdd)return;
    setAdding(true);
    let next=addCatalogWork(state,workForAdd,{startAt});
    const id=workKey(work);
    const mine=next.series.find(x=>x.id===id);
    if(!mine){setAdding(false);return;}
    if(mine.status==="descartado"){update(()=>next);setAdding(false);toast.show({message:"Guardada en descartadas: solo HIDIVE, sin proveedor oficial LATAM."});return;}
    const placed=place(next,{...mine,premiere:mine.kind==="finalizado"?startAt:mine.premiere},today,ctx);
    next={...next,series:next.series.map(x=>x.id===id?placed:x)};
    let autoAdded=0,relationsFailed=false;
    const addedIds=[id];
    // Follow exact AniList sequel edges. Side-story video works attach to the latest season
    // and use their own release date in the Friday rotation.
    const visited=new Set([id]);
    const queue:[Work,string][]=[[work,id]];
    while(queue.length&&visited.size<24){
      const [parent,parentId]=queue.shift()!;
      let edges:WorkRelation[];
      try{edges=await catalogRelations(parent);}catch{relationsFailed=true;break;}
      for(const edge of edges){
        const relation=edge.relation.toUpperCase(),candidateId=workKey(edge.work);
        const film=["MOVIE","OVA","ONA","SPECIAL","TV_SPECIAL"].includes(edge.work.format??"");
        const sequel=relation==="SEQUEL"&&!film;
        const attachedVideo=["SEQUEL","SIDE_STORY"].includes(relation)&&film&&!!edge.work.startDate;
        if(!candidateId||visited.has(candidateId)||(!sequel&&!attachedVideo))continue;
        visited.add(candidateId);
        const parentSeries=next.series.find(x=>x.id===parentId);
        const parentEnd=parentSeries?.kind==="finalizado"?finishedWatchEnd(parentSeries):null;
        const childStart=parentEnd?nextWeekday(parentEnd):undefined;
        const alreadySaved=findCatalogWork(next,edge.work);
        if(alreadySaved){
          if(film){
            next={...next,films:next.films.map(item=>item.id===alreadySaved.id&&item.afterId==null?{...item,afterId:parentId}:item)};
          }else if("kind" in alreadySaved){
            let linked={...alreadySaved,relatedTo:alreadySaved.relatedTo??parentId,premiere:alreadySaved.kind==="finalizado"&&!alreadySaved.premiere?childStart??alreadySaved.premiere:alreadySaved.premiere};
            if(linked.premiere)linked=place(next,linked,today,ctx);
            next={...next,series:next.series.map(item=>item.id===linked.id?linked:item)};
            if(sequel)queue.push([edge.work,alreadySaved.id]);
          }
          continue;
        }
        const beforeCount=next.series.length+next.films.length;
        next=addCatalogWork(next,edge.work,film?{afterId:parentId}:{relatedTo:parentId,startAt:childStart});
        if(next.series.length+next.films.length===beforeCount)continue;
        autoAdded++;
        addedIds.push(candidateId);
        if(sequel){
          const child=next.series.find(x=>x.id===candidateId);
          if(child){
            if(child.premiere){const childPlaced=place(next,child,today,ctx);next={...next,series:next.series.map(x=>x.id===candidateId?childPlaced:x)};}
            queue.push([edge.work,candidateId]);
          }
        }
      }
    }
    update(()=>next);
    setAdding(false);
    const tail=relationsFailed?" No se pudieron consultar todas las relaciones; puedes reintentar desde Obras relacionadas.":autoAdded?` Se vincularon ${autoAdded} obras relacionadas.`:"";
    toast.show({message:(placed.status==="plan"?`En calendario desde ${startAt}: ${placed.days.map(d=>DAY_NAMES[d]).join(", ")}`:"No hay cupo libre: quedó en la banca")+tail,action:{label:"Deshacer",onPress:()=>update(st=>({...st,series:st.series.filter(x=>!addedIds.includes(x.id)),films:st.films.filter(x=>!addedIds.includes(x.id))}))}});
  };
  // A downloaded snapshot is not proof of an upcoming movie's exact release day.
  const needsRelease=isFilm&&work.status!=="FINISHED"&&!work.startDate;
  return <ScrollView className="flex-1 bg-background" contentContainerStyle={{padding:16,paddingBottom:insets.bottom+24,gap:16}}>
    <View className="flex-row gap-item">
      <Cover expandable src={picture} title={work.title} className="h-[150px] w-[104px]"/>
      <View className="flex-1 gap-inline">
        <WorkTitle romaji={work.romaji} english={work.english} fallback={work.title} primaryClassName="text-[22px] font-extrabold" secondaryClassName="text-[13px] text-muted-foreground"/>
        <Text className="text-muted-foreground">{[work.format,work.startDate??work.year,work.episodes&&work.episodes+" episodios"].filter(Boolean).join(" · ")}</Text>
        <StudioBadge malId={work.malId??liveWork?.malId} name={work.studios?.[0]??liveWork?.studio}/>
        {smallStreamingSites.length?<View className="flex-row flex-wrap items-center gap-1">{smallStreamingSites.slice(0,5).map(site=><ServiceLink key={site} service={site} url="" label={site} accessibilityLabel={site} compact iconOnly disabled/>)}</View>:null}
        <Text className="text-muted-foreground">{work.status==="FINISHED"?"Finalizado":work.status==="RELEASING"?"En emisión":work.status==="NOT_YET_RELEASED"?"Próximamente":"Estado por confirmar"}</Text>
      </View>
    </View>
    {params.relation&&params.from?<View className="rounded-control bg-secondary p-item">
      <Text className="font-semibold">{relationLabel(params.relation)} de «{params.from}»</Text>
      <Text className="text-[13px] text-muted-foreground">Solo consulta: esta ficha no cambia tu calendario. Si quieres, añádela después con los botones de abajo.</Text>
    </View>:null}
    {error?<View className="gap-stack"><Text className="text-muted-foreground">{error}</Text><Button variant="tinted" onPress={()=>setAttempt(n=>n+1)}>Reintentar</Button></View>:null}
    {work.nextAiring?<AiringCountdown {...work.nextAiring}/>:work.status!=="FINISHED"?<Text className="text-muted-foreground">Próxima emisión sin horario confirmado.</Text>:null}
    {streamingSites.length?<View className="gap-inline"><Text className="font-semibold">Ver o buscar en</Text><View className="flex-row flex-wrap gap-stack">{streamingSites.map(site=>{const direct=liveWork?.links.find(link=>link.site.trim().toLocaleLowerCase()===site.trim().toLocaleLowerCase());const url=direct?.url??openUrl(site,work.title);return <ServiceLink key={site} service={site} url={url} label={direct?"Abrir en "+site:"Buscar en "+site} accessibilityLabel={(direct?"Abrir":"Buscar")+" "+work.title+" en "+site}/>})}</View></View>:null}
    <ArtworkGallery
      images={artwork.images}
      title={work.romaji||work.english||work.title}
      selectedUrl={picture}
      favoriteUrl={artwork.favoriteUrl}
      rotateDaily={artwork.rotateDaily}
      onSelect={setPreviewUrl}
      onToggleFavorite={()=>{if(picture)void artwork.setFavorite(artwork.favoriteUrl===picture?null:picture);}}
      onToggleRotation={()=>{setPreviewUrl(null);void artwork.setRotateDaily(!artwork.rotateDaily);}}
    />
    {work.status!=="FINISHED"?<Button variant="tinted" onPress={()=>setAttempt(n=>n+1)}>{lastAiringCheck?"Actualizar ficha y emisión":"Consultar de nuevo la emisión"}</Button>:null}
    {existing?<Button onPress={()=>router.push({pathname:"/serie/[id]",params:{id:existing.id}})}>Abrir mi ficha</Button>:
      state?needsRelease?<Text className="text-muted-foreground">Confirma la fecha de estreno antes de añadir esta obra a los viernes.</Text>:hidiveOnly?<View className="gap-stack rounded-control bg-secondary p-item">
        <Text className="font-semibold">Solo aparece en HIDIVE; no se agregará al calendario ni a la banca porque no hay un proveedor oficial LATAM identificado.</Text>
        <Button variant="tinted" onPress={()=>workForAdd&&update(st=>addCatalogWork(st,workForAdd))}>Guardar en descartadas</Button>
      </View>:<View className="gap-stack">
        {!isFilm?<Button disabled={adding} onPress={()=>{if(work.status==="FINISHED"){setStartDateDraft(today);setDateDialog(true);}else void addToCalendar(today);}}>{adding?"Añadiendo…":"Añadir al calendario"}</Button>:null}
        <Button variant={isFilm?"default":"tinted"} onPress={()=>workForAdd&&update(st=>addCatalogWork(st,workForAdd))}>{isFilm?"Añadir a la rotación de viernes":"Añadir a la banca"}</Button>
      </View>:null}
    {state ? <RatingPanel state={state} target="series" id={workKey(work)} onRate={(category, score) => rate("series", workKey(work), score, category)} /> : null}
    {editorialSynopsis(work.malId)||work.synopsis?<View className="gap-inline">
      <Text className="font-bold">Sinopsis</Text>
      <TranslatedText text={work.synopsis} spanish={editorialSynopsis(work.malId)} source={work.source} names={[work.title, work.romaji ?? "", ...(work.aliases ?? [])]} />
    </View>:null}
    <Modal visible={dateDialog} transparent animationType="fade" onRequestClose={()=>setDateDialog(false)}>
      <View className="flex-1 justify-center bg-black/60 p-margin">
        <View className="gap-stack rounded-control bg-card p-item">
          <Text className="text-[18px] font-bold">¿Cuándo quieres empezar?</Text>
          <Text className="text-muted-foreground">La serie finalizada comenzará en esta fecha y seguirá los días que queden disponibles de lunes a viernes.</Text>
          <TextInput accessibilityLabel="Fecha de inicio" value={startDateDraft} onChangeText={setStartDateDraft} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" className="rounded-control bg-secondary px-4 py-3 text-foreground"/>
          <View className="flex-row gap-inline">
            <Button variant="tinted" onPress={()=>setStartDateDraft(today)}>Hoy</Button>
            <Button variant="tinted" onPress={()=>setStartDateDraft(addDays(today,(7-weekday(today))%7||7))}>Próximo lunes</Button>
          </View>
          {!validCalendarDate(startDateDraft)?<Text className="text-[13px] text-destructive">Escribe una fecha válida como 2027-01-04.</Text>:null}
          <View className="flex-row gap-inline">
            <Button variant="tinted" onPress={()=>setDateDialog(false)}>Cancelar</Button>
            <View className="flex-1"><Button disabled={!validCalendarDate(startDateDraft)||adding} onPress={()=>{setDateDialog(false);void addToCalendar(startDateDraft);}}>Agregar desde esa fecha</Button></View>
          </View>
        </View>
      </View>
    </Modal>
    <View className="gap-stack rounded-control bg-card p-item">
      <Text className="font-bold">Obras relacionadas</Text>
      <Button variant="tinted" onPress={()=>void rel()}>{relState==="loading"?"Consultando…":relState==="error"?"Reintentar":"Consultar relaciones"}</Button>
      {relState==="ready"&&!relations.length?<Text>Sin relaciones registradas en la fuente.</Text>:null}
      {relations.map(r=><Pressable key={workKey(r.work)+"|"+r.relation} className="rounded-control bg-secondary p-item" onPress={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(r.work),title:r.work.title,relation:r.relation,from:work.romaji??work.title}})}>
        <WorkTitle romaji={r.work.romaji} english={r.work.english} fallback={`${r.work.title} ›`} primaryClassName="font-semibold" secondaryClassName="text-[12px] text-muted-foreground"/><Text className="text-muted-foreground">{relationLabel(r.relation)}</Text>
      </Pressable>)}
    </View>
    <AgentWorkPanel key={`${workKey(work)}:${work.malId??0}:${work.anilistId??0}`} work={{title:work.title,adaptation:[work.romaji??work.title,work.format,work.startDate??work.year].filter(Boolean).join(" · "),ids:{mal:work.malId??undefined,anilist:work.anilistId??undefined},synopsis:work.synopsis??undefined,evidence:[{source:String(work.source??"Catálogo local"),text:[work.title,work.format,work.startDate??work.year,work.status,work.episodes?`${work.episodes} episodios`:"",work.synopsis].filter(Boolean).join(" · ")},{source:"Canciones guardadas de la ficha",text:songs.map(t=>`${t.kind}: ${t.title} — ${t.artist}`).join("; ")}]}} />
    <AnimeProfile key={workKey(work)} s={series} hasSynopsis={!!(editorialSynopsis(work.malId)||work.synopsis)}/>
    <View className="gap-stack">
      <Text className="font-bold">Opening / ending</Text>
      <Button variant="tinted" onPress={()=>void music()}>{musicBusy?"Consultando…":musicInfo?"Actualizar canciones":"Consultar canciones"}</Button>
      {musicError||musicInfo?.failed?.length?<Text>Una fuente no respondió. Se muestran los datos disponibles; puedes reintentar.</Text>:null}
      {!musicBusy&&musicInfo&&!songs.length?<Text>Sin canciones registradas en las fuentes consultadas.</Text>:null}
      {songs.map((t,i)=>{
        const original=t.original?.trim(),artistOriginal=t.artistOriginal?.trim();
        const distinct=(a?:string|null,b?:string|null)=>!!a&&!!b&&a.normalize("NFKC").toLocaleLowerCase()!==b.normalize("NFKC").toLocaleLowerCase();
        const direct=(label:"TV"|"Full",url?:string|null)=>url&&/^https:\/\//i.test(url)?<Pressable key={label} accessibilityRole="link" accessibilityLabel={"Abrir "+label+": "+t.title} onPress={()=>void Linking.openURL(url).catch(()=>toast.show({message:"No se pudo abrir el enlace directo."}))} className="rounded-full bg-secondary px-3 py-2"><Text className="text-[12px] font-bold text-primary">{label}</Text></Pressable>:null;
        return <View key={i} className="rounded-control bg-card p-item gap-inline">
          <View className="flex-row flex-wrap items-center gap-inline">
            <Text className="font-bold">{t.kind} · {t.title}{t.artist?" — "+t.artist:""}</Text>
            {direct("TV",t.tvUrl)}{direct("Full",t.fullUrl)}
          </View>
          {(distinct(original,t.title)||distinct(artistOriginal,t.artist))?<Pressable accessibilityRole="button" accessibilityLabel={"Copiar referencia japonesa de "+t.title} onPress={()=>void copyText([original&&distinct(original,t.title)?original:null,artistOriginal&&distinct(artistOriginal,t.artist)?artistOriginal:null].filter(Boolean).join(" — "))} className="min-h-[30px] flex-row items-center gap-stack">
            <Text className="flex-1 text-[12px] leading-4 text-muted-foreground">[jpn] {[original&&distinct(original,t.title)?original:null,artistOriginal&&distinct(artistOriginal,t.artist)?artistOriginal:null].filter(Boolean).join(" — ")}</Text>
            <Text className="text-[12px] font-semibold text-primary">Copiar</Text>
          </Pressable>:null}
        </View>;
      })}
    </View>
  </ScrollView>;
}


