import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { dayPlan, FILM_LABEL, fridaySlot, isValidISO, longDate } from "@/lib/schedule";

import { itemJson, loadState, NO_LIVE, todayISO } from "../state";

export default defineTool({
  name: "get_day_plan",
  title: "Plan del día",
  description:
    "Devuelve qué episodios tocan ver un día del calendario de anime del usuario, por bloque, y la película u OVA del viernes. Los números de episodio se estiman desde el estreno.",
  inputSchema: { date: z.string().optional().describe("Fecha AAAA-MM-DD. Si falta, hoy en Chile.") },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ date }, ctx) => {
    const day = date ?? todayISO();
    if (!isValidISO(day)) throw new ToolError("Fecha no válida; usa AAAA-MM-DD.");
    const { state } = await loadState(ctx);
    const plan = dayPlan(state, day, NO_LIVE);
    const slot = fridaySlot(state, day);
    const groups = plan.groups.map((g) => ({ label: g.label, items: g.items.map(itemJson) }));
    const film = slot ? { type: FILM_LABEL[slot.type], title: slot.film?.title ?? null, platform: slot.film?.platform ?? null, watched: slot.film?.watched ?? false } : null;
    const lines = groups.flatMap((g) => [
      `${g.label}:`,
      ...g.items.map((i) => `- ${i.title} · ${i.delayed ? "retrasado" : `ep. ${i.episode}`} · ${i.platform}${i.watched ? " · visto" : ""} [${i.seriesId}]`),
    ]);
    if (film) lines.push(`Viernes — ${film.type}: ${film.title ?? "sin título en la cola"}`);
    const text = `${longDate(day)} — ${plan.watched} de ${plan.total} vistos\n${lines.length ? lines.join("\n") : "Nada programado."}`;
    return { content: [{ type: "text", text }], structuredContent: { date: day, total: plan.total, watched: plan.watched, delayed: plan.delayed, groups, film } };
  },
});
