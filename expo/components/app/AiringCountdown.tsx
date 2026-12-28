import { useEffect,useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { Platform } from "react-native";

export function AiringCountdown({at,episode,compact=false,header=false}:{at:number;episode:number;compact?:boolean;header?:boolean}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[at]);
  const seconds=Math.max(0,Math.floor((at*1000-now)/1000));
  const pad=(n:number)=>String(n).padStart(2,"0");
  const label=seconds===0?"Hora de emisión alcanzada":`${pad(Math.floor(seconds/86400))}d ${pad(Math.floor(seconds/3600)%24)}h ${pad(Math.floor(seconds/60)%60)}m ${pad(seconds%60)}s`;
  const digital={fontFamily:Platform.OS==="ios"?"Menlo":"monospace",fontVariant:["tabular-nums"] as ("tabular-nums")[]};
  if(compact)return <Text className="text-primary text-[12px]">Ep. {episode} · <Text style={digital}>{label}</Text></Text>;
  if(header)return <View className="gap-inline"><Text className="text-[12px] text-muted-foreground">Emisión Japón · Ep. {episode}</Text><Text className="text-primary text-[14px] font-semibold" style={digital}>{label}</Text><Text className="text-[11px] text-muted-foreground">{new Date(at*1000).toLocaleString("es-CL",{timeZone:"America/Santiago"})} · Chile</Text><Text className="text-[11px] text-muted-foreground">Streaming por confirmar</Text></View>;
  return <View className="rounded-control bg-card p-item gap-inline">
    <Text className="font-semibold">Próxima emisión en Japón · Episodio {episode}</Text>
    <Text className="text-primary text-[15px] font-semibold" style={digital}>{label}</Text>
    <Text className="text-muted-foreground text-[13px]">{new Date(at*1000).toLocaleString("es-CL",{timeZone:"America/Santiago"})} (hora de Chile; streaming por confirmar)</Text>
  </View>;
}
