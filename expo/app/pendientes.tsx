import { useMemo } from "react";
import { FlatList,Pressable,View } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { Cover,Check } from "@/components/app/parts";
import { useStore } from "@/lib/app-store";
import { pendingItems,shortDate } from "@/lib/schedule";
import { poster } from "@/lib/artwork";
import { rescheduledDate } from "@/lib/catchup";

export default function Pending(){
  const router=useRouter(),{state,ctx,today,toggleWatched}=useStore();
  const rows=useMemo(()=>state?pendingItems(state,today,ctx).reverse():[],[state,today,ctx]);
  return <FlatList className="flex-1 bg-background" data={rows} keyExtractor={r=>r.series.id+":"+r.info.ep} contentContainerStyle={{padding:16,gap:10,paddingBottom:24}}
    ListHeaderComponent={<View className="gap-stack"><Text className="font-bold">{rows.length} episodios pendientes</Text><Button variant="tinted" onPress={()=>router.push("/ponerse-al-dia")}>Ponerme al día</Button></View>}
    ListEmptyComponent={<Text className="text-muted-foreground">No tienes episodios atrasados.</Text>}
    renderItem={({item:r})=><View className="flex-row items-center rounded-card bg-card p-item gap-stack">
      <Pressable className="flex-1 flex-row gap-stack" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:r.series.id}})}>
        <Cover src={poster(r.series,ctx.live,r.info.ep??1)} title={r.series.title} className="w-[52px] h-[76px]"/>
        <View className="flex-1 justify-center"><Text className="font-bold">{r.series.title}</Text><Text className="text-muted-foreground">Ep. {r.info.ep} · {shortDate(r.date)}</Text>{state&&r.info.ep!=null&&rescheduledDate(state,r.series.id,r.info.ep,today)?<Text className="text-[13px] text-primary">Reprogramado para el {shortDate(rescheduledDate(state,r.series.id,r.info.ep,today)!)}</Text>:null}</View>
      </Pressable>
      <Check label={"Visto: "+r.series.title} checked={false} onToggle={()=>{if(r.info.ep!=null)toggleWatched(r.series.id,r.info.ep);}}/>
    </View>}/>;
}
