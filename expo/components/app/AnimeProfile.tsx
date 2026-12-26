import { SourceReferences } from "./SourceReferences";
import { seasons } from "@/lib/artwork";
import { persistLoadedImage,savedPoster } from "@/lib/disk";
import { Image } from "expo-image";
import { Alert, Linking, Modal, Pressable, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { Children, useEffect, useState, type ReactNode } from "react";
import { details, episodeDetail, episodes, episodeStaff, networks, profile, social, type Episode } from "@/lib/profile";
import type { Series } from "@/lib/types";
type Child = {children: ReactNode};
type Action = {label:string;tap:()=>void;active?:boolean};
const Stack=({children}:Child)=><View style={{gap:7}}>{children}</View>;
const Card=({children}:Child)=><View className="rounded-control bg-card p-item" style={{gap:12}}>{children}</View>;
const Pair=({children}:Child)=><View style={{flexDirection:"row",gap:12}}>{Children.map(children,c=><View style={{flex:1}}>{c}</View>)}</View>;
const Row=({children}:Child)=><View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8}}>{children}</View>;
const Title=({children}:Child)=><Text className="text-[15px] font-bold">{children}</Text>;
const Label=({children}:Child)=><Text className="text-[13px] text-muted-foreground">{children}</Text>;
const Copy=({children}:Child)=><Text className="text-[15px] leading-6">{children}</Text>;
const Pill=({label,tap,active}:Action)=><Pressable accessibilityRole="button" accessibilityState={{selected:!!active}} onPress={tap} className={active?"rounded-control bg-primary px-3 py-3":"rounded-control bg-secondary px-3 py-3"}><Text className={active?"text-[13px] font-bold text-primary-foreground":"text-[13px] font-bold"}>{label}</Text></Pressable>;
const Link=({label,url}:{label:string;url:string})=>/^https?:\/\//i.test(url)?<Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(url).catch(()=>Alert.alert("No se pudo abrir el enlace"))}><Text className="text-[14px] font-semibold text-primary">{label} ↗</Text></Pressable>:null;
function Portrait({label,src}:{label:string;src?:string}){
  const [open,setOpen]=useState(false);
  if(!src)return <Copy>Sin foto</Copy>;
  const uri=savedPoster(src);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={"Ampliar imagen de "+label} onPress={()=>setOpen(true)}>
      <Image cachePolicy="memory-disk" style={{width:"100%",aspectRatio:0.8,borderRadius:12}} contentFit="cover" contentPosition="top" source={{uri}} onLoad={()=>void persistLoadedImage(src)}/>
    </Pressable>
    <Modal visible={open} onRequestClose={()=>setOpen(false)} animationType="fade">
      <View style={{flex:1,backgroundColor:"#000",padding:16}}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar imagen" onPress={()=>setOpen(false)} style={{paddingVertical:20,alignItems:"flex-end"}}>
          <Text style={{color:"#fff",fontSize:18}}>Cerrar ✕</Text>
        </Pressable>
        <Image accessibilityLabel={label} cachePolicy="memory-disk" source={{uri}} contentFit="contain" style={{flex:1,width:"100%"}}/>
        <Text style={{color:"#fff",textAlign:"center",paddingVertical:16}}>{label}</Text>
      </View>
    </Modal>
  </>;
}
type Media = Awaited<ReturnType<typeof profile>>;
type Member = NonNullable<Media["staff"]>["edges"][number]["node"];
type Credit = NonNullable<Media["staff"]>["edges"][number];

function PersonCard({ p, role }: { p: Member; role: string }) {
  return <Stack>
    <Portrait src={p.image?.large??p.image?.medium} label={p.name.full} />
    <Label>{role}</Label>
    <Title>{p.name.full}</Title>
    {p.name.native && p.name.native !== p.name.full ? <Copy>{p.name.native}</Copy> : null}
    <Row>
      {social(p).map(url => <Link key={url} url={url} label={url.includes("instagram.com") ? "Instagram" : "X"} />)}
      {p.siteUrl ? <Link url={p.siteUrl} label="Perfil" /> : null}
    </Row>
  </Stack>;
}

function Crew({ rows }: { rows: Credit[] }) {
  return <Stack>{rows.map(({node,role},i) => (
    <Card key={node.id+"-"+i}>
      <Label>{role}</Label>
      <Title>{node.name.full}</Title>
      <Row>
        {social(node).map(url => <Link key={url} url={url} label={url.includes("instagram.com") ? "Instagram" : "X"} />)}
        {node.siteUrl ? <Link url={node.siteUrl} label="Perfil" /> : null}
      </Row>
    </Card>
  ))}</Stack>;
}

