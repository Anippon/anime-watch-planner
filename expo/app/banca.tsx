import { useMemo,useState } from "react";
import { FlatList,Pressable,View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { fmt } from "@/components/app/parts";
import { WorkArtworkCover } from "@/components/app/WorkArtworkCover";
import { WorkTitle } from "@/components/app/WorkTitle";
import { ServiceLink } from "@/components/app/ServiceLink";
import { StudioBadge } from "@/components/app/StudioBadge";
import { serviceBrand, uniqueServiceSites } from "@/lib/service-brand";
import { readRating } from "@/lib/ratings";
import { useStore } from "@/lib/app-store";
import { hypeOf,sortByHype } from "@/lib/schedule";
import { localStreamingServices } from "@/lib/territorial-licenses";
import { exactArtworkIds,exactSeasonArtwork,hasExactRootArtwork,seasonFor } from "@/lib/artwork";
import { artworkCandidate,type ArtworkCandidate } from "@/lib/work-media";
import type { Status } from "@/lib/types";


function StreamingMarks({sites,alternative=false}:{sites:string[];alternative?:boolean}){
  const known=uniqueServiceSites(sites).filter(site=>!!serviceBrand(site,"").logo).slice(0,5);
  if(!known.length&&!alternative)return null;
  return <View className="flex-row flex-wrap items-center gap-1">
    {known.map(site=><ServiceLink key={site} service={site} url="" label={site} accessibilityLabel={site} compact iconOnly disabled/>)}
    {alternative?<ServiceLink service="Manual" url="" label="Enlace alternativo" accessibilityLabel="Enlace alternativo guardado" compact iconOnly pirate disabled/>:null}
  </View>;
}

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
        const malId=ids.malId??live?.malId??s.malId??null;
        const mal=malId!=null?ctx.mal[malId]:undefined;
        const personal=readRating(state,"series",s.id);
        const sites=localStreamingServices(s.territorialLicenseEvidence,s.platform);
        const startDate=live?.startDate??s.premiere;
        const month=Number(startDate?.slice(5,7)??0);
        const seasonLabel=month?(month<=3?"Invierno":month<=6?"Primavera":month<=9?"Verano":"Otoño"):"";
        const detail=[live?.format??s.kind,startDate?.slice(0,4),seasonLabel].filter(Boolean).join(" · ");
        return <Pressable className="flex-row gap-item bg-card rounded-card p-item" onPress={()=>router.push({pathname:"/serie/[id]",params:{id:s.id}})}>
          <WorkArtworkCover ids={ids} candidates={images} fallbackUrl={hasExactRootArtwork(s,index)?s.cover:null} title={s.title} className="w-[62px] h-[92px]"/>
          <View className="flex-1 justify-center gap-inline">
            <WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={`${s.title} ›`} primaryClassName="font-bold" secondaryClassName="text-[12px] text-muted-foreground"/>
            <Text className="text-primary font-bold">{personal!=null?`Mi nota: ${personal}/10`:"Sin nota personal"}</Text>
            {mal?.score!=null?<Text className="text-muted-foreground">Nota MAL: {mal.score}/10{mal.votes?` · ${mal.votes.toLocaleString("es-CL")} votos`:""}</Text>:null}
            <Text className="text-[12px] text-muted-foreground">{s.status==="plan"?"Calendario":s.status==="banca"?"Banca":"Descartada"} · {fmt(hypeOf(s,ctx).value)} seguidores</Text>
            <StreamingMarks sites={sites} alternative={!!(s.regionalAltUrl??s.hidiveAltUrl)}/>
            <StudioBadge malId={ids.malId??live?.malId??s.malId} name={live?.studio??s.studio}/>
            {detail?<Text className="text-muted-foreground">{detail}</Text>:null}
          </View>
        </Pressable>;
      }}
    />
  </View>;
}
