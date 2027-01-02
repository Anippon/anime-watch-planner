import { AgentWorkPanel } from "@/components/app/AgentPanel";
import { TranslatedText } from "@/components/app/TranslatedText";
import { ServiceLink } from "@/components/app/ServiceLink";
import { StudioBadge } from "@/components/app/StudioBadge";
import { CinemarkMark } from "@/components/app/CinemarkMark";
import { copyText } from "@/lib/clipboard";
import { OnePieceMark } from "@/components/app/OnePieceMark";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { editorialSynopsis } from "@/lib/catalog";
import { asSeries } from "@/lib/franchise";
import { Connections } from "@/components/app/Connections";
import { RatingPanel } from "@/components/app/RatingPanel";
import { AuditBox } from "@/components/app/AuditBox";
import { ArtworkGallery } from "@/components/app/ArtworkGallery";
import { WorkTitle } from "@/components/app/WorkTitle";
import { useWorkArtwork } from "@/components/app/useWorkArtwork";
import { exactArtworkIds, exactSeasonArtwork, hasExactRootArtwork, hasMusic, seasonFor, seasonMedia, seasons } from "@/lib/artwork";
import { AnimeProfile } from "@/components/app/AnimeProfile";
import { replacement, manualReplacement, changeSlot } from "@/lib/replacement";
import { displayTracks } from "@/lib/credits";
import { filterSeasonTracks } from "@/lib/season-music";
import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Linking, Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, Cover, fmt } from "@/components/app/parts";
import { Button } from "@/components/ui/Button";
import { RatingInput } from "@/components/ui/RatingInput";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { useStore } from "@/lib/app-store";
import { addDays, BLOCK_LABEL, DAY_NAMES, DAY_SHORT, episodeFor, hypeOf, liveOf, malOf, shortDate, seasonStartDate, streamLinkAccessibilityLabel, streamLinkLabel, streamLinks, weekday, weekStart, youtubeSearch } from "@/lib/schedule";
import { place } from "@/lib/season";
import { savedTracks, songRatingIds } from "@/lib/sources";
import type { Status } from "@/lib/types";
import { readRating, scoreColor } from "@/lib/ratings";
import { nextConfirmedAiring, artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { officialAnime } from "@/lib/mal-source";
import { hasNamedLatamStreamingLicense } from "@/lib/territorial-licenses";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="w-1/2 pb-item pr-stack">
      <Text className="text-[13px] text-muted-foreground">{label}</Text>
      <Text className="text-[15px] font-semibold">{value}</Text>
    </View>
  );
}
function validStartDate(value:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value.trim()))return false;
  const [year,month,day]=value.trim().split("-").map(Number);
  const date=new Date(Date.UTC(year!,month!-1,day!));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month!-1&&date.getUTCDate()===day;
}

