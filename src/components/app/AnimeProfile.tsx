import { seasons } from "@/lib/artwork";
import { portraitFor, scopeKey, workPart, type WorkScope } from "@/lib/cast-scope";
import { useEffect, useState, type ReactNode } from "react";
import { details, episodeDetail, episodesForWork, episodeStaff, networks, profile, social, type Episode } from "@/lib/profile";
import type { Series } from "@/lib/types";
type Child = {children: ReactNode};
type Action = {label:string;tap:()=>void;active?:boolean};
const Stack=({children}:Child)=><div className="min-w-0 space-y-2">{children}</div>;
const Card=({children}:Child)=><div className="space-y-3 rounded-xl border bg-card p-3">{children}</div>;
const Pair=({children}:Child)=><div className="grid grid-cols-2 gap-3">{children}</div>;
const Row=({children}:Child)=><div className="flex flex-wrap items-center gap-2">{children}</div>;
const Title=({children}:Child)=><p className="text-sm font-bold">{children}</p>;
const Label=({children}:Child)=><p className="text-xs font-medium text-muted-foreground">{children}</p>;
const Copy=({children}:Child)=><p className="whitespace-pre-line text-sm leading-relaxed">{children}</p>;
const Pill=({label,tap,active}:Action)=><button type="button" aria-pressed={!!active} onClick={tap} className={"rounded-full px-3 py-2 text-xs font-semibold "+(active?"bg-primary text-primary-foreground":"bg-secondary text-secondary-foreground")}>{label}</button>;
const Link=({label,url}:{label:string;url:string})=>/^https?:\/\//i.test(url)?<a href={url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary underline">{label} ↗</a>:null;
const Portrait=({label,src}:{label:string;src?:string|undefined})=>src?<img className="aspect-[4/5] w-full rounded-xl object-cover object-top" loading="lazy" alt={label} src={src}/>:<Copy>Sin foto</Copy>;
type Media = Awaited<ReturnType<typeof profile>>;
type Member = NonNullable<Media["staff"]>["edges"][number]["node"];
type Credit = NonNullable<Media["staff"]>["edges"][number];

function PersonCard({ p, role, work, watched=0, provisional=false }: { p: Member; role: string; work?:WorkScope; watched?:number; provisional?:boolean }) {
  const [showGeneric,setShowGeneric]=useState(false);
  const portrait=work?portraitFor(work,p,watched):undefined;
  const src=portrait ? (portrait.kind==="verified"||provisional||showGeneric?portrait.image:undefined) : p.image?.large??p.image?.medium;
  return <Stack>
    <Portrait src={src} label={p.name.full} />
    {portrait?.kind==="verified"?<Link label="Diseño de esta adaptación · fuente" url={portrait.evidence}/>:portrait?<Label>Imagen general: versión anime no verificada.</Label>:null}
    {portrait?.kind==="unverified"&&portrait.image&&!provisional?<Pill label={showGeneric?"Ocultar imagen general":"Ver imagen general (no verificada)"} tap={()=>setShowGeneric(v=>!v)}/>:null}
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

function Aired({ id, aniId, staff, more, done }: { done:boolean; id?:number | null | undefined; aniId?:number | null | undefined; staff:Credit[]; more?:(()=>void)|undefined }) {
  const [page, setPage] = useState(1);
  const [list, setList] = useState<Awaited<ReturnType<typeof episodesForWork>>>();
  const [ep, select] = useState<number>();
  const [provider,setProvider]=useState<"Jikan"|"AniList">();
  const [detail, setDetail] = useState<Episode>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    fail("");
    setDetail(undefined);
    if (ep) {
      if(!id){fail("Sin enlace exacto a MAL: aún no hay sinopsis ni encuesta disponibles.");return;}
      void episodeDetail(id,ep).then(d=>{ if(active) setDetail(d); })
        .catch(()=>{if(active) fail("No se pudo cargar la sinopsis de este episodio.");});
    } else {
      setList(undefined);
      void episodesForWork({malId:id,anilistId:aniId},page,done,old=>{ if(active) setList(old); },page>1?provider:undefined).then(d=>{
        if (!active) return;
        setList(d);setProvider(d.source??"Jikan");
      }).catch(()=>{if(active) fail("No se pudieron consultar los episodios de esta obra.");});
    }
    return ()=>{ active=false; };
  },[id,aniId,page,ep,attempt,done]);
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
      {!list.items.length ? <Copy>Sin emisiones con fecha confirmada en esta fuente.</Copy> : null}
      {list.partial?<Label>AniList · solo fechas y números confirmados, sin notas ni títulos.</Label>:null}
      {list.items.map(e=><Card key={e.mal_id}>
        <Label>{[e.aired?.slice(0,10), e.score && "MAL " + e.score, e.filler && "Relleno", e.recap && "Resumen"].filter(Boolean).join(" · ")}</Label>
        <Title>{e.mal_id} · {e.title || e.title_japanese || "Sin título"}</Title>
        <Pill label="Sinopsis y producción" tap={()=>select(e.mal_id)} />
      </Card>)}
    </> : !error ? <Copy>Consultando emisiones…</Copy> : null}
  </Stack>;
}

