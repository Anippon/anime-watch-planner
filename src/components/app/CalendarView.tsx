import { exactArtworkIds, exactSeasonArtwork, hasExactRootArtwork, seasonFor, seasonMedia, seasons } from "@/lib/artwork";
import { artworkCandidate, type ArtworkCandidate } from "@/lib/work-media";
import { extraItems } from "@/lib/catchup";
import { CalendarDays, ChevronLeft, ChevronRight, Clapperboard, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { useWebMCP } from "use-webmcp-tool";

import {
  addDays, dayPlan, DAY_NAMES, DAY_SHORT, EP_MINUTES, FILM_LABEL, fridaySlot, hypeOf, isValidISO, liveOf, longDate, openUrl, parseISO, seasonOf, shortDate, streamLinkAccessibilityLabel, streamLinkLabel, streamLinks, weekday, weekStart,
  type PlanItem,
} from "@/lib/schedule";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

import { AiringCountdown } from "./AiringCountdown";
import { ServiceLink } from "./ServiceLink";
import { WorkArtworkCover } from "./WorkArtworkCover";
import { WorkTitle } from "./WorkTitle";
import { Badge, CheckBox, fmt } from "./parts";

export function SeriesCard({ item, date }: { item: PlanItem; date: string }) {
  const { state, ctx, today, toggleWatched, openDetail } = useStore();
  const { series: s, info } = item;
  const rootLive = liveOf(s, ctx);
  const partIndex = seasonFor(s, info.ep ?? 1);
  const part = seasons(s)[partIndex];
  const live = partIndex === 0
    ? seasonMedia(s, ctx.live, partIndex) ?? rootLive
    : part?.anilistId ? ctx.live[part.anilistId] : undefined;
  const artworkIds=exactArtworkIds(s,ctx.live,partIndex);
  const artLive=exactSeasonArtwork(s,ctx.live,partIndex);
  const artworkCandidates=[artLive?.cover,...(artLive?.previousCovers??[])]
    .map(url=>artworkCandidate(url,artworkIds)).filter((image):image is ArtworkCandidate=>!!image);
  const hype = hypeOf(s, ctx);
  const link = streamLinks(s, live)[0];
  const streamLabel = link ? streamLinkLabel(link) : null;
  const seen = (state.watched[s.id] ?? []).length;
  const future = date > today;
  return (
    <article className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 rounded-2xl border bg-card p-3">
      <WorkArtworkCover ids={artworkIds} candidates={artworkCandidates} fallbackUrl={hasExactRootArtwork(s,partIndex) ? s.cover : null} title={s.title} className="h-28 w-20" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Badge tone="warn">{s.platform}</Badge>
          {item.star && (
            <Badge tone="lime">
              <Star className="mr-1 size-3" /> Estelar
            </Badge>
          )}
          {s.premiere && s.kind !== "finalizado" && <span className="text-xs text-muted-foreground">Estrena {shortDate(s.premiere)}</span>}
        </div>
        <WorkTitle romaji={artLive?.titleRomaji} english={artLive?.titleEnglish} fallback={s.title} className="mt-1" primaryClassName="font-bold leading-snug" secondaryClassName="truncate text-xs text-muted-foreground" />
        <p className="truncate text-sm text-muted-foreground">{[s.studio, s.category].filter(Boolean).join(" · ")}</p>
        {info.delayed ? (
          <p className="text-sm font-semibold text-warning">Retrasado esta semana{info.nextAir ? ` · vuelve el ${shortDate(info.nextAir)}` : ""}</p>
        ) : (
          <p className="text-sm font-semibold text-primary">
            Episodio {info.ep}
            {info.partName ? ` · ${info.partName} ep. ${info.partEp}/${info.partTotal}` : ""} · {info.estimated ? "previsto" : "confirmado"}
          </p>
        )}
        {live?.schedule?.find((airing) => airing.at > Date.now() / 1000) && (() => {
          const airing = live.schedule.find((candidate) => candidate.at > Date.now() / 1000)!;
          return <AiringCountdown at={airing.at} episode={airing.episode} compact />;
        })()}
        <p className="text-xs text-muted-foreground">
          {fmt(hype.value)} seguidores {hype.source} · {seen} vistos
        </p>
        <div className="mt-2 flex items-center gap-2">
          {link && streamLabel && <ServiceLink url={link.url} label={streamLabel} service={link.manual ? "Manual" : link.site} accessibilityLabel={streamLinkAccessibilityLabel(link,s.title)} compact />}
          <button type="button" onClick={() => openDetail(s.id)} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-secondary">
            Detalles
          </button>
        </div>
      </div>
      <div className="flex items-center border-l pl-2">
        <CheckBox
          checked={item.watched}
          disabled={info.ep == null || future}
          label={`Visto: ${s.title}`}
          onToggle={() => info.ep != null && toggleWatched(s.id, info.ep)}
        />
      </div>
    </article>
  );
}

// Descriptores fijos: si cambian entre renders, el navegador vuelve a registrar las herramientas.
const NO_ARGS = { type: "object", properties: {}, additionalProperties: false } as const;
const DATE_ARGS = {
  type: "object",
  properties: { date: { type: "string", description: "Fecha AAAA-MM-DD que se quiere ver." } },
  required: ["date"],
  additionalProperties: false,
} as const;
const READ_HINTS = { readOnlyHint: true, untrustedContentHint: true } as const;

export function CalendarView({ date, onDate }: { date: string; onDate: (d: string) => void }) {
  const { state, ctx, today, patchFilm, openDetail } = useStore();
  const [hide, setHide] = useState(false);
  const ws = weekStart(date);
  const plans = useMemo(() => Array.from({ length: 7 }, (_, i) => dayPlan(state, addDays(ws, i), ctx)), [state, ctx, ws]);
  const plan = plans[weekday(date)] ?? dayPlan(state, date, ctx);
  // Sesiones temporales de «Ponerme al día»: se muestran aparte y no alteran los cupos habituales.
  const extras = extraItems(state, date, today);
  const shownGroups = extras.length ? [...plan.groups, { key: "catchup", label: "Ponerme al día · temporal", items: extras }] : plan.groups;
  const weekTotal = plans.reduce((n, p) => n + p.total, 0);
  const weekSeen = plans.reduce((n, p) => n + p.watched, 0);
  const pct = plan.total ? Math.round((plan.watched / plan.total) * 100) : 0;
  const slot = fridaySlot(state, date,ctx,today);
  useWebMCP({
    name: "read_calendar_day",
    description: "Lee el día que el calendario muestra ahora: qué episodios tocan, en qué plataforma y cuáles ya están vistos.",
    inputSchema: NO_ARGS,
    annotations: READ_HINTS,
    execute: () => {
      const lines = plan.groups.flatMap((g) => [
        `${g.label}:`,
        ...g.items.map((i) => `- ${i.series.title} · ${i.info.delayed ? "retrasado" : `ep. ${i.info.ep}`} · ${i.series.platform}${i.watched ? " · visto" : ""}`),
      ]);
      if (slot) lines.push(`${FILM_LABEL[slot.type]}: ${slot.film?.title ?? "sin título en la cola"}`);
      return `${longDate(date)} — ${plan.watched} de ${plan.total} vistos\n${lines.length ? lines.join("\n") : "Nada programado."}`;
    },
  });
  useWebMCP({
    name: "show_calendar_date",
    description: "Cambia el calendario para mostrar otro día. No modifica ningún dato.",
    inputSchema: DATE_ARGS,
    execute: (args: { date?: unknown }) => {
      if (!isValidISO(args.date)) throw new Error("Fecha no válida; usa AAAA-MM-DD.");
      onDate(args.date);
      return `Mostrando ${longDate(args.date)}.`;
    },
  });
  const future = date > today;
  const weekLabel = ws === weekStart(today) ? "Esta semana" : ws > today ? "Semana próxima" : "Semana pasada";
  const navBtn = "flex size-11 items-center justify-center rounded-xl border bg-card";

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 rounded-3xl border bg-linear-to-br from-primary/15 via-card to-card p-5">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
            <span className="size-2 rounded-full bg-primary" /> Tu semana de anime
          </p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight">{DAY_NAMES[weekday(date)]}</h1>
          <p className="mt-1 text-muted-foreground">{longDate(date)}</p>
          <div className="mt-4 flex items-baseline justify-between text-sm text-muted-foreground">
            <span>
              <b className="text-xl text-primary">{plan.watched}</b> / {plan.total} episodios vistos
            </span>
            <span>{pct}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del día">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex flex-col items-center justify-center border-l pl-4 text-center">
          <div className="flex size-20 flex-col items-center justify-center rounded-full border-4 border-primary/40">
            <span className="text-2xl font-extrabold leading-none">{weekSeen}</span>
            <span className="text-xs text-muted-foreground">de {weekTotal}</span>
          </div>
          <p className="mt-2 max-w-24 text-xs font-semibold">Episodios de la semana</p>
        </div>
      </section>

      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2">
        <button type="button" aria-label="Semana anterior" className={navBtn} onClick={() => onDate(addDays(date, -7))}>
          <ChevronLeft />
        </button>
        <div className="min-w-0 text-center">
          <p className="font-bold">
            {shortDate(ws)} – {shortDate(addDays(ws, 6))}
          </p>
          <p className="text-sm text-muted-foreground">
            {weekLabel} · {seasonOf(date).label}
          </p>
        </div>
        <button type="button" aria-label="Semana siguiente" className={navBtn} onClick={() => onDate(addDays(date, 7))}>
          <ChevronRight />
        </button>
        <button type="button" className="h-11 rounded-xl border bg-card px-3 text-sm font-bold" onClick={() => onDate(today)}>
          Hoy
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {plans.map((p, i) => {
          const d = addDays(ws, i);
          const active = d === date;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={active}
              aria-label={`${DAY_NAMES[i]} ${parseISO(d).getDate()}, ${p.total} episodios`}
              onClick={() => onDate(d)}
              className={cn("flex flex-col items-center rounded-2xl border py-2", active ? "border-primary bg-primary text-primary-foreground" : "bg-card", d === today && !active && "border-primary/60")}
            >
              <span className="text-xs">{DAY_SHORT[i]}</span>
              <span className="text-xl font-extrabold">{parseISO(d).getDate()}</span>
              <span className={cn("text-[11px]", !active && "text-muted-foreground")}>{p.total} ep.</span>
            </button>
          );
        })}
      </div>

      {future && (
        <p className="flex items-start gap-3 rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
          <CalendarDays className="mt-0.5 size-5 shrink-0" />
          Fecha futura: solo aparecen las series ya estrenadas para ese día. No puedes marcar episodios antes de tiempo.
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Para ver ese día</h2>
          <p className="text-sm text-muted-foreground">
            {plan.total} previstos · {plan.total * EP_MINUTES} min aprox.{plan.delayed ? ` · ${plan.delayed} con retraso` : ""}
          </p>
        </div>
        <button type="button" aria-pressed={hide} onClick={() => setHide((v) => !v)} className="h-11 rounded-xl border bg-card px-3 text-sm font-bold">
          {hide ? "Mostrar vistos" : "Ocultar vistos"}
        </button>
      </div>

      {shownGroups.length === 0 && !slot && <p className="rounded-2xl border bg-card p-6 text-center text-muted-foreground">Nada programado para este día.</p>}

      {shownGroups.map((g) => {
        const items = g.items.filter((i) => !(hide && i.watched));
        return (
          <section key={g.key} aria-label={g.label} className="space-y-2">
            <div className="flex items-center justify-between px-1 text-sm font-bold">
              <h3>{g.label}</h3>
              <span className="text-muted-foreground">
                {g.items.length} {g.items.length === 1 ? "episodio" : "episodios"}
              </span>
            </div>
            {items.map((i) => (
              <SeriesCard key={i.series.id} item={i} date={date} />
            ))}
          </section>
        );
      })}

      {slot && (
        <section aria-label="Viernes de película" className="space-y-2">
          <div className="flex items-center justify-between px-1 text-sm font-bold">
            <h3>Viernes de película</h3>
            <span className="text-muted-foreground">Toca: {FILM_LABEL[slot.type]}</span>
          </div>
          {slot.film ? (() => {
            const film=slot.film!;
            const live=film.anilistId?ctx.live[film.anilistId]:undefined;
            const ids={anilistId:film.anilistId??null,malId:film.malId??live?.malId??null};
            const candidates=[live?.cover,...(live?.previousCovers??[])].map(url=>artworkCandidate(url,ids)).filter((image):image is ArtworkCandidate=>!!image);
            return <article className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3">
              <WorkArtworkCover ids={ids} candidates={candidates} fallbackUrl={film.cover} title={film.title} className="h-24 w-16" />
              <div className="min-w-0">
                <Badge tone="warn">{film.platform}</Badge>
                <button onClick={()=>openDetail(film.id)} className="mt-1 block text-left underline"><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={film.title} primaryClassName="font-bold leading-snug" secondaryClassName="truncate text-xs text-muted-foreground"/></button>
                <p className="truncate text-sm text-muted-foreground">{[film.studio, film.director].filter(Boolean).join(" · ")}</p>
                <div className="mt-2"><ServiceLink url={film.url??openUrl(film.platform,film.title)} service={film.platform} label={`${film.url?"Abrir en":"Buscar en"} ${film.platform}`} accessibilityLabel={`${film.url?"Abrir":"Buscar"} ${film.title} en ${film.platform}`} compact /></div>
              </div>
              <CheckBox checked={film.watched} disabled={future} label={`Visto: ${film.title}`} onToggle={() => patchFilm(film.id, film.watched ? { watched: false, date: null } : { watched: true, date })} />
            </article>;
          })() : (
            <p className="flex items-center gap-3 rounded-2xl border border-dashed bg-card p-4 text-sm text-muted-foreground">
              <Clapperboard className="size-5 shrink-0" /> No hay nada en la cola de {FILM_LABEL[slot.type].toLowerCase()}. Agrega una desde Colección.
            </p>
          )}
        </section>
      )}

      {plan.overflow.length > 0 && (
        <p className="rounded-2xl border bg-card p-3 text-sm text-muted-foreground">
          Fuera por cupo (menos hype): {plan.overflow.map((s) => s.title).join(", ")}. Puedes subir el cupo en Ajustes.
        </p>
      )}
    </div>
  );
}
