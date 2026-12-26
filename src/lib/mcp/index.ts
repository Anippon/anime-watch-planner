import { auth, defineMcp } from "@lovable.dev/mcp-js";

import { lovable } from "@/integrations/lovable.server";

import getDayPlan from "./tools/get-day-plan";
import getPendingEpisodes from "./tools/get-pending-episodes";
import listSeries from "./tools/list-series";
import setEpisodeWatched from "./tools/set-episode-watched";

export default defineMcp({
  name: "anime-watch-planner",
  title: "Anime Watch Planner",
  version: "0.1.0",
  instructions:
    "Calendario personal de anime del usuario que inició sesión. Consulta qué toca ver un día, los episodios pendientes y las series, y marca episodios como vistos. Las fechas van en formato AAAA-MM-DD y la semana empieza el lunes.",
  auth: auth.oauth.issuer({
    issuer: lovable.auth.getProvider().issuer,
    resourceMode: "lovable-managed",
    requiredScopes: ["openid", "email", "profile", "offline"],
  }),
  tools: [getDayPlan, getPendingEpisodes, listSeries, setEpisodeWatched],
});
