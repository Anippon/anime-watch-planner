import { expect, mock, test } from "bun:test";
import { publicApiMock } from "./helpers/public-api-mock";

mock.module("../lib/public-api", publicApiMock);
mock.module("../lib/profile-cache", () => ({ readDisk: async () => undefined, writeDisk: () => undefined }));
mock.module("expo-constants", () => ({ default: { expoConfig: { version: "1.0.0" } } }));
mock.module("react-native", () => ({ Platform: { OS: "android" } }));
mock.module("../lib/cache-db", () => ({ getCache: async () => undefined, putCache: async () => true }));
mock.module("../lib/disk", () => ({ readDisk: async () => undefined, writeDisk: () => undefined, savedPoster: (u: string) => u, posterStatus: async () => "unchecked", repairPoster: async () => false, posterFailure: async () => "archivo no verificado" }));
mock.module("../lib/local-catalog", () => ({ downloadInfo: async () => undefined }));
mock.module("../lib/api.gen", () => ({ reportIssues: async () => ({ configured: true, created: 0, updated: 0, url: null }) }));

const { titleKey, safeMatch, linkWork, rankCandidates } = await import("../lib/diagnostic-metadata");
const { classifyIssue } = await import("../lib/diagnostics");
type Work = import("../lib/catalog").Work;
type Target = import("../lib/diagnostic-metadata").RepairTarget;

const work = (over: Partial<Work>): Work => ({ title: "X", malId: null, anilistId: null, cover: null, format: "TV", episodes: null, status: "", startDate: null, source: "AniList", ...over });
const target = (over: Partial<Target>): Target => ({ title: "X", malId: null, anilistId: null, format: "TV", supported: true, ...over });

test("«Season 3», «3rd Season» y «III» son la misma temporada; otra temporada o parte nunca coincide", () => {
  expect(titleKey("MASHLE: MAGIC AND MUSCLES Season 3")).toEqual(titleKey("Mashle: Magic and Muscles 3rd Season"));
  expect(titleKey("Shangri-La Frontier III")).toEqual(titleKey("Shangri-La Frontier Season 3"));
  expect(titleKey("One Punch Man Season 3 Part 2")).not.toEqual(titleKey("One Punch Man Season 3"));
  expect(titleKey("Sakamoto Days Season 2")).not.toEqual(titleKey("Sakamoto Days"));
  const t = target({ title: "MASHLE: MAGIC AND MUSCLES Season 3", year: 2027 });
  expect(safeMatch(t, [work({ title: "Mashle: Magic and Muscles 3rd Season", anilistId: 9, year: 2027, cover: "https://s4.anilist.co/c.jpg" })])?.anilistId).toBe(9);
  expect(safeMatch(t, [work({ title: "Mashle: Magic and Muscles 2nd Season", anilistId: 8, year: 2027 })])).toBeUndefined();
  expect(safeMatch(t, [work({ title: "Mashle: Magic and Muscles 3rd Season", anilistId: 9, year: 2026 })])).toBeUndefined();
});

test("Fruits Basket: el remake de 2019, la serie de 2001 y la película Prelude no se confunden", () => {
  const rows = [
    work({ title: "Fruits Basket", malId: 120, anilistId: 120, year: 2001 }),
    work({ title: "Fruits Basket", romaji: "Fruits Basket 1st Season", malId: 38680, anilistId: 105334, year: 2019 }),
    work({ title: "Fruits Basket: Prelude", malId: 49310, anilistId: 139093, year: 2022, format: "MOVIE" }),
  ];
  // Sin año es ambiguo (dos series con el mismo título): no se vincula sola.
  expect(safeMatch(target({ title: "Fruits Basket" }), rows)).toBeUndefined();
  expect(safeMatch(target({ title: "Fruits Basket", year: 2019 }), rows)?.malId).toBe(38680);
  expect(safeMatch(target({ title: "Fruits Basket: Prelude", format: "MOVIE", year: 2022 }), rows)?.malId).toBe(49310);
  expect(safeMatch(target({ title: "Fruits Basket: Prelude", format: "TV" }), rows)).toBeUndefined();
  // Para elegir a mano: las tres aparecen, primero las del título exacto.
  const ranked = rankCandidates(target({ title: "Fruits Basket" }), [...rows, work({ title: "Fruits Basket", malId: 120, anilistId: null, cover: "https://cdn.myanimelist.net/x.jpg", source: "MyAnimeList" })]);
  expect(ranked.length).toBe(3);
  expect(ranked[2]?.malId).toBe(49310);
  expect(ranked.find((w) => w.malId === 120)?.cover).toBe("https://cdn.myanimelist.net/x.jpg");
});