function Aired({ id, staff, more, done }: { done:boolean; id:number; staff:Credit[]; more?:()=>void }) {
  const [page, setPage] = useState(1);
  const [list, setList] = useState<Awaited<ReturnType<typeof episodes>>>();
  const [ep, select] = useState<number>();
  const [detail, setDetail] = useState<Episode>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fail("");
    setDetail(undefined);
    if (ep) {
      void episodeDetail(id,ep).then(d=>{ if(active) setDetail(d); })
        .catch(()=>{if(active) fail("No se pudo cargar la sinopsis de este episodio.");});
    } else {
      setList(undefined);
      void episodes(id,page,done,old=>{ if(active) setList(old); }).then(d=>{
        if (!active) return;
        setList(d);
      }).catch(()=>{if(active) fail("No se pudieron consultar los episodios en MAL.");});
    }
    return ()=>{ active=false; };
  },[id,page,ep,attempt,done]);
  const credits = ep ? episodeStaff(staff,ep) : [];
  return <Stack>
    {ep ? <Pill label="‹ Volver a episodios" tap={()=>select(undefined)} /> : null}
    {error ? <Card><Copy>{error}</Copy><Pill label="Reintentar" tap={()=>retry(n=>n+1)} /></Card> : null}
    {ep ? <>
      <Title>Episodio {ep} · {list?.items.find(x=>x.mal_id===ep)?.title}</Title>
      {!detail && !error ? <Copy>Cargando sinopsis…</Copy> : null}
      {detail ? <Card>
        {detail.title_japanese ? <Label>{detail.title_japanese}</Label> : null}
        <Copy>{detail.synopsis || "MAL aún no incluye una sinopsis de este episodio."}</Copy>
      </Card> : null}
      <Title>Producción del episodio</Title>
      {id===38680 && ep===1 ? <Card>
        <Copy>Guion · Taku Kishimoto</Copy>
        <Copy>Guion gráfico y dirección · Yoshihide Ibata</Copy>
        <Copy>Dirección de animación · 関口亮輔 / 重松佐和子 / 岩岡優子</Copy>
        <Link label="Créditos oficiales" url="https://fruba.jp/story/detail.php?id=1000523&season=1" />
      </Card> : null}
      {credits.length ? <Crew rows={credits}/> : id===38680 && ep===1 ? null : <Copy>Sin créditos específicos en las páginas de equipo consultadas.</Copy>}
      {more ? <Pill label="Consultar más créditos" tap={more}/> : null}
    </> : list ? <>
      <Row>
        {page > 1 ? <Pill label="‹ Anteriores" tap={()=>setPage(page-1)} /> : null}
        <Label>Página {page} de {list.last}</Label>
        {page < list.last ? <Pill label="Siguientes ›" tap={()=>setPage(page+1)} /> : null}
        {page + 1 < list.last ? <Pill label="Más recientes" tap={()=>setPage(list.last)} /> : null}
      </Row>
      {!list.items.length ? <Copy>Sin emisiones con fecha confirmada en esta página.</Copy> : null}
      {list.items.map(e=><Card key={e.mal_id}>
        <Label>{[e.aired?.slice(0,10) || "Fecha sin confirmar", e.score && "MAL " + e.score, e.filler && "Relleno", e.recap && "Resumen"].filter(Boolean).join(" · ")}</Label>
        <Title>{e.mal_id} · {e.title || e.title_japanese || "Sin título"}</Title>
        <Pill label="Sinopsis y producción" tap={()=>select(e.mal_id)} />
      </Card>)}
    </> : !error ? <Copy>Consultando emisiones…</Copy> : null}
  </Stack>;
}

export function AnimeProfile(props: { s: Series; fallbackMal?: number|null; hasSynopsis?: boolean; season?:number; choose?:(index:number)=>void }) {
  const [manual, setManual] = useState(0);
  const parts = seasons(props.s);
  if (parts.length < 2 || !parts.some(x=>x.anilistId || x.malId)) return <ProfileContent {...props}/>;
  const index = props.season ?? manual;
  const part = parts[index];
  const anime = part?.anilistId ?? null;
  const mal = part?.malId ?? null;
  return <Stack>
    <Row>{parts.map((x,i)=><Pill key={i} label={x.name} tap={()=> (props.choose ?? setManual)(i)} active={index===i}/>)}</Row>
    {anime || mal ? <ProfileContent key={index} s={{...props.s,anilistId:anime,malId:mal}} hasSynopsis={props.hasSynopsis}/>
      : <Copy>Temporada pendiente de vincular.</Copy>}
  </Stack>;
}

