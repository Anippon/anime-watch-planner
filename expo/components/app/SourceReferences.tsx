import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { crossIds, references, type CrossIds, type WorkIds } from "@/lib/catalog";

export function SourceReferences({malId,anilistId,official=[]}:WorkIds & {official?:{site:string;url:string}[]}) {
  const [mapping,setMapping]=useState<CrossIds>({});
  const [phase,setPhase]=useState<"loading"|"ready"|"error">("loading");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let current=true;
    setMapping({});setPhase("loading");
    if(!malId&&!anilistId){setPhase("error");return;}
    void crossIds({malId,anilistId}).then(x=>{if(current){setMapping(x);setPhase("ready");}},
      ()=>{if(current)setPhase("error");});
    return ()=>{current=false;};
  },[malId,anilistId,attempt]);
  const rows=references({malId,anilistId},mapping,official);
  return <View className="rounded-control bg-card p-item gap-stack">
    <Text className="font-bold">Fuentes de esta obra</Text>
    <View className="flex-row flex-wrap gap-stack">
      {rows.map(x=><Pressable key={x.url} accessibilityRole="link" onPress={()=>void Linking.openURL(x.url).catch(()=>{})} className="rounded-control bg-secondary p-item">
        <Text className="text-primary font-semibold">{x.site} ↗</Text>
      </Pressable>)}
    </View>
    {phase==="loading"?<Text className="text-muted-foreground">Buscando identificadores relacionados…</Text>:phase==="error"?
      <Pressable onPress={()=>retry(a=>a+1)}><Text className="text-primary">No se pudieron ampliar las referencias · Reintentar</Text></Pressable>:
      <Text className="text-[12px] text-muted-foreground">Referencias externas según AnimeAPI. No implican disponibilidad de streaming ni consultas directas a cada sitio.</Text>}
  </View>;
}
