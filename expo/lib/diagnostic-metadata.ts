import type { Work, CatalogFormat } from "./catalog";
import { normalizeTitle } from "./catalog-record";
import type { Film, Series } from "./types";

export type RepairTarget = { title: string; malId: number | null; anilistId: number | null; format: CatalogFormat; year?: number; supported: boolean };
export const targetFor = (w: Series | Film): RepairTarget => ({
  title: w.title, malId: w.malId ?? null, anilistId: w.anilistId ?? null,
  format: "kind" in w ? "TV" : w.type === "anime" ? "MOVIE" : w.type === "ova" ? "OVA" : w.type === "ona" ? "ONA" : w.type === "special" ? "SPECIAL" : "ALL",
  year: "kind" in w ? (w.kind === "simulcast" && !w.continuing && w.premiere ? Number(w.premiere.slice(0,4)) : undefined) : w.releaseDate ? Number(w.releaseDate.slice(0,4)) : undefined,
  supported: "kind" in w ? w.kind !== "liveaction" && (!w.custom || !!(w.malId || w.anilistId)) : w.type !== "live",
});
export const publicCover = (url?: string | null): string | undefined => {
  if (!url) return;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return;
    // Never send private/signed URLs or arbitrary query strings to an issue.
    if (!["cdn.myanimelist.net", "myanimelist.net", "s4.anilist.co", "s3.anilist.co", "images.anilist.co", "media.kitsu.io", "media.kitsu.app", "cdn.anime-planet.com", "static.anime-planet.com"].includes(u.hostname)) return;
    return (u.origin + u.pathname).slice(0, 350);
  } catch { return; }
};
const ROMAN: Record<string, number> = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
/** Separa «Título Season 3 Part 2» en obra, temporada y parte, para que «3rd Season» y «Season 3» sean la misma temporada y nunca otra. */
export function titleKey(raw: string): { base: string; season: number; part: number } {
  let s = " " + normalizeTitle(raw).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  let season = 1, part = 0;
  const take = (re: RegExp, set: (n: number) => void) => { const m = re.exec(s); if (m) { set(Number(m[1] ?? m[2])); s = s.replace(m[0], " "); } };
  take(/ (?:part|cour|parte) (\d{1,2}) /, (n) => { part = n; });
  take(/ (?:season|temporada) (\d{1,2}) | (\d{1,2})(?:st|nd|rd|th) season /, (n) => { season = n; });
  take(/ s(\d{1,2}) $/, (n) => { season = n; });
  const roman = / (ii|iii|iv|v|vi) $/.exec(s);
  if (roman && season === 1) { season = ROMAN[roman[1]!]!; s = s.slice(0, roman.index) + " "; }
  const trailing = / ([2-9]) $/.exec(s);
  if (trailing && season === 1) { season = Number(trailing[1]); s = s.slice(0, trailing.index) + " "; }
  return { base: s.replace(/\s+/g, ""), season, part };
}
export type RepairTrace = { at: string; attempts: string[]; result: string; v?: number };
/** Sube cuando cambia la forma de buscar: un «sin coincidencia» de una versión anterior merece un intento nuevo. */
export const REPAIR_V = 2;
/** Un «elige a mano» reciente y de esta misma versión no se vuelve a consultar: repetiría las mismas búsquedas fallidas. */
export const settledManual = (t: RepairTrace | undefined, now = Date.now()) => !!t && t.v === REPAIR_V && /elige la ficha/.test(t.result) && now - Date.parse(t.at) < 7 * 86400000;
/** Portadas de sitios que rechazan la descarga directa (devuelven una página en vez de la imagen): no sirven como portada guardable. */
export const blockedCover = (url?: string | null) => !!url && /^https:\/\/(cdn|static)\.anime-planet\.com\//.test(url);
/** «Título (Otro nombre)» lleva dos nombres de la misma obra; «(Temporada 3)», «(Parte 2)» o «(88 min)» no son nombres. */
export function titleParts(raw: string): { pair?: [string, string]; queries: string[] } {
  const full = raw.trim(), m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(full);
  if (!m || m[1]!.trim().length < 2) return { queries: [full] };
  const a = m[1]!.trim(), b = m[2]!.trim();
  if (/^(temporada|season|parte|part|cour)\s*\d{1,2}$|^\d+\s*min$/i.test(b)) return { queries: [full, a] };
  return { pair: [a, b], queries: [...new Set([full, a, b])].filter((q) => q.length >= 3) };
}
/** Causa legible de un fallo, para no confundir «no existe» con «no se pudo consultar» ni con un archivo dañado. */
export function repairCause(issueTitle: string, trace?: { attempts: string[]; result: string }): string | undefined {
  const text = [...(trace?.attempts ?? []), trace?.result ?? ""].join(" · ");
  if (/dañad/i.test(issueTitle) && !/cabecera válida|verificada/i.test(text)) return "Caché dañada";
  if (/no es una imagen|rechaz/i.test(text)) return "Error de descarga: la fuente rechazó el archivo";
  if (/sin archivo|interrumpida/i.test(text)) return "Fallo de conexión durante la descarga";
  if (/en pausa|HTTP (429|5\d\d)/.test(text)) return "Fuente temporalmente no disponible";
  if (/tiempo agotado|no completada|no comprobado|HTTP \d{3}|No se pudo verificar/i.test(text)) return "Fallo de conexión";
  if (/no disponible|sin coincidencia|elige la ficha/i.test(text)) return "Sin información segura en las fuentes";
  return;
}
const sameWork = (a: string, b: string) => {
  if (normalizeTitle(a) === normalizeTitle(b)) return true;
  const x = titleKey(a), y = titleKey(b);
  return !!x.base && x.base === y.base && x.season === y.season && x.part === y.part;
};
/** Vincula a mano la obra elegida por el usuario. No toca días, cupos, progreso ni valoraciones; rechaza un identificador ya usado por otra obra. */
export function linkWork<T extends { series: Series[]; films: Film[] }>(state: T, id: string, film: boolean, work: Work): { state: T; error?: string } {
  const all = [...state.series, ...state.films];
  if (all.some((o) => o.id !== id && (work.malId && o.malId === work.malId || work.anilistId && o.anilistId === work.anilistId))) return { state, error: "Esa ficha ya está vinculada a otra obra de tu lista." };
  const patch = <W extends Series | Film>(x: W): W => x.id !== id ? x : { ...x, malId: work.malId ?? x.malId ?? null, anilistId: work.anilistId ?? x.anilistId ?? null, cover: x.cover ?? work.cover, ...("kind" in x ? { noMatch: false, retryLinkAt: 0 } : {}) };
  return { state: film ? { ...state, films: state.films.map(patch) } : { ...state, series: state.series.map(patch) } };
}
const formats = (t: RepairTarget, w: Work) => t.format === w.format || t.format === "TV" && w.format === "TV_SHORT" || t.format === "SPECIAL" && w.format === "TV_SPECIAL";
/** Candidatas ordenadas para elegir a mano: primero misma obra y temporada, luego mismo año. Nunca vincula sola. */
export function rankCandidates(target: RepairTarget, rows: Work[]): Work[] {
  const seen = new Map<string, Work>();
  for (const w of rows) {
    if (!(w.malId || w.anilistId)) continue;
    const key = w.anilistId ? "al" + w.anilistId : "mal" + w.malId;
    const twin = [...seen.values()].find((o) => w.malId && o.malId === w.malId || w.anilistId && o.anilistId === w.anilistId);
    if (twin) { Object.assign(twin, { malId: twin.malId ?? w.malId, anilistId: twin.anilistId ?? w.anilistId, cover: twin.cover ?? w.cover }); continue; }
    seen.set(key, { ...w });
  }
  const base = titleKey(target.title).base;
  const score = (w: Work) => {
    const names = [w.title, w.romaji, ...(w.aliases ?? [])].filter((x): x is string => !!x);
    const year = w.year ?? (w.startDate ? Number(w.startDate.slice(0, 4)) : undefined);
    return (names.some((n) => sameWork(n, target.title)) ? 8 : names.some((n) => titleKey(n).base === base) ? 4 : 0) + (target.year && year === target.year ? 2 : 0) + (formats(target, w) ? 1 : 0);
  };
  return [...seen.values()].sort((a, b) => score(b) - score(a)).slice(0, 8);
}
export function safeMatch(target: RepairTarget, rows: Work[]): Work | undefined {
  if (!target.supported) return;
  const { pair } = titleParts(target.title);
  const exact = rows.filter(w => {
    if (target.malId && w.malId && target.malId !== w.malId || target.anilistId && w.anilistId && target.anilistId !== w.anilistId) return false;
    if (target.malId || target.anilistId) return !!(target.malId && target.malId === w.malId || target.anilistId && target.anilistId === w.anilistId);
    if (!(w.malId || w.anilistId)) return false;
    const year = w.year ?? (w.startDate ? Number(w.startDate.slice(0,4)) : undefined);
    const names = [w.title, w.romaji, ...(w.aliases ?? [])].filter((x): x is string => !!x);
    const has = (t: string) => names.some(n => sameWork(n, t));
    // Los dos nombres de «A (B)» en la misma ficha identifican la obra aunque la fuente la catalogue con otro formato o el año de preestreno.
    if (pair && has(pair[0]) && has(pair[1])) return !target.year || !year || Math.abs(year - target.year) <= 1;
    if (!formats(target,w)) return false;
    if (target.year && year !== target.year) return false;
    // Un solo nombre de los dos solo vale si además el año acota la obra.
    return has(target.title) || !!pair && !!target.year && (has(pair[0]) || has(pair[1]));
  });
  // Ambiguous matches (seasons/remakes or contradictory identifiers) need review.
  const first = exact[0];
  if (!first || exact.some(w => !(first.malId && w.malId === first.malId || first.anilistId && w.anilistId === first.anilistId) || first.malId && w.malId && first.malId !== w.malId || first.anilistId && w.anilistId && first.anilistId !== w.anilistId)) return;
  return exact.find(w => !!w.cover) ?? first;
}