export default function SeriesScreen() {
  const { id, ep, part: partParam } = useLocalSearchParams<{ id: string; ep?: string; part?: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { state, ctx, today, update, loadTracks, patchSeries, rate } = useStore();
  const film = state?.films.find(x=>x.id===id);
  const s = useMemo(()=>film && state ? asSeries(film,state,ctx.live) : state?.series.find(x=>x.id===id),[film,state,ctx.live,id]);
  const initialPart=partParam!==undefined&&/^\d+$/.test(partParam)?Number(partParam):undefined;
  const [selectedPart,selectPart] = useState<number|undefined>(initialPart);
  const [previewUrl,setPreviewUrl] = useState<string | null>(null);
  const [malPictures,setMalPictures] = useState<{id:number;urls:string[]}|null>(null);
  const watched=state?.watched[s?.id??""]??[];
  const requestedEpisode=Number(ep)||Math.max(0,...watched)+1;
  const partIndex=selectedPart??(s?seasonFor(s,requestedEpisode):0);
  const seasonPart=s?seasons(s)[partIndex]:undefined;
  const ani = seasonPart?.anilistId ?? (partIndex===0?s?.anilistId:null) ?? null;
  const malId = seasonPart?.malId ?? (ani ? ctx.live[ani]?.malId : null) ?? (partIndex===0?s?.malId:null) ?? null;
  const baseLive=s?liveOf(s,ctx):undefined;
  const live=s
    ? partIndex===0 ? seasonMedia(s,ctx.live,partIndex)??baseLive : seasonPart?.anilistId ? ctx.live[seasonPart.anilistId] : undefined
    : undefined;
  const artworkIds=s?exactArtworkIds(s,ctx.live,partIndex):{anilistId:null,malId:null};
  const artLive=s?exactSeasonArtwork(s,ctx.live,partIndex):undefined;
  const artworkCandidates=[
    artLive?.cover,
    ...(artLive?.previousCovers??[]),
    ...(s&&hasExactRootArtwork(s,partIndex)?[s.cover]:[]),
    ...(malPictures?.id===artworkIds.malId?malPictures.urls:[]),
  ].map(url=>artworkCandidate(url,artworkIds)).filter((image):image is ArtworkCandidate=>!!image);
  const artwork=useWorkArtwork(artworkIds,artworkCandidates);
  const picture=previewUrl&&artwork.images.some(image=>image.url===previewUrl)?previewUrl:artwork.selectedUrl;
  useEffect(()=>{setPreviewUrl(null);},[id,partIndex]);
  useEffect(()=>{
    const galleryId=artworkIds.malId;
    if(!galleryId){setMalPictures(null);return;}
    let active=true;
    void officialAnime(galleryId).then(item=>{
      if(active)setMalPictures({id:galleryId,urls:item?.pictures??[]});
    }).catch(()=>{if(active)setMalPictures({id:galleryId,urls:[]});});
    return()=>{active=false;};
  },[artworkIds.malId]);
  const key = malId ?? -(ani ?? 0);
  const songs = ctx.mal[key];
  const [rating, setRating] = useState(false);
  const [manualReplacementId, setManualReplacementId] = useState<string | null>(null);
  const [loadingKeys,setLoadingKeys]=useState<Record<number,boolean>>({});
  const [editingTrack,setEditingTrack]=useState<number|null>(null);
  const [startDateDraft,setStartDateDraft]=useState(today),[startDateDialog,setStartDateDialog]=useState(false);
  const [songTvDraft,setSongTvDraft]=useState("");
  const [songFullDraft,setSongFullDraft]=useState("");
  const retrying=!!loadingKeys[key];
  const retrySongs = async () => {
    if(!key||retrying)return;
    setLoadingKeys(prev=>({...prev,[key]:true}));
    try { await loadTracks(malId, ani); } catch { toast.show({message:"No se pudieron consultar canciones. Reintenta."}); } finally { setLoadingKeys(prev=>({...prev,[key]:false})); }
  };
  const needsSongs = !!s && !!key && s.kind !== "liveaction";
  const taizenStale = !!s && !!key && (!songs || (songs.failed?.includes("Taizen") ? Date.now() - (songs.checkedAt ?? 0) > 60000 : Date.now() - (songs.taizenAt ?? 0) > 7 * 86400000));
  const stale = taizenStale || (!!s && !hasMusic(s,songs) && !savedTracks(songs).length && Date.now() - (songs?.checkedAt ?? 0) > (songs?.failed?.length ? 60000 : savedTracks(songs).length ? 86400000 : 900000));
  useEffect(() => {
    if (needsSongs && stale) void retrySongs();
  }, [needsSongs, stale, loadTracks, malId, ani]);
  if (!state || !s)
    return (
      <View className="flex-1 items-center justify-center bg-background px-margin">
        <Text className="text-center text-muted-foreground">Esta serie ya no está en tu lista.</Text>
      </View>
    );
  const part = partIndex;
  const toggleFavorite=()=>{if(picture)void artwork.setFavorite(artwork.favoriteUrl===picture?null:picture);};
  const chooseSeason = (index:number) => {selectPart(index);setPreviewUrl(null);};
  const mal = part === 0 ? malOf(s, ctx) : live?.malId ? ctx.mal[live.malId] : undefined;
  const hype = hypeOf(s, ctx);
  const info = episodeFor(s, today, baseLive);
  const upcoming=nextConfirmedAiring(live?.schedule);
  const links = streamLinks(s, live);
  const savedRegionalAlt = s.regionalAltUrl ?? s.hidiveAltUrl ?? "";
  const [regionalAltDraft, setRegionalAltDraft] = useState(savedRegionalAlt);
  const [editingRegionalAlt,setEditingRegionalAlt]=useState(!savedRegionalAlt);
  const savedRegionalHost=(()=>{try{return new URL(savedRegionalAlt).hostname.replace(/^www\./i,"");}catch{return "";}})();
  // The alternative is independent of the platform shown on the card. Hide it only
  // when one of the five requested services has source-backed LATAM/Chile licensing.
  const regionalAltEligible = s.kind !== "liveaction" && !hasNamedLatamStreamingLicense(s.territorialLicenseEvidence, s.platform);
  const saveRegionalAlt = () => {
    const url = regionalAltDraft.trim();
    if (!url) { patchSeries(s.id, { regionalAltUrl: null, hidiveAltUrl: null }); setEditingRegionalAlt(true); return; }
    try { const parsed = new URL(url); if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(); }
    catch { toast.show({ message: "Ingresa una dirección HTTPS válida." }); return; }
    patchSeries(s.id, { regionalAltUrl: url });
    setEditingRegionalAlt(false);
    toast.show({ message: "Enlace alternativo guardado." });
  };
  // Agent input must never inherit the root ID for a different season.
  const exactAni=s.parts.length?seasonPart?.anilistId:s.anilistId;
  const exactMal=s.parts.length?seasonPart?.malId:s.malId;
  const exactLive=exactAni?ctx.live[exactAni]:undefined;
  const exactSongs=savedTracks(exactMal?ctx.mal[exactMal]:exactAni?ctx.mal[-exactAni]:undefined);
  const exactTitle=s.parts.length?seasonPart?.name??`Temporada ${part+1}`:s.title;
  const agentAdaptation=[s.title,exactTitle!==s.title?exactTitle:null,exactAni?`AniList ${exactAni}`:null,exactMal?`MAL ${exactMal}`:null].filter(Boolean).join(" · ");
  const synopsisEs=editorialSynopsis(malId);
  const total = s.totalEpisodes ?? live?.episodes ?? null;
  const week = weekStart(today);
  const hasDelay = s.delays.includes(week);
  const fruitsSeasonNames = ["1st Season", "2nd Season", "The Final"];
  const selectedSeasonName = s.id === "fruits-basket" ? fruitsSeasonNames[part] : null;
  const partStart = s.id === "fruits-basket" ? seasonStartDate(s, part) : s.premiere;
  const allThemes = displayTracks(s, savedTracks(songs));
  const themes = s.id === "fruits-basket" ? filterSeasonTracks(allThemes, part) : allThemes;
  const beginSongLinkEdit = (index:number) => {
    const theme=themes[index];
    if(!theme)return;
    setEditingTrack(index);
    setSongTvDraft(theme.tvUrl??"");
    setSongFullDraft(theme.fullUrl??"");
  };
  const saveSongLinks = (theme:typeof themes[number]) => {
    const validate=(value:string) => {
      const url=value.trim();
      if(!url)return null;
      try { const parsed=new URL(url); if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error(); return url; }
      catch { return false; }
    };
    const tvUrl=validate(songTvDraft);
    const fullUrl=validate(songFullDraft);
    if(tvUrl===false||fullUrl===false){toast.show({message:"Usa enlaces HTTPS válidos, sin usuario ni contraseña."});return;}
    const sameSequence=(a:string,b:string)=>a.slice(0,2).toUpperCase()===b.slice(0,2).toUpperCase()&&Number(a.match(/\\d+/)?.[0]??1)===Number(b.match(/\\d+/)?.[0]??1);
    const titleKey=(value:string)=>value.trim().toLocaleLowerCase();
    const index=s.themes.findIndex(item=>sameSequence(item.kind,theme.kind)&&(
      (theme.original&&[item.title,item.original].some(value=>value&&titleKey(value)===titleKey(theme.original!)))||
      [item.title,item.original].some(value=>value&&titleKey(value)===titleKey(theme.title))||
      (theme.artist&&item.artist===theme.artist)
    ));
    const updated=[...s.themes];
    const entry={...theme,tvUrl:tvUrl||null,fullUrl:fullUrl||null};
    if(index>=0)updated[index]={...updated[index]!,tvUrl:tvUrl||null,fullUrl:fullUrl||null};
    else updated.push(entry);
    patchSeries(s.id,{themes:updated});
    setEditingTrack(null);
    toast.show({message:"Enlaces de canción guardados en este teléfono."});
  };
  const automaticPick = replacement(state, s, ctx, today, rating);
  const manualPick = manualReplacementId ? manualReplacement(state, s, ctx, today, manualReplacementId) : null;
  const pick = manualPick ?? automaticPick;
  const bankOptions = state.series.filter(item => item.status === "banca" && item.id !== s.id);
  const preview = pick ? pick.series.title + " · " + pick.reason : "Sin series estrenadas disponibles para ese cupo";
  const setStatus = (status: Status) => {
    const before = { status: s.status, days: s.days, block: s.block, premiere: s.premiere, manualReplacementWait:s.manualReplacementWait };
    const undo = { label: "Deshacer", onPress: () => patchSeries(s.id, before) };
    if (status === "plan") {
      if(s.kind==="finalizado") { setStartDateDraft(today);setStartDateDialog(true);return; }
      const p = place(state, s, today, ctx);
      patchSeries(s.id, { status: p.status, days: p.days, block: p.block, premiere: p.premiere, manualReplacementWait:false });
      toast.show({ message: p.status === "plan" ? `En calendario: ${p.days.map((d) => DAY_NAMES[d]).join(", ")}` : "No hay cupo libre: quedó en la banca", action: undo });
    } else {
      const move = changeSlot(s, pick, { status, ...(status === "descartado" ? { days: [], discardReason: "Descartada manualmente" } : status === "banca" ? { days: [], manualReplacementWait:false } : {}) });
      update(move.apply);
      const note = status === "banca" ? "Movida a la banca" : "Descartada";
      toast.show({ message: s.status === "plan" && s.kind === "simulcast" ? move.message : note,
        action: { label: "Deshacer", onPress: () => update(move.undo) } });
    }
  };

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}>
      <View className="flex-row gap-item">
        <Cover expandable src={picture} title={s.title} className="h-[150px] w-[104px]" />
        <View className="flex-1 gap-inline">
          <Chip tone="warn">{s.platform}</Chip>
          <WorkTitle romaji={artLive?.titleRomaji} english={artLive?.titleEnglish} fallback={s.title} primaryClassName="text-[19px] font-extrabold leading-[23px]" secondaryClassName="text-[13px] text-muted-foreground" />
          <Text className="text-[15px] text-muted-foreground">{[s.category, partStart ? `${s.id === "fruits-basket" ? "comienza" : "estrena"} ${shortDate(partStart)}` : s.premiereNote].filter(Boolean).join(" · ")}</Text>
          <Text className="text-[15px] text-muted-foreground">
            {film ? (film.watched ? "Vista" : "Pendiente") : (total ? `${total} episodios` : "Episodios por confirmar")+" · "+(state.watched[s.id] ?? []).length+" vistos"}
          </Text>
          {s.kind==="simulcast" ? (upcoming ? <AiringCountdown {...upcoming} header streamingConfirmed={links.some((link) => link.direct && !link.manual)} /> : <Text className="text-[12px] text-muted-foreground">Próxima emisión: horario por confirmar</Text>) : null}
        </View>
      </View>
      <View className="flex-row flex-wrap gap-stack">
        {links.map((l) => (
          <ServiceLink key={l.site} service={l.manual?"Manual":l.site} url={l.url} label={streamLinkLabel(l)} accessibilityLabel={streamLinkAccessibilityLabel(l,s.title)} />
        ))}
      </View>
      {film?.cinemarkIquique?<CinemarkMark/>:null}
      {regionalAltEligible ? (
        <View className="gap-item rounded-xl border border-amber-500/40 p-3">
          <Text className="font-bold">Enlace alternativo de streaming</Text>
          <Text className="text-[12px] text-muted-foreground">Para títulos que no están disponibles en Crunchyroll, Netflix, Prime Video, Disney+ o HBO Max en LATAM. Aunque exista en otro servicio, conserva este enlace alternativo editable.</Text>
          {savedRegionalAlt && !editingRegionalAlt ? (
            <View className="flex-row items-center gap-2 rounded-xl border border-border bg-card p-2">
              <Pressable accessibilityRole="link" accessibilityLabel={`Abrir ${savedRegionalHost || "enlace externo"}`} onPress={()=>void Linking.openURL(savedRegionalAlt).catch(()=>toast.show({message:"No se pudo abrir el enlace."}))} className="flex-1 flex-row items-center gap-3 rounded-lg p-2">
                <View className="h-10 w-10 items-center justify-center rounded-lg bg-secondary"><OnePieceMark size={36}/></View>
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="font-semibold">{savedRegionalHost || "Sitio externo"}</Text>
                  <Text className="text-[12px] text-muted-foreground">Enlace guardado · Abrir sitio</Text>
                </View>
              </Pressable>
              <Button variant="ghost" onPress={()=>setEditingRegionalAlt(true)}>Editar</Button>
            </View>
          ) : null}
          {editingRegionalAlt ? <>
            <TextInput
              value={regionalAltDraft}
              onChangeText={setRegionalAltDraft}
              placeholder="https://…"
              placeholderTextColor="#888"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              className="rounded-lg border border-border bg-card px-3 py-3 text-foreground"
            />
            <Button onPress={saveRegionalAlt}>{savedRegionalAlt ? "Guardar cambios" : "Guardar enlace"}</Button>
          </> : null}
        </View>
      ) : null}

      <View className="flex-row flex-wrap">
        <Fact label="Director" value={s.director || "Por confirmar"} />
        {!film && <><Fact label="Días para ver" value={s.days.length ? s.days.map((d) => DAY_SHORT[d]).join(", ") : "Sin asignar"} />
        <Fact label="Bloque" value={BLOCK_LABEL[s.block]} /></>}
        <Fact label="Seguidores" value={`${fmt(hype.value)} ${hype.source}`} />
        <Fact label="Nota" value={mal?.score ? `${mal.score} MAL` : live?.score ? `${live.score}/100` : "—"} />
      </View>
      {(s.studio || live?.studio) ? <View className="pt-1"><StudioBadge malId={live?.malId ?? s.malId} name={s.studio || live?.studio}/></View> : null}
      {synopsisEs || live?.synopsis ? (
        <View className="gap-item">
          <Text className="text-lg font-bold">Sinopsis</Text>
          <TranslatedText text={live?.synopsis} spanish={synopsisEs} source="AniList" names={[s.title, live?.title ?? "", ...(live?.aliases ?? [])]} />
        </View>
      ) : null}
      {live?.genres.length ? <Text className="text-[15px] text-muted-foreground">{live.genres.join(" · ")}</Text> : null}
      <ArtworkGallery
        images={artwork.images}
        title={live?.titleRomaji||live?.titleEnglish||s.title}
        selectedUrl={picture}
        favoriteUrl={artwork.favoriteUrl}
        rotateDaily={artwork.rotateDaily}
        onSelect={setPreviewUrl}
        onToggleFavorite={toggleFavorite}
        onToggleRotation={()=>{setPreviewUrl(null);void artwork.setRotateDaily(!artwork.rotateDaily);}}
      />
      {s.kind !== "liveaction" ? <AgentWorkPanel key={`${agentAdaptation}:${exactMal??0}:${exactAni??0}`} work={{title:s.title,adaptation:agentAdaptation,ids:{mal:exactMal??undefined,anilist:exactAni??undefined},synopsis:exactLive?.synopsis??undefined,evidence:[{source:"Identidad de la adaptación seleccionada",text:agentAdaptation},{source:"AniList (ID de adaptación)",text:[exactLive?.title,exactLive?.episodes?`${exactLive.episodes} episodios`:null,exactLive?.synopsis].filter(Boolean).join(" · ")},{source:"Canciones guardadas por ID exacto",text:exactSongs.map(t=>`${t.kind}: ${t.title} — ${t.artist}`).join("; ")}]}}/> : null}
      {s.kind !== "liveaction" ? <AnimeProfile season={part} choose={chooseSeason} key={s.id} s={s} fallbackMal={live?.malId} hasSynopsis={!!(synopsisEs||live?.synopsis)} episodeRatings={state.ratings} onEpisodeRate={(episode, score) => rate("episode", `${s.id}:${episode}`, score)} /> : null}
      {s.notes ? <Text className="text-[15px] text-muted-foreground">{s.notes}</Text> : null}

      <View className="gap-stack">
        <Text className="text-[17px] font-bold">Opening / ending</Text>
        {needsSongs && retrying ? (
          <Text className="text-muted-foreground">Cargando canciones…</Text>
        ) : needsSongs && songs?.failed?.length ? (
          <Pressable accessibilityRole="button" onPress={() => void retrySongs()} className="p-item">
            <Text>No se pudo consultar {songs.failed.join(" y ")}. Reintentar</Text>
          </Pressable>
        ) : !themes.length ? (
          <Text>{needsSongs ? "Las fuentes consultadas no devolvieron canciones." : "Falta vincular esta serie con MAL o AniList."}</Text>
        ) : null}
        {needsSongs && !retrying && !songs?.failed?.length ? (
          <Pressable accessibilityRole="button" className="p-item" onPress={() => void retrySongs()}>
            <Text className="text-primary">Actualizar canciones</Text>
          </Pressable>
        ) : null}
        {themes.map((t, i) => {
          const songIds = songRatingIds(s.id, t);
          const songId = songIds.find((id) => readRating(state, "song", id) != null) ?? songIds[0]!;
          const mine = readRating(state, "song", songId);
          return (
            <View key={`${t.kind}-${i}`} className="gap-stack rounded-control bg-card p-item">
              <View>
                <Pressable accessibilityRole="button" accessibilityLabel={"Copiar título de canción "+t.kind+": "+t.title} onPress={()=>void copyText(t.title)} className="min-h-[44px] flex-row items-center gap-stack">
                  <Text className="flex-1 text-[15px] font-semibold"><Text className="text-[15px] font-semibold text-primary">{t.kind}</Text> · {t.title}</Text>
                  <Text className="text-[12px] font-semibold text-primary">Copiar</Text>
                </Pressable>
                {t.original && t.original !== t.title ? <Pressable accessibilityRole="button" accessibilityLabel={"Copiar título original de canción: "+t.original} onPress={()=>void copyText(t.original!)} className="min-h-[44px] flex-row items-center gap-stack"><Text className="flex-1 text-[13px] text-muted-foreground">Título original · fuente: {t.original}</Text><Text className="text-[12px] font-semibold text-primary">Copiar</Text></Pressable> : null}
                {t.artist?<Pressable accessibilityRole="button" accessibilityLabel={"Copiar artista de la fuente: "+t.artist} onPress={()=>void copyText(t.artist)} className="min-h-[44px] flex-row items-center gap-stack"><Text className="flex-1 text-[13px] text-muted-foreground">Artista · nombre de la fuente: {t.artist}</Text><Text className="text-[12px] font-semibold text-primary">Copiar</Text></Pressable>:null}
                {t.artistOriginal&&t.artistOriginal!==t.artist?<Pressable accessibilityRole="button" accessibilityLabel={"Copiar escritura original del artista: "+t.artistOriginal} onPress={()=>void copyText(t.artistOriginal!)} className="min-h-[44px] flex-row items-center gap-stack"><Text className="flex-1 text-[13px] text-muted-foreground">Artista · escritura original: {t.artistOriginal}</Text><Text className="text-[12px] font-semibold text-primary">Copiar</Text></Pressable>:null}
                <Text className="text-[13px] text-muted-foreground">{[t.season,Object.keys(t.sources??{}).join(" + ")].filter(Boolean).join(" · ")}</Text>
              </View>
              {/* Las diez estrellas van en su propia fila para que los botones TV/Full nunca las tapen. */}
              <View className="flex-row items-center justify-between">
                <Text className="text-[13px] text-muted-foreground">Mi nota</Text>
                <Text className="text-[15px] font-bold" style={{ color: scoreColor(mine) }}>{mine ?? "—"}/10</Text>
              </View>
              <AuditBox name={`song-stars-${i}`} group={`song-${i}`}>
                <RatingInput value={mine ?? 0} max={10} half accessibilityLabel={"Nota de " + t.title} onChange={(score) => rate("song", songId, score)} size={22} gap={4} />
              </AuditBox>
              <AuditBox name={`song-links-${i}`} group={`song-${i}`} className="flex-row gap-stack">
                <ServiceLink stretch forceLabel accessibilityLabel={`${t.kind} ${t.title}: versión TV${t.tvUrl ? "" : " (buscar)"}`} url={t.tvUrl ?? youtubeSearch(`${s.title} ${t.kind} ${t.title} ${t.artist} TV size`)} label={t.tvUrl ? "Versión TV" : "Buscar versión TV"} />
                <ServiceLink stretch forceLabel accessibilityLabel={`${t.kind} ${t.title}: versión completa${t.fullUrl ? "" : " (buscar)"}`} url={t.fullUrl ?? youtubeSearch(`${t.title} ${t.artist} full`)} label={t.fullUrl ? "Versión Full" : "Buscar versión Full"} />
              </AuditBox>
              {t.sourceUrl ? <Button variant="ghost" onPress={()=>void Linking.openURL(t.sourceUrl!).catch(()=>undefined)}>Abrir enlace de canción</Button> : null}
              {editingTrack===i ? <View className="gap-inline rounded-lg border border-border p-3">
                <Text className="text-[13px] text-muted-foreground">Guarda enlaces HTTPS de versiones oficiales o que tengas autorización para usar. Si quedan vacíos, los botones seguirán ofreciendo búsqueda.</Text>
                <Text className="text-[13px] font-semibold">Enlace versión TV</Text>
                <TextInput value={songTvDraft} onChangeText={setSongTvDraft} placeholder="https://…" placeholderTextColor="#888" autoCapitalize="none" autoCorrect={false} keyboardType="url" className="rounded-lg border border-border bg-background px-3 py-3 text-foreground" />
                <Text className="text-[13px] font-semibold">Enlace versión Full</Text>
                <TextInput value={songFullDraft} onChangeText={setSongFullDraft} placeholder="https://…" placeholderTextColor="#888" autoCapitalize="none" autoCorrect={false} keyboardType="url" className="rounded-lg border border-border bg-background px-3 py-3 text-foreground" />
                <View className="flex-row gap-inline"><Button className="flex-1" onPress={()=>saveSongLinks(t)}>Guardar enlaces</Button><Button className="flex-1" variant="tinted" onPress={()=>setEditingTrack(null)}>Cancelar</Button></View>
              </View> : <Button variant="ghost" onPress={()=>beginSongLinkEdit(i)}>Editar enlaces TV / Full</Button>}
            </View>
          );
        })}
      </View>

      {!film && <View className="rounded-control bg-card p-item">
        <Text className={info?.delayed ? "text-[14px] font-bold text-amber-300 dark:text-amber-300" : "text-[14px] font-bold text-primary"}>
          {!info ? (s.status === "plan" ? "Hoy no toca (sin estrenar o terminada)" : "Fuera del calendario") : info.delayed ? `Retrasado esta semana${info.nextAir ? ` · vuelve el ${shortDate(info.nextAir)}` : ""}` : `Episodio ${info.ep} · ${info.estimated ? "previsto" : "confirmado por emisión"}`}
        </Text>
        <Text className="mt-inline text-[13px] text-muted-foreground">{live?.schedule.length ? "Las fechas vienen de la emisión real; los retrasos se avisan solos." : "Sin emisión confirmada aún: el número se calcula desde el estreno."}</Text>
        {s.kind !== "finalizado" && !live?.schedule.length ? (
          <Button variant="tinted" className="mt-item" onPress={() => patchSeries(s.id, { delays: hasDelay ? s.delays.filter((w) => w !== week) : [...s.delays, week] })}>
            {hasDelay ? "Quitar retraso de esta semana" : "Anotar retraso esta semana"}
          </Button>
        ) : null}
      </View>}

      <Connections key={s.id+"-"+part} s={{...s,malId}} ani={ani}/>
      <RatingPanel state={state} target="series" id={s.id} onRate={(category, score) => rate("series", s.id, score, category)} />
      {seasons(s).length > 1 ? <RatingPanel compact state={state} target="season" id={`${s.id}:${part}`} onRate={(category, score) => rate("season", `${s.id}:${part}`, score, category)} /> : null}

      {!film && s.status === "plan" ? <View className="gap-stack rounded-control bg-card p-item">
        <Text className="font-bold">Días de visionado</Text>
        <Text className="text-[13px] text-muted-foreground">Puedes ajustar esta serie desde el teléfono. Si el cupo se supera, el calendario la mostrará como excedente sin borrar tus datos.</Text>
        <View className="flex-row flex-wrap gap-stack">
          {DAY_SHORT.map((label, day) => <Pressable key={day} accessibilityRole="checkbox" accessibilityState={{ checked: s.days.includes(day) }} onPress={() => patchSeries(s.id, { days: s.days.includes(day) ? s.days.filter(d => d !== day) : [...s.days, day].sort((a, b) => a - b) })} className={s.days.includes(day) ? "rounded-control bg-primary px-3 py-2" : "rounded-control bg-secondary px-3 py-2"}><Text className={s.days.includes(day) ? "text-primary-foreground font-bold" : "font-semibold"}>{label}</Text></Pressable>)}
        </View>
      </View> : null}

      {!film && <View className="gap-stack">
        {s.status === "plan" && s.kind === "simulcast" ? <View className="gap-stack rounded-control bg-card p-item">
          <Text className="font-bold">Si liberas este cupo</Text>
          <Text>{preview}</Text>
          {pick?.waiting && pick.premiere ? <Text className="text-[13px] text-muted-foreground">Estrena el {shortDate(pick.premiere)}. El cupo esperará hasta esa fecha y no aparecerá antes en los episodios del día.</Text> : null}
          <Button variant="tinted" onPress={()=>{setManualReplacementId(null);setRating(v=>!v);}}>{rating ? "Usar popularidad MAL" : "Preferir nota MAL"}</Button>
          {bankOptions.length ? <View className="gap-inline">
            <Text className="text-[13px] font-semibold">Elegir manualmente desde la banca</Text>
            {bankOptions.map(item => {
              const itemPick = manualReplacement(state, s, ctx, today, item.id);
              return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: manualReplacementId === item.id }} onPress={() => setManualReplacementId(manualReplacementId === item.id ? null : item.id)} className={manualReplacementId === item.id ? "rounded-control bg-primary px-3 py-2" : "rounded-control bg-secondary px-3 py-2"}>
                <Text className={manualReplacementId === item.id ? "text-primary-foreground font-bold" : "font-semibold"}>{item.title}{itemPick?.waiting && itemPick.premiere ? " · Estrena el " + shortDate(itemPick.premiere) : ""}</Text>
              </Pressable>;
            })}
          </View> : null}
        </View> : null}
        {s.status !== "plan" ? <Button onPress={() => setStatus("plan")}>Poner en el calendario</Button> : null}
        {s.status !== "banca" ? <Button variant="tinted" onPress={() => setStatus("banca")}>Mover a la banca</Button> : null}
        {s.status !== "descartado" ? <Button variant="ghost" onPress={() => setStatus("descartado")}>Descartar</Button> : null}
      </View>}
      {themes.some(theme=>theme.sources?.Taizen) ? <Pressable accessibilityRole="link" onPress={()=>void Linking.openURL("https://taizen.moe").catch(()=>undefined)} className="items-center py-item"><Text className="text-[12px] text-muted-foreground">Data from Taizen</Text></Pressable> : null}
      <Modal visible={startDateDialog} transparent animationType="fade" onRequestClose={()=>setStartDateDialog(false)}>
        <View className="flex-1 justify-center bg-black/60 p-margin">
          <View className="gap-stack rounded-control bg-card p-item">
            <Text className="text-[18px] font-bold">¿Desde qué día la empiezas?</Text>
            <Text className="text-muted-foreground">La fecha define el primer episodio al volver a poner esta serie finalizada en el calendario.</Text>
            <TextInput accessibilityLabel="Fecha de inicio de visionado" value={startDateDraft} onChangeText={setStartDateDraft} placeholder="AAAA-MM-DD" keyboardType="numbers-and-punctuation" className="rounded-control bg-secondary px-4 py-3 text-foreground"/>
            <View className="flex-row gap-inline">
              <Button variant="tinted" onPress={()=>setStartDateDraft(today)}>Hoy</Button>
              <Button variant="tinted" onPress={()=>setStartDateDraft(addDays(today,(7-weekday(today))%7||7))}>Próximo lunes</Button>
            </View>
            {!validStartDate(startDateDraft)?<Text className="text-[13px] text-destructive">Escribe una fecha válida como 2027-01-04.</Text>:null}
            <View className="flex-row gap-inline">
              <Button variant="tinted" onPress={()=>setStartDateDialog(false)}>Cancelar</Button>
              <View className="flex-1"><Button disabled={!validStartDate(startDateDraft)} onPress={()=>{
                const planned=place(state,{...s,premiere:startDateDraft},today,ctx);
                patchSeries(s.id,{status:planned.status,days:planned.days,block:planned.block,premiere:startDateDraft,manualReplacementWait:false});
                setStartDateDialog(false);
                toast.show({message:planned.status==="plan"?`En calendario desde ${startDateDraft}: ${planned.days.map(day=>DAY_NAMES[day]).join(", ")}`:"No hay cupo libre: quedó en la banca"});
              }}>Agregar desde esa fecha</Button></View>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}


