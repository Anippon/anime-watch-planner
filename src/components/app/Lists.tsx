import { potentialParents } from "@/lib/franchise";
import { exactArtworkIds, exactSeasonArtwork, hasExactRootArtwork, seasonFor } from "@/lib/artwork";
import { artworkCandidate, type ArtworkCandidate, type WorkMediaIds } from "@/lib/work-media";
import { linkedFridays } from "@/lib/schedule";
import { ManageAccountButton, SignOutButton } from "@lovable.dev/lovable-auth-js";
import { useRouter } from "@tanstack/react-router";
import { RefreshCw, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable-client";
import { addDays, DAY_SHORT, FILM_LABEL, FILM_ORDER, fridaySlot, hypeOf, liveOf, pendingItems, shortDate, weekday } from "@/lib/schedule";
import { targetSeason } from "@/lib/season";
import { useStore } from "@/lib/store";
import type { Status } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Badge, CheckBox, fmt, Stepper } from "./parts";
import { WorkArtworkCover } from "./WorkArtworkCover";
import { WorkTitle } from "./WorkTitle";

function candidatesFor(ids: WorkMediaIds, urls: Array<string | null | undefined>) {
  return urls.map((url) => artworkCandidate(url, ids)).filter((image): image is ArtworkCandidate => !!image);
}

const TABS: { id: Status; label: string }[] = [
  { id: "banca", label: "Banca" },
  { id: "plan", label: "En calendario" },
  { id: "descartado", label: "Descartadas" },
];

