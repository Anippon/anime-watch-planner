// Biografías de personajes y de artistas (seiyuus, equipo) desde AniList, guardadas en el teléfono. Solo se consultan al pedirlas.
import { readDisk, writeDisk } from "./profile-cache";
import { aniQuery } from "./public-api";
import { cleanBiography } from "./translate-core";

type Saved = { text: string; at: number };
const MONTH = 30 * 86400000;
/** Texto de la biografía sin spoilers; cadena vacía si la fuente no tiene. Lanza solo si no hay copia guardada y la consulta falla. */
export async function biography(kind: "character" | "staff", id: number): Promise<string> {
  const key = `bio1:${kind}:${id}`;
  const saved = await readDisk<Saved>(key);
  if (saved && Date.now() - saved.at < MONTH) return saved.text;
  try {
    const field = kind === "character" ? "Character" : "Staff";
    const data = await aniQuery<Record<string, { description?: string | null } | null>>(`query($id:Int!){${field}(id:$id){description(asHtml:false)}}`, { id });
    const text = cleanBiography(data[field]?.description ?? "");
    writeDisk(key, { text, at: Date.now() } satisfies Saved);
    return text;
  } catch (e) {
    if (saved) return saved.text;
    throw e;
  }
}
