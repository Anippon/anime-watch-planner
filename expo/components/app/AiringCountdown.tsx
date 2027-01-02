import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { formatAiringCountdown } from "@/lib/work-media";

function zoneLabel(at: number, timeZone: string, country: "🇯🇵 JPN" | "🇨🇱 CHI") {
  const value = new Intl.DateTimeFormat("es-CL", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(at * 1000));
  return `${country} · ${value}`;
}

function AiringTimes({ at }: { at: number }) {
  return <View className="gap-1">
    <Text className="text-[11px] text-muted-foreground">{zoneLabel(at, "Asia/Tokyo", "🇯🇵 JPN")}</Text>
    <Text className="text-[11px] text-muted-foreground">{zoneLabel(at, "America/Santiago", "🇨🇱 CHI")}</Text>
  </View>;
}

export function AiringCountdown({at,episode,compact=false,header=false,streamingConfirmed=false}:{at:number;episode:number;compact?:boolean;header?:boolean;streamingConfirmed?:boolean}){
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[at]);
  const label=formatAiringCountdown(at,now); const episodeLabel=String(episode).padStart(2,"0");
  const digital={fontFamily:Platform.OS==="ios"?"Menlo":"monospace",fontVariant:["tabular-nums"] as ("tabular-nums")[]};
  if(compact)return <Text className="text-primary text-[12px]">Ep. {episodeLabel} · <Text style={digital}>{label}</Text></Text>;
  if(header)return <View className="gap-inline"><Text className="text-[12px] text-muted-foreground">Próximo episodio · {episodeLabel}</Text><Text className="text-primary text-[18px] font-semibold" style={digital}>{label}</Text><AiringTimes at={at}/>{!streamingConfirmed ? <Text className="text-[11px] text-muted-foreground">Streaming por confirmar</Text> : null}</View>;
  return <View className="rounded-control bg-card p-item gap-inline">
    <Text className="font-semibold">Próxima emisión · Episodio {episodeLabel}</Text>
    <Text className="text-primary text-[15px] font-semibold" style={digital}>{label}</Text>
    <AiringTimes at={at}/>
    {!streamingConfirmed ? <Text className="text-muted-foreground text-[13px]">Streaming por confirmar</Text> : null}
  </View>;
}
