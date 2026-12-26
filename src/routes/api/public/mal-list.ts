import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { MalListInput, MalListOutput } from "@/lib/api-schemas/mal";

export const Route = createFileRoute("/api/public/mal-list")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "malList",
        summary: "Búsqueda, rankings y temporadas de MyAnimeList (API oficial).",
        input: MalListInput,
        output: MalListOutput,
        handler: async ({ input }) => {
          const { malConfigured, malList, MalError } = await import("@/lib/mal-official.server");
          if (!malConfigured()) return { configured: false, items: [], more: false };
          try { return { configured: true, ...(await malList(input)) }; }
          catch (e) {
            console.error("MAL oficial", e instanceof MalError ? e.status : "error");
            throw apiError(502, "MyAnimeList no respondió");
          }
        },
      }),
    ),
  },
});
