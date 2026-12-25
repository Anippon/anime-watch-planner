import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

import { fetchByIds, fetchSeason, searchMany } from "./anilist";
import { initialState, normalizeState } from "./initial";
import { toISO, type LiveCtx } from "./schedule";
import { addSeason, pickMatch, targetSeason } from "./season";
import { fetchMal } from "./sources";
import type { Film, LiveInfo, MalInfo, Series, UserState } from "./types";

interface Store {
  state: UserState;
  ctx: LiveCtx;
  today: string;
  busy: boolean;
  lastSync: number | null;
  update: (fn: (s: UserState) => UserState) => void;
  patchSeries: (id: string, patch: Partial<Series>) => void;
  toggleWatched: (id: string, ep: number) => void;
  patchFilm: (id: string, patch: Partial<Film>) => void;
  putLive: (l: LiveInfo) => void;
  refresh: (opts?: { season?: boolean }) => Promise<void>;
  detailId: string | null;
  openDetail: (id: string | null) => void;
}

const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fuera de StoreProvider");
  return s;
}

const LIVE_KEY = "mi-anime:live:v1";
const MAL_KEY = "mi-anime:mal:v1";
const STALE = 6 * 3600 * 1000;
const MAL_STALE = 3 * 86400 * 1000;

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeCache(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // caché llena: se vuelve a pedir la próxima vez
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stripSeason = (t: string) => t.replace(/\s*[:\-–]?\s*(Season \d+|Part \d+|\d+(st|nd|rd|th) Season|Cour \d+|S\d+)\b.*$/i, "").trim();

export function StoreProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, setState] = useState<UserState | null>(null);
  const [live, setLive] = useState<{ at: number; data: Record<number, LiveInfo> }>({ at: 0, data: {} });
  const [mal, setMal] = useState<Record<number, MalInfo>>({});
  const [busy, setBusy] = useState(false);
  const [detailId, openDetail] = useState<string | null>(null);
  const stateRef = useRef<UserState | null>(null);
  const liveRef = useRef(live);
  const malRef = useRef(mal);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);
  const today = useMemo(() => toISO(new Date()), []);
  liveRef.current = live;
  malRef.current = mal;

  const loaded = useQuery({
    queryKey: ["user-state", userId],
    staleTime: Infinity,
    queryFn: async (): Promise<UserState> => {
      const { data, error } = await supabase.from("user_states").select("data").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (data) return normalizeState(data.data);
      const fresh = initialState();
      const ins = await supabase.from("user_states").upsert({ user_id: userId, data: JSON.parse(JSON.stringify(fresh)) });
      if (ins.error) throw ins.error;
      return fresh;
    },
  });

  useEffect(() => {
    if (loaded.data && !stateRef.current) {
      stateRef.current = loaded.data;
      setState(loaded.data);
      setLive(readCache(LIVE_KEY, { at: 0, data: {} }));
      setMal(readCache(MAL_KEY, {}));
    }
  }, [loaded.data]);

  const update = useCallback(
    (fn: (s: UserState) => UserState) => {
      const cur = stateRef.current;
      if (!cur) return;
      const next = fn(cur);
      stateRef.current = next;
      setState(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const snapshot = stateRef.current;
        if (!snapshot) return;
        void supabase
          .from("user_states")
          .upsert({ user_id: userId, data: JSON.parse(JSON.stringify(snapshot)), updated_at: new Date().toISOString() })
          .then(({ error }) => {
            if (error) toast.error("No se pudo guardar tu avance. Revisa la conexión.");
          });
      }, 600);
    },
    [userId],
  );

  const patchSeries = useCallback((id: string, patch: Partial<Series>) => update((s) => ({ ...s, series: s.series.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);
  const patchFilm = useCallback((id: string, patch: Partial<Film>) => update((s) => ({ ...s, films: s.films.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);
  const toggleWatched = useCallback(
    (id: string, ep: number) =>
      update((s) => {
        const list = s.watched[id] ?? [];
        return { ...s, watched: { ...s.watched, [id]: list.includes(ep) ? list.filter((e) => e !== ep) : [...list, ep] } };
      }),
    [update],
  );
  const putLive = useCallback((l: LiveInfo) => {
    setLive((prev) => {
      const next = { at: prev.at, data: { ...prev.data, [l.anilistId]: l } };
      writeCache(LIVE_KEY, next);
      return next;
    });
  }, []);

  const refresh = useCallback(
    async (opts?: { season?: boolean }) => {
      if (running.current || !stateRef.current) return;
      running.current = true;
      setBusy(true);
      try {
        // 1. Enlazar con AniList las series que aún no tienen ficha.
        const need = stateRef.current.series.filter((s) => s.anilistId == null && !s.noMatch && !s.custom && s.kind !== "liveaction" && s.status !== "descartado");
        for (let i = 0; i < need.length; i += 8) {
          const chunk = need.slice(i, i + 8);
          const first = await searchMany(chunk.map((s) => s.title));
          const found = new Map<string, LiveInfo | null>();
          chunk.forEach((s, j) => found.set(s.id, pickMatch(s, first[j] ?? [])));
          const retry = chunk.filter((s) => !found.get(s.id) && stripSeason(s.title) !== s.title);
          if (retry.length) {
            const second = await searchMany(retry.map((s) => stripSeason(s.title)));
            retry.forEach((s, j) => found.set(s.id, pickMatch({ ...s, title: stripSeason(s.title) }, second[j] ?? [])));
          }
          // Se guarda de a tandas para no perder lo avanzado si el servicio corta.
          update((st) => ({
            ...st,
            series: st.series.map((s) => {
              if (!found.has(s.id)) return s;
              const m = found.get(s.id);
              return m ? { ...s, anilistId: m.anilistId, malId: s.malId ?? m.malId, cover: s.cover ?? m.cover } : { ...s, noMatch: true };
            }),
          }));
          await sleep(1500);
        }
        // 2. Emisión real, portadas y fichas.
        const ids = [...new Set(stateRef.current.series.filter((s) => s.status !== "descartado").flatMap((s) => (s.anilistId != null ? [s.anilistId] : [])))];
        const data: Record<number, LiveInfo> = {};
        for (const l of await fetchByIds(ids)) data[l.anilistId] = l;
        let nextLive = { at: Date.now(), data };
        // 3. Temporada nueva: entran solos los estrenos que falten.
        const target = targetSeason(today);
        if (opts?.season || stateRef.current.lastSeasonCheck !== target.label) {
          const medias = await fetchSeason(target.season, target.year);
          const out = addSeason(stateRef.current, medias, today, { live: data, mal: malRef.current });
          for (const m of medias) if (out.state.series.some((s) => s.anilistId === m.anilistId)) data[m.anilistId] = m;
          nextLive = { at: Date.now(), data };
          update(() => ({ ...out.state, lastSeasonCheck: target.label }));
          if (out.added) toast.success(`${target.label}: ${out.added} estrenos nuevos agregados`);
          else if (opts?.season) toast(`${target.label}: no hay estrenos nuevos`);
        }
        setLive(nextLive);
        writeCache(LIVE_KEY, nextLive);
        // 4. Seguidores y canciones de MAL, de a una para no saturar el servicio.
        const wanted = stateRef.current.series
          .filter((s) => s.status !== "descartado")
          .flatMap((s) => {
            const id = s.malId ?? (s.anilistId != null ? data[s.anilistId]?.malId : null) ?? null;
            return id != null ? [id] : [];
          })
          .filter((id) => Date.now() - (malRef.current[id]?.at ?? 0) > MAL_STALE);
        const acc = { ...malRef.current };
        for (const id of [...new Set(wanted)]) {
          try {
            acc[id] = await fetchMal(id);
            setMal({ ...acc });
            writeCache(MAL_KEY, acc);
          } catch {
            // se reintenta en la próxima actualización
          }
          await sleep(700);
        }
      } catch (e) {
        toast.error(e instanceof Error ? `No se pudo actualizar: ${e.message}` : "No se pudo actualizar");
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [today, update],
  );

  const ready = state != null;
  useEffect(() => {
    if (!ready) return;
    const cached = readCache<{ at: number }>(LIVE_KEY, { at: 0 });
    const unlinked = stateRef.current?.series.some((s) => s.anilistId == null && !s.noMatch && !s.custom && s.kind !== "liveaction" && s.status !== "descartado");
    if (Date.now() - cached.at > STALE || unlinked || stateRef.current?.lastSeasonCheck !== targetSeason(today).label) void refresh();
  }, [ready, refresh, today]);

  const ctx = useMemo<LiveCtx>(() => ({ live: live.data, mal }), [live, mal]);

  if (loaded.isError) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="font-semibold">No se pudo cargar tu calendario.</p>
        <p className="mt-2 text-sm text-muted-foreground">Revisa tu conexión y vuelve a intentar.</p>
        <button className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" onClick={() => void loaded.refetch()}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!state) return <div className="p-10 text-center text-sm text-muted-foreground">Cargando tu calendario…</div>;

  return (
    <Ctx.Provider value={{ state, ctx, today, busy, lastSync: live.at || null, update, patchSeries, toggleWatched, patchFilm, putLive, refresh, detailId, openDetail }}>
      {children}
    </Ctx.Provider>
  );
}
