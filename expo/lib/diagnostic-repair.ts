import { catalogPage, fetchAniWork, fetchMalWork, type Work } from "./catalog";
import { savedWork, storedPage, rememberWorks } from "./local-catalog";
import { blockedCover, rankCandidates, REPAIR_V, safeMatch, titleParts, type RepairTarget, type RepairTrace } from "./diagnostic-metadata";
import { malOfficialReady } from "./mal-source";

export type { RepairTrace } from "./diagnostic-metadata";
export async function resolveMetadata(target: RepairTarget, needCover: boolean, cancelled: () => boolean): Promise<{ work?: Work; trace: RepairTrace }> {
  const trace: RepairTrace = { at: new Date().toISOString(), attempts: [], result: "Sin coincidencia segura", v: REPAIR_V };
  if (!target.supported) { trace.result = "Obra manual o de acción real: requiere revisión manual"; return {trace}; }
  let best: Work | undefined;
  const accept = (found: Work[], label: string) => {
    const rows = found.map((w) => blockedCover(w.cover) ? { ...w, cover: null } : w);
    const hit = safeMatch(best ? {...target,malId:target.malId??best.malId,anilistId:target.anilistId??best.anilistId} : target, rows);
    trace.attempts.push(label + ": " + (!hit ? "sin coincidencia segura" : hit.cover ? "identificada con portada" : "identificada, sin portada"));
    if (hit) best = best ? {...hit,malId:hit.malId??best.malId,anilistId:hit.anilistId??best.anilistId,cover:hit.cover??best.cover} : hit;
    return !!hit && (!needCover || !!hit.cover);
  };
  const error = (e: unknown) => /HTTP \d{3}/.exec(String(e))?.[0] ?? (/límite temporal/.test(String(e)) ? "fuente en pausa" : /tiempo|timeout/i.test(String(e)) ? "tiempo agotado" : "consulta no completada");
  const label = (provider: "AniList" | "MyAnimeList") => provider === "AniList" ? provider : malOfficialReady() ? "MyAnimeList (API oficial)" : "Jikan/MAL (respaldo)";
  const ids = !!(target.malId || target.anilistId);
  const curatedAniIds: Record<string, number> = {
    "the world's finest assassin gets reincarnated... season 2": 169579,
    "i got a cheat skill in another world... season 2": 209980,
    "the final-boss prince is obsessed with the chubby villainess": 207782,
    "i lost my adventurer's license, adorable daughter": 205430,
    "the diary of a middle-aged sage in another world": 211258,
    "otherworldly munchkin: 1 hp speedrun": 183960,
    "mera × death": 217433,
    "nabetama - getting shots on frying pan": 213498,
    "love live! hasunosora girls' high school": 210157,
    "love live! nijigasaki: final chapter (parte 3)": 186603,
  };
  const curatedId = ids ? undefined : curatedAniIds[target.title.trim().replace(/\\s+/g, " ").toLowerCase()];
  const queries = titleParts(target.title).queries;
  const search = async (provider: "AniList" | "MyAnimeList") => {
    const rows: Work[] = [];
    for (const [i, q] of queries.entries()) {
      // Las variantes del nombre se buscan sin filtro de formato: la fuente puede catalogar la obra como ONA u OVA.
      const page = await catalogPage(q, 1, i ? "ALL" : target.format, provider);
      // Una búsqueda truncada no prueba unicidad por sí sola: solo vale si además el año acota la obra.
      if (page.more && !target.year) {trace.attempts.push(label(provider) + ": búsqueda con más resultados y sin año para acotar; elegir a mano"); return false;}
      rows.push(...page.rows);
      if (cancelled()) return false;
    }
    return accept(rows, label(provider) + (queries.length > 1 ? ` (${queries.length} variantes del nombre)` : ""));
  };
  const finish = async () => {
    if (cancelled()) {trace.result = "Cancelado"; return {trace};}
    if (best) { await rememberWorks([best]).catch(()=>undefined); trace.result = needCover && !best.cover ? "ID localizado; portada no disponible" : "Metadatos localizados; pendientes de verificar"; }
    return {work:best,trace};
  };
  try {
    if (curatedId) {
      const curated = await fetchAniWork({ malId: null, anilistId: curatedId });
      const year = curated.year ?? (curated.startDate ? Number(curated.startDate.slice(0, 4)) : undefined);
      const yearMatches = !target.year || !year || Math.abs(target.year - year) <= 1;
      const formatMatches = target.format === curated.format || target.format === "TV" && curated.format === "TV_SHORT" || target.format === "SPECIAL" && curated.format === "TV_SPECIAL";
      if (curated.anilistId === curatedId && formatMatches && yearMatches) {
        best = curated;
        trace.attempts.push(`AniList: ficha exacta confirmada por título y formato (ID ${curatedId})`);
        return finish();
      }
      trace.attempts.push(`AniList: el vínculo sugerido no coincide en formato o año (ID ${curatedId}); requiere revisión manual`);
    }
    if (ids) {
      const rows: Work[] = [];
      for (const key of [target.anilistId ? "al-"+target.anilistId : "", target.malId ? "mal-"+target.malId : ""].filter(Boolean)) {
        const w=await savedWork(key); if(w) rows.push(w);
      }
      if (accept(rows,"Catálogo local")) return finish();
    } else {
      const rows: Work[] = []; let conclusive = true;
      for (const [i, q] of queries.entries()) {
        const page=await storedPage({q,page:1,format:i?"ALL":target.format,status:"all"});
        if (!page || page.more) conclusive = false; else rows.push(...page.rows);
      }
      if (conclusive && accept(rows,"Catálogo local")) return finish();
      if (!conclusive) trace.attempts.push("Catálogo local: no concluyente");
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
    if (mal) accept([await fetchMalWork(mal)],label("MyAnimeList"));
    else if (!ids && !best) await search("MyAnimeList");
  } catch (e) { trace.attempts.push(label("MyAnimeList") + ": " + error(e)); }
  if (!best) trace.result = trace.attempts.some((a) => /HTTP|pausa|agotado|no completada|no comprobado/.test(a)) ? "No comprobado: una fuente no respondió; se reintentará" : "Sin coincidencia única: elige la ficha correcta a mano";
  return finish();
}

/** Fichas candidatas para que el usuario elija cuando la coincidencia automática es ambigua. Cada fuente que falla se anota y no bloquea a las demás. */
export async function linkCandidates(target: RepairTarget): Promise<{ rows: Work[]; failed: string[] }> {
  const rows: Work[] = [], failed: string[] = [];
  const base = target.title.replace(/\b(season|part|cour)\s*\d+\b|\b\d+(st|nd|rd|th)\s+season\b/gi, " ").replace(/\s+/g, " ").trim();
  const queries = [...new Set([...titleParts(target.title).queries, base].filter((q) => q.length >= 3))];
  const run = async (name: string, load: () => Promise<Work[]>) => { try { rows.push(...await load()); } catch { failed.push(name); } };
  for (const q of queries) {
    await run("Catálogo local", async () => (await storedPage({ q, page: 1, format: "ALL", status: "all" }))?.rows ?? []);
    await run("AniList", async () => (await catalogPage(q, 1, "ALL", "AniList")).rows);
    await run("MyAnimeList", async () => (await catalogPage(q, 1, "ALL", "MyAnimeList")).rows);
  }
  return { rows: rankCandidates(target, rows), failed: [...new Set(failed)] };
}
