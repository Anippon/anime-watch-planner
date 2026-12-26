import { useEffect,useState } from "react";
import { FlatList,Pressable,TextInput,View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { Cover } from "@/components/app/parts";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { catalogPage,workKey,type CatalogFormat,type CatalogStatus,type Provider,type Work } from "@/lib/catalog";

const filters:{label:string;value:CatalogFormat}[]=[{label:"Todas",value:"ALL"},{label:"Series",value:"TV"},{label:"Películas",value:"MOVIE"},{label:"OVA",value:"OVA"},{label:"ONA",value:"ONA"},{label:"Especiales",value:"SPECIAL"}];
export default function CatalogScreen(){
  const router=useRouter(),insets=useSafeAreaInsets();
  const [input,setInput]=useState(""),[query,setQuery]=useState("");
  const [status,setStatus]=useState<CatalogStatus>("all");
  const [format,setFormat]=useState<CatalogFormat>("ALL");
  const [rows,setRows]=useState<Work[]>([]),[page,setPage]=useState(1),[more,setMore]=useState(false);
  const [provider,setProvider]=useState<Provider>();
  const [busy,setBusy]=useState(true),[error,setError]=useState(""),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setBusy(true);setError("");
    if(page===1){setRows([]);setMore(false);}
    void catalogPage(query,page,format,page===1?undefined:provider,status).then(result=>{
      if(!active)return;
      setProvider(result.provider);setMore(result.more);
      setRows(old=>[...new Map([...(page===1?[]:old),...result.rows].map(w=>[workKey(w),w])).values()]);
    },()=>{if(active)setError("No se pudo consultar el catálogo. Comprueba la conexión y reintenta.");})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[query,page,format,status,retry]);
  const reset=(q:string,f:CatalogFormat)=>{setQuery(q);setFormat(f);setPage(1);setProvider(undefined);setRetry(n=>n+1);};
  return <View className="flex-1 bg-background" style={{paddingBottom:insets.bottom}}>
    <View className="gap-stack p-margin">
      <TextInput className="rounded-control bg-card text-foreground p-item" accessibilityLabel="Buscar anime por título" value={input} onChangeText={setInput}
        placeholder="Título original, romanizado o inglés" returnKeyType="search" onSubmitEditing={()=>reset(input.trim(),format)}/>
      <Button onPress={()=>reset(input.trim(),format)}>Buscar en el catálogo</Button>
      <View className="flex-row flex-wrap gap-stack">
        {filters.map(f=><Pressable key={f.value} accessibilityRole="button" accessibilityState={{selected:f.value===format}} onPress={()=>reset(query,f.value)} className={f.value===format?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}>
          <Text className={f.value===format?"text-primary-foreground font-bold":"font-semibold"}>{f.label}</Text>
        </Pressable>)}
      </View>
      <View className="flex-row flex-wrap gap-stack">
        {([{value:"all",label:"Histórico y actual"},{value:"airing",label:"En emisión"},{value:"upcoming",label:"Próximos"}] as const).map(f=>
          <Pressable key={f.value} accessibilityRole="button" accessibilityState={{selected:status===f.value}} className={status===f.value?"rounded-control bg-primary px-3 py-2":"rounded-control bg-secondary px-3 py-2"}
            onPress={()=>{setStatus(f.value);setPage(1);setProvider(undefined);setRetry(n=>n+1);}}><Text className={status===f.value?"text-primary-foreground":"text-foreground"}>{f.label}</Text></Pressable>)}
      </View>
      <Text className="text-muted-foreground text-[13px]">{provider??"Catálogo"} · Explorar no añade nada a tu calendario.</Text>
    </View>
    <FlatList data={rows} keyExtractor={workKey} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:16,paddingBottom:20,gap:10}}
      renderItem={({item:w})=><Pressable accessibilityRole="button" className="flex-row gap-stack rounded-card bg-card p-item" onPress={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(w),title:w.title}})}>
        <Cover src={w.cover} title={w.title} className="h-[96px] w-[64px]"/>
        <View className="flex-1 justify-center gap-inline">
          <Text className="font-bold text-[16px]">{w.romaji??w.title} ›</Text>
          {w.romaji&&w.title!==w.romaji?<Text>{w.title}</Text>:null}
          <Text className="text-muted-foreground">{[w.format,w.startDate?.slice(0,4),w.episodes&&w.episodes+" ep."].filter(Boolean).join(" · ")}</Text>
          {w.nextAiring?<AiringCountdown {...w.nextAiring} compact/>:null}
        </View>
      </Pressable>}
      ListFooterComponent={<View className="gap-stack py-item">
        {busy?<Text>Consultando catálogo…</Text>:error?<><Text>{error}</Text><Button variant="tinted" onPress={()=>setRetry(n=>n+1)}>Reintentar</Button></>:
        more?<Button variant="tinted" onPress={()=>setPage(n=>n+1)}>Cargar más obras</Button>:!rows.length?<Text>Sin coincidencias. Prueba otro título.</Text>:<Text className="text-muted-foreground">Fin de resultados</Text>}
      </View>}
    />
  </View>;
}