function ProfileContent({ s, fallbackMal, hasSynopsis }: { s: Series; fallbackMal?:number|null; hasSynopsis?:boolean }) {
  const [tab, show] = useState("Ficha");
  const [m, setMedia] = useState<Media>();
  const [staff, setStaff] = useState<Credit[]>([]);
  const [cast, setCast] = useState<NonNullable<Media["characters"]>["edges"]>([]);
  const [cp, castPage] = useState(1);
  const [sp, staffPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [error, fail] = useState("");
  const [busy, loading] = useState(true);
  const section=tab==="Seiyūs"?"cast":tab==="Equipo"?"staff":"info";
  const malId=s.malId??fallbackMal??null;
  const aniId=s.anilistId;
  const sectionPage=section==="cast"?cp:section==="staff"?sp:1;
  const [identity,setIdentity]=useState(malId+"|"+aniId+"|"+s.title);
  const identityKey=malId+"|"+aniId+"|"+s.title;
  useEffect(()=>{
    if(identity!==identityKey){setIdentity(identityKey);setMedia(undefined);setStaff([]);setCast([]);castPage(1);staffPage(1);}
  },[identity,identityKey]);
  useEffect(()=>{
    let active = true;
    loading(true);
    fail("");
    const showData = (data:Media)=>{
      if (!active) return;
      setMedia(prev=>section==="info"?{...prev,...data}:{...(prev??data),idMal:data.idMal??prev?.idMal, id:data.id||prev?.id||0,
        ...(section==="cast"?{characters:data.characters}:{staff:data.staff})});
      if(data.staff) setStaff(prev=>Array.from(new Map([...(sectionPage===1?[]:prev),...data.staff!.edges].map(x=>[(x.node.siteUrl??x.node.name.full)+"|"+x.role,x])).values()));
      if(data.characters) setCast(prev=>Array.from(new Map([...(sectionPage===1?[]:prev),...data.characters!.edges].map(x=>[x.node.siteUrl??x.node.name.full,x])).values()));
    };
    void profile({...s,malId,anilistId:aniId},section==="cast"?sectionPage:1,section==="staff"?sectionPage:1,showData,section)
      .then(showData).catch((e:unknown)=>{if(active) fail(e instanceof Error?e.message:"Consulta no disponible.");})
      .finally(()=>{if(active)loading(false);});
    return ()=>{active=false;};
    // Identity (rather than the reconstructed Series object) avoids restarting on every render.
  },[identityKey,section,sectionPage,attempt]);
  const id = s.malId ?? fallbackMal ?? m?.idMal;
  const more = m?.staff?.pageInfo.hasNextPage && !busy && !error ? ()=>staffPage(n=>n+1) : undefined;
  const links = networks(m,s.id==="fruits-basket");
  return <Stack>
    <Row>{["Ficha","Seiyūs","Equipo","Episodios"].map(t=><Pill key={t} active={tab===t} label={t} tap={()=>show(t)} />)}</Row>
    {busy ? <Copy>Consultando {tab.toLowerCase()}…</Copy> : null}
    {error ? <Card><Copy>{error}</Copy><Pill label="Reintentar sección" tap={()=>retry(n=>n+1)} /></Card> : null}
    {tab==="Ficha" ? <>
      <Card>{details(s,m).map(([label,value,url])=><Stack key={label}>
        <Label>{label}</Label>{url ? <Link url={url} label={value}/> : <Copy>{value}</Copy>}
      </Stack>)}</Card>
      {links.length ? <Row>{links.map(l=><Link key={l.url} label={l.site} url={l.url}/>)}</Row> : null}
      <SourceReferences malId={id??null} anilistId={s.anilistId || m?.id || null} official={links}/>
      {m?.provider?<Label>Ficha: {m.provider}</Label>:null}
      {!hasSynopsis && m?.description ? <Card><Title>Sinopsis · idioma de origen de la fuente</Title><Copy>{m.description.replace(/<[^>]+>/g,"").replace(/&amp;/g,"&")}</Copy></Card> : null}
    </> : tab==="Seiyūs" ? <>
      {!cast.length && !busy ? <Copy>Sin reparto japonés en esta fuente.</Copy> : null}
      {cast.map(({node,voiceActors,role})=><Card key={node.id}>
        <Pair>
          <PersonCard p={node} role={role==="MAIN" ? "Protagonista" : role==="SUPPORTING" ? "Secundario" : "Personaje"}/>
          <Stack>{voiceActors?.length ? voiceActors.map(p=><PersonCard key={p.id} p={p} role="Voz japonesa"/>) : <Copy>Voz por confirmar</Copy>}</Stack>
        </Pair>
      </Card>)}
      {m?.characters?.pageInfo.hasNextPage && !busy && !error ? <Pill label="Más personajes" tap={()=>castPage(n=>n+1)} /> : null}
    </> : tab==="Equipo" ? <>
      {!staff.length && !busy ? <Copy>Sin créditos disponibles.</Copy> : null}
      <Crew rows={staff}/>
      {more ? <Pill label="Más equipo" tap={more} /> : null}
    </> : id ? <Aired done={m?.status==="FINISHED" || s.kind==="finalizado"} key={id} id={id} staff={staff} more={more}/> : <Copy>Falta el identificador de MyAnimeList para consultar los episodios.</Copy>}
  </Stack>;
}


