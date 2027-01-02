import { expect, test } from "bun:test";
import { CONCERTS, CONCERT_SOURCES, STATUS_LABEL, chileToday, concertDateLabel, concertProblem, filterConcerts, verifiedConcerts, type Concert } from "../lib/concerts";

const base: Concert = {
  id: "x", artist: "Artista", origin: "japon", date: "2027-05-10", time: "20:00", city: "Santiago", venue: "Recinto",
  status: "confirmado", officialAct: true, primary: { kind: "productora", label: "Productora", url: "https://productora.example/show" }, verifiedOn: "2027-01-02",
};
const c = (over: Partial<Concert>): Concert => ({ ...base, ...over });

test("excluye tributos, covers y eventos sin el artista oficial", () => {
  expect(concertProblem(c({ artist: "Tributo a X Japan" }))).toBe("tributo o cover");
  expect(concertProblem(c({ artist: "BTS", tour: "Cover Dance Night" }))).toBe("tributo o cover");
  expect(concertProblem(c({ officialAct: false }))).toBe("no se presenta el artista oficial");
  expect(verifiedConcerts([c({ artist: "Homenaje sinfónico" }), c({ id: "ok" })]).map(x => x.id)).toEqual(["ok"]);
});

test("exige fuente primaria oficial; una red social solo sirve de respaldo", () => {
  expect(concertProblem(c({ primary: { kind: "artista", label: "IG", url: "https://www.instagram.com/p/abc" } }))).toBe("la fuente primaria es una red social");
  expect(concertProblem(c({ primary: { kind: "productora", label: "http", url: "http://productora.example" } }))).toBe("sin fuente primaria https");
  expect(concertProblem(c({ social: { label: "IG oficial", url: "https://www.instagram.com/p/abc" } }))).toBeNull();
  expect(concertProblem(c({ social: { label: "blog", url: "https://blog.example/x" } }))).toBe("respaldo social inválido");
  expect(concertProblem(c({ tickets: { label: "FB", url: "https://facebook.com/events/1" } }))).toBe("ticketera inválida");
});

test("omite datos no verificables: fecha, hora, recinto", () => {
  expect(concertProblem(c({ date: "2027-02-30" }))).toBe("fecha inválida");
  expect(concertProblem(c({ time: "25:00" }))).toBe("hora inválida");
  expect(concertProblem(c({ venue: " " }))).toBe("sin ciudad o recinto");
  expect(concertProblem(c({ time: undefined }))).toBeNull();
});

test("filtros Todos, Japón, K-pop y Próximos", () => {
  const list = [
    c({ id: "jp-futuro", date: "2027-06-01" }),
    c({ id: "kp-futuro", origin: "kpop", date: "2027-03-01" }),
    c({ id: "jp-pasado", date: "2026-12-01" }),
    c({ id: "kp-cancelado", origin: "kpop", date: "2027-04-01", status: "cancelado" }),
    c({ id: "hoy", date: "2027-01-02" }),
  ];
  const today = "2027-01-02";
  expect(filterConcerts(list, "todos", today).map(x => x.id)).toEqual(["hoy", "kp-futuro", "kp-cancelado", "jp-futuro", "jp-pasado"]);
  expect(filterConcerts(list, "japon", today).map(x => x.id)).toEqual(["hoy", "jp-futuro", "jp-pasado"]);
  expect(filterConcerts(list, "kpop", today).map(x => x.id)).toEqual(["kp-futuro", "kp-cancelado"]);
  expect(filterConcerts(list, "proximos", today).map(x => x.id)).toEqual(["hoy", "kp-futuro", "jp-futuro"]);
});

test("estados visibles y fecha en hora de Chile", () => {
  expect(Object.values(STATUS_LABEL)).toEqual(["Confirmado", "Anunciado · venta pendiente", "Cambio de fecha/recinto", "Cancelado"]);
  expect(concertDateLabel("2027-03-16", "19:30")).toBe("martes 16 de marzo de 2027 · 19:30 h (hora de Chile)");
  expect(concertDateLabel("2027-03-16")).toContain("hora no publicada");
  // 02:30 UTC del 3 de enero todavía es 2 de enero en Chile.
  expect(chileToday(new Date("2027-01-03T02:30:00Z"))).toBe("2027-01-02");
});

test("la lista incluida pasa todas las reglas y no repite eventos", () => {
  expect(CONCERTS.map(concertProblem).filter(Boolean)).toEqual([]);
  expect(verifiedConcerts(CONCERTS).length).toBe(CONCERTS.length);
  expect(CONCERT_SOURCES.every(s => s.url.startsWith("https://"))).toBe(true);
});
