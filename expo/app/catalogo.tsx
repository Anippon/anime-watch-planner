import { useEffect,useMemo,useRef,useState } from "react";
import { ActivityIndicator,FlatList,Linking,Pressable,TextInput,View } from "react-native";
import { useLocalSearchParams,useRouter } from "expo-router";
import { useStore } from "@/lib/app-store";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { StudioBadge } from "@/components/app/StudioBadge";
import { ServiceLink } from "@/components/app/ServiceLink";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { GENRES,findCatalogWork,workKey,type CatalogFormat,type CatalogStatus,type Provider,type Work } from "@/lib/catalog";
import { localStreamingServices } from "@/lib/territorial-licenses";
import { downloadInfo,enrichLibraryDetails,freshPage,libraryPage,libraryWorks,onlinePage,storedPage,type DetailBatchProgress,type DownloadInfo,type Query,type StoredPage } from "@/lib/local-catalog";
import { downloadOfflineCatalog,OFFLINE_SOURCE,type Progress } from "@/lib/offline-download";
import { getNetworkMode, networkReady, subscribeNetworkMode } from "@/lib/network-policy";
import { cacheDatabase } from "@/lib/cache-db";
import { normalizeCharacterText,type CharacterAnimeHit } from "@/lib/character-search";
import { searchLocalCharacters } from "@/lib/local-character-search";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";

