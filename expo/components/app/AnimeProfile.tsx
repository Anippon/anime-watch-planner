import { ImageViewer } from "./ImageViewer";
import { StudioBadge } from "@/components/app/StudioBadge";
import { TranslatedText } from "./TranslatedText";
import { Button } from "@/components/ui/Button";
import { biography } from "@/lib/biography";
import { copyText } from "@/lib/clipboard";
import { SourceReferences } from "./SourceReferences";
import { seasons } from "@/lib/artwork";
import { persistLoadedImage,savedPoster } from "@/lib/disk";
import { Image } from "expo-image";
import { Alert, Linking, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "@/components/ui/Text";
import { RatingInput } from "@/components/ui/RatingInput";
import { episodeRatingKey, scoreColor } from "@/lib/ratings";
import { Children, useEffect, useState, type ReactNode } from "react";
import { details, episodeDetail, episodes, episodeStaff, networks, profile, social, type Episode } from "@/lib/profile";
import type { Series, UserState } from "@/lib/types";
type Child = {children: ReactNode};
type Action = {label:string;tap:()=>void;active?:boolean};
// Variantes del nombre: cada una se copia por separado.
const NAME_ROWS=["Título original","Rōmaji · de la fuente, no generado","En inglés · oficial","Español · traducción libre","Nombre corto / alias","Otros nombres","Estudios"];
const Stack=({children}:Child)=><View style={{gap:7}}>{children}</View>;
const Card=({children,style}:Child & {style?:StyleProp<ViewStyle>})=><View className="rounded-control bg-card p-item" style={[{gap:12},style]}>{children}</View>;
const Pair=({children}:Child)=><View style={{flexDirection:"row",gap:12}}>{Children.map(children,c=><View style={{flex:1}}>{c}</View>)}</View>;
const Row=({children}:Child)=><View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8}}>{children}</View>;
const Title=({children}:Child)=><Text className="text-[15px] font-bold">{children}</Text>;
const Label=({children}:Child)=><Text className="text-[13px] text-muted-foreground">{children}</Text>;
const Copy=({children}:Child)=><Text className="text-[15px] leading-6">{children}</Text>;
function NameVariant({label,value}: {label:string;value?:string|null}) {
  const text=value?.trim();
  if(!text)return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={"Copiar "+label+": "+text} onPress={()=>void copyText(text)} className="min-h-[44px] flex-row items-center gap-stack active:opacity-70">
    <View className="flex-1 gap-inline"><Label>{label}</Label><Copy>{text}</Copy></View>
    <Text className="text-[13px] font-semibold text-primary">Copiar</Text>
  </Pressable>;
}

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
    <ImageViewer uri={uri} label={label} open={open} onClose={()=>setOpen(false)}/>
  </>;
}
type Media = Awaited<ReturnType<typeof profile>>;
type Member = NonNullable<Media["staff"]>["edges"][number]["node"];
type Credit = NonNullable<Media["staff"]>["edges"][number];

/** Biografía bajo demanda: se consulta al pedirla, queda guardada y se traduce con el mismo sistema que las sinopsis. */
function Bio({ p }: { p: Member }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string>();
  const [failed, setFailed] = useState(false);
  // Solo con un identificador de AniList comprobado en el enlace: un número de otra fuente abriría la biografía de otra persona.
  const ref = p.siteUrl?.match(/anilist\.co\/(character|staff)\/(\d+)/);
  if (!ref) return null;
  const kind = ref[1] as "character" | "staff", id = Number(ref[2]);
  const load = () => { setFailed(false); setText(undefined); biography(kind, id).then(setText, () => setFailed(true)); };
  if (!open) return <Button variant="ghost" onPress={() => { setOpen(true); load(); }}>Ver biografía</Button>;
  return <Stack>
    {failed ? <><Copy>No se pudo cargar la biografía.</Copy><Button variant="tinted" onPress={load}>Reintentar</Button></>
      : text === undefined ? <View className="min-h-[44px] rounded-control bg-muted" />
      : text ? <TranslatedText text={text} source="AniList" names={[p.name.full, p.name.native ?? ""]} />
      : <Copy>La fuente no tiene biografía de esta persona o personaje.</Copy>}
    <Button variant="ghost" onPress={() => setOpen(false)}>Ocultar biografía</Button>
  </Stack>;
}