export function BancaView() {
  const { state, ctx, openDetail } = useStore();
  const [tab, setTab] = useState<Status>("banca");
  const list = useMemo(() => state.series.filter((s) => s.status === tab).sort((a, b) => hypeOf(b, ctx).value - hypeOf(a, ctx).value), [state.series, tab, ctx]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Tus series</h1>
        <p className="text-sm text-muted-foreground">Ordenadas por hype. Toca una para ver la ficha, moverla o editarla.</p>
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Lista">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn("min-h-11 rounded-xl border text-sm font-semibold", tab === t.id ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
            {t.label} ({state.series.filter((s) => s.status === t.id).length})
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="rounded-2xl border bg-card p-6 text-center text-muted-foreground">No hay series aquí.</p>}
      <ul className="space-y-2">
        {list.map((s) => {
          const h = hypeOf(s, ctx);
          const live=exactSeasonArtwork(s,ctx.live,0);
          const ids=exactArtworkIds(s,ctx.live,0);
          return (
            <li key={s.id}>
              <button type="button" onClick={() => openDetail(s.id)} className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border bg-card p-2.5 text-left">
                <WorkArtworkCover ids={ids} candidates={candidatesFor(ids,[live?.cover,...(live?.previousCovers ?? [])])} fallbackUrl={hasExactRootArtwork(s,0)?s.cover:null} title={s.title} className="h-20 w-14" />
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="warn">{s.platform}</Badge>
                    {s.isNew && <Badge tone="lime">Nueva</Badge>}
                    {s.kind !== "simulcast" && <Badge>{s.kind === "liveaction" ? "Live action" : "Finalizada"}</Badge>}
                  </div>
                  <WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={s.title} className="mt-1" primaryClassName="font-bold leading-snug" secondaryClassName="truncate text-xs text-muted-foreground" />
                  <p className="truncate text-xs text-muted-foreground">
                    {fmt(h.value)} seguidores {h.source}
                    {s.status === "plan" && s.days.length ? ` · ${s.days.map((d) => DAY_SHORT[d]).join(", ")}` : ""}
                    {s.status === "descartado" && s.discardReason ? ` · ${s.discardReason}` : ""}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PendingView() {
  const { state, ctx, today, toggleWatched, openDetail } = useStore();
  const items = useMemo(() => pendingItems(state, today, ctx).reverse(), [state, today, ctx]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Pendientes</h1>
        <p className="text-sm text-muted-foreground">{items.length ? `${items.length} episodios que ya tocaban y siguen sin ver.` : "Estás al día. Nada atrasado."}</p>
      </div>
      <ul className="space-y-2">
        {items.map((it) => {
          const index = seasonFor(it.series,it.info.ep ?? 1);
          const live=exactSeasonArtwork(it.series,ctx.live,index);
          const ids=exactArtworkIds(it.series,ctx.live,index);
          return <li key={`${it.series.id}:${it.info.ep}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-2.5">
            <WorkArtworkCover ids={ids} candidates={candidatesFor(ids,[live?.cover,...(live?.previousCovers ?? [])])} fallbackUrl={hasExactRootArtwork(it.series,index)?it.series.cover:null} title={it.series.title} className="h-16 w-12" />
            <button type="button" className="min-w-0 text-left" onClick={() => openDetail(it.series.id)}>
              <WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={it.series.title} primaryClassName="font-bold leading-snug" secondaryClassName="truncate text-xs text-muted-foreground" />
              <p className="text-sm text-primary">Episodio {it.info.ep}</p>
              <p className="text-xs text-muted-foreground">Tocaba el {DAY_SHORT[weekday(it.date)]} {shortDate(it.date)}</p>
            </button>
            <CheckBox checked={false} label={`Visto: ${it.series.title} episodio ${it.info.ep}`} onToggle={() => it.info.ep != null && toggleWatched(it.series.id, it.info.ep)} />
          </li>;
        })}
      </ul>
    </div>
  );
}

export function CollectionView({ onAdd }: { onAdd: () => void }) {
  const { state, today, patchFilm, update, ctx, openDetail } = useStore();
  const nextFriday = addDays(today, (4 - weekday(today) + 7) % 7);
  const slot = fridaySlot(state, nextFriday,ctx,today);
  const dates=linkedFridays(state,ctx,today);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Colección</h1>
          <p className="text-sm text-muted-foreground">Las obras vinculadas tienen prioridad el primer viernes después del final.</p>
        </div>
        <Button onClick={onAdd}>Agregar</Button>
      </div>
      {slot && (
        <p className="rounded-2xl border bg-linear-to-br from-primary/15 to-card p-4 text-sm">
          <span className="font-bold text-primary">Viernes {shortDate(nextFriday)}</span> · toca {FILM_LABEL[slot.type].toLowerCase()}: <b>{slot.film?.title ?? "cola vacía, agrega una"}</b>
        </p>
      )}
      {FILM_ORDER.map((type) => {
        const list = state.films.filter((f) => f.type === type);
        return (
          <section key={type} aria-label={FILM_LABEL[type]} className="space-y-2">
            <h2 className="px-1 text-sm font-bold">
              {FILM_LABEL[type]} <span className="text-muted-foreground">({list.filter((f) => f.watched).length}/{list.length} vistas)</span>
            </h2>
            {list.length === 0 && <p className="rounded-2xl border border-dashed bg-card p-4 text-sm text-muted-foreground">Cola vacía.</p>}
            {list.map((f) => {
              const live = f.anilistId ? ctx.live[f.anilistId] : undefined;
              const ids = { anilistId:f.anilistId ?? null, malId:f.malId ?? live?.malId ?? null };
              return <article key={f.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-2xl border bg-card p-2.5">
                <WorkArtworkCover ids={ids} candidates={candidatesFor(ids,[live?.cover,...(live?.previousCovers ?? [])])} fallbackUrl={f.cover} title={f.title} className="h-16 w-12" />
                <div className="min-w-0">
                  <button className="text-left underline" onClick={()=>openDetail(f.id)}><WorkTitle romaji={live?.titleRomaji} english={live?.titleEnglish} fallback={f.title} primaryClassName="font-bold leading-snug" secondaryClassName="truncate text-xs text-muted-foreground" /></button>
                  <label className="mt-2 block text-xs">Ver después de
                    <select className="my-1 block w-full min-w-0 rounded border bg-background p-2" value={f.afterId ?? ""} onChange={e=>patchFilm(f.id,{afterId:e.target.value || null})}>
                      <option value="">Sin vínculo · rotación normal</option>
                      {potentialParents(state,f.id).map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
                    </select>
                  </label>
                  {f.afterId && !f.watched && <p className="text-xs text-primary">{dates.get(f.id) ? "Viernes previsto · "+dates.get(f.id) : "Pendiente de finalizar la obra anterior"}</p>}
                  <p className="truncate text-xs text-muted-foreground">{[f.studio, f.director, f.releaseDate ? `estreno ${shortDate(f.releaseDate)} ${f.releaseDate.slice(0, 4)}` : null].filter(Boolean).join(" · ")}</p>
                  {f.notes && <p className="truncate text-xs text-muted-foreground">{f.notes}</p>}
                </div>
                <button
                  type="button"
                  aria-label={`Quitar ${f.title}`}
                  className="flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary"
                  onClick={() => {
                    update((s) => ({ ...s, films: s.films.filter((x) => x.id !== f.id) }));
                    toast(`"${f.title}" quitada`, { action: { label: "Deshacer", onClick: () => update((s) => ({ ...s, films: [...s.films, f] })) } });
                  }}
                >
                  <Trash2 className="size-5" />
                </button>
                <CheckBox checked={f.watched} label={`Visto: ${f.title}`} onToggle={() => patchFilm(f.id, f.watched ? { watched: false, date: null } : { watched: true, date: f.date ?? today })} />
              </article>;
            })}
          </section>
        );
      })}
    </div>
  );
}

export function SettingsView({ user }: { user: { name?: string | null; email?: string | null; image?: string | null } }) {
  const { state, update, refresh, busy, lastSync, today } = useStore();
  const router = useRouter();
  const st = state.settings;
  const set = (patch: Partial<typeof st>) => update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const [authError, setAuthError] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold tracking-tight">Ajustes</h1>
      <section className="rounded-2xl border bg-card px-4 py-1 divide-y">
        <Stepper label="Series de lunes a viernes" hint="Por día, contando la finalizada" value={st.weekdayTotal} min={1} max={10} onChange={(n) => set({ weekdayTotal: n, finishedPerDay: Math.min(st.finishedPerDay, n) })} />
        <Stepper label="Finalizadas por día" hint="Hoy: Fruits Basket" value={st.finishedPerDay} max={st.weekdayTotal} onChange={(n) => set({ finishedPerDay: n })} />
        <Stepper label="Series por bloque sáb. y dom." hint={`Mañana, tarde y noche: ${st.weekendPerBlock * 3} al día`} value={st.weekendPerBlock} min={1} max={8} onChange={(n) => set({ weekendPerBlock: n })} />
        <Stepper label="Live action por día" hint="Se suma a las de anime" value={st.liveActionPerDay} max={3} onChange={(n) => set({ liveActionPerDay: n })} />
      </section>
      <p className="px-1 text-sm text-muted-foreground">Cuando hay más series que cupo, se quedan las de más seguidores en MyAnimeList.</p>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-bold">Datos en vivo</h2>
        <p className="text-sm text-muted-foreground">
          Emisión, retrasos, portadas y seguidores se actualizan solos al abrir la app. {lastSync ? `Última vez: ${new Date(lastSync).toLocaleString("es-CL", { dateStyle: "short", timeStyle: "short" })}.` : "Aún sin actualizar."}
        </p>
        <p className="text-sm text-muted-foreground">Temporada revisada: {state.lastSeasonCheck ?? "ninguna"}. Los estrenos de la siguiente entran solos tres semanas antes de que empiece.</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void refresh()}><RefreshCw className={cn(busy && "animate-spin")} /> {busy ? "Actualizando…" : "Actualizar ahora"}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void refresh({ season: true })}>Buscar estrenos de {targetSeason(today).label}</Button>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-bold">Tu cuenta</h2>
        <div className="flex items-center gap-3">
          {user.image ? <img src={user.image} alt="" className="size-10 rounded-full" /> : <div aria-hidden className="flex size-10 items-center justify-center rounded-full bg-secondary font-bold">{(user.name ?? user.email ?? "?").slice(0, 1).toUpperCase()}</div>}
          <p className="min-w-0 truncate font-semibold">{user.name ?? user.email ?? "Sesión iniciada"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ManageAccountButton client={lovable.auth} locale="es" onError={(e) => setAuthError(e.message)}>
            <Button variant="secondary">Administrar cuenta</Button>
          </ManageAccountButton>
          <SignOutButton client={lovable.auth} callbackURL="/" onSignedOut={() => { void router.invalidate(); }} onError={(e) => setAuthError(e.message)}>
            <Button variant="ghost">Cerrar sesión</Button>
          </SignOutButton>
        </div>
        {authError && <p role="alert" className="text-sm text-destructive">{authError}</p>}
      </section>
    </div>
  );
}
