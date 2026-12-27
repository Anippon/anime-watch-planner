import { beforeEach, expect, mock, test } from "bun:test";
import { api, publicApiMock, resetApi } from "./helpers/public-api-mock";

// Dobles de red y disco: se prueba la jerarquía de fuentes, no los servicios reales.
const jikanCalls: string[] = [];
let jikanDown = false;
const health = { ok: 0, failed: 0 };
mock.module("../lib/public-api", publicApiMock);
const JIKAN_FICHA = { data: { mal_id: 38680, title: "Fruits Basket 1st Season", type: "TV", score: 8.2, scored_by: 700000, members: 1300000, images: { jpg: { large_image_url: "https://cdn.myanimelist.net/j.jpg" } }, theme: { openings: ['"Again" by Beverly'], endings: [] } } };
mock.module("../lib/profile-cache", () => ({ readDisk: async () => undefined, writeDisk: () => undefined }));

const { setMalTransport, officialAnime, malShape, malOfficialReady } = await import("../lib/mal-source");
const { fetchMalWork, officialQuery, catalogPage, malWork } = await import("../lib/catalog");
const { fetchMal, parseTheme } = await import("../lib/sources");
type Item = import("../lib/mal-source").MalItem;

const item = (over: Partial<Item> = {}): Item => ({ id: 38680, title: "Fruits Basket 1st Season", en: "Fruits Basket (2019)", ja: "フルーツバスケット 1st season", synonyms: ["Furuba"], picture: "https://cdn.myanimelist.net/o.jpg", pictures: ["https://cdn.myanimelist.net/o.jpg", "https://cdn.myanimelist.net/p2.jpg"], mediaType: "tv", status: "finished_airing", episodes: 25, startDate: "2019-04-06", endDate: "2019-09-21", year: 2019, season: "spring", synopsis: "Tohru Honda…", mean: 8.21, rank: 420, popularityRank: 150, members: 1312345, votes: 712345, genres: ["Drama"], studios: ["TMS Entertainment"], source: "manga", durationMin: 24, openings: ['"Again" by Beverly (eps 1-13)'], endings: ['"Lucky Ending" by Vickeblanka'], related: [{ id: 40417, title: "Fruits Basket 2nd Season", relation: "sequel", mediaType: "tv" }], ...over });
let animeCalls: number[][] = [];
const ok = { anime: async (ids: number[]) => { animeCalls.push(ids); return { configured: true, items: ids.map((id) => item({ id })), missing: [] }; }, list: async () => ({ configured: true, items: [item()], more: false }) };

beforeEach(() => {
  resetApi();
  api.aniQuery = async () => { throw new Error("AniList: HTTP 503"); };
  api.publicJson = async (url) => { jikanCalls.push(url); if (jikanDown) throw new Error("api.jikan.moe: HTTP 503"); return JIKAN_FICHA; };
  api.onProvider = (ok) => { if (ok) health.ok++; else health.failed++; };
  jikanCalls.length = 0; animeCalls = []; jikanDown = false; health.ok = 0; health.failed = 0; setMalTransport(ok); });

test("la API oficial es la fuente de MAL: nota original, votantes y seguidores separados, sin ponderar", async () => {
  const work = await fetchMalWork(38680);
  expect(work.score).toBe(8.21);
  expect(work.votes).toBe(712345);
  expect(work.popularity).toBe(1312345);
  expect(work.aliases).toContain("フルーツバスケット 1st season");
  expect(work.romaji).toBe("Fruits Basket 1st Season");
  expect(jikanCalls).toEqual([]);
  const info = await fetchMal(38680);
  expect(info).toMatchObject({ score: 8.21, votes: 712345, members: 1312345, via: "API oficial de MyAnimeList" });
  expect(info.openings[0]).toContain("Again");
});

test("caída completa de Jikan: la app sigue funcionando con la API oficial", async () => {
  jikanDown = true;
  expect((await fetchMalWork(38680)).malId).toBe(38680);
  expect((await catalogPage("fruits basket", 1, "ALL", "MyAnimeList")).rows[0]?.title).toBe("Fruits Basket (2019)");
  expect(jikanCalls).toEqual([]);
});

test("si la API oficial falla, se usa Jikan como respaldo y el fallo queda registrado", async () => {
  setMalTransport({ anime: async () => { throw Object.assign(new Error("502"), { status: 502 }); }, list: async () => { throw new Error("502"); } });
  const work = await fetchMalWork(38680);
  expect(work.cover).toBe("https://cdn.myanimelist.net/j.jpg");
  expect(jikanCalls.length).toBe(1);
  expect(health.failed).toBe(1);
});

test("sin sesión o sin credencial no cuenta como caída y deja de insistir", async () => {
  setMalTransport({ anime: async () => ({ configured: false, items: [], missing: [1] }), list: async () => ({ configured: false, items: [], more: false }) });
  expect(await officialAnime(1)).toBeNull();
  expect(health.failed).toBe(0);
  expect(malOfficialReady()).toBe(false);
  setMalTransport({ anime: async () => { throw Object.assign(new Error("401"), { status: 401 }); }, list: async () => { throw new Error("x"); } });
  expect(await officialAnime(1)).toBeNull();
  expect(health.failed).toBe(0);
  setMalTransport(undefined);
  expect(await officialAnime(1)).toBeNull();
});

