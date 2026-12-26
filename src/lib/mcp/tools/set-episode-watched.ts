import { defineTool, ToolError } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { loadState, saveState } from "../state";

export default defineTool({
  name: "set_episode_watched",
  title: "Marcar episodio",
  description: "Marca un episodio de una serie del usuario como visto o no visto. Usa el id que devuelven las otras herramientas.",
  inputSchema: {
    seriesId: z.string().min(1).describe("Id de la serie."),
    episode: z.number().int().min(1).max(5000).describe("Número de episodio."),
    watched: z.boolean().describe("true = visto, false = no visto."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  handler: async ({ seriesId, episode, watched }, ctx) => {
    const { state, ...db } = await loadState(ctx);
    const series = state.series.find((s) => s.id === seriesId);
    if (!series) throw new ToolError("No existe una serie con ese id en el calendario.");
    if (series.totalEpisodes != null && episode > series.totalEpisodes) throw new ToolError(`Esa serie tiene ${series.totalEpisodes} episodios.`);
    const rest = (state.watched[seriesId] ?? []).filter((e) => e !== episode);
    const list = watched ? [...rest, episode].sort((a, b) => a - b) : rest;
    await saveState(db, { ...state, watched: { ...state.watched, [seriesId]: list } });
    const text = `${series.title}: episodio ${episode} ${watched ? "marcado como visto" : "marcado como no visto"}.`;
    return { content: [{ type: "text", text }], structuredContent: { seriesId, episode, watched } };
  },
});
