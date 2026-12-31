import { asSeries } from "@/lib/franchise";
import { Connections } from "@/components/app/Connections";
import { exactArtworkIds, exactSeasonArtwork, hasExactRootArtwork, hasMusic, seasonFor, seasonMedia, seasons } from "@/lib/artwork";
import { artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { AnimeProfile } from "@/components/app/AnimeProfile";
import { AiringCountdown } from "@/components/app/AiringCountdown";
import { ServiceLink } from "@/components/app/ServiceLink";
import { WorkArtworkGallery } from "@/components/app/WorkArtworkGallery";
import { WorkTitle } from "@/components/app/WorkTitle";
import { useWorkArtwork } from "@/components/app/useWorkArtwork";
import { replacement, changeSlot } from "@/lib/replacement";
import { displayTracks } from "@/lib/credits";
import { ExternalLink, Music, Pencil, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BLOCK_LABEL, DAY_NAMES, DAY_SHORT, episodeFor, hypeOf, liveOf, malOf, PLATFORMS, shortDate, streamLinkAccessibilityLabel, streamLinkLabel, streamLinks, weekStart, youtubeSearch } from "@/lib/schedule";
import { place } from "@/lib/season";
import { fetchTracks, savedTracks } from "@/lib/sources";
import { officialPictures } from "@/lib/profile";
import { useStore } from "@/lib/store";
import type { Block, MalInfo, Series, Status } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Badge, Cover, fmt } from "./parts";

const STATUS_ES: Record<string, string> = { NOT_YET_RELEASED: "Anunciado", RELEASING: "En emisión", FINISHED: "Finalizado", CANCELLED: "Cancelado", HIATUS: "En pausa" };
const KIND_ES: Record<Series["kind"], string> = { simulcast: "Simulcast", finalizado: "Serie finalizada", liveaction: "Live action" };
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="font-semibold">{children}</p>
    </div>
  );
}

