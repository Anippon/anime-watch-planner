// Copia de src/lib/replacement.ts: edita ese archivo y vuelve a copiarlo aquí.
import { addDays, effectivePremiere, liveOf, malOf, weekday } from "./schedule";
import type { LiveCtx } from "./schedule";
import type { Series, UserState } from "./types";
import { isHidiveOnlyForLatam } from "./territorial-licenses";

export function replacement(state: UserState, out: Series, ctx: LiveCtx, today: string, rating = false) {
  if (out.status !== "plan" || out.kind !== "simulcast" || !out.days.length) return null;
  const start = effectivePremiere(out, liveOf(out, ctx));
  const from = start && start > today ? start : today;
  const next = Math.min(...out.days.map(d => (d - weekday(from) + 7) % 7));
  const slot = addDays(from, next);
  const choices = state.series.flatMap(s => {
    if (s.status !== "banca" || s.id === out.id) return [];
    const services = s.anilistId ? ctx.live[s.anilistId]?.links.map((link) => link.site) ?? [] : [];
    if (isHidiveOnlyForLatam(services, s.platform, s.territorialLicenseEvidence)) return [];
    const live = liveOf(s, ctx);
    const mal = malOf(s, ctx);
    return [{ s, members: mal?.members ?? 0, score: mal?.score ?? 0, popularity: live?.popularity ?? s.hype }];
  });
  const useScore = rating && choices.some(x => x.score > 0);
  const best = choices.sort((a,b) => (useScore ? b.score - a.score : 0) ||
    b.members - a.members || b.popularity - a.popularity || a.s.id.localeCompare(b.s.id))[0];
  if (!best) return null;
  const reason = useScore ? best.score + "/10 MAL" : best.members ?
    best.members.toLocaleString("es-CL") + " seguidores MAL" : "popularidad de respaldo";
  return { series: best.s, reason, slot };
}

export function changeSlot(out: Series, selected: ReturnType<typeof replacement>, patch: Partial<Series> | null) {
  const incoming = selected?.series;
  const apply = (state: UserState): UserState => ({
    ...state, series: state.series.flatMap((s): Series[] => {
      if (s.id === out.id) return patch ? [{ ...s, ...patch }] : [];
      if (incoming && s.id === incoming.id && s.status === "banca")
        return [{ ...s, status: "plan", days: [...out.days], block: out.block }];
      return [s];
    }),
  });
  const undo = (state: UserState): UserState => {
    const series = state.series.map(s => {
      if (s.id === out.id) return { ...s, status: out.status, days: out.days, block: out.block };
      if (incoming && s.id === incoming.id && s.status === "plan")
        return { ...s, status: incoming.status, days: incoming.days, block: incoming.block };
      return s;
    });
    return { ...state, series: series.some(s => s.id === out.id) ? series : [...series, out] };
  };
  return { apply, undo, message: incoming ? "Entra " + incoming.title : "Sin reemplazo disponible para ese cupo" };
}
