import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { initialState, normalizeState } from "@/lib/initial";

// El calendario completo viaja como un solo documento; su forma la valida normalizeState.
const StateDoc = z.object({ state: z.record(z.string(), z.unknown()) });
const toJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, never>;

export const Route = createFileRoute("/api/public/state")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getState",
        output: StateDoc,
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase.from("user_states").select("data").eq("user_id", userId).maybeSingle();
          if (error) throw error;
          if (data) return { state: toJson(normalizeState(data.data)) };
          const fresh = toJson(initialState());
          const ins = await supabase.from("user_states").upsert({ user_id: userId, data: fresh }, { onConflict: "user_id", ignoreDuplicates: true });
          if (ins.error) throw ins.error;
          // Another device may already have saved a state after our first read.
          const current = await supabase.from("user_states").select("data").eq("user_id", userId).maybeSingle();
          if (current.error) throw current.error;
          return { state: current.data ? toJson(normalizeState(current.data.data)) : fresh };
        },
      }),
      apiPut({
        name: "saveState",
        input: StateDoc,
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          if (input.state.__expectedOwner !== undefined && input.state.__expectedOwner !== userId) throw apiError(403, "La cuenta cambió; vuelve a sincronizar.");
          if (!Array.isArray(input.state["series"]) || JSON.stringify(input.state).length > 3_000_000) throw apiError(400, "Calendario no válido");
          // Older APKs don't send this field. Do not let a legacy client erase
          // portable preferences simply by saving its own calendar.
          if (!Object.hasOwn(input.state, "personalPreferences")) {
            const existing = await supabase.from("user_states").select("data").eq("user_id", userId).maybeSingle();
            if (existing.error) throw existing.error;
            if (existing.data) input.state.personalPreferences = normalizeState(existing.data.data).personalPreferences;
          }
          const data = toJson(normalizeState(input.state));
          const { error } = await supabase.from("user_states").upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
          if (error) throw error;
          return { ok: true };
        },
      }),
    ),
  },
});