function EditForm({ series, onDone, pick }: { pick: ReturnType<typeof replacement>; series: Series; onDone: () => void }) {
  const { patchSeries, update, openDetail } = useStore();
  const [f, setF] = useState(series);
  const set = <K extends keyof Series>(k: K, v: Series[K]) => setF((p) => ({ ...p, [k]: v }));
  const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
  const platforms = PLATFORMS.includes(f.platform) ? PLATFORMS : [f.platform, ...PLATFORMS];
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.title.trim()) {
          toast.error("Ponle un título a la serie.");
          return;
        }
        if (f.status === "plan" && f.days.length === 0) {
          toast.error("Elige al menos un día para verla.");
          return;
        }
        const patch = { ...f, title: f.title.trim() };
        if (series.status === "plan" && f.status !== "plan" && series.kind === "simulcast") {
          const move = changeSlot(series, pick, patch);
          update(move.apply);
          toast(move.message);
        } else {
          patchSeries(series.id, patch);
          toast.success("Cambios guardados");
        }
        onDone();
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="e-title">Título</Label>
        <Input id="e-title" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={160} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Estado</Label>
          <Select value={f.status} onValueChange={(v) => set("status", v as Status)}>
            <SelectTrigger aria-label="Estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="plan">En calendario</SelectItem>
              <SelectItem value="banca">Banca</SelectItem>
              <SelectItem value="descartado">Descartada</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Tipo</Label>
          <Select value={f.kind} onValueChange={(v) => set("kind", v as Series["kind"])}>
            <SelectTrigger aria-label="Tipo"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(KIND_ES) as Series["kind"][]).map((k) => (
                <SelectItem key={k} value={k}>{KIND_ES[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Días en que la ves</Label>
        <div className="grid grid-cols-7 gap-1.5">
          {DAY_SHORT.map((d, i) => {
            const on = f.days.includes(i);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={DAY_NAMES[i]}
                onClick={() => set("days", on ? f.days.filter((x) => x !== i) : [...f.days, i].sort())}
                className={cn("h-11 rounded-xl border text-sm font-semibold", on ? "border-primary bg-primary text-primary-foreground" : "bg-secondary")}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Bloque (sáb. y dom.)</Label>
          <Select value={f.block} onValueChange={(v) => set("block", v as Block)}>
            <SelectTrigger aria-label="Bloque"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(BLOCK_LABEL) as Block[]).map((b) => (
                <SelectItem key={b} value={b}>{BLOCK_LABEL[b]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Plataforma</Label>
          <Select value={f.platform} onValueChange={(v) => set("platform", v)}>
            <SelectTrigger aria-label="Plataforma"><SelectValue /></SelectTrigger>
            <SelectContent>
              {platforms.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="e-prem">{f.kind === "finalizado" ? "Empiezo a verla" : "Estreno"}</Label>
          <Input id="e-prem" type="date" value={f.premiere ?? ""} onChange={(e) => set("premiere", e.target.value || null)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="e-total">Episodios totales</Label>
          <Input id="e-total" inputMode="numeric" value={f.totalEpisodes ?? ""} onChange={(e) => set("totalEpisodes", num(e.target.value))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="e-start">Primer episodio</Label>
          <Input id="e-start" inputMode="numeric" value={f.startEpisode} onChange={(e) => set("startEpisode", Math.max(1, num(e.target.value) ?? 1))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="e-hype">Hype (seguidores)</Label>
          <Input id="e-hype" inputMode="numeric" value={f.hype} onChange={(e) => set("hype", num(e.target.value) ?? 0)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="e-url">Enlace HTTPS guardado (opcional)</Label>
        <Input id="e-url" type="url" placeholder="https://…" value={f.streamUrl ?? ""} onChange={(e) => set("streamUrl", e.target.value.trim() || null)} />
        <p className="text-xs text-muted-foreground">Los enlaces fuera del dominio oficial se abrirán como manuales y no verificados; no confirman disponibilidad territorial.</p>
      </div>
      {/hidive/i.test(f.platform) && (
        <div className="space-y-1.5 rounded-lg border border-amber-500/30 p-3">
          <Label htmlFor="e-hidive-alt">Enlace alternativo · bandera One Piece</Label>
          <Input id="e-hidive-alt" type="url" placeholder="https://…" value={f.hidiveAltUrl ?? ""} onChange={(e) => set("hidiveAltUrl", e.target.value.trim() || null)} />
          <p className="text-xs text-muted-foreground">Este destino es independiente del botón oficial de HIDIVE. Solo se abrirá la dirección HTTPS que guardes aquí.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Guardar</Button>
        <Button type="button" variant="secondary" onClick={onDone}>Cancelar</Button>
        <Button
          type="button"
          variant="ghost"
          className="ml-auto text-destructive"
          onClick={() => {
            const move = changeSlot(series, pick, null);
            update(move.apply);
            openDetail(null);
            toast(pick ? move.message : "Serie eliminada", { action: { label: "Deshacer", onClick: () => update(move.undo) } });
          }}
        >
          <Trash2 /> Eliminar
        </Button>
      </div>
    </form>
  );
}

export function DetailSheet({ date }: { date: string }) {
  const { state, ctx, today, update, detailId, openDetail, patchSeries } = useStore();
  const [rating, setRating] = useState(false);
  const [selectedPart,selectPart] = useState<number>();
  const [previewUrl,setPreviewUrl] = useState<string | null>(null);
  const [malPictures,setMalPictures] = useState<{ id:number; urls:string[] } | null>(null);
  const [editing, setEditing] = useState(false);
  const film = state.films.find(x=>x.id===detailId);
  const s = useMemo(()=>film && state ? asSeries(film,state,ctx.live) : state.series.find(x=>x.id===detailId),[film,state,ctx.live,detailId]);
  useEffect(() => {
    setEditing(false);
    selectPart(undefined);
    setPreviewUrl(null);
  }, [detailId,date]);
  const ani = s?.anilistId ?? null;
  const mid = s?.malId ?? (ani ? ctx.live[ani]?.malId : null) ?? null;
  const baseLive = s ? liveOf(s, ctx) : undefined;
  const watchedEps = s ? state.watched[s.id] ?? [] : [];
  const progress = Math.max(0,...watchedEps)+1;
  const episode = s ? episodeFor(s,date,baseLive)?.ep ?? progress : 1;
  const part = s ? selectedPart ?? seasonFor(s,episode) : 0;
  const partMeta = s ? seasons(s)[part] : undefined;
  const live = s
    ? part===0 ? seasonMedia(s,ctx.live,part) ?? baseLive : partMeta?.anilistId ? ctx.live[partMeta.anilistId] : undefined
    : undefined;
  const artworkIds=s?exactArtworkIds(s,ctx.live,part):{anilistId:null,malId:null};
  const artLive=s?exactSeasonArtwork(s,ctx.live,part):undefined;
  const galleryMalId = artworkIds.malId;
  const artworkCandidates = [
    artLive?.cover,
    ...(artLive?.previousCovers ?? []),
    ...(s && hasExactRootArtwork(s,part) ? [s.cover] : []),
    ...(malPictures?.id===galleryMalId?malPictures.urls:[]),
  ].map((url) => artworkCandidate(url,artworkIds)).filter((image): image is ArtworkCandidate => !!image);
  const artwork = useWorkArtwork(artworkIds,artworkCandidates);
  const picture=previewUrl&&artwork.images.some(image=>image.url===previewUrl)?previewUrl:artwork.selectedUrl;
  useEffect(() => {
    if (!galleryMalId) {
      setMalPictures(null);
      return;
    }
    let active = true;
    void officialPictures(galleryMalId).then((pictures) => {
      if (active) setMalPictures({id:galleryMalId,urls:pictures});
    }).catch(() => {
      if (active) setMalPictures({id:galleryMalId,urls:[]});
    });
    return () => { active = false; };
  }, [galleryMalId]);
  const key = mid ?? -(ani ?? 0);
  const cached = ctx.mal[key];
  const [detail, setDetail] = useState<{ key: number; data: MalInfo }>();
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(false);
  const recent = detail?.key === key ? detail.data : undefined;
  const songs = (recent?.checkedAt ?? 0) > (cached?.checkedAt ?? 0) ? recent : cached;
  const checked = songs?.checkedAt ?? 0;
  const complete = !!s && hasMusic(s,songs);
  const ttl = songs?.failed?.length ? 60000 : savedTracks(songs).length ? 86400000 : 900000;
  useEffect(() => {
    if (!key || ((complete || Date.now() - checked < ttl) && attempt === 0)) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void fetchTracks(mid, ani, songs).then(data => {
      if (active) {
        setDetail({ key, data });
        setLoading(false);
        retry(0);
      }
    });
    return () => { active = false; };
  }, [key, checked, ttl, attempt, mid, ani, songs, complete]);
  if (!s) return null;
  const chooseSeason = (index:number) => {selectPart(index);setPreviewUrl(null);};
  const mal = part === 0 ? malOf(s, ctx) : live?.malId ? ctx.mal[live.malId] : undefined;
  const hype = hypeOf(s, ctx);
  const info = episodeFor(s, date, baseLive);
  const total = s.totalEpisodes ?? live?.episodes ?? null;
  const week = weekStart(date);
  const hasDelay = s.delays.includes(week);
  const themes = displayTracks(s, savedTracks(songs)).filter(t=>s.id!=="fruits-basket" || t.season!=="-prelude-");
  const links = streamLinks(s, live);
  const seen = state.watched[s.id] ?? [];
  const pick = replacement(state, s, ctx, today, rating);
  const preview = pick ? pick.series.title + " · " + pick.reason : "Sin candidatas disponibles para ese día";
  const setStatus = (status: Status) => {
    if (status === "plan") {
      const placed = place(state, s, today, ctx);
      patchSeries(s.id, { status: placed.status, days: placed.days, block: placed.block, premiere: placed.premiere });
      toast(placed.status === "plan" ? `En calendario: ${placed.days.map((d) => DAY_NAMES[d]).join(", ")}` : "No hay cupo libre: quedó en la banca. Sube el cupo en Ajustes o edita sus días.");
    } else {
      const move = changeSlot(s, pick, { status });
      update(move.apply);
      const note = status === "banca" ? "Movida a la banca" : "Descartada";
      toast(s.status === "plan" && s.kind === "simulcast" ? move.message : note,
        { action: { label: "Deshacer", onClick: () => update(move.undo) } });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && openDetail(null)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="text-left">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 pr-6">
            <Cover src={picture} title={s.title} className="h-32 w-24" />
            <div className="min-w-0">
              <Badge tone="warn">{s.platform}</Badge>
              <DialogTitle className="mt-1 text-xl leading-snug"><WorkTitle romaji={artLive?.titleRomaji} english={artLive?.titleEnglish} fallback={s.title} primaryClassName="font-bold leading-snug" secondaryClassName="block text-sm font-normal text-muted-foreground" /></DialogTitle>
              <DialogDescription>
                {[s.category, s.premiere ? (s.kind === "finalizado" ? `la empiezo el ${shortDate(s.premiere)}` : `estrena ${shortDate(s.premiere)}`) : s.premiereNote].filter(Boolean).join(" · ")}
              </DialogDescription>
              {live?.schedule?.find((airing) => airing.at > Date.now() / 1000) && (() => {
                const airing = live.schedule.find((candidate) => candidate.at > Date.now() / 1000)!;
                return <AiringCountdown at={airing.at} episode={airing.episode} header streamingConfirmed={links.some((link) => link.direct && !link.manual)} />;
              })()}
              <p className="mt-1 text-sm text-muted-foreground">{film ? (film.watched ? "Vista" : "Pendiente") : <>{total ? `${total} episodios` : "Episodios por confirmar"} · {seen.length} vistos</>}</p>
            </div>
          </div>
        </DialogHeader>

        {s.status === "plan" && s.kind === "simulcast" && <div className="space-y-2 rounded-xl border p-3 text-sm">
          <p className="font-semibold">Si liberas este cupo</p>
          <p>{preview}</p>
          <Button size="sm" variant="outline" onClick={()=>setRating(v=>!v)}>{rating ? "Usar popularidad MAL" : "Preferir nota MAL"}</Button>
        </div>}
        {editing && !film ? (
          <EditForm pick={pick} series={s} onDone={() => setEditing(false)} />
        ) : (
          <div className="space-y-5">
            <Connections key={s.id+"-"+part} s={s} ani={live?.anilistId ?? s.anilistId}/>
            {!film && <><div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil /> Editar</Button>
              {s.status !== "plan" && <Button size="sm" onClick={() => setStatus("plan")}>Al calendario</Button>}
              {s.status !== "banca" && <Button size="sm" variant="secondary" onClick={() => setStatus("banca")}>A la banca</Button>}
              {s.status !== "descartado" && <Button size="sm" variant="ghost" onClick={() => setStatus("descartado")}>Descartar</Button>}
            </div>

            <section>
              <h3 className="mb-2 font-bold">Emisión</h3>
              <p className={cn("font-semibold", info?.delayed ? "text-warning" : "text-primary")}>
                {!info
                  ? s.status === "plan" ? "No toca en la fecha elegida (sin estrenar o terminada)" : "Fuera del calendario"
                  : info.delayed
                    ? `Retrasado esta semana${info.nextAir ? ` · vuelve el ${shortDate(info.nextAir)}` : ""}`
                    : `Episodio ${info.ep}${info.partName ? ` · ${info.partName} ep. ${info.partEp}/${info.partTotal}` : ""} · ${info.estimated ? "previsto" : "confirmado por emisión"}`}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {live?.schedule.length ? "Las fechas vienen de la emisión real y los retrasos se avisan solos." : "Sin emisión confirmada aún: el número se calcula desde el estreno."}
              </p>
              {s.kind !== "finalizado" && !live?.schedule.length && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2"
                  onClick={() => patchSeries(s.id, { delays: hasDelay ? s.delays.filter((w) => w !== week) : [...s.delays, week] })}
                >
                  {hasDelay ? "Quitar retraso de esta semana" : "Anotar retraso esta semana"}
                </Button>
              )}
            </section></>}

            <section className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4">
              <Field label="Estudio">{s.studio || live?.studio || "Por confirmar"}</Field>
              <Field label="Director">{s.director || "Por confirmar"}</Field>
              {!film && <><Field label="Días">{s.days.length ? s.days.map((d) => DAY_SHORT[d]).join(", ") : "Sin asignar"}</Field>
              <Field label="Bloque">{BLOCK_LABEL[s.block]}</Field></>}
              <Field label="Estado">{live?.status ? (STATUS_ES[live.status] ?? live.status) : KIND_ES[s.kind]}</Field>
              <Field label="Obra original">{live?.source ? live.source.replace(/_/g, " ").toLowerCase() : "—"}</Field>
              <Field label="Nota">{mal?.score ? `${mal.score} MAL` : live?.score ? `${live.score}/100 AniList` : "—"}</Field>
              <Field label="Duración">{live?.duration ? `${live.duration} min` : "—"}</Field>
            </section>

            {live && live.genres.length > 0 && (
              <div className="flex flex-wrap gap-1.5">{live.genres.map((g) => <Badge key={g}>{g}</Badge>)}</div>
            )}
            <WorkArtworkGallery
              images={artwork.images}
              title={live?.titleRomaji || live?.titleEnglish || s.title}
              selectedUrl={picture}
              favoriteUrl={artwork.favoriteUrl}
              rotateDaily={artwork.rotateDaily}
              onSelect={setPreviewUrl}
              onToggleFavorite={() => {
                if (picture) void artwork.setFavorite(artwork.favoriteUrl === picture ? null : picture);
              }}
              onToggleRotation={() => void artwork.setRotateDaily(!artwork.rotateDaily)}
            />
            {s.kind !== "liveaction" && <AnimeProfile season={part} choose={chooseSeason} key={s.id} s={s} fallbackMal={live?.malId}/>}
            {s.notes && <p className="text-sm text-muted-foreground">{s.notes}</p>}

            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Users className="size-4" /> {fmt(hype.value)} seguidores {hype.source}</span>
              {mal?.url && <a className="inline-flex items-center gap-1 font-semibold text-foreground underline" href={mal.url} target="_blank" rel="noreferrer">MyAnimeList <ExternalLink className="size-3.5" /></a>}
              {live?.siteUrl && <a className="inline-flex items-center gap-1 font-semibold text-foreground underline" href={live.siteUrl} target="_blank" rel="noreferrer">AniList <ExternalLink className="size-3.5" /></a>}
            </p>

            {s.parts.length > 0 && (
              <section className="border-t pt-4">
                <h3 className="mb-2 font-bold">Temporadas</h3>
                <ul className="space-y-1 text-sm">
                  {s.parts.map((p) => (
                    <li key={p.name} className="flex justify-between"><span>{p.name}</span><span className="text-muted-foreground">{p.episodes} ep.{p.score ? ` · ${p.score}` : ""}</span></li>
                  ))}
                </ul>
              </section>
            )}

            <section className="border-t pt-4">
              <h3 className="mb-2 flex items-center gap-2 font-bold"><Music className="size-5" /> Opening / ending</h3>
              {key !== 0 && <Button variant="outline" disabled={loading} onClick={() => retry(n => n + 1)}>
                {loading ? "Cargando canciones…" : "Actualizar canciones"}
              </Button>}
              {songs?.failed?.length ? <p>No se pudo consultar {songs.failed.join(" y ")}.</p> : null}
              {themes.length === 0 ? (
                <p className="text-sm text-muted-foreground">{!key ? "Falta vincular esta serie con MAL o AniList." : loading ? "" : "Sin resultados en las fuentes consultadas."}</p>
              ) : (
                <ul className="space-y-2">
                  {themes.map((t, i) => (
                    <li key={`${t.kind}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-secondary p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold"><span className="text-primary">{t.kind}</span> · {t.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{[t.artist, t.season, Object.keys(t.sources ?? {}).join(" + ")].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <a aria-label={`${t.kind} ${t.title}: versión TV`} className="flex min-h-10 items-center rounded-lg border px-2.5 text-xs font-bold" target="_blank" rel="noreferrer" href={t.tvUrl ?? youtubeSearch(`${s.title} ${t.kind} ${t.title} ${t.artist} TV size`)}>TV</a>
                        <a aria-label={`${t.kind} ${t.title}: versión completa`} className="flex min-h-10 items-center rounded-lg border px-2.5 text-xs font-bold" target="_blank" rel="noreferrer" href={t.fullUrl ?? youtubeSearch(`${t.title} ${t.artist} full`)}>Full</a>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="border-t pt-4">
              <h3 className="mb-2 font-bold">Streaming</h3>
              <div className="flex flex-wrap gap-2">
                {links.map((link) => (
                  <ServiceLink key={link.site} url={link.url} service={link.manual ? "Manual" : link.site} label={streamLinkLabel(link)} accessibilityLabel={streamLinkAccessibilityLabel(link,s.title)} />
                ))}
                {/hidive/i.test(s.platform)
                  && !(s.territorialLicenseEvidence ?? []).some((e) =>
                    /hidive/i.test(e.service)
                    && e.claim === "licensed"
                    && ["LATAM", "SOUTH_AMERICA", "AMERICAS", "GLOBAL", "CHILE"].includes(e.territory ?? "")
                  )
                  && (
                    s.hidiveAltUrl && /^https:\/\//i.test(s.hidiveAltUrl) && !/^https:\/\/[^/]*@/i.test(s.hidiveAltUrl)
                      ? <ServiceLink
                          key="hidive-pirate"
                          url={s.hidiveAltUrl}
                          service="One Piece"
                          label="Abrir alternativa"
                          accessibilityLabel={`Abrir enlace alternativo configurado para ${s.title}`}
                          pirate
                        />
                      : <Button
                          key="hidive-pirate-configure"
                          type="button"
                          onClick={() => setEditing(true)}
                          className="rounded-xl"
                          variant="secondary"
                        >
                          💀👒 Configurar enlace alternativo
                        </Button>
                  )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">En el teléfono se abre la app de la plataforma si la tienes instalada.</p>
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
