import { describe, expect, it } from "vitest";

import { SEED_SERIES } from "@/data/seed";
import { initialState } from "@/lib/initial";
import { dayPlan, episodeFor, fridaySlot, fridayType, pendingItems, streamLinks } from "@/lib/schedule";
import { addSeason, blankSeries, place } from "@/lib/season";
import { DEFAULT_SETTINGS, type LiveInfo, type UserState } from "@/lib/types";

const ctx = { live: {}, mal: {} };
const state = (): UserState => ({ version: 1, series: structuredClone(SEED_SERIES), films: [], watched: {}, settings: { ...DEFAULT_SETTINGS }, lastSeasonCheck: null });
const titles = (s: UserState, d: string) => dayPlan(s, d, ctx).groups.flatMap((g) => g.items.map((i) => i.series.title));

describe("calendario", () => {
  it("lunes a viernes: 4 series por día, 1 de ellas Fruits Basket", () => {
    for (const d of ["2027-01-18", "2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22"]) {
      const plan = dayPlan(state(), d, ctx);
      const items = plan.groups.flatMap((g) => g.items);
      const expected = d === "2027-01-21" ? 3 : 4; // THE ONE PIECE no se estrena hasta el 4 feb
      expect(items).toHaveLength(expected);
      const fin = items.filter((i) => i.series.kind === "finalizado");
      expect(fin.map((i) => i.series.title)).toEqual(["Fruits Basket"]);
    }
  });

  it("sábado y domingo: 12 series en bloques de 4 (mañana, tarde, noche)", () => {
    for (const d of ["2027-01-23", "2027-01-24"]) {
      const plan = dayPlan(state(), d, ctx);
      expect(plan.groups.map((g) => g.label)).toEqual(["Mañana", "Tarde", "Noche"]);
      expect(plan.groups.map((g) => g.items.length)).toEqual([4, 4, 4]);
    }
  });

  it("no extrapola una temporada sin episodios confirmados más allá de 13; conserva excepciones declaradas", () => {
    const base = { ...blankSeries("Temporada sin total", "simulcast"), id: "unknown-total", premiere: "2027-01-04", days: [0] };
    const live: LiveInfo = {
      anilistId: 1, malId: 1, title: base.title, cover: null, popularity: 0, score: null,
      status: "RELEASING", episodes: null, duration: null, format: "TV", source: null,
      genres: [], studio: null, startDate: "2027-01-04",
      schedule: [{ episode: 1, at: Math.floor(Date.parse("2027-01-04T00:00:00Z") / 1000) }],
      links: [], siteUrl: null,
    };
    expect(episodeFor(base, "2027-05-03", live)).toBeNull();
    const impossibleConfirmed = { ...live, episodes: 12, schedule: [{ episode: 18, at: Math.floor(Date.parse("2027-05-02T00:00:00Z") / 1000) }] };
    expect(episodeFor(base, "2027-05-03", impossibleConfirmed)).toBeNull();
    expect(episodeFor({ ...base, continuing: true }, "2027-05-03", live)?.ep).toBeGreaterThan(13);
    expect(episodeFor({ ...base, totalEpisodes: 24 }, "2027-05-03", live)?.ep).toBeGreaterThan(13);
  });

  it("rellena huecos entre semana con series estrenadas de la banca y omite HIDIVE sin licencia LATAM", () => {
    const s = state();
    const bank = { ...blankSeries("Reserva elegible", "simulcast"), id: "bank-eligible", premiere: "2027-01-04", status: "banca" as const, days: [3], platform: "Crunchyroll", hype: 999 };
    const hidive = { ...blankSeries("Reserva HIDIVE", "simulcast"), id: "bank-hidive", premiere: "2027-01-04", status: "banca" as const, days: [3], platform: "HIDIVE", hype: 1000 };
    s.series.push(bank, hidive);
    const plan = dayPlan(s, "2027-01-21", ctx);
    const items = plan.groups.flatMap(group => group.items);
    expect(items).toHaveLength(4);
    expect(items.some(item => item.series.id === bank.id && item.fromBank)).toBe(true);
    expect(items.some(item => item.series.id === hidive.id)).toBe(false);
    expect(s.series.find(item => item.id === bank.id)?.status).toBe("banca");
  });

  it("una serie sin estrenar no aparece el día que toca verla", () => {
    expect(titles(state(), "2027-01-04")).not.toContain("SAKAMOTO DAYS Season 2");
    expect(titles(state(), "2027-01-11")).not.toContain("SAKAMOTO DAYS Season 2");
    expect(titles(state(), "2027-01-18")).toContain("SAKAMOTO DAYS Season 2");
  });

  it("cada bloque va de menor a mayor hype y cierra con la estelar", () => {
    const sat = dayPlan(state(), "2027-01-23", ctx);
    for (const g of sat.groups) {
      const h = g.items.map((i) => i.series.hype);
      expect(h).toEqual([...h].sort((a, b) => a - b));
      expect(g.items.at(-1)?.star).toBe(true);
    }
    expect(sat.groups.at(-1)?.items.at(-1)?.series.title).toBe("MASHLE: MAGIC AND MUSCLES Season 3");
  });

  it("marca en qué episodio vamos", () => {
    const s = state();
    const iruma = s.series.find((x) => x.id.startsWith("welcome-to-demon-school"));
    const fb = s.series.find((x) => x.id === "fruits-basket");
    expect(iruma && episodeFor(iruma, "2027-01-04", undefined)?.ep).toBe(1);
    expect(iruma && episodeFor(iruma, "2027-01-18", undefined)?.ep).toBe(3);
    expect(fb && episodeFor(fb, "2027-01-04", undefined)).toMatchObject({ ep: 1, partName: "T1", partEp: 1, partTotal: 25 });
    expect(fb && episodeFor(fb, "2027-02-08", undefined)).toMatchObject({ ep: 26, partName: "T2", partEp: 1 });
  });

  it("avisa el retraso cuando la emisión real se salta una semana", () => {
    const s = state();
    const iruma = s.series.find((x) => x.id.startsWith("welcome-to-demon-school"));
    if (!iruma) throw new Error("falta la serie");
    const at = (iso: string) => new Date(`${iso}T15:00:00`).getTime() / 1000;
    const live = { schedule: [{ episode: 1, at: at("2027-01-04") }, { episode: 2, at: at("2027-01-18") }], status: "RELEASING", episodes: 12 } as LiveInfo;
    expect(episodeFor(iruma, "2027-01-04", live)).toMatchObject({ ep: 1, delayed: false });
    expect(episodeFor(iruma, "2027-01-11", live)).toMatchObject({ ep: null, delayed: true, nextAir: "2027-01-18" });
    expect(episodeFor(iruma, "2027-01-18", live)).toMatchObject({ ep: 2, delayed: false });
  });

  it("un retraso anotado a mano corre los episodios siguientes", () => {
    const s = state();
    const iruma = s.series.find((x) => x.id.startsWith("welcome-to-demon-school"));
    if (!iruma) throw new Error("falta la serie");
    iruma.delays = ["2027-01-11"];
    expect(episodeFor(iruma, "2027-01-11", undefined)).toMatchObject({ ep: null, delayed: true });
    expect(episodeFor(iruma, "2027-01-18", undefined)?.ep).toBe(2);
  });

  it("al bajar el cupo diario se quedan las de más hype", () => {
    const s = state();
    s.settings.weekdayTotal = 3;
    expect(titles(s, "2027-01-18")).toEqual(["Welcome to Demon School! Iruma-kun: IruMafia Edition", "SAKAMOTO DAYS Season 2", "Fruits Basket"]);
  });

  it("lo que no se vio queda en pendientes", () => {
    const s = state();
    s.watched = { "fruits-basket": [1] };
    const p = pendingItems(s, "2027-01-06", ctx).map((i) => `${i.series.title} ${i.info.ep}`);
    expect(p).toContain("Fruits Basket 2");
    expect(p).not.toContain("Fruits Basket 1");
  });

  it("la serie live action se suma a las 4 del día (pasa a 5)", () => {
    const s = state();
    const la = place(s, { ...blankSeries("Severance", "liveaction"), premiere: "2027-01-18", airDay: 0 }, "2027-01-18", ctx);
    expect(la).toMatchObject({ status: "plan", days: [0] });
    s.series.push(la);
    const plan = dayPlan(s, "2027-01-18", ctx);
    expect(plan.groups.flatMap((g) => g.items)).toHaveLength(5);
    expect(plan.groups.at(-1)).toMatchObject({ label: "Live action" });
    const second = place(s, { ...blankSeries("Andor", "liveaction"), premiere: "2027-01-18", airDay: 0 }, "2027-01-18", ctx);
    expect(second.days).toEqual([1]); // solo 1 live action por día
  });

  it("los viernes rotan: película anime, OVA, película live action", () => {
    expect(["2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29"].map(fridayType)).toEqual(["anime", "ova", "live", "anime"]);
    expect(fridayType("2027-01-09")).toBeNull();
    const s = initialState();
    expect(fridaySlot(s, "2027-01-29")?.film?.title).toBe("Mobile Suit Gundam SEED Freedom Zero");
  });

  it("una temporada nueva entra sola por hype y lo que no cabe va a la banca", () => {
    const s = state();
    s.series = [];
    const at = (iso: string) => new Date(`${iso}T15:00:00`).getTime() / 1000;
    const media = (id: number, popularity: number): LiveInfo =>
      ({ anilistId: id, malId: null, title: `Serie ${id}`, cover: null, popularity, score: null, status: "NOT_YET_RELEASED", episodes: 12, duration: 24, format: "TV", source: null, genres: [], studio: null, startDate: "2027-04-05", schedule: [{ episode: 1, at: at("2027-04-05") }], links: [], siteUrl: null });
    const list = Array.from({ length: 41 }, (_, i) => media(i + 1, (i + 1) * 100));
    const out = addSeason(s, list, "2027-03-20", ctx);
    expect(out.added).toBe(41);
    const plan = out.state.series.filter((x) => x.status === "plan");
    expect(plan).toHaveLength(39); // 3 por día de lunes a viernes + 12 sábado + 12 domingo
    expect(out.state.series.filter((x) => x.status === "banca").map((x) => x.hype).sort((a, b) => a - b)).toEqual([100, 200]);
    expect(addSeason(out.state, list, "2027-03-20", ctx).added).toBe(0);
  });
});

describe("enlaces de streaming", () => {
  it("muestra cada proveedor y conserva la diferencia entre enlace directo y búsqueda", () => {
    const s = blankSeries("Fruits Basket", "simulcast");
    s.platform = "Multi";
    s.streamUrl = "https://www.crunchyroll.com/series/fruits-basket";
    const live = { links: [{ site: "Netflix", url: "https://www.netflix.com/title/123" }] } as LiveInfo;
    const links = streamLinks(s, live);
    expect(links.map(({ site, direct }) => ({ site, direct }))).toEqual([
      { site: "Crunchyroll", direct: true },
      { site: "Netflix", direct: true },
      { site: "Disney+", direct: false },
    ]);
    expect(links[0]?.url).toBe(s.streamUrl);
    expect(links[1]?.url).toBe("https://www.netflix.com/title/123");
    expect(links[2]?.url).toContain("disneyplus.com/search");

    const netflixOnly = blankSeries("Frieren", "simulcast");
    netflixOnly.platform = "Netflix";
    expect(streamLinks(netflixOnly, undefined)[0]?.site).toBe("Netflix");
  });
});
