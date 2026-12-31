import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { MalAnimeInput, MalAnimeOutput } from "@/lib/api-schemas/mal";

export const Route = createFileRoute("/api/public/mal")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "malAnime",
        summary: "Fichas públicas de MyAnimeList por identificador (API oficial).",
        input: MalAnimeInput,
        output: MalAnimeOutput,
        handler: async ({ input }) => {
          const { malConfigured, malDetails, MalError } = await import("@/lib/mal-official.server");
          if (!malConfigured()) return { configured: false, items: [], missing: input.ids };
          try { return { configured: true, ...(await malDetails(input.ids)) }; }
          catch (e) {
            console.error("MAL oficial", e instanceof MalError ? e.status : "error");
            throw apiError(502, "MyAnimeList no respondió");
          }
        },
      }),
    ),
  },
});
