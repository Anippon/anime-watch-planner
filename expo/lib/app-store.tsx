import { fetchTracks } from "./sources";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { getStarter, getState, saveState } from "./api.gen";
import { useLovableSession } from "./lovable-auth-phone";
import { toISO, type LiveCtx } from "./schedule";
import { targetSeason } from "./season";
import { applySync, needsLink, syncLive, syncMal } from "./sync";
import { DEFAULT_SETTINGS, type Film, type LiveInfo, type MalInfo, type Series, type UserState } from "./types";

type Status = "loading" | "welcome" | "ready" | "error";
interface Store {
  loadTracks: (mal: number | null, ani: number | null) => Promise<void>;
  status: Status;
  /** "account": guardado en tu cuenta; "local": solo en este teléfono. */
  mode: "account" | "local" | null;
  state: UserState | null;
  ctx: LiveCtx;
  today: string;
  busy: boolean;
  syncError: boolean;
  update: (fn: (s: UserState) => UserState) => void;
  patchSeries: (id: string, patch: Partial<Series>) => void;
  toggleWatched: (id: string, ep: number) => void;
  patchFilm: (id: string, patch: Partial<Film>) => void;
  refresh: () => Promise<void>;
  enterGuest: () => void;
  retry: () => void;
}

const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore fuera de StoreProvider");
  return s;
}

const K = { guest: "mi-anime:guest", local: "mi-anime:local", live: "mi-anime:live", mal: "mi-anime:mal" };
const STALE = 6 * 3600 * 1000;

function normalize(raw: unknown): UserState {
  const r = (raw ?? {}) as Partial<UserState>;
  return {
    version: 1,
    series: Array.isArray(r.series) ? r.series : [],
    films: Array.isArray(r.films) ? r.films : [],
    watched: r.watched ?? {},
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
    lastSeasonCheck: r.lastSeasonCheck ?? null,
  };
}
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
const writeJson = (key: string, value: unknown) => void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);

export function StoreProvider({ children }: { children: ReactNode }) {
  const session = useLovableSession();
  const [guest, setGuest] = useState<boolean | null>(null);
  const [state, setState] = useState<UserState | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [live, setLive] = useState<Record<number, LiveInfo>>({});
  const [mal, setMal] = useState<Record<number, MalInfo>>({});
  const [busy, setBusy] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const stateRef = useRef<UserState | null>(null);
  const liveRef = useRef(live);
  const malRef = useRef(mal);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);
  const today = useMemo(() => toISO(new Date()), []);
  liveRef.current = live;
  malRef.current = mal;

  useEffect(() => {
    void AsyncStorage.getItem(K.guest).then((v) => setGuest(v === "1"), () => setGuest(false));
  }, []);

  const mode: Store["mode"] = session.status === "signedIn" ? "account" : session.status === "signedOut" && guest ? "local" : null;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (!mode) return;
    let alive = true;
    stateRef.current = null;
    setState(null);
    setFailed(false);
    void (async () => {
      try {
        let loaded: unknown;
        if (mode === "account") loaded = (await getState()).state;
        else loaded = (await readJson<unknown>(K.local, null)) ?? (await getStarter()).state;
        if (!alive) return;
        const next = normalize(loaded);
        stateRef.current = next;
        setState(next);
        const cached = await readJson<{ at: number; data: Record<number, LiveInfo> }>(K.live, { at: 0, data: {} });
        const malCache = await readJson<Record<number, MalInfo>>(K.mal, {});
        if (!alive) return;
        setLive(cached.data);
        setMal(malCache);
        liveRef.current = cached.data;
        malRef.current = malCache;
        if (Date.now() - cached.at > STALE || next.series.some(needsLink) || next.lastSeasonCheck !== targetSeason(today).label) void refreshRef.current();
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [mode, attempt, today]);

  const update = useCallback((fn: (s: UserState) => UserState) => {
    const cur = stateRef.current;
    if (!cur) return;
    const next = fn(cur);
    stateRef.current = next;
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const snap = stateRef.current;
      if (!snap) return;
      const doc = JSON.parse(JSON.stringify(snap)) as Record<string, unknown>;
      if (modeRef.current === "account") saveState({ state: doc }).then(() => setSyncError(false), () => setSyncError(true));
      else writeJson(K.local, doc);
    }, 600);
  }, []);

  const saveMal = useCallback((batch: Record<number, MalInfo>) => {
    const next = { ...malRef.current };
    for (const [key, item] of Object.entries(batch)) {
      const id = Number(key);
      if ((item.checkedAt ?? item.at) >= (next[id]?.checkedAt ?? next[id]?.at ?? 0)) next[id] = item;
    }
    malRef.current = next;
    setMal(next);
    writeJson(K.mal, next);
  }, []);

  const loadTracks = useCallback(async (malId: number | null, ani: number | null) => {
    const id = malId ?? -(ani ?? 0);
    const result = await fetchTracks(malId, ani, malRef.current[id]);
    saveMal({ [id]: result });
  }, [saveMal]);

  const refresh = useCallback(async () => {
    const base = stateRef.current;
    if (running.current || !base) return;
    running.current = true;
    setBusy(true);
    try {
      const r = await syncLive(base, today, { live: liveRef.current, mal: malRef.current }, { onPatch: (patches) => update((st) => applySync(st, { patches, added: [], season: null })) });
      if (r.added.length || r.season) update((st) => applySync(st, { patches: {}, added: r.added, season: r.season }));
      setLive(r.live);
      writeJson(K.live, { at: Date.now(), data: r.live });
      await syncMal(stateRef.current ?? base, r.live, malRef.current, saveMal);
    } catch (error) {
      Alert.alert("Actualización incompleta", error instanceof Error ? error.message : "Revisa tu conexión y vuelve a intentar.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [today, update, saveMal]);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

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
  const enterGuest = useCallback(() => {
    setGuest(true);
    void AsyncStorage.setItem(K.guest, "1").catch(() => undefined);
  }, []);

  const status: Status = session.status === "loading" || guest === null ? "loading" : !mode ? "welcome" : failed ? "error" : state ? "ready" : "loading";
  const ctx = useMemo<LiveCtx>(() => ({ live, mal }), [live, mal]);
  const value: Store = { loadTracks, status, mode, state, ctx, today, busy, syncError, update, patchSeries, toggleWatched, patchFilm, refresh, enterGuest, retry: () => setAttempt((n) => n + 1) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