function PersonCard({ p, role }: { p: Member; role: string }) {
  return <Stack>
    <Portrait src={p.image?.large??p.image?.medium} label={p.name.full} />
    <Label>{role}</Label>
    <NameVariant label="Nombre romanizado · AniList" value={p.name.full}/>
    {p.name.native && p.name.native !== p.name.full ? <NameVariant label="Nombre nativo · AniList" value={p.name.native}/> : null}
    {(p.name.alternative??[]).filter(name=>name&&name!==p.name.full&&name!==p.name.native).map((name,index)=><NameVariant key={name+"-"+index} label="Variante de AniList" value={name}/>)}
    <Row>
      {social(p).map(url => <Link key={url} url={url} label={url.includes("instagram.com") ? "Instagram" : "X"} />)}
      {p.siteUrl ? <Link url={p.siteUrl} label="Perfil" /> : null}
    </Row>
    <Bio p={p} />
  </Stack>;
}

function Crew({ rows }: { rows: Credit[] }) {
  return <Stack>{rows.map(({node,role},i) => (
    <Card key={node.id+"-"+i}>
      <Label>{role}</Label>
      <NameVariant label="Nombre romanizado · AniList" value={node.name.full}/>
      {node.name.native && node.name.native!==node.name.full?<NameVariant label="Nombre nativo · AniList" value={node.name.native}/>:null}
      {(node.name.alternative??[]).filter(name=>name&&name!==node.name.full&&name!==node.name.native).map((name,index)=><NameVariant key={name+"-"+index} label="Variante de AniList" value={name}/>)}
      <Row>
        {social(node).map(url => <Link key={url} url={url} label={url.includes("instagram.com") ? "Instagram" : "X"} />)}
        {node.siteUrl ? <Link url={node.siteUrl} label="Perfil" /> : null}
      </Row>
      <Bio p={node} />
    </Card>
  ))}</Stack>;
}

function EpisodeNames({episode}:{episode?:Episode}) {
  if(!episode)return null;
  const clean=(value?:string|null)=>value?.trim()||"";
  const key=(value:string)=>value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const sameText=(a:string,b:string)=>!!a&&!!b&&key(a)===key(b);
  const sourceTitle=clean(episode.title),romanji=clean(episode.title_romanji);
  const title=clean(episode.title_english)||(sourceTitle&&!sameText(sourceTitle,romanji)?sourceTitle:"");
  const spanish=clean(episode.title_spanish),native=clean(episode.title_native)||clean(episode.title_japanese);
  const rows:{lang:string;value:string}[]=[];
  if(title)rows.push({lang:"eng",value:title});
  if(spanish&&!rows.some(row=>sameText(row.value,spanish)))rows.push({lang:"esp",value:spanish});
  return <Stack>
    {rows.map(row=><Pressable key={row.lang} accessibilityRole="button" accessibilityLabel={`Copiar título [${row.lang}]: ${row.value}`} onPress={()=>void copyText(row.value)} className="min-h-[34px] flex-row items-center gap-stack">
      <Text className="flex-1 text-[14px] leading-5"><Text className="text-muted-foreground">{`[${row.lang}] `}</Text>{row.value}</Text><Text className="text-[12px] font-semibold text-primary">Copiar</Text>
    </Pressable>)}
    {native&&!rows.some(row=>sameText(row.value,native))?<Pressable accessibilityRole="button" accessibilityLabel={"Copiar título japonés: "+native} onPress={()=>void copyText(native)} className="min-h-[30px] flex-row items-center gap-stack">
      <Text className="flex-1 text-[12px] leading-4 text-muted-foreground">[jpn] {native}</Text><Text className="text-[12px] font-semibold text-primary">Copiar</Text>
    </Pressable>:null}
  </Stack>;
}
function EpisodeArtwork({episode}:{episode?:Episode}) {
  const url=episode?.images?.jpg?.image_url?.trim();
  return url?<Image cachePolicy="memory-disk" style={{width:64,height:90,borderRadius:9}} contentFit="cover" contentPosition="top" source={{uri:savedPoster(url)}} onLoad={()=>void persistLoadedImage(url)}/>:null;
}