export function AnimeProfile(props: { s: Series; fallbackMal?: number|null|undefined; hasSynopsis?: boolean|undefined; season?:number|undefined; choose?:((index:number)=>void)|undefined }) {
  const [manual, setManual] = useState(0);
  const parts = seasons(props.s);
  if (!parts.length) return <ProfileContent key={scopeKey(props.s)+"|"+props.s.id} {...props}/>;
  const index = props.season ?? manual;
  const part=workPart(props.s,parts,index);
  const anime=part.anilistId??null;
  const mal=part.malId??null;
  return <Stack>
    <Row>{parts.map((x,i)=><Pill key={i} label={x.name} tap={()=> (props.choose ?? setManual)(i)} active={index===i}/>)}</Row>
    {anime || mal ? <ProfileContent key={scopeKey({anilistId:anime,malId:mal})+"|"+index} s={{...props.s,anilistId:anime,malId:mal}} hasSynopsis={props.hasSynopsis}/>
      : <Copy>Temporada pendiente de vincular.</Copy>}
  </Stack>;
}

function ProfileContent({ s, fallbackMal, hasSynopsis }: { s: Series; fallbackMal?:number|null|undefined; hasSynopsis?:boolean|undefined }) {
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
  useEffect(()=>{
    let active = true;
    loading(true);
    fail("");
    const showData = (data:Media)=>{
      if (!active) return;
      setMedia(prev=>section==="info"?{...prev,...data}:{...(prev??data),idMal:data.idMal??prev?.idMal,id:data.id||prev?.id||0,status:data.status??prev?.status,...(section==="cast"?{characters:data.characters,castStale:data.castStale,castCheckedAt:data.castCheckedAt}:{staff:data.staff})});
      setStaff(prev => Array.from(new Map([...prev,...(data.staff?.edges ?? [])].map(x=>[x.node.id+"|"+x.role,x])).values()));
      if(data.characters)setCast(prev => Array.from(new Map([...(cp===1?[]:prev),...data.characters!.edges].map(x=>[x.node.siteUrl??String(x.node.id),x])).values()));
    };
    void profile({...s,malId:s.malId??fallbackMal??null},cp,sp,showData,section,{force:attempt>0}).then(showData).catch((e:unknown)=>{ if(active) fail(e instanceof Error ? e.message : "No se pudo consultar AniList."); })
      .finally(()=>{if(active) loading(false);});
    return ()=>{active=false;};
  },[s.id,s.anilistId,s.malId,fallbackMal,cp,sp,attempt,section]);
  const id = s.malId ?? fallbackMal ?? m?.idMal;
  const more = m?.staff?.pageInfo.hasNextPage && !busy && !error ? ()=>staffPage(n=>n+1) : undefined;
  const links = networks(m,s.id==="fruits-basket");
  return <Stack>
    <Row>{["Ficha","Seiyūs","Equipo","Episodios"].map(t=><Pill key={t} active={tab===t} label={t} tap={()=>show(t)} />)}</Row>
    {busy && !m ? <Copy>Consultando AniList…</Copy> : null}
    {error ? <Card><Copy>{error}</Copy><Pill label="Reintentar AniList" tap={()=>retry(n=>n+1)} /></Card> : null}
    {tab==="Ficha" ? <>
      <Card>{details(s,m).map(([label,value,url])=><Stack key={label}>
        <Label>{label}</Label>{url ? <Link url={url} label={value}/> : <Copy>{value}</Copy>}
      </Stack>)}</Card>
      {links.length ? <Row>{links.map(l=><Link key={l.url} label={l.site} url={l.url}/>)}</Row> : null}
      {!hasSynopsis && m?.description ? <Card><Title>Sinopsis</Title><Copy>{m.description.replace(/<[^>]+>/g,"").replace(/&amp;/g,"&")}</Copy></Card> : null}
    </> : tab==="Seiyūs" ? <>
      {m?.castStale?<Label>No se pudo renovar el reparto; se conserva la última información guardada.</Label>:null}
      {!cast.length && !busy ? <Copy>Sin reparto japonés disponible en AniList.</Copy> : null}
      {cast.map(({node,voiceActors,role})=><Card key={node.id}>
        <Pair>
          <PersonCard p={node} work={s} provisional={m?.status==="NOT_YET_RELEASED"} role={role==="MAIN" ? "Protagonista" : role==="SUPPORTING" ? "Secundario" : "Personaje"}/>
          <Stack>{voiceActors?.length ? voiceActors.map(p=><PersonCard key={p.id} p={p} role="Voz japonesa"/>) : <Copy>Voz por confirmar</Copy>}</Stack>
        </Pair>
      </Card>)}
      {m?.characters?.pageInfo.hasNextPage && !busy && !error ? <Pill label="Más personajes" tap={()=>castPage(n=>n+1)} /> : null}
    </> : tab==="Equipo" ? <>
      {!staff.length && !busy ? <Copy>Sin créditos disponibles.</Copy> : null}
      <Crew rows={staff}/>
      {more ? <Pill label="Más equipo" tap={more} /> : null}
    </> : (id||s.anilistId) ? <Aired done={m?.status==="FINISHED" || s.kind==="finalizado"} key={String(id)+"|"+s.anilistId} id={id} aniId={s.anilistId} staff={staff} more={more}/> : <Copy>Falta vincular esta obra para consultar los episodios.</Copy>}
  </Stack>;
}
