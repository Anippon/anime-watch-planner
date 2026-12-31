import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { initialState, normalizeState } from "@/lib/initial";

// El calendario completo viaja como un solo documento; su forma la valida normalizeState.
const StateDoc = z.object({ state: z.record(z.string(), z.unknown()) });
const toJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, never>;
const responseState=(raw:unknown, revision:string|null|undefined)=>({
  ...toJson(normalizeState(raw)), __accountPreferencesV1:true, __revision:revision??null,
});

export const Route = createFileRoute("/api/public/state")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getState",
        output: StateDoc,
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase.from("user_states").select("data,updated_at").eq("user_id", userId).maybeSingle();
          if (error) throw error;
          if (data) return { state: responseState(data.data,data.updated_at) };
          const fresh = toJson(initialState());
          const ins = await supabase.from("user_states").upsert({ user_id: userId, data: fresh }, { onConflict: "user_id", ignoreDuplicates: true });
          if (ins.error) throw ins.error;
          // Another device may already have saved a state after our first read.
          const current = await supabase.from("user_states").select("data,updated_at").eq("user_id", userId).maybeSingle();
          if (current.error) throw current.error;
          return { state: responseState(current.data?.data??fresh,current.data?.updated_at) };
        },
      }),
      apiPut({
        name: "saveState",
        input: StateDoc,
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          if (input.state["__expectedOwner"] !== undefined && input.state["__expectedOwner"] !== userId) throw apiError(403, "La cuenta cambió; vuelve a sincronizar.");
          if (!Array.isArray(input.state["series"]) || JSON.stringify(input.state).length > 3_000_000) throw apiError(400, "Calendario no válido");
          // Older APKs don't send this field. Do not let a legacy client erase
          // portable preferences simply by saving its own calendar.
          if (!Object.hasOwn(input.state, "personalPreferences")) {
            const existing = await supabase.from("user_states").select("data,updated_at").eq("user_id", userId).maybeSingle();
            if (existing.error) throw existing.error;
            if (existing.data) input.state["personalPreferences"] = normalizeState(existing.data.data).personalPreferences;
          }
          const data = toJson(normalizeState(input.state));
          if(Object.hasOwn(input.state,"__expectedRevision")){
            const revision=input.state["__expectedRevision"];
            if(revision!==null&&(typeof revision!=="string"||!Number.isFinite(Date.parse(revision))))throw apiError(400,"Revisión no válida");
            let query=supabase.from("user_states").update({data,updated_at:new Date().toISOString()}).eq("user_id",userId);
            query=revision===null?query.is("updated_at",null):query.eq("updated_at",revision as string);
            const result=await query.select("updated_at").maybeSingle();
            if(result.error)throw result.error;
            if(!result.data)throw apiError(409,"El calendario cambió en otro dispositivo; vuelve a sincronizar.");
          }else{
            const {error}=await supabase.from("user_states").upsert({user_id:userId,data,updated_at:new Date().toISOString()});
            if(error)throw error;
          }
          return { ok: true };
        },
      }),
    ),
  },
});