test("vincular a mano conserva días, progreso y valoraciones, y rechaza un identificador ya usado", () => {
  const state = {
    series: [
      { id: "a", title: "Fruits Basket", malId: null, anilistId: null, cover: null, days: [0, 3], kind: "finalizado", noMatch: true },
      { id: "b", title: "Otra", malId: 40417, anilistId: null, cover: null, days: [1], kind: "simulcast" },
    ],
    films: [{ id: "f", title: "Fruits Basket: Prelude", malId: null, anilistId: null, cover: null, type: "anime", watched: true }],
    watched: { a: [1, 2, 3] }, ratings: { a: { score: 9 } },
  } as never as Parameters<typeof linkWork>[0] & { watched: unknown; ratings: unknown };
  const linked = linkWork(state, "a", false, work({ malId: 38680, anilistId: 105334, cover: "https://s4.anilist.co/fb.jpg" }));
  expect(linked.error).toBeUndefined();
  const a = linked.state.series[0]!;
  expect([a.malId, a.anilistId, a.cover, a.days, a.noMatch]).toEqual([38680, 105334, "https://s4.anilist.co/fb.jpg", [0, 3], false]);
  expect((linked.state as typeof state).watched).toEqual({ a: [1, 2, 3] });
  expect((linked.state as typeof state).ratings).toEqual({ a: { score: 9 } });
  expect(linkWork(state, "a", false, work({ malId: 40417 })).error).toContain("ya está vinculada");
  const film = linkWork(state, "f", true, work({ malId: 49310, format: "MOVIE" })).state.films[0]!;
  expect([film.malId, (film as { watched?: boolean }).watched]).toEqual([49310, true]);
});

test("cada incidencia distingue no comprobado, no disponible, reparable y persistente", () => {
  const issue = { id: "cover:a", severity: "warning" as const, title: "Imagen ausente", detail: "", repair: "cover" as const };
  expect(classifyIssue(issue).kind).toBe("repairable");
  expect(classifyIssue({ ...issue, repair: undefined }).kind).toBe("manual");
  expect(classifyIssue(issue, undefined, 4).kind).toBe("persistent");
  expect(classifyIssue(issue, { at: "", attempts: ["AniList: HTTP 503"], result: "No comprobado: una fuente no respondió; se reintentará" }).kind).toBe("unchecked");
  expect(classifyIssue(issue, { at: "", attempts: ["AniList: identificada, sin portada"], result: "ID localizado; portada no disponible" }).kind).toBe("unavailable");
  expect(classifyIssue(issue, { at: "", attempts: ["AniList: sin coincidencia segura"], result: "Sin coincidencia única: elige la ficha correcta a mano" }).kind).toBe("persistent");
  expect(classifyIssue({ id: "sqlite-unavailable", severity: "warning", title: "", detail: "" }).kind).toBe("unchecked");
});

// ---- Incidencias #11–#15: nombres alternativos, causa del fallo y no repetir búsquedas ----
import { blockedCover as blocked, repairCause as cause, REPAIR_V as V, safeMatch as match, settledManual as settled, titleParts as parts, targetFor as tf } from "../lib/diagnostic-metadata";
const wk = (o: Record<string, unknown>) => ({ key: "k" + String(o.anilistId ?? o.malId), title: "", romaji: null, cover: "https://s4.anilist.co/x.jpg", format: "TV", episodes: null, status: "", startDate: null, score: null, members: null, malId: null, anilistId: null, source: "AniList", ...o }) as never;
const serie = (title: string, premiere: string) => tf({ id: "s", title, kind: "simulcast", premiere, malId: null, anilistId: null } as never);

