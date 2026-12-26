import { defineTool } from "@lovable.dev/mcp-js";

import { pendingItems } from "@/lib/schedule";

import { itemJson, loadState, NO_LIVE, todayISO } from "../state";

export default defineTool({
  name: "get_pending_episodes",
  title: "Episodios pendientes",
  description: "Lista los episodios que ya tocaban antes de hoy y el usuario aún no marca como vistos (máximo 60).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_args, ctx) => {
    const { state } = await loadState(ctx);
    const all = pendingItems(state, todayISO(), NO_LIVE);
    const items = all.slice(-60).map((it) => ({ ...itemJson(it), date: it.date }));
    const text = items.length
      ? `${all.length} pendientes:\n${items.map((i) => `- ${i.date} · ${i.title} ep. ${i.episode} [${i.seriesId}]`).join("\n")}`
      : "No hay episodios pendientes.";
    return { content: [{ type: "text", text }], structuredContent: { count: all.length, items } };
  },
});
