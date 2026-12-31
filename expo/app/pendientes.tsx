import { useMemo } from "react";
import { FlatList,Pressable,View } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { Check } from "@/components/app/parts";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { useStore } from "@/lib/app-store";
import { liveOf,pendingItems,shortDate } from "@/lib/schedule";
import { exactArtworkIds,exactSeasonArtwork,hasExactRootArtwork,seasonFor } from "@/lib/artwork";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";
import { rescheduledDate } from "@/lib/catchup";

export default function Pending(){
  const router=useRouter(),{state,ctx,today,toggleWatched}=useStore();
  const rows=useMemo(()=>state?pendingItems(state,today,ctx).reverse():[],[state,today,ctx]);
  return <FlatList className="flex-1 bg-background" data={rows} keyExtractor={r=>r.series.id+":"+r.info.ep} contentContainerStyle={{padding:16,gap:10,paddingBottom:24}}
    ListHeaderComponent={<View className="gap-stack"><Text className="font-bold">{rows.length} episodios pendientes</Text><Button variant="tinted" onPress={()=>router.push("/ponerse-al-dia")}>Ponerme al día</Button></View>}
    ListEmptyComponent={<Text className="text-muted-foreground">No tienes episodios atrasados.</Text>}
    renderItem={({item:r})=>{
      const index=seasonFor(r.series,r.info.ep??1);
      const live=exactSeasonArtwork(r.series,ctx.live,index);
      const ids=exactArtworkIds(r.series,ctx.live,index);
      const images=[live?.cover,...(live?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
      return <View className="flex-row items-center rounded-card bg-card p-item gap-stack">
      <Pressable className="flex-1 flex-row gap-stack" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:r.series.id}})}>
        <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={hasExactRootArtwork(r.series,index)?r.series.cover:null} title={r.series.title} className="w-[52px] h-[76px]"/>
        <View className="flex-1 justify-center"><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={r.series.title} primaryClassName="font-bold" secondaryClassName="text-[12px] text-muted-foreground"/><Text className="text-muted-foreground">Ep. {r.info.ep} · {shortDate(r.date)}</Text>{state&&r.info.ep!=null&&rescheduledDate(state,r.series.id,r.info.ep,today)?<Text className="text-[13px] text-primary">Reprogramado para el {shortDate(rescheduledDate(state,r.series.id,r.info.ep,today)!)}</Text>:null}</View>
      </Pressable>
      <Check label={"Visto: "+r.series.title} checked={false} onToggle={()=>{if(r.info.ep!=null)toggleWatched(r.series.id,r.info.ep);}}/>
    </View>;
    }}/>
}
