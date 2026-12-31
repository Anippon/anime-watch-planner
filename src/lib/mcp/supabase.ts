import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ToolError, type ToolContext } from "@lovable.dev/mcp-js";

import { getAuth } from "@/integrations/auth/auth.server";
import { LOVABLE_CLOUD_AUDIENCE } from "@/integrations/supabase/cloud-audience";
import type { Database } from "@/integrations/supabase/types";

export interface CallerDb {
  supabase: SupabaseClient<Database>;
  userId: string;
}

/** Cliente de base de datos que actúa como quien llama: las reglas por usuario (RLS) siguen aplicando. */
export async function supabaseForUser(ctx: ToolContext): Promise<CallerDb> {
  const token = ctx.isAuthenticated() ? ctx.getToken() : null;
  if (!token) throw new ToolError("Debes iniciar sesión para usar el calendario.");
  const auth = getAuth();
  const session = await auth.getSession({ accessToken: token });
  const userId = session?.user.id;
  if (!userId) throw new ToolError("La sesión no es válida. Vuelve a conectar la cuenta.");
  const exchanged = await auth.requestAccessToken({ accessToken: token, audience: LOVABLE_CLOUD_AUDIENCE });
  if (!exchanged) throw new ToolError("No se pudo abrir el calendario con esta cuenta.");
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY");
  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${exchanged.accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { supabase, userId };
}
