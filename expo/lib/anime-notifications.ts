import { addDays, episodeFor, liveOf } from "./schedule";
import type { LiveCtx } from "./schedule";
import type { UserState } from "./types";
import { defineNotifications, getNotificationPermissionState, type Planned } from "./os/notifications";

type AnimeKind = "anime-before" | "anime-at" | "anime-after";

export const animeNotifications = defineNotifications<AnimeKind>({
  "anime-before": { label: "Anime · antes del episodio", thread: "anime", interruption: "active" },
  "anime-at": { label: "Anime · episodio disponible", thread: "anime", interruption: "timeSensitive" },
  "anime-after": { label: "Anime · seguimiento", thread: "anime", interruption: "passive", sound: false, actions: [{ id: "watched", title: "Marcar visto", opensApp: true }, { id: "snooze", title: "Recordar en 30 min", snoozeMinutes: 30 }] },
});

function inQuietHour(date: Date, start: number | null, end: number | null) {
  if (start == null || end == null || start === end) return false;
  const hour = date.getHours();
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

function episodeMoment(state: UserState, id: string, ep: number, date: string, ctx: LiveCtx) {
  const series = state.series.find(s => s.id === id);
  const live = series ? liveOf(series, ctx) : undefined;
  const air = live?.schedule.find(x => x.episode === ep);
  if (air) {
    const exact = new Date(air.at * 1000);
    const localDate = `${exact.getFullYear()}-${String(exact.getMonth() + 1).padStart(2, "0")}-${String(exact.getDate()).padStart(2, "0")}`;
    // Use the confirmed moment only when it lands on the selected local viewing day.
    // Otherwise keep the person's chosen calendar day and use their reminder time.
    if (localDate === date && exact.getTime() > Date.now()) return exact;
  }
  const moment = new Date(date + "T00:00:00");
  const settings = state.notificationSettings;
  moment.setHours(settings?.dailyHour ?? 20, settings?.dailyMinute ?? 0, 0, 0);
  return moment;
}

export function plannedAnimeNotifications(state: UserState, today: string, ctx: LiveCtx): Planned<AnimeKind>[] {
  const settings = state.notificationSettings;
  if (!settings?.enabled) return [];
  const result: Planned<AnimeKind>[] = [];
  const now = Date.now();
  for (const series of state.series) {
    if (series.status !== "plan") continue;
    const watched = new Set(state.watched[series.id] ?? []);
    const scheduledEpisodes = new Set<number>();
    for (let offset = 0; offset < 14; offset++) {
      const date = addDays(today, offset);
      if (!series.days.includes((new Date(date + "T12:00:00").getDay() + 6) % 7)) continue;
      const info = episodeFor(series, date, liveOf(series, ctx));
      if (!info?.ep || watched.has(info.ep) || scheduledEpisodes.has(info.ep)) continue;
      const moment = episodeMoment(state, series.id, info.ep, date, ctx);
      const before = new Date(moment.getTime() - settings.beforeMinutes * 60_000);
      const after = new Date(moment.getTime() + settings.afterMinutes * 60_000);
      const base = `${series.id}:${info.ep}`;
      const entries: Planned<AnimeKind>[] = [
        { id: base + ":before", kind: "anime-before", title: `En ${settings.beforeMinutes} min · ${series.title}`, subtitle: `Episodio ${info.ep} · día planificado`, at: before, data: { seriesId: series.id, episode: info.ep } },
        { id: base + ":at", kind: "anime-at", title: `${series.title} · episodio ${info.ep}`, subtitle: "Ya corresponde verlo", at: moment, data: { seriesId: series.id, episode: info.ep } },
        { id: base + ":after", kind: "anime-after", title: `¿Viste ${series.title}?`, subtitle: `Episodio ${info.ep}`, at: after, data: { seriesId: series.id, episode: info.ep } },
      ];
      const futureEntries = entries.filter(entry => entry.at instanceof Date && entry.at.getTime() > now && !inQuietHour(entry.at, settings.quietStart, settings.quietEnd));
      if (futureEntries.length) {
        result.push(...futureEntries);
        scheduledEpisodes.add(info.ep);
      }
    }
  }
  return result.slice(0, 120);
}
export function useAnimeNotifications(state: UserState | null, today: string, ctx: LiveCtx, onWatched?: (seriesId: string, episode: number) => void) {
  const list = state ? plannedAnimeNotifications(state, today, ctx) : [];
  animeNotifications.useSchedule(list, { scope: "anime" });
  animeNotifications.useAction("anime-after", event => {
    const seriesId = typeof event.data.seriesId === "string" ? event.data.seriesId : "";
    const episode = Number(event.data.episode);
    if (event.action === "watched" && seriesId && Number.isInteger(episode) && episode > 0) onWatched?.(seriesId, episode);
  });
  return animeNotifications;
}

export { askNotificationPermission, useNotificationPermission } from "./os/notifications";
/** Comprueba permiso y programación ya registrada en Android; no crea ni dispara avisos. */
export async function inspectAnimeNotificationPlan(state: UserState, today: string, ctx: LiveCtx) {
  const permission = await getNotificationPermissionState();
  const enabled = !!state.notificationSettings?.enabled;
  const expected = enabled ? plannedAnimeNotifications(state, today, ctx).map(item => item.id) : [];
  const scheduled = permission === "granted" || permission === "provisional"
    ? await animeNotifications.upcoming("anime")
    : [];
  return { enabled, permission, expectedIds: expected, scheduledIds: scheduled.map(item => item.id) };
}