test("las dos fuentes de MAL caídas: se informa el error y no se inventa nada", async () => {
  jikanDown = true;
  setMalTransport({ anime: async () => { throw new Error("502"); }, list: async () => { throw new Error("502"); } });
  expect(fetchMalWork(38680)).rejects.toThrow();
});

test("fichas pedidas a la vez viajan en una sola consulta y la repetida sale de la memoria", async () => {
  const [a, b, c] = await Promise.all([officialAnime(1), officialAnime(2), officialAnime(1)]);
  expect([a?.id, b?.id, c?.id]).toEqual([1, 2, 1]);
  expect(animeCalls).toEqual([[1, 2]]);
  await officialAnime(2);
  expect(animeCalls.length).toBe(1);
});

test("obra sin nota: no se convierte en cero ni toma los seguidores como votos", () => {
  const work = malWork(malShape(item({ mean: null, votes: null, status: "not_yet_aired", members: 90000 })));
  expect(work.score).toBeNull();
  expect(work.votes).toBeNull();
  expect(work.popularity).toBe(90000);
  expect(work.status).toBe("NOT_YET_RELEASED");
  expect(malWork(malShape(item({ mediaType: "movie" }))).format).toBe("MOVIE");
  expect(malWork(malShape(item({ mediaType: "tv_special" }))).format).toBe("TV_SPECIAL");
});

test("los filtros solo van a la API oficial cuando tiene una consulta equivalente exacta", () => {
  expect(officialQuery("fruits basket", 1, "ALL", "all")).toEqual({ kind: "search", q: "fruits basket", offset: 0 });
  expect(officialQuery("", 2, "ALL", "all", { year: "2019", season: "SPRING", order: "score" })).toEqual({ kind: "season", year: 2019, season: "spring", sort: "score", offset: 20 });
  expect(officialQuery("", 1, "MOVIE", "all", { order: "score" })).toEqual({ kind: "ranking", ranking: "movie", offset: 0 });
  expect(officialQuery("", 1, "ALL", "all", { order: "followers" })).toEqual({ kind: "ranking", ranking: "bypopularity", offset: 0 });
  // Género, estudio, votos mínimos u orden por votantes no existen en la API oficial: catálogo local o respaldo.
  expect(officialQuery("", 1, "ALL", "all", { genre: "action" })).toBeNull();
  expect(officialQuery("", 1, "ALL", "all", { order: "popularity" })).toBeNull();
  expect(officialQuery("", 1, "ALL", "all", { year: "2019" })).toBeNull();
  expect(officialQuery("fr", 1, "ALL", "all")).toBeNull();
});

test("las canciones con el formato real de la API oficial quedan con título y artista romanizados", () => {
  expect(parseTheme('#1: "Again" by Beverly (eps 1-13)')).toEqual({ title: "Again", artist: "Beverly" });
  expect(parseTheme('#2: "One Step Closer" by INTERSECTION (eps 14-25)')).toEqual({ title: "One Step Closer", artist: "INTERSECTION" });
  expect(parseTheme("#1: Lucky Ending by Vickeblanka")).toEqual({ title: "Lucky Ending", artist: "Vickeblanka" });
});

test("canciones: título romanizado como principal y original japonés como complemento", async () => {
  const { combineTracks } = await import("../lib/sources");
  expect(parseTheme('"Kaikai Kitan (廻廻奇譚)" by Eve (eps 1-13)')).toEqual({ title: "Kaikai Kitan", artist: "Eve", original: "廻廻奇譚" });
  expect(parseTheme('"Again (TV Size)" by Beverly').original).toBeUndefined();
  const base = { season: null, tvUrl: null, fullUrl: null };
  const merged = combineTracks(
    [{ ...base, kind: "OP 1", title: "廻廻奇譚", artist: "Eve", fullUrl: "https://example.test/full" }],
    [{ ...base, kind: "OP 1", title: "Kaikai Kitan", artist: "Eve" }],
  );
  expect(merged).toHaveLength(1);
  expect(merged[0]).toMatchObject({ title: "Kaikai Kitan", original: "廻廻奇譚", fullUrl: "https://example.test/full" });
});

test("canciones guardadas: recupera original y artista japonés sin perder la valoración", async () => {
  const { savedTracks, songRatingIds } = await import("../lib/sources");
  expect(parseTheme('"Zankoku na Tenshi no Thesis (残酷な天使のテーゼ)" by Yoko Takahashi (高橋洋子)')).toEqual({
    title: "Zankoku na Tenshi no Thesis", artist: "Yoko Takahashi", original: "残酷な天使のテーゼ", artistOriginal: "高橋洋子" });
  const old = { kind: "OP 1", title: "Kaikai Kitan (廻廻奇譚)", artist: "Eve", season: null, tvUrl: "https://example.test/tv", fullUrl: null };
  const [t] = savedTracks({ members: null, score: null, url: null, at: 0, openings: [], endings: [], tracks: [old] });
  expect(t).toMatchObject({ title: "Kaikai Kitan", original: "廻廻奇譚", tvUrl: "https://example.test/tv" });
  // La nota guardada con el título antiguo sigue siendo localizable.
  expect(songRatingIds("s1", t!)).toEqual(["s1:OP 1:Kaikai Kitan", "s1:OP 1:Kaikai Kitan (廻廻奇譚)", "s1:OP 1:廻廻奇譚"]);
  expect(songRatingIds("s1", { kind: "ED", title: "Lucky Ending" })).toEqual(["s1:ED:Lucky Ending"]);
});
