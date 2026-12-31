import { AgentWorkPanel } from "@/components/app/AgentPanel";
import { useEffect,useMemo,useState } from "react";
import { Linking,Pressable,ScrollView,View } from "react-native";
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
import { DAY_NAMES, openUrl } from "@/lib/schedule";
import { uniqueServiceSites, serviceBrand } from "@/lib/service-brand";
import { useStore } from "@/lib/app-store";
import { Cover } from "@/components/app/parts";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";
import { AnimeProfile } from "@/components/app/AnimeProfile";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { savedTracks } from "@/lib/sources";
import { copyText } from "@/lib/clipboard";
import { isHidiveOnlyForLatam, localStreamingServices } from "@/lib/territorial-licenses";

export default function WorkScreen(){
  const params=useLocalSearchParams<{key:string;title?:string;relation?:string;from?:string}>(),router=useRouter(),insets=useSafeAreaInsets();
  const ids=useMemo(()=>fromWorkKey(params.key??""),[params.key]),{state,update,ctx,today,loadTracks,rate}=useStore();
  const toast=useToast();
  const [work,setWork]=useState<Work>(),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
  const [relations,setRelations]=useState<WorkRelation[]>([]),[relState,setRelState]=useState<"idle"|"loading"|"ready"|"error">("idle");
  const [musicBusy,setMusicBusy]=useState(false),[musicError,setMusicError]=useState(false);
  const [lastAiringCheck,setLastAiringCheck]=useState<number>();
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
  const existingLocalSites=existing && "territorialLicenseEvidence" in existing?localStreamingServices(existing.territorialLicenseEvidence,existing.platform):[];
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
  const addToCalendar=()=>{
    if(!state||!workForAdd)return;
    const added=addCatalogWork(state,workForAdd);
    const id=workKey(work);
    const mine=added.series.find(x=>x.id===id);
    if(!mine)return;
    if(mine.status==="descartado"){update(st=>addCatalogWork(st,workForAdd));toast.show({message:"Guardada en descartadas: solo HIDIVE, sin proveedor oficial LATAM."});return;}
    const placed=place(added,mine,today,ctx);
    update(st=>{const next=addCatalogWork(st,workForAdd);return {...next,series:next.series.map(x=>x.id===id?place(next,x,today,ctx):x)};});
    toast.show({message:placed.status==="plan"?`En calendario: ${placed.days.map(d=>DAY_NAMES[d]).join(", ")}`:"No hay cupo libre: quedó en la banca",action:{label:"Deshacer",onPress:()=>update(st=>({...st,series:st.series.filter(x=>x.id!==id)}))}});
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
        {!isFilm?<Button onPress={addToCalendar}>Añadir al calendario</Button>:null}
        <Button variant={isFilm?"default":"tinted"} onPress={()=>workForAdd&&update(st=>addCatalogWork(st,workForAdd))}>{isFilm?"Añadir a la rotación de viernes":"Añadir a la banca"}</Button>
      </View>:null}
    {state ? <RatingPanel state={state} target="series" id={workKey(work)} onRate={(category, score) => rate("series", workKey(work), score, category)} /> : null}
    {editorialSynopsis(work.malId)||work.synopsis?<View className="gap-inline">
      <Text className="font-bold">Sinopsis</Text>
      <TranslatedText text={work.synopsis} spanish={editorialSynopsis(work.malId)} source={work.source} names={[work.title, work.romaji ?? "", ...(work.aliases ?? [])]} />
    </View>:null}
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


