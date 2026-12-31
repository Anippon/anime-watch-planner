// Conecta la fuente oficial de MAL con las operaciones generadas del servidor. Solo lo importa la app (no las pruebas).
import { malAnime, malList } from "./api.gen";
import { setMalTransport, type MalTransport } from "./mal-source";

const transport: MalTransport = {
  anime: (ids) => malAnime({ ids }),
  list: (q) => malList(q),
};
/** Con sesión iniciada la app consulta MAL por su API oficial; sin sesión usa las fuentes de respaldo. */
export function enableMalOfficial(on: boolean) { setMalTransport(on ? transport : undefined); }
