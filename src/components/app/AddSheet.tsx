import { connectFilm, extraType, findWork, predecessor } from "@/lib/franchise";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { searchAnime } from "@/lib/anilist";
import { DAY_NAMES, FILM_LABEL } from "@/lib/schedule";
import { blankSeries, place, seriesFromLive } from "@/lib/season";
import { searchMovies, searchShows } from "@/lib/sources";
import { useStore } from "@/lib/store";
import type { Film, LiveInfo, Series } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Cover } from "./parts";

type Mode = "anime" | "show" | "movie";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "anime", label: "Anime", hint: "Series, películas y OVAs (AniList / MAL)" },
  { id: "show", label: "Serie live action", hint: "Netflix, HBO Max, Disney+, Prime Video…" },
  { id: "movie", label: "Película", hint: "Películas live action" },
];

interface Hit {
  key: string;
  title: string;
  sub: string;
  cover: string | null;
  add: () => void;
}

export function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, ctx, today, update, putLive, openDetail } = useStore();
  const [mode, setMode] = useState<Mode>("anime");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addSeries = (s: Series) => {
    if (state.series.some((x) => x.id === s.id || (s.anilistId != null && x.anilistId === s.anilistId))) {
      toast("Esa serie ya está en tu lista.");
      return;
    }
    const placed = place(state, s, today, ctx);
    update((st) => ({ ...st, series: [...st.series, placed] }));
    toast.success(placed.status === "plan" ? `Agregada: ${placed.days.map((d) => DAY_NAMES[d]).join(", ")}` : "Agregada a la banca (no hay cupo libre)");
    onClose();
  };
  const addFilm = (f: Omit<Film, "watched" | "date">) => {
    if ((f.anilistId && findWork(state,f.anilistId)) || state.films.some((x) => x.id === f.id)) {
      toast("Ya está en tu colección.");
      return;
    }
    update((st) => ({ ...st, films: [...st.films, connectFilm({ ...f, watched: false, date: null })] }));
    toast.success(`Agregada a la cola de ${FILM_LABEL[f.type].toLowerCase()}`);
    onClose();
  };
  const animeHit = (l: LiveInfo): Hit => {
    const film = l.format==="ONA" && l.episodes!==1 ? null : extraType(l.format);
    return {
      key: `a${l.anilistId}`,
      title: l.title,
      sub: [film ? FILM_LABEL[film] : (l.format ?? "TV"), l.startDate?.slice(0, 4), l.studio, `${l.popularity.toLocaleString("es-CL")} seguidores`].filter(Boolean).join(" · "),
      cover: l.cover,
      add: () => {
        if (film) {
          putLive(l);
          const entry: Film = { watched:false, date:null, anilistId:l.anilistId, malId:l.malId, episodes:l.episodes, id: `al-${l.anilistId}`, title: l.title, type: film, studio: l.studio ?? "", director: "", notes: l.genres.join(", "), platform: l.links[0]?.site ?? "Otra", cover: l.cover, releaseDate: l.startDate, url: l.links[0]?.url ?? l.siteUrl };
          addFilm({...entry, afterId:predecessor(state,entry,l) ?? undefined});
          return;
        }
        putLive(l);
        addSeries(seriesFromLive(l, today));
      },
    };
  };

  const run = async () => {
    const term = q.trim();
    if (term.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      if (mode === "anime") setHits((await searchAnime(term)).map(animeHit));
      else if (mode === "show")
        setHits(
          (await searchShows(term)).map((h) => ({
            key: `s${h.id}`,
            title: h.title,
            sub: [h.platform, h.premiere?.slice(0, 4), h.running ? "En emisión" : "Terminada", h.genres.slice(0, 2).join(", ")].filter(Boolean).join(" · "),
            cover: h.cover,
            add: () =>
              addSeries({
                ...blankSeries(h.title, "liveaction"),
                id: `tv-${h.id}`,
                platform: h.platform,
                premiere: h.premiere && h.premiere > today ? h.premiere : today,
                airDay: h.airDay,
                cover: h.cover,
                notes: [h.genres.join(", "), h.summary.slice(0, 280)].filter(Boolean).join(" — "),
                streamUrl: h.url,
                custom: false,
              }),
          })),
        );
      else
        setHits(
          (await searchMovies(term)).map((m) => ({
            key: `m${m.id}`,
            title: m.title,
            sub: [m.releaseDate?.slice(0, 4), m.director, m.genre].filter(Boolean).join(" · "),
            cover: m.cover,
            add: () => addFilm({ id: `mv-${m.id}`, title: m.title, type: "live", studio: m.genre, director: m.director, notes: m.summary.slice(0, 400), platform: "Otra", cover: m.cover, releaseDate: m.releaseDate, url: null }),
          })),
        );
    } catch (e) {
      setHits(null);
      setError(e instanceof Error ? e.message : "No se pudo buscar");
    } finally {
      setLoading(false);
    }
  };

  const manual = () => {
    const title = q.trim();
    if (!title) {
      toast.error("Escribe el título primero.");
      return;
    }
    if (mode === "movie") {
      addFilm({ id: `manual-${Date.now().toString(36)}`, title, type: "live", studio: "", director: "", notes: "", platform: "Otra", cover: null, releaseDate: null, url: null });
      return;
    }
    const s = blankSeries(title, mode === "show" ? "liveaction" : "simulcast");
    update((st) => ({ ...st, series: [...st.series, s] }));
    onClose();
    openDetail(s.id);
    toast("Creada en la banca. Edítala para elegir días y plataforma.");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>Agregar al calendario</DialogTitle>
          <DialogDescription>{MODES.find((m) => m.id === mode)?.hint}. La información se carga sola.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Qué agregar">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                setMode(m.id);
                setHits(null);
              }}
              className={cn("min-h-11 rounded-xl border px-2 text-sm font-semibold", mode === m.id ? "border-primary bg-primary text-primary-foreground" : "bg-secondary")}
            >
              {m.label}
            </button>
          ))}
        </div>
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <Input aria-label="Título a buscar" placeholder="Escribe el título…" value={q} onChange={(e) => setQ(e.target.value)} maxLength={120} />
          <Button type="submit" disabled={loading}><Search /> {loading ? "Buscando…" : "Buscar"}</Button>
        </form>
        {error && <p role="alert" className="text-sm text-destructive">{error}. Intenta de nuevo en un momento.</p>}
        {hits && hits.length === 0 && <p className="text-sm text-muted-foreground">Sin resultados. Prueba con otro título o agrégala a mano.</p>}
        <ul className="space-y-2">
          {hits?.map((h) => (
            <li key={h.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-secondary/50 p-2">
              <Cover src={h.cover} title={h.title} className="h-16 w-12" />
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{h.title}</p>
                <p className="truncate text-xs text-muted-foreground">{h.sub}</p>
              </div>
              <Button size="sm" aria-label={`Agregar ${h.title}`} onClick={h.add}><Plus /> Agregar</Button>
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="justify-self-start" onClick={manual}>Agregar a mano con ese título</Button>
      </DialogContent>
    </Dialog>
  );
}