test("«A (B)»: los dos nombres en una misma ficha identifican la obra aunque el formato o el año de preestreno difieran", () => {
  expect(parts("From Far Away (Kanata Kara)").pair).toEqual(["From Far Away", "Kanata Kara"]);
  expect(parts("Atashin'chi Next (Temporada 3)")).toEqual({ queries: ["Atashin'chi Next (Temporada 3)", "Atashin'chi Next"] });
  expect(match(serie("From Far Away (Kanata Kara)", "2027-01-03"), [wk({ anilistId: 209463, malId: 63753, title: "From Far Away", romaji: "Kanata Kara", year: 2026 })])?.anilistId).toBe(209463);
  expect(match(serie("Star Gate (Xing Men)", "2026-12-30"), [wk({ anilistId: 168102, title: "Star Gate", romaji: "Xing Men", year: 2027, format: "ONA" })])?.anilistId).toBe(168102);
});
test("un solo nombre de los dos no basta sin el año: Detective Conan 1996 y sus películas no se vinculan solos", () => {
  const rows = [wk({ anilistId: 235, malId: 235, title: "Detective Conan", romaji: "Meitantei Conan", year: 1996 }), wk({ anilistId: 220599, title: "Detective Conan: The Two Great Detectives", romaji: "Meitantei Conan: Futari no Sherlock", year: 2027, format: "MOVIE" })];
  expect(match(serie("Detective Conan (Case Closed)", "2027-01-02"), rows)).toBeUndefined();
  // Dos fichas distintas que cumplen: ambiguo, no se vincula.
  expect(match(serie("From Far Away (Kanata Kara)", "2027-01-03"), [wk({ anilistId: 1, title: "From Far Away", romaji: "Kanata Kara", year: 2026 }), wk({ anilistId: 2, title: "From Far Away", romaji: "Kanata Kara", year: 2027 })])).toBeUndefined();
});
test("la causa distingue sin información, fallo de conexión, error de descarga, caché dañada y fuente en pausa", () => {
  const t = (attempts: string[], result = "") => ({ attempts, result });
  expect(cause("Imagen ausente", t(["AniList: sin coincidencia segura"], "Sin coincidencia única: elige la ficha correcta a mano"))).toBe("Sin información segura en las fuentes");
  expect(cause("Imagen ausente", t(["AniList: tiempo agotado"], "No comprobado: una fuente no respondió; se reintentará"))).toBe("Fallo de conexión");
  expect(cause("Portada no guardada en el teléfono", t(["Descarga de portada: la fuente devolvió un archivo que no es una imagen"]))).toBe("Error de descarga: la fuente rechazó el archivo");
  expect(cause("Portada no guardada en el teléfono", t(["Descarga de portada: sin archivo: descarga interrumpida o sin conexión"]))).toBe("Fallo de conexión durante la descarga");
  expect(cause("Archivo de portada dañado")).toBe("Caché dañada");
  expect(cause("Imagen ausente", t(["Jikan/MAL (respaldo): fuente en pausa"]))).toBe("Fuente temporalmente no disponible");
  expect(cause("Imagen ausente")).toBeUndefined();
});
test("la reparación masiva no repite una búsqueda ya agotada, pero sí reintenta tras un cambio de método, un fallo de red o 7 días", () => {
  const now = Date.parse("2026-12-27T12:00:00Z"), at = "2026-12-27T00:00:00Z", manual = "Sin coincidencia única: elige la ficha correcta a mano";
  expect(settled({ at, attempts: [], result: manual, v: V }, now)).toBe(true);
  expect(settled({ at, attempts: [], result: manual }, now)).toBe(false);
  expect(settled({ at, attempts: [], result: "No comprobado: una fuente no respondió; se reintentará", v: V }, now)).toBe(false);
  expect(settled({ at: "2026-12-19T00:00:00Z", attempts: [], result: manual, v: V }, now)).toBe(false);
  expect(blocked("https://cdn.anime-planet.com/anime/primary/x.webp")).toBe(true);
  expect(blocked("https://s4.anilist.co/file/x.jpg")).toBe(false);
});