function Aired({ id, staff, more, done, workId, ratings, onRate }: { done:boolean; id:number; staff:Credit[]; more?:()=>void; workId?:string; ratings?:UserState["ratings"]; onRate?:(episode:number,score:number)=>void }) {
  const [page, setPage] = useState(1);
  const [grid, setGrid] = useState<"mal"|"mine">("mal");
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
    <Label>Fuentes de episodios: MyAnimeList / Tenrai · Data from Taizen cuando hay coincidencia.</Label>
    {ep ? <Pill label="‹ Volver a episodios" tap={()=>select(undefined)} /> : null}
    {error ? <Card><Copy>{error}</Copy><Pill label="Reintentar" tap={()=>retry(n=>n+1)} /></Card> : null}
    {ep ? <>
      <Title>Episodio {ep}</Title>
      <View className="flex-row items-start gap-item"><EpisodeArtwork episode={detail??list?.items.find(x=>x.mal_id===ep)}/><View className="flex-1"><EpisodeNames episode={detail??list?.items.find(x=>x.mal_id===ep)}/></View></View>
      {workId && onRate ? <View className="gap-inline">
        <Label>Mi nota</Label>
        <View className="flex-row items-center gap-stack">
          <RatingInput value={ratings?.[episodeRatingKey(workId, ep)]?.score ?? 0} max={10} half accessibilityLabel={"Nota del episodio " + ep} onChange={(score) => onRate(ep, score)} size={24} />
          <Text style={{ color: scoreColor(ratings?.[episodeRatingKey(workId, ep)]?.score) }}>{ratings?.[episodeRatingKey(workId, ep)]?.score ?? "—"}/10</Text>
        </View>
      </View> : null}
      {!detail && !error ? <Copy>Cargando sinopsis…</Copy> : null}
      {detail ? <Card>
        
        {detail.synopsis ? <TranslatedText text={detail.synopsis} source="MyAnimeList" /> : <Copy>MAL aún no incluye una sinopsis de este episodio.</Copy>}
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
      {list.items.length ? <Card>
        <Title>Cuadrícula de notas por episodio</Title>
        <Row>
          <Pill label="Público · MAL" active={grid==="mal"} tap={()=>setGrid("mal")} />
          <Pill label="Mis notas" active={grid==="mine"} tap={()=>setGrid("mine")} />
        </Row>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
          {[...list.items].sort((a,b)=>a.mal_id-b.mal_id).map(e=>{
            const mine=workId?ratings?.[episodeRatingKey(workId,e.mal_id)]?.score:undefined;
            // MAL publica la encuesta de cada episodio en escala 1–5; el color usa su equivalente sobre 10.
            const shown=grid==="mal"?(e.score?e.score:undefined):mine;
            const ten=grid==="mal"?(e.score?e.score*2:undefined):mine;
            return <Pressable key={e.mal_id} accessibilityRole="button" accessibilityLabel={`Episodio ${e.mal_id}: ${shown!=null?"nota "+shown:"sin nota"}`} onPress={()=>select(e.mal_id)}
              style={{width:48,height:48,borderRadius:10,alignItems:"center",justifyContent:"center",backgroundColor:scoreColor(ten)}}>
              <Text className="text-[13px] font-extrabold text-white dark:text-white">{e.mal_id}</Text>
              <Text className="text-[11px] font-semibold text-white dark:text-white">{shown!=null?shown:"—"}</Text>
            </Pressable>;
          })}
        </View>
        <Label>{grid==="mal"?"Fuente: encuesta de cada episodio en MyAnimeList (escala 1–5), vía Jikan. Es la opinión de quienes votaron ese episodio, distinta de la nota global de la obra. Gris: sin votos publicados.":"Tus notas personales (0–10). Gris: aún sin valorar."}</Label>
        {grid==="mal"?<Link label="Ver votos en MyAnimeList" url={`https://myanimelist.net/anime/${id}/_/episode`}/>:null}
      </Card> : null}
      {list.items.map(e=><Card key={e.mal_id} style={{ borderLeftWidth: ratings?.[workId ? episodeRatingKey(workId, e.mal_id) : ""]?.score ? 4 : 0, borderLeftColor: scoreColor(ratings?.[workId ? episodeRatingKey(workId, e.mal_id) : ""]?.score) }}>
        <Label>{[e.aired?.slice(0,10) || "Fecha sin confirmar", e.score && "MAL " + e.score, e.filler && "Relleno", e.recap && "Resumen"].filter(Boolean).join(" · ")}</Label>
        <Title>Episodio {e.mal_id}</Title>
        <View className="flex-row items-start gap-item">
          <EpisodeArtwork episode={e}/>
          <View className="flex-1 gap-inline">
            <EpisodeNames episode={e}/>
            {e.synopsis?<Text className="text-[13px] leading-5 text-muted-foreground">{e.synopsis.length>240?e.synopsis.slice(0,240).trimEnd()+"…":e.synopsis}</Text>:<Label>MAL no tiene sinopsis de este episodio.</Label>}
          </View>
        </View>
        {workId && onRate ? <View className="flex-row items-center gap-stack">
          <Text className="text-[13px]">Mi nota</Text>
          <RatingInput value={ratings?.[episodeRatingKey(workId, e.mal_id)]?.score ?? 0} max={10} half accessibilityLabel={"Nota del episodio " + e.mal_id} onChange={(score) => onRate(e.mal_id, score)} size={18} gap={2} />
          <Text style={{ color: scoreColor(ratings?.[episodeRatingKey(workId, e.mal_id)]?.score) }}>{ratings?.[episodeRatingKey(workId, e.mal_id)]?.score ?? "—"}</Text>
        </View> : null}
        <Pill label="Sinopsis y producción" tap={()=>select(e.mal_id)} />
      </Card>)}
    </> : !error ? <Copy>Consultando emisiones…</Copy> : null}
  </Stack>;
}

export function AnimeProfile(props: { s: Series; fallbackMal?: number|null; hasSynopsis?: boolean; season?:number; choose?:(index:number)=>void; episodeRatings?:UserState["ratings"]; onEpisodeRate?:(episode:number,score:number)=>void }) {
  const [manual, setManual] = useState(0);
  const parts = seasons(props.s);
  if (parts.length < 2 || !parts.some(x=>x.anilistId || x.malId)) return <ProfileContent {...props}/>;
  const index = props.season ?? manual;
  const part = parts[index];
  const anime = part?.anilistId ?? null;
  const mal = part?.malId ?? null;
  return <Stack>
    <Row>{parts.map((x,i)=><Pill key={i} label={x.name} tap={()=> (props.choose ?? setManual)(i)} active={index===i}/>)}</Row>
    {anime || mal ? <ProfileContent key={index} s={{...props.s,anilistId:anime,malId:mal}} hasSynopsis={props.hasSynopsis} episodeRatings={props.episodeRatings} onEpisodeRate={props.onEpisodeRate}/>
      : <Copy>Temporada pendiente de vincular.</Copy>}
  </Stack>;
}

function ProfileContent({ s, fallbackMal, hasSynopsis, episodeRatings, onEpisodeRate }: { s: Series; fallbackMal?:number|null; hasSynopsis?:boolean; episodeRatings?:UserState["ratings"]; onEpisodeRate?:(episode:number,score:number)=>void }) {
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
    <StudioBadge malId={malId??m?.idMal} name={s.studio??m?.studios?.nodes?.[0]?.name}/>
    {busy ? <Copy>Consultando {tab.toLowerCase()}…</Copy> : null}
    {error ? <Card><Copy>{error}</Copy><Pill label="Reintentar sección" tap={()=>retry(n=>n+1)} /></Card> : null}
    {tab==="Ficha" ? <>
      <Card>{details(s,m).map(([label,value,url])=><Stack key={label}>
        <Label>{label}</Label>{url ? <Link url={url} label={value}/> : NAME_ROWS.includes(label)
          ? <Pressable accessibilityRole="button" accessibilityLabel={"Copiar "+label+": "+value} onPress={()=>void copyText(value)} className="min-h-[44px] flex-row items-center gap-stack active:opacity-70"><Text selectable className="flex-1 text-[15px] leading-6">{value}</Text><Text className="text-[13px] font-semibold text-primary">Copiar</Text></Pressable>
          : <Copy>{value}</Copy>}
      </Stack>)}</Card>
      {links.length ? <Row>{links.map(l=><Link key={l.url} label={l.site} url={l.url}/>)}</Row> : null}
      <SourceReferences malId={id??null} anilistId={s.anilistId || m?.id || null} official={links}/>
      {m?.provider?<Label>Ficha: {m.provider}</Label>:null}
      {!hasSynopsis && m?.description ? <Card><Title>Sinopsis</Title><TranslatedText text={m.description} source={m.provider} names={[s.title, m.title.romaji ?? "", m.title.english ?? ""]} /></Card> : null}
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
    </> : id ? <Aired done={m?.status==="FINISHED" || s.kind==="finalizado"} key={id} id={id} staff={staff} more={more} workId={s.id} ratings={episodeRatings} onRate={onEpisodeRate}/> : <Copy>Falta el identificador de MyAnimeList para consultar los episodios.</Copy>}
  </Stack>;
}


