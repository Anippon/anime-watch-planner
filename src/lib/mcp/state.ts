import type { ToolContext } from "@lovable.dev/mcp-js";

import { initialState, normalizeState } from "@/lib/initial";
import { isValidISO, type LiveCtx, type PlanItem, toISO } from "@/lib/schedule";
import type { Series, UserState } from "@/lib/types";

import { type CallerDb, supabaseForUser } from "./supabase";

// Los datos en vivo (emisión real, seguidores al día) viven en el dispositivo, no en el servidor.
export const NO_LIVE: LiveCtx = { live: {}, mal: {} };

export async function loadState(ctx: ToolContext): Promise<CallerDb & { state: UserState }> {
  const db = await supabaseForUser(ctx);
  const { data, error } = await db.supabase.from("user_states").select("data").eq("user_id", db.userId).maybeSingle();
  if (error) throw error;
  return { ...db, state: data ? normalizeState(data.data) : initialState() };
}

export async function saveState(db: CallerDb, state: UserState): Promise<void> {
  const data = JSON.parse(JSON.stringify(state)) as Record<string, never>;
  const { error } = await db.supabase.from("user_states").upsert({ user_id: db.userId, data, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** Hoy en la zona horaria del calendario (Chile). */
export function todayISO(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return isValidISO(parts) ? parts : toISO(new Date());
}

export const seriesJson = (s: Series) => ({
  id: s.id,
  title: s.title,
  kind: s.kind,
  status: s.status,
  platform: s.platform,
  premiere: s.premiere,
  days: [...s.days],
  block: s.block,
  totalEpisodes: s.totalEpisodes,
  hype: s.hype,
});

export const itemJson = (it: PlanItem) => ({
  seriesId: it.series.id,
  title: it.series.title,
  kind: it.series.kind,
  platform: it.series.platform,
  episode: it.info.ep,
  delayed: it.info.delayed,
  estimated: it.info.estimated,
  nextAir: it.info.nextAir,
  watched: it.watched,
});
