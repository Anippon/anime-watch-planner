import { mergeAccountPreferences } from "./account-preferences";
import type { UserState, RatingValue } from "./types";

export interface Snapshot { base: UserState; local: UserState; pending: boolean }
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Solo aplicar las claves editadas en este dispositivo desde el último guardado confirmado.
function fields<T extends object>(old: T, local: T, remote: T): T {
  const out = { ...remote };
  for (const k of new Set([...Object.keys(old), ...Object.keys(local)]) as Set<keyof T>) {
    if (!equal(local[k], old[k])) {
      if (local[k] === undefined) delete out[k]; else out[k] = local[k];
    }
  }
  return out;
}

function items<T extends { id: string }>(base: T[], local: T[], remote: T[]): T[] {
  const old = new Map(base.map(x => [x.id, x]));
  const mine = new Map(local.map(x => [x.id, x]));
  const ids = new Set(remote.map(x => x.id));
  const merged: T[] = [];
  for (const row of remote) {
    const start = old.get(row.id);
    const edit = mine.get(row.id);
    if (start && !edit) continue;
    merged.push(start && edit ? fields(start, edit, row) : row);
  }
  for (const row of local) if (!ids.has(row.id) && !old.has(row.id)) merged.push(row);
  return merged;
}

function mergeRatings(base: UserState["ratings"], local: UserState["ratings"], remote: UserState["ratings"]): Record<string, RatingValue> {
  const out = { ...remote };
  for (const key of new Set([...Object.keys(base ?? {}), ...Object.keys(local ?? {})])) {
    const before=base?.[key], after=local?.[key], other=remote?.[key];
    if (equal(before,after)) continue;
    if (!after) { delete out[key]; continue; }
    out[key] = before && other ? { ...fields(before,after,other), categories: fields(before.categories??{},after.categories??{},other.categories??{}) } : after;
  }
  return out;
}
export function reconcile(base: UserState, local: UserState, remote: UserState): UserState {
  const watched = { ...remote.watched };
  for (const id of new Set([...Object.keys(base.watched), ...Object.keys(local.watched)])) {
    const before = new Set(base.watched[id] ?? []);
    const after = new Set(local.watched[id] ?? []);
    const result = new Set(remote.watched[id] ?? []);
    for (const ep of before) if (!after.has(ep)) result.delete(ep);
    for (const ep of after) if (!before.has(ep)) result.add(ep);
    if (!equal(base.watched[id], local.watched[id])) watched[id] = [...result].sort((a,b)=>a-b);
  }
  const notificationSettings = base.notificationSettings && local.notificationSettings && remote.notificationSettings ? fields(base.notificationSettings,local.notificationSettings,remote.notificationSettings) : equal(local.notificationSettings, base.notificationSettings) ? remote.notificationSettings : local.notificationSettings;
  const { notificationSettings: _previous, ...remoteState } = remote;
  return {
    ...remoteState, watched,
    series: items(base.series, local.series, remote.series),
    films: items(base.films, local.films, remote.films),
    settings: fields(base.settings, local.settings, remote.settings),
    lastSeasonCheck: local.lastSeasonCheck === base.lastSeasonCheck ? remote.lastSeasonCheck : local.lastSeasonCheck,
    ratings: mergeRatings(base.ratings,local.ratings,remote.ratings),
    ...((base.notificationSettings && local.notificationSettings && remote.notificationSettings ? fields(base.notificationSettings,local.notificationSettings,remote.notificationSettings) : equal(local.notificationSettings, base.notificationSettings) ? remote.notificationSettings : local.notificationSettings) !== undefined ? { notificationSettings: base.notificationSettings && local.notificationSettings && remote.notificationSettings ? fields(base.notificationSettings,local.notificationSettings,remote.notificationSettings) : equal(local.notificationSettings, base.notificationSettings) ? remote.notificationSettings : local.notificationSettings } : {}),
    // El plan temporal es un solo documento: gana el del teléfono solo si se cambió aquí.
    personalPreferences: mergeAccountPreferences(base.personalPreferences, local.personalPreferences, remote.personalPreferences),
    catchUp: equal(local.catchUp ?? null, base.catchUp ?? null) ? remote.catchUp ?? null : local.catchUp ?? null,
  };
}

export function snapshot(state: UserState): Snapshot {
  return { base: state, local: state, pending: false };
}
