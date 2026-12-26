import { catalogPage, fetchAniWork, fetchMalWork, type Work } from "./catalog";
import { savedWork, storedPage, rememberWorks } from "./local-catalog";
import { safeMatch, type RepairTarget } from "./diagnostic-metadata";

export type RepairTrace = { at: string; attempts: string[]; result: string };
export async function resolveMetadata(target: RepairTarget, needCover: boolean, cancelled: () => boolean): Promise<{ work?: Work; trace: RepairTrace }> {
  const trace: RepairTrace = { at: new Date().toISOString(), attempts: [], result: "Sin coincidencia segura" };
  if (!target.supported) { trace.result = "Obra manual o de acción real: requiere revisión manual"; return {trace}; }
  let best: Work | undefined;
  const accept = (rows: Work[], label: string) => {
    const hit = safeMatch(best ? {...target,malId:target.malId??best.malId,anilistId:target.anilistId??best.anilistId} : target, rows);
    trace.attempts.push(label + ": " + (!hit ? "sin coincidencia segura" : hit.cover ? "identificada con portada" : "identificada, sin portada"));
    if (hit) best = best ? {...hit,malId:hit.malId??best.malId,anilistId:hit.anilistId??best.anilistId,cover:hit.cover??best.cover} : hit;
    return !!hit && (!needCover || !!hit.cover);
  };
  const error = (e: unknown) => /HTTP \d{3}/.exec(String(e))?.[0] ?? (/límite temporal/.test(String(e)) ? "fuente en pausa" : /tiempo|timeout/i.test(String(e)) ? "tiempo agotado" : "consulta no completada");
  const ids = !!(target.malId || target.anilistId);
  const search = async (provider: "AniList" | "MyAnimeList") => {
    const page = await catalogPage(target.title, 1, target.format, provider);
    // A truncated search cannot prove uniqueness.
    if (page.more) {trace.attempts.push(provider + ": búsqueda con más resultados; revisar manualmente"); return false;}
    return accept(page.rows, provider);
  };
  const finish = async () => {
    if (cancelled()) {trace.result = "Cancelado"; return {trace};}
    if (best) { await rememberWorks([best]).catch(()=>undefined); trace.result = needCover && !best.cover ? "ID localizado; portada no disponible" : "Metadatos localizados; pendientes de verificar"; }
    return {work:best,trace};
  };
  try {
    if (ids) {
      const rows: Work[] = [];
      for (const key of [target.anilistId ? "al-"+target.anilistId : "", target.malId ? "mal-"+target.malId : ""].filter(Boolean)) {
        const w=await savedWork(key); if(w) rows.push(w);
      }
      if (accept(rows,"Catálogo local")) return finish();
    } else {
      const page=await storedPage({q:target.title,page:1,format:target.format,status:"all"});
      if (page && !page.more && accept(page.rows,"Catálogo local")) return finish();
      if (!page || page.more) trace.attempts.push("Catálogo local: no concluyente");
    }
  } catch { trace.attempts.push("Catálogo local: no comprobado"); }
  if (cancelled()) return finish();
  try {
    if (ids ? accept([await fetchAniWork(target)],"AniList") : await search("AniList")) return finish();
  } catch (e) { trace.attempts.push("AniList: " + error(e)); }
  if (cancelled()) return finish();
  // Never guess a MAL record from a known AniList-only ID. Search MAL only for an unlinked work.
  const mal = target.malId ?? best?.malId;
  try {
    if (mal) accept([await fetchMalWork(mal)],"Jikan/MAL (respaldo)");
    else if (!ids && !best) await search("MyAnimeList");
  } catch (e) { trace.attempts.push("Jikan/MAL (respaldo): " + error(e)); }
  return finish();
}
