import { useMemo,useState } from "react";
import { FlatList,Pressable,View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { fmt } from "@/components/app/parts";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { useStore } from "@/lib/app-store";
import { hypeOf,sortByHype } from "@/lib/schedule";
import { exactArtworkIds,exactSeasonArtwork,hasExactRootArtwork,seasonFor } from "@/lib/artwork";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";
import type { Status } from "@/lib/types";

export default function Bank(){
  const router=useRouter(),{state,ctx}=useStore();
  const [status,setStatus]=useState<Status>("banca");
  const list=useMemo(()=>sortByHype(state?.series.filter(s=>s.status===status)??[],ctx),[state,ctx,status]);
  return <View className="flex-1 bg-background">
    <View className="p-margin gap-stack">
      <View className="flex-row gap-stack flex-wrap">
        {([{value:"banca",label:"En banca"},{value:"plan",label:"En calendario"},{value:"descartado",label:"Descartadas"}] as const).map(v=><Pressable key={v.value} accessibilityRole="button" accessibilityState={{selected:v.value===status}} onPress={()=>setStatus(v.value)} className={v.value===status?"rounded-control bg-primary p-item":"rounded-control bg-card p-item"}><Text className={v.value===status?"text-primary-foreground font-bold":"font-semibold"}>{v.label} ({state?.series.filter(s=>s.status===v.value).length??0})</Text></Pressable>)}
      </View>
      <Button variant="tinted" onPress={()=>router.navigate("/catalogo")}>Explorar catálogo</Button>
    </View>
    <FlatList data={list} keyExtractor={s=>s.id} contentContainerStyle={{padding:16,gap:8,paddingBottom:24}}
      ListEmptyComponent={<Text className="text-muted-foreground">No hay series en esta lista.</Text>}
      renderItem={({item:s})=>{
        const index=seasonFor(s,s.startEpisode);
        const live=exactSeasonArtwork(s,ctx.live,index);
        const ids=exactArtworkIds(s,ctx.live,index);
        const images=[live?.cover,...(live?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
        return <Pressable className="flex-row gap-item bg-card rounded-card p-item" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:s.id}})}>
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={hasExactRootArtwork(s,index)?s.cover:null} title={s.title} className="w-[56px] h-[80px]"/>
          <View className="flex-1 justify-center gap-inline"><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={`${s.title} ›`} primaryClassName="font-bold" secondaryClassName="text-[12px] text-muted-foreground"/><Text className="text-muted-foreground">{s.kind} · {fmt(hypeOf(s,ctx).value)} seguidores</Text></View>
        </Pressable>;
      }}
    />
  </View>;
}
