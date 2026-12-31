import { normalizeAccountPreferences, DEFAULT_PORTABLE_TRANSLATION } from "./account-preferences";
import { autoConnect } from "./franchise";
import { connectFilm } from "./franchise";
import { seasons } from "./artwork";
import { reconcile, snapshot, type Snapshot } from "./offline";
import { readDisk, writePublicDisk } from "./disk";
import { fetchTracks } from "./sources";
import { getNetworkMode, networkReady, subscribeNetworkMode } from "./network-policy";
import { queueLibraryTranslations, startBackgroundDownload } from "./background-download";
import { idleTranslationQueue, resumeTranslationQueue, setTranslationSettings, translationSettings } from "./translate";
import { LAST_KEY_POINTER, registerBackgroundSync } from "./background-sync";
import { enableMalOfficial } from "./mal-transport";
import { deviceOffline, subscribeConnectivity, useConnectivity } from "./connectivity";
import { Alert, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { getStarter, getState, saveState } from "./api.gen";
import { useLovableSession } from "./lovable-auth-phone";
import { toggleEpisode, toISO, type LiveCtx } from "./schedule";
import { targetSeason } from "./season";
import { applySync, needsLink, syncLive, syncMal } from "./sync";
import { DEFAULT_NOTIFICATION_SETTINGS, DEFAULT_SETTINGS, type Film, type LiveInfo, type MalInfo, type Series, type UserState } from "./types";
import { removeRating, writeRating, type RatingCategory, type RatingTarget } from "./ratings";
import { normalizeCatchUp, pruneCatchUp } from "./catchup";
import { applyKnownTerritorialLicenses, normalizeTerritorialLicenses } from "./territorial-licenses";

type Status = "loading" | "welcome" | "ready" | "error";
interface Store {
  loadTracks: (mal: number | null, ani: number | null) => Promise<void>;
  status: Status;
  /** "account": guardado en tu cuenta; "local": solo en este teléfono. */
  mode: "account" | "local" | null;
  state: UserState | null;
  currentState: () => UserState | null;
  ctx: LiveCtx;
  today: string;
  busy: boolean;
  syncError: boolean;
  pending: boolean;
  diskError: boolean;
  /** true cuando el teléfono confirma que no hay red. */
  offline: boolean;
  update: (fn: (s: UserState) => UserState) => void;
  patchSeries: (id: string, patch: Partial<Series>) => void;
  toggleWatched: (id: string, ep: number) => void;
  patchFilm: (id: string, patch: Partial<Film>) => void;
  rate: (target: RatingTarget, id: string, score: number, category?: RatingCategory) => void;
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
    series: Array.isArray(r.series) ? r.series.map((s) => applyKnownTerritorialLicenses(s.territorialLicenseEvidence === undefined
      ? s
      : { ...s, territorialLicenseEvidence: normalizeTerritorialLicenses(s.territorialLicenseEvidence) })) : [],
    films: Array.isArray(r.films) ? r.films.map(connectFilm) : [],
    watched: r.watched ?? {},
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
    lastSeasonCheck: r.lastSeasonCheck ?? null,
    ratings: r.ratings ?? {},
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS, ...(r.notificationSettings ?? {}) },
    catchUp: normalizeCatchUp(r.catchUp),
    personalPreferences: normalizeAccountPreferences(r.personalPreferences),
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

async function readPublic<T>(key:string,fallback:T):Promise<T> {
  const hit=await readDisk<T>(key);
  if(hit!==undefined)return hit;
  const older=await readJson(key,fallback);
  void writePublicDisk(key,older);
  return older;
}
const writePublic=(key:string,value:unknown)=>void writePublicDisk(key,value).then(ok=>{if(!ok)writeJson(key,value);});

export function StoreProvider({ children }: { children: ReactNode }) {
  const session = useLovableSession();
  const connectivity = useConnectivity();
  const offline = connectivity.known && !connectivity.online;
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
  const ranking = useRef(false);
  const [today, setToday] = useState(() => toISO(new Date()));
  const refreshed = useRef(0);
  const disconnected = useRef(false);
  liveRef.current = live;
  malRef.current = mal;

  useEffect(() => {
    void AsyncStorage.getItem(K.guest).then((v) => setGuest(v === "1"), () => setGuest(false));
  }, []);

  const mode: Store["mode"] = session.status === "signedIn" ? "account" : session.status === "signedOut" && guest ? "local" : null;
  const account = session.status === "signedIn" ? session.user.id : null;
  // MyAnimeList por su API oficial solo con sesión (la credencial vive en el servidor); sin sesión quedan las fuentes de respaldo.
  useEffect(() => { enableMalOfficial(mode === "account"); }, [mode]);
  const storageKey = account ? "mi-anime:account:v2:" + account : K.local;
  const generation = useRef(0);
  const record = useRef<Snapshot | null>(null);
  const writes = useRef(Promise.resolve());
  const sending = useRef<number | null>(null);
  const [pending, setPending] = useState(false);
  const [diskError, setDiskError] = useState(false);
  const [owner, setOwner] = useState("");
  const prefs = state?.personalPreferences?.translation;
  useEffect(() => {
    if (!mode || owner !== storageKey || !state) return;
    const next = { ...DEFAULT_PORTABLE_TRANSLATION, ...prefs };
    void setTranslationSettings(next).then(() => {
      if (!next.auto || next.queuePaused) return idleTranslationQueue();
      return resumeTranslationQueue();
    }).catch(() => undefined);
  }, [mode, owner, storageKey, !!state, prefs?.auto, prefs?.fallback, prefs?.queuePaused]);
  const persist = useCallback((doc: Snapshot) => {
    const tag = generation.current;
    const raw = JSON.stringify(account ? doc : doc.local);
    writes.current = writes.current.then(async () => {
      try {
        await AsyncStorage.setItem(storageKey, raw);
        if (tag === generation.current) setDiskError(false);
      } catch {
        if (tag === generation.current) setDiskError(true);
      }
    });
  }, [account, storageKey]);

  const accept = useCallback((doc: Snapshot) => {
    record.current = doc;
    stateRef.current = doc.local;
    setState(doc.local);
    setPending(doc.pending);
    setOwner(storageKey);
    persist(doc);
  }, [persist, storageKey]);

  const flush = useCallback(async (pull = false) => {
    const tag = generation.current;
    await networkReady();
    if(getNetworkMode()==="offline"||deviceOffline())return;
    if (!account || sending.current === tag || !record.current || (!pull && !record.current.pending)) return;
    sending.current = tag;
    try {
      const raw=(await getState()).state;
      const supportsPreferences=raw.__accountPreferencesV1===true;
      const remote=normalize(raw);
      // Older backend normalizers silently discard unknown fields. Keep the
      // profile choices pending locally until the backend advertises support.
      const withoutPreferences=(value:UserState):UserState=>({...value,personalPreferences:{}});
      const forServer=(value:UserState)=>supportsPreferences?value:withoutPreferences(value);
      if (tag !== generation.current) return;
      const current = record.current;
      if (!current) return;
      if (!current.pending && (supportsPreferences || !Object.keys(current.local.personalPreferences??{}).length)) {
        if (JSON.stringify(current.local) !== JSON.stringify(remote)) accept(snapshot(remote));
      } else {
        const merged = reconcile(current.base, current.local, remote);
        // If an older backend was previously used, preferences may have been
        // acknowledged only locally. Retain them and mark the dirty snapshot.
        if(!supportsPreferences)merged.personalPreferences=current.local.personalPreferences??{};
        const serverState=forServer(merged);
        if (JSON.stringify(forServer(remote)) !== JSON.stringify(serverState)) {
          await saveState({ state: {
            ...JSON.parse(JSON.stringify(serverState)), __expectedOwner:account,
            ...(supportsPreferences && (typeof raw.__revision==="string"||raw.__revision===null)?{__expectedRevision:raw.__revision}:{}),
          } as Record<string,unknown> });
        }
        if (tag !== generation.current) return;
        const latest = record.current;
        const remaining=!supportsPreferences && Object.keys(merged.personalPreferences??{}).length>0;
        if (latest && latest !== current) {
          accept({base:serverState, local:reconcile(current.local,latest.local,merged), pending:true});
        } else if(remaining)accept({base:serverState,local:merged,pending:true});
        else accept(snapshot(merged));
      }
      disconnected.current = false;
      setSyncError(false);
    } catch {
      if (tag === generation.current) {disconnected.current=true; setSyncError(true);}
    } finally {
      if (sending.current === tag) sending.current = null;
    }
  }, [account,accept]);

  const update = useCallback((fn: (s: UserState) => UserState) => {
    const cur = record.current;
    if (!cur) return;
    const local = fn(cur.local);
    if (local === cur.local) return;
    accept(account ? { base:cur.base, local, pending:true } : snapshot(local));
    if (timer.current) clearTimeout(timer.current);
    if (account) timer.current = setTimeout(() => void flush(), 600);
  }, [account,accept,flush]);

  useEffect(() => {
    const tag = ++generation.current;
    stateRef.current = null;
    record.current = null;
    setState(null);
    setLive({});
    setMal({});
    setOwner("");
    setFailed(false);
    setPending(false);
    disconnected.current = false;
    setSyncError(false);
    setDiskError(false);
    if (!mode) return;
    let startup:ReturnType<typeof setTimeout>|undefined;
    let needsRefresh = false;
    let lastPull = Date.now();
    let lastCheck = 0;
    let lastBackground = 0;
    const resume = () => {
      if (generation.current !== tag || !record.current || AppState.currentState === "background") return;
      const now = toISO(new Date());
      if (now !== today) { setToday(now); return; }
      if(mode==="account"&&getNetworkMode()!=="offline"&&Date.now()-lastBackground>=86400000){lastBackground=Date.now();void startBackgroundDownload(record.current.local,liveRef.current);}
      const pull = disconnected.current || Date.now() - lastPull > 300000;
      if (pull) lastPull = Date.now();
      void flush(pull);
      if (getNetworkMode()!=="offline" && !deviceOffline() && (needsRefresh || Date.now() - refreshed.current > STALE) && Date.now()-lastCheck >= 120000) {
        lastCheck = Date.now();
        needsRefresh = false;
        void refreshRef.current(true);
      }
    };
    void (async () => {
      try {
        await networkReady();
        await writes.current;
        const [backup, cached, malCache] = await Promise.all([
          account ? readJson<Snapshot | null>(storageKey, null) : null,
          readPublic<{at:number;data:Record<number,LiveInfo>}>(K.live,{at:0,data:{}}),
          readPublic<Record<number,MalInfo>>(K.mal,{}),
        ]);
        if (tag !== generation.current) return;
        if(getNetworkMode()==="offline" && account && !backup)throw new Error("Primera carga requiere conexión");
        const loaded = account
          ? backup ?? snapshot(normalize((await getState()).state))
          : snapshot(normalize((await readJson<unknown>(K.local,null)) ?? (await getStarter()).state));
        if (tag !== generation.current) return;
        let doc = { ...loaded, local:normalize(loaded.local), base:normalize(loaded.base) };
        // Migrate the previous device preference only when its owner pointer
        // proves that the same profile was last in use. Never import from a
        // different account or apply guest state to a signed-in account.
        const lastKey = await AsyncStorage.getItem(LAST_KEY_POINTER).catch(() => null);
        if(lastKey===storageKey && !doc.local.personalPreferences?.translation && (!account || backup)){
          const prior = await translationSettings();
          doc = { ...doc, local: { ...doc.local, personalPreferences: { ...doc.local.personalPreferences, translation: prior } }, pending: !!account || doc.pending };
        }
        if (tag !== generation.current) return;
        setLive(cached.data);
        setMal(malCache);
        liveRef.current=cached.data;
        malRef.current=malCache;
        refreshed.current=cached.at;
        accept(doc);
        // La tarea en segundo plano de Android necesita saber qué calendario leer.
        void AsyncStorage.setItem(LAST_KEY_POINTER, storageKey).catch(() => undefined);
        void registerBackgroundSync();
        // Traducción de la biblioteca: funciona sin red con los textos ya guardados y reanuda lo pendiente de la sesión anterior.
        void setTranslationSettings({ ...DEFAULT_PORTABLE_TRANSLATION, ...doc.local.personalPreferences?.translation }).then(() => {
          if (tag === generation.current) return queueLibraryTranslations(doc.local, cached.data);
        }).catch(() => undefined);
        // La base histórica y las imágenes conocidas se preparan después de mostrar el calendario.
        // Nunca bloquea el primer render ni reemplaza datos guardados si la red falla.
        if (mode === "account"){lastBackground=Date.now();void startBackgroundDownload(doc.local,cached.data);}
        if (backup) void flush(true);
        const next = doc.local;
        needsRefresh = next.films.some(f=>f.anilistId && !cached.data[f.anilistId]) || next.series.some(s => needsLink(s) || seasons(s).some(p=>p.anilistId && !cached.data[p.anilistId]?.cover)) || next.lastSeasonCheck !== targetSeason(today).label;
        startup=setTimeout(resume,2000);
      } catch {
        if (tag === generation.current) setFailed(true);
      }
    })();
    const interval = setInterval(resume, 30000);
    const networkUnsubscribe=subscribeNetworkMode(()=>{if(getNetworkMode()!=="offline"){lastPull=0;lastCheck=0;resume();if(record.current&&mode==="account")void startBackgroundDownload(record.current.local,liveRef.current);}});
    // Al volver la red se reanuda sola la sincronización pendiente y las descargas.
    const connectivityUnsubscribe=subscribeConnectivity(()=>{if(!deviceOffline()&&getNetworkMode()!=="offline"){lastPull=0;lastCheck=0;resume();}});
    const subscription = AppState.addEventListener("change", x => {
      if (x === "active") { lastPull = 0; lastCheck = 0; resume(); void resumeTranslationQueue(); }
      // En segundo plano la cola de traducción se detiene tras el texto en curso; lo pendiente queda guardado.
      else if (x === "background") void idleTranslationQueue();
    });
    return () => {
      generation.current++;
      clearInterval(interval);
      if(startup)clearTimeout(startup);
      subscription.remove();networkUnsubscribe();connectivityUnsubscribe();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [mode, account, storageKey, accept, flush, attempt, today]);

  const saveMal = useCallback((batch: Record<number, MalInfo>) => {
    const next = { ...malRef.current };
    for (const [key, item] of Object.entries(batch)) {
      const id = Number(key);
      const prior=next[id];
      if(!prior){next[id]=item;continue;}
      const rank=item.at>=prior.at?item:prior;
      const tracks=(item.checkedAt??0)>=(prior.checkedAt??0)?item:prior;
      next[id]={...prior,...tracks,members:rank.members,score:rank.score,url:rank.url??tracks.url,at:rank.at};
    }
    malRef.current = next;
    setMal(next);
    writePublic(K.mal, next);
  }, []);

  const loadTracks = useCallback(async (malId: number | null, ani: number | null) => {
    const id = malId ?? -(ani ?? 0);
    const result = await fetchTracks(malId, ani, malRef.current[id]);
    saveMal({ [id]: result });
  }, [saveMal]);

  const refresh = useCallback(async (quiet = false) => {
    const tag = generation.current;
    const base = stateRef.current;
    await networkReady();
    if(getNetworkMode()==="offline"){if(!quiet)Alert.alert("Sin conexión","Activa el modo automático o en línea para actualizar.");return;}
    if(deviceOffline()){if(!quiet)Alert.alert("Sin conexión","El teléfono no tiene internet. Se usan los datos guardados y se actualizará solo al volver la red.");return;}
    if (running.current || !base) return;
    running.current = true;
    setBusy(true);
    try {
      const r = await syncLive(base, today, { live: liveRef.current, mal: malRef.current }, { onPatch: (patches) => tag === generation.current && update((st) => applySync(st, { patches, added: [], season: null })) });
      if (tag !== generation.current) return;
      if (r.added.length || r.season) update((st) => applySync(st, { patches: {}, added: r.added, season: r.season }));
      if (base.films.some(f=>f.afterId===undefined && f.anilistId && r.live[f.anilistId]?.prequels?.length)) update(st=>autoConnect(st,r.live));
      // Partial responses are not treated as a fresh full update. Retry after a bounded delay.
      const partial=!!r.warnings?.length;
      refreshed.current = partial?Date.now()-STALE+15*60000:Date.now();
      setSyncError(partial);
      if(partial&&!quiet)Alert.alert("Actualización parcial",r.warnings!.join("\n"));
      liveRef.current = r.live;
      setLive(r.live);
      writePublic(K.live, { at: refreshed.current, data: r.live });
      // The live calendar is already usable. Ranking runs separately, no music fan-out.
      if(!ranking.current){
        ranking.current=true;
        void syncMal(stateRef.current ?? base, r.live, malRef.current, batch => {if (tag === generation.current) saveMal(batch);})
          .catch(()=>{/* MAL rankings are optional; provider health exposes partial failure. */})
          .finally(()=>{ranking.current=false;});
      }
    } catch (error) {
      if (!quiet && tag === generation.current) Alert.alert("Actualización incompleta", error instanceof Error ? error.message : "Revisa tu conexión y vuelve a intentar.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [today, update, saveMal]);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const patchSeries = useCallback((id: string, patch: Partial<Series>) => update((s) => ({ ...s, series: s.series.map((x) => (x.id === id ? { ...x, ...patch } : x)) })), [update]);
  const patchFilm = useCallback((id: string, patch: Partial<Film>) => update((s) => ({ ...s, films: s.films.map((x) => (x.id === id ? { ...x, ...(patch.watched===false && !patch.seenEpisodes ? {seenEpisodes:[]} : {}), ...patch } : x)) })), [update]);
  const rate = useCallback((target: RatingTarget, id: string, score: number, category: RatingCategory = "general") => update((s) => score <= 0 ? removeRating(s, target, id, category) : writeRating(s, target, id, score, category)), [update]);
  const toggleWatched = useCallback(
    (id: string, ep: number) =>
      update((s) => {
        const ani = s.series.find(x=>x.id===id)?.anilistId;
        const now = toISO(new Date());
        // Al recuperar los atrasos, el plan temporal de «Ponerme al día» se retira solo.
        return pruneCatchUp(toggleEpisode(s,id,ep,now,ani ? liveRef.current[ani] : undefined), now);
      }),
    [update],
  );
  const enterGuest = useCallback(() => {
    setGuest(true);
    void AsyncStorage.setItem(K.guest, "1").catch(() => undefined);
  }, []);

  const status: Status = session.status === "loading" || guest === null ? "loading" : !mode ? "welcome" : failed ? "error" : state && owner === storageKey ? "ready" : "loading";
  const ctx = useMemo<LiveCtx>(() => ({ live, mal }), [live, mal]);
  const value: Store = { loadTracks, status, mode, currentState: () => stateRef.current, state: owner === storageKey && mode ? state : null, ctx, today, busy, syncError, pending, diskError, offline, update, patchSeries, toggleWatched, patchFilm, rate, refresh, enterGuest, retry: () => setAttempt((n) => n + 1) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}