const filters:{label:string;value:CatalogFormat}[]=[{label:"Todas",value:"ALL"},{label:"Series",value:"TV"},{label:"Películas",value:"MOVIE"},{label:"OVA",value:"OVA"},{label:"ONA",value:"ONA"},{label:"Especiales",value:"SPECIAL"}];
export default function CatalogScreen(){
  const router=useRouter(),params=useLocalSearchParams<{searchMode?:string}>(),{state,ctx}=useStore();
  const [searchMode,setSearchMode]=useState<"title"|"characters">(params.searchMode==="characters"?"characters":"title");
  const library=useMemo(()=>libraryWorks(state,ctx.live),[state,ctx.live]);
  const libraryRef=useRef(library);libraryRef.current=library;
  const [input,setInput]=useState(""),[query,setQuery]=useState("");
  const [characterHits,setCharacterHits]=useState<CharacterAnimeHit[]>([]);
  const [characterCoverage,setCharacterCoverage]=useState<{indexedWorks:number;indexedCharacters:number;available:boolean;tooManyQueries:boolean}>({indexedWorks:0,indexedCharacters:0,available:true,tooManyQueries:false});
  const [characterError,setCharacterError]=useState("");
  const [yearFilter,setYearFilter]=useState(""),[seasonFilter,setSeasonFilter]=useState("all"),[scoreFilter,setScoreFilter]=useState(""),[votesFilter,setVotesFilter]=useState(""),[genreFilter,setGenreFilter]=useState(""),[studioFilter,setStudioFilter]=useState(""),[unscored,setUnscored]=useState(false),[libraryFilter,setLibraryFilter]=useState<""|"in"|"out">(""),[platformFilter,setPlatformFilter]=useState(""),[sort,setSort]=useState<"popularity"|"followers"|"score"|"date"|"alpha">("popularity");
  const [status,setStatus]=useState<CatalogStatus>("all"),[format,setFormat]=useState<CatalogFormat>("ALL");
  const [online,setOnline]=useState(false),[download,setDownload]=useState<DownloadInfo>(),[progress,setProgress]=useState<Progress>(),[downloadError,setDownloadError]=useState("");
  const [detailsBusy,setDetailsBusy]=useState(false),[detailsProgress,setDetailsProgress]=useState<DetailBatchProgress>(),[detailsError,setDetailsError]=useState("");
  const [policy,setPolicy]=useState(getNetworkMode);
  useEffect(()=>{void networkReady().then(()=>{setPolicy(getNetworkMode());if(getNetworkMode()==="online")setOnline(true);});return subscribeNetworkMode(()=>{setPolicy(getNetworkMode());setOnline(getNetworkMode()==="online");setPage(1);});},[]);
  const [sqlite,setSqlite]=useState<boolean>();
  const [page,setPage]=useState(1),[retry,setRetry]=useState(0);
  const [rows,setRows]=useState<Work[]>(()=>libraryPage(library,{q:"",page:1,format:"ALL",status:"all"}).rows);
  const [origin,setOrigin]=useState<StoredPage["origin"]>("library"),[more,setMore]=useState(false),[provider,setProvider]=useState<Provider>();
  const providerRef=useRef<Provider|undefined>(undefined);
  const [resultAt,setResultAt]=useState(0);
  const [busy,setBusy]=useState(true),[error,setError]=useState("");
  const visibleRows=useMemo(()=>rows.filter(w=>{
    const month=w.startDate?Number(w.startDate.slice(5,7)):0;
    const season=(w.season && w.season!=="UNDEFINED"?w.season.toUpperCase():undefined) ?? (month>=1&&month<=3?"WINTER":month>=4&&month<=6?"SPRING":month>=7&&month<=9?"SUMMER":month>=10?"FALL":"");
    return (!yearFilter || String(w.year ?? w.startDate?.slice(0,4) ?? "") === yearFilter)
      && (seasonFilter==="all" || season===seasonFilter)
      && (!(Number(scoreFilter.replace(",","."))>0) || (w.source==="MyAnimeList" && (w.score ?? -1) >= Number(scoreFilter.replace(",","."))))
      && (!votesFilter || (w.votes ?? -1) >= Number(votesFilter))
      // Género y estudio: si la fuente no los entrega para una obra, no se descarta por suposición.
      && (!genreFilter || !w.genres || GENRES.find(g=>g.key===genreFilter)?.tags.some(t=>w.genres!.includes(t)) === true)
      && (!studioFilter.trim() || !w.studios || w.studios.some(x=>x.toLowerCase().includes(studioFilter.trim().toLowerCase())))
      && (!platformFilter || (w.streamingSites??[]).some(site=>site.trim().toLocaleLowerCase()===platformFilter))
      && (!unscored || !(w.score && w.score>0))
      && (!libraryFilter || (libraryFilter==="in") === library.some(l=>!!(l.malId&&l.malId===w.malId || l.anilistId&&l.anilistId===w.anilistId)));
  }),[rows,yearFilter,seasonFilter,scoreFilter,votesFilter,sort,genreFilter,studioFilter,platformFilter,unscored,libraryFilter,library]);
  const [showFilters,setShowFilters]=useState(false),[showStorage,setShowStorage]=useState(false);
  const forceRef=useRef(false);
  const importingRef=useRef(false);
  useEffect(()=>{
    let active=true;
    void cacheDatabase().then(db=>{if(active)setSqlite(!!db);});
    void downloadInfo().then(info=>{if(active)setDownload(info);});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(searchMode!=="title"){setBusy(false);setError("");return;}
    if(yearFilter&&!/^\d{4}$/.test(yearFilter)){setBusy(false);return;}
    let active=true;
    const args:Query={q:query,page,format,status,provider:page>1?providerRef.current:undefined,online:online&&policy!=="offline",year:yearFilter,season:seasonFilter,minScore:scoreFilter.replace(",","."),minVotes:votesFilter,order:sort,genre:genreFilter||undefined,studio:studioFilter.trim()||undefined,unscored:unscored||undefined,library:libraryFilter||undefined,
      libraryMal:libraryFilter?libraryRef.current.flatMap(l=>l.malId?[l.malId]:[]):undefined,libraryAni:libraryFilter?libraryRef.current.flatMap(l=>l.anilistId?[l.anilistId]:[]):undefined};
    const force=forceRef.current;forceRef.current=false;
    setBusy(true);setError("");
    const apply=(p:StoredPage)=>{
      if(!active)return;
      setResultAt(p.at);setOrigin(p.origin);setMore(p.more);providerRef.current=p.provider;setProvider(p.provider);
      setRows(old=>[...new Map([...(page===1?[]:old),...p.rows].map(w=>[workKey(w),w])).values()]);
    };
    if(page===1){
      const seed=libraryPage(libraryRef.current,args);
      apply(seed);
    }
    const timer=setTimeout(()=>{void (async()=>{
      const local=await storedPage(args);
      if(!active)return;
      if(local)apply(local);
      if(policy==="offline")return;
      if(!force&&((local?.origin==="offline"&&!online)||(local?.origin==="saved"&&freshPage(local,args))))return;
      try{apply(await onlinePage(args));}
      catch{if(active)setError("Las fuentes no respondieron. "+(local?"Se conservan los datos guardados.":"Puedes reintentar o descargar el catálogo."));}
    })().catch(()=>{if(active)setError("No fue posible consultar el catálogo.");}).finally(()=>{if(active)setBusy(false);});},250);
    return()=>{active=false;clearTimeout(timer);};
  },[searchMode,query,page,format,status,retry,online,download?.revision,yearFilter,seasonFilter,scoreFilter,votesFilter,sort,policy,genreFilter,studioFilter,unscored,libraryFilter]);
  useEffect(()=>{
    if(searchMode!=="characters")return;
    let active=true;
    setBusy(true);setCharacterError("");
    const timer=setTimeout(()=>{
      void searchLocalCharacters(input).then(result=>{
        if(!active)return;
        setCharacterHits(result.hits);
        setCharacterCoverage({indexedWorks:result.indexedWorks,indexedCharacters:result.indexedCharacters,available:result.available,tooManyQueries:result.tooManyQueries});
        if(!result.available)setCharacterError("SQLite no está disponible en esta instalación.");
      }).catch(error=>{
        if(active){setCharacterHits([]);setCharacterError(error instanceof Error?error.message:"No se pudo buscar en el índice local de personajes.");}
      }).finally(()=>{if(active)setBusy(false);});
    },180);
    return()=>{active=false;clearTimeout(timer);};
  },[searchMode,input]);
  const reset=(q:string,f:CatalogFormat)=>{setQuery(q);setFormat(f);setPage(1);providerRef.current=undefined;setRetry(n=>n+1);};
  const retryOnline=()=>{forceRef.current=true;setOnline(true);setPage(1);setRetry(n=>n+1);};
  const importCatalog=async()=>{
    if(importingRef.current)return;
    importingRef.current=true;
    setDownloadError("");
    try{const info=await downloadOfflineCatalog(setProgress);setDownload(info);setOnline(false);setPage(1);setRetry(n=>n+1);}
    catch(e){setDownloadError(e instanceof Error?e.message:"No se pudo descargar el catálogo.");}
    finally{importingRef.current=false;setProgress(undefined);}
  };
  const completeLibraryDetails=async()=>{
    if(detailsBusy||!library.length)return;
    setDetailsBusy(true);setDetailsError("");
    try{setDetailsProgress(await enrichLibraryDetails(library,setDetailsProgress,6));}
    catch(e){setDetailsError(e instanceof Error?e.message:"No se pudieron completar las fichas guardadas.");}
    finally{setDetailsBusy(false);}
  };
  // Un identificador o enlace de MAL/AniList abre la ficha exacta sin buscar por texto.
  const submit=()=>{
    const text=input.trim();
    const m=/^(?:mal|myanimelist)[\s:#-]*(\d+)$/i.exec(text)??/myanimelist\.net\/anime\/(\d+)/i.exec(text);
    const a=/^(?:al|anilist)[\s:#-]*(\d+)$/i.exec(text)??/anilist\.co\/anime\/(\d+)/i.exec(text);
    if(m||a){router.push({pathname:"/obra/[key]",params:{key:m?"mal-"+m[1]:"al-"+a![1]}});return;}
    reset(text,format);
  };
  const selectMode=(mode:"title"|"characters")=>{
    setSearchMode(mode);setInput("");setQuery("");setPage(1);setCharacterHits([]);
  };
  useEffect(()=>{
    if(params.searchMode==="characters"){
      setSearchMode("characters");setInput("");setQuery("");setPage(1);setCharacterHits([]);
    }
  },[params.searchMode]);
  const personalIdFor=(hit:CharacterAnimeHit)=>{
    const sameIds=(item:{malId?:number|null;anilistId?:number|null})=>
      !!(hit.malId&&item.malId===hit.malId||hit.anilistId&&item.anilistId===hit.anilistId);
    const series=state?.series.filter(s=>sameIds(s)||s.parts.some(sameIds)||
      (!hit.malId&&!hit.anilistId&&normalizeCharacterText(s.title)===normalizeCharacterText(hit.title)))??[];
    if(series.length===1)return series[0].id;
    const films=state?.films.filter(f=>sameIds(f)||
      (!hit.malId&&!hit.anilistId&&normalizeCharacterText(f.title)===normalizeCharacterText(hit.title)))??[];
    return films.length===1?films[0].id:undefined;
  };
  const header=<View className="gap-stack p-margin">
      <View className="flex-row gap-stack">
        <Button variant={searchMode==="title"?"default":"tinted"} onPress={()=>selectMode("title")}>Por título</Button>
        <Button variant={searchMode==="characters"?"default":"tinted"} onPress={()=>selectMode("characters")}>Por personajes</Button>
      </View>
      <TextInput className="rounded-control bg-card text-foreground p-item" accessibilityLabel={searchMode==="title"?"Buscar anime por título":"Buscar anime por personajes"}
        value={input} onChangeText={setInput} placeholder={searchMode==="title"?"Título, variante o ID (MAL 38680)":"Ej.: Tohru Honda; Kyo Sohma"}
        autoCapitalize="none" maxLength={searchMode==="characters"?300:undefined} returnKeyType="search" onSubmitEditing={()=>{if(searchMode==="title")submit();}}/>
      {searchMode==="title"?<Button onPress={()=>submit()}>Buscar en el catálogo</Button>:null}
      {searchMode==="title"?<View className="flex-row gap-stack"><Button variant="tinted" onPress={()=>setShowFilters(v=>!v)}>{showFilters?"Ocultar filtros":"Filtros · "+([yearFilter,GENRES.find(g=>g.key===genreFilter)?.label,studioFilter.trim(),platformFilter?rows.flatMap(w=>w.streamingSites??[]).find(p=>p.trim().toLocaleLowerCase()===platformFilter):""].filter(Boolean).join(" · ")||"Sin filtros")}</Button><Button variant="ghost" onPress={()=>router.push("/mejor")}>Lo mejor</Button></View>:null}
      {searchMode==="title"?<Button variant="tinted" onPress={()=>router.push("/livechart")}>Noticias de anime</Button>:null}
      {searchMode==="title"?<Button variant="ghost" onPress={()=>router.push("/coleccion")}>Mi colección de películas y especiales</Button>:null}
      {searchMode==="title"?<Button variant="tinted" disabled={detailsBusy||policy==="offline"||!library.length} onPress={()=>void completeLibraryDetails()}>{detailsBusy?"Completando fichas…":`Completar fichas anime guardadas · ${library.length}`}</Button>:null}
      {searchMode==="title"&&detailsProgress?<Text accessibilityLiveRegion="polite" className="text-muted-foreground text-xs">{detailsProgress.total===0?"Las fichas guardadas ya tienen sus datos locales.":`Lote: ${detailsProgress.processed}/${detailsProgress.total} · actualizadas ${detailsProgress.updated} · quedan ${detailsProgress.remaining}`}</Text>:null}
      {searchMode==="title"&&detailsError?<Text accessibilityRole="alert" className="text-destructive text-xs">{detailsError}</Text>:null}
      {searchMode==="title"&&detailsProgress?.error?<Text accessibilityRole="alert" className="text-destructive text-xs">No se pudo completar el lote; puedes reintentar y seguirá desde esa ficha.</Text>:null}
      {searchMode==="title"&&showFilters?<View className="gap-stack">
      <View className="flex-row flex-wrap gap-stack">
        {filters.map(f=><Pressable key={f.value} accessibilityRole="button" accessibilityState={{selected:f.value===format}} onPress={()=>reset(query,f.value)} className={f.value===format?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}>
          <Text className={f.value===format?"text-primary-foreground font-bold":"font-semibold"}>{f.label}</Text>
        </Pressable>)}
      </View>
      <View className="flex-row flex-wrap gap-stack">
        <TextInput className="min-w-[100px] flex-1 rounded-control bg-card text-foreground p-item" accessibilityLabel="Filtrar por año" value={yearFilter} onChangeText={v=>{setPage(1);setYearFilter(v);}} placeholder="Año" maxLength={4} keyboardType="number-pad" />
        <TextInput className="min-w-[100px] flex-1 rounded-control bg-card text-foreground p-item" accessibilityLabel="Nota MAL mínima" value={scoreFilter} onChangeText={v=>{setPage(1);setScoreFilter(v);}} placeholder="Nota MAL mín." keyboardType="decimal-pad" />
        <TextInput className="min-w-[110px] flex-1 rounded-control bg-card text-foreground p-item" accessibilityLabel="Votantes MAL mínimos" value={votesFilter} onChangeText={v=>{setPage(1);setVotesFilter(v);}} placeholder="Votantes mín." keyboardType="number-pad" />
      </View>
      <Text className="text-[13px] text-muted-foreground">Género</Text>
      <View className="flex-row flex-wrap gap-stack">
        {[{key:"",label:"Todos"},...GENRES].map(g=><Pressable key={g.key||"all"} accessibilityRole="button" accessibilityState={{selected:genreFilter===g.key}} onPress={()=>{setPage(1);setGenreFilter(g.key);}} className={genreFilter===g.key?"min-h-[44px] justify-center rounded-control bg-primary px-3":"min-h-[44px] justify-center rounded-control bg-secondary px-3"}><Text className={genreFilter===g.key?"text-primary-foreground font-bold":"font-semibold"}>{g.label}</Text></Pressable>)}
      </View>
      <TextInput className="rounded-control bg-card text-foreground p-item" accessibilityLabel="Filtrar por estudio" value={studioFilter} onChangeText={v=>{setPage(1);setStudioFilter(v);}} placeholder="Estudio (ej. Madhouse)" autoCapitalize="none" />
      <Text className="text-[13px] text-muted-foreground">Plataforma informada</Text>
      <Text className="text-[12px] text-muted-foreground">Según los resultados cargados; no confirma licencia ni disponibilidad en Chile.</Text>
      <View className="flex-row flex-wrap gap-stack">
        {[...new Map(rows.flatMap(w=>w.streamingSites??[]).map(site=>site.trim()).filter(Boolean).map(site=>[site.toLocaleLowerCase(),site] as const)).values()].slice(0,16).map(site=>{
          const key=site.toLocaleLowerCase(),selected=platformFilter===key;
          return <Pressable key={key} accessibilityRole="button" accessibilityState={{selected}} onPress={()=>setPlatformFilter(selected?"":key)} className={selected?"min-h-[44px] justify-center rounded-control bg-primary px-3":"min-h-[44px] justify-center rounded-control bg-secondary px-3"}><Text className={selected?"text-primary-foreground font-bold":"font-semibold"}>{site}</Text></Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityState={{selected:!platformFilter}} onPress={()=>setPlatformFilter("")} className={!platformFilter?"min-h-[44px] justify-center rounded-control bg-primary px-3":"min-h-[44px] justify-center rounded-control bg-secondary px-3"}><Text className={!platformFilter?"text-primary-foreground font-bold":"font-semibold"}>Todas</Text></Pressable>
      </View>
      <Text className="text-[13px] text-muted-foreground">Mi lista y nota</Text>
      <View className="flex-row flex-wrap gap-stack">
        {([["","Todas"],["in","En mi lista"],["out","Por descubrir"]] as const).map(([value,label])=><Pressable key={value||"all"} accessibilityRole="button" accessibilityState={{selected:libraryFilter===value}} onPress={()=>{setPage(1);setLibraryFilter(value);}} className={libraryFilter===value?"min-h-[44px] justify-center rounded-control bg-primary px-3":"min-h-[44px] justify-center rounded-control bg-secondary px-3"}><Text className={libraryFilter===value?"text-primary-foreground font-bold":"font-semibold"}>{label}</Text></Pressable>)}
        <Pressable accessibilityRole="button" accessibilityState={{selected:unscored}} onPress={()=>{setPage(1);setUnscored(v=>!v);}} className={unscored?"min-h-[44px] justify-center rounded-control bg-primary px-3":"min-h-[44px] justify-center rounded-control bg-secondary px-3"}><Text className={unscored?"text-primary-foreground font-bold":"font-semibold"}>Solo sin nota</Text></Pressable>
      </View>
      <Text className="text-[13px] text-muted-foreground">Ordenar por</Text>
      <View className="flex-row flex-wrap gap-stack">
        {([["popularity","Votantes"],["followers","Seguidores"],["score","Nota"],["date","Fecha"],["alpha","A–Z"]] as const).map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:sort===value}} onPress={()=>{setPage(1);setSort(value);}} className={sort===value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}><Text className={sort===value?"text-primary-foreground":"text-foreground"}>{label}</Text></Pressable>)}
      </View>
      <View className="flex-row flex-wrap gap-stack">
        {[["all","Todas"],["WINTER","Invierno"],["SPRING","Primavera"],["SUMMER","Verano"],["FALL","Otoño"]].map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:seasonFilter===value}} onPress={()=>{setPage(1);setSeasonFilter(value);}} className={seasonFilter===value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}><Text className={seasonFilter===value?"text-primary-foreground":"text-foreground"}>{label}</Text></Pressable>)}
      </View>

      <View className="flex-row flex-wrap gap-stack">
        {([{value:"all",label:"Histórico y actual"},{value:"airing",label:"En emisión"},{value:"upcoming",label:"Próximos"}] as const).map(f=>
          <Pressable key={f.value} accessibilityRole="button" accessibilityState={{selected:status===f.value}} className={status===f.value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}
            onPress={()=>{setStatus(f.value);setOnline(f.value!=="all");setPage(1);providerRef.current=undefined;setRetry(n=>n+1);}}><Text className={status===f.value?"text-primary-foreground":"text-foreground"}>{f.label}</Text></Pressable>)}
      </View>
      </View>:null}
      {searchMode==="title"?<Text className="text-muted-foreground text-xs">{origin==="offline"?"Datos locales · notas conocidas, sin completar toda la base":origin==="saved"?"Datos guardados":provider??"Mi biblioteca"}</Text>:null}
      {searchMode==="title"?<Button variant="ghost" onPress={()=>setShowStorage(v=>!v)}>{showStorage?"Ocultar fuentes":"Fuentes y almacenamiento"}</Button>:null}
      {searchMode==="title"&&showStorage?<View className="gap-inline">
        {sqlite?<Button variant="tinted" disabled={!!progress||policy==="offline"} onPress={()=>void importCatalog()}>{progress?(progress.stage==="checking"?"Comprobando edición…":progress.stage==="downloading"?"Descargando catálogo…":`Importando ${progress.count??0} · ${progress.percent??0}%`):download?`Actualizar catálogo local (${download.count.toLocaleString("es-CL")} obras)`:"Descargar catálogo histórico (~62 MB)"}</Button>:null}
        {sqlite===false?<Text className="text-muted-foreground text-xs">Para descargar el catálogo se necesita la compilación móvil con SQLite.</Text>:null}
        {downloadError?<Text accessibilityRole="alert" className="text-destructive">{downloadError} Puedes volver a intentar la descarga.</Text>:null}
        {download&&Number.isFinite(download.downloadedAt)?<Text className="text-muted-foreground text-xs">Última descarga del catálogo: {new Date(download.downloadedAt).toLocaleString("es-CL")}</Text>:null}
        {download?<Button variant="ghost" onPress={()=>{setOnline(v=>!v);setPage(1);setRetry(n=>n+1);}}>{online?"Usar catálogo del teléfono":"Consultar catálogo en línea"}</Button>:null}
        {origin==="offline"||download?<Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(OFFLINE_SOURCE)}><Text className="text-muted-foreground text-xs">Anime Offline Database · cedya77 / manami-project · ODbL 1.0 / DbCL 1.0</Text></Pressable>:null}
        <Text className="text-muted-foreground text-[13px]">{origin==="offline"?"Catálogo descargado · edición "+download?.revision.split("-").slice(0,2).join("-"):origin==="library"?"Mi biblioteca · resultados parciales":origin==="saved"?"Datos guardados"+(provider?" · "+provider:""):provider??"Catálogo en línea"}{busy&&rows.length?" · actualizando…":""}</Text>
        {resultAt>0?<Text className="text-muted-foreground text-xs">Datos consultados: {new Date(resultAt).toLocaleString("es-CL")}</Text>:null}
      </View>:null}
      {searchMode==="characters"?<Text className="text-muted-foreground text-[13px]">
        {characterCoverage.available
          ?`Índice local: ${characterCoverage.indexedWorks} obras y ${characterCoverage.indexedCharacters} personajes con reparto guardado. No se descargan repartos en masa.`
          :"El almacenamiento local no está disponible."}
      </Text>:null}
    </View>;
  if(searchMode==="characters")return <View className="flex-1 bg-background">
    <FlatList data={characterHits} ListHeaderComponent={header} keyExtractor={item=>item.key} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{paddingHorizontal:16,paddingBottom:20,gap:10}}
      renderItem={({item})=>{
        const personalId=personalIdFor(item);
        const key=item.malId?`mal-${item.malId}`:item.anilistId?`al-${item.anilistId}`:null;
        const canOpen=!!personalId||!!key;
        return <Pressable accessibilityRole="button" accessibilityState={{disabled:!canOpen}}
          className="gap-inline rounded-card bg-card p-item" disabled={!canOpen}
          onPress={()=>personalId?router.push({pathname:"/serie/[id]",params:{id:personalId}}):
            key&&router.push({pathname:"/obra/[key]",params:{key,title:item.title}})}>
          <Text className="font-bold text-[16px]">{item.title}{canOpen?" ›":""}</Text>
          <Text className="text-muted-foreground">Personajes: {item.characters.join(" · ")}</Text>
          <Text className="text-muted-foreground text-xs">{personalId?"Mi biblioteca":"Reparto guardado en este dispositivo"}</Text>
        </Pressable>;
      }}
      ListFooterComponent={<View className="gap-stack py-item">
        {busy?<View accessibilityLiveRegion="polite" className="flex-row items-center gap-stack"><ActivityIndicator/><Text>Buscando en repartos locales…</Text></View>
          :characterError?<Text accessibilityRole="alert" className="text-destructive">{characterError}</Text>
          :characterCoverage.tooManyQueries?<Text className="text-muted-foreground">Busca hasta ocho personajes a la vez; sepáralos con punto y coma.</Text>
          :!characterHits.length?<Text className="text-muted-foreground">{characterCoverage.indexedWorks
            ?"No hay coincidencias en los repartos locales. Prueba otro nombre, alias o separa varios personajes con punto y coma."
            :"Aún no hay repartos guardados. Abre una ficha y consulta sus personajes para que queden disponibles en esta búsqueda."}</Text>
          :null}
      </View>}
    />
  </View>;
  return <View className="flex-1 bg-background">
    <FlatList data={visibleRows} ListHeaderComponent={header} keyExtractor={workKey} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:16,paddingBottom:20,gap:10}}
      renderItem={({item:w})=>{
        const live=w.anilistId?ctx.live[w.anilistId]:undefined;
        const ids={anilistId:w.anilistId??null,malId:w.malId??live?.malId??null};
        const images=[w.cover,live?.cover,...(live?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
        const saved=state?findCatalogWork(state,w):undefined;
        const savedSites=saved?("territorialLicenseEvidence" in saved?localStreamingServices(saved.territorialLicenseEvidence,saved.platform):saved.platform!=="Otra"?[saved.platform]:[]):[];
        return <Pressable accessibilityRole="button" className="flex-row gap-stack rounded-card bg-card p-item" onPress={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(w),title:w.title}})}>
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={w.cover} title={w.title} className="h-[96px] w-[64px]"/>
          <View className="flex-1 justify-center gap-inline">
            <WorkTitle romaji={w.romaji} english={w.english??(w.source==="AniList"?w.title:null)} fallback={`${w.title} ›`} primaryClassName="font-bold text-[16px]" secondaryClassName="text-[12px] text-muted-foreground"/>
            <StudioBadge malId={ids.malId} name={w.studios?.[0]??live?.studio}/>
            <Text className="text-muted-foreground">{[w.format,w.startDate?.slice(0,4)??w.year,w.episodes&&w.episodes+" ep.",w.score!=null&&"★ "+w.score+" ("+w.source+")",w.votes!=null&&w.votes.toLocaleString("es-CL")+" votos",!(w.score&&w.score>0)&&w.popularity!=null&&"Hype inicial: "+w.popularity.toLocaleString("es-CL")+" seguidores"].filter(Boolean).join(" · ")}</Text>
            {savedSites.length?<View className="flex-row flex-wrap items-center gap-1">{savedSites.slice(0,5).map(site=><ServiceLink key={site} service={site} url="" label={site} accessibilityLabel={site} compact iconOnly disabled/>)}</View>:null}
            {w.nextAiring?<AiringCountdown {...w.nextAiring} compact/>:null}
          </View>
        </Pressable>;
      }}
      ListFooterComponent={<View className="gap-stack py-item">
        {busy?<View accessibilityLiveRegion="polite" className="flex-row items-center gap-stack"><ActivityIndicator/><Text>{rows.length?"Actualizando resultados…":"Consultando catálogo…"}</Text></View>:error?<><Text>{error}</Text><Button variant="tinted" disabled={policy==="offline"} onPress={retryOnline}>Reintentar en línea</Button></>:
        !visibleRows.length?<Text>Sin coincidencias en esta página. {more?"Puedes cargar más obras o cambiar los filtros.":"Prueba otros filtros."}</Text>:null}
        {!busy&&!error&&more?<Button variant="tinted" onPress={()=>setPage(n=>n+1)}>Cargar más obras</Button>:null}
      </View>}
    />
  </View>;
}


