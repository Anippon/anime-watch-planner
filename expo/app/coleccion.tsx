import { useMemo,useState } from "react";
import { FlatList,Pressable,View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { StudioBadge } from "@/components/app/StudioBadge";
import { artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { useStore } from "@/lib/app-store";
import { FILM_ORDER,FILM_LABEL,linkedFridays,shortDate } from "@/lib/schedule";
import type { FilmType } from "@/lib/types";

export default function Collection(){
  const router=useRouter(),{state,ctx,today}=useStore();
  const [filter,setFilter]=useState<FilmType|"all">("all");
  const rows=state?.films.filter(f=>filter==="all"||f.type===filter)??[];
  const dates=useMemo(()=>state?linkedFridays(state,ctx,today):new Map<string,string>(),[state,ctx,today]);
  return <View className="flex-1 bg-background">
    <View className="p-margin gap-stack">
      <Text className="font-bold">Películas, OVA, ONA y especiales</Text>
      <View className="flex-row flex-wrap gap-stack">
        {(["all",...FILM_ORDER] as const).map(t=><Pressable key={t} accessibilityRole="button" accessibilityState={{selected:t===filter}} onPress={()=>setFilter(t)} className={t===filter?"rounded-control bg-primary p-item":"rounded-control bg-card p-item"}><Text className={t===filter?"text-primary-foreground":"text-foreground"}>{t==="all"?"Todas":FILM_LABEL[t]}</Text></Pressable>)}
      </View>
      <View className="flex-row flex-wrap gap-stack">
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
        return <Pressable className="flex-row gap-item bg-card rounded-card p-item" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:f.id}})}>
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={f.cover} title={f.title} className="w-[60px] h-[88px]"/>
          <View className="flex-1 justify-center gap-inline"><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={`${f.title} ›`} primaryClassName="font-bold" secondaryClassName="text-[12px] text-muted-foreground"/><StudioBadge malId={ids.malId} name={live?.studio??f.studio}/><Text>{FILM_LABEL[f.type]} · {f.watched?"Visto":"Pendiente"}</Text>{dates.has(f.id)?<Text className="text-primary">Previsto: {shortDate(dates.get(f.id)!)}</Text>:f.date?<Text className="text-muted-foreground">{shortDate(f.date)}</Text>:null}</View>
        </Pressable>;
      }}/>
  </View>;
}
