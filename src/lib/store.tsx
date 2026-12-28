import { autoConnect } from "./franchise";
import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

import { initialState, normalizeState } from "./initial";
import { reconcile } from "./offline";
import { toggleEpisode, toISO, type LiveCtx } from "./schedule";
import { targetSeason } from "./season";
import { applySync, needsLink, syncLive, syncMal } from "./sync";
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

export function StoreProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, setState] = useState<UserState | null>(null);
  const [live, setLive] = useState<{ at: number; data: Record<number, LiveInfo> }>({ at: 0, data: {} });
  const [mal, setMal] = useState<Record<number, MalInfo>>({});
  const [busy, setBusy] = useState(false);
  const [detailId, openDetail] = useState<string | null>(null);
  const stateRef = useRef<UserState | null>(null);
  const savedRef = useRef<UserState | null>(null);
  const writing = useRef(Promise.resolve());
  const activeOwner = useRef(userId);
  activeOwner.current = userId;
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
      const ins = await supabase.from("user_states").upsert({ user_id: userId, data: JSON.parse(JSON.stringify(fresh)) }, {onConflict:"user_id",ignoreDuplicates:true});
      if (ins.error) throw ins.error;
      const current=await supabase.from("user_states").select("data").eq("user_id",userId).maybeSingle();
      if(current.error)throw current.error;
      return current.data?normalizeState(current.data.data):fresh;
    },
  });

  useEffect(() => {
    if (loaded.data && !stateRef.current) {
      stateRef.current = loaded.data;
      savedRef.current = loaded.data;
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
        // Serialize writes and merge against the most recent account row.
        // A long-open browser must not erase new phone artwork preferences.
        writing.current = writing.current.then(async()=>{
          if(activeOwner.current!==userId)return;
          const snapshot=stateRef.current, base=savedRef.current;
          if(!snapshot||!base)return;
          for(let attempt=0;attempt<3;attempt++){
            const {data:row,error}=await supabase.from("user_states").select("data,updated_at").eq("user_id",userId).maybeSingle();
            if(error||!row)throw error??Error("Estado no disponible");
            if(activeOwner.current!==userId)return;
            const merged=reconcile(base,snapshot,normalizeState(row.data));
            let query=supabase.from("user_states").update({data:JSON.parse(JSON.stringify(merged)),updated_at:new Date().toISOString()}).eq("user_id",userId);
            query=row.updated_at===null?query.is("updated_at",null):query.eq("updated_at",row.updated_at);
            const result=await query.select("updated_at").maybeSingle();
            if(result.error)throw result.error;
            if(!result.data)continue; // another device updated the row; reread, don't overwrite
            if(activeOwner.current!==userId)return;
            savedRef.current=merged;
            const latest=stateRef.current;
            const next=latest&&latest!==snapshot?reconcile(snapshot,latest,merged):merged;
            stateRef.current=next;setState(next);
            return;
          }
          throw Error("Conflicto de sincronización");
        }).catch(()=>{toast.error("No se pudo guardar tu avance. Revisa la conexión y reintenta.");});
      }, 600);
    },
    [userId],
  );

  const patchSeries = useCallback((id: string, patch: Partial<Series>) => update((s) => ({ ...s, series: s.series.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);
  const patchFilm = useCallback((id: string, patch: Partial<Film>) => update((s) => ({ ...s, films: s.films.map((x) => (x.id === id ? { ...x, ...(patch.watched===false && !patch.seenEpisodes ? {seenEpisodes:[]} : {}), ...patch } : x)) })), [update]);
  const toggleWatched = useCallback(
    (id: string, ep: number) =>
      update((s) => {
        const ani = s.series.find(x=>x.id===id)?.anilistId;
        return toggleEpisode(s,id,ep,toISO(new Date()),ani ? liveRef.current.data[ani] : undefined);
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
        const base = stateRef.current;
        const ctxNow = { live: liveRef.current.data, mal: malRef.current };
        const r = await syncLive(base, today, ctxNow, {
          ...(opts?.season ? { season: true } : {}),
          onPatch: (patches) => update((st) => applySync(st, { patches, added: [], season: null })),
        });
        if (r.added.length || r.season) update((st) => applySync(st, { patches: {}, added: r.added, season: r.season }));
        if (base.films.some(f=>f.afterId===undefined && f.anilistId && r.live[f.anilistId]?.prequels?.length)) update(st=>autoConnect(st,r.live));
        const target = targetSeason(today);
        if (r.added.length) toast.success(`${target.label}: ${r.added.length} estrenos nuevos agregados`);
        else if (opts?.season) toast(`${target.label}: no hay estrenos nuevos`);
        const nextLive = { at: Date.now(), data: r.live };
        setLive(nextLive);
        writeCache(LIVE_KEY, nextLive);
        await syncMal(stateRef.current ?? base, r.live, malRef.current, (acc) => {
          setMal(acc);
          writeCache(MAL_KEY, acc);
        });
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
    const unlinked = stateRef.current?.series.some(needsLink);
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
