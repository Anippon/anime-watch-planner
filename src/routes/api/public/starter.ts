import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { initialState } from "@/lib/initial";

// Calendario de partida, sin datos de ninguna persona: lo usa el teléfono antes de iniciar sesión.
export const Route = createFileRoute("/api/public/starter")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getStarter",
        public: true,
        output: z.object({ state: z.record(z.string(), z.unknown()) }),
        handler: async () => ({ state: JSON.parse(JSON.stringify(initialState())) as Record<string, never> }),
      }),
    ),
  },
});
