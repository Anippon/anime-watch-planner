import { useState, type ReactNode } from "react";
import { addWork, extraType, filmProgress, findWork, linksFor, potentialParents } from "@/lib/franchise";
import { relatedWorks, type Relation } from "@/lib/profile";
import { linkedFridays, FILM_LABEL } from "@/lib/schedule";
import { useStore } from "@/lib/app-store";
import type { Series } from "@/lib/types";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/components/ui/Text";
const Box=({children}:{children:ReactNode})=><View className="gap-stack rounded-control bg-card p-item">{children}</View>;
const Note=({children}:{children:ReactNode})=><Text className="text-[14px]">{children}</Text>;
const Action=({label,tap}:{label:string;tap:()=>void})=><Pressable accessibilityRole="button" className="rounded-control bg-secondary p-item" onPress={tap}><Text className="font-semibold text-primary">{label}</Text></Pressable>;

export function Connections({s,ani}:{s:Series;ani?:number|null}) {
  const {state,ctx,update,today,patchFilm}=useStore();
  const router=useRouter();
  const go=(id:string)=>router.push(`/serie/${id}`);
  const [rows,setRows]=useState<Relation[]>([]);
  const [message,setMessage]=useState("");
  const [editing,edit]=useState(false);
  if(!state) return null;
  const film=state.films.find(f=>f.id===s.id);
  const dates=linkedFridays(state,ctx,today);
  const related=linksFor(state,s.id);
  const load=async()=>{
    if(!ani) return;
    setMessage("Consultando AniList…");
    try{
      const result=(await relatedWorks(ani)).filter(r=>findWork(state,r.node.id)?.id!==s.id);
      setRows(result);
      setMessage(result.length ? "Elige solo las obras que quieras añadir. Las series van a la banca y los extras al viernes posterior." : "Sin otras obras vinculadas en AniList.");
    }catch{setMessage("No se pudo consultar AniList. Vuelve a intentar.");}
  };
  const count = s.totalEpisodes ?? 1;
  const parent=film?.afterId ?? s.relatedTo;
  return <Box>
    <Note>Orden de visionado</Note>
    {film && <>
      <Note>{film.watched ? "Vista · "+(film.date ?? "sin fecha") : dates.has(film.id) ? "Viernes previsto · "+dates.get(film.id) : film.afterId ? "En espera de la obra anterior" : "Rotación de los viernes"}</Note>
      <Action label={film.watched?"Desmarcar vista":"Marcar como vista"} tap={()=>patchFilm(film.id,{watched:!film.watched,date:film.watched?null:today})}/>
      {count>1 && <>
        <Note>{film.watched ? count : film.seenEpisodes?.length ?? 0} de {count} episodios vistos</Note>
        {Array.from({length:count},(_,i)=>i+1).map(ep=><Action key={ep} label={(film.watched || film.seenEpisodes?.includes(ep) ? "✓ " : "○ ")+"Episodio "+ep} tap={()=>patchFilm(film.id,filmProgress(film,count,ep,today))}/>)}
      </>}
      <Action label={editing?"Cerrar selección":"Ver después de…"} tap={()=>edit(!editing)}/>
      {editing && <>
        <Action label="Sin vínculo · rotación normal" tap={()=>{patchFilm(film.id,{afterId:null});edit(false);}}/>
        {potentialParents(state,film.id).map(x=><Action key={x.id} label={x.title} tap={()=>{patchFilm(film.id,{afterId:x.id});edit(false);}}/>)}
      </>}
    </>}
    {!film && <>
      <Action label={editing?"Cerrar colección":"Vincular una obra de mi colección"} tap={()=>edit(!editing)}/>
      {editing && state.films.map(x=><Action key={x.id}
        label={x.title+(x.afterId===s.id?" · Quitar vínculo":x.afterId?" · Cambiar vínculo":" · Ver después")}
        tap={()=>{patchFilm(x.id,{afterId:x.afterId===s.id ? null : s.id});edit(false);}}/>)}
    </>}
    {related.map(x=>{
      const label=x.id===parent?"Anterior":("kind" in x ? "Serie" : FILM_LABEL[x.type]);
      const status="kind" in x ? (x.finishedOn ? " · Completada" : "") : x.watched ? " · Vista" : dates.has(x.id)?" · "+dates.get(x.id):"";
      return <Action key={x.id} label={label+" · "+x.title+status+" ›"} tap={()=>go(x.id)}/>;
    })}
    {ani ? <Action label="Explorar obras relacionadas" tap={()=>void load()}/> : null}
    {message ? <Note>{message}</Note>:null}
    {rows.map(r=>{
      const n=r.node, current=findWork(state,n.id);
      const type=extraType(n.format);
      const title=n.title.english || n.title.romaji || "Título por confirmar";
      const label=current ? "Abrir" : type ? "Añadir después · "+FILM_LABEL[type] : "Añadir a banca";
      return <Action key={n.id} label={label+" · "+title+" ("+r.relationType+")"} tap={()=>{
        if(current) go(current.id);
        else update(st=>addWork(st,s.id,r));
      }}/>;
    })}
  </Box>;
}
