import { useEffect,useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { remaining } from "@/lib/catalog";

export function AiringCountdown({at,episode,compact=false}:{at:number;episode:number;compact?:boolean}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[at]);
  const label=remaining(at,now);
  if(compact)return <Text className="text-primary text-[13px]">Ep. {episode} · {label}</Text>;
  return <View className="rounded-control bg-card p-item gap-inline">
    <Text className="font-semibold">Próxima emisión en Japón · Episodio {episode}</Text>
    <Text className="text-primary text-[22px] font-bold">{label}</Text>
    <Text className="text-muted-foreground text-[13px]">{new Date(at*1000).toLocaleString("es-CL",{timeZone:"America/Santiago"})} (hora de Chile; streaming por confirmar)</Text>
  </View>;
}
