import { expect, mock, test } from "bun:test";
import { publicApiMock } from "./helpers/public-api-mock";

mock.module("../lib/public-api", publicApiMock);
mock.module("../lib/profile-cache", () => ({ readDisk: async () => undefined, writeDisk: () => undefined }));
mock.module("expo-constants", () => ({ default: { expoConfig: { version: "1.0.0" } } }));
mock.module("react-native", () => ({ Platform: { OS: "android" } }));
mock.module("../lib/cache-db", () => ({ getCache: async () => undefined, putCache: async () => true }));
mock.module("../lib/disk", () => ({ savedPoster: (u: string) => u, posterStatus: async () => "unchecked", repairPoster: async () => false }));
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
