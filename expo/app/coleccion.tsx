import { useEffect,useMemo,useState } from "react";
import { FlatList,Image,Modal,Pressable,TextInput,View } from "react-native";
import { useLocalSearchParams,useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { CinemarkMark } from "@/components/app/CinemarkMark";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { StudioBadge } from "@/components/app/StudioBadge";
import { artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { useStore } from "@/lib/app-store";
import { FILM_LABEL,linkedFridays,shortDate } from "@/lib/schedule";
import { searchMovies, type MovieHit } from "@/lib/sources";
import type { Film,FilmType } from "@/lib/types";

const FILM_FILTERS:FilmType[]=["anime","special","ova","ona","live"];
const validDate=(value:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [year,month,day]=value.split("-").map(Number),date=new Date(Date.UTC(year!,month!-1,day!));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month!-1&&date.getUTCDate()===day;
};

export default function Collection(){
  const router=useRouter(),params=useLocalSearchParams<{addManual?:string;filmType?:FilmType}>(),{state,ctx,today,update}=useStore(),toast=useToast();
  const [filter,setFilter]=useState<FilmType|"all">("all");
  const [manualOpen,setManualOpen]=useState(false),[manualTitle,setManualTitle]=useState(""),[manualType,setManualType]=useState<FilmType>("anime"),[manualRelease,setManualRelease]=useState(""),[cinemarkIquique,setCinemarkIquique]=useState(false);
  const [movieQuery,setMovieQuery]=useState(""),[movieHits,setMovieHits]=useState<MovieHit[]|null>(null),[movieBusy,setMovieBusy]=useState(false),[movieError,setMovieError]=useState("");
  const searchLiveMovies=async()=>{
    const query=movieQuery.trim();
    if(query.length<2)return;
    setMovieBusy(true);setMovieError("");setMovieHits(null);
    try{setMovieHits(await searchMovies(query));}
    catch(error){setMovieError(error instanceof Error?error.message:"No se pudo consultar el catálogo de películas.");}
    finally{setMovieBusy(false);}
  };
  const addLiveMovie=(hit:MovieHit)=>{
    if(!state)return;
    const id="mv-"+hit.id;
    if(state.films.some(f=>f.id===id)){toast.show({message:"Esa película ya está en tu colección."});return;}
    const film:Film={id,title:hit.title,type:"live",studio:hit.genre,director:hit.director||"Por confirmar",notes:hit.summary.slice(0,400),platform:"Otra",cover:hit.cover,releaseDate:hit.releaseDate,url:null,watched:false,date:null,cinemarkIquique};
    update(current=>({...current,films:[...current.films,film]}));
    setManualOpen(false);toast.show({message:"Película live action agregada a tu colección."});
  };
  const removeFilm=(film:Film)=>{
    const index=state?.films.findIndex(item=>item.id===film.id)??-1;
    update(current=>({...current,films:current.films.filter(item=>item.id!==film.id)}));
    toast.show({message:"Eliminada de la colección.",action:{label:"Deshacer",onPress:()=>update(current=>{
      if(current.films.some(item=>item.id===film.id))return current;
      const films=[...current.films];
      films.splice(Math.min(Math.max(index,0),films.length),0,film);
      return {...current,films};
    })}});
  };
  const rows=state?.films.filter(f=>filter==="all"||f.type===filter)??[];
  useEffect(()=>{
    if(params.addManual!=="1")return;
    const requested=params.filmType;
    if(requested&&FILM_FILTERS.includes(requested))setManualType(requested);
    setManualTitle("");setManualRelease("");setMovieQuery("");setMovieHits(null);setMovieError("");setCinemarkIquique(false);setManualOpen(true);
  },[params.addManual,params.filmType]);
  const dates=useMemo(()=>state?linkedFridays(state,ctx,today):new Map<string,string>(),[state,ctx,today]);
  return <View className="flex-1 bg-background">
    <View className="p-margin gap-stack">
      <Text className="font-bold">Películas, OVA, ONA y especiales</Text>
      <View className="flex-row flex-wrap gap-stack">
        {(["all",...FILM_FILTERS] as const).map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:t===filter}} onPress={()=>setFilter(t)} className={t===filter?"rounded-control bg-primary p-item":"rounded-control bg-card p-item"}><Text className={t===filter?"text-primary-foreground":"text-foreground"}>{t==="all"?"Todas":FILM_LABEL[t]}</Text></Pressable>)}
      </View>
      <View className="flex-row flex-wrap gap-stack">
        <Button onPress={()=>{setManualTitle("");setManualRelease("");setManualType("anime");setMovieQuery("");setMovieHits(null);setMovieError("");setCinemarkIquique(false);setManualOpen(true);}}>Agregar película, OVA u obra manual</Button>
        <Button variant="tinted" onPress={()=>router.navigate("/catalogo")}>Buscar obras para mi colección</Button>
        <Button variant="ghost" onPress={()=>router.push({pathname:"/catalogo",params:{searchMode:"characters"}})}>Buscar por personajes</Button>
      </View>
    </View>
    <FlatList data={rows} keyExtractor={f=>f.id} contentContainerStyle={{padding:16,gap:8,paddingBottom:24}}
      ListEmptyComponent={<Text className="text-muted-foreground">No hay obras de este tipo en tu colección.</Text>}
      renderItem={({item:f})=>{
        const live=f.anilistId?ctx.live[f.anilistId]:undefined;
        const ids={anilistId:f.anilistId??null,malId:f.malId??live?.malId??null};
        const images=[live?.cover,...(live?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
        return <View className="flex-row gap-item bg-card rounded-card p-item">
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={f.cover} title={f.title} className="w-[60px] h-[88px]"/>
          <View className="flex-1 justify-center gap-inline">
            <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:f.id}})}><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={f.title+" ›"} primaryClassName="font-bold" secondaryClassName="text-[12px] text-muted-foreground"/></Pressable>
            {f.cinemarkIquique?<CinemarkMark compact/>:null}<StudioBadge malId={ids.malId} name={live?.studio??f.studio}/><Text>{FILM_LABEL[f.type]} · {f.watched?"Visto":"Pendiente"}</Text>{dates.has(f.id)?<Text className="text-primary">Previsto: {shortDate(dates.get(f.id)!)}</Text>:f.date?<Text className="text-muted-foreground">{shortDate(f.date)}</Text>:null}
            <Pressable accessibilityRole="button" accessibilityLabel={"Eliminar "+f.title+" de la colección"} onPress={()=>removeFilm(f)} className="self-start rounded-control px-2 py-1"><Text className="text-[13px] font-semibold text-destructive">Eliminar de la colección</Text></Pressable>
          </View>
        </View>;
      }}/>
    <Modal visible={manualOpen} transparent animationType="fade" onRequestClose={()=>setManualOpen(false)}>
      <View className="flex-1 justify-center bg-black/60 p-margin">
        <View className="gap-stack rounded-control bg-card p-item">
          <Text className="text-[18px] font-bold">Agregar a películas y especiales</Text>
          <Text className="text-muted-foreground">Solo películas anime, especiales, OVA, ONA o películas live action. No admite series.</Text>
          <TextInput accessibilityLabel="Título de la obra" value={manualTitle} onChangeText={setManualTitle} placeholder="Título" className="rounded-control bg-secondary px-4 py-3 text-foreground"/>
          <Text className="text-[13px] font-semibold">Tipo de obra</Text>
          <View className="flex-row flex-wrap gap-stack">
            {FILM_FILTERS.map(type=><Pressable key={type} accessibilityRole="button" accessibilityState={{selected:manualType===type}} onPress={()=>setManualType(type)} className={manualType===type?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}><Text className={manualType===type?"text-primary-foreground font-bold":"font-semibold"}>{FILM_LABEL[type]}</Text></Pressable>)}
          </View>
          {manualType==="live"?<View className="gap-inline rounded-control bg-secondary p-item">
            <Text className="font-semibold">Buscar película en el catálogo</Text>
            <View className="flex-row items-center gap-inline">
              <TextInput accessibilityLabel="Buscar película live action" value={movieQuery} onChangeText={setMovieQuery} onSubmitEditing={()=>void searchLiveMovies()} placeholder="Título de la película" returnKeyType="search" className="min-w-0 flex-1 rounded-control bg-card px-3 py-3 text-foreground"/>
              <Button disabled={movieBusy||movieQuery.trim().length<2} onPress={()=>void searchLiveMovies()}>{movieBusy?"Buscando…":"Buscar"}</Button>
            </View>
            {!!movieError?<Text className="text-[13px] text-destructive">{movieError}</Text>:null}
            {movieHits&&movieHits.length===0?<Text className="text-[13px] text-muted-foreground">Sin resultados. Prueba otro título o agrégala manualmente abajo.</Text>:null}
            {movieHits?.slice(0,6).map(hit=><Pressable key={hit.id} accessibilityRole="button" onPress={()=>addLiveMovie(hit)} className="flex-row items-center gap-inline rounded-control bg-card p-inline">
              {hit.cover?<Image source={{uri:hit.cover}} resizeMode="cover" className="h-[64px] w-[44px] rounded-control"/>:<View className="h-[64px] w-[44px] items-center justify-center rounded-control bg-muted"><Text>{hit.title.slice(0,1)}</Text></View>}
              <View className="min-w-0 flex-1"><Text numberOfLines={2} className="font-semibold">{hit.title}</Text><Text numberOfLines={2} className="text-[12px] text-muted-foreground">{[hit.releaseDate?.slice(0,4),hit.director,hit.genre].filter(Boolean).join(" · ")}</Text></View>
              <Text className="font-bold text-primary">Agregar</Text>
            </Pressable>)}
          </View>:null}
          <Text className="text-[13px] font-semibold">{manualType==="live"?"Si no aparece, agrégala manualmente":"Título de la obra"}</Text>
          <TextInput accessibilityLabel="Fecha de estreno opcional" value={manualRelease} onChangeText={setManualRelease} placeholder="Estreno (AAAA-MM-DD, opcional)" keyboardType="numbers-and-punctuation" className="rounded-control bg-secondary px-4 py-3 text-foreground"/>
          {!!manualRelease&&!validDate(manualRelease)?<Text className="text-[13px] text-destructive">Escribe una fecha válida como 2027-01-04.</Text>:null}
          {(manualType==="anime"||manualType==="live")?<Pressable accessibilityRole="checkbox" accessibilityState={{checked:cinemarkIquique}} onPress={()=>setCinemarkIquique(value=>!value)} className={cinemarkIquique?"flex-row items-center gap-stack rounded-control bg-primary/15 p-item":"flex-row items-center gap-stack rounded-control bg-secondary p-item"}><View className={cinemarkIquique?"h-5 w-5 rounded border-2 border-primary bg-primary":"h-5 w-5 rounded border-2 border-muted-foreground"}/><View className="flex-1"><Text className="font-semibold">Estreno en Cinemark Mallplaza Iquique</Text><CinemarkMark compact/></View></Pressable>:null}
          <View className="flex-row gap-inline">
            <View className="flex-1"><Button variant="tinted" onPress={()=>setManualOpen(false)}>Cancelar</Button></View>
            <View className="flex-1"><Button disabled={!manualTitle.trim()||!!manualRelease&&!validDate(manualRelease)||!state} onPress={()=>{
              if(!state)return;
              const id=`manual-film-${Date.now().toString(36)}`;
              const film:Film={id,title:manualTitle.trim(),type:manualType,studio:"",director:"Por confirmar",notes:"",platform:"Otra",cover:null,releaseDate:manualRelease||null,url:null,watched:false,date:null,cinemarkIquique:cinemarkIquique&&(manualType==="anime"||manualType==="live")};
              update(current=>({...current,films:[...current.films,film]}));
              setManualOpen(false);toast.show({message:`${FILM_LABEL[manualType]} agregado a tu colección.`});
            }}>Agregar</Button></View>
          </View>
        </View>
      </View>
    </Modal>
  </View>;
}
