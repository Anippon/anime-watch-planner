import { useState, type ReactNode } from "react";
import { filmProgress, linksFor, potentialParents } from "@/lib/franchise";
import { catalogRelations, relationLabel, workKey, type WorkRelation } from "@/lib/catalog";
import { linkedFridays, FILM_LABEL } from "@/lib/schedule";
import { useStore } from "@/lib/app-store";
import type { Series } from "@/lib/types";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/components/ui/Text";
const Box=({children}:{children:ReactNode})=><View className="gap-inline rounded-control bg-card p-item">{children}</View>;
const Note=({children}:{children:ReactNode})=><Text className="text-[12px]">{children}</Text>;
const Action=({label,tap}:{label:string;tap:()=>void})=><Pressable accessibilityRole="button" className="rounded-control bg-secondary px-3 py-2 min-h-[44px] justify-center" onPress={tap}><Text className="text-[13px] font-semibold text-primary">{label}</Text></Pressable>;

export function Connections({s,ani}:{s:Series;ani?:number|null}) {
  const {state,ctx,today,patchFilm}=useStore();
  const router=useRouter();
  const go=(id:string)=>router.push(`/serie/${id}`);
  const [rows,setRows]=useState<WorkRelation[]>([]);
  const [message,setMessage]=useState("");
  const [editing,edit]=useState(false);
  const [busy,setBusy]=useState(false);
  if(!state) return null;
  const film=state.films.find(f=>f.id===s.id);
  const dates=linkedFridays(state,ctx,today);
  const related=linksFor(state,s.id);
  const load=async()=>{
    if((!ani&&!s.malId)||busy) return;
    setBusy(true);setMessage("Consultando obras relacionadas…");
    try{
      const result=await catalogRelations({anilistId:ani??s.anilistId,malId:s.malId});
      setRows(result);
      setMessage(result.length ? "" : "No hay relaciones registradas en la fuente consultada.");
    }catch{setMessage("No se pudieron consultar las relaciones. Reintenta.");}
    finally{setBusy(false);}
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
      <Action label={editing?"Cerrar colección":"Editar vínculos de mi calendario"} tap={()=>edit(!editing)}/>
      {editing && state.films.map(x=><Action key={x.id}
        label={x.title+(x.afterId===s.id?" · Quitar vínculo":x.afterId?" · Cambiar vínculo":" · Ver después")}
        tap={()=>{patchFilm(x.id,{afterId:x.afterId===s.id ? null : s.id});edit(false);}}/>)}
    </>}
    {related.map(x=>{
      const label=x.id===parent?"Anterior":("kind" in x ? "Serie" : FILM_LABEL[x.type]);
      const status="kind" in x ? (x.finishedOn ? " · Completada" : "") : x.watched ? " · Vista" : dates.has(x.id)?" · "+dates.get(x.id):"";
      return <Action key={x.id} label={label+" · "+x.title+status+" ›"} tap={()=>go(x.id)}/>;
    })}
    <Note>Obras de la franquicia · consulta independiente del calendario</Note>
    {ani || s.malId ? <Action label={busy?"Consultando…":"Consultar obras relacionadas"} tap={()=>void load()}/> : null}
    {message ? <Note>{message}</Note>:null}
    {rows.map(r=><Action key={workKey(r.work)+"|"+r.relation} label={relationLabel(r.relation)+" · "+r.work.title+" ›"}
      tap={()=>router.push({pathname:"/obra/[key]",params:{key:workKey(r.work),title:r.work.title,relation:r.relation,from:s.title}})}/>)}
  </Box>;
}

