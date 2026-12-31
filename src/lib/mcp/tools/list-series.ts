import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

import { loadState, seriesJson } from "../state";

export default defineTool({
  name: "list_series",
  title: "Series del calendario",
  description: "Lista las series del calendario del usuario con su plataforma, días y estado. Sirve para encontrar el id de una serie.",
  inputSchema: {
    status: z.enum(["plan", "banca", "descartado"]).optional().describe("plan = en el calendario, banca = en espera, descartado."),
    kind: z.enum(["simulcast", "finalizado", "liveaction"]).optional().describe("Tipo de serie."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ status, kind }, ctx) => {
    const { state } = await loadState(ctx);
    const series = state.series.filter((s) => (!status || s.status === status) && (!kind || s.kind === kind)).map(seriesJson);
    const text = series.length ? series.map((s) => `- ${s.title} · ${s.kind} · ${s.status} · ${s.platform} [${s.id}]`).join("\n") : "Sin series.";
    return { content: [{ type: "text", text }], structuredContent: { count: series.length, series } };
  },
});
